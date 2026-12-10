/** 🗑 Нест кардани ҳисоби худ (абадан) — бо парол ва калимаи «НЕСТ» */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { useAuth } from '../hooks/useAuth';
import { clearUnlocked } from '../lib/lock';
import { Card, CardHeader } from './ui/misc';
import { Button } from './ui/Button';

export function DeleteAccountCard() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [reason, setReason] = useState('');
  const [other, setOther] = useState('');
  const [pending, setPending] = useState(false);
  const word = ru ? 'УДАЛИТЬ' : 'НЕСТ';
  const reasons = ru
    ? ['Не пользуюсь', 'Сложно пользоваться', 'Нашёл другое приложение', 'Беспокоюсь о данных', 'Слишком много уведомлений', 'Другое']
    : ['Истифода намебарам', 'Истифодааш душвор', 'Барномаи дигар ёфтам', 'Аз бехатарии маълумот хавотирам', 'Паёмҳо зиёданд', 'Дигар'];
  const otherKey = reasons[reasons.length - 1];
  const finalReason = reason === otherKey ? other.trim() : reason;
  const ok = confirm.trim().toUpperCase() === word && password.length > 0 && finalReason.length > 0;

  const gone = () => {
    clearUnlocked();
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith('hisob-')) localStorage.removeItem(k);
      sessionStorage.clear();
    } catch {
      /* холӣ */
    }
    window.location.replace('/login?deleted=1');
  };

  // Интизори «Ҳа» дар Telegram: вақте ҳисоб нест шуд, сессия ҳам меравад → ба саҳифаи вуруд
  useEffect(() => {
    if (!pending) return;
    const t = window.setInterval(() => {
      void fetch('/api/auth/me', { credentials: 'include' }).then((r) => {
        if (r.status === 401) gone();
      }, () => undefined);
    }, 3000);
    return () => window.clearInterval(t);
  }, [pending]);

  const remove = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await api.del<{ ok: boolean; pending?: boolean }>('/auth/me', { password, confirm: confirm.trim(), reason: finalReason });
      if (r?.pending) {
        setPending(true);
        setBusy(false);
        return;
      }
      gone();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Card className="border border-rose-500/25">
      <CardHeader icon={<Trash2 className="h-4 w-4" />} title={ru ? 'Удалить аккаунт' : 'Нест кардани ҳисоб'} subtitle={ru ? 'Аккаунт закрывается; через 30 дней данные удаляются навсегда' : 'Ҳисоб пӯшида мешавад; пас аз 30 рӯз маълумот абадан нест мешавад'} />
      <div className="flex flex-wrap gap-2 p-5 pt-3">
        <a href="/api/auth/me/export" className="btn-glass inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold" data-testid="export-all">
          <Download className="h-4 w-4" /> {ru ? 'Скачать мои данные (Excel)' : 'Маълумотамро гирам (Excel)'}
        </a>
        <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => { setOpen(true); setErr(''); setPassword(''); setConfirm(''); setReason(''); setOther(''); setPending(false); }} data-testid="delete-account">
          {ru ? 'Удалить аккаунт' : 'Ҳисобро нест кунам'}
        </Button>
      </div>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[95] grid place-items-center bg-black/70 p-5 backdrop-blur-sm" onClick={() => !busy && setOpen(false)}>
            <div className="max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-3xl border border-rose-500/30 bg-[#140a10] p-6 text-white shadow-2xl" onClick={(e) => e.stopPropagation()} data-testid="delete-modal">
              {pending ? (
                <div className="text-center" data-testid="delete-pending">
                  <div className="mx-auto grid h-16 w-16 animate-pulse place-items-center rounded-2xl bg-sky-500/20 text-3xl">📨</div>
                  <h3 className="mt-4 text-xl font-black">{ru ? 'Подтвердите в Telegram' : 'Дар Telegram тасдиқ кунед'}</h3>
                  <p className="mt-2 text-sm text-white/75">{ru ? 'Бот прислал вопрос. Нажмите «✅ Да, удалить» — и аккаунт удалится. «❌ Нет» — отмена.' : 'Бот савол фиристод. «✅ Ҳа, нест кун»-ро пахш кунед — ҳисоб нест мешавад. «❌ Не» — бекор.'}</p>
                  <p className="mt-2 text-xs text-white/50">⏳ {ru ? 'Кнопка действует 30 минут' : 'Тугма 30 дақиқа кор мекунад'}</p>
                  <button className="mt-5 w-full rounded-2xl bg-white/10 py-3 text-sm font-semibold" onClick={() => setOpen(false)}>{ru ? 'Закрыть' : 'Пӯшидан'}</button>
                </div>
              ) : (
              <>
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-rose-500/20 text-3xl">⚠️</div>
              <h3 className="mt-4 text-center text-xl font-black">{ru ? 'Удалить навсегда?' : 'Абадан нест кунам?'}</h3>
              <ul className="mt-3 space-y-1 text-sm text-white/75">
                <li>• {ru ? 'Все доходы, расходы, счета, долги и фото' : 'Ҳамаи даромад, хароҷот, ҳисобҳо, қарзҳо ва суратҳо'}</li>
                <li>• {ru ? 'Цели, привычки, лекарства, дети, машина' : 'Ҳадафҳо, одатҳо, доруҳо, кӯдакон, мошин'}</li>
                <li>• {ru ? 'Связь с Telegram-ботом' : 'Пайвасти боти Telegram'}</li>
              </ul>
              <p className="mt-2 text-sm font-bold text-rose-300">{ru ? 'Если подключён Telegram — бот спросит подтверждение. 30 дней аккаунт можно восстановить (войдите с паролем), потом всё удалится навсегда.' : 'Агар Telegram пайваст бошад — бот тасдиқ мепурсад. 30 рӯз ҳисобро барқарор кардан мумкин (бо парол ворид шавед), баъд ҳама абадан нест мешавад.'}</p>
              {user?.isOwner && <p className="mt-2 rounded-xl bg-amber-500/15 p-2 text-xs text-amber-200">👑 {ru ? 'Вы владелец платформы — права админа перейдут к следующему пользователю.' : 'Шумо соҳиби платформа ҳастед — ҳуқуқи админ ба корбари навбатӣ мегузарад.'}</p>}
              <p className="mt-4 text-sm font-bold">{ru ? 'Почему уходите?' : 'Чаро меравед?'}</p>
              <div className="mt-2 flex flex-wrap gap-1.5" data-testid="delete-reasons">
                {reasons.map((r) => (
                  <button key={r} type="button" onClick={() => setReason(r)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${reason === r ? 'border-rose-400 bg-rose-500/30 text-white' : 'border-white/15 bg-white/5 text-white/75'}`}>
                    {r}
                  </button>
                ))}
              </div>
              {reason === otherKey && <input className="input mt-2 w-full" maxLength={300} placeholder={ru ? 'Напишите причину' : 'Сабабро нависед'} value={other} onChange={(e) => setOther(e.target.value)} data-testid="delete-other" />}
              <input type="password" autoComplete="current-password" className="input mt-4 w-full" placeholder={ru ? 'Ваш пароль' : 'Пароли шумо'} value={password} onChange={(e) => setPassword(e.target.value)} data-testid="delete-password" />
              <label className="mt-3 block text-xs text-white/60">{ru ? <>Для подтверждения введите <b className="text-white">{word}</b></> : <>Барои тасдиқ <b className="text-white">{word}</b> нависед</>}</label>
              <input className="input mt-1 w-full" value={confirm} onChange={(e) => setConfirm(e.target.value)} data-testid="delete-confirm" />
              {err && <p className="mt-2 text-sm font-semibold text-rose-300">{err}</p>}
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button className="rounded-2xl bg-white/10 py-3 text-sm font-semibold" onClick={() => setOpen(false)} disabled={busy}>{ru ? 'Отмена' : 'Бекор'}</button>
                <button className="rounded-2xl bg-rose-600 py-3 text-sm font-bold disabled:opacity-40" disabled={!ok || busy} onClick={() => void remove()} data-testid="delete-go">
                  {busy ? '…' : ru ? 'Удалить' : 'Нест кунам'}
                </button>
              </div>
              </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </Card>
  );
}
