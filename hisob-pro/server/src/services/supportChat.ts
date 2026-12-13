/**
 * 💬 Чат бо клиент: соҳиби платформа ↔ корбар.
 *  - Админ менависад → паём дар сайт (тирезаи 📬) ва дар Telegram (бо тугмаи «Ответить»).
 *  - Корбар ҷавоб медиҳад → дар сайт (саҳифаи «Дастгирӣ») ё дар Telegram бо «Ответить» ба паёми Ganj.
 *  - Ҷавоби корбар → дар кортаи корбар дар панели админ + хабар ба Telegram-и соҳиб.
 * Ҳамаи паёмҳо дар ҷадвали Notice (fromUser — аз кӣ).
 */
import { prisma } from '../lib/prisma.js';
import { ownerId } from './registration.js';
import { send, telegramEnabled } from './telegram/transport.js';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const CHAT_MAX = 2000;

export async function chatThread(userId: string, take = 100) {
  const list = await prisma.notice.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take, select: { id: true, text: true, createdAt: true, fromUser: true, readAt: true, adminReadAt: true } });
  return list.reverse();
}

/** Админ → корбар */
export async function adminSend(userId: string, text: string) {
  const n = await prisma.notice.create({ data: { userId, text } });
  const link = await prisma.telegramLink.findUnique({ where: { userId } });
  if (!link || !telegramEnabled()) return { notice: n, telegram: 'none' as const };
  const lang = (await prisma.user.findUnique({ where: { id: userId }, select: { language: true } }))?.language;
  const hint = lang === 'ru' ? '↩️ Чтобы ответить — нажмите «Ответить» на этом сообщении или откройте на сайте «💬 Поддержка».' : '↩️ Барои ҷавоб — ба ҳамин паём «Ответить»-ро пахш кунед ё дар сайт «💬 Дастгирӣ»-ро кушоед.';
  const r = (await send(link.chatId, `💬 <b>Ganj</b>\n\n${esc(text)}\n\n<i>${hint}</i>`)) as { message_id?: number } | true;
  const mid = typeof r === 'object' && r?.message_id ? r.message_id : null;
  if (mid) await prisma.notice.update({ where: { id: n.id }, data: { tgMessageId: mid } });
  return { notice: n, telegram: 'sent' as const };
}

/** Корбар → админ (аз сайт ё Telegram) */
export async function userReply(userId: string, text: string, via: 'site' | 'telegram') {
  const clean = text.trim().slice(0, CHAT_MAX);
  if (!clean) return null;
  // Ҳимоя аз спам: то 15 паём дар 10 дақиқа
  const recent = await prisma.notice.count({ where: { userId, fromUser: true, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } } });
  if (recent >= 15) return { limited: true as const };
  const n = await prisma.notice.create({ data: { userId, text: clean, fromUser: true, readAt: new Date() } });
  // Хабар ба соҳиб
  const owner = await ownerId();
  if (owner && owner !== userId && telegramEnabled()) {
    const [u, ol] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { name: true, phone: true } }),
      prisma.telegramLink.findUnique({ where: { userId: owner }, select: { chatId: true } }),
    ]);
    if (ol) {
      await send(ol.chatId, `💬 <b>${esc(u?.name ?? '—')}</b>${u?.phone ? ` · ${esc(u.phone)}` : ''} ${via === 'telegram' ? '(Telegram)' : '(сайт)'}\n\n${esc(clean)}\n\n<i>Ҷавоб: сайт → 👑 Админ → корбар → чат</i>`).catch(() => undefined);
    }
  }
  return { notice: n };
}

/** Ҷавоби Telegram бо «Ответить» ба паёми админ? */
export async function replyFromTelegram(userId: string, replyToMessageId: number, text: string) {
  const orig = await prisma.notice.findFirst({ where: { userId, fromUser: false, tgMessageId: replyToMessageId }, select: { id: true } });
  // паёмҳои кӯҳна (бе рақам) — агар админ дар 30 рӯзи охир навишта бошад, ҳар «Ответить» ба бот = ҷавоб
  if (!orig && !(await recentAdminMessage(userId, 30))) return null;
  await prisma.notice.updateMany({ where: { userId, fromUser: false, readAt: null }, data: { readAt: new Date() } });
  return userReply(userId, text, 'telegram');
}

/** Админ дар N рӯзи охир ба ин корбар навиштааст? */
export async function recentAdminMessage(userId: string, days: number) {
  return !!(await prisma.notice.findFirst({ where: { userId, fromUser: false, createdAt: { gte: new Date(Date.now() - days * 86_400_000) } }, select: { id: true } }));
}

/** Корбароне, ки ҷавоби нохондашуда доранд (барои «📥 Паёмҳои нав» дар админ) */
export async function adminInbox() {
  const g = await prisma.notice.groupBy({ by: ['userId'], where: { fromUser: true, adminReadAt: null }, _count: { _all: true }, _max: { createdAt: true } });
  if (!g.length) return [];
  const users = await prisma.user.findMany({ where: { id: { in: g.map((x) => x.userId) } }, select: { id: true, name: true, phone: true } });
  const last = await Promise.all(g.map((x) => prisma.notice.findFirst({ where: { userId: x.userId, fromUser: true }, orderBy: { createdAt: 'desc' }, select: { text: true } })));
  return g
    .map((x, i) => ({ userId: x.userId, unread: x._count._all, at: x._max.createdAt, last: last[i]?.text ?? '', name: users.find((u) => u.id === x.userId)?.name ?? '—', phone: users.find((u) => u.id === x.userId)?.phone ?? null }))
    .sort((a, b) => +new Date(b.at!) - +new Date(a.at!));
}
