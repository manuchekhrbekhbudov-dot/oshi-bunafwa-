/**
 * Telegram-бот: қабули паёмҳо (webhook), пайвастшавӣ, саволҳои аввал,
 * ҳисоботи ҳаррӯза (21:00) ва огоҳии фаврии хароҷоти зиёд.
 */
import { transcribe, voiceEnabled, voiceToEntry } from './voice.js';
import { readReceipt, receiptEnabled, receiptTotal, type ReceiptData } from '../receipt.js';
import { checkFood, foodEnabled, foodToTelegram } from '../foodCheck.js';
import { askMoney, moneyChatEnabled } from '../aiChat.js';
import { familyBoard } from '../familyBoard.js';
import { proRequiredMessage } from '../billing.js';
import { addReading, carWarnings, giftHint, parseTodo, vehicles } from '../extras.js';
import { localClock } from '../routines.js';
import { allowanceDue, kidTx, kidsList, parseKidCommand } from '../kids.js';
import { PRAYER_NAMES, prayerDue, prayerText } from '../prayer.js';
import { logWeight, markWorkout, parseKg, weightAskDue, workoutDue, workoutText } from '../body.js';
import { evaluateDiary, diaryFooter, foodAskDue, todayPurchases } from '../foodDiary.js';
import crypto from 'node:crypto';
import { config } from '../../config.js';
import { prisma } from '../../lib/prisma.js';
import { dec, money } from '../../lib/money.js';
import type { Prisma } from '@prisma/client';
import {
  dayKey,
  daysBetween,
  endOfDayExclusiveTz,
  previousRange,
  shiftDay,
  shiftMonth,
  startOfDayTz,
  todayKey,
  TZ,
  weekStart,
} from '../../lib/dates.js';
import { formatInTimeZone } from 'date-fns-tz';
import { getUserContext } from '../context.js';
import { loadLedgerRows } from '../ledger.js';
import { categoryBreakdown, categoryChanges, debtState, summarize, summarizeDebts, totalBalance } from '../calc.js';
import { buildBackup } from '../backup.js';
import { accountBalances } from '../ledger.js';
import { detectImageMime, MAX_PHOTO_BYTES, purchasePhotos, savePhoto } from '../photos.js';
import { attachPendingToChat, completeRegistrationFromContact, confirmQuickLogin, startQuickAuth } from '../registration.js';
import { initialMarks, normalizeTime, routineDue } from '../routines.js';
import { issueResetCode, RESET_CODE_TTL_MIN } from '../passwordReset.js';
import { goalStats, recurringReminderDue } from '../plans.js';
import { contributeToGoal, payRecurring, skipRecurring } from '../planActions.js';
import { budgetStatus, monthAdvice } from '../budgets.js';
import { spendPlan } from '../spendPlan.js';
import { courseInfo, doseReminderDue, ensureTodayDoses, takeDose } from '../medicines.js';
import { eventInfo, eventReminderDue, sleepDue, waterDue } from '../lifeEvents.js';
import { addShopItems, buyShopItem, habitReminderDue, habitsToday, healthWeek, markHabit } from '../wellbeing.js';
import { normalizePhone } from '../registration.js';
import {
  alertMessage,
  comparisonBlock,
  dailyMessage,
  dayLabel,
  monthlyReportMessage,
  reminderMessage,
  debtorText,
  debtorButtons,
  weeklyMessage,
  type PeriodCompare,
  type ReminderItem,
  effectiveDailyLimit,
  esc,
  fmt,
  INCOME_SOURCES,
  isOverLimit,
  matchCategory,
  parseQuickEntry,
  parseLetterEntry,
  monthMessage,
  parseUserAmount,
  T,
  adviceBlock,
  monthName,
  type IncomeSource,
  type Lang,
} from './insights.js';

/* ------------------------------ Telegram API ------------------------------ */

import {
  botUsername,
  markBotBlocked,
  runBulk,
  send,
  sendAlbum,
  sendDocument,
  setTelegramSender,
  setTelegramTransport,
  telegramEnabled,
  telegramToken,
  tgCall,
  tgDownloadFile,
  webhookSecret,
  type TgSender,
} from './transport.js';

// Барои мувофиқат бо роутҳо ва тестҳои мавҷуда
export { botUsername, send, setTelegramSender, setTelegramTransport, telegramEnabled, telegramToken, webhookSecret };
export type { TgSender };

/** Ҳангоми оғози сервер: webhook-ро ба суроғаи сайт насб мекунад */
export async function setupWebhook(publicUrl: string) {
  if (!telegramEnabled() || !/^https:\/\//.test(publicUrl)) return false;
  await tgCall('setWebhook', {
    url: `${publicUrl.replace(/\/$/, '')}/api/telegram/webhook`,
    secret_token: webhookSecret(),
    allowed_updates: ['message', 'callback_query', 'my_chat_member'],
    drop_pending_updates: false,
  });
  await tgCall('setMyCommands', {
    commands: [
      { command: 'app', description: '📊 Кушодани Ganj / Открыть' },
      { command: 'today', description: 'Ҳисоботи имрӯз / Отчёт за сегодня' },
      { command: 'month', description: 'Ҳисоботи моҳ / Отчёт за месяц' },
      { command: 'balance', description: 'Баланс' },
      { command: 'photos', description: 'Суратҳои харид / Фото покупок' },
      { command: 'debts', description: 'Қарзҳо / Долги' },
      { command: 'limit', description: 'Меъёри рӯзона / Дневная норма' },
      { command: 'daily', description: 'Ҳисоботи 21:00 / Отчёт в 21:00' },
      { command: 'routine', description: 'Ҷадвали рӯз / Распорядок дня' },
      { command: 'code', description: 'Коди пароли нав / Код для пароля' },
      { command: 'goal', description: 'Мақсадҳои пасандоз / Цели накоплений' },
      { command: 'pul', description: 'Имрӯз чанд сарф кунам? / Сколько можно потратить' },
      { command: 'sol', description: 'Сол дар як нигоҳ / Итоги года' },
      { command: 'khurok', description: '🥗 Хӯрок зарар дорад? / Вредно ли?' },
      { command: 'ai', description: '🤖 Савол дар бораи пул / Вопрос о деньгах' },
      { command: 'kor', description: '✅ Корҳо / Дела' },
      { command: 'qurb', description: '💱 Қурби асъор / Курс валют' },
      { command: 'namoz', description: '🕌 Вақтҳои намоз / Время намаза' },
      { command: 'oila', description: '🏁 Мусобиқаи оила / Семейное соревнование' },
      { command: 'kudak', description: '👶 Пули ҷайбии кӯдакон / Карманные деньги' },
      { command: 'vazn', description: '⚖️ Вазн / Вес' },
      { command: 'khurdam', description: '🍽 Имрӯз чӣ хӯрдам / Что я ел сегодня' },
      { command: 'budget', description: 'Буҷет / Бюджет' },
      { command: 'dori', description: 'Доруҳои имрӯз / Лекарства' },
      { command: 'ruzho', description: 'Таваллуд ва тӯйҳо / Важные даты' },
      { command: 'ob', description: 'Об +1 стакан / Вода' },
      { command: 'odat', description: 'Одатҳо / Привычки' },
      { command: 'medal', description: 'Медалҳо / Награды' },
      { command: 'qadam', description: 'Қадамҳо: /qadam 7532 / Шаги' },
      { command: 'list', description: 'Рӯйхати харид / Покупки' },
      { command: 'advice', description: 'Маслиҳати моҳ / Совет' },
      { command: 'savol', description: '💬 Савол ба Ganj / Вопрос в поддержку' },
      { command: 'help', description: 'Кӯмак / Помощь' },
    ],
  }).catch(() => undefined);
  // Тугмаи «📊 Ganj» дар назди майдони навиштан → сайт дар дохили Telegram (бе парол)
  await tgCall('setChatMenuButton', {
    menu_button: { type: 'web_app', text: 'Ganj', web_app: { url: `${publicUrl.replace(/\/$/, '')}/today` } },
  }).catch(() => undefined);
  return true;
}

/* ------------------------------ Пайвастшавӣ ------------------------------ */

const hash = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** Коди яккаратаи 15-дақиқаӣ барои t.me/bot?start=CODE */
export async function createLinkCode(userId: string) {
  const code = crypto.randomBytes(18).toString('base64url');
  await prisma.telegramLinkCode.deleteMany({ where: { userId } });
  await prisma.telegramLinkCode.create({
    data: { userId, codeHash: hash(code), expiresAt: new Date(Date.now() + 15 * 60_000) },
  });
  return code;
}

async function consumeLinkCode(code: string) {
  const rec = await prisma.telegramLinkCode.findUnique({ where: { codeHash: hash(code) } });
  if (!rec) return null;
  await prisma.telegramLinkCode.delete({ where: { id: rec.id } });
  if (rec.expiresAt < new Date()) return null;
  return rec.userId;
}

/* ------------------------------ Маълумоти рӯз ------------------------------ */

function daysInMonth(day: string) {
  const [y, m] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Ҳамаи рақамҳо барои ҳисобот ва огоҳӣ (дар асъори асосӣ) */
export async function computeDay(userId: string, day: string) {
  const ctx = await getUserContext(userId);
  const view = { base: ctx.base, rates: ctx.rates };
  const monthStart = `${day.slice(0, 7)}-01`;
  const from30 = shiftDay(day, -30);
  const earliest = monthStart < from30 ? monthStart : from30;
  const rows = await loadLedgerRows(userId, startOfDayTz(earliest), endOfDayExclusiveTz(day));
  const dayStart = startOfDayTz(day).getTime();
  const within = (a: string, b: string) => {
    const s = startOfDayTz(a).getTime();
    const e = endOfDayExclusiveTz(b).getTime();
    return rows.filter((r) => r.occurredAt.getTime() >= s && r.occurredAt.getTime() < e);
  };
  const todayRows = rows.filter((r) => r.occurredAt.getTime() >= dayStart);
  const prev30 = summarize(within(from30, shiftDay(day, -1)), view);
  const avgDaily30 = money(dec(prev30.expense).div(30));
  const link = await prisma.telegramLink.findUnique({ where: { userId } });
  // Агар рӯзи маош муайян бошад (ва меъёри дастӣ набошад) — меъёр «то маош»
  const plan = link?.dailyLimit && dec(link.dailyLimit).gt(0) ? null : await spendPlan(userId);
  const limit: ReturnType<typeof effectiveDailyLimit> = plan?.enabled ? { value: plan.daily, basis: 'payday' } : effectiveDailyLimit({
    dailyLimit: link?.dailyLimit,
    monthlyIncome: link?.monthlyIncome,
    avgDaily30: prev30.expenseCount >= 5 ? avgDaily30 : null, // миёна танҳо бо маълумоти кофӣ
    daysInMonth: daysInMonth(day),
  });
  return {
    day,
    base: ctx.base,
    summary: summarize(todayRows, view),
    operations: todayRows.length,
    expenseByCategory: categoryBreakdown(todayRows, 'EXPENSE', view),
    avgDaily30,
    limit,
    month: summarize(within(monthStart, day), view),
    monthExpenseByCategory: categoryBreakdown(within(monthStart, day), 'EXPENSE', view),
  };
}

async function userLang(userId: string): Promise<Lang> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { language: true } });
  return (u?.language as Lang) ?? 'tg';
}

/* ------------------------------ Огоҳӣ ------------------------------ */

/**
 * Пас аз ҳар хароҷот даъват мешавад. Агар хароҷоти имрӯз аз меъёр гузарад —
 * як бор дар рӯз огоҳӣ мефиристад. Хатогиҳо ҳеҷ гоҳ ба корбар таъсир намерасонанд.
 */
/** Буҷети категорияҳо: 80% ва 100% — ҳар кадом як бор дар моҳ */
export async function checkBudgetAlerts(userId: string, now = new Date()) {
  if (!telegramEnabled()) return 0;
  const link = await prisma.telegramLink.findUnique({ where: { userId } });
  if (!link) return 0;
  if (!(await prisma.budget.count({ where: { userId } }))) return 0;
  const st = await budgetStatus(userId, now);
  const lang = await userLang(userId);
  const t = T[lang];
  let sent = 0;
  for (const b of st.budgets) {
    const level = b.pct >= 100 ? 'alert100Key' : b.pct >= 80 ? 'alert80Key' : null;
    if (!level) continue;
    const claimed = await prisma.budget.updateMany({
      where: { id: b.id, OR: [{ [level]: null }, { [level]: { not: st.month } }] },
      // 100% → огоҳии 80% ҳам дигар лозим нест
      data: level === 'alert100Key' ? { alert100Key: st.month, alert80Key: st.month } : { alert80Key: st.month },
    });
    if (claimed.count !== 1) continue;
    const f = (v: string) => fmt(v, st.base);
    await send(
      link.chatId,
      level === 'alert100Key'
        ? t.budgetOver(b.name, f(b.spent), f(b.amount), b.pct)
        : t.budgetWarn(b.name, f(b.spent), f(b.amount), b.pct, f(b.remaining), b.perDayLeft ? f(b.perDayLeft) : null),
    );
    sent++;
  }
  return sent;
}

export async function checkSpendingAlert(userId: string, now = new Date()) {
  if (!telegramEnabled()) return false;
  await checkBudgetAlerts(userId, now).catch((e) => console.error('[telegram] budget alert', e));
  const link = await prisma.telegramLink.findUnique({ where: { userId } });
  if (!link || link.step !== 'done') return false;
  const day = todayKey(now);
  if (link.lastAlertDay === day) return false;
  const d = await computeDay(userId, day);
  if (!isOverLimit(d.summary.expense, d.limit)) return false;
  // Идемпотент: танҳо як дархост "соҳиб"-и огоҳии имрӯз мешавад
  const claimed = await prisma.telegramLink.updateMany({
    where: { id: link.id, OR: [{ lastAlertDay: null }, { lastAlertDay: { not: day } }] },
    data: { lastAlertDay: day },
  });
  if (claimed.count !== 1) return false;
  const lang = await userLang(userId);
  await send(link.chatId, alertMessage(d.summary.expense, d.limit!, d.avgDaily30, d.expenseByCategory, d.base, lang));
  return true;
}

/* ------------------------------ Ҳисоботи 21:00 ------------------------------ */

export const DAILY_HOUR = 21;

/**
 * Ба ҳамаи корбарони пайвастшуда ҳисоботи рӯзро мефиристад (агар соат ≥ 21:00 бошад
 * ва имрӯз ҳанӯз нафиристода бошад). Бехатар аст, ки бисёр маротиба даъват шавад.
 */
export async function sendDailySummaries(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  const hour = Number(formatInTimeZone(now, TZ, 'H'));
  if (hour < DAILY_HOUR) return { sent: 0, waiting: true };
  const day = todayKey(now);
  const links = pagedLinks({ notifyDaily: true, step: 'done', OR: [{ lastDailyDay: null }, { lastDailyDay: { not: day } }] });
  let sent = 0;
  for await (const link of links) {
    const claimed = await prisma.telegramLink.updateMany({
      where: { id: link.id, OR: [{ lastDailyDay: null }, { lastDailyDay: { not: day } }] },
      data: { lastDailyDay: day },
    });
    if (claimed.count !== 1) continue;
    const lang = await userLang(link.userId);
    try {
      const d = await computeDay(link.userId, day);
      const mark = await prisma.dayMark.findUnique({ where: { userId_day: { userId: link.userId, day } } });
      const noSpend = mark?.noSpend && d.summary.expenseCount === 0;
      const sp = await spendPlan(link.userId).catch(() => null);
      const fc = sp?.enabled && sp.forecast.runoutDay ? `\n\n${forecastLine(sp, lang)}` : '';
      await send(link.chatId, dailyMessage(d, lang) + (noSpend ? `\n\n${T[lang].noSpendLine}` : '') + fc);
      sent++;
    } catch (e) {
      // Агар фиристода нашуд — бори дигар кӯшиш карда шавад
      await prisma.telegramLink.update({ where: { id: link.id }, data: { lastDailyDay: link.lastDailyDay } });
      console.error('[telegram] daily failed', e);
      continue;
    }
    // Суратҳои харидҳои рӯз — албом (хатогӣ ҳисоботро такрор намекунад)
    await sendDayPhotos(link.chatId, link.userId, day, lang).catch((e) => console.error('[telegram] album failed', e));
  }
  return { sent };
}

/* ------------------- Ёдраскунӣ, ҳафта, моҳ, нусхаи эҳтиётӣ ------------------- */

export const MORNING_HOUR = 9;
const localHour = (now: Date) => Number(formatInTimeZone(now, TZ, 'H'));

type ScheduleField = 'lastReminderDay' | 'lastWeeklyKey' | 'lastMonthlyKey' | 'lastBackupDay';

/** Идемпотент: танҳо як даъват "соҳиб"-и кори имрӯза мешавад */
async function claim(linkId: string, field: ScheduleField, key: string) {
  const r = await prisma.telegramLink.updateMany({
    where: { id: linkId, OR: [{ [field]: null }, { [field]: { not: key } }] } as Prisma.TelegramLinkWhereInput,
    data: { [field]: key },
  });
  return r.count === 1;
}

/** Агар фиристодан нашуд — бори дигар кӯшиш карда шавад */
async function release(linkId: string, field: ScheduleField, prev: string | null) {
  await prisma.telegramLink.update({ where: { id: linkId }, data: { [field]: prev } });
}

/** Ҳамаи пайвастҳо қисм-қисм (500-тоӣ) — бо садҳо ҳазор корбар ҳам хотира пур намешавад */
const LINK_PAGE = 500;
async function* pagedLinks(where: Prisma.TelegramLinkWhereInput) {
  let last = '';
  for (;;) {
    const page = await prisma.telegramLink.findMany({ where: { AND: [where, { id: { gt: last } }] }, orderBy: { id: 'asc' }, take: LINK_PAGE });
    for (const l of page) yield l;
    if (page.length < LINK_PAGE) return;
    last = page[page.length - 1].id;
  }
}

function dueLinks(field: ScheduleField, key: string, onlyNotify = false) {
  return pagedLinks({
    step: 'done',
    ...(onlyNotify ? { notifyDaily: true } : {}),
    OR: [{ [field]: null }, { [field]: { not: key } }],
  } as Prisma.TelegramLinkWhereInput);
}

