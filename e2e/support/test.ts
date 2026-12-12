import { test as base, expect, type Page } from '@playwright/test';
import { password } from './fixtures';

/**
 * `test` con una página vigilada. Al terminar cada prueba falla si hubo:
 * - una excepción sin capturar en la página;
 * - un `console.error` (salvo los ruidos conocidos de red del navegador);
 * - una respuesta 4xx/5xx de la API REST o de Storage;
 * - cualquier petición a un proyecto de Supabase en la nube (la app debe hablar
 *   solo con el Supabase local; si no, se aborta antes de salir).
 *
 * Una prueba que espera un error lo declara con `allowErrors(/patrón/)`.
 */
type Guard = { problems: string[]; allowed: RegExp[] };

export const test = base.extend<{ guard: Guard; allowErrors: (...patterns: RegExp[]) => void }>({
  guard: async ({ page }, use) => {
    const guard: Guard = { problems: [], allowed: [] };
    const record = (text: string) => {
      if (!guard.allowed.some((pattern) => pattern.test(text))) guard.problems.push(text);
    };

    await page.route(/^https:\/\/[^/]*\.supabase\.(co|in)\//, (route) => {
      record(`Petición a Supabase en la nube: ${route.request().url()}`);
      return route.abort();
    });
    // Los mosaicos del mapa salen de internet; las pruebas no dependen de ese servicio.
    await page.route(/tile\.openstreetmap\.org\//, (route) => route.fulfill({ status: 204 }));
    page.on('pageerror', (error) => record(`Excepción: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const text = message.text();
      if (/Failed to load resource|favicon/i.test(text)) return;
      record(`console.error: ${text.slice(0, 300)}`);
    });
    page.on('response', (response) => {
      const url = response.url();
      if (response.status() >= 400 && /\/(rest|storage)\/v1\//.test(url)) {
        record(`${response.status()} ${response.request().method()} ${url.replace(/^.*\/(rest|storage)\/v1\//, '$1/')}`);
      }
    });

    await use(guard);
    expect(guard.problems, 'errores en la página durante la prueba').toEqual([]);
  },
  allowErrors: async ({ guard }, use) => {
    await use((...patterns: RegExp[]) => { guard.allowed.push(...patterns); });
  },
});

export { expect };

/** Inicia sesión desde la pantalla de entrada y espera a que cargue la app. */
export async function login(page: Page, username: string): Promise<void> {
  await page.goto('/#/');
  await page.getByPlaceholder('Ej: usuario').fill(username);
  await page.getByPlaceholder('••••••••').fill(password());
  await page.getByRole('button', { name: /ingresar|iniciar sesión|entrar/i }).click();
  await expect(page.getByPlaceholder('Ej: usuario')).toBeHidden();
  // El formulario se oculta en cuanto empieza a cargar el perfil; la app está
  // lista cuando aparece el menú. Navegar antes podía perderse: Login manda a
  // /dashboard (que redirige a Inicio) al terminar la entrada.
  await expect(page.getByRole('button', { name: /salir/i })).toBeVisible();
}

/** Navega dentro de la app sin recargar (como un enlace interno). */
export async function goTo(page: Page, hash: string): Promise<void> {
  await page.evaluate((h) => { window.location.hash = h; }, hash);
}

/** Título de la pantalla actual: el primer encabezado, el de `RouteWithLayout`. */
export const screenTitle = (page: Page) => page.getByRole('heading').first();
