// Llamadas a las Edge Functions de Supabase desde el navegador. Un único sitio que
// arma la URL, pone el token de la sesión y traduce los errores: antes cada
// pantalla repetía el mismo fetch (update-user-password estaba en cuatro archivos).
//
// El chat público del asistente tiene su propio cliente (respuesta en streaming,
// src/services/assistantChat.ts) y las funciones públicas de recuperación de clave
// usan supabase.functions.invoke.
import { authAccessToken } from './supabase';

export class EdgeFunctionError extends Error {
  readonly status: number;
  readonly data: unknown;
  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'EdgeFunctionError';
    this.status = status;
    this.data = data;
  }
}

/**
 * POST a `/functions/v1/<name>` con el token de la sesión y cuerpo JSON. Devuelve
 * el JSON de la respuesta; si la función responde con error, lanza
 * `EdgeFunctionError` con su mensaje (`{ error }`) o, si no lo trae, `fallbackError`.
 */
export async function callEdgeFunction<T = unknown>(
  name: string,
  body: unknown,
  options: { fallbackError?: string } = {},
): Promise<T> {
  const token = await authAccessToken();
  if (!token) throw new EdgeFunctionError('Sin sesión activa. Vuelve a iniciar sesión.', 401);

  let response: Response;
  try {
    response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    throw new EdgeFunctionError('No se pudo conectar con el servidor. Revisa la conexión e inténtalo de nuevo.', 0);
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const serverMessage =
      data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : null;
    throw new EdgeFunctionError(serverMessage || options.fallbackError || `Error del servidor (HTTP ${response.status})`, response.status, data);
  }
  return data as T;
}
