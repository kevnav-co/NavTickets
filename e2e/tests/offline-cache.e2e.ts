import { test, expect, login, goTo, screenTitle } from '../support/test';
import { EQUIPMENT, USERS } from '../support/fixtures';

// La caché sin conexión vive en el navegador, no en la sesión. En un dispositivo
// compartido, el admin de otra empresa que entra después y se queda sin conexión
// no debe ver las máquinas que dejó en la caché el usuario anterior.
test('sin conexión, otro usuario no ve la caché del anterior', async ({ page, context, allowErrors }) => {
  // Sin red, las peticiones a Supabase fallan; eso es lo esperado aquí.
  allowErrors(/Failed to fetch|ERR_INTERNET_DISCONNECTED|NetworkError|network|offline|conexi/i);

  await login(page, USERS.admin.username);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await goTo(page, '/equipment');
  await expect(page.getByText(EQUIPMENT.name).first()).toBeVisible();

  await page.getByRole('button', { name: /salir/i }).click();
  await expect(page.getByPlaceholder('Ej: usuario')).toBeVisible();

  // El admin de la otra empresa entra con conexión, pero no abre las máquinas. Se
  // bloquea su consulta de máquinas: si el inicio alcanzara a pedirlas, su
  // respuesta (vacía) reemplazaría la caché y la prueba pasaría por casualidad.
  allowErrors(/equipment/i);
  await page.route('**/rest/v1/equipment*', (route) => route.abort());
  await login(page, USERS.otherAdmin.username);
  await goTo(page, '/clients');
  await expect(screenTitle(page)).toHaveText('Clientes');
  await page.unroute('**/rest/v1/equipment*');

  await context.setOffline(true);
  await page.reload();
  await goTo(page, '/equipment');
  await expect(screenTitle(page)).toHaveText('Máquinas');
  // Dar tiempo a que la pantalla lea la caché antes de comprobar que no hay nada ajeno.
  await page.waitForTimeout(2000);
  await expect(page.getByText(EQUIPMENT.name)).toHaveCount(0);
  await context.setOffline(false);
});
