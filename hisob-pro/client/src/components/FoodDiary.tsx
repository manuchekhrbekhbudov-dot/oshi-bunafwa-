/**
 * 🍽 Рӯзномаи хӯрок: «Имрӯз соати чанд чӣ хӯрдед?» → AI баҳо, хол ва медали «Хӯроки солим».
 * Шом бот худаш мепурсад (бо пешфарз 22:00).
 */
import { useState } from 'react';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Loader2, UtensilsCrossed } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { Card, CardHeader } from './ui/misc';
import { Button } from './ui/Button';
import { useToast } from './ui/Toast';

type Verdict = 'safe' | 'caution' | 'danger' | 'info';
interface FoodCheck {
  verdict: Verdict;
  title: string;
  summary: string;
  items: { name: string; code: string | null; risk: 'low' | 'medium' | 'high'; why: string }[];
  advice: string[];
  see_doctor: boolean;
  calories?: number | null;
}
interface Stats {
  total: number;
  streak: number;
  badWeek: number;
  hasMedal: boolean;
  days: { day: string; verdict: Verdict; points: number; text: string; result: FoodCheck }[];
}
interface Diary extends Stats { foodOn: boolean; foodTime: string }
interface EvalRes { result: FoodCheck; points: number; lostMedal: boolean; newMedal: boolean; stats: Stats }

const L = {
  tg: {
    title: 'Рӯзномаи хӯрок',
    sub: 'Шом бот мепурсад: «Имрӯз чӣ хӯрдед?» — AI баҳо медиҳад',
    ph: '08:00 нон, чой\n13:00 палов, кола\n19:00 чипс',
    q: 'Имрӯз соати чанд чӣ хӯрдед?',
    check: 'Санҷидан',
    points: 'Хол',
    streak: 'Рӯзи солим',
    bad: 'Рӯзи зарарнок',
    medal: 'Медал',
    medalOn: 'Ҳаст',
    medalOff: 'Не',
    ask: 'Шом бот пурсад',
    lost: '😢 Медали «Хӯроки солим» гирифта шуд. 7 рӯз солим хӯред — бармегардад!',
    won: '🏅 Медали нав: «Хӯроки солим»!',
    rules: '✅ рӯзи солим +10 · ⚠️ каме бад −5 · ⛔ зарарнок −20 · 3 рӯзи ⛔ дар ҳафта — медал гирифта мешавад',
    week: '14 рӯзи охир',
    dont: 'Нахӯред',
  },
  ru: {
    title: 'Дневник питания',
    sub: 'Вечером бот спросит: «Что вы ели сегодня?» — AI оценит',
    ph: '08:00 хлеб, чай\n13:00 плов, кола\n19:00 чипсы',
    q: 'Что и во сколько вы ели сегодня?',
    check: 'Проверить',
    points: 'Очки',
    streak: 'Здоровых дней',
    bad: 'Вредных дней',
    medal: 'Медаль',
    medalOn: 'Есть',
    medalOff: 'Нет',
    ask: 'Вечерний вопрос бота',
    lost: '😢 Медаль «Здоровое питание» снята. 7 здоровых дней — и она вернётся!',
    won: '🏅 Новая медаль «Здоровое питание»!',
    rules: '✅ здоровый день +10 · ⚠️ немного вредного −5 · ⛔ вредный −20 · 3 дня ⛔ за неделю — медаль снимается',
    week: 'Последние 14 дней',
    dont: 'Не ешьте',
  },
};
const ICON: Record<Verdict, string> = { safe: '✅', caution: '⚠️', danger: '⛔', info: '💡' };
const CLS: Record<Verdict, string> = { safe: 'food-safe', caution: 'food-caution', danger: 'food-danger', info: 'food-info' };

