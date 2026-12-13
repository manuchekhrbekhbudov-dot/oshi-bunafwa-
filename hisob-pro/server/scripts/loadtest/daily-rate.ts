// Чанд ҳисоботи шабона дар сония омода мешавад (Telegram — сохта, паём ба ҳеҷ куҷо намеравад)
process.env.TELEGRAM_BOT_TOKEN = 'load:test';
const bot = await import('../../src/services/telegram/bot.js');
let sent = 0;
let first = 0;
let peak = 0;
bot.setTelegramSender(async (method) => { if (method === 'sendMessage') { sent++; if (!first) first = Date.now(); } return true; });
setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 200).unref();
const job = (process.argv[2] || 'daily') as 'daily' | 'backups';
const now = new Date('2026-12-13T16:05:00Z'); // 21:05 Душанбе
const t0 = Date.now();
const run = job === 'daily' ? bot.sendDailySummaries(now) : bot.sendBackups(now);
const timer = setInterval(() => console.log(`${job}: ${((Date.now() - t0) / 1000).toFixed(0)} с → ${sent} паём (${(sent / ((Date.now() - t0) / 1000)).toFixed(1)}/с)`), 10_000);
await Promise.race([run, new Promise((r) => setTimeout(r, 30_000))]);
clearInterval(timer);
const s = (Date.now() - t0) / 1000;
console.log(`паёми аввал баъди ${((first - t0) / 1000).toFixed(1)} с · хотираи аз ҳама зиёд ${(peak / 1048576).toFixed(0)} MB`);
console.log(`RESULT ${job}: ${sent} паём дар ${s.toFixed(1)} с = ${(sent / s).toFixed(1)}/с → 700 000 нафар ≈ ${(700000 / (sent / s) / 3600).toFixed(1)} соат`);
process.exit(0);
