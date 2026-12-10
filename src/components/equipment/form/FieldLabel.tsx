import React from 'react';

/** Etiqueta de campo de los formularios de máquinas. */
const FieldLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <label className="text-[10px] font-black text-ink-faint uppercase tracking-widest ml-1 block">{children}</label>
);

export default FieldLabel;
