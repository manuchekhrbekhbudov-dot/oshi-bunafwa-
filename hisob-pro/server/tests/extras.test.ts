import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { fromZonedTime } from 'date-fns-tz';
import { parseTodo } from '../src/services/extras.js';

const hasDb = !!process.env.TEST_DATABASE_URL;
process.env.TELEGRAM_BOT_TOKEN = 'test-token:extras';

describe('✅ parseTodo', () => {
  it('вақт ва «пагоҳ»', () => {
    const now = fromZonedTime('2026-12-10T10:00:00', 'Asia/Dushanbe');
    const a = parseTodo('нон харидан 18:00', now);
    expect(a.title).toBe('нон харидан');
    expect(a.dueAt?.toISOString()).toBe('2026-12-10T13:00:00.000Z');
    const b = parseTodo('пагоҳ 9:30 духтур', now);
    expect(b).toMatchObject({ title: 'духтур' });
    expect(b.dueAt?.toISOString()).toBe('2026-12-11T04:30:00.000Z');
    expect(parseTodo('танҳо матн', now).dueAt).toBeNull();
  });
});

describe.skipIf(!hasDb)('🎁💍🧾🚗✅ (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let bot: typeof import('../src/services/telegram/bot.js');
  let A: ReturnType<typeof request.agent>;
  let B: ReturnType<typeof request.agent>;
  let userId = '';
  const CHAT = 771122;
  const sent: { text: string; markup: unknown }[] = [];
  const hook = (u: object) => request(app).post('/api/telegram/webhook').set('x-telegram-bot-api-secret-token', bot.webhookSecret()).send(u).expect(200);
  const say = (text: string) => hook({ message: { text, chat: { id: CHAT, type: 'private' }, from: { id: CHAT } } });
  const press = (data: string) => hook({ callback_query: { id: 'p', data, message: { chat: { id: CHAT, type: 'private' } } } });
  const last = () => sent[sent.length - 1]?.text ?? '';

  beforeAll(async () => {
    ({ prisma } = await import('../src/lib/prisma.js'));
    bot = await import('../src/services/telegram/bot.js');
    bot.setTelegramSender(async (method, body) => {
      if (method === 'getMe') return { username: 'hisob_test_bot' };
      if (method === 'sendMessage') sent.push({ text: String(body.text), markup: body.reply_markup });
      return true;
    });
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe('TRUNCATE "User" CASCADE');
    app = createApp();
    A = request.agent(app);
    B = request.agent(app);
    userId = (await A.post('/api/auth/register').send({ name: 'Алӣ', email: 'ex@test.tj', password: 'parol1234' }).expect(201)).body.user.id;
    await B.post('/api/auth/register').send({ name: 'Вали', email: 'ex2@test.tj', password: 'parol1234' });
    const code = (await A.post('/api/telegram/link').expect(200)).body.url.split('start=')[1];
    await say(`/start ${code}`);
    await press('income:skip');
  });
  afterAll(() => bot?.setTelegramSender(null));

  it('🎁 орзуҳо: тартиб, моҳҳо, харида шуд', async () => {
    let r = (await A.post('/api/wishes').send({ title: 'Телефон', price: '3000', priority: 1 }).expect(201)).body;
    expect(r.items[0]).toMatchObject({ title: 'Телефон', price: '3000.00' });
    r = (await A.post('/api/wishes').send({ title: 'Велосипед', price: '1500', priority: 2 }).expect(201)).body;
    expect(r.items.map((x: { title: string }) => x.title)).toEqual(['Телефон', 'Велосипед']);
    const id = r.items[0].id;
    r = (await A.patch(`/api/wishes/${id}`).send({ bought: true }).expect(200)).body;
    expect(r.items.find((x: { id: string }) => x.id === id).boughtAt).toBeTruthy();
    await A.post('/api/wishes').send({ title: 'x', price: '-1' }).expect(400);
    await B.delete(`/api/wishes/${id}`).expect(404);
  });

  it('💍 дафтари туҳфаҳо: ҳисоб бо одам, хароҷот, маслиҳат дар ёдраскунӣ', async () => {
    await A.post('/api/gifts').send({ direction: 'RECEIVED', person: 'Карим', event: 'Тӯйи писар', amount: '500', day: '2026-06-01' }).expect(201);
    const before = (await A.get('/api/transactions')).body.items.length;
    const r = (await A.post('/api/gifts').send({ direction: 'GIVEN', person: 'карим ', event: 'Зодрӯз', amount: '200', asExpense: true }).expect(201)).body;
    expect(r.people[0]).toMatchObject({ person: 'Карим', received: '500.00', given: '200.00', owe: '300.00' });
    expect((await A.get('/api/transactions')).body.items.length).toBe(before + 1);
    expect((await B.get('/api/gifts')).body.entries).toHaveLength(0);
    // ёдраскунии зодрӯзи «Карим» → сатр аз дафтари туҳфаҳо
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dushanbe' }).format(new Date());
    await A.post('/api/events').send({ title: 'Карим', date: `1990-${today.slice(5)}`, kind: 'birthday' }).expect(201);
    for (const h of ['08:05', '09:05', '10:05', '12:05']) await bot.sendEventReminders(fromZonedTime(`${today}T${h}:00`, 'Asia/Dushanbe'));
    expect(sent.some((m) => m.text.includes('Аз дафтари туҳфаҳо') && m.text.includes('500.00'))).toBe(true);
  });

  it('🧾 коммуналӣ: нишондод, сарф, муқоиса, /barq, пардохт', async () => {
    let r = (await A.post('/api/utilities').send({ kind: 'power', name: 'Барқ', unit: 'кВт·с', tariff: 0.32 }).expect(201)).body;
    const id = r.meters[0].id;
    await A.post(`/api/utilities/${id}/readings`).send({ value: 1000, day: '2026-10-25' }).expect(201);
    await A.post(`/api/utilities/${id}/readings`).send({ value: 1200, day: '2026-11-25' }).expect(201);
    r = (await A.post(`/api/utilities/${id}/readings`).send({ value: 1500, day: '2026-12-09' }).expect(201)).body;
    expect(r.meter.current).toMatchObject({ used: '300.00', cost: '96.00' });
    expect(r.meter.changePct).toBe(50);
    await A.post(`/api/utilities/${id}/readings`).send({ value: 900, day: '2026-12-10' }).expect(400);
    await say('/barq 1600');
    expect(last()).toContain('100.00');
    await A.post(`/api/utilities/${id}/pay`).send({ amount: '96' }).expect(201);
    await B.post(`/api/utilities/${id}/readings`).send({ value: 2000 }).expect(404);
  });

  it('🚗 мошин: харҷ, км, равған, огоҳии 09:00', async () => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dushanbe' }).format(new Date());
    let r = (await A.post('/api/cars').send({ name: 'Матиз', odometer: 50000, oilEveryKm: 5000, insuranceUntil: day }).expect(201)).body;
    const id = r.vehicles[0].id;
    await A.post(`/api/cars/${id}/logs`).send({ kind: 'oil', amount: '150', odometer: 50000 }).expect(201);
    await A.post(`/api/cars/${id}/logs`).send({ kind: 'fuel', amount: '300', liters: 30, odometer: 50500 }).expect(201);
    r = (await A.post(`/api/cars/${id}/logs`).send({ kind: 'fuel', amount: '300', liters: 30, odometer: 54700, asExpense: false }).expect(201)).body;
    const v = r.vehicles[0];
    expect(v).toMatchObject({ odometer: 54700, km: 4700, total: '750.00', oilLeftKm: 300, insuranceDays: 0 });
    expect(v.fuelPer100).toBe('1.3');
    const at = fromZonedTime(`${day}T09:05:00`, 'Asia/Dushanbe');
    expect((await bot.sendCarReminders(at)).sent).toBe(1);
    expect(last()).toContain('Матиз');
    expect(last()).toContain('300 км');
    expect((await bot.sendCarReminders(at)).sent).toBe(0);
    await B.post(`/api/cars/${id}/logs`).send({ kind: 'fuel', amount: '1' }).expect(404);
  });

  it('✅ корҳо: сайт, /kor, ёдраскунӣ, тугма', async () => {
    const due = new Date(Date.now() - 60_000).toISOString();
    const r = (await A.post('/api/todos').send({ title: 'Ба бонк рафтан', dueAt: due }).expect(201)).body;
    const id = r.todos[0].id;
    expect((await bot.sendTodoReminders(new Date())).sent).toBe(1);
    expect(last()).toContain('Ба бонк рафтан');
    expect((await bot.sendTodoReminders(new Date())).sent).toBe(0);
    await press(`td:${id}`);
    expect((await A.get('/api/todos')).body.todos[0].done).toBe(true);
    await say('/kor нон харидан 23:59');
    expect(last()).toContain('нон харидан');
    await say('/kor');
    expect(last()).toContain('нон харидан');
    await B.patch(`/api/todos/${id}`).send({ done: false }).expect(404);
  });

  it('💱 огоҳии қурб: фаъол, тағйир → хабар', async () => {
    const rates = await import('../src/services/rates.js');
    await A.put('/api/rates/alert').send({ on: true }).expect(200);
    await prisma.user.update({ where: { id: userId }, data: { rateAlertLast: { USD: '10.000000', RUB: '0.130000' } } });
    const r = await rates.sendRateAlerts({ source: 'nbt', date: '2026-12-10', tjsPer: { TJS: '1', USD: '10.950000', RUB: '0.130000' } });
    expect(r.sent).toBe(1);
    expect(last()).toContain('1 USD = <b>10.95 смн</b>');
    const r2 = await rates.sendRateAlerts({ source: 'nbt', date: '2026-12-11', tjsPer: { TJS: '1', USD: '10.951000', RUB: '0.130000' } });
    expect(r2.sent).toBe(0); // тағйироти хурд
  });
  it('⛔ корбари басташуда: бот кор намекунад, хабари «баста шуд»', async () => {
    await prisma.user.update({ where: { id: userId }, data: { blockedAt: new Date() } });
    await say('/balance');
    expect(last()).toContain('баста шудааст');
    await say('50 нон');
    expect(last()).toContain('баста шудааст');
    expect(await prisma.transaction.count({ where: { userId, note: 'Telegram', amount: 50 } })).toBe(0);
    await prisma.user.update({ where: { id: userId }, data: { blockedAt: null } });
    await say('/balance');
    expect(last()).not.toContain('баста');
  });
});

