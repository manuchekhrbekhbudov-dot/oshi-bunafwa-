/**
 * 🏆 Дастовардҳо (медалҳо): аз маълумоти корбар ҳисоб мешаванд ва як бор кушода мешаванд.
 */
import { prisma } from '../lib/prisma.js';
import { shiftDay, startOfDayTz, endOfDayExclusiveTz, todayKey } from '../lib/dates.js';
import { dec } from '../lib/money.js';
import { formatInTimeZone } from 'date-fns-tz';
import { TZ } from '../lib/dates.js';
import { habitsToday } from './wellbeing.js';
import { gradeFor } from './budgets.js';
import { getUserContext } from './context.js';
import { loadLedgerRows } from './ledger.js';
import { summarize } from './calc.js';

type L = { tg: string; ru: string };
export interface AchievementDef {
  code: string;
  icon: string;
  target: number;
  title: L;
  desc: L;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { code: 'first_tx', icon: '✍️', target: 1, title: { tg: 'Оғози роҳ', ru: 'Начало пути' }, desc: { tg: 'Аввалин даромад ё хароҷот сабт шуд', ru: 'Первая запись дохода или расхода' } },
  { code: 'log_7', icon: '📅', target: 7, title: { tg: 'Ҳафтаи пурра', ru: 'Целая неделя' }, desc: { tg: '7 рӯз пай дар пай ҳисоб нигоҳ доштед', ru: '7 дней подряд ведёте учёт' } },
  { code: 'log_30', icon: '🗓', target: 30, title: { tg: 'Моҳи интизом', ru: 'Месяц дисциплины' }, desc: { tg: '30 рӯз пай дар пай ҳисоб нигоҳ доштед', ru: '30 дней подряд ведёте учёт' } },
  { code: 'tx_100', icon: '📒', target: 100, title: { tg: 'Ҳисобдони моҳир', ru: 'Опытный бухгалтер' }, desc: { tg: '100 амалиёт сабт шуд', ru: 'Записано 100 операций' } },
  { code: 'no_spend_3', icon: '📭', target: 3, title: { tg: 'Сарфакор', ru: 'Экономный' }, desc: { tg: '3 рӯзи бе хароҷот', ru: '3 дня без расходов' } },
  { code: 'grade_a', icon: '💰', target: 1, title: { tg: 'Баҳои A', ru: 'Оценка A' }, desc: { tg: 'Дар як моҳ 20%+ даромад нигоҳ дошта шуд', ru: 'За месяц сохранено 20%+ дохода' } },
  { code: 'goal_done', icon: '🎯', target: 1, title: { tg: 'Орзу иҷро шуд', ru: 'Мечта сбылась' }, desc: { tg: 'Аввалин мақсади пасандоз иҷро шуд', ru: 'Первая цель накоплений достигнута' } },
  { code: 'habit_7', icon: '🔥', target: 7, title: { tg: 'Оташи ҳафта', ru: 'Огонь недели' }, desc: { tg: 'Одат 7 рӯз пай дар пай', ru: 'Привычка 7 дней подряд' } },
  { code: 'habit_30', icon: '🏆', target: 30, title: { tg: 'Қаҳрамони одат', ru: 'Чемпион привычки' }, desc: { tg: 'Одат 30 рӯз пай дар пай', ru: 'Привычка 30 дней подряд' } },
  { code: 'meds_20', icon: '💊', target: 20, title: { tg: 'Табобати бонизом', ru: 'Дисциплина лечения' }, desc: { tg: '20 бор дору ба вақт хӯрда шуд', ru: '20 раз лекарство принято вовремя' } },
  { code: 'water_7', icon: '💧', target: 7, title: { tg: 'Дарёи об', ru: 'Водный баланс' }, desc: { tg: '7 рӯз пай дар пай мақсади об', ru: '7 дней подряд норма воды' } },
  { code: 'steps_10k', icon: '🚶', target: 1, title: { tg: 'Даҳ ҳазор', ru: 'Десять тысяч' }, desc: { tg: 'Дар як рӯз 10 000 қадам', ru: '10 000 шагов за день' } },
  { code: 'food_7', icon: '🥗', target: 7, title: { tg: 'Хӯроки солим', ru: 'Здоровое питание' }, desc: { tg: '7 рӯз пай дар пай хӯроки солим (3 рӯзи зарарнок дар ҳафта — медал гирифта мешавад)', ru: '7 здоровых дней подряд (3 вредных дня за неделю — медаль снимается)' } },
  { code: 'challenge_1', icon: '🏅', target: 1, title: { tg: 'Ғолиби челленҷ', ru: 'Победитель челленджа' }, desc: { tg: 'Аввалин челленҷ иҷро шуд', ru: 'Первый челлендж выполнен' } },
  { code: 'challenge_3', icon: '👑', target: 3, title: { tg: 'Устоди челленҷ', ru: 'Мастер челленджей' }, desc: { tg: '3 челленҷ иҷро шуд', ru: 'Выполнено 3 челленджа' } },
  { code: 'workout_7', icon: '🏋️', target: 7, title: { tg: 'Варзишгар', ru: 'Спортсмен' }, desc: { tg: '7 рӯз пай дар пай машқ', ru: '7 дней тренировок подряд' } },
  { code: 'ref_1', icon: '🤝', target: 1, title: { tg: 'Дӯсти хуб', ru: 'Хороший друг' }, desc: { tg: 'Аввалин дӯстатонро даъват кардед', ru: 'Пригласили первого друга' } },
  { code: 'ref_5', icon: '🌟', target: 5, title: { tg: 'Сафир', ru: 'Амбассадор' }, desc: { tg: '5 дӯст тавассути шумо ҳамроҳ шуданд', ru: '5 друзей присоединились по вашей ссылке' } },
  { code: 'shop_20', icon: '🛒', target: 20, title: { tg: 'Харидори доно', ru: 'Умный покупатель' }, desc: { tg: '20 чиз аз рӯйхати харид харида шуд', ru: 'Куплено 20 вещей из списка' } },
];

