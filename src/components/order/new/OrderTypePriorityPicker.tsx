import React from 'react';
import { OrderFormData, OrderPriority } from '../../../hooks/useOrderForm';

const PRIORITIES: OrderPriority[] = ['Baja', 'Media', 'Alta', 'Urgente'];

const PRIORITY_SELECTED: Record<OrderPriority, string> = {
  Urgente: 'bg-red-600 text-white border-red-600 shadow-md ring-2 ring-red-100',
  Alta: 'bg-orange-500 text-white border-orange-500 shadow-md ring-2 ring-orange-100',
  Media: 'bg-yellow-400 text-ink border-yellow-400 shadow-md ring-2 ring-yellow-100',
  Baja: 'bg-green-500 text-white border-green-500 shadow-md ring-2 ring-green-100',
};

interface Props {
  orderType: OrderFormData['orderType'];
  priority: OrderPriority;
  onChange: (updates: Partial<OrderFormData>) => void;
}

/** Tipo de orden (correctivo / preventivo) y prioridad. */
const OrderTypePriorityPicker: React.FC<Props> = ({ orderType, priority, onChange }) => (
  <div className="space-y-4">
    <div className="flex bg-line/50 p-1 rounded-2xl border border-line-soft">
      {(['Correctivo', 'Preventivo'] as const).map(t => (
        <button
          key={t}
          type="button"
          aria-pressed={orderType === t}
          onClick={() => onChange({ orderType: t })}
          className={`flex-1 py-3 rounded-xl font-black text-[11px] uppercase tracking-[0.1em] transition-all duration-300 ${orderType === t ? 'bg-primary text-white shadow-lg' : 'text-ink-faint hover:text-ink-soft'}`}
        >
          {t}
        </button>
      ))}
    </div>

    <div className="grid grid-cols-4 gap-1 bg-sunken p-1 rounded-2xl border border-line">
      {PRIORITIES.map(p => (
        <button
          key={p}
          type="button"
          aria-pressed={priority === p}
          aria-label={`Prioridad ${p}`}
          onClick={() => onChange({ priority: p })}
          className={`flex-1 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-tighter transition-all duration-300 border-2 border-transparent ${priority === p ? PRIORITY_SELECTED[p] : 'bg-raised text-ink-faint border-line-soft hover:bg-sunken'}`}
        >
          {p.substring(0, 3)}
        </button>
      ))}
    </div>
  </div>
);

export default OrderTypePriorityPicker;
