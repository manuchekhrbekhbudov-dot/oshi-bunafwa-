/**
 * 💰 Аудити дурустии молиявӣ: 300 амалиёти тасодуфӣ (даромад, хароҷот, интиқол, асъори USD),
 * таҳрир ва нест кардан → баланс ва ҳисоботи давра бо ҳисоби мустақил (бо сентҳои бутун) муқоиса мешаванд.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';

const hasDb = !!process.env.TEST_DATABASE_URL;

// PRNG-и детерминистӣ — натиҷа ҳар бор якхела
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
const cents = (s: string) => {
  const neg = s.startsWith('-');
  const [i, f = ''] = s.replace('-', '').split('.');
  const v = BigInt(i) * 100n + BigInt((f + '00').slice(0, 2));
  return neg ? -v : v;
};
const fmt = (c: bigint) => {
  const neg = c < 0n;
  const a = neg ? -c : c;
  return `${neg ? '-' : ''}${a / 100n}.${String(a % 100n).padStart(2, '0')}`;
};

describe.skipIf(!hasDb)('💰 дурустии ҳисобҳо (integration)', () => {
  let app: Express;
  let prisma: (typeof import('../src/lib/prisma.js'))['prisma'];
  let A: ReturnType<typeof request.agent>;
  const R = rng(20261210);
  const RATE = 1095n; // 1 USD = 10.95 TJS (×100)
  const accs: Record<string, { id: string; cur: 'TJS' | 'USD'; init: bigint }> = {};
  type Op = { kind: 'tx'; id: string; type: 'INCOME' | 'EXPENSE'; acc: string; amt: bigint; day: string } | { kind: 'tr'; id: string; from: string; to: string; amt: bigint; amtTo: bigint; day: string };
  const ops: Op[] = [];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dushanbe' }).format(new Date());
  const shift = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const from = shift(today, -59);

  beforeAll(async () => {
    ({ prisma } = await import('../src/lib/prisma.js'));
    const { createApp } = await import('../src/app.js');
    await prisma.$executeRawUnsafe('TRUNCATE "User" CASCADE');
    app = createApp();
    A = request.agent(app);
    const u = (await A.post('/api/auth/register').send({ name: 'Ҳисобдор', email: 'fin@test.tj', password: 'parol1234' }).expect(201)).body.user;
    await prisma.exchangeRate.create({ data: { userId: u.id, currency: 'USD', rate: '10.95' } });
    // Ҳисобҳои пешфарзро бойгонӣ мекунем, то танҳо ҳисобҳои мо бошанд
    const def = (await A.get('/api/accounts')).body.accounts as { id: string }[];
    for (const a of def) await A.patch(`/api/accounts/${a.id}`).send({ archived: true }).expect(200);
    for (const [k, cur, init] of [['cash', 'TJS', '1500.50'], ['card', 'TJS', '0'], ['usd', 'USD', '200']] as const) {
      const r = (await A.post('/api/accounts').send({ name: k, type: k === 'cash' ? 'CASH' : 'CARD', currency: cur, initialBalance: init }).expect(201)).body.account;
      accs[k] = { id: r.id, cur, init: cents(init) };
    }
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it('300 амалиёт + таҳрир + нест → баланс ва ҳисобот дақиқ', async () => {
    const keys = Object.keys(accs);
    const pick = <T,>(a: T[]) => a[Math.floor(R() * a.length)];
    const amount = (cur: string) => (cur === 'USD' ? BigInt(1 + Math.floor(R() * 300)) * 100n : BigInt(1 + Math.floor(R() * 500000))); // USD — доллари бутун
    for (let i = 0; i < 300; i++) {
      const day = shift(from, Math.floor(R() * 60));
      const time = `${String(8 + Math.floor(R() * 12)).padStart(2, '0')}:${String(Math.floor(R() * 60)).padStart(2, '0')}`;
      if (R() < 0.15) {
        const f = pick(keys);
        const t = pick(keys.filter((k) => k !== f));
        const amt = amount(accs[f].cur);
        const amtTo = accs[f].cur === accs[t].cur ? amt : accs[f].cur === 'USD' ? (amt * RATE) / 100n : BigInt(Math.max(100, Number(amt / RATE) * 100));
        const r = await A.post('/api/transfers').send({ fromAccountId: accs[f].id, toAccountId: accs[t].id, amount: fmt(amt), ...(accs[f].cur !== accs[t].cur ? { amountTo: fmt(amtTo) } : {}), occurredAt: `${day}T${time}` });
        expect(r.status, JSON.stringify(r.body)).toBe(201);
        ops.push({ kind: 'tr', id: r.body.transfer.id, from: f, to: t, amt, amtTo: accs[f].cur === accs[t].cur ? amt : amtTo, day });
      } else {
        const acc = pick(keys);
        const type = R() < 0.35 ? 'INCOME' : 'EXPENSE';
        const amt = amount(accs[acc].cur);
        const r = await A.post('/api/transactions').send({ type, amount: fmt(amt), accountId: accs[acc].id, occurredAt: `${day}T${time}` });
        expect(r.status, JSON.stringify(r.body)).toBe(201);
        ops.push({ kind: 'tx', id: r.body.transaction.id, type, acc, amt, day });
      }
    }
    // Таҳрири 30 амалиёт (маблағ ва ҳисоб) ва нест кардани 30
    const txs = ops.filter((o): o is Extract<Op, { kind: 'tx' }> => o.kind === 'tx');
    for (const o of txs.slice(0, 30)) {
      const acc = pick(keys);
      const amt = amount(accs[acc].cur);
      const r = await A.patch(`/api/transactions/${o.id}`).send({ amount: fmt(amt), accountId: accs[acc].id });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      o.acc = acc;
      o.amt = amt;
    }
    for (const o of txs.slice(30, 60)) {
      await A.delete(`/api/transactions/${o.id}`).expect(200);
      ops.splice(ops.indexOf(o), 1);
    }
    const trs = ops.filter((o): o is Extract<Op, { kind: 'tr' }> => o.kind === 'tr');
    for (const o of trs.slice(0, 5)) {
      await A.delete(`/api/transfers/${o.id}`).expect(200);
      ops.splice(ops.indexOf(o), 1);
    }

    // Ҳисоби мустақил
    const bal: Record<string, bigint> = Object.fromEntries(keys.map((k) => [k, accs[k].init]));
    let inc = 0n;
    let exp = 0n;
    for (const o of ops) {
      if (o.kind === 'tx') {
        bal[o.acc] += o.type === 'INCOME' ? o.amt : -o.amt;
        const base = accs[o.acc].cur === 'USD' ? (o.amt * RATE) / 100n : o.amt;
        if (o.type === 'INCOME') inc += base;
        else exp += base;
      } else {
        bal[o.from] -= o.amt;
        bal[o.to] += o.amtTo;
      }
    }
    const api = (await A.get('/api/accounts').expect(200)).body;
    for (const k of keys) expect(api.accounts.find((a: { id: string }) => a.id === accs[k].id).balance, `balance ${k}`).toBe(fmt(bal[k]));
    const total = bal.cash + bal.card + (bal.usd * RATE) / 100n;
    expect(api.total.total, 'total').toBe(fmt(total));

    const rep = (await A.get(`/api/reports/period?from=${from}&to=${today}`).expect(200)).body;
    expect(rep.summary.income, 'income').toBe(fmt(inc));
    expect(rep.summary.expense, 'expense').toBe(fmt(exp));
    expect(rep.summary.net, 'net').toBe(fmt(inc - exp));
    // Ҷамъи силсилаи рӯзона = ҷамъбаст
    const sIncome = (rep.series as { income: string }[]).reduce((s, p) => s + cents(p.income), 0n);
    expect(fmt(sIncome), 'series sum').toBe(fmt(inc));
    // Ҷамъи категорияҳо = хароҷот
    const sCat = (rep.expenseByCategory as { amount: string }[]).reduce((s, c) => s + cents(c.amount), 0n);
    expect(fmt(sCat), 'categories sum').toBe(fmt(exp));
  });

  it('қарз: пардохтҳо, боқимонда, аз ҳад зиёд рад мешавад', async () => {
    const d = (await A.post('/api/debts').send({ direction: 'LENT', counterparty: 'Карим', amount: '100.10', currency: 'TJS', issuedAt: `${today}T09:00` }).expect(201)).body.debt;
    await A.post(`/api/debts/${d.id}/payments`).send({ amount: '40.05', paidAt: `${today}T10:00` }).expect(201);
    let cur = (await A.get(`/api/debts/${d.id}`).expect(200)).body.debt;
    expect(cur).toMatchObject({ paid: '40.05', remaining: '60.05' });
    const over = await A.post(`/api/debts/${d.id}/payments`).send({ amount: '60.06', paidAt: `${today}T11:00` });
    expect(over.status).toBe(400);
    await A.post(`/api/debts/${d.id}/payments`).send({ amount: '60.05', paidAt: `${today}T11:00` }).expect(201);
    cur = (await A.get(`/api/debts/${d.id}`).expect(200)).body.debt;
    expect(cur).toMatchObject({ remaining: '0.00', status: 'PAID' });
  });

  it('маблағи сифр, манфӣ ва аз ҳад калон рад мешавад', async () => {
    for (const amount of ['0', '-5', '0.001', '1e5', 'abc', '99999999999999999']) {
      const r = await A.post('/api/transactions').send({ type: 'EXPENSE', amount, accountId: accs.cash.id, occurredAt: `${today}T09:00` });
      expect(r.status, amount).toBe(400);
    }
  });

  it('интиқол ба худи ҳамон ҳисоб ва асъори гуногун бе amountTo рад мешавад', async () => {
    expect((await A.post('/api/transfers').send({ fromAccountId: accs.cash.id, toAccountId: accs.cash.id, amount: '10', occurredAt: `${today}T09:00` })).status).toBe(400);
    expect((await A.post('/api/transfers').send({ fromAccountId: accs.cash.id, toAccountId: accs.usd.id, amount: '10', occurredAt: `${today}T09:00` })).status).toBe(400);
  });

  it('📴 clientId: такрори офлайн ва ҳамзамон — танҳо як сабт', async () => {
    const before = (await A.get('/api/transactions?pageSize=100')).body.total;
    const body = { type: 'EXPENSE', amount: '12.34', accountId: accs.cash.id, occurredAt: `${today}T12:00`, clientId: 'offline-abc12345' };
    const [r1, r2] = await Promise.all([A.post('/api/transactions').send(body), A.post('/api/transactions').send(body)]);
    expect([r1.status, r2.status].sort()).toEqual([200, 201].sort());
    const r3 = await A.post('/api/transactions').send(body).expect(200);
    expect(r3.body.duplicate).toBe(true);
    expect((await A.get('/api/transactions?pageSize=100')).body.total).toBe(before + 1);
    await A.post('/api/transactions').send({ ...body, clientId: 'bad id!' }).expect(400);
  });
});
