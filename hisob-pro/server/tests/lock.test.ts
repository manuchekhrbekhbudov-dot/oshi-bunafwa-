import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';

const hasDb = !!process.env.TEST_DATABASE_URL;

describe.skipIf(!hasDb)('🔒 қулфи барнома (PIN)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let A: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    ({ prisma } = await import('../src/lib/prisma.js'));
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe('TRUNCATE "User", "Session", "Account", "Category", "Passkey" CASCADE');
    app = createApp();
    A = request.agent(app);
    await A.post('/api/auth/register').send({ name: 'Қулф', email: 'lock@test.tj', password: 'parol1234' }).expect(201);
  });

  /** Сессияро «кӯҳна» мекунем, то PIN-и ҳозира талаб шавад */
  const ageSessions = () => prisma.session.updateMany({ data: { createdAt: new Date(Date.now() - 3600_000) } });

  it('бе PIN — қулф нест', async () => {
    expect((await A.get('/api/lock').expect(200)).body).toEqual({ hasPin: false, passkeys: 0 });
    await A.post('/api/lock/verify').send({ pin: '0000' }).expect(200);
    await A.post('/api/lock/passkey/register-options').expect(400);
    await request(app).get('/api/lock').expect(401);
  });

  it('гузоштан, санҷидан ва иваз кардани PIN', async () => {
    await A.put('/api/lock/pin').send({ pin: '12a4' }).expect(400);
    await A.put('/api/lock/pin').send({ pin: '1234' }).expect(200);
    expect((await A.get('/api/lock')).body.hasPin).toBe(true);
    await A.post('/api/lock/verify').send({ pin: '1234' }).expect(200);
    const bad = await A.post('/api/lock/verify').send({ pin: '9999' }).expect(400);
    expect(bad.body.error.attemptsLeft).toBe(4);
    await A.post('/api/lock/verify').send({ pin: '1234' }).expect(200); // хатогиҳо сифр мешаванд

    await ageSessions();
    await A.put('/api/lock/pin').send({ pin: '5555' }).expect(403);
    await A.put('/api/lock/pin').send({ pin: '5555', currentPin: '0000' }).expect(403);
    await A.put('/api/lock/pin').send({ pin: '5555', currentPin: '1234' }).expect(200);
    await A.post('/api/lock/verify').send({ pin: '5555' }).expect(200);
    // Face ID: акнун options дода мешавад
    const opts = await A.post('/api/lock/passkey/register-options').expect(200);
    expect(opts.body.challenge).toBeTruthy();
    expect(opts.body.authenticatorSelection.userVerification).toBe('required');
    await A.post('/api/lock/passkey/auth-options').expect(400); // ҳоло калид нест
  });

  it('5 хатогӣ → сессия пӯшида мешавад', async () => {
    for (let i = 0; i < 4; i++) await A.post('/api/lock/verify').send({ pin: '0000' }).expect(400);
    const r = await A.post('/api/lock/verify').send({ pin: '0000' }).expect(401);
    expect(r.body.error.code).toBe('PIN_LOCKED');
    await A.get('/api/lock').expect(401);
    // бо парол бармегардад; сессияи нав → PIN-ро бе PIN-и кӯҳна иваз кардан мумкин (фаромӯш шуд)
    await A.post('/api/auth/login').send({ login: 'lock@test.tj', password: 'parol1234' }).expect(200);
    await A.put('/api/lock/pin').send({ pin: '4321' }).expect(200);
    await ageSessions();
    await A.post('/api/lock/remove').send({ pin: '1111' }).expect(403);
    await A.post('/api/lock/remove').send({ pin: '4321' }).expect(200);
    expect((await A.get('/api/lock')).body).toEqual({ hasPin: false, passkeys: 0 });
  });
});
