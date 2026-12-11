import { execFileSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Conexión al Supabase LOCAL que levanta `npx supabase start` (Docker).
 *
 * Las pruebas de extremo a extremo crean y borran datos, así que nunca deben
 * apuntar a producción: `localSupabase()` se niega si la URL no es de esta
 * máquina. Las claves salen de `npx supabase status -o env` (son las de
 * demostración que trae la CLI, iguales en todas las instalaciones) o de las
 * variables E2E_SUPABASE_URL / E2E_SUPABASE_ANON_KEY / E2E_SUPABASE_SERVICE_ROLE_KEY.
 */
export interface LocalSupabase {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/**
 * Versión fijada de la CLI de Supabase (publicada hace más de 14 días). Debe
 * coincidir con la de los scripts `e2e:supabase*` de package.json y con el CI.
 */
export const SUPABASE_CLI = 'supabase@3.4.0';

function readStatusEnv(): Record<string, string> {
  const output = execFileSync('npx', ['-y', SUPABASE_CLI, 'status', '-o', 'env'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const values: Record<string, string> = {};
  for (const line of output.split('\n')) {
    const match = /^([A-Z0-9_]+)="?([^"]*)"?$/.exec(line.trim());
    if (match) values[match[1]] = match[2];
  }
  return values;
}

let cached: LocalSupabase | null = null;

export function localSupabase(): LocalSupabase {
  if (cached) return cached;

  let url = process.env.E2E_SUPABASE_URL;
  let anonKey = process.env.E2E_SUPABASE_ANON_KEY;
  let serviceRoleKey = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey || !serviceRoleKey) {
    const status = readStatusEnv();
    url ||= status.API_URL;
    anonKey ||= status.ANON_KEY;
    serviceRoleKey ||= status.SERVICE_ROLE_KEY;
  }

  if (!url || !anonKey || !serviceRoleKey) {
    throw new Error('No hay un Supabase local en marcha: ejecuta `npm run e2e:supabase` antes de las pruebas.');
  }
  if (!LOCAL_HOSTS.has(new URL(url).hostname)) {
    throw new Error(`Las pruebas E2E solo corren contra un Supabase local; se recibió ${url}.`);
  }

  cached = { url, anonKey, serviceRoleKey };
  return cached;
}

/** Cliente con la service role del Supabase local: prepara datos y comprueba resultados. */
export function adminClient(): SupabaseClient {
  const { url, serviceRoleKey } = localSupabase();
  return createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
}
