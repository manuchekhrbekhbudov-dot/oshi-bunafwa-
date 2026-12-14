/**
 * 👑 Ganj Pro — тарифҳо.
 * Пешфарз ХОМӮШ: то вақте ки соҳиб дар панели админ «Тарифҳо → Фаъол» накунад, ҳама чиз барои ҳама ройгон аст
 * (isPro ҳамеша true). Пардохт дастӣ: клиент ба корти соҳиб пул мегузаронад → соҳиб дар админ «+1 моҳ / +1 сол».
 *
 * Ройгон: хароҷот, даромад, қарзҳо, ҳисобҳо, ҳисобот, ёдраскуниҳо, то 2 мақсад.
 * Pro: AI (хӯрок аз акс, чек, мушовир), оила, кӯдакон, мошин, коммуналӣ, тӯйҳо, мақсадҳои бемаҳдуд.
 * Дидани маълумоти аллакай сабтшуда ҳамеша ройгон (GET манъ намешавад) — танҳо илова/истифода.
 */
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { getSetting, ownerId, setSetting } from './registration.js';

export const PRICES = { month: 19, year: 149, trialDays: 7, freeGoals: 2 };
const KEY_ON = 'billing:enabled';
const KEY_PAY = 'billing:payInfo';

let cache: { enabled: boolean; payInfo: string; at: number } | null = null;
const TTL = process.env.NODE_ENV === 'test' ? 0 : 15_000;

export async function billingConfig() {
  if (cache && Date.now() - cache.at < TTL) return cache;
  const [on, pay] = await Promise.all([getSetting(KEY_ON), getSetting(KEY_PAY)]);
  cache = { enabled: on === '1', payInfo: pay ?? '', at: Date.now() };
  return cache;
}

export async function setBilling(o: { enabled?: boolean; payInfo?: string }) {
  if (o.enabled !== undefined) await setSetting(KEY_ON, o.enabled ? '1' : '0');
  if (o.payInfo !== undefined) await setSetting(KEY_PAY, o.payInfo.slice(0, 500));
  cache = null;
  return billingConfig();
}

/** Корбар ба имкониятҳои Pro дастрасӣ дорад? (тарифҳо хомӯш → ҳа; соҳиб → ҳамеша ҳа) */
export async function isPro(userId: string, now = new Date()) {
  const cfg = await billingConfig();
  if (!cfg.enabled) return true;
  if ((await ownerId()) === userId) return true;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { proUntil: true } });
  return !!u?.proUntil && u.proUntil > now;
}

export function proRequiredMessage(lang: 'tg' | 'ru' = 'tg') {
  return lang === 'ru' ? '👑 Эта функция — в Ganj Pro. Откройте «Тарифы» на сайте.' : '👑 Ин имконият дар Ganj Pro аст. Дар сайт «Тарифҳо»-ро кушоед.';
}

/** Middleware: танҳо илова/истифода (на дидан) барои Pro */
export function requirePro(match?: RegExp) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    if (match && !match.test(req.path)) return next();
    const userId = req.userId;
    if (!userId || (await isPro(userId))) return next();
    res.status(402).json({ error: { code: 'PRO_REQUIRED', message: proRequiredMessage() } });
  };
}

/** Ҳолати корбар барои саҳифаи «Тарифҳо» */
export async function billingStatus(userId: string, now = new Date()) {
  const cfg = await billingConfig();
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { proUntil: true, trialUsedAt: true } });
  const owner = (await ownerId()) === userId;
  return {
    enabled: cfg.enabled,
    pro: await isPro(userId, now),
    owner,
    proUntil: u?.proUntil ?? null,
    trialAvailable: cfg.enabled && !owner && !u?.trialUsedAt && !(u?.proUntil && u.proUntil > now),
    prices: PRICES,
    payInfo: cfg.payInfo,
  };
}

/** 7 рӯзи ройгон — як бор */
export async function startTrial(userId: string, now = new Date()) {
  const s = await billingStatus(userId, now);
  if (!s.trialAvailable) return null;
  const until = new Date(now.getTime() + PRICES.trialDays * 86_400_000);
  await prisma.user.update({ where: { id: userId }, data: { proUntil: until, trialUsedAt: now, proRemindedAt: null } });
  return until;
}

/** Админ: +N моҳ (аз имрӯз ё аз охири Pro-и ҳозира); 0 — бекор */
export async function grantPro(userId: string, months: number, now = new Date()) {
  if (months <= 0) {
    await prisma.user.update({ where: { id: userId }, data: { proUntil: null, proRemindedAt: null } });
    return null;
  }
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { proUntil: true } });
  const base = u.proUntil && u.proUntil > now ? u.proUntil : now;
  const until = new Date(base);
  until.setMonth(until.getMonth() + months);
  await prisma.user.update({ where: { id: userId }, data: { proUntil: until, proRemindedAt: null } });
  return until;
}

/** Ҷадвал: 3 рӯз пеш аз тамом шудани Pro — ёдраскунӣ дар Telegram (як бор) */
export async function sendProReminders(now = new Date()) {
  const cfg = await billingConfig();
  if (!cfg.enabled) return { sent: 0 };
  const { send, telegramEnabled } = await import('./telegram/transport.js');
  if (!telegramEnabled()) return { sent: 0 };
  const soon = new Date(now.getTime() + 3 * 86_400_000);
  const users = await prisma.user.findMany({
    where: { deletedAt: null, proUntil: { gt: now, lte: soon }, proRemindedAt: null },
    select: { id: true, language: true, proUntil: true, telegram: { select: { chatId: true } } },
    take: 500,
  });
  let sent = 0;
  for (const u of users) {
    await prisma.user.update({ where: { id: u.id }, data: { proRemindedAt: now } });
    if (!u.telegram) continue;
    const d = u.proUntil!.toLocaleDateString('ru-RU', { timeZone: 'Asia/Dushanbe' });
    const ru = u.language === 'ru';
    await send(u.telegram.chatId, ru ? `👑 Ganj Pro действует до <b>${d}</b>. Чтобы продлить — откройте «Тарифы» на сайте.` : `👑 Ganj Pro то <b>${d}</b> амал мекунад. Барои дароз кардан — дар сайт «Тарифҳо»-ро кушоед.`).then(
      () => sent++,
      () => undefined,
    );
  }
  return { sent };
}

