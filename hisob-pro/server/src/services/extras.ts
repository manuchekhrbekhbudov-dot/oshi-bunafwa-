/**
 * 🎁 Орзуҳо · 💍 Тӯйҳо · 🧾 Коммуналӣ · 🚗 Мошин · ✅ Корҳо — мантиқи умумӣ.
 */
import { prisma } from '../lib/prisma.js';
import { convert, Decimal, money, type CurrencyCode } from '../lib/money.js';
import { endOfDayExclusiveTz, shiftDay, startOfDayTz, todayKey } from '../lib/dates.js';
import { getUserContext } from './context.js';
import { loadLedgerRows } from './ledger.js';
import { summarize } from './calc.js';

/** Хароҷот дар ҳисоби пешфарз (нақд дар асъори лозима) бо категорияи мувофиқ */
export async function createExpense(userId: string, amount: Decimal.Value, currency: CurrencyCode, purpose: string, catRe: RegExp, note = 'Auto') {
  const account =
    (await prisma.account.findFirst({ where: { userId, archived: false, currency, type: 'CASH' }, orderBy: { createdAt: 'asc' } })) ??
    (await prisma.account.findFirst({ where: { userId, archived: false, currency }, orderBy: { createdAt: 'asc' } }));
  if (!account) return null;
  const cats = await prisma.category.findMany({ where: { userId, kind: 'EXPENSE' }, orderBy: { createdAt: 'asc' } });
  const cat = cats.find((c) => catRe.test(c.name));
  return prisma.transaction.create({
    data: {
      userId, accountId: account.id, type: 'EXPENSE', amount: new Decimal(amount).toDecimalPlaces(2), currency, categoryId: cat?.id ?? null,
      occurredAt: new Date(), paymentMethod: account.type === 'CASH' ? 'CASH' : account.type === 'BANK' ? 'BANK' : 'CARD', purpose: purpose.slice(0, 200), note,
    },
  });
}

/* ------------------------------ 🎁 Орзуҳо ------------------------------ */

/** Миёнаи пасандози моҳона (3 моҳи пурраи охир) дар асъори асосӣ */
export async function avgMonthlySaving(userId: string, now = new Date()) {
  const today = todayKey(now);
  const thisMonth = `${today.slice(0, 7)}-01`;
  let from = thisMonth;
  for (let i = 0; i < 3; i++) from = `${shiftDay(from, -1).slice(0, 7)}-01`;
  const to = shiftDay(thisMonth, -1);
  const ctx = await getUserContext(userId);
  const rows = await loadLedgerRows(userId, startOfDayTz(from), endOfDayExclusiveTz(to));
  const s = summarize(rows, { base: ctx.base, rates: ctx.rates });
  return { base: ctx.base, rates: ctx.rates, monthly: new Decimal(s.net).div(3).toDecimalPlaces(2) };
}

export async function wishList(userId: string) {
  const [items, sv] = await Promise.all([
    prisma.wishItem.findMany({ where: { userId }, orderBy: [{ boughtAt: 'asc' }, { priority: 'asc' }, { createdAt: 'asc' }] }),
    avgMonthlySaving(userId),
  ]);
  let cumulative = new Decimal(0);
  return {
    base: sv.base,
    monthlySaving: money(sv.monthly),
    items: items.map((w) => {
      const inBase = convert(w.price, w.currency as CurrencyCode, sv.base, sv.rates);
      let months: number | null = null;
      if (!w.boughtAt && inBase && sv.monthly.gt(0)) {
        cumulative = cumulative.plus(inBase);
        months = Math.max(1, Math.ceil(cumulative.div(sv.monthly).toNumber()));
      }
      return { id: w.id, title: w.title, price: money(w.price), currency: w.currency, url: w.url, priority: w.priority, boughtAt: w.boughtAt, months };
    }),
  };
}

/* ------------------------------ 💍 Тӯйҳо ------------------------------ */

