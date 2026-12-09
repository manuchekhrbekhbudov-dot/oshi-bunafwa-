/**
 * 👑 Админ (соҳиби платформа) ва 🎁 даъвати дӯстон.
 */
import crypto from 'node:crypto';
import { prisma } from '../lib/prisma.js';
import { ownerId } from './registration.js';

/** Коди даъват (8 аломат) — танҳо як бор сохта мешавад */
export async function ensureRefCode(userId: string): Promise<string> {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { refCode: true } });
  if (u.refCode) return u.refCode;
  for (let i = 0; i < 5; i++) {
    const code = crypto.randomBytes(6).toString('base64url').replace(/[-_]/g, 'x').slice(0, 8);
    const r = await prisma.user.updateMany({ where: { id: userId, refCode: null }, data: { refCode: code } }).catch(() => ({ count: 0 }));
    if (r.count) return code;
    const again = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { refCode: true } });
    if (again.refCode) return again.refCode;
  }
  throw new Error('refCode');
}

/** Коди даъват → id-и даъваткунанда (ё null) */
export async function referrerByCode(code: string | null | undefined): Promise<string | null> {
  const c = code?.trim();
  if (!c || !/^[A-Za-z0-9]{6,12}$/.test(c)) return null;
  const u = await prisma.user.findUnique({ where: { refCode: c }, select: { id: true, blockedAt: true } });
  return u && !u.blockedAt ? u.id : null;
}

/** Хабар ба соҳиб ва ба даъваткунанда дар бораи корбари нав */
export async function announceNewUser(userId: string) {
  const { telegramEnabled, send } = await import('./telegram/transport.js');
  if (!telegramEnabled()) return;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, phone: true, referredById: true } });
  if (!u) return;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const owner = await ownerId();
  const total = await prisma.user.count();
  if (owner && owner !== userId) {
    const link = await prisma.telegramLink.findUnique({ where: { userId: owner } });
    if (link) await send(link.chatId, `👑 Корбари нав: <b>${esc(u.name)}</b>${u.phone ? ` (${esc(u.phone)})` : ''}\nҲамагӣ: <b>${total}</b> корбар`).catch(() => undefined);
  }
  if (u.referredById && u.referredById !== owner) {
    const link = await prisma.telegramLink.findUnique({ where: { userId: u.referredById } });
    const n = await prisma.user.count({ where: { referredById: u.referredById } });
    if (link) await send(link.chatId, `🎁 Дӯсти шумо <b>${esc(u.name)}</b> ба HISOB PRO ҳамроҳ шуд! Даъватҳо: <b>${n}</b>`).catch(() => undefined);
  } else if (u.referredById && u.referredById === owner) {
    // соҳиб аллакай хабари умумӣ гирифт
  }
}

export async function adminStats() {
  const now = Date.now();
  const [total, week, active, blocked, tx] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { gte: new Date(now - 7 * 86_400_000) } } }),
    prisma.session.groupBy({ by: ['userId'], where: { lastSeenAt: { gte: new Date(now - 7 * 86_400_000) } } }).then((r) => r.length),
    prisma.user.count({ where: { blockedAt: { not: null } } }),
    prisma.transaction.count(),
  ]);
  return { total, newWeek: week, active7d: active, blocked, transactions: tx };
}

export async function adminUsers(q: string | undefined, take = 100) {
  const where = q?.trim()
    ? { OR: [{ name: { contains: q.trim(), mode: 'insensitive' as const } }, { phone: { contains: q.trim() } }, { email: { contains: q.trim(), mode: 'insensitive' as const } }] }
    : {};
  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take,
    select: { id: true, name: true, phone: true, email: true, createdAt: true, blockedAt: true, referredById: true, _count: { select: { transactions: true } } },
  });
  const last = await prisma.session.groupBy({ by: ['userId'], where: { userId: { in: users.map((u) => u.id) } }, _max: { lastSeenAt: true } });
  const seen = new Map(last.map((l) => [l.userId, l._max.lastSeenAt]));
  const tg = await prisma.telegramLink.findMany({ where: { userId: { in: users.map((u) => u.id) } }, select: { userId: true } });
  const tgSet = new Set(tg.map((t) => t.userId));
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    phone: u.phone,
    email: u.email,
    createdAt: u.createdAt,
    blocked: !!u.blockedAt,
    transactions: u._count.transactions,
    lastSeenAt: seen.get(u.id) ?? null,
    telegram: tgSet.has(u.id),
    referred: !!u.referredById,
  }));
}
