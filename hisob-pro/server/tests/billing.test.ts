import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';

const hasDb = !!process.env.TEST_DATABASE_URL;

describe.skipIf(!hasDb)('👑 Ganj Pro — тарифҳо (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let O: ReturnType<typeof request.agent>;
  let U: ReturnType<typeof request.agent>;
  let uId = '';
  beforeAll(async () => {
    process.env.REGISTRATION = 'open';
    ({ prisma } = await import('../src/lib/prisma.js'));
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe('TRUNCATE "User", "AppSetting" CASCADE');
    app = createApp();
    O = request.agent(app);
    U = request.agent(app);
    await O.post('/api/auth/register').send({ name: 'Соҳиб', email: 'owner-b@test.tj', password: 'parol1234' }).expect(201);
    uId = (await U.post('/api/auth/register').send({ name: 'Мизоҷ', email: 'client-b@test.tj', password: 'parol1234' }).expect(201)).body.user.id;
  });
  afterAll(async () => {
    delete process.env.REGISTRATION;
    await prisma?.$disconnect();
  });

  it('пешфарз ХОМӮШ: ҳама чиз ройгон, ҳеҷ чиз иваз намешавад', async () => {
    expect((await U.get('/api/billing').expect(200)).body).toMatchObject({ enabled: false, pro: true, trialAvailable: false });
    await U.post('/api/kids').send({ name: 'Алӣ' }).expect(201);
    for (const title of ['A', 'B', 'C']) await U.post('/api/goals').send({ title, target: '100' }).expect(201);
  });

  it('соҳиб фаъол мекунад → илова кардани Pro қулф, дидан озод; 2 мақсади ройгон', async () => {
    await U.put('/api/admin/billing').send({ enabled: true }).expect(403);
    expect((await O.put('/api/admin/billing').send({ enabled: true, payInfo: 'Алиф: 0000 **** 1234' }).expect(200)).body).toMatchObject({ enabled: true });
    const st = (await U.get('/api/billing')).body;
    expect(st).toMatchObject({ enabled: true, pro: false, trialAvailable: true, payInfo: 'Алиф: 0000 **** 1234', prices: { month: 19, year: 149 } });
    const r = await U.post('/api/kids').send({ name: 'Вали' }).expect(402);
    expect(r.body.error.code).toBe('PRO_REQUIRED');
    expect((await U.get('/api/kids').expect(200)).body.kids.length).toBe(1); // маълумоти ҳозира намоён
    await U.post('/api/goals').send({ title: 'D', target: '100' }).expect(402); // аллакай 3 → зиёда аз 2
    await U.post('/api/ai/chat').send({ messages: [{ role: 'user', content: 'салом' }] }).expect(402);
    // хароҷот — ҳамеша ройгон
    const acc = (await U.get('/api/accounts')).body.accounts[0].id;
    await U.post('/api/transactions').send({ type: 'EXPENSE', amount: '5', accountId: acc, occurredAt: '2026-12-13T10:00' }).expect(201);
    // соҳиб ҳамеша Pro
    expect((await O.get('/api/billing')).body.pro).toBe(true);
    await O.post('/api/kids').send({ name: 'Писар' }).expect(201);
  });

  it('7 рӯзи ройгон — як бор; админ +1 сол; бекор', async () => {
    const t = (await U.post('/api/billing/trial').expect(200)).body;
    expect(new Date(t.proUntil).getTime() - Date.now()).toBeGreaterThan(6.9 * 86_400_000);
    await U.post('/api/kids').send({ name: 'Вали' }).expect(201);
    await U.post('/api/billing/trial').expect(409);
    await U.post(`/api/admin/users/${uId}/pro`).send({ months: 12 }).expect(403);
    const g = (await O.post(`/api/admin/users/${uId}/pro`).send({ months: 12 }).expect(200)).body;
    expect(new Date(g.proUntil).getTime() - Date.now()).toBeGreaterThan(370 * 86_400_000); // аз охири давраи ройгон
    expect((await O.get(`/api/admin/users/${uId}`)).body.proUntil).toBeTruthy();
    expect((await O.get('/api/admin/billing')).body.proUsers).toBe(1);
    // паёми «Pro фаъол шуд» дар чати корбар
    expect((await U.get('/api/notices/chat')).body.messages.at(-1).text).toContain('Ganj Pro');
    await O.post(`/api/admin/users/${uId}/pro`).send({ months: 0 }).expect(200);
    await U.post('/api/kids').send({ name: 'Сеюм' }).expect(402);
  });

  it('хомӯш кардан → боз ҳама ройгон', async () => {
    await O.put('/api/admin/billing').send({ enabled: false }).expect(200);
    await U.post('/api/kids').send({ name: 'Сеюм' }).expect(201);
    expect((await U.get('/api/billing')).body).toMatchObject({ enabled: false, pro: true });
  });
});
