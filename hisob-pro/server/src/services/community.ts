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
    // 🔒 бе номи корбари нав — танҳо шумора
    if (link) await send(link.chatId, `🎁 Як дӯсти шумо тавассути пайвандатон ба Ganj ҳамроҳ шуд! Даъватҳо: <b>${n}</b>`).catch(() => undefined);
  } else if (u.referredById && u.referredById === owner) {
    // соҳиб аллакай хабари умумӣ гирифт
  }
}

let statsCache: { v: Awaited<ReturnType<typeof adminStatsRaw>>; at: number } | null = null;
/** Омор — 60 сония кеш (бо миллион корбар шумориш вақт мегирад) */
export async function adminStats() {
  if (process.env.NODE_ENV !== 'test' && statsCache && Date.now() - statsCache.at < 60_000) return statsCache.v;
  const v = await adminStatsRaw();
  statsCache = { v, at: Date.now() };
  return v;
}
async function adminStatsRaw() {
  const now = Date.now();
  const [total, week, active, blocked, tx] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { deletedAt: null, createdAt: { gte: new Date(now - 7 * 86_400_000) } } }),
    prisma.session.groupBy({ by: ['userId'], where: { lastSeenAt: { gte: new Date(now - 7 * 86_400_000) } } }).then((r) => r.length),
    prisma.user.count({ where: { blockedAt: { not: null }, deletedAt: null } }),
    prisma.transaction.count(),
  ]);
  const deleted = await prisma.user.count({ where: { deletedAt: { not: null } } });
  return { total, newWeek: week, active7d: active, blocked, transactions: tx, deleted };
}

export async function adminUsers(q: string | undefined, take = 100) {
  const where = q?.trim()
    ? { deletedAt: null, OR: [{ name: { contains: q.trim(), mode: 'insensitive' as const } }, { phone: { contains: q.trim() } }, { email: { contains: q.trim(), mode: 'insensitive' as const } }] }
    : { deletedAt: null };
  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take,
    select: { id: true, name: true, avatar: true, phone: true, email: true, createdAt: true, blockedAt: true, referredById: true },
  });
  // Шумораи амалиётҳо танҳо барои ҳамин 100 нафар (_count-и Prisma тамоми ҷадвалро мешуморад — бо 10 млн сатр суст)
  const counts = await prisma.transaction.groupBy({ by: ['userId'], where: { userId: { in: users.map((u) => u.id) } }, _count: { _all: true } });
  const txCount = new Map(counts.map((c) => [c.userId, c._count._all]));
  const last = await prisma.session.groupBy({ by: ['userId'], where: { userId: { in: users.map((u) => u.id) } }, _max: { lastSeenAt: true } });
  const seen = new Map(last.map((l) => [l.userId, l._max.lastSeenAt]));
  const tg = await prisma.telegramLink.findMany({ where: { userId: { in: users.map((u) => u.id) } }, select: { userId: true, botBlockedAt: true } });
  const tgSet = new Set(tg.map((t) => t.userId));
  const tgBlocked = new Set(tg.filter((t) => t.botBlockedAt).map((t) => t.userId));
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    avatar: u.avatar,
    phone: u.phone,
    email: u.email,
    createdAt: u.createdAt,
    blocked: !!u.blockedAt,
    transactions: txCount.get(u.id) ?? 0,
    lastSeenAt: seen.get(u.id) ?? null,
    telegram: tgSet.has(u.id),
    botBlocked: tgBlocked.has(u.id),
    referred: !!u.referredById,
  }));
}

