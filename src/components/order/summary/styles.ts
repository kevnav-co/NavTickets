/** Clases compartidas por las tarjetas del resumen de una orden cerrada. */
export const sectionTitleClass = 'text-[10px] font-black text-ink-faint uppercase tracking-[0.2em] mb-4 flex items-center gap-2';
export const infoLabelClass = 'text-[8px] font-black text-ink-faint uppercase tracking-widest block mb-1';
export const infoValueClass = 'text-sm font-black text-ink uppercase';

/** URL mostrable de una evidencia: la URL guardada o un blob local aún sin subir. */
export const evidenceUrl = (evidence: string | Blob): string =>
  typeof evidence === 'string' ? evidence : URL.createObjectURL(evidence);
