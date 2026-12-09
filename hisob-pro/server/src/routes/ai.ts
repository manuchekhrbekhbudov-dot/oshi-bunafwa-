/** 🤖 Чат бо AI дар бораи пул */
import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { HttpError } from '../lib/errors.js';
import { config } from '../config.js';
import { askMoney, moneyChatEnabled } from '../services/aiChat.js';

const router = Router();

router.get('/', (_req, res) => {
  res.json({ enabled: moneyChatEnabled() });
});

const limiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: config.env === 'test' ? 10_000 : 60,
  keyGenerator: (req) => req.userId ?? 'anon',
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Саволҳо зиёд. Баъд аз як соат кӯшиш кунед' } },
});

const Msg = z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(4000) });

router.post(
  '/chat',
  limiter,
  asyncHandler(async (req, res) => {
    if (!moneyChatEnabled()) throw new HttpError(503, 'AI_DISABLED', 'AI ҳоло фаъол нест');
    const { messages } = parse(
      z.object({ messages: z.array(Msg).min(1).max(20) }).refine(
        (b) => b.messages[0].role === 'user' && b.messages.at(-1)!.role === 'user' && b.messages.every((m, i) => i === 0 || m.role !== b.messages[i - 1].role),
        { message: 'Тартиби паёмҳо нодуруст' },
      ),
      req.body,
    );
    const user = await prisma.user.findUnique({ where: { id: uid(req) }, select: { language: true } });
    try {
      const answer = await askMoney(uid(req), messages, user?.language === 'ru' ? 'ru' : 'tg');
      res.json({ answer });
    } catch (e) {
      console.error('[ai chat]', e);
      throw new HttpError(502, 'AI_FAILED', 'Ҷавоб гирифта нашуд. Боз кӯшиш кунед');
    }
  }),
);

export default router;
