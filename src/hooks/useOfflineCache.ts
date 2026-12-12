import type { Dexie as DexieType, Table } from 'dexie';

// ─── Tipos para el caché offline ──────────────────────────────────────────────

export interface CachedDocument {
  id: string;
  collection: string;       // 'clients' | 'equipment' | 'orders' | etc.
  data: any;                // El documento completo en camelCase
  updatedAt: number;        // Timestamp de última sincronización
  size?: number;            // Tamaño aproximado en bytes (para eviction)
  /** `${userId}:${companyId}` de quien lo guardó (ver «Dueño de la caché»). Sin él: dato anterior a esta marca. */
  owner?: string;
}

export interface PendingWrite {
  id?: number;
  collection: string;
  action: 'create' | 'update' | 'delete';
  docId: string;            // ID del documento (vacío para creates)
  data: any;                // Datos a escribir
  createdAt: number;        // Timestamp de cuando se encoló
  retries: number;          // Intentos de sincronización
  lastError?: string;       // Último error al sincronizar
  priority?: number;        // Prioridad (menor = más urgente)
  /** Quién la encoló: solo se envía con la sesión de ese mismo usuario y empresa. */
  owner?: string;
}

// ─── Base de datos IndexedDB ──────────────────────────────────────────────────

type NavTicketDB = DexieType & {
  cache: Table<CachedDocument, string>;
  pendingWrites: Table<PendingWrite, number>;
};

// Dexie pesa unos noventa kilobytes y antes se cargaba con la aplicación, es
// decir ya en la pantalla de inicio de sesión, donde todavía no hay nada que
// cachear. Declarar la base extendiendo su clase obligaba a tenerlo presente al
// evaluar el módulo; pidiéndolo aquí, la primera vez que alguien toca la caché,
// viaja solo cuando hace falta. La promesa se guarda para que varias llamadas
// simultáneas compartan una única instancia.
let dbPromise: Promise<NavTicketDB> | null = null;

function getDb(): Promise<NavTicketDB> {
  if (!dbPromise) {
    dbPromise = import('dexie').then(({ default: Dexie }) => {
      const db = new Dexie('NavTicketOffline') as NavTicketDB;
      db.version(1).stores({
        // Usamos [collection+id] como clave compuesta para queries eficientes
        cache: 'id, collection, [collection+id], updatedAt, size',
        pendingWrites: '++id, collection, createdAt, priority',
      });
      return db;
    });
  }
  return dbPromise;
}

// ─── Dueño de la caché ────────────────────────────────────────────────────────
// La caché y la cola de escrituras viven en el navegador, no en la sesión. Sin
// marcar de quién es cada dato, otro usuario que entrara en el mismo dispositivo
// (o el super_admin al cambiar de empresa en la vista previa) vería sin conexión
// los datos de la empresa anterior, y la cola intentaría enviar con su sesión lo
// que encoló otra persona. Cada registro guarda `owner` = `${userId}:${companyId}`
// y solo se lee o se envía lo del dueño actual. El dueño lo fija DataContext de
// forma síncrona antes de que las consultas lean la caché.
//
// Datos sin dueño (guardados antes de esta marca): si en este navegador nunca se
// registró un dueño, son del primero que entra y se le asignan; así un técnico
// sin conexión no se queda sin sus datos al actualizar la app.

const OWNER_STORAGE_KEY = 'nt_cache_owner';
let currentOwner: string | null = null;
let adoptLegacy = false;
let lastPurge: Promise<void> = Promise.resolve();

function readStoredOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Clave de dueño para un usuario en una empresa; null si falta alguno. */
export function cacheOwnerKey(userId?: string | null, companyId?: string | null): string | null {
  return userId && companyId ? `${userId}:${companyId}` : null;
}

function belongsToCurrent(owner: string | undefined): boolean {
  if (owner === undefined) return adoptLegacy || currentOwner === null;
  return owner === currentOwner;
}

