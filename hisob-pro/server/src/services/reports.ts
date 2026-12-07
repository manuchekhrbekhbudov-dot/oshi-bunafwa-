import { prisma } from '../lib/prisma.js';
import {
  daysBetween,
  endOfDayExclusiveTz,
  monthsBetween,
  previousRange,
  shiftDay,
  shiftMonth,
  startOfDayTz,
  todayKey,
  weekStart,
} from '../lib/dates.js';
import { convert, type CurrencyCode } from '../lib/money.js';
import { accountBalances, loadLedgerRows } from './ledger.js';
import { getUserContext } from './context.js';
import {
  buildSeries,
  categoryBreakdown,
  categoryChanges,
  summarize,
  summarizeDebts,
  totalBalance,
  type Granularity,
  type ViewOptions,
} from './calc.js';
import { serializeAccount, serializeTx, txInclude } from './serialize.js';
import { bucketKey } from './calc.js';
const bucketKeyDay = (d: Date) => bucketKey(d, 'day');

/** Ҳисоботи ҳаррӯза: Натиҷаи рӯз = Даромади рӯз − Хароҷоти рӯз */
export async function dailyReport(userId: string, day: string, currency?: CurrencyCode | null) {
  const ctx = await getUserContext(userId);
  const from = startOfDayTz(day);
  const to = endOfDayExclusiveTz(day);
  const view: ViewOptions = { base: ctx.base, rates: ctx.rates, currency };

  const [rows, txs, opening, closing] = await Promise.all([
    loadLedgerRows(userId, from, to),
    prisma.transaction.findMany({
      where: { userId, occurredAt: { gte: from, lt: to } },
      include: txInclude,
      orderBy: { occurredAt: 'asc' },
    }),
    accountBalances(userId, from),
    accountBalances(userId, to),
  ]);

  const summary = summarize(rows, view);
  const active = closing.accounts.filter((a) => !a.archived);
  return {
    date: day,
    timeZone: 'Asia/Dushanbe',
    summary,
    /** Шумораи ҳамаи амалиётҳои рӯз (бо интиқол ва қарзҳо) */
    operationsCount: txs.length,
    transactions: txs.map(serializeTx),
    expenseByCategory: categoryBreakdown(rows, 'EXPENSE', view),
    incomeByCategory: categoryBreakdown(rows, 'INCOME', view),
    openingBalance: totalBalance(active, opening.balances, ctx.base, ctx.rates),
    closingBalance: totalBalance(active, closing.balances, ctx.base, ctx.rates),
    accounts: closing.accounts.map((a) => ({
      ...serializeAccount(a, closing.balances.get(a.id)),
      openingBalance: serializeAccount(a, opening.balances.get(a.id)).balance,
    })),
  };
}

export function autoGranularity(from: string, to: string): Granularity {
  const days = daysBetween(from, to).length;
  if (days <= 62) return 'day';
  if (days <= 190) return 'week';
  return 'month';
}

export function bucketKeys(from: string, to: string, g: Granularity): string[] {
  if (g === 'day') return daysBetween(from, to);
  if (g === 'month') return monthsBetween(from.slice(0, 7), to.slice(0, 7));
  const keys: string[] = [];
  let cur = weekStart(from);
  while (cur <= to) {
    keys.push(cur);
    cur = shiftDay(cur, 7);
  }
  return keys;
}

/** Ҳисоботи давра (ҳафтаина, моҳона, солона ё дилхоҳ) */
export async function periodReport(
  userId: string,
  from: string,
  to: string,
  opts: { granularity?: Granularity; currency?: CurrencyCode | null } = {},
) {
  const ctx = await getUserContext(userId);
  const g = opts.granularity ?? autoGranularity(from, to);
  const start = startOfDayTz(from);
  const end = endOfDayExclusiveTz(to);
  const view: ViewOptions = { base: ctx.base, rates: ctx.rates, currency: opts.currency };
  // Давраи ҷорӣ, ки ба оянда мерасад (масалан тамоми ноябр, имрӯз 25-ум) → бо ҳамон рӯзҳо муқоиса мешавад
  const today = todayKey();
  const prevRange = previousRange(from, to > today && from <= today ? today : to);
  const [rows, prevRows] = await Promise.all([
    loadLedgerRows(userId, start, end),
    loadLedgerRows(userId, startOfDayTz(prevRange.from), endOfDayExclusiveTz(prevRange.to)),
  ]);
  const pnlCount = rows.filter((r) => r.type === 'INCOME' || r.type === 'EXPENSE').length;
  const expenseByCategory = categoryBreakdown(rows, 'EXPENSE', view);
  return {
    from,
    to,
    granularity: g,
    summary: summarize(rows, view),
    operationsCount: rows.length,
    pnlCount,
    series: buildSeries(rows, bucketKeys(from, to, g), g, view),
    expenseByCategory,
    incomeByCategory: categoryBreakdown(rows, 'INCOME', view),
    /** Муқоиса бо давраи қаблӣ (ҳамон рӯзҳои моҳи гузашта ё ҳамон шумораи рӯзҳо) */
    previous: { ...prevRange, summary: summarize(prevRows, view) },
    changes: categoryChanges(expenseByCategory, categoryBreakdown(prevRows, 'EXPENSE', view)),
  };
}

