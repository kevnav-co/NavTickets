import type { Page } from '@playwright/test';
import { test, expect, login } from '../support/test';
import { adminClient } from '../support/supabase';
import { EQUIPMENT, INVENTORY_ITEM, ORDER_TO_CLOSE, USERS } from '../support/fixtures';

// Recorrido completo de una orden: el admin registra repuestos y el técnico la
// ejecuta y la cierra. Comprueba en la base lo que la app guardó de verdad.
test.describe.configure({ mode: 'serial' });

// PNG de 8×8 píxeles, suficiente para pasar por la compresión y subir a Storage.
const PHOTO = {
  name: 'evidencia.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC',
    'base64',
  ),
};

async function uploadEvidence(page: Page, section: RegExp): Promise<void> {
  // El contenedor más interno que tiene el título de la sección y sus botones.
  const card = page.locator('div')
    .filter({ has: page.getByRole('heading', { name: section }) })
    .filter({ has: page.getByRole('button', { name: /galería/i }) })
    .last();
  const chooser = page.waitForEvent('filechooser');
  await card.getByRole('button', { name: /galería/i }).click();
  await (await chooser).setFiles(PHOTO);
  await expect(card.getByRole('img').first()).toBeVisible();
}

async function sign(page: Page): Promise<void> {
  await page.getByRole('button', { name: /registrar firma digital/i }).first().click();
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('El lienzo de la firma no está visible');
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.3, { steps: 8 });
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.6, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('button', { name: /guardar firma/i }).click();
  await expect(canvas).toBeHidden();
}

test('el admin registra dos repuestos en la orden y el stock baja', async ({ page }) => {
  await login(page, USERS.admin.username);
  await page.goto(`/#/orders/${ORDER_TO_CLOSE.id}`);

  const parts = page.locator('div.rounded-2xl', { has: page.getByRole('heading', { name: /repuestos usados/i }) });
  await parts.getByRole('button', { name: 'Agregar', exact: true }).click();
  const row = page.locator('div.flex', { hasText: INVENTORY_ITEM.name }).last();
  await row.getByRole('button').last().click(); // seleccionar (1)
  await row.getByRole('button').last().click(); // sumar uno (2)
  await page.getByRole('button', { name: /guardar \(1\)/i }).click();
  await expect(parts.getByText('x2')).toBeVisible();

  const db = adminClient();
  await expect.poll(async () => {
    const { data } = await db.from('inventory_items').select('quantity').eq('id', INVENTORY_ITEM.id).single();
    return Number(data?.quantity);
  }).toBe(8);
  const { data: movements } = await db.from('inventory_movements')
    .select('quantity_delta, order_id').eq('inventory_item_id', INVENTORY_ITEM.id);
  expect(movements).toEqual([{ quantity_delta: -2, order_id: ORDER_TO_CLOSE.id }]);
});

test('el técnico inicia, documenta y cierra la orden', async ({ page }) => {
  await login(page, USERS.technician.username);
  await page.goto(`/#/orders/${ORDER_TO_CLOSE.id}`);

  await page.getByRole('button', { name: /iniciar ejecución/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Iniciar' }).click();

  const close = page.getByRole('button', { name: /datos pendientes|cerrar y certificar/i });
  await expect(close).toHaveText(/datos pendientes/i);

  await uploadEvidence(page, /evidencias \(antes\)/i);
  await uploadEvidence(page, /evidencias \(despues\)/i);

  await page.getByPlaceholder('Ej: Cambio de rodamientos...').fill('Cambio de rodamientos del ventilador');
  await page.getByPlaceholder('Ej: Cambio de rodamientos...').press('Enter');
  await page.getByPlaceholder('Añade observaciones...').fill('Equipo operativo tras la revisión');
  await page.getByPlaceholder('¿Quién aprueba?').fill('Carmen Ruiz');
  await page.getByPlaceholder('Nº de ID').fill('1045123456');
  await sign(page); // técnico
  await sign(page); // cliente

  await expect(close).toHaveText(/cerrar y certificar/i);
  await close.click();

  const db = adminClient();
  await expect.poll(async () => {
    const { data } = await db.from('orders').select('status').eq('id', ORDER_TO_CLOSE.id).single();
    return data?.status;
  }).toBe('Cerrado');

  const { data: order } = await db.from('orders')
    .select('closing_data, initial_evidence, final_evidence, end_time, equipment_ids').eq('id', ORDER_TO_CLOSE.id).single();
  expect(order?.end_time).toBeTruthy();
  // Iniciar la orden y subir fotos no debe tocar otros campos (fallo de los
  // valores por defecto de Zod en las actualizaciones parciales, 11/12/2026).
  expect(order?.equipment_ids).toEqual([EQUIPMENT.id]);
  expect(order?.closing_data).toMatchObject({
    approverName: 'Carmen Ruiz',
    approverId: '1045123456',
    tasksPerformed: ['Cambio de rodamientos del ventilador'],
  });
  expect(order?.closing_data.technicianSignature).toMatch(/^data:image\/png;base64,/);
  expect(order?.closing_data.clientSignature).toMatch(/^data:image\/png;base64,/);

  // Las fotos quedaron en el bucket privado, bajo la carpeta de la empresa.
  for (const evidence of [...order!.initial_evidence, ...order!.final_evidence]) {
    const path = String(evidence).replace(/^.*\/order-photos\//, '').split('?')[0];
    const { data: file, error } = await db.storage.from('order-photos').download(path);
    expect(error, `descargar ${path}`).toBeNull();
    expect(file?.size).toBeGreaterThan(0);
  }
  expect(order!.initial_evidence).toHaveLength(1);
  expect(order!.final_evidence).toHaveLength(1);
});
