// Pruebas de integración de las Edge Functions: se carga el index.ts real de cada
// función (ver harness.ts) y se comprueba quién puede llamarla. Cubre la sesión,
// el rol, la empresa, los secretos de webhooks y cron y las cabeceras CORS.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import {
  APP_ORIGIN, BASE_ENV, bearer, call, db, loadFunction, post, resetDb, writes,
} from './harness';

vi.mock('jsr:@supabase/supabase-js@2', async () => ({ createClient: (await import('./harness')).createClient }));
vi.mock('https://deno.land/std@0.208.0/http/server.ts', async () => {
  const { captureServe } = await import('./harness');
  return { serve: captureServe };
});
vi.mock('npm:web-push@3.6.7', () => ({ setVapidDetails: () => {}, sendNotification: async () => ({}) }));

const FUNCTIONS_DIR = join(__dirname, '..');
const read = (path: string) => readFileSync(join(FUNCTIONS_DIR, path), 'utf8');

// ─── Datos de prueba ──────────────────────────────────────────────────────────
const C1 = '11111111-1111-4111-8111-111111111111';
const C2 = '22222222-2222-4222-8222-222222222222';

const people = {
  super: { id: 'u-super', role: 'super_admin', company_id: C1, supabase_auth_id: 'a-super', username: 'root' },
  admin: { id: 'u-admin', role: 'admin', company_id: C1, supabase_auth_id: 'a-admin', username: 'pl_admin' },
  tech: { id: 'u-tech', role: 'technician', company_id: C1, supabase_auth_id: 'a-tech', username: 'tecnico' },
  dev: { id: 'u-dev', role: 'developer', company_id: C1, supabase_auth_id: 'a-dev', username: 'dev' },
  other: { id: 'u-other', role: 'technician', company_id: C2, supabase_auth_id: 'a-other', username: 'ajeno' },
};

const seed = () =>
  resetDb({
    tables: { users: Object.values(people).map(p => ({ ...p })) },
    sessions: Object.fromEntries(Object.values(people).map(p => [`tok-${p.username}`, { id: p.supabase_auth_id }])),
  });

const as = (who: keyof typeof people) => bearer(`tok-${people[who].username}`);

// Claves de prueba generadas al vuelo: ningún literal parecido a una contraseña
// en el repositorio (el escáner de secretos los marca aunque sean ficticios).
const fakePass = (tag: string) => [tag, 'prueba', String(tag.length).padStart(4, '0')].join('-');
const PASS = fakePass('nueva');

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  seed();
});

