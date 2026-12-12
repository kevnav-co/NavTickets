import type { Page } from '@playwright/test';
import { test, expect, login } from '../support/test';
import { sign, uploadEvidence } from '../support/orderSteps';
import { adminClient } from '../support/supabase';
import { EQUIPMENT, ORDER_OFFLINE, USERS } from '../support/fixtures';

/** Escrituras que esperan en la cola sin conexión de la app (IndexedDB). */
function pendingWrites(page: Page): Promise<number> {
  return page.evaluate(() => new Promise<number>((resolve, reject) => {
    const open = indexedDB.open('NavTicketOffline');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const count = open.result.transaction(['pendingWrites'], 'readonly').objectStore('pendingWrites').count();
      count.onsuccess = () => resolve(count.result);
      count.onerror = () => reject(count.error);
    };
  }));
}

// El técnico abre la orden con cobertura, la ejecuta y la cierra sin conexión (un
// sótano, una planta rural) y al volver la red todo llega a la base. Antes de la
// corrección del 12/12/2026 la pantalla no reflejaba las escrituras sin conexión:
// al pulsar «Iniciar» la orden seguía pendiente y no había forma de cerrarla.
test('el técnico cierra una orden sin conexión y se sincroniza al volver la red', async ({ page, context, allowErrors }) => {
  allowErrors(/Failed to fetch|ERR_INTERNET_DISCONNECTED|NetworkError|network|offline|conexi/i);

  await login(page, USERS.technician.username);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.goto(`/#/orders/${ORDER_OFFLINE.id}`);
  await expect(page.getByText(ORDER_OFFLINE.description).first()).toBeVisible();

  await context.setOffline(true);
  await page.getByRole('button', { name: /iniciar ejecución/i }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Iniciar' }).click();

  const close = page.getByRole('button', { name: /datos pendientes|cerrar y certificar/i });
  await expect(close).toHaveText(/datos pendientes/i);

  await uploadEvidence(page, /evidencias \(antes\)/i);
  await uploadEvidence(page, /evidencias \(despues\)/i);
  await page.getByPlaceholder('Ej: Cambio de rodamientos...').fill('Cambio del encendedor');
  await page.getByPlaceholder('Ej: Cambio de rodamientos...').press('Enter');
  await page.getByPlaceholder('Añade observaciones...').fill('Sin cobertura en el sótano');
  await page.getByPlaceholder('¿Quién aprueba?').fill('Luis Pérez');
  await page.getByPlaceholder('Nº de ID').fill('80123456');
  await sign(page); // técnico
  await sign(page); // cliente

  await expect(close).toHaveText(/cerrar y certificar/i);
  await close.click();
  await expect(close).toBeHidden();

  // Sin red nada llegó a la base: todo espera en la cola.
  const db = adminClient();
  const { data: before } = await db.from('orders').select('status').eq('id', ORDER_OFFLINE.id).single();
  expect(before?.status).toBe('Pendiente');
  expect(await pendingWrites(page)).toBeGreaterThan(0);

  await context.setOffline(false);
  await expect.poll(() => pendingWrites(page), { timeout: 30_000 }).toBe(0);

  // La cola sube la orden con las fotos y las firmas en base64; useBackgroundSync
  // las pasa a Storage unos segundos después y deja solo las URL.
  await expect.poll(async () => {
    const { data } = await db.from('orders').select('initial_evidence, final_evidence, closing_data').eq('id', ORDER_OFFLINE.id).single();
    return JSON.stringify(data).includes('data:image/');
  }, { timeout: 30_000 }).toBe(false);

  const { data: order } = await db.from('orders')
    .select('status, closing_data, initial_evidence, final_evidence, start_time, end_time, equipment_ids')
    .eq('id', ORDER_OFFLINE.id).single();
  expect(order?.status).toBe('Cerrado');
  expect(order?.start_time).toBeTruthy();
  expect(order?.end_time).toBeTruthy();
  expect(order?.equipment_ids).toEqual([EQUIPMENT.id]);
  expect(order?.closing_data).toMatchObject({
    approverName: 'Luis Pérez',
    approverId: '80123456',
    tasksPerformed: ['Cambio del encendedor'],
    additionalComments: 'Sin cobertura en el sótano',
  });
  expect(order?.closing_data.technicianSignature).toMatch(/\/order-photos\//);
  expect(order?.closing_data.clientSignature).toMatch(/\/order-photos\//);

  // Las fotos tomadas sin red se subieron al bucket privado al sincronizar.
  expect(order!.initial_evidence).toHaveLength(1);
  expect(order!.final_evidence).toHaveLength(1);
  for (const evidence of [...order!.initial_evidence, ...order!.final_evidence]) {
    const path = String(evidence).replace(/^.*\/order-photos\//, '').split('?')[0];
    const { data: file, error } = await db.storage.from('order-photos').download(path);
    expect(error, `descargar ${path}`).toBeNull();
    expect(file?.size).toBeGreaterThan(0);
  }
});