async function periodData(userId: string, from: string, to: string) {
  const ctx = await getUserContext(userId);
  const view = { base: ctx.base, rates: ctx.rates };
  const rows = await loadLedgerRows(userId, startOfDayTz(from), endOfDayExclusiveTz(to));
  return { summary: summarize(rows, view), cats: categoryBreakdown(rows, 'EXPENSE', view) };
}

/** Давра ва давраи қаблӣ (ҳамон рӯзҳои моҳи гузашта ё ҳамон шумораи рӯзҳо) */
export async function comparePeriods(userId: string, from: string, to: string): Promise<PeriodCompare> {
  const p = previousRange(from, to);
  const [cur, prev] = await Promise.all([periodData(userId, from, to), periodData(userId, p.from, p.to)]);
  return { cur, prev, changes: categoryChanges(cur.cats, prev.cats) };
}

/** Ёдраскунии қарзҳо (09:00): пагоҳ, имрӯз, муҳлатгузашта (рӯзи 1, баъд ҳар 7 рӯз) */
export async function sendDebtReminders(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  if (localHour(now) < MORNING_HOUR) return { sent: 0, waiting: true };
  const today = todayKey(now);
  const tomorrow = shiftDay(today, 1);
  let sent = 0;
  for await (const link of dueLinks('lastReminderDay', today)) {
    const debts = await prisma.debt.findMany({ where: { userId: link.userId, dueDate: { not: null } }, include: { payments: true } });
    const items: ReminderItem[] = [];
    const nudges: { name: string; amount: string; phone: string | null; due: string }[] = [];
    for (const d of debts) {
      const st = debtState(d, d.payments, now);
      if (st.status === 'PAID') continue;
      const due = dayKey(d.dueDate!);
      const base = { direction: d.direction, name: d.counterparty, amount: fmt(st.remaining, d.currency) };
      const before = items.length;
      if (due === tomorrow) items.push({ ...base, kind: 'tomorrow' });
      else if (due === today) items.push({ ...base, kind: 'today' });
      else if (due < today) {
        const days = daysBetween(due, today).length - 1;
        if (days === 1 || (days - 1) % 7 === 0) items.push({ ...base, kind: 'overdue', days });
      }
      if (items.length > before && d.direction === 'LENT' && due <= today) nudges.push({ name: d.counterparty, amount: base.amount, phone: d.phone, due: dayLabel(due, 'tg') });
    }
    if (!(await claim(link.id, 'lastReminderDay', today))) continue;
    if (!items.length) continue;
    try {
      const lang = await userLang(link.userId);
      await send(link.chatId, reminderMessage(items, lang));
      sent++;
      // 📩 Паёми тайёр барои қарздор — бо як ламс ба WhatsApp ё Telegram-и ӯ
      for (const n of nudges.slice(0, 5)) {
        const txt = debtorText(n.name, n.amount, lang);
        await send(link.chatId, `${lang === 'ru' ? '📩 Напомнить' : '📩 Ба'} <b>${esc(n.name)}</b>${lang === 'ru' ? ':' : ' ёдрас кунед:'}\n\n<i>${esc(txt)}</i>`, { reply_markup: debtorButtons(txt, n.phone, lang) }).catch((e) => console.error('[telegram] nudge', e));
      }
    } catch (e) {
      await release(link.id, 'lastReminderDay', link.lastReminderDay);
      console.error('[telegram] reminders failed', e);
    }
  }
  return { sent };
}

/** Ҳисоботи ҳафта: якшанбе баъд аз 21:00 (ё душанбе, агар сервер дер бедор шуда бошад) */
export async function sendWeeklyReports(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  const today = todayKey(now);
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay(); // 0 = якшанбе
  let from: string;
  if (dow === 0 && localHour(now) >= DAILY_HOUR) from = weekStart(today);
  else if (dow === 1) from = weekStart(shiftDay(today, -1));
  else return { sent: 0, waiting: true };
  const to = shiftDay(from, 6);
  let sent = 0;
  for await (const link of dueLinks('lastWeeklyKey', from, true)) {
    if (!(await claim(link.id, 'lastWeeklyKey', from))) continue;
    try {
      const d = await comparePeriods(link.userId, from, to);
      await send(link.chatId, weeklyMessage(from, to, d, await userLang(link.userId)));
      sent++;
    } catch (e) {
      await release(link.id, 'lastWeeklyKey', link.lastWeeklyKey);
      console.error('[telegram] weekly failed', e);
    }
  }
  return { sent };
}

/** Ҷамъбасти моҳи гузашта бо муқоиса: рӯзҳои 1–3-юми моҳ, баъд аз 09:00 */
export async function sendMonthlyReports(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  const today = todayKey(now);
  if (Number(today.slice(8, 10)) > 3 || localHour(now) < MORNING_HOUR) return { sent: 0, waiting: true };
  const month = shiftMonth(today.slice(0, 7), -1);
  const from = `${month}-01`;
  const to = shiftDay(`${today.slice(0, 7)}-01`, -1);
  let sent = 0;
  for await (const link of dueLinks('lastMonthlyKey', month, true)) {
    if (!(await claim(link.id, 'lastMonthlyKey', month))) continue;
    try {
      const d = await comparePeriods(link.userId, from, to);
      const lang = await userLang(link.userId);
      const advice = await monthAdvice(link.userId, month, now);
      await send(link.chatId, [monthlyReportMessage(month, d, lang), '', ...adviceBlock(advice, advice.base, lang)].join('\n'));
      sent++;
      // 📄 Ҳисоботи зебои PDF бо график
      try {
        const { periodReport } = await import('../reports.js');
        const { exportReport } = await import('../export.js');
        const r = await periodReport(link.userId, from, to, { granularity: 'day' });
        const pdf = await exportReport(
          { title: lang === 'ru' ? `Месяц ${month}` : `Моҳи ${month}`, label: month, summary: r.summary, operationsCount: r.pnlCount, series: r.series, expenseByCategory: r.expenseByCategory },
          'pdf',
          lang,
        );
        await sendDocument(link.chatId, { filename: `hisob-pro-${month}.pdf`, mime: 'application/pdf', data: pdf.buffer }, lang === 'ru' ? `📄 Отчёт за ${month} (PDF)` : `📄 Ҳисоботи моҳи ${month} (PDF)`, true);
      } catch (e) {
        console.error('[telegram] monthly pdf failed', e);
      }
    } catch (e) {
      await release(link.id, 'lastMonthlyKey', link.lastMonthlyKey);
      console.error('[telegram] monthly failed', e);
    }
  }
  return { sent };
}

/** Нусхаи эҳтиётии Excel ҳар бегоҳ (бе садо) — агар маълумот бошад */
export async function sendBackups(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  if (localHour(now) < DAILY_HOUR) return { sent: 0, waiting: true };
  const today = todayKey(now);
  let sent = 0;
  for await (const link of dueLinks('lastBackupDay', today)) {
    if (!(await claim(link.id, 'lastBackupDay', today))) continue;
    try {
      const b = await buildBackup(link.userId);
      if (!b.counts.transactions) continue;
      const lang = await userLang(link.userId);
      await sendDocument(
        link.chatId,
        {
          filename: `hisob-pro-backup-${today}.xlsx`,
          mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          data: b.buffer,
        },
        T[lang].backupCaption(dayLabel(today, lang), b.counts.transactions),
        true,
      );
      sent++;
    } catch (e) {
      await release(link.id, 'lastBackupDay', link.lastBackupDay);
      console.error('[telegram] backup failed', e);
    }
  }
  return { sent };
}

/** Ҳамаи корҳои ҷадвалӣ — бехатар аст, ки бисёр маротиба даъват шавад */
/* ------------------------------ Ҷадвали рӯз ------------------------------ */

/** Пас аз хабар, ҷавоби танҳо бо рақам ("25") то 3 соат ба ҳамин ҷой сабт мешавад */
const PENDING_MS = 3 * 3600_000;

/**
 * Ҳар дақиқа: 5 дақиқа пеш аз соати баромадан — «ҳозир мебароед, лутфан пардохти хароҷотро сабт кунед».
 * Ҳар ҷой дар рӯз танҳо як бор (идемпотент).
 */
export async function sendRoutineReminders(now = new Date()) {
  const routines = await prisma.routine.findMany({
    where: { active: true, user: { telegram: { isNot: null } } },
    include: { category: { select: { name: true } }, user: { select: { language: true, telegram: true } } },
  });
  let sent = 0;
  for (const r of routines) {
    const link = r.user.telegram;
    if (!link) continue;
    const due = routineDue(r, now);
    if (!due.leave) continue;
    const claimed = await prisma.routine.updateMany({
      where: { id: r.id, OR: [{ lastLeaveDay: null }, { lastLeaveDay: { not: due.day } }] },
      data: { lastLeaveDay: due.day },
    });
    if (claimed.count !== 1) continue;
    const lang: Lang = r.user.language === 'ru' ? 'ru' : 'tg';
    const t = T[lang];
    try {
      const mins = Math.max(0, Math.min(r.remindBefore, minutesUntil(r.leaveTime, now)));
      await send(link.chatId, t.routineLeave(r.title, r.leaveTime, mins, r.category?.name ?? null), {
        reply_markup: { inline_keyboard: [[{ text: t.routineNoneBtn, callback_data: `rt:none:${r.id}` }]] },
      });
      await prisma.telegramLink.update({ where: { id: link.id }, data: { pendingRoutineId: r.id, pendingRoutineAt: now } });
      sent++;
    } catch (e) {
      console.error('[telegram] routine reminder failed', e);
      await prisma.routine.update({ where: { id: r.id }, data: { lastLeaveDay: r.lastLeaveDay } });
    }
  }
  return { sent };
}

function minutesUntil(hhmm: string, now: Date) {
  const cur = Number(formatInTimeZone(now, TZ, 'H')) * 60 + Number(formatInTimeZone(now, TZ, 'm'));
  return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) - cur;
}

function daysLabel(days: string, lang: Lang) {
  if (days === '1234567') return T[lang].everyDay;
  return days
    .split('')
    .map((d) => T[lang].weekdays[Number(d) - 1])
    .join(', ');
}

export async function routinesMessage(userId: string, lang: Lang) {
  const t = T[lang];
  const list = await prisma.routine.findMany({ where: { userId }, include: { category: { select: { name: true } } }, orderBy: { leaveTime: 'asc' } });
  if (!list.length) return t.routinesEmpty;
  const lines = list.map(
    (r) =>
      `${r.active ? '•' : '⏸'} <b>${esc(r.title)}</b> — ${r.arriveTime ? `${r.arriveTime}–` : ''}${r.leaveTime} (${daysLabel(r.days, lang)})` +
      (r.category ? ` · ${esc(r.category.name)}` : ''),
  );
  return [t.routinesTitle, '', ...lines, t.routinesHint].join('\n');
}

/** "/routine Иловагӣ 16:00-18:00" (даромадан − баромадан) ё "/routine Бозор 11:00" (танҳо баромадан) */
async function addRoutineFromText(userId: string, input: string) {
  const m = /^(.+?)\s+(\d{1,2}[:.]\d{2})(?:\s*[-–—]\s*(\d{1,2}[:.]\d{2}))?\s*$/.exec(input.trim());
  if (!m) return null;
  const arriveTime = m[3] ? normalizeTime(m[2]) : null;
  const leaveTime = normalizeTime(m[3] ?? m[2]);
  if (!leaveTime || (m[3] && (!arriveTime || arriveTime >= leaveTime))) return null;
  const title = m[1].trim().slice(0, 60);
  const categories = await prisma.category.findMany({ where: { userId, kind: 'EXPENSE' }, orderBy: { createdAt: 'asc' } });
  const category = matchCategory(title, categories);
  const base = { arriveTime, leaveTime, remindBefore: 5 };
  const r = await prisma.routine.create({
    data: { userId, title, categoryId: category?.id ?? null, ...base, ...initialMarks(base, new Date()) },
  });
  await prisma.user.update({ where: { id: userId }, data: { routinesAskedAt: new Date() } });
  return r;
}

/* ------------------------------ Пардохтҳои доимӣ ------------------------------ */

/** Аз соати 09:00-и рӯзи пардохт: «📅 Имрӯз пардохти «Иҷора» — 1500 смн» бо тугмаҳои ✅ / ⏭ */
export async function sendRecurringReminders(now = new Date()) {
  const today = todayKey(now);
  const month = today.slice(0, 7);
  const hour = localHour(now);
  const list = await prisma.recurringPayment.findMany({
    where: { active: true, user: { telegram: { isNot: null } } },
    include: { account: { select: { name: true } }, user: { select: { language: true, telegram: true } } },
  });
  let sent = 0;
  for (const r of list) {
    const link = r.user.telegram;
    if (!link || !recurringReminderDue(r, today, hour)) continue;
    const claimed = await prisma.recurringPayment.updateMany({
      where: { id: r.id, OR: [{ lastRemindKey: null }, { lastRemindKey: { not: month } }] },
      data: { lastRemindKey: month },
    });
    if (claimed.count !== 1) continue;
    const lang: Lang = r.user.language === 'ru' ? 'ru' : 'tg';
    const t = T[lang];
    try {
      await send(link.chatId, t.recurringDue(r.type, r.title, fmt(r.amount, r.currency), r.account?.name ?? null), {
        reply_markup: {
          inline_keyboard: [[
            { text: t.recurringPayBtn(r.type), callback_data: `rp:pay:${r.id}` },
            { text: t.recurringSkipBtn, callback_data: `rp:skip:${r.id}` },
          ]],
        },
      });
      sent++;
    } catch (e) {
      console.error('[telegram] recurring reminder failed', e);
      await prisma.recurringPayment.update({ where: { id: r.id }, data: { lastRemindKey: r.lastRemindKey } });
    }
  }
  return { sent };
}

/** /goal — рӯйхат; /goal 200 [ном] — пул ба мақсад */
async function goalCommand(userId: string, lang: Lang, args: string[]) {
  const t = T[lang];
  const goals = await prisma.goal.findMany({ where: { userId }, include: { contributions: { select: { amount: true } } }, orderBy: { createdAt: 'asc' } });
  if (!args.length) {
    if (!goals.length) return t.goalsEmpty;
    const lines = goals.map((g) => {
      const st = goalStats(g, g.contributions);
      return t.goalLine(g.title, fmt(st.saved, g.currency), fmt(g.target, g.currency), st.progress, st.perDay ? fmt(st.perDay, g.currency) : null, st.perMonth ? fmt(st.perMonth, g.currency) : null, st.monthly && st.monthsNeeded && st.etaDate ? { monthly: fmt(st.monthly, g.currency), months: st.monthsNeeded, eta: st.etaDate.split('-').reverse().join('.') } : null);
    });
    return [t.goalsTitle, '', ...lines, t.goalsHint].join('\n');
  }
  const amount = parseUserAmount(args[0].replace(/^[+]/, ''));
  const negative = args[0].startsWith('-');
  if (!amount) return t.badAmount;
  const name = args.slice(1).join(' ').trim().toLowerCase();
  const goal = name ? goals.find((g) => g.title.toLowerCase().includes(name)) : goals.find((g) => !g.achievedAt) ?? goals[0];
  if (!goal) return goals.length ? t.goalNotFound : t.goalsEmpty;
  const value = negative ? `-${amount}` : amount;
  const r = await contributeToGoal(userId, goal.id, value, 'Telegram');
  return t.goalAdded(goal.title, fmt(value, goal.currency), fmt(r.stats.saved, goal.currency), fmt(goal.target, goal.currency), r.stats.progress);
}

/* ------------------------------ Доруҳо ------------------------------ */

const medButtons = (lang: Lang, doseId: string) => ({
  inline_keyboard: [[
    { text: T[lang].medYesBtn, callback_data: `med:y:${doseId}` },
    { text: T[lang].medNoBtn, callback_data: `med:n:${doseId}` },
  ]],
});

/** Ҳар дақиқа: вақти дору расид → хабар; то «✅ Хӯрдам» ҳар 5 дақиқа такрор (то 3 соат) */
export async function sendMedicineReminders(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  await ensureTodayDoses(null, now);
  const today = todayKey(now);
  const doses = await prisma.medicineDose.findMany({
    where: { day: today, status: 'pending', user: { telegram: { isNot: null } } },
    include: { medicine: true, user: { select: { language: true, telegram: true } } },
  });
  let sent = 0;
  for (const d of doses) {
    const link = d.user.telegram;
    if (!link || !d.medicine.active) continue;
    const action = doseReminderDue(d, now);
    if (!action) continue;
    const lang: Lang = d.user.language === 'ru' ? 'ru' : 'tg';
    if (action === 'giveup') {
      const r = await prisma.medicineDose.updateMany({ where: { id: d.id, status: 'pending' }, data: { status: 'missed' } });
      if (r.count) await send(link.chatId, T[lang].medGiveUp(d.medicine.name, d.time)).catch(() => undefined);
      continue;
    }
    // Идемпотент: танҳо як даъват ин ёдраскуниро мефиристад
    const claimed = await prisma.medicineDose.updateMany({
      where: { id: d.id, status: 'pending', lastRemindAt: d.lastRemindAt },
      data: { lastRemindAt: now, remindCount: { increment: 1 } },
    });
    if (claimed.count !== 1) continue;
    try {
      const m = d.medicine;
      await send(link.chatId, T[lang].medDue(m.name, m.dose, d.time, m.purpose, m.mandatory, d.remindCount + 1), {
        reply_markup: medButtons(lang, d.id),
      });
      sent++;
    } catch (e) {
      console.error('[telegram] medicine reminder failed', e);
    }
  }
  return { sent };
}

async function medsMessage(userId: string, lang: Lang) {
  const t = T[lang];
  const today = await ensureTodayDoses(userId);
  const doses = await prisma.medicineDose.findMany({ where: { userId, day: today }, include: { medicine: true }, orderBy: { time: 'asc' } });
  if (!doses.length) return { text: t.medsEmpty, markup: undefined };
  const icon = (st: string) => (st === 'taken' ? '✅' : st === 'missed' ? '❗' : '⏳');
  const lines = doses.map((d) => `${icon(d.status)} ${d.time} — ${esc(d.medicine.name)}${d.medicine.dose ? ` (${esc(d.medicine.dose)})` : ''}`);
  const nowMin = Number(formatInTimeZone(new Date(), TZ, 'H')) * 60 + Number(formatInTimeZone(new Date(), TZ, 'm'));
  const due = doses.filter((d) => d.status === 'pending' && Number(d.time.slice(0, 2)) * 60 + Number(d.time.slice(3)) <= nowMin);
  return {
    text: [t.medsTitle, '', ...lines].join('\n'),
    markup: due.length
      ? { inline_keyboard: due.map((d) => [{ text: `${t.medYesBtn}: ${d.medicine.name} (${d.time})`.slice(0, 60), callback_data: `med:y:${d.id}` }]) }
      : undefined,
  };
}