export function FoodDiaryCard({ enabled }: { enabled: boolean }) {
  const { lang } = useI18n();
  const l = L[lang];
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['food-diary'], queryFn: () => api.get<Diary>('/food/diary') });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<EvalRes | null>(null);
  const d = q.data;

  const check = async () => {
    if (text.trim().length < 2 || busy) return;
    setBusy(true);
    try {
      const r = await api.post<EvalRes>('/food/diary', { text });
      setLast(r);
      setText('');
      void qc.invalidateQueries({ queryKey: ['food-diary'] });
      void qc.invalidateQueries({ queryKey: ['achievements'] });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const save = async (body: { foodOn?: boolean; foodTime?: string }) => {
    try {
      await api.put('/food/settings', body);
      void qc.invalidateQueries({ queryKey: ['food-diary'] });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    }
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader icon={<UtensilsCrossed className="h-4 w-4" />} title={l.title} subtitle={l.sub} />
      <div className="space-y-4 p-5">
        {/* Хол, рӯзҳо, медал */}
        <div className="grid grid-cols-4 gap-2 text-center" data-testid="food-stats">
          {[
            { k: l.points, v: d ? (d.total > 0 ? `+${d.total}` : String(d.total)) : '—', e: '⭐', c: d && d.total < 0 ? 'text-rose-500' : '' },
            { k: l.streak, v: d ? `${d.streak}/7` : '—', e: '🔥', c: '' },
            { k: l.bad, v: d ? `${d.badWeek}/3` : '—', e: '⛔', c: d && d.badWeek >= 2 ? 'text-rose-500' : '' },
            { k: l.medal, v: d ? (d.hasMedal ? l.medalOn : l.medalOff) : '—', e: d?.hasMedal ? '🥗' : '🔒', c: '' },
          ].map((x) => (
            <div key={x.k} className="rounded-2xl bg-slate-500/[0.06] px-1 py-3 dark:bg-white/[0.04]">
              <div className="text-xl">{x.e}</div>
              <div className={clsx('num-hero text-base font-extrabold', x.c)}>{x.v}</div>
              <div className="text-[10px] leading-tight text-slate-500">{x.k}</div>
            </div>
          ))}
        </div>

        {/* 14 рӯз */}
        {d && d.days.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-500">{l.week}</p>
            <div className="flex flex-wrap gap-1.5">
              {[...d.days].reverse().map((x) => (
                <span key={x.day} title={`${x.day}: ${x.result?.title ?? ''}`} className={clsx('food-day', CLS[x.verdict])}>
                  <span className="text-[10px] font-bold">{x.day.slice(8)}</span>
                  <span>{ICON[x.verdict]}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        <p className="text-[11px] leading-relaxed text-slate-500">{l.rules}</p>

        {/* Навиштан */}
        <div>
          <label className="mb-1.5 block text-sm font-bold">{l.q}</label>
          <textarea data-testid="diary-text" value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={2000} placeholder={l.ph} className="input w-full resize-none" />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Bell className="h-4 w-4" />
              <input type="checkbox" checked={d?.foodOn ?? true} onChange={(e) => void save({ foodOn: e.target.checked })} className="h-4 w-4 accent-fuchsia-500" />
              {l.ask}
              <input type="time" value={d?.foodTime ?? '22:00'} onChange={(e) => e.target.value && void save({ foodTime: e.target.value })} className="input h-8 w-[92px] px-2 py-0 text-xs" />
            </label>
            <Button className="ml-auto" onClick={() => void check()} loading={busy} disabled={!enabled || text.trim().length < 2} data-testid="diary-check">
              {l.check}
            </Button>
          </div>
        </div>

        {busy && (
          <p className="flex items-center gap-2 text-sm font-semibold"><Loader2 className="h-4 w-4 animate-spin text-fuchsia-500" /> AI…</p>
        )}

        {last && (
          <div className={clsx('food-result overflow-hidden rounded-2xl border border-white/10', CLS[last.result.verdict])} data-testid="diary-result" data-verdict={last.result.verdict}>
            <div className="food-head flex items-center gap-3 px-4 py-3">
              <span className="food-emoji">{ICON[last.result.verdict]}</span>
              <div className="min-w-0 flex-1">
                <h3 className="font-extrabold leading-tight">{last.result.title}</h3>
                <p className="text-xs opacity-90">{l.points}: {last.points > 0 ? `+${last.points}` : last.points}</p>
              </div>
              <span className="food-points">{last.points > 0 ? `+${last.points}` : last.points}</span>
            </div>
            <div className="space-y-3 p-4 text-sm">
              <p>{last.result.summary}</p>
              {last.result.calories ? <p className="kcal-badge">🔥 {lang === 'ru' ? 'За день' : 'Дар як рӯз'} ~{last.result.calories} {lang === 'ru' ? 'ккал' : 'ккал'}</p> : null}
              <ul className="space-y-1.5">
                {last.result.items.map((i, k) => (
                  <li key={k} className={clsx('flex items-start gap-2 rounded-xl p-2', i.risk === 'high' ? 'bg-rose-500/10' : i.risk === 'medium' ? 'bg-amber-500/10' : 'bg-emerald-500/10')}>
                    <span>{i.risk === 'high' ? '🔴' : i.risk === 'medium' ? '🟡' : '🟢'}</span>
                    <span className="min-w-0">
                      <b>{i.name}</b> {i.risk === 'high' && <span className="ml-1 rounded-md bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{l.dont}</span>}
                      <span className="block text-slate-600 dark:text-slate-300">{i.why}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {last.result.advice.length > 0 && (
                <ul className="list-disc space-y-1 rounded-xl bg-emerald-500/10 p-3 pl-7">{last.result.advice.map((a, k) => <li key={k}>{a}</li>)}</ul>
              )}
              {last.lostMedal && <p className="rounded-xl bg-rose-500/15 p-3 font-bold text-rose-600 dark:text-rose-300">{l.lost}</p>}
              {last.newMedal && <p className="rounded-xl bg-emerald-500/15 p-3 font-bold text-emerald-600 dark:text-emerald-300">{l.won}</p>}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
