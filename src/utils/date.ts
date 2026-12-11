
export const timeSince = (date: Date): string => {
  const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);

  if (seconds < 5) return "Ahora";

  let interval = seconds / 31536000; // Años
  if (interval > 1) return `${Math.floor(interval)}a`;
  
  interval = seconds / 2592000; // Meses
  if (interval > 1) return `${Math.floor(interval)}m`;
  
  interval = seconds / 86400; // Días
  if (interval > 1) return `${Math.floor(interval)}d`;
  
  interval = seconds / 3600; // Horas
  if (interval > 1) return `${Math.floor(interval)}h`;
  
  interval = seconds / 60; // Minutos
  if (interval > 1) return `${Math.floor(interval)}min`;

  return "Ahora";
};
/**
 * Fecha local en formato `AAAA-MM-DD`. No usar `toISOString().split('T')[0]`,
 * que da la fecha en UTC: en Colombia (UTC−5), desde las 19:00 ya es mañana.
 */
export const localDateISO = (date: Date = new Date()): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
