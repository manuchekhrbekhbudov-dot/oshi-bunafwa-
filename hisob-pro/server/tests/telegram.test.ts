import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { fromZonedTime } from 'date-fns-tz';

const hasDb = !!process.env.TEST_DATABASE_URL;
process.env.TELEGRAM_BOT_TOKEN = 'test-token:123';

describe.skipIf(!hasDb)('Telegram-бот (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let bot: typeof import('../src/services/telegram/bot.js');
  let A: ReturnType<typeof request.agent>;
  let cash: string;
  let food: string;
  const sent: { method: string; body: Record<string, unknown> }[] = [];
  const messages = () => sent.filter((s) => s.method === 'sendMessage').map((s) => String(s.body.text));
  const lastMsg = () => messages().at(-1) ?? '';
  const CHAT = 777001;

  let secret = '';
  const hook = (update: object, s = secret) =>
    request(app).post('/api/telegram/webhook').set('x-telegram-bot-api-secret-token', s).send(update);
  const text = (t: string, chatType = 'private') => hook({ message: { text: t, chat: { id: CHAT, type: chatType }, from: { username: 'ali_tj' } } });
  const press = (data: string) => hook({ callback_query: { id: 'cb1', data, message: { chat: { id: CHAT, type: 'private' } } } });
  const waitFor = async (cond: () => boolean) => {
    for (let i = 0; i < 50 && !cond(); i++) await new Promise((r) => setTimeout(r, 50));
  };

  beforeAll(async () => {
    ({ prisma } = await import('../src/lib/prisma.js'));
    bot = await import('../src/services/telegram/bot.js');
    bot.setTelegramSender(async (method, body) => {
      sent.push({ method, body });
      if (method === 'getMe') return { username: 'hisob_test_bot' };
      return true;
    });
    secret = bot.webhookSecret();
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe(
      'TRUNCATE "User", "Session", "PasswordResetToken", "Account", "Category", "Transaction", "Transfer", "Debt", "DebtPayment", "ExchangeRate", "TelegramLink", "TelegramLinkCode" CASCADE',
    );
    app = createApp();
    A = request.agent(app);
    await A.post('/api/auth/register').send({ name: 'Алӣ', email: 'tg@test.tj', password: 'parol1234' }).expect(201);
    cash = (await A.get('/api/accounts')).body.accounts[0].id;
    food = (await A.get('/api/categories?kind=EXPENSE')).body.categories.find((c: { name: string }) => c.name === 'Хӯрок').id;
  });
  afterAll(async () => {
    bot?.setTelegramSender(null);
    await prisma?.$disconnect();
  });

  it('webhook бе сирри дуруст рад мешавад', async () => {
    await hook({ message: { text: '/help', chat: { id: CHAT, type: 'private' } } }, 'wrong').expect(401);
    expect(sent).toHaveLength(0);
  });

  it('чати пайвастнашуда дастур мегирад, маълумот не', async () => {
    await text('/today').expect(200);
    expect(lastMsg()).toContain('Танзимот → Telegram-бот');
  });

  it('пайвастшавӣ: линк аз сайт → /start CODE → саволи манбаи даромад', async () => {
    const r = await A.post('/api/telegram/link').expect(200);
    expect(r.body.url).toMatch(/^https:\/\/t\.me\/hisob_test_bot\?start=[\w-]+$/);
    const code = r.body.url.split('start=')[1];
    await text(`/start ${code}`).expect(200);
    expect(messages().some((m) => m.includes('пайваст шуд'))).toBe(true);
    expect(lastMsg()).toContain('Даромади шумо асосан аз куҷо');
    // кодро бори дуюм истифода бурдан мумкин нест
    await text(`/start ${code}`);
    expect(lastMsg()).toContain('нодуруст ё кӯҳна');
    const s = (await A.get('/api/telegram/settings').expect(200)).body;
    expect(s.linked).toBe(true);
    expect(s.onboarding).toBe(true);
  });

  it('саволҳо: манбаъ → даромади моҳона → меъёр', async () => {
    await press('src:SALARY').expect(200);
    expect(lastMsg()).toContain('Даромади моҳонаи шумо');
    await text('бисёр');
    expect(lastMsg()).toContain('танҳо рақам');
    await text('6000');
    // «Тайёр», баъд саволи ҷадвал: «пулро бештар дар куҷо сарф мекунед?»
    expect(messages().at(-2)).toContain('Тайёр');
    expect(lastMsg()).toContain('/routine Иловагӣ 16:00-18:00');
    const s = (await A.get('/api/telegram/settings')).body;
    expect(s.onboarding).toBe(false);
    expect(s.incomeSource).toBe('SALARY');
    expect(s.monthlyIncome).toBe('6000.00');
    expect(s.effectiveLimit.basis).toBe('income');
  });

  it('огоҳӣ: хароҷот аз меъёр гузашт → як паём, на бештар', async () => {
    await A.patch('/api/telegram/settings').send({ dailyLimit: '100' }).expect(200);
    const before = messages().length;
    const now = new Date(Date.now() - 60_000).toISOString();
    await A.post('/api/transactions').send({ type: 'EXPENSE', amount: '60', accountId: cash, categoryId: food, occurredAt: now }).expect(201);
    await new Promise((r) => setTimeout(r, 300));
    expect(messages().length).toBe(before); // 60 < 100
    await A.post('/api/transactions').send({ type: 'EXPENSE', amount: '70', accountId: cash, categoryId: food, occurredAt: now }).expect(201);
    await waitFor(() => messages().length > before);
    expect(lastMsg()).toContain('Имрӯз бисёр сарф кардед');
    expect(lastMsg()).toContain('130.00 смн');
    expect(lastMsg()).toContain('Хӯрок');
    await A.post('/api/transactions').send({ type: 'EXPENSE', amount: '10', accountId: cash, occurredAt: now }).expect(201);
    await new Promise((r) => setTimeout(r, 300));
    expect(messages().filter((m) => m.includes('бисёр сарф')).length).toBe(1);
  });

  it('/today ва /month', async () => {
    await text('/today');
    expect(lastMsg()).toContain('Ҳисоботи рӯз');
    expect(lastMsg()).toContain('140.00 смн');
    await text('/month');
    expect(lastMsg()).toContain('Ҳамин моҳ');
  });

  it('/limit', async () => {
    await text('/limit 250');
    expect(lastMsg()).toContain('250.00 смн');
    await text('/limit auto');
    expect(lastMsg()).toContain('худкор');
  });

  it('паёмҳо дар гурӯҳ сарфи назар мешаванд', async () => {
    const n = sent.length;
    await text('/today', 'group').expect(200);
    expect(sent.length).toBe(n);
  });

  it('ҳисоботи 21:00: пеш аз 21 не, баъд як бор', async () => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dushanbe' }).format(new Date());
    const at = (hm: string) => fromZonedTime(`${day}T${hm}:00`, 'Asia/Dushanbe');
    expect((await bot.sendDailySummaries(at('20:59'))).sent).toBe(0);
    expect((await bot.sendDailySummaries(at('21:00'))).sent).toBe(1);
    expect(lastMsg()).toContain('Ҳисоботи рӯз');
    expect(lastMsg()).toContain('Ҳамин моҳ');
    expect((await bot.sendDailySummaries(at('21:30'))).sent).toBe(0);
    await request(app).post('/api/telegram/tick').expect(200);
  });

  it('сабт бо паём: "45 такси то бозор" → хароҷот, категория Нақлиёт, баланс кам шуд', async () => {
    const bal = async () => (await A.get('/api/accounts')).body.accounts.find((a: { id: string }) => a.id === cash).balance;
    const before = Number(await bal());
    const n = sent.length;
    await text('45 такси то бозор').expect(200);
    const added = sent.slice(n).find((x) => x.method === 'sendMessage' && String(x.body.text).includes('сабт шуд'))!;
    expect(String(added.body.text)).toContain('45.00 смн');
    expect(String(added.body.text)).toContain('Нақлиёт');
    // хароҷоти рӯз (140 + 45 = 185) аз меъёри худкор (6000 × 80% / рӯзҳо) гузашт → огоҳӣ низ омад
    expect(sent.slice(n).some((x) => String(x.body.text).includes('бисёр сарф'))).toBe(true);
    const undoBtn = added.body.reply_markup as { inline_keyboard: { callback_data: string }[][] };
    expect((Number(await bal()) - before).toFixed(2)).toBe('-45.00');
    const tx = (await A.get('/api/transactions?type=EXPENSE&pageSize=1')).body.items[0];
    expect(tx.category.name).toBe('Нақлиёт');
    expect(tx.purpose).toBe('такси то бозор');
    // ↩️ Бекор кардан
    await press(undoBtn.inline_keyboard[0][0].callback_data).expect(200);
    expect(lastMsg()).toContain('Бекор карда шуд');
    expect(Number(await bal()).toFixed(2)).toBe(before.toFixed(2));
    // такрори бекоркунӣ
    await press(undoBtn.inline_keyboard[0][0].callback_data);
    expect(lastMsg()).toContain('мумкин нест');
  });

  it('даромад бо "+": "+2500 маош" → категория Маош', async () => {
    await text('+2500 маош');
    expect(lastMsg()).toContain('Даромад');
    expect(lastMsg()).toContain('Маош');
    const tx = (await A.get('/api/transactions?type=INCOME&pageSize=1')).body.items[0];
    expect(tx.amount).toBe('2500.00');
    expect(tx.source).toBe('маош');
  });

  it('тугмаи «💰 Баланс» ва «🤝 Қарзҳо»', async () => {
    await text('💰 Баланс');
    expect(lastMsg()).toContain('Пули нақд');
    expect(lastMsg()).toContain('Ҷамъ');
    await text('🤝 Қарзҳо');
    expect(lastMsg()).toContain('Қарзи кушода нест');
    await A.post('/api/debts').send({ direction: 'LENT', counterparty: 'Карим <b>', amount: '300', currency: 'TJS', issuedAt: '2026-01-01T10:00', dueDate: '2026-02-01' }).expect(201);
    await text('/debts');
    expect(lastMsg()).toContain('Карим &lt;b&gt;');
    expect(lastMsg()).toContain('300.00 смн');
    expect(lastMsg()).toContain('муҳлатгузашта');
  });

  it('матни номаълум → маслиҳат ва меню, на хатогӣ', async () => {
    await text('салом');
    expect(lastMsg()).toContain('50 хӯрок');
    const kb = sent.filter((x) => x.method === 'sendMessage').at(-1)!.body.reply_markup as { keyboard: unknown[] };
    expect(kb.keyboard.length).toBe(2); // менюи ихчам: 2 қатор + «☰ Боз»
  });

  it('паёми бегона аз чати дигар бекор карда наметавонад', async () => {
    const n = sent.length;
    await text('10 нон');
    const btn = (sent.slice(n).find((x) => String(x.body.text).includes('сабт шуд'))!.body.reply_markup as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard[0][0].callback_data;
    await hook({ callback_query: { id: 'x', data: btn, message: { chat: { id: 999999, type: 'private' } } } }).expect(200);
    expect((await A.get('/api/transactions?q=нон')).body.total).toBe(1);
  });

  it('/code: коди парол рост дар Telegram; рақам ба ҳисоб сабт мешавад', async () => {
    await text('/code');
    const codeMsg = messages().at(-2)!;
    expect(codeMsg).toContain('Коди барқарорсозии парол');
    expect(codeMsg).toContain('tg@test.tj'); // логин нишон дода мешавад
    expect(lastMsg()).toContain('Рақами телефон'); // рақам ҳанӯз нест → тугмаи рақам
    const code = codeMsg.match(/<code>(\d{6})<\/code>/)![1];
    await request(app).post('/api/auth/reset-password').send({ login: 'tg@test.tj', code, password: 'tgparol99' }).expect(200);
    await A.post('/api/auth/login').send({ login: 'tg@test.tj', password: 'tgparol99' }).expect(200);

    // рақами каси дигар — не
    const contact = (user_id: number, phone: string) =>
      hook({ message: { contact: { phone_number: phone, user_id }, chat: { id: CHAT, type: 'private' }, from: { id: CHAT } } });
    await contact(12345, '+992900000001');
    expect(lastMsg()).toContain('рақами худатонро');
    // рақами худ → сабт; баъд воридшавӣ ва код бо рақам
    await contact(CHAT, '992 90 111 22 33');
    expect(lastMsg()).toContain('+992901112233');
    await request(app).post('/api/auth/login').send({ login: '901112233', password: 'tgparol99' }).expect(200);
    await request(app).post('/api/auth/forgot-password').send({ login: '+992901112233' }).expect(200);
    expect(lastMsg()).toContain('Коди барқарорсозии парол');
  });

  it('нест кардани ҳисоб: сабаб → Telegram «Ҳа/Не» → барқарор бо парол', async () => {
    const del = (reason?: string) => A.delete('/api/auth/me').send({ password: 'tgparol99', confirm: 'НЕСТ', reason });
    const me = (await A.get('/api/auth/me').expect(200)).body.user.id;
    // 1) дархост → танҳо савол дар бот, ҳисоб ҳанӯз зинда
    expect((await del('Истифода намебарам').expect(200)).body).toMatchObject({ pending: true });
    expect(lastMsg()).toContain('мехоҳед');
    expect(lastMsg()).toContain('Истифода намебарам');
    const q = sent.filter((x) => x.method === 'sendMessage').at(-1)!;
    expect(JSON.stringify(q.body.reply_markup)).toContain('del:yes');
    await A.get('/api/auth/me').expect(200);
    // 2) «Не» → бекор
    await press('del:no');
    expect(lastMsg()).toContain('Бекор шуд');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: me } })).deleteRequestAt).toBeNull();
    // «Ҳа» бе дархост → ҳеҷ чиз
    await press('del:yes');
    expect(lastMsg()).toContain('Дархости нест кардан нест');
    await A.get('/api/auth/me').expect(200);
    // 3) вақт гузашт → «Ҳа» кор намекунад
    await del('Дигар').expect(200);
    await prisma.user.update({ where: { id: me }, data: { deleteRequestAt: new Date(Date.now() - 31 * 60_000) } });
    await press('del:yes');
    expect(lastMsg()).toContain('Вақт гузашт');
    await A.get('/api/auth/me').expect(200);
    // 4) «Ҳа» → нест
    await del('Барномаи дигар ёфтам').expect(200);
    await press('del:yes');
    expect(lastMsg()).toContain('Ҳисоб нест шуд');
    await A.get('/api/auth/me').expect(401);
    const gone = await prisma.user.findUniqueOrThrow({ where: { id: me } });
    expect(gone.deletedAt).toBeTruthy();
    expect(gone.deleteReason).toBe('Барномаи дигар ёфтам');
    // 5) воридшавӣ → 409 бо рӯзҳои боқимонда; пароли нодуруст → 401
    const r = await request(app).post('/api/auth/login').send({ login: 'tg@test.tj', password: 'tgparol99' }).expect(409);
    expect(r.body.error).toMatchObject({ code: 'ACCOUNT_DELETED', details: { daysLeft: 30 } });
    await request(app).post('/api/auth/login').send({ login: 'tg@test.tj', password: 'galat999' }).expect(401);
    await request(app).post('/api/auth/restore').send({ login: 'tg@test.tj', password: 'galat999' }).expect(401);
    // 6) худаш барқарор мекунад → сессия + Telegram боз пайваст
    await A.post('/api/auth/restore').send({ login: 'tg@test.tj', password: 'tgparol99' }).expect(200);
    await A.get('/api/auth/me').expect(200);
    expect(lastMsg()).toContain('барқарор шуд');
    expect((await A.get('/api/telegram/settings')).body.linked).toBe(true);
    // зинда → restore дигар кор намекунад
    await request(app).post('/api/auth/restore').send({ login: 'tg@test.tj', password: 'tgparol99' }).expect(401);
  });

  it('🔄 боти кӯҳна → ҳама ба боти нав (як бор), паёмҳо ба кӯҳна → тугмаи нав', async () => {
    const old = await import('../src/services/telegram/oldBot.js');
    const oldSent: { method: string; body: Record<string, unknown> }[] = [];
    old.setOldBotCaller(async (method, body) => {
      oldSent.push({ method, body });
      return true;
    });
    process.env.OLD_TELEGRAM_BOT_TOKEN = 'old-token:999';
    try {
      // калиди «аллакай фиристода шуд»-ро аз давраҳои пешин тоза мекунем
      await prisma.appSetting.deleteMany({ where: { key: { startsWith: 'oldbot:moved:' } } });
      const r1 = await old.broadcastMove(0);
      // тестҳои дигар ҳамзамон чатҳои худро доранд — танҳо чати худамонро месанҷем
      expect(r1).toMatchObject({ skipped: false });
      expect(r1.sent).toBeGreaterThanOrEqual(1);
      const m = oldSent.find((x) => x.method === 'sendMessage' && x.body.chat_id === String(CHAT))!;
      expect(String(m.body.text)).toContain('@hisob_test_bot');
      expect(JSON.stringify(m.body.reply_markup)).toContain('https://t.me/hisob_test_bot?start=moved');
      // такрор намешавад
      expect((await old.broadcastMove(0)).skipped).toBe(true);
      // касе ба боти кӯҳна менависад
      const n = oldSent.length;
      await request(app).post('/api/telegram/old-webhook').set('x-telegram-bot-api-secret-token', 'bad').send({}).expect(401);
      await request(app).post('/api/telegram/old-webhook').set('x-telegram-bot-api-secret-token', old.oldBotSecret()).send({ message: { text: 'салом', chat: { id: CHAT, type: 'private' } } }).expect(200);
      expect(oldSent.length).toBe(n + 1);
      // дар боти нав «Start»
      await text('/start moved');
      expect(lastMsg()).toContain('Акнун ҳамаи паёмҳои Ganj');
    } finally {
      delete process.env.OLD_TELEGRAM_BOT_TOKEN;
      old.setOldBotCaller(null);
    }
  });

  it('📲 ҳар амал дар сайт → хабар дар Telegram; хомӯш карда мешавад; воридшавӣ ҳамеша', async () => {
    process.env.ACTIVITY_FEED = 'on';
    const n0 = messages().length;
    const tx = (await A.post('/api/transactions').send({ type: 'EXPENSE', amount: '42', accountId: cash, categoryId: food, occurredAt: '2026-12-10T10:00', note: 'нон' }).expect(201)).body.transaction;
    await waitFor(() => messages().slice(n0).some((m) => m.includes('Хароҷот')));
    const m1 = messages().slice(n0).find((m) => m.includes('Хароҷот'))!;
    expect(m1).toContain('42');
    expect(m1).toContain('Хӯрок');
    expect(m1).toContain('нон');
    await A.delete(`/api/transactions/${tx.id}`).expect(200);
    await waitFor(() => messages().slice(n0).some((m) => m.includes('Нест шуд')));
    // бахши дигар — худкор
    await A.post('/api/todos').send({ title: 'Ба бозор рафтан' }).expect(201);
    await waitFor(() => messages().slice(n0).some((m) => m.includes('Корҳо')));
    expect(messages().slice(n0).find((m) => m.includes('Корҳо'))).toContain('Ба бозор рафтан');
    // хато → хабар нест
    const n1 = messages().length;
    await A.post('/api/transactions').send({ type: 'EXPENSE', amount: '-5' }).expect(400);
    // хомӯш
    await A.patch('/api/telegram/settings').send({ notifyActivity: false }).expect(200);
    expect((await A.get('/api/telegram/settings')).body.notifyActivity).toBe(false);
    await A.post('/api/transactions').send({ type: 'EXPENSE', amount: '7', accountId: cash, occurredAt: '2026-12-10T11:00' }).expect(201);
    await new Promise((r) => setTimeout(r, 300));
    expect(messages().slice(n1).some((m) => m.includes('Хароҷот'))).toBe(false);
    // воридшавӣ — ҳамеша (амният)
    await request(app).post('/api/auth/login').send({ login: 'tg@test.tj', password: 'tgparol99' }).set('user-agent', 'Mozilla/5.0 (iPhone) Safari/604.1').expect(200);
    await waitFor(() => messages().slice(n1).some((m) => m.includes('Воридшавӣ')));
    expect(messages().slice(n1).find((m) => m.includes('Воридшавӣ'))).toContain('iPhone');
    await A.patch('/api/telegram/settings').send({ notifyActivity: true }).expect(200);
    process.env.ACTIVITY_FEED = 'off';
  });

  it('💬 «Ответить» ба паёми Ganj → ҷавоб ба чати дастгирӣ', async () => {
    const userId = (await A.get('/api/auth/me')).body.user.id;
    bot.setTelegramSender(async (method, body) => {
      sent.push({ method, body });
      if (method === 'getMe') return { username: 'hisob_test_bot' };
      return method === 'sendMessage' ? { message_id: 4242 } : true;
    });
    const { adminSend } = await import('../src/services/supportChat.js');
    expect((await adminSend(userId, 'Чӣ хел аст барнома?')).telegram).toBe('sent');
    expect(lastMsg()).toContain('Чӣ хел аст барнома?');
    expect(lastMsg()).toContain('Ответить');
    // ҷавоб ба паёми дигар → ҳамчун хароҷот/фармон (на чат)
    await hook({ message: { text: 'Хеле хуб, раҳмат!', reply_to_message: { message_id: 4242 }, chat: { id: CHAT, type: 'private' }, from: { id: CHAT } } });
    expect(lastMsg()).toContain('Паёми шумо ба Ganj рафт');
    const thread = (await A.get('/api/notices/chat')).body.messages;
    expect(thread.at(-1)).toMatchObject({ text: 'Хеле хуб, раҳмат!', fromUser: true });
    bot.setTelegramSender(async (method, body) => {
      sent.push({ method, body });
      if (method === 'getMe') return { username: 'hisob_test_bot' };
      return true;
    });
  });

  it('💬 матни оддӣ баъди паёми админ → ба дастгирӣ; /savol; бе паёми админ — «намефаҳмам»', async () => {
    const userId = (await A.get('/api/auth/me')).body.user.id;
    const count = () => prisma.notice.count({ where: { userId, fromUser: true } });
    // паёми админ ҳаст (аз тести қаблӣ) → матни оддӣ (на хароҷот) ба Ganj меравад
    const c0 = await count();
    await text('Ман як савол дорам дар бораи қарз');
    expect(lastMsg()).toContain('Паёми шумо ба Ganj рафт');
    expect(await count()).toBe(c0 + 1);
    // хароҷот ҳамон тавр кор мекунад — ба дастгирӣ намеравад
    await text('15 нон');
    expect(lastMsg()).not.toContain('Паёми шумо ба Ganj рафт');
    expect(await count()).toBe(c0 + 1);
    // /savol
    await text('/savol Ҳисоботи моҳро чӣ тавр гирам?');
    expect(lastMsg()).toContain('Саволи шумо ба Ganj рафт');
    expect(await count()).toBe(c0 + 2);
    await text('/savol');
    expect(lastMsg()).toContain('/savol');
    // бе паёми наздики админ — «намефаҳмам» + маслиҳати /savol
    await prisma.notice.updateMany({ where: { userId, fromUser: false }, data: { createdAt: new Date(Date.now() - 40 * 86_400_000) } });
    await text('ин чӣ буд');
    expect(lastMsg()).toContain('/savol');
    expect(await count()).toBe(c0 + 2);
  });

  it('/daily хомӯш мекунад; /stop ҷудо мекунад', async () => {
    await text('/daily');
    expect(lastMsg()).toContain('хомӯш');
    await text('/stop');
    expect(lastMsg()).toContain('ҷудо шуд');
    expect((await A.get('/api/telegram/settings')).body.linked).toBe(false);
  });
});
