/**
 * 👶 Пули ҷайбии кӯдакон: баланс, ҳадаф, пули ҳафтаинаи худкор.
 * Пули ҳафтаина ба баланси кӯдак илова мешавад ва барои волидайн ҳамчун хароҷот сабт мешавад.
 */
import { prisma } from '../lib/prisma.js';
import { Decimal, money } from '../lib/money.js';
import { localClock } from './routines.js';

export async function kidsList(ownerId: string) {
  const kids = await prisma.kid.findMany({ where: { ownerId }, orderBy: { createdAt: 'asc' }, include: { txs: { orderBy: { createdAt: 'desc' } } } });
  return kids.map((k) => {
    const balance = k.txs.reduce((s, t) => s.plus(t.amount), new Decimal(0));
    const goal = k.goalAmount ? new Decimal(k.goalAmount) : null;
    return {
      id: k.id,
      name: k.name,
      icon: k.icon,
      currency: k.currency,
      allowance: k.allowance ? money(k.allowance) : null,
      allowanceDay: k.allowanceDay,
      goalTitle: k.goalTitle,
      goalAmount: goal ? money(goal) : null,
      goalPct: goal && goal.gt(0) ? Math.max(0, Math.min(100, Math.round(balance.div(goal).times(100).toNumber()))) : null,
      goalReachedAt: k.goalReachedAt,
      balance: money(balance),
      recent: k.txs.slice(0, 8).map((t) => ({ id: t.id, amount: money(t.amount), note: t.note, createdAt: t.createdAt })),
    };
  });
}

/** Амалиёт + санҷиши ҳадаф. Бармегардонад: { kid, goalJustReached } */
export async function kidTx(ownerId: string, kidId: string, amount: Decimal.Value, note: string | null) {
  const kid = await prisma.kid.findFirst({ where: { id: kidId, ownerId } });
  if (!kid) return null;
  await prisma.kidTx.create({ data: { kidId, amount: new Decimal(amount).toDecimalPlaces(2), note: note?.slice(0, 80) || null } });
  const k = (await kidsList(ownerId)).find((x) => x.id === kidId)!;
  let goalJustReached = false;
  if (!kid.goalReachedAt && k.goalAmount && new Decimal(k.balance).gte(k.goalAmount)) {
    goalJustReached = (await prisma.kid.updateMany({ where: { id: kidId, goalReachedAt: null }, data: { goalReachedAt: new Date() } })).count > 0;
  }
  return { kid: k, goalJustReached };
}

/** Рӯзи пули ҳафтаина ва баъд аз 09:00, як бор */
export function allowanceDue(k: { allowance: Decimal.Value | null; allowanceDay: number; lastAllowanceKey: string | null }, now: Date) {
  if (!k.allowance || new Decimal(k.allowance).lte(0)) return null;
  const c = localClock(now);
  if (Number(c.weekday) !== k.allowanceDay || c.minutes < 9 * 60) return null;
  return k.lastAllowanceKey === c.day ? null : c.day;
}

/** «Алӣ -20 шоколад» / «Алӣ +30» → { name, amount, note } */
export function parseKidCommand(text: string): { name: string; amount: string; note: string } | null {
  const m = text.trim().match(/^(.+?)\s+([+-−]?\s?\d+(?:[.,]\d{1,2})?)\s*(.*)$/u);
  if (!m) return null;
  const raw = m[2].replace(/\s/g, '').replace('−', '-').replace(',', '.');
  const n = Number(raw);
  if (!Number.isFinite(n) || n === 0 || Math.abs(n) > 1e7) return null;
  // бе аломат → сарф (минус)
  const amount = raw.startsWith('+') ? Math.abs(n) : -Math.abs(n);
  return { name: m[1].trim(), amount: amount.toFixed(2), note: m[3].trim() };
}
