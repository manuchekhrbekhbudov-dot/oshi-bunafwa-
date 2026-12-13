/** 📬 Паёмҳо аз Ganj дар худи сайт + 🚫 огоҳии «ботро бастаед» */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useI18n } from '../i18n';
import { useNavigate } from 'react-router-dom';

interface Res { notices: { id: string; text: string; createdAt: string }[]; botBlocked: boolean }

export function NoticeCenter() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['notices'], queryFn: () => api.get<Res>('/notices'), refetchInterval: 60_000, refetchOnWindowFocus: true });
  const bot = useQuery({ queryKey: ['tg-bot'], queryFn: () => api.get<{ botUsername: string | null }>('/telegram/settings'), staleTime: 3600_000, enabled: !!q.data?.botBlocked });
  const [hideBanner, setHideBanner] = useState(() => {
    try {
      return sessionStorage.getItem('hisob-botblock-hide') === '1';
    } catch {
      return false;
    }
  });
  const notice = q.data?.notices[0];
  useEffect(() => {
    if (notice) navigator.vibrate?.(30);
  }, [notice?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const read = async (id: string) => {
    qc.setQueryData<Res>(['notices'], (d) => (d ? { ...d, notices: d.notices.filter((n) => n.id !== id) } : d));
    await api.post(`/notices/${id}/read`, {}).catch(() => undefined);
  };
  const botUrl = bot.data?.botUsername ? `https://t.me/${bot.data.botUsername}?start=back` : null;
  return (
    <>
      {q.data?.botBlocked && !hideBanner && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm" data-testid="bot-blocked-banner">
          <span className="text-2xl">🚫</span>
          <p className="min-w-0 flex-1 font-semibold">{ru ? 'Вы заблокировали бота — отчёты и напоминания не приходят.' : 'Шумо ботро бастаед — ҳисобот ва ёдраскуниҳо намерасанд.'}</p>
          {botUrl && <a href={botUrl} target="_blank" rel="noreferrer" className="seg-on shrink-0 rounded-xl px-3 py-2 text-xs font-bold text-white">{ru ? 'Открыть' : 'Кушодан'}</a>}
          <button onClick={() => { setHideBanner(true); try { sessionStorage.setItem('hisob-botblock-hide', '1'); } catch { /* холӣ */ } }} className="shrink-0 px-1 text-slate-400" aria-label="close">✕</button>
        </div>
      )}
      {notice &&
        createPortal(
          <div className="fixed inset-0 z-[85] grid place-items-center bg-black/60 p-5 backdrop-blur-sm" data-testid="notice-modal">
            <div className="onboard-card w-full max-w-sm">
              <div className="onboard-icon">📬</div>
              <p className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-white/50">Ganj</p>
              <p className="mt-2 whitespace-pre-wrap text-base leading-relaxed text-white">{notice.text}</p>
              <p className="mt-3 text-[11px] text-white/40">{new Date(notice.createdAt).toLocaleString('ru-RU', { timeZone: 'Asia/Dushanbe' })}</p>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button onClick={() => { void read(notice.id); navigate('/support'); }} className="rounded-2xl bg-white/15 px-4 py-3 text-sm font-bold text-white" data-testid="notice-reply">💬 {ru ? 'Ответить' : 'Ҷавоб'}</button>
                <button onClick={() => void read(notice.id)} className="rounded-2xl bg-white px-4 py-3 text-sm font-bold text-slate-900" data-testid="notice-ok">{ru ? 'Понятно' : 'Фаҳмидам'}</button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
