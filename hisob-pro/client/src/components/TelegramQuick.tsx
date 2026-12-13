/** 📱 «Як тугма»: сабти ном ё воридшавӣ бо Telegram — бе ном ва парол */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, Send } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { useAuth } from '../hooks/useAuth';
import { getRef } from '../lib/referral';
import type { User } from '../lib/types';

type Status = { status: 'waiting'; chatOpened: boolean } | { status: 'done'; user: User } | { status: 'error'; code: string };

export function TelegramQuick({ mode }: { mode: 'login' | 'register' }) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const { setUser } = useAuth();
  const nav = useNavigate();
  const [flow, setFlow] = useState<{ url: string; pollToken: string } | null>(null);
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const win = useRef<Window | null>(null);

  const start = async () => {
    setErr('');
    setBusy(true);
    // Равзанаро фавран мекушоем (iPhone попапро баъди await манъ мекунад), баъд суроғаро медиҳем
    try {
      win.current = window.open('', '_blank');
    } catch {
      win.current = null;
    }
    try {
      const r = await api.post<{ url: string; pollToken: string }>('/auth/telegram/start', { language: lang, ref: getRef() });
      setFlow(r);
      setOpened(false);
      // Агар равзана кушода нашуд — саҳифа ҷояш мемонад (то худкор ворид шавад), тугмаи «Кушодани Telegram» ҳаст
      if (win.current && !win.current.closed) win.current.location.href = r.url;
    } catch (e) {
      win.current?.close();
      setErr(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!flow) return;
    let stop = false;
    const tick = async () => {
      try {
        const s = await api.get<Status>('/auth/register/telegram/status', { token: flow.pollToken });
        if (stop) return;
        if (s.status === 'done') {
          stop = true;
          setUser(s.user);
          nav('/', { replace: true });
        } else if (s.status === 'error') {
          stop = true;
          setFlow(null);
          const msg: Record<string, [string, string]> = {
            CANCELLED: ['Воридшавӣ бекор шуд.', 'Вход отменён.'],
            CLOSED: ['Сабти ном ҳоло пӯшида аст.', 'Регистрация сейчас закрыта.'],
            PHONE_TAKEN: ['Ин рақам аллакай сабт шудааст.', 'Этот номер уже зарегистрирован.'],
            TELEGRAM_TAKEN: ['Ин Telegram аллакай пайваст аст — аз нав пахш кунед.', 'Этот Telegram уже подключён — нажмите ещё раз.'],
          };
          setErr((msg[s.code] ?? [s.code, s.code])[ru ? 1 : 0]);
        } else setOpened(s.chatOpened);
      } catch (e) {
        if (e instanceof ApiError && e.status === 410) {
          stop = true;
          setFlow(null);
          setErr(ru ? 'Время вышло. Нажмите ещё раз.' : 'Вақт гузашт. Аз нав пахш кунед.');
        }
      }
    };
    const id = setInterval(() => void tick(), 2000);
    void tick();
    return () => {
      stop = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow?.pollToken]);

  if (flow) {
    return (
      <div className="space-y-4 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4" data-testid="tgq-wait">
        <p className="flex items-center gap-2 font-bold">
          <Send className="h-5 w-5 text-sky-500" /> {ru ? 'Продолжите в Telegram' : 'Дар Telegram давом диҳед'}
        </p>
        <ol className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
          <li>1. {ru ? 'Нажмите «Start» в боте' : 'Дар бот «Start»-ро пахш кунед'}</li>
          <li>2. {ru ? 'Новый пользователь: «📱 Отправить номер»' : 'Корбари нав: «📱 Фиристодани рақам»'}</li>
          <li>3. {ru ? 'Уже есть аккаунт: «✅ Да, это я»' : 'Ҳисоб доред: «✅ Ҳа, ин манам»'}</li>
          <li>4. {ru ? 'Вернитесь сюда — вход автоматически' : 'Ба ин ҷо баргардед — худкор ворид мешавед'}</li>
        </ol>
        <a href={flow.url} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#2AABEE] text-sm font-bold text-white">
          <Send className="h-4 w-4" /> {ru ? 'Открыть Telegram' : 'Кушодани Telegram'}
        </a>
        <p className="flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-sky-500" />
          {opened ? (ru ? 'Бот открыт — отправьте номер' : 'Бот кушода шуд — рақамро фиристед') : ru ? 'Ждём подтверждения…' : 'Интизори тасдиқ…'}
        </p>
        <button type="button" onClick={() => setFlow(null)} className="block w-full text-center text-xs font-semibold text-slate-500 hover:text-sky-500">
          {ru ? 'Отмена' : 'Бекор'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {err && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-semibold text-rose-500">{err}</p>}
      <button
        type="button"
        onClick={() => void start()}
        disabled={busy}
        className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-[#2AABEE] text-base font-bold text-white shadow-lg shadow-sky-500/30 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
        data-testid="tg-quick"
      >
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
        {mode === 'register' ? (ru ? 'Регистрация через Telegram' : 'Сабти ном бо Telegram') : ru ? 'Войти через Telegram' : 'Бо Telegram ворид шудан'}
      </button>
      <p className="text-center text-xs text-slate-500">{ru ? '1 нажатие · без пароля · номер подтверждает Telegram' : '1 тугма · бе парол · рақамро Telegram тасдиқ мекунад'}</p>
      {mode === 'register' && (
        <p className="text-center text-[11px] text-slate-500" data-testid="consent">
          {ru ? 'Регистрируясь, вы принимаете ' : 'Бо сабти ном шумо ба '}
          <Link to="/terms" className="underline hover:text-brand-500">{ru ? 'Условия' : 'Шартҳо'}</Link>
          {ru ? ' и ' : ' ва '}
          <Link to="/privacy" className="underline hover:text-brand-500">{ru ? 'Политику конфиденциальности' : 'Сиёсати махфият'}</Link>
          {ru ? '' : ' розӣ мешавед'}
        </p>
      )}
    </div>
  );
}

export function OrDivider({ text }: { text: string }) {
  return (
    <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
      <span className="h-px flex-1 bg-slate-500/20" />
      {text}
      <span className="h-px flex-1 bg-slate-500/20" />
    </div>
  );
}
