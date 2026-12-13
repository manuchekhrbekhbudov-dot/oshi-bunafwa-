/** 💬 Чат: соҳиби платформа ↔ клиент (дар панели админ ва дар саҳифаи «Дастгирӣ») */
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Send } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { useToast } from './ui/Toast';

interface Msg { id: string; text: string; createdAt: string; fromUser: boolean; readAt: string | null; adminReadAt: string | null }

const time = (iso: string) =>
  new Date(iso).toLocaleString('ru-RU', { timeZone: 'Asia/Dushanbe', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** mode=admin: паёмҳои админ — рост; mode=user: паёмҳои корбар — рост */
export function ChatThread({ mode, userId, className = '', initialText = '' }: { mode: 'admin' | 'user'; userId?: string; className?: string; initialText?: string }) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const toast = useToast();
  const qc = useQueryClient();
  const key = mode === 'admin' ? ['admin-chat', userId] : ['support-chat'];
  const url = mode === 'admin' ? `/admin/users/${userId}/chat` : '/notices/chat';
  const q = useQuery({ queryKey: key, queryFn: () => api.get<{ messages: Msg[] }>(url), refetchInterval: 10_000, refetchOnWindowFocus: true });
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const msgs = q.data?.messages ?? [];

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [msgs.length]);

  const sendMsg = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    try {
      if (mode === 'admin') {
        const r = await api.post<{ telegram: 'sent' | 'blocked' | 'failed' | 'none'; detail?: string }>(`/admin/users/${userId}/message`, { text: t });
        if (r.telegram !== 'sent') toast(r.detail ?? (ru ? '📬 Дойдёт на сайте (Telegram недоступен)' : '📬 Дар сайт мерасад (Telegram дастрас нест)'));
        void qc.invalidateQueries({ queryKey: ['admin-inbox'] });
      } else {
        await api.post('/notices/chat', { text: t });
      }
      setText('');
      await qc.invalidateQueries({ queryKey: key });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const mine = (m: Msg) => (mode === 'admin' ? !m.fromUser : m.fromUser);
  return (
    <div className={clsx('flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-black/20', className)} data-testid="chat">
      <div ref={box} className="max-h-80 min-h-[120px] space-y-2 overflow-y-auto p-3">
        {q.isLoading && <p className="py-6 text-center text-xs text-slate-400">…</p>}
        {!q.isLoading && msgs.length === 0 && (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-white/50">
            {mode === 'admin' ? (ru ? 'Сообщений пока нет — напишите первым.' : 'Ҳанӯз паём нест — аввал шумо нависед.') : ru ? 'Напишите нам — ответим здесь и в Telegram.' : 'Ба мо нависед — ҷавоб дар ҳамин ҷо ва дар Telegram меояд.'}
          </p>
        )}
        {msgs.map((m) => (
          <div key={m.id} className={clsx('flex', mine(m) ? 'justify-end' : 'justify-start')}>
            <div
              className={clsx(
                'max-w-[82%] rounded-2xl px-3.5 py-2 text-sm leading-snug',
                mine(m) ? 'rounded-br-md bg-gradient-to-br from-brand-600 to-blue-600 text-white' : 'rounded-bl-md bg-slate-100 text-slate-800 dark:bg-white/10 dark:text-white',
              )}
            >
              {!mine(m) && <p className="mb-0.5 text-[10px] font-bold uppercase tracking-wider opacity-60">{m.fromUser ? (ru ? 'Клиент' : 'Клиент') : 'Ganj'}</p>}
              <p className="whitespace-pre-wrap break-words">{m.text}</p>
              <p className="mt-1 text-right text-[10px] opacity-70">
                {time(m.createdAt)}
                {mine(m) && <span className="ml-1">{(mode === 'admin' ? m.readAt : m.adminReadAt) ? '✓✓' : '✓'}</span>}
              </p>
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-2 border-t border-slate-200 p-2 dark:border-white/10">
        <textarea
          rows={Math.min(4, Math.max(1, text.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 26)), 0)))}
          className="input min-h-[44px] min-w-0 flex-1 resize-none py-2.5"
          placeholder={mode === 'admin' ? (ru ? 'Сообщение клиенту…' : 'Паём ба клиент…') : ru ? 'Ваше сообщение…' : 'Паёми шумо…'}
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void sendMsg();
            }
          }}
          data-testid="chat-input"
        />
        <button className="seg-on grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white disabled:opacity-40" disabled={!text.trim() || busy} onClick={() => void sendMsg()} aria-label="send" data-testid="chat-send">
          <Send className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
