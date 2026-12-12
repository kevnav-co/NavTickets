import React from 'react';
import { AlertTriangle } from 'lucide-react';
import InfoTip from '../../ui/InfoTip';

interface Props {
  label: string;
  htmlFor: string;
  badge?: 'required' | 'auto';
  tip?: string;
  tipSide?: 'top' | 'bottom';
  error?: string;
  hint?: string;
  children: React.ReactNode;
}

/** Campo del formulario de empresa: etiqueta, marca de obligatorio/automático, ayuda y error. */
const FormField: React.FC<Props> = ({ label, htmlFor, badge, tip, tipSide, error, hint, children }) => (
  <div>
    <div className="flex items-center gap-2 mb-1">
      <label htmlFor={htmlFor} className="text-xs font-bold text-ink-soft">{label}</label>
      {badge === 'required' && <span className="text-[10px] font-bold text-red-500 px-1.5 py-0.5 rounded-full bg-red-50">Obligatorio</span>}
      {badge === 'auto' && <span className="text-[10px] font-bold text-sky-500 px-1.5 py-0.5 rounded-full bg-sky-50">Auto</span>}
      {tip && <InfoTip text={tip} side={tipSide} />}
    </div>
    {children}
    {error && (
      <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1 font-semibold">
        <AlertTriangle size={12} /> {error}
      </p>
    )}
    {hint && <p className="text-[10px] text-ink-faint mt-1">{hint}</p>}
  </div>
);

export const inputClass = (hasError = false) =>
  `w-full h-11 px-4 border rounded-xl focus:outline-none focus:ring-2 ${hasError ? 'border-red-300 ring-2 ring-red-100' : 'border-line focus:ring-primary/20'}`;

export default FormField;
