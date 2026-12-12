import { test, expect, login, goTo, screenTitle } from '../support/test';
import { CLIENT, EQUIPMENT, INVENTORY_ITEM, ORDER_TO_CLOSE, OTHER_CLIENT, USERS } from '../support/fixtures';

// Cada pestaña del admin abre sin errores en la consola ni respuestas 4xx/5xx de la API.
const ADMIN_SCREENS: Array<[hash: string, title: string]> = [
  ['/', 'Inicio'],
  ['/orders', 'Órdenes'],
  ['/orders/new', 'Nueva Orden'],
  ['/clients', 'Clientes'],
  ['/equipment', 'Máquinas'],
  ['/inventory', 'Inventario'],
  ['/reports', 'Informes'],
  ['/users', 'Equipo'],
  ['/tasks', 'Tareas'],
  ['/map', 'Mapa'],
];

test('el admin recorre todas sus pestañas', async ({ page }) => {
  await login(page, USERS.admin.username);
  for (const [hash, title] of ADMIN_SCREENS) {
    await goTo(page, hash);
    await expect(screenTitle(page), `pantalla ${hash}`).toHaveText(title);
  }
  // Los listados muestran los datos de la semilla.
  await goTo(page, '/clients');
  await expect(page.getByText(CLIENT.name).first()).toBeVisible();
  await goTo(page, '/equipment');
  await expect(page.getByText(EQUIPMENT.name).first()).toBeVisible();
  await goTo(page, '/inventory');
  await expect(page.getByText(INVENTORY_ITEM.name).first()).toBeVisible();
});

// Un enlace directo abre en una pestaña nueva del navegador, sin pasar por el listado:
// así entró el fallo de máquinas e inventario vacíos (revisión §2.1).
const DEEP_LINKS: Array<[hash: string, title: string, text: string]> = [
  [`/orders/${ORDER_TO_CLOSE.id}`, 'Detalle de Orden', ORDER_TO_CLOSE.description],
  [`/clients/${CLIENT.id}`, 'Detalle de Cliente', CLIENT.name],
  [`/equipment/${EQUIPMENT.id}`, 'Detalle de Máquina', EQUIPMENT.name],
  [`/inventory/${INVENTORY_ITEM.id}`, 'Detalle de Repuesto', INVENTORY_ITEM.name],
];

for (const [hash, title, text] of DEEP_LINKS) {
  test(`enlace directo a ${hash.split('/')[1]}`, async ({ page, context }) => {
    await login(page, USERS.admin.username);
    const fresh = await context.newPage();
    await fresh.goto(`/#${hash}`);
    await expect(screenTitle(fresh)).toHaveText(title);
    await expect(fresh.getByText(text).first()).toBeVisible();
    await fresh.close();
  });
}

test('el admin de otra empresa no ve los datos de esta', async ({ page }) => {
  await login(page, USERS.otherAdmin.username);
  await goTo(page, '/clients');
  await expect(page.getByText(OTHER_CLIENT.name).first()).toBeVisible();
  await expect(page.getByText(CLIENT.name)).toHaveCount(0);

  await page.goto(`/#/clients/${CLIENT.id}`);
  await expect(page.getByText('Cliente no encontrado')).toBeVisible();
});
