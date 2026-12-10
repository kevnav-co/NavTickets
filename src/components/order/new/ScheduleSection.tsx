import React from 'react';
import { Calendar, ShieldCheck } from 'lucide-react';
import { OrderFormData } from '../../../hooks/useOrderForm';

interface Props {
  formData: OrderFormData;
  minDate?: string;
  endTime: string;
  onChange: (updates: Partial<OrderFormData>) => void;
}

const labelClass = 'text-[10px] font-black text-ink-faint uppercase tracking-widest ml-1 block';
const timeLabelClass = 'text-[8px] font-black text-blue-400 uppercase tracking-widest block';

/** Fecha, garantía, hora de inicio, duración y fin estimado. */
const ScheduleSection: React.FC<Props> = ({ formData, minDate, endTime, onChange }) => (
  <div className="bg-raised rounded-[2rem] p-6 shadow-sm border border-line-soft space-y-6">
    <div className="grid grid-cols-2 gap-4">
      <div className="space-y-2">
        <label htmlFor="order-date" className={labelClass}>Fecha Servicio</label>
        <div className="relative">
          <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none"><Calendar size={18} className="text-green-600" /></div>
          <input id="order-date" type="date" value={formData.date} min={minDate} onChange={(e) => onChange({ date: e.target.value })} className="w-full bg-sunken border border-line-soft rounded-2xl py-4 px-4 pl-12 text-sm font-black text-ink focus:outline-none transition-all" />
        </div>
      </div>
      <div className="space-y-2">
        <label htmlFor="order-warranty" className={labelClass}>Garantía (Días)</label>
        <div className="relative">
          <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none"><ShieldCheck size={18} className="text-green-600" /></div>
          <input
            id="order-warranty"
            type="number"
            value={formData.warrantyPeriod}
            onChange={(e) => onChange({ warrantyPeriod: parseInt(e.target.value) || 0 })}
            className="w-full bg-sunken border border-line-soft rounded-2xl py-4 px-4 pl-12 text-sm font-black text-ink focus:outline-none transition-all"
            placeholder="Ej: 90"
          />
        </div>
      </div>
    </div>

    <div className="bg-blue-50/50 p-5 rounded-[1.5rem] border border-blue-100/50">
      <div className="grid grid-cols-3 gap-4">
        <div className="text-center space-y-1">
          <label htmlFor="order-time" className={timeLabelClass}>Hora Inicio</label>
          <input id="order-time" type="text" value={formData.time} onChange={(e) => onChange({ time: e.target.value })} className="w-full bg-raised border border-blue-100 rounded-xl py-2.5 text-center text-sm font-black text-blue-700 shadow-sm focus:outline-none" />
        </div>
        <div className="text-center space-y-1">
          <label htmlFor="order-duration" className={timeLabelClass}>Duración</label>
          <div className="relative group">
            <input id="order-duration" type="text" value={formData.duration} onChange={(e) => onChange({ duration: e.target.value })} className="w-full bg-blue-600 border border-blue-600 rounded-xl py-2.5 text-center text-sm font-black text-white shadow-lg focus:outline-none" />
            <div className="absolute -top-1 -right-1">
              <span className="flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
              </span>
            </div>
          </div>
        </div>
        <div className="text-center space-y-1">
          <span className={timeLabelClass}>Fin Estimado</span>
          <div className="w-full bg-raised/50 border border-dashed border-blue-200 rounded-xl py-2.5 text-center text-sm font-black text-blue-400">{endTime}</div>
        </div>
      </div>
    </div>
  </div>
);

export default ScheduleSection;
