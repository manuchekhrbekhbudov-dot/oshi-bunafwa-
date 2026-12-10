/**
 * 📲 Ҳар амал дар сайт → хабари кӯтоҳ дар Telegram.
 *  - Пул (хароҷот, даромад, интиқол, қарз, мақсад) — хабари муфассал аз худи роут (sendActivity).
 *  - Бахшҳои дигар (доруҳо, корҳо, одатҳо, кӯдакон, мошин…) — худкор аз activityFeed (middleware).
 *  - Амният (воридшавӣ, парол) — ҳамеша, ҳатто агар хабарҳо хомӯш бошанд.
 * Ҳеҷ гоҳ ҷавоби сайтро суст ё вайрон намекунад: ҳама «fire-and-forget».
 */
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { esc, fmt } from './telegram/insights.js';
import { send, telegramEnabled } from './telegram/transport.js';

export type Lang = 'tg' | 'ru';
type Build = (lang: Lang) => string | null;

export async function deliverActivity(userId: string, build: Build, opts: { security?: boolean } = {}) {
  if (!telegramEnabled() || process.env.ACTIVITY_FEED === 'off') return false;
  const link = await prisma.telegramLink.findUnique({
    where: { userId },
    select: { chatId: true, notifyActivity: true, botBlockedAt: true, user: { select: { language: true } } },
  });
  if (!link || link.botBlockedAt) return false;
  if (!opts.security && !link.notifyActivity) return false;
  const text = build(link.user.language === 'ru' ? 'ru' : 'tg');
  if (!text) return false;
  await send(link.chatId, text);
  return true;
}

/** Фиристодан дар паси парда — ҷавоби сайт интизор намешавад */
export function sendActivity(userId: string, build: Build, opts: { security?: boolean } = {}) {
  void deliverActivity(userId, build, opts).catch((e) => console.error('[activity]', (e as Error).message));
}

const clip = (s: unknown, n = 60) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
type Cur = Parameters<typeof fmt>[1];

/* ------------------------------ Пул ------------------------------ */

interface TxLike {
  type: string;
  amount: unknown;
  currency: string;
  note?: string | null;
  category?: { name: string } | null;
  account?: { name: string } | null;
}

export function txText(kind: 'new' | 'edit' | 'del', t: TxLike, lang: Lang) {
  const ru = lang === 'ru';
  const inc = t.type === 'INCOME';
  const head =
    kind === 'new'
      ? inc
        ? ru ? '➕ <b>Доход</b>' : '➕ <b>Даромад</b>'
        : ru ? '➖ <b>Расход</b>' : '➖ <b>Хароҷот</b>'
      : kind === 'edit'
        ? ru ? '✏️ <b>Изменено</b>' : '✏️ <b>Иваз шуд</b>'
        : ru ? '🗑 <b>Удалено</b>' : '🗑 <b>Нест шуд</b>';
  const parts = [`${head}: ${fmt(String(t.amount), t.currency as Cur)}`];
  const where = [t.category?.name, t.account?.name].filter(Boolean).map((x) => esc(clip(x, 30)));
  if (where.length) parts.push(where.join(' · '));
  if (t.note) parts.push(`📝 ${esc(clip(t.note, 80))}`);
  return parts.join('\n') + `\n<i>${ru ? 'с сайта' : 'аз сайт'}</i>`;
}

/* ----------------------- Бахшҳои дигар (худкор) ----------------------- */

const SECTIONS: Record<string, { tg: string; ru: string }> = {
  accounts: { tg: '🏦 Ҳисобҳо', ru: '🏦 Счета' },
  categories: { tg: '🏷 Категорияҳо', ru: '🏷 Категории' },
  routines: { tg: '🗓 Ҷадвали рӯз', ru: '🗓 Распорядок' },
  goals: { tg: '🎯 Мақсадҳо', ru: '🎯 Цели' },
  recurring: { tg: '🔁 Пардохтҳои доимӣ', ru: '🔁 Регулярные платежи' },
  budgets: { tg: '📊 Буҷет', ru: '📊 Бюджет' },
  medicines: { tg: '💊 Доруҳо', ru: '💊 Лекарства' },
  'day-marks': { tg: '📅 Рӯз', ru: '📅 День' },
  events: { tg: '🎉 Рӯзҳои муҳим', ru: '🎉 Важные даты' },
  habits: { tg: '✅ Одатҳо', ru: '✅ Привычки' },
  shop: { tg: '🛒 Рӯйхати харид', ru: '🛒 Покупки' },
  'spend-plan': { tg: '💰 Нақшаи харҷ', ru: '💰 План расходов' },
  food: { tg: '🍽 Хӯрок', ru: '🍽 Питание' },
  family: { tg: '👨‍👩‍👧 Оила', ru: '👨‍👩‍👧 Семья' },
  body: { tg: '⚖️ Бадан', ru: '⚖️ Тело' },
  kids: { tg: '👶 Кӯдакон', ru: '👶 Дети' },
  wishes: { tg: '🎁 Орзуҳо', ru: '🎁 Желания' },
  gifts: { tg: '💝 Тӯйҳо', ru: '💝 Подарки' },
  utilities: { tg: '💡 Коммуналӣ', ru: '💡 Коммуналка' },
  cars: { tg: '🚗 Мошин', ru: '🚗 Машина' },
  todos: { tg: '📝 Корҳо', ru: '📝 Дела' },
  'health-settings': { tg: '💧 Саломатӣ', ru: '💧 Здоровье' },
};

