/**
 * 🎬 Ҷузъҳои «кинотеатрӣ»: заставка, заминаи зинда, рақамҳое, ки аз 0 мешуморанд.
 */
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type RefObject } from 'react';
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

/** Корт ба ангушт/муш хам мешавад (3D) бо нури дурахшон */
export function useTilt(max = 6) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || reduced()) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * max}deg) rotateY(${(x - 0.5) * max}deg)`;
    el.style.setProperty('--gx', `${x * 100}%`);
    el.style.setProperty('--gy', `${y * 100}%`);
  };
  const leave = () => {
    if (ref.current) ref.current.style.transform = '';
  };
  return { ref, onPointerMove: move, onPointerLeave: leave, onPointerUp: leave, onPointerCancel: leave };
}

/** Мавҷи ламс дар ҷои пахш */
export function ripple(e: RPointerEvent<HTMLElement>) {
  if (reduced()) return;
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  const size = Math.max(r.width, r.height);
  const s = document.createElement('span');
  s.className = 'ripple';
  s.style.width = s.style.height = `${size}px`;
  s.style.left = `${e.clientX - r.left - size / 2}px`;
  s.style.top = `${e.clientY - r.top - size / 2}px`;
  el.appendChild(s);
  setTimeout(() => s.remove(), 650);
}

/** Кортҳое, ки поёнтар аз экрананд, ҳангоми scroll ҳамвор пайдо мешаванд */
export function useScrollReveal(root: RefObject<HTMLElement>, key: string) {
  useEffect(() => {
    const el = root.current;
    if (!el || reduced() || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (en.isIntersecting) {
            en.target.classList.add('in');
            io.unobserve(en.target);
          }
        }
      },
      { rootMargin: '0px 0px -40px 0px' },
    );
    const scan = () => {
      el.querySelectorAll<HTMLElement>('.card:not([data-rv])').forEach((c) => {
        c.dataset.rv = '1';
        if (c.getBoundingClientRect().top > window.innerHeight) {
          c.classList.add('reveal');
          io.observe(c);
        }
      });
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
      el.querySelectorAll('.reveal').forEach((c) => c.classList.add('in'));
    };
  }, [root, key]);
}