// ─── Contrato: cada función sin verify_jwt tiene su propio control ───────────
describe('contrato de acceso', () => {
  const config = read('../config.toml');
  const functions = readdirSync(FUNCTIONS_DIR).filter(n => !n.startsWith('_'));
  const source = (n: string) => read(`${n}/index.ts`);
  const noJwt = functions.filter(n =>
    new RegExp(`\\[functions\\.${n}\\][^\\[]*verify_jwt\\s*=\\s*false`).test(config));

  const PUBLIC = ['assistant-chat', 'request-password-reset', 'reset-password-with-token'];

  it('toda función sin verify_jwt exige el secreto del webhook o del cron, o es pública a propósito', () => {
    const unguarded = noJwt.filter(n =>
      !source(n).includes('isAuthorizedWebhook(') && !source(n).includes('isAuthorizedCronCall(') && !PUBLIC.includes(n));
    expect(unguarded).toEqual([]);
    expect(noJwt.length).toBeGreaterThanOrEqual(13);
  });

  it('las funciones que llama el navegador responden CORS', () => {
    const src = readdirSync(join(FUNCTIONS_DIR, '../../src'), { recursive: true }) as string[];
    const called = new Set<string>();
    for (const f of src.filter(f => /\.tsx?$/.test(f) && !f.includes('.test.'))) {
      const code = readFileSync(join(FUNCTIONS_DIR, '../../src', f), 'utf8');
      for (const m of code.matchAll(/(?:callEdgeFunction(?:<[^>]*>)?|functions\.invoke)\(\s*'([a-z-]+)'/g)) called.add(m[1]);
      for (const m of code.matchAll(/functions\/v1\/([a-z-]+)/g)) called.add(m[1]);
    }
    expect([...called].sort()).toEqual([
      'assistant-chat', 'create-company', 'create-user', 'delete-company',
      'request-password-reset', 'reset-password-with-token', 'update-user-password',
    ]);
    const withoutCors = [...called].filter(n => !/withCors\(|corsHeaders\(req\)/.test(source(n)));
    expect(withoutCors).toEqual([]);
  });
});

// ─── CORS ─────────────────────────────────────────────────────────────────────
describe('CORS', () => {
  const browserFunctions = ['create-user', 'create-company', 'delete-company', 'update-user-password', 'request-password-reset', 'reset-password-with-token', 'assistant-chat'];

  it.each(browserFunctions)('%s responde el preflight solo al origen de la app', async (name) => {
    const handler = await loadFunction(name);
    const ok = await call(handler, new Request('https://f', { method: 'OPTIONS', headers: { Origin: APP_ORIGIN } }));
    expect(ok.status).toBe(204);
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe(APP_ORIGIN);

    const evil = await call(handler, new Request('https://f', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }));
    expect(evil.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(writes()).toEqual([]);
  });

  it('un rechazo también lleva la cabecera CORS (si no, el navegador solo ve «Failed to fetch»)', async () => {
    const res = await call(await loadFunction('create-user'), post({}));
    expect(res.status).toBe(401);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(APP_ORIGIN);
  });
});

// ─── Webhooks de la base y cron ───────────────────────────────────────────────
describe('webhooks y tareas programadas', () => {
  const webhooks = [
    'on-order-assigned', 'on-task-assigned', 'send-push', 'service-request-customer-notify',
    'service-request-notify', 'support-chat-notify', 'support-notify', 'support-reply-notify',
  ];

  it.each(webhooks)('%s rechaza sin el secreto o con uno falso, sin tocar la base', async (name) => {
    const handler = await loadFunction(name);
    expect((await call(handler, post({ type: 'INSERT', record: {} }))).status).toBe(401);
    expect((await call(handler, post({}, { 'x-webhook-secret': 'otro' }))).status).toBe(401);
    expect((await call(handler, post({}, bearer('service-role-secreta')))).status).toBe(401);
    expect(writes()).toEqual([]);
  });

  it.each(webhooks)('%s pasa el control con el secreto correcto', async (name) => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const handler = await loadFunction(name);
    const res = await call(handler, post({ type: 'INSERT', record: {}, title: 't', body: 'b' }, { 'x-webhook-secret': 'webhook-secreto' }));
    expect(res.status).not.toBe(401);
    vi.unstubAllGlobals();
  });

  it.each(webhooks)('%s rechaza todo si WEBHOOK_SECRET no está configurado (fail-closed)', async (name) => {
    const handler = await loadFunction(name, { ...BASE_ENV, WEBHOOK_SECRET: undefined });
    expect((await call(handler, post({}, { 'x-webhook-secret': '' }))).status).toBe(401);
    expect((await call(handler, post({}, { 'x-webhook-secret': 'undefined' }))).status).toBe(401);
  });

  it.each(['task-scheduler', 'daily-expiration-check'])('%s solo acepta el secreto del cron o la service role', async (name) => {
    const handler = await loadFunction(name);
    expect((await call(handler, post({}))).status).toBe(401);
    expect((await call(handler, post({}, { 'x-cron-secret': 'otro' }))).status).toBe(401);
    expect((await call(handler, post({}, as('super')))).status).toBe(401); // una sesión no basta
    expect((await call(handler, post({}, { 'x-webhook-secret': 'webhook-secreto' }))).status).toBe(401);
    expect(writes()).toEqual([]);
  });
});

// ─── create-user ──────────────────────────────────────────────────────────────
describe('create-user', () => {
  const body = (extra: Record<string, unknown> = {}) => ({ companyId: C1, name: 'Nuevo', username: 'nuevo', password: PASS, ...extra });

  it('sin sesión o con sesión falsa: 401', async () => {
    const h = await loadFunction('create-user');
    expect((await call(h, post(body()))).status).toBe(401);
    expect((await call(h, post(body(), bearer('inventado')))).status).toBe(401);
    expect(writes()).toEqual([]);
  });

  it('un técnico no crea usuarios', async () => {
    const res = await call(await loadFunction('create-user'), post(body(), as('tech')));
    expect(res.status).toBe(403);
    expect(writes()).toEqual([]);
  });

  it('un admin no crea usuarios en otra empresa', async () => {
    const res = await call(await loadFunction('create-user'), post(body({ companyId: C2 }), as('admin')));
    expect(res.status).toBe(403);
    expect(writes()).toEqual([]);
  });

  it.each(['super_admin', 'developer'])('un admin no asigna el rol %s', async (role) => {
    const res = await call(await loadFunction('create-user'), post(body({ role }), as('admin')));
    expect(res.status).toBe(403);
    expect(writes()).toEqual([]);
  });

  it('un admin crea en su empresa: cuenta de Auth y fila vinculada', async () => {
    const res = await call(await loadFunction('create-user'), post(body({ role: 'technician' }), as('admin')));
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ ok: true, email: 'nuevo@navas.com' });
    expect(writes()[0]).toBe('auth.createUser:nuevo@navas.com');
    expect(writes()[1]).toMatch(new RegExp(`^insert:users:.*"company_id":"${C1}".*"role":"technician"`));
  });

  it('el super_admin puede crear en cualquier empresa', async () => {
    const res = await call(await loadFunction('create-user'), post(body({ companyId: C2, role: 'admin' }), as('super')));
    expect(res.status).toBe(200);
  });
});

