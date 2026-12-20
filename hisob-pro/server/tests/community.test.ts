import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';

const hasDb = !!process.env.TEST_DATABASE_URL;

describe.skipIf(!hasDb)('👑 админ ва 🎁 даъват (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let O: ReturnType<typeof request.agent>;
  let U: ReturnType<typeof request.agent>;
  let uId = '';
  beforeAll(async () => {
    process.env.REGISTRATION = 'open';
    ({ prisma } = await import('../src/lib/prisma.js'));
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe('TRUNCATE "User" CASCADE');
    app = createApp();
    O = request.agent(app);
    U = request.agent(app);
    await O.post('/api/auth/register').send({ name: 'Соҳиб', email: 'owner@test.tj', password: 'parol1234' }).expect(201);
  });
  afterAll(async () => {
    delete process.env.REGISTRATION;
    await prisma?.$disconnect();
  });

  it('даъват: код, сабти ном бо ref, шумора', async () => {
    const r = (await O.get('/api/referral').expect(200)).body;
    expect(r.code).toMatch(/^[A-Za-z0-9]{8}$/);
    expect(r.url).toContain(`/register?ref=${r.code}`);
    expect((await O.get('/api/referral')).body.code).toBe(r.code); // устувор
    const u = (await U.post('/api/auth/register').send({ name: 'Дӯст', email: 'friend@test.tj', password: 'parol1234', ref: r.code }).expect(201)).body.user;
    uId = u.id;
    const ref = (await O.get('/api/referral')).body;
    expect(ref).toMatchObject({ count: 1 });
    expect(JSON.stringify(ref)).not.toContain('Дӯст'); // 🔒 номи дигарон нишон дода намешавад
    // коди нодуруст — сабти ном мегузарад, бе даъваткунанда
    await request(app).post('/api/auth/register').send({ name: 'Се', email: 'third@test.tj', password: 'parol1234', ref: 'zzzzzzzz' }).expect(201);
    expect((await O.get('/api/referral')).body.count).toBe(1);
  });

  it('админ: танҳо соҳиб; рӯйхат, омор, бастан, нест кардан', async () => {
    await U.get('/api/admin/users').expect(403);
    await U.get('/api/admin/stats').expect(403);
    const st = (await O.get('/api/admin/stats').expect(200)).body;
    expect(st.total).toBe(3);
    const list = (await O.get('/api/admin/users').expect(200)).body.users;
    expect(list.map((x: { name: string }) => x.name)).toContain('Дӯст');
    expect((await O.get('/api/admin/users?q=Дӯст')).body.users).toHaveLength(1);
    // саҳифаи корбар: профил ва фаъолият, бе маблағ
    const det = (await O.get(`/api/admin/users/${uId}`).expect(200)).body;
    expect(det).toMatchObject({ name: 'Дӯст', email: 'friend@test.tj', referrer: 'Соҳиб', blocked: false });
    expect(det.activity).toHaveLength(6);
    expect(JSON.stringify(det)).not.toMatch(/"amount"|"balance"/);
    await U.get(`/api/admin/users/${uId}`).expect(403);
    await O.get('/api/admin/users/nope').expect(404);
    // 📬 паём ҳамеша дар сайт мерасад (Telegram набошад ҳам)
    expect((await O.post(`/api/admin/users/${uId}/message`).send({ text: 'Салом аз админ' }).expect(200)).body).toMatchObject({ site: true, telegram: 'none' });
    const n = (await U.get('/api/notices').expect(200)).body;
    expect(n.notices).toMatchObject([{ text: 'Салом аз админ' }]);
    expect(n.botBlocked).toBe(false);
    await O.post(`/api/notices/${n.notices[0].id}/read`).expect(200); // каси дигар хонда наметавонад
    expect((await U.get('/api/notices')).body.notices).toHaveLength(1);
    await U.post(`/api/notices/${n.notices[0].id}/read`).expect(200);
    expect((await U.get('/api/notices')).body.notices).toHaveLength(0);
    // 💬 чат: корбар ҷавоб медиҳад → дар «📥» ва дар чати админ
    await U.post('/api/notices/chat').send({ text: 'Раҳмат, саволе дорам' }).expect(201);
    expect((await U.get('/api/notices')).body.notices).toHaveLength(0); // ҷавоби худаш тирезаи 📬 намекушояд
    const inbox = (await O.get('/api/admin/inbox').expect(200)).body.items;
    expect(inbox).toMatchObject([{ userId: uId, unread: 1, last: 'Раҳмат, саволе дорам', name: 'Дӯст' }]);
    await U.get('/api/admin/inbox').expect(403);
    const th = (await O.get(`/api/admin/users/${uId}/chat`).expect(200)).body.messages;
    expect(th.map((m: { text: string; fromUser: boolean }) => [m.text, m.fromUser])).toEqual([['Салом аз админ', false], ['Раҳмат, саволе дорам', true]]);
    expect((await O.get('/api/admin/inbox')).body.items).toHaveLength(0); // кушода шуд → хонда
    await U.get(`/api/admin/users/${uId}/chat`).expect(403);
    const mine = (await U.get('/api/notices/chat').expect(200)).body.messages;
    expect(mine).toHaveLength(2);
    expect((await O.get('/api/notices/chat')).body.messages).toHaveLength(0); // чати каси дигар намоён нест
    await U.post('/api/notices/chat').send({ text: '' }).expect(400);
    expect((await O.post(`/api/admin/users/${uId}/tg-check`).expect(200)).body.status).toBe('none');
    await U.post(`/api/admin/users/${uId}/tg-check`).expect(403);
        // бастан → сессия ва воридшавӣ рад
    await O.post(`/api/admin/users/${uId}/block`).send({ blocked: true }).expect(200);
    expect((await U.get('/api/accounts').expect(403)).body.error.code).toBe('ACCOUNT_BLOCKED');
    await U.get('/api/accounts').expect(401); // сессия тоза шуд
    expect((await request(app).post('/api/auth/login').send({ login: 'friend@test.tj', password: 'parol1234' }).expect(403)).body.error.code).toBe('ACCOUNT_BLOCKED');
    // пароли нодуруст — ҳамон хатои оддӣ (маълум намешавад, ки ҳисоб баста аст)
    await request(app).post('/api/auth/login').send({ login: 'friend@test.tj', password: 'xato12345' }).expect(401);
    await O.post(`/api/admin/users/${uId}/block`).send({ blocked: false }).expect(200);
    await request(app).post('/api/auth/login').send({ login: 'friend@test.tj', password: 'parol1234' }).expect(200);
    // 😀 смайлик: аз рӯйхат — сабт; дигар — рад; админ мебинад
    await U.post('/api/auth/login').send({ login: 'friend@test.tj', password: 'parol1234' }).expect(200);
    const meU = await U.patch('/api/auth/profile').send({ avatar: '🦁' }).expect(200);
    expect(meU.body.user.avatar).toBe('🦁');
    await U.patch('/api/auth/profile').send({ avatar: '<b>x</b>' }).expect(400);
    expect((await O.get(`/api/admin/users/${uId}`)).body.avatar).toBe('🦁');
    expect((await O.get('/api/admin/users')).body.users.find((x: { id: string }) => x.id === uId).avatar).toBe('🦁');
    // худашро не
    const me = (await O.get('/api/auth/me')).body.user.id;
    await O.post(`/api/admin/users/${me}/block`).send({ blocked: true }).expect(400);
    await O.delete(`/api/admin/users/${me}`).expect(400);
    await O.delete(`/api/admin/users/${uId}`).expect(200);
    // ♻️ нестшуда → дар рӯйхати «нестшудаҳо», барқарор → боз ворид мешавад
    expect((await O.get('/api/admin/users')).body.users.map((x: { id: string }) => x.id)).not.toContain(uId);
    const del = (await O.get('/api/admin/deleted').expect(200)).body.users;
    expect(del[0]).toMatchObject({ id: uId, daysLeft: 30 });
    await request(app).post('/api/auth/login').send({ login: 'friend@test.tj', password: 'parol1234' }).expect(401);
    await request(app).post('/api/auth/restore').send({ login: 'friend@test.tj', password: 'parol1234' }).expect(401); // админ нест кард → худаш не
    const T = request.agent(app);
    await T.post('/api/auth/login').send({ login: 'third@test.tj', password: 'parol1234' }).expect(200);
    await T.post(`/api/admin/users/${uId}/restore`).expect(403);
    await O.post(`/api/admin/users/${uId}/restore`).expect(200);
    await request(app).post('/api/auth/login').send({ login: 'friend@test.tj', password: 'parol1234' }).expect(200);
    expect((await O.get('/api/admin/deleted')).body.users).toHaveLength(0);
    // абадан: танҳо аз нестшудаҳо
    await O.delete(`/api/admin/users/${uId}/forever`).expect(404);
    await O.delete(`/api/admin/users/${uId}`).expect(200);
    await O.delete(`/api/admin/users/${uId}/forever`).expect(200);
    expect(await prisma.user.findUnique({ where: { id: uId } })).toBeNull();
    // email-и озодшуда — аз нав сабти ном мумкин
    await request(app).post('/api/auth/register').send({ name: 'Нав', email: 'third@test.tj', password: 'parol1234' }).expect(409);
  });
});

import { telegramErrorText } from '../src/routes/community.js';
describe('✉️ хатои Telegram барои админ', () => {
  it('матни фаҳмо', () => {
    expect(telegramErrorText('Telegram sendMessage: Forbidden: bot was blocked by the user')).toContain('ботро баста');
    expect(telegramErrorText('Telegram sendMessage: Bad Request: chat not found')).toContain('ёфт нашуд');
    expect(telegramErrorText('Telegram sendMessage: Bad Request: something new')).toBe('Telegram: Bad Request: something new');
  });
});
