import React from 'react';
import { Loader2, Trash2 } from 'lucide-react';

interface Props {
  isDeleting: boolean;
  onDelete: () => void;
}

/** Borrado definitivo de la orden y sus evidencias. */
const DangerZone: React.FC<Props> = ({ isDeleting, onDelete }) => (
  <div className="bg-raised p-6 rounded-[2.5rem] shadow-sm border-2 border-red-500/20 mt-6">
    <h3 className="text-xs font-black text-red-500 uppercase tracking-[0.2em] mb-3">Zona de Peligro</h3>
    <p className="text-sm text-ink-soft mb-5">La eliminación de una orden de servicio es una acción irreversible. Se borrarán permanentemente todos los datos asociados, incluyendo el informe y las evidencias fotográficas.</p>
    <button onClick={onDelete} disabled={isDeleting} className="w-full bg-red-600 hover:bg-red-700 text-white py-3.5 rounded-2xl font-bold text-sm uppercase tracking-wider shadow-lg shadow-red-500/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50">
      {isDeleting ? <Loader2 className="animate-spin" /> : <Trash2 size={16} />}
      {isDeleting ? 'Eliminando Orden...' : 'Eliminar Orden de Servicio'}
    </button>
  </div>
);

export default DangerZone;
