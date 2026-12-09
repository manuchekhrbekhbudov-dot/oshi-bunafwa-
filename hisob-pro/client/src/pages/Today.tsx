/**
 * «Имрӯз» — ҳамаи корҳои рӯз дар як экран:
 * пул, доруҳо, одатҳо, об, пардохтҳои наздик, рӯзҳои муҳим, рӯйхати харид, ҷойҳои ҷадвал.
 * Ҳар бахш танҳо вақте нишон дода мешавад, ки чизе дошта бошад.
 */
import { useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Check, ChevronRight, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { useI18n } from '../i18n';
import { useAuth } from '../hooks/useAuth';
import { useDashboard } from '../hooks/queries';
import { formatMoney } from '../lib/format';
import { formatDay, greeting } from '../lib/dates';
import { useQuickAdd } from '../components/layout/QuickAdd';
import { useRoutines } from '../components/Routines';
import { Celebration, DoseRow, useMeds, useTakeDose } from './Meds';
import { RecurringRow, usePayRecurring, useRecurring } from './Plans';
import { useToast } from '../components/ui/Toast';
import { AwardPopup, useAwards } from './Awards';
import { SpendPlanCard } from '../components/SpendPlan';
import { PrayerCard } from '../components/BodyCards';
import { TodoCard } from '../components/TodoCard';

interface Habit { id: string; title: string; icon: string; doneToday: boolean; streak: number; days: string; active: boolean }
interface Health { waterGoal: number; waterToday: number; waterOn: boolean }
interface LifeEvent { id: string; title: string; kind: 'birthday' | 'wedding' | 'other'; next: string | null; daysUntil: number | null; years: number | null }
interface BudgetsResp { base: string; budgets: { id: string; name: string; pct: number; state: 'ok' | 'warn' | 'over'; remaining: string }[] }

const EV_ICON = { birthday: '🎂', wedding: '💍', other: '⭐' };

function Section({ title, to, children, testId }: { title: string; to?: string; children: ReactNode; testId?: string }) {
  return (
    <section className="card animate-fade-up p-4 sm:p-5" data-testid={testId}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold">{title}</h2>
        {to && (
          <Link to={to} className="flex items-center text-xs font-semibold text-brand-500">
            <ChevronRight className="h-4 w-4" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export default function TodayPage() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const quick = useQuickAdd();
  const dash = useDashboard();
  const meds = useMeds();
  const rec = useRecurring();
  const routines = useRoutines();
  const { take, busy: doseBusy, celebration } = useTakeDose();
  const { act, busy: payBusy } = usePayRecurring();
  const habits = useQuery({ queryKey: ['habits'], queryFn: async () => (await api.get<{ habits: Habit[] }>('/habits')).habits });
  const health = useQuery({ queryKey: ['health'], queryFn: () => api.get<Health>('/health-settings') });
  const events = useQuery({ queryKey: ['events'], queryFn: async () => (await api.get<{ events: LifeEvent[] }>('/events')).events });
  const shop = useQuery({ queryKey: ['shop'], queryFn: () => api.get<{ open: { id: string; name: string }[] }>('/shop') });
  const budgets = useQuery({ queryKey: ['budgets'], queryFn: () => api.get<BudgetsResp>('/budgets') });
  const [party, setParty] = useState<{ title: string; text: string } | null>(null);
  const awards = useAwards();
  const awardsGot = (awards.data ?? []).filter((a) => a.unlockedAt).length;

  const base = dash.data?.base ?? user?.baseCurrency ?? 'TJS';
  const today = dash.data?.today;
  const weekday = today ? String(((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7) + 1) : '';
  const todayHabits = (habits.data ?? []).filter((h) => h.active && h.days.includes(weekday));
  const dueRec = (rec.data ?? []).filter((r) => r.active && (r.status === 'due' || r.status === 'overdue' || (r.status === 'upcoming' && r.daysUntil <= 3)));
  const soonEvents = (events.data ?? []).filter((e) => e.daysUntil !== null && e.daysUntil <= 7);
  const todayRoutines = (routines.data?.routines ?? []).filter((r) => r.active && r.days.includes(weekday));
  const hot = (budgets.data?.budgets ?? []).filter((b) => b.state !== 'ok');
  const doses = meds.data?.doses ?? [];
  const h = health.data;

  const toggleHabit = async (hb: Habit) => {
    try {
      const r = await api.post<{ habit: Habit }>(`/habits/${hb.id}/done`, { done: !hb.doneToday });
      qc.setQueryData<Habit[]>(['habits'], (cur) => cur?.map((x) => (x.id === hb.id ? { ...x, ...r.habit } : x)));
      if (r.habit.doneToday) setParty({ title: `🔥 ${t('habitStreakN', { n: r.habit.streak })}`, text: `${hb.icon} «${hb.title}» ${t('habitDoneShort')}` });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };
  const water = async () => {
    const r = await api.post<Health>('/health-settings/water', { delta: 1 });
    qc.setQueryData(['health'], (cur: Health | undefined) => ({ ...(cur ?? r), ...r }));
    if (r.waterToday === r.waterGoal) setParty({ title: t('waterGoalDone'), text: `💧 ${r.waterToday}/${r.waterGoal}` });
  };

  // Ҳама чиз иҷро шуд?
  const pendingCount =
    doses.filter((d) => d.status === 'pending').length + todayHabits.filter((x) => !x.doneToday).length + dueRec.filter((r) => r.status !== 'upcoming').length;
  const s = dash.data?.todaySummary;

  return (
    <div className="space-y-4">
      <div className="animate-fade-up">
        <p className="text-sm text-slate-500">{greeting(lang)}, <b className="text-slate-800 dark:text-slate-200">{user?.name}</b> <span className="wave">👋</span></p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{t('todayTitle')}</h1>
        {today && <p className="mt-1 text-xs text-slate-500">{formatDay(today, lang, true)}</p>}
        {awards.data && (
          <Link to="/awards" className="ml-2 mt-2 inline-block rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-600 dark:text-amber-300" data-testid="today-awards">🏆 {awardsGot}/{awards.data.length}</Link>
        )}
        {(meds.data || habits.data) && (
          <p className={clsx('mt-2 inline-block rounded-full px-3 py-1 text-xs font-bold', pendingCount ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300' : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300')} data-testid="today-status">
            {pendingCount ? t('todayLeft', { n: pendingCount }) : t('todayAllDone')}
          </p>
        )}
      </div>

      <SpendPlanCard compact />
      <TodoCard />
      <PrayerCard />

      {/* 💰 Пул */}
      <Section title={t('todayMoney')} to="/" testId="today-money">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-emerald-500/10 p-2"><p className="text-[10px] text-slate-500">{t('todayIncome')}</p><p className="num text-sm font-bold text-emerald-500">{s ? formatMoney(s.income, base) : '…'}</p></div>
          <div className="rounded-xl bg-rose-500/10 p-2"><p className="text-[10px] text-slate-500">{t('todayExpense')}</p><p className="num text-sm font-bold text-rose-500">{s ? formatMoney(s.expense, base) : '…'}</p></div>
          <div className="rounded-xl bg-violet-500/10 p-2"><p className="text-[10px] text-slate-500">{t('todayNet')}</p><p className="num text-sm font-bold text-violet-500">{s ? formatMoney(s.net, base) : '…'}</p></div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={() => quick('EXPENSE')} className="flex items-center justify-center gap-2 rounded-xl bg-rose-500/10 py-2.5 text-sm font-semibold text-rose-600 dark:text-rose-400"><ArrowUpRight className="h-4 w-4" />{t('quickExpense')}</button>
          <button onClick={() => quick('INCOME')} className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500/10 py-2.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400"><ArrowDownLeft className="h-4 w-4" />{t('quickIncome')}</button>
        </div>
        {hot.length > 0 && (
          <ul className="mt-3 space-y-1">
            {hot.map((b) => (
              <li key={b.id} className={clsx('text-xs font-semibold', b.state === 'over' ? 'text-rose-500' : 'text-amber-500')}>
                {b.state === 'over' ? '🔴' : '🟡'} {b.name}: {b.pct}% · {t('budLeft', { v: formatMoney(b.remaining, base) })}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* 💊 Доруҳо */}
      {doses.length > 0 && (
        <Section title={t('medToday')} to="/meds" testId="today-meds">
          <div className="space-y-2">{doses.map((d) => <DoseRow key={d.id} d={d} busy={doseBusy === d.id} onTake={() => take(d)} />)}</div>
        </Section>
      )}

      {/* 🔥 Одатҳо */}
      {todayHabits.length > 0 && (
        <Section title={t('habitsTitle')} to="/meds" testId="today-habits">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {todayHabits.map((hb) => (
              <button
                key={hb.id}
                onClick={() => toggleHabit(hb)}
                className={clsx('flex items-center gap-2 rounded-xl border-2 p-2.5 text-left transition active:scale-95', hb.doneToday ? 'border-emerald-500 bg-emerald-500/10' : 'border-dashed border-slate-300 dark:border-white/15')}
              >
                <span className="text-xl">{hb.doneToday ? '✅' : hb.icon}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{hb.title}</span>
                  <span className="text-xs font-bold text-orange-500">🔥 {hb.streak}</span>
                </span>
              </button>
            ))}
          </div>
        </Section>
      )}

      {/* 💧 Об */}
      {h && (h.waterOn || h.waterToday > 0) && (
        <Section title={t('waterToday', { a: h.waterToday, b: h.waterGoal })} to="/meds" testId="today-water">
          <div className="flex items-center gap-3">
            <div className="flex flex-1 flex-wrap gap-1">
              {Array.from({ length: Math.max(h.waterGoal, h.waterToday) }, (_, i) => (
                <span key={i} className={clsx('h-7 w-5 rounded-b-md rounded-t-sm border-2', i < h.waterToday ? 'border-sky-400 bg-gradient-to-t from-sky-500 to-sky-300' : 'border-slate-300 dark:border-white/15')} />
              ))}
            </div>
            <button onClick={water} className="flex shrink-0 items-center gap-1 rounded-xl bg-sky-500 px-3 py-2 text-sm font-bold text-white active:scale-95"><Plus className="h-4 w-4" />💧</button>
          </div>
        </Section>
      )}

      {/* 📅 Пардохтҳо */}
      {dueRec.length > 0 && (
        <Section title={t('recSoon')} to="/plans" testId="today-recurring">
          <div className="space-y-3">{dueRec.map((r) => <RecurringRow key={r.id} r={r} busy={payBusy === r.id} onPay={() => act(r, 'pay')} onSkip={() => act(r, 'skip')} />)}</div>
        </Section>
      )}

      {/* 📍 Ҷадвали рӯз */}
      {todayRoutines.length > 0 && (
        <Section title={t('rtTitle')} to="/settings#routines">
          <ul className="space-y-1.5 text-sm">
            {todayRoutines.map((r) => (
              <li key={r.id} className="flex justify-between"><span>📍 {r.title}</span><span className="num text-slate-500">{r.arriveTime ? `${r.arriveTime}–` : ''}{r.leaveTime}</span></li>
            ))}
          </ul>
        </Section>
      )}

      {/* 🎂 Рӯзҳои муҳим */}
      {soonEvents.length > 0 && (
        <Section title={t('evTitle')} to="/plans" testId="today-events">
          <ul className="space-y-1.5 text-sm">
            {soonEvents.map((e) => (
              <li key={e.id} className="flex justify-between gap-2">
                <span className="truncate">{EV_ICON[e.kind]} {e.title}{e.years ? ` · ${e.years}` : ''}</span>
                <span className={clsx('shrink-0 font-semibold', e.daysUntil === 0 ? 'text-emerald-500' : 'text-amber-500')}>{e.daysUntil === 0 ? t('evToday') : t('evIn', { n: e.daysUntil! })}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* 🛒 Харид */}
      {(shop.data?.open.length ?? 0) > 0 && (
        <Section title={`${t('shopTitle')} · ${shop.data!.open.length}`} to="/plans" testId="today-shop">
          <p className="text-sm text-slate-600 dark:text-slate-300">🛒 {shop.data!.open.slice(0, 8).map((i) => i.name).join(', ')}{shop.data!.open.length > 8 ? '…' : ''}</p>
        </Section>
      )}

      {pendingCount === 0 && (meds.data || habits.data) && (
        <p className="py-2 text-center text-sm text-slate-500"><Check className="mr-1 inline h-4 w-4 text-emerald-500" />{t('todayAllDoneLong')}</p>
      )}

      <AwardPopup />
      {celebration}
      {party && <Celebration title={party.title} text={party.text} onClose={() => setParty(null)} />}
    </div>
  );
}
