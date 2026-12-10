import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Plus, Search, UserPlus, X, Zap } from 'lucide-react';
import { Client, Equipment } from '../../../types';

interface Props {
  clientId: string;
  selectedClient?: Client;
  selectedEquipmentIds: string[];
  equipment: Equipment[];
  canCreateClient: boolean;
  canCreateEquipment: boolean;
  onOpenClientSearch: () => void;
  onClearClient: () => void;
  onToggleEquipment: (id: string) => void;
}

/** Cliente de la orden y selección de sus máquinas, con búsqueda por nombre o S/N. */
const ClientEquipmentPicker: React.FC<Props> = ({
  clientId, selectedClient, selectedEquipmentIds, equipment, canCreateClient, canCreateEquipment,
  onOpenClientSearch, onClearClient, onToggleEquipment,
}) => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  const clientEquipment = useMemo(() => {
    const term = search.toLowerCase();
    return equipment.filter(e =>
      e.clientId === clientId &&
      (!term || e.name?.toLowerCase().includes(term) || e.serialNumber?.toLowerCase().includes(term)));
  }, [equipment, clientId, search]);

  return (
    <div className="bg-raised rounded-[2rem] p-6 shadow-sm border border-line-soft space-y-6">
      <div className="space-y-3">
        <label className="text-[10px] font-black text-ink-faint uppercase tracking-widest ml-1 block">Información del Cliente</label>
        <div className="flex gap-2 items-center">
          {selectedClient ? (
            <div className="flex-1 bg-sunken border border-line-soft rounded-[1.25rem] py-3.5 px-4 flex items-center justify-between shadow-sm ring-1 ring-primary/20">
              <button type="button" className="min-w-0 text-left" onClick={onOpenClientSearch}>
                <p className="text-[8px] font-black text-primary uppercase tracking-widest leading-none mb-1">Empresa / Propietario</p>
                <p className="text-sm font-black text-ink truncate">{selectedClient.name}</p>
              </button>
              <button type="button" onClick={onClearClient} className="p-2 text-ink-faint hover:text-red-500 hover:bg-red-50 rounded-full transition-colors ml-2" title="Limpiar cliente">
                <X size={16} />
              </button>
            </div>
          ) : (
            <button type="button" onClick={onOpenClientSearch} className="flex-1 bg-sunken border border-line-soft rounded-[1.25rem] py-3.5 px-4 text-left flex items-center justify-between shadow-sm active:scale-[0.98] transition-all group">
              <span className="text-sm font-bold text-ink-faint">Seleccionar Cliente... (Opcional)</span>
              <Search size={20} className="text-ink-faint group-hover:text-primary transition-colors" />
            </button>
          )}
          {canCreateClient && (
            <button type="button" onClick={() => navigate('/clients/new')} title="Nuevo cliente" className="bg-primary text-white w-14 h-14 rounded-[1.25rem] shadow-lg flex items-center justify-center active:scale-90 transition-all flex-shrink-0"><UserPlus size={22} /></button>
          )}
        </div>
      </div>

      {clientId && selectedClient && (
        <div className="animate-in fade-in slide-in-from-top-2 duration-500">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-3 px-1 gap-2">
            <div className="flex items-center gap-2">
              <Zap size={14} className="text-yellow-500 fill-yellow-500 flex-shrink-0" />
              <span className="text-[10px] font-black text-ink-faint uppercase tracking-widest whitespace-nowrap">Activos del Cliente</span>
            </div>
            <div className="flex-1 w-full relative sm:mx-2 min-w-[120px]">
              <div className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none"><Search size={12} className="text-ink-faint" /></div>
              <input
                type="text"
                placeholder="Buscar..."
                aria-label="Buscar máquina"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-sunken border border-line-soft rounded-xl py-1.5 px-3 pl-8 text-xs font-bold text-ink-soft focus:outline-none focus:ring-1 focus:ring-red-200 transition-all placeholder:text-ink-faint placeholder:font-medium"
              />
            </div>
            {canCreateEquipment && (
              <button type="button" onClick={() => navigate('/equipment/new', { state: { clientId } })} className="text-[9px] font-black text-blue-600 bg-blue-50 px-3 py-1.5 rounded-xl uppercase flex items-center gap-1 active:scale-95 transition-transform whitespace-nowrap flex-shrink-0"><Plus size={12} /> Nuevo Equipo</button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 max-h-[160px] overflow-y-auto no-scrollbar pb-1">
            {clientEquipment.map(equip => {
              const selected = selectedEquipmentIds.includes(equip.id);
              return (
                <button
                  key={equip.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onToggleEquipment(equip.id)}
                  className={`flex items-start gap-3 p-3 rounded-2xl border-2 text-left transition-all ${selected ? 'bg-red-50 border-primary text-primary shadow-md' : 'bg-sunken/50 border-line-soft text-ink-faint hover:bg-sunken'}`}
                >
                  <div className={`mt-0.5 w-4 h-4 rounded-md flex items-center justify-center flex-shrink-0 ${selected ? 'bg-primary' : 'bg-raised border-2 border-line'}`}>
                    {selected && <Check size={10} className="text-white" strokeWidth={4} />}
                  </div>
                  <div className="flex-1">
                    <p className="text-xs font-black leading-tight uppercase tracking-tighter">{equip.name}</p>
                    {equip.serialNumber && <p className="text-[10px] font-mono text-ink-faint mt-0.5">S/N: {equip.serialNumber}</p>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default ClientEquipmentPicker;
