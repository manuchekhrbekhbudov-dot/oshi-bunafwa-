/**
 * Одатҳои ҳаррӯза (силсила 🔥), рӯйхати харид ва ҳисоботи саломатии ҳафта.
 */
import type { Habit } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { daysBetween, shiftDay, todayKey } from '../lib/dates.js';
import { localClock, toMinutes } from './routines.js';
import { getUserContext } from './context.js';
import { matchCategory } from './telegram/insights.js';

/* ------------------------------ Одатҳо ------------------------------ */

const weekday = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = якшанбе
  return String(d === 0 ? 7 : d);
};

/** Силсила: чанд рӯзи пай дар пай (танҳо рӯзҳои интихобшуда) иҷро шуд. Имрӯз ҳанӯз накарда — аз дирӯз ҳисоб. */
export function habitStreak(doneDays: Set<string>, days: string, today: string): number {
  let streak = 0;
  let d = today;
  if (!doneDays.has(today)) d = shiftDay(today, -1);
  for (let i = 0; i < 400; i++) {
    if (days.includes(weekday(d))) {
      if (!doneDays.has(d)) break;
      streak++;
    }
    d = shiftDay(d, -1);
  }
  return streak;
}

/** Пурсидан: дар вақташ (то 2 соат баъд), як бор дар рӯз, агар ҳанӯз иҷро нашуда бошад */
export function habitReminderDue(h: Pick<Habit, 'active' | 'time' | 'days' | 'lastRemindDay'>, doneToday: boolean, now: Date) {
  if (!h.active || !h.time || doneToday) return null;
  const c = localClock(now);
  if (!h.days.includes(c.weekday) || h.lastRemindDay === c.day) return null;
  const late = c.minutes - toMinutes(h.time);
  return late >= 0 && late <= 120 ? c.day : null;
}

export async function habitsToday(userId: string, today = todayKey()) {
  const habits = await prisma.habit.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
  const from = shiftDay(today, -400);
  const [logs, steps] = await Promise.all([
    prisma.habitLog.findMany({ where: { userId, done: true, day: { gte: from } } }),
    prisma.stepLog.findUnique({ where: { userId_day: { userId, day: today } } }),
  ]);
  return habits.map((h) => {
    const done = new Set(logs.filter((l) => l.habitId === h.id).map((l) => l.day));
    const last7 = daysBetween(shiftDay(today, -6), today).map((d) => ({ day: d, done: done.has(d), scheduled: h.days.includes(weekday(d)) }));
    return { ...h, doneToday: done.has(today), streak: habitStreak(done, h.days, today), last7, stepsToday: h.stepsGoal ? steps?.steps ?? null : null };
  });
}

export async function markHabit(userId: string, habitId: string, done: boolean, day = todayKey()) {
  const h = await prisma.habit.findFirst({ where: { id: habitId, userId } });
  if (!h) return null;
  if (done) {
    await prisma.habitLog.upsert({ where: { habitId_day: { habitId, day } }, create: { habitId, userId, day, done: true }, update: { done: true } });
  } else {
    await prisma.habitLog.deleteMany({ where: { habitId, day } });
  }
  const list = await habitsToday(userId, day);
  const r = list.find((x) => x.id === habitId)!;
  // 🏆 Челленҷ иҷро шуд?
  let justCompleted = false;
  if (done && h.targetDays && !h.completedAt && r.streak >= h.targetDays) {
    justCompleted = (await prisma.habit.updateMany({ where: { id: h.id, completedAt: null }, data: { completedAt: new Date() } })).count > 0;
  }
  return { ...r, justCompleted };
}

/* ------------------------------ Рӯйхати харид ------------------------------ */

/** «нон, шир 2 л; тухм» → ["нон", "шир 2 л", "тухм"] */
export function splitItems(text: string): string[] {
  return text
    .split(/[,;\n]+/)
    .map((x) => x.trim().replace(/^[-•*]\s*/, ''))
    .filter(Boolean)
    .map((x) => x.slice(0, 80))
    .slice(0, 50);
}

export async function addShopItems(userId: string, text: string) {
  const names = splitItems(text);
  if (!names.length) return [];
  const open = await prisma.shopItem.count({ where: { userId, done: false } });
  const allowed = names.slice(0, Math.max(0, 200 - open));
  await prisma.shopItem.createMany({ data: allowed.map((name) => ({ userId, name })) });
  return allowed;
}

