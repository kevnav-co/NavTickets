import React from 'react';
import { CheckCircle2, Cog, FileText, PlusCircle, Trash2 } from 'lucide-react';
import { Client, Equipment, ServiceOrder, User } from '../../../types';
import StorageImage from '../../ui/StorageImage';
import EvidenceGallery from './EvidenceGallery';
import { infoLabelClass, infoValueClass, sectionTitleClass } from './styles';

type EvidenceField = 'initialEvidence' | 'finalEvidence';

interface Props {
  order: ServiceOrder;
  editableOrder: Partial<ServiceOrder>;
  isEditMode: boolean;
  client?: Client;
  technician?: User;
  selectedEquips: Equipment[];
  isUploading: boolean;
  onChange: (field: string, value: unknown) => void;
  onSelectImage: (url: string) => void;
  onUpload: (files: File[], field: EvidenceField) => void;
  onRemove: (index: number, field: EvidenceField) => void;
}

/** Acta de ejecución: partes, procedimientos, evidencias, observaciones y aprobación. */
const ExecutionRecordCard: React.FC<Props> = ({
  order, editableOrder, isEditMode, client, technician, selectedEquips, isUploading,
  onChange, onSelectImage, onUpload, onRemove,
}) => {
  const tasks = editableOrder.closingData?.tasksPerformed || [];
  const setTasks = (next: string[]) => onChange('closingData.tasksPerformed', next);

  const approvalFields = [
    { field: 'approverName', label: 'Aprobado Por' },
    { field: 'approverId', label: 'ID Cliente' },
  ] as const;

  return (
    <div className="bg-raised p-6 rounded-[2.5rem] shadow-sm border border-line-soft space-y-6">
      <h3 className={sectionTitleClass}><div className="w-1.5 h-4 bg-primary rounded-full"></div> Acta de Ejecución</h3>
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div><label className={infoLabelClass}>Cliente</label><p className={infoValueClass}>{client?.name}</p></div>
          <div><label className={infoLabelClass}>Técnico</label><p className={infoValueClass}>{technician?.name}</p></div>
        </div>

        <div>
          <label className={infoLabelClass}>Equipos</label>
          <div className="space-y-2 mt-2">
            {selectedEquips.map(e => (
              <div key={e.id} className="flex items-center gap-3 p-3 bg-sunken rounded-2xl border border-line-soft">
                <div className="w-8 h-8 bg-raised rounded-xl flex items-center justify-center shadow-sm text-ink-faint"><Cog size={16} /></div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-ink truncate uppercase">{e.name}</p>
                  <p className="text-[9px] font-bold text-ink-faint uppercase tracking-tighter">S/N: {e.serialNumber}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className={infoLabelClass}>Descripción de la Orden</label>
          <div className="bg-yellow-50 p-3.5 rounded-lg flex items-start gap-2.5">
            <FileText size={16} className="text-yellow-700 mt-0.5" />
            <p className="text-sm text-yellow-900/80 italic font-medium">{`"${order.description}"`}</p>
          </div>
        </div>

        <div>
          <label className={infoLabelClass}>Procedimientos</label>
          <div className="space-y-2 mt-2">
            {tasks.map((t, i) => (
              <div key={i} className="flex items-start gap-2 p-1">
                <CheckCircle2 size={14} className="text-green-500 mt-2.5 flex-shrink-0" />
                {isEditMode ? (
                  <div className="flex-1 flex gap-2">
                    <input type="text" value={t} onChange={e => setTasks(tasks.map((task, j) => (j === i ? e.target.value : task)))} className="w-full text-xs font-medium p-2 bg-sunken border rounded-lg" />
                    <button onClick={() => setTasks(tasks.filter((_, j) => j !== i))} aria-label="Quitar procedimiento" className="p-2 bg-red-100 text-red-500 rounded-lg"><Trash2 size={14} /></button>
                  </div>
                ) : (
                  <p className="flex-1 text-xs font-medium text-ink-soft leading-snug p-2">{t}</p>
                )}
              </div>
            ))}
          </div>
          {isEditMode && <button onClick={() => setTasks([...tasks, ''])} className="mt-2 flex items-center gap-2 text-xs font-bold text-blue-600"><PlusCircle size={14} /> Añadir Tarea</button>}
        </div>

        {([['initialEvidence', 'Evidencias (Antes)'], ['finalEvidence', 'Evidencias (Después)']] as const).map(([field, label]) => (
          <EvidenceGallery
            key={field}
            label={label}
            images={order[field] || []}
            isEditMode={isEditMode}
            isUploading={isUploading}
            onSelectImage={onSelectImage}
            onUpload={files => onUpload(files, field)}
            onRemove={index => onRemove(index, field)}
          />
        ))}

        <div className="pt-6 border-t mt-6">
          <label className={infoLabelClass}>Observaciones</label>
          {isEditMode ? (
            <textarea value={editableOrder.closingData?.additionalComments || ''} onChange={e => onChange('closingData.additionalComments', e.target.value)} className="w-full text-sm p-3 border rounded-lg bg-sunken h-24" />
          ) : (
            <p className="text-sm font-medium text-ink-soft whitespace-pre-wrap bg-sunken p-4 rounded-2xl border">{order.closingData?.additionalComments}</p>
          )}
        </div>

        <div className="pt-8 border-t mt-8 flex flex-wrap gap-8 justify-between items-end">
          <div className="space-y-4 flex-1 min-w-[200px]">
            {approvalFields.map(({ field, label }) => (
              <div key={field}>
                <label className={infoLabelClass}>{label}</label>
                {isEditMode ? (
                  <input type="text" value={editableOrder.closingData?.[field] || ''} onChange={e => onChange(`closingData.${field}`, e.target.value)} className="w-full text-sm p-2 border rounded-lg uppercase font-bold" />
                ) : (
                  <p className={infoValueClass}>{order.closingData?.[field]}</p>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-col items-center gap-2">
            <label className="text-[9px] font-black text-ink-faint uppercase tracking-[0.2em]">Firma</label>
            <div className="w-40 h-20 bg-sunken rounded-2xl border p-2 shadow-inner">
              {order.closingData?.clientSignature && <StorageImage src={order.closingData.clientSignature} className="w-full h-full object-contain" alt="Firma" />}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ExecutionRecordCard;
