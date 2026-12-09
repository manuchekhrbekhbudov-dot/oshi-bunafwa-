/** 👨‍👩‍👧 Ҳисоби оилавӣ: даъват ба Telegram, рӯйхат, хориҷ кардан */
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { HttpError, badRequest } from '../lib/errors.js';
import { botUsername, createFamilyInvite, telegramEnabled } from '../services/telegram/bot.js';
import { familyBoard } from '../services/familyBoard.js';

const router = Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const list = await prisma.familyMember.findMany({
      where: { ownerId: uid(req), OR: [{ chatId: { not: null } }, { expiresAt: { gt: new Date() } }] },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ members: list.map((m) => ({ id: m.id, name: m.name, joined: !!m.chatId, createdAt: m.createdAt })) });
  }),
);

router.get('/board', asyncHandler(async (req, res) => res.json(await familyBoard(uid(req), 'this'))));

router.post(
  '/invite',
  asyncHandler(async (req, res) => {
    const { name } = parse(z.object({ name: z.string().trim().min(1, 'Номро нависед').max(40) }), req.body);
    if (!telegramEnabled()) throw new HttpError(503, 'TELEGRAM_DISABLED', 'Telegram-бот танзим нашудааст');
    const userId = uid(req);
    if ((await prisma.familyMember.count({ where: { ownerId: userId } })) >= 10) throw badRequest('TOO_MANY', 'Ҳадди аксар 10 нафар');
    const bot = await botUsername();
    if (!bot) throw new HttpError(502, 'TELEGRAM_UNAVAILABLE', 'Бо Telegram пайваст нашуд');
    const inv = await createFamilyInvite(userId, name);
    res.json({ id: inv.id, url: `https://t.me/${bot}?start=fam_${inv.code}` });
  }),
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const r = await prisma.familyMember.deleteMany({ where: { id: req.params.id, ownerId: uid(req) } });
    if (!r.count) throw new HttpError(404, 'NOT_FOUND', 'Ёфт нашуд');
    res.json({ ok: true });
  }),
);

export default router;