// ─── create-company y delete-company ──────────────────────────────────────────
describe('create-company', () => {
  it.each(['admin', 'dev', 'tech'] as const)('%s no crea empresas', async (who) => {
    const res = await call(await loadFunction('create-company'), post({ companyName: 'X', username: 'x', password: PASS }, as(who)));
    expect(res.status).toBe(403);
    expect(writes()).toEqual([]);
  });

  it('el super_admin sí', async () => {
    const res = await call(await loadFunction('create-company'), post({ companyName: 'Nueva SAS', username: 'nueva_admin', password: PASS }, as('super')));
    expect(res.status).toBe(200);
    expect(writes()[0]).toMatch(/^insert:companies:/);
  });
});

describe('delete-company', () => {
  const plan = { company_name: 'Hoteles Caribe', has_super_admin: false, auth_ids: ['a-other'], objects: [{ bucket: 'order-photos', name: `${C2}/a.png` }] };

  beforeEach(() => {
    db.rpc.admin_company_purge_plan = () => ({ data: plan });
  });

  it.each(['admin', 'dev'] as const)('%s no borra empresas', async (who) => {
    const res = await call(await loadFunction('delete-company'), post({ companyId: C2, confirmName: 'Hoteles Caribe' }, as(who)));
    expect(res.status).toBe(403);
    expect(writes()).toEqual([]);
  });

  it('exige escribir el nombre exacto', async () => {
    const res = await call(await loadFunction('delete-company'), post({ companyId: C2, confirmName: 'Hoteles' }, as('super')));
    expect(res.status).toBe(400);
    expect(writes()).toEqual(['rpc:admin_company_purge_plan']);
  });

  it('el super_admin no puede borrar su propia empresa', async () => {
    const res = await call(await loadFunction('delete-company'), post({ companyId: C1, confirmName: 'x' }, as('super')));
    expect(res.status).toBe(400);
    expect(writes()).toEqual([]);
  });

  it('con todo en regla borra filas, archivos y cuentas y deja auditoría', async () => {
    const res = await call(await loadFunction('delete-company'), post({ companyId: C2, confirmName: 'Hoteles Caribe' }, as('super')));
    expect(res.status).toBe(200);
    expect(writes()).toEqual([
      'rpc:admin_company_purge_plan',
      'rpc:admin_delete_company_rows',
      'storage.remove:order-photos:1',
      'auth.deleteUser:a-other',
      'rpc:admin_log_action',
    ]);
  });
});

// ─── update-user-password ─────────────────────────────────────────────────────
describe('update-user-password', () => {
  it('sin sesión: 401', async () => {
    const res = await call(await loadFunction('update-user-password'), post({ newPassword: PASS }));
    expect(res.status).toBe(401);
  });

  it('cada usuario cambia su propia clave', async () => {
    const res = await call(await loadFunction('update-user-password'), post({ newPassword: PASS }, as('tech')));
    expect(res.status).toBe(200);
    expect(writes()[0]).toBe('auth.updateUserById:a-tech');
  });

  it('con la clave actual equivocada no la cambia', async () => {
    db.passwords['tecnico@navas.com'] = fakePass('actual');
    const res = await call(await loadFunction('update-user-password'), post({ newPassword: PASS, currentPassword: fakePass('equivocada') }, as('tech')));
    expect(res.status).toBe(403);
    expect(writes()).toEqual([]);
  });

  it('un técnico no resetea a otro usuario', async () => {
    const res = await call(await loadFunction('update-user-password'), post({ userId: 'u-admin', newPassword: PASS }, as('tech')));
    expect(res.status).toBe(403);
    expect(writes()).toEqual([]);
  });

  it('un admin resetea a un técnico de su empresa', async () => {
    const res = await call(await loadFunction('update-user-password'), post({ userId: 'u-tech', newPassword: PASS }, as('admin')));
    expect(res.status).toBe(200);
    expect(writes()[0]).toBe('auth.updateUserById:a-tech');
  });

  it('un admin no resetea a alguien de otra empresa', async () => {
    const res = await call(await loadFunction('update-user-password'), post({ userId: 'u-other', newPassword: PASS }, as('admin')));
    expect(res.status).toBe(403);
    expect(writes()).toEqual([]);
  });

  it.each([['super', 'u-super'], ['dev', 'u-dev']] as const)('un admin no resetea la cuenta protegida de %s', async (_who, id) => {
    const res = await call(await loadFunction('update-user-password'), post({ userId: id, newPassword: PASS }, as('admin')));
    expect(res.status).toBe(403);
    expect(writes()).toEqual([]);
  });

  it('el super_admin sí puede resetear a un developer', async () => {
    const res = await call(await loadFunction('update-user-password'), post({ userId: 'u-dev', newPassword: PASS }, as('super')));
    expect(res.status).toBe(200);
    expect(writes()[0]).toBe('auth.updateUserById:a-dev');
  });
});

