import { test, expect, login, screenTitle } from '../support/test';
import { password, COMPANY, ORDER_TO_CLOSE, USERS } from '../support/fixtures';

test.describe('Entrada', () => {
  test('una clave equivocada muestra el error y no entra', async ({ page, allowErrors }) => {
    // Supabase Auth responde 400 a la clave equivocada; es lo esperado aquí.
    allowErrors(/console\.error: Failed to load resource/, /Invalid login credentials/i);
    await page.goto('/#/');
    await page.getByPlaceholder('Ej: usuario').fill(USERS.admin.username);
    await page.getByPlaceholder('••••••••').fill('clave-que-no-es');
    await page.getByRole('button', { name: /iniciar sesión/i }).click();

    await expect(page.getByText(/usuario o contraseña|credenciales|incorrect/i)).toBeVisible();
    await expect(page.getByPlaceholder('Ej: usuario')).toBeVisible();
  });

  test('el admin entra con su usuario y ve su empresa', async ({ page }) => {
    await login(page, USERS.admin.username);
    await expect(screenTitle(page)).toBeVisible();
    await expect(page.getByText(COMPANY.name).first()).toBeVisible();
  });

  test('quien abre el enlace de una orden sin sesión llega a esa orden al entrar', async ({ page }) => {
    // Caso real: la sesión venció y el técnico toca la notificación de una orden.
    await page.goto(`/#/orders/${ORDER_TO_CLOSE.id}`);
    await page.getByPlaceholder('Ej: usuario').fill(USERS.technician.username);
    await page.getByPlaceholder('••••••••').fill(password());
    await page.getByRole('button', { name: /iniciar sesión/i }).click();

    await expect(page.getByText(ORDER_TO_CLOSE.description).first()).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`#/orders/${ORDER_TO_CLOSE.id}$`));
  });

  test('el técnico entra y no puede abrir la gestión del equipo', async ({ page }) => {
    await login(page, USERS.technician.username);
    await page.goto('/#/users');
    // La ruta no existe para su rol: la app lo devuelve al inicio.
    await expect(page).not.toHaveURL(/#\/users/);
  });
});
