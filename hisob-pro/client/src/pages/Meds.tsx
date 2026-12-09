/**
 * 💊 Доруҳо: соатҳо, чанд рӯз, барои чӣ, ҳатмӣ.
 * Бот дар вақташ хабар медиҳад ва ҳар 5 дақиқа такрор мекунад, то «✅ Хӯрдам».
 * Ҳангоми «Хӯрдам» — аниматсияи табрик (конфетти).
 */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { BellRing, Check, Clock, Pencil, Pill, Plus, Send, Trash2, X } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { Badge, Card, CardHeader, PageHeader } from '../components/ui/misc';
import { Button } from '../components/ui/Button';
import { Field, Input } from '../components/ui/Field';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';
import { HealthCard } from '../components/Life';
import { WeightCard, WorkoutCard } from '../components/BodyCards';
import { HabitsCard, HealthReportCard, StepsCard } from '../components/Wellbeing';

export interface Medicine {
  id: string;
  name: string;
  dose: string | null;
  times: string[];
  startDay: string;
  courseDays: number | null;
  purpose: string | null;
  mandatory: boolean;
  active: boolean;
  dayIndex: number;
  daysLeft: number | null;
  lastDay: string | null;
  finished: boolean;
  activeToday: boolean;
  taken: number;
  adherence: number | null;
}
export interface Dose {
  id: string;
  medicineId: string;
  name: string;
  dose: string | null;
  mandatory: boolean;
  time: string;
  status: 'pending' | 'taken' | 'missed';
}
interface MedsResp { today: string; medicines: Medicine[]; doses: Dose[] }
interface TakeResp { already: boolean; leftToday: number; courseDone: boolean; dayIndex: number; courseDays: number | null; adherence: number | null; name: string }

export const useMeds = () => useQuery({ queryKey: ['meds'], queryFn: () => api.get<MedsResp>('/medicines'), refetchInterval: 60_000 });
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const nowHHMM = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dushanbe' });

/* ------------------------------ 🎉 Аниматсия ------------------------------ */

const COLORS = ['#8b5cf6', '#22c55e', '#f59e0b', '#ec4899', '#3b82f6', '#14b8a6', '#facc15'];

export function Celebration({ title, text, onClose }: { title: string; text?: string; onClose: () => void }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 90 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.6,
        dur: 1.8 + Math.random() * 1.6,
        size: 6 + Math.random() * 8,
        color: COLORS[i % COLORS.length],
        round: Math.random() > 0.5,
        drift: (Math.random() - 0.5) * 160,
      })),
    [],
  );
  useEffect(() => {
    const t = setTimeout(onClose, 3800);
    return () => clearTimeout(t);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[60] grid place-items-center overflow-hidden bg-black/60 backdrop-blur-sm" onClick={onClose} data-testid="celebration">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.round ? p.size : p.size * 0.45,
            background: p.color,
            borderRadius: p.round ? '50%' : 2,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            ['--drift' as string]: `${p.drift}px`,
          }}
        />
      ))}
      <div className="celebrate-pop mx-6 rounded-3xl bg-white px-8 py-7 text-center shadow-2xl dark:bg-ink-900">
        <div className="celebrate-check mx-auto grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-lg shadow-emerald-500/40">
          <Check className="h-14 w-14" strokeWidth={3} />
        </div>
        <p className="mt-5 text-3xl font-black">{title}</p>
        {text && <p className="mt-2 whitespace-pre-line text-sm text-slate-500 dark:text-slate-300">{text}</p>}
      </div>
    </div>,
    document.body,
  );
}

/** «✅ Хӯрдам» + табрик */
export function useTakeDose() {
  const { t } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [party, setParty] = useState<{ title: string; text: string } | null>(null);
  const take = async (d: Dose) => {
    setBusy(d.id);
    try {
      const r = await api.post<TakeResp>(`/medicines/doses/${d.id}/take`, {});
      await qc.invalidateQueries({ queryKey: ['meds'] });
      const lines = [
        r.courseDays ? t('medDayOf', { d: r.dayIndex, n: r.courseDays }) : '',
        r.adherence !== null ? t('medOnTime', { p: r.adherence }) : '',
        r.courseDone ? t('medCourseDone') : r.leftToday === 0 ? t('medAllDone') : '',
      ].filter(Boolean);
      setParty({ title: r.courseDone ? '🎉 ' + t('medBravo') : t('medBravo'), text: `«${r.name}» ${t('medTakenShort')}\n${lines.join('\n')}` });
    } catch (e) {
      toast(errText(e), 'error');
    } finally {
      setBusy(null);
    }
  };
  const celebration = party ? <Celebration title={party.title} text={party.text} onClose={() => setParty(null)} /> : null;
  return { take, busy, celebration };
}

