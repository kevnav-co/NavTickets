// Avisos breves de la app (reemplazan a window.alert, que bloquea la pantalla y
// en la PWA instalada se ve como un diálogo del sistema). Cualquier módulo llama
// a notify.error / notify.success / notify.info; <Notifier /> (montado una vez en
// src/index.tsx) los muestra apilados arriba y los cierra solos.

export type NotifyVariant = 'error' | 'success' | 'info';

export interface Notice {
  id: number;
  message: string;
  variant: NotifyVariant;
  /** Milisegundos hasta cerrarse solo. */
  duration: number;
}

type Listener = (notices: readonly Notice[]) => void;

/** Más tiempo para leer un error que una confirmación. */
export const DEFAULT_DURATION: Record<NotifyVariant, number> = { error: 7000, success: 3500, info: 5000 };
/** Si llegan muchos seguidos, se descartan los más antiguos. */
export const MAX_NOTICES = 3;

let notices: Notice[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

const emit = () => listeners.forEach((l) => l(notices));

function push(message: unknown, variant: NotifyVariant, duration?: number): number {
  const text = typeof message === 'string' ? message : message instanceof Error ? message.message : String(message ?? '');
  const id = nextId++;
  notices = [...notices, { id, message: text.trim() || 'Ocurrió un error.', variant, duration: duration ?? DEFAULT_DURATION[variant] }]
    .slice(-MAX_NOTICES);
  emit();
  return id;
}

export const notify = {
  error: (message: unknown, duration?: number) => push(message, 'error', duration),
  success: (message: unknown, duration?: number) => push(message, 'success', duration),
  info: (message: unknown, duration?: number) => push(message, 'info', duration),
  dismiss(id: number) {
    const before = notices.length;
    notices = notices.filter((n) => n.id !== id);
    if (notices.length !== before) emit();
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    listener(notices);
    return () => listeners.delete(listener);
  },
  /** Solo pruebas. */
  __reset() {
    notices = [];
    nextId = 1;
    emit();
  },
};
