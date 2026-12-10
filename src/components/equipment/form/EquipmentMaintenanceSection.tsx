import React from 'react';
import { Calendar, ChevronDown, Clock, ShieldCheck } from 'lucide-react';
import { Equipment } from '../../../types';
import { MAINTENANCE_FREQUENCIES, nextMaintenance } from '../../../utils/equipmentForm';
import FieldLabel from './FieldLabel';
import SectionCard from './SectionCard';

interface Props {
  formData: Partial<Equipment>;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

/** Última intervención, frecuencia y próxima fecha sugerida. */
const EquipmentMaintenanceSection: React.FC<Props> = ({ formData, onChange }) => {
  const next = nextMaintenance(formData.lastMaintenanceDate, formData.maintenanceFrequency);
  const urgent = next ? next.days < 7 : false;

  return (
    <SectionCard title="Ciclo de Mantenimiento" accent="bg-green-500">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <FieldLabel>Última Intervención</FieldLabel>
          <div className="relative mt-1">
            <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none"><Calendar className="text-green-400" size={16} /></div>
            <input type="date" name="lastMaintenanceDate" value={formData.lastMaintenanceDate || ''} onChange={onChange} className="w-full pl-12 pr-4 py-4 bg-sunken rounded-2xl border border-line outline-none font-bold text-sm focus:ring-2 focus:ring-green-400/20" />
          </div>
        </div>
        <div>
          <FieldLabel>Frecuencia Programada</FieldLabel>
          <div className="relative mt-1">
            <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none"><ShieldCheck className="text-green-400" size={16} /></div>
            <select name="maintenanceFrequency" value={formData.maintenanceFrequency || 3} onChange={onChange} className="w-full pl-12 pr-8 py-4 bg-sunken rounded-2xl border border-line appearance-none outline-none font-bold text-sm focus:ring-2 focus:ring-green-400/20">
              {MAINTENANCE_FREQUENCIES.map(m => <option key={m} value={m}>Cada {m} Mes{m > 1 ? 'es' : ''}</option>)}
            </select>
            <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none"><ChevronDown size={18} /></div>
          </div>
        </div>
      </div>
      {next && (
        <div className={`rounded-2xl p-3.5 text-center ${urgent ? 'bg-red-50' : 'bg-green-50'}`}>
          <div className={`flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ${urgent ? 'text-red-600' : 'text-green-700'}`}><Clock size={12} />Próxima Fecha Sugerida</div>
          <div className="flex items-baseline justify-center gap-2 mt-1">
            <span className="text-2xl font-black text-ink tracking-tight">{next.text}</span>
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${next.days < 0 ? 'bg-red-600 text-white' : 'bg-green-600 text-white'}`}>
              {next.days > 1 ? `en ${next.days} días` : next.days === 1 ? 'Mañana' : next.days === 0 ? 'Hoy' : 'Vencido'}
            </span>
          </div>
        </div>
      )}
    </SectionCard>
  );
};

export default EquipmentMaintenanceSection;
