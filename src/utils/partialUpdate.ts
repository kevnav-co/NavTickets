// Solo tipos: este módulo no arrastra zod al paquete de la pantalla de entrada.
import type { z } from 'zod';

export type PartialUpdateResult<T> =
  | { success: true; data: Partial<T> }
  | { success: false; error: z.ZodError };

/**
 * Valida una actualización parcial contra el esquema de la tabla y devuelve
 * SOLO los campos que trae `data`.
 *
 * En Zod 4, `schema.partial()` sigue aplicando los `.default()`: un campo que no
 * viene en la actualización sale con su valor por defecto. Así, iniciar una orden
 * con `{ status, startTime }` también enviaba `equipmentIds: []` y borraba sus
 * máquinas, subir una foto devolvía la orden a «Pendiente», y marcar una tarea
 * como hecha le quitaba la marca de importante. Los valores por defecto son para
 * crear (`addValidated`), nunca para actualizar.
 *
 * Una clave presente con valor `undefined` se conserva tal como la deja el esquema.
 */
export function parsePartialUpdate<T extends object>(
  schema: z.ZodObject<z.ZodRawShape>,
  data: Partial<T>,
): PartialUpdateResult<T> {
  const result = schema.partial().safeParse(data);
  if (!result.success) return { success: false, error: result.error };

  const parsed = result.data as Record<string, unknown>;
  const onlyProvided: Record<string, unknown> = {};
  for (const key of Object.keys(data ?? {})) {
    // Las claves que el esquema no conoce ya vienen quitadas por zod.
    if (key in parsed) onlyProvided[key] = parsed[key];
  }
  return { success: true, data: onlyProvided as Partial<T> };
}
