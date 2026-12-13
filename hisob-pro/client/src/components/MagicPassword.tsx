/**
 * 🔑 Майдони парол бо ҳаракат:
 *  - «break»: пароли нодуруст/заиф — майдон кач мешавад, нуқтаҳо ба поён меафтанд (баъд майдон холӣ мешавад)
 *  - «success»: нуқтаҳо ба марказ ҷамъ шуда ✓-и сабз мешаванд
 * Ҳангоми навиштан нуқтаҳои худи браузер намоёнанд (курсор дақиқ); эффект танҳо ҳангоми «break/success».
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { useI18n } from '../i18n';

export type PwFx = 'idle' | 'break' | 'success';

interface Props {
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  autoComplete?: string;
  fx?: PwFx;
  /** эффект тамом шуд (break: ~1.1 с, success: ~0.8 с) */
  onFxEnd?: (fx: PwFx) => void;
  /** маслиҳати қувват барои пароли нав */
  strength?: boolean;
}

/** Қуввати парол — маслиҳати кӯтоҳ (мисли «Заиф. Боз 3 аломат») */
export function passwordStrength(pw: string, ru: boolean): { level: 0 | 1 | 2 | 3; text: string } {
  const common = /^(?:123456|password|qwerty|111111|12345678|123123|abc123|parol|parol123|000000|iloveyou)/i;
  if (!pw) return { level: 0, text: ru ? 'Минимум 8 символов: буквы и цифры' : 'Ҳадди ақал 8 аломат: ҳарф ва рақам' };
  if (common.test(pw)) return { level: 1, text: ru ? 'Частый шаблон. Длина важнее символов.' : 'Намунаи маъмул. Дарозӣ аз аломатҳо муҳимтар.' };
  if (pw.length < 8) return { level: 1, text: ru ? `Слабый. Ещё ${8 - pw.length} символ(а).` : `Заиф. Боз ${8 - pw.length} аломат.` };
  if (!/[a-zа-яӣӯҳҷқғё]/i.test(pw) || !/\d/.test(pw)) return { level: 1, text: ru ? 'Нужны и буквы, и цифры.' : 'Ҳам ҳарф ва ҳам рақам лозим.' };
  if (pw.length < 12) return { level: 2, text: ru ? 'Хорошо. Длиннее — надёжнее.' : 'Хуб. Дарозтар — мустаҳкамтар.' };
  return { level: 3, text: ru ? 'Надёжный. Длина побеждает.' : 'Мустаҳкам. Дарозӣ — қувват.' };
}

export function MagicPassword({ value, onChange, invalid, autoComplete, fx = 'idle', onFxEnd, strength }: Props) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const [show, setShow] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [dots, setDots] = useState<{ x: number; center: number } | null>(null);
  const frozen = useRef(0); // шумораи нуқтаҳо дар лаҳзаи эффект

  // мавқеи нуқтаҳо — аз рӯи ҳарфи худи майдон
  useLayoutEffect(() => {
    if (fx === 'idle' || !input.current) return setDots(null);
    const el = input.current;
    const cs = getComputedStyle(el);
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    frozen.current = Math.max(1, Math.min(value.length || 1, 24));
    const w = Math.max(6, ctx.measureText('•'.repeat(frozen.current)).width / frozen.current);
    setDots({ x: parseFloat(cs.paddingLeft) + w / 2, center: (el.parentElement?.getBoundingClientRect().width ?? el.offsetWidth) / 2 });
    const tmo = setTimeout(() => onFxEnd?.(fx), fx === 'break' ? 1200 : 1000);
    return () => clearTimeout(tmo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fx]);

  useEffect(() => {
    if (fx === 'break') navigator.vibrate?.([15, 40, 15]);
  }, [fx]);

  const n = frozen.current;
  const dotW = dots ? (input.current ? (dots.x - parseFloat(getComputedStyle(input.current).paddingLeft)) * 2 : 8) : 8;
  const st = strength ? passwordStrength(value, ru) : null;
  return (
    <div>
      <div className={clsx('mp-wrap relative', fx === 'break' && 'mp-break', fx === 'success' && 'mp-success')}>
        <span className="pointer-events-none absolute inset-y-0 left-3 z-[1] flex items-center text-slate-400"><Lock className="h-4 w-4" /></span>
        <input
          ref={input}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          className={clsx('input pl-10 pr-11', invalid && 'input-error', fx !== 'idle' && 'mp-hide')}
          readOnly={fx !== 'idle'}
          data-testid="mp-input"
        />
        {dots && fx !== 'idle' && (
          <span className="pointer-events-none absolute inset-0" aria-hidden>
            {Array.from({ length: n }, (_, i) => {
              const left = dots.x + i * dotW;
              const style = {
                left: `${left}px`,
                '--i': i,
                '--rev': n - 1 - i,
                '--dx': `${((i * 37) % 23) - 6}px`,
                '--to': `${dots.center - left}px`,
              } as React.CSSProperties;
              return <span key={i} className="mp-dot" style={style} />;
            })}
            {fx === 'break' && (
              <svg className="mp-crack" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden>
                <path d="M2 11 L14 8 L22 13 L33 6 L41 12 L52 7 L60 14 L71 8 L79 12 L90 7 L98 10" pathLength={1} />
              </svg>
            )}
            {fx === 'success' && (
              <span className="mp-burst" style={{ left: `${dots.center}px` }}>
                <span className="mp-ring" />
                <span className="mp-ring mp-ring2" />
                {Array.from({ length: 14 }, (_, k) => (
                  <span key={k} className="mp-spark" style={{ '--a': `${(360 / 14) * k}deg`, '--d': `${46 + (k % 3) * 18}px`, '--k': k } as React.CSSProperties} />
                ))}
                <span className="mp-check">
                  <svg viewBox="0 0 24 24" className="h-4 w-4"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} /></svg>
                </span>
              </span>
            )}
          </span>
        )}
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-3 z-[1] text-slate-400" aria-label="toggle password">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {st && value && (
        <div className="mp-meter mt-2 grid grid-cols-3 gap-1.5" aria-hidden>
          {[1, 2, 3].map((k) => (
            <span key={k} className={clsx('mp-seg', st.level >= k && `on lv${st.level}`)} />
          ))}
        </div>
      )}
      {st && (
        <p className={clsx('mt-1.5 text-xs font-medium transition-colors', fx === 'break' || st.level === 1 ? 'text-rose-500' : st.level === 3 ? 'text-emerald-500' : st.level === 2 ? 'text-violet-500' : 'text-slate-500')} data-testid="mp-hint">
          {st.text}
        </p>
      )}
    </div>
  );
}

/** Корти воридшавӣ нарм хира мешавад (баъди ✓) */
export function dissolveAuthCard() {
  document.querySelector('.auth-card')?.classList.add('auth-leave');
  return new Promise((r) => setTimeout(r, 470));
}
