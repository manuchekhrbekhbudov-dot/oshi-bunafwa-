/**
 * 🧹 Тоза кардани ҳамаи корбарон (платформа аз сифр).
 * Танҳо вақте ки дар Render калиди WIPE_ALL_USERS = "DELETE-ALL-YYYY-MM-DD" гузошта шавад.
 * Барои ҳар арзиш танҳо ЯК БОР иҷро мешавад (парчам дар SystemFlag) — агар калид фаромӯш шавад ҳам, такрор намешавад.
 */
import { prisma } from '../lib/prisma.js';

export const WIPE_RE = /^DELETE-ALL-\d{4}-\d{2}-\d{2}$/;

export async function wipeAllUsersOnce(value: string | undefined): Promise<{ done: boolean; users?: number; reason?: string }> {
  const v = value?.trim();
  if (!v) return { done: false, reason: 'not-set' };
  if (!WIPE_RE.test(v)) return { done: false, reason: 'bad-format' };
  const key = `wipe:${v}`;
  if (await prisma.systemFlag.findUnique({ where: { key } })) return { done: false, reason: 'already-done' };
  const users = await prisma.user.count();
  await prisma.$transaction([
    // CASCADE: ҳамаи ҷадвалҳое, ки ба User вобастаанд (ҳисобҳо, амалиётҳо, суратҳо, сессияҳо, Telegram…)
    prisma.$executeRawUnsafe('TRUNCATE "User" CASCADE'),
    prisma.systemFlag.create({ data: { key } }),
  ]);
  return { done: true, users };
}
