/**
 * 🤖 Чат бо AI дар бораи пул: «Ин моҳ пулам ба куҷо рафт?», «Чӣ тавр 500 сомонӣ ҷамъ кунам?»
 * AI маълумоти воқеии корбарро (хулосаи моҳҳо, категорияҳо, амалиётҳои охир, мақсадҳо, қарзҳо) мебинад.
 * Калид: ANTHROPIC_API_KEY.
 */
import Anthropic from '@anthropic-ai/sdk';
import { formatInTimeZone } from 'date-fns-tz';
import { prisma } from '../lib/prisma.js';
import { shiftDay, startOfDayTz, endOfDayExclusiveTz, todayKey, TZ } from '../lib/dates.js';
import { getUserContext } from './context.js';
import { accountBalances, loadLedgerRows } from './ledger.js';
import { categoryBreakdown, summarize, totalBalance } from './calc.js';
import { spendPlan } from './spendPlan.js';

export interface ChatMsg { role: 'user' | 'assistant'; content: string }
type Chatter = (system: string, messages: ChatMsg[]) => Promise<string>;
let chatter: Chatter | null = null;
/** Барои тестҳо */
export function setMoneyChatter(c: Chatter | null) {
  chatter = c;
}
export const moneyChatEnabled = () => !!process.env.ANTHROPIC_API_KEY || !!chatter;
const MODEL = process.env.CHAT_MODEL || 'claude-opus-5-5';

const monthStart = (day: string) => `${day.slice(0, 7)}-01`;

/** Хулосаи маълумоти корбар барои AI (матни кӯтоҳ) */
export async function financeContext(userId: string, now = new Date()) {
  const today = todayKey(now);
  const ctx = await getUserContext(userId);
  const view = { base: ctx.base, rates: ctx.rates };
  const m0 = monthStart(today);
  const m1 = monthStart(shiftDay(m0, -1));
  const m2 = monthStart(shiftDay(m1, -1));
  const [rows, bal, last, goals, debts, plan, user] = await Promise.all([
    loadLedgerRows(userId, startOfDayTz(m2), endOfDayExclusiveTz(today)),
    accountBalances(userId),
    prisma.transaction.findMany({
      where: { userId, type: { in: ['INCOME', 'EXPENSE'] } },
      orderBy: { occurredAt: 'desc' },
      take: 40,
      select: { type: true, amount: true, currency: true, occurredAt: true, note: true, category: { select: { name: true } } },
    }),
    prisma.goal.findMany({ where: { userId, achievedAt: null }, select: { title: true, target: true, currency: true, deadline: true } }),
    prisma.debt.findMany({ where: { userId }, select: { direction: true, counterparty: true, amount: true, currency: true, dueDate: true }, take: 20 }),
    spendPlan(userId, now).catch(() => null),
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
  ]);
  const inRange = (a: string, b: string) => rows.filter((r) => {
    const d = formatInTimeZone(r.occurredAt, TZ, 'yyyy-MM-dd');
    return d >= a && d <= b;
  });
  const months = [
    { label: m2.slice(0, 7), rows: inRange(m2, shiftDay(m1, -1)) },
    { label: m1.slice(0, 7), rows: inRange(m1, shiftDay(m0, -1)) },
    { label: `${m0.slice(0, 7)} (то ${today})`, rows: inRange(m0, today) },
  ];
  const lines: string[] = [`Сана: ${today}. Корбар: ${user?.name ?? ''}. Асъори асосӣ: ${ctx.base}.`];
  const active = bal.accounts.filter((a) => !a.archived);
  lines.push(`Баланси ҳамаи ҳисобҳо: ${totalBalance(active, bal.balances, ctx.base, ctx.rates).total} ${ctx.base}`);
  for (const m of months) {
    const s = summarize(m.rows, view);
    const cats = categoryBreakdown(m.rows, 'EXPENSE', view).slice(0, 10).map((c) => `${c.name} ${c.amount} (${c.share}%)`).join('; ');
    lines.push(`\nМоҳ ${m.label}: даромад ${s.income}, хароҷот ${s.expense}, натиҷа ${s.net}.`, `  Хароҷот аз рӯи категория: ${cats || '—'}`);
  }
  if (plan?.enabled) {
    lines.push(
      `\nНақша то маош: маош ${plan.nextPayday} (${plan.daysLeft} рӯз), озод ${plan.available}, имрӯз мумкин ${plan.daily}, сарф шуд ${plan.spentToday}.`,
      `Пешгӯӣ: миёнаи рӯзона ${plan.forecast.avgDaily}; ${plan.forecast.runoutDay ? `пул ~${plan.forecast.runoutDay} тамом мешавад, рӯзе ${plan.forecast.cutPerDay} камтар лозим` : 'то маош мерасад'}.`,
    );
  }
  if (goals.length) lines.push(`\nМақсадҳо: ${goals.map((g) => `${g.title} ${g.target} ${g.currency}${g.deadline ? ` то ${formatInTimeZone(g.deadline, TZ, 'yyyy-MM-dd')}` : ''}`).join('; ')}`);
  if (debts.length) lines.push(`Қарзҳо: ${debts.map((d) => `${d.direction === 'LENT' ? 'ба' : 'аз'} ${d.counterparty} ${d.amount} ${d.currency}`).join('; ')}`);
  lines.push('\nАмалиётҳои охир:');
  for (const t of last)
    lines.push(`${formatInTimeZone(t.occurredAt, TZ, 'yyyy-MM-dd HH:mm')} ${t.type === 'INCOME' ? '+' : '-'}${t.amount} ${t.currency} ${t.category?.name ?? ''}${t.note && t.note !== 'Telegram' ? ` (${t.note.slice(0, 60)})` : ''}`);
  return lines.join('\n');
}

const SYSTEM = (lang: 'tg' | 'ru', data: string) =>
  'You are the personal finance coach inside HISOB PRO, an expense-tracking app used in Tajikistan. ' +
  'You see the user\'s real data below. Answer the question using concrete numbers from the data (amounts, categories, dates). ' +
  'Be short and practical: at most ~8 short lines or bullets, give specific actions (e.g. "taxi 620 → 400: walk to work twice a week"). ' +
  'If the data does not contain the answer, say so. Never invent transactions. Do not give investment or legal advice beyond general tips. ' +
  'Plain text only (no markdown tables, no # headings); you may use simple "•" bullets and emojis. ' +
  (lang === 'ru' ? 'Answer in simple Russian.' : 'Answer in simple Tajik (Cyrillic script).') +
  `\n\n<user_finance_data>\n${data}\n</user_finance_data>`;

let client: Anthropic | null = null;

export async function askMoney(userId: string, messages: ChatMsg[], lang: 'tg' | 'ru'): Promise<string> {
  const data = await financeContext(userId);
  const system = SYSTEM(lang, data);
  const msgs = messages.slice(-10).map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (chatter) return chatter(system, msgs);
  client ??= new Anthropic();
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 2000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system,
    messages: msgs,
  });
  if (response.stop_reason === 'refusal') throw new Error('chat: refused');
  const text = response.content.filter((b) => b.type === 'text').map((b) => (b.type === 'text' ? b.text : '')).join('\n').trim();
  if (!text) throw new Error('chat: empty');
  return text;
}
