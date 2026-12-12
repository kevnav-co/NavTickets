import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '../services/supabase';
import { offlineCache, onLocalCacheChange } from './useOfflineCache';
import { useConnectivityStatus } from './useConnectivityStatus';
import { snakeToCamel } from '../utils/caseConverter';

// La tabla llega como texto (hook genérico): sin tipos por tabla aquí. Los servicios
// que consultan una tabla concreta sí usan los tipos de supabase/types.ts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fromTable = (table: string) => (supabase as any).from(table);

const PAGE_SIZE = 1000;

export type QueryFilter = {
  column: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'like' | 'in' | 'is' | 'contains';
  value: any;
};

export type OrderBy = {
  column: string;
  ascending?: boolean;
};

// Contador monótono a nivel de módulo para nombres de canal Realtime. NO usar
// Date.now() como sufijo: supabase.channel() es idempotente por nombre y, si el
// efecto de suscripción se re-ejecuta dentro del mismo milisegundo (típico tras
// el login de un tenant con datos: muchas setData de realtime → re-renders
// seguidos), reutiliza el canal YA suscrito → el .on('postgres_changes') poste-
// rior lanza "cannot add postgres_changes callbacks for ... after subscribe()"
// → error que se repite en bucle y traba la app. Un sufijo único siempre nuevo
// hace imposible reciclar un canal ya 'subscribe()'d.
let realtimeChannelSeq = 0;

interface UseSupabaseQueryOptions {
  /** Nombre de la tabla en Supabase (por defecto, el nombre de la colección) */
  table?: string;
  /** Filtros a aplicar */
  filters?: QueryFilter[];
  /** Ordenamiento */
  orderBy?: OrderBy;
  /** Límite de resultados */
  limit?: number;
  /** Suscribirse a cambios Realtime */
  realtime?: boolean;
  /** Forzar el uso de caché offline aunque haya conexión */
  forceOffline?: boolean;
  /** Función de transformación de snake_case a camelCase */
  transform?: (data: any) => any;
  /** Habilitar/deshabilitar la query (similar a TanStack Query enabled) */
  enabled?: boolean;
}

interface UseSupabaseQueryResult<T> {
  data: T[];
  loading: boolean;
  error: string | null;
  isFromCache: boolean;
  pendingWrites: number;
  refetch: () => Promise<void>;
}

/**
 * Hook para consultas reactivas a Supabase con soporte offline.
 *
 * - Cuando hay conexión: consulta a Supabase + actualiza caché offline
 * - Cuando no hay conexión: sirve desde caché IndexedDB
 * - Con Realtime: se suscribe a cambios en la tabla
 */
