import { describe, it, expect, vi, beforeEach } from 'vitest';

const token = vi.fn<() => Promise<string | null>>();
vi.mock('./supabase', () => ({ authAccessToken: () => token() }));
vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co');

import { callEdgeFunction, EdgeFunctionError } from './edgeFunctions';

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  token.mockResolvedValue('tok-123');
});
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('callEdgeFunction', () => {
  it('envía el token de la sesión y devuelve el JSON', async () => {
    fetchMock.mockResolvedValue(json(200, { ok: true, userId: 'u1' }));
    const r = await callEdgeFunction<{ userId: string }>('create-user', { username: 'x' });
    expect(r.userId).toBe('u1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://abc.supabase.co/functions/v1/create-user');
    expect(init.headers.Authorization).toBe('Bearer tok-123');
    expect(JSON.parse(init.body)).toEqual({ username: 'x' });
  });

  it('usa el mensaje de error del servidor', async () => {
    fetchMock.mockResolvedValue(json(403, { error: 'Se requiere rol super_admin' }));
    await expect(callEdgeFunction('delete-company', {})).rejects.toMatchObject({
      name: 'EdgeFunctionError', status: 403, message: 'Se requiere rol super_admin',
    });
  });

  it('sin mensaje del servidor usa el de respaldo o el código HTTP', async () => {
    fetchMock.mockResolvedValue(new Response('boom', { status: 500 }));
    await expect(callEdgeFunction('x', {}, { fallbackError: 'No se pudo crear' })).rejects.toThrow('No se pudo crear');
    fetchMock.mockResolvedValue(new Response('boom', { status: 502 }));
    await expect(callEdgeFunction('x', {})).rejects.toThrow('HTTP 502');
  });

  it('sin sesión no llama a la red', async () => {
    token.mockResolvedValue(null);
    await expect(callEdgeFunction('x', {})).rejects.toBeInstanceOf(EdgeFunctionError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('un fallo de red se explica al usuario', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(callEdgeFunction('x', {})).rejects.toThrow('No se pudo conectar con el servidor');
  });
});
