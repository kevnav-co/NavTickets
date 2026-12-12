// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

type DbError = { message: string; code?: string; status: number } | null;

const state = {
  isOnline: true,
  calls: [] as string[],
  /** Respuesta de la base por operación (`create:o1`); por defecto, éxito. */
  errors: new Map<string, DbError>(),
  throwOn: new Set<string>(),
};

vi.mock('./useConnectivityStatus', () => ({
  // La PWA instalada informa «Híbrido»: el hook debe guiarse por isOnline.
  useConnectivityStatus: () => ({ isOnline: state.isOnline, text: state.isOnline ? 'Híbrido' : 'Offline' }),
}));

vi.mock('../services/supabase', () => {
  const respond = (key: string) => {
    state.calls.push(key);
    if (state.throwOn.has(key)) return Promise.reject(new Error('socket cerrado'));
    const failure = state.errors.get(key);
    // Como supabase-js: `status` HTTP aparte del error (0 si fetch falló).
    return Promise.resolve(failure
      ? { error: { message: failure.message, code: failure.code }, status: failure.status }
      : { error: null, status: 204 });
  };
  const from = (table: string) => ({
    upsert: (row: { id: string }, opts: { onConflict: string }) =>
      respond(`create:${table}:${row.id}:${opts.onConflict}`),
    update: (row: Record<string, unknown>) => ({
      eq: (_col: string, id: string) => respond(`update:${table}:${id}:${Object.keys(row).join(',')}`),
    }),
    delete: () => ({ eq: (_col: string, id: string) => respond(`delete:${table}:${id}`) }),
  });
  return { supabase: { from }, isSupabaseConfigured: () => true };
});

import { offlineCache } from './useOfflineCache';
import { useSyncManager, isTransientError } from './useSyncManager';

type Api = ReturnType<typeof useSyncManager>;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let api!: Api;

function Probe({ enabled }: { enabled: boolean }) {
  api = useSyncManager(enabled);
  return null;
}

const mount = async (enabled = true) => {
  root = createRoot(document.createElement('div'));
  await act(async () => root!.render(<Probe enabled={enabled} />));
  return () => api;
};

/** Vuelve a renderizar el mismo componente (p. ej. tras cambiar la conectividad). */
const rerender = async (enabled = true) => {
  await act(async () => root!.render(<Probe enabled={enabled} />));
};

/** Deja correr las promesas pendientes (IndexedDB usa setImmediate, que no se simula). */
const flush = async () => {
  for (let i = 0; i < 20; i++) await act(() => new Promise(r => setImmediate(r)));
};

const clearQueue = async () => {
  for (const w of await offlineCache.getPendingWrites()) await offlineCache.removePendingWrite(w.id!);
};

describe('isTransientError', () => {
  it('con el status HTTP: red, 408, 429 y 5xx son pasajeros; un 4xx de la pasarela no', () => {
    expect(isTransientError({ code: '' }, 0)).toBe(true);
    expect(isTransientError({ code: '' }, 503)).toBe(true);
    expect(isTransientError({ code: '57014' }, 500)).toBe(true); // statement timeout
    expect(isTransientError({ code: '' }, 429)).toBe(true);
    expect(isTransientError({ code: 'PGRST303' }, 401)).toBe(true);
    expect(isTransientError({ code: '42501' }, 403)).toBe(false);
    // 413 de la pasarela sin código: reintentarlo para siempre taparía la cola.
    expect(isTransientError({}, 413)).toBe(false);
  });

  it('sin status, decide la ausencia de código', () => {
    expect(isTransientError({ message: 'TypeError: Failed to fetch', code: '' } as never)).toBe(true);
    expect(isTransientError({ message: 'Bad gateway' } as never)).toBe(true);
    expect(isTransientError({ message: 'JWT expired', code: 'PGRST303' } as never)).toBe(true);
    expect(isTransientError({ message: 'RLS', code: '42501' } as never)).toBe(false);
    expect(isTransientError({ message: 'duplicada', code: '23505' } as never)).toBe(false);
    expect(isTransientError(null)).toBe(false);
  });
});

