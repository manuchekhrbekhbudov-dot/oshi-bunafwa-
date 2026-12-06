import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { consecutiveDays } from '../src/services/achievements.js';

const hasDb = !!process.env.TEST_DATABASE_URL;
process.env.TELEGRAM_BOT_TOKEN = 'test-token:awards';

describe('медалҳо (соф)', () => {
  it('рӯзҳои пай дар пай', () => {
    expect(consecutiveDays(new Set(['2027-01-09', '2027-01-10', '2027-01-11']), '2027-01-11')).toBe(3);
    expect(consecutiveDays(new Set(['2027-01-09', '2027-01-10']), '2027-01-11')).toBe(2); // имрӯз ҳанӯз не
    expect(consecutiveDays(new Set(['2027-01-08']), '2027-01-11')).toBe(0);
  });
});

describe.skipIf(!hasDb)('медалҳо (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let bot: typeof import('../src/services/telegram/bot.js');
  let A: ReturnType<typeof request.agent>;
  let userId = '';
  const CHAT = 991666;
  const sent: string[] = [];

  beforeAll(async () => {
    ({ prisma } = await import('../src/lib/prisma.js'));
    bot = await import('../src/services/telegram/bot.js');
    bot.setTelegramSender(async (method, body) => {
      if (method === 'getMe') return { username: 'hisob_test_bot' };
      if (method === 'sendMessage') sent.push(String(body.text));
      return true;
    });
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe('TRUNCATE "User", "Session", "Account", "Category", "Transaction", "TelegramLink", "TelegramLinkCode", "Achievement", "Habit", "ShopItem" CASCADE');
    app = createApp();
    A = request.agent(app);
    userId = (await A.post('/api/auth/register').send({ name: 'Алӣ', email: 'awards@test.tj', password: 'parol1234' }).expect(201)).body.user.id;
    const code = (await A.post('/api/telegram/link').expect(200)).body.url.split('start=')[1];
    const hook = (u: object) => request(app).post('/api/telegram/webhook').set('x-telegram-bot-api-secret-token', bot.webhookSecret()).send(u).expect(200);
    await hook({ message: { text: `/start ${code}`, chat: { id: CHAT, type: 'private' }, from: { id: CHAT } } });
    await hook({ callback_query: { id: 'c', data: 'income:skip', message: { chat: { id: CHAT, type: 'private' } } } });
  });

  it('ҳанӯз ҳеҷ медал нест; пас аз сабт — «Оғози роҳ» ва табрик як бор', async () => {
    let list = (await A.get('/api/achievements').expect(200)).body.achievements;
    expect(list.length).toBeGreaterThan(10);
    expect(list.every((a: { unlockedAt: string | null }) => !a.unlockedAt)).toBe(true);
    const cash = (await A.get('/api/accounts')).body.accounts[0].id;
    await A.post('/api/transactions').send({ type: 'EXPENSE', amount: '10', accountId: cash, occurredAt: new Date().toISOString().slice(0, 16) }).expect(201);
    sent.length = 0;
    list = (await A.get('/api/achievements').expect(200)).body.achievements;
    const first = list.find((a: { code: string }) => a.code === 'first_tx');
    expect(first).toMatchObject({ progress: 1, seen: false });
    expect(first.unlockedAt).not.toBeNull();
    expect(sent.at(-1)).toContain('Медали нав');
    expect(sent.at(-1)).toContain('Оғози роҳ');
    await A.get('/api/achievements').expect(200);
    expect(sent.filter((m) => m.includes('Оғози роҳ')).length).toBe(1);
    await A.post('/api/achievements/seen').expect(200);
    expect((await A.get('/api/achievements')).body.achievements.find((a: { code: string }) => a.code === 'first_tx').seen).toBe(true);
  });

  it('рӯйхати харид 20 → «Харидори доно»', async () => {
    await prisma.shopItem.createMany({ data: Array.from({ length: 20 }, (_, i) => ({ userId, name: `x${i}`, done: true })) });
    const list = (await A.get('/api/achievements')).body.achievements;
    expect(list.find((a: { code: string }) => a.code === 'shop_20').unlockedAt).not.toBeNull();
  });
});
