// Diálogos de confirmación y de texto propios de la app (reemplazan a
// window.confirm y window.prompt, que bloquean la pantalla y en la PWA instalada
// salen como diálogo del sistema). Se usan con await:
//   if (!(await confirmDialog({ message: '¿Eliminar?', danger: true }))) return;
//   const nombre = await promptDialog({ title: 'Renombrar', initialValue: actual });
// <DialogHost /> (montado una vez en src/index.tsx) muestra el primero de la cola.

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Acción destructiva: el botón principal va en rojo. */
  danger?: boolean;
}

export interface PromptOptions {
  title: string;
  label?: string;
  initialValue?: string;
  confirmLabel?: string;
  maxLength?: number;
}

export type DialogRequest =
  | { id: number; kind: 'confirm'; options: ConfirmOptions; resolve: (value: boolean) => void }
  | { id: number; kind: 'prompt'; options: PromptOptions; resolve: (value: string | null) => void };

type Listener = (current: DialogRequest | null) => void;

let queue: DialogRequest[] = [];
let nextId = 1;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l(queue[0] ?? null));

export function confirmDialog(options: ConfirmOptions | string): Promise<boolean> {
  const opts = typeof options === 'string' ? { message: options } : options;
  return new Promise((resolve) => {
    queue = [...queue, { id: nextId++, kind: 'confirm', options: opts, resolve }];
    emit();
  });
}

/** Devuelve el texto (sin espacios a los lados) o null si se cancela. */
export function promptDialog(options: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => {
    queue = [...queue, { id: nextId++, kind: 'prompt', options, resolve }];
    emit();
  });
}

export const dialogStore = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    listener(queue[0] ?? null);
    return () => listeners.delete(listener);
  },
  /** Cierra el diálogo `id` con su respuesta (false / null = cancelado). */
  answer(id: number, value: boolean | string | null) {
    const req = queue.find((r) => r.id === id);
    if (!req) return;
    queue = queue.filter((r) => r.id !== id);
    if (req.kind === 'confirm') req.resolve(value === true);
    else req.resolve(typeof value === 'string' ? value.trim() : null);
    emit();
  },
  /** Solo pruebas. */
  __reset() {
    queue.forEach((r) => (r.kind === 'confirm' ? r.resolve(false) : r.resolve(null)));
    queue = [];
    nextId = 1;
    emit();
  },
};
