/** 👨‍👩‍👧 Ҳисоби оилавӣ: аъзои оила аз Telegram-и худ ба ҳамин ҳисоб менависанд */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, ExternalLink, Trash2, Users } from 'lucide-react';
import { formatMoney } from '../lib/format';
import type { Currency } from '../lib/types';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { Card, CardHeader } from './ui/misc';
import { Button } from './ui/Button';
import { useToast } from './ui/Toast';

interface Member { id: string; name: string; joined: boolean }
interface Board { from: string; to: string; base: Currency; rows: { id: string | null; name: string; spent: string; count: number; isOwner: boolean }[]; saver: string | null; writer: string | null; members: number }

export function FamilyCard() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['family'], queryFn: async () => (await api.get<{ members: Member[] }>('/family')).members });
  const board = useQuery({ queryKey: ['family-board'], queryFn: () => api.get<Board>('/family/board') });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);

  const invite = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const r = await api.post<{ url: string }>('/family/invite', { name: name.trim() });
      setLink({ name: name.trim(), url: r.url });
      setName('');
      void qc.invalidateQueries({ queryKey: ['family'] });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (m: Member) => {
    if (!confirm(ru ? `Удалить «${m.name}»?` : `«${m.name}»-ро хориҷ кунам?`)) return;
    await api.del(`/family/${m.id}`).catch((e) => toast(e instanceof ApiError ? e.message : String(e), 'error'));
    void qc.invalidateQueries({ queryKey: ['family'] });
  };
  const share = async () => {
    if (!link) return;
    const text = ru ? `Присоединяйся к нашему семейному счёту HISOB PRO: ${link.url}` : `Ба ҳисоби оилаи мо дар HISOB PRO ҳамроҳ шав: ${link.url}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(link.url);
        toast(ru ? 'Ссылка скопирована' : 'Пайванд нусха шуд');
      }
    } catch {
      /* корбар бекор кард */
    }
  };

  return (
    <Card>
      <CardHeader
        icon={<Users className="h-4 w-4" />}
        title={ru ? '👨‍👩‍👧 Семейный счёт' : '👨‍👩‍👧 Ҳисоби оилавӣ'}
        subtitle={ru ? 'Члены семьи пишут расходы со своего Telegram — всё попадает сюда' : 'Аъзои оила аз Telegram-и худ хароҷот менависанд — ҳама ба ҳамин ҷо меояд'}
      />
      <div className="space-y-3 p-5 pt-3">
        {board.data && board.data.members > 0 && (
          <div className="family-board" data-testid="family-board">
            <p className="text-sm font-black">🏁 {ru ? 'Соревнование недели' : 'Мусобиқаи ҳафта'}</p>
            <p className="mb-2 text-[11px] opacity-80">{ru ? 'Итоги — в понедельник в Telegram' : 'Ҷамъбаст — душанбе дар Telegram'}</p>
            {board.data.rows.map((r, i) => (
              <div key={r.id ?? 'owner'} className="flex items-center gap-2 py-1 text-sm">
                <span className="w-6 text-center">{['🥇', '🥈', '🥉'][i] ?? '▫️'}</span>
                <span className="min-w-0 flex-1 truncate font-bold">{r.name}{r.isOwner ? (ru ? ' (вы)' : ' (шумо)') : ''}</span>
                <span className="text-xs opacity-90">{r.count} ✍️</span>
                <span className="num w-24 text-right text-xs font-bold">{formatMoney(r.spent, board.data!.base)}</span>
              </div>
            ))}
            {(board.data.saver || board.data.writer) && (
              <p className="mt-2 text-xs font-semibold">{board.data.saver && `🏆 ${board.data.saver}`}{board.data.saver && board.data.writer && ' · '}{board.data.writer && `✍️ ${board.data.writer}`}</p>
            )}
          </div>
        )}
        {(q.data ?? []).map((m) => (
          <div key={m.id} className="flex items-center gap-3 rounded-2xl bg-slate-500/[0.06] p-3 dark:bg-white/[0.04]">
            <span className="gem gem-violet grid h-9 w-9 place-items-center rounded-xl text-sm font-black">{m.name.slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{m.name}</p>
              <p className="text-xs text-slate-500">{m.joined ? (ru ? '✅ подключён(а)' : '✅ пайваст') : ru ? '⏳ ждёт — отправьте ссылку' : '⏳ интизор — пайвандро фиристед'}</p>
            </div>
            <button onClick={() => void remove(m)} className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500" aria-label="remove"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
        {link && (
          <div className="rounded-2xl border border-fuchsia-500/30 bg-fuchsia-500/10 p-3 text-sm" data-testid="family-link">
            <p className="mb-2 font-semibold">{ru ? `Отправьте эту ссылку «${link.name}» (действует 7 дней):` : `Ин пайвандро ба «${link.name}» фиристед (7 рӯз амал мекунад):`}</p>
            <p className="mb-2 break-all rounded-lg bg-black/5 p-2 font-mono text-xs dark:bg-white/5">{link.url}</p>
            <div className="flex gap-2">
              <Button size="sm" icon={<Copy className="h-3.5 w-3.5" />} onClick={() => void share()}>{ru ? 'Отправить' : 'Фиристодан'}</Button>
              <a href={link.url} target="_blank" rel="noreferrer" className="btn-glass inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold"><ExternalLink className="h-3.5 w-3.5" /> Telegram</a>
            </div>
          </div>
        )}
        <div className="flex gap-2">
          <input className="input flex-1" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder={ru ? 'Имя: Жена, Сын…' : 'Ном: Зан, Писар…'} data-testid="family-name" />
          <Button loading={busy} disabled={!name.trim()} onClick={() => void invite()} data-testid="family-invite">{ru ? 'Пригласить' : 'Даъват'}</Button>
        </div>
      </div>
    </Card>
  );
}
