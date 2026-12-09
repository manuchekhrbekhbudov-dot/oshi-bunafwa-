/**
 * 💵 «Имрӯз чанд сарф кунам?» — то рӯзи маош пулро баробар тақсим мекунад.
 *   Дастрас = баланс + хароҷоти имрӯз − захира − пардохтҳои доимии то маош
 *   Ҳаррӯза = Дастрас ÷ рӯзҳои то маош
 */
import { prisma } from '../lib/prisma.js';
import { convert, dec, Decimal, money, type CurrencyCode, type DecimalLike } from '../lib/money.js';
import { daysBetween, endOfDayExclusiveTz, shiftDay, startOfDayTz, todayKey } from '../lib/dates.js';
import { accountBalances, loadLedgerRows } from './ledger.js';
import { getUserContext } from './context.js';
import { summarize, totalBalance } from './calc.js';

const pad = (n: number) => String(n).padStart(2, '0');
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1–12
/** Рӯзи `day` дар моҳи (y, m); агар моҳ кӯтоҳ бошад — рӯзи охир */
export function clampDay(y: number, m: number, day: number) {
  return `${y}-${pad(m)}-${pad(Math.min(day, daysIn(y, m)))}`;
}
const nextMonth = (y: number, m: number) => (m === 12 ? [y + 1, 1] : [y, m + 1]);

/** Санаи маоши навбатӣ (ҳамеша пас аз имрӯз) */
export function nextPayday(today: string, payday: number): string {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const thisMonth = clampDay(y, m, payday);
  if (thisMonth > today) return thisMonth;
  const [ny, nm] = nextMonth(y, m);
  return clampDay(ny, nm, payday);
}

/** Санаи пардохти доимӣ дар фосилаи [today, payday) — агар бошад */
export function dueBefore(today: string, payday: string, dayOfMonth: number): string[] {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const [ny, nm] = nextMonth(y, m);
  return [clampDay(y, m, dayOfMonth), clampDay(ny, nm, dayOfMonth)].filter((d) => d >= today && d < payday);
}

export type PlanState = 'ok' | 'warn' | 'over';
export interface PlanInput {
  today: string;
  payday: number;
  balance: DecimalLike;
  spentToday: DecimalLike;
  reserve: DecimalLike;
  upcomingTotal: DecimalLike;
}

/** Ҳисоби соф (бе база) — бо тест */
export function computePlan(i: PlanInput) {
  const pay = nextPayday(i.today, i.payday);
  const daysLeft = Math.max(1, daysBetween(i.today, pay).length - 1);
  const available = dec(i.balance).plus(dec(i.spentToday)).minus(dec(i.reserve)).minus(dec(i.upcomingTotal));
  const daily = Decimal.max(0, available).div(daysLeft).toDecimalPlaces(2, Decimal.ROUND_DOWN);
  const left = daily.minus(dec(i.spentToday));
  const state: PlanState = left.lt(0) ? 'over' : daily.gt(0) && left.lt(daily.times(0.2)) ? 'warn' : daily.isZero() ? 'over' : 'ok';
  return {
    nextPayday: pay,
    daysLeft,
    available: money(available),
    daily: money(daily),
    spentToday: money(dec(i.spentToday)),
    leftToday: money(left),
    pct: daily.gt(0) ? Math.round(dec(i.spentToday).div(daily).times(100).toNumber()) : dec(i.spentToday).gt(0) ? 999 : 0,
    state,
  };
}

/**
 * 📈 Пешгӯӣ: бо суръати миёнаи 14 рӯзи охир пул кай тамом мешавад?
 * runoutDay — рӯзи охире, ки пул мерасад (null — то маош мерасад ё хароҷот нест).
 */
export function computeForecast(i: { today: string; nextPayday: string; available: DecimalLike; spent14: DecimalLike; daysLeft: number }) {
  const avg = dec(i.spent14).div(14).toDecimalPlaces(2);
  const avail = Decimal.max(0, dec(i.available));
  if (avg.lte(0)) return { avgDaily: money(avg), runoutDay: null, enoughDays: null, beforePayday: false, cutPerDay: money(0) };
  const enoughDays = Math.floor(avail.div(avg).toNumber());
  const runoutDay = shiftDay(i.today, enoughDays);
  const beforePayday = runoutDay < shiftDay(i.nextPayday, -1);
  // чанд дар рӯз камтар сарф кунад, то пул то маош расад
  const need = avail.div(Math.max(1, i.daysLeft));
  const cut = beforePayday ? Decimal.max(0, avg.minus(need)).toDecimalPlaces(2, Decimal.ROUND_UP) : new Decimal(0);
  return { avgDaily: money(avg), runoutDay: beforePayday ? runoutDay : null, enoughDays, beforePayday, cutPerDay: money(cut) };
}

/** Нақшаи пурра барои корбар (null — агар рӯзи маош муайян нашуда бошад) */
export async function spendPlan(userId: string, now = new Date()) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { payday: true, spendReserve: true } });
  if (!user?.payday) return { enabled: false as const, payday: null, reserve: money(user?.spendReserve ?? 0) };
  const today = todayKey(now);
  const ctx = await getUserContext(userId);
  const [bal, rows, recurring, rows14] = await Promise.all([
    accountBalances(userId),
    loadLedgerRows(userId, startOfDayTz(today), endOfDayExclusiveTz(today)),
    prisma.recurringPayment.findMany({ where: { userId, active: true, type: 'EXPENSE' } }),
    loadLedgerRows(userId, startOfDayTz(shiftDay(today, -13)), endOfDayExclusiveTz(today)),
  ]);
  const active = bal.accounts.filter((a) => !a.archived);
  const balance = totalBalance(active, bal.balances, ctx.base, ctx.rates).total;
  const spentToday = summarize(rows, { base: ctx.base, rates: ctx.rates }).expense;
  const pay = nextPayday(today, user.payday);
  const upcoming: { id: string; title: string; day: string; amount: string }[] = [];
  for (const r of recurring) {
    for (const d of dueBefore(today, pay, r.dayOfMonth)) {
      const key = d.slice(0, 7);
      if (r.lastPaidKey === key || r.lastSkipKey === key) continue;
      const v = convert(r.amount, r.currency as CurrencyCode, ctx.base, ctx.rates);
      if (v) upcoming.push({ id: r.id, title: r.title, day: d, amount: money(v) });
    }
  }
  upcoming.sort((a, b) => a.day.localeCompare(b.day));
  const upcomingTotal = upcoming.reduce((s, u) => s.plus(u.amount), new Decimal(0));
  const plan = computePlan({ today, payday: user.payday, balance, spentToday, reserve: user.spendReserve, upcomingTotal });
  const spent14 = summarize(rows14, { base: ctx.base, rates: ctx.rates }).expense;
  const forecast = computeForecast({ today, nextPayday: plan.nextPayday, available: dec(plan.available).minus(dec(spentToday)), spent14, daysLeft: plan.daysLeft });
  return {
    enabled: true as const,
    base: ctx.base,
    payday: user.payday,
    reserve: money(user.spendReserve),
    balance,
    upcoming,
    upcomingTotal: money(upcomingTotal),
    ...plan,
    forecast,
  };
}
