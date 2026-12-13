/** 👑 Тарифҳо: Ройгон ва Ganj Pro */
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Crown } from 'lucide-react';
import clsx from 'clsx';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { Card, PageHeader } from '../components/ui/misc';
import { useToast } from '../components/ui/Toast';

interface Billing { enabled: boolean; pro: boolean; owner: boolean; proUntil: string | null; trialAvailable: boolean; prices: { month: number; year: number; trialDays: number; freeGoals: number }; payInfo: string }

const date = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { timeZone: 'Asia/Dushanbe' });

export default function PricingPage() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['billing'], queryFn: () => api.get<Billing>('/billing') });
  const b = q.data;
  const FREE = ru
    ? ['Доходы, расходы, счета', 'Долги и напоминания', 'Отчёты и ежедневный отчёт в Telegram', `До ${b?.prices.freeGoals ?? 2} целей накопления`, 'Лекарства, привычки, дела']
    : ['Даромад, хароҷот, ҳисобҳо', 'Қарзҳо ва ёдраскуниҳо', 'Ҳисобот ва ҳисоботи ҳаррӯза дар Telegram', `То ${b?.prices.freeGoals ?? 2} мақсади пасандоз`, 'Доруҳо, одатҳо, корҳо'];
  const PRO = ru
    ? ['🤖 AI: еда по фото, чеки, советник по деньгам', '👨‍👩‍👧 Семья и карманные деньги детей', '🚗 Машина, 💡 коммуналка, 💝 подарки', '🎯 Неограниченные цели', '👑 Значок Pro и поддержка в первую очередь']
    : ['🤖 AI: хӯрок аз акс, чек, мушовири пул', '👨‍👩‍👧 Оила ва пули ҷайбии кӯдакон', '🚗 Мошин, 💡 коммуналӣ, 💝 тӯйҳо', '🎯 Мақсадҳои бемаҳдуд', '👑 Нишони Pro ва дастгирии аввалиндараҷа'];

  const trial = async () => {
    try {
      await api.post('/billing/trial', {});
      toast(ru ? '👑 Pro на 7 дней включён!' : '👑 Pro барои 7 рӯз фаъол шуд!');
      await qc.invalidateQueries({ queryKey: ['billing'] });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5" data-testid="pricing">
      <PageHeader title={ru ? '👑 Тарифы' : '👑 Тарифҳо'} subtitle={ru ? 'Ganj бесплатный, Pro — для тех, кто хочет больше' : 'Ganj ройгон аст, Pro — барои онҳое, ки бештар мехоҳанд'} />
      {b && !b.enabled && (
        <Card className="p-4 text-sm">🎁 {ru ? 'Сейчас все функции Ganj бесплатны для всех.' : 'Ҳоло ҳамаи имкониятҳои Ganj барои ҳама ройгонанд.'}</Card>
      )}
      {b?.enabled && b.pro && !b.owner && b.proUntil && (
        <Card className="border border-amber-400/40 p-4 text-sm font-bold">👑 {ru ? 'Ganj Pro действует до' : 'Ganj Pro то'} {date(b.proUntil)}</Card>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <p className="text-lg font-black">{ru ? 'Бесплатно' : 'Ройгон'}</p>
          <p className="mt-1 text-3xl font-black">0 <span className="text-base font-semibold text-slate-500">{ru ? 'сомони' : 'сомонӣ'}</span></p>
          <ul className="mt-4 space-y-2 text-sm">{FREE.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />{f}</li>)}</ul>
        </Card>
        <Card className={clsx('relative overflow-hidden border-2 border-amber-400/60 p-5')}>
          <span className="absolute right-4 top-4 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-900">PRO</span>
          <p className="flex items-center gap-2 text-lg font-black"><Crown className="h-5 w-5 text-amber-400" />Ganj Pro</p>
          <p className="mt-1 text-3xl font-black">{b?.prices.month ?? 19} <span className="text-base font-semibold text-slate-500">{ru ? 'сомони / мес' : 'сомонӣ / моҳ'}</span></p>
          <p className="text-sm font-semibold text-emerald-500">{ru ? `или ${b?.prices.year ?? 149} сомони в год (−35%)` : `ё ${b?.prices.year ?? 149} сомонӣ дар сол (−35%)`}</p>
          <ul className="mt-4 space-y-2 text-sm">{PRO.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />{f}</li>)}</ul>
          {b?.enabled && !b.owner && (
            <div className="mt-5 grid gap-2" data-testid="buy">
              {([['month', b.prices.month, ru ? '1 месяц' : '1 моҳ'], ['year', b.prices.year, ru ? '1 год' : '1 сол']] as const).map(([k, price, label]) => (
                <button
                  key={k}
                  onClick={() => nav(`/support?text=${encodeURIComponent(ru ? `Здравствуйте! Хочу купить Ganj Pro на ${label} (${price} сомони).` : `Салом! Мехоҳам Ganj Pro барои ${label} (${price} сомонӣ) харам.`)}`)}
                  className={clsx('flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-black', k === 'year' ? 'bg-gradient-to-r from-amber-300 to-amber-500 text-slate-900' : 'border border-slate-300 bg-slate-50 dark:border-white/15 dark:bg-white/10')}
                  data-testid={`buy-${k}`}
                >
                  <span>💳 {ru ? 'Купить' : 'Харидан'} — {label}</span>
                  <span>{price} {ru ? 'сомони' : 'сомонӣ'}</span>
                </button>
              ))}
            </div>
          )}
          {b?.trialAvailable && (
            <button onClick={() => void trial()} className="mt-5 w-full rounded-2xl bg-gradient-to-r from-amber-300 to-amber-500 py-3 text-sm font-black text-slate-900" data-testid="trial">
              🎁 {ru ? `${b.prices.trialDays} дней бесплатно` : `${b.prices.trialDays} рӯз ройгон`}
            </button>
          )}
        </Card>
      </div>
      {b?.enabled && !b.owner && (
        <Card className="p-5 text-sm">
          <p className="font-black">💳 {ru ? 'Как оплатить' : 'Чӣ тавр пардохт кунам'}</p>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5">
            <li>{ru ? 'Переведите сумму:' : 'Маблағро гузаронед:'} <b>{b.payInfo || (ru ? 'реквизиты уточните в поддержке' : 'рақами кортро дар дастгирӣ пурсед')}</b></li>
            <li>{ru ? 'Отправьте фото чека в «Поддержку».' : 'Акси чекро ба «Дастгирӣ» фиристед.'}</li>
            <li>{ru ? 'Мы включим Pro — придёт сообщение в Telegram.' : 'Мо Pro-ро фаъол мекунем — дар Telegram хабар меояд.'}</li>
          </ol>
          <button onClick={() => nav('/support')} className="mt-4 w-full rounded-2xl border border-slate-300 bg-slate-50 py-3 font-bold dark:border-white/15 dark:bg-white/10" data-testid="pay-support">💬 {ru ? 'Написать в поддержку' : 'Ба дастгирӣ навиштан'}</button>
        </Card>
      )}
    </div>
  );
}
