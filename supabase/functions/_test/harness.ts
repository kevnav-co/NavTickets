// Banco de pruebas para cargar una Edge Function real (su index.ts) en Vitest.
//
// Las funciones corren en Deno: leen la configuración con `Deno.env.get` y
// registran su handler con `Deno.serve` (o `serve` de std). Aquí se simula el
// objeto `Deno`, se importa el módulo y se captura el handler para llamarlo con
// un `Request`. El cliente de Supabase es una base en memoria (`FakeDb`) que
// anota cada escritura en `db.log`, para comprobar que una llamada rechazada no
// tocó nada. No simula RLS: lo que aquí se prueba son los controles propios de
// cada función (sesión, rol, empresa, secretos y CORS).
//
// Cada archivo de prueba declara los `vi.mock` de los módulos remotos
// (`jsr:@supabase/supabase-js@2`, `npm:web-push`…) apuntando a este archivo.

import { vi } from 'vitest';

export type Row = Record<string, any>;
type Handler = (req: Request) => Promise<Response>;

export interface FakeDb {
  tables: Record<string, Row[]>;
  /** access_token → usuario de Auth. */
  sessions: Record<string, { id: string; email?: string }>;
  /** email → contraseña, para `signInWithPassword`. */
  passwords: Record<string, string>;
  rpc: Record<string, (args: any) => { data?: unknown; error?: { message: string } | null }>;
  /** Escrituras y operaciones de administración, en orden. */
  log: string[];
}

// En `globalThis` porque `loadFunction` reinicia los módulos (cada función lee su
// entorno al cargarse) y los mocks pueden recibir otra instancia de este archivo.
const shared = ((globalThis as any).__edgeHarness ??= {
  db: { tables: {}, sessions: {}, passwords: {}, rpc: {}, log: [] } as FakeDb,
  handler: null as Handler | null,
  nextId: 1,
});

export const db: FakeDb = shared.db;

export function resetDb(partial: Partial<FakeDb> = {}): void {
  db.tables = structuredClone(partial.tables ?? {});
  db.sessions = partial.sessions ?? {};
  db.passwords = partial.passwords ?? {};
  db.rpc = partial.rpc ?? {};
  db.log = [];
}

/** Escrituras registradas (sin lecturas). */
export const writes = () => db.log.slice();

const likeToRegExp = (pattern: string) => {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\' && i + 1 < pattern.length) re += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    else if (c === '%' || c === '*') re += '.*';
    else if (c === '_') re += '.';
    else re += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 'i');
};


class Query implements PromiseLike<any> {
  private filters: Array<(r: Row) => boolean> = [];
  private op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
  private payload: any;
  private mode: 'many' | 'single' | 'maybe' = 'many';
  private max = Infinity;

  constructor(private table: string) {}

