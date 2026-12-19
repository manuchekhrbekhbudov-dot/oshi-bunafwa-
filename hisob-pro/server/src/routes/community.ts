/** 👑 Панели админ (танҳо соҳиби платформа) ва 🎁 даъвати дӯстон */
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { HttpError, badRequest, notFound } from '../lib/errors.js';
import { config } from '../config.js';
import { ownerId } from '../services/registration.js';
import { adminDeleted, adminStats, adminUserDetail, adminUsers, ensureRefCode } from '../services/community.js';
import { restoreUser, softDeleteUser } from '../services/accountDelete.js';

export const adminRouter = Router();

async function requireOwner(req: Request, _res: Response, next: NextFunction) {
  try {
    if ((await ownerId()) !== uid(req)) throw new HttpError(403, 'FORBIDDEN', 'Танҳо барои соҳиби платформа');
    next();
  } catch (e) {
    next(e);
  }
}
adminRouter.use(requireOwner);

adminRouter.get('/stats', asyncHandler(async (_req, res) => res.json(await adminStats())));

adminRouter.get(
  '/users',
  asyncHandler(async (req, res) => {
    const { q } = parse(z.object({ q: z.string().max(100).optional() }), req.query);
    res.json({ users: await adminUsers(q) });
  }),
);

adminRouter.get('/deleted', asyncHandler(async (_req, res) => res.json({ users: await adminDeleted() })));

/** ♻️ Барқарор кардани ҳисоби нестшуда */
adminRouter.post(
  '/users/:id/restore',
  asyncHandler(async (req, res) => {
    const r = await restoreUser(req.params.id);
    if (!r.restored) throw notFound('Ҳисоби нестшуда ёфт нашуд');
    if (r.chatId) {
      const { send, telegramEnabled } = await import('../services/telegram/transport.js');
      if (telegramEnabled()) await send(r.chatId, '♻️ Ҳисоби шумо дар Ganj барқарор шуд — ҳамаи маълумот бо шумост!').catch(() => undefined);
    }
    res.json({ ok: true, telegram: r.telegram });
  }),
);

/** ❌ Абадан (бе интизории 30 рӯз) */
adminRouter.delete(
  '/users/:id/forever',
  asyncHandler(async (req, res) => {
    const r = await prisma.user.deleteMany({ where: { id: req.params.id, deletedAt: { not: null } } });
    if (!r.count) throw notFound('Ҳисоби нестшуда ёфт нашуд');
    res.json({ ok: true });
  }),
);

adminRouter.get(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const d = await adminUserDetail(req.params.id);
    if (!d) throw notFound('Корбар ёфт нашуд');
    res.json(d);
  }),
);

/** ✉️ Паём ба корбар: ҲАМЕША дар сайт (📬 block намешавад) + кӯшиш тавассути бот */
adminRouter.post(
  '/users/:id/message',
  asyncHandler(async (req, res) => {
    const { text } = parse(z.object({ text: z.string().trim().min(1).max(2000) }), req.body);
    const user = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!user) throw notFound('Корбар ёфт нашуд');
    const { adminSend } = await import('../services/supportChat.js');
    try {
      const r = await adminSend(user.id, text);
      res.json({ site: true, telegram: r.telegram });
    } catch (e) {
      const msg = (e as Error).message ?? '';
      console.error('[admin message]', msg);
      res.json({ site: true, telegram: /blocked by the user|user is deactivated/i.test(msg) ? 'blocked' : 'failed', detail: telegramErrorText(msg) });
    }
  }),
);

