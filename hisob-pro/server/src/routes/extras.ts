/** 🎁 Орзуҳо · 💍 Тӯйҳо · 🧾 Коммуналӣ · 🚗 Мошин · ✅ Корҳо */
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { badRequest, notFound } from '../lib/errors.js';
import { amountSchema, currencySchema } from '../lib/validators.js';
import { todayKey } from '../lib/dates.js';
import { addReading, createExpense, giftBook, utilities, vehicles, wishList } from '../services/extras.js';

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = (max: number) => z.string().trim().min(1, 'Холӣ набошад').max(max);
const limit = async (n: number, max: number) => {
  if (n >= max) throw badRequest('TOO_MANY', `Ҳадди аксар ${max}`);
};

/* 🎁 Орзуҳо */
export const wishRouter = Router();
const wishBody = z.object({ title: text(80), price: amountSchema, currency: currencySchema.default('TJS'), url: z.string().trim().url().max(500).nullable().optional(), priority: z.number().int().min(1).max(3).default(2) });
wishRouter.get('/', asyncHandler(async (req, res) => res.json(await wishList(uid(req)))));
wishRouter.post('/', asyncHandler(async (req, res) => {
  const d = parse(wishBody, req.body);
  await limit(await prisma.wishItem.count({ where: { userId: uid(req) } }), 100);
  await prisma.wishItem.create({ data: { ...d, url: d.url ?? null, userId: uid(req) } });
  res.status(201).json(await wishList(uid(req)));
}));
wishRouter.patch('/:id', asyncHandler(async (req, res) => {
  const d = parse(wishBody.partial().extend({ bought: z.boolean().optional() }), req.body);
  const { bought, ...rest } = d;
  const r = await prisma.wishItem.updateMany({ where: { id: req.params.id, userId: uid(req) }, data: { ...rest, ...(bought !== undefined ? { boughtAt: bought ? new Date() : null } : {}) } });
  if (!r.count) throw notFound('Ёфт нашуд');
  res.json(await wishList(uid(req)));
}));
wishRouter.delete('/:id', asyncHandler(async (req, res) => {
  const r = await prisma.wishItem.deleteMany({ where: { id: req.params.id, userId: uid(req) } });
  if (!r.count) throw notFound('Ёфт нашуд');
  res.json(await wishList(uid(req)));
}));

/* 💍 Тӯйҳо ва туҳфаҳо */
export const giftRouter = Router();
const giftBody = z.object({ direction: z.enum(['RECEIVED', 'GIVEN']), person: text(60), event: z.string().trim().max(60).nullable().optional(), amount: amountSchema, currency: currencySchema.default('TJS'), day: DAY.optional(), note: z.string().trim().max(200).nullable().optional(), asExpense: z.boolean().optional() });
giftRouter.get('/', asyncHandler(async (req, res) => res.json(await giftBook(uid(req)))));
giftRouter.post('/', asyncHandler(async (req, res) => {
  const { asExpense, ...d } = parse(giftBody, req.body);
  await limit(await prisma.giftEntry.count({ where: { userId: uid(req) } }), 2000);
  await prisma.giftEntry.create({ data: { ...d, event: d.event || null, note: d.note || null, day: d.day ?? todayKey(), userId: uid(req) } });
  if (asExpense && d.direction === 'GIVEN') await createExpense(uid(req), d.amount, d.currency, `🎁 ${d.person}${d.event ? ` (${d.event})` : ''}`, /тӯҳфа|туҳфа|подар|тӯй|той|оила|семь/i, 'Gift');
  res.status(201).json(await giftBook(uid(req)));
}));
giftRouter.delete('/:id', asyncHandler(async (req, res) => {
  const r = await prisma.giftEntry.deleteMany({ where: { id: req.params.id, userId: uid(req) } });
  if (!r.count) throw notFound('Ёфт нашуд');
  res.json(await giftBook(uid(req)));
}));

