import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Share2, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatMoney } from '../lib/format';
import { formatDay } from '../lib/dates';
import { useI18n } from '../i18n';
import { useCountUp } from '../components/ui/Cinema';
import type { Currency } from '../lib/types';

type Share = { name: string; color: string; amount: string; share: string };
export type YearData = {
  year: number; base: Currency; isComplete: boolean;
  summary: { income: string; expense: string; net: string; incomeCount: number; expenseCount: number };
  txCount: number; activeDays: number; longestStreak: number; noSpendDays: number; daysPassed: number; avgDaily: string;
  savingsRate: number | null; persona: 'starter' | 'master' | 'saver' | 'balanced' | 'spender';
  months: { month: string; income: string; expense: string }[];
  maxMonth: { month: string; expense: string } | null; minMonth: { month: string; expense: string } | null;
  topDay: { day: string; expense: string } | null;
  topCategories: Share[]; topIncome: Share[];
  biggest: { amount: string; note: string | null; category: string | null; color: string | null; day: string } | null;
  life: { steps: number; water: number; habits: number; medals: number; photos: number };
};

const MONTHS = {
  tg: ['Январ', 'Феврал', 'Март', 'Апрел', 'Май', 'Июн', 'Июл', 'Август', 'Сентябр', 'Октябр', 'Ноябр', 'Декабр'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
};

const T = {
  tg: {
    intro: 'дар як нигоҳ', introSub: 'Биё бубинем, соли ту чӣ гуна гузашт', tap: 'Барои давом ламс кунед →',
    inOut: 'Пули ту дар ин сол', income: 'Даромад', expense: 'Хароҷот', entries: 'сабт', days: 'рӯз фаъол буд',
    saved: 'Ту ҷамъ кардӣ', lost: 'Хароҷот аз даромад зиёд шуд', ofIncome: 'аз даромад',
    whereTitle: 'Пулҳо ба куҷо рафтанд?', top1: 'Ҷои аввал',
    monthsTitle: 'Сол моҳ ба моҳ', maxMonth: 'Моҳи «гарон»', minMonth: 'Моҳи сарфакор',
    bigTitle: 'Хариди калонтарин', topDay: 'Рӯзи пурхарҷ',
    discTitle: 'Интизоми ту', noSpend: 'рӯз бе хароҷот', streak: 'рӯз пай дар пай сабт', avg: 'дар як рӯз ба ҳисоби миёна',
    lifeTitle: 'На танҳо пул', steps: 'қадам', water: 'стакан об', habits: 'одат иҷро шуд', medals: 'медал',
    outro: 'Соли ту', share: 'Мубодила', again: 'Аз нав', close: 'Пӯшидан', next: 'Соли {y} боз беҳтар мешавад! 🚀',
    empty: 'Дар ин сол ҳанӯз сабт нест', soFar: 'то имрӯз',
    persona: { master: ['🏆', 'Устоди пасандоз', 'Аз ҳар 10 сомонӣ зиёда аз 3-тоашро нигоҳ доштӣ'], saver: ['💎', 'Сарфакори доно', 'Ту пул ҷамъ мекунӣ — ин одати тиллоӣ аст'], balanced: ['⚖️', 'Мувозинатнигоҳдор', 'Даромад ва хароҷот баробар — қадами навбатӣ: пасандоз'], spender: ['🔥', 'Ҳаёти пурҷӯш', 'Хароҷот аз даромад зиёд буд — соли нав нақша кашем'], starter: ['🌱', 'Оғози роҳ', 'Ҳар сабт — қадам ба сӯи озодии молиявӣ'] },
  },
  ru: {
    intro: 'одним взглядом', introSub: 'Давай посмотрим, каким был твой год', tap: 'Нажмите, чтобы продолжить →',
    inOut: 'Твои деньги за год', income: 'Доход', expense: 'Расходы', entries: 'записей', days: 'активных дней',
    saved: 'Ты накопил', lost: 'Расходы превысили доход', ofIncome: 'от дохода',
    whereTitle: 'Куда ушли деньги?', top1: 'Первое место',
    monthsTitle: 'Год по месяцам', maxMonth: 'Самый «дорогой» месяц', minMonth: 'Самый экономный',
    bigTitle: 'Самая крупная покупка', topDay: 'Самый затратный день',
    discTitle: 'Твоя дисциплина', noSpend: 'дней без расходов', streak: 'дней подряд с записями', avg: 'в среднем в день',
    lifeTitle: 'Не только деньги', steps: 'шагов', water: 'стаканов воды', habits: 'привычек выполнено', medals: 'медалей',
    outro: 'Твой год', share: 'Поделиться', again: 'Заново', close: 'Закрыть', next: '{y} год будет ещё лучше! 🚀',
    empty: 'В этом году пока нет записей', soFar: 'на сегодня',
    persona: { master: ['🏆', 'Мастер накоплений', 'Из каждых 10 сомони ты сохранил больше 3'], saver: ['💎', 'Мудрый экономист', 'Ты копишь — это золотая привычка'], balanced: ['⚖️', 'Хранитель баланса', 'Доход и расходы равны — следующий шаг: накопления'], spender: ['🔥', 'Яркая жизнь', 'Расходы превысили доход — в новом году составим план'], starter: ['🌱', 'Начало пути', 'Каждая запись — шаг к финансовой свободе'] },
  },
};

const SLIDE_MS = 6500;
const BG = [
  'from-indigo-700 via-violet-700 to-fuchsia-700',
  'from-emerald-600 via-teal-700 to-cyan-800',
  'from-sky-600 via-blue-700 to-indigo-800',
  'from-rose-600 via-pink-700 to-purple-800',
  'from-amber-500 via-orange-600 to-rose-700',
  'from-fuchsia-600 via-purple-700 to-indigo-800',
  'from-teal-500 via-emerald-600 to-green-800',
  'from-cyan-500 via-sky-600 to-blue-800',
  'from-violet-700 via-indigo-800 to-slate-900',
];

function Count({ value, money, cur }: { value: number; money?: boolean; cur?: Currency }) {
  const n = useCountUp(value, 1400);
  return <>{money ? formatMoney(n.toFixed(2), cur) : Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ')}</>;
}

function Big({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('yr-pop text-5xl font-black tracking-tight drop-shadow-lg sm:text-6xl', className)}>{children}</div>;
}

function Confetti() {
  const pieces = useMemo(() => Array.from({ length: 90 }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 1.2, dur: 2.4 + Math.random() * 2, size: 6 + Math.random() * 8, color: ['#f472b6', '#facc15', '#34d399', '#60a5fa', '#a78bfa', '#fb923c'][i % 6], drift: (Math.random() - 0.5) * 220 })), []);
  return <>{pieces.map((p, i) => <span key={i} className="confetti-piece" style={{ left: `${p.left}%`, width: p.size, height: p.size * 0.5, background: p.color, borderRadius: 2, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, ['--drift' as string]: `${p.drift}px` }} />)}</>;
}

