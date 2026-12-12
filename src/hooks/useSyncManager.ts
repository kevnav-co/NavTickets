import { useEffect, useCallback, useRef, useState } from 'react';
import { useConnectivityStatus } from './useConnectivityStatus';
import { offlineCache } from './useOfflineCache';
import { supabase, isSupabaseConfigured } from '../services/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';

// Tabla elegida en tiempo de ejecución: el tipado generado de Database no aplica.
const fromTable = (table: string) => (supabase as unknown as SupabaseClient).from(table);
import { toSnakeCase } from '../utils/caseConverter';

/**
 * ¿El fallo es pasajero (vale la pena reintentar sin gastar intentos)?
 * - Sin respuesta (`status` 0: `fetch` falló), 408, 429 o 5xx: red o servidor.
 * - Sesión vencida o inválida (`PGRST301`–`PGRST303`): al volver la conexión el
 *   token se renueva y la misma escritura pasa.
 * Un 4xx con código de Postgres (`42501` permisos, `23505` duplicado…) es un
 * rechazo de la base: reintentarlo no cambia nada.
 * Sin `status` (no debería pasar con supabase-js), decide la ausencia de `code`.
 */
const SESSION_ERROR_CODES = new Set(['PGRST301', 'PGRST302', 'PGRST303']);

export function isTransientError(
  error: { code?: string | null } | null | undefined,
  status?: number,
): boolean {
  if (!error) return false;
  if (error.code && SESSION_ERROR_CODES.has(error.code)) return true;
  if (typeof status === 'number') return status === 0 || status === 408 || status === 429 || status >= 500;
  return !error.code;
}

interface SyncManagerResult {
  isSyncing: boolean;
  pendingCount: number;
  lastSyncAt: Date | null;
  lastSyncResult: 'success' | 'partial' | 'failed' | null;
  triggerSync: () => Promise<void>;
}

/**
 * Hook que gestiona la sincronización automática de operaciones offline.
 *
 * Cuando la conexión se recupera, automáticamente:
 * 1. Lee la cola de escrituras pendientes desde IndexedDB
 * 2. Ejecuta cada operación contra Supabase
 * 3. Elimina las operaciones exitosas de la cola
 * 4. Reintenta las fallidas (máximo 3 intentos)
 */
/**
 * @param enabled Sin sesión no hay nada que drenar: las escrituras pendientes van
 *   a Supabase y las reglas RLS exigen un usuario. Mantenerlo apagado en la
 *   pantalla de inicio de sesión evita además abrir la base local y descargar
 *   Dexie antes de que alguien entre.
 */
