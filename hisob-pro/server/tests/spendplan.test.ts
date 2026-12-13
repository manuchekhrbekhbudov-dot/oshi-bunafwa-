import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { computeForecast, computePlan, dueBefore, nextPayday } from '../src/services/spendPlan.js';
import { todayKey, daysBetween } from '../src/lib/dates.js';
import { formatInTimeZone } from 'date-fns-tz';

const hasDb = !!process.env.TEST_DATABASE_URL;
process.env.TELEGRAM_BOT_TOKEN = 'test-token:spend';

describe('📈 пешгӯии пул', () => {
  it('бо суръати ҳозира пул кай тамом мешавад', () => {
    // 1000 озод, рӯзе 100 сарф (1400 дар 14 рӯз), маош баъд аз 20 рӯз → ~10 рӯз мерасад
    const a = computeForecast({ today: '2026-12-01', nextPayday: '2026-12-21', available: 1000, spent14: 1400, daysLeft: 20 });
    expect(a).toMatchObject({ avgDaily: '100.00', enoughDays: 10, runoutDay: '2026-12-11', beforePayday: true, cutPerDay: '50.00' });
    // рӯзе 20 → то маош мерасад
    const b = computeForecast({ today: '2026-12-01', nextPayday: '2026-12-21', available: 1000, spent14: 280, daysLeft: 20 });
    expect(b).toMatchObject({ runoutDay: null, beforePayday: false, cutPerDay: '0.00' });
    // хароҷот нест
    expect(computeForecast({ today: '2026-12-01', nextPayday: '2026-12-21', available: 0, spent14: 0, daysLeft: 20 }).runoutDay).toBeNull();
  });
});

describe('«Имрӯз чанд сарф кунам?» (ҳисобкунии соф)', () => {
  it('санаи маоши навбатӣ', () => {
    expect(nextPayday('2027-03-06', 10)).toBe('2027-03-10');
    expect(nextPayday('2027-03-10', 10)).toBe('2027-04-10'); // рӯзи маош — давраи нав
    expect(nextPayday('2027-03-20', 10)).toBe('2027-04-10');
    expect(nextPayday('2027-01-31', 31)).toBe('2027-02-28'); // моҳи кӯтоҳ
    expect(nextPayday('2027-12-25', 5)).toBe('2028-01-05');
  });

  it('пардохтҳои доимӣ то маош', () => {
    expect(dueBefore('2027-03-06', '2027-04-10', 15)).toEqual(['2027-03-15']);
    expect(dueBefore('2027-03-06', '2027-04-10', 3)).toEqual(['2027-04-03']);
    expect(dueBefore('2027-03-06', '2027-03-10', 20)).toEqual([]);
  });

  it('ҳаррӯза, монд ва ҳолат', () => {
    const p = computePlan({ today: '2027-03-06', payday: 10, balance: '1000', spentToday: '50', reserve: '200', upcomingTotal: '50' });
    // дастрас = 1000 + 50 − 200 − 50 = 800; 4 рӯз (6, 7, 8, 9) → 200
    expect(p).toMatchObject({ nextPayday: '2027-03-10', daysLeft: 4, available: '800.00', daily: '200.00', leftToday: '150.00', pct: 25, state: 'ok' });
    expect(computePlan({ today: '2027-03-06', payday: 10, balance: '600', spentToday: '190', reserve: '0', upcomingTotal: '0' }).state).toBe('warn');
    expect(computePlan({ today: '2027-03-06', payday: 10, balance: '-100', spentToday: '300', reserve: '0', upcomingTotal: '0' })).toMatchObject({ daily: '50.00', leftToday: '-250.00', state: 'over' });
    expect(computePlan({ today: '2027-03-06', payday: 10, balance: '-500', spentToday: '0', reserve: '0', upcomingTotal: '0' })).toMatchObject({ daily: '0.00', state: 'over' });
  });
});

