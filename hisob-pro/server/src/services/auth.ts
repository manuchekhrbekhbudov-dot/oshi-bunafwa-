import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { config } from '../config.js';

/**
 * Паролҳо ва PIN: scrypt-и дохилии Node (дар thread-pool, сервер баста намешавад).
 * bcryptjs (JavaScript-и соф) дар CPU-и заифи Render ~3 сония тамоми серверро манъ мекард.
 * Формат: s1$N$r$p$salt$hash. Ҳашҳои кӯҳнаи bcrypt ($2…) ҳанӯз қабул мешаванд ва ҳангоми воридшавӣ иваз мешаванд.
 */
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 };

function scrypt(pw: string, salt: Buffer, o: typeof SCRYPT): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    crypto.scrypt(pw.normalize('NFKC'), salt, o.keylen, { N: o.N, r: o.r, p: o.p, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? reject(e) : resolve(k))),
  );
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, SCRYPT);
  return `s1$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(pw: string, hash: string): Promise<boolean> {
  if (hash.startsWith('s1$')) {
    const [, n, r, p, salt, key] = hash.split('$');
    const expected = Buffer.from(key, 'base64url');
    const got = await scrypt(pw, Buffer.from(salt, 'base64url'), { N: Number(n), r: Number(r), p: Number(p), keylen: expected.length });
    return got.length === expected.length && crypto.timingSafeEqual(got, expected);
  }
  return bcrypt.compare(pw, hash);
}

/** Ҳаши кӯҳна (bcrypt) ё параметрҳои дигар → баъд аз воридшавии бомуваффақият аз нав ҳаш мекунем */
export const needsRehash = (hash: string) => !hash.startsWith(`s1$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$`);

export function randomToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/** Дар база танҳо hash-и токен нигоҳ дошта мешавад — агар база дуздида шавад, сессияҳо истифода намешаванд */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createSession(userId: string, meta: { userAgent?: string; ip?: string }) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + config.sessionTtlDays * 86400_000);
  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt,
      userAgent: meta.userAgent?.slice(0, 300),
      ip: meta.ip?.slice(0, 64),
    },
  });
  return { token, expiresAt };
}

export function setSessionCookie(res: Response, token: string, expiresAt: Date, crossSite = false) {
  res.cookie(config.sessionCookie, token, {
    httpOnly: true,
    secure: config.isProd,
    // Mini App дар Telegram Desktop/Web (iframe): SameSite=None (танҳо бо https)
    sameSite: crossSite && config.isProd ? 'none' : 'lax',
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(config.sessionCookie, { path: '/', httpOnly: true, sameSite: 'lax', secure: config.isProd });
}

export const passwordPolicy = (pw: string) => pw.length >= 8 && /[A-Za-zА-Яа-яЁёӢӣҚқҒғҲҳҶҷӮӯ]/.test(pw) && /\d/.test(pw);