function buildSlides(d: YearData, lang: 'tg' | 'ru'): ReactNode[] {
  const t = T[lang];
  const cur = d.base;
  const M = (k: string) => MONTHS[lang][Number(k.slice(5, 7)) - 1];
  const [pIcon, pTitle, pText] = t.persona[d.persona];
  const net = Number(d.summary.net);
  const maxExp = Math.max(1, ...d.months.map((m) => Number(m.expense)));
  const slides: ReactNode[] = [];

  slides.push(
    <div className="text-center">
      <div className="yr-float mb-6 text-7xl">🎆</div>
      <div className="yr-pop text-[5.5rem] font-black leading-none tracking-tighter text-white drop-shadow-[0_0_30px_rgba(255,255,255,.35)]">{d.year}</div>
      <div className="yr-up mt-3 text-2xl font-bold" style={{ animationDelay: '.25s' }}>{t.intro}</div>
      <div className="yr-up mt-6 text-lg text-white/80" style={{ animationDelay: '.5s' }}>{d.txCount ? t.introSub : t.empty}</div>
      {!d.isComplete && <div className="yr-up mt-2 text-sm text-white/60" style={{ animationDelay: '.6s' }}>({t.soFar})</div>}
      <div className="yr-up mt-14 text-sm text-white/60" style={{ animationDelay: '1s' }}>{t.tap}</div>
    </div>,
  );
  if (!d.txCount) return slides;

  slides.push(
    <div>
      <div className="yr-up text-xl font-semibold text-white/80">{t.inOut}</div>
      <div className="mt-8 space-y-6">
        <div className="yr-up" style={{ animationDelay: '.15s' }}><div className="text-sm uppercase tracking-widest text-emerald-200">↗ {t.income}</div><Big><Count value={Number(d.summary.income)} money cur={cur} /></Big></div>
        <div className="yr-up" style={{ animationDelay: '.45s' }}><div className="text-sm uppercase tracking-widest text-rose-200">↘ {t.expense}</div><Big><Count value={Number(d.summary.expense)} money cur={cur} /></Big></div>
      </div>
      <div className="yr-up mt-10 flex gap-6 text-white/85" style={{ animationDelay: '.8s' }}>
        <div><div className="text-3xl font-bold"><Count value={d.txCount} /></div><div className="text-sm">{t.entries}</div></div>
        <div><div className="text-3xl font-bold"><Count value={d.activeDays} /></div><div className="text-sm">{t.days}</div></div>
      </div>
    </div>,
  );

  const rate = Math.max(0, Math.min(100, d.savingsRate ?? 0));
  slides.push(
    <div className="text-center">
      <div className="yr-up text-xl font-semibold text-white/85">{net >= 0 ? t.saved : t.lost}</div>
      <Big className={clsx('mt-4', net < 0 && 'text-rose-200')}><Count value={Math.abs(net)} money cur={cur} /></Big>
      {d.savingsRate !== null && (
        <div className="yr-pop relative mx-auto mt-10 h-44 w-44" style={{ animationDelay: '.3s' }}>
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="10" />
            <circle cx="50" cy="50" r="42" fill="none" stroke="white" strokeWidth="10" strokeLinecap="round" strokeDasharray={264} strokeDashoffset={264 - (264 * rate) / 100} className="yr-ring" />
          </svg>
          <div className="absolute inset-0 grid place-items-center"><div><div className="text-4xl font-black"><Count value={d.savingsRate} />%</div><div className="text-xs text-white/75">{t.ofIncome}</div></div></div>
        </div>
      )}
    </div>,
  );

  if (d.topCategories.length) {
    const top = d.topCategories[0]!;
    slides.push(
      <div>
        <div className="yr-up text-2xl font-bold">{t.whereTitle}</div>
        <div className="yr-pop mt-6 rounded-3xl bg-white/15 p-5 backdrop-blur" style={{ animationDelay: '.15s' }}>
          <div className="text-sm text-white/75">🥇 {t.top1}</div>
          <div className="mt-1 text-3xl font-black">{top.name}</div>
          <div className="text-lg text-white/90">{formatMoney(top.amount, cur)} · {top.share}%</div>
        </div>
        <div className="mt-6 space-y-3">
          {d.topCategories.map((c, i) => (
            <div key={c.name} className="yr-up" style={{ animationDelay: `${0.35 + i * 0.15}s` }}>
              <div className="flex justify-between text-sm"><span>{i + 1}. {c.name}</span><span className="text-white/80">{c.share}%</span></div>
              <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/15"><div className="yr-bar h-full rounded-full" style={{ width: `${c.share}%`, background: c.color, animationDelay: `${0.45 + i * 0.15}s` }} /></div>
            </div>
          ))}
        </div>
      </div>,
    );
  }

  slides.push(
    <div>
      <div className="yr-up text-2xl font-bold">{t.monthsTitle}</div>
      <div className="mt-8 flex h-48 items-end gap-1.5">
        {d.months.map((m, i) => {
          const h = (Number(m.expense) / maxExp) * 100;
          const isMax = d.maxMonth?.month === m.month;
          return (
            <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <div className="flex w-full flex-1 items-end"><div className={clsx('yr-grow w-full rounded-t-md', isMax ? 'bg-white shadow-[0_0_16px_rgba(255,255,255,.7)]' : 'bg-white/45')} style={{ height: `${Math.max(2, h)}%`, animationDelay: `${0.1 + i * 0.06}s` }} /></div>
              <div className="text-[10px] text-white/70">{MONTHS[lang][i]!.slice(0, 1)}</div>
            </div>
          );
        })}
      </div>
      <div className="mt-8 grid grid-cols-2 gap-3">
        {d.maxMonth && <div className="yr-up rounded-2xl bg-white/15 p-4" style={{ animationDelay: '.9s' }}><div className="text-xs text-white/75">📈 {t.maxMonth}</div><div className="mt-1 text-xl font-bold">{M(d.maxMonth.month)}</div><div className="text-sm">{formatMoney(d.maxMonth.expense, cur)}</div></div>}
        {d.minMonth && d.minMonth.month !== d.maxMonth?.month && <div className="yr-up rounded-2xl bg-white/15 p-4" style={{ animationDelay: '1.05s' }}><div className="text-xs text-white/75">🌿 {t.minMonth}</div><div className="mt-1 text-xl font-bold">{M(d.minMonth.month)}</div><div className="text-sm">{formatMoney(d.minMonth.expense, cur)}</div></div>}
      </div>
    </div>,
  );

  if (d.biggest) {
    slides.push(
      <div className="text-center">
        <div className="yr-up text-xl font-semibold text-white/85">{t.bigTitle}</div>
        <div className="yr-float my-6 text-7xl">🛍️</div>
        <Big><Count value={Number(d.biggest.amount)} money cur={cur} /></Big>
        <div className="yr-up mt-3 text-xl font-semibold" style={{ animationDelay: '.3s' }}>{d.biggest.note || d.biggest.category}</div>
        <div className="yr-up text-white/75" style={{ animationDelay: '.4s' }}>{formatDay(d.biggest.day, lang)}</div>
        {d.topDay && (
          <div className="yr-up mx-auto mt-10 max-w-xs rounded-2xl bg-white/15 p-4" style={{ animationDelay: '.8s' }}>
            <div className="text-xs text-white/75">📅 {t.topDay}</div>
            <div className="mt-1 text-lg font-bold">{formatDay(d.topDay.day, lang, true)}</div>
            <div>{formatMoney(d.topDay.expense, cur)}</div>
          </div>
        )}
      </div>,
    );
  }

  slides.push(
    <div>
      <div className="yr-up text-2xl font-bold">{t.discTitle}</div>
      <div className="mt-8 space-y-7">
        <div className="yr-up flex items-baseline gap-3" style={{ animationDelay: '.15s' }}><span className="text-6xl font-black"><Count value={d.noSpendDays} /></span><span className="text-lg text-white/85">🟢 {t.noSpend}</span></div>
        <div className="yr-up flex items-baseline gap-3" style={{ animationDelay: '.45s' }}><span className="text-6xl font-black"><Count value={d.longestStreak} /></span><span className="text-lg text-white/85">🔥 {t.streak}</span></div>
        <div className="yr-up" style={{ animationDelay: '.75s' }}><div className="text-4xl font-black">{formatMoney(d.avgDaily, cur)}</div><div className="text-lg text-white/85">💸 {t.avg}</div></div>
      </div>
    </div>,
  );

  const life = d.life;
  if (life.steps || life.water || life.habits || life.medals) {
    const items: [string, number, string][] = ([['🚶', life.steps, t.steps], ['💧', life.water, t.water], ['✅', life.habits, t.habits], ['🏅', life.medals, t.medals]] as [string, number, string][]).filter((x) => x[1] > 0);
    slides.push(
      <div>
        <div className="yr-up text-2xl font-bold">{t.lifeTitle}</div>
        <div className="mt-8 grid grid-cols-2 gap-3">
          {items.map(([icon, v, label], i) => (
            <div key={label} className="yr-pop rounded-3xl bg-white/15 p-5 text-center backdrop-blur" style={{ animationDelay: `${0.15 + i * 0.15}s` }}>
              <div className="text-4xl">{icon}</div>
              <div className="mt-2 text-3xl font-black"><Count value={v} /></div>
              <div className="text-sm text-white/80">{label}</div>
            </div>
          ))}
        </div>
      </div>,
    );
  }

  slides.push(
    <div className="text-center">
      <Confetti />
      <div className="yr-up text-lg text-white/80">{t.outro} {d.year}</div>
      <div className="yr-pop mx-auto mt-6 grid h-36 w-36 place-items-center rounded-full bg-white/20 text-7xl shadow-[0_0_60px_rgba(255,255,255,.35)] ring-4 ring-white/40">{pIcon}</div>
      <div className="yr-up mt-6 text-4xl font-black" style={{ animationDelay: '.3s' }}>{pTitle}</div>
      <div className="yr-up mx-auto mt-3 max-w-xs text-white/85" style={{ animationDelay: '.45s' }}>{pText}</div>
      <div className="yr-up mt-8 text-lg font-semibold" style={{ animationDelay: '.7s' }}>{t.next.replace('{y}', String(d.year + 1))}</div>
    </div>,
  );
  return slides;
}

