/** 👑 Тирезаи «Ин имконият дар Ganj Pro» — вақте сервер 402 PRO_REQUIRED медиҳад */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n';

export const PRO_EVENT = 'ganj:pro-required';

export function ProGate() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const h = () => setOpen(true);
    window.addEventListener(PRO_EVENT, h);
    return () => window.removeEventListener(PRO_EVENT, h);
  }, []);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[96] grid place-items-center bg-black/60 p-5 backdrop-blur-sm" onClick={() => setOpen(false)} data-testid="pro-gate">
      <div className="onboard-card w-full max-w-sm text-center" onClick={(e) => e.stopPropagation()}>
        <div className="onboard-icon">👑</div>
        <p className="mt-4 text-xl font-black text-white">{ru ? 'Это функция Ganj Pro' : 'Ин имконият дар Ganj Pro'}</p>
        <p className="mt-2 text-sm text-white/70">{ru ? 'AI, семья, дети, машина и больше. 7 дней — бесплатно.' : 'AI, оила, кӯдакон, мошин ва ғайра. 7 рӯз — ройгон.'}</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button onClick={() => setOpen(false)} className="rounded-2xl bg-white/10 py-3 text-sm font-semibold text-white">{ru ? 'Позже' : 'Баъдтар'}</button>
          <button onClick={() => { setOpen(false); nav('/pricing'); }} className="rounded-2xl bg-gradient-to-r from-amber-300 to-amber-500 py-3 text-sm font-black text-slate-900" data-testid="pro-gate-go">{ru ? 'Тарифы' : 'Тарифҳо'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