/* ------------------------------ Рӯзҳои муҳим ------------------------------ */

const ddmmyyyy = (d: string) => d.split('-').reverse().join('.');

/** 09:00: «🎂 3 рӯз баъд — рӯзи таваллуди Алӣ» ва «🎉 Имрӯз…» */
export async function sendEventReminders(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  const today = todayKey(now);
  const hour = localHour(now);
  const events = await prisma.event.findMany({
    where: { user: { telegram: { isNot: null } } },
    include: { user: { select: { language: true, baseCurrency: true, telegram: true } } },
  });
  let sent = 0;
  for (const e of events) {
    const link = e.user.telegram;
    const due = link ? eventReminderDue(e, today, hour) : null;
    if (!link || !due) continue;
    const field = due.kind === 'day' ? 'lastDayKey' : 'lastBeforeKey';
    const claimed = await prisma.event.updateMany({
      where: { id: e.id, OR: [{ [field]: null }, { [field]: { not: due.occ } }] },
      data: { [field]: due.occ },
    });
    if (claimed.count !== 1) continue;
    const lang: Lang = e.user.language === 'ru' ? 'ru' : 'tg';
    const t = T[lang];
    const info = eventInfo(e, today);
    const icon = t.evIcon[e.kind] ?? '⭐';
    const gift = e.giftBudget ? fmt(e.giftBudget, e.user.baseCurrency) : null;
    const text =
      due.kind === 'day'
        ? t.evToday(icon, t.evKind[e.kind] ?? '', e.title, info.years)
        : t.evBefore(icon, t.evKind[e.kind] ?? '', e.title, due.daysUntil, ddmmyyyy(due.occ), info.years, gift);
    // 💍 Аз дафтари туҳфаҳо: «аз ӯ ... гирифта будед»
    const gh = await giftHint(e.userId, e.title).catch(() => null);
    const ghLine = gh && (Number(gh.received) > 0 || Number(gh.given) > 0)
      ? `\n\n💍 ${lang === 'ru' ? 'Из книги подарков' : 'Аз дафтари туҳфаҳо'}: ${lang === 'ru' ? 'получили' : 'гирифтед'} <b>${fmt(gh.received, gh.currency)}</b> · ${lang === 'ru' ? 'подарили' : 'додед'} <b>${fmt(gh.given, gh.currency)}</b>`
      : '';
    await send(link.chatId, text + ghLine, gift ? { reply_markup: { inline_keyboard: [[{ text: t.evGiftBtn(gift), callback_data: `ev:gift:${e.id}` }]] } } : {}).then(
      () => sent++,
      (err) => console.error('[telegram] event reminder', err),
    );
  }
  return { sent };
}

async function eventsMessage(userId: string, lang: Lang) {
  const t = T[lang];
  const today = todayKey();
  const list = (await prisma.event.findMany({ where: { userId } }))
    .map((e) => ({ e, ...eventInfo(e, today) }))
    .filter((x) => x.next !== null)
    .sort((a, b) => (a.daysUntil ?? 0) - (b.daysUntil ?? 0));
  if (!list.length) return t.evEmpty;
  return [t.evTitle, '', ...list.slice(0, 15).map((x) => t.evLine(t.evIcon[x.e.kind] ?? '⭐', x.e.title, ddmmyyyy(x.next!), x.daysUntil!))].join('\n');
}

/* ------------------------------ Об ва хоб ------------------------------ */

export async function addWater(userId: string, delta = 1, now = new Date()) {
  const day = todayKey(now);
  const log = await prisma.waterLog.upsert({
    where: { userId_day: { userId, day } },
    create: { userId, day, count: Math.max(0, delta) },
    update: { count: { increment: delta } },
  });
  if (log.count < 0) return prisma.waterLog.update({ where: { id: log.id }, data: { count: 0 } });
  return log;
}

/** Ҳар дақиқа: 💧 об (баробар тақсим дар рӯз) ва 🌙 вақти хоб */
export async function sendHealthReminders(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  const day = todayKey(now);
  const list = await prisma.healthSettings.findMany({
    where: { OR: [{ waterOn: true }, { sleepOn: true }], user: { telegram: { isNot: null } } },
    include: { user: { select: { language: true, telegram: true } } },
  });
  let sent = 0;
  for (const h of list) {
    const link = h.user.telegram;
    if (!link) continue;
    const lang: Lang = h.user.language === 'ru' ? 'ru' : 'tg';
    const t = T[lang];
    if (h.waterOn) {
      const count = (await prisma.waterLog.findUnique({ where: { userId_day: { userId: h.userId, day } } }))?.count ?? 0;
      if (waterDue(h, count, now)) {
        const claimed = await prisma.healthSettings.updateMany({ where: { id: h.id, lastWaterAt: h.lastWaterAt }, data: { lastWaterAt: now } });
        if (claimed.count === 1) {
          await send(link.chatId, t.waterAsk(count, h.waterGoal), { reply_markup: { inline_keyboard: [[{ text: t.waterBtn, callback_data: 'w:+' }]] } }).then(
            () => sent++,
            (e) => console.error('[telegram] water', e),
          );
        }
      }
    }
    const sleepDay = sleepDue(h, now);
    if (sleepDay) {
      const claimed = await prisma.healthSettings.updateMany({
        where: { id: h.id, OR: [{ lastSleepDay: null }, { lastSleepDay: { not: sleepDay } }] },
        data: { lastSleepDay: sleepDay },
      });
      if (claimed.count === 1) {
        await send(link.chatId, t.sleepAsk, { reply_markup: { inline_keyboard: [[{ text: t.sleepBtn, callback_data: 'sl:ok' }]] } }).then(
          () => sent++,
          (e) => console.error('[telegram] sleep', e),
        );
      }
    }
  }
  return { sent };
}

/* ------------------------------ Одатҳо, харид, ҳисоботи саломатӣ ------------------------------ */

const habitButtons = (lang: Lang, id: string) => ({
  inline_keyboard: [[{ text: T[lang].habitYes, callback_data: `hb:y:${id}` }, { text: T[lang].habitNo, callback_data: `hb:n:${id}` }]],
});

/** Ҳар дақиқа: дар вақти одат «кардед?» (як бор дар рӯз) */
export async function sendHabitReminders(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  const day = todayKey(now);
  const habits = await prisma.habit.findMany({
    where: { active: true, time: { not: null }, user: { telegram: { isNot: null } } },
    include: { user: { select: { language: true, telegram: true } } },
  });
  let sent = 0;
  for (const h of habits) {
    const link = h.user.telegram;
    if (!link) continue;
    const doneToday = !!(await prisma.habitLog.findUnique({ where: { habitId_day: { habitId: h.id, day } } }));
    const due = habitReminderDue(h, doneToday, now);
    if (!due) continue;
    const claimed = await prisma.habit.updateMany({ where: { id: h.id, OR: [{ lastRemindDay: null }, { lastRemindDay: { not: due } }] }, data: { lastRemindDay: due } });
    if (claimed.count !== 1) continue;
    const lang: Lang = h.user.language === 'ru' ? 'ru' : 'tg';
    const info = (await habitsToday(h.userId, day)).find((x) => x.id === h.id);
    await send(link.chatId, T[lang].habitAsk(h.icon, h.title, info?.streak ?? 0), { reply_markup: habitButtons(lang, h.id) }).then(
      () => sent++,
      (e) => console.error('[telegram] habit', e),
    );
  }
  return { sent };
}

async function habitsMessage(userId: string, lang: Lang) {
  const t = T[lang];
  const list = (await habitsToday(userId)).filter((h) => h.active);
  if (!list.length) return { text: t.habitsEmpty, markup: undefined };
  const lines = list.map((h) => `${h.doneToday ? '✅' : '⬜'} ${h.icon} ${esc(h.title)}${h.streak ? ` — 🔥 ${h.streak}` : ''}`);
  const open = list.filter((h) => !h.doneToday);
  return {
    text: [t.habitsTitle, '', ...lines].join('\n'),
    markup: open.length ? { inline_keyboard: open.slice(0, 10).map((h) => [{ text: `${t.habitYes}: ${h.icon} ${h.title}`.slice(0, 60), callback_data: `hb:y:${h.id}` }]) } : undefined,
  };
}

async function shopMessage(userId: string, lang: Lang) {
  const t = T[lang];
  const items = await prisma.shopItem.findMany({ where: { userId, done: false }, orderBy: { createdAt: 'asc' }, take: 30 });
  if (!items.length) return { text: t.shopEmpty, markup: undefined };
  return {
    text: [t.shopTitle, '', ...items.map((i) => `⬜ ${esc(i.name)}`), t.shopHint].join('\n'),
    markup: { inline_keyboard: items.slice(0, 20).map((i) => [{ text: `🛒 ${i.name}`.slice(0, 60), callback_data: `sh:${i.id}` }]) },
  };
}

/** Якшанбе (≥21:00) ё душанбе: ҳисоботи саломатии ҳафта — агар маълумот бошад */
export async function sendHealthWeekly(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  const today = todayKey(now);
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
  let from: string;
  if (dow === 0 && localHour(now) >= DAILY_HOUR) from = weekStart(today);
  else if (dow === 1) from = weekStart(shiftDay(today, -1));
  else return { sent: 0, waiting: true };
  const to = shiftDay(from, 6);
  const links = pagedLinks({ step: 'done', OR: [{ lastHealthWeekKey: null }, { lastHealthWeekKey: { not: from } }] });
  let sent = 0;
  for await (const link of links) {
    const claimed = await prisma.telegramLink.updateMany({
      where: { id: link.id, OR: [{ lastHealthWeekKey: null }, { lastHealthWeekKey: { not: from } }] },
      data: { lastHealthWeekKey: from },
    });
    if (claimed.count !== 1) continue;
    const w = await healthWeek(link.userId, to);
    if (!w.hasData) continue;
    const lang = await userLang(link.userId);
    const t = T[lang];
    const x = w.totals;
    const lines = [t.healthWeekTitle(ddmmyyyy(from).slice(0, 5), ddmmyyyy(to).slice(0, 5)), ''];
    if (x.medsPct !== null) lines.push(t.healthMeds(x.medsTaken, x.medsTotal, x.medsPct));
    if (x.waterAvg > 0) lines.push(t.healthWater(x.waterAvg, w.waterGoal, x.waterDays));
    if (x.sleepNights > 0) lines.push(t.healthSleep(x.sleepNights));
    if (x.habitsPct !== null) lines.push(t.healthHabits(x.habitsPct));
    if (x.stepsAvg !== null) lines.push(t.healthSteps(x.stepsAvg));
    const tips: string[] = [];
    if (x.medsPct !== null && x.medsPct < 80) tips.push(t.healthTipMeds);
    if (x.waterAvg > 0 && x.waterAvg < w.waterGoal * 0.75) tips.push(t.healthTipWater);
    if (x.sleepNights > 0 && x.sleepNights < 5) tips.push(t.healthTipSleep);
    lines.push('', ...(tips.length ? tips : [t.healthGreat]));
    await send(link.chatId, lines.join('\n')).then(() => sent++, (e) => console.error('[telegram] health weekly', e));
  }
  return { sent };
}

/* ------------------------------ «Имрӯз хароҷот набуд» ------------------------------ */

export const EMPTY_ASK_HOUR = 20;

/** 20:00: агар имрӯз ягон хароҷот/даромад сабт нашуда бошад — мепурсад */
export async function sendEmptyDayAsks(now = new Date()) {
  if (!telegramEnabled() || localHour(now) < EMPTY_ASK_HOUR) return { sent: 0 };
  const day = todayKey(now);
  const links = pagedLinks({ step: 'done', notifyDaily: true, OR: [{ lastEmptyAskDay: null }, { lastEmptyAskDay: { not: day } }] });
  let sent = 0;
  for await (const link of links) {
    const [count, mark] = await Promise.all([
      prisma.transaction.count({
        where: { userId: link.userId, type: { in: ['INCOME', 'EXPENSE'] }, occurredAt: { gte: startOfDayTz(day), lt: endOfDayExclusiveTz(day) } },
      }),
      prisma.dayMark.findUnique({ where: { userId_day: { userId: link.userId, day } } }),
    ]);
    const claimed = await prisma.telegramLink.updateMany({
      where: { id: link.id, OR: [{ lastEmptyAskDay: null }, { lastEmptyAskDay: { not: day } }] },
      data: { lastEmptyAskDay: day },
    });
    if (claimed.count !== 1 || count > 0 || mark) continue;
    const lang = await userLang(link.userId);
    await send(link.chatId, T[lang].emptyDayAsk, {
      reply_markup: { inline_keyboard: [[{ text: T[lang].emptyDayYes, callback_data: 'day:none' }], [{ text: T[lang].emptyDayLater, callback_data: 'day:later' }]] },
    }).then(() => sent++, (e) => console.error('[telegram] empty-day ask', e));
  }
  return { sent };
}

export async function markNoSpend(userId: string, day = todayKey()) {
  await prisma.dayMark.upsert({ where: { userId_day: { userId, day } }, create: { userId, day, noSpend: true }, update: { noSpend: true } });
}

/** Қарз аз Telegram («К:200:Алӣ» → тугма): бо ҳисоби пешфарз ва амалиёти ҳаракати пул */
async function createDebtFromBot(userId: string, direction: 'LENT' | 'BORROWED', amount: string, who: string) {
  const ctx = await getUserContext(userId);
  const accounts = await prisma.account.findMany({ where: { userId, archived: false }, orderBy: { createdAt: 'asc' } });
  const account = accounts.find((a) => a.type === 'CASH' && a.currency === ctx.base) ?? accounts.find((a) => a.currency === ctx.base) ?? accounts[0];
  const now = new Date();
  return prisma.debt.create({
    data: {
      userId,
      direction,
      counterparty: who || '—',
      amount,
      currency: account?.currency ?? ctx.base,
      accountId: account?.id ?? null,
      issuedAt: now,
      note: 'Telegram',
      ...(account
        ? { transactions: { create: { userId, accountId: account.id, type: direction === 'LENT' ? 'DEBT_LENT' : 'DEBT_BORROWED', amount, currency: account.currency, occurredAt: now, note: who || 'Telegram' } } }
        : {}),
    },
  });
}

/** 21:00–21:59: медалҳои нав (идемпотент — ҳар медал як бор) */
export async function sendAchievementChecks(now = new Date()) {
  if (!telegramEnabled() || localHour(now) !== DAILY_HOUR) return { checked: 0 };
  const { evaluateAndNotify } = await import('../achievements.js');
  // як бор дар рӯз (пештар ҳар 5 дақиқа дар давоми соати 21 — 12 маротиба ҳамаи корбарон)
  const { getSetting, setSetting } = await import('../registration.js');
  const today = todayKey(now);
  if ((await getSetting('achievements:day')) === today) return { checked: 0, done: true };
  await setSetting('achievements:day', today);
  let unlocked = 0, checked = 0;
  for await (const l of pagedLinks({ step: 'done' })) {
    checked++;
    unlocked += (await evaluateAndNotify(l.userId, now).catch(() => ({ fresh: [] }))).fresh.length;
  }
  return { checked, unlocked };
}

/** 💵 Паёми «Имрӯз чанд сарф кунам?» */
export function planMessage(p: Awaited<ReturnType<typeof spendPlan>>, lang: Lang) {
  const ru = lang === 'ru';
  if (!p.enabled)
    return ru
      ? '💵 Укажите день зарплаты на сайте: <b>Главная → «Сколько можно потратить сегодня?»</b> — и я каждый день буду считать, сколько можно тратить.'
      : '💵 Рӯзи маошро дар сайт муайян кунед: <b>Асосӣ → «Имрӯз чанд сарф кунам?»</b> — ва ман ҳар рӯз ҳисоб мекунам, ки чанд сарф кардан мумкин аст.';
  const f = (v: string) => fmt(v, p.base);
  const [y, m, d] = p.nextPayday.split('-');
  const icon = p.state === 'over' ? '🔴' : p.state === 'warn' ? '🟡' : '🟢';
  const lines = ru
    ? [
        `💵 <b>Сегодня можно потратить: ${f(p.daily)}</b>`,
        `${icon} Потрачено: ${f(p.spentToday)} · ${Number(p.leftToday) >= 0 ? `осталось ${f(p.leftToday)}` : `перерасход ${f(String(-Number(p.leftToday)))}`}`,
        '',
        `📅 До зарплаты (${d}.${m}.${y}): <b>${p.daysLeft}</b> дн.`,
        `💰 Свободно: ${f(p.available)}`,
      ]
    : [
        `💵 <b>Имрӯз сарф кардан мумкин: ${f(p.daily)}</b>`,
        `${icon} Сарф шуд: ${f(p.spentToday)} · ${Number(p.leftToday) >= 0 ? `монд ${f(p.leftToday)}` : `зиёдатӣ ${f(String(-Number(p.leftToday)))}`}`,
        '',
        `📅 То маош (${d}.${m}.${y}): <b>${p.daysLeft}</b> рӯз`,
        `💰 Озод: ${f(p.available)}`,
      ];
  if (p.upcoming.length) {
    lines.push(ru ? `🔁 Учтены платежи: ${f(p.upcomingTotal)}` : `🔁 Пардохтҳои доимӣ ҳисоб шуданд: ${f(p.upcomingTotal)}`);
  }
  if (Number(p.reserve) > 0) lines.push(ru ? `🔒 Неприкосновенно: ${f(p.reserve)}` : `🔒 Захира: ${f(p.reserve)}`);
  lines.push('', forecastLine(p, lang));
  return lines.join('\n');
}

/** 👑 Pro (вақте ки тарифҳо фаъоланд) */
async function proOk(userId: string) {
  const { isPro } = await import('../billing.js');
  return isPro(userId);
}