export function shareText(d: YearData, lang: 'tg' | 'ru') {
  const t = T[lang];
  const [icon, title] = t.persona[d.persona];
  return `${icon} ${t.outro} ${d.year} — «${title}»\n↗ ${t.income}: ${formatMoney(d.summary.income, d.base)}\n↘ ${t.expense}: ${formatMoney(d.summary.expense, d.base)}\n🟢 ${d.noSpendDays} ${t.noSpend}\n🔥 ${d.longestStreak} ${t.streak}\n\nHISOB PRO`;
}

export default function YearReviewPage() {
  const { lang } = useI18n();
  const L = lang === 'ru' ? 'ru' : 'tg';
  const t = T[L];
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const year = Number(sp.get('year')) || new Date().getFullYear();
  const q = useQuery({ queryKey: ['year', year], queryFn: () => api.get<YearData>('/reports/year', { year }) });
  const slides = useMemo(() => (q.data ? buildSlides(q.data, L) : []), [q.data, L]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tick, setTick] = useState(0);
  const holdAt = useRef(0);
  const close = useCallback(() => (window.history.length > 1 ? nav(-1) : nav('/')), [nav]);
  const last = slides.length - 1;
  const go = useCallback((n: number) => { setI((x) => Math.max(0, Math.min(last, x + n))); setTick((k) => k + 1); }, [last]);

  useEffect(() => {
    if (paused || !slides.length || i >= last) return;
    const id = setTimeout(() => go(1), SLIDE_MS);
    return () => clearTimeout(id);
  }, [i, paused, slides.length, last, go, tick]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight' || e.key === ' ') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [go, close]);

  const share = async () => {
    if (!q.data) return;
    const text = shareText(q.data, L);
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); }
    } catch { /* бекор шуд */ }
  };

  return createPortal(
    <div className={clsx('fixed inset-0 z-[80] overflow-hidden bg-gradient-to-br text-white transition-[background] duration-700', BG[i % BG.length])} data-testid="year-review">
      <div className="yr-blob absolute -left-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
      <div className="yr-blob absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-black/20 blur-3xl" style={{ animationDelay: '-4s' }} />
      <div className="relative mx-auto flex h-full max-w-md flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <div className="flex gap-1.5">
          {slides.map((_, n) => (
            <div key={n} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              <div key={`${n}-${i}-${tick}`} className={clsx('h-full bg-white', n < i && 'w-full', n > i && 'w-0', n === i && (i === last ? 'w-full' : 'yr-progress'))}
                style={n === i && i !== last ? { animationDuration: `${SLIDE_MS}ms`, animationPlayState: paused ? 'paused' : 'running' } : undefined} />
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between">
          <div className="text-sm font-semibold text-white/85">HISOB PRO · {year}</div>
          <button type="button" onClick={close} aria-label={t.close} className="rounded-full bg-white/15 p-2" data-testid="year-close"><X className="h-5 w-5" /></button>
        </div>
        <div
          className="relative flex flex-1 select-none items-center"
          onPointerDown={() => { holdAt.current = Date.now(); setPaused(true); }}
          onPointerUp={(e) => {
            setPaused(false);
            if (Date.now() - holdAt.current > 350) return;
            const r = e.currentTarget.getBoundingClientRect();
            go(e.clientX - r.left < r.width * 0.3 ? -1 : 1);
          }}
          onPointerLeave={() => setPaused(false)}
          data-testid="year-stage"
        >
          {q.isLoading && <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-white/30 border-t-white" />}
          {slides[i] && <div key={i} className="w-full" data-testid={`year-slide-${i}`}>{slides[i]}</div>}
        </div>
        {i === last && slides.length > 0 && (
          <div className="yr-up flex gap-3" style={{ animationDelay: '.9s' }}>
            <button type="button" onClick={share} className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white py-3.5 font-bold text-indigo-700 shadow-lg active:scale-95" data-testid="year-share"><Share2 className="h-5 w-5" />{t.share}</button>
            <button type="button" onClick={() => { setI(0); setTick((k) => k + 1); }} className="rounded-2xl bg-white/20 px-5 py-3.5 font-semibold active:scale-95">{t.again}</button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
