import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { Delete, Fingerprint, Lock, LockKeyhole, ScanFace, ShieldCheck, Trash2 } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { api, ApiError } from '../lib/api';
import { clearUnlocked, isUnlocked, LOCK_AFTER_MS, markUnlocked } from '../lib/lock';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../i18n';
import { Card, CardHeader } from './ui/misc';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';
import { Aurora } from './ui/Cinema';

type LockState = { hasPin: boolean; passkeys: number };
const LOCK = ['lock'];
const useLockState = () => useQuery({ queryKey: LOCK, queryFn: () => api.get<LockState>('/lock'), staleTime: 60_000 });

const L = {
  tg: {
    title: 'HISOB PRO қулф аст', enter: 'PIN-ро ворид кунед', faceId: 'Кушодан бо Face ID / изи ангушт', forgot: 'PIN-ро фаромӯш кардам — бо парол ворид шудан',
    card: 'Қулфи барнома', cardHint: 'Ҳангоми кушодани барнома ё баъд аз 2 дақиқа PIN ё Face ID пурсида мешавад — ҳатто агар телефон дар дасти каси дигар бошад.',
    setPin: 'PIN гузоштан', changePin: 'Иваз кардани PIN', removePin: 'Қулфро хомӯш кардан', newPin: 'PIN-и нав (4 рақам)', repeat: 'Боз як бор ворид кунед', current: 'PIN-и ҳозира',
    mismatch: 'PIN-ҳо мувофиқ нестанд', pinOn: 'Қулф фаъол шуд 🔒', pinOff: 'Қулф хомӯш шуд', enableFace: 'Face ID / изи ангуштро фаъол кардан', faceOn: 'Face ID фаъол', faceAdded: 'Face ID фаъол шуд ✅',
    noFace: 'Ин дастгоҳ Face ID / изи ангушт надорад', on: 'Фаъол', off: 'Хомӯш', lockNow: 'Ҳозир қулф кардан',
  },
  ru: {
    title: 'HISOB PRO заблокирован', enter: 'Введите PIN', faceId: 'Открыть по Face ID / отпечатку', forgot: 'Забыл PIN — войти с паролем',
    card: 'Блокировка приложения', cardHint: 'При открытии приложения или через 2 минуты будет запрошен PIN или Face ID — даже если телефон в чужих руках.',
    setPin: 'Установить PIN', changePin: 'Сменить PIN', removePin: 'Отключить блокировку', newPin: 'Новый PIN (4 цифры)', repeat: 'Повторите PIN', current: 'Текущий PIN',
    mismatch: 'PIN не совпадают', pinOn: 'Блокировка включена 🔒', pinOff: 'Блокировка отключена', enableFace: 'Включить Face ID / отпечаток', faceOn: 'Face ID включён', faceAdded: 'Face ID включён ✅',
    noFace: 'На этом устройстве нет Face ID / отпечатка', on: 'Вкл', off: 'Выкл', lockNow: 'Заблокировать сейчас',
  },
};
const useL = () => L[useI18n().lang === 'ru' ? 'ru' : 'tg'];

async function canBiometric() {
  try { return browserSupportsWebAuthn() && (await platformAuthenticatorIsAvailable()); } catch { return false; }
}

/* --------------------------------- PIN pad --------------------------------- */