/** Чанд рӯзи пай дар пай (то имрӯз ё дирӯз) дар маҷмӯаи санаҳо ҳаст */
export function consecutiveDays(days: Set<string>, today: string) {
  let d = days.has(today) ? today : shiftDay(today, -1);
  let n = 0;
  while (days.has(d) && n < 1000) {
    n++;
    d = shiftDay(d, -1);
  }
  return n;
}

/** Пешрафти ҳар медал (рақам) */
export async function achievementProgress(userId: string, now = new Date()) {
  const today = todayKey(now);
  const since = startOfDayTz(shiftDay(today, -120));
  const [txCount, recentTx, marks, goalsDone, takenDoses, water, settings, steps10k, bought, habits] = await Promise.all([
    prisma.transaction.count({ where: { userId, type: { in: ['INCOME', 'EXPENSE'] } } }),
    prisma.transaction.findMany({ where: { userId, type: { in: ['INCOME', 'EXPENSE'] }, occurredAt: { gte: since } }, select: { occurredAt: true } }),
    prisma.dayMark.findMany({ where: { userId, noSpend: true }, select: { day: true } }),
    prisma.goal.count({ where: { userId, achievedAt: { not: null } } }),
    prisma.medicineDose.count({ where: { userId, status: 'taken' } }),
    prisma.waterLog.findMany({ where: { userId, day: { gte: shiftDay(today, -60) } } }),
    prisma.healthSettings.findUnique({ where: { userId } }),
    prisma.stepLog.count({ where: { userId, steps: { gte: 10_000 } } }),
    prisma.shopItem.count({ where: { userId, done: true } }),
    habitsToday(userId, today),
  ]);
  const workoutDays = await prisma.workoutLog.findMany({ where: { userId, day: { gte: shiftDay(today, -60) } }, select: { day: true } });
  const referred = await prisma.user.count({ where: { referredById: userId } });
  const challengesDone = await prisma.habit.count({ where: { userId, completedAt: { not: null } } });
  const foodSafe = await prisma.foodLog.findMany({ where: { userId, verdict: 'safe', day: { gte: shiftDay(today, -60) } }, select: { day: true } });
  const logDays = new Set([...recentTx.map((t) => formatInTimeZone(t.occurredAt, TZ, 'yyyy-MM-dd')), ...marks.map((m) => m.day)]);
  const goal = settings?.waterGoal ?? 8;
  const waterDays = new Set(water.filter((w) => w.count >= goal).map((w) => w.day));
  const bestStreak = habits.reduce((m, h) => Math.max(m, h.streak), 0);

  // Баҳои A: моҳи гузашта (агар даромад бошад)
  let gradeA = 0;
  const prevMonth = shiftDay(`${today.slice(0, 7)}-01`, -1);
  const from = `${prevMonth.slice(0, 7)}-01`;
  const ctx = await getUserContext(userId);
  const rows = await loadLedgerRows(userId, startOfDayTz(from), endOfDayExclusiveTz(prevMonth));
  const s = summarize(rows, { base: ctx.base, rates: ctx.rates });
  if (dec(s.income).gt(0) && gradeFor(s.income, s.expense).grade === 'A') gradeA = 1;

  const values: Record<string, number> = {
    first_tx: txCount,
    log_7: consecutiveDays(logDays, today),
    log_30: consecutiveDays(logDays, today),
    tx_100: txCount,
    no_spend_3: marks.length,
    grade_a: gradeA,
    goal_done: goalsDone,
    habit_7: bestStreak,
    habit_30: bestStreak,
    meds_20: takenDoses,
    water_7: consecutiveDays(waterDays, today),
    steps_10k: steps10k,
    shop_20: bought,
    workout_7: consecutiveDays(new Set(workoutDays.map((w) => w.day)), today),
    ref_1: referred,
    ref_5: referred,
    challenge_1: challengesDone,
    challenge_3: challengesDone,
    food_7: consecutiveDays(new Set(foodSafe.map((f) => f.day)), today),
  };
  return values;
}

