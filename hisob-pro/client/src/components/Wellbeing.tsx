/**
 * 🔥 Одатҳои ҳаррӯза, 🛒 рӯйхати харид ва 🩺 ҳисоботи саломатии ҳафта.
 */
import { useEffect, useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Flame, HeartPulse, Pencil, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { formatMoney } from '../lib/format';
import { useAuth } from '../hooks/useAuth';
import { useInvalidateFinance } from '../hooks/queries';
import { Card, CardHeader } from './ui/misc';
import { Button } from './ui/Button';
import { Field, Input } from './ui/Field';
import { ConfirmDialog, Modal } from './ui/Modal';
import { useToast } from './ui/Toast';
import { Celebration } from '../pages/Meds';

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/* ------------------------------ 🔥 Одатҳо ------------------------------ */

interface Habit {
  id: string;
  title: string;
  icon: string;
  time: string | null;
  days: string;
  active: boolean;
  doneToday: boolean;
  stepsGoal: number | null;
  stepsToday: number | null;
  streak: number;
  last7: { day: string; done: boolean; scheduled: boolean }[];
  targetDays?: number | null;
  completedAt?: string | null;
}

const ICONS = ['🏃', '📚', '🇬🇧', '🕌', '🚶', '🍬', '🧘', '💪', '🥗', '✍️', '🎸', '⭐'];

function HabitFormModal({ open, onClose, initial }: { open: boolean; onClose: () => void; initial: Habit | null }) {
  const { t } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState('⭐');
  const [time, setTime] = useState('');
  const [days, setDays] = useState('1234567');
  const [stepsGoal, setStepsGoal] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setFields({});
    setTitle(initial?.title ?? '');
    setIcon(initial?.icon ?? '⭐');
    setTime(initial?.time ?? '');
    setDays(initial?.days ?? '1234567');
    setStepsGoal(initial?.stepsGoal ? String(initial.stepsGoal) : '');
  }, [open, initial]);
  const names = t('rtDayNames').split(',');
  const suggest = t('habitSuggest').split(',');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!days) return setFields({ days: t('rtBadDays') });
    setBusy(true);
    setFields({});
    try {
      const body = { title: title.trim(), icon, time: time || null, days, stepsGoal: stepsGoal ? Number(stepsGoal) : null };
      if (initial) await api.patch(`/habits/${initial.id}`, body);
      else await api.post('/habits', body);
      await qc.invalidateQueries({ queryKey: ['habits'] });
      toast(t('saved'));
      onClose();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) setFields(err.fields);
      else toast(errText(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={initial ? t('habitEdit') : t('habitNew')}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose}>{t('cancel')}</Button>
          <Button form="habit-form" type="submit" loading={busy}>{t('save')}</Button>
        </>
      }
    >
      <form id="habit-form" onSubmit={submit} className="space-y-3" noValidate>
        <Field label={t('habitTitle')} error={fields.title}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} invalid={!!fields.title} />
          {!initial && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {suggest.map((s) => {
                const [ic, ...rest] = s.split(' ');
                const name = rest.join(' ');
                return (
                  <button type="button" key={s} onClick={() => { setTitle(name); setIcon(ic); setStepsGoal(/10\s?000/.test(name) ? '10000' : ''); }}
                    className={clsx('rounded-full border px-2.5 py-1 text-xs font-semibold transition', title === name ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-300' : 'border-slate-200 text-slate-500 dark:border-white/10')}>
                    {s}
                  </button>
                );
              })}
            </div>
          )}
        </Field>
        <Field label={t('habitIcon')}>
          <div className="grid grid-cols-6 gap-1.5">
            {ICONS.map((ic) => (
              <button type="button" key={ic} onClick={() => setIcon(ic)}
                className={clsx('h-10 rounded-lg border text-xl transition', icon === ic ? 'border-brand-500 bg-brand-500/10' : 'border-slate-200 dark:border-white/10')}>
                {ic}
              </button>
            ))}
          </div>
        </Field>
        <Field label={`${t('stepsGoal')} (${t('optional')})`} hint={t('stepsGoalHint')}>
          <Input inputMode="numeric" value={stepsGoal} onChange={(e) => setStepsGoal(e.target.value.replace(/\D/g, ''))} placeholder="10000" />
        </Field>
        <Field label={`${t('habitTime')} (${t('optional')})`} hint={t('habitTimeHint')}>
          <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        <Field label={t('rtDays')} error={fields.days}>
          <div className="grid grid-cols-7 gap-1">
            {names.map((n, i) => {
              const d = String(i + 1);
              const on = days.includes(d);
              return (
                <button type="button" key={d} aria-pressed={on}
                  onClick={() => setDays((cur) => (cur.includes(d) ? cur.replace(d, '') : [...cur, d].sort().join('')))}
                  className={clsx('h-10 min-w-0 rounded-lg border text-xs font-bold transition', on ? 'border-brand-500 bg-brand-500 text-white' : 'border-slate-200 text-slate-500 dark:border-white/10')}>
                  {n}
                </button>
              );
            })}
          </div>
        </Field>
      </form>
    </Modal>
  );
}

