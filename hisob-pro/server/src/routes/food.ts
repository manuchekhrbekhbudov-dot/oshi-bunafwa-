/** 🥗 AI-и саломатӣ: санҷиши хӯрок/ранги маснуӣ аз матн ё сурат */
import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { HttpError } from '../lib/errors.js';
import { config } from '../config.js';
import { decodePhoto } from '../services/photos.js';
import { checkFood, foodEnabled } from '../services/foodCheck.js';

const router = Router();

router.get('/', (_req, res) => {
  res.json({ enabled: foodEnabled() });
});

const limiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: config.env === 'test' ? 10_000 : 40,
  keyGenerator: (req) => req.userId ?? 'anon',
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Саволҳо зиёд. Баъд аз як соат кӯшиш кунед' } },
});

router.post(
  '/check',
  limiter,
  asyncHandler(async (req, res) => {
    if (!foodEnabled()) throw new HttpError(503, 'FOOD_DISABLED', 'AI-и саломатӣ ҳоло фаъол нест');
    const body = parse(
      z
        .object({ text: z.string().trim().max(1000).optional(), data: z.string().min(16).max(8_000_000).optional() })
        .refine((b) => !!b.text || !!b.data, { message: 'Савол нависед ё сурат илова кунед' }),
      req.body,
    );
    const user = await prisma.user.findUnique({ where: { id: uid(req) }, select: { language: true } });
    const lang = user?.language === 'ru' ? 'ru' : 'tg';
    const image = body.data ? decodePhoto(body.data) : undefined;
    try {
      const r = await checkFood({ text: body.text, image: image && { data: image.data, mime: image.mime }, lang });
      res.json(r);
    } catch (e) {
      console.error('[food]', e);
      throw new HttpError(502, 'FOOD_FAILED', 'Ҷавоб гирифта нашуд. Боз кӯшиш кунед');
    }
  }),
);

export default router;
