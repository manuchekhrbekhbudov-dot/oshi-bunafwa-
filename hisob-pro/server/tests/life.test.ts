import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { fromZonedTime } from 'date-fns-tz';
import { eventInfo, eventReminderDue, nextOccurrence, sleepDue, waterDue, waterInterval } from '../src/services/lifeEvents.js';

const hasDb = !!process.env.TEST_DATABASE_URL;
process.env.TELEGRAM_BOT_TOKEN = 'test-token:life';
const at = (local: string) => fromZonedTime(local, 'Asia/Dushanbe');

describe('рӯзҳои муҳим ва саломатӣ (соф)', () => {
  it('санаи навбатӣ ва синну сол', () => {
    expect(nextOccurrence({ date: '1990-01-14', yearly: true }, '2027-01-11')).toBe('2027-01-14');
    expect(nextOccurrence({ date: '1990-01-14', yearly: true }, '2027-01-15')).toBe('2028-01-14');
    expect(nextOccurrence({ date: '2000-02-29', yearly: true }, '2027-02-01')).toBe('2027-02-28');
    expect(nextOccurrence({ date: '2027-05-01', yearly: false }, '2027-06-01')).toBeNull();
    expect(eventInfo({ date: '1990-01-14', yearly: true }, '2027-01-11')).toEqual({ next: '2027-01-14', daysUntil: 3, years: 37 });
  });

  it('ёдраскунӣ: 3 рӯз пеш ва худи рӯз, аз 09:00', () => {
    const e = { date: '1990-01-14', yearly: true, remindDays: 3, lastBeforeKey: null, lastDayKey: null };
    expect(eventReminderDue(e, '2027-01-10', 10)).toBeNull();
    expect(eventReminderDue(e, '2027-01-11', 8)).toBeNull();
    expect(eventReminderDue(e, '2027-01-11', 9)).toEqual({ kind: 'before', occ: '2027-01-14', daysUntil: 3 });
    expect(eventReminderDue({ ...e, lastBeforeKey: '2027-01-14' }, '2027-01-12', 9)).toBeNull();
    expect(eventReminderDue(e, '2027-01-14', 9)).toEqual({ kind: 'day', occ: '2027-01-14', daysUntil: 0 });
  });

  it('об ва хоб', () => {
    const h = { waterOn: true, waterGoal: 8, waterStart: '08:00', waterEnd: '22:00', lastWaterAt: null };
    expect(waterInterval(h)).toBe(105);
    expect(waterDue(h, 0, at('2027-01-11T07:59'))).toBe(false);
    expect(waterDue(h, 0, at('2027-01-11T08:00'))).toBe(true);
    expect(waterDue({ ...h, lastWaterAt: at('2027-01-11T08:00') }, 1, at('2027-01-11T09:00'))).toBe(false);
    expect(waterDue({ ...h, lastWaterAt: at('2027-01-11T08:00') }, 1, at('2027-01-11T09:45'))).toBe(true);
    expect(waterDue(h, 8, at('2027-01-11T12:00'))).toBe(false);
    const s = { sleepOn: true, sleepTime: '23:00', lastSleepDay: null };
    expect(sleepDue(s, at('2027-01-11T22:59'))).toBeNull();
    expect(sleepDue(s, at('2027-01-11T23:05'))).toBe('2027-01-11');
    expect(sleepDue({ ...s, lastSleepDay: '2027-01-11' }, at('2027-01-11T23:30'))).toBeNull();
  });
});