describe.skipIf(!hasDb)('🎙 овоз дар сайт (integration)', () => {
  it('матн → хароҷот', async () => {
    const { prisma } = await import('../src/lib/prisma.js');
    const { createApp } = await import('../src/app.js');
    const voice = await import('../src/services/telegram/voice.js');
    const app = createApp();
    const A = request.agent(app);
    await prisma.user.deleteMany({ where: { email: 'voice@test.tj' } });
    process.env.REGISTRATION = 'open';
    await A.post('/api/auth/register').send({ name: 'Овоз', email: 'voice@test.tj', password: 'parol1234' }).expect(201);
    delete process.env.REGISTRATION;
    voice.setTranscriber(async (_a, name) => {
      expect(name).toBe('voice.m4a');
      return 'панҷоҳ сомонӣ нон';
    });
    try {
      const r = (await A.post('/api/voice').send({ data: Buffer.alloc(500, 1).toString('base64'), mime: 'audio/mp4' }).expect(200)).body;
      expect(r.text).toBe('панҷоҳ сомонӣ нон');
      expect(r.entry).toMatchObject({ type: 'EXPENSE' });
      expect(Number(r.entry.amount)).toBe(50);
      await A.post('/api/voice').send({ data: 'x'.repeat(120) }).expect(400);
    } finally {
      voice.setTranscriber(null);
    }
    await request(app).post('/api/voice').send({ data: 'x'.repeat(200) }).expect(401);
  });
});
