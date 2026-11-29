// Muestra los avisos de notify (src/utils/notify.ts). Se monta una sola vez en
// src/index.tsx. Los errores se anuncian a lectores de pantalla con role="alert";
// el resto, con role="status".
import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { notify, type Notice } from '../../utils/notify';

const STYLE: Record<Notice['variant'], { box: string; icon: React.ReactNode }> = {
  error: { box: 'bg-red-600/95 border-red-500/40', icon: <AlertTriangle size={18} className="text-amber-300 flex-shrink-0 mt-0.5" aria-hidden /> },
  success: { box: 'bg-gray-900/95 border-white/10', icon: <CheckCircle2 size={18} className="text-emerald-400 flex-shrink-0 mt-0.5" aria-hidden /> },
  info: { box: 'bg-gray-900/95 border-white/10', icon: <Info size={18} className="text-sky-300 flex-shrink-0 mt-0.5" aria-hidden /> },
};

const NoticeItem: React.FC<{ notice: Notice }> = ({ notice }) => {
  useEffect(() => {
    const t = setTimeout(() => notify.dismiss(notice.id), notice.duration);
    return () => clearTimeout(t);
  }, [notice.id, notice.duration]);

  const s = STYLE[notice.variant];
  return (
    <div
      role={notice.variant === 'error' ? 'alert' : 'status'}
      className={`pointer-events-auto flex items-start gap-2.5 pl-4 pr-2 py-3 text-white text-sm font-semibold rounded-2xl shadow-2xl border ${s.box}`}
    >
      {s.icon}
      <span className="flex-1 leading-snug whitespace-pre-line min-w-0 break-words">{notice.message}</span>
      <button
        type="button"
        onClick={() => notify.dismiss(notice.id)}
        className="ml-1 p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
        aria-label="Cerrar aviso"
      >
        <X size={16} />
      </button>
    </div>
  );
};

const Notifier: React.FC = () => {
  const [notices, setNotices] = useState<readonly Notice[]>([]);
  useEffect(() => notify.subscribe(setNotices), []);
  if (notices.length === 0) return null;
  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-[80] w-full max-w-md px-4 flex flex-col gap-2 pointer-events-none"
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
    >
      {notices.map((n) => <NoticeItem key={n.id} notice={n} />)}
    </div>
  );
};

export default Notifier;