/** Роҳҳое, ки маълумот иваз намекунанд ё хабари худро доранд */
const SKIP = [/^\/food\/check/, /^\/routines\/asked/, /\/settings$/, /^\/goals\/[^/]+\/contributions/];

const ACTIONS: [RegExp, { tg: string; ru: string }][] = [
  [/\/take$/, { tg: 'қабул шуд', ru: 'принято' }],
  [/\/done$/, { tg: 'иҷро шуд', ru: 'выполнено' }],
  [/\/pay$/, { tg: 'пардохт шуд', ru: 'оплачено' }],
  [/\/skip$/, { tg: 'гузаронида шуд', ru: 'пропущено' }],
];
const VERBS: Record<string, { tg: string; ru: string }> = {
  POST: { tg: 'илова шуд', ru: 'добавлено' },
  PUT: { tg: 'иваз шуд', ru: 'изменено' },
  PATCH: { tg: 'иваз шуд', ru: 'изменено' },
  DELETE: { tg: 'нест шуд', ru: 'удалено' },
};

export function describeRequest(method: string, path: string, body: Record<string, unknown> | undefined, lang: Lang) {
  const m = path.match(/^\/([a-z-]+)(\/.*)?$/);
  if (!m) return null;
  const sec = SECTIONS[m[1]];
  if (!sec || SKIP.some((r) => r.test(path))) return null;
  const verb = ACTIONS.find(([r]) => r.test(path))?.[1] ?? VERBS[method];
  if (!verb) return null;
  const b = body && typeof body === 'object' ? body : {};
  const what = clip(b.title ?? b.name ?? b.text ?? b.counterparty ?? '', 50);
  const amount = typeof b.amount === 'string' || typeof b.amount === 'number' ? String(b.amount) : '';
  const weight = typeof b.weight === 'string' || typeof b.weight === 'number' ? `${b.weight} кг` : '';
  const extra = [what && `«${esc(what)}»`, amount && esc(clip(amount, 20)), weight].filter(Boolean).join(' · ');
  return `${sec[lang]}: ${verb[lang]}${extra ? `\n${extra}` : ''}\n<i>${lang === 'ru' ? 'с сайта' : 'аз сайт'}</i>`;
}

/** Middleware: баъд аз ҷавоби муваффақ ба амалҳои тағйирдиҳанда */
export function activityFeed(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const path = req.path;
  const body = req.body as Record<string, unknown> | undefined;
  res.on('finish', () => {
    const userId = req.userId;
    if (!userId || res.statusCode < 200 || res.statusCode >= 300) return;
    sendActivity(userId, (lang) => describeRequest(req.method, path, body, lang));
  });
  next();
}

/* ------------------------------ Амният ------------------------------ */

export function deviceName(ua: string | undefined) {
  const s = ua ?? '';
  const os = /iPhone/.test(s) ? 'iPhone' : /iPad/.test(s) ? 'iPad' : /Android/.test(s) ? 'Android' : /Windows/.test(s) ? 'Windows' : /Mac OS/.test(s) ? 'Mac' : /Linux/.test(s) ? 'Linux' : '';
  const br = /Telegram/.test(s) ? 'Telegram' : /Edg\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /Chrome\//.test(s) ? 'Chrome' : /Firefox\//.test(s) ? 'Firefox' : /Safari\//.test(s) ? 'Safari' : '';
  return [os, br].filter(Boolean).join(' · ') || '—';
}

export function loginAlert(userId: string, ua: string | undefined) {
  const dev = esc(deviceName(ua));
  sendActivity(
    userId,
    (lang) =>
      lang === 'ru'
        ? `🔐 <b>Вход в Ganj</b>\n📱 ${dev}\n\nЕсли это были не вы — сразу смените пароль: <b>Настройки → Пароль</b>.`
        : `🔐 <b>Воридшавӣ ба Ganj</b>\n📱 ${dev}\n\nАгар ин шумо набошед — фавран паролро иваз кунед: <b>Танзимот → Парол</b>.`,
    { security: true },
  );
}
