/**
 * 🏁 Мусобиқаи оила: дар ҳафта кӣ чанд сабт кард ва чанд сарф кард.
 * 🏆 Сарфакори ҳафта — камтарин хароҷот (бо ақаллан 1 сабт); ✍️ Фаъолтарин — бештарин сабт.
 */
import { prisma } from '../lib/prisma.js';
import { convert, Decimal, money, type CurrencyCode } from '../lib/money.js';
import { endOfDayExclusiveTz, shiftDay, startOfDayTz, todayKey } from '../lib/dates.js';
import { getUserContext } from './context.js';

const mondayOf = (day: string) => {
  const wd = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = якшанбе
  return shiftDay(day, -((wd + 6) % 7));
};

export interface BoardRow { id: string | null; name: string; spent: string; count: number; isOwner: boolean }

/** which: 'this' — ҳафтаи ҷорӣ; 'last' — ҳафтаи гузашта (барои ҷамъбасти душанбе) */
export async function familyBoard(ownerId: string, which: 'this' | 'last' = 'this', now = new Date()) {
  const today = todayKey(now);
  const mon = which === 'this' ? mondayOf(today) : shiftDay(mondayOf(today), -7);
  const end = which === 'this' ? today : shiftDay(mon, 6);
  const [owner, members, txs, ctx] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: { name: true } }),
    prisma.familyMember.findMany({ where: { ownerId, chatId: { not: null } }, orderBy: { createdAt: 'asc' } }),
    prisma.transaction.findMany({
      where: { userId: ownerId, type: 'EXPENSE', occurredAt: { gte: startOfDayTz(mon), lt: endOfDayExclusiveTz(end) }, NOT: { note: 'Auto' } },
      select: { amount: true, currency: true, familyMemberId: true },
    }),
    getUserContext(ownerId),
  ]);
  const rows = new Map<string, { id: string | null; name: string; spent: Decimal; count: number; isOwner: boolean }>();
  rows.set('owner', { id: null, name: owner.name, spent: new Decimal(0), count: 0, isOwner: true });
  for (const m of members) rows.set(m.id, { id: m.id, name: m.name, spent: new Decimal(0), count: 0, isOwner: false });
  for (const t of txs) {
    const r = rows.get(t.familyMemberId ?? 'owner') ?? rows.get('owner')!;
    const v = convert(t.amount, t.currency as CurrencyCode, ctx.base, ctx.rates);
    if (v) r.spent = r.spent.plus(v);
    r.count++;
  }
  const list: BoardRow[] = [...rows.values()].map((r) => ({ ...r, spent: money(r.spent) }));
  const active = list.filter((r) => r.count > 0);
  const saver = active.length >= 2 ? [...active].sort((a, b) => Number(a.spent) - Number(b.spent))[0] : null;
  const writer = active.length >= 2 ? [...active].sort((a, b) => b.count - a.count)[0] : null;
  return { from: mon, to: end, base: ctx.base, rows: list.sort((a, b) => b.count - a.count), saver: saver?.name ?? null, writer: writer?.name ?? null, members: members.length };
}
