import { defineConfig, devices } from '@playwright/test';
import { localSupabase } from './support/supabase';

/**
 * Pruebas de extremo a extremo: la app compilada contra el Supabase local
 * (`npm run e2e:supabase`), con Auth, PostgREST, RLS, Storage y Realtime reales.
 *
 * Corren en serie (un worker): comparten la semilla y la prueba de cierre
 * cambia la orden. Sin reintentos, para que un fallo intermitente se vea.
 */
const supabase = localSupabase();
const PORT = 4173;

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.e2e.ts',
  globalSetup: './global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: '../playwright-report' }]] : 'list',
  outputDir: '../test-results',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${PORT}`,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  webServer: {
    // Compila con la URL y la clave del Supabase local (las variables del proceso
    // mandan sobre .env.local) en una carpeta aparte, para no pisar dist/.
    command: `npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    cwd: '..',
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    env: {
      VITE_SUPABASE_URL: supabase.url,
      VITE_SUPABASE_ANON_KEY: supabase.anonKey,
      VITE_EMAIL_DOMAIN: 'navas.com',
    },
  },
});
