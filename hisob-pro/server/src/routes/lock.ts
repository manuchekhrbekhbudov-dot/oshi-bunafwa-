/**
 * 🔒 Қулфи барнома: PIN (4 рақам) ва Face ID / Touch ID (WebAuthn).
 * Қулф дар браузер нишон дода мешавад; сервер PIN ва калидҳоро нигоҳ медорад ва месанҷад.
 */
import { Router, type Request } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, parse, uid } from '../lib/http.js';
import { HttpError } from '../lib/errors.js';
import { config } from '../config.js';
import { clearSessionCookie, hashPassword, needsRehash, verifyPassword } from '../services/auth.js';

const router = Router();
export const MAX_PIN_FAILS = 5;
const pinSchema = z.string().regex(/^\d{4}$/, 'PIN бояд 4 рақам бошад');

const limiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: config.env === 'test' ? 10_000 : 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Дархостҳо зиёд. Каме дертар кӯшиш кунед' } },
});
router.use((req, res, next) => (req.method === 'GET' ? next() : limiter(req, res, next)));

/** Сессияи нав (баъд аз воридшавӣ бо парол) — PIN-ро бе PIN-и кӯҳна иваз кардан мумкин */
async function freshSession(req: Request) {
  const s = await prisma.session.findUnique({ where: { id: req.sessionId! } });
  return !!s && Date.now() - s.createdAt.getTime() < 10 * 60_000;
}

/** Суроға ва RP ID барои WebAuthn — аз Origin-и дархост (csrfGuard онро аллакай санҷидааст) */
function rp(req: Request) {
  const origin = req.get('origin') || config.appUrl;
  return { origin, rpID: new URL(origin).hostname };
}

/** Challenge-ҳо дар хотира (5 дақиқа) */
const challenges = new Map<string, { value: string; exp: number }>();
const putChallenge = (key: string, value: string) => {
  challenges.set(key, { value, exp: Date.now() + 5 * 60_000 });
  if (challenges.size > 5000) for (const [k, v] of challenges) if (v.exp < Date.now()) challenges.delete(k);
};
const takeChallenge = (key: string) => {
  const c = challenges.get(key);
  challenges.delete(key);
  if (!c || c.exp < Date.now()) throw new HttpError(400, 'CHALLENGE_EXPIRED', 'Вақт гузашт, аз нав кӯшиш кунед');
  return c.value;
};

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const u = await prisma.user.findUniqueOrThrow({ where: { id: uid(req) }, select: { pinHash: true, _count: { select: { passkeys: true } } } });
    res.json({ hasPin: !!u.pinHash, passkeys: u._count.passkeys });
  }),
);

/** Гузоштан ё иваз кардани PIN */
router.put(
  '/pin',
  asyncHandler(async (req, res) => {
    const b = parse(z.object({ pin: pinSchema, currentPin: z.string().optional() }), req.body);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: uid(req) }, select: { pinHash: true } });
    if (u.pinHash && !(await freshSession(req))) {
      if (!b.currentPin || !(await verifyPassword(b.currentPin, u.pinHash))) throw new HttpError(403, 'BAD_PIN', 'PIN-и ҳозира нодуруст аст');
    }
    await prisma.user.update({ where: { id: uid(req) }, data: { pinHash: await hashPassword(b.pin), pinFails: 0 } });
    res.json({ hasPin: true });
  }),
);

/** Хомӯш кардани қулф (PIN ва Face ID) */
router.post(
  '/remove',
  asyncHandler(async (req, res) => {
    const b = parse(z.object({ pin: z.string().optional() }), req.body ?? {});
    const u = await prisma.user.findUniqueOrThrow({ where: { id: uid(req) }, select: { pinHash: true } });
    if (u.pinHash && !(await freshSession(req)) && !(b.pin && (await verifyPassword(b.pin, u.pinHash)))) {
      throw new HttpError(403, 'BAD_PIN', 'PIN нодуруст аст');
    }
    await prisma.$transaction([
      prisma.user.update({ where: { id: uid(req) }, data: { pinHash: null, pinFails: 0 } }),
      prisma.passkey.deleteMany({ where: { userId: uid(req) } }),
    ]);
    res.json({ hasPin: false, passkeys: 0 });
  }),
);

