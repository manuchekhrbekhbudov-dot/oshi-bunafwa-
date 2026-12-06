import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, uid } from '../lib/http.js';
import { evaluateAndNotify } from '../services/achievements.js';

const router = Router();

/** Ҳамаи медалҳо бо пешрафт; медалҳои нав ҳамин ҷо кушода мешаванд */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const r = await evaluateAndNotify(uid(req));
    res.json({ achievements: r.list });
  }),
);

/** Аниматсияи медалҳои нав нишон дода шуд */
router.post(
  '/seen',
  asyncHandler(async (req, res) => {
    await prisma.achievement.updateMany({ where: { userId: uid(req), seen: false }, data: { seen: true } });
    res.json({ ok: true });
  }),
);

export default router;
