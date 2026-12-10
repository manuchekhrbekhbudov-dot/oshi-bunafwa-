/**
 * 🗑 Нест кардани ҳисоб — «нарм»: ҳисоб фавран пӯшида мешавад, маълумот 30 рӯз нигоҳ дошта мешавад
 * (соҳиби платформа метавонад барқарор кунад), баъд худкор абадан нест мешавад.
 */
import { prisma } from '../lib/prisma.js';

export const RESTORE_DAYS = 30;

export async function softDeleteUser(userId: string) {
  const link = await prisma.telegramLink.findUnique({ where: { userId } });
  await prisma.$transaction([
    prisma.session.deleteMany({ where: { userId } }),
    prisma.telegramLink.deleteMany({ where: { userId } }),
    prisma.familyMember.deleteMany({ where: { ownerId: userId } }),
    prisma.user.update({ where: { id: userId }, data: { deletedAt: new Date(), deletedChatId: link?.chatId ?? null } }),
  ]);
}

/** Барқарор: ҳисоб боз кушода мешавад; Telegram — агар чат озод бошад */
export async function restoreUser(userId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { deletedAt: true, deletedChatId: true } });
  if (!u?.deletedAt) return { restored: false as const };
  let telegram = false;
  if (u.deletedChatId && !(await prisma.telegramLink.findUnique({ where: { chatId: u.deletedChatId } }))) {
    await prisma.telegramLink.create({ data: { userId, chatId: u.deletedChatId, step: 'done' } });
    telegram = true;
  }
  await prisma.user.update({ where: { id: userId }, data: { deletedAt: null, deletedChatId: null } });
  return { restored: true as const, telegram, chatId: telegram ? u.deletedChatId : null };
}

/** Ҳисобҳое, ки 30 рӯз пеш нест шуданд → абадан */
export async function purgeDeleted(now = new Date()) {
  const r = await prisma.user.deleteMany({ where: { deletedAt: { lt: new Date(now.getTime() - RESTORE_DAYS * 86_400_000) } } });
  return { purged: r.count };
}

/** Агар телефон/email/Telegram ба ҳисоби нестшуда тааллуқ дошта бошад ва ҳамон кас аз нав сабти ном кунад — кӯҳнаашро тоза мекунем */
export async function freeIdentity(where: { phone?: string | null; email?: string | null; telegramUserId?: string | null }) {
  const or = [where.phone ? { phone: where.phone } : null, where.email ? { email: where.email } : null, where.telegramUserId ? { telegramUserId: where.telegramUserId } : null].filter(Boolean) as object[];
  if (!or.length) return 0;
  const r = await prisma.user.deleteMany({ where: { deletedAt: { not: null }, OR: or } });
  return r.count;
}
