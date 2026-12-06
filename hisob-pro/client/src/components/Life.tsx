/**
 * 📅 Рӯзҳои муҳим (таваллуд, тӯй) ва 💧 Об / 😴 Хоб.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarHeart, Droplet, Minus, Moon, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { formatMoney } from '../lib/format';
import { useAuth } from '../hooks/useAuth';
import { Badge, Card, CardHeader } from './ui/misc';
import { Button } from './ui/Button';
import { Field, Input, Select } from './ui/Field';
import { ConfirmDialog, Modal } from './ui/Modal';
import { useToast } from './ui/Toast';

type Kind = 'birthday' | 'wedding' | 'other';
interface LifeEvent {
  id: string;
  title: string;
  kind: Kind;
  date: string;
  yearly: boolean;
  giftBudget: string | null;
  remindDays: number;
  next: string | null;
  daysUntil: number | null;
  years: number | null;
}
interface Health {
  waterOn: boolean;
  waterGoal: number;
  waterStart: string;
  waterEnd: string;
  waterEvery: number;
  sleepOn: boolean;
  sleepTime: string;
  waterToday: number;
}

const ICON: Record<Kind, string> = { birthday: '🎂', wedding: '💍', other: '⭐' };
const ddmm = (d: string) => d.split('-').reverse().join('.');
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/* ------------------------------ 📅 Рӯзҳои муҳим ------------------------------ */

function EventFormModal({ open, onClose, initial }: { open: boolean; onClose: () => void; initial: LifeEvent | null }) {
  const { t } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<Kind>('birthday');
  const [date, setDate] = useState('');
  const [yearly, setYearly] = useState(true);
  const [gift, setGift] = useState('');
  const [remind, setRemind] = useState(3);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setFields({});
    setTitle(initial?.title ?? '');
    setKind(initial?.kind ?? 'birthday');
    setDate(initial?.date ?? '');
    setYearly(initial?.yearly ?? true);
    setGift(initial?.giftBudget ? String(Number(initial.giftBudget)) : '');
    setRemind(initial?.remindDays ?? 3);
  }, [open, initial]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!date) return setFields({ date: t('evDate') });
    setBusy(true);
    setFields({});
    try {
      const body = { title: title.trim(), kind, date, yearly, giftBudget: gift.trim() ? gift.replace(',', '.').replace(/\s/g, '') : null, remindDays: remind };
      if (initial) await api.patch(`/events/${initial.id}`, body);
      else await api.post('/events', body);
      await qc.invalidateQueries({ queryKey: ['events'] });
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
      title={initial ? t('evEdit') : t('evNew')}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose}>{t('cancel')}</Button>
          <Button form="event-form" type="submit" loading={busy}>{t('save')}</Button>
        </>
      }
    >
      <form id="event-form" onSubmit={submit} className="grid grid-cols-2 gap-3 sm:gap-4" noValidate>
        <div className="col-span-2 grid grid-cols-3 gap-2">
          {(['birthday', 'wedding', 'other'] as const).map((k) => (
            <button
              type="button"
              key={k}
              onClick={() => {
                setKind(k);
                setYearly(k !== 'other' ? true : yearly);
              }}
              className={clsx('h-11 min-w-0 rounded-xl border px-1 text-sm font-semibold transition', kind === k ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-300' : 'border-slate-200 text-slate-500 dark:border-white/10')}
            >
              {ICON[k]} <span className="truncate">{t(`evKind_${k}`)}</span>
            </button>
          ))}
        </div>
        <Field label={kind === 'birthday' ? t('evWhoBirthday') : kind === 'wedding' ? t('evWhoWedding') : t('evWhat')} error={fields.title} className="col-span-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={t('evTitlePh')} invalid={!!fields.title} />
        </Field>
        <Field label={t('evDate')} error={fields.date} hint={kind === 'birthday' ? t('evDateHint') : undefined} className="col-span-2">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} invalid={!!fields.date} />
        </Field>
        <Field label={`${t('evGift')} (${t('optional')})`} error={fields.giftBudget}>
          <Input inputMode="decimal" value={gift} onChange={(e) => setGift(e.target.value)} placeholder="300" />
        </Field>
        <Field label={t('evRemind')}>
          <Select value={remind} onChange={(e) => setRemind(Number(e.target.value))}>
            {[1, 3, 7, 14].map((d) => <option key={d} value={d}>{t('evDaysBefore', { n: d })}</option>)}
            <option value={0}>{t('evOnlyDay')}</option>
          </Select>
        </Field>
        <label className="col-span-2 flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-violet-600" checked={yearly} onChange={(e) => setYearly(e.target.checked)} />
          {t('evYearly')}
        </label>
      </form>
    </Modal>
  );
}

