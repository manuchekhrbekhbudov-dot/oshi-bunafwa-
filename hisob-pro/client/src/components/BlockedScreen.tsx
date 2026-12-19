/** ⛔ Экрани «Ҳисоби шумо баста шуд» — вақте админ корбарро бастааст (сервер 403 ACCOUNT_BLOCKED) */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n';
import { useAuth } from '../hooks/useAuth';

export const BLOCKED_EVENT = 'ganj:blocked';
const PHONE = '+992 50 444 01 01';
const DIGITS = '992504440101';

export function BlockedScreen() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const { logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const h = () => setOpen(true);
    window.addEventListener(BLOCKED_EVENT, h);
    return () => window.removeEventListener(BLOCKED_EVENT, h);
  }, []);
  if (!open) return null;
  const close = async () => {
    setOpen(false);
    await logout().catch(() => undefined);
    nav('/login', { replace: true });
  };
  return createPortal(
    <div className="fixed inset-0 z-[120] grid place-items-center bg-black/80 p-5 backdrop-blur-md" role="alertdialog" aria-modal data-testid="blocked-screen">
      <div className="onboard-card w-full max-w-sm text-center">
        <div className="onboard-icon">⛔</div>
        <p className="mt-4 text-xl font-black text-white">{ru ? 'Ваш аккаунт заблокирован' : 'Ҳисоби шумо баста шуд'}</p>
        <p className="mt-2 text-sm text-white/70">
          {ru
            ? 'Администратор Ganj заблокировал ваш аккаунт. Пока он заблокирован, пользоваться сайтом и Telegram-ботом нельзя.'
            : 'Администратори Ganj ҳисоби шуморо баст. То кушода шудан сайт ва боти Telegram-ро истифода бурдан мумкин нест.'}
        </p>
        <p className="mt-3 text-sm text-white/70">{ru ? 'Если это ошибка — свяжитесь с нами:' : 'Агар хато бошад — бо мо тамос гиред:'}</p>
        <a href={`tel:+${DIGITS}`} className="mt-1 inline-block text-base font-black text-amber-300" data-testid="blocked-phone">{PHONE}</a>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <a href={`https://wa.me/${DIGITS}`} target="_blank" rel="noopener noreferrer" className="rounded-2xl bg-emerald-500 py-3 text-sm font-bold text-white">WhatsApp</a>
          <button onClick={() => void close()} className="rounded-2xl bg-white/10 py-3 text-sm font-semibold text-white" data-testid="blocked-ok">{ru ? 'Понятно' : 'Фаҳмидам'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
