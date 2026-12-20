/** 👑 Панели админ — танҳо соҳиби платформа */
import { avatarOf } from '../lib/avatars';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, ChevronRight, Search, Send, ShieldCheck, Trash2, Unlock, X } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { Card, PageHeader } from '../components/ui/misc';
import { ChatThread } from '../components/ChatThread';
import { useToast } from '../components/ui/Toast';

interface Stats { total: number; newWeek: number; active7d: number; blocked: number; transactions: number; deleted?: number }
interface Del { id: string; name: string; avatar?: string | null; phone: string | null; email: string | null; createdAt: string; deletedAt: string; transactions: number; daysLeft: number; reason?: string | null }
interface U { id: string; name: string; avatar?: string | null; phone: string | null; email: string | null; createdAt: string; blocked: boolean; transactions: number; lastSeenAt: string | null; telegram: boolean; botBlocked?: boolean; referred: boolean }

const ago = (iso: string | null, ru: boolean) => {
  if (!iso) return '—';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 60) return `${m} ${ru ? 'мин' : 'дақ'}`;
  if (m < 1440) return `${Math.round(m / 60)} ${ru ? 'ч' : 'соат'}`;
  return `${Math.round(m / 1440)} ${ru ? 'дн.' : 'рӯз'}`;
};