export function EventsCard() {
  const { t } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['events'], queryFn: async () => (await api.get<{ events: LifeEvent[] }>('/events')).events });
  const [form, setForm] = useState<{ open: boolean; initial: LifeEvent | null }>({ open: false, initial: null });
  const [deleting, setDeleting] = useState<LifeEvent | null>(null);
  const list = q.data ?? [];
  return (
    <Card>
      <CardHeader
        title={t('evTitle')}
        subtitle={t('evSubtitle')}
        icon={<CalendarHeart className="h-4 w-4" />}
        action={<Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setForm({ open: true, initial: null })}>{t('evNew')}</Button>}
      />
      <div className="divide-y divide-slate-100 p-5 pt-2 dark:divide-white/[0.06]" id="events">
        {q.data && !list.length && <p className="pt-3 text-sm text-slate-500">{t('evEmpty')}</p>}
        {list.map((e) => (
          <div key={e.id} className={clsx('flex items-center gap-3 py-3', e.next === null && 'opacity-50')}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-pink-500/10 text-xl">{ICON[e.kind]}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{e.title}</p>
              <p className="text-xs text-slate-500">
                {e.next ? ddmm(e.next) : ddmm(e.date)}
                {e.years ? ` · ${t(e.kind === 'birthday' ? 'evAge' : 'evYears', { n: e.years })}` : ''}
                {e.giftBudget && ` · 🎁 ${formatMoney(e.giftBudget, user?.baseCurrency ?? 'TJS')}`}
              </p>
            </div>
            {e.daysUntil !== null && (
              <Badge color={e.daysUntil === 0 ? 'green' : e.daysUntil <= e.remindDays ? 'amber' : 'blue'}>
                {e.daysUntil === 0 ? t('evToday') : t('evIn', { n: e.daysUntil })}
              </Badge>
            )}
            <span className="flex shrink-0">
              <button onClick={() => setForm({ open: true, initial: e })} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-500/10 hover:text-brand-500" aria-label={t('edit')}><Pencil className="h-3.5 w-3.5" /></button>
              <button onClick={() => setDeleting(e)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500" aria-label={t('delete')}><Trash2 className="h-3.5 w-3.5" /></button>
            </span>
          </div>
        ))}
      </div>
      <EventFormModal open={form.open} initial={form.initial} onClose={() => setForm({ open: false, initial: null })} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        text={deleting ? `«${deleting.title}» — ${t('confirmDeleteText')}` : undefined}
        onConfirm={async () => {
          try {
            await api.del(`/events/${deleting!.id}`);
            await qc.invalidateQueries({ queryKey: ['events'] });
            toast(t('deleted'));
          } catch (e) {
            toast(errText(e), 'error');
          }
          setDeleting(null);
        }}
      />
    </Card>
  );
}

/* ------------------------------ 💧 Об ва 😴 Хоб ------------------------------ */

