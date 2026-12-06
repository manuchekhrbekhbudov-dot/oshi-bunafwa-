import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { fromZonedTime } from 'date-fns-tz';
import { courseInfo, doseReminderDue, normalizeTimes } from '../src/services/medicines.js';
import { parseLetterEntry } from '../src/services/telegram/insights.js';

const hasDb = !!process.env.TEST_DATABASE_URL;
process.env.TELEGRAM_BOT_TOKEN = 'test-token:meds';
const at = (local: string) => fromZonedTime(local, 'Asia/Dushanbe');

describe('доруҳо ва формати ҳарфӣ (соф)', () => {
  it('вақтҳо', () => {
    expect(normalizeTimes('20:00, 8:00, 08:00')).toBe('08:00,20:00');
    expect(normalizeTimes(['14.30'])).toBe('14:30');
    expect(normalizeTimes('25:00')).toBeNull();
    expect(normalizeTimes('')).toBeNull();
  });

  it('курс: рӯзи чандум ва тамом шудан', () => {
    const m = { startDay: '2027-01-10', courseDays: 3, active: true };
    expect(courseInfo(m, '2027-01-09')).toMatchObject({ dayIndex: 0, activeToday: false });
    expect(courseInfo(m, '2027-01-10')).toMatchObject({ dayIndex: 1, activeToday: true, lastDay: '2027-01-12', daysLeft: 2 });
    expect(courseInfo(m, '2027-01-12')).toMatchObject({ dayIndex: 3, activeToday: true, daysLeft: 0 });
    expect(courseInfo(m, '2027-01-13')).toMatchObject({ finished: true, activeToday: false });
    expect(courseInfo({ ...m, courseDays: null }, '2030-01-01')).toMatchObject({ activeToday: true, finished: false });
  });

  it('ёдраскунӣ: дар вақташ, ҳар 5 дақиқа, то 3 соат', () => {
    const d = { status: 'pending', time: '08:00', lastRemindAt: null };
    expect(doseReminderDue(d, at('2027-01-10T07:59'))).toBeNull();
    expect(doseReminderDue(d, at('2027-01-10T08:00'))).toBe('remind');
    expect(doseReminderDue({ ...d, lastRemindAt: at('2027-01-10T08:00') }, at('2027-01-10T08:03'))).toBeNull();
    expect(doseReminderDue({ ...d, lastRemindAt: at('2027-01-10T08:00') }, at('2027-01-10T08:05'))).toBe('remind');
    expect(doseReminderDue({ ...d, lastRemindAt: at('2027-01-10T10:55') }, at('2027-01-10T11:01'))).toBe('giveup');
    expect(doseReminderDue({ ...d, status: 'taken' }, at('2027-01-10T08:30'))).toBeNull();
  });

  it('формати ҳарфӣ: Х / Д / К', () => {
    expect(parseLetterEntry('Х:50см:барои рохкира')).toEqual({ type: 'EXPENSE', amount: '50.00', text: 'рохкира' });
    expect(parseLetterEntry('д:3000:маош')).toEqual({ type: 'INCOME', amount: '3000.00', text: 'маош' });
    expect(parseLetterEntry('К:200:Алӣ')).toEqual({ type: 'DEBT', amount: '200.00', text: 'Алӣ' });
    expect(parseLetterEntry('X;25')).toEqual({ type: 'EXPENSE', amount: '25.00', text: '' });
    expect(parseLetterEntry('Хӯрок 50')).toBeNull();
  });
});

