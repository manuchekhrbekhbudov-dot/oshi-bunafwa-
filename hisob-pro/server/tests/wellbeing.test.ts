import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { fromZonedTime } from 'date-fns-tz';
import { habitReminderDue, habitStreak, splitItems } from '../src/services/wellbeing.js';

const hasDb = !!process.env.TEST_DATABASE_URL;
process.env.TELEGRAM_BOT_TOKEN = 'test-token:wellbeing';
const at = (local: string) => fromZonedTime(local, 'Asia/Dushanbe');

describe('одатҳо ва харид (соф)', () => {
  it('силсила', () => {
    const done = new Set(['2027-01-08', '2027-01-09', '2027-01-10']);
    expect(habitStreak(done, '1234567', '2027-01-10')).toBe(3);
    expect(habitStreak(done, '1234567', '2027-01-11')).toBe(3); // имрӯз ҳанӯз не — аз дирӯз
    expect(habitStreak(done, '1234567', '2027-01-12')).toBe(0); // дирӯз фавт шуд
    // танҳо душанбе–ҷумъа: шанбе/якшанбе силсиларо намешиканад (2027-01-09 — шанбе, 01-10 — якшанбе)
    expect(habitStreak(new Set(['2027-01-07', '2027-01-08', '2027-01-11']), '12345', '2027-01-11')).toBe(3);
  });

  it('пурсидан дар вақташ', () => {
    const h = { active: true, time: '07:00', days: '1234567', lastRemindDay: null };
    expect(habitReminderDue(h, false, at('2027-01-11T06:59'))).toBeNull();
    expect(habitReminderDue(h, false, at('2027-01-11T07:00'))).toBe('2027-01-11');
    expect(habitReminderDue(h, true, at('2027-01-11T07:00'))).toBeNull();
    expect(habitReminderDue({ ...h, lastRemindDay: '2027-01-11' }, false, at('2027-01-11T07:30'))).toBeNull();
    expect(habitReminderDue(h, false, at('2027-01-11T09:01'))).toBeNull();
  });

  it('рӯйхат аз матн', () => {
    expect(splitItems('нон, шир 2 л; тухм\n- себ')).toEqual(['нон', 'шир 2 л', 'тухм', 'себ']);
    expect(splitItems(' , ;')).toEqual([]);
  });
});

