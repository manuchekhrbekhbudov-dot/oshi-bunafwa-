/**
 * 👑 Қулфи Pro: агар тарифҳо фаъол бошанд ва корбар Pro надошта бошад —
 * саҳифа хира (blur) нишон дода мешавад ва болояш корти «Ganj Pro» меистад.
 * Тарифҳо хомӯш → ҳама чиз кушода (ҳеҷ тағйир нест).
 */
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useI18n } from '../i18n';

export interface BillingInfo {
  enabled: boolean;
  pro: boolean;
  trialAvailable?: boolean;
}

export function useBilling() {
  return useQuery({ queryKey: ['billing'], queryFn: () => api.get<BillingInfo>('/billing'), staleTime: 60_000 }).data;
}

/** Корбар Pro надорад ва тарифҳо фаъоланд */
export function useProLocked() {
  const b = useBilling();
  return !!b?.enabled && !b.pro;
}

export function ProLock({ children, title }: { children: ReactNode; title?: string }) {
  const b = useBilling();
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const nav = useNavigate();
  if (!b) return null; // то маълум шудан — ҳеҷ чиз (на «кушода» нишон медиҳем)
  if (!b.enabled || b.pro) return <>{children}</>;
  return (
    <div className="relative min-h-[70vh]" data-testid="pro-lock">
      <div className="pointer-events-none max-h-[80vh] select-none overflow-hidden opacity-60 blur-[6px]" aria-hidden>
        {children}
      </div>
      <div className="absolute inset-0 flex items-start justify-center px-4 pt-[12vh]">
        <div className="onboard-card w-full max-w-sm text-center">
          <div className="onboard-icon">👑</div>
          <p className="mt-4 text-xl font-black text-white">{title ? `${title} — Ganj Pro` : 'Ganj Pro'}</p>
          <p className="mt-2 text-sm text-white/70">
            {ru ? 'Этот раздел доступен в Ganj Pro: 19 сомони в месяц или 149 в год.' : 'Ин қисм дар Ganj Pro кушода мешавад: 19 сомонӣ дар моҳ ё 149 дар сол.'}
          </p>
          <div className="mt-5 grid gap-2">
            {b.trialAvailable && (
              <button onClick={() => nav('/pricing')} className="rounded-2xl bg-gradient-to-r from-amber-300 to-amber-500 py-3 text-sm font-black text-slate-900" data-testid="pro-lock-trial">
                🎁 {ru ? '7 дней бесплатно' : '7 рӯз ройгон'}
              </button>
            )}
            <button
              onClick={() => nav('/pricing')}
              className={b.trialAvailable ? 'rounded-2xl bg-white/10 py-3 text-sm font-semibold text-white' : 'rounded-2xl bg-gradient-to-r from-amber-300 to-amber-500 py-3 text-sm font-black text-slate-900'}
              data-testid="pro-lock-go"
            >
              👑 {ru ? 'Тарифы' : 'Тарифҳо'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
