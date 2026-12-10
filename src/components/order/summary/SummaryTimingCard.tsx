import React from 'react';
import { History, Loader2, ShieldCheck } from 'lucide-react';
import { ServiceOrder } from '../../../types';
import { calculateDuration, formatDuration, formatIsoToDateTime, isoToDateTimeLocal } from '../../../utils/orderTiming';
import { infoLabelClass, sectionTitleClass } from './styles';

interface Props {
  order: ServiceOrder;
  editableOrder: Partial<ServiceOrder>;
  isEditMode: boolean;
  warrantyInfo: { expired: boolean; text: string } | null;
  onChange: (field: string, value: unknown) => void;
  canReopen: boolean;
  isReopening: boolean;
  isDeleting: boolean;
  onReopen: () => void;
}

/** Duración, inicio, fin y garantía de la orden, con el botón de reabrir por garantía. */
const SummaryTimingCard: React.FC<Props> = ({
  order, editableOrder, isEditMode, warrantyInfo, onChange, canReopen, isReopening, isDeleting, onReopen,
}) => (
  <div className="bg-raised p-6 rounded-[2.5rem] shadow-sm border border-line-soft relative overflow-hidden group">
    <div className="absolute top-0 right-0 p-4 opacity-5"><History size={80} /></div>
    <h3 className={sectionTitleClass}><div className="w-1.5 h-4 bg-blue-600 rounded-full"></div> Cronometría</h3>
    <div className="text-center my-6">
      {isEditMode ? (
        <input
          type="text"
          value={formatDuration(calculateDuration(editableOrder.startTime, editableOrder.endTime))}
          readOnly
          className="text-5xl font-mono font-black text-ink-soft bg-sunken border-2 rounded-2xl text-center w-full max-w-xs mx-auto tracking-tighter"
        />
      ) : (
        <p className="text-5xl font-mono font-black text-primary tracking-tighter">{formatDuration(calculateDuration(order.startTime, order.endTime))}</p>
      )}
      <p className="text-sm font-bold text-ink-faint uppercase tracking-widest mt-1">Duración Total</p>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-4 border-t border-line-soft">
      {(['startTime', 'endTime'] as const).map(field => (
        <div key={field} className="bg-sunken/70 rounded-2xl p-3 text-center">
          <label className={infoLabelClass}>{field === 'startTime' ? 'Inicio' : 'Fin'}</label>
          {isEditMode ? (
            <input type="datetime-local" value={isoToDateTimeLocal(editableOrder[field])} onChange={e => onChange(field, new Date(e.target.value).toISOString())} className="bg-raised border rounded-md p-1 w-full text-xs" />
          ) : (
            <p className="font-semibold text-ink-soft text-xs">{formatIsoToDateTime(order[field])}</p>
          )}
        </div>
      ))}
      <div className="bg-sunken/70 rounded-2xl p-3 text-center md:col-span-2">
        <label className={infoLabelClass}>Garantía</label>
        {isEditMode ? (
          <div className="flex items-center justify-center gap-2 max-w-sm mx-auto">
            <input
              type="number"
              value={editableOrder.warrantyPeriod || ''}
              onChange={e => onChange('warrantyPeriod', e.target.value ? parseInt(e.target.value, 10) : undefined)}
              className="bg-raised border rounded-md p-1 w-full text-xs text-center"
              placeholder="Días de garantía"
            />
            <div className={`w-full font-bold text-xs p-1 rounded-md ${warrantyInfo?.expired ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-800'}`}>
              {warrantyInfo ? warrantyInfo.text : 'N/A'}
            </div>
          </div>
        ) : (
          <p className={`font-bold text-xs ${warrantyInfo?.expired ? 'text-ink-soft' : 'text-blue-900'}`}>
            {warrantyInfo ? warrantyInfo.text : 'No especificada'}
          </p>
        )}
      </div>
    </div>
    {canReopen && !isEditMode && (
      <div className="mt-4 pt-4 border-t border-line-soft">
        <button onClick={onReopen} disabled={isReopening || isDeleting} className="w-full bg-violet-600 hover:bg-violet-700 text-white py-3.5 rounded-2xl font-bold text-sm uppercase tracking-wider shadow-lg shadow-violet-500/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:bg-violet-400">
          {isReopening ? <Loader2 className="animate-spin" size={18} /> : <ShieldCheck size={18} />}
          <span>{isReopening ? 'Reabriendo...' : 'Reabrir por Garantía'}</span>
        </button>
      </div>
    )}
  </div>
);

export default SummaryTimingCard;