describe.skipIf(!hasDb)('доруҳо, «рӯзи холӣ» ва формати ҳарфӣ (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let bot: typeof import('../src/services/telegram/bot.js');
  let A: ReturnType<typeof request.agent>;
  let B: ReturnType<typeof request.agent>;
  let userId = '';
  const CHAT = 991222;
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
    await prisma.$executeRawUnsafe('TRUNCATE "User", "Session", "Account", "Category", "Transaction", "TelegramLink", "TelegramLinkCode", "Medicine", "DayMark", "Debt" CASCADE');
    app = createApp();
    A = request.agent(app);
    B = request.agent(app);
    userId = (await A.post('/api/auth/register').send({ name: 'Алӣ', email: 'meds@test.tj', password: 'parol1234' }).expect(201)).body.user.id;
    await B.post('/api/auth/register').send({ name: 'Вали', email: 'meds2@test.tj', password: 'parol1234' });
    const code = (await A.post('/api/telegram/link').expect(200)).body.url.split('start=')[1];
    await say(`/start ${code}`);
    await press('income:skip');
  });
  afterAll(() => bot?.setTelegramSender(null));

  it('сайт: дору сохтан, санҷиш, вояҳои имрӯз', async () => {
    await A.post('/api/medicines').send({ name: '', times: '08:00' }).expect(400);
    await A.post('/api/medicines').send({ name: 'Парацетамол', times: '26:00' }).expect(400);
    const m = (await A.post('/api/medicines').send({ name: 'Витамин D', dose: '1 капсула', times: ['00:00'], courseDays: 30, purpose: 'Иммунитет', mandatory: false }).expect(201)).body.medicine;
    expect(m).toMatchObject({ name: 'Витамин D', times: ['00:00'], courseDays: 30, dayIndex: 1, daysLeft: 29, activeToday: true });
    const list = (await A.get('/api/medicines').expect(200)).body;
    expect(list.doses).toHaveLength(1);
    expect(list.doses[0]).toMatchObject({ name: 'Витамин D', time: '00:00', status: 'pending' });
    // корбари дигар — не
    expect((await B.get('/api/medicines')).body.medicines).toHaveLength(0);
    await B.post(`/api/medicines/doses/${list.doses[0].id}/take`).expect(404);
    await B.delete(`/api/medicines/${m.id}`).expect(404);
    const r = (await A.post(`/api/medicines/doses/${list.doses[0].id}/take`).expect(200)).body;
    expect(r).toMatchObject({ already: false, leftToday: 0, dayIndex: 1, courseDays: 30 });
    expect((await A.get('/api/medicines')).body.doses[0].status).toBe('taken');
    await A.delete(`/api/medicines/${m.id}`).expect(200);
  });

  it('Telegram: дар вақташ, ҳар 5 дақиқа то «Хӯрдам»', async () => {
    await A.post('/api/medicines').send({ name: 'Амоксициллин', dose: '1 таблетка', times: '08:00,20:00', startDay: '2027-01-10', courseDays: 3, purpose: 'Гулӯдард' }).expect(201);
    sent.length = 0;
    expect((await bot.sendMedicineReminders(at('2027-01-11T07:59'))).sent).toBe(0);
    expect((await bot.sendMedicineReminders(at('2027-01-11T08:00'))).sent).toBe(1);
    expect(last()).toContain('Вақти дору');
    expect(last()).toContain('«<b>Амоксициллин</b>» — 1 таблетка (08:00)');
    expect(last()).toContain('Барои: Гулӯдард');
    expect(last()).toContain('ҳатмист');
    const doseId = JSON.stringify(sent.at(-1)!.markup).match(/med:y:([a-z0-9]+)/)![1];
    expect((await bot.sendMedicineReminders(at('2027-01-11T08:03'))).sent).toBe(0);
    expect((await bot.sendMedicineReminders(at('2027-01-11T08:05'))).sent).toBe(1);
    expect(last()).toContain('Ёдраскунии 2');
    await press(`med:n:${doseId}`);
    expect(last()).toContain('5 дақиқа баъд боз мепурсам');
    expect((await bot.sendMedicineReminders(at('2027-01-11T08:10'))).sent).toBe(1);
    await press(`med:y:${doseId}`);
    expect(sent.some((m) => m.text.includes('Офарин'))).toBe(true);
    expect(sent.some((m) => m.text.includes('Рӯзи 2 аз 3'))).toBe(true);
    expect((await bot.sendMedicineReminders(at('2027-01-11T08:15'))).sent).toBe(0);
    await press(`med:y:${doseId}`);
    expect(last()).toContain('аллакай хӯрда');
    // вояи бегоҳ: 3 соат ҷавоб нест → «хӯрда нашуд»
    expect((await bot.sendMedicineReminders(at('2027-01-11T20:00'))).sent).toBe(1);
    await bot.sendMedicineReminders(at('2027-01-11T23:05'));
    expect(last()).toContain('хӯрда нашуд');
    const evening = await prisma.medicineDose.findFirstOrThrow({ where: { userId, day: '2027-01-11', time: '20:00' } });
    expect(evening.status).toBe('missed');
    // курс тамом шуд → дигар хабар нест
    expect((await bot.sendMedicineReminders(at('2027-01-13T08:00'))).sent).toBe(0);
  });

  it('бот: «Х:50см:барои роҳкиро», «Д:3000:маош»', async () => {
    await say('Х:50см:барои роҳкиро');
    const tx = await prisma.transaction.findFirstOrThrow({ where: { userId, type: 'EXPENSE' }, orderBy: { createdAt: 'desc' } });
    expect(tx.amount.toString()).toBe('50');
    expect(tx.purpose).toBe('роҳкиро');
    await say('Д:3000:маош');
    const inc = await prisma.transaction.findFirstOrThrow({ where: { userId, type: 'INCOME' } });
    expect(inc.amount.toString()).toBe('3000');
    expect(inc.source).toBe('маош');
  });

  it('бот: «К:200:Алӣ» → тугма → қарз сабт шуд', async () => {
    await say('К:200:Алӣ');
    expect(last()).toContain('Қарз: <b>200.00 смн</b> — Алӣ');
    await press('dbt:LENT');
    expect(last()).toContain('қарз додам');
    const d = await prisma.debt.findFirstOrThrow({ where: { userId }, include: { transactions: true } });
    expect(d).toMatchObject({ direction: 'LENT', counterparty: 'Алӣ' });
    expect(d.transactions[0].type).toBe('DEBT_LENT');
    await press('dbt:LENT'); // такрор → кӯҳна
    expect(last()).toContain('кӯҳна');
    expect(await prisma.debt.count({ where: { userId } })).toBe(1);
  });

  it('20:00 — «имрӯз хароҷот набуд?», тугма ва сайт', async () => {
    sent.length = 0;
    expect((await bot.sendEmptyDayAsks(at('2027-02-01T19:00'))).sent).toBe(0);
    expect((await bot.sendEmptyDayAsks(at('2027-02-01T20:05'))).sent).toBe(1);
    expect(last()).toContain('Хароҷот набуд?');
    expect((await bot.sendEmptyDayAsks(at('2027-02-01T20:30'))).sent).toBe(0); // як бор
    await press('day:none');
    expect(last()).toContain('имрӯз хароҷот набуд');
    expect((await A.get('/api/day-marks/today').expect(200)).body.noSpend).toBe(true);
    await A.post('/api/day-marks/today').send({ noSpend: false }).expect(200);
    expect((await A.get('/api/day-marks/today')).body.noSpend).toBe(false);
  });
});
