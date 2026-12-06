/**
 * 🏆 Медалҳо: кушодашуда — ранга; кушоданашуда — хокистарӣ бо пешрафт.
 * Медали нав → аниматсияи калон (як бор).
 */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useI18n } from '../i18n';
import { PageHeader } from '../components/ui/misc';

interface Award {
  code: string;
  icon: string;
  title: { tg: string; ru: string };
  desc: { tg: string; ru: string };
  target: number;
  progress: number;
  unlockedAt: string | null;
  seen: boolean;
}

export const useAwards = () =>
  useQuery({ queryKey: ['awards'], queryFn: async () => (await api.get<{ achievements: Award[] }>('/achievements')).achievements, staleTime: 5 * 60_000 });

const COLORS = ['#facc15', '#f59e0b', '#8b5cf6', '#22c55e', '#ec4899', '#3b82f6'];

/** Аниматсияи медали нав: медал чарх мезанад ва калон мешавад, конфетти */
function UnlockShow({ award, lang, onClose }: { award: Award; lang: 'tg' | 'ru'; onClose: () => void }) {
  const { t } = useI18n();
  const pieces = useMemo(
    () => Array.from({ length: 100 }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 0.8, dur: 2 + Math.random() * 1.8, size: 6 + Math.random() * 9, color: COLORS[i % COLORS.length], drift: (Math.random() - 0.5) * 200 })),
    [],
  );
  useEffect(() => {
    const x = setTimeout(onClose, 4500);
    return () => clearTimeout(x);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[60] grid place-items-center overflow-hidden bg-black/70 backdrop-blur-sm" onClick={onClose} data-testid="award-show">
      {pieces.map((p, i) => (
        <span key={i} className="confetti-piece" style={{ left: `${p.left}%`, width: p.size, height: p.size * 0.5, background: p.color, borderRadius: 2, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, ['--drift' as string]: `${p.drift}px` }} />
      ))}
      <div className="celebrate-pop mx-6 text-center">
        <p className="text-sm font-bold uppercase tracking-[0.3em] text-amber-300">{t('awardNew')}</p>
        <div className="award-spin mx-auto mt-4 grid h-36 w-36 place-items-center rounded-full bg-gradient-to-br from-amber-300 via-yellow-400 to-orange-500 text-7xl shadow-[0_0_60px_rgba(250,204,21,.6)] ring-8 ring-amber-200/30">
          {award.icon}
        </div>
        <p className="mt-6 text-3xl font-black text-white">«{award.title[lang]}»</p>
        <p className="mt-2 text-sm text-slate-200">{award.desc[lang]}</p>
      </div>
    </div>,
    document.body,
  );
}

/** Медалҳои навро (ҳанӯз нишон надодашуда) пай дар пай нишон медиҳад */
export function AwardPopup() {
  const { lang } = useI18n();
  const qc = useQueryClient();
  const q = useAwards();
  const [queue, setQueue] = useState<Award[] | null>(null);
  useEffect(() => {
    if (!q.data || queue !== null) return;
    const fresh = q.data.filter((a) => a.unlockedAt && !a.seen);
    setQueue(fresh);
    if (fresh.length) api.post('/achievements/seen').then(() => qc.setQueryData<Award[]>(['awards'], (cur) => cur?.map((a) => ({ ...a, seen: true })))).catch(() => undefined);
  }, [q.data, queue, qc]);
  const cur = queue?.[0];
  if (!cur) return null;
  return <UnlockShow award={cur} lang={lang === 'ru' ? 'ru' : 'tg'} onClose={() => setQueue((x) => (x ? x.slice(1) : x))} />;
}

export default function AwardsPage() {
  const { t, lang } = useI18n();
  const q = useAwards();
  const L = lang === 'ru' ? 'ru' : 'tg';
  const list = q.data ?? [];
  const got = list.filter((a) => a.unlockedAt).length;
  return (
    <div className="space-y-6">
      <PageHeader title={t('awardsTitle')} subtitle={q.data ? t('awardsCount', { a: got, b: list.length }) : undefined} />
      <AwardPopup />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" id="awards">
        {list.map((a, i) => {
          const done = !!a.unlockedAt;
          const pct = Math.round((a.progress / a.target) * 100);
          return (
            <div key={a.code} className={clsx('card animate-fade-up flex flex-col items-center p-4 text-center', !done && 'opacity-80')} style={{ animationDelay: `${i * 30}ms` }}>
              <div className={clsx('grid h-20 w-20 place-items-center rounded-full text-4xl', done ? 'bg-gradient-to-br from-amber-300 via-yellow-400 to-orange-500 shadow-lg shadow-amber-500/30' : 'bg-slate-100 grayscale dark:bg-white/[0.06]')}>
                {done ? a.icon : <span className="opacity-40">{a.icon}</span>}
              </div>
              <p className="mt-3 text-sm font-bold">{a.title[L]}</p>
              <p className="mt-1 text-xs text-slate-500">{a.desc[L]}</p>
              {done ? (
                <p className="mt-2 text-[11px] font-semibold text-amber-500">🏆 {a.unlockedAt!.slice(0, 10).split('-').reverse().join('.')}</p>
              ) : (
                <div className="mt-3 w-full">
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]">
                    <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="num mt-1 text-[11px] text-slate-500">{a.progress} / {a.target}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
