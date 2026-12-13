/**
 * Сабти ном тавассути рақами Telegram.
 *
 * 1. Сайт: ном + парол → PendingRegistration (15 дақиқа) → линки t.me/BOT?start=reg_CODE
 * 2. Бот: /start reg_CODE → тугмаи «📱 Фиристодани рақам» (request_contact)
 * 3. Бот: контакт → санҷиш: contact.user_id === from.id (рақами худи корбар, на каси дигар)
 *    → як ҳисоб барои як рақам ва як Telegram → User + TelegramLink
 * 4. Сайт ҳолатро месанҷад (pollToken) → сессия → корбар ворид мешавад.
 */
import crypto from 'node:crypto';
import { Prisma, type Language } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { registrationMode } from '../config.js';
import { telegramEnabled } from './telegram/transport.js';
import { hashToken, randomToken } from './auth.js';
import { createUserDefaults } from './defaults.js';

export const PENDING_TTL_MIN = 15;

/** "+992 90 123-45-67", "992901234567", "901234567" → "+992901234567" */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 9) d = `992${d}`; // рақами маҳаллии Тоҷикистон
  if (d.length < 10 || d.length > 15) return null;
  return `+${d}`;
}

export async function getSetting(key: string): Promise<string | null> {
  const s = await prisma.appSetting.findUnique({ where: { key } });
  return s?.value ?? null;
}

