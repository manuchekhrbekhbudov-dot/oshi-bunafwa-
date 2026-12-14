import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { activityFeed } from './services/activity.js';
import { requirePro } from './services/billing.js';
import { billingRouter } from './routes/billing.js';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { csrfGuard, requireAuth } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import authRoutes from './routes/auth.js';
import accountRoutes from './routes/accounts.js';
import categoryRoutes from './routes/categories.js';
import transactionRoutes from './routes/transactions.js';
import transferRoutes from './routes/transfers.js';
import debtRoutes from './routes/debts.js';
import reportRoutes from './routes/reports.js';
import rateRoutes from './routes/rates.js';
import telegramRoutes from './routes/telegram.js';
import routineRoutes from './routes/routines.js';
import goalRoutes from './routes/goals.js';
import recurringRoutes from './routes/recurring.js';
import budgetRoutes, { adviceRouter } from './routes/budgets.js';
import medicineRoutes, { dayMarkRouter } from './routes/medicines.js';
import { eventsRouter, healthRouter } from './routes/life.js';
import { habitsRouter, healthReportRouter, shopRouter } from './routes/wellbeing.js';
import integrationsRouter from './routes/integrations.js';
import achievementsRouter from './routes/achievements.js';
import spendPlanRouter from './routes/spendPlan.js';
import lockRouter from './routes/lock.js';
import receiptRouter from './routes/receipt.js';
import foodRouter from './routes/food.js';
import aiRouter from './routes/ai.js';
import familyRouter from './routes/family.js';
import bodyRouter from './routes/body.js';
import kidsRouter from './routes/kids.js';
import { adminRouter, noticeRouter, referralRouter } from './routes/community.js';
import { carRouter, giftRouter, todoRouter, utilityRouter, wishRouter } from './routes/extras.js';
import voiceRouter from './routes/voice.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const allowedOrigins = [config.appUrl, `http://localhost:${config.port}`];

  app.use(
    helmet({
      contentSecurityPolicy: config.isProd
        ? {
            directives: {
              // Telegram Mini App: сайт дар дохили Telegram Web/Desktop (iframe) кушода мешавад
              'frame-ancestors': ["'self'", 'https://web.telegram.org', 'https://*.telegram.org'],
            },
          }
        : false,
      // X-Frame-Options ҷои frame-ancestors-ро мегирифт ва Telegram-ро манъ мекард
      xFrameOptions: false,
    }),
  );
  app.use(cors({ origin: allowedOrigins, credentials: true }));
  // Суратҳо (base64) калонтаранд — танҳо барои роути сурат ҳудуди 8 MB
  const jsonSmall = express.json({ limit: '200kb' });
  const jsonPhoto = express.json({ limit: '8mb' });
  app.use((req, res, next) => (/^\/api\/(transactions\/[^/]+\/photo|receipt\/read|food\/check|voice|billing\/receipt)$/.test(req.path) ? jsonPhoto : jsonSmall)(req, res, next));
  app.use(cookieParser());

  // Ҷамъиятӣ ва бехатар: саҳифаи github.io месанҷад, ки сервер бедор аст (бе маълумоти корбар)
  app.get('/api/health', (_req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, name: 'Ganj', time: new Date().toISOString() });
  });

  const api = express.Router();
  api.use(csrfGuard(allowedOrigins));
  api.use(activityFeed); // 📲 амалҳо дар сайт → хабар дар Telegram
  api.use('/auth', authRoutes);
  // Ҳамаи роҳҳои зерин танҳо барои истифодабарандаи воридшуда
  api.use('/accounts', requireAuth, accountRoutes);
  api.use('/categories', requireAuth, categoryRoutes);
  api.use('/transactions', requireAuth, transactionRoutes);
  api.use('/transfers', requireAuth, transferRoutes);
  api.use('/debts', requireAuth, debtRoutes);
  api.use('/reports', requireAuth, reportRoutes);
  api.use('/rates', requireAuth, rateRoutes);
  api.use('/routines', requireAuth, routineRoutes);
  api.use('/goals', requireAuth, goalRoutes);
  api.use('/recurring', requireAuth, recurringRoutes);
  api.use('/budgets', requireAuth, budgetRoutes);
  api.use('/advice', requireAuth, adviceRouter);
  api.use('/medicines', requireAuth, medicineRoutes);
  api.use('/day-marks', requireAuth, dayMarkRouter);
  api.use('/events', requireAuth, eventsRouter);
  api.use('/health-settings', requireAuth, healthRouter);
  api.use('/habits', requireAuth, habitsRouter);
  api.use('/shop', requireAuth, shopRouter);
  api.use('/health-report', requireAuth, healthReportRouter);
  api.use('/achievements', requireAuth, achievementsRouter);
  api.use('/spend-plan', requireAuth, spendPlanRouter);
  api.use('/lock', requireAuth, lockRouter);
  api.use('/receipt', requireAuth, requirePro(), receiptRouter);
  api.use('/food', requireAuth, requirePro(/^\/check/), foodRouter);
  api.use('/ai', requireAuth, requirePro(), aiRouter);
  api.use('/family', requireAuth, requirePro(), familyRouter);
  api.use('/body', requireAuth, bodyRouter);
  api.use('/kids', requireAuth, requirePro(), kidsRouter);
  api.use('/admin', requireAuth, adminRouter);
  api.use('/referral', requireAuth, referralRouter);
  api.use('/notices', requireAuth, noticeRouter);
  api.use('/wishes', requireAuth, wishRouter);
  api.use('/gifts', requireAuth, requirePro(), giftRouter);
  api.use('/utilities', requireAuth, requirePro(), utilityRouter);
  api.use('/cars', requireAuth, requirePro(), carRouter);
  api.use('/billing', requireAuth, billingRouter);
  api.use('/todos', requireAuth, todoRouter);
  api.use('/voice', requireAuth, voiceRouter);
  api.use('/integrations', integrationsRouter); // қадамҳо аз iPhone: бо калиди шахсӣ
  api.use('/telegram', telegramRoutes); // webhook ва tick — ҷамъиятӣ; танзимот — бо requireAuth
  api.use(notFoundHandler);
  app.use('/api', api);

  // Дар production frontend-и сохташуда аз ҳамин сервер дода мешавад
  const here = path.dirname(fileURLToPath(import.meta.url));
  const clientDist = path.resolve(here, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    // /assets/* номи файл бо hash дорад → 1 сол, тағйирнопазир; index.html ва sw.js — ҳамеша тоза
    app.use('/assets', express.static(path.join(clientDist, 'assets'), { index: false, immutable: true, maxAge: '365d' }));
    app.use(
      express.static(clientDist, {
        index: false,
        maxAge: '1h',
        setHeaders: (res, file) => {
          if (/(index\.html|sw\.js|manifest\.webmanifest)$/.test(file)) res.setHeader('Cache-Control', 'no-cache');
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
