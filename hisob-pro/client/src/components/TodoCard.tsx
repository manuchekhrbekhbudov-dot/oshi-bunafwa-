/** ✅ Корҳои рӯз бо ёдраскунӣ дар Telegram */
import { useState } from 'react';
import clsx from 'clsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ListTodo, Plus, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { Card, CardHeader } from './ui/misc';
import { Button } from './ui/Button';
import { useToast } from './ui/Toast';

interface Todo { id: string; title: string; dueAt: string | null; done: boolean }

export function TodoCard() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['todos'], queryFn: () => api.get<{ todos: Todo[] }>('/todos') });
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const run = async (fn: () => Promise<{ todos: Todo[] }>) => {
    try {
      qc.setQueryData(['todos'], await fn());
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    }
  };
  const add = async () => {
    if (!title.trim()) return;
    let dueAt: string | null = null;
    if (time) {
      const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dushanbe' }).format(new Date());
      dueAt = new Date(`${d}T${time}:00+05:00`).toISOString();
    }
    await run(() => api.post('/todos', { title, dueAt }));
    setTitle('');
    setTime('');
  };
  const list = q.data?.todos ?? [];
  return (
    <Card>
      <CardHeader icon={<ListTodo className="h-4 w-4" />} title={ru ? 'Дела' : 'Корҳо'} subtitle={ru ? 'Бот напомнит в Telegram в указанное время' : 'Бот дар вақташ дар Telegram хабар медиҳад'} />
      <div className="space-y-2 p-5 pt-3">
        <div className="flex gap-2">
          <input className="input min-w-0 flex-1" placeholder={ru ? 'Например: купить хлеб' : 'Масалан: нон харидан'} value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void add()} data-testid="todo-title" />
          <input className="input w-[96px]" type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="time" />
          <Button size="icon" className="h-11 w-11" onClick={() => void add()} disabled={!title.trim()} aria-label="add" data-testid="todo-add"><Plus className="h-4 w-4" /></Button>
        </div>
        {list.map((t) => (
          <div key={t.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
            <button onClick={() => void run(() => api.patch(`/todos/${t.id}`, { done: !t.done }))} className={clsx('grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2 transition', t.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 dark:border-white/20')} aria-label="done" data-testid="todo-toggle">
              {t.done && <Check className="h-4 w-4" strokeWidth={3} />}
            </button>
            <span className={clsx('min-w-0 flex-1 truncate text-sm', t.done && 'text-slate-400 line-through')}>{t.title}</span>
            {t.dueAt && <span className="text-xs font-semibold text-fuchsia-500">⏰ {new Date(t.dueAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dushanbe' })}</span>}
            <button onClick={() => void run(() => api.del(`/todos/${t.id}`))} className="p-1 text-slate-400 hover:text-rose-500" aria-label="delete"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        ))}
        {!list.length && <p className="text-xs text-slate-500">{ru ? 'Telegram: /kor купить хлеб 18:00' : 'Telegram: /kor нон харидан 18:00'}</p>}
      </div>
    </Card>
  );
}
