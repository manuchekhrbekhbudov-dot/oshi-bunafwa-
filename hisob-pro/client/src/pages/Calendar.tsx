/**
 * 📅 Тақвими хароҷот: рӯзҳои сер-харҷ — сурх, рӯзҳои бе хароҷот — сабз.
 * Ба рӯз ламс кунед — амалиётҳои ҳамон рӯз.
 */
import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '../lib/api';
import { useI18n } from '../i18n';
import { compact, formatMoney } from '../lib/format';
import { formatDay, formatTime, todayKey } from '../lib/dates';
import type { Currency, DailyReport, Summary } from '../lib/types';
import { PageHeader, Skeleton } from '../components/ui/misc';
import { Modal } from '../components/ui/Modal';

interface CalDay { day: string; income: string; expense: string; count: number }
interface Cal {
  month: string;
  base: Currency;
  today: string;
  days: CalDay[];
  summary: Summary;
  maxExpense: string;
  avgExpense: string;
  noSpendDays: number;
  spendDays: number;
}

const MONTHS = {
  tg: ['Январ', 'Феврал', 'Март', 'Апрел', 'Май', 'Июн', 'Июл', 'Август', 'Сентябр', 'Октябр', 'Ноябр', 'Декабр'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
};
const WD = { tg: ['Дш', 'Сш', 'Чш', 'Пш', 'Ҷм', 'Шб', 'Яш'], ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] };
const L = {
  tg: { title: 'Тақвими хароҷот', sub: 'Ба рӯз ламс кунед — хароҷоти ҳамон рӯз', total: 'Хароҷоти моҳ', avg: 'Миёна дар рӯз', free: 'Рӯзҳои бе хароҷот', income: 'Даромади моҳ', none: 'Дар ин рӯз амалиёт нест', noSpend: 'Рӯзи бе хароҷот 🎉', less: 'Кам', more: 'Зиёд', expense: 'Хароҷот', inc: 'Даромад' },
  ru: { title: 'Календарь расходов', sub: 'Нажмите на день — расходы за этот день', total: 'Расходы за месяц', avg: 'В среднем за день', free: 'Дней без расходов', income: 'Доход за месяц', none: 'В этот день операций нет', noSpend: 'День без расходов 🎉', less: 'Мало', more: 'Много', expense: 'Расход', inc: 'Доход' },
};

const shiftMonth = (m: string, n: number) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** Ранги рӯз аз рӯи хароҷот (0–4) */
function level(v: number, max: number) {
  if (v <= 0 || max <= 0) return 0;
  const r = v / max;
  return r > 0.75 ? 4 : r > 0.45 ? 3 : r > 0.2 ? 2 : 1;
}
const HEAT = [
  '',
  'bg-rose-500/15 text-rose-700 dark:text-rose-200',
  'bg-rose-500/35 text-rose-800 dark:text-rose-100',
  'bg-rose-500/60 text-white',
  'bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-[0_0_16px_rgba(244,63,94,.45)]',
];