let jobsRunning = false;
/** Ҷадвал: агар даври қаблӣ ҳанӯз тамом нашуда бошад — даври нав сар намешавад (бо садҳо ҳазор корбар даврҳо болои ҳам ҷамъ нашаванд) */
export async function runScheduledJobs(now = new Date()) {
  if (jobsRunning && process.env.NODE_ENV !== 'test') return { busy: true } as const;
  jobsRunning = true;
  try {
    return await runBulk(() => runScheduledJobsInner(now));
  } finally {
    jobsRunning = false;
  }
}
async function runScheduledJobsInner(now: Date) {
  const safe = async <R>(name: string, fn: () => Promise<R>) => {
    try {
      return await fn();
    } catch (e) {
      console.error(`[telegram] ${name} failed`, e);
      return { sent: 0, error: true };
    }
  };
  return {
    routines: await safe('routines', () => sendRoutineReminders(now)),
    recurring: await safe('recurring', () => sendRecurringReminders(now)),
    medicines: await safe('medicines', () => sendMedicineReminders(now)),
    events: await safe('events', () => sendEventReminders(now)),
    health: await safe('health', () => sendHealthReminders(now)),
    food: await safe('food', () => sendFoodAsks(now)),
    body: await safe('body', () => sendBodyReminders(now)),
    kids: await safe('kids', () => sendKidAllowances(now)),
    family: await safe('family', () => sendFamilyBoards(now)),
    todos: await safe('todos', () => sendTodoReminders(now)),
    cars: await safe('cars', () => sendCarReminders(now)),
    pro: await safe('pro', async () => { const { sendProReminders } = await import('../billing.js'); return sendProReminders(now); }),
    purge: await safe('purge', async () => { const { purgeDeleted } = await import('../accountDelete.js'); return { sent: 0, ...(await purgeDeleted(now)) }; }),
    habits: await safe('habits', () => sendHabitReminders(now)),
    healthWeekly: await safe('healthWeekly', () => sendHealthWeekly(now)),
    achievements: await safe('achievements', () => sendAchievementChecks(now)),
    emptyDay: await safe('emptyDay', () => sendEmptyDayAsks(now)),
    reminders: await safe('reminders', () => sendDebtReminders(now)),
    monthly: await safe('monthly', () => sendMonthlyReports(now)),
    daily: await safe('daily', () => sendDailySummaries(now)),
    weekly: await safe('weekly', () => sendWeeklyReports(now)),
    backups: await safe('backups', () => sendBackups(now)),
  };
}

/* ------------------------------ Қабули паёмҳо ------------------------------ */

interface TgPhotoSize {
  file_id: string;
  width: number;
  height: number;
  file_size?: number;
}

interface TgUpdate {
  update_id?: number;
  my_chat_member?: { chat: { id: number; type: string }; new_chat_member?: { status?: string } };
  message?: {
    text?: string;
    caption?: string;
    photo?: TgPhotoSize[];
    voice?: { file_id: string; duration?: number; file_size?: number; mime_type?: string };
    audio?: { file_id: string; duration?: number; file_size?: number; mime_type?: string; file_name?: string };
    contact?: { phone_number: string; user_id?: number; first_name?: string; last_name?: string };
    reply_to_message?: { message_id: number };
    chat: { id: number; type: string };
    from?: { id?: number; username?: string; first_name?: string };
  };
  callback_query?: { id: string; data?: string; message?: { message_id?: number; chat: { id: number; type: string } }; from?: { id?: number; username?: string } };
}

function sourceKeyboard(lang: Lang) {
  const t = T[lang];
  const b = (s: IncomeSource) => ({ text: t.src[s], callback_data: `src:${s}` });
  return { inline_keyboard: [[b('SALARY'), b('BUSINESS')], [b('TRADE'), b('SERVICES')], [b('OTHER')]] };
}

