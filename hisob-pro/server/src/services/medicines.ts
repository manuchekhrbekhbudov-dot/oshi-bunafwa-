/**
 * Доруҳо: дар вақташ ёдраскунӣ ва ҳар 5 дақиқа такрор, то корбар «✅ Хӯрдам» пахш кунад.
 * Вақтҳо — Asia/Dushanbe.
 */
import type { Medicine, MedicineDose } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { daysBetween, shiftDay, todayKey } from '../lib/dates.js';
import { localClock, normalizeTime, toMinutes } from './routines.js';

/** Ҳар чанд дақиқа такрор */
export const REPEAT_MIN = 5;
/** То чанд вақт пурсидан (баъд — «хӯрда нашуд») */
export const GIVE_UP_MIN = 180;

/** "8:00, 20.00, 08:00" → "08:00,20:00" */
export function normalizeTimes(input: string | string[]): string | null {
  const parts = (Array.isArray(input) ? input : input.split(/[,\s;]+/)).filter(Boolean);
  const out = [...new Set(parts.map((p) => normalizeTime(p)).filter((x): x is string => !!x))].sort();
  return out.length && out.length === new Set(parts.map((p) => normalizeTime(p))).size ? out.join(',') : null;
}

/** Рӯзи чандуми курс (1 — рӯзи аввал), оё имрӯз фаъол аст ва оё тамом шуд */
export function courseInfo(m: Pick<Medicine, 'startDay' | 'courseDays' | 'active'>, today: string) {
  const dayIndex = today >= m.startDay ? daysBetween(m.startDay, today).length : 0;
  const finished = m.courseDays !== null && dayIndex > m.courseDays;
  const activeToday = m.active && dayIndex >= 1 && !finished;
  const lastDay = m.courseDays ? shiftDay(m.startDay, m.courseDays - 1) : null;
  return { dayIndex, finished, activeToday, lastDay, daysLeft: m.courseDays ? Math.max(0, m.courseDays - dayIndex) : null };
}

/** Оё ҳозир хабар фиристем? (вақт расид, ҳанӯз хӯрда нашуд, 5 дақиқа гузашт, 3 соат нагузашт) */
export function doseReminderDue(
  d: Pick<MedicineDose, 'status' | 'time' | 'lastRemindAt'>,
  now: Date,
): 'remind' | 'giveup' | null {
  if (d.status !== 'pending') return null;
  const c = localClock(now);
  const late = c.minutes - toMinutes(d.time);
  if (late < 0) return null;
  if (late > GIVE_UP_MIN) return 'giveup';
  if (!d.lastRemindAt) return 'remind';
  return now.getTime() - d.lastRemindAt.getTime() >= REPEAT_MIN * 60_000 - 20_000 ? 'remind' : null;
}

/** Вояҳои имрӯз барои доруҳои фаъол сохта мешаванд (агар набошанд) */
export async function ensureTodayDoses(userId: string | null, now = new Date()) {
  const today = todayKey(now);
  const meds = await prisma.medicine.findMany({ where: { active: true, ...(userId ? { userId } : {}) } });
  const rows: { medicineId: string; userId: string; day: string; time: string }[] = [];
  for (const m of meds) {
    if (!courseInfo(m, today).activeToday) continue;
    for (const time of m.times.split(',')) rows.push({ medicineId: m.id, userId: m.userId, day: today, time });
  }
  if (rows.length) await prisma.medicineDose.createMany({ data: rows, skipDuplicates: true });
  // Вояҳои рӯзҳои гузашта, ки посух нагирифтанд → «хӯрда нашуд»
  await prisma.medicineDose.updateMany({ where: { status: 'pending', day: { lt: today }, ...(userId ? { userId } : {}) }, data: { status: 'missed' } });
  return today;
}

/** Омори курс: рӯзи чандум, чанд фоиз ба вақт хӯрда шуд */
export async function medicineStats(m: Medicine, today = todayKey()) {
  const info = courseInfo(m, today);
  const [taken, total] = await Promise.all([
    prisma.medicineDose.count({ where: { medicineId: m.id, status: 'taken' } }),
    prisma.medicineDose.count({ where: { medicineId: m.id, OR: [{ status: { not: 'pending' } }, { day: { lt: today } }] } }),
  ]);
  return { ...info, taken, adherence: total ? Math.round((taken / total) * 100) : null };
}

/** «✅ Хӯрдам» */
export async function takeDose(userId: string, doseId: string, now = new Date()) {
  const dose = await prisma.medicineDose.findFirst({ where: { id: doseId, userId }, include: { medicine: true } });
  if (!dose) return null;
  const already = dose.status === 'taken';
  if (!already) await prisma.medicineDose.update({ where: { id: dose.id }, data: { status: 'taken', takenAt: now } });
  const today = todayKey(now);
  const left = await prisma.medicineDose.count({ where: { userId, day: today, status: 'pending' } });
  // Рӯзи курс аз санаи худи вояи дору (на аз «имрӯз»)
  const stats = await medicineStats(dose.medicine, dose.day);
  const lastDoseOfCourse =
    dose.medicine.courseDays !== null && stats.dayIndex >= dose.medicine.courseDays && dose.time === dose.medicine.times.split(',').at(-1);
  return { dose, medicine: dose.medicine, already, leftToday: left, stats, courseDone: lastDoseOfCourse };
}