export default function CalendarPage() {
  const { lang } = useI18n();
  const l = L[lang];
  const [month, setMonth] = useState(() => todayKey().slice(0, 7));
  const [dir, setDir] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['calendar', month], queryFn: () => api.get<Cal>(`/reports/calendar?month=${month}`), placeholderData: (prev) => prev });
  const c = q.data;
  const max = c ? Number(c.maxExpense) : 0;

  const cells = useMemo(() => {
    if (!c) return [];
    const [y, m] = c.month.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0 = якшанбе
    const pad = (first + 6) % 7;
    return [...Array.from({ length: pad }, () => null), ...c.days];
  }, [c]);

  const go = (n: number) => {
    setDir(n);
    setMonth((m) => shiftMonth(m, n));
  };
  const [y, m] = month.split('-').map(Number);

  return (
    <div className="space-y-4">
      <PageHeader title={l.title} subtitle={l.sub} />

      <div className="card p-3 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <button onClick={() => go(-1)} className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 transition active:scale-90 dark:bg-white/[0.06]" aria-label="prev" data-testid="cal-prev">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <p key={month} className="animate-fade-up text-lg font-extrabold" data-testid="cal-month">
            {MONTHS[lang][m - 1]} {y}
          </p>
          <button onClick={() => go(1)} className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 transition active:scale-90 dark:bg-white/[0.06]" aria-label="next" data-testid="cal-next">
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-slate-400 sm:gap-2">
          {WD[lang].map((w, i) => (
            <span key={w} className={clsx(i >= 5 && 'text-brand-400')}>{w}</span>
          ))}
        </div>

        {!c ? (
          <Skeleton className="mt-2 h-72" />
        ) : (
          <div key={c.month} className={clsx('mt-1.5 grid grid-cols-7 gap-1 sm:gap-2', dir < 0 ? 'cal-in-left' : dir > 0 ? 'cal-in-right' : '')} data-testid="cal-grid">
            {cells.map((d, i) => {
              if (!d) return <span key={`p${i}`} />;
              const v = Number(d.expense);
              const future = d.day > c.today;
              const lv = level(v, max);
              const isToday = d.day === c.today;
              return (
                <button
                  key={d.day}
                  onClick={() => !future && setOpen(d.day)}
                  disabled={future}
                  style={{ animationDelay: `${Math.min(i, 40) * 14}ms` }}
                  data-testid={`cal-${d.day}`}
                  className={clsx(
                    'cal-cell relative flex aspect-square flex-col items-center justify-center rounded-xl text-center transition active:scale-90 sm:aspect-[4/3]',
                    future ? 'bg-slate-100 opacity-40 dark:bg-white/[0.03]' : lv ? HEAT[lv] : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                    isToday && 'ring-2 ring-brand-500 ring-offset-2 ring-offset-white dark:ring-offset-ink-900',
                  )}
                >
                  <span className="text-xs font-bold leading-none sm:text-sm">{Number(d.day.slice(8))}</span>
                  {!future && (v > 0 ? <span className="num mt-0.5 text-[9px] font-semibold leading-none opacity-90 sm:text-[11px]">{compact(v)}</span> : <span className="mt-0.5 text-[9px] leading-none">✓</span>)}
                  {Number(d.income) > 0 && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-slate-500">
          <span>{l.less}</span>
          <span className="h-3 w-3 rounded bg-emerald-500/20" />
          {HEAT.slice(1).map((h, i) => <span key={i} className={clsx('h-3 w-3 rounded', h)} />)}
          <span>{l.more}</span>
          <span className="ml-3 flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> {l.inc}</span>
        </div>
      </div>

      {c && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={l.total} value={formatMoney(c.summary.expense, c.base)} tone="text-rose-500" />
          <Stat label={l.avg} value={formatMoney(c.avgExpense, c.base)} />
          <Stat label={l.free} value={`${c.noSpendDays} 🎉`} tone="text-emerald-500" />
          <Stat label={l.income} value={formatMoney(c.summary.income, c.base)} tone="text-emerald-500" />
        </div>
      )}

      <DayModal day={open} onClose={() => setOpen(null)} lang={lang} />
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={clsx('num mt-1 text-lg font-extrabold', tone)}>{value}</p>
    </div>
  );
}

function DayModal({ day, onClose, lang }: { day: string | null; onClose: () => void; lang: 'tg' | 'ru' }) {
  const l = L[lang];
  const q = useQuery({ queryKey: ['reports', 'daily', day], queryFn: () => api.get<DailyReport>(`/reports/daily?date=${day}`), enabled: !!day });
  const r = q.data;
  const txs = (r?.transactions ?? []).filter((t) => t.type === 'EXPENSE' || t.type === 'INCOME');
  return (
    <Modal open={!!day} onClose={onClose} title={day ? formatDay(day, lang, true) : ''}>
      {!r ? (
        <Skeleton className="h-40" />
      ) : (
        <div data-testid="cal-day">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-rose-500/10 p-3"><p className="text-[11px] text-slate-500">{l.expense}</p><p className="num font-extrabold text-rose-500">{formatMoney(r.summary.expense, r.summary.viewCurrency)}</p></div>
            <div className="rounded-xl bg-emerald-500/10 p-3"><p className="text-[11px] text-slate-500">{l.inc}</p><p className="num font-extrabold text-emerald-500">{formatMoney(r.summary.income, r.summary.viewCurrency)}</p></div>
          </div>
          {txs.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">{Number(r.summary.expense) === 0 ? l.noSpend : l.none}</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/[0.06]">
              {txs.map((t, i) => (
                <li key={t.id} className="flex animate-fade-up items-center gap-3 py-2.5" style={{ animationDelay: `${i * 40}ms` }}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: t.category?.color ?? (t.type === 'INCOME' ? '#10b981' : '#f43f5e') }}>
                    {t.type === 'INCOME' ? '↓' : '↑'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{t.purpose || t.category?.name || t.note || '—'}</p>
                    <p className="text-[11px] text-slate-500">{formatTime(t.occurredAt)} · {t.category?.name ?? ''}{t.account ? ` · ${t.account.name}` : ''}</p>
                  </div>
                  <p className={clsx('num shrink-0 text-sm font-bold', t.type === 'INCOME' ? 'text-emerald-500' : 'text-rose-500')}>
                    {t.type === 'INCOME' ? '+' : '−'}{formatMoney(t.amount, t.currency)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