export async function dashboard(userId: string, now = new Date()) {
  const ctx = await getUserContext(userId);
  const view: ViewOptions = { base: ctx.base, rates: ctx.rates };
  const today = todayKey(now);
  const month = today.slice(0, 7);
  const monthStartDay = `${month}-01`;
  const from12m = `${shiftMonth(month, -11)}-01`;
  const from30 = shiftDay(today, -29);
  const from7 = shiftDay(today, -6);

  // Як дархост барои 12 моҳ — ҳамаи бақияи ҳисобҳо аз ҳамин маълумот ҳисоб мешаванд
  const earliest = from12m < from30 ? from12m : from30;
  const [rows, bal, debts, recent] = await Promise.all([
    loadLedgerRows(userId, startOfDayTz(earliest), endOfDayExclusiveTz(today)),
    accountBalances(userId),
    prisma.debt.findMany({ where: { userId }, include: { payments: true, account: { select: { name: true } } } }),
    prisma.transaction.findMany({ where: { userId }, include: txInclude, orderBy: { occurredAt: 'desc' }, take: 8 }),
  ]);

  const inRange = (a: string, b: string) => {
    const s = startOfDayTz(a).getTime();
    const e = endOfDayExclusiveTz(b).getTime();
    return rows.filter((r) => r.occurredAt.getTime() >= s && r.occurredAt.getTime() < e);
  };

  const todayRows = inRange(today, today);
  const monthRows = inRange(monthStartDay, today);
  const active = bal.accounts.filter((a) => !a.archived);

  return {
    today,
    base: ctx.base,
    todaySummary: summarize(todayRows, view),
    monthSummary: summarize(monthRows, view),
    balance: totalBalance(active, bal.balances, ctx.base, ctx.rates),
    accounts: active.map((a) => serializeAccount(a, bal.balances.get(a.id))),
    debts: summarizeDebts(debts, ctx.base, ctx.rates),
    charts: {
      days7: buildSeries(inRange(from7, today), bucketKeys(from7, today, 'day'), 'day', view),
      days30: buildSeries(inRange(from30, today), bucketKeys(from30, today, 'day'), 'day', view),
      months12: buildSeries(inRange(from12m, today), bucketKeys(from12m, today, 'month'), 'month', view),
    },
    monthExpenseByCategory: categoryBreakdown(monthRows, 'EXPENSE', view),
    recent: recent.map(serializeTx),
  };
}

/** 📅 Тақвими моҳ: даромад ва хароҷоти ҳар рӯз (дар асъори асосӣ) */
export async function calendarMonth(userId: string, month: string) {
  const ctx = await getUserContext(userId);
  const view: ViewOptions = { base: ctx.base, rates: ctx.rates };
  const first = `${month}-01`;
  const last = shiftDay(`${shiftMonth(month, 1)}-01`, -1);
  const rows = await loadLedgerRows(userId, startOfDayTz(first), endOfDayExclusiveTz(last));
  const keys = daysBetween(first, last);
  const series = buildSeries(rows, keys, 'day', view);
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (r.type !== 'EXPENSE' && r.type !== 'INCOME') continue;
    const k = bucketKeyDay(r.occurredAt);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const summary = summarize(rows, view);
  const expenses = series.map((p) => Number(p.expense));
  const spendDays = expenses.filter((v) => v > 0);
  const today = todayKey();
  const pastDays = keys.filter((k) => k <= today);
  return {
    month,
    base: ctx.base,
    today,
    days: series.map((p) => ({ day: p.key, income: p.income, expense: p.expense, count: counts.get(p.key) ?? 0 })),
    summary,
    maxExpense: String(Math.max(0, ...expenses)),
    avgExpense: pastDays.length ? (Number(summary.expense) / pastDays.length).toFixed(2) : '0.00',
    noSpendDays: pastDays.filter((k) => Number(series.find((p) => p.key === k)!.expense) === 0).length,
    spendDays: spendDays.length,
  };
}

/* ------------------------- 🎆 «Сол дар як нигоҳ» ------------------------- */

