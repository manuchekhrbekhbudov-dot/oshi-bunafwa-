/** 👑 Тарифҳо — тарафи корбар */
import { Router } from 'express';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { HttpError } from '../lib/errors.js';
import { z } from 'zod';
import { billingStatus, startTrial, submitReceipt } from '../services/billing.js';

export const billingRouter = Router();

billingRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await billingStatus(uid(req)));
  }),
);

billingRouter.post(
  '/trial',
  asyncHandler(async (req, res) => {
    const until = await startTrial(uid(req));
    if (!until) throw new HttpError(409, 'TRIAL_USED', 'Давраи ройгон аллакай истифода шудааст');
    res.json({ ok: true, proUntil: until });
  }),
);

/** 💳 Акси чек → ба Telegram-и соҳиб (бо тугмаҳои «✅ гузашт / ❌») */
billingRouter.post(
  '/receipt',
  asyncHandler(async (req, res) => {
    const { plan, data } = parse(z.object({ plan: z.enum(['month', 'year']), data: z.string().min(100).max(9_000_000) }), req.body);
    const m = data.match(/^data:(image\/(?:jpeg|jpg|png|webp|heic|heif));base64,/i);
    const mime = (m?.[1] ?? 'image/jpeg').toLowerCase().replace('jpg', 'jpeg');
    const img = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
    if (img.length < 500 || img.length > 6_000_000) throw new HttpError(400, 'BAD_IMAGE', 'Акс хеле хурд ё калон аст (то 6 МБ)');
    const r = await submitReceipt(uid(req), plan, img, mime);
    if (r.status === 'limited') throw new HttpError(429, 'TOO_MANY', 'Чекҳо зиёд — баъдтар кӯшиш кунед');
    if (r.status !== 'sent') throw new HttpError(503, 'RECEIPT_UNAVAILABLE', 'Ҳоло фиристода намешавад — ба «Дастгирӣ» нависед');
    res.json({ ok: true });
  }),
);
