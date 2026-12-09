/**
 * ⚖️ Вазн ва 🏋️ машқи рӯзона.
 * — Вазн: ҳар якшанбе (10:00) бот мепурсад; график, ҳадаф, BMI.
 * — Машқ: ҳар рӯз дар вақти интихобшуда бот машқи 10-дақиқаина мефиристад; «✅ Иҷро кардам» → силсила ва медал.
 */
import { prisma } from '../lib/prisma.js';
import { shiftDay, todayKey } from '../lib/dates.js';
import { consecutiveDays } from './achievements.js';
import { localClock, toMinutes } from './routines.js';
import { nextPrayer, prayerTimes } from './prayer.js';

type L = { tg: string; ru: string };
/** 14 машқи 10-дақиқаина (бе асбоб, дар хона) — ҳар рӯз навбат бо навбат */
export const WORKOUTS: { title: L; steps: L[] }[] = [
  { title: { tg: 'Тамоми бадан', ru: 'Всё тело' }, steps: [{ tg: '20 squat (нишасту хестан)', ru: '20 приседаний' }, { tg: '10 отжимание', ru: '10 отжиманий' }, { tg: '30 сония планка', ru: 'Планка 30 сек' }, { tg: '20 выпад (10+10)', ru: '20 выпадов (10+10)' }, { tg: '3 давр такрор кунед', ru: 'Повторить 3 круга' }] },
  { title: { tg: 'Шикам', ru: 'Пресс' }, steps: [{ tg: '20 скручивание', ru: '20 скручиваний' }, { tg: '30 сония планка', ru: 'Планка 30 сек' }, { tg: '20 «велосипед»', ru: '20 «велосипед»' }, { tg: '15 бардоштани по', ru: '15 подъёмов ног' }, { tg: '3 давр', ru: '3 круга' }] },
  { title: { tg: 'Пойҳо', ru: 'Ноги' }, steps: [{ tg: '25 squat', ru: '25 приседаний' }, { tg: '20 выпад', ru: '20 выпадов' }, { tg: '30 бардоштани пошна', ru: '30 подъёмов на носки' }, { tg: '40 сония «курсӣ» дар девор', ru: '40 сек «стульчик» у стены' }, { tg: '3 давр', ru: '3 круга' }] },
  { title: { tg: 'Кардио', ru: 'Кардио' }, steps: [{ tg: '40 сония ҷаҳидан (jumping jack)', ru: '40 сек прыжки (jumping jack)' }, { tg: '30 сония давидан дар ҷой', ru: '30 сек бег на месте' }, { tg: '10 burpee', ru: '10 бёрпи' }, { tg: '30 сония истироҳат', ru: '30 сек отдых' }, { tg: '4 давр', ru: '4 круга' }] },
  { title: { tg: 'Дасту китф', ru: 'Руки и плечи' }, steps: [{ tg: '12 отжимание', ru: '12 отжиманий' }, { tg: '15 отжимание аз курсӣ (трицепс)', ru: '15 обратных отжиманий от стула' }, { tg: '30 сония доира бо дастҳо', ru: '30 сек вращения руками' }, { tg: '30 сония планка', ru: 'Планка 30 сек' }, { tg: '3 давр', ru: '3 круга' }] },
  { title: { tg: 'Кашиш ва нармӣ', ru: 'Растяжка' }, steps: [{ tg: '1 дақиқа хам шудан ба пеш', ru: '1 мин наклон вперёд' }, { tg: '1 дақиқа «гурба-гов»', ru: '1 мин «кошка-корова»' }, { tg: '1 дақиқа кашиши пой (ҳар тараф)', ru: '1 мин растяжка ног (каждая)' }, { tg: '1 дақиқа кашиши китф', ru: '1 мин растяжка плеч' }, { tg: '2 дақиқа нафаси чуқур', ru: '2 мин глубокое дыхание' }] },
  { title: { tg: 'Пиёдагардӣ', ru: 'Прогулка' }, steps: [{ tg: '20–30 дақиқа зуд қадам занед', ru: '20–30 минут быстрым шагом' }, { tg: 'Зинапояро истифода баред, на лифт', ru: 'По лестнице, не на лифте' }, { tg: 'Об бинӯшед', ru: 'Попейте воды' }] },
];
const STEPS_ROTATION = [0, 1, 3, 2, 4, 5, 6, 0, 2, 3, 1, 4, 3, 6];