export function DoseRow({ d, onTake, busy }: { d: Dose; onTake: () => void; busy?: boolean }) {
  const { t } = useI18n();
  const due = d.status === 'pending' && d.time <= nowHHMM();
  return (
    <div className={clsx('flex items-center gap-3 rounded-2xl border p-3', due ? 'border-amber-400/60 bg-amber-500/5' : 'border-slate-100 dark:border-white/[0.06]')}>
      <span className={clsx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', d.status === 'taken' ? 'bg-emerald-500/15 text-emerald-500' : d.status === 'missed' ? 'bg-rose-500/15 text-rose-500' : 'bg-brand-500/10 text-brand-500')}>
        {d.status === 'taken' ? <Check className="h-5 w-5" /> : d.status === 'missed' ? <X className="h-5 w-5" /> : <Pill className="h-5 w-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{d.name}</p>
        <p className="flex items-center gap-1 text-xs text-slate-500">
          <Clock className="h-3 w-3" /> {d.time}
          {d.dose && ` · ${d.dose}`}
          {d.mandatory && <span className="ml-1 font-semibold text-rose-500">· {t('medMandatoryShort')}</span>}
        </p>
      </div>
      {d.status === 'pending' ? (
        <Button size="sm" variant={due ? 'success' : 'secondary'} loading={busy} icon={<Check className="h-3.5 w-3.5" />} onClick={onTake}>
          {t('medTake')}
        </Button>
      ) : (
        <Badge color={d.status === 'taken' ? 'green' : 'red'}>{d.status === 'taken' ? t('medTaken') : t('medMissed')}</Badge>
      )}
    </div>
  );
}

/* ------------------------------ Форма ------------------------------ */

const PRESETS: { key: string; times: string[] }[] = [
  { key: '1', times: ['08:00'] },
  { key: '2', times: ['08:00', '20:00'] },
  { key: '3', times: ['08:00', '14:00', '20:00'] },
];

function MedFormModal({ open, onClose, initial }: { open: boolean; onClose: () => void; initial: Medicine | null }) {
  const { t } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [times, setTimes] = useState<string[]>(['08:00']);
  const [days, setDays] = useState('7');
  const [forever, setForever] = useState(false);
  const [purpose, setPurpose] = useState('');
  const [mandatory, setMandatory] = useState(true);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setFields({});
    setName(initial?.name ?? '');
    setDose(initial?.dose ?? '');
    setTimes(initial?.times ?? ['08:00']);
    setDays(initial?.courseDays ? String(initial.courseDays) : '7');
    setForever(initial ? initial.courseDays === null : false);
    setPurpose(initial?.purpose ?? '');
    setMandatory(initial?.mandatory ?? true);
  }, [open, initial]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    // соатҳои холӣ хориҷ, такрорҳо як, мураттаб
    const allTimes = [...new Set(times.filter((x) => /^\d{2}:\d{2}$/.test(x)))].sort();
    setTimes(allTimes);
    if (!name.trim()) errs.name = t('medName');
    if (!allTimes.length) errs.times = t('medTimesNeed');
    if (!forever && !(Number(days) >= 1 && Number(days) <= 365)) errs.courseDays = '1–365';
    setFields(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const body = { name: name.trim(), dose: dose || null, times: allTimes, courseDays: forever ? null : Number(days), purpose: purpose || null, mandatory };
      if (initial) await api.patch(`/medicines/${initial.id}`, body);
      else await api.post('/medicines', body);
      await qc.invalidateQueries({ queryKey: ['meds'] });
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
      title={<span className="flex items-center gap-2"><Pill className="h-4 w-4 text-brand-500" />{initial ? t('medEdit') : t('medNew')}</span>}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose}>{t('cancel')}</Button>
          <Button form="med-form" type="submit" loading={busy}>{t('save')}</Button>
        </>
      }
    >
      <form id="med-form" onSubmit={submit} className="grid grid-cols-2 gap-3 sm:gap-4" noValidate>
        <Field label={t('medName')} error={fields.name} className="col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={t('medNamePh')} invalid={!!fields.name} />
        </Field>
        <Field label={`${t('medDose')} (${t('optional')})`} className="col-span-2">
          <Input value={dose} onChange={(e) => setDose(e.target.value)} maxLength={60} placeholder={t('medDosePh')} />
        </Field>
        <Field label={t('medTimes')} error={fields.times} className="col-span-2">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                type="button"
                key={p.key}
                onClick={() => {
                  setTimes(p.times);
                  setFields((f) => ({ ...f, times: '' }));
                }}
                className={clsx('rounded-full border px-3 py-1 text-xs font-semibold transition', times.join() === p.times.join() ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-300' : 'border-slate-200 text-slate-500 dark:border-white/10')}
              >
                {t('medPerDay', { n: p.key })}
              </button>
            ))}
          </div>
          {/* Ҳар соат — майдони алоҳида: пахш кунед ва иваз кунед */}
          <div className="mt-2 space-y-2" data-testid="med-times">
            {times.map((tm, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  type="time"
                  value={tm}
                  onChange={(e) => {
                    const v = e.target.value;
                    setTimes((cur) => cur.map((x, j) => (j === i ? v : x)));
                    setFields((f) => ({ ...f, times: '' }));
                  }}
                  className="min-w-0 flex-1 text-lg font-bold"
                  aria-label={`${t('medTimes')} ${i + 1}`}
                />
                <Button type="button" variant="secondary" className="shrink-0 px-3" onClick={() => setTimes((cur) => cur.filter((_, j) => j !== i))} aria-label={t('delete')}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              className="w-full justify-center"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                const last = times.filter(Boolean).sort().at(-1);
                const next = last ? `${String((Number(last.slice(0, 2)) + 4) % 24).padStart(2, '0')}:${last.slice(3, 5)}` : '08:00';
                setTimes((cur) => [...cur, next]);
                setFields((f) => ({ ...f, times: '' }));
              }}
            >
              {t('medAddAnother')}
            </Button>
          </div>
        </Field>
        <Field label={t('medDays')} error={fields.courseDays}>
          <Input inputMode="numeric" value={forever ? '' : days} disabled={forever} onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} placeholder="7" />
        </Field>
        <label className="mt-6 flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-violet-600" checked={forever} onChange={(e) => setForever(e.target.checked)} />
          {t('medForever')}
        </label>
        <Field label={`${t('medPurpose')} (${t('optional')})`} className="col-span-2">
          <Input value={purpose} onChange={(e) => setPurpose(e.target.value)} maxLength={120} placeholder={t('medPurposePh')} />
        </Field>
        <label className="col-span-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 dark:border-white/10">
          <span>
            <span className="block text-sm font-semibold">{t('medMandatory')}</span>
            <span className="block text-xs text-slate-500">{t('medMandatoryHint')}</span>
          </span>
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-violet-600" checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} />
        </label>
        <p className="col-span-2 flex items-start gap-2 rounded-xl bg-brand-500/10 px-3 py-2.5 text-xs text-brand-700 dark:text-brand-200">
          <BellRing className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {t('medHow')}
        </p>
      </form>
    </Modal>
  );
}

