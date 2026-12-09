/**
 * 🤖 Чат бо AI дар бораи пул — AI хароҷот ва даромади воқеии шуморо мебинад.
 */
import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useQuery } from '@tanstack/react-query';
import { Bot, Send, Sparkles, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { useAuth } from '../hooks/useAuth';
import { Card, PageHeader } from '../components/ui/misc';
import { Button } from '../components/ui/Button';

interface Msg { role: 'user' | 'assistant'; content: string }
const KEY = 'hisob-ai-chat';

const L = {
  tg: {
    title: 'AI-ёрдамчии пул',
    sub: 'Дар бораи хароҷот ва даромадатон пурсед — AI рақамҳои шуморо мебинад',
    ph: 'Саволатонро нависед…',
    hello: 'Салом! Ман хароҷот ва даромади шуморо мебинам. Чӣ мепурсед? 💬',
    tips: ['Ин моҳ пулам ба куҷо рафт?', 'Чӣ тавр 500 сомонӣ ҷамъ кунам?', 'Дар куҷо зиёд сарф мекунам?', 'Ин моҳро бо моҳи гузашта муқоиса кун', 'Пул то маош мерасад?'],
    off: 'AI ҳоло фаъол нест — дар Render калиди ANTHROPIC_API_KEY лозим аст.',
    clear: 'Тоза кардан',
    note: 'Маслиҳати AI — қарори ниҳоӣ аз худи шумо.',
  },
  ru: {
    title: 'AI-помощник по деньгам',
    sub: 'Спросите о своих расходах и доходах — AI видит ваши цифры',
    ph: 'Напишите вопрос…',
    hello: 'Привет! Я вижу ваши расходы и доходы. Что хотите узнать? 💬',
    tips: ['Куда ушли деньги в этом месяце?', 'Как накопить 500 сомони?', 'Где я трачу больше всего?', 'Сравни этот месяц с прошлым', 'Хватит ли денег до зарплаты?'],
    off: 'AI пока не включён — нужен ключ ANTHROPIC_API_KEY в Render.',
    clear: 'Очистить',
    note: 'Это совет AI — решение за вами.',
  },
};

function load(): Msg[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.slice(-20) : [];
  } catch {
    return [];
  }
}

export default function AiChatPage() {
  const { lang } = useI18n();
  const l = L[lang];
  const { user } = useAuth();
  const enabled = useQuery({ queryKey: ['ai-enabled'], queryFn: () => api.get<{ enabled: boolean }>('/ai'), staleTime: 10 * 60_000 });
  const [msgs, setMsgs] = useState<Msg[]>(load);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-20)));
    } catch {
      /* холӣ */
    }
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, busy]);

  const send = async (q: string) => {
    q = q.trim();
    if (!q || busy) return;
    const next: Msg[] = [...msgs, { role: 'user' as const, content: q }].slice(-19);
    // Аввалин паём бояд аз корбар бошад
    while (next.length && next[0].role !== 'user') next.shift();
    setMsgs(next);
    setText('');
    setErr('');
    setBusy(true);
    try {
      const r = await api.post<{ answer: string }>('/ai/chat', { messages: next });
      setMsgs((m) => [...m, { role: 'assistant', content: r.answer }]);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : String(e));
      setMsgs((m) => m.slice(0, -1));
      setText(q);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={l.title}
        subtitle={l.sub}
        actions={msgs.length > 0 ? <Button variant="secondary" size="sm" icon={<Trash2 className="h-4 w-4" />} onClick={() => setMsgs([])}>{l.clear}</Button> : undefined}
      />
      {enabled.data && !enabled.data.enabled && <p className="mb-4 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-600 dark:text-amber-300">{l.off}</p>}

      <Card className="chat-card p-4 sm:p-5">
        <div className="space-y-3" data-testid="chat-list">
          <Bubble role="assistant" text={`${user?.name ? `${user.name}, ` : ''}${l.hello}`} />
          {msgs.map((m, i) => <Bubble key={i} role={m.role} text={m.content} />)}
          {busy && (
            <div className="flex items-center gap-2">
              <span className="chat-avatar"><Bot className="h-4 w-4" /></span>
              <span className="chat-typing"><i /><i /><i /></span>
            </div>
          )}
          <div ref={endRef} />
        </div>
        {err && <p className="mt-3 rounded-xl bg-rose-500/10 p-2 text-sm text-rose-500">{err}</p>}
        {msgs.length === 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {l.tips.map((t) => (
              <button key={t} type="button" className="food-chip" onClick={() => void send(t)} disabled={busy}>
                <Sparkles className="h-3.5 w-3.5" /> {t}
              </button>
            ))}
          </div>
        )}
        <form
          className="mt-4 flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
        >
          <textarea
            data-testid="chat-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send(text);
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder={l.ph}
            className="input max-h-32 min-h-[44px] flex-1 resize-none"
          />
          <Button type="submit" size="icon" className="h-11 w-11" loading={busy} disabled={!text.trim()} aria-label="send" data-testid="chat-send">
            {!busy && <Send className="h-4 w-4" />}
          </Button>
        </form>
        <p className="mt-2 text-[11px] text-slate-400">{l.note}</p>
      </Card>
    </div>
  );
}

function Bubble({ role, text }: { role: 'user' | 'assistant'; text: string }) {
  const me = role === 'user';
  return (
    <div className={clsx('flex items-end gap-2', me && 'flex-row-reverse')}>
      {!me && <span className="chat-avatar"><Bot className="h-4 w-4" /></span>}
      <div className={clsx('chat-bubble whitespace-pre-wrap text-sm leading-relaxed', me ? 'chat-me' : 'chat-ai')} data-role={role}>
        {text}
      </div>
    </div>
  );
}