describe.skipIf(!hasDb)('рӯзҳои муҳим, об ва хоб (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let bot: typeof import('../src/services/telegram/bot.js');
  let A: ReturnType<typeof request.agent>;
  let B: ReturnType<typeof request.agent>;
  let userId = '';
  const CHAT = 991333;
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
    await prisma.$executeRawUnsafe('TRUNCATE "User", "Session", "Account", "Category", "Transaction", "TelegramLink", "TelegramLinkCode", "Event", "HealthSettings", "WaterLog" CASCADE');
    app = createApp();
    A = request.agent(app);
    B = request.agent(app);
    userId = (await A.post('/api/auth/register').send({ name: 'Алӣ', email: 'life@test.tj', password: 'parol1234' }).expect(201)).body.user.id;
    await B.post('/api/auth/register').send({ name: 'Вали', email: 'life2@test.tj', password: 'parol1234' });
    const code = (await A.post('/api/telegram/link').expect(200)).body.url.split('start=')[1];
    await say(`/start ${code}`);
    await press('income:skip');
  });
  afterAll(() => bot?.setTelegramSender(null));

  it('рӯзи таваллуд: 3 рӯз пеш, худи рӯз, «Тӯҳфа харидам»', async () => {
    await A.post('/api/events').send({ title: 'Модар', date: '1990-13-01' }).expect(400);
    const e = (await A.post('/api/events').send({ title: 'Модар', kind: 'birthday', date: '1990-01-14', giftBudget: '300' }).expect(201)).body.event;
    expect(e).toMatchObject({ title: 'Модар', yearly: true, giftBudget: '300.00', remindDays: 3 });
    await B.delete(`/api/events/${e.id}`).expect(404);
    sent.length = 0;
    expect((await bot.sendEventReminders(at('2027-01-11T08:30'))).sent).toBe(0);
    expect((await bot.sendEventReminders(at('2027-01-11T09:05'))).sent).toBe(1);
    expect(last()).toContain('3 рӯз баъд');
    expect(last()).toContain('рӯзи таваллуди <b>Модар</b>');
    expect(last()).toContain('37-солагӣ');
    expect(last()).toContain('300.00 смн');
    expect((await bot.sendEventReminders(at('2027-01-12T09:05'))).sent).toBe(0);
    expect((await bot.sendEventReminders(at('2027-01-14T09:05'))).sent).toBe(1);
    expect(last()).toContain('Имрӯз рӯзи таваллуди Модар');
    await press(`ev:gift:${e.id}`);
    expect(last()).toContain('тӯҳфа барои «Модар»');
    const tx = await prisma.transaction.findFirstOrThrow({ where: { userId } });
    expect(tx.amount.toString()).toBe('300');
    await say('/ruzho');
    expect(last()).toContain('Модар');
  });

  it('об: ҳар ~105 дақиқа, «Нӯшидам», сайт +1/−1', async () => {
    let h = (await A.put('/api/health-settings').send({ waterOn: true, waterGoal: 8, waterStart: '08:00', waterEnd: '22:00' }).expect(200)).body;
    expect(h).toMatchObject({ waterOn: true, waterEvery: 105, waterToday: 0 });
    await A.put('/api/health-settings').send({ waterStart: '22:00', waterEnd: '08:00' }).expect(400);
    sent.length = 0;
    expect((await bot.sendHealthReminders(at('2027-01-11T08:00'))).sent).toBe(1);
    expect(last()).toContain('Вақти об');
    expect((await bot.sendHealthReminders(at('2027-01-11T08:30'))).sent).toBe(0);
    expect((await bot.sendHealthReminders(at('2027-01-11T09:45'))).sent).toBe(1);
    await press('w:+');
    expect(last()).toContain('1 аз 8');
    h = (await A.post('/api/health-settings/water').send({ delta: 1 }).expect(200)).body;
    expect(h.waterToday).toBe(2);
    h = (await A.post('/api/health-settings/water').send({ delta: -1 }).expect(200)).body;
    expect(h.waterToday).toBe(1);
    await say('/ob');
    expect(last()).toContain('2 аз 8');
  });

  it('хоб: як бор дар шаб', async () => {
    await A.put('/api/health-settings').send({ sleepOn: true, sleepTime: '23:00' }).expect(200);
    sent.length = 0;
    expect((await bot.sendHealthReminders(at('2027-01-11T23:05'))).sent).toBeGreaterThanOrEqual(1);
    expect(sent.some((m) => m.text.includes('Вақти хоб'))).toBe(true);
    const n = sent.filter((m) => m.text.includes('Вақти хоб')).length;
    await bot.sendHealthReminders(at('2027-01-11T23:20'));
    expect(sent.filter((m) => m.text.includes('Вақти хоб')).length).toBe(n);
    await press('sl:ok');
    expect(last()).toContain('Шаб ба хайр');
  });
});