export async function giftBook(userId: string) {
  const ctx = await getUserContext(userId);
  const entries = await prisma.giftEntry.findMany({ where: { userId }, orderBy: [{ day: 'desc' }, { createdAt: 'desc' }] });
  const people = new Map<string, { person: string; received: Decimal; given: Decimal; last: string }>();
  for (const e of entries) {
    const key = e.person.trim().toLowerCase();
    const p = people.get(key) ?? { person: e.person.trim(), received: new Decimal(0), given: new Decimal(0), last: e.day };
    const v = convert(e.amount, e.currency as CurrencyCode, ctx.base, ctx.rates) ?? new Decimal(0);
    if (e.direction === 'RECEIVED') p.received = p.received.plus(v);
    else p.given = p.given.plus(v);
    if (e.day > p.last) p.last = e.day;
    // номи бо ҳарфи калон беҳтар менамояд («Карим», на «карим»)
    const nm = e.person.trim();
    if (nm[0] && nm[0] !== nm[0].toLowerCase() && p.person[0] === p.person[0]?.toLowerCase()) p.person = nm;
    people.set(key, p);
  }
  return {
    base: ctx.base,
    entries: entries.map((e) => ({ id: e.id, direction: e.direction, person: e.person, event: e.event, amount: money(e.amount), currency: e.currency, day: e.day, note: e.note })),
    people: [...people.values()]
      .map((p) => ({ person: p.person, received: money(p.received), given: money(p.given), owe: money(Decimal.max(0, p.received.minus(p.given))), last: p.last }))
      .sort((a, b) => Number(b.owe) - Number(a.owe) || b.last.localeCompare(a.last)),
  };
}

/** Барои ёдраскунии тӯй/зодрӯз: «аз ӯ 500 гирифта будед» */
export async function giftHint(userId: string, person: string) {
  const key = person.trim().toLowerCase();
  const list = await prisma.giftEntry.findMany({ where: { userId } });
  const mine = list.filter((e) => e.person.trim().toLowerCase() === key);
  if (!mine.length) return null;
  const sum = (d: string) => mine.filter((e) => e.direction === d).reduce((s, e) => s.plus(e.amount), new Decimal(0));
  return { received: money(sum('RECEIVED')), given: money(sum('GIVEN')), currency: mine[0].currency };
}

/* ------------------------------ 🧾 Коммуналӣ ------------------------------ */

export async function utilities(userId: string) {
  const meters = await prisma.utilityMeter.findMany({ where: { userId }, orderBy: { createdAt: 'asc' }, include: { readings: { orderBy: { day: 'desc' }, take: 13 } } });
  return meters.map((m) => {
    const r = m.readings;
    const periods = r.slice(0, -1).map((x, i) => {
      const used = new Decimal(x.value).minus(r[i + 1].value);
      return { from: r[i + 1].day, to: x.day, used: used.toFixed(2), cost: money(used.times(m.tariff)) };
    });
    const cur = periods[0] ?? null;
    const prev = periods[1] ?? null;
    const changePct = cur && prev && Number(prev.used) > 0 ? Math.round(((Number(cur.used) - Number(prev.used)) / Number(prev.used)) * 100) : null;
    return {
      id: m.id, kind: m.kind, name: m.name, unit: m.unit, tariff: new Decimal(m.tariff).toFixed(4), currency: m.currency,
      last: r[0] ? { day: r[0].day, value: new Decimal(r[0].value).toFixed(2) } : null,
      current: cur, previous: prev, changePct, periods: periods.slice(0, 12),
    };
  });
}

export async function addReading(userId: string, meterId: string, value: number, day = todayKey()) {
  const m = await prisma.utilityMeter.findFirst({ where: { id: meterId, userId }, include: { readings: { orderBy: { day: 'desc' }, take: 1, where: { day: { lt: day } } } } });
  if (!m) return { error: 'NOT_FOUND' as const };
  const prev = m.readings[0];
  if (prev && new Decimal(value).lt(prev.value)) return { error: 'LESS_THAN_PREV' as const, prev: new Decimal(prev.value).toFixed(2) };
  await prisma.utilityReading.upsert({ where: { meterId_day: { meterId, day } }, create: { meterId, day, value }, update: { value } });
  const list = await utilities(userId);
  return { meter: list.find((x) => x.id === meterId)! };
}

/* ------------------------------ 🚗 Мошин ------------------------------ */

