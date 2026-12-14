/** 🏠 Рӯзгор: 🎁 Орзуҳо · 💍 Тӯйҳо · 🧾 Коммуналӣ · 🚗 Мошин */
import { ProLock } from '../components/ProLock';
import { useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { formatMoney } from '../lib/format';
import type { Currency } from '../lib/types';
import { Card, CardHeader, PageHeader, Segmented } from '../components/ui/misc';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';

type Tab = 'wish' | 'gift' | 'util' | 'car';
const num = (s: string) => Number(s.replace(',', '.'));
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dushanbe' }).format(new Date());

function useSave<T>(key: string) {
  const qc = useQueryClient();
  const toast = useToast();
  return async (fn: () => Promise<T>, ok?: string) => {
    try {
      const r = await fn();
      qc.setQueryData([key], r);
      void qc.invalidateQueries({ queryKey: [key] });
      if (ok) toast(ok);
      return r;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
      return null;
    }
  };
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-xs font-semibold text-slate-500">
      {label}
      <div className="mt-1">{children}</div>
    </label>
  );
}

export default function HouseholdPage() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(location.search).get('tab') as Tab) || 'wish');
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={ru ? 'Быт' : 'Рӯзгор'} subtitle={ru ? 'Мечты, свадьбы и подарки, коммуналка и машина' : 'Орзуҳо, тӯйҳо ва туҳфаҳо, коммуналӣ ва мошин'} />
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'wish', label: ru ? '🎁 Мечты' : '🎁 Орзуҳо' },
          { value: 'gift', label: ru ? '💍 Свадьбы' : '💍 Тӯйҳо' },
          { value: 'util', label: ru ? '🧾 Коммуналка' : '🧾 Коммуналӣ' },
          { value: 'car', label: ru ? '🚗 Машина' : '🚗 Мошин' },
        ]}
      />
      {tab === 'wish' && <Wishes />}
      {tab === 'gift' && <ProLock><Gifts /></ProLock>}
      {tab === 'util' && <ProLock><Utilities /></ProLock>}
      {tab === 'car' && <ProLock><Cars /></ProLock>}
    </div>
  );
}

/* ------------------------------ 🎁 Орзуҳо ------------------------------ */

interface Wish { id: string; title: string; price: string; currency: Currency; url: string | null; priority: number; boughtAt: string | null; months: number | null }
interface WishRes { base: Currency; monthlySaving: string; items: Wish[] }

