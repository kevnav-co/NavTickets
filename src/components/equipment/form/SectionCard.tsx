import React from 'react';

interface Props {
  title: string;
  accent: string;
  children: React.ReactNode;
}

/** Tarjeta con título y barra de color de cada sección del formulario. */
const SectionCard: React.FC<Props> = ({ title, accent, children }) => (
  <div className="bg-raised p-6 rounded-[2rem] shadow-sm border border-line-soft">
    <div className="flex items-center mb-5">
      <div className={`w-1 h-5 ${accent} rounded-full mr-3`}></div>
      <h2 className="text-xs font-bold text-ink-soft uppercase tracking-wider">{title}</h2>
    </div>
    <div className="space-y-4">{children}</div>
  </div>
);

export default SectionCard;
