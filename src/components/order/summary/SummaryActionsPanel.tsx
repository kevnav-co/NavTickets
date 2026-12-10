import React from 'react';
import { Eye, FileDown, FilePenLine, FileText, Loader2, PanelTop, Save, Share2 } from 'lucide-react';

interface Props {
  generatePDF: (action: 'download' | 'share' | 'view') => Promise<void>;
  isGeneratingPdf: boolean;
  pdfProgress: number;
  isDeleting: boolean;
  isUploading: boolean;
  canEdit: boolean;
  isEditMode: boolean;
  onStartEdit: () => void;
  onSave: () => void;
  onCancelEdit: () => void;
}

/** PDF (descargar, compartir, ver) y paso entre modo vista y modo edición. */
const SummaryActionsPanel: React.FC<Props> = ({
  generatePDF, isGeneratingPdf, pdfProgress, isDeleting, isUploading,
  canEdit, isEditMode, onStartEdit, onSave, onCancelEdit,
}) => (
  <div className="bg-raised p-4 rounded-[2.5rem] shadow-sm border border-line-soft space-y-3">
    <h3 className="text-[10px] font-black text-ink-faint uppercase tracking-[0.2em] flex items-center gap-2"><PanelTop size={16} /> Panel de Acciones</h3>
    <button onClick={() => generatePDF('download')} disabled={isGeneratingPdf || isDeleting || isEditMode} className="w-full bg-primary text-white py-5 rounded-[1.8rem] font-black text-sm uppercase tracking-[0.2em] shadow-2xl shadow-red-900/30 active:scale-[0.98] transition-all flex items-center justify-center gap-3 relative overflow-hidden disabled:opacity-50">
      {isGeneratingPdf && (<div className="absolute left-0 top-0 bottom-0 bg-raised/20 transition-all duration-300" style={{ width: `${pdfProgress}%` }}></div>)}
      <div className="relative z-10 flex items-center gap-3">
        {isGeneratingPdf ? <Loader2 className="animate-spin" /> : <FileDown size={20} />}
        <span>{isGeneratingPdf ? `Generando... (${pdfProgress}%)` : 'Descargar PDF'}</span>
      </div>
    </button>
    <div className="grid grid-cols-2 gap-3">
      <button onClick={() => generatePDF('share')} disabled={isDeleting || isEditMode} className="w-full bg-sunken text-ink-soft py-4 rounded-2xl font-bold text-[10px] uppercase tracking-widest shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"><Share2 size={16} /> Compartir</button>
      <button onClick={() => generatePDF('view')} disabled={isDeleting || isEditMode} className="w-full bg-sunken text-ink-soft py-4 rounded-2xl font-bold text-[10px] uppercase tracking-widest shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"><FileText size={16} /> Ver</button>
    </div>
    {canEdit && (isEditMode ? (
      <div className="grid grid-cols-2 gap-3">
        <button onClick={onSave} disabled={isUploading} className="w-full bg-green-600 text-white py-4 rounded-2xl font-bold text-xs uppercase tracking-wider shadow-lg shadow-green-500/20 flex items-center justify-center gap-2 disabled:opacity-50">
          <Save size={16} /> {isUploading ? 'Guardando...' : 'Guardar Cambios'}
        </button>
        <button onClick={onCancelEdit} className="w-full bg-sunken text-ink py-4 rounded-2xl font-bold text-xs uppercase tracking-wider shadow-lg shadow-gray-200/20 flex items-center justify-center gap-2">
          <Eye size={16} /> Modo Vista
        </button>
      </div>
    ) : (
      <button onClick={onStartEdit} className="w-full bg-orange-500 hover:bg-orange-600 text-white py-4 rounded-2xl font-bold text-xs uppercase tracking-wider shadow-lg shadow-orange-500/20 flex items-center justify-center gap-2">
        <FilePenLine size={16} /> Modo Edición
      </button>
    ))}
  </div>
);

export default SummaryActionsPanel;
