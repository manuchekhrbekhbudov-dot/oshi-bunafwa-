import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { fromZonedTime } from 'date-fns-tz';
import { detectImageMime, decodePhoto } from '../src/services/photos.js';

const hasDb = !!process.env.TEST_DATABASE_URL;
process.env.TELEGRAM_BOT_TOKEN = 'test-token:photos';

// "JPEG"-и хурд: аломатҳои аввали JPEG + байтҳои дилхоҳ (сервер намудро аз рӯи байтҳо месанҷад)
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('fake-jpeg-body-'.repeat(20))]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('png')]);

describe('photos: санҷиши файл', () => {
  it('намуд аз рӯи байтҳо, на аз рӯи ном', () => {
    expect(detectImageMime(JPEG)).toBe('image/jpeg');
    expect(detectImageMime(PNG)).toBe('image/png');
    expect(detectImageMime(Buffer.from('<script>alert(1)</script>'))).toBeNull();
  });
  it('base64 ва dataURL', () => {
    expect(decodePhoto(`data:image/jpeg;base64,${JPEG.toString('base64')}`).mime).toBe('image/jpeg');
    expect(decodePhoto(JPEG.toString('base64')).data.equals(JPEG)).toBe(true);
    expect(() => decodePhoto(Buffer.from('hello world, not an image').toString('base64'))).toThrow();
    expect(() => decodePhoto('!!!not-base64!!!')).toThrow();
  });
});

