import { prisma } from '../../src/lib/prisma.js';
const base = process.memoryUsage().rss;
const t0 = Date.now();
const links = await prisma.telegramLink.findMany({ where: { step: 'done' } });
console.log(`усули кӯҳна: ${links.length} пайваст якбора · ${((Date.now() - t0) / 1000).toFixed(1)} с · хотира +${((process.memoryUsage().rss - base) / 1048576).toFixed(0)} MB (ҷамъ ${(process.memoryUsage().rss / 1048576).toFixed(0)} MB)`);
process.exit(0);
