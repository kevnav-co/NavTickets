import React, { useRef } from 'react';
import { Camera, ImageUp, Loader2, X } from 'lucide-react';
import StorageImage from '../../ui/StorageImage';

interface Props {
  imageUrl?: string;
  isUploading: boolean;
  onFile: (file: File) => void;
  onRemove: () => void;
}

/** Foto de la máquina: elegir de la galería, tomar con la cámara, reemplazar o quitar. */
const EquipmentPhotoField: React.FC<Props> = ({ imageUrl, isUploading, onFile, onRemove }) => {
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFile(file);
    e.target.value = '';
  };

  const pickButtonClass = 'bg-raised border border-line rounded-lg py-2 px-3 text-xs font-bold text-ink-soft shadow-sm flex items-center gap-1.5 active:scale-95 transition-transform';
  const replaceButtonClass = 'bg-raised/80 backdrop-blur-sm border border-line rounded-lg p-2.5 text-xs font-bold text-ink-soft shadow-sm flex items-center gap-1.5 active:scale-95 transition-transform';

  return (
    <div className="h-48 bg-sunken rounded-2xl border-2 border-dashed border-line flex flex-col items-center justify-center text-center relative group">
      <input type="file" ref={galleryInputRef} onChange={handleSelect} className="hidden" accept="image/*" />
      <input type="file" ref={cameraInputRef} onChange={handleSelect} className="hidden" accept="image/*" capture="environment" />
      {isUploading && <div className="absolute inset-0 bg-raised/70 flex items-center justify-center rounded-2xl z-10"><Loader2 className="animate-spin text-primary" /></div>}

      {imageUrl ? (
        <>
          <StorageImage src={imageUrl} alt="Foto de la máquina" className="w-full h-full object-contain rounded-lg p-2" />
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all rounded-2xl">
            <div className="absolute bottom-2.5 right-2.5 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <button title="Reemplazar desde galería" type="button" onClick={() => galleryInputRef.current?.click()} className={replaceButtonClass}><ImageUp size={16} /></button>
              <button title="Reemplazar con cámara" type="button" onClick={() => cameraInputRef.current?.click()} className={replaceButtonClass}><Camera size={16} /></button>
            </div>
            <button
              title="Eliminar imagen"
              type="button"
              onClick={(e) => { e.stopPropagation(); onRemove(); }}
              className="absolute top-1.5 right-1.5 bg-red-600/90 text-white p-1.5 rounded-full z-10 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <X size={14} strokeWidth={3} />
            </button>
          </div>
        </>
      ) : (
        <>
          <Camera size={28} className="text-ink-faint mb-2" />
          <p className="text-[10px] font-bold text-ink-faint uppercase tracking-wider mb-3">Añadir foto del equipo</p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => galleryInputRef.current?.click()} className={pickButtonClass}><ImageUp size={16} /> Galería</button>
            <button type="button" onClick={() => cameraInputRef.current?.click()} className={pickButtonClass}><Camera size={16} /> Cámara</button>
          </div>
        </>
      )}
    </div>
  );
};

export default EquipmentPhotoField;
