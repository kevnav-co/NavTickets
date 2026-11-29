// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeAll } from 'vitest';
import { cacheOwnerKey, offlineCache } from './useOfflineCache';

const A = cacheOwnerKey('user-a', 'company-1')!;
const B = cacheOwnerKey('user-b', 'company-2')!;
const SUPER_PREVIEW = cacheOwnerKey('user-a', 'company-2')!;

const ids = async (collection: string) => (await offlineCache.getAll<{ id: string }>(collection)).map(d => d.id).sort();

describe('dueño de la caché sin conexión', () => {
  beforeAll(async () => {
    localStorage.clear();
    // Datos guardados antes de existir la marca de dueño (versión anterior de la app).
    offlineCache.setOwner(null);
    await offlineCache.setAll('clients', [{ id: 'c-legacy', name: 'Cliente viejo' }]);
    await offlineCache.enqueueWrite('orders', 'update', 'o-legacy', { status: 'Cerrado' });
  });

  it('el primer usuario hereda la caché y la cola sin dueño', async () => {
    offlineCache.setOwner(A);
    expect(await ids('clients')).toEqual(['c-legacy']);
    await offlineCache.ownerSettled();
    expect(await ids('clients')).toEqual(['c-legacy']);
    expect((await offlineCache.getPendingWrites()).map(w => w.docId)).toEqual(['o-legacy']);
  });

  it('otro usuario de otra empresa no ve nada del anterior', async () => {
    await offlineCache.setAll('orders', [{ id: 'o-a1' }]);
    offlineCache.setOwner(B);
    expect(await ids('clients')).toEqual([]);
    expect(await ids('orders')).toEqual([]);
    expect(await offlineCache.get('clients', 'c-legacy')).toBeNull();
    expect(await offlineCache.getMany('orders', ['o-a1'])).toEqual([]);
    expect(await offlineCache.hasData('clients')).toBe(false);
    await offlineCache.ownerSettled();
    expect((await offlineCache.getStats()).totalEntries).toBe(0);
  });

  it('las escrituras pendientes de A esperan a que A vuelva', async () => {
    await offlineCache.enqueueWrite('clients', 'create', 'c-b1', { id: 'c-b1' });
    expect((await offlineCache.getPendingWrites()).map(w => w.docId)).toEqual(['c-b1']);
    expect(await offlineCache.getPendingCountByCollection()).toEqual({ clients: 1 });

    offlineCache.setOwner(A);
    await offlineCache.ownerSettled();
    expect((await offlineCache.getPendingWrites()).map(w => w.docId)).toEqual(['o-legacy']);
  });

  it('la vista previa del super_admin en otra empresa es otro dueño', async () => {
    await offlineCache.set('clients', 'c-a2', { id: 'c-a2' });
    offlineCache.setOwner(SUPER_PREVIEW);
    expect(await ids('clients')).toEqual([]);
    await offlineCache.set('clients', 'c-prev', { id: 'c-prev' });
    expect(await ids('clients')).toEqual(['c-prev']);
  });

  it('sin perfil cargado (sin conexión) usa el último dueño registrado', async () => {
    await offlineCache.ownerSettled();
    offlineCache.setOwner(null);
    expect(offlineCache.getOwner()).toBe(SUPER_PREVIEW);
    expect(await ids('clients')).toEqual(['c-prev']);
  });

  it('cacheOwnerKey exige usuario y empresa', () => {
    expect(cacheOwnerKey('u', null)).toBeNull();
    expect(cacheOwnerKey(undefined, 'c')).toBeNull();
    expect(cacheOwnerKey('u', 'c')).toBe('u:c');
  });
});
