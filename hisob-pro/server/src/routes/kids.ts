/** 👶 Пули ҷайбии кӯдакон */
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { badRequest, notFound } from '../lib/errors.js';
import { amountSchema, currencySchema } from '../lib/validators.js';
import { kidTx, kidsList } from '../services/kids.js';

const router = Router();

const body = z.object({
  name: z.string().trim().min(1, 'Номро нависед').max(40),
  icon: z.string().trim().min(1).max(8).regex(/^[^<>&]+$/, 'Нишона нодуруст').default('🧒'),
  currency: currencySchema.default('TJS'),
  allowance: amountSchema.nullable().optional(),
  allowanceDay: z.number().int().min(1).max(7).default(1),
  goalTitle: z.string().trim().max(60).nullable().optional(),
  goalAmount: amountSchema.nullable().optional(),
});

router.get('/', asyncHandler(async (req, res) => res.json({ kids: await kidsList(uid(req)) })));

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const d = parse(body, req.body);
    if ((await prisma.kid.count({ where: { ownerId: userId } })) >= 10) throw badRequest('TOO_MANY', 'Ҳадди аксар 10');
    const k = await prisma.kid.create({ data: { ...d, allowance: d.allowance ?? null, goalTitle: d.goalTitle || null, goalAmount: d.goalAmount ?? null, ownerId: userId } });
    res.status(201).json({ kid: (await kidsList(userId)).find((x) => x.id === k.id) });
  }),
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const d = parse(body.partial(), req.body);
    const k = await prisma.kid.findFirst({ where: { id: req.params.id, ownerId: userId } });
    if (!k) throw notFound('Ёфт нашуд');
    const goalChanged = d.goalAmount !== undefined || d.goalTitle !== undefined;
    await prisma.kid.update({ where: { id: k.id }, data: { ...d, ...(goalChanged ? { goalReachedAt: null } : {}) } });
    res.json({ kid: (await kidsList(userId)).find((x) => x.id === k.id) });
  }),
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const r = await prisma.kid.deleteMany({ where: { id: req.params.id, ownerId: uid(req) } });
    if (!r.count) throw notFound('Ёфт нашуд');
    res.json({ ok: true });
  }),
);

router.post(
  '/:id/tx',
  asyncHandler(async (req, res) => {
    const d = parse(z.object({ amount: z.number().refine((n) => n !== 0 && Math.abs(n) <= 1e7, 'Маблағ нодуруст'), note: z.string().trim().max(80).optional() }), req.body);
    const r = await kidTx(uid(req), req.params.id, d.amount, d.note ?? null);
    if (!r) throw notFound('Ёфт нашуд');
    res.json(r);
  }),
);

export default router;
