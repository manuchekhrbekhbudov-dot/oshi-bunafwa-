/**
 * 🔐 Аудити амният: корбари B набояд маълумоти корбари A-ро бинад, иваз кунад ё нест кунад (IDOR),
 * ва ҳамаи endpoint-ҳои шахсӣ бе сессия 401 диҳанд.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';

const hasDb = !!process.env.TEST_DATABASE_URL;

describe.skipIf(!hasDb)('🔐 амният: ҷудоии маълумоти корбарон (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let A: ReturnType<typeof request.agent>;
  let B: ReturnType<typeof request.agent>;
  const ids: Record<string, string> = {};
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dushanbe' }).format(new Date());

  beforeAll(async () => {
    ({ prisma } = await import('../src/lib/prisma.js'));
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe('TRUNCATE "User" CASCADE');
    app = createApp();
    A = request.agent(app);
    B = request.agent(app);
    await A.post('/api/auth/register').send({ name: 'Али', email: 'sec-a@test.tj', password: 'parol1234' }).expect(201);
    await B.post('/api/auth/register').send({ name: 'Вали', email: 'sec-b@test.tj', password: 'parol1234' }).expect(201);

    const ok = (r: request.Response) => {
      if (r.status >= 300) throw new Error(`${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    };
    ids.account = ok(await A.post('/api/accounts').send({ name: 'Нақд A', type: 'CASH', currency: 'TJS' })).account.id;
    ids.account2 = ok(await A.post('/api/accounts').send({ name: 'Корт A', type: 'CARD', currency: 'TJS' })).account.id;
    ids.category = ok(await A.post('/api/categories').send({ name: 'Махфӣ A', kind: 'EXPENSE' })).category.id;
    await A.post('/api/transactions').send({ type: 'INCOME', amount: '1000', accountId: ids.account, occurredAt: `${day}T08:00` }).expect(201);
    ids.tx = ok(await A.post('/api/transactions').send({ type: 'EXPENSE', amount: '50', accountId: ids.account, categoryId: ids.category, occurredAt: `${day}T09:00` })).transaction.id;
    ids.transfer = ok(await A.post('/api/transfers').send({ fromAccountId: ids.account, toAccountId: ids.account2, amount: '100', occurredAt: `${day}T10:00` })).transfer.id;
    const debt = ok(await A.post('/api/debts').send({ direction: 'LENT', counterparty: 'Карим', amount: '300', currency: 'TJS', issuedAt: `${day}T10:00` }));
    ids.debt = debt.debt.id;
    const pay = ok(await A.post(`/api/debts/${ids.debt}/payments`).send({ amount: '100', paidAt: `${day}T11:00` }));
    ids.payment = (pay.debt ?? pay).payments?.[0]?.id ?? pay.payment?.id;
    const goal = ok(await A.post('/api/goals').send({ title: 'Мошин', target: '10000' }));
    ids.goal = goal.goal.id;
    const contrib = ok(await A.post(`/api/goals/${ids.goal}/contributions`).send({ amount: '100' }));
    ids.contribution = contrib.contribution?.id ?? contrib.goal?.contributions?.[0]?.id ?? '';
    ids.routine = ok(await A.post('/api/routines').send({ title: 'Кор', days: '12345', leaveTime: '08:00' })).routine.id;
    ids.recurring = ok(await A.post('/api/recurring').send({ title: 'ИнтернетA', amount: '200', dayOfMonth: 5 })).recurring.id;
    ok(await A.put(`/api/budgets/${ids.category}`).send({ amount: '500' }));
    ids.medicine = ok(await A.post('/api/medicines').send({ name: 'Дору', times: '08:00' })).medicine.id;
    ids.event = ok(await A.post('/api/events').send({ title: 'Модар', date: '1990-05-01', kind: 'birthday' })).event?.id ?? '';
    ids.habit = ok(await A.post('/api/habits').send({ title: 'Варзиш' })).habit.id;
    const shop = ok(await A.post('/api/shop').send({ text: 'нонA' }));
    ids.shop = shop.open?.[0]?.id ?? '';
    ids.kid = ok(await A.post('/api/kids').send({ name: 'Алӣ' })).kid.id;
    const dose = await prisma.medicineDose.findFirst({ where: { medicine: { id: ids.medicine } } });
    ids.dose = dose?.id ?? 'none';
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it('ҳамаи ID-ҳо сохта шуданд', () => {
    for (const [k, v] of Object.entries(ids)) if (k !== 'dose') expect(v, k).toBeTruthy();
  });

  it('IDOR: B ба маълумоти A дастрасӣ надорад (ҳеҷ ҷавоби 2xx)', async () => {
    const attempts: [string, string, object?][] = [
      ['get', `/api/transactions/${ids.tx}/photo`],
      ['patch', `/api/accounts/${ids.account}`, { name: 'hack' }],
      ['delete', `/api/accounts/${ids.account}`],
      ['patch', `/api/categories/${ids.category}`, { name: 'hack' }],
      ['delete', `/api/categories/${ids.category}`],
      ['patch', `/api/transactions/${ids.tx}`, { amount: '1' }],
      ['delete', `/api/transactions/${ids.tx}`],
      ['delete', `/api/transactions/${ids.tx}/photo`],
      ['patch', `/api/transfers/${ids.transfer}`, { amount: '1' }],
      ['delete', `/api/transfers/${ids.transfer}`],
      ['get', `/api/debts/${ids.debt}`],
      ['patch', `/api/debts/${ids.debt}`, { counterparty: 'hack' }],
      ['delete', `/api/debts/${ids.debt}`],
      ['post', `/api/debts/${ids.debt}/payments`, { amount: '1', paidAt: `${day}T12:00` }],
      ['delete', `/api/debts/${ids.debt}/payments/${ids.payment}`],
      ['patch', `/api/goals/${ids.goal}`, { title: 'hack' }],
      ['delete', `/api/goals/${ids.goal}`],
      ['post', `/api/goals/${ids.goal}/contributions`, { amount: '1' }],
      ['delete', `/api/goals/${ids.goal}/contributions/${ids.contribution}`],
      ['patch', `/api/routines/${ids.routine}`, { title: 'hack' }],
      ['delete', `/api/routines/${ids.routine}`],
      ['patch', `/api/recurring/${ids.recurring}`, { title: 'hack' }],
      ['delete', `/api/recurring/${ids.recurring}`],
      ['post', `/api/recurring/${ids.recurring}/pay`, {}],
      ['post', `/api/recurring/${ids.recurring}/skip`, {}],
      ['put', `/api/budgets/${ids.category}`, { amount: '1' }],
      ['delete', `/api/budgets/${ids.category}`],
      ['patch', `/api/medicines/${ids.medicine}`, { name: 'hack' }],
      ['delete', `/api/medicines/${ids.medicine}`],
      ['post', `/api/medicines/doses/${ids.dose}/take`, {}],
      ['patch', `/api/events/${ids.event}`, { title: 'hack' }],
      ['delete', `/api/events/${ids.event}`],
      ['patch', `/api/habits/${ids.habit}`, { title: 'hack' }],
      ['delete', `/api/habits/${ids.habit}`],
      ['post', `/api/habits/${ids.habit}/done`, { done: true }],
      ['post', `/api/shop/${ids.shop}/buy`, { price: '1' }],
      ['delete', `/api/shop/${ids.shop}`],
      ['patch', `/api/kids/${ids.kid}`, { name: 'hack' }],
      ['delete', `/api/kids/${ids.kid}`],
      ['post', `/api/kids/${ids.kid}/tx`, { amount: 5 }],
    ];
    const leaks: string[] = [];
    for (const [m, url, body] of attempts) {
      const r = await (B as unknown as Record<string, (u: string) => request.Test>)[m](url).send(body ?? {});
      if (r.status < 400) leaks.push(`${m.toUpperCase()} ${url} → ${r.status}`);
    }
    expect(leaks).toEqual([]);
  });

  it('рӯйхатҳои B маълумоти A-ро нишон намедиҳанд', async () => {
    const lists = ['/api/accounts', '/api/categories', '/api/transactions', '/api/transfers', '/api/debts', '/api/goals', '/api/routines', '/api/recurring', '/api/budgets', '/api/medicines', '/api/events', '/api/habits', '/api/shop', '/api/kids', '/api/family', '/api/body', '/api/food/diary'];
    for (const u of lists) {
      const r = await B.get(u);
      expect(r.status, u).toBeLessThan(400);
      const s = JSON.stringify(r.body);
      for (const secret of ['Нақд A', 'Махфӣ A', 'Карим', 'Мошин', 'ИнтернетA', 'Модар', 'Варзиш', 'Алӣ', 'Дору']) expect(s.includes(secret), `${u} contains ${secret}`).toBe(false);
    }
  });

  it('маълумоти A пас аз ҳамлаҳо бетағйир', async () => {
    const tx = (await A.get('/api/transactions')).body.items.find((t: { id: string }) => t.id === ids.tx);
    expect(tx).toMatchObject({ amount: '50.00' });
    const acc = (await A.get('/api/accounts')).body.accounts.find((a: { id: string }) => a.id === ids.account);
    expect(acc.name).toBe('Нақд A');
    expect((await A.get('/api/kids')).body.kids[0]).toMatchObject({ name: 'Алӣ', balance: '0.00' });
  });

  it('бе сессия — 401 барои ҳамаи endpoint-ҳои шахсӣ', async () => {
    const anon = request(app);
    const urls = ['/api/accounts', '/api/transactions', '/api/reports/dashboard', '/api/debts', '/api/goals', '/api/kids', '/api/family', '/api/body', '/api/food/diary', '/api/ai', '/api/lock', '/api/spend-plan', '/api/achievements', '/api/auth/me'];
    for (const u of urls) expect((await anon.get(u)).status, u).toBe(401);
  });

  it('CSRF: дархости тағйирдиҳанда аз origin-и бегона рад мешавад', async () => {
    const r = await A.post('/api/accounts').set('Origin', 'https://evil.example').send({ name: 'x', type: 'CASH', currency: 'TJS' });
    expect(r.status).toBe(403);
  });

  it('сарлавҳаҳои амниятӣ ва cookie', async () => {
    const r = await request(app).post('/api/auth/login').send({ login: 'sec-a@test.tj', password: 'parol1234' });
    const cookie = String(r.headers['set-cookie'] ?? '');
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=(Lax|Strict)/i);
    const h = (await request(app).get('/api/health')).headers;
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-powered-by']).toBeUndefined();
  });

  it('хатои сервер stack ё SQL-ро ошкор намекунад', async () => {
    const r = await A.get('/api/transactions?from=not-a-date');
    expect(JSON.stringify(r.body)).not.toMatch(/prisma|stack|at \w+ \(|SELECT /i);
  });

  it('webhook бе калиди махфӣ рад мешавад; паёми бегона бе пайваст маълумот намедиҳад', async () => {
    const r = await request(app).post('/api/telegram/webhook').send({ message: { text: '/start', chat: { id: 1, type: 'private' } } });
    expect(r.status).toBeGreaterThanOrEqual(401);
  });

  it('пароли нодуруст — паёми умумӣ (бе ошкор кардани мавҷудияти email)', async () => {
    const a = await request(app).post('/api/auth/login').send({ login: 'sec-a@test.tj', password: 'wrongpass1' });
    const b = await request(app).post('/api/auth/login').send({ login: 'nobody@test.tj', password: 'wrongpass1' });
    expect(a.status).toBe(b.status);
    expect(a.body.error?.message).toBe(b.body.error?.message);
  });

  it('нишонаҳо бо HTML рад мешаванд (паёми бот вайрон намешавад)', async () => {
    await A.post('/api/habits').send({ title: 'x', icon: '<b>' }).expect(400);
    await A.post('/api/kids').send({ name: 'x', icon: 'a&b' }).expect(400);
  });

  it('Telegram: update-и такрорӣ (ҳамон update_id) дубора сабт намешавад', async () => {
    const bot = await import('../src/services/telegram/bot.js');
    const sentTexts: string[] = [];
    bot.setTelegramSender(async (method, body) => {
      if (method === 'sendMessage') sentTexts.push(String(body.text));
      return true;
    });
    try {
      const u = { update_id: 777001, message: { text: '/help', chat: { id: 555001, type: 'private' } } };
      await bot.handleUpdate(u);
      const n = sentTexts.length;
      expect(n).toBeGreaterThan(0);
      await bot.handleUpdate(u);
      expect(sentTexts.length).toBe(n);
    } finally {
      bot.setTelegramSender(null);
    }
  });

  it('паролҳо: scrypt, ҳаши кӯҳнаи bcrypt қабул ва иваз мешавад', async () => {
    const auth = await import('../src/services/auth.js');
    const bcrypt = (await import('bcryptjs')).default;
    const h = await auth.hashPassword('Парол123');
    expect(h).toMatch(/^s1\$16384\$8\$1\$/);
    expect(await auth.verifyPassword('Парол123', h)).toBe(true);
    expect(await auth.verifyPassword('Парол124', h)).toBe(false);
    // корбари кӯҳна бо bcrypt
    const old = await bcrypt.hash('kuhna1234', 4);
    await prisma.user.update({ where: { email: 'sec-b@test.tj' }, data: { passwordHash: old } });
    await request(app).post('/api/auth/login').send({ login: 'sec-b@test.tj', password: 'kuhna1234' }).expect(200);
    const u = await prisma.user.findUniqueOrThrow({ where: { email: 'sec-b@test.tj' } });
    expect(u.passwordHash).toMatch(/^s1\$/);
    await request(app).post('/api/auth/login').send({ login: 'sec-b@test.tj', password: 'kuhna1234' }).expect(200);
    await request(app).post('/api/auth/login').send({ login: 'sec-b@test.tj', password: 'galat1234' }).expect(401);
  });

  it('🚫 корбар ботро баст → қайд мешавад, паём намеравад; паёми нав → кушода', async () => {
    const bot = await import('../src/services/telegram/bot.js');
    const tr = await import('../src/services/telegram/transport.js');
    let calls = 0;
    bot.setTelegramSender(async (method) => {
      if (method === 'sendMessage') { calls++; throw new Error('Telegram sendMessage: Forbidden: bot was blocked by the user'); }
      return true;
    });
    const u = await prisma.user.findUniqueOrThrow({ where: { email: 'sec-a@test.tj' } });
    await prisma.telegramLink.deleteMany({ where: { chatId: '990001' } });
    await prisma.telegramLink.create({ data: { userId: u.id, chatId: '990001', step: 'done' } });
    try {
      await expect(tr.send('990001', 'салом')).rejects.toThrow(/blocked/);
      expect((await prisma.telegramLink.findUniqueOrThrow({ where: { chatId: '990001' } })).botBlockedAt).toBeTruthy();
      await expect(tr.send('990001', 'боз')).rejects.toThrow(/blocked/);
      expect(calls).toBe(1); // дуюмаш ба Telegram нарафт
      // корбар ботро кушод (my_chat_member) ё навишт
      await bot.handleUpdate({ my_chat_member: { chat: { id: 990001, type: 'private' }, new_chat_member: { status: 'member' } } });
      expect((await prisma.telegramLink.findUniqueOrThrow({ where: { chatId: '990001' } })).botBlockedAt).toBeNull();
      await bot.handleUpdate({ my_chat_member: { chat: { id: 990001, type: 'private' }, new_chat_member: { status: 'kicked' } } });
      expect((await prisma.telegramLink.findUniqueOrThrow({ where: { chatId: '990001' } })).botBlockedAt).toBeTruthy();
      bot.setTelegramSender(async () => true);
      await bot.handleUpdate({ message: { text: '/start', chat: { id: 990001, type: 'private' } } });
      expect((await prisma.telegramLink.findUniqueOrThrow({ where: { chatId: '990001' } })).botBlockedAt).toBeNull();
    } finally {
      bot.setTelegramSender(null);
      await prisma.telegramLink.deleteMany({ where: { chatId: '990001' } });
    }
  });

  it('🗑 корбар ҳисоби худро нест мекунад: парол + «НЕСТ», маълумот ҳама нест', async () => {
    const C = request.agent(app);
    process.env.REGISTRATION = 'open';
    const u = (await C.post('/api/auth/register').send({ name: 'Рафтанӣ', email: 'leave@test.tj', password: 'parol1234' }).expect(201)).body.user;
    delete process.env.REGISTRATION;
    const acc = (await C.get('/api/accounts')).body.accounts[0].id;
    await C.post('/api/transactions').send({ type: 'EXPENSE', amount: '10', accountId: acc, occurredAt: '2026-12-01T10:00' }).expect(201);
    // ҳама намуди маълумот (бо робитаҳои Restrict) — то нест кардан ба хато наафтад
    const d = (await C.post('/api/debts').send({ direction: 'LENT', counterparty: 'К', amount: '50', currency: 'TJS', issuedAt: '2026-12-01T10:00', accountId: acc }).expect(201)).body.debt;
    await C.post(`/api/debts/${d.id}/payments`).send({ amount: '10', accountId: acc, paidAt: '2026-12-02T10:00' }).expect(201);
    const g = (await C.post('/api/goals').send({ title: 'Г', target: '100' }).expect(201)).body.goal;
    await C.post(`/api/goals/${g.id}/contributions`).send({ amount: '5', accountId: acc }).expect(201);
    const acc2 = (await C.post('/api/accounts').send({ name: 'К2', type: 'CARD', currency: 'TJS' }).expect(201)).body.account.id;
    await C.post('/api/transfers').send({ fromAccountId: acc, toAccountId: acc2, amount: '3', occurredAt: '2026-12-01T11:00' }).expect(201);
    await C.post('/api/recurring').send({ title: 'И', amount: '20', dayOfMonth: 3, accountId: acc }).expect(201);
    await C.post('/api/kids').send({ name: 'Б' }).expect(201);
    await C.post('/api/family/invite').send({ name: 'З' });
    await C.post('/api/cars').send({ name: 'М' }).expect(201);
    await C.post('/api/wishes').send({ title: 'О', price: '9' }).expect(201);
    await C.put('/api/lock/pin').send({ pin: '1234' });
    const x = await C.get('/api/auth/me/export').expect(200);
    expect(x.headers['content-type']).toContain('spreadsheetml');
    await C.delete('/api/auth/me').send({ password: 'parol1234', confirm: 'ҳа' }).expect(400);
    await C.delete('/api/auth/me').send({ password: 'galat1234', confirm: 'НЕСТ' }).expect(400);
    expect(await prisma.user.findUnique({ where: { id: u.id } })).toBeTruthy();
    await C.delete('/api/auth/me').send({ password: 'parol1234', confirm: 'нест' }).expect(200);
    // «нарм»: пӯшида, вале 30 рӯз барқароршаванда
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).deletedAt).toBeTruthy();
    await C.get('/api/accounts').expect(401);
    // худаш бо парол 30 рӯз барқарор карда метавонад
    await request(app).post('/api/auth/login').send({ login: 'leave@test.tj', password: 'parol1234' }).expect(409);
    await C.post('/api/auth/restore').send({ login: 'leave@test.tj', password: 'parol1234' }).expect(200);
    expect((await C.get('/api/accounts').expect(200)).body.accounts.length).toBeGreaterThan(0);
    // Telegram нест → фавран нест
    expect((await C.delete('/api/auth/me').send({ password: 'parol1234', confirm: 'нест', reason: 'тест' }).expect(200)).body.pending).toBeUndefined();
    await C.get('/api/accounts').expect(401);
    // пас аз 30 рӯз — воридшавӣ ҳам, барқарор ҳам не
    await prisma.user.update({ where: { id: u.id }, data: { deletedAt: new Date(Date.now() - 30 * 86_400_000 - 1000) } });
    await request(app).post('/api/auth/login').send({ login: 'leave@test.tj', password: 'parol1234' }).expect(401);
    await request(app).post('/api/auth/restore').send({ login: 'leave@test.tj', password: 'parol1234' }).expect(401);
    // пас аз 30 рӯз — абадан, бо ҳамаи маълумот (ҳамаи робитаҳо)
    const { purgeDeleted } = await import('../src/services/accountDelete.js');
    expect((await purgeDeleted(new Date())).purged).toBeGreaterThanOrEqual(1); // санаро ба 30+ рӯз пеш гузоштем
    expect(await prisma.user.findUnique({ where: { id: u.id } })).toBeNull();
    expect(await prisma.transaction.count({ where: { userId: u.id } })).toBe(0);
    expect(await prisma.account.count({ where: { userId: u.id } })).toBe(0);
    // корбари дигар осеб надид
    expect((await A.get('/api/accounts').expect(200)).body.accounts.length).toBeGreaterThan(0);
  });
});
