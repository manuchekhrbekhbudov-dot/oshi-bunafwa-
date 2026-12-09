/**
 * 💵 «Имрӯз чанд сарф кунам?» — то рӯзи маош пулро баробар тақсим мекунад.
 */
import { useEffect, useId, useState } from 'react';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings2, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { useI18n } from '../i18n';
import { formatMoney } from '../lib/format';
import type { Currency } from '../lib/types';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { useCountUp } from './ui/Cinema';

export interface SpendPlan {
  enabled: boolean;
  payday: number | null;
  reserve: string;
  base?: Currency;
  nextPayday?: string;
  daysLeft?: number;
  available?: string;
  daily?: string;
  spentToday?: string;
  leftToday?: string;
  pct?: number;
  state?: 'ok' | 'warn' | 'over';
  upcoming?: { id: string; title: string; day: string; amount: string }[];
  upcomingTotal?: string;
  forecast?: { avgDaily: string; runoutDay: string | null; beforePayday: boolean; cutPerDay: string };
}

const L = {
  tg: {
    title: 'Имрӯз чанд сарф кунам?',
    intro: 'Рӯзи маошро гӯед — ман ҳар рӯз ҳисоб мекунам, ки чанд сарф кардан мумкин аст, то пул то маош расад.',
    setup: 'Танзим кардан',
    canToday: 'Имрӯз мумкин',
    left: 'монд',
    over: 'зиёдатӣ',
    spent: 'Сарф шуд',
    toPay: (n: number, d: string) => `То маош ${n} рӯз · ${d}`,
    free: 'Пули озод',
    bills: 'Пардохтҳои доимӣ',
    reserve: 'Захира',
    modal: 'Рӯзи маош',
    modalSub: 'Маош ҳар моҳ дар кадом рӯз меояд?',
    reserveLabel: 'Захира (ин маблағ дастнохӯрда мемонад)',
    save: 'Нигоҳ доштан',
    off: 'Хомӯш кардан',
    states: { ok: 'Хуб! Дар доираи меъёр 👍', warn: 'Эҳтиёт! Қариб тамом шуд', over: 'Меъёри имрӯз гузашт' },
    tip: 'Огоҳӣ ба Telegram меояд, агар аз меъёр гузаред. Дар бот: /pul',
  },
  ru: {
    title: 'Сколько можно потратить сегодня?',
    intro: 'Укажите день зарплаты — я каждый день буду считать, сколько можно тратить, чтобы денег хватило до зарплаты.',
    setup: 'Настроить',
    canToday: 'Сегодня можно',
    left: 'осталось',
    over: 'перерасход',
    spent: 'Потрачено',
    toPay: (n: number, d: string) => `До зарплаты ${n} дн. · ${d}`,
    free: 'Свободно',
    bills: 'Регулярные платежи',
    reserve: 'Резерв',
    modal: 'День зарплаты',
    modalSub: 'В какой день месяца приходит зарплата?',
    reserveLabel: 'Резерв (эту сумму не трогаем)',
    save: 'Сохранить',
    off: 'Выключить',
    states: { ok: 'Отлично! В пределах нормы 👍', warn: 'Осторожно! Почти всё', over: 'Норма на сегодня превышена' },
    tip: 'Если превысите норму — придёт уведомление в Telegram. В боте: /pul',
  },
};

export const useSpendPlan = () => useQuery({ queryKey: ['spendPlan'], queryFn: () => api.get<SpendPlan>('/spend-plan') });

const TONE = {
  ok: { ring: '#10b981', text: 'text-emerald-500', bg: 'from-emerald-500/15' },
  warn: { ring: '#f59e0b', text: 'text-amber-500', bg: 'from-amber-500/15' },
  over: { ring: '#f43f5e', text: 'text-rose-500', bg: 'from-rose-500/15' },
};

