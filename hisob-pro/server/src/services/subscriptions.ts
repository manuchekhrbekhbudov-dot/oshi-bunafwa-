/**
 * 🔍 Ёфтани худкори пардохтҳои такрорӣ (интернет, телефон, иҷора…):
 * хароҷоте, ки ҳар моҳ тақрибан бо ҳамон маблағ ва дар ҳамон рӯзҳо такрор мешавад.
 */
import { formatInTimeZone } from 'date-fns-tz';
import { prisma } from '../lib/prisma.js';
import { shiftDay, startOfDayTz, todayKey, TZ } from '../lib/dates.js';

export interface TxLite { occurredAt: Date; amount: number; currency: string; categoryId: string | null; categoryName: string | null; note: string | null; accountId: string | null }
export interface Suggestion { key: string; title: string; categoryId: string | null; categoryName: string | null; amount: string; currency: string; dayOfMonth: number; months: number; accountId: string | null }

const norm = (s: string | null) => (s ?? '').toLowerCase().replace(/[0-9.,:]+/g, ' ').replace(/telegram/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** Ҳисоби соф — бо тест */
export function detectRecurring(txs: TxLite[], existing: { categoryId: string | null; amount: number; title: string }[] = []): Suggestion[] {
  const groups = new Map<string, TxLite[]>();
  for (const t of txs) {
    const key = `${t.categoryId ?? '-'}|${norm(t.note)}|${t.currency}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(t);
  }
  const out: Suggestion[] = [];
  for (const [key, list] of groups) {
    const byMonth = new Map<string, TxLite[]>();
    for (const t of list) {
      const m = formatInTimeZone(t.occurredAt, TZ, 'yyyy-MM');
      (byMonth.get(m) ?? byMonth.set(m, []).get(m)!).push(t);
    }
    if (byMonth.size < 2) continue;
    // ҳар моҳ на зиёда аз 1–2 бор (на хӯроки ҳаррӯза)
    if ([...byMonth.values()].some((v) => v.length > 2)) continue;
    const firsts = [...byMonth.values()].map((v) => v[0]);
    const amounts = firsts.map((t) => t.amount);
    const lo = Math.min(...amounts);
    const hi = Math.max(...amounts);
    if (lo <= 0 || hi / lo > 1.25) continue;
    const days = firsts.map((t) => Number(formatInTimeZone(t.occurredAt, TZ, 'd')));
    if (Math.max(...days) - Math.min(...days) > 6) continue;
    const amount = median(amounts);
    const t0 = list[list.length - 1];
    if (existing.some((e) => (e.categoryId && e.categoryId === t0.categoryId && Math.abs(e.amount - amount) / amount < 0.25) || (norm(e.title) && norm(e.title) === norm(t0.note))))
      continue;
    const title = (t0.note && t0.note !== 'Telegram' ? t0.note : t0.categoryName ?? '—').slice(0, 80);
    out.push({
      key,
      title,
      categoryId: t0.categoryId,
      categoryName: t0.categoryName,
      amount: amount.toFixed(2),
      currency: t0.currency,
      dayOfMonth: Math.round(median(days)),
      months: byMonth.size,
      accountId: t0.accountId,
    });
  }
  return out.sort((a, b) => b.months - a.months || Number(b.amount) - Number(a.amount)).slice(0, 10);
}

export async function suggestRecurring(userId: string, now = new Date()) {
  const today = todayKey(now);
  const [tx, rec] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId, type: 'EXPENSE', occurredAt: { gte: startOfDayTz(shiftDay(today, -120)) } },
      orderBy: { occurredAt: 'asc' },
      select: { occurredAt: true, amount: true, currency: true, categoryId: true, note: true, accountId: true, category: { select: { name: true } } },
    }),
    prisma.recurringPayment.findMany({ where: { userId }, select: { categoryId: true, amount: true, title: true } }),
  ]);
  return detectRecurring(
    tx.map((t) => ({ occurredAt: t.occurredAt, amount: Number(t.amount), currency: t.currency, categoryId: t.categoryId, categoryName: t.category?.name ?? null, note: t.note, accountId: t.accountId })),
    rec.map((r) => ({ categoryId: r.categoryId, amount: Number(r.amount), title: r.title })),
  );
}