function Wishes() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const q = useQuery({ queryKey: ['wishes'], queryFn: () => api.get<WishRes>('/wishes') });
  const save = useSave<WishRes>('wishes');
  const [f, setF] = useState({ title: '', price: '', url: '', priority: 2 });
  const d = q.data;
  const PRI = { 1: ru ? '🔥 Важно' : '🔥 Муҳим', 2: ru ? '⭐ Обычно' : '⭐ Миёна', 3: ru ? '💤 Потом' : '💤 Баъдтар' } as Record<number, string>;
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <p className="text-sm text-slate-500">{ru ? 'Вы откладываете в среднем' : 'Шумо ба ҳисоби миёна ҷамъ мекунед'}</p>
        <p className="num-hero text-2xl font-black" data-testid="wish-saving">{d ? `${formatMoney(d.monthlySaving, d.base)} / ${ru ? 'мес' : 'моҳ'}` : '—'}</p>
        <p className="mt-1 text-xs text-slate-500">{ru ? 'Срок для каждой мечты считается по очереди (сначала важные).' : 'Мӯҳлати ҳар орзу бо навбат ҳисоб мешавад (аввал муҳимҳо).'}</p>
      </Card>
      <Card className="p-5">
        <div className="grid gap-2 sm:grid-cols-[1fr_120px_auto]">
          <input className="input" placeholder={ru ? 'Что хотите купить?' : 'Чӣ харидан мехоҳед?'} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} data-testid="wish-title" />
          <input className="input num" inputMode="decimal" placeholder={ru ? 'Цена' : 'Нарх'} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} data-testid="wish-price" />
          <Button icon={<Plus className="h-4 w-4" />} disabled={!f.title.trim() || !(num(f.price) > 0)} data-testid="wish-add"
            onClick={async () => { if (await save(() => api.post('/wishes', { title: f.title, price: f.price.replace(',', '.'), url: f.url.trim() || null, priority: f.priority }))) setF({ title: '', price: '', url: '', priority: 2 }); }}>
            {ru ? 'Добавить' : 'Илова'}
          </Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {[1, 2, 3].map((p) => <button key={p} type="button" onClick={() => setF({ ...f, priority: p })} className={clsx('rounded-lg px-2.5 py-1 text-xs font-semibold', f.priority === p ? 'seg-on text-white' : 'bg-slate-500/10')}>{PRI[p]}</button>)}
          <input className="input h-8 min-w-0 flex-1 px-2 py-0 text-xs" placeholder={ru ? 'Ссылка (необязательно)' : 'Пайванд (ихтиёрӣ)'} value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
        </div>
      </Card>
      <div className="space-y-2" data-testid="wish-list">
        {d?.items.map((w) => (
          <Card key={w.id} className={clsx('flex items-center gap-3 p-4', w.boughtAt && 'opacity-60')}>
            <button onClick={() => void save(() => api.patch(`/wishes/${w.id}`, { bought: !w.boughtAt }))} className={clsx('grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2', w.boughtAt ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500' : 'border-dashed border-slate-300 dark:border-white/20')} aria-label="bought">
              {w.boughtAt ? <Check className="h-5 w-5" /> : '🎁'}
            </button>
            <div className="min-w-0 flex-1">
              <p className={clsx('truncate font-bold', w.boughtAt && 'line-through')}>{w.title} <span className="text-xs font-medium text-slate-500">{PRI[w.priority]}</span></p>
              <p className="text-xs text-slate-500">
                <b className="num">{formatMoney(w.price, w.currency)}</b>
                {!w.boughtAt && (w.months ? ` · ⏳ ${ru ? 'через' : 'баъд аз'} ~${w.months} ${ru ? 'мес.' : 'моҳ'}` : ` · ${ru ? 'начните откладывать' : 'ҷамъ карданро сар кунед'}`)}
              </p>
            </div>
            {w.url && <a href={w.url} target="_blank" rel="noreferrer" className="p-1.5 text-slate-400 hover:text-brand-500"><ExternalLink className="h-4 w-4" /></a>}
            <button onClick={() => void save(() => api.del(`/wishes/${w.id}`))} className="p-1.5 text-slate-400 hover:text-rose-500" aria-label="delete"><Trash2 className="h-4 w-4" /></button>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------ 💍 Тӯйҳо ------------------------------ */

interface GiftRes {
  base: Currency;
  entries: { id: string; direction: 'RECEIVED' | 'GIVEN'; person: string; event: string | null; amount: string; currency: Currency; day: string; note: string | null }[];
  people: { person: string; received: string; given: string; owe: string; last: string }[];
}

function Gifts() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const q = useQuery({ queryKey: ['gifts'], queryFn: () => api.get<GiftRes>('/gifts') });
  const save = useSave<GiftRes>('gifts');
  const [f, setF] = useState({ direction: 'RECEIVED' as 'RECEIVED' | 'GIVEN', person: '', event: '', amount: '', day: today(), asExpense: true });
  const d = q.data;
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="mb-3 flex gap-2">
          {(['RECEIVED', 'GIVEN'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setF({ ...f, direction: k })} className={clsx('flex-1 rounded-xl px-3 py-2 text-sm font-bold', f.direction === k ? (k === 'RECEIVED' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white') : 'bg-slate-500/10')}>
              {k === 'RECEIVED' ? (ru ? '⬇️ Мне подарили' : '⬇️ Ба ман доданд') : ru ? '⬆️ Я подарил' : '⬆️ Ман додам'}
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <input className="input" placeholder={ru ? 'Кто / кому (имя)' : 'Кӣ / ба кӣ (ном)'} value={f.person} onChange={(e) => setF({ ...f, person: e.target.value })} data-testid="gift-person" />
          <input className="input" placeholder={ru ? 'Событие: свадьба, рождение…' : 'Маросим: тӯй, зодрӯз…'} value={f.event} onChange={(e) => setF({ ...f, event: e.target.value })} />
          <input className="input num" inputMode="decimal" placeholder={ru ? 'Сумма' : 'Маблағ'} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} data-testid="gift-amount" />
          <input className="input" type="date" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {f.direction === 'GIVEN' && (
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <input type="checkbox" className="h-4 w-4 accent-fuchsia-500" checked={f.asExpense} onChange={(e) => setF({ ...f, asExpense: e.target.checked })} />
              {ru ? 'Записать как расход' : 'Ҳамчун хароҷот сабт кунад'}
            </label>
          )}
          <Button className="ml-auto" icon={<Plus className="h-4 w-4" />} disabled={!f.person.trim() || !(num(f.amount) > 0)} data-testid="gift-add"
            onClick={async () => { if (await save(() => api.post('/gifts', { ...f, amount: f.amount.replace(',', '.'), event: f.event.trim() || null }))) setF({ ...f, person: '', event: '', amount: '' }); }}>
            {ru ? 'Записать' : 'Сабт'}
          </Button>
        </div>
      </Card>
      {d && d.people.length > 0 && (
        <Card>
          <CardHeader title={ru ? 'По людям' : 'Аз рӯи одамон'} subtitle={ru ? 'Сколько получили и сколько вернуть' : 'Чӣ қадар гирифтед ва чӣ қадар баргардонед'} />
          <div className="space-y-2 p-5 pt-3" data-testid="gift-people">
            {d.people.map((p) => (
              <div key={p.person} className="flex items-center gap-3 rounded-2xl bg-slate-500/[0.06] p-3 dark:bg-white/[0.04]">
                <span className="gem gem-violet grid h-10 w-10 shrink-0 place-items-center rounded-xl font-black">{p.person.slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate font-bold">{p.person}</p>
                  <p className="text-xs text-slate-500">⬇️ {formatMoney(p.received, d.base)} · ⬆️ {formatMoney(p.given, d.base)}</p>
                </div>
                {Number(p.owe) > 0 ? <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-600 dark:text-amber-300">{ru ? 'Вернуть' : 'Баргардонед'} {formatMoney(p.owe, d.base)}</span> : <span className="text-xs font-bold text-emerald-500">✓</span>}
              </div>
            ))}
          </div>
        </Card>
      )}
      {d && d.entries.length > 0 && (
        <Card>
          <CardHeader title={ru ? 'Все записи' : 'Ҳамаи сабтҳо'} />
          <ul className="divide-y divide-slate-100 px-5 pb-3 text-sm dark:divide-white/[0.06]">
            {d.entries.slice(0, 50).map((e) => (
              <li key={e.id} className="flex items-center gap-2 py-2.5">
                <span>{e.direction === 'RECEIVED' ? '⬇️' : '⬆️'}</span>
                <span className="min-w-0 flex-1 truncate"><b>{e.person}</b>{e.event ? ` · ${e.event}` : ''} <span className="text-xs text-slate-500">{e.day}</span></span>
                <b className={clsx('num', e.direction === 'RECEIVED' ? 'text-emerald-500' : 'text-rose-500')}>{formatMoney(e.amount, e.currency)}</b>
                <button onClick={() => void save(() => api.del(`/gifts/${e.id}`))} className="p-1 text-slate-400 hover:text-rose-500" aria-label="delete"><Trash2 className="h-3.5 w-3.5" /></button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

/* ------------------------------ 🧾 Коммуналӣ ------------------------------ */

interface Period { from: string; to: string; used: string; cost: string }
interface Meter { id: string; kind: string; name: string; unit: string; tariff: string; currency: Currency; last: { day: string; value: string } | null; current: Period | null; previous: Period | null; changePct: number | null; periods: Period[] }
const KIND_ICON: Record<string, string> = { power: '⚡', gas: '🔥', water: '💧', other: '🧾' };

function Utilities() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const q = useQuery({ queryKey: ['utilities'], queryFn: () => api.get<{ meters: Meter[] }>('/utilities') });
  const save = useSave<{ meters: Meter[] }>('utilities');
  const qc = useQueryClient();
  const toast = useToast();
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ kind: 'power', name: '', unit: 'кВт·с', tariff: '' });
  const [val, setVal] = useState<Record<string, string>>({});
  const presets: Record<string, { name: string; unit: string }> = {
    power: { name: ru ? 'Электричество' : 'Барқ', unit: 'кВт·с' },
    gas: { name: ru ? 'Газ' : 'Газ', unit: 'м³' },
    water: { name: ru ? 'Вода' : 'Об', unit: 'м³' },
    other: { name: '', unit: '' },
  };
  return (
    <div className="space-y-4">
      {(q.data?.meters ?? []).map((m) => (
        <Card key={m.id} className="p-5" data-testid="meter-card">
          <div className="flex items-center gap-3">
            <span className="text-3xl">{KIND_ICON[m.kind]}</span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{m.name}</p>
              <p className="text-xs text-slate-500">{ru ? 'Тариф' : 'Тариф'}: {m.tariff.replace(/0+$/, '').replace(/\.$/, '')} {m.currency}/{m.unit}{m.last ? ` · ${ru ? 'последнее' : 'охирин'}: ${m.last.value} (${m.last.day})` : ''}</p>
            </div>
            <button onClick={() => void save(() => api.del(`/utilities/${m.id}`))} className="p-1.5 text-slate-400 hover:text-rose-500" aria-label="delete"><Trash2 className="h-4 w-4" /></button>
          </div>
          {m.current && (
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-slate-500/[0.06] p-2.5 dark:bg-white/[0.04]"><p className="num text-lg font-black">{m.current.used}</p><p className="text-[10px] text-slate-500">{m.unit}</p></div>
              <div className="rounded-2xl bg-slate-500/[0.06] p-2.5 dark:bg-white/[0.04]"><p className="num text-lg font-black">{formatMoney(m.current.cost, m.currency)}</p><p className="text-[10px] text-slate-500">{ru ? 'к оплате' : 'пардохт'}</p></div>
              <div className="rounded-2xl bg-slate-500/[0.06] p-2.5 dark:bg-white/[0.04]"><p className={clsx('num text-lg font-black', m.changePct !== null && m.changePct > 0 ? 'text-rose-500' : 'text-emerald-500')}>{m.changePct === null ? '—' : `${m.changePct > 0 ? '+' : ''}${m.changePct}%`}</p><p className="text-[10px] text-slate-500">{ru ? 'к прошлому' : 'нисбат ба пеш'}</p></div>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <input className="input num flex-1" inputMode="decimal" placeholder={ru ? 'Показание счётчика' : 'Рақами ҳисобкунак'} value={val[m.id] ?? ''} onChange={(e) => setVal({ ...val, [m.id]: e.target.value })} data-testid="meter-value" />
            <Button disabled={!(num(val[m.id] ?? '') >= 0) || !(val[m.id] ?? '').trim()} data-testid="meter-save"
              onClick={async () => {
                try {
                  await api.post(`/utilities/${m.id}/readings`, { value: num(val[m.id]) });
                  setVal({ ...val, [m.id]: '' });
                  void qc.invalidateQueries({ queryKey: ['utilities'] });
                } catch (e) {
                  toast(e instanceof ApiError ? e.message : String(e), 'error');
                }
              }}>{ru ? 'Сохранить' : 'Сабт'}</Button>
            {m.current && (
              <Button variant="secondary" onClick={async () => {
                try {
                  await api.post(`/utilities/${m.id}/pay`, { amount: m.current!.cost });
                  toast(ru ? 'Записано в расходы' : 'Ба хароҷот сабт шуд');
                  void qc.invalidateQueries();
                } catch (e) {
                  toast(e instanceof ApiError ? e.message : String(e), 'error');
                }
              }}>{ru ? 'Оплатил' : 'Пардохтам'}</Button>
            )}
          </div>
          <p className="mt-2 text-[11px] text-slate-400">Telegram: <code>/{m.kind === 'power' ? 'barq' : m.kind === 'gas' ? 'gaz' : 'obi'} 12345</code></p>
        </Card>
      ))}
      {add ? (
        <Card className="space-y-3 p-5">
          <div className="flex flex-wrap gap-2">
            {(['power', 'gas', 'water', 'other'] as const).map((k) => (
              <button key={k} type="button" onClick={() => setF({ ...f, kind: k, name: presets[k].name, unit: presets[k].unit })} className={clsx('rounded-xl px-3 py-1.5 text-sm font-semibold', f.kind === k ? 'seg-on text-white' : 'bg-slate-500/10')}>{KIND_ICON[k]} {presets[k].name || (ru ? 'Другое' : 'Дигар')}</button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field label={ru ? 'Название' : 'Ном'}><input className="input w-full" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="meter-name" /></Field>
            <Field label={ru ? 'Ед.' : 'Воҳид'}><input className="input w-full" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
            <Field label={ru ? 'Тариф' : 'Тариф'}><input className="input num w-full" inputMode="decimal" placeholder="0.32" value={f.tariff} onChange={(e) => setF({ ...f, tariff: e.target.value })} data-testid="meter-tariff" /></Field>
          </div>
          <Button className="w-full" disabled={!f.name.trim() || !(num(f.tariff) > 0)} data-testid="meter-add"
            onClick={async () => { if (await save(() => api.post('/utilities', { kind: f.kind, name: f.name, unit: f.unit || 'ед.', tariff: num(f.tariff) }))) setAdd(false); }}>
            {ru ? 'Добавить счётчик' : 'Илова кардани ҳисобкунак'}
          </Button>
        </Card>
      ) : (
        <Button variant="secondary" className="w-full" icon={<Plus className="h-4 w-4" />} onClick={() => { setAdd(true); setF({ kind: 'power', ...presets.power, tariff: '' }); }} data-testid="meter-new">{ru ? 'Счётчик' : 'Ҳисобкунак'}</Button>
      )}
    </div>
  );
}

/* ------------------------------ 🚗 Мошин ------------------------------ */

interface Car {
  id: string; name: string; odometer: number; oilEveryKm: number; insuranceUntil: string | null; inspectionUntil: string | null;
  total: string; km: number; perKm: string | null; fuelPer100: string | null; oilLeftKm: number | null; insuranceDays: number | null; inspectionDays: number | null;
  logs: { id: string; kind: string; amount: string; currency: Currency; liters: string | null; odometer: number | null; day: string; note: string | null }[];
}
const LOG_ICON: Record<string, string> = { fuel: '⛽', repair: '🔧', oil: '🛢', insurance: '📄', inspection: '🔍', other: '🚗' };

function Cars() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const q = useQuery({ queryKey: ['cars'], queryFn: () => api.get<{ vehicles: Car[] }>('/cars') });
  const save = useSave<{ vehicles: Car[] }>('cars');
  const [newCar, setNewCar] = useState({ open: false, name: '', odometer: '', oilEveryKm: '8000', insuranceUntil: '', inspectionUntil: '' });
  const [log, setLog] = useState<{ car: Car; kind: string; amount: string; liters: string; odometer: string; asExpense: boolean } | null>(null);
  const KIND = { fuel: ru ? 'Бензин' : 'Сӯзишворӣ', repair: ru ? 'Ремонт' : 'Таъмир', oil: ru ? 'Масло' : 'Равған', insurance: ru ? 'Страховка' : 'Суғурта', inspection: ru ? 'Техосмотр' : 'Техосмотр', other: ru ? 'Другое' : 'Дигар' } as Record<string, string>;
  const warn = (days: number | null) => (days !== null && days <= 7 ? 'text-rose-500 font-bold' : '');
  return (
    <div className="space-y-4">
      {(q.data?.vehicles ?? []).map((c) => (
        <Card key={c.id} className="overflow-hidden" data-testid="car-card">
          <div className="car-hero">
            <div className="flex items-center justify-between">
              <p className="text-xl font-black">🚗 {c.name}</p>
              <button onClick={() => confirm(ru ? 'Удалить машину?' : 'Мошинро нест кунам?') && void save(() => api.del(`/cars/${c.id}`))} className="rounded-lg p-1.5 hover:bg-white/20" aria-label="delete"><Trash2 className="h-4 w-4" /></button>
            </div>
            <p className="num mt-1 text-sm opacity-90">{c.odometer.toLocaleString('ru-RU')} км</p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white/15 p-2"><p className="num font-black">{c.perKm ? formatMoney(c.perKm, 'TJS') : '—'}</p><p className="text-[10px] opacity-80">{ru ? 'за 1 км' : 'барои 1 км'}</p></div>
              <div className="rounded-xl bg-white/15 p-2"><p className="num font-black">{c.fuelPer100 ?? '—'}</p><p className="text-[10px] opacity-80">{ru ? 'л/100 км' : 'л/100 км'}</p></div>
              <div className="rounded-xl bg-white/15 p-2"><p className="num font-black">{formatMoney(c.total, 'TJS')}</p><p className="text-[10px] opacity-80">{ru ? 'всего' : 'ҳамагӣ'}</p></div>
            </div>
          </div>
          <div className="space-y-1 p-4 text-sm">
            <p className={c.oilLeftKm !== null && c.oilLeftKm <= 500 ? 'font-bold text-rose-500' : ''}>🛢 {ru ? 'Масло' : 'Равған'}: {c.oilLeftKm === null ? (ru ? 'нет записи' : 'сабт нест') : c.oilLeftKm <= 0 ? `${ru ? 'пора менять' : 'вақти иваз'} (${-c.oilLeftKm} км)` : `${ru ? 'через' : 'баъд аз'} ${c.oilLeftKm.toLocaleString('ru-RU')} км`}</p>
            <p className={warn(c.insuranceDays)}>📄 {ru ? 'Страховка' : 'Суғурта'}: {c.insuranceUntil ?? '—'}{c.insuranceDays !== null ? ` (${c.insuranceDays} ${ru ? 'дн.' : 'рӯз'})` : ''}</p>
            <p className={warn(c.inspectionDays)}>🔍 {ru ? 'Техосмотр' : 'Техосмотр'}: {c.inspectionUntil ?? '—'}{c.inspectionDays !== null ? ` (${c.inspectionDays} ${ru ? 'дн.' : 'рӯз'})` : ''}</p>
          </div>
          <div className="flex flex-wrap gap-2 px-4 pb-4">
            {(['fuel', 'oil', 'repair', 'insurance', 'inspection', 'other'] as const).map((k) => (
              <button key={k} type="button" className="food-chip" onClick={() => setLog({ car: c, kind: k, amount: '', liters: '', odometer: '', asExpense: true })} data-testid={`car-log-${k}`}>{LOG_ICON[k]} {KIND[k]}</button>
            ))}
          </div>
          {c.logs.length > 0 && (
            <ul className="divide-y divide-slate-100 border-t border-slate-100 px-4 text-xs dark:divide-white/[0.06] dark:border-white/[0.06]">
              {c.logs.slice(0, 6).map((l) => (
                <li key={l.id} className="flex items-center gap-2 py-2">
                  <span>{LOG_ICON[l.kind]}</span>
                  <span className="min-w-0 flex-1 truncate">{KIND[l.kind]}{l.liters ? ` · ${l.liters} л` : ''}{l.odometer ? ` · ${l.odometer.toLocaleString('ru-RU')} км` : ''} <span className="text-slate-500">{l.day}</span></span>
                  <b className="num">{formatMoney(l.amount, l.currency)}</b>
                  <button onClick={() => void save(() => api.del(`/cars/${c.id}/logs/${l.id}`))} className="p-1 text-slate-400 hover:text-rose-500" aria-label="delete"><Trash2 className="h-3.5 w-3.5" /></button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}
      {newCar.open ? (
        <Card className="space-y-3 p-5">
          <div className="grid grid-cols-2 gap-2">
            <Field label={ru ? 'Название' : 'Ном'}><input className="input w-full" placeholder="Toyota Camry" value={newCar.name} onChange={(e) => setNewCar({ ...newCar, name: e.target.value })} data-testid="car-name" /></Field>
            <Field label={ru ? 'Пробег, км' : 'Пробег, км'}><input className="input num w-full" inputMode="numeric" value={newCar.odometer} onChange={(e) => setNewCar({ ...newCar, odometer: e.target.value })} /></Field>
            <Field label={ru ? 'Масло каждые, км' : 'Равған ҳар, км'}><input className="input num w-full" inputMode="numeric" value={newCar.oilEveryKm} onChange={(e) => setNewCar({ ...newCar, oilEveryKm: e.target.value })} /></Field>
            <Field label={ru ? 'Страховка до' : 'Суғурта то'}><input className="input w-full" type="date" value={newCar.insuranceUntil} onChange={(e) => setNewCar({ ...newCar, insuranceUntil: e.target.value })} /></Field>
            <Field label={ru ? 'Техосмотр до' : 'Техосмотр то'}><input className="input w-full" type="date" value={newCar.inspectionUntil} onChange={(e) => setNewCar({ ...newCar, inspectionUntil: e.target.value })} /></Field>
          </div>
          <Button className="w-full" disabled={!newCar.name.trim()} data-testid="car-add"
            onClick={async () => {
              const r = await save(() => api.post('/cars', { name: newCar.name, odometer: Math.round(num(newCar.odometer || '0')), oilEveryKm: Math.round(num(newCar.oilEveryKm || '8000')), insuranceUntil: newCar.insuranceUntil || null, inspectionUntil: newCar.inspectionUntil || null }));
              if (r) setNewCar({ open: false, name: '', odometer: '', oilEveryKm: '8000', insuranceUntil: '', inspectionUntil: '' });
            }}>{ru ? 'Добавить машину' : 'Илова кардани мошин'}</Button>
        </Card>
      ) : (
        <Button variant="secondary" className="w-full" icon={<Plus className="h-4 w-4" />} onClick={() => setNewCar({ ...newCar, open: true })} data-testid="car-new">{ru ? 'Машина' : 'Мошин'}</Button>
      )}
      <Modal open={!!log} onClose={() => setLog(null)} title={log ? `${LOG_ICON[log.kind]} ${KIND[log.kind]} — ${log.car.name}` : ''}>
        {log && (
          <div className="space-y-3">
            <input autoFocus className="input num w-full text-lg" inputMode="decimal" placeholder={ru ? 'Сумма' : 'Маблағ'} value={log.amount} onChange={(e) => setLog({ ...log, amount: e.target.value })} data-testid="car-amount" />
            <div className="grid grid-cols-2 gap-2">
              {log.kind === 'fuel' && <input className="input num" inputMode="decimal" placeholder={ru ? 'Литров' : 'Литр'} value={log.liters} onChange={(e) => setLog({ ...log, liters: e.target.value })} />}
              <input className="input num" inputMode="numeric" placeholder={`${ru ? 'Пробег' : 'Пробег'} (${log.car.odometer})`} value={log.odometer} onChange={(e) => setLog({ ...log, odometer: e.target.value })} data-testid="car-odo" />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <input type="checkbox" className="h-4 w-4 accent-fuchsia-500" checked={log.asExpense} onChange={(e) => setLog({ ...log, asExpense: e.target.checked })} />
              {ru ? 'Записать как расход' : 'Ҳамчун хароҷот сабт кунад'}
            </label>
            <Button className="w-full" disabled={!(num(log.amount) > 0)} data-testid="car-log-save"
              onClick={async () => {
                const r = await save(() => api.post(`/cars/${log.car.id}/logs`, { kind: log.kind, amount: log.amount.replace(',', '.'), liters: log.liters ? num(log.liters) : null, odometer: log.odometer ? Math.round(num(log.odometer)) : null, asExpense: log.asExpense }), ru ? 'Сохранено' : 'Сабт шуд');
                if (r) setLog(null);
              }}>{ru ? 'Сохранить' : 'Сабт'}</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
