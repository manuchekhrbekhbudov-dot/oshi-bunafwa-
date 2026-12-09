/** ⚖️ Вазн ва 🏋️ машқи рӯзона */
import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Dumbbell, Scale } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { Card, CardHeader } from './ui/misc';
import { Button } from './ui/Button';
import { useToast } from './ui/Toast';

type L = { tg: string; ru: string };
interface Body {
  weights: { day: string; kg: number }[];
  current: number | null;
  change30: number | null;
  goal: number | null;
  heightCm: number | null;
  bmi: number | null;
  weightAskOn: boolean;
  workoutOn: boolean;
  workoutTime: string;
  workout: { title: L; steps: L[] };
  workoutDoneToday: boolean;
  workoutStreak: number;
  workoutTotal: number;
}

const useBody = () => useQuery({ queryKey: ['body'], queryFn: () => api.get<Body>('/body') });

function useSave() {
  const qc = useQueryClient();
  const toast = useToast();
  return async (url: string, body: unknown, method: 'post' | 'put' = 'put') => {
    try {
      const r = method === 'put' ? await api.put<Body>(url, body) : await api.post<Body>(url, body);
      qc.setQueryData(['body'], r);
      return r;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
      return null;
    }
  };
}

function Spark({ data, goal }: { data: { day: string; kg: number }[]; goal: number | null }) {
  if (data.length < 2) return null;
  const vals = data.map((d) => d.kg).concat(goal ? [goal] : []);
  const lo = Math.min(...vals) - 0.5;
  const hi = Math.max(...vals) + 0.5;
  const W = 300;
  const H = 80;
  const x = (i: number) => (i / (data.length - 1)) * W;
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
  const pts = data.map((d, i) => `${x(i)},${y(d.kg)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H + 6}`} className="h-24 w-full overflow-visible" preserveAspectRatio="none" data-testid="weight-chart">
      <defs>
        <linearGradient id="wfill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#a855f7" stopOpacity=".35" />
          <stop offset="1" stopColor="#a855f7" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="wline" x1="0" x2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      {goal && <line x1="0" x2={W} y1={y(goal)} y2={y(goal)} stroke="#10b981" strokeDasharray="5 5" strokeWidth="1.5" />}
      <polygon points={`0,${H} ${pts} ${W},${H}`} fill="url(#wfill)" />
      <polyline points={pts} fill="none" stroke="url(#wline)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={x(data.length - 1)} cy={y(data[data.length - 1].kg)} r="5" fill="#fff" stroke="#ec4899" strokeWidth="3" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function WeightCard() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const q = useBody();
  const save = useSave();
  const b = q.data;
  const [kg, setKg] = useState('');
  const [goal, setGoal] = useState('');
  const [height, setHeight] = useState('');
  useEffect(() => {
    if (b) {
      setGoal(b.goal ? String(b.goal) : '');
      setHeight(b.heightCm ? String(b.heightCm) : '');
    }
  }, [b?.goal, b?.heightCm]); // eslint-disable-line react-hooks/exhaustive-deps
  const num = (s: string) => Number(s.replace(',', '.'));
  const bmiTxt = (v: number) => (v < 18.5 ? (ru ? 'недовес' : 'вазни кам') : v < 25 ? (ru ? 'норма ✅' : 'меъёр ✅') : v < 30 ? (ru ? 'лишний вес' : 'вазни зиёдатӣ') : ru ? 'ожирение' : 'фарбеҳӣ');

  return (
    <Card>
      <CardHeader icon={<Scale className="h-4 w-4" />} title={ru ? '⚖️ Вес' : '⚖️ Вазн'} subtitle={ru ? 'Каждое воскресенье бот спросит ваш вес' : 'Ҳар якшанбе бот вазнатонро мепурсад'} />
      <div className="space-y-4 p-5">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-slate-500/[0.06] p-3 dark:bg-white/[0.04]">
            <p className="num-hero text-xl font-extrabold">{b?.current ?? '—'}</p>
            <p className="text-[10px] text-slate-500">{ru ? 'кг сейчас' : 'кг ҳозир'}</p>
          </div>
          <div className="rounded-2xl bg-slate-500/[0.06] p-3 dark:bg-white/[0.04]">
            <p className={clsx('num-hero text-xl font-extrabold', b?.change30 && b.change30 < 0 ? 'text-emerald-500' : b?.change30 && b.change30 > 0 ? 'text-rose-500' : '')}>
              {b?.change30 != null ? `${b.change30 > 0 ? '+' : ''}${b.change30}` : '—'}
            </p>
            <p className="text-[10px] text-slate-500">{ru ? 'кг за месяц' : 'кг дар моҳ'}</p>
          </div>
          <div className="rounded-2xl bg-slate-500/[0.06] p-3 dark:bg-white/[0.04]">
            <p className="num-hero text-xl font-extrabold">{b?.bmi ?? '—'}</p>
            <p className="text-[10px] text-slate-500">BMI{b?.bmi ? ` · ${bmiTxt(b.bmi)}` : ''}</p>
          </div>
        </div>
        {b && <Spark data={b.weights.slice(-30)} goal={b.goal} />}
        {b?.goal && b.current && (
          <p className="text-sm font-semibold">🎯 {ru ? 'До цели' : 'То ҳадаф'}: {Math.abs(Math.round((b.current - b.goal) * 10) / 10)} {ru ? 'кг' : 'кг'} {b.current > b.goal ? '↓' : '↑'}</p>
        )}
        <div className="flex gap-2">
          <input className="input num flex-1" inputMode="decimal" placeholder={ru ? 'Вес сегодня, кг' : 'Вазни имрӯз, кг'} value={kg} onChange={(e) => setKg(e.target.value)} data-testid="weight-input" />
          <Button disabled={!(num(kg) >= 30 && num(kg) <= 300)} onClick={async () => { if (await save('/body/weight', { kg: num(kg) }, 'post')) setKg(''); }} data-testid="weight-save">
            {ru ? 'Записать' : 'Сабт'}
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold text-slate-500">
            🎯 {ru ? 'Цель, кг' : 'Ҳадаф, кг'}
            <input className="input num mt-1 w-full" inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} onBlur={() => void save('/body/settings', { weightGoal: goal ? num(goal) : null })} />
          </label>
          <label className="text-xs font-semibold text-slate-500">
            📏 {ru ? 'Рост, см' : 'Қад, см'}
            <input className="input num mt-1 w-full" inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value)} onBlur={() => void save('/body/settings', { heightCm: height ? Math.round(num(height)) : null })} />
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="h-4 w-4 accent-fuchsia-500" checked={b?.weightAskOn ?? false} onChange={(e) => void save('/body/settings', { weightAskOn: e.target.checked })} />
          {ru ? 'Спрашивать вес в Telegram каждое воскресенье' : 'Ҳар якшанбе вазнро дар Telegram пурсад'}
        </label>
      </div>
    </Card>
  );
}

