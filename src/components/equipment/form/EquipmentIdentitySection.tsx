import React, { useMemo, useState } from 'react';
import { Building2, Cog, X } from 'lucide-react';
import { Client, Equipment } from '../../../types';
import { SUGGESTED_EQUIPMENT_NAMES } from '../../../constants';
import FieldLabel from './FieldLabel';
import SectionCard from './SectionCard';
import EquipmentPhotoField from './EquipmentPhotoField';

type InputEvent = React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>;

interface Props {
  formData: Partial<Equipment>;
  errors: Record<string, string>;
  selectedClient?: Client;
  isUploading: boolean;
  onChange: (e: InputEvent) => void;
  onPatch: (updates: Partial<Equipment>) => void;
  onPhotoFile: (file: File) => void;
  onRemovePhoto: () => void;
  onOpenClientSearch: () => void;
}

/** Foto, cliente propietario y nombre de la máquina (con sugerencias). */
const EquipmentIdentitySection: React.FC<Props> = ({
  formData, errors, selectedClient, isUploading, onChange, onPatch, onPhotoFile, onRemovePhoto, onOpenClientSearch,
}) => {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const suggestions = useMemo(() => {
    const name = formData.name?.toLowerCase() || '';
    return name.length > 2 ? SUGGESTED_EQUIPMENT_NAMES.filter(s => s.toLowerCase().includes(name)) : [];
  }, [formData.name]);

  return (
    <SectionCard title="Identidad Visual" accent="bg-red-500">
      <EquipmentPhotoField imageUrl={formData.imageUrl} isUploading={isUploading} onFile={onPhotoFile} onRemove={onRemovePhoto} />

      <div>
        <FieldLabel>Cliente Propietario</FieldLabel>
        <div className="relative mt-1">
          <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none"><Building2 className="text-ink-faint" size={16} /></div>
          <button
            type="button"
            onClick={onOpenClientSearch}
            className="w-full text-left pl-12 pr-10 py-4 bg-sunken rounded-2xl border border-line outline-none font-bold text-sm focus:ring-2 focus:ring-primary/20 h-[58px] flex items-center"
          >
            {selectedClient
              ? <span className="text-ink truncate">{selectedClient.name}</span>
              : <span className="text-ink-soft">SELECCIÓN CLIENTE (OPCIONAL)</span>}
          </button>
          {selectedClient && (
            <div className="absolute inset-y-0 right-0 flex items-center pr-3">
              <button type="button" onClick={() => onPatch({ clientId: '' })} className="p-1 text-ink-faint hover:text-red-500 hover:bg-red-50 rounded-full transition-colors" title="Limpiar cliente">
                <X size={16} />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="relative">
        <FieldLabel>Nombre Comercial / Modelo</FieldLabel>
        <div className="relative mt-1">
          <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none"><Cog className="text-ink-faint" size={16} /></div>
          <input
            type="text"
            name="name"
            value={formData.name || ''}
            onChange={onChange}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
            placeholder="Ej: Licuadora Industrial Lar 15L"
            className={`w-full pl-12 pr-4 py-4 bg-sunken rounded-2xl border ${errors.name ? 'border-red-500' : 'border-line'} outline-none font-bold text-sm focus:ring-2 focus:ring-primary/20 uppercase`}
          />
        </div>
        {errors.name && <p className="text-xs text-red-500 ml-4 mt-1">{errors.name}</p>}
        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute w-full mt-1 bg-raised border border-line rounded-2xl shadow-lg z-20 max-h-48 overflow-y-auto">
            <div className="p-1">
              {suggestions.map(s => (
                <button key={s} type="button" onClick={() => { onPatch({ name: s }); setShowSuggestions(false); }} className="w-full text-left px-3 py-2 hover:bg-sunken rounded-xl text-sm font-medium text-ink-soft">{s}</button>
              ))}
            </div>
          </div>
        )}
      </div>
    </SectionCard>
  );
};

export default EquipmentIdentitySection;