export async function vehicles(userId: string, today = todayKey()) {
  const vs = await prisma.vehicle.findMany({ where: { userId }, orderBy: { createdAt: 'asc' }, include: { logs: { orderBy: [{ day: 'desc' }, { createdAt: 'desc' }] } } });
  return vs.map((v) => {
    const odos = v.logs.map((l) => l.odometer).filter((x): x is number => typeof x === 'number');
    const km = odos.length >= 2 ? Math.max(...odos) - Math.min(...odos) : 0;
    const total = v.logs.reduce((s, l) => s.plus(l.amount), new Decimal(0));
    const fuel = v.logs.filter((l) => l.kind === 'fuel');
    const liters = fuel.reduce((s, l) => s.plus(l.liters ?? 0), new Decimal(0));
    const lastOil = v.logs.find((l) => l.kind === 'oil' && l.odometer != null);
    const oilLeft = lastOil ? lastOil.odometer! + v.oilEveryKm - v.odometer : null;
    const daysTo = (d: string | null) => (d ? Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : null);
    return {
      id: v.id, name: v.name, odometer: v.odometer, oilEveryKm: v.oilEveryKm, insuranceUntil: v.insuranceUntil, inspectionUntil: v.inspectionUntil,
      total: money(total), km, perKm: km > 0 ? money(total.div(km)) : null,
      fuelPer100: km > 0 && liters.gt(0) ? liters.div(km).times(100).toFixed(1) : null,
      oilLeftKm: oilLeft, insuranceDays: daysTo(v.insuranceUntil), inspectionDays: daysTo(v.inspectionUntil),
      logs: v.logs.slice(0, 20).map((l) => ({ id: l.id, kind: l.kind, amount: money(l.amount), currency: l.currency, liters: l.liters ? new Decimal(l.liters).toFixed(2) : null, odometer: l.odometer, day: l.day, note: l.note })),
    };
  });
}

/** Огоҳиҳои мошин барои бот (рӯйхати сатрҳо) */
export function carWarnings(v: Awaited<ReturnType<typeof vehicles>>[number], lang: 'tg' | 'ru') {
  const ru = lang === 'ru';
  const w: string[] = [];
  if (v.oilLeftKm !== null && v.oilLeftKm <= 500) w.push(v.oilLeftKm <= 0 ? (ru ? `🛢 Пора менять масло (просрочено на ${-v.oilLeftKm} км)` : `🛢 Вақти иваз кардани равған (${-v.oilLeftKm} км гузашт)`) : ru ? `🛢 Замена масла через ${v.oilLeftKm} км` : `🛢 Иваз кардани равған баъд аз ${v.oilLeftKm} км`);
  for (const [d, n] of [[v.insuranceDays, ru ? 'Страховка' : 'Суғурта'], [v.inspectionDays, ru ? 'Техосмотр' : 'Техосмотр']] as const) {
    if (d !== null && d <= 7) w.push(d < 0 ? `📄 ${n}: ${ru ? 'просрочено' : 'мӯҳлат гузашт'} (${-d} ${ru ? 'дн.' : 'рӯз'})` : `📄 ${n}: ${ru ? 'через' : 'баъд аз'} ${d} ${ru ? 'дн.' : 'рӯз'}`);
  }
  return w;
}

/* ------------------------------ ✅ Корҳо ------------------------------ */

/** «нон харидан 18:00» / «пагоҳ 9:30 духтур» → { title, dueAt } (вақти Душанбе) */
export function parseTodo(text: string, now = new Date()): { title: string; dueAt: Date | null } {
  let t = text.trim();
  let day = todayKey(now);
  if (/(^|\s)(пагоҳ|пагох|завтра)(\s|$)/i.test(t)) {
    day = shiftDay(day, 1);
    t = t.replace(/(^|\s)(пагоҳ|пагох|завтра)(\s|$)/i, ' ');
  }
  const m = t.match(/(^|\s)([01]?\d|2[0-3])[:.]([0-5]\d)(\s|$)/);
  let dueAt: Date | null = null;
  if (m) {
    dueAt = new Date(`${day}T${m[2].padStart(2, '0')}:${m[3]}:00+05:00`);
    t = t.replace(m[0], ' ');
  }
  return { title: t.replace(/\s+/g, ' ').trim().slice(0, 200), dueAt };
}