function Ring({ pct, color }: { pct: number; color: string }) {
  const v = useCountUp(Math.min(100, pct), 1100);
  const r = 42;
  const c = 2 * Math.PI * r;
  const id = useId().replace(/:/g, '');
  const a = (v / 100) * 2 * Math.PI;
  return (
    <svg viewBox="0 0 100 100" className="ring-wow h-24 w-24 -rotate-90" style={{ ['--rc' as string]: color }}>
      <defs>
        <linearGradient id={`rg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={color} />
          <stop offset="1" stopColor="#d946ef" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth="10" className="stroke-slate-200 dark:stroke-white/10" />
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth="10" stroke={`url(#rg${id})`} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} />
      {v > 1 && <circle className="ring-tip" cx={50 + r * Math.cos(a)} cy={50 + r * Math.sin(a)} r="3.2" fill="#fff" />}
    </svg>
  );
}

export function SpendPlanCard({ compact = false }: { compact?: boolean }) {
  const { lang } = useI18n();
  const l = L[lang];
  const q = useSpendPlan();
  const [edit, setEdit] = useState(false);
  const p = q.data;
  if (!p) return null;

  if (!p.enabled) {
    return (
      <>
        <div className="card relative animate-fade-up overflow-hidden p-4" data-testid="spend-plan">
          <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-emerald-500/20 blur-2xl" />
          <div className="relative flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-2xl shadow-lg">💵</span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{l.title}</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{l.intro}</p>
            </div>
          </div>
          <Button className="relative mt-3 w-full justify-center" onClick={() => setEdit(true)} icon={<Wallet className="h-4 w-4" />}>
            {l.setup}
          </Button>
        </div>
        <PlanModal open={edit} onClose={() => setEdit(false)} plan={p} />
      </>
    );
  }

  const base = p.base ?? 'TJS';
  const st = p.state ?? 'ok';
  const tone = TONE[st];
  const left = Number(p.leftToday);
  const [y, m, d] = (p.nextPayday ?? '').split('-');
  return (
    <>
      <div className={clsx('card relative animate-fade-up overflow-hidden bg-gradient-to-br to-transparent p-4', tone.bg)} data-testid="spend-plan">
        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            <Ring pct={p.pct ?? 0} color={tone.ring} />
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <p className={clsx('num text-lg font-black leading-none', tone.text)}>{Math.min(999, p.pct ?? 0)}%</p>
                <p className="text-[10px] text-slate-500">{l.spent}</p>
              </div>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">💵 {l.canToday}</p>
              <button onClick={() => setEdit(true)} className="-m-1 rounded-lg p-1 text-slate-400 hover:text-brand-500" aria-label={l.setup} data-testid="spend-plan-edit">
                <Settings2 className="h-4 w-4" />
              </button>
            </div>
            <p className="num text-2xl font-black tracking-tight" data-testid="spend-daily">{formatMoney(p.daily, base)}</p>
            <p className={clsx('num text-sm font-bold', tone.text)}>
              {left >= 0 ? `${l.left} ${formatMoney(p.leftToday, base)}` : `${l.over} ${formatMoney(String(-left), base)}`}
            </p>
            <p className="mt-1 text-xs text-slate-500">📅 {l.toPay(p.daysLeft ?? 0, `${d}.${m}.${y}`)}</p>
          </div>
        </div>
        {!compact && (
          <>
            <p className={clsx('mt-3 rounded-xl bg-white/50 px-3 py-2 text-xs font-semibold dark:bg-white/[0.04]', tone.text)}>{l.states[st]}</p>
            {p.forecast && Number(p.forecast.avgDaily) > 0 && (
              <div data-testid="forecast" className={clsx('forecast mt-2 rounded-xl px-3 py-2 text-xs', p.forecast.runoutDay ? 'forecast-bad' : 'forecast-ok')}>
                {p.forecast.runoutDay ? (
                  <>
                    <b>⚠️ {lang === 'ru' ? 'Прогноз: деньги закончатся' : 'Пешгӯӣ: пул тамом мешавад'} ~{p.forecast.runoutDay.slice(8)}.{p.forecast.runoutDay.slice(5, 7)}</b>
                    <span className="block opacity-90">
                      {lang === 'ru' ? 'Тратьте на' : 'Рӯзе'} <b className="num">{formatMoney(p.forecast.cutPerDay, base)}</b> {lang === 'ru' ? 'в день меньше — хватит до зарплаты' : 'камтар сарф кунед — то маош мерасад'}
                    </span>
                  </>
                ) : (
                  <b>📈 {lang === 'ru' ? 'Прогноз: при ваших тратах денег хватит до зарплаты 👍' : 'Пешгӯӣ: бо хароҷоти ҳозира пул то маош мерасад 👍'} <span className="font-normal opacity-80">(~{formatMoney(p.forecast.avgDaily, base)}/{lang === 'ru' ? 'день' : 'рӯз'})</span></b>
                )}
              </div>
            )}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
              <span>💰 {l.free}: <b className="num">{formatMoney(p.available, base)}</b></span>
              {Number(p.upcomingTotal) > 0 && <span>🔁 {l.bills}: <b className="num">−{formatMoney(p.upcomingTotal, base)}</b></span>}
              {Number(p.reserve) > 0 && <span>🔒 {l.reserve}: <b className="num">−{formatMoney(p.reserve, base)}</b></span>}
            </div>
          </>
        )}
      </div>
      <PlanModal open={edit} onClose={() => setEdit(false)} plan={p} />
    </>
  );
}

function PlanModal({ open, onClose, plan }: { open: boolean; onClose: () => void; plan: SpendPlan }) {
  const { lang } = useI18n();
  const l = L[lang];
  const qc = useQueryClient();
  const [day, setDay] = useState<number | null>(plan.payday);
  const [reserve, setReserve] = useState(Number(plan.reserve) ? String(Number(plan.reserve)) : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open) {
      setDay(plan.payday);
      setReserve(Number(plan.reserve) ? String(Number(plan.reserve)) : '');
      setErr('');
    }
  }, [open, plan.payday, plan.reserve]);
  const save = async (payday: number | null) => {
    setBusy(true);
    setErr('');
    try {
      const r = await api.put<SpendPlan>('/spend-plan', { payday, reserve: reserve.trim().replace(',', '.') || '0' });
      qc.setQueryData(['spendPlan'], r);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`💵 ${l.modal}`}
      subtitle={l.modalSub}
      footer={
        <>
          {plan.enabled && (
            <Button variant="secondary" onClick={() => save(null)} disabled={busy}>
              {l.off}
            </Button>
          )}
          <Button onClick={() => day && save(day)} disabled={!day} loading={busy} className="flex-1 justify-center" data-testid="spend-plan-save">
            {l.save}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-7 gap-1.5" data-testid="payday-grid">
        {Array.from({ length: 31 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setDay(n)}
            className={clsx(
              'num aspect-square rounded-xl text-sm font-bold transition active:scale-90',
              day === n ? 'scale-105 bg-gradient-to-br from-brand-600 to-blue-600 text-white shadow-glow' : 'bg-slate-100 text-slate-600 dark:bg-white/[0.05] dark:text-slate-300',
            )}
          >
            {n}
          </button>
        ))}
      </div>
      <label className="label mt-4">{l.reserveLabel}</label>
      <input className="input num" inputMode="decimal" placeholder="0" value={reserve} onChange={(e) => setReserve(e.target.value)} data-testid="spend-reserve" />
      <p className="mt-3 text-xs text-slate-500">🔔 {l.tip}</p>
      {err && <p className="mt-2 text-sm text-rose-500">{err}</p>}
    </Modal>
  );
}
