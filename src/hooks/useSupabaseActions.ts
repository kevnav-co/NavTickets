import { useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../services/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';

// Tabla elegida en tiempo de ejecución: el tipado generado de Database no aplica.
const fromTable = (table: string) => (supabase as unknown as SupabaseClient).from(table);
import { offlineCache, notifyLocalCacheChange } from './useOfflineCache';
import { useConnectivityStatus } from './useConnectivityStatus';
import { toSnakeCase, snakeToCamel } from '../utils/caseConverter';

interface UseSupabaseActionsOptions {
  /** Forzar operaciones offline aunque haya conexión */
  forceOffline?: boolean;
}

interface UseSupabaseActionsResult {
  addItem: (collection: string, data: any, table?: string) => Promise<{ data: any | null; error: string | null }>;
  updateItem: (collection: string, id: string, data: any, table?: string) => Promise<{ error: string | null }>;
  deleteItem: (collection: string, id: string, table?: string) => Promise<{ error: string | null }>;
}

/**
 * Hook para operaciones CRUD contra Supabase con cola offline.
 *
 * Cuando está offline, las operaciones se encolan en IndexedDB; las drena
 * `useSyncManager` al recuperar la conexión (es la única cola de la app).
 */
export function useSupabaseActions(
  options: UseSupabaseActionsOptions = {}
): UseSupabaseActionsResult {
  const { forceOffline = false } = options;
  const { isOnline } = useConnectivityStatus();

  // ─── Create ────────────────────────────────────────────────────────────────
  const addItem = useCallback(
    async (collection: string, data: any, table?: string): Promise<{ data: any | null; error: string | null }> => {
      const targetTable = table || collection;

      if (!isSupabaseConfigured()) {
        return { data: null, error: 'Supabase no está configurado' };
      }

      // ─── Modo offline: encolar ───────────────────────────────────────────
      if (forceOffline || !isOnline) {
        // PK estable generado por el cliente (UUID v4), NO `offline_<timestamp>`.
        // Razón: guardamos el id DENTRO de `data` y el sync lo inserta con ese
        // mismo id → los vínculos/evidencia que referencian este pk sobreviven
        // al sync y el re-envío es idempotente (upsert onConflict:'id').
        const tempId = crypto.randomUUID?.()
          ?? `gen_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        await offlineCache.enqueueWrite(collection, 'create', tempId, { ...data, id: tempId });
        // También a la caché, para que el registro nuevo se vea sin conexión.
        await offlineCache.set(collection, tempId, { ...data, id: tempId });
        notifyLocalCacheChange(collection);
        return { data: { ...data, id: tempId }, error: null };
      }

      // ─── Modo online: insertar directamente ──────────────────────────────
      try {
        const camelToSnakeData = toSnakeCase(data);
        const { data: result, error } = await fromTable(targetTable)
          .insert(camelToSnakeData)
          .select()
          .single();

        if (error) throw error;

        // Actualizar caché offline
        if (result) {
          const camelResult = snakeToCamel(result);
          await offlineCache.set(collection, camelResult.id, camelResult);
        }

        return { data: result ? snakeToCamel(result) : null, error: null };
      } catch (err: any) {
        console.error(`[SupabaseActions] Error creating in ${targetTable}:`, err);
        return { data: null, error: err.message };
      }
    },
    [forceOffline, isOnline]
  );

  // ─── Update ────────────────────────────────────────────────────────────────
  const updateItem = useCallback(
    async (collection: string, id: string, data: any, table?: string): Promise<{ error: string | null }> => {
      const targetTable = table || collection;

      if (!isSupabaseConfigured()) {
        return { error: 'Supabase no está configurado' };
      }

      // ─── Modo offline: encolar ───────────────────────────────────────────
      if (forceOffline || !isOnline) {
        await offlineCache.enqueueWrite(collection, 'update', id, data);
        // Actualizar caché local inmediatamente para UI responsiva
        const existing = await offlineCache.get<any>(collection, id);
        if (existing) {
          await offlineCache.set(collection, id, { ...existing, ...data });
        }
        notifyLocalCacheChange(collection);
        return { error: null };
      }

      // ─── Modo online: actualizar directamente ────────────────────────────
      try {
        const camelToSnakeData = toSnakeCase(data);
        const { error } = await fromTable(targetTable)
          .update(camelToSnakeData)
          .eq('id', id);

        if (error) throw error;

        // Actualizar caché offline
        const existing = await offlineCache.get<any>(collection, id);
        if (existing) {
          await offlineCache.set(collection, id, { ...existing, ...data });
        }

        return { error: null };
      } catch (err: any) {
        console.error(`[SupabaseActions] Error updating in ${targetTable}:`, err);
        return { error: err.message };
      }
    },
    [forceOffline, isOnline]
  );

  // ─── Delete ────────────────────────────────────────────────────────────────
  const deleteItem = useCallback(
    async (collection: string, id: string, table?: string): Promise<{ error: string | null }> => {
      const targetTable = table || collection;

      if (!isSupabaseConfigured()) {
        return { error: 'Supabase no está configurado' };
      }

      // ─── Modo offline: encolar ───────────────────────────────────────────
      if (forceOffline || !isOnline) {
        await offlineCache.enqueueWrite(collection, 'delete', id, {});
        // Eliminar del caché local inmediatamente
        await offlineCache.remove(collection, id);
        notifyLocalCacheChange(collection);
        return { error: null };
      }

      // ─── Modo online: eliminar directamente ──────────────────────────────
      try {
        const { error } = await fromTable(targetTable)
          .delete()
          .eq('id', id);

        if (error) throw error;

        // Eliminar del caché offline
        await offlineCache.remove(collection, id);

        return { error: null };
      } catch (err: any) {
        console.error(`[SupabaseActions] Error deleting from ${targetTable}:`, err);
        return { error: err.message };
      }
    },
    [forceOffline, isOnline]
  );

  return {
    addItem,
    updateItem,
    deleteItem,
  };
}