/* 🧾 Коммуналӣ */
export const utilityRouter = Router();
const meterBody = z.object({ kind: z.enum(['power', 'gas', 'water', 'other']), name: text(40), unit: z.string().trim().min(1).max(12).default('кВт·с'), tariff: z.number().positive().max(100000), currency: currencySchema.default('TJS') });
utilityRouter.get('/', asyncHandler(async (req, res) => res.json({ meters: await utilities(uid(req)) })));
utilityRouter.post('/', asyncHandler(async (req, res) => {
  const d = parse(meterBody, req.body);
  await limit(await prisma.utilityMeter.count({ where: { userId: uid(req) } }), 10);
  await prisma.utilityMeter.create({ data: { ...d, userId: uid(req) } });
  res.status(201).json({ meters: await utilities(uid(req)) });
}));
utilityRouter.patch('/:id', asyncHandler(async (req, res) => {
  const d = parse(meterBody.partial(), req.body);
  const r = await prisma.utilityMeter.updateMany({ where: { id: req.params.id, userId: uid(req) }, data: d });
  if (!r.count) throw notFound('Ёфт нашуд');
  res.json({ meters: await utilities(uid(req)) });
}));
utilityRouter.delete('/:id', asyncHandler(async (req, res) => {
  const r = await prisma.utilityMeter.deleteMany({ where: { id: req.params.id, userId: uid(req) } });
  if (!r.count) throw notFound('Ёфт нашуд');
  res.json({ meters: await utilities(uid(req)) });
}));
utilityRouter.post('/:id/readings', asyncHandler(async (req, res) => {
  const d = parse(z.object({ value: z.number().min(0).max(1e9), day: DAY.optional() }), req.body);
  const r = await addReading(uid(req), req.params.id, d.value, d.day ?? todayKey());
  if ('error' in r) {
    if (r.error === 'NOT_FOUND') throw notFound('Ёфт нашуд');
    throw badRequest('LESS_THAN_PREV', `Рақам аз пештара (${r.prev}) кам буда наметавонад`);
  }
  res.status(201).json(r);
}));
utilityRouter.post('/:id/pay', asyncHandler(async (req, res) => {
  const d = parse(z.object({ amount: amountSchema }), req.body);
  const m = await prisma.utilityMeter.findFirst({ where: { id: req.params.id, userId: uid(req) } });
  if (!m) throw notFound('Ёфт нашуд');
  const tx = await createExpense(uid(req), d.amount, m.currency, `🧾 ${m.name}`, /коммунал|хона|ком|жкх|дом/i, 'Utility');
  if (!tx) throw badRequest('NO_ACCOUNT', 'Ҳисоб бо ин асъор нест');
  res.status(201).json({ ok: true, transactionId: tx.id });
}));