function PinPad({ title, subtitle, onComplete, error, busy, extra }: {
  title: string; subtitle?: ReactNode; onComplete: (pin: string) => void; error?: string; busy?: boolean; extra?: ReactNode;
}) {
  const [pin, setPin] = useState('');
  const [shake, setShake] = useState(false);
  useEffect(() => {
    if (!error) return;
    setShake(true); set('');
    navigator.vibrate?.(120);
    const t = setTimeout(() => setShake(false), 500);
    return () => clearTimeout(t);
  }, [error]);
  const pinRef = useRef('');
  const set = (v: string) => { pinRef.current = v; setPin(v); };
  const press = useCallback((d: string) => {
    if (busy || pinRef.current.length >= 4) return;
    const n = pinRef.current + d;
    set(n);
    if (n.length === 4) setTimeout(() => { set(''); onComplete(n); }, 120);
  }, [busy, onComplete]);
  const back = useCallback(() => set(pinRef.current.slice(0, -1)), []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [press, back]);
  return (
    <div className="flex flex-col items-center">
      <div className="text-lg font-semibold">{title}</div>
      {subtitle && <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</div>}
      <div className={clsx('my-6 flex gap-4', shake && 'pin-shake')} data-testid="pin-dots">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={clsx('h-4 w-4 rounded-full border-2 transition-all duration-150',
            i < pin.length ? 'scale-110 border-brand-500 bg-brand-500 shadow-[0_0_12px] shadow-brand-500/60' : 'border-slate-400 dark:border-slate-500',
            error && shake && 'border-rose-500 bg-rose-500')} />
        ))}
      </div>
      <div className="h-5 text-sm text-rose-500" data-testid="pin-error">{error}</div>
      <div className="mt-3 grid grid-cols-3 gap-4">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" data-testid={`pin-${d}`} onClick={() => press(d)}
            className="pin-key grid h-16 w-16 place-items-center rounded-full bg-slate-900/5 text-2xl font-medium active:scale-90 dark:bg-white/10">{d}</button>
        ))}
        <div className="grid h-16 w-16 place-items-center">{extra}</div>
        <button type="button" data-testid="pin-0" onClick={() => press('0')}
          className="pin-key grid h-16 w-16 place-items-center rounded-full bg-slate-900/5 text-2xl font-medium active:scale-90 dark:bg-white/10">0</button>
        <button type="button" aria-label="⌫" onClick={back} className="grid h-16 w-16 place-items-center rounded-full text-slate-500 active:scale-90"><Delete className="h-6 w-6" /></button>
      </div>
    </div>
  );
}

/* ------------------------------- Lock screen ------------------------------- */

function LockScreen({ state, onUnlock }: { state: LockState; onUnlock: () => void }) {
  const l = useL();
  const { user, logout } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [bio, setBio] = useState(false);
  const tried = useRef(false);

  const face = useCallback(async () => {
    setError('');
    try {
      const opts = await api.post<Parameters<typeof startAuthentication>[0]['optionsJSON']>('/lock/passkey/auth-options');
      const resp = await startAuthentication({ optionsJSON: opts });
      await api.post('/lock/passkey/auth', resp);
      onUnlock();
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    }
  }, [onUnlock]);

  useEffect(() => {
    if (!state.passkeys) return;
    void canBiometric().then((ok) => {
      setBio(ok);
      if (ok && !tried.current) { tried.current = true; void face(); }
    });
  }, [state.passkeys, face]);

  const submit = async (pin: string) => {
    setBusy(true);
    try {
      await api.post('/lock/verify', { pin });
      onUnlock();
    } catch (e) {
      setError(e instanceof ApiError ? `${e.message} ` : 'Хато');
      // тағйир барои такрори аниматсия
      setTimeout(() => setError((x) => x.trimEnd()), 0);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-slate-50 px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] dark:bg-slate-950" data-testid="lock-screen">
      <Aurora />
      <div className="relative flex flex-col items-center animate-fade-up">
        <div className="lock-badge mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-blue-600 text-white shadow-lg shadow-brand-500/40">
          <LockKeyhole className="h-8 w-8" />
        </div>
        <PinPad
          title={l.title}
          subtitle={<>{user?.name ? `${user.name} · ` : ''}{l.enter}</>}
          onComplete={submit}
          error={error}
          busy={busy}
          extra={bio ? (
            <button type="button" onClick={face} aria-label={l.faceId} data-testid="lock-face" className="grid h-16 w-16 place-items-center rounded-full text-brand-600 active:scale-90 dark:text-brand-400">
              <ScanFace className="h-8 w-8" />
            </button>
          ) : null}
        />
        {bio && <button type="button" onClick={face} className="mt-6 flex items-center gap-2 text-sm font-medium text-brand-600 dark:text-brand-400"><Fingerprint className="h-4 w-4" />{l.faceId}</button>}
        <button type="button" onClick={() => { clearUnlocked(); void logout(); }} className="mt-4 text-xs text-slate-500 underline-offset-4 hover:underline" data-testid="lock-forgot">{l.forgot}</button>
      </div>
    </div>
  );
}

/* -------------------------------- Lock gate -------------------------------- */

/** Барномаро то кушодани PIN / Face ID пинҳон медорад */
export function LockGate({ children }: { children: ReactNode }) {
  const q = useLockState();
  const [locked, setLocked] = useState(() => !isUnlocked());
  const hiddenAt = useRef<number | null>(null);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now();
      else if (hiddenAt.current && Date.now() - hiddenAt.current > LOCK_AFTER_MS) { clearUnlocked(); setLocked(true); }
    };
    const onLockNow = () => { clearUnlocked(); setLocked(true); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('hisob-lock', onLockNow);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('hisob-lock', onLockNow); };
  }, []);

  if (q.isLoading) return null;
  const state = q.data;
  if (state?.hasPin && locked) {
    return <LockScreen state={state} onUnlock={() => { markUnlocked(); setLocked(false); }} />;
  }
  return <>{children}</>;
}

