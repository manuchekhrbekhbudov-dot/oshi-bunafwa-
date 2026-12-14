import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';

const hasDb = !!process.env.TEST_DATABASE_URL;
process.env.TELEGRAM_BOT_TOKEN = 'test-token:receipt';

/** 💳 Чек: клиент акс мефиристад → соҳиб дар Telegram «✅ гузашт» → Pro худкор */
describe.skipIf(!hasDb)('💳 Чеки пардохт (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let bot: typeof import('../src/services/telegram/bot.js');
  let O: ReturnType<typeof request.agent>;
  let U: ReturnType<typeof request.agent>;
  let uId = '';
  const OWNER_CHAT = 555001;
  const USER_CHAT = 555002;
  const sent: { chat: string; text: string }[] = [];
  const uploads: { method: string; fields: Record<string, string> }[] = [];
  const img = 'data:image/jpeg;base64,' + Buffer.alloc(2000, 7).toString('base64');
  const hook = (u: object) => request(app).post('/api/telegram/webhook').set('x-telegram-bot-api-secret-token', bot.webhookSecret()).send(u).expect(200);
  const press = (chat: number, data: string, messageId = 77) =>
    hook({ callback_query: { id: 'p', data, message: { message_id: messageId, chat: { id: chat, type: 'private' } }, from: { id: chat } } });

  beforeAll(async () => {
    process.env.REGISTRATION = 'open';
    ({ prisma } = await import('../src/lib/prisma.js'));
    bot = await import('../src/services/telegram/bot.js');
    const tr = await import('../src/services/telegram/transport.js');
    tr.setTelegramTransport({
      call: async (method, body) => {
        if (method === 'getMe') return { username: 'ganj_test_bot' };
        if (method === 'sendMessage') sent.push({ chat: String(body.chat_id), text: String(body.text) });
        return { message_id: 1 };
      },
      upload: async (method, fields) => {
        uploads.push({ method, fields });
        return { message_id: 77 };
      },
    });
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe('TRUNCATE "User", "AppSetting" CASCADE');
    app = createApp();
    O = request.agent(app);
    U = request.agent(app);
    const oId = (await O.post('/api/auth/register').send({ name: 'Соҳиб', email: 'own-r@test.tj', password: 'parol1234' }).expect(201)).body.user.id;
    uId = (await U.post('/api/auth/register').send({ name: 'Мизоҷ', email: 'cl-r@test.tj', password: 'parol1234' }).expect(201)).body.user.id;
    await prisma.telegramLink.create({ data: { userId: oId, chatId: String(OWNER_CHAT), step: 'done' } });
    await prisma.telegramLink.create({ data: { userId: uId, chatId: String(USER_CHAT), step: 'done' } });
  });
  afterAll(async () => {
    // тарифҳоро хомӯш мекунем — тестҳои дигар бояд ҳама чизро ройгон бинанд
    await prisma?.appSetting.deleteMany({ where: { key: { startsWith: 'billing:' } } });
    const { setBilling } = await import('../src/services/billing.js');
    await setBilling({});
    delete process.env.REGISTRATION;
    const tr = await import('../src/services/telegram/transport.js');
    tr.setTelegramTransport(null);
    await prisma?.$disconnect();
  });

  it('тарифҳо хомӯш → чек қабул намешавад', async () => {
    await U.post('/api/billing/receipt').send({ plan: 'month', data: img }).expect(503);
  });

  it('чек → акс ба соҳиб бо тугмаҳо; «✅ 1 моҳ» → Pro; пахши дубора — Pro дубора илова намешавад', async () => {
    await O.put('/api/admin/billing').send({ enabled: true, payInfo: 'Алиф: 0000 **** 1234' }).expect(200);
    expect((await U.get('/api/billing')).body.pro).toBe(false);
    await U.post('/api/billing/receipt').send({ plan: 'month', data: img }).expect(200);
    const up = uploads.at(-1)!;
    expect(up.method).toBe('sendPhoto');
    expect(up.fields.chat_id).toBe(String(OWNER_CHAT));
    expect(up.fields.caption).toContain('Мизоҷ');
    expect(up.fields.caption).toContain('19 смн');
    expect(up.fields.reply_markup).toContain(`pay:m:${uId}`);
    // корбари дигар тугмаро пахш кунад — ҳеҷ чиз намешавад
    await press(USER_CHAT, `pay:y:${uId}`, 99);
    expect((await U.get('/api/billing')).body.pro).toBe(false);
    // соҳиб «✅ 1 моҳ»
    await press(OWNER_CHAT, `pay:m:${uId}`);
    const st = (await U.get('/api/billing')).body;
    expect(st.pro).toBe(true);
    const until1 = new Date(st.proUntil).getTime();
    expect(until1 - Date.now()).toBeGreaterThan(27 * 86_400_000);
    expect(sent.some((m) => m.chat === String(USER_CHAT) && m.text.includes('Ganj Pro'))).toBe(true);
    expect(sent.some((m) => m.chat === String(OWNER_CHAT) && m.text.includes('фаъол шуд'))).toBe(true);
    // пахши дубора ҳамон чек
    await press(OWNER_CHAT, `pay:y:${uId}`);
    expect(new Date((await U.get('/api/billing')).body.proUntil).getTime()).toBe(until1);
    // дар чати дастгирӣ сабт шуд
    expect((await U.get('/api/notices/chat')).body.messages.some((m: { text: string }) => m.text.includes('Чек фиристода шуд'))).toBe(true);
  });

  it('«❌ наомад» → Pro илова намешавад, ба клиент хабар', async () => {
    await U.post('/api/billing/receipt').send({ plan: 'year', data: img }).expect(200);
    expect(uploads.at(-1)!.fields.caption).toContain('149 смн');
    const before = (await U.get('/api/billing')).body.proUntil;
    await press(OWNER_CHAT, `pay:n:${uId}`, 78);
    expect((await U.get('/api/billing')).body.proUntil).toBe(before);
    expect(sent.some((m) => m.chat === String(USER_CHAT) && m.text.includes('наомадааст'))).toBe(true);
  });

  it('акси нодуруст ва спам маҳдуд', async () => {
    await U.post('/api/billing/receipt').send({ plan: 'month', data: 'data:image/jpeg;base64,' + 'A'.repeat(120) }).expect(400);
    await U.post('/api/billing/receipt').send({ plan: 'week', data: img }).expect(400);
    for (let i = 0; i < 3; i++) await U.post('/api/billing/receipt').send({ plan: 'month', data: img }).expect(200);
    await U.post('/api/billing/receipt').send({ plan: 'month', data: img }).expect(429);
  });
});
