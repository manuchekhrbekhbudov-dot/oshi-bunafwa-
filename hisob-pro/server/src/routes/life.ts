import { Router } from 'express';
import { z } from 'zod';
import type { Event } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { badRequest, notFound } from '../lib/errors.js';
import { amountSchema, daySchema } from '../lib/validators.js';
import { todayKey } from '../lib/dates.js';
import { TIME_RE } from '../services/routines.js';
import { eventInfo, waterInterval } from '../services/lifeEvents.js';
import { addWater } from '../services/telegram/bot.js';

/* ------------------------------ /api/events ------------------------------ */

export const eventsRouter = Router();

const serializeEvent = (e: Event, today: string) => ({
  id: e.id,
  title: e.title,
  kind: e.kind,
  date: e.date,
  yearly: e.yearly,
  giftBudget: e.giftBudget ? e.giftBudget.toFixed(2) : null,
  remindDays: e.remindDays,
  ...eventInfo(e, today),
});

const eventBody = z.object({
  title: z.string().trim().min(1, 'Номро нависед').max(80),
  kind: z.enum(['birthday', 'wedding', 'other']).default('birthday'),
  date: daySchema,
  yearly: z.boolean().default(true),
  giftBudget: amountSchema.nullable().optional(),
  remindDays: z.number().int().min(0).max(30).default(3),
});

eventsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const today = todayKey();
    const list = (await prisma.event.findMany({ where: { userId: uid(req) } })).map((e) => serializeEvent(e, today));
    // наздиктарин аввал; гузаштаҳо (як бора) охир
    list.sort((a, b) => (a.daysUntil ?? 1e9) - (b.daysUntil ?? 1e9));
    res.json({ events: list });
  }),
);

eventsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const d = parse(eventBody, req.body);
    if ((await prisma.event.count({ where: { userId } })) >= 200) throw badRequest('TOO_MANY', 'Ҳадди аксар 200');
    const e = await prisma.event.create({ data: { ...d, giftBudget: d.giftBudget ?? null, userId } });
    res.status(201).json({ event: serializeEvent(e, todayKey()) });
  }),
);

eventsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const d = parse(eventBody.partial(), req.body);
    const e = await prisma.event.findFirst({ where: { id: req.params.id, userId } });
    if (!e) throw notFound('Ёфт нашуд');
    // сана иваз шуд → ёдраскунӣ аз нав
    const u = await prisma.event.update({ where: { id: e.id }, data: { ...d, ...(d.date ? { lastBeforeKey: null, lastDayKey: null } : {}) } });
    res.json({ event: serializeEvent(u, todayKey()) });
  }),
);

eventsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const r = await prisma.event.deleteMany({ where: { id: req.params.id, userId: uid(req) } });
    if (!r.count) throw notFound('Ёфт нашуд');
    res.json({ ok: true });
  }),
);

/* ------------------------------ /api/health ------------------------------ */

export const healthRouter = Router();

async function healthPayload(userId: string) {
  const day = todayKey();
  const [h, log] = await Promise.all([
    prisma.healthSettings.upsert({ where: { userId }, create: { userId }, update: {} }),
    prisma.waterLog.findUnique({ where: { userId_day: { userId, day } } }),
  ]);
  return {
    waterOn: h.waterOn,
    waterGoal: h.waterGoal,
    waterStart: h.waterStart,
    waterEnd: h.waterEnd,
    waterEvery: waterInterval(h),
    sleepOn: h.sleepOn,
    sleepTime: h.sleepTime,
    waterToday: log?.count ?? 0,
  };
}

healthRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await healthPayload(uid(req)));
  }),
);

const time = z.string().regex(TIME_RE, 'Вақт ҳамчун 08:00');
healthRouter.put(
  '/',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const d = parse(
      z
        .object({
          waterOn: z.boolean(),
          waterGoal: z.number().int().min(1).max(20),
          waterStart: time,
          waterEnd: time,
          sleepOn: z.boolean(),
          sleepTime: time,
        })
        .partial()
        .refine((x) => !x.waterStart || !x.waterEnd || x.waterStart < x.waterEnd, { message: 'Охир бояд баъд аз оғоз бошад', path: ['waterEnd'] }),
      req.body,
    );
    await prisma.healthSettings.upsert({ where: { userId }, create: { userId, ...d }, update: { ...d, lastSleepDay: d.sleepTime ? null : undefined } });
    res.json(await healthPayload(userId));
  }),
);

/** +1 ё −1 стакан */
healthRouter.post(
  '/water',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const { delta } = parse(z.object({ delta: z.union([z.literal(1), z.literal(-1)]).default(1) }), req.body ?? {});
    await addWater(userId, delta);
    res.json(await healthPayload(userId));
  }),
);