/** 👑 Pro додан: { months: 1 | 12 | 0 (бекор) } — баъди гирифтани пардохт */
adminRouter.post(
  '/users/:id/pro',
  asyncHandler(async (req, res) => {
    const { months } = parse(z.object({ months: z.number().int().min(0).max(36) }), req.body);
    const u = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, language: true } });
    if (!u) throw notFound('Корбар ёфт нашуд');
    const { grantPro } = await import('../services/billing.js');
    const until = await grantPro(u.id, months);
    if (until) {
      const d = until.toLocaleDateString('ru-RU', { timeZone: 'Asia/Dushanbe' });
      const { adminSend } = await import('../services/supportChat.js');
      await adminSend(u.id, u.language === 'ru' ? `👑 Ganj Pro активирован до ${d}. Спасибо!` : `👑 Ganj Pro то ${d} фаъол шуд. Раҳмат!`).catch(() => undefined);
    }
    res.json({ ok: true, proUntil: until });
  }),
);
/** 👑 Танзими тарифҳо: фаъол/хомӯш ва маълумоти пардохт (рақами корт) */
adminRouter.get(
  '/billing',
  asyncHandler(async (_req, res) => {
    const { billingConfig, PRICES } = await import('../services/billing.js');
    const c = await billingConfig();
    const pro = await prisma.user.count({ where: { deletedAt: null, proUntil: { gt: new Date() } } });
    res.json({ enabled: c.enabled, payInfo: c.payInfo, prices: PRICES, proUsers: pro });
  }),
);
adminRouter.put(
  '/billing',
  asyncHandler(async (req, res) => {
    const b = parse(z.object({ enabled: z.boolean().optional(), payInfo: z.string().max(500).optional() }), req.body);
    const { setBilling } = await import('../services/billing.js');
    const c = await setBilling(b);
    res.json({ enabled: c.enabled, payInfo: c.payInfo });
  }),
);

/** 💬 Чат бо корбар: ҳамаи паёмҳо; ҷавобҳои корбар «хонда шуд» мешаванд */
adminRouter.get(
  '/users/:id/chat',
  asyncHandler(async (req, res) => {
    const { chatThread } = await import('../services/supportChat.js');
    await prisma.notice.updateMany({ where: { userId: req.params.id, fromUser: true, adminReadAt: null }, data: { adminReadAt: new Date() } });
    res.json({ messages: await chatThread(req.params.id) });
  }),
);
/** 📥 Ҷавобҳои нохондаи клиентҳо */
adminRouter.get(
  '/inbox',
  asyncHandler(async (_req, res) => {
    const { adminInbox } = await import('../services/supportChat.js');
    res.json({ items: await adminInbox() });
  }),
);

/** 🔎 Ҳолати ҳақиқии Telegram-и корбар (бе фиристодани паём: «typing…») */
adminRouter.post(
  '/users/:id/tg-check',
  asyncHandler(async (req, res) => {
    const link = await prisma.telegramLink.findUnique({ where: { userId: req.params.id } });
    if (!link) return res.json({ status: 'none' });
    const { tgCall, markBotBlocked } = await import('../services/telegram/transport.js');
    try {
      await tgCall('sendChatAction', { chat_id: link.chatId, action: 'typing' });
      await markBotBlocked(link.chatId, false);
      return res.json({ status: 'ok' });
    } catch (e) {
      const msg = (e as Error).message ?? '';
      if (/blocked by the user|user is deactivated/i.test(msg)) {
        await markBotBlocked(link.chatId, true);
        return res.json({ status: 'blocked', detail: telegramErrorText(msg) });
      }
      return res.json({ status: 'error', detail: telegramErrorText(msg) });
    }
  }),
);

adminRouter.post(
  '/users/:id/block',
  asyncHandler(async (req, res) => {
    const { blocked } = parse(z.object({ blocked: z.boolean() }), req.body);
    if (req.params.id === uid(req)) throw badRequest('SELF', 'Худатонро баста наметавонед');
    const r = await prisma.user.updateMany({ where: { id: req.params.id }, data: { blockedAt: blocked ? new Date() : null } });
    if (!r.count) throw notFound('Корбар ёфт нашуд');
    // Сессияҳоро нест намекунем: дархости навбатии корбар 403 ACCOUNT_BLOCKED мегирад
    // ва сайт ба ӯ экрани «Ҳисоби шумо баста шуд»-ро нишон медиҳад (middleware сессияро худаш тоза мекунад)
    const u = await prisma.user.findUnique({ where: { id: req.params.id }, select: { language: true, telegram: { select: { chatId: true } } } });
    if (u?.telegram) {
      const ru = u.language === 'ru';
      const text = blocked
        ? ru ? '⛔ Ваш аккаунт в Ganj заблокирован администратором.' : '⛔ Ҳисоби шумо дар Ganj аз ҷониби администратор баста шуд.'
        : ru ? '✅ Ваш аккаунт в Ganj снова открыт. Добро пожаловать!' : '✅ Ҳисоби шумо дар Ganj боз кушода шуд. Хуш омадед!';
      const { send } = await import('../services/telegram/transport.js');
      await send(u.telegram.chatId, text).catch(() => undefined);
    }
    res.json({ ok: true });
  }),
);