export function WorkoutCard() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const q = useBody();
  const save = useSave();
  const b = q.data;
  return (
    <Card className="overflow-hidden">
      <CardHeader icon={<Dumbbell className="h-4 w-4" />} title={ru ? '🏋️ Тренировка дня' : '🏋️ Машқи рӯз'} subtitle={ru ? '10 минут дома, без снарядов' : '10 дақиқа дар хона, бе асбоб'} />
      {b && (
        <div className="space-y-4 p-5">
          <div className="workout-hero">
            <p className="text-xs font-bold uppercase tracking-wider opacity-80">{ru ? 'Сегодня' : 'Имрӯз'}</p>
            <p className="text-xl font-black">{b.workout.title[lang]}</p>
            <ol className="mt-2 space-y-1 text-sm">
              {b.workout.steps.map((s, i) => (
                <li key={i} className="flex gap-2"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/25 text-[11px] font-bold">{i + 1}</span>{s[lang]}</li>
              ))}
            </ol>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-sm">
              <p className="font-bold">🔥 {b.workoutStreak} {ru ? 'дн. подряд' : 'рӯз пай дар пай'}</p>
              <p className="text-xs text-slate-500">{ru ? 'Всего' : 'Ҳамагӣ'}: {b.workoutTotal} · 🏅 7 {ru ? 'дней = медаль' : 'рӯз = медал'}</p>
            </div>
            <Button className="ml-auto" variant={b.workoutDoneToday ? 'success' : 'primary'} disabled={b.workoutDoneToday} icon={<Check className="h-4 w-4" />} onClick={() => void save('/body/workout/done', {}, 'post')} data-testid="workout-done">
              {b.workoutDoneToday ? (ru ? 'Сделано' : 'Иҷро шуд') : ru ? 'Сделал' : 'Иҷро кардам'}
            </Button>
          </div>
          <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="h-4 w-4 accent-fuchsia-500" checked={b.workoutOn} onChange={(e) => void save('/body/settings', { workoutOn: e.target.checked })} />
            {ru ? 'Присылать тренировку в Telegram в' : 'Машқро ба Telegram фиристад соати'}
            <input type="time" className="input h-8 w-[100px] px-2 py-0 text-xs" value={b.workoutTime} onChange={(e) => e.target.value && void save('/body/settings', { workoutTime: e.target.value })} />
          </label>
        </div>
      )}
    </Card>
  );
}