export async function yearReview(userId: string, year: number) {
  const ctx = await getUserContext(userId);
  const view: ViewOptions = { base: ctx.base, rates: ctx.rates };
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const today = todayKey();
  const rows = await loadLedgerRows(userId, startOfDayTz(first), endOfDayExclusiveTz(last));
  const summary = summarize(rows, view);
  const dayKeys = daysBetween(first, last);
  const days = buildSeries(rows, dayKeys, 'day', view);
  const months = buildSeries(rows, monthsBetween(`${year}-01`, `${year}-12`), 'month', view);
  const pastDays = dayKeys.filter((k) => k <= today);

  // рӯзҳое, ки ягон сабт буд (силсилаи дарозтарин)
  const active = new Set<string>();
  for (const r of rows) if (r.type === 'EXPENSE' || r.type === 'INCOME') active.add(bucketKeyDay(r.occurredAt));
  let streak = 0;
  let run = 0;
  for (const k of pastDays) {
    run = active.has(k) ? run + 1 : 0;
    streak = Math.max(streak, run);
  }
  const expenseOf = (k: string) => Number(days.find((p) => p.key === k)?.expense ?? 0);
  const topDay = days.reduce((a, b) => (Number(b.expense) > Number(a.expense) ? b : a), days[0]!);
  const spentMonths = months.filter((m) => Number(m.expense) > 0);
  const maxMonth = spentMonths.reduce<(typeof months)[number] | null>((a, b) => (!a || Number(b.expense) > Number(a.expense) ? b : a), null);
  // моҳи ҷорӣ ҳанӯз тамом нашудааст — онро «сарфакор» намешуморем
  const minMonth = spentMonths.filter((m) => m.key < today.slice(0, 7)).reduce<(typeof months)[number] | null>((a, b) => (!a || Number(b.expense) < Number(a.expense) ? b : a), null);

  // хариди калонтарин
  const bigCandidates = await prisma.transaction.findMany({
    where: { userId, type: 'EXPENSE', occurredAt: { gte: startOfDayTz(first), lt: endOfDayExclusiveTz(last) } },
    orderBy: { amount: 'desc' },
    take: 25,
    select: { amount: true, currency: true, occurredAt: true, note: true, category: { select: { name: true, color: true } } },
  });
  let biggest: { amount: string; note: string | null; category: string | null; color: string | null; day: string } | null = null;
  let bigVal = -1;
  for (const t of bigCandidates) {
    const v = convert(t.amount, t.currency, ctx.base, ctx.rates);
    if (v && v.toNumber() > bigVal) {
      bigVal = v.toNumber();
      biggest = { amount: v.toFixed(2), note: t.note, category: t.category?.name ?? null, color: t.category?.color ?? null, day: bucketKeyDay(t.occurredAt) };
    }
  }

  const [steps, water, habits, medals, photos] = await Promise.all([
    prisma.stepLog.aggregate({ where: { userId, day: { gte: first, lte: last } }, _sum: { steps: true } }),
    prisma.waterLog.aggregate({ where: { userId, day: { gte: first, lte: last } }, _sum: { count: true } }),
    prisma.habitLog.count({ where: { userId, done: true, day: { gte: first, lte: last } } }),
    prisma.achievement.count({ where: { userId, unlockedAt: { gte: startOfDayTz(first), lt: endOfDayExclusiveTz(last) } } }),
    prisma.transaction.count({ where: { userId, photo: { isNot: null }, occurredAt: { gte: startOfDayTz(first), lt: endOfDayExclusiveTz(last) } } }),
  ]);

  const income = Number(summary.income);
  const net = Number(summary.net);
  const savingsRate = income > 0 ? Math.round((net / income) * 100) : null;
  const persona =
    savingsRate === null ? 'starter' : savingsRate >= 30 ? 'master' : savingsRate >= 10 ? 'saver' : savingsRate >= 0 ? 'balanced' : 'spender';

  return {
    year,
    base: ctx.base,
    isComplete: today > last,
    summary,
    txCount: summary.incomeCount + summary.expenseCount,
    activeDays: active.size,
    longestStreak: streak,
    noSpendDays: pastDays.filter((k) => expenseOf(k) === 0).length,
    daysPassed: pastDays.length,
    avgDaily: pastDays.length ? (Number(summary.expense) / pastDays.length).toFixed(2) : '0.00',
    savingsRate,
    persona,
    months: months.map((m) => ({ month: m.key, income: m.income, expense: m.expense })),
    maxMonth: maxMonth ? { month: maxMonth.key, expense: maxMonth.expense } : null,
    minMonth: minMonth ? { month: minMonth.key, expense: minMonth.expense } : null,
    topDay: topDay && Number(topDay.expense) > 0 ? { day: topDay.key, expense: topDay.expense } : null,
    topCategories: categoryBreakdown(rows, 'EXPENSE', view).slice(0, 5),
    topIncome: categoryBreakdown(rows, 'INCOME', view).slice(0, 3),
    biggest,
    life: { steps: steps._sum.steps ?? 0, water: water._sum.count ?? 0, habits, medals, photos },
  };
}
