import { test, expect, login } from '../support/test';
import { sign, uploadEvidence } from '../support/orderSteps';
import { adminClient } from '../support/supabase';
import { EQUIPMENT, INVENTORY_ITEM, ORDER_TO_CLOSE, USERS } from '../support/fixtures';

// Recorrido completo de una orden: el admin registra repuestos y el técnico la
// ejecuta y la cierra. Comprueba en la base lo que la app guardó de verdad.
test.describe.configure({ mode: 'serial' });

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