/** Маълумоти корбар барои админ — бе маблағҳо (танҳо фаъолият ва профил) */
export async function adminUserDetail(id: string) {
  const u = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true, name: true, avatar: true, phone: true, email: true, language: true, baseCurrency: true, createdAt: true, blockedAt: true, referredById: true, refCode: true, proUntil: true, trialUsedAt: true,
      telegram: { select: { username: true, linkedAt: true, botBlockedAt: true } },
    },
  });
  if (!u) return null;
  // Ҳар шумориш бо индекси userId — на тамоми ҷадвал
  const w = { where: { userId: id } };
  const [transactions, accounts, debts, habits, wishes, todos, kids] = await Promise.all([
    prisma.transaction.count(w), prisma.account.count(w), prisma.debt.count(w), prisma.habit.count(w), prisma.wishItem.count(w), prisma.todo.count(w),
    prisma.kid.count({ where: { ownerId: id } }),
  ]);
  const counts = { transactions, accounts, debts, habits, kids, wishes, todos };
  const since = new Date(Date.now() - 180 * 86_400_000);
  const [sessions, tx, referrer, invited, achievements] = await Promise.all([
    prisma.session.findMany({ where: { userId: id }, orderBy: { lastSeenAt: 'desc' }, take: 5, select: { userAgent: true, lastSeenAt: true, createdAt: true } }),
    prisma.transaction.findMany({ where: { userId: id, occurredAt: { gte: since } }, select: { occurredAt: true, note: true } }),
    u.referredById ? prisma.user.findUnique({ where: { id: u.referredById }, select: { name: true } }) : null,
    prisma.user.findMany({ where: { referredById: id }, select: { name: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.achievement.count({ where: { userId: id } }),
  ]);
  // Шумораи сабтҳо аз рӯи моҳ (6 моҳ) ва манбаъ (сайт / Telegram)
  const months = new Map<string, number>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - i);
    months.set(d.toISOString().slice(0, 7), 0);
  }
  let viaTelegram = 0;
  for (const t of tx) {
    const k = t.occurredAt.toISOString().slice(0, 7);
    if (months.has(k)) months.set(k, (months.get(k) ?? 0) + 1);
    if (t.note === 'Telegram') viaTelegram++;
  }
  const device = (ua: string | null) => {
    if (!ua) return '—';
    const os = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
    const br = /Telegram/i.test(ua) ? 'Telegram' : /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
    return [os, br].filter(Boolean).join(' · ') || '—';
  };
  return {
    id: u.id, name: u.name, avatar: u.avatar, phone: u.phone, email: u.email, language: u.language, baseCurrency: u.baseCurrency, createdAt: u.createdAt, blocked: !!u.blockedAt,
    telegram: u.telegram ? { username: u.telegram.username, linkedAt: u.telegram.linkedAt, blocked: !!u.telegram.botBlockedAt } : null,
    referrer: referrer?.name ?? null, invited, achievements,
    counts,
    proUntil: u.proUntil, trialUsedAt: u.trialUsedAt,
    activity: [...months.entries()].map(([month, count]) => ({ month, count })),
    viaTelegram, recent6m: tx.length,
    devices: sessions.map((s) => ({ device: device(s.userAgent), lastSeenAt: s.lastSeenAt, createdAt: s.createdAt })),
  };
}

/** 🗑 Ҳисобҳои нестшуда (барқароршаванда) */
export async function adminDeleted() {
  const { RESTORE_DAYS } = await import('./accountDelete.js');
  const list = await prisma.user.findMany({ where: { deletedAt: { not: null } }, orderBy: { deletedAt: 'desc' }, select: { id: true, name: true, avatar: true, phone: true, email: true, deletedAt: true, deleteReason: true, createdAt: true } });
  const counts = await prisma.transaction.groupBy({ by: ['userId'], where: { userId: { in: list.map((u) => u.id) } }, _count: { _all: true } });
  const txCount = new Map(counts.map((c) => [c.userId, c._count._all]));
  return list.map((u) => ({
    id: u.id, name: u.name, phone: u.phone, email: u.email, createdAt: u.createdAt, deletedAt: u.deletedAt, reason: u.deleteReason, transactions: txCount.get(u.id) ?? 0,
    daysLeft: Math.max(0, RESTORE_DAYS - Math.floor((Date.now() - u.deletedAt!.getTime()) / 86_400_000)),
  }));
}
