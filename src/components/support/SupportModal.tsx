// src/components/support/SupportModal.tsx
// Modal de soporte interno de cada empresa: lista los soportes de la empresa,
// permite crear una consulta y hacer chat con el soporte (super_admin).
// Accesible desde el Header y desde la campana de notificaciones.

import React, { useState, useMemo } from 'react';
import { X, LifeBuoy, Plus, ArrowLeft, Loader2, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useCollection } from '../../hooks/useCollection';
import { SupportTicket, SupportMessage, SupportTicketStatus } from '../../types';
import ChatThread from './ChatThread';
import { formatDateTime } from '../../utils/chat';
import { notify } from '../../utils/notify';

interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const STATUS_META: Record<SupportTicketStatus, { label: string; cls: string }> = {
  [SupportTicketStatus.OPEN]: { label: 'Abierto', cls: 'bg-amber-100 text-amber-700' },
  [SupportTicketStatus.IN_PROGRESS]: { label: 'En Progreso', cls: 'bg-blue-100 text-blue-700' },
  [SupportTicketStatus.CLOSED]: { label: 'Cerrado', cls: 'bg-green-100 text-green-700' },
};


const SupportModal: React.FC<SupportModalProps> = ({ isOpen, onClose }) => {
  const { currentUser } = useAuth();
  const { addItem } = useData();

  const companyId = currentUser?.companyId;

  // Lista de soportes de la empresa (RLS: company own).
  const { data: tickets, loading: ticketsLoading, error: ticketsError } = useCollection<SupportTicket>('support_tickets', {
    filters: companyId ? [{ column: 'company_id', operator: 'eq', value: companyId }] : [],
    orderBy: { column: 'created_at', ascending: false },
  });

  const [view, setView] = useState<'list' | 'create' | 'detail'>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);

  const selected = useMemo(
    () => (selectedId ? tickets?.find(t => t.id === selectedId) : undefined),
    [selectedId, tickets]
  );

  // Hilo del ticket seleccionado (chat en vivo).
  const { data: messages } = useCollection<SupportMessage>('support_messages', {
    filters: selectedId ? [{ column: 'ticket_id', operator: 'eq', value: selectedId }] : [],
    orderBy: { column: 'created_at', ascending: true },
    realtime: true,
  });

  if (!isOpen) return null;
  if (!currentUser) return null;

  const goList = () => { setView('list'); setSelectedId(null); setSubject(''); setMessage(''); setReply(''); };

  const handleCreate = async () => {
    if (!subject.trim() || !message.trim()) return;
    setBusy(true);
    try {
      // addItem devuelve el id nuevo como string y LANZA un Error al fallar
      // (no `{ data, error }`). Usar el id real para abrir el detalle.
      const id = await addItem('support_tickets', {
        companyId: currentUser.companyId,
        userId: currentUser.id,
        subject: subject.trim(),
        message: message.trim(),
      });
      setSelectedId(id);
      setSubject(''); setMessage('');
      setView('detail');
    } catch (e) {
      notify.error('No se pudo enviar la consulta: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
    // El aviso al super_admin (push + contador) lo dispara un trigger de la BD
    // (migración 011 → edge `support-notify`); no hace falta fire desde el front.
  };

  const handleReply = async () => {
    if (!selectedId || !reply.trim()) return;
    setBusy(true);
    try {
      await addItem('support_messages', {
        ticketId: selectedId,
        userId: currentUser.id,
        role: 'empresa',
        message: reply.trim(),
      });
      setReply('');
    } catch (e) {
      notify.error('No se pudo enviar el mensaje: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };

  const btnCls = "w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm uppercase tracking-widest transition-colors";
  const inputCls = "w-full bg-sunken border border-line rounded-xl px-4 py-3 text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary";

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[9999] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-raised rounded-3xl shadow-2xl w-full max-w-lg flex flex-col" style={{ height: 'min(80vh, 640px)' }} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-line-soft">
          {view !== 'list' && (
            <button onClick={goList} className="p-1.5 hover:bg-sunken rounded-full text-ink-soft"><ArrowLeft size={18} /></button>
          )}
          <LifeBuoy size={20} className="text-primary" />
          <h2 className="text-lg font-bold text-ink flex-1">Soporte de la app</h2>
          <button onClick={onClose} className="p-2 text-ink-faint hover:bg-sunken rounded-full"><X size={20} /></button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {view === 'list' && (
            <>
              <button
                onClick={() => setView('create')}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-primary/30 text-sm font-bold text-primary hover:bg-red-50/50 transition-colors"
              >
                <Plus size={18} /> Nueva consulta
              </button>

              {ticketsLoading && (
                <div className="flex items-center justify-center gap-2 text-ink-faint py-8"><Loader2 className="animate-spin" size={22} /><span>Cargando soportes...</span></div>
              )}
              {ticketsError && <p className="text-center text-sm text-red-500 font-bold py-6">Error: {ticketsError}</p>}
              {!ticketsLoading && !ticketsError && (tickets || []).length === 0 && (
                <p className="text-center text-sm text-ink-faint py-10">No tienes consultas de soporte aún. Crea una "Nueva consulta".</p>
              )}

              {(tickets || []).map(t => {
                const meta = STATUS_META[t.status] || STATUS_META[SupportTicketStatus.OPEN];
                return (
                  <button
                    key={t.id}
                    onClick={() => { setSelectedId(t.id); setView('detail'); }}
                    className="w-full text-left p-4 rounded-2xl border border-line-soft hover:border-primary/30 hover:bg-sunken/60 transition-colors flex items-start gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-ink truncate">{t.subject}</p>
                      <p className="text-xs text-ink-faint font-medium truncate">{t.message}</p>
                      <span className="text-[10px] text-ink-faint font-semibold">{formatDateTime(t.createdAt)}</span>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${meta.cls} flex-shrink-0`}>{meta.label}</span>
                  </button>
                );
              })}
            </>
          )}

          {view === 'create' && (
            <div className="space-y-3">
              <input className={inputCls} placeholder="Asunto (ej: problemas de conexión)" value={subject} onChange={e => setSubject(e.target.value)} />
              <textarea className={`${inputCls} min-h-[140px] resize-none`} placeholder="Describe tu consulta o incidencia..." value={message} onChange={e => setMessage(e.target.value)} />
              <button
                onClick={handleCreate}
                disabled={busy || !subject.trim() || !message.trim()}
                className={`${btnCls} bg-primary text-white hover:bg-black disabled:opacity-50`}
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Enviar a soporte
              </button>
            </div>
          )}

          {view === 'detail' && selected && (
            <div className="flex flex-col h-full min-h-[300px]">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-bold text-ink truncate">{selected.subject}</h3>
                <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${(STATUS_META[selected.status] || STATUS_META[SupportTicketStatus.OPEN]).cls}`}>
                  {(STATUS_META[selected.status] || STATUS_META[SupportTicketStatus.OPEN]).label}
                </span>
              </div>

              {/* Chat */}
              <div className="flex-1 overflow-y-auto pr-1">
                <ChatThread ticket={selected} messages={messages} viewerId={currentUser?.id} viewerRole="empresa" />
              </div>

              {/* Responder */}
              {selected.status !== SupportTicketStatus.CLOSED && (
                <div className="mt-3 flex items-end gap-2">
                  <input
                    className="flex-1 bg-sunken border border-line rounded-xl px-4 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:outline-none"
                    placeholder="Escribe un mensaje..."
                    value={reply}
                    onChange={e => setReply(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleReply(); }}
                    disabled={busy}
                  />
                  <button
                    onClick={handleReply}
                    disabled={busy || !reply.trim()}
                    className="p-2.5 bg-primary text-white rounded-xl hover:bg-black disabled:opacity-50"
                  >
                    <Send size={16} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SupportModal;