export function setSetting(key: string, value: string) {
  return prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

/** Соҳиби платформа — аввалин корбар */
let ownerCache: { id: string; at: number } | null = null;
const OWNER_TTL = process.env.NODE_ENV === 'test' ? 0 : 30_000;
/** Кеши соҳибро тоза мекунад (баъди нест/барқарор кардани ҳисоб) */
export function resetOwnerCache() {
  ownerCache = null;
}
export async function ownerId(): Promise<string | null> {
  if (ownerCache && Date.now() - ownerCache.at < OWNER_TTL) return ownerCache.id;
  // индекси User(createdAt) — бо миллион корбар ҳам фаврӣ
  const u = await prisma.user.findFirst({ where: { deletedAt: null }, orderBy: { createdAt: 'asc' }, select: { id: true } });
  ownerCache = u ? { id: u.id, at: Date.now() } : null;
  return u?.id ?? null;
}

export type OwnerRegistration = 'telegram' | 'closed';

export interface RegistrationPolicy {
  /** Сабти ном бо email (бе Telegram) */
  email: boolean;
  /** Сабти ном тавассути рақами Telegram */
  telegram: boolean;
}

/**
 * REGISTRATION=open   — ҳама (бо email ё Telegram)
 * REGISTRATION=closed — ҳеҷ кас
 * REGISTRATION=first-user (пешфарз) — корбари аввал (соҳиб) бо email;
 *   баъд танҳо тавассути рақами Telegram, агар соҳиб онро пӯшида накарда бошад.
 */
export async function registrationPolicy(): Promise<RegistrationPolicy> {
  const mode = registrationMode();
  if (mode === 'closed') return { email: false, telegram: false };
  if (mode === 'open') return { email: true, telegram: telegramEnabled() };
  // Корбари аввал (соҳиб): Telegram (асосӣ) ё email (захира, агар бот кор накунад)
  if (!(await prisma.user.findFirst({ where: { deletedAt: null }, select: { id: true } }))) return { email: true, telegram: telegramEnabled() };
  const setting = ((await getSetting('registration')) ?? 'telegram') as OwnerRegistration;
  return { email: false, telegram: setting === 'telegram' && telegramEnabled() };
}

export async function createPendingRegistration(data: {
  name: string;
  email: string | null;
  passwordHash: string;
  language: Language;
  referredById?: string | null;
  mode?: 'register' | 'quick';
  device?: string | null;
}) {
  const code = crypto.randomBytes(18).toString('base64url'); // 24 аломат — барои /start
  const pollToken = randomToken();
  await prisma.pendingRegistration.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await prisma.pendingRegistration.create({
    data: {
      ...data,
      codeHash: hashToken(code),
      pollTokenHash: hashToken(pollToken),
      expiresAt: new Date(Date.now() + PENDING_TTL_MIN * 60_000),
    },
  });
  return { code, pollToken };
}

const activePending = { completedUserId: null, error: null } as const;

/** /start reg_CODE: чатро ба сабти номи интизорӣ мепайвандад */
export async function attachPendingToChat(code: string, chatId: string, telegramUserId: string) {
  const p = await prisma.pendingRegistration.findUnique({ where: { codeHash: hashToken(code) } });
  if (!p || p.expiresAt < new Date() || p.completedUserId || p.error) return { status: 'expired' as const };
  const already =
    (await prisma.user.findFirst({ where: { telegramUserId, deletedAt: null }, select: { id: true } })) ||
    (await prisma.telegramLink.findUnique({ where: { chatId }, select: { id: true } }));
  if (already) {
    await prisma.pendingRegistration.update({ where: { id: p.id }, data: { error: 'TELEGRAM_TAKEN' } });
    return { status: 'telegram_taken' as const, language: p.language };
  }
  await prisma.pendingRegistration.update({ where: { id: p.id }, data: { chatId } });
  return { status: 'ok' as const, language: p.language };
}

export type ContactResult =
  | { status: 'no_pending' }
  | { status: 'not_own_contact'; language: Language }
  | { status: 'bad_phone' | 'phone_taken' | 'telegram_taken' | 'email_taken' | 'closed'; language: Language }
  | { status: 'done'; userId: string; name: string; language: Language };

/** Контакти фиристодашуда → ҳисоби нав (агар ҳама санҷишҳо гузаранд) */
export async function completeRegistrationFromContact(
  chatId: string,
  fromId: string,
  contact: { phone_number: string; user_id?: number; first_name?: string; last_name?: string },
  username: string | null,
): Promise<ContactResult> {
  const p = await prisma.pendingRegistration.findFirst({
    where: { chatId, ...activePending, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });
  if (!p) return { status: 'no_pending' };
  const language = p.language;
  // Танҳо рақами худи корбар (тугмаи request_contact), на карточкаи каси дигар
  if (contact.user_id === undefined || String(contact.user_id) !== fromId) return { status: 'not_own_contact', language };
  const phone = normalizePhone(contact.phone_number);
  const fail = async (error: 'bad_phone' | 'phone_taken' | 'telegram_taken' | 'email_taken' | 'closed') => {
    await prisma.pendingRegistration.update({ where: { id: p.id }, data: { error: error.toUpperCase() } });
    return { status: error, language } as const;
  };
  if (!phone) return fail('bad_phone');
  if (!(await registrationPolicy()).telegram) return fail('closed');
  // Ҳисоби нестшудаи ҳамин кас (телефон/Telegram/email) — тоза, то аз нав сабти ном кунад
  const { freeIdentity } = await import('./accountDelete.js');
  await freeIdentity({ phone, telegramUserId: fromId, email: p.email });
  if (await prisma.user.findUnique({ where: { phone }, select: { id: true } })) return fail('phone_taken');
  if (await prisma.user.findUnique({ where: { telegramUserId: fromId }, select: { id: true } })) return fail('telegram_taken');
  if (p.email && (await prisma.user.findUnique({ where: { email: p.email }, select: { id: true } }))) return fail('email_taken');

  try {
    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: { name: p.name || [contact.first_name, contact.last_name].filter(Boolean).join(' ').trim().slice(0, 80) || 'Корбар', email: p.email, passwordHash: p.passwordHash, language, phone, telegramUserId: fromId, referredById: p.referredById },
        select: { id: true, name: true },
      });
      await createUserDefaults(tx, u.id);
      await tx.telegramLink.deleteMany({ where: { OR: [{ chatId }, { userId: u.id }] } });
      await tx.telegramLink.create({ data: { userId: u.id, chatId, username, step: 'income_source' } });
      await tx.pendingRegistration.update({ where: { id: p.id }, data: { completedUserId: u.id } });
      return u;
    });
    return { status: 'done', userId: user.id, name: user.name, language };
  } catch (e) {
    // Ду дархости ҳамзамон бо як рақам — танҳо яке мегузарад
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return fail('phone_taken');
    throw e;
  }
}