/* 🚗 Мошин */
export const carRouter = Router();
const carBody = z.object({ name: text(40), odometer: z.number().int().min(0).max(5_000_000).default(0), oilEveryKm: z.number().int().min(1000).max(50_000).default(8000), insuranceUntil: DAY.nullable().optional(), inspectionUntil: DAY.nullable().optional() });
carRouter.get('/', asyncHandler(async (req, res) => res.json({ vehicles: await vehicles(uid(req)) })));
carRouter.post('/', asyncHandler(async (req, res) => {
  const d = parse(carBody, req.body);
  await limit(await prisma.vehicle.count({ where: { userId: uid(req) } }), 5);
  await prisma.vehicle.create({ data: { ...d, userId: uid(req) } });
  res.status(201).json({ vehicles: await vehicles(uid(req)) });
}));
carRouter.patch('/:id', asyncHandler(async (req, res) => {
  const d = parse(carBody.partial(), req.body);
  const r = await prisma.vehicle.updateMany({ where: { id: req.params.id, userId: uid(req) }, data: { ...d, lastRemindDay: null } });
  if (!r.count) throw notFound('Ёфт нашуд');
  res.json({ vehicles: await vehicles(uid(req)) });
}));
carRouter.delete('/:id', asyncHandler(async (req, res) => {
  const r = await prisma.vehicle.deleteMany({ where: { id: req.params.id, userId: uid(req) } });
  if (!r.count) throw notFound('Ёфт нашуд');
  res.json({ vehicles: await vehicles(uid(req)) });
}));
carRouter.post('/:id/logs', asyncHandler(async (req, res) => {
  const d = parse(z.object({ kind: z.enum(['fuel', 'repair', 'oil', 'insurance', 'inspection', 'other']), amount: amountSchema, currency: currencySchema.default('TJS'), liters: z.number().positive().max(1000).nullable().optional(), odometer: z.number().int().min(0).max(5_000_000).nullable().optional(), day: DAY.optional(), note: z.string().trim().max(200).nullable().optional(), asExpense: z.boolean().default(true) }), req.body);
  const v = await prisma.vehicle.findFirst({ where: { id: req.params.id, userId: uid(req) } });
  if (!v) throw notFound('Ёфт нашуд');
  if (d.odometer != null && d.odometer < v.odometer - 100_000) throw badRequest('BAD_ODOMETER', 'Пробег нодуруст');
  const { asExpense, ...log } = d;
  await prisma.$transaction([
    prisma.carLog.create({ data: { ...log, liters: log.liters ?? null, odometer: log.odometer ?? null, note: log.note || null, day: log.day ?? todayKey(), vehicleId: v.id } }),
    ...(d.odometer != null && d.odometer > v.odometer ? [prisma.vehicle.update({ where: { id: v.id }, data: { odometer: d.odometer } })] : []),
  ]);
  const KIND: Record<string, string> = { fuel: '⛽ Сӯзишворӣ', repair: '🔧 Таъмир', oil: '🛢 Равған', insurance: '📄 Суғурта', inspection: '📄 Техосмотр', other: '🚗' };
  if (asExpense) await createExpense(uid(req), d.amount, d.currency, `${KIND[d.kind]} — ${v.name}`, /нақлиёт|мошин|транспорт|авто/i, 'Car');
  res.status(201).json({ vehicles: await vehicles(uid(req)) });
}));
carRouter.delete('/:id/logs/:logId', asyncHandler(async (req, res) => {
  const r = await prisma.carLog.deleteMany({ where: { id: req.params.logId, vehicle: { id: req.params.id, userId: uid(req) } } });
  if (!r.count) throw notFound('Ёфт нашуд');
  res.json({ vehicles: await vehicles(uid(req)) });
}));

/* ✅ Корҳо */
export const todoRouter = Router();
const todoOut = async (userId: string) => {
  const items = await prisma.todo.findMany({ where: { userId, OR: [{ done: false }, { createdAt: { gte: new Date(Date.now() - 3 * 86_400_000) } }] }, orderBy: [{ done: 'asc' }, { dueAt: 'asc' }, { createdAt: 'asc' }], take: 200 });
  return { todos: items.map((t) => ({ id: t.id, title: t.title, dueAt: t.dueAt, done: t.done })) };
};
todoRouter.get('/', asyncHandler(async (req, res) => res.json(await todoOut(uid(req)))));
todoRouter.post('/', asyncHandler(async (req, res) => {
  const d = parse(z.object({ title: text(200), dueAt: z.string().datetime({ offset: true }).nullable().optional() }), req.body);
  await limit(await prisma.todo.count({ where: { userId: uid(req), done: false } }), 300);
  await prisma.todo.create({ data: { userId: uid(req), title: d.title, dueAt: d.dueAt ? new Date(d.dueAt) : null } });
  res.status(201).json(await todoOut(uid(req)));
}));
todoRouter.patch('/:id', asyncHandler(async (req, res) => {
  const d = parse(z.object({ title: text(200).optional(), done: z.boolean().optional(), dueAt: z.string().datetime({ offset: true }).nullable().optional() }), req.body);
  const r = await prisma.todo.updateMany({ where: { id: req.params.id, userId: uid(req) }, data: { ...d, ...(d.dueAt !== undefined ? { dueAt: d.dueAt ? new Date(d.dueAt) : null, remindedAt: null } : {}) } });
  if (!r.count) throw notFound('Ёфт нашуд');
  res.json(await todoOut(uid(req)));
}));
todoRouter.delete('/:id', asyncHandler(async (req, res) => {
  const r = await prisma.todo.deleteMany({ where: { id: req.params.id, userId: uid(req) } });
  if (!r.count) throw notFound('Ёфт нашуд');
  res.json(await todoOut(uid(req)));
}));