const PRAYER: Record<string, { tg: string; ru: string; icon: string }> = {
  fajr: { tg: 'Бомдод', ru: 'Фаджр', icon: '🌄' },
  sunrise: { tg: 'Тулӯъ', ru: 'Восход', icon: '☀️' },
  dhuhr: { tg: 'Пешин', ru: 'Зухр', icon: '🌞' },
  asr: { tg: 'Аср', ru: 'Аср', icon: '🌤' },
  maghrib: { tg: 'Шом', ru: 'Магриб', icon: '🌇' },
  isha: { tg: 'Хуфтан', ru: 'Иша', icon: '🌙' },
};

/** 🕌 Вақтҳои намоз барои Душанбе */
export function PrayerCard() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const q = useQuery({ queryKey: ['body'], queryFn: () => api.get<Body & { prayerOn: boolean; prayer: { times: Record<string, string>; next: { prayer: string; time: string; inMinutes: number } | null } }>('/body'), refetchInterval: 60_000 });
  const save = useSave();
  const b = q.data;
  if (!b?.prayer) return null;
  const next = b.prayer.next;
  return (
    <Card className="overflow-hidden">
      <div className="prayer-hero" data-testid="prayer-card">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold">🕌 {ru ? 'Время намаза · Душанбе' : 'Вақтҳои намоз · Душанбе'}</p>
          {next && (
            <p className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
              {PRAYER[next.prayer].icon} {PRAYER[next.prayer][lang]} {ru ? 'через' : 'баъд аз'} {Math.floor(next.inMinutes / 60) ? `${Math.floor(next.inMinutes / 60)} ${ru ? 'ч' : 'с'} ` : ''}{next.inMinutes % 60} {ru ? 'мин' : 'дақ'}
            </p>
          )}
        </div>
        <div className="mt-3 grid grid-cols-6 gap-1 text-center">
          {Object.keys(PRAYER).map((k) => (
            <div key={k} className={clsx('rounded-xl px-0.5 py-2', next?.prayer === k ? 'bg-white text-indigo-700 shadow-lg' : 'bg-white/10')}>
              <div className="text-base">{PRAYER[k].icon}</div>
              <div className="text-[10px] font-semibold leading-tight opacity-90">{PRAYER[k][lang]}</div>
              <div className="num text-xs font-black">{b.prayer.times[k]}</div>
            </div>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2 px-5 py-3 text-sm font-semibold">
        <input type="checkbox" className="h-4 w-4 accent-fuchsia-500" checked={b.prayerOn} onChange={(e) => void save('/body/settings', { prayerOn: e.target.checked })} data-testid="prayer-toggle" />
        {ru ? 'Напоминать в Telegram о каждом намазе' : 'Дар Telegram вақти ҳар намозро хабар диҳад'}
      </label>
    </Card>
  );
}