export function findPendingByPollToken(pollToken: string) {
  return prisma.pendingRegistration.findUnique({ where: { pollTokenHash: hashToken(pollToken) } });
}


/* ------------------- 📱 «Як тугма»: сабти ном ё воридшавӣ бо Telegram ------------------- */

/** Корбари зиндаи ба ин Telegram тааллуқдошта (агар бошад) */
async function userOfTelegram(chatId: string, telegramUserId: string) {
  const link = await prisma.telegramLink.findUnique({ where: { chatId }, select: { user: { select: { id: true, name: true, language: true, blockedAt: true, deletedAt: true } } } });
  if (link && !link.user.deletedAt) return link.user;
  if (!telegramUserId) return null;
  return prisma.user.findFirst({ where: { telegramUserId, deletedAt: null }, select: { id: true, name: true, language: true, blockedAt: true, deletedAt: true } });
}

export type QuickStart =
  | { status: 'expired' }
  | { status: 'blocked'; language: Language }
  | { status: 'closed'; language: Language }
  | { status: 'confirm_login'; language: Language; name: string; device: string | null; pendingId: string }
  | { status: 'ask_contact'; language: Language };

/** /start go_CODE */
export async function startQuickAuth(code: string, chatId: string, telegramUserId: string): Promise<QuickStart> {
  const p = await prisma.pendingRegistration.findUnique({ where: { codeHash: hashToken(code) } });
  if (!p || p.mode !== 'quick' || p.expiresAt < new Date() || p.completedUserId || p.error) return { status: 'expired' };
  const user = await userOfTelegram(chatId, telegramUserId);
  if (user) {
    if (user.blockedAt) return { status: 'blocked', language: user.language };
    // «login:<chat>» — танҳо ҳамин чат тасдиқ карда метавонад; бо сабти ном омехта намешавад
    await prisma.pendingRegistration.update({ where: { id: p.id }, data: { chatId: `login:${chatId}` } });
    return { status: 'confirm_login', language: user.language, name: user.name, device: p.device, pendingId: p.id };
  }
  if (!(await registrationPolicy()).telegram) {
    await prisma.pendingRegistration.update({ where: { id: p.id }, data: { error: 'CLOSED' } });
    return { status: 'closed', language: p.language };
  }
  await prisma.pendingRegistration.updateMany({ where: { chatId, completedUserId: null, NOT: { id: p.id } }, data: { chatId: null } });
  await prisma.pendingRegistration.update({ where: { id: p.id }, data: { chatId } });
  return { status: 'ask_contact', language: p.language };
}

/** Тугмаҳои «✅ Ҳа, ин манам / ❌ Не» */
export async function confirmQuickLogin(pendingId: string, chatId: string, telegramUserId: string, yes: boolean) {
  const p = await prisma.pendingRegistration.findUnique({ where: { id: pendingId } });
  if (!p || p.mode !== 'quick' || p.expiresAt < new Date() || p.completedUserId || p.error || p.chatId !== `login:${chatId}`) return 'expired' as const;
  const user = await userOfTelegram(chatId, telegramUserId);
  if (!user || user.blockedAt) return 'expired' as const;
  if (!yes) {
    await prisma.pendingRegistration.update({ where: { id: p.id }, data: { error: 'CANCELLED' } });
    return 'cancelled' as const;
  }
  // Агар пайванд гум шуда бошад (масалан баъди /stop) — барқарор
  if (!(await prisma.telegramLink.findUnique({ where: { userId: user.id } })) && !(await prisma.telegramLink.findUnique({ where: { chatId } }))) {
    await prisma.telegramLink.create({ data: { userId: user.id, chatId, step: 'done' } });
  }
  await prisma.pendingRegistration.update({ where: { id: p.id }, data: { completedUserId: user.id } });
  return 'ok' as const;
}
