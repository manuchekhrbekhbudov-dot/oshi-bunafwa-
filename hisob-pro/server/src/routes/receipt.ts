/** 🧾 Хондани чек дар сайт: сурат → маблағ, мағоза, категория */
import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { HttpError } from '../lib/errors.js';
import { config } from '../config.js';
import { decodePhoto } from '../services/photos.js';
import { readReceipt, receiptEnabled, receiptTotal } from '../services/receipt.js';

const router = Router();

router.get('/', (_req, res) => {
  res.json({ enabled: receiptEnabled() });
});

const limiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: config.env === 'test' ? 10_000 : 40,
  keyGenerator: (req) => req.userId ?? 'anon',
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Чекҳо зиёд. Баъд аз як соат кӯшиш кунед' } },
});

router.post(
  '/read',
  limiter,
  asyncHandler(async (req, res) => {
    if (!receiptEnabled()) throw new HttpError(503, 'RECEIPT_DISABLED', 'Хондани чек ҳоло фаъол нест');
    const { data } = parse(z.object({ data: z.string().min(16).max(8_000_000) }), req.body);
    const photo = decodePhoto(data);
    const cats = await prisma.category.findMany({ where: { userId: uid(req), kind: 'EXPENSE' }, select: { id: true, name: true } });
    let r;
    try {
      r = await readReceipt(photo.data, photo.mime, cats.map((c) => c.name));
    } catch (e) {
      console.error('[receipt]', e);
      throw new HttpError(502, 'RECEIPT_FAILED', 'Чек хонда нашуд. Боз кӯшиш кунед');
    }
    const total = receiptTotal(r);
    if (!total) throw new HttpError(422, 'NOT_A_RECEIPT', 'Дар сурат чек бо маблағ ёфт нашуд');
    const category = r.category ? cats.find((c) => c.name.toLowerCase() === r.category!.toLowerCase()) : undefined;
    res.json({
      total,
      currency: r.currency,
      merchant: r.merchant,
      date: r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : null,
      categoryId: category?.id ?? null,
      items: r.items,
    });
  }),
);

export default router;