describe('useSyncManager', () => {
  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    state.isOnline = true;
    state.calls = [];
    state.errors.clear();
    state.throwOn.clear();
    await clearQueue();
  });

  afterEach(async () => {
    await act(async () => root?.unmount());
    root = null;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('drena la cola en orden: create con upsert por id, update y delete por id', async () => {
    await offlineCache.enqueueWrite('orders', 'create', 'o1', { id: 'o1', serviceName: 'MTTO' });
    await offlineCache.enqueueWrite('orders', 'update', 'o1', { serviceName: 'MTTO 2' });
    await offlineCache.enqueueWrite('orders', 'delete', 'o1', {});
    const api = await mount();
    await act(() => api().triggerSync());

    expect(state.calls).toEqual([
      'create:orders:o1:id',
      'update:orders:o1:service_name',
      'delete:orders:o1',
    ]);
    expect(await offlineCache.getPendingWrites()).toEqual([]);
    expect(api().lastSyncResult).toBe('success');
    expect(api().pendingCount).toBe(0);
  });

  it('al abrir la app con cola de una sesión anterior la sincroniza sola (también con «Híbrido»)', async () => {
    await offlineCache.enqueueWrite('tasks', 'update', 't1', { title: 'x' });
    await mount();
    await flush(); // el conteo inicial lee la cola
    expect(state.calls).toEqual([]);

    await act(async () => { vi.advanceTimersByTime(5000); });
    await flush();
    expect(state.calls).toEqual(['update:tasks:t1:title']);
    expect(await offlineCache.getPendingWrites()).toEqual([]);
  });

  it('al reconectar sincroniza aunque el conteo aún no se haya actualizado', async () => {
    state.isOnline = false;
    await mount();
    await flush();
    // Se encola sin que el hook se entere (lo hace useSupabaseActions).
    await offlineCache.enqueueWrite('orders', 'update', 'o9', { status: 'Cerrado' });

    state.isOnline = true;
    await rerender();
    await act(async () => { vi.advanceTimersByTime(2999); });
    expect(state.calls).toEqual([]); // espera a que la conexión se estabilice
    await act(async () => { vi.advanceTimersByTime(1); });
    await flush();
    expect(state.calls).toEqual(['update:orders:o9:status']);
    expect(api.pendingCount).toBe(0);
  });

  it('sin conexión no intenta nada', async () => {
    state.isOnline = false;
    await offlineCache.enqueueWrite('orders', 'update', 'o1', { status: 'Cerrado' });
    const api = await mount();
    await act(() => api().triggerSync());
    await act(async () => { vi.advanceTimersByTime(10_000); });
    await flush();
    expect(state.calls).toEqual([]);
    expect((await offlineCache.getPendingWrites()).length).toBe(1);
  });

  it('desactivado (sin sesión) no lee la cola ni sincroniza', async () => {
    await offlineCache.enqueueWrite('orders', 'update', 'o1', { status: 'Cerrado' });
    const api = await mount(false);
    await act(async () => { vi.advanceTimersByTime(10_000); });
    await flush();
    expect(state.calls).toEqual([]);
    expect(api().pendingCount).toBe(0);
  });

  it('un fallo de red corta el lote sin gastar reintentos ni saltarse el orden', async () => {
    await offlineCache.enqueueWrite('orders', 'create', 'o1', { id: 'o1' });
    await offlineCache.enqueueWrite('orders', 'update', 'o1', { status: 'En Progreso' });
    state.errors.set('create:orders:o1:id', { message: 'TypeError: Failed to fetch', code: '', status: 0 });
    const api = await mount();
    await act(() => api().triggerSync());

    expect(state.calls).toEqual(['create:orders:o1:id']); // el update no se intenta antes del create
    const pending = await offlineCache.getPendingWrites();
    expect(pending.map(w => [w.action, w.retries])).toEqual([['create', 0], ['update', 0]]);
    expect(api().lastSyncResult).toBe('failed');
  });

  it('una excepción de red también corta el lote', async () => {
    await offlineCache.enqueueWrite('orders', 'delete', 'o1', {});
    await offlineCache.enqueueWrite('orders', 'delete', 'o2', {});
    state.throwOn.add('delete:orders:o1');
    const api = await mount();
    await act(() => api().triggerSync());
    expect(state.calls).toEqual(['delete:orders:o1']);
    expect((await offlineCache.getPendingWrites()).length).toBe(2);
  });

  it('un rechazo de la base gasta un reintento, sigue con las demás y la descarta al cuarto intento', async () => {
    await offlineCache.enqueueWrite('orders', 'update', 'bad', { status: 'x' });
    await offlineCache.enqueueWrite('orders', 'update', 'ok', { status: 'Cerrado' });
    state.errors.set('update:orders:bad:status', { message: 'violates row-level security', code: '42501', status: 403 });
    const api = await mount();

    await act(() => api().triggerSync());
    expect(state.calls).toEqual(['update:orders:bad:status', 'update:orders:ok:status']);
    expect(api().lastSyncResult).toBe('partial');
    expect((await offlineCache.getPendingWrites()).map(w => [w.docId, w.retries])).toEqual([['bad', 1]]);

    await act(() => api().triggerSync());
    await act(() => api().triggerSync());
    expect((await offlineCache.getPendingWrites()).map(w => w.retries)).toEqual([3]);
    expect(api().lastSyncResult).toBe('failed');

    await act(() => api().triggerSync()); // cuarto intento: se descarta
    expect(await offlineCache.getPendingWrites()).toEqual([]);
  });
});
