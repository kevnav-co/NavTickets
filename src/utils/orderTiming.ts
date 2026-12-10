import { OrderStatus, ServiceOrder } from '../types';

/** Fecha y hora corta en español: «5 dic., 02:30 p. m.». Sin fecha devuelve «--». */
export const formatIsoToDateTime = (iso?: string | null): string => {
  if (!iso) return '--';
  const date = new Date(iso);
  if (isNaN(date.getTime())) return '--';
  return (
    date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) +
    ', ' +
    date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: true })
  );
};

/** Milisegundos entre dos fechas ISO; 0 si falta alguna, no es válida o el fin es anterior al inicio. */
export const calculateDuration = (startIso?: string | null, endIso?: string | null): number => {
  if (!startIso || !endIso) return 0;
  const diff = new Date(endIso).getTime() - new Date(startIso).getTime();
  return Number.isFinite(diff) ? Math.max(0, diff) : 0;
};

/** Duración como cronómetro: «HH:MM:SS». */
export const formatDuration = (ms: number): string => {
  const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map(n => n.toString().padStart(2, '0')).join(':');
};

/** Valor para un `<input type="datetime-local">` en la hora local del equipo. */
export const isoToDateTimeLocal = (iso?: string | null): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().substring(0, 16);
};

/** Diferencia en minutos como texto: «45 min», «2h», «1h 30m». */
export const formatTimeDiff = (minutes: number): string => {
  const absMinutes = Math.abs(minutes);
  if (absMinutes < 60) return `${absMinutes} min`;
  const hours = Math.floor(absMinutes / 60);
  const remainingMinutes = absMinutes % 60;
  return `${hours}h${remainingMinutes > 0 ? ` ${remainingMinutes}m` : ''}`;
};

/**
 * Mensaje para confirmar el inicio de una orden. Avisa si se inicia más de 15 minutos
 * antes o después de la hora programada.
 */
export const startConfirmationMessage = (
  order: Pick<ServiceOrder, 'scheduledDate' | 'timeSlot'>,
  now: Date = new Date(),
): string => {
  const base = '¿Confirmas el inicio del servicio?';
  const timeSlot = order.timeSlot && /^\d{2}:\d{2}$/.test(order.timeSlot) ? order.timeSlot : '00:00';
  const scheduled = new Date(`${order.scheduledDate}T${timeSlot}`);
  if (isNaN(scheduled.getTime())) return base;

  const diffMinutes = Math.round((now.getTime() - scheduled.getTime()) / 60000);
  if (diffMinutes < -15) return `Iniciando ${formatTimeDiff(diffMinutes)} antes. ¿Continuar?`;
  if (diffMinutes > 15) return `Iniciando con un retraso de ${formatTimeDiff(diffMinutes)}. ¿Continuar?`;
  return base;
};

/**
 * Aplica un cambio a la copia editable de una orden cerrada. `field` admite rutas con
 * punto (`closingData.approverName`); los objetos intermedios se copian, nunca se mutan.
 * Si cambia el periodo de garantía o la hora de fin, recalcula `warrantyExpiration`.
 */
export const applyOrderEdit = (
  prev: Partial<ServiceOrder>,
  field: string,
  value: unknown,
): Partial<ServiceOrder> => {
  type Obj = Record<string, unknown>;
  const updated: Obj = { ...prev };
  const keys = field.split('.');
  let current = updated;
  for (let i = 0; i < keys.length - 1; i++) {
    const next: Obj = { ...((current[keys[i]] as Obj | undefined) || {}) };
    current[keys[i]] = next;
    current = next;
  }
  current[keys[keys.length - 1]] = value;

  const result = updated as Partial<ServiceOrder>;
  if ((field === 'warrantyPeriod' || field === 'endTime') && result.status === OrderStatus.CLOSED) {
    const period = result.warrantyPeriod ? Number(result.warrantyPeriod) : 0;
    if (period > 0 && result.endTime) {
      const d = new Date(result.endTime.split('T')[0] + 'T12:00:00Z');
      d.setUTCDate(d.getUTCDate() + period);
      result.warrantyExpiration = d.toISOString().split('T')[0];
    } else {
      result.warrantyExpiration = null;
    }
  }
  return result;
};