describe.skipIf(!hasDb)('нақшаи сарф ва тақвим (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let bot: typeof import('../src/services/telegram/bot.js');
  let A: ReturnType<typeof request.agent>;
  let cash = '';
  let food = '';
  let salary = '';
  const CHAT = 990777;
  const sent: string[] = [];
  const hook = (u: object) => request(app).post('/api/telegram/webhook').set('x-telegram-bot-api-secret-token', bot.webhookSecret()).send(u).expect(200);
  const say = (text: string) => hook({ message: { text, chat: { id: CHAT, type: 'private' }, from: { id: CHAT } } });
  const last = () => sent[sent.length - 1] ?? '';
  const now16 = () => formatInTimeZone(new Date(), 'Asia/Dushanbe', "yyyy-MM-dd'T'HH:mm");

  beforeAll(async () => {
    ({ prisma } = await import('../src/lib/prisma.js'));
    bot = await import('../src/services/telegram/bot.js');
    bot.setTelegramSender(async (method, body) => {
      if (method === 'getMe') return { username: 'hisob_test_bot' };
      if (method === 'sendMessage') sent.push(String(body.text));
      if (method === 'getFile') return { file_path: 'voice/1.oga' };
      return true;
    });
    bot.setTelegramTransport({ download: async () => Buffer.from('OggS-fake') });
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe('TRUNCATE "User", "Session", "Account", "Category", "Transaction", "TelegramLink", "TelegramLinkCode", "RecurringPayment" CASCADE');
    app = createApp();
    A = request.agent(app);
    await A.post('/api/auth/register').send({ name: 'Алӣ', email: 'spend@test.tj', password: 'parol1234' }).expect(201);
    cash = (await A.get('/api/accounts')).body.accounts[0].id;
    food = (await A.get('/api/categories?kind=EXPENSE')).body.categories.find((c: { name: string }) => c.name === 'Хӯрок').id;
    salary = (await A.get('/api/categories?kind=INCOME')).body.categories[0].id;
    const code = (await A.post('/api/telegram/link').expect(200)).body.url.split('start=')[1];
    await say(`/start ${code}`);
    await hook({ callback_query: { id: 'c', data: 'income:skip', message: { chat: { id: CHAT, type: 'private' } } } });
  });
  afterAll(() => { bot?.setTelegramSender(null); bot?.setTelegramTransport(null); });

  it('бе рӯзи маош — хомӯш; санҷиши майдонҳо', async () => {
    expect((await A.get('/api/spend-plan').expect(200)).body).toMatchObject({ enabled: false, payday: null });
    await A.put('/api/spend-plan').send({ payday: 0 }).expect(400);
    await A.put('/api/spend-plan').send({ payday: 10, reserve: '-5' }).expect(400);
    await say('/pul');
    expect(last()).toContain('Рӯзи маошро дар сайт муайян кунед');
  });

  it('ҳисоб: баланс − захира − пардохтҳо ÷ рӯзҳо', async () => {
    const today = todayKey();
    const day = Number(today.slice(8, 10));
    await A.post('/api/transactions').send({ type: 'INCOME', amount: '3000', accountId: cash, categoryId: salary, occurredAt: now16() }).expect(201);
    await A.post('/api/transactions').send({ type: 'EXPENSE', amount: '100', accountId: cash, categoryId: food, occurredAt: now16() }).expect(201);
    await A.post('/api/recurring').send({ title: 'Интернет', amount: '200', dayOfMonth: day }).expect(201);
    const payday = day === 28 ? 27 : 28;
    const p = (await A.put('/api/spend-plan').send({ payday, reserve: '500' }).expect(200)).body;
    const pay = nextPayday(today, payday);
    const days = daysBetween(today, pay).length - 1;
    const available = 3000 - 100 + 100 - 500 - 200;
    expect(p).toMatchObject({ enabled: true, payday, reserve: '500.00', balance: '2900.00', nextPayday: pay, daysLeft: days, available: `${available}.00`, upcomingTotal: '200.00', spentToday: '100.00' });
    expect(p.upcoming).toEqual([expect.objectContaining({ title: 'Интернет', day: today, amount: '200.00' })]);
    expect(Number(p.daily)).toBeCloseTo(Math.floor((available / days) * 100) / 100, 2);
    await say('/pul');
    expect(last()).toContain('Имрӯз сарф кардан мумкин:');
    expect(last()).toContain(`<b>${days}</b> рӯз`);
    expect(last()).toContain('🔒 Захира: 500.00 смн');
    // /limit нишон медиҳад, ки меъёр «то рӯзи маош» аст
    await say('/limit');
    expect(last()).toContain('то рӯзи маош');
  });

  it('менюи поёни бот: ҳамаи фармонҳо тугма доранд', async () => {
    // поён: танҳо 6 тугма (2 қатор), боқимонда дар «☰ Боз»
    const kb = bot.menuKeyboard('tg').keyboard.flat().map((b) => b.text);
    expect(kb).toEqual(['📊 Имрӯз', '💵 Чанд сарф кунам?', '💰 Баланс', '🗓 Моҳ', '🤝 Қарзҳо', '☰ Боз']);
    const more = bot.moreKeyboard('tg').inline_keyboard.flat().map((b) => b.text);
    expect(more).toEqual(expect.arrayContaining(['💊 Доруҳо', '🛒 Рӯйхати харид', '🏆 Медалҳо', '❓ Кӯмак']));
    expect(kb.length + more.length).toBeGreaterThanOrEqual(20);
    await say('☰ Боз');
    expect(last()).toContain('Боз');
    // тугмаи «🚦 Меъёр» аз «☰ Боз» ҳамон фармонро иҷро мекунад
    await hook({ callback_query: { id: 'm', data: 'menu:limit', message: { chat: { id: CHAT, type: 'private' } }, from: { id: CHAT } } });
    expect(last()).toContain('Меъёри ҳозира');
    // тугмаҳои кӯҳна (клавиатураи пешина) ҳам кор мекунанд
    await say('💵 Чанд сарф кунам?');
    expect(last()).toContain('Имрӯз сарф кардан мумкин:');
    await say('🚦 Меъёр');
    expect(last()).toContain('Меъёри ҳозира');
    await say('❓ Кӯмак');
    expect(last()).not.toContain('нофаҳмо');
  });

  it('тақвими моҳ', async () => {
    const today = todayKey();
    const c = (await A.get(`/api/reports/calendar?month=${today.slice(0, 7)}`).expect(200)).body;
    const d = c.days.find((x: { day: string }) => x.day === today);
    expect(d).toMatchObject({ income: '3000.00', expense: '100.00', count: 2 });
    expect(c.days.length).toBeGreaterThanOrEqual(28);
    expect(c.maxExpense).toBe('100');
    await A.get('/api/reports/calendar?month=2027-13').expect(400);
  });
  it('🎤 паёми овозӣ → хароҷот', async () => {
    const voice = await import('../src/services/telegram/voice.js');
    const prev = process.env.GROQ_API_KEY;
    delete process.env.GROQ_API_KEY;
    await hook({ message: { voice: { file_id: 'v1', duration: 3 }, chat: { id: CHAT, type: 'private' }, from: { id: CHAT } } });
    expect(last()).toContain('фаъол нест');
    voice.setTranscriber(async () => 'Сиву панҷ сомонӣ нон');
    try {
      const before = await prisma.transaction.count();
      await hook({ message: { voice: { file_id: 'v1', duration: 3 }, chat: { id: CHAT, type: 'private' }, from: { id: CHAT } } });
      expect(sent.some((x) => x.includes('🎤 «Сиву панҷ сомонӣ нон»'))).toBe(true);
      expect(await prisma.transaction.count()).toBe(before + 1);
      const tx = await prisma.transaction.findFirst({ orderBy: { createdAt: 'desc' }, include: { category: true } });
      expect(tx).toMatchObject({ type: 'EXPENSE' });
      expect(String(tx!.amount)).toBe('35');
      expect(tx!.category?.name).toBe('Хӯрок');
      voice.setTranscriber(async () => 'салом');
      await hook({ message: { voice: { file_id: 'v1', duration: 3 }, chat: { id: CHAT, type: 'private' }, from: { id: CHAT } } });
      expect(last()).toContain('Маблағро нашунидам');
      await hook({ message: { voice: { file_id: 'v1', duration: 120 }, chat: { id: CHAT, type: 'private' }, from: { id: CHAT } } });
      expect(last()).toContain('Хеле дароз');
    } finally {
      voice.setTranscriber(null);
      if (prev) process.env.GROQ_API_KEY = prev;
    }
  });

  it('/sol — натиҷаи сол дар бот', async () => {
    await say('/sol');
    expect(last()).toContain('дар як нигоҳ');
    expect(last()).toContain('Унвони ту');
  });
});