export function HealthCard() {
  const { t } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['health'], queryFn: () => api.get<Health>('/health-settings') });
  const h = q.data;
  const [pop, setPop] = useState(false);
  // Танҳо ҷавоби дархости охирин ба экран меравад (пахшҳои зуд якдигарро барнамегардонанд)
  const seq = useRef(0);
  const save = async (patch: Partial<Health>) => {
    const my = ++seq.current;
    const prev = qc.getQueryData<Health>(['health']);
    // фавран дар экран (баъд аз ҷавоби сервер — қимати дақиқ)
    if (prev) qc.setQueryData(['health'], { ...prev, ...patch });
    try {
      const r = await api.put<Health>('/health-settings', patch);
      if (my === seq.current) qc.setQueryData(['health'], r);
    } catch (e) {
      if (prev && my === seq.current) qc.setQueryData(['health'], prev);
      toast(errText(e), 'error');
    }
  };
  const water = async (delta: 1 | -1) => {
    const r = await api.post<Health>('/health-settings/water', { delta });
    qc.setQueryData(['health'], r);
    if (delta === 1 && r.waterToday === r.waterGoal) {
      setPop(true);
      setTimeout(() => setPop(false), 2500);
      toast(t('waterGoalDone'));
    }
  };
  if (!h) return null;
  const glasses = Array.from({ length: Math.max(h.waterGoal, h.waterToday) }, (_, i) => i < h.waterToday);
  return (
    <Card>
      <CardHeader title={t('healthTitle')} subtitle={t('healthSubtitle')} icon={<Droplet className="h-4 w-4" />} />
      <div className="space-y-5 p-5" id="health">
        {/* Об */}
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="font-semibold">💧 {t('waterToday', { a: h.waterToday, b: h.waterGoal })}</p>
            <div className="flex gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => water(-1)} aria-label="-1" disabled={h.waterToday === 0}><Minus className="h-4 w-4" /></Button>
              <Button size="sm" variant="primary" onClick={() => water(1)} icon={<Plus className="h-4 w-4" />} data-testid="water-plus">{t('waterGlass')}</Button>
            </div>
          </div>
          <div className={clsx('mt-3 flex flex-wrap gap-1.5', pop && 'celebrate-pop')}>
            {glasses.map((full, i) => (
              <span key={i} className={clsx('grid h-9 w-7 place-items-end rounded-b-lg rounded-t-sm border-2 transition', full ? 'border-sky-400 bg-gradient-to-t from-sky-500 to-sky-300' : 'border-slate-300 dark:border-white/15')} />
            ))}
          </div>
          <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 dark:border-white/10">
            <span>
              <span className="block text-sm font-semibold">{t('waterRemind')}</span>
              <span className="block text-xs text-slate-500">{t('waterRemindHint', { n: h.waterEvery })}</span>
            </span>
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-violet-600" checked={h.waterOn} onChange={(e) => save({ waterOn: e.target.checked })} data-testid="water-on" />
          </label>
          {h.waterOn && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Field label={t('waterGoalLabel')} className="col-span-2">
                <Select value={h.waterGoal} onChange={(e) => save({ waterGoal: Number(e.target.value) })}>
                  {[4, 5, 6, 7, 8, 9, 10, 12].map((n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              </Field>
              <Field label={t('waterFrom')}>
                <Input type="time" value={h.waterStart} onChange={(e) => e.target.value && save({ waterStart: e.target.value })} />
              </Field>
              <Field label={t('waterTo')}>
                <Input type="time" value={h.waterEnd} onChange={(e) => e.target.value && save({ waterEnd: e.target.value })} />
              </Field>
            </div>
          )}
        </div>
        {/* Хоб */}
        <div className="border-t border-slate-100 pt-4 dark:border-white/[0.06]">
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 dark:border-white/10">
            <span className="flex items-center gap-3">
              <Moon className="h-5 w-5 text-indigo-400" />
              <span>
                <span className="block text-sm font-semibold">{t('sleepRemind')}</span>
                <span className="block text-xs text-slate-500">{t('sleepHint')}</span>
              </span>
            </span>
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-violet-600" checked={h.sleepOn} onChange={(e) => save({ sleepOn: e.target.checked })} data-testid="sleep-on" />
          </label>
          {h.sleepOn && (
            <Field label={t('sleepTime')} className="mt-3">
              <Input type="time" value={h.sleepTime} onChange={(e) => e.target.value && save({ sleepTime: e.target.value })} />
            </Field>
          )}
        </div>
      </div>
    </Card>
  );
}
