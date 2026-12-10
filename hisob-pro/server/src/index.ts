import { createApp } from './app.js';
import { config } from './config.js';
import { prisma } from './lib/prisma.js';
import { updateAutoRates } from './services/rates.js';
import { copyFromOldDatabase } from './services/dbCopy.js';
import { wipeAllUsersOnce } from './services/wipe.js';
import { runScheduledJobs, sendHabitReminders, sendHealthReminders, sendMedicineReminders, sendRoutineReminders, setupWebhook, telegramEnabled } from './services/telegram/bot.js';

// Гузариш ба базаи нав: агар OLD_DATABASE_URL бошад ва базаи нав холӣ — ҳама маълумот нусха мешавад
if (process.env.OLD_DATABASE_URL?.trim() && process.env.OLD_DATABASE_URL.trim() !== process.env.DATABASE_URL?.trim()) {
  try {
    await copyFromOldDatabase(process.env.OLD_DATABASE_URL.trim());
  } catch (e) {
    console.error('[db-copy] хатогӣ — маълумот кӯчонида нашуд:', (e as Error).message);
  }
}

// 🧹 Платформа аз сифр: WIPE_ALL_USERS=DELETE-ALL-YYYY-MM-DD (як бор)
if (process.env.WIPE_ALL_USERS?.trim()) {
  try {
    const r = await wipeAllUsersOnce(process.env.WIPE_ALL_USERS);
    if (r.done) console.log(`[wipe] ҳамаи корбарон нест карда шуданд (${r.users} нафар). Акнун WIPE_ALL_USERS-ро аз Render хориҷ кунед.`);
    else console.log(`[wipe] иҷро нашуд: ${r.reason}`);
  } catch (e) {
    console.error('[wipe] хатогӣ:', (e as Error).message);
  }
}

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`\n  Ganj API → http://localhost:${config.port}/api  (${config.env})\n`);
});

// Telegram-бот: webhook ба суроғаи сайт + ҷадвал (09:00 ёдраскунӣ, 21:00 ҳисобот/албом/нусха) ҳар 5 дақиқа
if (telegramEnabled()) {
  setupWebhook(config.appUrl)
    .then((ok) => console.log(ok ? '  Telegram-бот пайваст шуд (webhook)' : '  Telegram: webhook танҳо бо https насб мешавад'))
    .catch((e) => console.error('  Telegram webhook хатогӣ:', e.message))
    .then(async () => {
      // 🔄 Агар бот иваз шуда бошад: боти кӯҳна ҳамаро ба боти нав мефиристад
      const { setupOldBot } = await import('./services/telegram/oldBot.js');
      const r = await setupOldBot(config.appUrl);
      if (r) console.log('  Боти кӯҳна → боти нав:', JSON.stringify(r));
    })
    .catch((e) => console.error('  Old bot:', e.message));
  setInterval(() => {
    runScheduledJobs().catch((e) => console.error('[telegram] tick', e));
  }, 5 * 60_000).unref();
  // Ҷадвали рӯз: хабари «5 дақиқа баъд мебароед» — ҳар дақиқа санҷида мешавад
  setInterval(() => {
    sendRoutineReminders().catch((e) => console.error('[telegram] routines', e));
    // Доруҳо: хабар ва такрори ҳар 5 дақиқа
    sendMedicineReminders().catch((e) => console.error('[telegram] medicines', e));
    // Об ва хоб
    sendHealthReminders().catch((e) => console.error('[telegram] health', e));
    sendHabitReminders().catch((e) => console.error('[telegram] habits', e));
  }, 60_000).unref();
}

// Render (нақшаи ройгон) серверро баъд аз 15 дақиқаи беамалӣ "хоб" мекунад → кушодани сайт ~1 дақиқа.
// Сервер ҳар 10 дақиқа ба суроғаи ҷамъиятии худ дархост мефиристад ва бедор мемонад.
// Хомӯш кардан: KEEP_ALIVE=off. (Як сервер 24/7 ≈ 744 соат — дар ҳудуди 750 соати ройгони Render.)
const publicUrl = process.env.RENDER_EXTERNAL_URL;
if (publicUrl && process.env.KEEP_ALIVE !== 'off') {
  setInterval(() => {
    fetch(`${publicUrl.replace(/\/$/, '')}/api/health`, { headers: { 'user-agent': 'hisob-keep-alive' } }).catch(
      () => undefined,
    );
  }, 10 * 60_000).unref();
  console.log('  Keep-alive: ҳар 10 дақиқа');
}

// Қурби асъор аз Бонки миллии Тоҷикистон: як бор дар рӯз (ҳар соат санҷида мешавад)
const ratesTick = () => updateAutoRates().catch((e) => console.error('[rates]', e.message));
setTimeout(ratesTick, 20_000).unref();
setInterval(ratesTick, 60 * 60_000).unref();

// Тоза кардани сессияҳои кӯҳна ҳар 6 соат
setInterval(() => {
  prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } }).catch(() => undefined);
}, 6 * 3600_000).unref();

async function shutdown() {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
