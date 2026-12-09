/** 🎁 Даъвати дӯстон ва 💱 огоҳии қурб — дар Танзимот */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Gift, TrendingUp } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { Card, CardHeader } from './ui/misc';
import { Button } from './ui/Button';
import { useToast } from './ui/Toast';

export function ReferralCard() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const toast = useToast();
  const q = useQuery({ queryKey: ['referral'], queryFn: () => api.get<{ code: string; url: string; count: number; friends: { name: string; createdAt: string }[] }>('/referral') });
  const d = q.data;
  const share = async () => {
    if (!d) return;
    const text = ru ? `Веду свои деньги в HISOB PRO — попробуй и ты: ${d.url}` : `Ман пулҳоямро дар HISOB PRO идора мекунам — ту ҳам кӯшиш кун: ${d.url}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(d.url);
        toast(ru ? 'Ссылка скопирована' : 'Пайванд нусха шуд');
      }
    } catch {
      /* бекор */
    }
  };
  return (
    <Card>
      <CardHeader icon={<Gift className="h-4 w-4" />} title={ru ? '🎁 Пригласить друзей' : '🎁 Даъвати дӯстон'} subtitle={ru ? '1 друг — медаль «Хороший друг», 5 — «Амбассадор»' : '1 дӯст — медали «Дӯсти хуб», 5 — «Сафир»'} />
      <div className="space-y-3 p-5 pt-3">
        <p className="break-all rounded-xl bg-slate-500/10 p-2.5 font-mono text-xs" data-testid="ref-url">{d?.url ?? '…'}</p>
        <div className="flex items-center gap-3">
          <Button icon={<Copy className="h-4 w-4" />} onClick={() => void share()} disabled={!d}>{ru ? 'Отправить' : 'Фиристодан'}</Button>
          <span className="text-sm font-semibold">🤝 {d?.count ?? 0} {ru ? 'друзей' : 'дӯст'}</span>
        </div>
        {d && d.friends.length > 0 && <p className="text-xs text-slate-500">{d.friends.map((f) => f.name).join(', ')}</p>}
      </div>
    </Card>
  );
}

export function RateAlertCard() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['rates'], queryFn: () => api.get<{ rateAlertOn?: boolean; rates: { currency: string; rate: string }[]; base: string }>('/rates') });
  const on = !!q.data?.rateAlertOn;
  return (
    <Card>
      <CardHeader icon={<TrendingUp className="h-4 w-4" />} title={ru ? '💱 Курс валют в Telegram' : '💱 Қурби асъор дар Telegram'} subtitle={ru ? 'Сообщим, когда доллар или рубль изменится' : 'Вақте доллар ё рубл иваз шавад, хабар медиҳем'} />
      <div className="flex flex-wrap items-center gap-3 p-5 pt-3">
        {(q.data?.rates ?? []).filter((r) => r.currency !== q.data?.base).map((r) => (
          <span key={r.currency} className="rounded-xl bg-slate-500/10 px-3 py-1.5 text-sm font-bold">{r.currency === 'RUB' ? '100 RUB' : `1 ${r.currency}`} = {(Number(r.rate) * (r.currency === 'RUB' ? 100 : 1)).toFixed(2)} {q.data?.base}</span>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="h-5 w-5 accent-fuchsia-500" checked={on} data-testid="rate-alert"
            onChange={async (e) => {
              try {
                qc.setQueryData(['rates'], await api.put('/rates/alert', { on: e.target.checked }));
                toast(e.target.checked ? (ru ? 'Включено' : 'Фаъол шуд') : ru ? 'Выключено' : 'Хомӯш шуд');
              } catch (err) {
                toast(err instanceof ApiError ? err.message : String(err), 'error');
              }
            }} />
          {ru ? 'Сообщать' : 'Хабар диҳад'}
        </label>
      </div>
    </Card>
  );
}