/** «Харидам» + нарх → хароҷот (категория аз рӯи ном) */
export async function buyShopItem(userId: string, id: string, price: string) {
  const item = await prisma.shopItem.findFirst({ where: { id, userId } });
  if (!item) return null;
  if (item.done) return { item, tx: null, already: true as const };
  const ctx = await getUserContext(userId);
  const accounts = await prisma.account.findMany({ where: { userId, archived: false }, orderBy: { createdAt: 'asc' } });
  const acc = accounts.find((a) => a.type === 'CASH' && a.currency === ctx.base) ?? accounts.find((a) => a.currency === ctx.base) ?? accounts[0];
  if (!acc) throw Object.assign(new Error('Ҳисоб нест'), { code: 'NO_ACCOUNT' });
  const cats = await prisma.category.findMany({ where: { userId, kind: 'EXPENSE' }, orderBy: { createdAt: 'asc' } });
  const cat = matchCategory(item.name, cats);
  const [tx, updated] = await prisma.$transaction(async (db) => {
    const tx = await db.transaction.create({
      data: {
        userId,
        accountId: acc.id,
        type: 'EXPENSE',
        amount: price,
        currency: acc.currency,
        categoryId: cat?.id ?? null,
        occurredAt: new Date(),
        paymentMethod: acc.type === 'CASH' ? 'CASH' : acc.type === 'BANK' ? 'BANK' : 'CARD',
        purpose: `🛒 ${item.name}`,
        note: 'Рӯйхати харид',
      },
    });
    const updated = await db.shopItem.update({ where: { id: item.id }, data: { done: true, price, txId: tx.id, boughtAt: new Date() } });
    return [tx, updated] as const;
  });
  return { item: updated, tx, already: false as const, account: acc.name };
}

/* ------------------------------ Ҳисоботи саломатӣ ------------------------------ */

export async function healthWeek(userId: string, to = todayKey()) {
  const from = shiftDay(to, -6);
  const days = daysBetween(from, to);
  const [doses, water, sleep, habits, habitLogs, settings, stepLogs] = await Promise.all([
    prisma.medicineDose.findMany({ where: { userId, day: { gte: from, lte: to } } }),
    prisma.waterLog.findMany({ where: { userId, day: { gte: from, lte: to } } }),
    prisma.sleepLog.findMany({ where: { userId, day: { gte: from, lte: to } } }),
    prisma.habit.findMany({ where: { userId, active: true } }),
    prisma.habitLog.findMany({ where: { userId, done: true, day: { gte: from, lte: to } } }),
    prisma.healthSettings.findUnique({ where: { userId } }),
    prisma.stepLog.findMany({ where: { userId, day: { gte: from, lte: to } } }),
  ]);
  const perDay = days.map((day) => {
    const ds = doses.filter((d) => d.day === day);
    const scheduledHabits = habits.filter((h) => h.days.includes(weekday(day)) && h.createdAt.toISOString().slice(0, 10) <= day);
    return {
      day,
      water: water.find((w) => w.day === day)?.count ?? 0,
      medsTaken: ds.filter((d) => d.status === 'taken').length,
      medsTotal: ds.length,
      habitsDone: habitLogs.filter((l) => l.day === day && scheduledHabits.some((h) => h.id === l.habitId)).length,
      habitsTotal: scheduledHabits.length,
      slept: sleep.some((s) => s.day === day),
      steps: stepLogs.find((s) => s.day === day)?.steps ?? null,
    };
  });
  const sum = (f: (x: (typeof perDay)[number]) => number) => perDay.reduce((a, x) => a + f(x), 0);
  const medsTotal = sum((x) => x.medsTotal);
  const habitsTotal = sum((x) => x.habitsTotal);
  return {
    from,
    to,
    waterGoal: settings?.waterGoal ?? 8,
    days: perDay,
    totals: {
      medsPct: medsTotal ? Math.round((sum((x) => x.medsTaken) / medsTotal) * 100) : null,
      medsTaken: sum((x) => x.medsTaken),
      medsTotal,
      waterAvg: Math.round((sum((x) => x.water) / 7) * 10) / 10,
      waterDays: perDay.filter((x) => x.water >= (settings?.waterGoal ?? 8)).length,
      sleepNights: perDay.filter((x) => x.slept).length,
      habitsPct: habitsTotal ? Math.round((sum((x) => x.habitsDone) / habitsTotal) * 100) : null,
      stepsAvg: stepLogs.length ? Math.round(stepLogs.reduce((a, x) => a + x.steps, 0) / stepLogs.length) : null,
    },
    hasData: medsTotal > 0 || sum((x) => x.water) > 0 || sleep.length > 0 || habits.length > 0 || stepLogs.length > 0,
  };
}
