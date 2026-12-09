/** 👶 Пули ҷайбии кӯдакон: баланс, ҳадаф, пули ҳафтаинаи худкор */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { formatMoney } from '../lib/format';
import type { Currency } from '../lib/types';
import { Card, EmptyState, PageHeader } from '../components/ui/misc';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';

interface Kid {
  id: string;
  name: string;
  icon: string;
  currency: Currency;
  allowance: string | null;
  allowanceDay: number;
  goalTitle: string | null;
  goalAmount: string | null;
  goalPct: number | null;
  goalReachedAt: string | null;
  balance: string;
  recent: { id: string; amount: string; note: string | null; createdAt: string }[];
}

const ICONS = ['🧒', '👦', '👧', '👶', '🧑', '👱', '🦸', '🧚'];
const DAYS = { tg: ['Душ', 'Сеш', 'Чор', 'Пан', 'Ҷум', 'Шан', 'Якш'], ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] };

export default function KidsPage() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['kids'], queryFn: async () => (await api.get<{ kids: Kid[] }>('/kids')).kids });
  const [form, setForm] = useState<{ open: boolean; kid: Kid | null }>({ open: false, kid: null });
  const [tx, setTx] = useState<{ kid: Kid; sign: 1 | -1 } | null>(null);
  const [party, setParty] = useState<Kid | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['kids'] });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={ru ? 'Дети: карманные деньги' : 'Кӯдакон: пули ҷайбӣ'}
        subtitle={ru ? 'Баланс, цель и еженедельные деньги — автоматически, с сообщением в Telegram' : 'Баланс, ҳадаф ва пули ҳафтаина — худкор, бо хабар дар Telegram'}
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setForm({ open: true, kid: null })} data-testid="kid-new">{ru ? 'Добавить' : 'Илова'}</Button>}
      />
      {q.data && !q.data.length && (
        <Card><EmptyState icon={<span className="text-2xl">👶</span>} title={ru ? 'Пока нет детей' : 'Ҳоло кӯдак нест'} hint={ru ? 'Добавьте ребёнка и задайте карманные деньги на неделю' : 'Кӯдакро илова кунед ва пули ҳафтаинаро муайян кунед'} /></Card>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {(q.data ?? []).map((k) => (
          <Card key={k.id} className="kid-card overflow-hidden">
            <div className="kid-hero">
              <div className="flex items-center gap-3">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/20 text-3xl">{k.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-black">{k.name}</p>
                  {k.allowance && <p className="text-xs opacity-90">🗓 +{formatMoney(k.allowance, k.currency)} · {DAYS[lang][k.allowanceDay - 1]}</p>}
                </div>
                <button onClick={() => setForm({ open: true, kid: k })} className="rounded-lg p-1.5 hover:bg-white/20" aria-label="edit"><Pencil className="h-4 w-4" /></button>
              </div>
              <p className="num-hero mt-3 text-3xl font-black" data-testid="kid-balance">{formatMoney(k.balance, k.currency)}</p>
              {k.goalAmount && (
                <div className="mt-2">
                  <div className="flex justify-between text-xs font-semibold"><span>🎯 {k.goalTitle}</span><span>{k.goalPct}% · {formatMoney(k.goalAmount, k.currency)}</span></div>
                  <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white transition-all duration-700" style={{ width: `${k.goalPct}%` }} /></div>
                  {k.goalReachedAt && <p className="mt-1 text-xs font-bold">🏆 {ru ? 'Цель достигнута!' : 'Ҳадаф иҷро шуд!'}</p>}
                </div>
              )}
            </div>
            <div className="flex gap-2 p-4">
              <Button className="flex-1" variant="success" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setTx({ kid: k, sign: 1 })}>{ru ? 'Дать' : 'Додан'}</Button>
              <Button className="flex-1" variant="secondary" size="sm" icon={<Minus className="h-4 w-4" />} onClick={() => setTx({ kid: k, sign: -1 })}>{ru ? 'Потратил' : 'Сарф кард'}</Button>
            </div>
            {k.recent.length > 0 && (
              <ul className="space-y-1 px-4 pb-4 text-xs">
                {k.recent.slice(0, 4).map((t) => (
                  <li key={t.id} className="flex justify-between gap-2">
                    <span className="truncate text-slate-500">{new Date(t.createdAt).toLocaleDateString('ru-RU')} · {t.note ?? '—'}</span>
                    <b className={Number(t.amount) > 0 ? 'text-emerald-500' : 'text-rose-500'}>{Number(t.amount) > 0 ? '+' : ''}{formatMoney(t.amount, k.currency)}</b>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>
      <p className="mt-4 text-center text-xs text-slate-500">{ru ? 'В Telegram: /kudak — балансы, /kudak Али -20 шоколад — записать трату' : 'Дар Telegram: /kudak — балансҳо, /kudak Алӣ -20 шоколад — сабти сарф'}</p>

      <KidForm open={form.open} kid={form.kid} onClose={() => setForm({ open: false, kid: null })} onSaved={refresh} />
      <TxModal
        key={tx ? `${tx.kid.id}${tx.sign}` : 'none'}
        state={tx}
        onClose={() => setTx(null)}
        onDone={(k, reached) => {
          void refresh();
          if (reached) setParty(k);
        }}
      />
      <Modal open={!!party} onClose={() => setParty(null)} title="🎉">
        {party && (
          <div className="py-4 text-center">
            <p className="text-5xl">🏆</p>
            <p className="mt-3 text-lg font-black">{party.name} {ru ? 'накопил(а) на цель!' : 'барои ҳадаф пул ҷамъ кард!'}</p>
            <p className="text-sm text-slate-500">«{party.goalTitle}» — {formatMoney(party.goalAmount ?? '0', party.currency)}</p>
          </div>
        )}
      </Modal>
    </div>
  );

}

function TxModal({ state, onClose, onDone }: { state: { kid: Kid; sign: 1 | -1 } | null; onClose: () => void; onDone: (k: Kid, reached: boolean) => void }) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!state) return null;
  const save = async () => {
    const n = Number(amount.replace(',', '.'));
    if (!(n > 0)) return;
    setBusy(true);
    try {
      const r = await api.post<{ kid: Kid; goalJustReached: boolean }>(`/kids/${state.kid.id}/tx`, { amount: state.sign * n, note: note.trim() || undefined });
      onDone(r.kid, r.goalJustReached);
      onClose();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={`${state.kid.icon} ${state.kid.name}: ${state.sign > 0 ? (ru ? 'дать деньги' : 'пул додан') : ru ? 'трата' : 'сарф'}`}>
      <div className="space-y-3">
        <input autoFocus className="input num w-full text-lg" inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="kid-amount" />
        <input className="input w-full" maxLength={80} placeholder={ru ? 'На что / за что' : 'Барои чӣ'} value={note} onChange={(e) => setNote(e.target.value)} />
        <Button className="w-full" loading={busy} disabled={!(Number(amount.replace(',', '.')) > 0)} onClick={() => void save()} data-testid="kid-tx-save">{ru ? 'Сохранить' : 'Сабт'}</Button>
      </div>
    </Modal>
  );
}

function KidForm({ open, kid, onClose, onSaved }: { open: boolean; kid: Kid | null; onClose: () => void; onSaved: () => void }) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const toast = useToast();
  const [v, setV] = useState({ name: '', icon: '🧒', allowance: '', allowanceDay: 1, goalTitle: '', goalAmount: '' });
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState('');
  const k = `${open}-${kid?.id ?? 'new'}`;
  if (open && key !== k) {
    setKey(k);
    setV({ name: kid?.name ?? '', icon: kid?.icon ?? '🧒', allowance: kid?.allowance ? String(Number(kid.allowance)) : '', allowanceDay: kid?.allowanceDay ?? 1, goalTitle: kid?.goalTitle ?? '', goalAmount: kid?.goalAmount ? String(Number(kid.goalAmount)) : '' });
  }
  const save = async () => {
    setBusy(true);
    const body = { name: v.name, icon: v.icon, allowance: v.allowance ? v.allowance.replace(',', '.') : null, allowanceDay: v.allowanceDay, goalTitle: v.goalTitle || null, goalAmount: v.goalAmount ? v.goalAmount.replace(',', '.') : null };
    try {
      if (kid) await api.patch(`/kids/${kid.id}`, body);
      else await api.post('/kids', body);
      onSaved();
      onClose();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const del = async () => {
    if (!kid || !confirm(ru ? `Удалить «${kid.name}»?` : `«${kid.name}»-ро нест кунам?`)) return;
    await api.del(`/kids/${kid.id}`);
    onSaved();
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={kid ? kid.name : ru ? 'Новый ребёнок' : 'Кӯдаки нав'}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {ICONS.map((i) => (
            <button key={i} type="button" onClick={() => setV({ ...v, icon: i })} className={`grid h-10 w-10 place-items-center rounded-xl text-xl ${v.icon === i ? 'bg-fuchsia-500/20 ring-2 ring-fuchsia-500' : 'bg-slate-500/10'}`}>{i}</button>
          ))}
        </div>
        <input className="input w-full" maxLength={40} placeholder={ru ? 'Имя' : 'Ном'} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} data-testid="kid-name" />
        <label className="block text-xs font-semibold text-slate-500">{ru ? 'Карманные в неделю (автоматически)' : 'Пули ҷайбии ҳафтаина (худкор)'}
          <input className="input num mt-1 w-full" inputMode="decimal" placeholder="0" value={v.allowance} onChange={(e) => setV({ ...v, allowance: e.target.value })} data-testid="kid-allowance" />
        </label>
        <div className="flex flex-wrap gap-1">
          {DAYS[lang].map((d, i) => (
            <button key={d} type="button" onClick={() => setV({ ...v, allowanceDay: i + 1 })} className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${v.allowanceDay === i + 1 ? 'seg-on text-white' : 'bg-slate-500/10'}`}>{d}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input className="input" maxLength={60} placeholder={ru ? '🎯 Цель: велосипед' : '🎯 Ҳадаф: велосипед'} value={v.goalTitle} onChange={(e) => setV({ ...v, goalTitle: e.target.value })} />
          <input className="input num" inputMode="decimal" placeholder={ru ? 'Сумма' : 'Маблағ'} value={v.goalAmount} onChange={(e) => setV({ ...v, goalAmount: e.target.value })} />
        </div>
        <div className="flex gap-2">
          {kid && <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => void del()}>{ru ? 'Удалить' : 'Нест'}</Button>}
          <Button className="flex-1" loading={busy} disabled={!v.name.trim()} onClick={() => void save()} data-testid="kid-save">{ru ? 'Сохранить' : 'Сабт'}</Button>
        </div>
      </div>
    </Modal>
  );
}