describe.skipIf(!hasDb)('🎆 сол дар як нигоҳ', () => {
  it('/reports/year', async () => {
    const { createApp } = await import('../src/app.js');
    const { prisma } = await import('../src/lib/prisma.js');
    await prisma.$executeRawUnsafe('TRUNCATE "User", "Session", "Account", "Category", "Transaction" CASCADE');
    const A = request.agent(createApp());
    await A.post('/api/auth/register').send({ name: 'Сол', email: 'year@test.tj', password: 'parol1234' }).expect(201);
    const acc = (await A.get('/api/accounts')).body.accounts[0].id;
    const exp = (await A.get('/api/categories?kind=EXPENSE')).body.categories[0].id;
    const inc = (await A.get('/api/categories?kind=INCOME')).body.categories[0].id;
    const y = Number(todayKey().slice(0, 4)) - 1;
    const tx = (type: string, amount: string, categoryId: string, d: string, note?: string) =>
      A.post('/api/transactions').send({ type, amount, currency: 'TJS', accountId: acc, categoryId, occurredAt: `${y}-${d}T12:00`, note }).expect(201);
    await tx('INCOME', '5000', inc, '01-05');
    await tx('EXPENSE', '300', exp, '01-05');
    await tx('EXPENSE', '1200', exp, '03-10', 'Телефон');
    await tx('EXPENSE', '100', exp, '03-11');
    const r = (await A.get(`/api/reports/year?year=${y}`).expect(200)).body;
    expect(r).toMatchObject({ year: y, isComplete: true, txCount: 4, activeDays: 3, longestStreak: 2, savingsRate: 68, persona: 'master' });
    expect(r.summary.expense).toBe('1600.00');
    expect(r.biggest).toMatchObject({ amount: '1200.00', note: 'Телефон', day: `${y}-03-10` });
    expect(r.maxMonth).toMatchObject({ month: `${y}-03`, expense: '1300.00' });
    expect(r.topDay).toMatchObject({ day: `${y}-03-10` });
    expect(r.months).toHaveLength(12);
    expect(r.noSpendDays).toBe(r.daysPassed - 3);
    await A.get(`/api/reports/year?year=${y + 5}`).expect(400);
  });
});
