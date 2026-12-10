/**
 * Қадамҳо аз iPhone: барномаи «Команды» (Shortcuts) қадамҳоро аз Apple Health гирифта,
 * ба суроғаи шахсӣ мефиристад: /api/integrations/steps?key=КАЛИД&steps=7532
 * Калид дар база танҳо ҳамчун hash нигоҳ дошта мешавад.
 */
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { requireAuth } from '../middleware/auth.js';
import { config } from '../config.js';
import { todayKey } from '../lib/dates.js';
import { hashToken, randomToken } from '../services/auth.js';
import { markHabit } from '../services/wellbeing.js';
import { send, telegramEnabled } from '../services/telegram/transport.js';
import { T } from '../services/telegram/insights.js';

/** Қадамҳоро сабт мекунад (қимати калонтари рӯз) ва одатҳои қадамро худкор иҷро мекунад */
export async function recordSteps(userId: string, language: string, steps: number) {
  const user = { id: userId, language };
  const day = todayKey();
  const prev = await prisma.stepLog.findUnique({ where: { userId_day: { userId: user.id, day } } });
  // Қадамҳо дар давоми рӯз танҳо зиёд мешаванд — қимати калонтар нигоҳ дошта мешавад
  const value = Math.max(steps, prev?.steps ?? 0);
  await prisma.stepLog.upsert({ where: { userId_day: { userId: user.id, day } }, create: { userId: user.id, day, steps: value }, update: { steps: value } });

  // Одатҳо бо мақсади қадам → худкор «иҷро шуд»
  const habits = await prisma.habit.findMany({ where: { userId: user.id, active: true, stepsGoal: { not: null } } });
  const done: string[] = [];
  for (const h of habits) {
    if (value < (h.stepsGoal ?? Infinity)) continue;
    const already = await prisma.habitLog.findUnique({ where: { habitId_day: { habitId: h.id, day } } });
    if (already) continue;
    const r = await markHabit(user.id, h.id, true, day);
    if (!r) continue;
    done.push(h.title);
    if (telegramEnabled()) {
      const link = await prisma.telegramLink.findUnique({ where: { userId: user.id } });
      if (link) {
        const t = T[user.language === 'ru' ? 'ru' : 'tg'];
        await send(link.chatId, t.stepsGoalDone(h.icon, h.title, value, r.streak)).catch(() => undefined);
      }
    }
  }
  return { value, done };
}

const router = Router();
const publicUrl = () => (process.env.RENDER_EXTERNAL_URL || config.appUrl).replace(/\/$/, '');

router.get(
  '/steps-key',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const [u, log] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { stepsKeyHash: true } }),
      prisma.stepLog.findUnique({ where: { userId_day: { userId, day: todayKey() } } }),
    ]);
    res.json({ hasKey: !!u.stepsKeyHash, stepsToday: log?.steps ?? null, updatedAt: log?.updatedAt ?? null });
  }),
);

/** Калиди нав (кӯҳна бекор мешавад). Калид танҳо як бор нишон дода мешавад. */
router.post(
  '/steps-key',
  requireAuth,
  asyncHandler(async (req, res) => {
    const key = randomToken().replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
    await prisma.user.update({ where: { id: uid(req) }, data: { stepsKeyHash: hashToken(`steps:${key}`) } });
    res.json({ key, url: `${publicUrl()}/api/integrations/steps?key=${key}&steps=` });
  }),
);

router.delete(
  '/steps-key',
  requireAuth,
  asyncHandler(async (req, res) => {
    await prisma.user.update({ where: { id: uid(req) }, data: { stepsKeyHash: null } });
    res.json({ ok: true });
  }),
);

const stepsLimiter = rateLimit({ windowMs: 15 * 60_000, limit: config.env === 'test' ? 10_000 : 60, standardHeaders: 'draft-7', legacyHeaders: false });

/** GET ё POST: ?key=…&steps=… (ё JSON { key, steps }) */
const receive = asyncHandler(async (req, res) => {
  const src = { ...(typeof req.body === 'object' ? req.body : {}), ...req.query } as Record<string, unknown>;
  const { key, steps } = parse(
    z.object({
      key: z.string().min(10).max(100),
      // «7 532», «7532.0» — аз «Команды» гуногун меояд
      steps: z.union([z.string(), z.number()]).transform((v, ctx) => {
        const n = Math.round(Number(String(v).replace(/[\s ,]/g, '')));
        if (!Number.isFinite(n) || n < 0 || n > 200_000) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'steps: 0–200000' });
          return z.NEVER;
        }
        return n;
      }),
    }),
    src,
  );
  const found = await prisma.user.findUnique({ where: { stepsKeyHash: hashToken(`steps:${key}`) }, select: { id: true, language: true, deletedAt: true } });
  const user = found?.deletedAt ? null : found;
  if (!user) return res.status(401).type('text/plain').send('Калид нодуруст / Invalid key');
  const { value, done } = await recordSteps(user.id, user.language, steps);
  res.type('text/plain').send(`OK: ${value} қадам${done.length ? ` ✅ ${done.join(', ')}` : ''}`);
});

router.get('/steps', stepsLimiter, receive);
router.post('/steps', stepsLimiter, receive);

export default router;