export function useSupabaseQuery<T extends { id: string }>(
  collection: string,
  options: UseSupabaseQueryOptions = {}
): UseSupabaseQueryResult<T> {
  const {
    table = collection,
    filters = [],
    orderBy,
    limit: queryLimit,
    realtime = true,
    forceOffline = false,
    transform,
    enabled = true,
  } = options;

  const { isOnline } = useConnectivityStatus();
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFromCache, setIsFromCache] = useState(false);
  const [pendingWrites, setPendingWrites] = useState(0);
  const mountedRef = useRef(true);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // Los consumidores pasan `filters: [...]` como array literal (referencia nueva
  // en CADA render). Si los efectos dependieran de esa identidad, `fetchData`
  // cambiaría en cada render y el efecto principal re-dispararía el fetch → bucle
  // infinito de peticiones (visto como tormenta a /rest/v1/companies en el login).
  // Solución: leer los filtros de un ref (siempre actualizados) y derivar los
  // efectos de una FIRMA SERIALIZADA, no de la identidad del objeto. Así solo se
  // re-fetchea cuando el contenido de la query cambia de verdad.
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const orderByRef = useRef(orderBy);
  orderByRef.current = orderBy;
  const filtersKey = JSON.stringify(filters);
  const orderByKey = JSON.stringify(orderBy);

  const applyFilters = useCallback(
    (query: any) => {
      let q = query;
      for (const f of filtersRef.current) {
        if (f.operator === 'in') {
          q = q.in(f.column, f.value);
        } else if (f.operator === 'is') {
          q = q.is(f.column, f.value);
        } else {
          q = q[f.operator](f.column, f.value);
        }
      }
      if (orderByRef.current) {
        q = q.order(orderByRef.current.column, { ascending: orderByRef.current.ascending ?? true });
      }
      if (queryLimit) {
        q = q.limit(queryLimit);
      }
      return q;
    },
    [queryLimit]
  );

  const fetchData = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setError('Supabase no está configurado');
      setLoading(false);
      return;
    }

    // ─── Modo offline: servir desde caché ──────────────────────────────────
    if (forceOffline || !isOnline) {
      try {
        const cached = await offlineCache.getAll<T>(collection);
        const pending = await offlineCache.getPendingCountByCollection();
        if (mountedRef.current) {
          setData(cached);
          setIsFromCache(true);
          setPendingWrites(pending[collection] || 0);
          setLoading(false);
          setError(null);
        }
      } catch (err: any) {
        if (mountedRef.current) {
          setError(err.message);
          setLoading(false);
        }
      }
      return;
    }

    // ─── Modo online: consultar Supabase ───────────────────────────────────
    try {
      setLoading(true);
      const result: any[] = [];
      if (queryLimit) {
        const { data: rows, error: queryError } = await applyFilters(fromTable(table).select('*'));
        if (queryError) throw queryError;
        result.push(...(rows || []));
      } else {
        // PostgREST corta en max_rows (1000, supabase/config.toml): paginar hasta agotar, con orden estable.
        for (let from = 0; ; from += PAGE_SIZE) {
          let query = applyFilters(fromTable(table).select('*'));
          if (!orderBy) query = query.order('id', { ascending: true });
          const { data: rows, error: queryError } = await query.range(from, from + PAGE_SIZE - 1);
          if (queryError) throw queryError;
          result.push(...(rows || []));
          if (!rows || rows.length < PAGE_SIZE) break;
        }
      }

      const transformed = result.map((item: any) => {
        const camel = transform ? transform(item) : snakeToCamel(item);
        return camel as T;
      });

      if (mountedRef.current) {
        setData(transformed);
        setIsFromCache(false);
        setError(null);
        setLoading(false);
      }

      // Actualizar caché offline en segundo plano
      offlineCache.setAll(collection, transformed).catch(console.warn);
    } catch (err: any) {
      console.error(`[SupabaseQuery] Error fetching ${table}:`, err);

      // Fallback a caché si hay error de conexión
      if (err.message?.includes('Failed to fetch') || err.code === 'NETWORK_ERROR') {
        try {
          const cached = await offlineCache.getAll<T>(collection);
          if (mountedRef.current) {
            setData(cached);
            setIsFromCache(true);
          }
        } catch {
          // Ignorar error del caché
        }
      }

      if (mountedRef.current) {
        setError(err.message);
        setLoading(false);
      }
    }
  }, [table, collection, filtersKey, orderByKey, queryLimit, forceOffline, isOnline, applyFilters, transform]);

  // ─── Realtime subscription ──────────────────────────────────────────────────

  useEffect(() => {
    if (!enabled || !realtime || !isSupabaseConfigured() || forceOffline || !isOnline) return;

    // Limpiar suscripción anterior (y anular el ref para no dejar un canal
    // huérfano que supabase.channel() pueda reutilizar por nombre).
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    // Sufijo único por canal: nunca una réplica ya 'subscribe()'d.
    const channel = supabase.channel(
      `realtime-${table}-${realtimeChannelSeq++}-${Date.now()}`
    );

    channel.on(
      'postgres_changes' as any,
      {
        event: '*',
        schema: 'public',
        table,
      },
      (payload: any) => {
        const event = payload.eventType as string;
        const newRecord = payload.new as any;
        const oldRecord = payload.old as any;

        setData(prev => {
          if (event === 'INSERT') {
            const camel = transform
              ? transform(newRecord)
              : snakeToCamel(newRecord);
            if (!prev.find(d => d.id === camel.id)) {
              return [...prev, camel as T];
            }
          } else if (event === 'UPDATE') {
            const camel = transform
              ? transform(newRecord)
              : snakeToCamel(newRecord);
            return prev.map(d => (d.id === camel.id ? (camel as T) : d));
          } else if (event === 'DELETE') {
            const deletedId = oldRecord?.id || newRecord?.id;
            return prev.filter(d => d.id !== deletedId);
          }
          return prev;
        });
      }
    );

    channel.subscribe();
    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [enabled, table, realtime, forceOffline, isOnline, transform]);

  // ─── Escrituras sin conexión ────────────────────────────────────────────────
  // Sin conexión los datos salen de la caché; cuando una escritura local cambia
  // esta colección se vuelve a leer, para que la pantalla muestre el cambio. Con
  // conexión no: ahí manda el servidor (y Realtime), no la caché.
  useEffect(() => {
    if (!enabled || !(forceOffline || !isOnline)) return;
    return onLocalCacheChange((changed) => {
      if (changed !== collection) return;
      offlineCache.getAll<T>(collection)
        .then((cached) => {
          if (!mountedRef.current) return;
          setData(cached);
          setIsFromCache(true);
        })
        .catch((err) => console.warn('[SupabaseQuery] Error releyendo la caché:', err));
    });
  }, [enabled, collection, forceOffline, isOnline]);

  // ─── Efecto principal ──────────────────────────────────────────────────────

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    mountedRef.current = true;
    fetchData();
    return () => {
      mountedRef.current = false;
    };
  }, [enabled, fetchData]);

  // ─── Cleanup de Realtime al desmontar ───────────────────────────────────────

  useEffect(() => {
    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, []);

  return {
    data,
    loading,
    error,
    isFromCache,
    pendingWrites,
    refetch: fetchData,
  };
}