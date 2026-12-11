import { randomBytes } from 'node:crypto';
import { adminClient } from './support/supabase';
import { seed } from './support/seed';

/**
 * Prepara el Supabase local antes de las pruebas: borra los datos de la
 * corrida anterior y crea las dos empresas de prueba. La contraseña de las
 * cuentas se genera en cada corrida; los workers la heredan por la variable.
 */
export default async function globalSetup(): Promise<void> {
  process.env.E2E_PASSWORD ||= `E2e-${randomBytes(12).toString('base64url')}`;
  await seed(adminClient(), process.env.E2E_PASSWORD);
}
