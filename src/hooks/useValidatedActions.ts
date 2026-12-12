import { useCallback } from 'react';
// Solo en posiciones de tipo: con `import type` zod no entra en el paquete que
// genera el compilador, y este módulo deja de arrastrarlo a la pantalla de
// inicio de sesión.
import type { z } from 'zod';
import { useData } from '../context/DataContext';
import { parsePartialUpdate } from '../utils/partialUpdate';

/**
 * Hook que envuelve useData (Supabase) con validación Zod.
 * Garantiza que todos los datos escritos cumplan
 * con los schemas definidos en src/schemas/.
 *
 * Uso:
 *   const { addValidated, updateValidated, deleteItem } = useValidatedActions();
 *   await addValidated('orders', formData, ServiceOrderSchema);
 *   await updateValidated('orders', id, partialData, ServiceOrderSchema);
 */
export const useValidatedActions = () => {
  const { addItem, updateItem, deleteItem } = useData();

  /**
   * Agrega un documento validándolo contra un schema Zod.
   * Si la validación falla, lanza un error con los detalles.
   */
  const addValidated = useCallback(
    async <T extends Record<string, any>>(
      collectionName: string,
      data: unknown,
      schema: z.ZodSchema<T>
    ): Promise<string> => {
      const result = schema.safeParse(data);
      if (!result.success) {
        const issues = result.error.issues
          .map(i => `  - ${i.path.join('.')}: ${i.message}`)
          .join('\n');
        console.error(`[Validation] Error al crear en "${collectionName}":\n${issues}`);
        throw new Error(
          `Datos inválidos para "${collectionName}":\n${issues}`
        );
      }
      return addItem(collectionName, result.data);
    },
    [addItem]
  );

  /**
   * Actualiza un documento validando solo los campos que llegan.
   * No aplica los valores por defecto del schema (ver `parsePartialUpdate`).
   */
  const updateValidated = useCallback(
    async <T extends Record<string, any>>(
      collectionName: string,
      id: string,
      data: Partial<T>,
      schema: z.ZodSchema<T>
    ): Promise<void> => {
      const result = parsePartialUpdate<T>(schema as unknown as z.ZodObject<z.ZodRawShape>, data);
      if (!result.success) {
        const issues = result.error.issues
          .map(i => `  - ${i.path.join('.')}: ${i.message}`)
          .join('\n');
        console.error(`[Validation] Error al actualizar "${collectionName}/${id}":\n${issues}`);
        throw new Error(
          `Datos inválidos para "${collectionName}":\n${issues}`
        );
      }
      return updateItem(collectionName, id, result.data);
    },
    [updateItem]
  );

  /**
   * Agrega un documento con validación segura (no lanza error, devuelve el resultado).
   * Útil cuando quieres manejar el error tú mismo en lugar de un try/catch.
   */
  const addValidatedSafe = useCallback(
    async <T extends Record<string, any>>(
      collectionName: string,
      data: unknown,
      schema: z.ZodSchema<T>
    ): Promise<{ success: true; id: string } | { success: false; errors: z.ZodIssue[] }> => {
      const result = schema.safeParse(data);
      if (!result.success) {
        console.error(`[Validation] Error al crear en "${collectionName}":`, result.error.issues);
        return { success: false, errors: result.error.issues };
      }
      try {
        const id = await addItem(collectionName, result.data);
        return { success: true, id };
      } catch (err) {
        console.error(`[Validation] Error de BD al crear en "${collectionName}":`, err);
        return {
          success: false,
          errors: [{ path: ['supabase'], message: 'Error al guardar en la base de datos', code: 'supabase_error' } as unknown as z.ZodIssue],
        };
      }
    },
    [addItem]
  );

  return { addValidated, updateValidated, deleteItem, addValidatedSafe };
};