/* ------------------------------ Саҳифа ------------------------------ */

function TelegramHint() {
  const { t } = useI18n();
  const tg = useQuery({ queryKey: ['telegram'], queryFn: () => api.get<{ enabled: boolean; linked: boolean }>('/telegram/settings'), staleTime: 30_000 });
  if (!tg.data || tg.data.linked || !tg.data.enabled) return null;
  return (
    <Link to="/settings" className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2.5 text-xs text-amber-700 dark:text-amber-300">
      <Send className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      {t('medNeedTelegram')}
    </Link>
  );
}

export default function MedsPage() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useMeds();
  const { take, busy, celebration } = useTakeDose();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<{ open: boolean; initial: Medicine | null }>({ open: false, initial: null });
  const [deleting, setDeleting] = useState<Medicine | null>(null);
  useEffect(() => {
    if (params.get('new') === '1') {
      setForm({ open: true, initial: null });
      setParams({}, { replace: true });
    }
  }, [params, setParams]);
  const d = q.data;
  const done = d?.doses.filter((x) => x.status === 'taken').length ?? 0;
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('medsTitle')}
        subtitle={t('medsSubtitle')}
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setForm({ open: true, initial: null })}>{t('medNew')}</Button>}
      />
      <TelegramHint />
      <Link to="/food" className="food-banner" data-testid="food-banner">
        <span className="text-3xl">🥗</span>
        <span className="min-w-0 flex-1">
          <b className="block text-base">{lang === 'ru' ? 'AI-здоровье: это вредно?' : 'AI-и саломатӣ: ин зарар дорад?'}</b>
          <span className="text-sm opacity-90">{lang === 'ru' ? 'Спросите про еду, красители, E-добавки или сфотографируйте состав' : 'Дар бораи хӯрок, ранги маснуӣ, E-иловаҳо пурсед ё сурати таркибро гиред'}</span>
        </span>
        <span className="text-xl">→</span>
      </Link>
      <HealthCard />
      <HabitsCard />
      <WeightCard />
      <WorkoutCard />
      <StepsCard />
      <HealthReportCard />
      <Card>
        <CardHeader
          title={t('medToday')}
          subtitle={d && d.doses.length ? t('medTodayProgress', { a: done, b: d.doses.length }) : undefined}
          icon={<Pill className="h-4 w-4" />}
        />
        <div className="space-y-2 p-5" id="doses">
          {d && !d.doses.length && <p className="text-sm text-slate-500">{t('medTodayEmpty')}</p>}
          {d?.doses.map((x) => <DoseRow key={x.id} d={x} busy={busy === x.id} onTake={() => take(x)} />)}
        </div>
      </Card>
      <Card>
        <CardHeader title={t('medList')} icon={<Clock className="h-4 w-4" />} />
        <div className="grid gap-3 p-5 md:grid-cols-2" id="meds">
          {d && !d.medicines.length && <p className="text-sm text-slate-500">{t('medEmpty')}</p>}
          {d?.medicines.map((m) => (
            <div key={m.id} className={clsx('rounded-2xl border border-slate-100 p-4 dark:border-white/[0.06]', (m.finished || !m.active) && 'opacity-60')}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-bold">💊 {m.name}</p>
                  <p className="text-xs text-slate-500">{m.times.join(' · ')}{m.dose && ` · ${m.dose}`}</p>
                  {m.purpose && <p className="text-xs text-slate-500">{t('medFor')}: {m.purpose}</p>}
                </div>
                {m.mandatory && <Badge color="red">{t('medMandatoryShort')}</Badge>}
              </div>
              {m.courseDays ? (
                <>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]">
                    <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500" style={{ width: `${Math.min(100, Math.round((Math.min(m.dayIndex, m.courseDays) / m.courseDays) * 100))}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {m.finished ? t('medFinished') : m.dayIndex < 1 ? t('medStarts', { d: m.startDay.split('-').reverse().join('.') }) : t('medDayOf', { d: m.dayIndex, n: m.courseDays })}
                    {m.adherence !== null && ` · ${t('medOnTime', { p: m.adherence })}`}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-xs text-slate-500">{t('medForeverShort')}{m.adherence !== null && ` · ${t('medOnTime', { p: m.adherence })}`}</p>
              )}
              <div className="mt-2 flex justify-end gap-1">
                <button onClick={() => setForm({ open: true, initial: m })} className="rounded-lg p-2 text-slate-400 hover:bg-brand-500/10 hover:text-brand-500" aria-label={t('edit')}><Pencil className="h-4 w-4" /></button>
                <button onClick={() => setDeleting(m)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500" aria-label={t('delete')}><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <MedFormModal open={form.open} initial={form.initial} onClose={() => setForm({ open: false, initial: null })} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        text={deleting ? `«${deleting.name}» — ${t('confirmDeleteText')}` : undefined}
        onConfirm={async () => {
          try {
            await api.del(`/medicines/${deleting!.id}`);
            await qc.invalidateQueries({ queryKey: ['meds'] });
            toast(t('deleted'));
          } catch (e) {
            toast(errText(e), 'error');
          }
          setDeleting(null);
        }}
      />
      {celebration}
    </div>
  );
}

/* ------------------------------ Саволи ҳаррӯза ------------------------------ */

const PROMPT_KEY = 'hisob-meds-prompt';
const PROMPT_OFF = 'hisob-meds-prompt-off';
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};

