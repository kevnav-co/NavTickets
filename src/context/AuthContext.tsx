// src/context/AuthContext.tsx
//
// El login usa el formato {username}@navas.com (compatible con usuarios existentes).

import React, { createContext, useContext, useEffect, useCallback, useRef, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../services/supabase';
import { readCachedProfile, writeCachedProfile, clearCachedProfile } from '../services/profileCache';
import { EMAIL_DOMAIN } from '../config';
import type { User } from '../types';

interface AuthContextType {
  /** Usuario efectivo: si hay una vista previa activa, refleja el rol/empresa
   *  del tenant impersonado; si no, es el perfil real del usuario. Toda la app
   *  (DataContext, routing, nav, permissions) consume reales por aquí. */
  currentUser: User | null;
  /** Estado de vista previa como admin de otra empresa (impersonación de tenant). */
  impersonation: { companyId: string; role: User['role'] } | null;
  loading: boolean;
  login: (username: string, password: string, companyId?: string) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshProfile: () => void;
  /** Entra en vista previa como admin de la empresa indicada (solo super_admin). */
  startImpersonation: (companyId: string) => Promise<boolean>;
  /** Sale de la vista previa y vuelve al perfil real del usuario. */
  stopImpersonation: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Convierte el perfil de la BD (snake_case) al modelo User (camelCase)
 */
function mapUserProfile(data: any): User | null {
  if (!data) return null;

  return {
    id: data.id,
    companyId: data.company_id,
    name: data.name,
    role: data.role,
    username: data.username,
    email: data.email || undefined,
    identification: data.identification || undefined,
    address: data.address || undefined,
    latitude: data.latitude || undefined,
    longitude: data.longitude || undefined,
    locationUpdatedAt: data.location_updated_at || undefined,
    fcmToken: data.fcm_token || undefined,
    onesignalPlayerId: data.onesignal_player_id || undefined,
    mustResetPassword: data.must_reset_password === true,
    signature: data.signature || undefined,
  };
}

/**
 * Hook interno para obtener el perfil del usuario con caché usando useEffect simple
 * En el futuro se puede migrar a TanStack Query para mejor caching
 */
function useUserProfile(authUserId: string | null, profileVersion: number): { profile: User | null; loading: boolean; error: Error | null } {
  const [profile, setProfile] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  // Usuario cuya primera carga del perfil ya terminó (bien o mal) y si el perfil
  // salió de la copia local. Con eso se distingue la primera carga, que debe
  // mostrar "cargando", de un refreshProfile, que no debe desmontar la app, y se
  // sabe cuándo volver a pedir el perfil.
  const [settledFor, setSettledFor] = useState<string | null>(null);
  const fromCache = useRef(false);
  const [onlineTick, setOnlineTick] = useState(0);

  // Si el perfil vino de la copia local, al volver la conexión se pide el real
  // (rol, empresa suspendida, etc.).
  useEffect(() => {
    const onOnline = () => {
      if (fromCache.current) setOnlineTick(t => t + 1);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  useEffect(() => {
    if (!authUserId || !isSupabaseConfigured()) {
      setSettledFor(null);
      fromCache.current = false;
      setProfile(null);
      setLoading(false);
      return;
    }

    let cancelled = false;

    // Sin conexión no se espera a que la petición falle: el cliente de Supabase la
    // reintenta unos 7 segundos y, mientras, el técnico veía la pantalla de entrada.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const cached = readCachedProfile(authUserId);
      if (cached) {
        setSettledFor(authUserId);
        fromCache.current = true;
        setProfile(cached);
        setError(null);
        setLoading(false);
        return;
      }
    }

    // Sin cobertura la petición del perfil falla y, sin perfil, la aplicación
    // mostraba el formulario de entrada aunque la sesión siguiera viva. Se recurre
    // entonces a la copia local del último perfil obtenido, pero solo si el fallo
    // no es una respuesta definitiva del servidor: un "no existe" (PGRST116) con
    // red significa que la cuenta ya no está, y ahí la copia no debe servir.
    const fallbackToCache = (reason: Error) => {
      const cached = readCachedProfile(authUserId);
      if (cached) {
        console.warn('[Auth] Perfil restaurado de la copia local:', reason.message);
        fromCache.current = true;
        setProfile(cached);
        setError(null);
      } else {
        setError(reason);
        setProfile(null);
      }
    };

    const fetch = async () => {
      try {
        const { data, error: dbError } = await supabase
          .from('users')
          .select('*')
          .eq('supabase_auth_id', authUserId)
          .single();

        if (!cancelled) {
          if (dbError?.code === 'PGRST116' || (!dbError && !data)) {
            clearCachedProfile();
            fromCache.current = false;
            setError(new Error('Perfil no encontrado'));
            setProfile(null);
          } else if (dbError) {
            fallbackToCache(new Error(dbError.message));
          } else {
            const mapped = mapUserProfile(data);
            // Empresa suspendida (054): sin conexión o sin la función se asume activa;
            // la RLS corta el acceso de todos modos.
            if (mapped) {
              try {
                const { data: status } = await supabase.rpc('my_company_status');
                mapped.companySuspended = status === 'suspended';
              } catch {
                mapped.companySuspended = false;
              }
            }
            if (mapped) writeCachedProfile(authUserId, mapped);
            fromCache.current = false;
            setProfile(mapped);
            setError(null);
          }
        }
      } catch (err: any) {
        if (!cancelled) fallbackToCache(err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (!cancelled) {
          setSettledFor(authUserId);
          setLoading(false);
        }
      }
    };

    fetch();

    return () => {
      cancelled = true;
    };
  }, [authUserId, profileVersion, onlineTick]);

  // Mientras llega el perfil de un usuario nuevo la app debe mostrar "cargando",
  // no la pantalla de entrada: sin perfil y sin carga, App pinta el login. Se
  // calcula aquí y no con setLoading en el efecto porque el primer render con la
  // sesión ya ocurre antes de que el efecto corra.
  const pending = authUserId !== null && isSupabaseConfigured() && settledFor !== authUserId;
  return { profile, loading: loading || pending, error };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [profileVersion, setProfileVersion] = useState(0);
  const [impersonation, setImpersonation] = useState<{ companyId: string; role: User['role'] } | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);

  const refreshProfile = useCallback(() => setProfileVersion(v => v + 1), []);

  // Sincroniza impersonation desde los metadatos del JWT
  const syncImpersonation = useCallback((session: any) => {
    const meta: any = session?.user?.app_metadata;
    const impCompanyId = meta?.imp_company_id;
    const impRole = meta?.imp_role;
    if (impCompanyId || impRole) {
      setImpersonation({ companyId: impCompanyId, role: impRole ?? 'admin' });
    } else {
      setImpersonation(null);
    }
  }, []);

  // Una única suscripción a onAuthStateChange que maneja:
  // - authUserId (para cargar el perfil vía useUserProfile)
  // - impersonation (desde JWT app_metadata)
  // - limpieza en SIGNED_OUT
  useEffect(() => {
    setMounted(true);

    if (!isSupabaseConfigured()) {
      console.warn('[Auth] Supabase no configurado');
      setLoading(false);
      return;
    }

    let alive = true;

    const initAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!alive) return;

        if (session?.user) {
          setAuthUserId(session.user.id);
          syncImpersonation(session);
        }
      } catch (e) {
        console.error('[Auth] Error iniciando auth:', e);
      } finally {
        if (alive) setLoading(false);
      }
    };

    initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!alive) return;

        if (event === 'SIGNED_OUT') {
          clearCachedProfile();
          setCurrentUser(null);
          setAuthUserId(null);
          setImpersonation(null);
          return;
        }

        if (session?.user) {
          setAuthUserId(session.user.id);
          syncImpersonation(session);
        } else {
          setAuthUserId(null);
        }
      }
    );

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, [syncImpersonation]);

  // Perfil del usuario actual
  const { profile: userProfile, loading: userProfileLoading } = useUserProfile(authUserId, profileVersion);

  // Sincronizar currentUser con el perfil cargado.
  // IMPORTANTE: durante una vista previa (impersonación) el perfil del super_admin
  // puede quedar "oculto" por RLS (ahora scoupeado a la empresa de destino). Solo
  // se actualiza si hay perfil real; nunca se anula currentUser a null por eso.
  useEffect(() => {
    if (userProfile) {
      setCurrentUser(userProfile);
    }
  }, [userProfile]);

  // Loading combina la carga inicial de auth + carga del perfil
  const isLoading = loading || userProfileLoading;

  const login = useCallback(async (username: string, password: string, _companyId?: string): Promise<boolean> => {
    try {
      // Permite que el usuario escriba "usuario" o "usuario@dominio".
      const email = username.includes('@') ? username : `${username}@${EMAIL_DOMAIN}`;
      const { error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        console.error("❌ Error en login:", error.message);
        return false;
      }

      return true;
    } catch (error) {
      console.error("❌ Error en login:", error);
      return false;
    }
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    setImpersonation(null);
    await supabase.auth.signOut();
  }, []);

  // Vista previa como admin de otra empresa (solo super_admin). El RPC escribe el
  // override en app_metadata del JWT (migración 018) y refreshSession emite un token
  // nuevo con él: a partir de ahí el RLS de la DB se re-escala al tenant de destino.
  const startImpersonation = useCallback(async (companyId: string): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'super_admin') return false;
    try {
      const { error } = await supabase.rpc('admin_impersonate_start', {
        target_company: companyId,
        target_role: 'admin',
      });
      if (error) {
        console.error('[Auth] impersonate start:', error.message);
        return false;
      }
      const { data } = await supabase.auth.refreshSession();
      const meta = data?.session?.user?.app_metadata as any;
      setImpersonation({
        companyId: meta?.imp_company_id ?? companyId,
        role: meta?.imp_role ?? 'admin',
      });
      return true;
    } catch (e) {
      console.error('[Auth] impersonate start error:', e);
      return false;
    }
  }, [currentUser]);

  const stopImpersonation = useCallback(async (): Promise<boolean> => {
    try {
      const { error } = await supabase.rpc('admin_impersonate_stop');
      if (error) {
        console.error('[Auth] impersonate stop:', error.message);
        return false;
      }
      await supabase.auth.refreshSession();
      setImpersonation(null);
      return true;
    } catch (e) {
      console.error('[Auth] impersonate stop error:', e);
      return false;
    }
  }, []);

  // Usuario efectivo: con vista previa activa, se sobreescribe rol y empresa.
  const effectiveUser: User | null =
    impersonation && currentUser
      ? { ...currentUser, companyId: impersonation.companyId, role: impersonation.role }
      : currentUser;

  const value: AuthContextType = {
    currentUser: effectiveUser,
    impersonation,
    loading: isLoading,
    login,
    logout,
    refreshProfile,
    startImpersonation,
    stopImpersonation,
  };

  if (!mounted) {
    return <LoadingFallback />;
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// Importar LoadingFallback aquí para evitar importación circular
const LoadingFallback = () => (
  <div className="flex h-screen w-screen items-center justify-center bg-sunken">
    <div className="animate-spin rounded-full h-12 w-12 border-4 border-[#7b1113] border-t-transparent"></div>
  </div>
);

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};