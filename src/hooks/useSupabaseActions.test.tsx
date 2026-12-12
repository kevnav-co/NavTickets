// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const state = {
  isOnline: true,
  configured: true,
  calls: [] as Array<{ op: string; table: string; payload?: unknown; id?: string }>,
  error: null as { message: string } | null,
};

vi.mock('./useConnectivityStatus', () => ({
  useConnectivityStatus: () => ({ isOnline: state.isOnline }),
}));

vi.mock('../services/supabase', () => {
  const from = (table: string) => ({
    insert: (payload: Record<string, unknown>) => ({
      select: () => ({
        single: async () => {
          state.calls.push({ op: 'insert', table, payload });
          return state.error
            ? { data: null, error: state.error }
            : { data: { ...payload, id: 'srv-1', created_at: '2026-12-11T10:00:00Z' }, error: null };
        },
      }),
    }),
    update: (payload: unknown) => ({
      eq: async (_c: string, id: string) => {
        state.calls.push({ op: 'update', table, payload, id });
        return { error: state.error };
      },
    }),
    delete: () => ({
      eq: async (_c: string, id: string) => {
        state.calls.push({ op: 'delete', table, id });
        return { error: state.error };
      },
    }),
  });
  return { supabase: { from }, isSupabaseConfigured: () => state.configured };
});

import { offlineCache, onLocalCacheChange } from './useOfflineCache';
import { useSupabaseActions } from './useSupabaseActions';

type Api = ReturnType<typeof useSupabaseActions>;

const mount = (options?: { forceOffline?: boolean }) => {
  let api!: Api;
  function Probe() {
    api = useSupabaseActions(options);
    return null;
  }
  act(() => createRoot(document.createElement('div')).render(<Probe />));
  return api;
};