adminRouter.delete(
  '/users/:id',
  asyncHandler(async (req, res) => {
    if (req.params.id === uid(req)) throw badRequest('SELF', 'Худатонро нест карда наметавонед');
    const u = await prisma.user.findFirst({ where: { id: req.params.id, deletedAt: null }, select: { id: true } });
    if (!u) throw notFound('Корбар ёфт нашуд');
    await softDeleteUser(u.id, true); // 30 рӯз барқароршаванда
    res.json({ ok: true });
  }),
);

/* 📬 Паёмҳои сайт барои худи корбар */
export const noticeRouter = Router();
noticeRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const [notices, link] = await Promise.all([
      prisma.notice.findMany({ where: { userId: uid(req), readAt: null, fromUser: false }, orderBy: { createdAt: 'asc' }, take: 20, select: { id: true, text: true, createdAt: true } }),
      prisma.telegramLink.findUnique({ where: { userId: uid(req) }, select: { botBlockedAt: true } }),
    ]);
    res.json({ notices, botBlocked: !!link?.botBlockedAt });
  }),
);
noticeRouter.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    await prisma.notice.updateMany({ where: { id: req.params.id, userId: uid(req), readAt: null }, data: { readAt: new Date() } });
    res.json({ ok: true });
  }),
);

/** 💬 Чат бо дастгирии Ganj (тарафи корбар) */
noticeRouter.get(
  '/chat',
  asyncHandler(async (req, res) => {
    const { chatThread } = await import('../services/supportChat.js');
    await prisma.notice.updateMany({ where: { userId: uid(req), fromUser: false, readAt: null }, data: { readAt: new Date() } });
    res.json({ messages: await chatThread(uid(req)) });
  }),
);
noticeRouter.post(
  '/chat',
  asyncHandler(async (req, res) => {
    const { text } = parse(z.object({ text: z.string().trim().min(1).max(2000) }), req.body);
    const { userReply } = await import('../services/supportChat.js');
    const r = await userReply(uid(req), text, 'site');
    if (r && 'limited' in r) throw new HttpError(429, 'TOO_MANY', 'Паёмҳо зиёд — каме баъдтар нависед');
    res.status(201).json({ ok: true });
  }),
);

export const referralRouter = Router();

referralRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const code = await ensureRefCode(uid(req));
    // 🔒 Махфият: ба корбар танҳо шумора — на ном ва на маълумоти дигарон
    const count = await prisma.user.count({ where: { referredById: uid(req) } });
    res.json({ code, url: `${config.appUrl.replace(/\/$/, '')}/register?ref=${code}`, count });
  }),
);

/** Хатои Telegram → матни фаҳмо барои соҳиб */
export function telegramErrorText(msg: string) {
  if (/blocked by the user/i.test(msg)) return 'Ин корбар ботро баста (block) кардааст — паём ба ӯ намерасад';
  if (/chat not found|user is deactivated|PEER_ID_INVALID/i.test(msg)) return 'Чати Telegram-и ин корбар ёфт нашуд (шояд аккаунташро нест кардааст ё ботро пок кардааст)';
  if (/Too Many Requests|retry after/i.test(msg)) return 'Telegram муваққатан маҳдуд кард — пас аз чанд сония боз кӯшиш кунед';
  if (/can't parse entities/i.test(msg)) return 'Матн аломати нодуруст дорад';
  if (/fetch failed|ECONN|ETIMEDOUT|ENOTFOUND/i.test(msg)) return 'Сервер ба Telegram пайваст шуда натавонист — баъдтар кӯшиш кунед';
  return `Telegram: ${msg.replace(/^Telegram sendMessage:\s*/, '').slice(0, 160) || 'хато'}`;
}
