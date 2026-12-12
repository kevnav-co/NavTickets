import { test, expect, login, goTo, screenTitle } from '../support/test';
import { USERS } from '../support/fixtures';

// Con la sesión abierta, recargar sin conexión debe entrar directo con el perfil
// guardado. Antes la pantalla de entrada aparecía de 5 a 8 segundos (mientras el
// cliente de Supabase reintentaba la petición del perfil) y el técnico creía que
// se le había cerrado la sesión.
test('recargar sin conexión no muestra la pantalla de entrada', async ({ page, context, allowErrors }) => {
  allowErrors(/Failed to fetch|ERR_INTERNET_DISCONNECTED|NetworkError|network|offline|conexi/i);

  await login(page, USERS.technician.username);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await goTo(page, '/clients');
  await expect(screenTitle(page)).toHaveText('Clientes');

  // Anota si el formulario de entrada llega a pintarse en algún momento tras la recarga.
  await page.addInitScript(() => {
    const w = window as unknown as { __loginShown?: boolean };
    w.__loginShown = false;
    new MutationObserver(() => {
      if (document.querySelector('input[placeholder="Ej: usuario"]')) w.__loginShown = true;
    }).observe(document, { childList: true, subtree: true });
  });

  await context.setOffline(true);
  await page.reload();
  await expect(screenTitle(page)).toHaveText('Clientes', { timeout: 3000 });
  const loginShown = await page.evaluate(() => (window as unknown as { __loginShown?: boolean }).__loginShown);
  expect(loginShown).toBe(false);

  // Al volver la conexión se pide el perfil real, por si cambió el rol o la empresa.
  const profileRefetch = page.waitForResponse(
    (r) => r.url().includes('/rest/v1/users') && r.url().includes('supabase_auth_id') && r.ok(),
  );
  await context.setOffline(false);
  await profileRefetch;
});