/* ------------------------------ Settings card ------------------------------ */

type Step = null | 'current' | 'new' | 'repeat' | 'remove';

export function LockCard() {
  const l = useL();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useLockState();
  const [step, setStep] = useState<Step>(null);
  const [cur, setCur] = useState('');
  const [first, setFirst] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [bio, setBio] = useState(false);
  useEffect(() => { void canBiometric().then(setBio); }, []);
  const s = q.data;
  const close = () => { setStep(null); setCur(''); setFirst(''); setError(''); };
  const refresh = () => qc.invalidateQueries({ queryKey: LOCK });

  const onPin = async (pin: string) => {
    setError('');
    if (step === 'current') { setCur(pin); setStep('new'); return; }
    if (step === 'new') { setFirst(pin); setStep('repeat'); return; }
    if (step === 'remove') {
      setBusy(true);
      try {
        await api.post('/lock/remove', { pin });
        toast(l.pinOff); close(); await refresh();
      } catch (e) { setError(e instanceof ApiError ? e.message : 'Хато'); } finally { setBusy(false); }
      return;
    }
    if (pin !== first) { setError(l.mismatch); setStep('new'); setFirst(''); return; }
    setBusy(true);
    try {
      await api.put('/lock/pin', { pin, currentPin: cur || undefined });
      markUnlocked();
      toast(l.pinOn); close(); await refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Хато');
      if (e instanceof ApiError && e.code === 'BAD_PIN') { setStep('current'); setCur(''); setFirst(''); }
    } finally { setBusy(false); }
  };

  const addFace = async () => {
    try {
      const opts = await api.post<Parameters<typeof startRegistration>[0]['optionsJSON']>('/lock/passkey/register-options');
      const resp = await startRegistration({ optionsJSON: opts });
      await api.post('/lock/passkey/register', resp);
      toast(l.faceAdded); await refresh();
    } catch (e) {
      if (e instanceof ApiError) toast(e.message, 'error');
    }
  };

  const titles: Record<Exclude<Step, null>, string> = { current: l.current, new: l.newPin, repeat: l.repeat, remove: l.current };

  return (
    <Card>
      <CardHeader title={l.card} icon={<Lock className="h-4 w-4" />} action={
        s && <span className={clsx('rounded-full px-2.5 py-0.5 text-xs font-semibold', s.hasPin ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-slate-500/15 text-slate-500')} data-testid="lock-status">{s.hasPin ? l.on : l.off}</span>
      } />
      <div className="space-y-4 p-5" data-testid="lock-card">
        <p className="text-sm text-slate-500 dark:text-slate-400">{l.cardHint}</p>
        {s?.hasPin && (
          <div className="flex items-center gap-2 text-sm">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />PIN ✓
            {s.passkeys > 0 && <span className="ml-2 flex items-center gap-1"><ScanFace className="h-4 w-4 text-emerald-500" />{l.faceOn}</span>}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {!s?.hasPin && <Button data-testid="lock-set" icon={<LockKeyhole className="h-4 w-4" />} onClick={() => setStep('new')}>{l.setPin}</Button>}
          {s?.hasPin && (
            <>
              {s.passkeys === 0 && (bio
                ? <Button data-testid="lock-face-add" icon={<ScanFace className="h-4 w-4" />} onClick={addFace}>{l.enableFace}</Button>
                : <span className="self-center text-xs text-slate-500">{l.noFace}</span>)}
              <Button variant="secondary" onClick={() => setStep('current')}>{l.changePin}</Button>
              <Button variant="ghost" icon={<Lock className="h-4 w-4" />} onClick={() => window.dispatchEvent(new Event('hisob-lock'))} data-testid="lock-now">{l.lockNow}</Button>
              <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={() => setStep('remove')}>{l.removePin}</Button>
            </>
          )}
        </div>
      </div>
      <Modal open={!!step} onClose={close} title={l.card}>
        {step && <div className="py-2"><PinPad key={step} title={titles[step]} onComplete={onPin} error={error} busy={busy} /></div>}
      </Modal>
    </Card>
  );
}