/** Borra lo de otros dueños y asigna lo heredado sin dueño (si corresponde). */
async function purgeForeignEntries(owner: string, adopt: boolean): Promise<void> {
  try {
    const db = await getDb();
    await db.transaction('rw', db.cache, db.pendingWrites, async () => {
      const foreign = await db.cache.filter(d => (d.owner === undefined ? !adopt : d.owner !== owner)).primaryKeys();
      if (foreign.length > 0) await db.cache.bulkDelete(foreign);
      if (adopt) {
        await db.cache.filter(d => d.owner === undefined).modify({ owner });
        await db.pendingWrites.filter(w => w.owner === undefined).modify({ owner });
      }
      // Las escrituras pendientes de otros dueños se conservan: se envían cuando ese
      // usuario vuelva a entrar con su sesión.
    });
    if (adopt && currentOwner === owner) adoptLegacy = false;
  } catch (err) {
    console.warn('[OfflineCache] Error separando la caché por dueño:', err);
  }
}

// ─── Aviso de cambios locales ────────────────────────────────────────────────
//
// Una escritura sin conexión cambia la caché, pero las consultas solo la leían al
// perder la conexión, así que la pantalla seguía mostrando el dato viejo (el
// técnico pulsaba «Iniciar» y la orden no cambiaba). Las escrituras locales avisan
// aquí qué colección cambió y `useSupabaseQuery` la vuelve a leer.

type LocalCacheListener = (collection: string) => void;
const localCacheListeners = new Set<LocalCacheListener>();

/** Suscribe a los cambios locales de la caché; devuelve la función para darse de baja. */
export function onLocalCacheChange(listener: LocalCacheListener): () => void {
  localCacheListeners.add(listener);
  return () => {
    localCacheListeners.delete(listener);
  };
}

/** Avisa que una escritura local (sin conexión) cambió la colección indicada. */
export function notifyLocalCacheChange(collection: string): void {
  for (const listener of localCacheListeners) {
    try {
      listener(collection);
    } catch (err) {
      console.warn('[OfflineCache] Error en un aviso de cambio:', err);
    }
  }
}

// ─── Configuración de eviction ────────────────────────────────────────────────

const CACHE_CONFIG = {
  maxTotalSize: 50 * 1024 * 1024,  // 50 MB total
  maxCollectionSize: 10 * 1024 * 1024, // 10 MB por colección
  maxEntries: 10000,
  maxAge: 60 * 60 * 24 * 30 * 1000, // 30 días
};

// ─── Utilidades ──────────────────────────────────────────────────────────────

function estimateSize(obj: any): number {
  try {
    return new Blob([JSON.stringify(obj)]).size;
  } catch {
    return JSON.stringify(obj).length * 2; // approx UTF-16
  }
}

async function evictIfNeeded(collection: string): Promise<void> {
  const db = await getDb();
  const collectionCache = db.cache.where('collection').equals(collection);

  // Check total entries
  const count = await collectionCache.count();
  if (count > CACHE_CONFIG.maxEntries / 5) { // Max ~2000 per collection
    // Remove oldest 20%
    const toRemove = Math.floor(count * 0.2);
    const byAge = await collectionCache.sortBy('updatedAt');
    await db.cache.bulkDelete(byAge.slice(0, toRemove).map(d => d.id));
    console.log(`[OfflineCache] Evicted ${toRemove} old entries from ${collection}`);
    return;
  }

  // Check total size
  const docs = await collectionCache.toArray();
  const totalSize = docs.reduce((sum, d) => sum + (d.size || 0), 0);
  if (totalSize > CACHE_CONFIG.maxCollectionSize) {
    // Remove oldest until under limit
    docs.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
    let removedSize = 0;
    const toDelete: string[] = [];
    for (const doc of docs) {
      if (removedSize >= totalSize - CACHE_CONFIG.maxCollectionSize * 0.8) break;
      toDelete.push(doc.id);
      removedSize += doc.size || 0;
    }
    if (toDelete.length > 0) {
      await db.cache.bulkDelete(toDelete);
      console.log(`[OfflineCache] Evicted ${toDelete.length} entries (${removedSize} bytes) from ${collection}`);
    }
  }

  // Check global age
  const cutoff = Date.now() - CACHE_CONFIG.maxAge;
  const oldDocs = await db.cache
    .where('collection')
    .equals(collection)
    .and(d => d.updatedAt < cutoff)
    .primaryKeys();
  if (oldDocs.length > 0) {
    await db.cache.bulkDelete(oldDocs);
    console.log(`[OfflineCache] Evicted ${oldDocs.length} expired entries from ${collection}`);
  }
}