/** Кушодан бо PIN. 5 хатогӣ → ҳамаи сессияҳо пӯшида мешаванд (бояд бо парол ворид шавад) */
router.post(
  '/verify',
  asyncHandler(async (req, res) => {
    const b = parse(z.object({ pin: z.string().max(10) }), req.body);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: uid(req) }, select: { pinHash: true, pinFails: true } });
    if (!u.pinHash) return res.json({ ok: true });
    if (await verifyPassword(b.pin, u.pinHash)) {
      if (u.pinFails || needsRehash(u.pinHash))
        await prisma.user.update({ where: { id: uid(req) }, data: { pinFails: 0, ...(needsRehash(u.pinHash) ? { pinHash: await hashPassword(b.pin) } : {}) } });
      return res.json({ ok: true });
    }
    const fails = u.pinFails + 1;
    if (fails >= MAX_PIN_FAILS) {
      await prisma.$transaction([
        prisma.user.update({ where: { id: uid(req) }, data: { pinFails: 0 } }),
        prisma.session.deleteMany({ where: { userId: uid(req) } }),
      ]);
      clearSessionCookie(res);
      throw new HttpError(401, 'PIN_LOCKED', 'PIN 5 бор нодуруст. Барои бехатарӣ бо парол ворид шавед');
    }
    await prisma.user.update({ where: { id: uid(req) }, data: { pinFails: fails } });
    res.status(400).json({ error: { code: 'BAD_PIN', message: `PIN нодуруст · боз ${MAX_PIN_FAILS - fails} кӯшиш`, attemptsLeft: MAX_PIN_FAILS - fails } });
  }),
);

/* ---------------------------- Face ID / Touch ID ---------------------------- */

router.post(
  '/passkey/register-options',
  asyncHandler(async (req, res) => {
    const userId = uid(req);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { pinHash: true, name: true, email: true, phone: true, passkeys: true } });
    if (!u.pinHash) throw new HttpError(400, 'NO_PIN', 'Аввал PIN гузоред');
    const { rpID } = rp(req);
    const options = await generateRegistrationOptions({
      rpName: 'HISOB PRO',
      rpID,
      userName: u.email ?? u.phone ?? u.name,
      userDisplayName: u.name,
      userID: new TextEncoder().encode(userId),
      attestationType: 'none',
      excludeCredentials: u.passkeys.map((p) => ({ id: p.credentialId })),
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
    });
    putChallenge(`reg:${req.sessionId}`, options.challenge);
    res.json(options);
  }),
);

router.post(
  '/passkey/register',
  asyncHandler(async (req, res) => {
    const expectedChallenge = takeChallenge(`reg:${req.sessionId}`);
    const { origin, rpID } = rp(req);
    let v;
    try {
      v = await verifyRegistrationResponse({ response: req.body, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
    } catch {
      throw new HttpError(400, 'PASSKEY_FAILED', 'Face ID сабт нашуд');
    }
    if (!v.verified || !v.registrationInfo) throw new HttpError(400, 'PASSKEY_FAILED', 'Face ID сабт нашуд');
    const c = v.registrationInfo.credential;
    await prisma.passkey.upsert({
      where: { credentialId: c.id },
      create: { userId: uid(req), credentialId: c.id, publicKey: Buffer.from(c.publicKey), counter: c.counter, transports: c.transports?.join(',') ?? null },
      update: { publicKey: Buffer.from(c.publicKey), counter: c.counter },
    });
    res.json({ ok: true, passkeys: await prisma.passkey.count({ where: { userId: uid(req) } }) });
  }),
);

router.post(
  '/passkey/auth-options',
  asyncHandler(async (req, res) => {
    const keys = await prisma.passkey.findMany({ where: { userId: uid(req) } });
    if (!keys.length) throw new HttpError(400, 'NO_PASSKEY', 'Face ID сабт нашудааст');
    const options = await generateAuthenticationOptions({
      rpID: rp(req).rpID,
      userVerification: 'required',
      allowCredentials: keys.map((k) => ({ id: k.credentialId, transports: (k.transports?.split(',') ?? undefined) as never })),
    });
    putChallenge(`auth:${req.sessionId}`, options.challenge);
    res.json(options);
  }),
);

router.post(
  '/passkey/auth',
  asyncHandler(async (req, res) => {
    const expectedChallenge = takeChallenge(`auth:${req.sessionId}`);
    const body = parse(z.object({ id: z.string().min(1) }).passthrough(), req.body);
    const key = await prisma.passkey.findFirst({ where: { userId: uid(req), credentialId: body.id } });
    if (!key) throw new HttpError(400, 'PASSKEY_FAILED', 'Face ID шинохта нашуд');
    const { origin, rpID } = rp(req);
    let v;
    try {
      v = await verifyAuthenticationResponse({
        response: req.body,
        expectedChallenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
        credential: { id: key.credentialId, publicKey: new Uint8Array(key.publicKey), counter: key.counter, transports: (key.transports?.split(',') ?? undefined) as never },
      });
    } catch {
      throw new HttpError(400, 'PASSKEY_FAILED', 'Face ID шинохта нашуд');
    }
    if (!v.verified) throw new HttpError(400, 'PASSKEY_FAILED', 'Face ID шинохта нашуд');
    await prisma.$transaction([
      prisma.passkey.update({ where: { id: key.id }, data: { counter: v.authenticationInfo.newCounter } }),
      prisma.user.update({ where: { id: uid(req) }, data: { pinFails: 0 } }),
    ]);
    res.json({ ok: true });
  }),
);

export default router;
