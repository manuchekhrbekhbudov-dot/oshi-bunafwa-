/**
 * 🎬 Ҷузъҳои «кинотеатрӣ»: заставка, заминаи зинда, рақамҳое, ки аз 0 мешуморанд.
 */
import { useEffect, useRef, useState } from 'react';
import { formatMoney } from '../../lib/format';
import type { Currency } from '../../lib/types';

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Заминаи зинда (нурҳои ранга) */
export function Aurora() {
  return (
    <div className="aurora" aria-hidden>
      <span />
      <span />
      <span />
    </div>
  );
}

/** Заставка ҳангоми кушодани барнома (як бор дар сессия) */
export function Splash() {
  const [show, setShow] = useState(() => {
    try {
      return !reduced() && !sessionStorage.getItem('hisob-splash');
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (!show) return;
    try {
      sessionStorage.setItem('hisob-splash', '1');
    } catch {
      /* ignore */
    }
    const t = setTimeout(() => setShow(false), 2600);
    return () => clearTimeout(t);
  }, [show]);
  if (!show) return null;
  return (
    <div className="splash" onClick={() => setShow(false)} data-testid="splash">
      <div className="relative grid place-items-center text-center">
        <span className="splash-ring" />
        <div className="splash-logo grid h-24 w-24 place-items-center rounded-[28px] bg-gradient-to-br from-brand-500 via-brand-600 to-blue-600 text-5xl font-black text-white shadow-[0_0_80px_rgba(139,92,246,.7)]">
          H
        </div>
        <p className="splash-title mt-7 text-4xl font-black">HISOB PRO</p>
        <p className="splash-sub mt-2 text-sm text-violet-200/80">Пулҳои худро оқилона идора кунед</p>
      </div>
    </div>
  );
}

/** Рақам аз 0 то қимат «мешуморад» (≈0.9 сония) */
export function useCountUp(target: number, duration = 900) {
  const [v, setV] = useState(() => (reduced() ? target : 0));
  const from = useRef(0);
  useEffect(() => {
    if (reduced() || !Number.isFinite(target)) {
      setV(target);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      setV(a + (target - a) * e);
      if (p < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return v;
}

/** Маблағ бо шумориши зинда */
export function CountMoney({ value, currency }: { value: string; currency: Currency }) {
  const n = useCountUp(Number(value) || 0);
  return <>{formatMoney(n.toFixed(2), currency)}</>;
}