// ─── Recuperación de clave (públicas) ────────────────────────────────────────
describe('request-password-reset', () => {
  beforeEach(() => {
    for (const u of db.tables.users) u.email = `${u.username}@correo.test`;
    db.tables.users.push({ id: 'u-x', username: 'plXadmin', email: 'x@correo.test', company_id: C1 });
  });

  it('responde igual exista o no el usuario (no revela cuentas)', async () => {
    const h = await loadFunction('request-password-reset');
    const unknown = await call(h, post({ username: 'no-existe' }));
    expect(unknown).toMatchObject({ status: 200, json: { ok: true } });
    expect(writes()).toEqual([]);
    const known = await call(h, post({ username: 'tecnico' }));
    expect(known).toMatchObject({ status: 200, json: { ok: true } });
    expect(writes().some(w => w.startsWith('insert:password_reset_tokens:{"user_id":"u-tech"'))).toBe(true);
  });

  it('guarda el token solo hasheado', async () => {
    await call(await loadFunction('request-password-reset'), post({ username: 'tecnico' }));
    const row = db.tables.password_reset_tokens.at(-1)!;
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.keys(row)).not.toContain('token');
  });

  it('los comodines de LIKE no encuentran a otro usuario', async () => {
    const h = await loadFunction('request-password-reset');
    await call(h, post({ username: 'pl_admin' }));
    const target = () => db.tables.password_reset_tokens?.map(r => r.user_id) ?? [];
    expect(target()).toEqual(['u-admin']);

    for (const username of ['%', 'pl%', '_ecnico', '*']) {
      expect((await call(h, post({ username }))).json).toEqual({ ok: true });
    }
    expect(target()).toEqual(['u-admin']);
  });
});

describe('reset-password-with-token', () => {
  it('un token desconocido no cambia ninguna clave', async () => {
    const res = await call(await loadFunction('reset-password-with-token'), post({ token: 'inventado', newPassword: PASS }));
    expect(res.status).toBe(400);
    expect(writes()).toEqual([]);
  });

  it('un token válido sirve una sola vez', async () => {
    const h = await loadFunction('request-password-reset');
    db.tables.users.find(u => u.id === 'u-tech')!.email = 't@correo.test';
    let link = '';
    vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      const m = /token=([0-9a-f]+)/.exec(String(args[0]));
      if (m) link = m[1];
    });
    await call(h, post({ username: 'tecnico' }));
    expect(link).toMatch(/^[0-9a-f]{64}$/);

    const reset = await loadFunction('reset-password-with-token');
    const ok = await call(reset, post({ token: link, newPassword: PASS }));
    expect(ok.status).toBe(200);
    expect(writes()).toContain('auth.updateUserById:a-tech');

    const again = await call(reset, post({ token: link, newPassword: fakePass('otra') }));
    expect(again.status).toBe(400);

  });

  it('un token vencido no cambia la clave', async () => {
    const raw = 'a'.repeat(64);
    db.tables.password_reset_tokens = [{
      id: 'old', user_id: 'u-tech', used: false, expires_at: '2000-01-01T00:00:00Z',
      token_hash: createHash('sha256').update(raw).digest('hex'),
    }];
    const res = await call(await loadFunction('reset-password-with-token'), post({ token: raw, newPassword: PASS }));
    expect(res.status).toBe(410);
    expect(writes().some(w => w.startsWith('auth.'))).toBe(false);
  });
});
