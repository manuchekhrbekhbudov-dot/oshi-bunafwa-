import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { spendPlan } from '../services/spendPlan.js';

const router = Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await spendPlan(uid(req)));
  }),
);

router.put(
  '/',
  asyncHandler(async (req, res) => {
    const b = parse(
      z.object({
        payday: z.number().int().min(1).max(31).nullable(),
        reserve: z.union([z.string(), z.number()]).optional().transform((v) => (v === undefined || v === '' ? '0' : String(v))).refine((v) => /^\d{1,13}(\.\d{1,2})?$/.test(v), 'Маблағи нодуруст'),
      }),
      req.body,
    );
    await prisma.user.update({ where: { id: uid(req) }, data: { payday: b.payday, spendReserve: b.reserve } });
    res.json(await spendPlan(uid(req)));
  }),
);

export default router;
