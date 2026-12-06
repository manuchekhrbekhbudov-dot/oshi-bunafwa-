import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { badRequest, notFound } from '../lib/errors.js';
import { daySchema, optionalText } from '../lib/validators.js';
import { todayKey } from '../lib/dates.js';
import { courseInfo, ensureTodayDoses, medicineStats, normalizeTimes, takeDose } from '../services/medicines.js';
import type { Medicine } from '@prisma/client';

const router = Router();

async function serialize(m: Medicine, today: string) {
  const st = await medicineStats(m, today);
  return {
    id: m.id,
    name: m.name,
    dose: m.dose,
    times: m.times.split(','),
    startDay: m.startDay,
    courseDays: m.courseDays,
    purpose: m.purpose,
    mandatory: m.mandatory,
    active: m.active,
    dayIndex: st.dayIndex,
    daysLeft: st.daysLeft,
    lastDay: st.lastDay,
    finished: st.finished,
    activeToday: st.activeToday,
    taken: st.taken,
    adherence: st.adherence,
  };
}

const body = z.object({
  name: z.string().trim().min(1, 'Номи доруро нависед').max(80),
  dose: optionalText(60),
  times: z
    .union([z.string(), z.array(z.string())])
    .transform((v, ctx) => {
      const n = normalizeTimes(v);
      if (!n) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Вақтро ҳамчун 08:00 нависед' });
        return z.NEVER;
      }
      return n;
    }),
  startDay: daySchema.optional(),
  courseDays: z.number().int().min(1, '1–365').max(365, '1–365').nullable().optional(),
  purpose: optionalText(120),
  mandatory: z.boolean().default(true),
  active: z.boolean().default(true),
});

/** Ҳамаи доруҳо + вояҳои имрӯз */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const today = await ensureTodayDoses(userId);
    const [meds, doses] = await Promise.all([
      prisma.medicine.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      prisma.medicineDose.findMany({ where: { userId, day: today }, include: { medicine: { select: { name: true, dose: true, mandatory: true } } }, orderBy: { time: 'asc' } }),
    ]);
    res.json({
      today,
      medicines: await Promise.all(meds.map((m) => serialize(m, today))),
      doses: doses.map((d) => ({ id: d.id, medicineId: d.medicineId, name: d.medicine.name, dose: d.medicine.dose, mandatory: d.medicine.mandatory, time: d.time, status: d.status, takenAt: d.takenAt })),
    });
  }),
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const data = parse(body, req.body);
    if ((await prisma.medicine.count({ where: { userId } })) >= 50) throw badRequest('TOO_MANY', 'Ҳадди аксар 50 дору');
    const m = await prisma.medicine.create({
      data: { ...data, startDay: data.startDay ?? todayKey(), courseDays: data.courseDays ?? null, userId },
    });
    await ensureTodayDoses(userId);
    res.status(201).json({ medicine: await serialize(m, todayKey()) });
  }),
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const data = parse(body.partial(), req.body);
    const m = await prisma.medicine.findFirst({ where: { id: req.params.id, userId } });
    if (!m) throw notFound('Дору ёфт нашуд');
    const u = await prisma.medicine.update({ where: { id: m.id }, data });
    // Вақтҳо иваз шуданд → вояҳои имрӯзаи нахӯрдаи кӯҳна хориҷ мешаванд
    if (data.times) {
      await prisma.medicineDose.deleteMany({ where: { medicineId: m.id, day: todayKey(), status: 'pending', time: { notIn: data.times.split(',') } } });
    }
    await ensureTodayDoses(userId);
    res.json({ medicine: await serialize(u, todayKey()) });
  }),
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const r = await prisma.medicine.deleteMany({ where: { id: req.params.id, userId: uid(req) } });
    if (!r.count) throw notFound('Дору ёфт нашуд');
    res.json({ ok: true });
  }),
);

/** «✅ Хӯрдам» аз сайт */
router.post(
  '/doses/:id/take',
  asyncHandler(async (req, res) => {
    const r = await takeDose(uid(req), req.params.id);
    if (!r) throw notFound('Ёфт нашуд');
    res.json({
      already: r.already,
      leftToday: r.leftToday,
      courseDone: r.courseDone,
      dayIndex: r.stats.dayIndex,
      courseDays: r.medicine.courseDays,
      adherence: r.stats.adherence,
      name: r.medicine.name,
      info: courseInfo(r.medicine, todayKey()),
    });
  }),
);

export default router;

/** «Имрӯз хароҷот набуд» */
export const dayMarkRouter = Router();
dayMarkRouter.get(
  '/today',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const day = todayKey();
    const mark = await prisma.dayMark.findUnique({ where: { userId_day: { userId, day } } });
    res.json({ day, noSpend: !!mark?.noSpend });
  }),
);
dayMarkRouter.post(
  '/today',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const day = todayKey();
    const { noSpend } = parse(z.object({ noSpend: z.boolean().default(true) }), req.body ?? {});
    if (noSpend) await prisma.dayMark.upsert({ where: { userId_day: { userId, day } }, create: { userId, day }, update: { noSpend: true } });
    else await prisma.dayMark.deleteMany({ where: { userId, day } });
    res.json({ day, noSpend });
  }),
);