/* ───────────── 💳 Чеки пардохт: клиент → соҳиб (Telegram) → «✅ гузашт» → Pro худкор ───────────── */

const recentReceipts = new Map<string, number[]>();

/** Клиент акси чекро мефиристад → ба Telegram-и соҳиб бо тугмаҳо */
export async function submitReceipt(userId: string, plan: 'month' | 'year', image: Buffer, mime: string) {
  const cfg = await billingConfig();
  if (!cfg.enabled) return { status: 'disabled' as const };
  const { send, tgUpload, telegramEnabled } = await import('./telegram/transport.js');
  const owner = await ownerId();
  const ol = owner ? await prisma.telegramLink.findUnique({ where: { userId: owner }, select: { chatId: true } }) : null;
  if (!ol || !telegramEnabled()) return { status: 'no_owner' as const };
  // ҳимоя аз спам: то 5 чек дар 1 соат
  const now = Date.now();
  const list = (recentReceipts.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  if (list.length >= 5) return { status: 'limited' as const };
  recentReceipts.set(userId, [...list, now]);

  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, phone: true, email: true, proUntil: true } });
  const price = plan === 'year' ? PRICES.year : PRICES.month;
  const esc = (s: string) => s.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]!);
  const caption =
    `💳 <b>Чеки пардохт</b>\n👤 ${esc(u.name)}${u.phone ? ` · ${esc(u.phone)}` : u.email ? ` · ${esc(u.email)}` : ''}\n` +
    `📦 Тариф: <b>${plan === 'year' ? '1 сол' : '1 моҳ'} — ${price} смн</b>\n\nМаблағ ба корти шумо омад? Тасдиқ кунед — Pro худаш фаъол мешавад.`;
  const kb = {
    inline_keyboard: [
      [
        { text: '✅ Гузашт — 1 моҳ', callback_data: `pay:m:${userId}` },
        { text: '✅ Гузашт — 1 сол', callback_data: `pay:y:${userId}` },
      ],
      [{ text: '❌ Маблағ наомад', callback_data: `pay:n:${userId}` }],
    ],
  };
  const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
  try {
    await tgUpload('sendPhoto', { chat_id: ol.chatId, caption, parse_mode: 'HTML', reply_markup: JSON.stringify(kb) }, [
      { field: 'photo', filename: `check.${ext}`, mime, data: image },
    ]);
  } catch {
    // агар сурат нарафт — ҳадди ақал матн бо тугмаҳо
    await send(ol.chatId, caption + '\n\n⚠️ Акс фиристода нашуд — дар дастгирӣ пурсед.', { reply_markup: kb });
  }
  // дар чати дастгирӣ ҳам нишон медиҳем
  await prisma.notice.create({ data: { userId, text: `💳 Чек фиристода шуд: ${plan === 'year' ? '1 сол' : '1 моҳ'} (${price} смн)`, fromUser: true, readAt: new Date() } });
  return { status: 'sent' as const };
}

/** Соҳиб дар Telegram тугмаи «✅ / ❌»-ро пахш кард */
export async function decideReceipt(chatId: string, messageId: number | undefined, action: 'm' | 'y' | 'n', userId: string) {
  const owner = await ownerId();
  const ol = owner ? await prisma.telegramLink.findUnique({ where: { userId: owner }, select: { chatId: true } }) : null;
  if (!ol || ol.chatId !== chatId) return null; // танҳо соҳиб метавонад
  const { send, tgCall } = await import('./telegram/transport.js');
  // як чек — як қарор (пахши дубора Pro-ро ду бор илова намекунад)
  if (messageId) {
    const key = `pay:done:${messageId}`;
    if (await getSetting(key)) return send(chatId, 'ℹ️ Ин чек аллакай тасдиқ шудааст.');
    await setSetting(key, action);
    await tgCall('editMessageReplyMarkup', { chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: [] } }).catch(() => undefined);
  }
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, language: true } });
  if (!u) return send(chatId, '⚠️ Корбар ёфт нашуд.');
  const ru = u.language === 'ru';
  const { adminSend } = await import('./supportChat.js');
  if (action === 'n') {
    await adminSend(userId, ru ? '❌ Оплата пока не поступила. Проверьте перевод или напишите нам в «Поддержку».' : '❌ Пардохт ҳоло наомадааст. Гузаронишро санҷед ё ба «Дастгирӣ» нависед.').catch(() => undefined);
    return send(chatId, `❌ Рад шуд: ${u.name}. Ба ӯ хабар рафт.`);
  }
  const until = await grantPro(userId, action === 'y' ? 12 : 1);
  const d = until!.toLocaleDateString('ru-RU', { timeZone: 'Asia/Dushanbe' });
  await adminSend(userId, ru ? `✅ Оплата получена! 👑 Ganj Pro включён до ${d}. Спасибо!` : `✅ Маблағ гирифта шуд! 👑 Ganj Pro то ${d} фаъол шуд. Ташаккур!`).catch(() => undefined);
  return send(chatId, `✅ ${u.name}: Pro то <b>${d}</b> фаъол шуд. Ба ӯ хабар рафт.`);
}
