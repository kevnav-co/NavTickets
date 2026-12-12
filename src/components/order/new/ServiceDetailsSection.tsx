import React, { useEffect, useRef } from 'react';
import { CalendarRange, ChevronDown, HardHat, Mic, MicOff, Zap } from 'lucide-react';
import { User } from '../../../types';
import { OrderFormData } from '../../../hooks/useOrderForm';

const labelClass = 'text-[10px] font-black text-ink-faint uppercase tracking-widest ml-1 block';

interface Props {
  formData: OrderFormData;
  technicians: User[];
  getTechLoad: (userId: string) => number;
  isListening: boolean;
  onToggleDictation: () => void;
  onServiceNameChange: (value: string) => void;
  onChange: (updates: Partial<OrderFormData>) => void;
  onShowAvailability: () => void;
}

/** Concepto del servicio, técnico responsable, agenda y descripción (con dictado). */
const ServiceDetailsSection: React.FC<Props> = ({
  formData, technicians, getTechLoad, isListening, onToggleDictation, onServiceNameChange, onChange, onShowAvailability,
}) => {
  const serviceNameRef = useRef<HTMLTextAreaElement>(null);

  // El concepto crece con el texto en vez de mostrar barra de desplazamiento.
  useEffect(() => {
    const el = serviceNameRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [formData.serviceName]);

  return (
    <div className="bg-raised rounded-[2rem] p-6 shadow-sm border border-line-soft space-y-5">
      <div className="space-y-3">
        <label htmlFor="order-service-name" className={labelClass}>Concepto de Servicio</label>
        <div className="relative">
          <div className="absolute top-4 left-0 flex items-center pl-4 pointer-events-none"><Zap size={18} className="text-red-400" /></div>
          <textarea
            id="order-service-name"
            ref={serviceNameRef}
            value={formData.serviceName}
            onChange={(e) => onServiceNameChange(e.target.value)}
            className="w-full bg-sunken border border-line-soft rounded-2xl p-4 pl-12 text-sm font-black text-ink focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all uppercase resize-none overflow-hidden"
            placeholder="Nombre del Servicio"
            rows={1}
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-3">
          <label htmlFor="order-technician" className={labelClass}>Técnico Responsable</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none"><HardHat size={18} className="text-blue-400" /></div>
            <select
              id="order-technician"
              value={formData.technicianId}
              onChange={(e) => onChange({ technicianId: e.target.value })}
              className="w-full bg-sunken border border-line-soft rounded-2xl py-4 px-4 pl-12 appearance-none text-sm font-black text-ink focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all"
              required
            >
              <option value="" className="text-ink-faint">Asignar Personal...</option>
              {technicians.map(u => (
                <option key={u.id} value={u.id} className="text-ink font-bold">{u.name} (Activas: {getTechLoad(u.id)})</option>
              ))}
            </select>
            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-faint pointer-events-none" size={16} />
          </div>
        </div>

        <div className="space-y-3">
          <span className={labelClass}>Verificar Agenda</span>
          <button
            type="button"
            onClick={onShowAvailability}
            disabled={!formData.technicianId}
            className="w-full h-[54px] bg-sunken text-green-600 border border-line-soft rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-3 active:scale-95 transition-all disabled:opacity-40"
          >
            <CalendarRange size={18} /> Disponibilidad
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <label htmlFor="order-description" className={labelClass}>Descripción Técnica</label>
        <div className="relative">
          <textarea
            id="order-description"
            value={formData.description}
            onChange={(e) => onChange({ description: e.target.value })}
            className="w-full bg-sunken border border-line-soft rounded-[1.5rem] p-4 pr-12 min-h-[120px] text-sm font-medium text-ink-soft focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all no-scrollbar"
            placeholder="Detalles de la falla, solicitud del cliente o notas internas..."
            required
          />
          <button
            type="button"
            onClick={onToggleDictation}
            aria-label={isListening ? 'Detener dictado' : 'Dictar descripción'}
            className={`absolute right-4 bottom-4 p-2.5 rounded-2xl shadow-sm border transition-all ${isListening ? 'bg-red-500 text-white animate-pulse' : 'text-ink-faint bg-raised border-line-soft'}`}
          >
            {isListening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ServiceDetailsSection;
