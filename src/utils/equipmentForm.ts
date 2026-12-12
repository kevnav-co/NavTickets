import { Equipment, EquipmentStatus } from '../types';

/** Primer número de serie `SN-0001`, `SN-0002`… que ningún equipo usa todavía. */
export const nextSerialNumber = (equipment: Pick<Equipment, 'serialNumber'>[]): string => {
  const used = new Set(
    equipment
      .map(e => parseInt(e.serialNumber?.match(/(\d+)$/)?.[1] || '0', 10))
      .filter(n => !isNaN(n) && n > 0),
  );
  let next = 1;
  while (used.has(next)) next++;
  return `SN-${next.toString().padStart(4, '0')}`;
};

/**
 * Próximo mantenimiento sugerido: la última intervención más la frecuencia en meses.
 * `days` es negativo si ya venció.
 */
export const nextMaintenance = (
  lastMaintenanceDate: string | undefined,
  frequencyMonths: number | undefined,
  today: Date = new Date(),
): { text: string; days: number } | null => {
  if (!lastMaintenanceDate || !frequencyMonths) return null;
  // Ambas fechas a medianoche local: si vence hoy, `days` es 0 (antes salía «en 1 días»).
  const nextDate = new Date(lastMaintenanceDate + 'T00:00:00');
  if (isNaN(nextDate.getTime())) return null;
  nextDate.setMonth(nextDate.getMonth() + frequencyMonths);
  const startOfToday = new Date(today);
  startOfToday.setHours(0, 0, 0, 0);
  const days = Math.round((nextDate.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24));
  return {
    text: nextDate.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' }),
    days,
  };
};

/** Colores del selector de estado de una máquina. */
export const equipmentStatusStyle = (status?: EquipmentStatus): { dot: string; text: string; bg: string } => {
  const styles: Record<EquipmentStatus, { dot: string; text: string; bg: string }> = {
    'Activa': { dot: 'bg-green-500', text: 'text-green-800', bg: 'bg-green-100 border-green-200' },
    'Inactiva': { dot: 'bg-gray-400', text: 'text-ink', bg: 'bg-sunken border-line' },
    'En Mantenimiento': { dot: 'bg-orange-500', text: 'text-orange-800', bg: 'bg-orange-100 border-orange-200' },
    'Retirada': { dot: 'bg-red-500', text: 'text-red-800', bg: 'bg-red-100 border-red-200' },
  };
  return (status && styles[status]) || styles['Inactiva'];
};

export const EQUIPMENT_STATUS_OPTIONS: { value: EquipmentStatus; label: string }[] = [
  { value: 'Activa', label: 'Operativo' },
  { value: 'En Mantenimiento', label: 'En Mantenimiento' },
  { value: 'Inactiva', label: 'Inactivo / Standby' },
  { value: 'Retirada', label: 'De Baja / Retirado' },
];

export const MAINTENANCE_FREQUENCIES = [1, 2, 3, 4, 6, 8, 10, 12] as const;