export function HabitsCard() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['habits'], queryFn: async () => (await api.get<{ habits: Habit[] }>('/habits')).habits });
  const [form, setForm] = useState<{ open: boolean; initial: Habit | null }>({ open: false, initial: null });
  const [deleting, setDeleting] = useState<Habit | null>(null);
  const [party, setParty] = useState<{ title: string; text: string } | null>(null);
  const toggle = async (h: Habit) => {
    try {
      const r = await api.post<{ habit: Habit; justCompleted?: boolean }>(`/habits/${h.id}/done`, { done: !h.doneToday });
      qc.setQueryData<Habit[]>(['habits'], (cur) => cur?.map((x) => (x.id === h.id ? r.habit : x)));
      qc.invalidateQueries({ queryKey: ['health-report'] });
      if (r.justCompleted) setParty({ title: lang === 'ru' ? '🏆 Челлендж выполнен!' : '🏆 Челленҷ иҷро шуд!', text: `${h.icon} «${h.title}» — ${h.targetDays} ${lang === 'ru' ? 'дней подряд' : 'рӯз пай дар пай'} 🎉` });
      else if (r.habit.doneToday) setParty({ title: `🔥 ${t('habitStreakN', { n: r.habit.streak })}`, text: `${h.icon} «${h.title}» ${t('habitDoneShort')}` });
    } catch (e) {
      toast(errText(e), 'error');
    }
  };
  const list = q.data ?? [];
  return (
    <Card>
      <CardHeader
        title={t('habitsTitle')}
        subtitle={t('habitsSubtitle')}
        icon={<Flame className="h-4 w-4" />}
        action={<Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setForm({ open: true, initial: null })}>{t('habitNew')}</Button>}
      />
      <div className="space-y-3 p-5" id="habits">
        {q.data && !list.length && <p className="text-sm text-slate-500">{t('habitsEmpty')}</p>}
        <ChallengePresets have={list.map((h) => h.title)} />
        {list.map((h) => (
          <div key={h.id} className="flex items-center gap-3">
            <button
              onClick={() => toggle(h)}
              data-testid="habit-toggle"
              aria-pressed={h.doneToday}
              className={clsx('grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 text-2xl transition active:scale-95', h.doneToday ? 'border-emerald-500 bg-emerald-500/15' : 'border-dashed border-slate-300 dark:border-white/20')}
            >
              {h.doneToday ? <Check className="h-7 w-7 text-emerald-500" strokeWidth={3} /> : h.icon}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{h.icon} {h.title}</p>
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <span className={clsx('font-bold', h.streak ? 'text-orange-500' : '')}>🔥 {h.streak}</span>
                {h.time && <span>⏰ {h.time}</span>}
                {h.targetDays && (h.completedAt ? <span className="font-bold text-emerald-500">🏆 {lang === 'ru' ? 'выполнен' : 'иҷро шуд'}</span> : <span className="font-bold text-fuchsia-500">🏆 {Math.min(h.streak, h.targetDays)}/{h.targetDays}</span>)}
                {h.stepsGoal && <span className="num">🚶 {(h.stepsToday ?? 0).toLocaleString('ru-RU')} / {h.stepsGoal.toLocaleString('ru-RU')}</span>}
              </p>
              {h.targetDays && !h.completedAt && (
                <div className="challenge-bar mt-1"><span style={{ width: `${Math.min(100, (h.streak / h.targetDays) * 100)}%` }} /></div>
              )}
              <div className="mt-1 flex gap-1">
                {h.last7.map((d) => (
                  <span key={d.day} title={d.day} className={clsx('h-2 w-5 rounded-full', d.done ? 'bg-emerald-500' : d.scheduled ? 'bg-slate-200 dark:bg-white/10' : 'bg-transparent ring-1 ring-inset ring-slate-200 dark:ring-white/10')} />
                ))}
              </div>
            </div>
            <span className="flex shrink-0">
              <button onClick={() => setForm({ open: true, initial: h })} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-500/10 hover:text-brand-500" aria-label={t('edit')}><Pencil className="h-3.5 w-3.5" /></button>
              <button onClick={() => setDeleting(h)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500" aria-label={t('delete')}><Trash2 className="h-3.5 w-3.5" /></button>
            </span>
          </div>
        ))}
      </div>
      <HabitFormModal open={form.open} initial={form.initial} onClose={() => setForm({ open: false, initial: null })} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        text={deleting ? `«${deleting.title}» — ${t('confirmDeleteText')}` : undefined}
        onConfirm={async () => {
          try {
            await api.del(`/habits/${deleting!.id}`);
            await qc.invalidateQueries({ queryKey: ['habits'] });
            toast(t('deleted'));
          } catch (e) {
            toast(errText(e), 'error');
          }
          setDeleting(null);
        }}
      />
      {party && <Celebration title={party.title} text={party.text} onClose={() => setParty(null)} />}
    </Card>
  );
}

