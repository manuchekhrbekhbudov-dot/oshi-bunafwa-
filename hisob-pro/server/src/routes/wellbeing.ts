import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { badRequest, notFound } from '../lib/errors.js';
import { amountSchema } from '../lib/validators.js';
import { normalizeDays, TIME_RE } from '../services/routines.js';
import { addShopItems, buyShopItem, habitsToday, healthWeek, markHabit } from '../services/wellbeing.js';
import { checkSpendingAlert } from '../services/telegram/bot.js';

/* ------------------------------ /api/habits ------------------------------ */

export const habitsRouter = Router();

const serializeHabit = (h: Awaited<ReturnType<typeof habitsToday>>[number]) => ({
  id: h.id,
  title: h.title,
  icon: h.icon,
  time: h.time,
  days: h.days,
  active: h.active,
  doneToday: h.doneToday,
  stepsGoal: h.stepsGoal,
  stepsToday: h.stepsToday,
  streak: h.streak,
  last7: h.last7,
  targetDays: h.targetDays,
  completedAt: h.completedAt,
});

const habitBody = z.object({
  title: z.string().trim().min(1, 'Номро нависед').max(60),
  icon: z.string().trim().min(1).max(8).regex(/^[^<>&]+$/, 'Нишона нодуруст').default('⭐'),
  time: z.string().regex(TIME_RE, 'Вақт ҳамчун 08:00').nullable().optional(),
  days: z.string().transform(normalizeDays).refine((d) => d.length > 0, 'Ақаллан як рӯз').default('1234567'),
  active: z.boolean().default(true),
  stepsGoal: z.number().int().min(100).max(100_000).nullable().optional(),
  targetDays: z.number().int().min(3).max(365).nullable().optional(),
});

habitsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({ habits: (await habitsToday(uid(req))).map(serializeHabit) });
  }),
);

habitsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const d = parse(habitBody, req.body);
    if ((await prisma.habit.count({ where: { userId } })) >= 30) throw badRequest('TOO_MANY', 'Ҳадди аксар 30 одат');
    const h = await prisma.habit.create({ data: { ...d, time: d.time ?? null, stepsGoal: d.stepsGoal ?? null, targetDays: d.targetDays ?? null, userId } });
    res.status(201).json({ habit: serializeHabit((await habitsToday(userId)).find((x) => x.id === h.id)!) });
  }),
);

habitsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const d = parse(habitBody.partial(), req.body);
    const h = await prisma.habit.findFirst({ where: { id: req.params.id, userId } });
    if (!h) throw notFound('Одат ёфт нашуд');
    await prisma.habit.update({ where: { id: h.id }, data: { ...d, ...(d.time !== undefined ? { lastRemindDay: null } : {}) } });
    res.json({ habit: serializeHabit((await habitsToday(userId)).find((x) => x.id === h.id)!) });
  }),
);

habitsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const r = await prisma.habit.deleteMany({ where: { id: req.params.id, userId: uid(req) } });
    if (!r.count) throw notFound('Одат ёфт нашуд');
    res.json({ ok: true });
  }),
);

/** ✅ / бекор — барои имрӯз */
habitsRouter.post(
  '/:id/done',
  asyncHandler(async (req, res) => {
    const { done } = parse(z.object({ done: z.boolean().default(true) }), req.body ?? {});
    const h = await markHabit(uid(req), req.params.id, done);
    if (!h) throw notFound('Одат ёфт нашуд');
    res.json({ habit: serializeHabit(h), justCompleted: h.justCompleted });
  }),
);

/* ------------------------------ /api/shop ------------------------------ */

export const shopRouter = Router();

async function shopPayload(userId: string) {
  const [open, bought] = await Promise.all([
    prisma.shopItem.findMany({ where: { userId, done: false }, orderBy: { createdAt: 'asc' } }),
    prisma.shopItem.findMany({ where: { userId, done: true }, orderBy: { boughtAt: 'desc' }, take: 20 }),
  ]);
  const map = (i: (typeof open)[number]) => ({ id: i.id, name: i.name, done: i.done, price: i.price ? i.price.toFixed(2) : null, boughtAt: i.boughtAt });
  return { open: open.map(map), bought: bought.map(map) };
}

shopRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await shopPayload(uid(req)));
  }),
);

/** { text: "нон, шир, тухм" } */
shopRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const { text } = parse(z.object({ text: z.string().trim().min(1, 'Чӣ харидан лозим?').max(2000) }), req.body);
    const added = await addShopItems(userId, text);
    if (!added.length) throw badRequest('VALIDATION_ERROR', 'Чӣ харидан лозим?', { fields: { text: 'Чӣ харидан лозим?' } });
    res.status(201).json(await shopPayload(userId));
  }),
);

/** «Харидам» + нарх → хароҷот */
shopRouter.post(
  '/:id/buy',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const { price } = parse(z.object({ price: amountSchema }), req.body);
    const r = await buyShopItem(userId, req.params.id, price);
    if (!r) throw notFound('Ёфт нашуд');
    if (r.tx) checkSpendingAlert(userId).catch(() => undefined);
    res.json(await shopPayload(userId));
  }),
);

shopRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const r = await prisma.shopItem.deleteMany({ where: { id: req.params.id, userId } });
    if (!r.count) throw notFound('Ёфт нашуд');
    res.json(await shopPayload(userId));
  }),
);

/** Харидашудаҳоро аз рӯйхат тоза кардан (хароҷот боқӣ мемонад) */
shopRouter.post(
  '/clear',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    await prisma.shopItem.deleteMany({ where: { userId, done: true } });
    res.json(await shopPayload(userId));
  }),
);

/* ------------------------------ /api/health-report ------------------------------ */

export const healthReportRouter = Router();
healthReportRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await healthWeek(uid(req)));
  }),
);
