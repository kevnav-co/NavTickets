import React, { useRef } from 'react';
import { Camera, Image as ImageIcon, Loader2, X } from 'lucide-react';
import StorageImage from '../../ui/StorageImage';

interface Props {
  images: (string | Blob)[];
  loadingMessage: string;
  onAdd: (files: File[]) => void;
  onRemove: (image: string | Blob) => void;
}

const evidenceUrl = (evidence: string | Blob): string =>
  typeof evidence === 'string' ? evidence : URL.createObjectURL(evidence);

/** Fotos iniciales de la orden, desde la galería o la cámara. */
const InitialPhotosSection: React.FC<Props> = ({ images, loadingMessage, onAdd, onRemove }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const openCamera = () => {
    const input = fileInputRef.current;
    if (!input) return;
    input.setAttribute('capture', 'environment');
    input.click();
    setTimeout(() => input.removeAttribute('capture'), 100);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) onAdd(Array.from(e.target.files));
    e.target.value = '';
  };

  return (
    <div className="bg-raised rounded-[2.2rem] p-6 shadow-sm border border-line-soft space-y-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <ImageIcon size={18} className="text-primary" />
          <h3 className="text-[10px] font-black text-ink-faint uppercase tracking-widest">Fotos Iniciales</h3>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={!!loadingMessage} className="bg-blue-100 hover:bg-blue-200 text-blue-700 px-4 py-2 rounded-xl text-[10px] font-black uppercase transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
            <ImageIcon size={14} /> Galería
          </button>
          <button type="button" onClick={openCamera} disabled={!!loadingMessage} className="bg-green-100 hover:bg-green-200 text-green-700 px-4 py-2 rounded-xl text-[10px] font-black uppercase transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
            <Camera size={14} /> Cámara
          </button>
        </div>
        <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept="image/*" multiple />
      </div>

      {loadingMessage.includes('Imagen') && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center gap-3 animate-in fade-in duration-300">
          <Loader2 size={16} className="animate-spin" />
          <span className="text-xs font-bold text-blue-700">{loadingMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
        {images.map((evidence, index) => (
          <div key={index} className="aspect-square rounded-xl overflow-hidden border border-line relative group shadow-sm hover:shadow-md transition-shadow">
            <StorageImage src={evidenceUrl(evidence)} alt={`Foto inicial ${index + 1}`} className="w-full h-full object-cover" />
            <button
              type="button"
              aria-label="Quitar foto"
              onClick={(e) => { e.stopPropagation(); onRemove(evidence); }}
              className="absolute top-1 right-1 bg-red-600/90 text-white rounded-xl p-2.5 shadow-lg active:scale-95 transition-all z-10"
            >
              <X size={16} strokeWidth={3} />
            </button>
          </div>
        ))}
        {images.length === 0 && !loadingMessage && (
          <div className="col-span-full py-10 text-center text-ink-faint text-xs italic border-2 border-dashed border-line rounded-2xl bg-sunken/50">
            <div className="flex flex-col items-center gap-2">
              <ImageIcon size={24} className="text-gray-200" />
              <span>Sin evidencia adjunta</span>
              <span className="text-[10px] text-ink-faint">Usa los botones para agregar fotos</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default InitialPhotosSection;
