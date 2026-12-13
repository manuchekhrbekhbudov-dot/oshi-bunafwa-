/**
 * 🗑 Нест кардани ҳисоб — «нарм»: ҳисоб фавран пӯшида мешавад, маълумот 30 рӯз нигоҳ дошта мешавад
 * (соҳиби платформа метавонад барқарор кунад), баъд худкор абадан нест мешавад.
 */
import { prisma } from '../lib/prisma.js';
import { resetOwnerCache } from './registration.js';

export const RESTORE_DAYS = 30;

export async function softDeleteUser(userId: string, byAdmin = false) {
  resetOwnerCache();
  const link = await prisma.telegramLink.findUnique({ where: { userId } });
  await prisma.$transaction([
    prisma.session.deleteMany({ where: { userId } }),
    prisma.telegramLink.deleteMany({ where: { userId } }),
    prisma.familyMember.deleteMany({ where: { ownerId: userId } }),
    prisma.user.update({ where: { id: userId }, data: { deletedAt: new Date(), deletedChatId: link?.chatId ?? null, deletedByAdmin: byAdmin, deleteRequestAt: null } }),
  ]);
}

/** Барқарор: ҳисоб боз кушода мешавад; Telegram — агар чат озод бошад */
export async function restoreUser(userId: string) {
  resetOwnerCache();
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { deletedAt: true, deletedChatId: true } });
  if (!u?.deletedAt) return { restored: false as const };
  let telegram = false;
  if (u.deletedChatId && !(await prisma.telegramLink.findUnique({ where: { chatId: u.deletedChatId } }))) {
    await prisma.telegramLink.create({ data: { userId, chatId: u.deletedChatId, step: 'done' } });
    telegram = true;
  }
  await prisma.user.update({ where: { id: userId }, data: { deletedAt: null, deletedChatId: null, deletedByAdmin: false } });
  return { restored: true as const, telegram, chatId: telegram ? u.deletedChatId : null };
}

/** Ҳисобҳое, ки 30 рӯз пеш нест шуданд → абадан */
export async function purgeDeleted(now = new Date()) {
  resetOwnerCache();
  const r = await prisma.user.deleteMany({ where: { deletedAt: { lt: new Date(now.getTime() - RESTORE_DAYS * 86_400_000) } } });
  return { purged: r.count };
}

/** Агар телефон/email/Telegram ба ҳисоби нестшуда тааллуқ дошта бошад ва ҳамон кас аз нав сабти ном кунад — кӯҳнаашро тоза мекунем */
export async function freeIdentity(where: { phone?: string | null; email?: string | null; telegramUserId?: string | null }) {
  resetOwnerCache();
  const or = [where.phone ? { phone: where.phone } : null, where.email ? { email: where.email } : null, where.telegramUserId ? { telegramUserId: where.telegramUserId } : null].filter(Boolean) as object[];
  if (!or.length) return 0;
  const r = await prisma.user.deleteMany({ where: { deletedAt: { not: null }, OR: or } });
  return r.count;
}

/** Дархости нест кардан чанд вақт эътибор дорад (баъд тугмаи «Ҳа» кор намекунад) */
export const DELETE_CONFIRM_MINUTES = 30;

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

export function deleteConfirmMessage(lang: 'tg' | 'ru', reason: string | null) {
  const r = reason ? esc(reason) : null;
  const text =
    lang === 'ru'
      ? `🗑 <b>Вы хотите удалить аккаунт Ganj?</b>\n\n${r ? `Причина: <i>${r}</i>\n\n` : ''}Все данные будут закрыты. ${RESTORE_DAYS} дней их ещё можно восстановить, потом — навсегда.\n\nЕсли это были не вы — нажмите «Нет» и смените пароль.\n⏳ Кнопка действует ${DELETE_CONFIRM_MINUTES} минут.`
      : `🗑 <b>Шумо мехоҳед ҳисоби Ganj-ро нест кунед?</b>\n\n${r ? `Сабаб: <i>${r}</i>\n\n` : ''}Ҳамаи маълумот пӯшида мешавад. ${RESTORE_DAYS} рӯз барқароршаванда аст, баъд — абадан.\n\nАгар ин шумо набошед — «Не»-ро пахш кунед ва паролро иваз кунед.\n⏳ Тугма ${DELETE_CONFIRM_MINUTES} дақиқа кор мекунад.`;
  return {
    text,
    reply_markup: {
      inline_keyboard: [
        [
          { text: lang === 'ru' ? '✅ Да, удалить' : '✅ Ҳа, нест кун', callback_data: 'del:yes' },
          { text: lang === 'ru' ? '❌ Нет' : '❌ Не', callback_data: 'del:no' },
        ],
      ],
    },
  };
}

/** Ҷавоб ба тугмаҳои «Ҳа / Не» дар бот */
export async function answerDeleteRequest(userId: string, yes: boolean, now = new Date()) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { deleteRequestAt: true, deletedAt: true } });
  if (!u || u.deletedAt) return 'none' as const;
  if (!u.deleteRequestAt) return 'none' as const;
  const fresh = now.getTime() - u.deleteRequestAt.getTime() <= DELETE_CONFIRM_MINUTES * 60_000;
  if (!yes || !fresh) {
    await prisma.user.update({ where: { id: userId }, data: { deleteRequestAt: null, ...(yes ? {} : { deleteReason: null }) } });
    return yes ? ('expired' as const) : ('cancelled' as const);
  }
  await prisma.user.update({ where: { id: userId }, data: { deleteRequestAt: null } });
  await softDeleteUser(userId);
  return 'deleted' as const;
}

/** Худи корбар бо пароли дуруст дар 30 рӯз ҳисобашро барқарор мекунад */
export function daysLeft(deletedAt: Date, now = new Date()) {
  return Math.max(0, RESTORE_DAYS - Math.floor((now.getTime() - deletedAt.getTime()) / 86_400_000));
}
