import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { Delete, Fingerprint, Lock, LockKeyhole, LockKeyholeOpen, ScanFace, ShieldCheck, Trash2 } from 'lucide-react';
import { dayKey, formatDay } from '../lib/dates';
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

function PinPad({ title, subtitle, onComplete, error, busy, extra, hero, success }: {
  title: string; subtitle?: ReactNode; onComplete: (pin: string) => void; error?: string; busy?: boolean; extra?: ReactNode;
  /** Услуби экрани қулф (шишагин, торик) */ hero?: boolean; success?: boolean;
}) {
  const [pin, setPin] = useState('');
  const [shake, setShake] = useState(false);
  const [pressed, setPressed] = useState<string | null>(null);
  useEffect(() => {
    if (!error) return;
    setShake(true); set('');
    navigator.vibrate?.([60, 40, 60]);
    const t = setTimeout(() => setShake(false), 500);
    return () => clearTimeout(t);
  }, [error]);
  const pinRef = useRef('');
  const set = (v: string) => { pinRef.current = v; setPin(v); };
  const press = useCallback((d: string) => {
    if (busy || pinRef.current.length >= 4) return;
    const n = pinRef.current + d;
    set(n);
    navigator.vibrate?.(8);
    setPressed(d); setTimeout(() => setPressed((x) => (x === d ? null : x)), 380);
    if (n.length === 4) setTimeout(() => { onComplete(n); if (!hero) set(''); }, 140);
  }, [busy, onComplete, hero]);
  const back = useCallback(() => set(pinRef.current.slice(0, -1)), []);
  useEffect(() => { if (hero && !busy && !success && pinRef.current.length === 4) set(''); }, [busy, hero, success]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [press, back]);

  const key = (d: string, idx = Number(d === '0' ? 10 : d) - 1) => (
    <button key={d} type="button" data-testid={`pin-${d}`} onClick={() => press(d)} style={hero ? { ['--i' as string]: idx } : undefined}
      className={clsx('pin-key relative grid place-items-center rounded-full font-light',
        hero ? 'lock-key lock-k text-white' : 'h-16 w-16 bg-slate-900/5 text-2xl font-medium active:scale-90 dark:bg-white/10')}>
      {hero && pressed === d && (
        <>
          <span className="lock-key-ring" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => <span key={n} className="lock-spark" style={{ ['--a' as string]: `${n * 45 + 20}deg` }} />)}
        </>
      )}
      <span className="relative">{d}</span>
    </button>
  );

  return (
    <div className="flex flex-col items-center">
      <div className={clsx(hero ? 'text-[1.35rem] font-semibold tracking-tight text-white' : 'text-lg font-semibold')}>{title}</div>
      {subtitle && <div className={clsx('mt-1 text-sm', hero ? 'text-white/55' : 'text-slate-500 dark:text-slate-400')}>{subtitle}</div>}
      <div className={clsx('flex', hero ? 'lock-dots gap-5' : 'my-6 gap-4', shake && 'pin-shake')} data-testid="pin-dots">
        {[0, 1, 2, 3].map((i) => (
          hero ? (
            <span key={i} className={clsx('lock-dot', i < pin.length && 'on', success && 'ok', error && shake && 'bad')} style={{ transitionDelay: success ? `${i * 70}ms` : undefined }} />
          ) : (
            <span key={i} className={clsx('h-4 w-4 rounded-full border-2 transition-all duration-150',
              i < pin.length ? 'scale-110 border-brand-500 bg-brand-500 shadow-[0_0_12px] shadow-brand-500/60' : 'border-slate-400 dark:border-slate-500',
              error && shake && 'border-rose-500 bg-rose-500')} />
          )
        ))}
      </div>
      <div className={clsx('h-5 text-sm', hero ? 'font-medium text-rose-300' : 'text-rose-500')} data-testid="pin-error">{error}</div>
      <div className={clsx('grid grid-cols-3', hero ? 'lock-grid mt-3' : 'mt-3 gap-4')}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => key(d))}
        <div className={clsx('grid place-items-center', hero ? 'lock-k' : 'h-16 w-16')}>{extra}</div>
        {key('0')}
        <button type="button" aria-label="⌫" onClick={back}
          className={clsx('grid place-items-center rounded-full active:scale-90 transition', hero ? 'lock-k text-white/70 hover:text-white' : 'h-16 w-16 text-slate-500')}>
          <Delete className={hero ? 'h-7 w-7' : 'h-6 w-6'} />
        </button>
      </div>
    </div>
  );
}