export default function AdminPage() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const toast = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const stats = useQuery({ queryKey: ['admin-stats'], queryFn: () => api.get<Stats>('/admin/stats') });
  const users = useQuery({ queryKey: ['admin-users', q], queryFn: () => api.get<{ users: U[] }>('/admin/users', { q }) });
  const deleted = useQuery({ queryKey: ['admin-deleted'], queryFn: () => api.get<{ users: Del[] }>('/admin/deleted') });
  const inbox = useQuery({ queryKey: ['admin-inbox'], queryFn: () => api.get<{ items: { userId: string; name: string; phone: string | null; unread: number; last: string; at: string }[] }>('/admin/inbox'), refetchInterval: 20_000 });
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
      void qc.invalidateQueries({ queryKey: ['admin-users'] });
      void qc.invalidateQueries({ queryKey: ['admin-stats'] });
      void qc.invalidateQueries({ queryKey: ['admin-deleted'] });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    }
  };
  if (stats.error instanceof ApiError && stats.error.status === 403) return <Card className="p-8 text-center">⛔ {ru ? 'Только для владельца платформы' : 'Танҳо барои соҳиби платформа'}</Card>;
  const s = stats.data;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={ru ? '👑 Админ' : '👑 Админ'} subtitle={ru ? 'Пользователи платформы' : 'Корбарони платформа'} />
      {(inbox.data?.items.length ?? 0) > 0 && (
        <div data-testid="admin-inbox"><Card className="border border-sky-500/30 p-4">
          <p className="mb-2 text-sm font-black">📥 {ru ? 'Новые сообщения от клиентов' : 'Паёмҳои нав аз клиентҳо'} ({inbox.data!.items.length})</p>
          <div className="space-y-2">
            {inbox.data!.items.map((m) => (
              <button key={m.userId} onClick={() => setOpen(m.userId)} className="flex w-full items-center gap-3 rounded-xl bg-sky-500/10 p-3 text-left hover:bg-sky-500/20">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-500 text-sm font-black text-white">{m.unread}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{m.name}{m.phone ? ` · ${m.phone}` : ''}</span>
                  <span className="block truncate text-xs text-slate-500">{m.last}</span>
                </span>
                <span className="shrink-0 text-[11px] text-slate-500">{ago(m.at, ru)}</span>
              </button>
            ))}
          </div>
        </Card></div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5" data-testid="admin-stats">
        {[
          [ru ? 'Всего' : 'Ҳамагӣ', s?.total, 'gem-violet'],
          [ru ? 'Новые (7 дн.)' : 'Нав (7 рӯз)', s?.newWeek, 'gem-green'],
          [ru ? 'Активные' : 'Фаъол', s?.active7d, 'gem-blue'],
          [ru ? 'Заблокир.' : 'Баста', s?.blocked, 'gem-red'],
          [ru ? 'Записей' : 'Сабтҳо', s?.transactions, 'gem-violet'],
        ].map(([l, v, g]) => (
          <Card key={String(l)} className="p-4">
            <span className={clsx('gem mb-2 grid h-8 w-8 place-items-center rounded-lg text-sm', g as string)}>●</span>
            <p className="num-hero text-2xl font-black">{v ?? '—'}</p>
            <p className="text-xs text-slate-500">{l}</p>
          </Card>
        ))}
      </div>
      <BillingCard />
      <Card className="p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input w-full pl-9" placeholder={ru ? 'Имя, телефон или email' : 'Ном, телефон ё email'} value={q} onChange={(e) => setQ(e.target.value)} data-testid="admin-search" />
        </div>
      </Card>
      <div className="space-y-2" data-testid="admin-users">
        {(users.data?.users ?? []).map((u) => (
          <Card key={u.id} className={clsx('flex flex-wrap items-center gap-3 p-4', u.blocked && 'opacity-60')}>
            <button type="button" onClick={() => setOpen(u.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left" data-testid="admin-open">
            <span className="avatar-emoji grid h-11 w-11 shrink-0 place-items-center rounded-xl text-2xl">{avatarOf(u)}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate font-bold">
                {u.name} {u.telegram && (u.botBlocked ? <span title="bot blocked" className="text-xs">🚫</span> : <Send className="h-3.5 w-3.5 text-sky-500" />)} {u.referred && <span title="ref">🎁</span>} {u.blocked && <span className="rounded bg-rose-500/15 px-1.5 text-[10px] font-bold text-rose-500">{ru ? 'заблок.' : 'баста'}</span>}
              </p>
              <p className="truncate text-xs text-slate-500">{u.phone ?? u.email ?? '—'} · {ru ? 'с' : 'аз'} {new Date(u.createdAt).toLocaleDateString('ru-RU')} · {u.transactions} {ru ? 'зап.' : 'сабт'} · 👁 {ago(u.lastSeenAt, ru)}</p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
            <div className="flex gap-1">
              <button className="btn-glass grid h-9 w-9 place-items-center rounded-lg" title={u.blocked ? 'unblock' : 'block'}
                onClick={() => void act(() => api.post(`/admin/users/${u.id}/block`, { blocked: !u.blocked }), u.blocked ? (ru ? 'Разблокирован' : 'Кушода шуд') : ru ? 'Заблокирован' : 'Баста шуд')}>
                {u.blocked ? <Unlock className="h-4 w-4 text-emerald-500" /> : <Ban className="h-4 w-4 text-amber-500" />}
              </button>
              <button className="btn-glass grid h-9 w-9 place-items-center rounded-lg" title="delete"
                onClick={() => {
                  if (!confirm(ru ? `Удалить «${u.name}»? 30 дней можно будет восстановить.` : `«${u.name}»-ро нест кунам? 30 рӯз барқарор кардан мумкин.`)) return;
                  void act(() => api.del(`/admin/users/${u.id}`), ru ? 'Удалён' : 'Нест шуд');
                }}>
                <Trash2 className="h-4 w-4 text-rose-500" />
              </button>
            </div>
          </Card>
        ))}
      </div>
      {(deleted.data?.users.length ?? 0) > 0 && (
        <div className="space-y-2" data-testid="admin-deleted">
          <p className="px-1 pt-2 text-sm font-black">🗑 {ru ? 'Удалённые — можно восстановить' : 'Нестшудаҳо — барқароршаванда'} ({deleted.data!.users.length})</p>
          {deleted.data!.users.map((u) => (
            <Card key={u.id} className="flex flex-wrap items-center gap-3 border border-rose-500/20 p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-500/20 text-2xl grayscale">{avatarOf(u)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-slate-400 line-through decoration-rose-500/60">{u.name}</p>
                <p className="truncate text-xs text-slate-500">{u.phone ?? u.email ?? '—'} · {u.transactions} {ru ? 'зап.' : 'сабт'} · ⏳ {u.daysLeft} {ru ? 'дн. до полного удаления' : 'рӯз то нест шудани абадӣ'}</p>
                {u.reason && <p className="truncate text-xs italic text-slate-500">💬 {ru ? 'Причина' : 'Сабаб'}: {u.reason}</p>}
              </div>
              <div className="flex gap-1.5">
                <button className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-500" data-testid="admin-restore"
                  onClick={() => void act(() => api.post(`/admin/users/${u.id}/restore`, {}), ru ? '♻️ Восстановлен' : '♻️ Барқарор шуд')}>♻️ {ru ? 'Восстановить' : 'Барқарор'}</button>
                <button className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-500"
                  onClick={() => { if (confirm(ru ? `Удалить «${u.name}» навсегда? Восстановить будет нельзя.` : `«${u.name}»-ро абадан нест кунам? Дигар барқарор намешавад.`)) void act(() => api.del(`/admin/users/${u.id}/forever`), ru ? 'Удалён навсегда' : 'Абадан нест шуд'); }}>❌</button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {open && <UserSheet id={open} onClose={() => setOpen(null)} onChanged={() => { void qc.invalidateQueries({ queryKey: ['admin-users'] }); void qc.invalidateQueries({ queryKey: ['admin-stats'] }); }} />}
      <p className="flex items-center justify-center gap-1.5 text-xs text-slate-400"><ShieldCheck className="h-3.5 w-3.5" />{ru ? 'Финансовые данные пользователей здесь не показываются' : 'Маълумоти молиявии корбарон дар ин ҷо нишон дода намешавад'}</p>
    </div>
  );
}

interface Detail {
  id: string;
  avatar?: string | null; name: string; phone: string | null; email: string | null; language: string; baseCurrency: string; createdAt: string; blocked: boolean;
  telegram: { username: string | null; linkedAt: string; blocked?: boolean } | null; referrer: string | null; invited: { name: string; createdAt: string }[]; achievements: number;
  counts: { transactions: number; accounts: number; debts: number; habits: number; kids: number; wishes: number; todos: number };
  activity: { month: string; count: number }[]; viaTelegram: number; recent6m: number;
  proUntil?: string | null; trialUsedAt?: string | null;
  devices: { device: string; lastSeenAt: string; createdAt: string }[];
}

/** Саҳифаи корбар (аз поён мебарояд) */
function UserSheet({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-user', id], queryFn: () => api.get<Detail>(`/admin/users/${id}`) });
  const [checking, setChecking] = useState(false);
  const botQ = useQuery({ queryKey: ['tg-bot'], queryFn: () => api.get<{ botUsername: string | null }>('/telegram/settings'), staleTime: 3600_000 });
  const d = q.data;
  const botUrl = botQ.data?.botUsername ? `https://t.me/${botQ.data.botUsername}` : '';
  const invite = d ? (ru ? `Здравствуйте, ${d.name}! Это Ganj. Чтобы снова получать сообщения, откройте бота и нажмите «Start»: ${botUrl}` : `Салом, ${d.name}! Ин Ganj. Барои гирифтани хабарҳо ботро кушоед ва «Start»-ро пахш кунед: ${botUrl}`) : '';
  const digits = (d?.phone ?? '').replace(/\D/g, '');
  const check = async () => {
    setChecking(true);
    try {
      const r = await api.post<{ status: 'ok' | 'blocked' | 'error' | 'none'; detail?: string }>(`/admin/users/${id}/tg-check`, {});
      toast(r.status === 'ok' ? (ru ? '✅ Бот доступен — сообщения доходят' : '✅ Бот дастрас — паёмҳо мерасанд') : r.status === 'none' ? (ru ? 'Telegram не подключён' : 'Telegram пайваст нест') : r.detail ?? '—', r.status === 'ok' ? 'success' : 'error');
      void qc.invalidateQueries({ queryKey: ['admin-user', id] });
      onChanged();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    } finally {
      setChecking(false);
    }
  };
  const max = Math.max(1, ...(d?.activity.map((a) => a.count) ?? [1]));
  const act = async (fn: () => Promise<unknown>, ok: string, closeAfter = false) => {
    try {
      await fn();
      toast(ok);
      onChanged();
      void qc.invalidateQueries({ queryKey: ['admin-user', id] });
      void qc.invalidateQueries({ queryKey: ['admin-deleted'] });
      if (closeAfter) onClose();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    }
  };
  const M = ru ? ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'] : ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose} data-testid="admin-sheet">
      <div className="admin-sheet max-h-[92vh] w-full max-w-lg overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex justify-center pb-1 pt-2"><span className="h-1.5 w-10 rounded-full bg-white/25" /></div>
        <button onClick={onClose} className="absolute right-4 top-4 z-20 rounded-full bg-white/10 p-1.5 text-white/70" aria-label="close"><X className="h-4 w-4" /></button>
        {!d ? (
          <p className="p-10 text-center text-white/60">…</p>
        ) : (
          <div className="space-y-4 p-5 pt-2 text-white">
            <div className="flex items-center gap-4">
              <span className="avatar-emoji grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-4xl">{avatarOf(d)}</span>
              <div className="min-w-0">
                <p className="truncate text-xl font-black">{d.name}</p>
                <p className="text-sm text-white/60">{d.blocked ? `🚫 ${ru ? 'заблокирован' : 'баста'}` : `✅ ${ru ? 'активен' : 'фаъол'}`} · {ru ? 'с' : 'аз'} {new Date(d.createdAt).toLocaleDateString('ru-RU')}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              {[
                ['📞', d.phone ?? '—'],
                ['✉️', d.email ?? '—'],
                ['✈️', d.telegram ? `${d.telegram.username ? `@${d.telegram.username}` : ru ? 'подключён' : 'пайваст'}${d.telegram.blocked ? ' · 🚫' : ''}` : '—'],
                ['🌐', `${d.language.toUpperCase()} · ${d.baseCurrency}`],
                ['🎁', d.referrer ? `${ru ? 'от' : 'аз'} ${d.referrer}` : ru ? 'сам пришёл' : 'худаш омад'],
                ['🏆', `${d.achievements} ${ru ? 'медалей' : 'медал'}`],
              ].map(([i, v]) => (
                <div key={i} className="truncate rounded-xl bg-white/[0.06] px-3 py-2"><span className="mr-1.5">{i}</span>{v}</div>
              ))}
            </div>
            <div className="rounded-2xl bg-white/[0.06] p-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/50">{ru ? 'Записей по месяцам' : 'Сабтҳо аз рӯи моҳ'}</p>
              <div className="flex h-24 items-end gap-2" data-testid="admin-activity">
                {d.activity.map((a) => (
                  <div key={a.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    <span className="text-[10px] font-bold text-white/70">{a.count || ''}</span>
                    <div className="w-full rounded-t-md bg-gradient-to-t from-violet-600 to-fuchsia-400" style={{ height: `${Math.max(4, (a.count / max) * 100)}%` }} />
                    <span className="text-[10px] text-white/50">{M[Number(a.month.slice(5)) - 1]}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-white/50">{ru ? 'Через Telegram' : 'Тавассути Telegram'}: {d.viaTelegram} / {d.recent6m}</p>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                [ru ? 'записи' : 'сабт', d.counts.transactions], [ru ? 'счета' : 'ҳисоб', d.counts.accounts], [ru ? 'долги' : 'қарз', d.counts.debts], [ru ? 'привычки' : 'одат', d.counts.habits],
                [ru ? 'дети' : 'кӯдак', d.counts.kids], [ru ? 'мечты' : 'орзу', d.counts.wishes], [ru ? 'дела' : 'кор', d.counts.todos], [ru ? 'друзья' : 'дӯст', d.invited.length],
              ].map(([l, v]) => (
                <div key={String(l)} className="rounded-xl bg-white/[0.06] py-2"><p className="num text-lg font-black">{v}</p><p className="text-[10px] text-white/50">{l}</p></div>
              ))}
            </div>
            {d.devices.length > 0 && (
              <div className="rounded-2xl bg-white/[0.06] p-4 text-sm">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/50">{ru ? 'Устройства' : 'Дастгоҳҳо'}</p>
                {d.devices.map((x, i) => <p key={i} className="flex justify-between py-0.5"><span>📱 {x.device}</span><span className="text-white/50">👁 {ago(x.lastSeenAt, ru)}</span></p>)}
              </div>
            )}
            {/* 📞 Роҳҳои дигари тамос — вақте бот баста аст ҳам */}
            <div className="rounded-2xl bg-white/[0.06] p-3">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/50">{ru ? 'Связаться' : 'Тамос'}</p>
              <div className="grid grid-cols-2 gap-2 text-sm font-semibold">
                {d.telegram && <button onClick={() => void check()} disabled={checking} className="rounded-xl bg-white/10 px-3 py-2.5" data-testid="admin-tg-check">🔎 {checking ? '…' : ru ? 'Проверить бота' : 'Санҷидани бот'}</button>}
                {d.telegram?.username && <a href={`https://t.me/${d.telegram.username}`} target="_blank" rel="noreferrer" className="rounded-xl bg-sky-500/20 px-3 py-2.5 text-center text-sky-200">✈️ {ru ? 'Написать лично' : 'Шахсан навиштан'}</a>}
                {digits && <a href={`https://wa.me/${digits}?text=${encodeURIComponent(invite)}`} target="_blank" rel="noreferrer" className="rounded-xl bg-emerald-500/20 px-3 py-2.5 text-center text-emerald-200">💬 WhatsApp</a>}
                {digits && <a href={`sms:+${digits}?&body=${encodeURIComponent(invite)}`} className="rounded-xl bg-white/10 px-3 py-2.5 text-center">✉️ SMS</a>}
              </div>
              {d.telegram?.blocked && <p className="mt-2 text-[11px] text-white/50">{ru ? 'В WhatsApp/SMS уже готов текст со ссылкой на бота.' : 'Дар WhatsApp/SMS матн бо пайванди бот тайёр аст.'}</p>}
            </div>
            {d.telegram?.blocked && (
              <p className="rounded-2xl bg-rose-500/15 p-3 text-sm font-semibold text-rose-300">🚫 {ru ? 'Пользователь заблокировал бота — сообщения не доходят. Когда он снова откроет бота и нажмёт Start, отметка снимется сама.' : 'Корбар ботро баста — паём намерасад. Вақте ӯ ботро боз кушояд ва Start-ро пахш кунад, ин худ аз худ пок мешавад.'}</p>
            )}
            <div className="rounded-2xl bg-amber-400/10 p-3" data-testid="admin-pro">
              <p className="text-sm font-bold">
                👑 {d.proUntil && new Date(d.proUntil) > new Date() ? `Pro ${ru ? 'до' : 'то'} ${new Date(d.proUntil).toLocaleDateString('ru-RU', { timeZone: 'Asia/Dushanbe' })}` : ru ? 'Бесплатный тариф' : 'Тарифи ройгон'}
                {d.trialUsedAt && <span className="ml-2 text-[11px] font-normal text-white/50">{ru ? '(пробный использован)' : '(ройгон истифода шуд)'}</span>}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2 text-xs font-bold">
                {([[1, ru ? '+1 мес.' : '+1 моҳ'], [12, ru ? '+1 год' : '+1 сол'], [0, ru ? 'Отменить' : 'Бекор']] as const).map(([m, l]) => (
                  <button key={m} className={clsx('rounded-xl py-2.5', m ? 'bg-amber-400 text-slate-900' : 'bg-white/10')}
                    onClick={() => void act(() => api.post(`/admin/users/${d.id}/pro`, { months: m }), m ? (ru ? '👑 Pro продлён' : '👑 Pro дароз шуд') : ru ? 'Pro отменён' : 'Pro бекор шуд')}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/50">💬 {ru ? 'Чат с клиентом' : 'Чат бо клиент'}</p>
              <ChatThread mode="admin" userId={d.id} />
            </div>
            <div className="grid grid-cols-2 gap-2 pb-2">
              <button className="rounded-2xl bg-amber-500/15 py-3 text-sm font-bold text-amber-300"
                onClick={() => void act(() => api.post(`/admin/users/${d.id}/block`, { blocked: !d.blocked }), d.blocked ? (ru ? 'Разблокирован' : 'Кушода шуд') : ru ? 'Заблокирован' : 'Баста шуд')}>
                {d.blocked ? `🔓 ${ru ? 'Разблокировать' : 'Кушодан'}` : `🚫 ${ru ? 'Заблокировать' : 'Бастан'}`}
              </button>
              <button className="rounded-2xl bg-rose-500/15 py-3 text-sm font-bold text-rose-300"
                onClick={() => {
                  if (!confirm(ru ? `Удалить «${d.name}»? 30 дней можно будет восстановить.` : `«${d.name}»-ро нест кунам? 30 рӯз барқарор кардан мумкин.`)) return;
                  void act(() => api.del(`/admin/users/${d.id}`), ru ? 'Удалён' : 'Нест шуд', true);
                }}>🗑 {ru ? 'Удалить' : 'Нест кардан'}</button>
            </div>
            <p className="text-center text-[11px] text-white/40">🔒 {ru ? 'Суммы и финансы пользователя не показываются' : 'Маблағ ва молияи корбар нишон дода намешавад'}</p>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** 👑 Танзими тарифҳо (хомӯш/фаъол, рақами корт барои пардохт) */
function BillingCard() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-billing'], queryFn: () => api.get<{ enabled: boolean; payInfo: string; proUsers: number; prices: { month: number; year: number } }>('/admin/billing') });
  const [pay, setPay] = useState<string | null>(null);
  const b = q.data;
  if (!b) return null;
  const save = async (patch: { enabled?: boolean; payInfo?: string }) => {
    try {
      await api.put('/admin/billing', patch);
      await qc.invalidateQueries({ queryKey: ['admin-billing'] });
      await qc.invalidateQueries({ queryKey: ['billing'] });
      toast(ru ? 'Сохранено' : 'Сабт шуд');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    }
  };
  return (
    <Card className="border border-amber-400/30 p-4" >
      <div className="flex items-center justify-between gap-3" data-testid="admin-billing">
        <div>
          <p className="text-sm font-black">👑 {ru ? 'Тарифы Ganj Pro' : 'Тарифҳои Ganj Pro'}</p>
          <p className="text-xs text-slate-500">
            {b.enabled ? (ru ? `Включены · Pro: ${b.proUsers} чел.` : `Фаъол · Pro: ${b.proUsers} нафар`) : ru ? 'Выключены — всё бесплатно для всех' : 'Хомӯш — ҳама чиз барои ҳама ройгон'}
          </p>
        </div>
        <button
          className={clsx('shrink-0 rounded-xl px-4 py-2 text-sm font-bold', b.enabled ? 'bg-rose-500/15 text-rose-400' : 'bg-amber-400 text-slate-900')}
          onClick={() => {
            const msg = b.enabled
              ? ru ? 'Выключить тарифы? Все функции снова станут бесплатными.' : 'Тарифҳоро хомӯш кунем? Ҳама имкониятҳо боз ройгон мешаванд.'
              : ru ? `Включить тарифы? AI, семья, дети, машина и цели больше 2 станут платными (${b.prices.month} сомони/мес).` : `Тарифҳоро фаъол кунем? AI, оила, кӯдакон, мошин ва зиёда аз 2 мақсад пулакӣ мешаванд (${b.prices.month} сомонӣ/моҳ).`;
            if (window.confirm(msg)) void save({ enabled: !b.enabled });
          }}
          data-testid="billing-toggle"
        >
          {b.enabled ? (ru ? 'Выключить' : 'Хомӯш кардан') : ru ? 'Включить' : 'Фаъол кардан'}
        </button>
      </div>
      <div className="mt-3 flex gap-2">
        <input className="input min-w-0 flex-1" placeholder={ru ? 'Куда платить: напр. «Алиф: 0000 0000 0000 0000»' : 'Ба куҷо пардохт: масалан «Алиф: 0000 0000 0000 0000»'} value={pay ?? b.payInfo} onChange={(e) => setPay(e.target.value)} data-testid="billing-payinfo" />
        <button className="seg-on shrink-0 rounded-xl px-4 text-sm font-bold text-white" disabled={pay === null} onClick={() => void save({ payInfo: pay ?? '' })}>{ru ? 'Сохр.' : 'Сабт'}</button>
      </div>
    </Card>
  );
}
