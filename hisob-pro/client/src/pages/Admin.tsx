/** 👑 Панели админ — танҳо соҳиби платформа */
import { useState } from 'react';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Search, Send, ShieldCheck, Trash2, Unlock } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { Card, PageHeader } from '../components/ui/misc';
import { useToast } from '../components/ui/Toast';

interface Stats { total: number; newWeek: number; active7d: number; blocked: number; transactions: number }
interface U { id: string; name: string; phone: string | null; email: string | null; createdAt: string; blocked: boolean; transactions: number; lastSeenAt: string | null; telegram: boolean; referred: boolean }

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
  const stats = useQuery({ queryKey: ['admin-stats'], queryFn: () => api.get<Stats>('/admin/stats') });
  const users = useQuery({ queryKey: ['admin-users', q], queryFn: () => api.get<{ users: U[] }>('/admin/users', { q }) });
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
      void qc.invalidateQueries({ queryKey: ['admin-users'] });
      void qc.invalidateQueries({ queryKey: ['admin-stats'] });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    }
  };
  if (stats.error instanceof ApiError && stats.error.status === 403) return <Card className="p-8 text-center">⛔ {ru ? 'Только для владельца платформы' : 'Танҳо барои соҳиби платформа'}</Card>;
  const s = stats.data;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={ru ? '👑 Админ' : '👑 Админ'} subtitle={ru ? 'Пользователи платформы' : 'Корбарони платформа'} />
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
      <Card className="p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input w-full pl-9" placeholder={ru ? 'Имя, телефон или email' : 'Ном, телефон ё email'} value={q} onChange={(e) => setQ(e.target.value)} data-testid="admin-search" />
        </div>
      </Card>
      <div className="space-y-2" data-testid="admin-users">
        {(users.data?.users ?? []).map((u) => (
          <Card key={u.id} className={clsx('flex flex-wrap items-center gap-3 p-4', u.blocked && 'opacity-60')}>
            <span className="gem gem-violet grid h-11 w-11 shrink-0 place-items-center rounded-xl font-black">{u.name.slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate font-bold">
                {u.name} {u.telegram && <Send className="h-3.5 w-3.5 text-sky-500" />} {u.referred && <span title="ref">🎁</span>} {u.blocked && <span className="rounded bg-rose-500/15 px-1.5 text-[10px] font-bold text-rose-500">{ru ? 'заблок.' : 'баста'}</span>}
              </p>
              <p className="truncate text-xs text-slate-500">{u.phone ?? u.email ?? '—'} · {ru ? 'с' : 'аз'} {new Date(u.createdAt).toLocaleDateString('ru-RU')} · {u.transactions} {ru ? 'зап.' : 'сабт'} · 👁 {ago(u.lastSeenAt, ru)}</p>
            </div>
            <div className="flex gap-1">
              <button className="btn-glass grid h-9 w-9 place-items-center rounded-lg" title={u.blocked ? 'unblock' : 'block'}
                onClick={() => void act(() => api.post(`/admin/users/${u.id}/block`, { blocked: !u.blocked }), u.blocked ? (ru ? 'Разблокирован' : 'Кушода шуд') : ru ? 'Заблокирован' : 'Баста шуд')}>
                {u.blocked ? <Unlock className="h-4 w-4 text-emerald-500" /> : <Ban className="h-4 w-4 text-amber-500" />}
              </button>
              <button className="btn-glass grid h-9 w-9 place-items-center rounded-lg" title="delete"
                onClick={() => {
                  if (!confirm(ru ? `Удалить «${u.name}» и все его данные навсегда?` : `«${u.name}» ва ҳамаи маълумоташро абадан нест кунам?`)) return;
                  void act(() => api.del(`/admin/users/${u.id}`), ru ? 'Удалён' : 'Нест шуд');
                }}>
                <Trash2 className="h-4 w-4 text-rose-500" />
              </button>
            </div>
          </Card>
        ))}
      </div>
      <p className="flex items-center justify-center gap-1.5 text-xs text-slate-400"><ShieldCheck className="h-3.5 w-3.5" />{ru ? 'Финансовые данные пользователей здесь не показываются' : 'Маълумоти молиявии корбарон дар ин ҷо нишон дода намешавад'}</p>
    </div>
  );
}