/* ------------------------------- Lock screen ------------------------------- */

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 15_000); return () => clearInterval(id); }, []);
  return now;
}

function LockScreen({ state, onUnlock }: { state: LockState; onUnlock: () => void }) {
  const l = useL();
  const { lang } = useI18n();
  const { user, logout } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [bio, setBio] = useState(false);
  const [opening, setOpening] = useState(false);
  const tried = useRef(false);
  const now = useClock();
  const time = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const date = formatDay(dayKey(now), lang === 'ru' ? 'ru' : 'tg', true);
  const initial = (user?.name ?? '?').trim().charAt(0).toUpperCase();
  const rootRef = useRef<HTMLDivElement>(null);
  const particles = useMemo(() => Array.from({ length: 22 }, (_, i) => ({
    left: Math.random() * 100, size: 2 + Math.random() * 4, dur: 9 + Math.random() * 12, delay: -Math.random() * 20,
    drift: (Math.random() - 0.5) * 80, hue: ['#c4b5fd', '#f9a8d4', '#fde68a', '#a5f3fc'][i % 4],
  })), []);
  // Параллакс: заминаи қулф ба ангушт/муш ва ба хам шудани телефон ҷавоб медиҳад
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const setXY = (x: number, y: number) => { el.style.setProperty('--px', x.toFixed(3)); el.style.setProperty('--py', y.toFixed(3)); };
    const onMove = (e: PointerEvent) => setXY(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5);
    const onTilt = (e: DeviceOrientationEvent) => { if (e.gamma != null && e.beta != null) setXY(Math.max(-1, Math.min(1, e.gamma / 30)) / 2, Math.max(-1, Math.min(1, (e.beta - 45) / 30)) / 2); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('deviceorientation', onTilt);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('deviceorientation', onTilt); };
  }, []);

  const success = useCallback(() => {
    setOpening(true);
    navigator.vibrate?.(30);
    onUnlock();
  }, [onUnlock]);

  const face = useCallback(async () => {
    setError('');
    try {
      const opts = await api.post<Parameters<typeof startAuthentication>[0]['optionsJSON']>('/lock/passkey/auth-options');
      const resp = await startAuthentication({ optionsJSON: opts });
      await api.post('/lock/passkey/auth', resp);
      success();
    } catch (e) {
      if (e instanceof ApiError) setError(e.message);
    }
  }, [success]);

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
      success();
    } catch (e) {
      setError(e instanceof ApiError ? `${e.message} ` : 'Хато');
      // тағйир барои такрори аниматсия
      setTimeout(() => setError((x) => x.trimEnd()), 0);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={rootRef} className={clsx('lock-screen fixed inset-0 z-[100] flex flex-col items-center overflow-hidden px-6 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-[calc(env(safe-area-inset-top)+1.5rem)] text-white', opening && 'lock-opening')} data-testid="lock-screen">
      <div className="lock-orb lock-orb-a" />
      <div className="lock-orb lock-orb-b" />
      <div className="lock-orb lock-orb-c" />
      <div className="lock-stars" />
      <div className="lock-grain" />
      <div className="lock-particles" aria-hidden>
        {particles.map((pt, i) => (
          <span key={i} style={{ left: `${pt.left}%`, width: pt.size, height: pt.size, background: pt.hue, boxShadow: `0 0 ${pt.size * 3}px ${pt.hue}`, animationDuration: `${pt.dur}s`, animationDelay: `${pt.delay}s`, ['--drift' as string]: `${pt.drift}px` }} />
        ))}
      </div>
      {opening && <div className="lock-flash" aria-hidden />}

      <div className="relative flex w-full flex-1 flex-col items-center justify-center">
        <div className="lock-in text-center" style={{ animationDelay: '0s' }}>
          <div className="lock-time font-extralight leading-none tracking-tight">{time}</div>
          <div className="mt-1 text-sm font-medium capitalize text-white/60">{date}</div>
        </div>

        <div className="lock-in lock-avatar-wrap relative" style={{ animationDelay: '.08s' }}>
          <div className="lock-halo" />
          <div className={clsx('lock-ring', opening && 'ok')} />
          <span className="lock-orbit" aria-hidden><i /></span>
          <span className="lock-orbit lock-orbit-2" aria-hidden><i /></span>
          <div className="lock-avatar relative grid place-items-center rounded-full bg-gradient-to-br from-violet-500 via-fuchsia-500 to-amber-400 font-bold shadow-2xl shadow-fuchsia-500/40">
            <span className="drop-shadow">{initial}</span>
          </div>
          <div className={clsx('lock-badge-mini absolute -bottom-1 -right-1 grid place-items-center rounded-full border-2 border-[#0b0a1f] text-white shadow-lg', opening ? 'bg-emerald-500' : 'bg-gradient-to-br from-indigo-500 to-blue-600')}>
            {opening ? <LockKeyholeOpen className="h-[45%] w-[45%]" /> : <LockKeyhole className="h-[45%] w-[45%]" />}
          </div>
        </div>

        <div className="lock-in lock-pad w-full" style={{ animationDelay: '.16s' }}>
          <PinPad
            hero
            success={opening}
            title={user?.name ? `${lang === 'ru' ? 'Привет' : 'Салом'}, ${user.name}` : l.title}
            subtitle={l.enter}
            onComplete={submit}
            error={error}
            busy={busy || opening}
            extra={bio ? (
              <button type="button" onClick={face} aria-label={l.faceId} data-testid="lock-face" className="lock-face grid lock-k place-items-center rounded-full active:scale-90">
                <ScanFace className="h-9 w-9" />
              </button>
            ) : null}
          />
        </div>
      </div>

      <div className="lock-in relative flex flex-col items-center gap-3" style={{ animationDelay: '.3s' }}>
        {bio && <button type="button" onClick={face} className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-white/85 backdrop-blur-md active:scale-95"><Fingerprint className="h-4 w-4 text-fuchsia-300" />{l.faceId}</button>}
        <button type="button" onClick={() => { clearUnlocked(); void logout(); }} className="text-xs text-white/45 underline-offset-4 hover:text-white/70 hover:underline" data-testid="lock-forgot">{l.forgot}</button>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.25em] text-white/30"><ShieldCheck className="h-3.5 w-3.5" />HISOB PRO</div>
      </div>
    </div>
  );
}

/* -------------------------------- Lock gate -------------------------------- */

/** Барномаро то кушодани PIN / Face ID пинҳон медорад */
export function LockGate({ children }: { children: ReactNode }) {
  const q = useLockState();
  const [locked, setLocked] = useState(() => !isUnlocked());
  const [reveal, setReveal] = useState(false);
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
  if (state?.hasPin && (locked || reveal)) {
    return (
      <>
        {!locked && children}
        <LockScreen state={state} onUnlock={() => {
          markUnlocked();
          setLocked(false);
          setReveal(true);
          setTimeout(() => setReveal(false), 1150);
        }} />
      </>
    );
  }
  // ҳамон сохтор (children дар ҷои 0) — то барнома баъд аз аниматсия аз нав сохта нашавад
  return <>{children}{null}</>;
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
