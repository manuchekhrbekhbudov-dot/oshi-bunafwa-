/**
 * 🍽 Рӯзномаи хӯрок: шом бот мепурсад «Имрӯз соати чанд чӣ хӯрдед?» →
 * AI тамоми рӯзро баҳо медиҳад → хол (+/−) ва медали «Хӯроки солим».
 * Хӯрдани зарарнок бисёр → холҳо кам ва медал гирифта мешавад.
 */
import { prisma } from '../lib/prisma.js';
import { shiftDay, startOfDayTz, endOfDayExclusiveTz, todayKey, TZ } from '../lib/dates.js';
import { formatInTimeZone } from 'date-fns-tz';
import { checkFood, type FoodCheck, type Verdict } from './foodCheck.js';
import { consecutiveDays } from './achievements.js';
import { localClock, toMinutes } from './routines.js';

export const FOOD_POINTS: Record<Verdict, number> = { safe: 10, caution: -5, danger: -20, info: 0 };
export const FOOD_MEDAL = 'food_7';
/** Чанд рӯзи «хатарнок» дар 7 рӯз → медал гирифта мешавад */
export const BAD_DAYS_LIMIT = 3;

/** Хароҷоти имрӯза (барои ёдовар: «нон, кола…») */
export async function todayPurchases(userId: string, day: string) {
  const tx = await prisma.transaction.findMany({
    where: { userId, type: 'EXPENSE', occurredAt: { gte: startOfDayTz(day), lt: endOfDayExclusiveTz(day) } },
    select: { occurredAt: true, note: true, category: { select: { name: true } } },
    orderBy: { occurredAt: 'asc' },
    take: 30,
  });
  return tx.map((t) => ({
    time: formatInTimeZone(t.occurredAt, TZ, 'HH:mm'),
    what: [t.category?.name, t.note && t.note !== 'Telegram' ? t.note : null].filter(Boolean).join(' — ').slice(0, 80),
  }));
}

export async function foodStats(userId: string, today = todayKey()) {
  const [sum, logs, medal] = await Promise.all([
    prisma.foodLog.aggregate({ where: { userId }, _sum: { points: true } }),
    prisma.foodLog.findMany({ where: { userId, day: { gte: shiftDay(today, -13) } }, orderBy: { day: 'desc' } }),
    prisma.achievement.findFirst({ where: { userId, code: FOOD_MEDAL } }),
  ]);
  const safeDays = new Set(logs.filter((l) => l.verdict === 'safe').map((l) => l.day));
  const badWeek = logs.filter((l) => l.verdict === 'danger' && l.day > shiftDay(today, -7)).length;
  return {
    total: sum._sum.points ?? 0,
    streak: consecutiveDays(safeDays, today),
    badWeek,
    hasMedal: !!medal,
    days: logs.map((l) => ({ day: l.day, verdict: l.verdict as Verdict, points: l.points, text: l.text, result: l.result as unknown as FoodCheck })),
  };
}

/** Рӯзномаи рӯзро баҳо медиҳад ва сабт мекунад (такрор — иваз мекунад) */
export async function evaluateDiary(userId: string, text: string, lang: 'tg' | 'ru', day = todayKey()) {
  const buys = await todayPurchases(userId, day);
  const prompt = [
    lang === 'ru' ? 'Мой дневник питания за сегодня:' : 'Рӯзномаи хӯроки ман барои имрӯз:',
    text.trim(),
    buys.length ? (lang === 'ru' ? '\nПокупки сегодня (из расходов):' : '\nХаридҳои имрӯз (аз хароҷот):') : '',
    ...buys.map((b) => `${b.time} ${b.what}`),
  ]
    .filter(Boolean)
    .join('\n');
  const r = await checkFood({ text: prompt, lang, mode: 'diary' });
  const points = FOOD_POINTS[r.verdict];
  await prisma.foodLog.upsert({
    where: { userId_day: { userId, day } },
    create: { userId, day, text: text.slice(0, 2000), verdict: r.verdict, points, result: r as unknown as object },
    update: { text: text.slice(0, 2000), verdict: r.verdict, points, result: r as unknown as object },
  });
  await prisma.healthSettings.updateMany({ where: { userId, foodAwaitDay: { not: null } }, data: { foodAwaitDay: null } });

  // 🏅 / 😢 медал
  let lostMedal = false;
  let newMedal = false;
  const stats0 = await foodStats(userId, day);
  if (stats0.badWeek >= BAD_DAYS_LIMIT && stats0.hasMedal) {
    lostMedal = (await prisma.achievement.deleteMany({ where: { userId, code: FOOD_MEDAL } })).count > 0;
  } else if (!stats0.hasMedal && stats0.streak >= 7) {
    newMedal = (await prisma.achievement.createMany({ data: [{ userId, code: FOOD_MEDAL }], skipDuplicates: true })).count > 0;
  }
  const stats = lostMedal || newMedal ? await foodStats(userId, day) : stats0;
  return { result: r, points, lostMedal, newMedal, stats };
}

/** Шом: вақти пурсидан? (аз foodTime то +60 дақ, як бор дар рӯз) */
export function foodAskDue(h: { foodOn: boolean; foodTime: string; lastFoodAskDay: string | null }, now: Date) {
  if (!h.foodOn) return null;
  const c = localClock(now);
  const late = c.minutes - toMinutes(h.foodTime);
  return late >= 0 && late <= 60 && h.lastFoodAskDay !== c.day ? c.day : null;
}

const VERDICT_ICON: Record<Verdict, string> = { safe: '✅', caution: '⚠️', danger: '⛔', info: '💡' };

/** Матни натиҷа барои Telegram (бо хол ва медал) */
export function diaryFooter(d: Awaited<ReturnType<typeof evaluateDiary>>, lang: 'tg' | 'ru') {
  const ru = lang === 'ru';
  const sign = d.points > 0 ? `+${d.points}` : String(d.points);
  const lines = [
    '',
    `${VERDICT_ICON[d.result.verdict]} ${ru ? 'Очки за день' : 'Холи рӯз'}: <b>${sign}</b> · ⭐ ${ru ? 'всего' : 'ҳамагӣ'}: <b>${d.stats.total}</b>`,
  ];
  if (d.result.verdict === 'safe') lines.push(ru ? `🔥 Здоровых дней подряд: ${d.stats.streak}/7` : `🔥 Рӯзҳои солим пай дар пай: ${d.stats.streak}/7`);
  if (d.result.verdict === 'danger')
    lines.push(
      ru
        ? `⛔ Вредных дней за неделю: ${d.stats.badWeek}/${BAD_DAYS_LIMIT} — на ${BAD_DAYS_LIMIT}-й медаль «Здоровое питание» снимается.`
        : `⛔ Рӯзҳои зарарнок дар ҳафта: ${d.stats.badWeek}/${BAD_DAYS_LIMIT} — дар ${BAD_DAYS_LIMIT}-юм медали «Хӯроки солим» гирифта мешавад.`,
    );
  if (d.lostMedal) lines.push('', ru ? '😢 <b>Медаль «Здоровое питание» снята.</b> 7 здоровых дней подряд — и она вернётся!' : '😢 <b>Медали «Хӯроки солим» гирифта шуд.</b> 7 рӯз солим хӯред — бармегардад!');
  if (d.newMedal) lines.push('', ru ? '🏅 <b>Новая медаль «Здоровое питание»!</b> 7 здоровых дней подряд.' : '🏅 <b>Медали нав: «Хӯроки солим»!</b> 7 рӯз пай дар пай солим хӯрдед.');
  return lines.join('\n');
}