// ─── API del caché offline ─────────────────────────────────────────────────────

export const offlineCache = {
  /**
   * Fija el dueño de la caché (síncrono: llamar antes de leerla). Con `null` (sin
   * perfil cargado, p. ej. sin conexión) se usa el último dueño registrado en este
   * navegador. Si cambia, borra en segundo plano los datos de otros dueños.
   */
  setOwner(owner: string | null): void {
    const stored = readStoredOwner();
    const next = owner ?? stored;
    const nextAdopt = stored === null;
    if (next === currentOwner && nextAdopt === adoptLegacy) return;
    currentOwner = next;
    adoptLegacy = nextAdopt;
    if (owner) {
      if (owner !== stored) {
        try { localStorage.setItem(OWNER_STORAGE_KEY, owner); } catch { /* sin almacenamiento: la marca vive en memoria */ }
      }
      lastPurge = purgeForeignEntries(owner, nextAdopt);
    }
  },

  /** Dueño actual (pruebas y diagnóstico). */
  getOwner(): string | null {
    return currentOwner;
  },

  /** Espera a que termine la limpieza del último cambio de dueño (pruebas). */
  ownerSettled(): Promise<void> {
    return lastPurge;
  },

  /**
   * Obtiene todos los documentos cacheados de una colección.
   */
  async getAll<T = any>(collection: string): Promise<T[]> {
    try {
      const db = await getDb();
      const docs = await db.cache
        .where('collection')
        .equals(collection)
        .toArray();
      return docs.filter(d => belongsToCurrent(d.owner)).map(d => ({ ...d.data, id: d.id })) as T[];
    } catch (err) {
      console.warn('[OfflineCache] Error reading cache:', err);
      return [];
    }
  },

  /**
   * Obtiene un documento específico del caché.
   */
  async get<T = any>(collection: string, id: string): Promise<T | null> {
    try {
      const db = await getDb();
      const doc = await db.cache
        .where('[collection+id]')
        .equals([collection, id])
        .first();
      return doc && belongsToCurrent(doc.owner) ? ({ ...doc.data, id: doc.id } as T) : null;
    } catch (err) {
      console.warn('[OfflineCache] Error reading item:', err);
      return null;
    }
  },

  /**
   * Obtiene múltiples documentos por IDs (batch).
   */
  async getMany<T = any>(collection: string, ids: string[]): Promise<T[]> {
    if (ids.length === 0) return [];
    try {
      const db = await getDb();
      const docs = await Promise.all(
        ids.map(id => db.cache.where('[collection+id]').equals([collection, id]).first())
      );
      return docs
        .filter((d): d is CachedDocument => d !== undefined && belongsToCurrent(d.owner))
        .map(d => ({ ...d.data, id: d.id })) as T[];
    } catch (err) {
      console.warn('[OfflineCache] Error batch reading:', err);
      return [];
    }
  },

  /**
   * Guarda un documento en el caché (upsert) con eviction automático.
   */
  async set(collection: string, id: string, data: any): Promise<void> {
    try {
      const db = await getDb();
      const size = estimateSize(data);
      await db.cache.put({
        id,
        collection,
        data,
        updatedAt: Date.now(),
        size,
        owner: currentOwner ?? undefined,
      });
      // Eviction asíncrono no bloqueante
      evictIfNeeded(collection).catch(console.warn);
    } catch (err) {
      console.warn('[OfflineCache] Error writing cache:', err);
    }
  },

  /**
   * Guarda múltiples documentos en el caché (batch upsert).
   * Mucho más eficiente que llamadas individuales a set().
   */
  async setAll(collection: string, documents: Array<{ id: string } & any>): Promise<void> {
    try {
      const db = await getDb();
      const tx = db.transaction('rw', db.cache, async () => {
        // Limpiar caché existente de esta colección
        await db.cache.where('collection').equals(collection).delete();

        // Insertar todos los documentos en batch
        const entries = documents.map(doc => ({
          id: doc.id,
          collection,
          data: doc,
          updatedAt: Date.now(),
          size: estimateSize(doc),
          owner: currentOwner ?? undefined,
        }));
        await db.cache.bulkPut(entries);
      });
      await tx;
      // Eviction asíncrono
      evictIfNeeded(collection).catch(console.warn);
    } catch (err) {
      console.warn('[OfflineCache] Error bulk writing cache:', err);
    }
  },

  /**
   * Elimina un documento del caché.
   */
  async remove(collection: string, id: string): Promise<void> {
    try {
      const db = await getDb();
      await db.cache.where('[collection+id]').equals([collection, id]).delete();
    } catch (err) {
      console.warn('[OfflineCache] Error removing from cache:', err);
    }
  },

  /**
   * Elimina múltiples documentos del caché (batch).
   */
  async removeMany(collection: string, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    try {
      const db = await getDb();
      const keys = ids.map(id => [collection, id] as const);
      await db.cache.where('[collection+id]').anyOf(keys).delete();
    } catch (err) {
      console.warn('[OfflineCache] Error batch removing:', err);
    }
  },

  /**
   * Limpia todo el caché.
   */
  async clear(): Promise<void> {
    try {
      const db = await getDb();
      await db.cache.clear();
    } catch (err) {
      console.warn('[OfflineCache] Error clearing cache:', err);
    }
  },

  /**
   * Limpia una colección específica.
   */
  async clearCollection(collection: string): Promise<void> {
    try {
      const db = await getDb();
      await db.cache.where('collection').equals(collection).delete();
    } catch (err) {
      console.warn('[OfflineCache] Error clearing collection:', err);
    }
  },

  /**
   * Verifica si hay datos cacheados para una colección.
   */
  async hasData(collection: string): Promise<boolean> {
    try {
      const db = await getDb();
      const docs = await db.cache
        .where('collection')
        .equals(collection)
        .toArray();
      return docs.some(d => belongsToCurrent(d.owner));
    } catch {
      return false;
    }
  },

  /**
   * Obtiene estadísticas del caché.
   */
  async getStats(): Promise<{
    totalEntries: number;
    totalSize: number;
    byCollection: Record<string, { count: number; size: number }>;
  }> {
    try {
      const db = await getDb();
      const all = await db.cache.toArray();
      const byCollection: Record<string, { count: number; size: number }> = {};
      let totalSize = 0;

      for (const doc of all) {
        if (!byCollection[doc.collection]) {
          byCollection[doc.collection] = { count: 0, size: 0 };
        }
        byCollection[doc.collection].count++;
        byCollection[doc.collection].size += doc.size || 0;
        totalSize += doc.size || 0;
      }

      return {
        totalEntries: all.length,
        totalSize,
        byCollection,
      };
    } catch {
      return { totalEntries: 0, totalSize: 0, byCollection: {} };
    }
  },

  // ─── Cola de escrituras offline ──────────────────────────────────────────

  /**
   * Encola una operación de escritura para cuando haya conexión.
   */
  async enqueueWrite(
    collection: string,
    action: 'create' | 'update' | 'delete',
    docId: string,
    data: any,
    priority = 0
  ): Promise<number> {
    const db = await getDb();
    return await db.pendingWrites.add({
      collection,
      action,
      docId,
      data,
      createdAt: Date.now(),
      retries: 0,
      priority,
      owner: currentOwner ?? undefined,
    });
  },

  /**
   * Obtiene todas las operaciones pendientes de sincronización, ordenadas por prioridad y fecha.
   */
  async getPendingWrites(): Promise<PendingWrite[]> {
    try {
      const db = await getDb();
      // Mayor prioridad primero y, a igual prioridad, orden de llegada (++id). orderBy().reverse()
      // invertía también el orden de llegada: un create+update offline se enviaba como update→create.
      const writes = (await db.pendingWrites.toArray()).filter(w => belongsToCurrent(w.owner));
      return writes.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || (a.id ?? 0) - (b.id ?? 0));
    } catch {
      return [];
    }
  },

  /**
   * Elimina una operación pendiente (tras sincronizarla exitosamente).
   */
  async removePendingWrite(id: number): Promise<void> {
    try {
      const db = await getDb();
      await db.pendingWrites.delete(id);
    } catch (err) {
      console.warn('[OfflineCache] Error removing pending write:', err);
    }
  },

  /**
   * Elimina múltiples operaciones pendientes (batch).
   */
  async removePendingWrites(ids: number[]): Promise<void> {
    if (ids.length === 0) return;
    try {
      const db = await getDb();
      await db.pendingWrites.bulkDelete(ids);
    } catch (err) {
      console.warn('[OfflineCache] Error batch removing pending writes:', err);
    }
  },

  /**
   * Incrementa el contador de reintentos de una operación pendiente.
   */
  async incrementRetry(id: number, error: string): Promise<void> {
    try {
      const db = await getDb();
      const write = await db.pendingWrites.get(id);
      if (write) {
        await db.pendingWrites.update(id, {
          retries: write.retries + 1,
          lastError: error,
        });
      }
    } catch (err) {
      console.warn('[OfflineCache] Error incrementing retry:', err);
    }
  },

  /**
   * Marca operaciones como fallidas permanentemente (después de max retries).
   */
  async markAsFailed(ids: number[], error: string): Promise<void> {
    if (ids.length === 0) return;
    try {
      const db = await getDb();
      await Promise.all(
        ids.map(id => db.pendingWrites.update(id, { lastError: error, retries: 999 }))
      );
    } catch (err) {
      console.warn('[OfflineCache] Error marking as failed:', err);
    }
  },

  /**
   * Obtiene el conteo de operaciones pendientes por colección.
   */
  async getPendingCountByCollection(): Promise<Record<string, number>> {
    try {
      const db = await getDb();
      const writes = (await db.pendingWrites.toArray()).filter(w => belongsToCurrent(w.owner));
      const counts: Record<string, number> = {};
      for (const w of writes) {
        if (w.retries < 10) { // No contar fallos permanentes
          counts[w.collection] = (counts[w.collection] || 0) + 1;
        }
      }
      return counts;
    } catch {
      return {};
    }
  },

  /**
   * Limpia operaciones pendientes antiguas o fallidas permanentemente.
   */
  async cleanupPendingWrites(maxRetries = 10, maxAge = 7 * 24 * 60 * 60 * 1000): Promise<number> {
    try {
      const db = await getDb();
      const cutoff = Date.now() - maxAge;
      const toDelete = await db.pendingWrites
        .filter(w => w.retries >= maxRetries || w.createdAt < cutoff)
        .primaryKeys();
      if (toDelete.length > 0) {
        await db.pendingWrites.bulkDelete(toDelete);
        console.log(`[OfflineCache] Cleaned up ${toDelete.length} old/failed pending writes`);
      }
      return toDelete.length;
    } catch (err) {
      console.warn('[OfflineCache] Error cleaning pending writes:', err);
      return 0;
    }
  },
};