describe('useSupabaseActions', () => {
  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    state.isOnline = true;
    state.configured = true;
    state.calls = [];
    state.error = null;
    for (const w of await offlineCache.getPendingWrites()) await offlineCache.removePendingWrite(w.id!);
  });

  describe('con conexión', () => {
    it('addItem inserta en snake_case, devuelve camelCase y guarda en la caché', async () => {
      const api = mount();
      const res = await api.addItem('orders', { companyId: 'c1', serviceName: 'MTTO', equipmentIds: ['e1'] });

      expect(state.calls).toEqual([
        { op: 'insert', table: 'orders', payload: { company_id: 'c1', service_name: 'MTTO', equipment_ids: ['e1'] } },
      ]);
      expect(res.error).toBeNull();
      expect(res.data).toMatchObject({ id: 'srv-1', companyId: 'c1', serviceName: 'MTTO', createdAt: '2026-12-11T10:00:00Z' });
      // Los arreglos van a JSONB tal cual, sin JSON.stringify.
      expect(res.data.equipmentIds).toEqual(['e1']);
      expect(await offlineCache.get('orders', 'srv-1')).toMatchObject({ serviceName: 'MTTO' });
    });

    it('addItem usa la tabla indicada cuando difiere de la colección', async () => {
      const api = mount();
      await api.addItem('items', { name: 'Filtro' }, 'inventory_items');
      expect(state.calls[0].table).toBe('inventory_items');
    });

    it('addItem devuelve el mensaje de error de la base sin lanzar', async () => {
      state.error = { message: 'new row violates row-level security policy' };
      const api = mount();
      const res = await api.addItem('orders', { serviceName: 'x' });
      expect(res).toEqual({ data: null, error: 'new row violates row-level security policy' });
    });

    it('updateItem actualiza por id y mezcla el cambio en la caché', async () => {
      await offlineCache.set('orders', 'o1', { id: 'o1', status: 'Pendiente', serviceName: 'MTTO' });
      const api = mount();
      const res = await api.updateItem('orders', 'o1', { status: 'En Progreso' });
      expect(res.error).toBeNull();
      expect(state.calls).toEqual([{ op: 'update', table: 'orders', payload: { status: 'En Progreso' }, id: 'o1' }]);
      expect(await offlineCache.get('orders', 'o1')).toEqual({ id: 'o1', status: 'En Progreso', serviceName: 'MTTO' });
    });

    it('si la base rechaza el update, la caché no cambia', async () => {
      await offlineCache.set('orders', 'o1', { id: 'o1', status: 'Pendiente' });
      state.error = { message: 'permiso denegado' };
      const api = mount();
      const res = await api.updateItem('orders', 'o1', { status: 'Cerrado' });
      expect(res.error).toBe('permiso denegado');
      expect(await offlineCache.get('orders', 'o1')).toEqual({ id: 'o1', status: 'Pendiente' });
    });

    it('deleteItem borra por id y quita el registro de la caché', async () => {
      await offlineCache.set('tasks', 't1', { id: 't1' });
      const api = mount();
      expect(await api.deleteItem('tasks', 't1')).toEqual({ error: null });
      expect(state.calls).toEqual([{ op: 'delete', table: 'tasks', id: 't1' }]);
      expect(await offlineCache.get('tasks', 't1')).toBeNull();
    });
  });

  describe('sin conexión', () => {
    beforeEach(() => {
      state.isOnline = false;
    });

    it('addItem encola un create con un UUID del cliente dentro de los datos', async () => {
      const api = mount();
      const res = await api.addItem('orders', { companyId: 'c1', serviceName: 'MTTO' });

      expect(state.calls).toEqual([]);
      expect(res.error).toBeNull();
      expect(res.data.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      const [write] = await offlineCache.getPendingWrites();
      expect(write).toMatchObject({ collection: 'orders', action: 'create', docId: res.data.id });
      // El id viaja dentro de los datos: el upsert del sync lo reutiliza y no duplica.
      expect(write.data).toEqual({ companyId: 'c1', serviceName: 'MTTO', id: res.data.id });
    });

    it('updateItem encola y actualiza la caché al momento', async () => {
      await offlineCache.set('orders', 'o1', { id: 'o1', status: 'Pendiente' });
      const api = mount();
      await api.updateItem('orders', 'o1', { status: 'Cerrado' });
      expect(state.calls).toEqual([]);
      expect(await offlineCache.get('orders', 'o1')).toEqual({ id: 'o1', status: 'Cerrado' });
      expect((await offlineCache.getPendingWrites()).map(w => [w.action, w.docId, w.data])).toEqual([
        ['update', 'o1', { status: 'Cerrado' }],
      ]);
    });

    it('deleteItem encola y quita el registro de la caché', async () => {
      await offlineCache.set('orders', 'o1', { id: 'o1' });
      const api = mount();
      await api.deleteItem('orders', 'o1');
      expect(await offlineCache.get('orders', 'o1')).toBeNull();
      expect((await offlineCache.getPendingWrites()).map(w => [w.action, w.docId])).toEqual([['delete', 'o1']]);
    });

    it('addItem guarda el registro nuevo en la caché para que se vea sin conexión', async () => {
      const api = mount();
      const res = await api.addItem('clients', { companyId: 'c1', name: 'Cliente nuevo' });
      expect(await offlineCache.get('clients', res.data.id)).toEqual({ companyId: 'c1', name: 'Cliente nuevo', id: res.data.id });
    });

    it('cada escritura sin conexión avisa de qué colección cambió en la caché', async () => {
      await offlineCache.set('orders', 'o1', { id: 'o1', status: 'Pendiente' });
      const changed: string[] = [];
      const stop = onLocalCacheChange((collection) => changed.push(collection));
      const api = mount();
      await api.addItem('clients', { companyId: 'c1', name: 'X' });
      await api.updateItem('orders', 'o1', { status: 'En Progreso' });
      await api.deleteItem('orders', 'o1');
      stop();
      await api.updateItem('orders', 'o1', { status: 'Cerrado' });
      expect(changed).toEqual(['clients', 'orders', 'orders']);
    });

    it('forceOffline encola aunque haya conexión', async () => {
      state.isOnline = true;
      const api = mount({ forceOffline: true });
      await api.updateItem('orders', 'o1', { status: 'Cerrado' });
      expect(state.calls).toEqual([]);
      expect((await offlineCache.getPendingWrites()).length).toBe(1);
    });
  });

  it('sin Supabase configurado no toca la base ni la cola', async () => {
    state.configured = false;
    const api = mount();
    expect(await api.addItem('orders', {})).toEqual({ data: null, error: 'Supabase no está configurado' });
    expect(await api.updateItem('orders', 'o1', {})).toEqual({ error: 'Supabase no está configurado' });
    expect(await api.deleteItem('orders', 'o1')).toEqual({ error: 'Supabase no está configurado' });
    expect(state.calls).toEqual([]);
    expect(await offlineCache.getPendingWrites()).toEqual([]);
  });
});
