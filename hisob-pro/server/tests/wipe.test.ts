import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';

const hasDb = !!process.env.TEST_DATABASE_URL;

describe.skipIf(!hasDb)('🧹 тоза кардани ҳамаи корбарон (integration)', () => {
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  beforeAll(async () => {
    ({ prisma } = await import('../src/lib/prisma.js'));
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe('TRUNCATE "User", "SystemFlag" CASCADE');
    const app = createApp();
    const A = request.agent(app);
    await A.post('/api/auth/register').send({ name: 'Али', email: 'wipe1@test.tj', password: 'parol1234' }).expect(201);
    const acc = (await A.get('/api/accounts')).body.accounts[0].id;
    await A.post('/api/transactions').send({ type: 'EXPENSE', amount: '10', accountId: acc, occurredAt: '2026-12-01T10:00' }).expect(201);
    await request(app).post('/api/auth/register').send({ name: 'Вали', email: 'wipe2@test.tj', password: 'parol1234' }).expect(201);
  });
  afterAll(async () => prisma?.$disconnect());

  it('формати нодуруст ё холӣ — ҳеҷ чиз нест намешавад', async () => {
    const { wipeAllUsersOnce } = await import('../src/services/wipe.js');
    expect(await wipeAllUsersOnce(undefined)).toMatchObject({ done: false, reason: 'not-set' });
    expect(await wipeAllUsersOnce('yes')).toMatchObject({ done: false, reason: 'bad-format' });
    expect(await prisma.user.count()).toBe(2);
  });

  it('як бор: ҳама корбарон ва маълумоташон нест; такрор — не', async () => {
    const { wipeAllUsersOnce } = await import('../src/services/wipe.js');
    expect(await wipeAllUsersOnce('DELETE-ALL-2026-12-10')).toEqual({ done: true, users: 2 });
    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.transaction.count()).toBe(0);
    expect(await prisma.account.count()).toBe(0);
    expect(await prisma.session.count()).toBe(0);
    // корбари нав сабти ном мекунад → калид дар Render монда бошад ҳам, дубора нест намешавад
    await prisma.user.create({ data: { email: 'new@test.tj', name: 'Нав', passwordHash: 'x' } });
    expect(await wipeAllUsersOnce('DELETE-ALL-2026-12-10')).toMatchObject({ done: false, reason: 'already-done' });
    expect(await prisma.user.count()).toBe(1);
  });
});
