/**
 * Рӯзҳои муҳим (таваллуд, тӯй) ва саломатӣ (об, хоб) — ҳисобкунии соф (бе база).
 * Ҳамаи вақтҳо — Asia/Dushanbe.
 */
import type { Event, HealthSettings } from '@prisma/client';
import { daysBetween } from '../lib/dates.js';
import { localClock, toMinutes } from './routines.js';

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Санаи навбатии ҳодиса (ҳар сол ё як бор). 29 феврал → 28 феврал дар соли кабиса набуда. */
export function nextOccurrence(e: Pick<Event, 'date' | 'yearly'>, today: string): string | null {
  if (!e.yearly) return e.date >= today ? e.date : null;
  const [, mm, dd] = e.date.split('-');
  const forYear = (y: number) => `${y}-${mm}-${mm === '02' && dd === '29' && !isLeap(y) ? '28' : dd}`;
  const y = Number(today.slice(0, 4));
  const thisYear = forYear(y);
  return thisYear >= today ? thisYear : forYear(y + 1);
}

export function eventInfo(e: Pick<Event, 'date' | 'yearly'>, today: string) {
  const next = nextOccurrence(e, today);
  const daysUntil = next ? daysBetween(today, next).length - 1 : null;
  const startYear = Number(e.date.slice(0, 4));
  const nextYear = next ? Number(next.slice(0, 4)) : null;
  // Чандсолагӣ (таваллуд) ё чанд сол аз тӯй — агар соли аввал маълум бошад
  const years = e.yearly && nextYear && startYear > 1900 && nextYear > startYear ? nextYear - startYear : null;
  return { next, daysUntil, years };
}

/** Ёдраскунӣ аз 09:00: «N рӯз пеш» ва «имрӯз» — ҳар кадом як бор барои ҳар сана */
export function eventReminderDue(
  e: Pick<Event, 'date' | 'yearly' | 'remindDays' | 'lastBeforeKey' | 'lastDayKey'>,
  today: string,
  hour: number,
): { kind: 'before' | 'day'; occ: string; daysUntil: number } | null {
  if (hour < 9) return null;
  const { next, daysUntil } = eventInfo(e, today);
  if (!next || daysUntil === null) return null;
  if (daysUntil === 0) return e.lastDayKey === next ? null : { kind: 'day', occ: next, daysUntil };
  if (e.remindDays > 0 && daysUntil <= e.remindDays && e.lastBeforeKey !== next) return { kind: 'before', occ: next, daysUntil };
  return null;
}

/** Об: дар байни соатҳои оғоз ва охир, баробар тақсим (масалан 14 соат / 8 стакан ≈ ҳар 105 дақ.) */
export function waterInterval(h: Pick<HealthSettings, 'waterStart' | 'waterEnd' | 'waterGoal'>) {
  const span = Math.max(60, toMinutes(h.waterEnd) - toMinutes(h.waterStart));
  return Math.max(20, Math.floor(span / Math.max(1, h.waterGoal)));
}

export function waterDue(h: Pick<HealthSettings, 'waterOn' | 'waterStart' | 'waterEnd' | 'waterGoal' | 'lastWaterAt'>, count: number, now: Date) {
  if (!h.waterOn || count >= h.waterGoal) return false;
  const c = localClock(now);
  if (c.minutes < toMinutes(h.waterStart) || c.minutes > toMinutes(h.waterEnd)) return false;
  if (!h.lastWaterAt || localClock(h.lastWaterAt).day !== c.day) return true;
  return now.getTime() - h.lastWaterAt.getTime() >= waterInterval(h) * 60_000 - 20_000;
}

/** Хоб: аз соати хоб то 60 дақиқа баъд, як бор дар шаб */
export function sleepDue(h: Pick<HealthSettings, 'sleepOn' | 'sleepTime' | 'lastSleepDay'>, now: Date) {
  if (!h.sleepOn) return null;
  const c = localClock(now);
  const late = c.minutes - toMinutes(h.sleepTime);
  return late >= 0 && late <= 60 && h.lastSleepDay !== c.day ? c.day : null;
}