export function workoutFor(day: string) {
  const n = Math.floor(new Date(`${day}T12:00:00Z`).getTime() / 86_400_000);
  return WORKOUTS[STEPS_ROTATION[n % STEPS_ROTATION.length]];
}

export function workoutText(day: string, lang: 'tg' | 'ru') {
  const w = workoutFor(day);
  return [
    `🏋️ <b>${lang === 'ru' ? 'Тренировка дня' : 'Машқи рӯз'}: ${w.title[lang]}</b> (~10 ${lang === 'ru' ? 'мин' : 'дақ'})`,
    '',
    ...w.steps.map((s, i) => `${i + 1}. ${s[lang]}`),
    '',
    lang === 'ru' ? '💧 Не забудьте воду. После — нажмите «✅ Сделал».' : '💧 Обро фаромӯш накунед. Баъд «✅ Иҷро кардам»-ро пахш кунед.',
  ].join('\n');
}

export function bmi(kg: number, heightCm: number | null) {
  if (!heightCm || heightCm < 100) return null;
  const m = heightCm / 100;
  return Math.round((kg / (m * m)) * 10) / 10;
}

export async function bodyState(userId: string, today = todayKey()) {
  const [h, weights, workouts] = await Promise.all([
    prisma.healthSettings.findUnique({ where: { userId } }),
    prisma.weightLog.findMany({ where: { userId, day: { gte: shiftDay(today, -180) } }, orderBy: { day: 'asc' } }),
    prisma.workoutLog.findMany({ where: { userId, day: { gte: shiftDay(today, -120) } }, select: { day: true } }),
  ]);
  const last = weights.at(-1);
  const first = weights.find((w) => w.day >= shiftDay(today, -30)) ?? weights[0];
  const wDays = new Set(workouts.map((w) => w.day));
  const kg = last ? Number(last.kg) : null;
  return {
    weights: weights.map((w) => ({ day: w.day, kg: Number(w.kg) })),
    current: kg,
    change30: last && first ? Math.round((Number(last.kg) - Number(first.kg)) * 10) / 10 : null,
    goal: h?.weightGoal ? Number(h.weightGoal) : null,
    heightCm: h?.heightCm ?? null,
    bmi: kg ? bmi(kg, h?.heightCm ?? null) : null,
    weightAskOn: h?.weightAskOn ?? false,
    workoutOn: h?.workoutOn ?? false,
    workoutTime: h?.workoutTime ?? '07:30',
    workout: { title: workoutFor(today).title, steps: workoutFor(today).steps },
    workoutDoneToday: wDays.has(today),
    workoutStreak: consecutiveDays(wDays, today),
    workoutTotal: wDays.size,
    prayerOn: h?.prayerOn ?? false,
    prayer: { times: prayerTimes(today), next: nextPrayer(new Date()) },
  };
}

export async function logWeight(userId: string, kg: number, day = todayKey()) {
  const v = Math.round(kg * 10) / 10;
  await prisma.weightLog.upsert({ where: { userId_day: { userId, day } }, create: { userId, day, kg: v }, update: { kg: v } });
  await prisma.healthSettings.updateMany({ where: { userId }, data: { weightAwaitDay: null } });
  return bodyState(userId, day);
}

export async function markWorkout(userId: string, day = todayKey()) {
  await prisma.workoutLog.upsert({ where: { userId_day: { userId, day } }, create: { userId, day }, update: {} });
  return bodyState(userId, day);
}

/** «72,5» / «72.5 кг» → 72.5 (30–300) */
export function parseKg(text: string): number | null {
  const m = text.trim().replace(',', '.').match(/^(\d{2,3}(?:\.\d)?)\s*(кг|kg)?$/i);
  if (!m) return null;
  const v = Number(m[1]);
  return v >= 30 && v <= 300 ? v : null;
}

/** Якшанбе 10:00–11:00, як бор */
export function weightAskDue(h: { weightAskOn: boolean; lastWeightAskDay: string | null }, now: Date) {
  if (!h.weightAskOn) return null;
  const c = localClock(now);
  if (c.weekday !== '7') return null;
  const late = c.minutes - toMinutes('10:00');
  return late >= 0 && late <= 60 && h.lastWeightAskDay !== c.day ? c.day : null;
}

export function workoutDue(h: { workoutOn: boolean; workoutTime: string; lastWorkoutDay: string | null }, now: Date) {
  if (!h.workoutOn) return null;
  const c = localClock(now);
  const late = c.minutes - toMinutes(h.workoutTime);
  return late >= 0 && late <= 60 && h.lastWorkoutDay !== c.day ? c.day : null;
}