/** Тугмаи «📱 Фиристодани рақам» — Telegram рақами худи корбарро мефиристад */
const contactKeyboard = (lang: Lang) => ({
  keyboard: [[{ text: T[lang].regContactButton, request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
});

/** «📱 Фиристодани рақам» барои корбари пайвастшуда (сабти рақам ба ҳисоб) */
const phoneKeyboard = (lang: Lang) => ({
  keyboard: [[{ text: T[lang].regContactButton, request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
});

const skipKeyboard = (lang: Lang) => ({ inline_keyboard: [[{ text: T[lang].skip, callback_data: 'income:skip' }]] });

/** Менюи доимӣ дар поёни чат */
export function menuKeyboard(lang: Lang) {
  const m = T[lang].menu;
  return {
    // Танҳо 2 қатор — чат калон мемонад; боқимонда дар «☰ Боз»
    keyboard: [
      [{ text: m.today }, { text: m.pul }, { text: m.balance }],
      [{ text: m.month }, { text: m.debts }, { text: moreLabel(lang) }],
    ],
    resize_keyboard: true,
    is_persistent: true,
    input_field_placeholder: lang === 'ru' ? '50 еда · +3000 зарплата' : '50 хӯрок · +3000 маош',
  };
}

const moreLabel = (lang: Lang) => (lang === 'ru' ? '☰ Ещё' : '☰ Боз');
/** Фармонҳое, ки дар «☰ Боз» ҳастанд (тугмаҳои inline) */
const MORE_CMDS = ['goal', 'budget', 'advice', 'limit', 'dori', 'odat', 'ob', 'list', 'ruzho', 'medal', 'qadam', 'routine', 'photos', 'app', 'help'] as const;
export function moreKeyboard(lang: Lang) {
  const m = T[lang].menu;
  const btn = (k: (typeof MORE_CMDS)[number]) => ({ text: m[k], callback_data: `menu:${k}` });
  const rows: { text: string; callback_data: string }[][] = [];
  for (let i = 0; i < MORE_CMDS.length; i += 3) rows.push(MORE_CMDS.slice(i, i + 3).map(btn));
  return { inline_keyboard: rows };
}

/** Тугмаҳои меню (ҳар ду забон) → фармон */
function menuCommand(text: string): string | null {
  for (const lang of ['tg', 'ru'] as const) {
    const m = T[lang].menu;
    if (text === m.today) return 'today';
    if (text === m.month) return 'month';
    if (text === m.balance) return 'balance';
    if (text === m.debts) return 'debts';
    if (text === m.help) return 'help';
    if (text === m.photos) return 'photos';
    if (text === moreLabel(lang)) return 'more';
    for (const k of ['pul', 'budget', 'goal', 'advice', 'limit', 'dori', 'odat', 'ob', 'list', 'ruzho', 'medal', 'qadam', 'routine', 'app'] as const) {
      if (text === m[k]) return k;
    }
  }
  return null;
}

async function finishOnboarding(chatId: string, userId: string, lang: Lang) {
  await prisma.telegramLink.update({ where: { userId }, data: { step: 'done' } });
  const d = await computeDay(userId, todayKey());
  await send(chatId, T[lang].done(d.limit ? `${money(d.limit.value)} смн` : null), { reply_markup: menuKeyboard(lang) });
  // «Пулро бештар дар куҷо сарф мекунед?» — агар ҳоло ҷой набошад
  if (!(await prisma.routine.count({ where: { userId } }))) await send(chatId, T[lang].routinesEmpty);
}

/** Баланси ҳамаи ҳисобҳо */
export async function balanceMessage(userId: string, lang: Lang) {
  const t = T[lang];
  const [{ accounts, balances }, ctx] = await Promise.all([accountBalances(userId, undefined, false), getUserContext(userId)]);
  if (!accounts.length) return t.noAccount;
  const total = totalBalance(accounts, balances, ctx.base, ctx.rates);
  const lines = [t.balanceTitle, ''];
  for (const a of accounts) lines.push(`• ${esc(a.name)} — <b>${fmt(balances.get(a.id) ?? 0, a.currency)}</b>`);
  lines.push('', `${t.balanceTotal}: <b>${fmt(total.total, ctx.base)}</b>`);
  if (total.missingRates.length) lines.push(t.missing(total.missingRates.join(', ')));
  return lines.join('\n');
}

/** Қарзҳои кушода */
export async function debtsMessage(userId: string, lang: Lang) {
  const t = T[lang];
  const [debts, ctx] = await Promise.all([
    prisma.debt.findMany({ where: { userId }, include: { payments: true }, orderBy: { issuedAt: 'desc' } }),
    getUserContext(userId),
  ]);
  const open = debts
    .map((d) => ({ d, s: debtState(d, d.payments) }))
    .filter((x) => x.s.status !== 'PAID')
    .sort((a, b) => (a.s.status === 'OVERDUE' ? -1 : 0) - (b.s.status === 'OVERDUE' ? -1 : 0));
  if (!open.length) return `${t.debtsTitle}\n\n${t.debtsNone}`;
  const sum = summarizeDebts(debts, ctx.base, ctx.rates);
  const lines = [
    t.debtsTitle,
    '',
    `🟢 ${t.debtsLent}: <b>${fmt(sum.lent.remaining, ctx.base)}</b>`,
    `🔴 ${t.debtsBorrowed}: <b>${fmt(sum.borrowed.remaining, ctx.base)}</b>`,
    '',
  ];
  for (const { d, s } of open.slice(0, 10)) {
    const icon = d.direction === 'LENT' ? '🟢' : '🔴';
    const due = d.dueDate
      ? s.status === 'OVERDUE'
        ? ` · ⚠️ ${t.overdue} (${formatInTimeZone(d.dueDate, TZ, 'dd.MM.yyyy')})`
        : ` · ${t.due} ${formatInTimeZone(d.dueDate, TZ, 'dd.MM.yyyy')}`
      : '';
    lines.push(`${icon} ${esc(d.counterparty)} — <b>${fmt(s.remaining, d.currency)}</b>${due}`);
  }
  if (sum.missingRates.length) lines.push('', t.missing(sum.missingRates.join(', ')));
  return lines.join('\n');
}

/** Сабти даромад/хароҷот аз паёми "50 хӯрок" */
/** Суратҳои харидҳои рӯз ба Telegram (албом). Шумораи суратҳоро бармегардонад. */
export async function sendDayPhotos(chatId: string, userId: string, day: string, lang: Lang) {
  const photos = await purchasePhotos(userId, startOfDayTz(day), endOfDayExclusiveTz(day));
  if (!photos.length) return 0;
  await send(chatId, T[lang].photosTitle(photos.length, dayLabel(day, lang)));
  await sendAlbum(
    chatId,
    photos.map((p) => ({
      caption: `${p.transaction.category?.name ?? '—'} — ${fmt(p.transaction.amount, p.transaction.currency)}${
        p.transaction.purpose ? ` · ${p.transaction.purpose}` : ''
      }`,
      fileId: p.telegramFileId,
      data: Buffer.from(p.data),
      mime: p.mime,
    })),
  );
  return photos.length;
}

type QuickPhoto = { data: Buffer; mime: string; fileId: string | null };

async function quickAdd(
  chatId: string,
  userId: string,
  lang: Lang,
  entry: { type: 'INCOME' | 'EXPENSE'; amount: string; text: string },
  photo?: QuickPhoto,
  familyMemberId?: string,
) {
  const t = T[lang];
  const ctx = await getUserContext(userId);
  const accounts = await prisma.account.findMany({ where: { userId, archived: false }, orderBy: { createdAt: 'asc' } });
  // Ҳисоби пешфарз: нақд дар асъори асосӣ → ҳар ҳисоби асъори асосӣ → аввалин
  const account =
    accounts.find((a) => a.type === 'CASH' && a.currency === ctx.base) ??
    accounts.find((a) => a.currency === ctx.base) ??
    accounts[0];
  if (!account) return send(chatId, t.noAccount);
  const categories = await prisma.category.findMany({ where: { userId, kind: entry.type }, orderBy: { createdAt: 'asc' } });
  let category = matchCategory(entry.text, categories);
  // Ҷавоб ба хабари ҷадвал ("25") → ба ҳамон ҷой ва категорияи он
  const link = await prisma.telegramLink.findUnique({ where: { userId } });
  if (entry.type === 'EXPENSE' && link?.pendingRoutineId && link.pendingRoutineAt && Date.now() - link.pendingRoutineAt.getTime() < PENDING_MS) {
    const routine = await prisma.routine.findFirst({ where: { id: link.pendingRoutineId, userId } });
    if (routine) {
      if (!entry.text) entry = { ...entry, text: routine.title };
      category = category ?? categories.find((c) => c.id === routine.categoryId) ?? matchCategory(routine.title, categories);
    }
  }
  if (link?.pendingRoutineId && entry.type === 'EXPENSE') {
    await prisma.telegramLink.update({ where: { id: link.id }, data: { pendingRoutineId: null, pendingRoutineAt: null } });
  }
  const tx = await prisma.transaction.create({
    data: {
      userId,
      accountId: account.id,
      type: entry.type,
      amount: entry.amount,
      currency: account.currency,
      categoryId: category?.id ?? null,
      occurredAt: new Date(),
      paymentMethod: account.type === 'CASH' ? 'CASH' : account.type === 'BANK' ? 'BANK' : 'CARD',
      source: entry.type === 'INCOME' ? entry.text || null : null,
      purpose: entry.type === 'EXPENSE' ? entry.text || null : null,
      note: 'Telegram',
      familyMemberId: familyMemberId ?? null,
    },
  });
  let photoSaved = false;
  if (photo) {
    await savePhoto(userId, tx.id, photo, photo.fileId);
    photoSaved = true;
  }
  const added = t.added(entry.type, fmt(entry.amount, account.currency), category?.name ?? '—', account.name, entry.text);
  await send(chatId, photoSaved ? `${added}\n${t.photoSaved}` : added, {
    reply_markup: { inline_keyboard: [[{ text: t.undo, callback_data: `undo:${tx.id}` }]] },
  });
  if (entry.type === 'EXPENSE') await checkSpendingAlert(userId).catch((e) => console.error('[telegram] alert', e));
}

/** Telegram ҳангоми ҷавоби суст ҳамон update-ро такрор мефиристад → хароҷоти дукарата. Охирин 2000 id-ро дар хотир медорем. */
const seenUpdates = new Set<number>();
function alreadySeen(id: number | undefined) {
  if (typeof id !== 'number') return false;
  if (seenUpdates.has(id)) return true;
  seenUpdates.add(id);
  if (seenUpdates.size > 2000) seenUpdates.delete(seenUpdates.values().next().value as number);
  return false;
}

export async function handleUpdate(update: TgUpdate) {
  if (alreadySeen(update.update_id)) return;
  // 🚫/✅ Корбар ботро баст ё кушод
  if (update.my_chat_member) {
    const st = update.my_chat_member.new_chat_member?.status;
    if (update.my_chat_member.chat.type === 'private' && st) await markBotBlocked(String(update.my_chat_member.chat.id), st === 'kicked');
    return;
  }
  // Ҳар паём ё тугма аз корбар = бот кушода аст
  const fromChat = update.message?.chat?.id ?? update.callback_query?.message?.chat?.id;
  if (fromChat !== undefined) await markBotBlocked(String(fromChat), false);
  // ⛔ Корбари басташуда ботро истифода бурда наметавонад
  if (fromChat !== undefined) {
    const bl = await prisma.telegramLink.findUnique({ where: { chatId: String(fromChat) }, select: { user: { select: { blockedAt: true, language: true } } } });
    if (bl?.user.blockedAt) {
      if (update.callback_query) await tgCall('answerCallbackQuery', { callback_query_id: update.callback_query.id }).catch(() => undefined);
      const ru = bl.user.language === 'ru';
      return void (await send(String(fromChat), ru ? '⛔ Ваш аккаунт в Ganj заблокирован администратором. Если это ошибка — напишите: +992 50 444 01 01' : '⛔ Ҳисоби шумо дар Ganj аз ҷониби администратор баста шудааст. Агар хато бошад — тамос гиред: +992 50 444 01 01', { reply_markup: { remove_keyboard: true } }));
    }
  }
  // Callback (тугмаҳо)
  if (update.callback_query) {
    const cq = update.callback_query;
    await tgCall('answerCallbackQuery', { callback_query_id: cq.id }).catch(() => undefined);
    const chat = cq.message?.chat;
    if (!chat || chat.type !== 'private') return;
    const chatId = String(chat.id);
    // 💳 Соҳиб чекро тасдиқ/рад мекунад
    const pay = cq.data?.match(/^pay:([myn]):(\w{10,40})$/);
    if (pay) {
      const { decideReceipt } = await import('../billing.js');
      await decideReceipt(String(chat.id), cq.message?.message_id, pay[1] as 'm' | 'y' | 'n', pay[2]);
      return;
    }
    // ☰ «Боз» → ҳамон фармон, мисли навиштани /cmd
    const mm = cq.data?.match(/^menu:(\w{2,12})$/);
    if (mm && (MORE_CMDS as readonly string[]).includes(mm[1])) {
      return handleUpdate({ message: { text: `/${mm[1]}`, chat: { id: chat.id, type: 'private' }, from: cq.from } });
    }
    // 📱 Тасдиқи воридшавӣ ба сайт
    const go = cq.data?.match(/^go:([yn]):(\w{10,40})$/);
    if (go) {
      if (cq.message?.message_id)
        await tgCall('editMessageReplyMarkup', { chat_id: chatId, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => undefined);
      const r = await confirmQuickLogin(go[2], chatId, String(cq.from?.id ?? ''), go[1] === 'y');
      const l = await prisma.telegramLink.findUnique({ where: { chatId }, select: { userId: true } });
      const ru = l ? (await userLang(l.userId)) === 'ru' : false;
      return send(
        chatId,
        r === 'ok'
          ? ru ? '✅ Готово! Вернитесь на сайт — вы уже вошли.' : '✅ Тайёр! Ба сайт баргардед — шумо ворид шудед.'
          : r === 'cancelled'
            ? ru ? '❌ Вход отменён. Ваш аккаунт в безопасности.' : '❌ Воридшавӣ бекор шуд. Ҳисоби шумо бехатар аст.'
            : ru ? '⏳ Ссылка устарела. Нажмите кнопку на сайте ещё раз.' : '⏳ Линк кӯҳна шуд. Дар сайт тугмаро аз нав пахш кунед.',
      );
    }
    const link = await prisma.telegramLink.findUnique({ where: { chatId } });
    if (!link) {
      // 👨‍👩‍👧 аъзои оила: танҳо «бекор кардан»
      const fam = await prisma.familyMember.findUnique({ where: { chatId } });
      if (fam && cq.data?.startsWith('undo:')) {
        const del = await prisma.transaction.deleteMany({
          where: { id: cq.data.slice(5), userId: fam.ownerId, note: 'Telegram', createdAt: { gte: new Date(Date.now() - 24 * 3600_000) } },
        });
        const fl = await userLang(fam.ownerId);
        await send(chatId, del.count ? T[fl].undone : T[fl].undoFail);
      }
      return;
    }
    const lang = await userLang(link.userId);
    const data = cq.data ?? '';
    if (data.startsWith('src:') && (INCOME_SOURCES as readonly string[]).includes(data.slice(4))) {
      await prisma.telegramLink.update({ where: { id: link.id }, data: { incomeSource: data.slice(4), step: 'monthly_income' } });
      await send(chatId, T[lang].askIncome, { reply_markup: skipKeyboard(lang) });
    } else if (data === 'income:skip') {
      await finishOnboarding(chatId, link.userId, lang);
    } else if (data.startsWith('rp:pay:') || data.startsWith('rp:skip:')) {
      const t = T[lang];
      const id = data.split(':')[2];
      try {
        if (data.startsWith('rp:pay:')) {
          const r = await payRecurring(link.userId, id);
          await send(chatId, t.recurringPaid(r.recurring.title, fmt(r.tx.amount, r.tx.currency), r.account.name));
          if (r.tx.type === 'EXPENSE') await checkSpendingAlert(link.userId).catch(() => undefined);
        } else {
          const r = await skipRecurring(link.userId, id);
          await send(chatId, t.recurringSkipped(r.title));
        }
      } catch (e) {
        const code = (e as { code?: string }).code;
        await send(chatId, code === 'ALREADY_PAID' ? t.recurringAlready : `❌ ${(e as Error).message}`);
      }
    } else if (data.startsWith('med:')) {
      const [, ans, doseId] = data.split(':');
      const t = T[lang];
      if (ans === 'n') {
        await send(chatId, t.medNo);
      } else {
        const r = await takeDose(link.userId, doseId);
        if (!r) return;
        if (r.already) await send(chatId, t.medAlready);
        else {
          await send(chatId, t.medTaken(r.medicine.name, r.stats.dayIndex, r.medicine.courseDays, r.stats.adherence));
          if (r.courseDone) await send(chatId, t.medCourseDone(r.medicine.name));
          else if (r.leftToday === 0) await send(chatId, t.medAllDone);
        }
      }
    } else if (data.startsWith('ev:gift:')) {
      const t = T[lang];
      const ev = await prisma.event.findFirst({ where: { id: data.slice(8), userId: link.userId } });
      if (!ev || !ev.giftBudget) return;
      const cats = await prisma.category.findMany({ where: { userId: link.userId, kind: 'EXPENSE' } });
      const cat = cats.find((c) => /тӯҳфа|туҳфа|подар/i.test(c.name)) ?? matchCategory('тӯҳфа', cats);
      const ctx = await getUserContext(link.userId);
      const accounts = await prisma.account.findMany({ where: { userId: link.userId, archived: false, currency: ctx.base }, orderBy: { createdAt: 'asc' } });
      const acc = accounts.find((a) => a.type === 'CASH') ?? accounts[0];
      if (!acc) return send(chatId, t.noAccount);
      const tx = await prisma.transaction.create({
        data: {
          userId: link.userId, accountId: acc.id, type: 'EXPENSE', amount: ev.giftBudget, currency: acc.currency,
          categoryId: cat?.id ?? null, occurredAt: new Date(), paymentMethod: acc.type === 'CASH' ? 'CASH' : acc.type === 'BANK' ? 'BANK' : 'CARD',
          purpose: `🎁 ${ev.title}`, note: 'Telegram',
        },
      });
      await send(chatId, t.evGiftSaved(ev.title, fmt(tx.amount, tx.currency)), { reply_markup: { inline_keyboard: [[{ text: t.undo, callback_data: `undo:${tx.id}` }]] } });
    } else if (data === 'w:+') {
      const log = await addWater(link.userId);
      const h = await prisma.healthSettings.findUnique({ where: { userId: link.userId } });
      await send(chatId, T[lang].waterSaved(log.count, h?.waterGoal ?? 8));
    } else if (data === 'sl:ok') {
      // пас аз нисфи шаб — ба ҳисоби шаби гузашта
      const day = localHour(new Date()) < 6 ? shiftDay(todayKey(), -1) : todayKey();
      await prisma.sleepLog.upsert({ where: { userId_day: { userId: link.userId, day } }, create: { userId: link.userId, day }, update: {} });
      await send(chatId, T[lang].sleepOk);
    } else if (data.startsWith('td:')) {
      const r = await prisma.todo.updateMany({ where: { id: data.slice(3), userId: link.userId }, data: { done: true } });
      await send(chatId, r.count ? (lang === 'ru' ? '✅ Готово!' : '✅ Иҷро шуд!') : '—');
    } else if (data === 'del:yes' || data === 'del:no') {
      const { answerDeleteRequest } = await import('../accountDelete.js');
      // хабари саволро тоза мекунем, то тугмаҳо дубора пахш нашаванд
      if (cq.message?.message_id)
        await tgCall('editMessageReplyMarkup', { chat_id: chatId, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => undefined);
      const r = await answerDeleteRequest(link.userId, data === 'del:yes');
      const msg = {
        deleted: lang === 'ru' ? '🗑 Аккаунт удалён. 30 дней его можно восстановить: просто войдите на сайте со своим паролем.' : '🗑 Ҳисоб нест шуд. 30 рӯз барқароршаванда аст: дар сайт бо пароли худ ворид шавед.',
        cancelled: lang === 'ru' ? '✅ Отменено. Ваш аккаунт в безопасности.' : '✅ Бекор шуд. Ҳисоби шумо бехатар аст.',
        expired: lang === 'ru' ? '⏳ Время вышло. Если хотите удалить — повторите на сайте.' : '⏳ Вақт гузашт. Агар хоҳед — дар сайт аз нав кунед.',
        none: lang === 'ru' ? 'Нет активного запроса на удаление.' : 'Дархости нест кардан нест.',
      }[r];
      await send(chatId, msg);
    } else if (data === 'wk:done') {
      const b = await markWorkout(link.userId);
      await send(chatId, lang === 'ru' ? `💪 Отлично! Тренировок подряд: <b>${b.workoutStreak}</b>` : `💪 Офарин! Машқ пай дар пай: <b>${b.workoutStreak}</b> рӯз`);
      const { evaluateAndNotify } = await import('../achievements.js');
      await evaluateAndNotify(link.userId).catch(() => undefined);
    } else if (data.startsWith('hb:')) {
      const [, ans, id] = data.split(':');
      if (ans === 'n') return send(chatId, T[lang].habitSkip);
      const h = await markHabit(link.userId, id, true);
      if (h) await send(chatId, T[lang].habitDone(h.icon, h.title, h.streak) + (h.targetDays && !h.justCompleted && !h.completedAt ? `\n🏆 ${h.streak}/${h.targetDays}` : ''));
      if (h?.justCompleted) {
        await send(
          chatId,
          lang === 'ru'
            ? `🏆🎉 <b>Челлендж выполнен!</b>\n${h.icon} «${esc(h.title)}» — ${h.targetDays} дней подряд. Вы молодец!`
            : `🏆🎉 <b>Челленҷ иҷро шуд!</b>\n${h.icon} «${esc(h.title)}» — ${h.targetDays} рӯз пай дар пай. Офарин!`,
        );
        const { evaluateAndNotify } = await import('../achievements.js');
        await evaluateAndNotify(link.userId).catch(() => undefined);
      }
    } else if (data.startsWith('sh:')) {
      const item = await prisma.shopItem.findFirst({ where: { id: data.slice(3), userId: link.userId, done: false } });
      if (!item) return;
      await prisma.telegramLink.update({ where: { id: link.id }, data: { pendingAction: JSON.stringify({ kind: 'shop', id: item.id, at: Date.now() }) } });
      await send(chatId, T[lang].shopAskPrice(item.name));
    } else if (data === 'day:none') {
      await markNoSpend(link.userId);
      await send(chatId, T[lang].emptyDaySaved);
    } else if (data === 'day:later') {
      await send(chatId, T[lang].emptyDayWrite);
    } else if (data === 'dbt:LENT' || data === 'dbt:BORROWED') {
      const t = T[lang];
      let pending: { kind?: string; amount?: string; text?: string; at?: number } = {};
      try {
        pending = JSON.parse(link.pendingAction ?? '{}');
      } catch {
        /* холӣ */
      }
      if (pending.kind !== 'debt' || !pending.amount || Date.now() - (pending.at ?? 0) > 30 * 60_000) return send(chatId, t.debtExpired);
      await prisma.telegramLink.update({ where: { id: link.id }, data: { pendingAction: null } });
      const dir = data.slice(4) as 'LENT' | 'BORROWED';
      const debt = await createDebtFromBot(link.userId, dir, pending.amount, pending.text ?? '');
      await send(chatId, t.debtSaved(dir, fmt(debt.amount, debt.currency), pending.text ?? ''));
    } else if (data.startsWith('rt:none:')) {
      await prisma.telegramLink.update({ where: { id: link.id }, data: { pendingRoutineId: null, pendingRoutineAt: null } });
      await send(chatId, T[lang].routineNoneOk);
    } else if (data.startsWith('undo:')) {
      // Танҳо амалиёти худи ҳамин корбар, ки аз Telegram сабт шудааст
      const del = await prisma.transaction.deleteMany({
        where: { id: data.slice(5), userId: link.userId, note: 'Telegram', type: { in: ['INCOME', 'EXPENSE'] } },
      });
      await send(chatId, del.count ? T[lang].undone : T[lang].undoFail);
    }
    return;
  }

  const msg = update.message;
  if (!msg) return;
  // Маълумоти молиявӣ танҳо дар чати шахсӣ — ҳеҷ гоҳ дар гурӯҳҳо
  if (msg.chat.type !== 'private') return;
  const chatId = String(msg.chat.id);

  // 👨‍👩‍👧 Даъвати оила: /start fam_CODE
  const startFam = msg.text?.trim().match(/^\/start(?:@\w+)?\s+fam_([\w-]{10,64})$/);
  if (startFam) return joinFamily(chatId, startFam[1]);
  if (!(await prisma.telegramLink.findUnique({ where: { chatId }, select: { id: true } }))) {
    const fam = await prisma.familyMember.findUnique({ where: { chatId } });
    if (fam) return familyMessage(chatId, fam, msg.text ?? '');
  }

  // 📱 Контакт — тасдиқи рақам барои сабти ном
  if (msg.contact) {
    const r = await completeRegistrationFromContact(chatId, String(msg.from?.id ?? ''), msg.contact, msg.from?.username ?? null);
    if (r.status === 'no_pending') {
      // Корбари аллакай пайвастшуда рақами худро мефиристад → ба ҳисоб сабт мешавад (воридшавӣ ва код бо рақам)
      const linked = await prisma.telegramLink.findUnique({ where: { chatId } });
      if (!linked) return send(chatId, T.tg.notLinked, { reply_markup: { remove_keyboard: true } });
      const lang = await userLang(linked.userId);
      const t = T[lang];
      if (!msg.contact.user_id || String(msg.contact.user_id) !== String(msg.from?.id ?? '')) {
        return send(chatId, t.phoneNotOwn, { reply_markup: phoneKeyboard(lang) });
      }
      const phone = normalizePhone(msg.contact.phone_number);
      if (!phone) return send(chatId, t.regBadPhone, { reply_markup: menuKeyboard(lang) });
      const other = await prisma.user.findUnique({ where: { phone } });
      if (other && other.id !== linked.userId) return send(chatId, t.phoneTaken, { reply_markup: menuKeyboard(lang) });
      await prisma.user.update({ where: { id: linked.userId }, data: { phone } });
      return send(chatId, t.phoneSaved(phone), { reply_markup: menuKeyboard(lang) });
    }
    const t = T[r.language];
    if (r.status === 'not_own_contact') return send(chatId, t.regNotOwn, { reply_markup: contactKeyboard(r.language) });
    if (r.status === 'done') {
      await send(chatId, t.regDone(r.name), { reply_markup: { remove_keyboard: true } });
      void import('../community.js').then((m) => m.announceNewUser(r.userId)).catch(() => undefined);
      await send(chatId, t.askSource, { reply_markup: sourceKeyboard(r.language) });
      return;
    }
    const errorText = {
      bad_phone: t.regBadPhone,
      phone_taken: t.regPhoneTaken,
      telegram_taken: t.regTelegramTaken,
      email_taken: t.regEmailTaken,
      closed: t.regClosed,
    }[r.status];
    return send(chatId, errorText, { reply_markup: { remove_keyboard: true } });
  }

  // 📸 Сурат бо навиштаи "50 нон" → хароҷот бо сурат
  if (msg.photo?.length) {
    const link = await prisma.telegramLink.findUnique({ where: { chatId } });
    if (!link) return send(chatId, T.tg.notLinked);
    const lang = await userLang(link.userId);
    // 🥗 Сурат бо «?» / «санҷ» / «хӯрок» → AI-и саломатӣ
    const cap = (msg.caption ?? '').trim();
    if (link.step === 'done' && foodEnabled() && FOOD_RE.test(cap)) {
      const best = [...msg.photo].filter((p) => (p.file_size ?? 0) <= MAX_PHOTO_BYTES).sort((a, b) => b.width * b.height - a.width * a.height)[0] ?? msg.photo[0];
      try {
        const data = await tgDownloadFile(best.file_id);
        const mime = detectImageMime(data);
        if (!mime) return send(chatId, T[lang].photoHint);
        return foodReply(chatId, lang, cap.replace(FOOD_RE, '').trim(), { data, mime }, link.userId);
      } catch (e) {
        console.error('[telegram] food photo failed', e);
        return send(chatId, lang === 'ru' ? '😕 Не удалось проверить. Попробуйте ещё раз.' : '😕 Санҷида нашуд. Боз кӯшиш кунед.');
      }
    }
    let entry = link.step === 'done' ? parseQuickEntry(msg.caption ?? '') : null;
    // 🧾 Сурат бе навишта → чекро мехонем
    const asReceipt = !entry && link.step === 'done' && receiptEnabled() && !(msg.caption ?? '').trim();
    if (!entry && !asReceipt) return send(chatId, T[lang].photoHint);
    // Калонтарин андоза (Telegram суратро то ~1280px фишурда медиҳад)
    const best =
      [...msg.photo]
        .filter((p) => (p.file_size ?? 0) <= MAX_PHOTO_BYTES)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0] ?? msg.photo[0];
    let photo: QuickPhoto | undefined;
    try {
      const data = await tgDownloadFile(best.file_id);
      const mime = detectImageMime(data);
      if (mime) photo = { data, mime, fileId: best.file_id };
    } catch (e) {
      console.error('[telegram] photo download failed', e);
    }
    if (!entry) {
      const ru = lang === 'ru';
      if (!photo) return send(chatId, T[lang].photoHint);
      if (!(await proOk(link.userId))) return send(chatId, proRequiredMessage(lang));
      await send(chatId, ru ? '🧾 Читаю чек…' : '🧾 Чекро мехонам…');
      let r: ReceiptData;
      try {
        const cats = await prisma.category.findMany({ where: { userId: link.userId, kind: 'EXPENSE' }, select: { name: true } });
        r = await readReceipt(photo.data, photo.mime, cats.map((c) => c.name));
      } catch (e) {
        console.error('[telegram] receipt failed', e);
        return send(chatId, (ru ? '🧾 Не удалось прочитать чек.\n\n' : '🧾 Чек хонда нашуд.\n\n') + T[lang].photoHint);
      }
      const total = receiptTotal(r);
      if (!total) return send(chatId, (ru ? '🧾 На фото не найден чек с суммой.\n\n' : '🧾 Дар сурат чек бо маблағ ёфт нашуд.\n\n') + T[lang].photoHint);
      const items = r.items.filter((i) => i.name).slice(0, 8).map((i) => `• ${esc(i.name)}${i.amount ? ` — ${i.amount}` : ''}`);
      if (items.length) await send(chatId, `🧾 <b>${esc(r.merchant ?? (ru ? 'Чек' : 'Чек'))}</b>\n${items.join('\n')}`);
      entry = { type: 'EXPENSE', amount: total, text: [r.category, r.merchant].filter(Boolean).join(' ').slice(0, 200) };
    }
    return quickAdd(chatId, link.userId, lang, entry, photo);
  }

  // 🎤 Паёми овозӣ: «панҷоҳ сомонӣ нон» → хароҷот
  const voice = msg.voice ?? msg.audio;
  if (voice) {
    const link = await prisma.telegramLink.findUnique({ where: { chatId } });
    if (!link) return send(chatId, T.tg.notLinked);
    const lang = await userLang(link.userId);
    const ru = lang === 'ru';
    if (link.step !== 'done') return;
    if (!voiceEnabled()) {
      return send(chatId, ru ? '🎤 Голосовые сообщения пока не включены. Напишите текстом, например: <code>50 хлеб</code>' : '🎤 Паёми овозӣ ҳоло фаъол нест. Бо матн нависед, масалан: <code>50 нон</code>');
    }
    if ((voice.duration ?? 0) > 60 || (voice.file_size ?? 0) > 5 * 1024 * 1024) {
      return send(chatId, ru ? '🎤 Слишком длинно. Скажите коротко: «пятьдесят сомони хлеб»' : '🎤 Хеле дароз. Кӯтоҳ гӯед: «панҷоҳ сомонӣ нон»');
    }
    let heard = '';
    try {
      const data = await tgDownloadFile(voice.file_id);
      heard = await transcribe(data, msg.audio?.file_name || 'voice.ogg');
    } catch (e) {
      console.error('[telegram] voice failed', e);
      return send(chatId, ru ? '🎤 Не удалось распознать. Попробуйте ещё раз или напишите текстом.' : '🎤 Овоз шинохта нашуд. Боз кӯшиш кунед ё бо матн нависед.');
    }
    const entry = voiceToEntry(heard);
    if (!entry) {
      return send(chatId, `🎤 «${esc(heard || '…')}»\n\n` + (ru ? 'Не услышал сумму. Скажите, например: «пятьдесят сомони хлеб» или «доход три тысячи зарплата».' : 'Маблағро нашунидам. Масалан гӯед: «панҷоҳ сомонӣ нон» ё «даромад се ҳазор маош».'));
    }
    await send(chatId, `🎤 «${esc(heard)}»`);
    return quickAdd(chatId, link.userId, lang, entry);
  }

  if (!msg.text) return;
  const text = msg.text.trim();
  const [cmdRaw, ...words] = text.split(/\s+/);
  const fromMenu = cmdRaw.startsWith('/') ? null : menuCommand(text);
  const cmd = cmdRaw.startsWith('/') ? cmdRaw.slice(1).split('@')[0].toLowerCase() : fromMenu ?? '';
  // Тугмаи меню (масалан «🛒 Рӯйхати харид») — бе аргумент
  const args = fromMenu ? [] : words;

  // 📱 /start go_CODE — «як тугма»: корбари мавҷуда → тасдиқи воридшавӣ; нав → рақамро мепурсем
  if (cmd === 'start' && args[0]?.startsWith('go_')) {
    const r = await startQuickAuth(args[0].slice(3), chatId, String(msg.from?.id ?? ''));
    if (r.status === 'expired') return send(chatId, T.tg.regExpired);
    const ru = r.language === 'ru';
    if (r.status === 'blocked') return send(chatId, ru ? '⛔ Ваш аккаунт заблокирован.' : '⛔ Ҳисоби шумо баста шудааст.');
    if (r.status === 'closed') return send(chatId, ru ? '🔒 Регистрация сейчас закрыта.' : '🔒 Сабти ном ҳоло пӯшида аст.');
    if (r.status === 'ask_contact') return send(chatId, T[r.language].regAskContact, { reply_markup: contactKeyboard(r.language) });
    return send(
      chatId,
      ru
        ? `🔐 <b>Вход в Ganj</b>\n👤 ${esc(r.name)}${r.device ? `\n📱 ${esc(r.device)}` : ''}\n\nВы сейчас нажали «Войти через Telegram» на сайте?\n⚠️ Если нет — нажмите «Нет» и никому не пересылайте ссылку.`
        : `🔐 <b>Воридшавӣ ба Ganj</b>\n👤 ${esc(r.name)}${r.device ? `\n📱 ${esc(r.device)}` : ''}\n\nШумо ҳозир дар сайт «Бо Telegram ворид шудан»-ро пахш кардед?\n⚠️ Агар не — «Не»-ро пахш кунед ва линкро ба касе нафиристед.`,
      { reply_markup: { inline_keyboard: [[{ text: ru ? '✅ Да, это я' : '✅ Ҳа, ин манам', callback_data: `go:y:${r.pendingId}` }, { text: ru ? '❌ Нет' : '❌ Не', callback_data: `go:n:${r.pendingId}` }]] } },
    );
  }

  // /start reg_CODE — сабти ном тавассути Telegram: рақамро мепурсем
  if (cmd === 'start' && args[0]?.startsWith('reg_')) {
    const r = await attachPendingToChat(args[0].slice(4), chatId, String(msg.from?.id ?? ''));
    if (r.status === 'expired') return send(chatId, T.tg.regExpired);
    const t = T[r.language];
    if (r.status === 'telegram_taken') return send(chatId, t.regTelegramTaken);
    return send(chatId, t.regAskContact, { reply_markup: contactKeyboard(r.language) });
  }

  // 🔄 Аз боти кӯҳна омад: ҳисоб аллакай пайваст аст (chat_id ҳамон)
  if (cmd === 'start' && args[0] === 'moved') {
    const l = await prisma.telegramLink.findUnique({ where: { chatId }, select: { userId: true, user: { select: { name: true } } } });
    if (!l) return send(chatId, T.tg.notLinked);
    const ml = await userLang(l.userId);
    return send(
      chatId,
      ml === 'ru'
        ? `✅ Готово, ${esc(l.user.name)}! Теперь все сообщения Ganj приходят сюда. Ваши данные на месте.`
        : `✅ Тайёр, ${esc(l.user.name)}! Акнун ҳамаи паёмҳои Ganj ба ин ҷо меоянд. Маълумоти шумо ҳамон аст.`,
    );
  }

  // /start CODE — пайвастшавӣ
  if (cmd === 'start' && args[0]) {
    const userId = await consumeLinkCode(args[0]);
    if (!userId) return send(chatId, T.tg.badCode);
    const lang = await userLang(userId);
    await prisma.$transaction([
      // чат ё корбар метавонад пештар бо дигаре пайваст бошад
      prisma.telegramLink.deleteMany({ where: { OR: [{ chatId }, { userId }] } }),
      prisma.telegramLink.create({ data: { userId, chatId, username: msg.from?.username ?? null, step: 'income_source' } }),
    ]);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
    await send(chatId, T[lang].linked(u.name));
    await send(chatId, T[lang].askSource, { reply_markup: sourceKeyboard(lang) });
    return;
  }

  const link = await prisma.telegramLink.findUnique({ where: { chatId } });
  if (!link) return send(chatId, T.tg.notLinked);
  const lang = await userLang(link.userId);
  const t = T[lang];

  // 💬 «Ответить» ба паёми Ganj (аз админ) → ҷавоб ба чати дастгирӣ
  if (msg.reply_to_message?.message_id && msg.text?.trim()) {
    const { replyFromTelegram } = await import('../supportChat.js');
    const r = await replyFromTelegram(link.userId, msg.reply_to_message.message_id, msg.text);
    if (r) {
      if ('limited' in r) return send(chatId, lang === 'ru' ? '⏳ Слишком много сообщений — напишите чуть позже.' : '⏳ Паёмҳо зиёд — каме баъдтар нависед.');
      return send(chatId, lang === 'ru' ? '✅ Сообщение отправлено в Ganj. Ответ придёт сюда.' : '✅ Паёми шумо ба Ganj рафт. Ҷавоб ба ҳамин ҷо меояд.');
    }
  }

  // 🏁 /oila — мусобиқаи оила (ҳамин ҳафта)
  if (link.step === 'done' && ['oila', 'family'].includes(cmd)) return send(chatId, familyBoardText(await familyBoard(link.userId, 'this'), lang, 'now'));

  // 👶 /kudak — балансҳо; «/kudak Алӣ -20 шоколад» — сабт
  if (link.step === 'done' && ['kudak', 'kids', 'kid'].includes(cmd)) {
    const ru = lang === 'ru';
    const list = await kidsList(link.userId);
    if (!list.length) return send(chatId, ru ? '👶 Добавьте детей на сайте: <b>Меню → Дети</b>.' : '👶 Кӯдаконро дар сайт илова кунед: <b>Меню → Кӯдакон</b>.');
    const q = args.join(' ').trim();
    if (q) {
      const p = parseKidCommand(q);
      const kid = p && list.find((k) => k.name.toLowerCase() === p.name.toLowerCase());
      if (!p || !kid) return send(chatId, ru ? '✍️ Пример: <code>/kudak Али -20 шоколад</code> или <code>/kudak Али +50</code>' : '✍️ Масалан: <code>/kudak Алӣ -20 шоколад</code> ё <code>/kudak Алӣ +50</code>');
      const r = await kidTx(link.userId, kid.id, p.amount, p.note || null);
      if (!r) return;
      await send(chatId, `${r.kid.icon} <b>${esc(r.kid.name)}</b>: ${Number(p.amount) > 0 ? '+' : ''}${fmt(p.amount, r.kid.currency)}${p.note ? ` · ${esc(p.note)}` : ''}\n💰 ${ru ? 'Баланс' : 'Баланс'}: <b>${fmt(r.kid.balance, r.kid.currency)}</b>`);
      if (r.goalJustReached) await send(chatId, kidGoalText(r.kid, lang));
      return;
    }
    return send(chatId, [ru ? '👶 <b>Карманные деньги</b>' : '👶 <b>Пули ҷайбӣ</b>', '', ...list.map(kidLine(lang))].join('\n'));
  }

  // ✅ /kor — рӯйхат; «/kor нон харидан 18:00» — илова
  if (link.step === 'done' && ['kor', 'todo', 'dela'].includes(cmd)) {
    const ru = lang === 'ru';
    const q = args.join(' ').trim();
    if (q) {
      const p = parseTodo(q);
      if (!p.title) return send(chatId, ru ? '✍️ Пример: <code>/kor купить хлеб 18:00</code>' : '✍️ Масалан: <code>/kor нон харидан 18:00</code>');
      await prisma.todo.create({ data: { userId: link.userId, title: p.title, dueAt: p.dueAt } });
      const at = p.dueAt ? formatInTimeZone(p.dueAt, TZ, 'dd.MM HH:mm') : null;
      return send(chatId, `✅ ${ru ? 'Добавлено' : 'Илова шуд'}: <b>${esc(p.title)}</b>${at ? ` · ⏰ ${at}` : ''}`);
    }
    const list = await prisma.todo.findMany({ where: { userId: link.userId, done: false }, orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }], take: 15 });
    if (!list.length) return send(chatId, ru ? '✅ Дел нет. Добавить: <code>/kor купить хлеб 18:00</code>' : '✅ Корҳо нест. Илова: <code>/kor нон харидан 18:00</code>');
    return send(chatId, [ru ? '✅ <b>Дела</b>' : '✅ <b>Корҳо</b>', ...list.map((x) => `▫️ ${esc(x.title)}${x.dueAt ? ` · ⏰ ${formatInTimeZone(x.dueAt, TZ, 'dd.MM HH:mm')}` : ''}`)].join('\n'), {
      reply_markup: { inline_keyboard: list.slice(0, 8).map((x) => [{ text: `✅ ${x.title}`.slice(0, 60), callback_data: `td:${x.id}` }]) },
    });
  }

  // 🧾 /barq 12345 · /gaz · /ob — рақами ҳисобкунак
  if (link.step === 'done' && ['barq', 'gaz', 'ob_', 'obi'].includes(cmd)) {
    const kind = cmd === 'barq' ? 'power' : cmd === 'gaz' ? 'gas' : 'water';
    const ru = lang === 'ru';
    const m = await prisma.utilityMeter.findFirst({ where: { userId: link.userId, kind }, orderBy: { createdAt: 'asc' } });
    if (!m) return send(chatId, ru ? '🧾 Сначала добавьте счётчик на сайте: <b>Меню → Коммуналка</b>.' : '🧾 Аввал ҳисобкунакро дар сайт илова кунед: <b>Меню → Коммуналӣ</b>.');
    const v = Number(args.join('').replace(',', '.'));
    if (!Number.isFinite(v) || v < 0) return send(chatId, ru ? `✍️ Пример: <code>/${cmd} 12345</code>` : `✍️ Масалан: <code>/${cmd} 12345</code>`);
    const r = await addReading(link.userId, m.id, v);
    if ('error' in r) return send(chatId, r.error === 'LESS_THAN_PREV' ? (ru ? `❗ Меньше прошлого (${r.prev})` : `❗ Аз пештара кам аст (${r.prev})`) : '—');
    const c = r.meter.current;
    return send(chatId, `🧾 <b>${esc(m.name)}</b>: ${v}${c ? `\n${ru ? 'Расход' : 'Сарф'}: <b>${c.used} ${esc(m.unit)}</b> ≈ <b>${fmt(c.cost, m.currency)}</b>${r.meter.changePct !== null ? ` (${r.meter.changePct > 0 ? '+' : ''}${r.meter.changePct}%)` : ''}` : ''}`);
  }

  // 💱 /qurb — қурби имрӯз
  if (link.step === 'done' && ['qurb', 'kurs', 'rate'].includes(cmd)) {
    const { latestRates, rateAlertText } = await import('../rates.js');
    const r = await latestRates();
    return send(chatId, r ? rateAlertText(r, null, lang) : lang === 'ru' ? '💱 Курс ещё не загружен.' : '💱 Қурб ҳанӯз гирифта нашудааст.');
  }

  // 🕌 /namoz — вақтҳои имрӯз
  if (link.step === 'done' && ['namoz', 'namaz', 'prayer'].includes(cmd)) return send(chatId, prayerText(todayKey(), lang));

  // ⚖️ Вазн: /vazn 72.5 ё ҷавоб ба саволи якшанбе
  if (link.step === 'done' && (['vazn', 'ves', 'weight'].includes(cmd) || (!cmd && parseKg(text) !== null))) {
    const isCmd = !!cmd;
    const kg = parseKg(isCmd ? args.join(' ') : text);
    let awaiting = isCmd;
    if (!isCmd) {
      const hs = await prisma.healthSettings.findUnique({ where: { userId: link.userId }, select: { weightAwaitDay: true } });
      awaiting = !!hs?.weightAwaitDay && hs.weightAwaitDay >= shiftDay(todayKey(), -1);
    }
    if (awaiting) {
      if (kg === null) return send(chatId, lang === 'ru' ? '⚖️ Напишите вес, например: <code>/vazn 72.5</code>' : '⚖️ Вазнро нависед, масалан: <code>/vazn 72.5</code>');
      const b = await logWeight(link.userId, kg);
      const ch = b.change30;
      const lines = [
        lang === 'ru' ? `⚖️ Записано: <b>${kg} кг</b>` : `⚖️ Сабт шуд: <b>${kg} кг</b>`,
        ch !== null && ch !== 0 ? (lang === 'ru' ? `За месяц: ${ch > 0 ? '+' : ''}${ch} кг` : `Дар як моҳ: ${ch > 0 ? '+' : ''}${ch} кг`) : '',
        b.goal ? (lang === 'ru' ? `🎯 До цели: ${Math.round((kg - b.goal) * 10) / 10} кг` : `🎯 То ҳадаф: ${Math.round((kg - b.goal) * 10) / 10} кг`) : '',
        b.bmi ? `BMI: ${b.bmi}` : '',
      ].filter(Boolean);
      return send(chatId, lines.join('\n'));
    }
  }

  // 🤖 /ai савол дар бораи пул
  if (link.step === 'done' && ['ai', 'yordam'].includes(cmd)) {
    const q = args.join(' ').trim();
    if (!moneyChatEnabled()) return send(chatId, lang === 'ru' ? '🤖 AI пока не включён.' : '🤖 AI ҳоло фаъол нест.');
    if (!q)
      return send(
        chatId,
        lang === 'ru'
          ? '🤖 <b>Спросите о своих деньгах</b>\n\nНапример:\n<code>/ai куда ушли деньги в этом месяце?</code>\n<code>/ai как накопить 500 сомони?</code>'
          : '🤖 <b>Дар бораи пулатон пурсед</b>\n\nМасалан:\n<code>/ai ин моҳ пулам ба куҷо рафт?</code>\n<code>/ai чӣ тавр 500 сомонӣ ҷамъ кунам?</code>',
      );
    if (!(await proOk(link.userId))) return send(chatId, proRequiredMessage(lang));
    await send(chatId, lang === 'ru' ? '🤖 Думаю…' : '🤖 Фикр мекунам…');
    try {
      const a = await askMoney(link.userId, [{ role: 'user', content: q.slice(0, 2000) }], lang);
      return send(chatId, `🤖 ${esc(a)}`);
    } catch (e) {
      console.error('[telegram] ai chat failed', e);
      return send(chatId, lang === 'ru' ? '😕 Не удалось получить ответ.' : '😕 Ҷавоб гирифта нашуд.');
    }
  }

  // 🍽 Рӯзномаи хӯрок: /khurdam … ё ҷавоб ба саволи шом
  const diaryCmd = ['khurdam', 'xurdam', 'diary'].includes(cmd);
  if (link.step === 'done' && (diaryCmd || (!cmd && !text.startsWith('?')))) {
    const hs = diaryCmd ? null : await prisma.healthSettings.findUnique({ where: { userId: link.userId }, select: { foodAwaitDay: true } });
    const today = todayKey();
    const awaiting = !!hs?.foodAwaitDay && (hs.foodAwaitDay === today || hs.foodAwaitDay === shiftDay(today, -1));
    if (diaryCmd || (awaiting && !parseQuickEntry(text))) {
      const body = diaryCmd ? args.join(' ').trim() : text;
      if (!foodEnabled()) return send(chatId, lang === 'ru' ? '🍽 AI-помощник пока не включён.' : '🍽 AI-и саломатӣ ҳоло фаъол нест.');
      if (!body) return send(chatId, foodAskText(lang, []));
      await send(chatId, lang === 'ru' ? '🍽 Смотрю, что вы ели…' : '🍽 Мебинам, ки чӣ хӯрдед…');
      try {
        const day = diaryCmd ? today : hs!.foodAwaitDay!;
        const d = await evaluateDiary(link.userId, body, lang, day);
        return send(chatId, foodToTelegram(d.result, lang, esc) + '\n' + diaryFooter(d, lang));
      } catch (e) {
        console.error('[telegram] diary failed', e);
        return send(chatId, lang === 'ru' ? '😕 Не удалось проверить. Напишите ещё раз.' : '😕 Санҷида нашуд. Боз нависед.');
      }
    }
  }

  // 🥗 «? ранги маснуӣ зарар дорад» ё /khurok … → AI-и саломатӣ
  const foodCmd = ['khurok', 'xurok', 'food', 'salomati'].includes(cmd);
  if (link.step === 'done' && (foodCmd || (!cmd && text.startsWith('?')))) {
    const q = foodCmd ? args.join(' ') : text.replace(/^\?+/, '').trim();
    if (!foodEnabled()) return send(chatId, lang === 'ru' ? '🥗 AI-помощник пока не включён.' : '🥗 AI-и саломатӣ ҳоло фаъол нест.');
    if (!q)
      return send(
        chatId,
        lang === 'ru'
          ? '🥗 <b>Спросите о еде</b>\n\nНапишите: <code>? вредны ли искусственные красители</code>\nили отправьте фото состава с подписью <code>?</code>'
          : '🥗 <b>Дар бораи хӯрок пурсед</b>\n\nНависед: <code>? ранги маснуӣ зарар дорад</code>\nё сурати таркиби маҳсулотро бо навиштаи <code>?</code> фиристед',
      );
    return foodReply(chatId, lang, q, undefined, link.userId);
  }

  // Саволи даромади моҳона (бе фармон)
  if (!cmd && link.step === 'monthly_income') {
    const amount = parseUserAmount(text);
    if (!amount) return send(chatId, t.badAmount, { reply_markup: skipKeyboard(lang) });
    await prisma.telegramLink.update({ where: { id: link.id }, data: { monthlyIncome: amount } });
    return finishOnboarding(chatId, link.userId, lang);
  }
  if (!cmd && link.step === 'income_source') {
    return send(chatId, t.askSource, { reply_markup: sourceKeyboard(lang) });
  }

  // Нархи маҳсулоти рӯйхати харид (баъд аз пахши тугмаи 🛒)
  if (!cmd && link.pendingAction) {
    let pa: { kind?: string; id?: string; at?: number } = {};
    try {
      pa = JSON.parse(link.pendingAction);
    } catch {
      /* холӣ */
    }
    const price = pa.kind === 'shop' && Date.now() - (pa.at ?? 0) < 30 * 60_000 ? parseUserAmount(text.replace(/\s*(смн|сомонӣ|сомони|см)\.?$/i, '')) : null;
    if (pa.kind === 'shop' && pa.id && price) {
      await prisma.telegramLink.update({ where: { id: link.id }, data: { pendingAction: null } });
      const r = await buyShopItem(link.userId, pa.id, price);
      if (r?.tx) {
        await send(chatId, t.shopBought(r.item.name, fmt(r.tx.amount, r.tx.currency)), { reply_markup: { inline_keyboard: [[{ text: t.undo, callback_data: `undo:${r.tx.id}` }]] } });
        await checkSpendingAlert(link.userId).catch(() => undefined);
        const left = await prisma.shopItem.count({ where: { userId: link.userId, done: false } });
        if (!left) await send(chatId, t.shopAllDone);
        else {
          const m = await shopMessage(link.userId, lang);
          await send(chatId, m.text, m.markup ? { reply_markup: m.markup } : {});
        }
      }
      return;
    }
  }

  // «Х:50:роҳкиро», «Д:3000:маош», «К:200:Алӣ» — формати ҳарфӣ
  if (!cmd) {
    const le = parseLetterEntry(text);
    if (le && le.type !== 'DEBT') return quickAdd(chatId, link.userId, lang, { type: le.type, amount: le.amount, text: le.text });
    if (le && le.type === 'DEBT') {
      await prisma.telegramLink.update({
        where: { id: link.id },
        data: { pendingAction: JSON.stringify({ kind: 'debt', amount: le.amount, text: le.text, at: Date.now() }) },
      });
      const ctx = await getUserContext(link.userId);
      return send(chatId, t.debtAsk(fmt(le.amount, ctx.base), le.text), {
        reply_markup: { inline_keyboard: [[{ text: t.debtLentBtn, callback_data: 'dbt:LENT' }], [{ text: t.debtBorrowedBtn, callback_data: 'dbt:BORROWED' }]] },
      });
    }
  }

  // "50 хӯрок", "+3000 маош" — сабти зуд
  if (!cmd) {
    const entry = parseQuickEntry(text);
    if (entry) return quickAdd(chatId, link.userId, lang, entry);
    // 💬 Матни нофаҳмо: агар админ ба корбар наздикӣ навишта бошад — ин ҷавоб ба ӯст
    const sc = await import('../supportChat.js');
    if (text.trim().length >= 2 && (await sc.recentAdminMessage(link.userId, 7))) {
      const r = await sc.userReply(link.userId, text, 'telegram');
      if (r && 'limited' in r) return send(chatId, lang === 'ru' ? '⏳ Слишком много сообщений — напишите чуть позже.' : '⏳ Паёмҳо зиёд — каме баъдтар нависед.');
      if (r) return send(chatId, lang === 'ru' ? '✅ Сообщение отправлено в Ganj. Ответ придёт сюда.' : '✅ Паёми шумо ба Ganj рафт. Ҷавоб ба ҳамин ҷо меояд.');
    }
    return send(
      chatId,
      `${t.unknown}\n\n${t.quickHint}\n\n${lang === 'ru' ? '💬 Написать в поддержку: <code>/savol ваш вопрос</code>' : '💬 Ба дастгирӣ навиштан: <code>/savol саволи шумо</code>'}`,
      { reply_markup: menuKeyboard(lang) },
    );
  }

  // 💬 /savol матн — паём ба соҳиби Ganj (дастгирӣ)
  if (['savol', 'support', 'yordam', 'vopros'].includes(cmd)) {
    const q = args.join(' ').trim();
    if (!q) return send(chatId, lang === 'ru' ? '💬 Напишите вопрос после команды, например:\n<code>/savol Как удалить долг?</code>' : '💬 Саволро баъди фармон нависед, масалан:\n<code>/savol Қарзро чӣ тавр нест кунам?</code>');
    const { userReply } = await import('../supportChat.js');
    const r = await userReply(link.userId, q, 'telegram');
    if (r && 'limited' in r) return send(chatId, lang === 'ru' ? '⏳ Слишком много сообщений — напишите чуть позже.' : '⏳ Паёмҳо зиёд — каме баъдтар нависед.');
    return send(chatId, lang === 'ru' ? '✅ Вопрос отправлен в Ganj. Ответ придёт сюда.' : '✅ Саволи шумо ба Ganj рафт. Ҷавоб ба ҳамин ҷо меояд.');
  }

  switch (cmd) {
    case 'start':
    case 'help':
      return send(chatId, t.help, { reply_markup: menuKeyboard(lang) });
    case 'more':
      return send(chatId, lang === 'ru' ? '☰ <b>Ещё</b> — выберите:' : '☰ <b>Боз</b> — интихоб кунед:', { reply_markup: moreKeyboard(lang) });
    case 'balance':
      return send(chatId, await balanceMessage(link.userId, lang), { reply_markup: menuKeyboard(lang) });
    case 'photos': {
      const n = await sendDayPhotos(chatId, link.userId, todayKey(), lang);
      if (!n) return send(chatId, t.photosNone);
      return;
    }
    case 'debts':
      return send(chatId, await debtsMessage(link.userId, lang), { reply_markup: menuKeyboard(lang) });
    case 'today': {
      const d = await computeDay(link.userId, todayKey());
      return send(chatId, dailyMessage({ ...d, month: undefined }, lang), { reply_markup: menuKeyboard(lang) });
    }
    case 'month': {
      const d = await computeDay(link.userId, todayKey());
      const cmp = await comparePeriods(link.userId, `${d.day.slice(0, 7)}-01`, d.day);
      return send(
        chatId,
        [
          monthMessage(d.day.slice(0, 7), d.month, d.monthExpenseByCategory, lang),
          '',
          ...comparisonBlock(cmp.cur.summary, cmp.prev.summary, cmp.changes, t.vsSameDays, t.periodMonth, lang),
        ].join('\n'),
      );
    }
    case 'limit': {
      if (!args[0]) {
        const d = await computeDay(link.userId, todayKey());
        return send(chatId, t.limitNow(d.limit ? `${d.limit.value} смн` : null, d.limit?.basis ?? null));
      }
      if (/^(auto|авто|худкор)$/i.test(args[0])) {
        await prisma.telegramLink.update({ where: { id: link.id }, data: { dailyLimit: null } });
        const d = await computeDay(link.userId, todayKey());
        return send(chatId, t.limitAuto(d.limit ? `${d.limit.value} смн` : null));
      }
      const amount = parseUserAmount(args.join(''));
      if (!amount) return send(chatId, t.badAmount);
      await prisma.telegramLink.update({ where: { id: link.id }, data: { dailyLimit: amount, lastAlertDay: null } });
      return send(chatId, t.limitSet(`${amount} смн`));
    }
    case 'daily': {
      const on = !link.notifyDaily;
      await prisma.telegramLink.update({ where: { id: link.id }, data: { notifyDaily: on } });
      return send(chatId, on ? t.dailyOn : t.dailyOff);
    }
    case 'code':
    case 'kod':
    case 'reset': {
      // Коди барқарорсозии парол рост дар Telegram (бе ворид кардани логин дар сайт)
      const u = await prisma.user.findUniqueOrThrow({ where: { id: link.userId }, select: { email: true, phone: true } });
      const code = await issueResetCode(link.userId);
      const logins = [u.phone, u.email].filter((x): x is string => !!x);
      await send(chatId, t.resetBotCode(code, RESET_CODE_TTL_MIN, logins));
      if (!u.phone) await send(chatId, t.askPhone, { reply_markup: phoneKeyboard(lang) });
      return;
    }
    case 'app':
    case 'open': {
      const url = `${(process.env.RENDER_EXTERNAL_URL || config.appUrl).replace(/\/$/, '')}/today`;
      if (!/^https:\/\//.test(url)) return send(chatId, url);
      return send(chatId, t.appOpen, { reply_markup: { inline_keyboard: [[{ text: t.appBtn, web_app: { url } }]] } });
    }
    case 'qadam':
    case 'steps': {
      const n = Math.round(Number(args.join('').replace(/[\s,]/g, '')));
      if (!args.length || !Number.isFinite(n) || n < 0 || n > 200_000) return send(chatId, t.stepsAsk);
      const u = await prisma.user.findUniqueOrThrow({ where: { id: link.userId }, select: { language: true } });
      const { recordSteps } = await import('../../routes/integrations.js');
      const r = await recordSteps(link.userId, u.language, n);
      return send(chatId, r.done.length ? t.stepsSavedDone(r.value) : t.stepsSaved(r.value));
    }
    case 'medal':
    case 'awards': {
      const { evaluateAndNotify } = await import('../achievements.js');
      const r = await evaluateAndNotify(link.userId);
      const got = r.list.filter((a) => a.unlockedAt);
      const head = lang === 'ru' ? `🏆 <b>Награды: ${got.length} из ${r.list.length}</b>` : `🏆 <b>Медалҳо: ${got.length} аз ${r.list.length}</b>`;
      const lines = r.list.map((a) => `${a.unlockedAt ? a.icon : '🔒'} ${esc(a.title[lang])}${a.unlockedAt ? '' : ` — ${a.progress}/${a.target}`}`);
      return send(chatId, [head, '', ...lines].join('\n'));
    }
    case 'odat':
    case 'habits': {
      const m = await habitsMessage(link.userId, lang);
      return send(chatId, m.text, m.markup ? { reply_markup: m.markup } : {});
    }
    case 'list':
    case 'xarid':
    case 'shop': {
      if (args.length) {
        const added = await addShopItems(link.userId, args.join(' '));
        if (added.length) await send(chatId, t.shopAdded(added));
      }
      const m = await shopMessage(link.userId, lang);
      return send(chatId, m.text, m.markup ? { reply_markup: m.markup } : {});
    }
    case 'ruzho':
    case 'events':
      return send(chatId, await eventsMessage(link.userId, lang));
    case 'ob':
    case 'water': {
      const log = await addWater(link.userId);
      const h = await prisma.healthSettings.findUnique({ where: { userId: link.userId } });
      return send(chatId, t.waterSaved(log.count, h?.waterGoal ?? 8));
    }
    case 'dori':
    case 'doru':
    case 'meds': {
      const m = await medsMessage(link.userId, lang);
      return send(chatId, m.text, m.markup ? { reply_markup: m.markup } : {});
    }
    case 'sol':
    case 'year': {
      const { yearReview } = await import('../reports.js');
      const now = Number(todayKey().slice(0, 4));
      const y = Number(args[0]) >= 2000 && Number(args[0]) <= now ? Number(args[0]) : new Date().getMonth() === 0 ? now - 1 : now;
      const r = await yearReview(link.userId, y);
      const ru = lang === 'ru';
      const P = { master: ru ? '🏆 Мастер накоплений' : '🏆 Устоди пасандоз', saver: ru ? '💎 Мудрый экономист' : '💎 Сарфакори доно', balanced: ru ? '⚖️ Хранитель баланса' : '⚖️ Мувозинатнигоҳдор', spender: ru ? '🔥 Яркая жизнь' : '🔥 Ҳаёти пурҷӯш', starter: ru ? '🌱 Начало пути' : '🌱 Оғози роҳ' }[r.persona];
      const m = (v: string) => `${Number(v).toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ${r.base}`;
      const lines = [
        ru ? `🎆 <b>${y} год одним взглядом</b>` : `🎆 <b>Соли ${y} дар як нигоҳ</b>`,
        '',
        `↗ ${ru ? 'Доход' : 'Даромад'}: <b>${m(r.summary.income)}</b>`,
        `↘ ${ru ? 'Расходы' : 'Хароҷот'}: <b>${m(r.summary.expense)}</b>`,
        `${Number(r.summary.net) >= 0 ? '💰' : '⚠️'} ${ru ? 'Итог' : 'Натиҷа'}: <b>${m(r.summary.net)}</b>${r.savingsRate !== null ? ` (${r.savingsRate}%)` : ''}`,
        r.topCategories[0] ? `🥇 ${ru ? 'Больше всего' : 'Бештар'}: ${esc(r.topCategories[0].name)} — ${m(r.topCategories[0].amount)}` : '',
        r.biggest ? `🛍 ${ru ? 'Крупнейшая покупка' : 'Хариди калонтарин'}: ${m(r.biggest.amount)}${r.biggest.note ? ` (${esc(r.biggest.note)})` : ''}` : '',
        `🟢 ${r.noSpendDays} ${ru ? 'дней без расходов' : 'рӯз бе хароҷот'} · 🔥 ${r.longestStreak} ${ru ? 'дней подряд' : 'рӯз пай дар пай'}`,
        '',
        `${ru ? 'Твой титул' : 'Унвони ту'}: <b>${P}</b>`,
      ].filter((x, i, a) => x !== '' || (a[i - 1] ?? '') !== '');
      const url = `${(process.env.RENDER_EXTERNAL_URL || config.appUrl).replace(/\/$/, '')}/year?year=${y}`;
      const markup = /^https:\/\//.test(url) ? { reply_markup: { inline_keyboard: [[{ text: ru ? '▶ Смотреть сторис' : '▶ Тамошои сторис', web_app: { url } }]] } } : undefined;
      return send(chatId, lines.join('\n'), markup);
    }
    case 'pul':
    case 'spend': {
      return send(chatId, planMessage(await spendPlan(link.userId), lang));
    }
    case 'budget':
    case 'budgets': {
      const st = await budgetStatus(link.userId);
      if (!st.budgets.length) return send(chatId, t.budgetsEmpty);
      const f = (v: string) => fmt(v, st.base);
      return send(chatId, [t.budgetsTitle, '', ...st.budgets.map((b) => t.budgetLine(b.name, f(b.spent), f(b.amount), b.pct))].join('\n'));
    }
    case 'advice': {
      const a = await monthAdvice(link.userId);
      const head = `🗓 ${monthName(a.month, lang)}${a.partial ? ' (…)' : ''}: 💰 ${fmt(a.income, a.base)} · 💸 ${fmt(a.expense, a.base)}`;
      return send(chatId, [head, '', ...adviceBlock(a, a.base, lang)].join('\n'));
    }
    case 'goal':
    case 'goals':
      return send(chatId, await goalCommand(link.userId, lang, args));
    case 'routine':
    case 'routines': {
      if (!args.length) return send(chatId, await routinesMessage(link.userId, lang));
      const r = await addRoutineFromText(link.userId, args.join(' '));
      if (!r) return send(chatId, t.routineBad);
      return send(chatId, t.routineAdded(r.title, r.arriveTime, r.leaveTime));
    }
    case 'stop':
      await prisma.telegramLink.delete({ where: { id: link.id } });
      return send(chatId, t.unlinked);
    default:
      return send(chatId, t.unknown);
  }
}


const FOOD_RE = /^(\?|санҷ|санч|хӯрок|хурок|зарар|проверь|вредно|food|калория|калори|ккал|kcal|calories)\s*/i;

async function foodReply(chatId: string, lang: 'tg' | 'ru', text: string, image?: { data: Buffer; mime: string }, userId?: string) {
  if (userId && !(await proOk(userId))) return send(chatId, proRequiredMessage(lang));
  await send(chatId, lang === 'ru' ? '🥗 Проверяю…' : '🥗 Месанҷам…');
  try {
    const r = await checkFood({ text: text || undefined, image, lang });
    return send(chatId, foodToTelegram(r, lang, esc));
  } catch (e) {
    console.error('[telegram] food failed', e);
    return send(chatId, lang === 'ru' ? '😕 Не удалось получить ответ. Попробуйте ещё раз.' : '😕 Ҷавоб гирифта нашуд. Боз кӯшиш кунед.');
  }
}


function foodAskText(lang: 'tg' | 'ru', buys: { time: string; what: string }[]) {
  const ru = lang === 'ru';
  const lines = [
    ru ? '🍽 <b>Что вы сегодня ели?</b>' : '🍽 <b>Имрӯз чӣ хӯрдед?</b>',
    ru ? 'Напишите время и еду одним сообщением, например:' : 'Соат ва хӯрокро дар як паём нависед, масалан:',
    ru ? '<code>08:00 хлеб, чай\n13:00 плов, кола\n19:00 чипсы</code>' : '<code>08:00 нон, чой\n13:00 палов, кола\n19:00 чипс</code>',
  ];
  if (buys.length) {
    lines.push('', ru ? '🛒 Сегодня вы покупали:' : '🛒 Имрӯз харидед:');
    for (const b of buys.slice(0, 10)) lines.push(`• ${b.time} ${esc(b.what)}`);
  }
  lines.push('', ru ? '🤖 AI оценит день: вредное — «лучше не есть», много вредного — минус очки и медаль.' : '🤖 AI рӯзро баҳо медиҳад: зарарнок — «нахӯред», бисёр зарарнок — хол ва медал минус.');
  return lines.join('\n');
}

/** Ҳар дақиқа: шом (бо пешфарз 22:00) «Имрӯз чӣ хӯрдед?» — як бор дар рӯз */
export async function sendFoodAsks(now = new Date()) {
  if (!telegramEnabled() || !foodEnabled()) return { sent: 0 };
  // қисм-қисм — ин кор ҳар дақиқа иҷро мешавад
  async function* foodLinks() {
    let last = '';
    for (;;) {
      const page = await prisma.telegramLink.findMany({
        where: { step: 'done', id: { gt: last } },
        orderBy: { id: 'asc' },
        take: 500,
        select: { id: true, chatId: true, userId: true, user: { select: { language: true, health: true } } },
      });
      yield* page;
      if (page.length < 500) return;
      last = page[page.length - 1].id;
    }
  }
  let sent = 0;
  for await (const l of foodLinks()) {
    const h = l.user.health ?? { foodOn: true, foodTime: '22:00', lastFoodAskDay: null };
    const day = foodAskDue(h, now);
    if (!day) continue;
    if (await prisma.foodLog.findUnique({ where: { userId_day: { userId: l.userId, day } } })) continue;
    const claimed = l.user.health
      ? (await prisma.healthSettings.updateMany({
          where: { userId: l.userId, OR: [{ lastFoodAskDay: null }, { lastFoodAskDay: { not: day } }] },
          data: { lastFoodAskDay: day, foodAwaitDay: day },
        })).count
      : (await prisma.healthSettings.createMany({ data: [{ userId: l.userId, lastFoodAskDay: day, foodAwaitDay: day }], skipDuplicates: true })).count;
    if (claimed !== 1) continue;
    const lang: Lang = l.user.language === 'ru' ? 'ru' : 'tg';
    const buys = await todayPurchases(l.userId, day);
    await send(l.chatId, foodAskText(lang, buys)).then(
      () => sent++,
      (e) => console.error('[telegram] food ask', e),
    );
  }
  return { sent };
}


/** 📈 Пешгӯӣ: «бо ин суръат пул то 20-ум тамом мешавад» */
export function forecastLine(p: Extract<Awaited<ReturnType<typeof spendPlan>>, { enabled: true }>, lang: Lang) {
  const ru = lang === 'ru';
  const fc = p.forecast;
  const f = (v: string) => fmt(v, p.base);
  if (!fc.runoutDay) {
    if (Number(fc.avgDaily) <= 0) return ru ? '📈 Мало данных для прогноза.' : '📈 Барои пешгӯӣ маълумот кам аст.';
    return ru
      ? `📈 Прогноз: при ваших тратах (~${f(fc.avgDaily)}/день) денег <b>хватит до зарплаты</b> 👍`
      : `📈 Пешгӯӣ: бо хароҷоти ҳозира (~${f(fc.avgDaily)}/рӯз) пул <b>то маош мерасад</b> 👍`;
  }
  const [, m, d] = fc.runoutDay.split('-');
  return ru
    ? `⚠️ <b>Прогноз: деньги закончатся ~${d}.${m}</b> (тратите ~${f(fc.avgDaily)}/день).\n💡 Тратьте на ${f(fc.cutPerDay)} в день меньше — и хватит до зарплаты.`
    : `⚠️ <b>Пешгӯӣ: пул ~${d}.${m} тамом мешавад</b> (рӯзе ~${f(fc.avgDaily)} сарф мекунед).\n💡 Рӯзе ${f(fc.cutPerDay)} камтар сарф кунед — то маош мерасад.`;
}


/* ------------------------------ 👨‍👩‍👧 Оила ------------------------------ */

/** Даъват: коди яккаратаи 7-рӯза */
export async function createFamilyInvite(ownerId: string, name: string) {
  const code = crypto.randomBytes(15).toString('base64url');
  const m = await prisma.familyMember.create({
    data: { ownerId, name: name.slice(0, 40), codeHash: hash(code), expiresAt: new Date(Date.now() + 7 * 24 * 3600_000) },
  });
  return { id: m.id, code };
}

async function joinFamily(chatId: string, code: string) {
  const inv = await prisma.familyMember.findUnique({ where: { codeHash: hash(code) } });
  if (!inv || !inv.expiresAt || inv.expiresAt < new Date()) return send(chatId, '⏳ Даъват кӯҳна шуд ё нодуруст аст. Аз соҳиби ҳисоб даъвати нав пурсед.\n\nПриглашение устарело — попросите новое.');
  const lang = await userLang(inv.ownerId);
  if (await prisma.telegramLink.findUnique({ where: { chatId } }))
    return send(chatId, lang === 'ru' ? '⚠️ Этот Telegram уже подключён к своему аккаунту Ganj.' : '⚠️ Ин Telegram аллакай ба ҳисоби худаш дар Ganj пайваст аст.');
  await prisma.familyMember.deleteMany({ where: { chatId } });
  await prisma.familyMember.update({ where: { id: inv.id }, data: { chatId, codeHash: null, expiresAt: null } });
  const owner = await prisma.user.findUniqueOrThrow({ where: { id: inv.ownerId }, select: { name: true, telegram: { select: { chatId: true } } } });
  await send(
    chatId,
    lang === 'ru'
      ? `👋 Привет, <b>${esc(inv.name)}</b>! Вы в семейном счёте <b>${esc(owner.name)}</b>.\n\nПишите расходы так: <code>50 хлеб</code>, доходы: <code>+500 зарплата</code>.\n${esc(owner.name)} увидит каждую запись.`
      : `👋 Салом, <b>${esc(inv.name)}</b>! Шумо дар ҳисоби оилаи <b>${esc(owner.name)}</b> ҳастед.\n\nХароҷотро ҳамин тавр нависед: <code>50 нон</code>, даромад: <code>+500 маош</code>.\n${esc(owner.name)} ҳар сабтро мебинад.`,
  );
  if (owner.telegram) await send(owner.telegram.chatId, lang === 'ru' ? `👨‍👩‍👧 <b>${esc(inv.name)}</b> присоединился(-ась) к семейному счёту.` : `👨‍👩‍👧 <b>${esc(inv.name)}</b> ба ҳисоби оила ҳамроҳ шуд.`).catch(() => undefined);
}

async function familyMessage(chatId: string, fam: { id: string; ownerId: string; name: string }, text: string) {
  if ((await prisma.user.findUnique({ where: { id: fam.ownerId }, select: { deletedAt: true } }))?.deletedAt) return send(chatId, '⛔ Ин ҳисоби оилавӣ дигар фаъол нест.');
  const lang = await userLang(fam.ownerId);
  if (/^\/(oila|family)\b/i.test(text.trim())) return send(chatId, familyBoardText(await familyBoard(fam.ownerId, 'this'), lang, 'now'));
  const entry = parseQuickEntry(text);
  if (!entry)
    return send(chatId, lang === 'ru' ? '✍️ Напишите сумму и что купили: <code>50 хлеб</code> или <code>+500 зарплата</code>' : '✍️ Маблағ ва чиро нависед: <code>50 нон</code> ё <code>+500 маош</code>');
  const who = `👤 ${fam.name}`;
  await quickAdd(chatId, fam.ownerId, lang, { ...entry, text: [entry.text, `(${who})`].filter(Boolean).join(' ').slice(0, 200) }, undefined, fam.id);
  const owner = await prisma.telegramLink.findUnique({ where: { userId: fam.ownerId } });
  if (owner)
    await send(owner.chatId, `${esc(who)}: ${entry.type === 'INCOME' ? '+' : '−'}${entry.amount}${entry.text ? ` · ${esc(entry.text)}` : ''}`).catch(() => undefined);
}


/** Ҳар дақиқа: ⚖️ якшанбе вазн, 🏋️ машқи рӯзона */
export async function sendBodyReminders(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  const list = await prisma.healthSettings.findMany({
    where: { OR: [{ weightAskOn: true }, { workoutOn: true }, { prayerOn: true }], user: { telegram: { isNot: null } } },
    include: { user: { select: { language: true, telegram: true } } },
  });
  let sent = 0;
  for (const h of list) {
    const link = h.user.telegram;
    if (!link) continue;
    const lang: Lang = h.user.language === 'ru' ? 'ru' : 'tg';
    const wd = weightAskDue(h, now);
    if (wd) {
      const ok = await prisma.healthSettings.updateMany({ where: { id: h.id, OR: [{ lastWeightAskDay: null }, { lastWeightAskDay: { not: wd } }] }, data: { lastWeightAskDay: wd, weightAwaitDay: wd } });
      if (ok.count === 1)
        await send(link.chatId, lang === 'ru' ? '⚖️ <b>Доброе утро! Сколько вы весите сегодня?</b>\nНапишите число, например: <code>72.5</code>' : '⚖️ <b>Субҳ ба хайр! Имрӯз вазнатон чанд аст?</b>\nРақамро нависед, масалан: <code>72.5</code>').then(() => sent++, (e) => console.error('[telegram] weight', e));
    }
    if (h.prayerOn) {
      const pd = prayerDue(now, h.lastPrayerKey);
      if (pd) {
        const ok = await prisma.healthSettings.updateMany({ where: { id: h.id, OR: [{ lastPrayerKey: null }, { lastPrayerKey: { not: pd.key } }] }, data: { lastPrayerKey: pd.key } });
        if (ok.count === 1) {
          const n = PRAYER_NAMES[pd.prayer];
          await send(link.chatId, lang === 'ru' ? `${n.icon} <b>Время намаза: ${n.ru}</b> — ${pd.time}` : `${n.icon} <b>Вақти намози ${n.tg}</b> — ${pd.time}`).then(() => sent++, (e) => console.error('[telegram] prayer', e));
        }
      }
    }
    const kd = workoutDue(h, now);
    if (kd) {
      const ok = await prisma.healthSettings.updateMany({ where: { id: h.id, OR: [{ lastWorkoutDay: null }, { lastWorkoutDay: { not: kd } }] }, data: { lastWorkoutDay: kd } });
      if (ok.count === 1)
        await send(link.chatId, workoutText(kd, lang), { reply_markup: { inline_keyboard: [[{ text: lang === 'ru' ? '✅ Сделал' : '✅ Иҷро кардам', callback_data: 'wk:done' }]] } }).then(() => sent++, (e) => console.error('[telegram] workout', e));
    }
  }
  return { sent };
}


const kidLine = (lang: Lang) => (k: Awaited<ReturnType<typeof kidsList>>[number]) =>
  `${k.icon} <b>${esc(k.name)}</b>: ${fmt(k.balance, k.currency)}${k.goalAmount ? ` · 🎯 ${esc(k.goalTitle ?? '')} ${k.goalPct}%` : ''}`;

function kidGoalText(k: { icon: string; name: string; goalTitle: string | null; goalAmount: string | null; currency: 'TJS' | 'USD' | 'RUB' }, lang: Lang) {
  return lang === 'ru'
    ? `🎉🏆 <b>${esc(k.name)} накопил(а) на цель!</b>\n${k.icon} «${esc(k.goalTitle ?? '')}» — ${fmt(k.goalAmount ?? '0', k.currency)}. Поздравьте!`
    : `🎉🏆 <b>${esc(k.name)} барои ҳадаф пул ҷамъ кард!</b>\n${k.icon} «${esc(k.goalTitle ?? '')}» — ${fmt(k.goalAmount ?? '0', k.currency)}. Табрик кунед!`;
}

/** Ҳар ҳафта: пули ҷайбӣ худкор → баланси кӯдак + хароҷоти волидайн + хабар дар Telegram */
export async function sendKidAllowances(now = new Date()) {
  const kids = await prisma.kid.findMany({ where: { allowance: { gt: 0 }, owner: { deletedAt: null } } });
  let sent = 0;
  for (const k of kids) {
    const day = allowanceDue(k, now);
    if (!day) continue;
    const claimed = await prisma.kid.updateMany({ where: { id: k.id, OR: [{ lastAllowanceKey: null }, { lastAllowanceKey: { not: day } }] }, data: { lastAllowanceKey: day } });
    if (claimed.count !== 1) continue;
    const lang = await userLang(k.ownerId);
    const ru = lang === 'ru';
    const r = await kidTx(k.ownerId, k.id, k.allowance!, ru ? 'Карманные на неделю' : 'Пули ҳафтаина');
    if (!r) continue;
    // Барои волидайн — хароҷот аз ҳисоби ҳамон асъор
    const account = await prisma.account.findFirst({ where: { userId: k.ownerId, archived: false, currency: k.currency }, orderBy: [{ type: 'asc' }, { createdAt: 'asc' }] });
    if (account) {
      const cats = await prisma.category.findMany({ where: { userId: k.ownerId, kind: 'EXPENSE' } });
      const cat = cats.find((c) => /кӯдак|кудак|дет|оила|семь/i.test(c.name));
      await prisma.transaction.create({
        data: { userId: k.ownerId, accountId: account.id, type: 'EXPENSE', amount: k.allowance!, currency: k.currency, categoryId: cat?.id ?? null, occurredAt: now, paymentMethod: account.type === 'CASH' ? 'CASH' : account.type === 'BANK' ? 'BANK' : 'CARD', purpose: `${ru ? 'Карманные' : 'Пули ҷайбӣ'}: ${k.name}`.slice(0, 200), note: 'Auto' },
      });
    }
    if (telegramEnabled()) {
      const link = await prisma.telegramLink.findUnique({ where: { userId: k.ownerId } });
      if (link) {
        await send(link.chatId, `👶 ${ru ? 'Карманные' : 'Пули ҷайбӣ'} — ${k.icon} <b>${esc(k.name)}</b>: +${fmt(String(k.allowance), k.currency)}\n💰 ${ru ? 'Баланс' : 'Баланс'}: <b>${fmt(r.kid.balance, r.kid.currency)}</b>${r.kid.goalAmount ? `\n🎯 «${esc(r.kid.goalTitle ?? '')}»: ${r.kid.goalPct}%` : ''}`).then(() => sent++, (e) => console.error('[telegram] kid', e));
        if (r.goalJustReached) await send(link.chatId, kidGoalText(r.kid, lang)).catch(() => undefined);
      }
    }
  }
  return { sent };
}


export function familyBoardText(b: Awaited<ReturnType<typeof familyBoard>>, lang: Lang, title: 'week' | 'now') {
  const ru = lang === 'ru';
  const medal = ['🥇', '🥈', '🥉'];
  const head = title === 'week' ? (ru ? '🏁 <b>Семейное соревнование — итоги недели</b>' : '🏁 <b>Мусобиқаи оила — ҷамъбасти ҳафта</b>') : ru ? '🏁 <b>Семейное соревнование — эта неделя</b>' : '🏁 <b>Мусобиқаи оила — ҳамин ҳафта</b>';
  const lines = [head, `${b.from.slice(8)}.${b.from.slice(5, 7)} — ${b.to.slice(8)}.${b.to.slice(5, 7)}`, ''];
  b.rows.forEach((r, i) => lines.push(`${medal[i] ?? '▫️'} <b>${esc(r.name)}</b>: ${r.count} ${ru ? 'зап.' : 'сабт'} · ${fmt(r.spent, b.base)}`));
  lines.push('');
  if (b.saver) lines.push(`🏆 ${ru ? 'Экономный недели' : 'Сарфакори ҳафта'}: <b>${esc(b.saver)}</b>`);
  if (b.writer) lines.push(`✍️ ${ru ? 'Самый активный' : 'Фаъолтарин'}: <b>${esc(b.writer)}</b>`);
  if (!b.saver) lines.push(ru ? 'Записывайте траты всей семьёй — в понедельник объявим победителей!' : 'Хароҷотро бо тамоми оила нависед — душанбе ғолибонро эълон мекунем!');
  return lines.join('\n');
}

/** Душанбе 10:00: ҷамъбасти мусобиқаи оила ба соҳиб ва ҳамаи аъзо */
export async function sendFamilyBoards(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  const c = localClock(now);
  if (c.weekday !== '1' || c.minutes < 10 * 60) return { sent: 0, waiting: true };
  const owners = await prisma.user.findMany({
    where: { family: { some: { chatId: { not: null } } }, OR: [{ lastFamilyWeekKey: null }, { lastFamilyWeekKey: { not: c.day } }] },
    select: { id: true, language: true, telegram: { select: { chatId: true } }, family: { where: { chatId: { not: null } }, select: { chatId: true } } },
  });
  let sent = 0;
  for (const o of owners) {
    const ok = await prisma.user.updateMany({ where: { id: o.id, OR: [{ lastFamilyWeekKey: null }, { lastFamilyWeekKey: { not: c.day } }] }, data: { lastFamilyWeekKey: c.day } });
    if (ok.count !== 1) continue;
    const b = await familyBoard(o.id, 'last', now);
    const text = familyBoardText(b, o.language === 'ru' ? 'ru' : 'tg', 'week');
    const chats = [o.telegram?.chatId, ...o.family.map((f) => f.chatId)].filter((x): x is string => !!x);
    for (const chat of chats) await send(chat, text).then(() => sent++, (e) => console.error('[telegram] family board', e));
  }
  return { sent };
}


/** Ҳар дақиқа: вақти кор расид → «⏰ …» бо тугмаи «Иҷро шуд» (як бор) */
export async function sendTodoReminders(now = new Date()) {
  if (!telegramEnabled()) return { sent: 0 };
  const due = await prisma.todo.findMany({
    where: { done: false, remindedAt: null, dueAt: { lte: now, gte: new Date(now.getTime() - 3 * 3600_000) }, user: { telegram: { isNot: null } } },
    include: { user: { select: { language: true, telegram: { select: { chatId: true } } } } },
    take: 200,
  });
  let sent = 0;
  for (const t of due) {
    const ok = await prisma.todo.updateMany({ where: { id: t.id, remindedAt: null }, data: { remindedAt: now } });
    if (!ok.count || !t.user.telegram) continue;
    const ru = t.user.language === 'ru';
    await send(t.user.telegram.chatId, `⏰ <b>${esc(t.title)}</b>`, { reply_markup: { inline_keyboard: [[{ text: ru ? '✅ Сделано' : '✅ Иҷро шуд', callback_data: `td:${t.id}` }]] } }).then(() => sent++, () => undefined);
  }
  return { sent };
}

/** 09:00: мошин — равған, суғурта, техосмотр (як бор дар рӯз) */
export async function sendCarReminders(now = new Date()) {
  if (!telegramEnabled() || localHour(now) < MORNING_HOUR) return { sent: 0 };
  const day = todayKey(now);
  const owners = await prisma.vehicle.findMany({ where: { OR: [{ lastRemindDay: null }, { lastRemindDay: { not: day } }], user: { telegram: { isNot: null } } }, select: { userId: true }, distinct: ['userId'] });
  let sent = 0;
  for (const o of owners) {
    const lang = await userLang(o.userId);
    const link = await prisma.telegramLink.findUnique({ where: { userId: o.userId } });
    if (!link) continue;
    for (const v of await vehicles(o.userId, day)) {
      const ok = await prisma.vehicle.updateMany({ where: { id: v.id, OR: [{ lastRemindDay: null }, { lastRemindDay: { not: day } }] }, data: { lastRemindDay: day } });
      if (!ok.count) continue;
      const w = carWarnings(v, lang);
      if (w.length) await send(link.chatId, [`🚗 <b>${esc(v.name)}</b>`, ...w].join('\n')).then(() => sent++, () => undefined);
    }
  }
  return { sent };
}