describe.skipIf(!hasDb)('одатҳо, харид ва ҳисоботи саломатӣ (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let bot: typeof import('../src/services/telegram/bot.js');
  let A: ReturnType<typeof request.agent>;
  let B: ReturnType<typeof request.agent>;
  let userId = '';
  const CHAT = 991444;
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
    await prisma.$executeRawUnsafe('TRUNCATE "User", "Session", "Account", "Category", "Transaction", "TelegramLink", "TelegramLinkCode", "Habit", "ShopItem", "SleepLog", "WaterLog", "Medicine" CASCADE');
    app = createApp();
    A = request.agent(app);
    B = request.agent(app);
    userId = (await A.post('/api/auth/register').send({ name: 'Алӣ', email: 'well@test.tj', password: 'parol1234' }).expect(201)).body.user.id;
    await B.post('/api/auth/register').send({ name: 'Вали', email: 'well2@test.tj', password: 'parol1234' });
    const code = (await A.post('/api/telegram/link').expect(200)).body.url.split('start=')[1];
    await say(`/start ${code}`);
    await press('income:skip');
  });
  afterAll(() => bot?.setTelegramSender(null));

  it('одат: сайт ва бот, силсила', async () => {
    await A.post('/api/habits').send({ title: '', time: '07:00' }).expect(400);
    const h = (await A.post('/api/habits').send({ title: 'Варзиш', icon: '🏃', time: '07:00' }).expect(201)).body.habit;
    expect(h).toMatchObject({ title: 'Варзиш', doneToday: false, streak: 0 });
    expect(h.last7).toHaveLength(7);
    await B.post(`/api/habits/${h.id}/done`).send({}).expect(404);
    // дирӯз ва парерӯз иҷро шуда буд
    const { todayKey, shiftDay } = await import('../src/lib/dates.js');
    const today = todayKey();
    await prisma.habitLog.createMany({ data: [1, 2].map((n) => ({ habitId: h.id, userId, day: shiftDay(today, -n) })) });
    const r = (await A.post(`/api/habits/${h.id}/done`).send({ done: true }).expect(200)).body.habit;
    expect(r).toMatchObject({ doneToday: true, streak: 3 });
    expect((await A.post(`/api/habits/${h.id}/done`).send({ done: false }).expect(200)).body.habit).toMatchObject({ doneToday: false, streak: 2 });
    // бот
    sent.length = 0;
    expect((await bot.sendHabitReminders(at('2027-03-01T07:00'))).sent).toBe(1);
    expect(last()).toContain('Варзиш</b> — имрӯз кардед?');
    expect((await bot.sendHabitReminders(at('2027-03-01T07:30'))).sent).toBe(0);
    await press(`hb:y:${h.id}`);
    expect(last()).toContain('Офарин');
    expect(last()).toContain('Силсила: <b>3 рӯз</b>');
    await say('/odat');
    expect(last()).toContain('✅ 🏃 Варзиш');
  });

  it('қадамҳо аз iPhone («Команды») → одати «10 000 қадам» худкор', async () => {
    const h = (await A.post('/api/habits').send({ title: '10 000 қадам', icon: '🚶', stepsGoal: 10000 }).expect(201)).body.habit;
    expect(h.stepsGoal).toBe(10000);
    await request(app).get('/api/integrations/steps?key=wrongwrongwrong&steps=5').expect(401);
    await request(app).post('/api/integrations/steps-key').expect(401); // бе воридшавӣ
    const { key, url } = (await A.post('/api/integrations/steps-key').expect(200)).body;
    expect(url).toContain(`/api/integrations/steps?key=${key}&steps=`);
    sent.length = 0;
    let r = await request(app).get(`/api/integrations/steps?key=${key}&steps=7 532`).expect(200);
    expect(r.text).toBe('OK: 7532 қадам');
    expect((await A.get('/api/habits')).body.habits.find((x: { id: string }) => x.id === h.id)).toMatchObject({ stepsToday: 7532, doneToday: false });
    // POST JSON аз «Команды», қимати камтар — нигоҳ дошта намешавад
    r = await request(app).post('/api/integrations/steps').send({ key, steps: 5000 }).expect(200);
    expect(r.text).toBe('OK: 7532 қадам');
    r = await request(app).get(`/api/integrations/steps?key=${key}&steps=10250`).expect(200);
    expect(r.text).toContain('✅ 10 000 қадам');
    expect(last()).toContain('қадам!</b> «10 000 қадам» худкор иҷро шуд');
    const after = (await A.get('/api/habits')).body.habits.find((x: { id: string }) => x.id === h.id);
    expect(after).toMatchObject({ doneToday: true, stepsToday: 10250, streak: 1 });
    // бори дуюм паём нест
    const n = sent.length;
    await request(app).get(`/api/integrations/steps?key=${key}&steps=12000`).expect(200);
    expect(sent.length).toBe(n);
    expect((await A.get('/api/health-report')).body.totals.stepsAvg).toBe(12000);
    // калиди нав → кӯҳна кор намекунад
    await A.post('/api/integrations/steps-key').expect(200);
    await request(app).get(`/api/integrations/steps?key=${key}&steps=1`).expect(401);
    // бот: /qadam
    await say('/qadam');
    expect(last()).toContain('/qadam 7532');
    await say('/qadam 13 000');
    expect(last()).toMatch(/13\s000/);
    await A.delete(`/api/habits/${h.id}`).expect(200);
  });

  it('рӯйхати харид: сайт ва бот → хароҷот', async () => {
    let s = (await A.post('/api/shop').send({ text: 'нон, шир' }).expect(201)).body;
    expect(s.open.map((i: { name: string }) => i.name)).toEqual(['нон', 'шир']);
    await A.post('/api/shop').send({ text: ' , ' }).expect(400);
    await B.post(`/api/shop/${s.open[0].id}/buy`).send({ price: '5' }).expect(404);
    s = (await A.post(`/api/shop/${s.open[0].id}/buy`).send({ price: '5' }).expect(200)).body;
    expect(s.open).toHaveLength(1);
    expect(s.bought[0]).toMatchObject({ name: 'нон', price: '5.00' });
    const tx = await prisma.transaction.findFirstOrThrow({ where: { userId, purpose: '🛒 нон' } });
    expect(tx.amount.toString()).toBe('5');
    // бот: /list тухм → тугма → нарх
    await say('/list тухм, себ');
    expect(sent.some((m) => m.text.includes('илова шуд: <b>тухм</b>, <b>себ</b>'))).toBe(true);
    const id = JSON.stringify(sent.at(-1)!.markup).match(/sh:([a-z0-9]+)/)![1];
    await press(`sh:${id}`);
    expect(last()).toContain('чанд пул шуд?');
    await say('12 смн');
    expect(sent.some((m) => m.text.includes('харида шуд — 12.00 смн'))).toBe(true);
    expect(await prisma.shopItem.count({ where: { userId, done: false } })).toBe(2);
    await A.post('/api/shop/clear').expect(200);
    expect(await prisma.shopItem.count({ where: { userId, done: true } })).toBe(0);
  });

  it('ҳисоботи саломатии ҳафта', async () => {
    const { todayKey, shiftDay, weekStart } = await import('../src/lib/dates.js');
    const today = todayKey();
    await A.put('/api/health-settings').send({ waterOn: true, waterGoal: 8 }).expect(200);
    await prisma.waterLog.createMany({ data: [0, 1, 2].map((n) => ({ userId, day: shiftDay(today, -n), count: 8 })) });
    await prisma.sleepLog.create({ data: { userId, day: today } });
    const r = (await A.get('/api/health-report').expect(200)).body;
    expect(r.days).toHaveLength(7);
    expect(r.totals).toMatchObject({ waterDays: 3, sleepNights: 1 });
    expect(r.hasData).toBe(true);
    // бот: якшанбе 21:00 — танҳо як бор дар ҳафта; рӯзҳои дигари ҳафта — не
    sent.length = 0;
    expect((await bot.sendHealthWeekly(at('2027-02-03T21:05'))).sent).toBe(0); // чоршанбе
    expect((await bot.sendHealthWeekly(at('2027-02-07T21:05'))).sent).toBe(1); // якшанбе (одат ҳаст)
    expect(last()).toContain('🔥 Одатҳо');
    expect((await bot.sendHealthWeekly(at('2027-02-07T22:00'))).sent).toBe(0);
    // ҳафтаи ҷорӣ: маълумот ҳаст
    const sunday = shiftDay(weekStart(today), 6);
    await prisma.telegramLink.updateMany({ data: { lastHealthWeekKey: null } });
    await bot.sendHealthWeekly(at(`${sunday}T21:05`));
    if (sunday >= today) {
      expect(last()).toContain('Ҳисоботи саломатии ҳафта');
      expect(last()).toContain('💧 Об');
    }
  });

  it('🏆 челленҷ: 3 рӯз пай дар пай → иҷро шуд ва медал', async () => {
    const { shiftDay, todayKey } = await import('../src/lib/dates.js');
    const h = (await A.post('/api/habits').send({ title: 'Бе кола', icon: '🥤', targetDays: 3 }).expect(201)).body.habit;
    expect(h).toMatchObject({ targetDays: 3, completedAt: null });
    await A.post('/api/habits').send({ title: 'x', targetDays: 1 }).expect(400);
    const day = todayKey();
    const { prisma: db } = await import('../src/lib/prisma.js');
    for (const k of [1, 2]) await db.habitLog.create({ data: { habitId: h.id, userId, day: shiftDay(day, -k), done: true } });
    await press(`hb:y:${h.id}`);
    const texts = sent.map((m) => String(m.text));
    expect(texts.some((t) => t.includes('Челленҷ иҷро шуд'))).toBe(true);
    const list = (await A.get('/api/habits')).body.habits;
    expect(list.find((x: { id: string }) => x.id === h.id).completedAt).toBeTruthy();
    expect(await db.achievement.findFirst({ where: { userId, code: 'challenge_1' } })).toBeTruthy();
    // такрор — дубора табрик намешавад
    const n = sent.length;
    const again = (await A.post(`/api/habits/${h.id}/done`).send({ done: true }).expect(200)).body;
    expect(again.justCompleted).toBe(false);
    expect(sent.slice(n).some((m) => String(m.text).includes('Челленҷ иҷро шуд'))).toBe(false);
  });

  it('⚖️ вазн ва 🏋️ машқ: сайт, бот, якшанбе, медал', async () => {
    const { fromZonedTime } = await import('date-fns-tz');
    const { prisma: db } = await import('../src/lib/prisma.js');
    let b = (await A.put('/api/body/settings').send({ heightCm: 175, weightGoal: 70, weightAskOn: true, workoutOn: true, workoutTime: '07:30' }).expect(200)).body;
    expect(b).toMatchObject({ heightCm: 175, goal: 70, weightAskOn: true, workoutOn: true });
    b = (await A.post('/api/body/weight').send({ kg: 76.4 }).expect(200)).body;
    expect(b).toMatchObject({ current: 76.4, bmi: 24.9 });
    await A.post('/api/body/weight').send({ kg: 10 }).expect(400);
    // 72 бе интизорӣ → хароҷот аст, на вазн
    await say('72 нон');
    expect(last()).not.toContain('кг');
    // Якшанбе 10:05 → савол; ҷавоб «75,9»
    const sunday = fromZonedTime('2026-12-13T10:05:00', 'Asia/Dushanbe');
    const r = await bot.sendBodyReminders(sunday);
    expect(r.sent).toBeGreaterThanOrEqual(1);
    expect(sent.some((m) => m.text.includes('вазнатон чанд'))).toBe(true);
    // ҷавоб дар ҳамон рӯз меояд (тест дар рӯзи дигар ҳам кор кунад — «савол имрӯз дода шуд»)
    const { todayKey: tk } = await import('../src/lib/dates.js');
    await db.healthSettings.updateMany({ where: { userId }, data: { weightAwaitDay: tk() } });
    await say('75,9');
    expect(last()).toContain('75.9 кг');
    expect(last()).toContain('То ҳадаф: 5.9 кг');
    await say('/vazn 75.5');
    expect(last()).toContain('75.5 кг');
    // Машқ 07:35 → матн бо тугма; «Иҷро кардам»
    const morning = fromZonedTime('2026-12-14T07:35:00', 'Asia/Dushanbe');
    await bot.sendBodyReminders(morning);
    const w = sent.find((m) => m.text.includes('Машқи рӯз'));
    expect(w).toBeTruthy();
    expect(JSON.stringify(w!.markup)).toContain('wk:done');
    expect((await bot.sendBodyReminders(morning)).sent).toBe(0);
    await press('wk:done');
    expect(last()).toContain('Офарин');
    const { shiftDay, todayKey } = await import('../src/lib/dates.js');
    for (let k = 1; k <= 6; k++) await db.workoutLog.create({ data: { userId, day: shiftDay(todayKey(), -k) } });
    b = (await A.post('/api/body/workout/done').expect(200)).body;
    expect(b).toMatchObject({ workoutDoneToday: true, workoutStreak: 7 });
    await press('wk:done');
    expect(await db.achievement.findFirst({ where: { userId, code: 'workout_7' } })).toBeTruthy();
  });

  it('🕌 вақтҳои намоз: сайт, /namoz, ёдраскунӣ', async () => {
    const { fromZonedTime } = await import('date-fns-tz');
    const { prayerTimes } = await import('../src/services/prayer.js');
    const t = prayerTimes('2026-12-09');
    expect(t.fajr < t.sunrise && t.sunrise < t.dhuhr && t.dhuhr < t.asr && t.asr < t.maghrib && t.maghrib < t.isha).toBe(true);
    expect(t.maghrib).toMatch(/^1[67]:\d\d$/); // шоми зимистони Душанбе
    let b = (await A.put('/api/body/settings').send({ prayerOn: true }).expect(200)).body;
    expect(b.prayerOn).toBe(true);
    expect(b.prayer.times.dhuhr).toMatch(/^\d\d:\d\d$/);
    await say('/namoz');
    expect(last()).toContain('Вақтҳои намоз');
    expect(last()).toContain('Пешин');
    const at = fromZonedTime(`2026-12-09T${t.asr}:00`, 'Asia/Dushanbe');
    await bot.sendBodyReminders(at);
    expect(sent.some((m) => m.text.includes('Вақти намози Аср'))).toBe(true);
    const n = sent.length;
    await bot.sendBodyReminders(new Date(at.getTime() + 3 * 60_000));
    expect(sent.slice(n).some((m) => m.text.includes('намози Аср'))).toBe(false);
    b = (await A.put('/api/body/settings').send({ prayerOn: false }).expect(200)).body;
    expect(b.prayerOn).toBe(false);
  });

  it('👶 пули ҷайбии кӯдакон: сайт, ҳафтаинаи худкор, /kudak, ҳадаф', async () => {
    const { fromZonedTime } = await import('date-fns-tz');
    const k = (await A.post('/api/kids').send({ name: 'Алӣ', icon: '👦', allowance: '50', allowanceDay: 1, goalTitle: 'Велосипед', goalAmount: '100' }).expect(201)).body.kid;
    expect(k).toMatchObject({ balance: '0.00', allowance: '50.00', goalPct: 0 });
    await B.get('/api/kids').expect(200).then((r) => expect(r.body.kids).toHaveLength(0));
    await B.post(`/api/kids/${k.id}/tx`).send({ amount: 10 }).expect(404);
    let r = (await A.post(`/api/kids/${k.id}/tx`).send({ amount: 30, note: 'аз бобо' }).expect(200)).body;
    expect(r.kid.balance).toBe('30.00');
    const txBefore = (await A.get('/api/transactions')).body.items.length;
    // Душанбе 08:00 — ҳанӯз не; 09:30 — +50 ва хабар
    const mon8 = fromZonedTime('2026-12-14T08:00:00', 'Asia/Dushanbe');
    expect((await bot.sendKidAllowances(mon8)).sent).toBe(0);
    const mon = fromZonedTime('2026-12-14T09:30:00', 'Asia/Dushanbe');
    expect((await bot.sendKidAllowances(mon)).sent).toBe(1);
    expect((await bot.sendKidAllowances(mon)).sent).toBe(0);
    expect(sent.some((m) => m.text.includes('Пули ҷайбӣ') && m.text.includes('+50.00 смн'))).toBe(true);
    expect((await A.get('/api/transactions')).body.items.length).toBe(txBefore + 1); // хароҷоти волидайн
    // /kudak Алӣ +30 → 110 ≥ 100 → ҳадаф
    await say('/kudak');
    expect(last()).toContain('80.00 смн');
    await say('/kudak Алӣ +30 мукофот');
    expect(sent.some((m) => m.text.includes('барои ҳадаф пул ҷамъ кард'))).toBe(true);
    await say('/kudak Алӣ -15 шоколад');
    expect(last()).toContain('95.00 смн');
    r = (await A.get('/api/kids')).body.kids[0];
    expect(r).toMatchObject({ balance: '95.00', goalReachedAt: expect.any(String) });
    await A.delete(`/api/kids/${k.id}`).expect(200);
  });
});