  select() { return this; }
  insert(p: any) { this.op = 'insert'; this.payload = p; return this; }
  upsert(p: any) { this.op = 'upsert'; this.payload = p; return this; }
  update(p: any) { this.op = 'update'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  eq(c: string, v: unknown) { this.filters.push(r => r[c] === v); return this; }
  neq(c: string, v: unknown) { this.filters.push(r => r[c] !== v); return this; }
  in(c: string, vs: unknown[]) { this.filters.push(r => vs.includes(r[c])); return this; }
  is(c: string, v: unknown) { this.filters.push(r => (r[c] ?? null) === v); return this; }
  ilike(c: string, p: string) { const re = likeToRegExp(p); this.filters.push(r => re.test(String(r[c] ?? ''))); return this; }
  lt(c: string, v: any) { this.filters.push(r => r[c] < v); return this; }
  lte(c: string, v: any) { this.filters.push(r => r[c] <= v); return this; }
  gt(c: string, v: any) { this.filters.push(r => r[c] > v); return this; }
  gte(c: string, v: any) { this.filters.push(r => r[c] >= v); return this; }
  order() { return this; }
  limit(n: number) { this.max = n; return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybe'; return this; }

  private rows() { return (db.tables[this.table] ??= []); }

  private run(): { data: any; error: any } {
    const all = this.rows();
    const match = (r: Row) => this.filters.every(f => f(r));
    let out: Row[];
    switch (this.op) {
      case 'insert':
      case 'upsert': {
        const items = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((p: Row) => ({ id: `gen-${shared.nextId++}`, ...p }));
        all.push(...items);
        db.log.push(`${this.op}:${this.table}:${JSON.stringify(this.payload)}`);
        out = items;
        break;
      }
      case 'update':
        out = all.filter(match);
        out.forEach(r => Object.assign(r, this.payload));
        db.log.push(`update:${this.table}:${JSON.stringify(this.payload)}:${out.map(r => r.id).join(',')}`);
        break;
      case 'delete':
        out = all.filter(match);
        db.tables[this.table] = all.filter(r => !match(r));
        db.log.push(`delete:${this.table}:${out.map(r => r.id).join(',')}`);
        break;
      default:
        out = all.filter(match).slice(0, this.max);
    }
    if (this.mode === 'single') {
      return out.length === 1
        ? { data: out[0], error: null }
        : { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } };
    }
    if (this.mode === 'maybe') return { data: out[0] ?? null, error: null };
    return { data: out, error: null };
  }

  then<A, B>(ok?: ((v: any) => A | PromiseLike<A>) | null, ko?: ((e: any) => B | PromiseLike<B>) | null) {
    return Promise.resolve().then(() => this.run()).then(ok, ko);
  }
}

/** Cliente simulado. `key` es la service role o el access_token del usuario. */
export function createClient(_url: string, _key: string) {
  return {
    from: (table: string) => new Query(table),
    rpc: async (name: string, args: unknown) => {
      db.log.push(`rpc:${name}`);
      const r = db.rpc[name]?.(args) ?? {};
      return { data: r.data ?? null, error: r.error ?? null };
    },
    auth: {
      getUser: async (token: string) => {
        const user = db.sessions[token];
        return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'invalid JWT' } };
      },
      signInWithPassword: async ({ email, password }: { email: string; password: string }) =>
        db.passwords[email] === password ? { data: {}, error: null } : { data: null, error: { message: 'Invalid login credentials' } },
      admin: {
        createUser: async ({ email }: { email: string }) => {
          db.log.push(`auth.createUser:${email}`);
          return { data: { user: { id: `auth-${shared.nextId++}` } }, error: null };
        },
        updateUserById: async (id: string) => {
          db.log.push(`auth.updateUserById:${id}`);
          return { data: {}, error: null };
        },
        deleteUser: async (id: string) => {
          db.log.push(`auth.deleteUser:${id}`);
          return { data: {}, error: null };
        },
      },
    },
    storage: {
      from: (bucket: string) => ({
        remove: async (names: string[]) => {
          db.log.push(`storage.remove:${bucket}:${names.length}`);
          return { data: [], error: null };
        },
      }),
    },
  };
}

export const APP_ORIGIN = 'https://app.test';

export const BASE_ENV: Record<string, string> = {
  SUPABASE_URL: 'https://proyecto.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-secreta',
  APP_URL: APP_ORIGIN,
  WEBHOOK_SECRET: 'webhook-secreto',
  CRON_SECRET: 'cron-secreto',
  VAPID_PUBLIC_KEY: 'vapid-publica',
  VAPID_PRIVATE_KEY: 'vapid-privada',
  EMAIL_DOMAIN: 'navas.com',
};

/** Lo usan los mocks de `serve` de std. */
export const captureServe = (h: Handler) => {
  shared.handler = h;
};

/**
 * Carga `supabase/functions/<name>/index.ts` con el entorno dado y devuelve su
 * handler. Llamar después de `vi.resetModules()` si se cambia el entorno.
 */
export async function loadFunction(name: string, env: Record<string, string | undefined> = BASE_ENV): Promise<Handler> {
  vi.resetModules();
  shared.handler = null;
  (globalThis as any).Deno = {
    env: { get: (k: string) => env[k] },
    serve: (h: Handler) => captureServe(h),
  };
  await import(`../${name}/index.ts`);
  if (!shared.handler) throw new Error(`${name} no registró un handler`);
  return shared.handler;
}

/** Petición POST con JSON, cabeceras extra y origen de la app por defecto. */
export function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('https://proyecto.supabase.co/functions/v1/fn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: APP_ORIGIN, ...headers },
    body: JSON.stringify(body),
  });
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function call(handler: Handler, req: Request) {
  const res = await handler(req);
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* texto plano */ }
  return { status: res.status, json, text, headers: res.headers };
}
