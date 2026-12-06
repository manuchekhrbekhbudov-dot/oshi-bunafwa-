import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { signInitData, verifyInitData } from '../src/services/telegram/webapp.js';

const hasDb = !!process.env.TEST_DATABASE_URL;
process.env.TELEGRAM_BOT_TOKEN = 'test-token:webapp';
const TOKEN = 'test-token:webapp';
const now = () => String(Math.floor(Date.now() / 1000));

describe('Telegram Mini App: имзо', () => {
  it('имзои дуруст, нодуруст ва кӯҳна', () => {
    const data = signInitData({ auth_date: now(), user: JSON.stringify({ id: 555, first_name: 'Алӣ' }), query_id: 'q1' }, TOKEN);
    expect(verifyInitData(data, TOKEN)).toMatchObject({ telegramId: '555' });
    expect(verifyInitData(data, 'other-token')).toBeNull();
    expect(verifyInitData(data.replace('555', '556'), TOKEN)).toBeNull(); // тағйир дода шуд
    const old = signInitData({ auth_date: String(Math.floor(Date.now() / 1000) - 2 * 86400), user: JSON.stringify({ id: 555 }) }, TOKEN);
    expect(verifyInitData(old, TOKEN)).toBeNull();
    expect(verifyInitData('hash=abc', TOKEN)).toBeNull();
  });
});

describe.skipIf(!hasDb)('Telegram Mini App: вуруд бе парол (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let bot: typeof import('../src/services/telegram/bot.js');
  const CHAT = 991555;

  beforeAll(async () => {
    ({ prisma } = await import('../src/lib/prisma.js'));
    bot = await import('../src/services/telegram/bot.js');
    bot.setTelegramSender(async (method) => (method === 'getMe' ? { username: 'hisob_test_bot' } : true));
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe('TRUNCATE "User", "Session", "TelegramLink", "TelegramLinkCode" CASCADE');
    app = createApp();
    const A = request.agent(app);
    await A.post('/api/auth/register').send({ name: 'Алӣ', email: 'webapp@test.tj', password: 'parol1234' }).expect(201);
    const code = (await A.post('/api/telegram/link').expect(200)).body.url.split('start=')[1];
    await request(app).post('/api/telegram/webhook').set('x-telegram-bot-api-secret-token', bot.webhookSecret())
      .send({ message: { text: `/start ${code}`, chat: { id: CHAT, type: 'private' }, from: { id: CHAT } } }).expect(200);
  });

  it('initData-и дуруст → сессия; корбари пайвастнашуда → 404; бардурӯғ → 401', async () => {
    const B = request.agent(app);
    const initData = signInitData({ auth_date: now(), user: JSON.stringify({ id: CHAT, first_name: 'Алӣ' }) }, TOKEN);
    const r = await B.post('/api/auth/telegram-webapp').send({ initData }).expect(200);
    expect(r.body.user.email).toBe('webapp@test.tj');
    expect((await B.get('/api/auth/me').expect(200)).body.user.email).toBe('webapp@test.tj');
    const stranger = signInitData({ auth_date: now(), user: JSON.stringify({ id: 1234 }) }, TOKEN);
    expect((await request(app).post('/api/auth/telegram-webapp').send({ initData: stranger }).expect(404)).body.error.code).toBe('NOT_LINKED');
    const fake = signInitData({ auth_date: now(), user: JSON.stringify({ id: CHAT }) }, 'wrong-token');
    await request(app).post('/api/auth/telegram-webapp').send({ initData: fake }).expect(401);
  });
});