/* ------------------------------ 🛒 Рӯйхати харид ------------------------------ */

interface ShopItem { id: string; name: string; done: boolean; price: string | null; boughtAt: string | null }

export function ShopCard() {
  const { t } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const invalidate = useInvalidateFinance();
  const q = useQuery({ queryKey: ['shop'], queryFn: () => api.get<{ open: ShopItem[]; bought: ShopItem[] }>('/shop') });
  const [text, setText] = useState('');
  const [buying, setBuying] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const cur = user?.baseCurrency ?? 'TJS';
  const set = (d: { open: ShopItem[]; bought: ShopItem[] }) => qc.setQueryData(['shop'], d);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      set(await api.post('/shop', { text }));
      setText('');
    } catch (err) {
      toast(errText(err), 'error');
    }
  };
  const buy = async (id: string) => {
    setBusy(true);
    try {
      set(await api.post(`/shop/${id}/buy`, { price: price.replace(',', '.').replace(/\s/g, '') }));
      await invalidate();
      setBuying(null);
      setPrice('');
      toast(t('shopSaved'));
    } catch (err) {
      toast(err instanceof ApiError && err.fields.price ? err.fields.price : errText(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  const d = q.data;
  return (
    <Card>
      <CardHeader title={t('shopTitle')} subtitle={t('shopSubtitle')} icon={<ShoppingCart className="h-4 w-4" />} />
      <div className="space-y-3 p-5" id="shop">
        <form onSubmit={add} className="flex gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('shopPh')} className="min-w-0 flex-1" maxLength={500} aria-label={t('shopTitle')} />
          <Button type="submit" className="shrink-0" icon={<Plus className="h-4 w-4" />}>{t('add')}</Button>
        </form>
        {d && !d.open.length && <p className="text-sm text-slate-500">{t('shopEmpty')}</p>}
        <ul className="space-y-2">
          {d?.open.map((i) => (
            <li key={i.id} className="rounded-xl border border-slate-100 p-3 dark:border-white/[0.06]">
              <div className="flex items-center gap-2">
                <span className="text-lg">🛒</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{i.name}</span>
                {buying !== i.id && (
                  <Button size="sm" variant="success" icon={<Check className="h-3.5 w-3.5" />} onClick={() => { setBuying(i.id); setPrice(''); }}>{t('shopBuy')}</Button>
                )}
                <button onClick={async () => set(await api.del(`/shop/${i.id}`))} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500" aria-label={t('delete')}><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
              {buying === i.id && (
                <form onSubmit={(e) => { e.preventDefault(); void buy(i.id); }} className="mt-2 flex gap-2">
                  <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={t('shopPrice')} trailing={cur} autoFocus className="min-w-0" />
                  <Button type="submit" variant="success" loading={busy} className="shrink-0">{t('save')}</Button>
                </form>
              )}
            </li>
          ))}
        </ul>
        {d && d.bought.length > 0 && (
          <div className="border-t border-slate-100 pt-3 dark:border-white/[0.06]">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t('shopBought')}</p>
              <button onClick={async () => set(await api.post('/shop/clear'))} className="text-xs font-semibold text-brand-500 hover:underline">{t('shopClear')}</button>
            </div>
            <ul className="mt-2 space-y-1">
              {d.bought.slice(0, 8).map((i) => (
                <li key={i.id} className="flex justify-between text-sm text-slate-500">
                  <span className="truncate line-through">{i.name}</span>
                  <span className="num shrink-0">{i.price ? formatMoney(i.price, cur) : ''}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------ 🩺 Ҳисоботи саломатӣ ------------------------------ */

interface HealthWeek {
  from: string;
  to: string;
  waterGoal: number;
  days: { day: string; water: number; medsTaken: number; medsTotal: number; habitsDone: number; habitsTotal: number; slept: boolean }[];
  totals: { medsPct: number | null; medsTaken: number; medsTotal: number; waterAvg: number; waterDays: number; sleepNights: number; habitsPct: number | null };
  hasData: boolean;
}

export function HealthReportCard() {
  const { t } = useI18n();
  const q = useQuery({ queryKey: ['health-report'], queryFn: () => api.get<HealthWeek>('/health-report') });
  const w = q.data;
  if (!w || !w.hasData) return null;
  const names = t('rtDayNames').split(',');
  const wd = (day: string) => { const n = new Date(`${day}T12:00:00Z`).getUTCDay(); return names[(n + 6) % 7]; };
  const x = w.totals;
  const stat = (label: string, value: string, tone: string) => (
    <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.03]">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className={clsx('num text-lg font-extrabold', tone)}>{value}</p>
    </div>
  );
  return (
    <Card>
      <CardHeader title={t('hrTitle')} subtitle={`${w.from.split('-').reverse().join('.').slice(0, 5)} – ${w.to.split('-').reverse().join('.').slice(0, 5)}`} icon={<HeartPulse className="h-4 w-4" />} />
      <div className="space-y-4 p-5" id="health-report">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {stat(t('hrMeds'), x.medsPct !== null ? `${x.medsPct}%` : '—', 'text-violet-500')}
          {stat(t('hrWater'), `${x.waterAvg}/${w.waterGoal}`, 'text-sky-500')}
          {stat(t('hrSleep'), `${x.sleepNights}/7`, 'text-indigo-400')}
          {stat(t('hrHabits'), x.habitsPct !== null ? `${x.habitsPct}%` : '—', 'text-orange-500')}
        </div>
        {/* 7 рӯз: сутуни об, нишонаҳои дору/хоб */}
        <div className="grid grid-cols-7 gap-1.5">
          {w.days.map((d) => {
            const h = Math.min(100, Math.round((d.water / Math.max(1, w.waterGoal)) * 100));
            return (
              <div key={d.day} className="flex flex-col items-center gap-1">
                <div className="flex h-20 w-full items-end overflow-hidden rounded-lg bg-slate-100 dark:bg-white/[0.05]">
                  <div className="w-full rounded-lg bg-gradient-to-t from-sky-500 to-sky-300 transition-all duration-700" style={{ height: `${h}%` }} />
                </div>
                <span className="text-[10px] font-bold text-slate-500">{wd(d.day)}</span>
                <span className="text-[10px] leading-none">{d.medsTotal ? (d.medsTaken === d.medsTotal ? '💊' : '❗') : ''}{d.slept ? '🌙' : ''}</span>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-slate-500">{t('hrLegend')}</p>
      </div>
    </Card>
  );
}

/* ------------------------------ 📱 Қадамҳо аз iPhone ------------------------------ */

export function StepsCard() {
  const { t } = useI18n();
  const toast = useToast();
  const q = useQuery({ queryKey: ['steps-key'], queryFn: () => api.get<{ hasKey: boolean; stepsToday: number | null }>('/integrations/steps-key') });
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ key: string; url: string }>('/integrations/steps-key');
      setUrl(r.url);
      q.refetch();
    } catch (e) {
      toast(errText(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast(t('stepsCopied'));
    } catch {
      toast(url);
    }
  };
  const steps = t('stepsHow').split('|');
  return (
    <Card>
      <CardHeader title={t('stepsTitle')} subtitle={t('stepsSubtitle')} icon={<span className="text-base">🚶</span>} />
      <div className="space-y-3 p-5" id="steps">
        {q.data?.stepsToday != null && (
          <p className="num text-2xl font-extrabold">🚶 {q.data.stepsToday.toLocaleString('ru-RU')} <span className="text-sm font-semibold text-slate-500">{t('stepsTodayLabel')}</span></p>
        )}
        {url ? (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-amber-600 dark:text-amber-300">{t('stepsKeyOnce')}</p>
            <div className="break-all rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 font-mono text-xs dark:border-white/15 dark:bg-white/[0.03]" data-testid="steps-url">{url}</div>
            <Button onClick={copy} className="w-full justify-center">{t('stepsCopy')}</Button>
          </div>
        ) : (
          <Button variant={q.data?.hasKey ? 'secondary' : 'primary'} loading={busy} onClick={make} className="w-full justify-center">
            {q.data?.hasKey ? t('stepsNewKey') : t('stepsMakeKey')}
          </Button>
        )}
        <ol className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
          {steps.map((x, i) => (
            <li key={i} className="flex gap-2">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-500 text-[11px] font-bold text-white">{i + 1}</span>
              <span dangerouslySetInnerHTML={{ __html: x }} />
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}

/** 🏆 Челленҷҳои тайёр — бо як ламс */
const PRESETS = [
  { icon: '🥤', tg: 'Бе кола', ru: 'Без колы', days: 30, time: '21:00' },
  { icon: '🍟', tg: 'Бе чипс', ru: 'Без чипсов', days: 7, time: '21:00' },
  { icon: '🍬', tg: 'Бе ширинӣ', ru: 'Без сладкого', days: 14, time: '21:00' },
  { icon: '💸', tg: 'Бе хариди беҳуда', ru: 'Без лишних покупок', days: 7, time: '21:30' },
  { icon: '🚶', tg: '10 000 қадам', ru: '10 000 шагов', days: 10, time: '20:00', steps: 10000 },
  { icon: '📵', tg: 'Телефон пеш аз хоб не', ru: 'Без телефона перед сном', days: 7, time: '22:30' },
];

function ChallengePresets({ have }: { have: string[] }) {
  const { lang } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [busy, setBusy] = useState('');
  const left = PRESETS.filter((p) => !have.includes(`${p[lang]} — ${p.days} ${lang === 'ru' ? 'дн.' : 'рӯз'}`));
  if (!left.length) return null;
  const start = async (p: (typeof PRESETS)[number]) => {
    setBusy(p.icon);
    try {
      await api.post('/habits', { title: `${p[lang]} — ${p.days} ${lang === 'ru' ? 'дн.' : 'рӯз'}`, icon: p.icon, time: p.time, targetDays: p.days, stepsGoal: p.steps ?? null });
      await qc.invalidateQueries({ queryKey: ['habits'] });
      toast(lang === 'ru' ? 'Челлендж начат! Бот будет спрашивать каждый вечер 💪' : 'Челленҷ сар шуд! Бот ҳар шом мепурсад 💪');
    } catch (e) {
      toast(errText(e), 'error');
    } finally {
      setBusy('');
    }
  };
  return (
    <div className="rounded-2xl bg-gradient-to-br from-fuchsia-500/10 to-violet-500/5 p-3">
      <p className="mb-2 text-xs font-bold">🏆 {lang === 'ru' ? 'Челленджи — выполните и получите медаль' : 'Челленҷҳо — иҷро кунед ва медал гиред'}</p>
      <div className="flex flex-wrap gap-2" data-testid="challenges">
        {left.map((p) => (
          <button key={p.icon} type="button" className="food-chip" disabled={!!busy} onClick={() => void start(p)}>
            {p.icon} {p[lang]} · {p.days} {lang === 'ru' ? 'дн.' : 'рӯз'}
          </button>
        ))}
      </div>
    </div>
  );
}