/** Медалҳои навро мекушояд; рӯйхати ҳама бо пешрафт ва навҳо */
export async function evaluateAchievements(userId: string, now = new Date()) {
  const [values, have] = await Promise.all([
    achievementProgress(userId, now),
    prisma.achievement.findMany({ where: { userId } }),
  ]);
  const got = new Map(have.map((a) => [a.code, a]));
  const fresh: AchievementDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (got.has(a.code) || (values[a.code] ?? 0) < a.target) continue;
    const r = await prisma.achievement.createMany({ data: [{ userId, code: a.code }], skipDuplicates: true });
    if (r.count) fresh.push(a);
  }
  const all = await prisma.achievement.findMany({ where: { userId } });
  const byCode = new Map(all.map((a) => [a.code, a]));
  return {
    fresh,
    list: ACHIEVEMENTS.map((a) => {
      const u = byCode.get(a.code);
      return {
        code: a.code,
        icon: a.icon,
        title: a.title,
        desc: a.desc,
        target: a.target,
        progress: Math.min(a.target, values[a.code] ?? 0),
        unlockedAt: u?.unlockedAt ?? null,
        seen: u?.seen ?? false,
      };
    }),
  };
}

/** Арзёбӣ + табрик дар Telegram барои медалҳои нав */
export async function evaluateAndNotify(userId: string, now = new Date()) {
  const r = await evaluateAchievements(userId, now);
  if (r.fresh.length) {
    const { telegramEnabled, send } = await import('./telegram/transport.js');
    if (telegramEnabled()) {
      const [link, user] = await Promise.all([
        prisma.telegramLink.findUnique({ where: { userId } }),
        prisma.user.findUnique({ where: { id: userId }, select: { language: true } }),
      ]);
      if (link) {
        const lang = user?.language === 'ru' ? 'ru' : 'tg';
        const head = lang === 'ru' ? '🏆 <b>Новая награда!</b>' : '🏆 <b>Медали нав!</b>';
        const lines = r.fresh.map((a) => `${a.icon} <b>«${a.title[lang]}»</b> — ${a.desc[lang]}`);
        await send(link.chatId, [head, '', ...lines].join('\n')).catch(() => undefined);
      }
    }
  }
  return r;
}
