// Muestra los diálogos de src/utils/dialog.ts (confirmar y pedir un texto). Se
// monta una sola vez en src/index.tsx. Escape o clic fuera = cancelar.
import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { dialogStore, type DialogRequest } from '../../utils/dialog';

const DialogBody: React.FC<{ req: DialogRequest }> = ({ req }) => {
  const titleId = useId();
  const descId = useId();
  const [text, setText] = useState(req.kind === 'prompt' ? req.options.initialValue ?? '' : '');
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (req.kind === 'prompt') { inputRef.current?.focus(); inputRef.current?.select(); }
    // En una acción destructiva el foco va a «Cancelar»: un Enter accidental no borra.
    else if (req.options.danger) cancelRef.current?.focus();
    else confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') cancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req.id]);

  const cancel = () => dialogStore.answer(req.id, req.kind === 'confirm' ? false : null);
  const accept = () => {
    if (req.kind === 'confirm') dialogStore.answer(req.id, true);
    else if (text.trim()) dialogStore.answer(req.id, text);
  };

  const danger = req.kind === 'confirm' && req.options.danger;
  const title = req.kind === 'confirm' ? req.options.title ?? (danger ? 'Confirmar eliminación' : 'Confirmar') : req.options.title;
  const confirmLabel = req.options.confirmLabel ?? (req.kind === 'prompt' ? 'Guardar' : danger ? 'Eliminar' : 'Aceptar');
  const cancelLabel = (req.kind === 'confirm' && req.options.cancelLabel) || 'Cancelar';

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-black/50 backdrop-blur-sm"
      onMouseDown={e => { if (e.target === e.currentTarget) cancel(); }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={req.kind === 'confirm' ? descId : undefined}
        className="w-full max-w-sm bg-raised rounded-3xl shadow-2xl p-6"
        onSubmit={e => { e.preventDefault(); accept(); }}
      >
        <div className="flex items-start gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${danger ? 'bg-red-50 text-red-600' : 'bg-primary/10 text-primary'}`}>
            {danger ? <AlertTriangle size={20} aria-hidden /> : <HelpCircle size={20} aria-hidden />}
          </div>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-black text-ink">{title}</h2>
            {req.kind === 'confirm' && (
              <p id={descId} className="text-sm text-ink-soft mt-1 whitespace-pre-line break-words">{req.options.message}</p>
            )}
          </div>
        </div>

        {req.kind === 'prompt' && (
          <label className="block mt-4">
            {req.options.label && <span className="block text-xs font-bold text-ink-soft mb-1">{req.options.label}</span>}
            <input
              ref={inputRef}
              value={text}
              maxLength={req.options.maxLength}
              onChange={e => setText(e.target.value)}
              className="w-full h-11 bg-sunken border border-line rounded-xl px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              aria-label={req.options.label ?? req.options.title}
            />
          </label>
        )}

        <div className="flex gap-2 mt-6">
          <button ref={cancelRef} type="button" onClick={cancel} className="flex-1 h-11 rounded-xl bg-sunken text-ink-soft text-sm font-bold">
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="submit"
            disabled={req.kind === 'prompt' && !text.trim()}
            className={`flex-1 h-11 rounded-xl text-white text-sm font-bold disabled:opacity-40 ${danger ? 'bg-red-600' : 'bg-primary'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
};

const DialogHost: React.FC = () => {
  const [req, setReq] = useState<DialogRequest | null>(null);
  useEffect(() => dialogStore.subscribe(setReq), []);
  return req ? <DialogBody key={req.id} req={req} /> : null;
};

export default DialogHost;