describe.skipIf(!hasDb)('photos (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let bot: typeof import('../src/services/telegram/bot.js');
  let A: ReturnType<typeof request.agent>;
  let B: ReturnType<typeof request.agent>;
  let cash: string;
  let txId: string;
  const calls: { method: string; body: Record<string, unknown> }[] = [];
  const uploads: { method: string; fields: Record<string, string>; files: { field: string; data: Buffer }[] }[] = [];
  const CHAT = 880001;
  let secret = '';
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dushanbe' }).format(new Date());

  beforeAll(async () => {
    ({ prisma } = await import('../src/lib/prisma.js'));
    bot = await import('../src/services/telegram/bot.js');
    bot.setTelegramSender(async (method, body) => {
      calls.push({ method, body });
      if (method === 'getMe') return { username: 'hisob_test_bot' };
      if (method === 'getFile') return { file_path: 'photos/file_1.jpg' };
      return true;
    });
    bot.setTelegramTransport({
      upload: async (method, fields, files) => {
        uploads.push({ method, fields, files });
        return true;
      },
      download: async () => JPEG,
    });
    secret = bot.webhookSecret();
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe(
      'TRUNCATE "User", "Session", "Account", "Category", "Transaction", "TransactionPhoto", "TelegramLink", "TelegramLinkCode" CASCADE',
    );
    app = createApp();
    A = request.agent(app);
    B = request.agent(app);
    await A.post('/api/auth/register').send({ name: 'Алӣ', email: 'photo-a@test.tj', password: 'parol1234' }).expect(201);
    await B.post('/api/auth/register').send({ name: 'Валӣ', email: 'photo-b@test.tj', password: 'parol1234' }).expect(201);
    cash = (await A.get('/api/accounts')).body.accounts[0].id;
  });

  afterAll(async () => {
    bot?.setTelegramSender(null);
    bot?.setTelegramTransport(null);
    await prisma?.$disconnect();
  });

  it('сурат ба хароҷот: боргузорӣ, дидан, hasPhoto', async () => {
    txId = (await A.post('/api/transactions').send({ type: 'EXPENSE', amount: '35', accountId: cash, occurredAt: `${day}T12:00`, purpose: 'нон' }).expect(201)).body.transaction.id;
    await A.put(`/api/transactions/${txId}/photo`).send({ data: `data:image/jpeg;base64,${JPEG.toString('base64')}` }).expect(200);
    const img = await A.get(`/api/transactions/${txId}/photo`).buffer(true).parse((res, cb) => {
      const c: Buffer[] = [];
      res.on('data', (x: Buffer) => c.push(x));
      res.on('end', () => cb(null, Buffer.concat(c)));
    }).expect(200);
    expect(img.headers['content-type']).toBe('image/jpeg');
    expect((img.body as Buffer).equals(JPEG)).toBe(true);
    const list = (await A.get('/api/transactions')).body.items;
    expect(list.find((t: { id: string }) => t.id === txId).hasPhoto).toBe(true);
  });

  it('файли на-сурат рад мешавад; корбари дигар суратро намебинад', async () => {
    await A.put(`/api/transactions/${txId}/photo`).send({ data: Buffer.from('<html>evil</html>').toString('base64') }).expect(400);
    await B.get(`/api/transactions/${txId}/photo`).expect(404);
    await B.put(`/api/transactions/${txId}/photo`).send({ data: JPEG.toString('base64') }).expect(404);
    await B.delete(`/api/transactions/${txId}/photo`).expect(404);
  });

  it('сурати калон (то 5 MB) қабул мешавад, на зиёд', async () => {
    const big = Buffer.concat([JPEG, Buffer.alloc(3 * 1024 * 1024, 1)]);
    await A.put(`/api/transactions/${txId}/photo`).send({ data: big.toString('base64') }).expect(200);
    const tooBig = Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024 + 10, 1)]);
    await A.put(`/api/transactions/${txId}/photo`).send({ data: tooBig.toString('base64') }).expect(400);
    await A.put(`/api/transactions/${txId}/photo`).send({ data: JPEG.toString('base64') }).expect(200);
  });

  it('Telegram: сурат бо навиштаи "120 гӯшт бозор" → хароҷот бо сурат', async () => {
    const r = await A.post('/api/telegram/link').expect(200);
    const code = r.body.url.split('start=')[1];
    const hook = (u: object) => request(app).post('/api/telegram/webhook').set('x-telegram-bot-api-secret-token', secret).send(u);
    await hook({ message: { text: `/start ${code}`, chat: { id: CHAT, type: 'private' } } }).expect(200);
    await hook({ callback_query: { id: 'c', data: 'income:skip', message: { chat: { id: CHAT, type: 'private' } } } }).expect(200);
    // бе навишта → маслиҳат
    await hook({ message: { photo: [{ file_id: 'small', width: 90, height: 90 }], chat: { id: CHAT, type: 'private' } } }).expect(200);
    expect(String(calls.filter((c) => c.method === 'sendMessage').at(-1)!.body.text)).toContain('<code>50 нон</code>');
    await hook({
      message: {
        caption: '120 гӯшт бозор',
        photo: [{ file_id: 'small', width: 90, height: 90, file_size: 2000 }, { file_id: 'big', width: 1280, height: 960, file_size: 150000 }],
        chat: { id: CHAT, type: 'private' },
      },
    }).expect(200);
    expect(calls.some((c) => c.method === 'getFile' && c.body.file_id === 'big')).toBe(true);
    const tx = (await A.get('/api/transactions?q=' + encodeURIComponent('бозор'))).body.items[0];
    expect(tx.amount).toBe('120.00');
    expect(tx.category.name).toBe('Хӯрок');
    expect(tx.hasPhoto).toBe(true);
    const stored = await prisma.transactionPhoto.findUnique({ where: { transactionId: tx.id } });
    expect(stored?.telegramFileId).toBe('big');
  });

  it('бегоҳ: пас аз ҳисоботи рӯз албоми суратҳои харид меояд', async () => {
    const at = fromZonedTime(`${day}T21:05:00`, 'Asia/Dushanbe');
    const before = uploads.length;
    expect((await bot.sendDailySummaries(at)).sent).toBe(1);
    const album = uploads.slice(before).find((u) => u.method === 'sendMediaGroup');
    expect(album).toBeTruthy();
    const media = JSON.parse(album!.fields.media) as { media: string; caption: string }[];
    expect(media).toHaveLength(2);
    expect(media.some((m) => m.media === 'big')).toBe(true); // аз Telegram — бе боргирии дубора
    expect(media.some((m) => m.media.startsWith('attach://'))).toBe(true); // аз сайт — бо файл
    expect(media.map((m) => m.caption).join('|')).toContain('35.00 смн');
    expect(calls.some((c) => c.method === 'sendMessage' && String(c.body.text).includes('Суратҳои харидҳо'))).toBe(true);
  });

  it('нест кардани сурат ва амалиёт', async () => {
    await A.delete(`/api/transactions/${txId}/photo`).expect(200);
    await A.get(`/api/transactions/${txId}/photo`).expect(404);
    await A.put(`/api/transactions/${txId}/photo`).send({ data: JPEG.toString('base64') }).expect(200);
    await A.delete(`/api/transactions/${txId}`).expect(200);
    expect(await prisma.transactionPhoto.count({ where: { transactionId: txId } })).toBe(0);
  });

  it('🧾 чек: сайт ва Telegram (сурат бе навишта)', async () => {
    const rc = await import('../src/services/receipt.js');
    expect((await A.get('/api/receipt').expect(200)).body.enabled).toBe(false);
    await A.post('/api/receipt/read').send({ data: JPEG.toString('base64') }).expect(503);
    rc.setReceiptReader(async (_img, mime, cats) => {
      expect(mime).toBe('image/jpeg');
      expect(cats).toContain('Хӯрок');
      return { is_receipt: true, total: 87.5, currency: 'TJS', merchant: 'Ашан', date: '2026-12-01', category: 'хӯрок', items: [{ name: 'Нон', amount: 4 }, { name: 'Шир', amount: 12.5 }] };
    });
    try {
      expect((await A.get('/api/receipt')).body.enabled).toBe(true);
      const r = (await A.post('/api/receipt/read').send({ data: `data:image/jpeg;base64,${JPEG.toString('base64')}` }).expect(200)).body;
      expect(r).toMatchObject({ total: '87.50', merchant: 'Ашан', date: '2026-12-01', currency: 'TJS' });
      expect(r.categoryId).toBeTruthy();
      await A.post('/api/receipt/read').send({ data: Buffer.from('<html>').toString('base64') }).expect(400);
      await request(app).post('/api/receipt/read').send({ data: JPEG.toString('base64') }).expect(401);

      const hook = (u: object) => request(app).post('/api/telegram/webhook').set('x-telegram-bot-api-secret-token', secret).send(u);
      const before = (await A.get('/api/transactions')).body.items.length;
      await hook({ message: { photo: [{ file_id: 'rcpt', width: 900, height: 1600, file_size: 90000 }], chat: { id: CHAT, type: 'private' } } }).expect(200);
      const texts = calls.filter((c) => c.method === 'sendMessage').map((c) => String(c.body.text));
      expect(texts.some((x) => x.includes('Ашан') && x.includes('Нон'))).toBe(true);
      const items = (await A.get('/api/transactions')).body.items;
      expect(items.length).toBe(before + 1);
      expect(items[0]).toMatchObject({ amount: '87.50', hasPhoto: true });
      expect(items[0].category.name).toBe('Хӯрок');

      rc.setReceiptReader(async () => ({ is_receipt: false, total: null, currency: null, merchant: null, date: null, category: null, items: [] }));
      await hook({ message: { photo: [{ file_id: 'cat', width: 900, height: 900 }], chat: { id: CHAT, type: 'private' } } }).expect(200);
      expect(String(calls.filter((c) => c.method === 'sendMessage').at(-1)!.body.text)).toContain('ёфт нашуд');
    } finally {
      rc.setReceiptReader(null);
    }
  });
  it('🥗 AI-и саломатӣ: сайт ва бот (матн ва сурат)', async () => {
    const fc = await import('../src/services/foodCheck.js');
    expect((await A.get('/api/food').expect(200)).body.enabled).toBe(false);
    await A.post('/api/food/check').send({ text: 'ранги маснуӣ' }).expect(503);
    const seen: { text?: string; img: boolean; lang: string }[] = [];
    fc.setFoodChecker(async (i) => {
      seen.push({ text: i.text, img: !!i.image, lang: i.lang });
      return { verdict: 'danger', title: 'Хатарнок — кӯшиш кунед нахӯред', summary: 'Рангҳои азо.', items: [{ name: 'Тартразин', code: 'E102', risk: 'high', why: 'Ба кӯдакон зарар' }], advice: ['Шарбати табиӣ нӯшед'], see_doctor: false, calories: 450 };
    });
    try {
      const r = (await A.post('/api/food/check').send({ text: 'ранги маснуӣ зарар дорад?' }).expect(200)).body;
      expect(r).toMatchObject({ verdict: 'danger', items: [{ code: 'E102', risk: 'high' }] });
      await A.post('/api/food/check').send({ data: `data:image/jpeg;base64,${JPEG.toString('base64')}` }).expect(200);
      expect(seen.at(-1)).toMatchObject({ img: true, lang: 'tg' });
      await A.post('/api/food/check').send({}).expect(400);
      await request(app).post('/api/food/check').send({ text: 'x' }).expect(401);

      const hook = (u: object) => request(app).post('/api/telegram/webhook').set('x-telegram-bot-api-secret-token', secret).send(u);
      const before = (await A.get('/api/transactions')).body.items.length;
      await hook({ message: { text: '? ранги маснуӣ', chat: { id: CHAT, type: 'private' } } }).expect(200);
      expect(seen.at(-1)).toMatchObject({ text: 'ранги маснуӣ', img: false });
      let last = String(calls.filter((c) => c.method === 'sendMessage').at(-1)!.body.text);
      expect(last).toContain('E102');
      expect(last).toContain('Хатарнок');
      expect(last).toContain('~450 ккал');
      await hook({ message: { photo: [{ file_id: 'lbl', width: 900, height: 900 }], caption: '?', chat: { id: CHAT, type: 'private' } } }).expect(200);
      expect(seen.at(-1)).toMatchObject({ img: true });
      await hook({ message: { photo: [{ file_id: 'plate', width: 900, height: 900 }], caption: 'калория', chat: { id: CHAT, type: 'private' } } }).expect(200);
      expect(seen.at(-1)).toMatchObject({ img: true });
      await hook({ message: { text: '/khurok чипс', chat: { id: CHAT, type: 'private' } } }).expect(200);
      expect(seen.at(-1)!.text).toBe('чипс');
      last = String(calls.filter((c) => c.method === 'sendMessage').at(-1)!.body.text);
      expect(last).toContain('Тартразин');
      // ҳеҷ хароҷот илова нашуд
      expect((await A.get('/api/transactions')).body.items.length).toBe(before);
    } finally {
      fc.setFoodChecker(null);
    }
  });

  it('🍽 рӯзномаи хӯрок: саволи шом, ҷавоб, хол ва гирифтани медал', async () => {
    const fc = await import('../src/services/foodCheck.js');
    const userId = (await prisma.telegramLink.findUniqueOrThrow({ where: { chatId: String(CHAT) } })).userId;
    let verdict: 'safe' | 'danger' = 'danger';
    const seen: { text?: string; mode?: string }[] = [];
    fc.setFoodChecker(async (i) => {
      seen.push({ text: i.text, mode: i.mode });
      return { verdict, title: verdict === 'danger' ? 'Рӯзи зарарнок' : 'Рӯзи солим', summary: '...', items: [{ name: '13:00 — Кола', code: null, risk: 'high', why: 'Шакари зиёд — нахӯред' }], advice: ['Ба ҷои кола об'], see_doctor: false, calories: 2100 };
    });
    try {
      // 22:05 дар Душанбе → бот мепурсад
      const at = fromZonedTime(`${day}T22:05:00`, 'Asia/Dushanbe');
      await prisma.foodLog.deleteMany({ where: { userId } });
      const r1 = await bot.sendFoodAsks(at);
      expect(r1.sent).toBe(1);
      expect((await bot.sendFoodAsks(at)).sent).toBe(0); // як бор дар рӯз
      expect(String(calls.filter((c) => c.method === 'sendMessage').at(-1)!.body.text)).toContain('Имрӯз чӣ хӯрдед');
      // 21:00 — ҳанӯз не (рӯзи дигар санҷида намешавад, чунки lastFoodAskDay = day)

      const hook = (u: object) => request(app).post('/api/telegram/webhook').set('x-telegram-bot-api-secret-token', secret).send(u);
      const before = (await A.get('/api/transactions')).body.items.length;
      await hook({ message: { text: '08:00 нон, чой\n13:00 палов, кола\n19:00 чипс', chat: { id: CHAT, type: 'private' } } }).expect(200);
      expect(seen.at(-1)).toMatchObject({ mode: 'diary' });
      expect(seen.at(-1)!.text).toContain('13:00 палов, кола');
      const last = String(calls.filter((c) => c.method === 'sendMessage').at(-1)!.body.text);
      expect(last).toContain('Кола');
      expect(last).toContain('-20');
      expect((await A.get('/api/transactions')).body.items.length).toBe(before); // хароҷот нашуд
      const log = await prisma.foodLog.findUniqueOrThrow({ where: { userId_day: { userId, day } } });
      expect(log).toMatchObject({ verdict: 'danger', points: -20 });
      // интизорӣ тамом шуд → «50 нон» боз хароҷот аст
      expect((await prisma.healthSettings.findUnique({ where: { userId } }))!.foodAwaitDay).toBeNull();

      // Сайт: рӯзнома ва танзимот
      const d = (await A.get('/api/food/diary').expect(200)).body;
      expect(d).toMatchObject({ total: -20, badWeek: 1, foodOn: true, foodTime: '22:00' });
      expect((await A.put('/api/food/settings').send({ foodTime: '21:30' }).expect(200)).body.foodTime).toBe('21:30');
      await A.put('/api/food/settings').send({ foodTime: '25:00' }).expect(400);

      // Медал: 7 рӯзи солим → медал; 3 рӯзи зарарнок → гирифта мешавад
      const { shiftDay } = await import('../src/lib/dates.js');
      await prisma.foodLog.deleteMany({ where: { userId } });
      for (let k = 1; k <= 6; k++)
        await prisma.foodLog.create({ data: { userId, day: shiftDay(day, -k), text: 'x', verdict: 'safe', points: 10, result: {} } });
      verdict = 'safe';
      const ok = (await A.post('/api/food/diary').send({ text: 'сабзӣ, себ, об' }).expect(200)).body;
      expect(ok).toMatchObject({ newMedal: true, points: 10, stats: { streak: 7, hasMedal: true } });
      await prisma.foodLog.update({ where: { userId_day: { userId, day: shiftDay(day, -1) } }, data: { verdict: 'danger', points: -20 } });
      await prisma.foodLog.update({ where: { userId_day: { userId, day: shiftDay(day, -2) } }, data: { verdict: 'danger', points: -20 } });
      verdict = 'danger';
      const bad = (await A.post('/api/food/diary').send({ text: 'энергетик, чипс, колбаса' }).expect(200)).body;
      expect(bad).toMatchObject({ lostMedal: true, points: -20, stats: { badWeek: 3, hasMedal: false } });
      await hook({ message: { text: '/khurdam кола ва чипс', chat: { id: CHAT, type: 'private' } } }).expect(200);
      expect(String(calls.filter((c) => c.method === 'sendMessage').at(-1)!.body.text)).toContain('Рӯзи зарарнок');
    } finally {
      fc.setFoodChecker(null);
    }
  });
  it('🤖 чат бо AI дар бораи пул: сайт ва бот', async () => {
    const ai = await import('../src/services/aiChat.js');
    expect((await A.get('/api/ai').expect(200)).body.enabled).toBe(false);
    let sys = '';
    ai.setMoneyChatter(async (system, msgs) => {
      sys = system;
      return `Ҷавоб ба: ${msgs.at(-1)!.content} <b>`;
    });
    try {
      const r = (await A.post('/api/ai/chat').send({ messages: [{ role: 'user', content: 'Пулам ба куҷо рафт?' }] }).expect(200)).body;
      expect(r.answer).toContain('Пулам ба куҷо рафт?');
      expect(sys).toContain('<user_finance_data>');
      expect(sys).toContain('Хароҷот аз рӯи категория');
      expect(sys).toMatch(/Амалиётҳои охир:\n\d{4}-/);
      await A.post('/api/ai/chat').send({ messages: [{ role: 'assistant', content: 'x' }] }).expect(400);
      await A.post('/api/ai/chat').send({ messages: [{ role: 'user', content: 'a' }, { role: 'user', content: 'b' }] }).expect(400);
      await request(app).post('/api/ai/chat').send({ messages: [{ role: 'user', content: 'a' }] }).expect(401);
      const hook = (u: object) => request(app).post('/api/telegram/webhook').set('x-telegram-bot-api-secret-token', secret).send(u);
      await hook({ message: { text: '/ai чӣ тавр 500 ҷамъ кунам', chat: { id: CHAT, type: 'private' } } }).expect(200);
      const last = String(calls.filter((c) => c.method === 'sendMessage').at(-1)!.body.text);
      expect(last).toContain('чӣ тавр 500 ҷамъ кунам');
      expect(last).toContain('&lt;b&gt;'); // HTML бехатар
    } finally {
      ai.setMoneyChatter(null);
    }
  });
  it('👨‍👩‍👧 оила: даъват, ҳамроҳшавӣ, хароҷот ба ҳисоби соҳиб, бекор кардан', async () => {
    const r = (await A.post('/api/family/invite').send({ name: 'Зан' }).expect(200)).body;
    expect(r.url).toMatch(/\?start=fam_[\w-]+$/);
    const code = r.url.split('start=')[1];
    expect((await A.get('/api/family')).body.members).toMatchObject([{ name: 'Зан', joined: false }]);
    const hook = (u: object) => request(app).post('/api/telegram/webhook').set('x-telegram-bot-api-secret-token', secret).send(u);
    const FAM = 880077;
    // бе даъват — пайваст нест
    await hook({ message: { text: '50 нон', chat: { id: FAM, type: 'private' } } }).expect(200);
    const before = (await A.get('/api/transactions')).body.items.length;
    await hook({ message: { text: `/start ${code}`, chat: { id: FAM, type: 'private' } } }).expect(200);
    expect(String(calls.filter((c) => c.method === 'sendMessage' && String(c.body.chat_id) === String(FAM)).at(-1)!.body.text)).toContain('Салом, <b>Зан</b>');
    expect((await A.get('/api/family')).body.members[0].joined).toBe(true);
    // такрори код кор намекунад
    await hook({ message: { text: `/start ${code}`, chat: { id: 880078, type: 'private' } } }).expect(200);
    expect(String(calls.filter((c) => c.method === 'sendMessage').at(-1)!.body.text)).toContain('кӯҳна');
    await hook({ message: { text: '50 нон', chat: { id: FAM, type: 'private' } } }).expect(200);
    const items = (await A.get('/api/transactions')).body.items;
    expect(items.length).toBe(before + 1);
    expect(items[0]).toMatchObject({ amount: '50.00', type: 'EXPENSE' });
    expect(JSON.stringify(items[0])).toContain('Зан');
    // соҳиб хабар гирифт
    expect(calls.some((c) => c.method === 'sendMessage' && String(c.body.chat_id) === String(CHAT) && String(c.body.text).includes('👤 Зан'))).toBe(true);
    // 🏁 мусобиқа: аъзо 1 сабт, соҳиб ҳам
    const board = (await A.get('/api/family/board').expect(200)).body;
    const zan = board.rows.find((r: { name: string }) => r.name === 'Зан');
    expect(zan).toMatchObject({ count: 1, spent: '50.00', isOwner: false });
    await hook({ message: { text: '/oila', chat: { id: FAM, type: 'private' } } }).expect(200);
    expect(String(calls.filter((c) => c.method === 'sendMessage' && String(c.body.chat_id) === String(FAM)).at(-1)!.body.text)).toContain('Мусобиқаи оила');
    // душанбеи оянда 10:05 → ҷамъбаст ба ҳар ду
    const { fromZonedTime: fz } = await import('date-fns-tz');
    const { shiftDay: sd } = await import('../src/lib/dates.js');
    const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
    const nextMon = sd(day, ((8 - wd) % 7) || 7);
    const nb = calls.length;
    const fr = await bot.sendFamilyBoards(fz(`${nextMon}T10:05:00`, 'Asia/Dushanbe'));
    expect(fr.sent).toBe(2);
    expect(calls.slice(nb).some((c) => String(c.body.chat_id) === String(FAM) && String(c.body.text).includes('ҷамъбасти ҳафта'))).toBe(true);
    expect((await bot.sendFamilyBoards(fz(`${nextMon}T11:00:00`, 'Asia/Dushanbe'))).sent).toBe(0);
    // бекор кардан аз тугма
    await hook({ callback_query: { id: 'q1', data: `undo:${items[0].id}`, message: { chat: { id: FAM, type: 'private' } } } }).expect(200);
    expect((await A.get('/api/transactions')).body.items.length).toBe(before);
    // хориҷ → дигар навишта наметавонад
    await A.delete(`/api/family/${(await A.get('/api/family')).body.members[0].id}`).expect(200);
    await hook({ message: { text: '30 об', chat: { id: FAM, type: 'private' } } }).expect(200);
    expect((await A.get('/api/transactions')).body.items.length).toBe(before);
  });
});
