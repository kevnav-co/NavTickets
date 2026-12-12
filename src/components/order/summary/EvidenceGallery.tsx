import React, { useRef } from 'react';
import { ImageUp, Loader2, Maximize2, X } from 'lucide-react';
import StorageImage from '../../ui/StorageImage';
import { evidenceUrl, infoLabelClass } from './styles';

interface Props {
  label: string;
  images: (string | Blob)[];
  isEditMode: boolean;
  isUploading: boolean;
  onSelectImage: (url: string) => void;
  onUpload: (files: File[]) => void;
  onRemove: (index: number) => void;
}

/** Fotos de evidencia: en lectura se amplían; en edición se suben y se quitan. */
const EvidenceGallery: React.FC<Props> = ({ label, images, isEditMode, isUploading, onSelectImage, onUpload, onRemove }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  if (!isEditMode && images.length === 0) return null;

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) onUpload(files);
    e.target.value = '';
  };

  return (
    <div>
      <input type="file" ref={inputRef} multiple onChange={handleFileSelect} className="hidden" accept="image/*" />
      <label className={infoLabelClass}>{label}</label>
      <div className={`grid grid-cols-3 sm:grid-cols-4 gap-3 mt-2 ${isEditMode ? 'p-4 border-2 border-dashed rounded-2xl' : ''}`}>
        {images.map((src, index) => (
          <div key={index} className="relative aspect-square rounded-2xl overflow-hidden border group">
            <StorageImage src={evidenceUrl(src)} className="w-full h-full object-cover" onClick={() => onSelectImage(evidenceUrl(src))} />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center">
              {isEditMode
                ? <button onClick={() => onRemove(index)} aria-label="Quitar foto" className="absolute top-1 right-1 bg-red-500/80 text-white rounded-full p-1 shadow-lg"><X size={12} /></button>
                : <Maximize2 size={24} className="text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer" onClick={() => onSelectImage(evidenceUrl(src))} />}
            </div>
          </div>
        ))}
        {isEditMode && (
          <button onClick={() => inputRef.current?.click()} disabled={isUploading} className="aspect-square bg-sunken rounded-2xl flex flex-col items-center justify-center text-ink-faint hover:bg-sunken disabled:opacity-50">
            {isUploading ? <Loader2 className="animate-spin" /> : <ImageUp size={24} />}
            <span className="text-[9px] font-bold mt-1">Subir</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default EvidenceGallery;