/** Ҳар рӯз як бор, вақте ки корбар медарояд: «💊 Имрӯз чӣ доруҳо доред?» */
export function MedsDailyPrompt({ blocked }: { blocked?: boolean }) {
  const { t } = useI18n();
  const q = useMeds();
  const { take, busy, celebration } = useTakeDose();
  const [open, setOpen] = useState(false);
  const d = q.data;
  useEffect(() => {
    if (!d || blocked) return;
    if (store.get(PROMPT_KEY) === d.today) return;
    if (!d.medicines.length && store.get(PROMPT_OFF) === '1') return;
    setOpen(true);
    store.set(PROMPT_KEY, d.today);
  }, [d, blocked]);
  return (
    <>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="sm"
        title={<span className="flex items-center gap-2"><Pill className="h-4 w-4 text-brand-500" />{t('medAskTitle')}</span>}
        footer={
          d?.doses.length ? (
            <Button onClick={() => setOpen(false)}>{t('rtDone')}</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => { store.set(PROMPT_OFF, '1'); setOpen(false); }}>{t('medNoMeds')}</Button>
              <Link to="/meds?new=1" onClick={() => setOpen(false)}>
                <Button className="w-full" icon={<Plus className="h-4 w-4" />}>{t('medNew')}</Button>
              </Link>
            </>
          )
        }
      >
        {d?.doses.length ? (
          <div className="space-y-2" data-testid="meds-prompt">
            <p className="text-sm text-slate-500">{t('medAskText')}</p>
            {d.doses.map((x) => <DoseRow key={x.id} d={x} busy={busy === x.id} onTake={() => take(x)} />)}
          </div>
        ) : (
          <p className="text-sm text-slate-600 dark:text-slate-300" data-testid="meds-prompt">{t('medAskEmpty')}</p>
        )}
      </Modal>
      {celebration}
    </>
  );
}
