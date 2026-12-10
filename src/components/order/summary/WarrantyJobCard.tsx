import React from 'react';
import { CheckCircle2, Maximize2 } from 'lucide-react';
import { User, WarrantyJob } from '../../../types';
import StorageImage from '../../ui/StorageImage';
import { formatIsoToDateTime } from '../../../utils/orderTiming';
import { evidenceUrl, infoLabelClass, infoValueClass, sectionTitleClass } from './styles';

interface Props {
  job: WarrantyJob;
  index: number;
  users: User[];
  onSelectImage: (url: string) => void;
}

/** Trabajo por garantía ya cerrado, en modo lectura. */
const WarrantyJobCard: React.FC<Props> = ({ job, index, users, onSelectImage }) => {
  const technicianName = users.find(u => u.id === job.technicianId)?.name || 'No especificado';

  return (
    <div className="bg-raised p-6 rounded-[2.5rem] shadow-sm border border-line-soft space-y-6">
      <h3 className={sectionTitleClass}><div className="w-1.5 h-4 bg-violet-600 rounded-full"></div> Trabajo por Garantía #{index + 1}</h3>
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div><label className={infoLabelClass}>Fecha de Reapertura</label><p className={infoValueClass}>{formatIsoToDateTime(job.reopenedAt)}</p></div>
          <div><label className={infoLabelClass}>Técnico Asignado</label><p className={infoValueClass}>{technicianName}</p></div>
        </div>
        {job.tasksPerformed && job.tasksPerformed.length > 0 && (
          <div>
            <label className={infoLabelClass}>Procedimientos</label>
            <div className="space-y-2 mt-2">
              {job.tasksPerformed.map((t, i) => (
                <div key={i} className="flex items-start gap-3 p-3 bg-green-50/30 rounded-2xl border border-green-100/50">
                  <CheckCircle2 size={14} className="text-green-500 mt-0.5 flex-shrink-0" />
                  <p className="text-xs font-medium text-ink-soft leading-snug">{t}</p>
                </div>
              ))}
            </div>
          </div>
        )}
        {job.evidenceImages && job.evidenceImages.length > 0 && (
          <div>
            <label className={infoLabelClass}>Fotos de Evidencia</label>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 mt-2">
              {job.evidenceImages.map((src, i) => (
                <div key={`warranty-${index}-evidence-${i}`} className="relative aspect-square rounded-2xl overflow-hidden border group cursor-pointer" onClick={() => onSelectImage(evidenceUrl(src))}>
                  <StorageImage src={evidenceUrl(src)} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center">
                    <Maximize2 size={24} className="text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {job.additionalComments && (
          <div className="pt-6 border-t mt-6">
            <label className={infoLabelClass}>Observaciones</label>
            <p className="text-sm font-medium text-ink-soft whitespace-pre-wrap bg-sunken p-4 rounded-2xl border">{job.additionalComments}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default WarrantyJobCard;
