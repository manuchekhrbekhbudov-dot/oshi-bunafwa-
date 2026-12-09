/** ⚖️ Вазн ва 🏋️ машқи рӯзона */
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { bodyState, logWeight, markWorkout } from '../services/body.js';

const router = Router();
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

router.get('/', asyncHandler(async (req, res) => res.json(await bodyState(uid(req)))));

router.post(
  '/weight',
  asyncHandler(async (req, res) => {
    const { kg } = parse(z.object({ kg: z.number().min(30).max(300) }), req.body);
    res.json(await logWeight(uid(req), kg));
  }),
);

router.post('/workout/done', asyncHandler(async (req, res) => res.json(await markWorkout(uid(req)))));

router.put(
  '/settings',
  asyncHandler(async (req, res) => {
    const d = parse(
      z.object({
        weightGoal: z.number().min(30).max(300).nullable().optional(),
        heightCm: z.number().int().min(100).max(250).nullable().optional(),
        weightAskOn: z.boolean().optional(),
        workoutOn: z.boolean().optional(),
        workoutTime: z.string().regex(TIME).optional(),
        prayerOn: z.boolean().optional(),
      }),
      req.body,
    );
    const userId = uid(req);
    await prisma.healthSettings.upsert({ where: { userId }, create: { userId, ...d }, update: { ...d, ...(d.workoutTime ? { lastWorkoutDay: null } : {}) } });
    res.json(await bodyState(userId));
  }),
);

export default router;
