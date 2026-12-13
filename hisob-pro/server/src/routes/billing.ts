/** 👑 Тарифҳо — тарафи корбар */
import { Router } from 'express';
import { asyncHandler, uid } from '../lib/http.js';
import { HttpError } from '../lib/errors.js';
import { billingStatus, startTrial } from '../services/billing.js';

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