export function useSyncManager(enabled: boolean = true): SyncManagerResult {
  const { isOnline } = useConnectivityStatus();
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const [lastSyncResult, setLastSyncResult] = useState<'success' | 'partial' | 'failed' | null>(null);
  const syncingRef = useRef(false);
  const wasOfflineRef = useRef(false);

  // ─── Actualizar conteo de pendientes ────────────────────────────────────────

  const updatePendingCount = useCallback(async () => {
    try {
      const pending = await offlineCache.getPendingWrites();
      setPendingCount(pending.length);
    } catch {
      // Ignorar
    }
  }, []);

  // ─── Sincronizar ────────────────────────────────────────────────────────────

  const triggerSync = useCallback(async () => {
    if (!isOnline || !isSupabaseConfigured() || syncingRef.current) return;

    syncingRef.current = true;
    setIsSyncing(true);
    let syncedCount = 0;
    let failedCount = 0;

    try {
      const pending = await offlineCache.getPendingWrites();
      if (pending.length === 0) {
        setIsSyncing(false);
        syncingRef.current = false;
        setLastSyncAt(new Date());
        setLastSyncResult('success');
        return;
      }

      console.log(`[SyncManager] Sincronizando ${pending.length} operaciones pendientes...`);

      for (const write of pending) {
        try {
          const table = write.collection;
          let error: any = null;
          let status: number | undefined;

          switch (write.action) {
            case 'create': {
              // Upsert idempotente: el id de `write.data` es el UUID del cliente
              // (ver addItem offline en useSupabaseActions) → retry sin duplicar.
              ({ error, status } = await fromTable(table)
                .upsert(toSnakeCase(write.data), { onConflict: 'id' }));
              break;
            }
            case 'update': {
              ({ error, status } = await fromTable(table)
                .update(toSnakeCase(write.data))
                .eq('id', write.docId));
              break;
            }
            case 'delete': {
              ({ error, status } = await fromTable(table)
                .delete()
                .eq('id', write.docId));
              break;
            }
          }

          if (error && isTransientError(error, status)) {
            // Red caída, servidor que no contesta o sesión vencida: no es culpa de
            // la operación, así que no gasta reintentos. Se corta el lote
            // para no aplicar las siguientes fuera de orden; se reintenta luego.
            failedCount++;
            console.warn(`[SyncManager] Sin conexión con la base; se reintentará más tarde:`, error.message);
            break;
          }

          if (error) {
            failedCount++;
            console.warn(`[SyncManager] Error sincronizando ${write.action} ${write.docId}:`, error.message);
            await offlineCache.incrementRetry(write.id!, error.message);

            // Eliminar si excede 3 reintentos
            if (write.retries >= 3) {
              console.warn(`[SyncManager] Descartando operación tras ${write.retries} reintentos:`, write.id);
              await offlineCache.removePendingWrite(write.id!);
            }
          } else {
            syncedCount++;
            await offlineCache.removePendingWrite(write.id!);
          }
        } catch (err: any) {
          // Una excepción (no un error devuelto por PostgREST) es de red: igual que arriba.
          failedCount++;
          console.warn(`[SyncManager] Error en lote:`, err.message);
          break;
        }
      }

      console.log(`[SyncManager] Sincronización completada: ${syncedCount} exitosas, ${failedCount} fallidas`);
      setLastSyncAt(new Date());
      setLastSyncResult(failedCount === 0 ? 'success' : syncedCount > 0 ? 'partial' : 'failed');
    } catch (err) {
      console.error('[SyncManager] Error de sincronización:', err);
      setLastSyncResult('failed');
    } finally {
      setIsSyncing(false);
      syncingRef.current = false;
      await updatePendingCount();
    }
  }, [isOnline, updatePendingCount]);

  // ─── Efecto: conteo inicial y polling ──────────────────────────────────────

  useEffect(() => {
    if (!enabled) return;
    updatePendingCount();
    const interval = setInterval(updatePendingCount, 30000); // Cada 30s
    return () => clearInterval(interval);
  }, [enabled, updatePendingCount]);

  // ─── Efecto: sincronizar al reconectar o al encontrar pendientes ────────────
  // Dos casos: la conexión vuelve (se drena aunque el conteo aún no se haya
  // actualizado) o la app abre con cola de una sesión anterior. Antes el segundo
  // caso miraba `text === 'Online'` y el conteo del primer render (siempre 0),
  // así que nunca se disparaba, y en la PWA instalada el texto es «Híbrido».

  const hasPending = pendingCount > 0;

  useEffect(() => {
    if (!enabled) return;
    if (!isOnline) {
      wasOfflineRef.current = true;
      return;
    }
    const reconnected = wasOfflineRef.current;
    wasOfflineRef.current = false;
    if (!reconnected && !hasPending) return;
    if (reconnected) console.log('[SyncManager] Conexión recuperada, iniciando sincronización...');
    // Esperar a que la conexión se estabilice antes de drenar.
    const timer = setTimeout(() => triggerSync(), reconnected ? 3000 : 5000);
    return () => clearTimeout(timer);
  }, [enabled, isOnline, hasPending, triggerSync]);

  return {
    isSyncing,
    pendingCount,
    lastSyncAt,
    lastSyncResult,
    triggerSync,
  };
}