import React from 'react';
import { ChevronDown, Flame, Hash, Mic, Zap } from 'lucide-react';
import { Equipment } from '../../../types';
import { EQUIPMENT_STATUS_OPTIONS, equipmentStatusStyle } from '../../../utils/equipmentForm';
import FieldLabel from './FieldLabel';
import SectionCard from './SectionCard';

type InputEvent = React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>;

interface Props {
  formData: Partial<Equipment>;
  errors: Record<string, string>;
  onChange: (e: InputEvent) => void;
  isListening: boolean;
  onToggleDictation: () => void;
}

const Chevron = ({ className = '' }: { className?: string }) => (
  <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none"><ChevronDown className={className} size={18} /></div>
);

/** Número de serie, tensión, estado, gas y observaciones (con dictado). */
const EquipmentTechnicalSection: React.FC<Props> = ({ formData, errors, onChange, isListening, onToggleDictation }) => {
  const status = equipmentStatusStyle(formData.status);

  return (
    <SectionCard title="Configuración Técnica" accent="bg-blue-500">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <FieldLabel>Número de Serie (S/N)</FieldLabel>
          <div className="relative mt-1">
            <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none"><Hash className="text-ink-faint" size={16} /></div>
            <input name="serialNumber" value={formData.serialNumber || ''} onChange={onChange} className={`w-full pl-12 pr-4 py-4 bg-sunken rounded-2xl border ${errors.serialNumber ? 'border-red-500' : 'border-line'} outline-none font-bold text-sm focus:ring-2 focus:ring-blue-400/20`} />
          </div>
          {errors.serialNumber && <p className="text-xs text-red-500 ml-4 mt-1">{errors.serialNumber}</p>}
        </div>
        <div>
          <FieldLabel>Tensión</FieldLabel>
          <div className="relative mt-1">
            <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none"><Zap className="text-red-400" size={16} /></div>
            <select name="voltage" value={formData.voltage || '110V'} onChange={onChange} className="w-full pl-12 pr-8 py-4 bg-sunken rounded-2xl border border-line appearance-none outline-none font-bold text-sm focus:ring-2 focus:ring-blue-400/20">
              <option>110V</option>
              <option>220V</option>
              <option>330V</option>
            </select>
            <Chevron className="text-ink-faint" />
          </div>
        </div>
      </div>
      <div>
        <FieldLabel>Estado de Operación</FieldLabel>
        <div className="relative mt-1">
          <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none"><div className={`w-2.5 h-2.5 rounded-full ${status.dot}`} /></div>
          <select name="status" value={formData.status || 'Activa'} onChange={onChange} className={`w-full pl-12 pr-8 py-4 font-black text-xs uppercase tracking-wider rounded-2xl appearance-none outline-none ${status.bg} ${status.text}`}>
            {EQUIPMENT_STATUS_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <Chevron />
        </div>
      </div>
      <div>
        <FieldLabel>Suministro de Gas</FieldLabel>
        <div className="relative mt-1">
          <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none"><Flame className="text-orange-500" size={16} /></div>
          <select name="gasType" value={formData.gasType || 'No usa'} onChange={onChange} className="w-full pl-12 pr-8 py-4 font-black text-xs uppercase rounded-2xl appearance-none outline-none bg-orange-100 border-orange-200 text-orange-800">
            <option value="No usa">No utiliza gas</option>
            <option value="Natural">Gas Natural</option>
            <option value="Propano">Gas Propano</option>
          </select>
          <Chevron />
        </div>
      </div>
      <div>
        <FieldLabel>Observaciones Preventivas</FieldLabel>
        <div className="relative mt-1">
          <textarea name="description" value={formData.description || ''} onChange={onChange} className="w-full bg-sunken rounded-2xl p-4 pr-12 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-400/20 resize-none h-24 no-scrollbar" placeholder="Detalles sobre cuidados especiales o historial breve..."></textarea>
          <button type="button" onClick={onToggleDictation} aria-label={isListening ? 'Detener dictado' : 'Dictar observaciones'} className={`absolute right-3 bottom-3 p-2 rounded-full transition-colors ${isListening ? 'bg-red-500/10 text-red-600' : 'text-ink-faint hover:bg-sunken'}`}><Mic size={16} /></button>
        </div>
      </div>
    </SectionCard>
  );
};

export default EquipmentTechnicalSection;
