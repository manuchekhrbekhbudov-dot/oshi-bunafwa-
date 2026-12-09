/**
 * Telegram-бот: ҳисобкуниҳо ва матни паёмҳо (бе база ва бе шабака — пурра бо тест).
 */
import { dec, Decimal, money, type CurrencyCode, type DecimalLike } from '../../lib/money.js';
import type { CategoryChange, CategoryShare, Summary } from '../calc.js';
import { pctChange } from '../calc.js';
import type { AdviceTip, Grade } from '../budgets.js';

export type Lang = 'tg' | 'ru';
export type LimitBasis = 'manual' | 'payday' | 'income' | 'average';

/** Ҳиссаи даромад, ки барои хароҷот ҷудо мешавад (20% — пасандоз) */
export const SPEND_SHARE_OF_INCOME = new Decimal('0.8');
/** Агар даромад маълум набошад: меъёр = миёнаи 30 рӯз × 1.5 */
export const AVERAGE_MULTIPLIER = new Decimal('1.5');

export interface LimitInput {
  dailyLimit?: DecimalLike | null;
  monthlyIncome?: DecimalLike | null;
  /** Миёнаи хароҷоти рӯзона дар 30 рӯзи охир (бе имрӯз) */
  avgDaily30?: DecimalLike | null;
  daysInMonth: number;
}

/** Меъёри хароҷоти рӯзона: дастӣ → аз даромади моҳона → аз миёнаи 30 рӯз → нест */
export function effectiveDailyLimit(i: LimitInput): { value: string; basis: LimitBasis } | null {
  if (i.dailyLimit !== null && i.dailyLimit !== undefined && dec(i.dailyLimit).gt(0)) {
    return { value: money(i.dailyLimit), basis: 'manual' };
  }
  if (i.monthlyIncome !== null && i.monthlyIncome !== undefined && dec(i.monthlyIncome).gt(0)) {
    return { value: money(dec(i.monthlyIncome).times(SPEND_SHARE_OF_INCOME).div(i.daysInMonth)), basis: 'income' };
  }
  if (i.avgDaily30 !== null && i.avgDaily30 !== undefined && dec(i.avgDaily30).gt(0)) {
    return { value: money(dec(i.avgDaily30).times(AVERAGE_MULTIPLIER)), basis: 'average' };
  }
  return null;
}

export function isOverLimit(spentToday: DecimalLike, limit: { value: string } | null): boolean {
  return !!limit && dec(spentToday).gt(dec(limit.value));
}

/** Фоизи (a / b × 100), бутун */
export function percentOf(a: DecimalLike, b: DecimalLike): number {
  const d = dec(b);
  if (d.isZero()) return 0;
  return dec(a).div(d).times(100).toDecimalPlaces(0).toNumber();
}

/** Маблағи матнӣ аз Telegram: "500", "1 250,50" → "1250.50"; нодуруст → null */
export function parseUserAmount(text: string): string | null {
  const s = text.trim().replace(/\s+/g, '').replace(',', '.').replace(/(смн|сомонӣ|сомони|tjs)$/i, '');
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(s)) return null;
  const d = new Decimal(s);
  return d.gt(0) ? d.toFixed(2) : null;
}

/* ------------------------------ Формат ------------------------------ */

const SYMBOL: Record<CurrencyCode, string> = { TJS: 'смн', USD: '$', RUB: '₽' };

export function fmt(v: DecimalLike, cur: CurrencyCode = 'TJS', sign = false): string {
  const d = dec(v);
  const neg = d.lt(0);
  const [i, f] = d.abs().toFixed(2).split('.');
  const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const s = `${neg ? '−' : sign && d.gt(0) ? '+' : ''}${g}.${f}`;
  return cur === 'USD' ? s.replace(/^([−+]?)/, '$1$') : `${s} ${SYMBOL[cur]}`;
}

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const MONTHS: Record<Lang, string[]> = {
  tg: ['январ', 'феврал', 'март', 'апрел', 'май', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
};
export function dayLabel(day: string, lang: Lang) {
  const [y, m, d] = day.split('-').map(Number);
  return `${d} ${MONTHS[lang][m - 1]} ${y}`;
}

export const INCOME_SOURCES = ['SALARY', 'BUSINESS', 'TRADE', 'SERVICES', 'OTHER'] as const;
export type IncomeSource = (typeof INCOME_SOURCES)[number];

export const T = {
  tg: {
    src: { SALARY: 'Маош', BUSINESS: 'Тиҷорат', TRADE: 'Савдо', SERVICES: 'Хизматрасонӣ', OTHER: 'Дигар' } as Record<IncomeSource, string>,
    linked: (name: string) => `✅ Ҳисоби HISOB PRO-и <b>${esc(name)}</b> пайваст шуд!`,
    askSource: '💼 Даромади шумо асосан аз куҷо меояд?',
    askIncome: '💰 Даромади моҳонаи шумо тақрибан чанд аст (смн)?\nМасалан: <code>5000</code>\n\nАз ин меъёри хароҷоти рӯзонаро ҳисоб мекунам.',
    skip: 'Гузаштан ⏭',
    badAmount: 'Лутфан танҳо рақам нависед, масалан: <code>5000</code>',
    done: (limit: string | null) =>
      `🎉 Тайёр!\n\n` +
      (limit
        ? `📏 Меъёри хароҷоти рӯзонаи шумо: <b>${limit}</b>\n(80% даромад тақсим ба рӯзҳои моҳ — 20% пасандоз)\n\n`
        : `📏 Меъёри рӯзона баъд аз 1–2 ҳафтаи истифода аз хароҷоти миёнаи шумо худкор ҳисоб мешавад.\n\n`) +
      `Ман ба шумо:\n• ҳар бегоҳ соати <b>21:00</b> ҳисоботи рӯзро мефиристам;\n• агар хароҷот аз меъёр зиёд шавад, фавран огоҳ мекунам.\n\n` +
      HELP_TG,
    help: '',
    notLinked:
      '👋 Салом! Ман боти <b>HISOB PRO</b> ҳастам.\n\nБарои пайваст кардан: дар сайт <b>Танзимот → Telegram-бот → «Пайваст кардан»</b>-ро пахш кунед.',
    badCode: '❌ Линк нодуруст ё кӯҳна аст. Дар сайт <b>Танзимот → Telegram-бот</b> линки навро гиред.',
    unlinked: '🔌 Бот аз ҳисоби HISOB PRO ҷудо шуд.',
    limitSet: (v: string) => `✅ Меъёри рӯзона: <b>${v}</b>`,
    limitAuto: (v: string | null) => `✅ Меъёри рӯзона худкор: <b>${v ?? '— (ҳоло маълумот кам аст)'}</b>`,
    limitNow: (v: string | null, basis: LimitBasis | null) =>
      `📏 Меъёри ҳозира: <b>${v ?? 'муайян нашудааст'}</b>${basis ? ` (${{ manual: 'дастӣ', payday: 'то рӯзи маош', income: 'аз даромад', average: 'аз миёнаи 30 рӯз' }[basis]})` : ''}\n\nИваз: <code>/limit 500</code>\nХудкор: <code>/limit auto</code>`,
    dailyOn: '🔔 Ҳисоботи ҳаррӯза фаъол шуд (21:00).',
    dailyOff: '🔕 Ҳисоботи ҳаррӯза хомӯш шуд.',
    unknown: 'Ин фармонро намефаҳмам. /help',
    reportTitle: (d: string) => `📊 <b>Ҳисоботи рӯз — ${d}</b>`,
    monthTitle: (m: string) => `🗓 <b>Ҳамин моҳ — ${m}</b>`,
    income: 'Даромад',
    expense: 'Хароҷот',
    net: 'Натиҷа',
    ops: 'Амалиётҳо',
    where: 'Пул ба куҷо рафт:',
    nothing: 'Имрӯз ягон даромад ё хароҷот сабт нашудааст.',
    vsAvg: (avg: string, p: number) => `Нисбат ба миёнаи 30 рӯз (${avg}): ${p >= 0 ? '+' : ''}${p}%`,
    limitLine: (limit: string, p: number) => `Меъёри рӯз: ${limit} — ${p}% ${p > 100 ? '⚠️' : '✅'}`,
    monthLine: 'Ҳамин моҳ',
    tip: (cat: string, p: number) => `💡 Бештари пул ба <b>«${esc(cat)}»</b> меравад (${p}%).`,
    missing: (c: string) => `ℹ️ Қурб барои ${c} муайян нашудааст — ин маблағҳо ба ҷамъ дохил нестанд.`,
    alertTitle: '⚠️ <b>Имрӯз бисёр сарф кардед!</b>',
    alertBody: (spent: string, limit: string, over: number) =>
      `Хароҷоти имрӯз: <b>${spent}</b>\nМеъёри рӯз: ${limit} — <b>${over}%</b> зиёд.`,
    alertAvg: (avg: string) => `Миёнаи рӯзонаи шумо: ${avg}`,
    alertWhere: 'Пул ба куҷо меравад:',
    open: '📱 Кушодани HISOB PRO',
    resetBotCode: (code: string, mins: number, logins: string[]) =>
      `🔑 <b>Коди барқарорсозии парол:</b>\n\n<code>${code}</code>\n\n` +
      `Дар сайт: <b>Воридшавӣ → «Паролро фаромӯш кардед?» → «Ман код дорам»</b>.\n` +
      `Логини шумо: ${logins.map((l) => `<code>${esc(l)}</code>`).join(' ё ')}\n(${mins} дақиқа эътибор дорад)`,
    askPhone: '📱 Рақами телефон ба ҳисоби шумо сабт нашудааст. Тугмаи поёнро пахш кунед — баъд бо рақам ҳам ворид шуда метавонед.',
    phoneSaved: (phone: string) => `✅ Рақам сабт шуд: <b>${esc(phone)}</b>\nАкнун бо ин рақам ворид шуда, кодро гирифта метавонед.`,
    phoneTaken: '❌ Ин рақам ба ҳисоби дигар сабт шудааст.',
    phoneNotOwn: '❌ Танҳо рақами худатонро фиристед (тугмаи поён).',
    resetCode: (code: string, mins: number) =>
      `🔑 <b>Коди барқарорсозии парол:</b>\n\n<code>${code}</code>\n\nИн кодро дар сайт ворид кунед (${mins} дақиқа эътибор дорад).\nАгар шумо дархост накарда бошед, ин паёмро нодида гиред ва кодро ба касе надиҳед.`,
    regAskContact:
      '📱 <b>Тасдиқи рақам</b>\n\nБарои ба охир расондани сабти ном дар HISOB PRO тугмаи поёнро пахш кунед — Telegram рақами шуморо худаш мефиристад.',
    regContactButton: '📱 Фиристодани рақам',
    regNotOwn: 'Лутфан рақами <b>худатонро</b> бо тугмаи «📱 Фиристодани рақам» фиристед.',
    regPhoneTaken: '❌ Ин рақам аллакай дар HISOB PRO сабт шудааст. Дар сайт бо рақам ва парол ворид шавед.',
    regTelegramTaken: '❌ Ин ҳисоби Telegram аллакай ба HISOB PRO пайваст аст. Дар сайт ворид шавед.',
    regEmailTaken: '❌ Ин email аллакай сабт шудааст. Дар сайт бо email-и дигар сабти ном кунед.',
    regClosed: '❌ Сабти ном ҳоло пӯшида аст.',
    regBadPhone: '❌ Рақамро шинохта натавонистам. Аз нав кӯшиш кунед.',
    regExpired: '⏳ Линки сабти ном кӯҳна шудааст. Дар сайт аз нав «Сабти ном»-ро пахш кунед.',
    regDone: (name: string) =>
      `✅ <b>Сабти ном тамом шуд, ${esc(name)}!</b>\n\nБа сайт баргардед — шумо худкор ворид мешавед.\nВоридшавии минбаъда: <b>рақами телефон + парол</b>.`,
    reminderTitle: '🔔 <b>Ёдраскунии қарзҳо</b>',
    dueTomorrowLent: (n: string, a: string) => `📅 Пагоҳ <b>${esc(n)}</b> бояд <b>${a}</b> баргардонад.`,
    dueTomorrowBorrowed: (n: string, a: string) => `📅 Пагоҳ шумо бояд ба <b>${esc(n)}</b> <b>${a}</b> баргардонед.`,
    dueTodayLent: (n: string, a: string) => `⏰ Имрӯз муҳлати <b>${esc(n)}</b> аст: <b>${a}</b>.`,
    dueTodayBorrowed: (n: string, a: string) => `⏰ Имрӯз шумо бояд ба <b>${esc(n)}</b> <b>${a}</b> баргардонед.`,
    overdueLent: (n: string, a: string, d: number) => `⚠️ <b>${esc(n)}</b> ${d} рӯз дер кардааст: <b>${a}</b>.`,
    overdueBorrowed: (n: string, a: string, d: number) => `⚠️ Қарзи шумо ба <b>${esc(n)}</b> ${d} рӯз муҳлатгузашта аст: <b>${a}</b>.`,
    weeklyTitle: (from: string, to: string) => `📆 <b>Ҳисоботи ҳафта</b> — ${from} – ${to}`,
    monthlyTitle: (m: string) => `🗓 <b>Ҷамъбасти моҳ — ${m}</b>`,
    vsPrevWeek: 'Нисбат ба ҳафтаи гузашта',
    vsPrevMonth: 'Нисбат ба моҳи гузашта',
    vsSameDays: 'Нисбат ба ҳамин рӯзҳои моҳи гузашта',
    changesTitle: 'Тағйироти калон аз рӯи категория:',
    newCat: 'нав',
    insightUp: (cat: string, p: number | null, period: string) =>
      p === null ? `💡 Дар ${period} ба «${esc(cat)}» харҷи нав пайдо шуд.` : `💡 Дар ${period} ба «${esc(cat)}» ${p}% бештар сарф кардед.`,
    insightDown: (cat: string, p: number, period: string) => `👍 Дар ${period} ба «${esc(cat)}» ${Math.abs(p)}% камтар сарф кардед.`,
    periodWeek: 'ин ҳафта',
    periodMonth: 'ин моҳ',
    periodLastMonth: 'моҳи гузашта',
    backupCaption: (date: string, n: number) =>
      `💾 <b>Нусхаи эҳтиётӣ</b> — ${date}\nАмалиётҳо: ${n}. Ин файлро нигоҳ доред — бо он ҳамаи маълумотро барқарор кардан мумкин аст.`,
    menu: { today: '📊 Имрӯз', month: '🗓 Моҳ', balance: '💰 Баланс', debts: '🤝 Қарзҳо', photos: '📸 Суратҳо', help: '❓ Кӯмак', pul: '💵 Чанд сарф кунам?', budget: '📏 Буҷет', goal: '🎯 Мақсадҳо', advice: '💡 Маслиҳат', limit: '🚦 Меъёр', dori: '💊 Доруҳо', odat: '🔥 Одатҳо', ob: '💧 Об +1', list: '🛒 Рӯйхати харид', ruzho: '🎂 Рӯзҳои муҳим', medal: '🏆 Медалҳо', qadam: '🚶 Қадамҳо', routine: '📍 Ҷадвали рӯз', app: '📱 Сайт' },
    photoHint: '📸 Барои сабти харид бо сурат, дар зери сурат маблағ ва номро нависед, масалан: <code>50 нон</code>',
    photoSaved: '📸 Сурат нигоҳ дошта шуд — бегоҳ ҳамаи суратҳои харидҳои рӯз меоянд.',
    photosNone: '📸 Имрӯз сурати харид нест. Суратро бо навиштаи <code>50 нон</code> фиристед.',
    photosTitle: (n: number, day: string) => `📸 <b>Суратҳои харидҳо — ${day}</b> (${n})`,
    added: (type: 'INCOME' | 'EXPENSE', amount: string, cat: string, account: string, note: string) =>
      `${type === 'INCOME' ? '✅ Даромад' : '✅ Хароҷот'} сабт шуд: <b>${amount}</b>\n📂 ${esc(cat)} · 💳 ${esc(account)}${note ? `\n📝 ${esc(note)}` : ''}`,
    undo: '↩️ Бекор кардан',
    undone: '↩️ Бекор карда шуд.',
    routineLeave: (title: string, time: string, mins: number, cat: string | null) =>
      `⏰ ${mins > 0 ? `<b>${mins} дақиқа баъд</b> шумо` : '<b>Ҳозир</b> шумо'} аз «${esc(title)}» мебароед (${time}).\n\n` +
      `💸 Лутфан пардохти хароҷотро сабт кунед — танҳо маблағро нависед, масалан <code>10</code>` +
      (cat ? ` (ба «${esc(cat)}» сабт мешавад).` : '.'),
    routineNoneBtn: '🚫 Хароҷот набуд',
    routineNoneOk: '👍 Хуб, имрӯз хароҷот нест.',
    routinesTitle: '📍 <b>Ҷадвали рӯз</b> (ҷойҳое, ки пул сарф мекунед)',
    routinesEmpty:
      '📍 Ҳоло ягон ҷой илова нашудааст.\n\nПулро бештар дар куҷо сарф мекунед? Илова кунед:\n<code>/routine Иловагӣ 16:00-18:00</code>\n(ном, соати даромадан − соати баромадан)\n\nё дар сайт: <b>Танзимот → Ҷадвали рӯз</b>.',
    routinesHint: '\nИлова: <code>/routine Бозор 10:00-11:30</code>\nТағйир ва нест кардан: сайт → <b>Танзимот → Ҷадвали рӯз</b>.',
    routineAdded: (title: string, arrive: string | null, leave: string) =>
      `✅ «${esc(title)}» илова шуд: ҳар рӯз ${arrive ? `даромадан ${arrive}, ` : ''}баромадан ${leave}.\n⏰ 5 дақиқа пеш аз баромадан хабар медиҳам, ки пардохти хароҷотро сабт кунед.`,
    routineBad: '❌ Масалан нависед: <code>/routine Иловагӣ 16:00-18:00</code>',
    weekdays: ['Дш', 'Сш', 'Чш', 'Пш', 'Ҷм', 'Шн', 'Яш'],
    everyDay: 'ҳар рӯз',
    goalAchieved: (title: string, target: string) => `🎉 <b>Табрик!</b> Мақсади «${esc(title)}» иҷро шуд — ${target} ҷамъ шуд! 👏`,
    goalsTitle: '🎯 <b>Мақсадҳои пасандоз</b>',
    goalsEmpty: '🎯 Ҳоло мақсад нест.\n\nДар сайт: <b>Нақшаҳо → Мақсади нав</b> (масалан «Телефон — 3000 смн»).',
    goalLine: (title: string, saved: string, target: string, pct: number, perDay: string | null, perMonth?: string | null, plan?: { monthly: string; months: number; eta: string } | null) =>
      `• <b>${esc(title)}</b>: ${saved} / ${target} (${pct}%)` +
      (plan ? `\n   ҳар моҳ ${plan.monthly} → <b>${plan.months} моҳ</b>, то ${plan.eta}` : perMonth ? `\n   ҳар моҳ ≈ <b>${perMonth}</b> (ҳар рӯз ≈ ${perDay})` : perDay ? `\n   ҳар рӯз ≈ ${perDay} гузоред` : ''),
    goalsHint: '\nИлова ба пасандоз: <code>/goal 200</code> (ба мақсади аввал) ё <code>/goal 200 Телефон</code>',
    goalAdded: (title: string, amount: string, saved: string, target: string, pct: number) =>
      `✅ Ба «${esc(title)}» ${amount} гузошта шуд.\n🎯 Ҷамъ: <b>${saved}</b> / ${target} (${pct}%)`,
    goalNotFound: '❌ Мақсад ёфт нашуд. /goal — рӯйхат',
    recurringDue: (kind: 'INCOME' | 'EXPENSE', title: string, amount: string, account: string | null) =>
      kind === 'INCOME'
        ? `📅 Имрӯз рӯзи <b>«${esc(title)}»</b> — ${amount}.\nГирифтед? Тугмаро пахш кунед — даромад сабт мешавад${account ? ` (${esc(account)})` : ''}.`
        : `📅 Имрӯз пардохти доимӣ: <b>«${esc(title)}»</b> — ${amount}.\nПардохт кардед? Тугмаро пахш кунед — хароҷот сабт мешавад${account ? ` (${esc(account)})` : ''}.`,
    recurringPayBtn: (kind: 'INCOME' | 'EXPENSE') => (kind === 'INCOME' ? '✅ Гирифтам' : '✅ Пардохт шуд'),
    recurringSkipBtn: '⏭ Ин моҳ не',
    recurringPaid: (title: string, amount: string, account: string) => `✅ «${esc(title)}» — ${amount} сабт шуд (${esc(account)}).`,
    recurringSkipped: (title: string) => `⏭ «${esc(title)}» ин моҳ гузаронида шуд.`,
    recurringAlready: 'ℹ️ Ин моҳ аллакай сабт шудааст.',
    medDue: (name: string, dose: string | null, time: string, purpose: string | null, mandatory: boolean, n: number) =>
      (n <= 1 ? `💊 <b>Вақти дору!</b>` : `⏰ <b>Ёдраскунии ${n}:</b> дору ҳанӯз хӯрда нашуд!`) +
      `\n\n«<b>${esc(name)}</b>»${dose ? ` — ${esc(dose)}` : ''} (${time})` +
      (purpose ? `\nБарои: ${esc(purpose)}` : '') +
      (mandatory ? '\n⚠️ Ин дору ҳатмист — фаромӯш накунед!' : '') +
      '\n\nХӯрдед?',
    medYesBtn: '✅ Ҳа, хӯрдам',
    medNoBtn: '❌ Не ҳанӯз',
    medTaken: (name: string, day: number, total: number | null, adherence: number | null) =>
      `👏 <b>Офарин!</b> «${esc(name)}» хӯрда шуд.` +
      (total ? `\n📅 Рӯзи ${day} аз ${total}` : '') +
      (adherence !== null ? `\n🎯 Ба вақт: ${adherence}%` : ''),
    medAllDone: '✅ Имрӯз ҳамаи доруҳо хӯрда шуданд. Саломат бошед! 💚',
    medCourseDone: (name: string) => `🎉 Курси «${esc(name)}» тамом шуд! Саломат бошед! 💚`,
    medNo: `Хуб. ${5} дақиқа баъд боз мепурсам 🙂`,
    medGiveUp: (name: string, time: string) => `❗ «${esc(name)}» (${time}) хӯрда нашуд. Агар хӯрда бошед — дар сайт «Хӯрдам»-ро пахш кунед.`,
    medAlready: '✅ Ин дору аллакай хӯрда шудааст.',
    medsTitle: '💊 <b>Доруҳои имрӯз</b>',
    medsEmpty: '💊 Имрӯз дору нест.\n\nИлова: сайт → <b>Доруҳо → Доруи нав</b>.',
    emptyDayAsk: '📭 Имрӯз ягон хароҷот ё даромад сабт нашуд.\n\nХароҷот набуд?',
    emptyDayYes: '✅ Имрӯз хароҷот набуд',
    emptyDayLater: '✍️ Ҳозир менависам',
    emptyDaySaved: '👍 Сабт шуд: имрӯз хароҷот набуд.',
    emptyDayWrite: '✍️ Нависед, масалан: <code>Х:50:роҳкиро</code> ё <code>50 нон</code>',
    noSpendLine: '📭 Имрӯз хароҷот набуд.',
    debtAsk: (amount: string, who: string) => `🤝 Қарз: <b>${amount}</b>${who ? ` — ${esc(who)}` : ''}\n\nКадомаш?`,
    debtLentBtn: '➡️ Ман қарз додам',
    debtBorrowedBtn: '⬅️ Ман қарз гирифтам',
    debtSaved: (dir: 'LENT' | 'BORROWED', amount: string, who: string) =>
      `✅ Сабт шуд: ${dir === 'LENT' ? 'қарз додам' : 'қарз гирифтам'} — <b>${amount}</b>${who ? ` (${esc(who)})` : ''}.\nДар сайт: <b>Қарзҳо</b>.`,
    debtExpired: 'ℹ️ Ин сабт кӯҳна шуд. Аз нав нависед: <code>К:200:Алӣ</code>',
    evIcon: { birthday: '🎂', wedding: '💍', other: '⭐' } as Record<string, string>,
    evKind: { birthday: 'рӯзи таваллуди', wedding: 'тӯйи', other: '' } as Record<string, string>,
    evBefore: (icon: string, kind: string, title: string, days: number, date: string, years: number | null, gift: string | null) =>
      `${icon} <b>${days} рӯз баъд</b> — ${kind ? `${kind} ` : ''}<b>${esc(title)}</b> (${date})${years ? `, ${years}-солагӣ` : ''}.` +
      (gift ? `\n\n🎁 Барои тӯҳфа <b>${gift}</b> ҷудо кунед.` : '\n\n🎁 Тӯҳфаро фаромӯш накунед!'),
    evToday: (icon: string, kind: string, title: string, years: number | null) =>
      `🎉 <b>Имрӯз ${kind ? `${kind} ` : ''}${esc(title)}!</b>${years ? ` (${years}-солагӣ)` : ''}\nТабрик гуфтанро фаромӯш накунед ${icon}`,
    evGiftBtn: (amount: string) => `🎁 Тӯҳфа харидам — ${amount}`,
    evGiftSaved: (title: string, amount: string) => `✅ Хароҷот сабт шуд: тӯҳфа барои «${esc(title)}» — ${amount}.`,
    evTitle: '📅 <b>Рӯзҳои муҳим</b>',
    evEmpty: '📅 Ҳоло рӯз илова нашудааст.\n\nДар сайт: <b>Нақшаҳо → Рӯзҳои муҳим</b> (таваллуд, тӯй).',
    evLine: (icon: string, title: string, date: string, days: number) => `${icon} ${esc(title)} — ${date} (${days === 0 ? 'имрӯз' : `${days} рӯз баъд`})`,
    waterAsk: (n: number, goal: number) => `💧 <b>Вақти об!</b> Як стакан об нӯшед.\nИмрӯз: ${n} аз ${goal} стакан`,
    waterBtn: '✅ Нӯшидам',
    waterSaved: (n: number, goal: number) => (n >= goal ? `🎉 <b>Офарин!</b> Имрӯз ${n} стакан об — мақсад иҷро шуд! 💧` : `👍 ${n} аз ${goal} стакан. Давом диҳед! 💧`),
    sleepAsk: '🌙 <b>Вақти хоб!</b>\nТелефонро гузоред — хоби хуб барои саломатӣ ва кор муҳим аст 😴',
    sleepBtn: '😴 Хуб, мехобам',
    sleepOk: 'Шаб ба хайр! 🌙 Хоби ширин.',
    habitAsk: (icon: string, title: string, streak: number) =>
      `${icon} <b>${esc(title)}</b> — имрӯз кардед?${streak ? `\n🔥 Силсила: ${streak} рӯз — қатъ накунед!` : ''}`,
    habitYes: '✅ Кардам',
    habitNo: '❌ Имрӯз не',
    habitDone: (icon: string, title: string, streak: number) =>
      `${icon} <b>Офарин!</b> «${esc(title)}» иҷро шуд.\n🔥 Силсила: <b>${streak} рӯз</b>` +
      (streak === 7 ? '\n🏆 Як ҳафта пай дар пай!' : streak === 30 ? '\n🏆 Як моҳ пай дар пай! Қаҳрамон!' : streak === 100 ? '\n👑 100 рӯз!' : ''),
    habitSkip: 'Хуб. Пагоҳ аз нав! 💪',
    habitsTitle: '🔥 <b>Одатҳои имрӯз</b>',
    habitsEmpty: '🔥 Ҳоло одат нест.\n\nДар сайт: <b>Саломатӣ → Одатҳо</b> (варзиш, китоб, забономӯзӣ…).',
    shopTitle: '🛒 <b>Рӯйхати харид</b>',
    shopEmpty: '🛒 Рӯйхат холӣ аст.\n\nИлова: <code>/list нон, шир, тухм</code>',
    shopAdded: (names: string[]) => `🛒 Ба рӯйхат илова шуд: ${names.map((n) => `<b>${esc(n)}</b>`).join(', ')}`,
    shopHint: '\nХаридед? Тугмаро пахш кунед ва нархро нависед — хароҷот худкор сабт мешавад.',
    shopAskPrice: (name: string) => `💰 «${esc(name)}» чанд пул шуд? Танҳо рақам нависед, масалан <code>12</code>`,
    shopBought: (name: string, amount: string) => `✅ «${esc(name)}» харида шуд — ${amount} (хароҷот сабт шуд).`,
    shopAllDone: '🎉 Ҳамаи рӯйхат харида шуд!',
    healthWeekTitle: (from: string, to: string) => `🩺 <b>Ҳисоботи саломатии ҳафта</b> (${from}–${to})`,
    healthMeds: (a: number, b: number, pct: number) => `💊 Доруҳо: ${a} аз ${b} (${pct}%)`,
    healthWater: (avg: number, goal: number, days: number) => `💧 Об: ба ҳисоби миёна ${avg} стакан дар рӯз (мақсад ${goal}) — ${days} рӯз иҷро шуд`,
    healthSleep: (n: number) => `😴 Хоби ба вақт: ${n} шаб аз 7`,
    healthHabits: (pct: number) => `🔥 Одатҳо: ${pct}% иҷро шуд`,
    healthTipMeds: '👉 Доруҳоро фаромӯш накунед — ёдраскунии ботро нодида нагиред.',
    healthTipWater: '👉 Бештар об нӯшед — стаканро дар назди худ нигоҳ доред.',
    healthTipSleep: '👉 Барвақттар хобед — хоби хуб саломатӣ аст.',
    healthGreat: '🌟 Ҳафтаи хеле хуб! Ҳамин тавр давом диҳед.',
    appOpen: '📊 HISOB PRO-ро дар дохили Telegram кушоед — бе парол:',
    appBtn: '📊 Кушодани HISOB PRO',
    stepsAsk: '🚶 Қадамҳои имрӯзро нависед, масалан: <code>/qadam 7532</code>\n(рақамро дар барномаи «Фитнес» мебинед)',
    stepsSaved: (n: number) => `🚶 Сабт шуд: <b>${n.toLocaleString('ru-RU')}</b> қадам имрӯз.`,
    stepsSavedDone: (n: number) => `🚶 <b>${n.toLocaleString('ru-RU')}</b> қадам — мақсад иҷро шуд! 🎉`,
    healthSteps: (avg: number) => `🚶 Қадамҳо: ба ҳисоби миёна ${avg.toLocaleString('ru-RU')} дар рӯз`,
    stepsGoalDone: (icon: string, title: string, steps: number, streak: number) =>
      `${icon} <b>${steps.toLocaleString('ru-RU')} қадам!</b> «${esc(title)}» худкор иҷро шуд 🎉\n🔥 Силсила: <b>${streak} рӯз</b>`,
    budgetWarn: (name: string, spent: string, amount: string, pct: number, left: string, perDay: string | null) =>
      `🟡 <b>Буҷети «${esc(name)}»: ${pct}% сарф шуд</b>\n${spent} аз ${amount}. Монд: <b>${left}</b>${perDay ? ` (≈ ${perDay} дар рӯз то охири моҳ)` : ''}.`,
    budgetOver: (name: string, spent: string, amount: string, pct: number) =>
      `🔴 <b>Буҷети «${esc(name)}» тамом шуд!</b>\n${spent} аз ${amount} (${pct}%). Кӯшиш кунед, ки то охири моҳ ба ин категория камтар сарф кунед.`,
    budgetsTitle: '📊 <b>Буҷети ин моҳ</b>',
    budgetsEmpty: '📊 Ҳоло буҷет нест.\n\nДар сайт: <b>Нақшаҳо → Буҷети моҳона</b> (масалан «Хӯрок — 1500 смн»).',
    budgetLine: (name: string, spent: string, amount: string, pct: number) =>
      `${pct >= 100 ? '🔴' : pct >= 80 ? '🟡' : '🟢'} ${esc(name)}: ${spent} / ${amount} (${pct}%)`,
    adviceTitle: '🧭 <b>Маслиҳат</b>',
    adviceGrade: (g: string, rate: number) =>
      `Баҳои моҳ: <b>${g}</b> — ${rate >= 0 ? `${rate}% даромадро нигоҳ доштед` : `хароҷот ${Math.abs(rate)}% аз даромад зиёд буд`}`,
    advTip: {
      cut: (c: string, save: string) => `✂️ Агар ба «${esc(c)}» 10% камтар сарф кунед — ҳар моҳ <b>+${save}</b> пасандоз.`,
      up: (c: string, pct: number) => `📈 Ба «${esc(c)}» ${pct}% бештар аз пештара сарф шуд — сабабашро бинед.`,
      down: (c: string, pct: number) => `👏 Ба «${esc(c)}» ${pct}% камтар сарф кардед — офарин!`,
      budgets: (kept: number, total: number) => `📊 Буҷетҳо: ${kept} аз ${total} риоя шуд.`,
      negative: (gap: string) => `⚠️ Хароҷот аз даромад ${gap} зиёд шуд. Барои категорияҳои калон буҷет гузоред.`,
      great: () => '🌟 Хеле хуб! Ҳамин тавр давом диҳед — қисми пасандозро ба мақсад гузоред.',
      noIncome: () => 'ℹ️ Даромад сабт нашудааст — барои баҳои дақиқ даромадро ҳам сабт кунед.',
    },
    undoFail: 'Ин амалиётро бекор кардан мумкин нест (шояд аллакай нест шудааст).',
    noAccount: 'Аввал дар сайт ҳисоб (ҳамён) созед: <b>Ҳамёнҳо ва ҳисобҳо</b>.',
    balanceTitle: '💰 <b>Баланс</b>',
    balanceTotal: 'Ҷамъ',
    debtsTitle: '🤝 <b>Қарзҳо</b>',
    debtsLent: 'Ба ман қарздоранд',
    debtsBorrowed: 'Ман қарздорам',
    debtsNone: 'Қарзи кушода нест. 👍',
    overdue: 'муҳлатгузашта',
    due: 'муҳлат',
    quickHint: '✍️ <b>Сабт бо як паём:</b>\n<code>50 хӯрок</code> — хароҷот\n<code>-20 такси</code> — хароҷот\n<code>+3000 маош</code> — даромад',
  },
  ru: {
    src: { SALARY: 'Зарплата', BUSINESS: 'Бизнес', TRADE: 'Торговля', SERVICES: 'Услуги', OTHER: 'Другое' } as Record<IncomeSource, string>,
    linked: (name: string) => `✅ Аккаунт HISOB PRO <b>${esc(name)}</b> подключён!`,
    askSource: '💼 Откуда в основном ваш доход?',
    askIncome: '💰 Какой у вас примерный доход в месяц (сомони)?\nНапример: <code>5000</code>\n\nИз этого я рассчитаю дневную норму расходов.',
    skip: 'Пропустить ⏭',
    badAmount: 'Пожалуйста, напишите только число, например: <code>5000</code>',
    done: (limit: string | null) =>
      `🎉 Готово!\n\n` +
      (limit
        ? `📏 Ваша дневная норма расходов: <b>${limit}</b>\n(80% дохода на дни месяца — 20% в сбережения)\n\n`
        : `📏 Дневная норма будет рассчитана автоматически через 1–2 недели по вашим средним расходам.\n\n`) +
      `Я буду:\n• каждый вечер в <b>21:00</b> присылать отчёт за день;\n• сразу предупреждать, если расходы превысят норму.\n\n` +
      HELP_RU,
    help: '',
    notLinked:
      '👋 Здравствуйте! Я бот <b>HISOB PRO</b>.\n\nЧтобы подключить: на сайте нажмите <b>Настройки → Telegram-бот → «Подключить»</b>.',
    badCode: '❌ Ссылка неверна или устарела. Получите новую на сайте: <b>Настройки → Telegram-бот</b>.',
    unlinked: '🔌 Бот отключён от аккаунта HISOB PRO.',
    limitSet: (v: string) => `✅ Дневная норма: <b>${v}</b>`,
    limitAuto: (v: string | null) => `✅ Дневная норма автоматически: <b>${v ?? '— (пока мало данных)'}</b>`,
    limitNow: (v: string | null, basis: LimitBasis | null) =>
      `📏 Текущая норма: <b>${v ?? 'не задана'}</b>${basis ? ` (${{ manual: 'вручную', payday: 'до зарплаты', income: 'из дохода', average: 'из среднего за 30 дней' }[basis]})` : ''}\n\nИзменить: <code>/limit 500</code>\nАвтоматически: <code>/limit auto</code>`,
    dailyOn: '🔔 Ежедневный отчёт включён (21:00).',
    dailyOff: '🔕 Ежедневный отчёт выключен.',
    unknown: 'Не понимаю эту команду. /help',
    reportTitle: (d: string) => `📊 <b>Отчёт за день — ${d}</b>`,
    monthTitle: (m: string) => `🗓 <b>Этот месяц — ${m}</b>`,
    income: 'Доход',
    expense: 'Расход',
    net: 'Итог',
    ops: 'Операций',
    where: 'Куда ушли деньги:',
    nothing: 'Сегодня не записано ни доходов, ни расходов.',
    vsAvg: (avg: string, p: number) => `К среднему за 30 дней (${avg}): ${p >= 0 ? '+' : ''}${p}%`,
    limitLine: (limit: string, p: number) => `Дневная норма: ${limit} — ${p}% ${p > 100 ? '⚠️' : '✅'}`,
    monthLine: 'Этот месяц',
    tip: (cat: string, p: number) => `💡 Больше всего денег уходит на <b>«${esc(cat)}»</b> (${p}%).`,
    missing: (c: string) => `ℹ️ Не задан курс для ${c} — эти суммы не включены в итог.`,
    alertTitle: '⚠️ <b>Сегодня вы много потратили!</b>',
    alertBody: (spent: string, limit: string, over: number) =>
      `Расходы за сегодня: <b>${spent}</b>\nДневная норма: ${limit} — превышение <b>${over}%</b>.`,
    alertAvg: (avg: string) => `Ваш средний расход в день: ${avg}`,
    alertWhere: 'Куда уходят деньги:',
    open: '📱 Открыть HISOB PRO',
    resetBotCode: (code: string, mins: number, logins: string[]) =>
      `🔑 <b>Код восстановления пароля:</b>\n\n<code>${code}</code>\n\n` +
      `На сайте: <b>Вход → «Забыли пароль?» → «У меня есть код»</b>.\n` +
      `Ваш логин: ${logins.map((l) => `<code>${esc(l)}</code>`).join(' или ')}\n(действует ${mins} мин)`,
    askPhone: '📱 К аккаунту не привязан номер телефона. Нажмите кнопку ниже — потом сможете входить и по номеру.',
    phoneSaved: (phone: string) => `✅ Номер сохранён: <b>${esc(phone)}</b>\nТеперь можно входить по номеру и получать код.`,
    phoneTaken: '❌ Этот номер привязан к другому аккаунту.',
    phoneNotOwn: '❌ Отправьте только свой номер (кнопка ниже).',
    resetCode: (code: string, mins: number) =>
      `🔑 <b>Код восстановления пароля:</b>\n\n<code>${code}</code>\n\nВведите этот код на сайте (действует ${mins} мин).\nЕсли вы не запрашивали — проигнорируйте и никому не сообщайте код.`,
    regAskContact:
      '📱 <b>Подтверждение номера</b>\n\nЧтобы завершить регистрацию в HISOB PRO, нажмите кнопку ниже — Telegram сам отправит ваш номер.',
    regContactButton: '📱 Отправить номер',
    regNotOwn: 'Пожалуйста, отправьте <b>свой</b> номер кнопкой «📱 Отправить номер».',
    regPhoneTaken: '❌ Этот номер уже зарегистрирован в HISOB PRO. Войдите на сайте по номеру и паролю.',
    regTelegramTaken: '❌ Этот аккаунт Telegram уже подключён к HISOB PRO. Войдите на сайте.',
    regEmailTaken: '❌ Этот email уже зарегистрирован. Зарегистрируйтесь на сайте с другим email.',
    regClosed: '❌ Регистрация сейчас закрыта.',
    regBadPhone: '❌ Не удалось распознать номер. Попробуйте ещё раз.',
    regExpired: '⏳ Ссылка регистрации устарела. Нажмите «Регистрация» на сайте ещё раз.',
    regDone: (name: string) =>
      `✅ <b>Регистрация завершена, ${esc(name)}!</b>\n\nВернитесь на сайт — вы войдёте автоматически.\nДальше вход: <b>номер телефона + пароль</b>.`,
    reminderTitle: '🔔 <b>Напоминание о долгах</b>',
    dueTomorrowLent: (n: string, a: string) => `📅 Завтра <b>${esc(n)}</b> должен вернуть <b>${a}</b>.`,
    dueTomorrowBorrowed: (n: string, a: string) => `📅 Завтра вы должны вернуть <b>${esc(n)}</b> <b>${a}</b>.`,
    dueTodayLent: (n: string, a: string) => `⏰ Сегодня срок у <b>${esc(n)}</b>: <b>${a}</b>.`,
    dueTodayBorrowed: (n: string, a: string) => `⏰ Сегодня вы должны вернуть <b>${esc(n)}</b> <b>${a}</b>.`,
    overdueLent: (n: string, a: string, d: number) => `⚠️ <b>${esc(n)}</b> просрочил на ${d} дн.: <b>${a}</b>.`,
    overdueBorrowed: (n: string, a: string, d: number) => `⚠️ Ваш долг <b>${esc(n)}</b> просрочен на ${d} дн.: <b>${a}</b>.`,
    weeklyTitle: (from: string, to: string) => `📆 <b>Отчёт за неделю</b> — ${from} – ${to}`,
    monthlyTitle: (m: string) => `🗓 <b>Итоги месяца — ${m}</b>`,
    vsPrevWeek: 'По сравнению с прошлой неделей',
    vsPrevMonth: 'По сравнению с прошлым месяцем',
    vsSameDays: 'По сравнению с теми же днями прошлого месяца',
    changesTitle: 'Крупные изменения по категориям:',
    newCat: 'новое',
    insightUp: (cat: string, p: number | null, period: string) =>
      p === null ? `💡 ${period} появились траты на «${esc(cat)}».` : `💡 ${period} вы потратили на «${esc(cat)}» на ${p}% больше.`,
    insightDown: (cat: string, p: number, period: string) => `👍 ${period} вы потратили на «${esc(cat)}» на ${Math.abs(p)}% меньше.`,
    periodWeek: 'На этой неделе',
    periodMonth: 'В этом месяце',
    periodLastMonth: 'В прошлом месяце',
    backupCaption: (date: string, n: number) =>
      `💾 <b>Резервная копия</b> — ${date}\nОпераций: ${n}. Сохраните файл — по нему можно восстановить все данные.`,
    menu: { today: '📊 Сегодня', month: '🗓 Месяц', balance: '💰 Баланс', debts: '🤝 Долги', photos: '📸 Фото', help: '❓ Помощь', pul: '💵 Сколько можно?', budget: '📏 Бюджет', goal: '🎯 Цели', advice: '💡 Совет', limit: '🚦 Норма', dori: '💊 Лекарства', odat: '🔥 Привычки', ob: '💧 Вода +1', list: '🛒 Покупки', ruzho: '🎂 Важные даты', medal: '🏆 Награды', qadam: '🚶 Шаги', routine: '📍 Распорядок', app: '📱 Сайт' },
    photoHint: '📸 Чтобы записать покупку с фото, напишите под фото сумму и название, например: <code>50 хлеб</code>',
    photoSaved: '📸 Фото сохранено — вечером придут все фото покупок за день.',
    photosNone: '📸 Сегодня нет фото покупок. Отправьте фото с подписью <code>50 хлеб</code>.',
    photosTitle: (n: number, day: string) => `📸 <b>Фото покупок — ${day}</b> (${n})`,
    added: (type: 'INCOME' | 'EXPENSE', amount: string, cat: string, account: string, note: string) =>
      `${type === 'INCOME' ? '✅ Доход' : '✅ Расход'} записан: <b>${amount}</b>\n📂 ${esc(cat)} · 💳 ${esc(account)}${note ? `\n📝 ${esc(note)}` : ''}`,
    undo: '↩️ Отменить',
    undone: '↩️ Отменено.',
    routineLeave: (title: string, time: string, mins: number, cat: string | null) =>
      `⏰ ${mins > 0 ? `<b>Через ${mins} мин</b> вы` : '<b>Сейчас</b> вы'} уходите: «${esc(title)}» (${time}).\n\n` +
      `💸 Пожалуйста, запишите оплату расходов — просто напишите сумму, например <code>10</code>` +
      (cat ? ` (запишется в «${esc(cat)}»).` : '.'),
    routineNoneBtn: '🚫 Расходов не было',
    routineNoneOk: '👍 Хорошо, сегодня без расходов.',
    routinesTitle: '📍 <b>Распорядок дня</b> (где вы тратите деньги)',
    routinesEmpty:
      '📍 Пока ничего не добавлено.\n\nГде вы тратите больше всего? Добавьте:\n<code>/routine Курсы 16:00-18:00</code>\n(название, время прихода − время ухода)\n\nили на сайте: <b>Настройки → Распорядок дня</b>.',
    routinesHint: '\nДобавить: <code>/routine Рынок 10:00-11:30</code>\nИзменить и удалить: сайт → <b>Настройки → Распорядок дня</b>.',
    routineAdded: (title: string, arrive: string | null, leave: string) =>
      `✅ «${esc(title)}» добавлено: каждый день ${arrive ? `приход ${arrive}, ` : ''}уход ${leave}.\n⏰ За 5 минут до ухода напомню записать оплату расходов.`,
    routineBad: '❌ Напишите, например: <code>/routine Курсы 16:00-18:00</code>',
    weekdays: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
    everyDay: 'каждый день',
    goalAchieved: (title: string, target: string) => `🎉 <b>Поздравляем!</b> Цель «${esc(title)}» достигнута — накоплено ${target}! 👏`,
    goalsTitle: '🎯 <b>Цели накоплений</b>',
    goalsEmpty: '🎯 Целей пока нет.\n\nНа сайте: <b>Планы → Новая цель</b> (например «Телефон — 3000 смн»).',
    goalLine: (title: string, saved: string, target: string, pct: number, perDay: string | null, perMonth?: string | null, plan?: { monthly: string; months: number; eta: string } | null) =>
      `• <b>${esc(title)}</b>: ${saved} / ${target} (${pct}%)` +
      (plan ? `\n   ${plan.monthly} в месяц → <b>${plan.months} мес.</b>, к ${plan.eta}` : perMonth ? `\n   в месяц ≈ <b>${perMonth}</b> (в день ≈ ${perDay})` : perDay ? `\n   откладывайте ≈ ${perDay} в день` : ''),
    goalsHint: '\nПополнить: <code>/goal 200</code> (первая цель) или <code>/goal 200 Телефон</code>',
    goalAdded: (title: string, amount: string, saved: string, target: string, pct: number) =>
      `✅ В «${esc(title)}» отложено ${amount}.\n🎯 Накоплено: <b>${saved}</b> / ${target} (${pct}%)`,
    goalNotFound: '❌ Цель не найдена. /goal — список',
    recurringDue: (kind: 'INCOME' | 'EXPENSE', title: string, amount: string, account: string | null) =>
      kind === 'INCOME'
        ? `📅 Сегодня день <b>«${esc(title)}»</b> — ${amount}.\nПолучили? Нажмите кнопку — доход запишется${account ? ` (${esc(account)})` : ''}.`
        : `📅 Сегодня регулярный платёж: <b>«${esc(title)}»</b> — ${amount}.\nОплатили? Нажмите кнопку — расход запишется${account ? ` (${esc(account)})` : ''}.`,
    recurringPayBtn: (kind: 'INCOME' | 'EXPENSE') => (kind === 'INCOME' ? '✅ Получил' : '✅ Оплачено'),
    recurringSkipBtn: '⏭ Не в этом месяце',
    recurringPaid: (title: string, amount: string, account: string) => `✅ «${esc(title)}» — ${amount} записано (${esc(account)}).`,
    recurringSkipped: (title: string) => `⏭ «${esc(title)}» пропущено в этом месяце.`,
    recurringAlready: 'ℹ️ В этом месяце уже записано.',
    medDue: (name: string, dose: string | null, time: string, purpose: string | null, mandatory: boolean, n: number) =>
      (n <= 1 ? `💊 <b>Время лекарства!</b>` : `⏰ <b>Напоминание ${n}:</b> лекарство ещё не принято!`) +
      `\n\n«<b>${esc(name)}</b>»${dose ? ` — ${esc(dose)}` : ''} (${time})` +
      (purpose ? `\nОт: ${esc(purpose)}` : '') +
      (mandatory ? '\n⚠️ Обязательное лекарство — не забудьте!' : '') +
      '\n\nПриняли?',
    medYesBtn: '✅ Да, принял',
    medNoBtn: '❌ Ещё нет',
    medTaken: (name: string, day: number, total: number | null, adherence: number | null) =>
      `👏 <b>Отлично!</b> «${esc(name)}» принято.` +
      (total ? `\n📅 День ${day} из ${total}` : '') +
      (adherence !== null ? `\n🎯 Вовремя: ${adherence}%` : ''),
    medAllDone: '✅ Сегодня все лекарства приняты. Будьте здоровы! 💚',
    medCourseDone: (name: string) => `🎉 Курс «${esc(name)}» завершён! Будьте здоровы! 💚`,
    medNo: `Хорошо. Напомню через ${5} минут 🙂`,
    medGiveUp: (name: string, time: string) => `❗ «${esc(name)}» (${time}) не принято. Если приняли — нажмите «Принял» на сайте.`,
    medAlready: '✅ Это лекарство уже принято.',
    medsTitle: '💊 <b>Лекарства на сегодня</b>',
    medsEmpty: '💊 На сегодня лекарств нет.\n\nДобавить: сайт → <b>Лекарства → Новое</b>.',
    emptyDayAsk: '📭 Сегодня не записано ни одного расхода или дохода.\n\nРасходов не было?',
    emptyDayYes: '✅ Сегодня расходов не было',
    emptyDayLater: '✍️ Сейчас запишу',
    emptyDaySaved: '👍 Записано: сегодня расходов не было.',
    emptyDayWrite: '✍️ Напишите, например: <code>Р:50:такси</code> или <code>50 хлеб</code>',
    noSpendLine: '📭 Сегодня расходов не было.',
    debtAsk: (amount: string, who: string) => `🤝 Долг: <b>${amount}</b>${who ? ` — ${esc(who)}` : ''}\n\nКакой?`,
    debtLentBtn: '➡️ Я дал в долг',
    debtBorrowedBtn: '⬅️ Я взял в долг',
    debtSaved: (dir: 'LENT' | 'BORROWED', amount: string, who: string) =>
      `✅ Записано: ${dir === 'LENT' ? 'дал в долг' : 'взял в долг'} — <b>${amount}</b>${who ? ` (${esc(who)})` : ''}.\nНа сайте: <b>Долги</b>.`,
    debtExpired: 'ℹ️ Эта запись устарела. Напишите снова: <code>К:200:Али</code>',
    evIcon: { birthday: '🎂', wedding: '💍', other: '⭐' } as Record<string, string>,
    evKind: { birthday: 'день рождения:', wedding: 'свадьба:', other: '' } as Record<string, string>,
    evBefore: (icon: string, kind: string, title: string, days: number, date: string, years: number | null, gift: string | null) =>
      `${icon} <b>Через ${days} дн.</b> — ${kind ? `${kind} ` : ''}<b>${esc(title)}</b> (${date})${years ? `, ${years} лет` : ''}.` +
      (gift ? `\n\n🎁 Отложите на подарок <b>${gift}</b>.` : '\n\n🎁 Не забудьте о подарке!'),
    evToday: (icon: string, kind: string, title: string, years: number | null) =>
      `🎉 <b>Сегодня ${kind ? `${kind} ` : ''}${esc(title)}!</b>${years ? ` (${years} лет)` : ''}\nНе забудьте поздравить ${icon}`,
    evGiftBtn: (amount: string) => `🎁 Купил подарок — ${amount}`,
    evGiftSaved: (title: string, amount: string) => `✅ Расход записан: подарок для «${esc(title)}» — ${amount}.`,
    evTitle: '📅 <b>Важные даты</b>',
    evEmpty: '📅 Дат пока нет.\n\nНа сайте: <b>Планы → Важные даты</b> (дни рождения, свадьбы).',
    evLine: (icon: string, title: string, date: string, days: number) => `${icon} ${esc(title)} — ${date} (${days === 0 ? 'сегодня' : `через ${days} дн.`})`,
    waterAsk: (n: number, goal: number) => `💧 <b>Время воды!</b> Выпейте стакан воды.\nСегодня: ${n} из ${goal} стаканов`,
    waterBtn: '✅ Выпил',
    waterSaved: (n: number, goal: number) => (n >= goal ? `🎉 <b>Отлично!</b> Сегодня ${n} стаканов — цель выполнена! 💧` : `👍 ${n} из ${goal}. Так держать! 💧`),
    sleepAsk: '🌙 <b>Время спать!</b>\nОтложите телефон — хороший сон важен для здоровья 😴',
    sleepBtn: '😴 Хорошо, ложусь',
    sleepOk: 'Спокойной ночи! 🌙',
    habitAsk: (icon: string, title: string, streak: number) =>
      `${icon} <b>${esc(title)}</b> — сделали сегодня?${streak ? `\n🔥 Серия: ${streak} дн. — не прерывайте!` : ''}`,
    habitYes: '✅ Сделал',
    habitNo: '❌ Сегодня нет',
    habitDone: (icon: string, title: string, streak: number) =>
      `${icon} <b>Отлично!</b> «${esc(title)}» выполнено.\n🔥 Серия: <b>${streak} дн.</b>` +
      (streak === 7 ? '\n🏆 Неделя подряд!' : streak === 30 ? '\n🏆 Месяц подряд! Герой!' : streak === 100 ? '\n👑 100 дней!' : ''),
    habitSkip: 'Хорошо. Завтра снова! 💪',
    habitsTitle: '🔥 <b>Привычки на сегодня</b>',
    habitsEmpty: '🔥 Привычек пока нет.\n\nНа сайте: <b>Здоровье → Привычки</b> (спорт, книга, языки…).',
    shopTitle: '🛒 <b>Список покупок</b>',
    shopEmpty: '🛒 Список пуст.\n\nДобавить: <code>/list хлеб, молоко, яйца</code>',
    shopAdded: (names: string[]) => `🛒 Добавлено в список: ${names.map((n) => `<b>${esc(n)}</b>`).join(', ')}`,
    shopHint: '\nКупили? Нажмите кнопку и напишите цену — расход запишется сам.',
    shopAskPrice: (name: string) => `💰 Сколько стоило «${esc(name)}»? Напишите число, например <code>12</code>`,
    shopBought: (name: string, amount: string) => `✅ «${esc(name)}» куплено — ${amount} (расход записан).`,
    shopAllDone: '🎉 Весь список куплен!',
    healthWeekTitle: (from: string, to: string) => `🩺 <b>Здоровье за неделю</b> (${from}–${to})`,
    healthMeds: (a: number, b: number, pct: number) => `💊 Лекарства: ${a} из ${b} (${pct}%)`,
    healthWater: (avg: number, goal: number, days: number) => `💧 Вода: в среднем ${avg} стаканов в день (цель ${goal}) — выполнено ${days} дн.`,
    healthSleep: (n: number) => `😴 Сон вовремя: ${n} ночей из 7`,
    healthHabits: (pct: number) => `🔥 Привычки: выполнено ${pct}%`,
    healthTipMeds: '👉 Не забывайте лекарства — не игнорируйте напоминания бота.',
    healthTipWater: '👉 Пейте больше воды — держите стакан рядом.',
    healthTipSleep: '👉 Ложитесь пораньше — хороший сон это здоровье.',
    healthGreat: '🌟 Отличная неделя! Так держать.',
    appOpen: '📊 Откройте HISOB PRO прямо в Telegram — без пароля:',
    appBtn: '📊 Открыть HISOB PRO',
    stepsAsk: '🚶 Напишите шаги за сегодня, например: <code>/qadam 7532</code>\n(число видно в «Фитнес»)',
    stepsSaved: (n: number) => `🚶 Записано: <b>${n.toLocaleString('ru-RU')}</b> шагов сегодня.`,
    stepsSavedDone: (n: number) => `🚶 <b>${n.toLocaleString('ru-RU')}</b> шагов — цель выполнена! 🎉`,
    healthSteps: (avg: number) => `🚶 Шаги: в среднем ${avg.toLocaleString('ru-RU')} в день`,
    stepsGoalDone: (icon: string, title: string, steps: number, streak: number) =>
      `${icon} <b>${steps.toLocaleString('ru-RU')} шагов!</b> «${esc(title)}» выполнено автоматически 🎉\n🔥 Серия: <b>${streak} дн.</b>`,
    budgetWarn: (name: string, spent: string, amount: string, pct: number, left: string, perDay: string | null) =>
      `🟡 <b>Бюджет «${esc(name)}»: потрачено ${pct}%</b>\n${spent} из ${amount}. Осталось: <b>${left}</b>${perDay ? ` (≈ ${perDay} в день до конца месяца)` : ''}.`,
    budgetOver: (name: string, spent: string, amount: string, pct: number) =>
      `🔴 <b>Бюджет «${esc(name)}» исчерпан!</b>\n${spent} из ${amount} (${pct}%). Постарайтесь до конца месяца тратить на эту категорию меньше.`,
    budgetsTitle: '📊 <b>Бюджет этого месяца</b>',
    budgetsEmpty: '📊 Бюджетов пока нет.\n\nНа сайте: <b>Планы → Бюджет на месяц</b> (например «Еда — 1500 смн»).',
    budgetLine: (name: string, spent: string, amount: string, pct: number) =>
      `${pct >= 100 ? '🔴' : pct >= 80 ? '🟡' : '🟢'} ${esc(name)}: ${spent} / ${amount} (${pct}%)`,
    adviceTitle: '🧭 <b>Совет</b>',
    adviceGrade: (g: string, rate: number) =>
      `Оценка месяца: <b>${g}</b> — ${rate >= 0 ? `сохранено ${rate}% дохода` : `расходы превысили доход на ${Math.abs(rate)}%`}`,
    advTip: {
      cut: (c: string, save: string) => `✂️ Если тратить на «${esc(c)}» на 10% меньше — <b>+${save}</b> накоплений в месяц.`,
      up: (c: string, pct: number) => `📈 На «${esc(c)}» потрачено на ${pct}% больше прежнего — проверьте почему.`,
      down: (c: string, pct: number) => `👏 На «${esc(c)}» потрачено на ${pct}% меньше — отлично!`,
      budgets: (kept: number, total: number) => `📊 Бюджеты: соблюдено ${kept} из ${total}.`,
      negative: (gap: string) => `⚠️ Расходы превысили доход на ${gap}. Задайте бюджет для крупных категорий.`,
      great: () => '🌟 Отлично! Продолжайте — часть накоплений отложите на цель.',
      noIncome: () => 'ℹ️ Доход не записан — для точной оценки записывайте и доходы.',
    },
    undoFail: 'Эту операцию нельзя отменить (возможно, она уже удалена).',
    noAccount: 'Сначала создайте счёт на сайте: <b>Кошельки и счета</b>.',
    balanceTitle: '💰 <b>Баланс</b>',
    balanceTotal: 'Итого',
    debtsTitle: '🤝 <b>Долги</b>',
    debtsLent: 'Мне должны',
    debtsBorrowed: 'Я должен',
    debtsNone: 'Открытых долгов нет. 👍',
    overdue: 'просрочен',
    due: 'срок',
    quickHint: '✍️ <b>Запись одним сообщением:</b>\n<code>50 еда</code> — расход\n<code>-20 такси</code> — расход\n<code>+3000 зарплата</code> — доход',
  },
};

const HELP_TG =
  '✍️ <b>Сабт бо як паём:</b>\n<code>50 хӯрок</code> — хароҷот\n<code>-20 такси</code> — хароҷот\n<code>+3000 маош</code> — даромад\n<code>Х:50:роҳкиро</code> — хароҷот, <code>Д:3000:маош</code> — даромад, <code>К:200:Алӣ</code> — қарз\nКатегория худкор муайян мешавад.\n📸 Сурат бо навиштаи <code>50 нон</code> — харид бо сурат.\n\n' +
  '<b>Фармонҳо:</b>\n/today — ҳисоботи имрӯз\n/month — ҳисоботи ҳамин моҳ\n/balance — баланси ҳисобҳо\n/debts — қарзҳо\n/limit — меъёри хароҷоти рӯзона\n/daily — ҳисоботи 21:00 фаъол/хомӯш\n/routine — ҷадвали рӯз (хабар 5 дақиқа пеш аз баромадан)\n/code — коди барқарорсозии парол\n/goal — мақсадҳои пасандоз\n/budget — буҷети категорияҳо\n/dori — доруҳои имрӯз\n/ruzho — рӯзҳои таваллуд ва тӯйҳо\n/ob — об (стакан +1)\n/odat — одатҳои имрӯз\n/qadam 7532 — қадамҳои имрӯз\n/app — кушодани HISOB PRO дар Telegram\n/medal — медалҳо 🏆\n/list нон, шир — рӯйхати харид\n/advice — маслиҳат ва баҳои моҳ\n/stop — ҷудо кардани бот';
const HELP_RU =
  '✍️ <b>Запись одним сообщением:</b>\n<code>50 еда</code> — расход\n<code>-20 такси</code> — расход\n<code>+3000 зарплата</code> — доход\nКатегория определяется автоматически.\n📸 Фото с подписью <code>50 хлеб</code> — покупка с фото.\n\n' +
  '<b>Команды:</b>\n/today — отчёт за сегодня\n/month — отчёт за месяц\n/balance — баланс счетов\n/debts — долги\n/limit — дневная норма расходов\n/daily — вкл/выкл отчёт в 21:00\n/routine — распорядок дня (напоминание за 5 мин до ухода)\n/code — код восстановления пароля\n/goal — цели накоплений\n/budget — бюджет категорий\n/dori — лекарства на сегодня\n/ruzho — дни рождения и свадьбы\n/ob — вода (+1 стакан)\n/odat — привычки на сегодня\n/qadam 7532 — шаги за сегодня\n/app — открыть HISOB PRO в Telegram\n/medal — награды 🏆\n/list хлеб, молоко — список покупок\n/advice — совет и оценка месяца\n/stop — отключить бота';
T.tg.help = HELP_TG;
T.ru.help = HELP_RU;

function categoryLines(cats: CategoryShare[], cur: CurrencyCode, max = 4): string[] {
  return cats.slice(0, max).map((c) => `• ${esc(c.name === '—' ? '—' : c.name)} — ${fmt(c.amount, cur)} (${Math.round(Number(c.share))}%)`);
}

export interface DayData {
  day: string;
  summary: Summary;
  operations: number;
  expenseByCategory: CategoryShare[];
  avgDaily30: string;
  limit: { value: string; basis: LimitBasis } | null;
  month?: Summary;
}

/** Ҳисоботи рӯз (21:00 ва /today) */
export function dailyMessage(d: DayData, lang: Lang): string {
  const t = T[lang];
  const c = d.summary.viewCurrency;
  const lines = [t.reportTitle(dayLabel(d.day, lang)), ''];
  if (d.summary.incomeCount + d.summary.expenseCount === 0) {
    lines.push(t.nothing);
  } else {
    lines.push(
      `💰 ${t.income}: <b>${fmt(d.summary.income, c)}</b>`,
      `💸 ${t.expense}: <b>${fmt(d.summary.expense, c)}</b>`,
      `📈 ${t.net}: <b>${fmt(d.summary.net, c, true)}</b>`,
      `🧾 ${t.ops}: ${d.operations}`,
    );
    if (d.expenseByCategory.length) {
      lines.push('', t.where, ...categoryLines(d.expenseByCategory, c));
    }
    const extra: string[] = [];
    if (dec(d.avgDaily30).gt(0) && dec(d.summary.expense).gt(0)) {
      extra.push(t.vsAvg(fmt(d.avgDaily30, c), percentOf(dec(d.summary.expense).minus(d.avgDaily30), d.avgDaily30)));
    }
    if (d.limit) extra.push(t.limitLine(fmt(d.limit.value, c), percentOf(d.summary.expense, d.limit.value)));
    if (extra.length) lines.push('', ...extra);
    const top = d.expenseByCategory[0];
    if (top && d.expenseByCategory.length > 1 && Number(top.share) >= 40) lines.push('', t.tip(top.name, Math.round(Number(top.share))));
  }
  if (d.month) {
    lines.push(
      '',
      `🗓 ${t.monthLine}: ${t.income.toLowerCase()} ${fmt(d.month.income, c)} · ${t.expense.toLowerCase()} ${fmt(d.month.expense, c)} · ${t.net.toLowerCase()} ${fmt(d.month.net, c, true)}`,
    );
  }
  if (d.summary.missingRates.length) lines.push('', t.missing(d.summary.missingRates.join(', ')));
  return lines.join('\n');
}

/** Ҳисоботи моҳ (/month) */
export function monthMessage(monthKey: string, s: Summary, cats: CategoryShare[], lang: Lang): string {
  const t = T[lang];
  const c = s.viewCurrency;
  const [y, m] = monthKey.split('-').map(Number);
  const name = `${MONTHS[lang][m - 1]} ${y}`;
  const lines = [
    t.monthTitle(name),
    '',
    `💰 ${t.income}: <b>${fmt(s.income, c)}</b>`,
    `💸 ${t.expense}: <b>${fmt(s.expense, c)}</b>`,
    `📈 ${t.net}: <b>${fmt(s.net, c, true)}</b>`,
  ];
  if (cats.length) lines.push('', t.where, ...categoryLines(cats, c, 6));
  const top = cats[0];
  if (top && cats.length > 1 && Number(top.share) >= 40) lines.push('', t.tip(top.name, Math.round(Number(top.share))));
  if (s.missingRates.length) lines.push('', t.missing(s.missingRates.join(', ')));
  return lines.join('\n');
}

/** Огоҳии фаврӣ: хароҷоти имрӯз аз меъёр гузашт */
export function alertMessage(
  spent: string,
  limit: { value: string },
  avgDaily30: string,
  cats: CategoryShare[],
  cur: CurrencyCode,
  lang: Lang,
): string {
  const t = T[lang];
  const over = percentOf(dec(spent).minus(limit.value), limit.value);
  const lines = [t.alertTitle, '', t.alertBody(fmt(spent, cur), fmt(limit.value, cur), over)];
  if (dec(avgDaily30).gt(0)) lines.push(t.alertAvg(fmt(avgDaily30, cur)));
  if (cats.length) lines.push('', t.alertWhere, ...categoryLines(cats, cur, 3));
  const top = cats[0];
  if (top) lines.push('', t.tip(top.name, Math.round(Number(top.share))));
  return lines.join('\n');
}

/* ------------------------- Илова кардан бо паём ------------------------- */

export interface QuickEntry {
  type: 'INCOME' | 'EXPENSE';
  amount: string;
  /** Матни боқимонда: категория ва шарҳ */
  text: string;
}

/**
 * "50 хӯрок" → хароҷот, "-20 такси" → хароҷот, "+3000 маош" → даромад.
 * Бе аломат — хароҷот (аксари сабтҳо хароҷотанд).
 */
/**
 * Формати ҳарфӣ: «Х:50см:барои роҳкиро» — хароҷот, «Д:3000:маош» — даромад, «К:200:Алӣ» — қарз.
 * (бо русӣ: «Р:50:такси» — расход). Ҷудокунанда: «:», «;» ё «-»; «см/смн/сомонӣ» ихтиёрӣ.
 */
export function parseLetterEntry(input: string): { type: 'INCOME' | 'EXPENSE' | 'DEBT'; amount: string; text: string } | null {
  const m = /^\s*([ХхXxДдDdКкKkРр])\s*[:;-]\s*(\d[\d ]{0,15}(?:[.,]\d{1,2})?)(?![\d.,])\s*(?:смн|сомонӣ|сомони|см|tjs|с\.)?\.?\s*(?:[:;-]\s*(.*)|\s+(.*))?$/i.exec(input);
  if (!m) return null;
  const amount = parseUserAmount(m[2]);
  if (!amount) return null;
  const letter = m[1].toLowerCase();
  const type = 'хxр'.includes(letter) ? 'EXPENSE' : 'дd'.includes(letter) ? 'INCOME' : 'DEBT';
  return { type, amount, text: (m[3] ?? m[4] ?? '').trim().replace(/^барои\s+/i, '').slice(0, 200) };
}

export function parseQuickEntry(input: string): QuickEntry | null {
  // Пас аз маблағ бояд фосила, асъор ё охири матн бошад — "1.234" ҳеҷ гоҳ ҳамчун 1.23 қабул намешавад
  const m = /^\s*([+-])?\s*(\d[\d ]{0,15}(?:[.,]\d{1,2})?)(?![\d.,])\s*(?:смн|сомонӣ|сомони|tjs|с\.)?(?:\s+(.*)|$)/i.exec(input);
  if (!m) return null;
  const amount = parseUserAmount(m[2]);
  if (!amount) return null;
  return { type: m[1] === '+' ? 'INCOME' : 'EXPENSE', amount, text: (m[3] ?? '').trim().slice(0, 200) };
}

/** Калимаҳое, ки ба категорияҳои пешфарз ишора мекунанд (тоҷикӣ ва русӣ) */
const KEYWORDS: Record<string, string[]> = {
  'Хӯрок': ['хӯрок', 'хурок', 'нон', 'обед', 'ужин', 'завтрак', 'кафе', 'ош', 'гӯшт', 'гушт', 'еда', 'продукт', 'бозор', 'базар', 'чой', 'кофе', 'шаурма', 'самбуса'],
  'Нақлиёт': ['нақлиёт', 'наклиёт', 'такси', 'taxi', 'автобус', 'маршрут', 'бензин', 'газ', 'транспорт', 'мошин', 'машин', 'yandex', 'яндекс'],
  'Иҷора': ['иҷора', 'ичора', 'аренда', 'квартир', 'хона', 'кварт'],
  'Интернет': ['интернет', 'internet', 'телефон', 'связь', 'алоқа', 'мобил', 'tcell', 'megafon', 'мегафон', 'babilon', 'вавилон', 'zet'],
  'Маоши кормандон': ['маоши кормандон', 'кормандон', 'зарплата сотрудн', 'сотрудник', 'коргар'],
  'Мол': ['мол', 'товар', 'закуп', 'харид'],
  'Хизматрасонӣ': ['хизмат', 'услуг', 'ремонт', 'таъмир'],
  'Маош': ['маош', 'зарплата', 'аванс', 'оклад'],
  'Савдо': ['савдо', 'фурӯш', 'фуруш', 'продаж', 'торгов'],
  'Тиҷорат': ['тиҷорат', 'тичорат', 'бизнес', 'фоида'],
};

/** Ҳарфҳои тоҷикӣ ба русӣ — то "хурок" ва "хӯрок", "нак" ва "нақлиёт" якхела бошанд */
const TJ: Record<string, string> = { 'қ': 'к', 'ғ': 'г', 'ҳ': 'х', 'ҷ': 'ч', 'ӣ': 'и', 'ӯ': 'у', 'ё': 'е' };
const norm = (s: string) => s.toLowerCase().replace(/[қғҳҷӣӯё]/g, (c) => TJ[c]).trim();

/**
 * Категорияро аз матн меёбад: аввал номи худи категория (ҳамчунин категорияҳои корбар),
 * баъд калимаҳои калидӣ. Агар наёбад — "Дигар" ё null.
 */
export function matchCategory<C extends { id: string; name: string }>(text: string, categories: C[]): C | null {
  const t = norm(text);
  if (t) {
    // 1) номи категория дар матн ё матн бо номи категория сар мешавад
    const byName = [...categories]
      .sort((a, b) => b.name.length - a.name.length)
      .find((c) => {
        const n = norm(c.name);
        return n.length >= 2 && (t.includes(n) || (t.split(/\s+/)[0].length >= 3 && n.startsWith(t.split(/\s+/)[0])));
      });
    if (byName) return byName;
    // 2) калимаҳои калидӣ — ғолиб калимаест, ки дар матн аз ҳама пештар омадааст ("такси то бозор" → Нақлиёт)
    let best: { c: C; pos: number } | null = null;
    for (const [catName, words] of Object.entries(KEYWORDS)) {
      const c = categories.find((x) => norm(x.name) === norm(catName));
      if (!c) continue;
      for (const w of words) {
        const pos = t.indexOf(norm(w));
        if (pos >= 0 && (!best || pos < best.pos)) best = { c, pos };
      }
    }
    if (best) return best.c;
  }
  return categories.find((c) => ['дигар', 'другое', 'прочее'].includes(norm(c.name))) ?? null;
}

/* ------------------------- Муқоиса, ҳафта, моҳ, ёдраскунӣ ------------------------- */

export function pctLabel(p: number | null, lang: Lang): string {
  if (p === null) return T[lang].newCat;
  return `${p > 0 ? '+' : ''}${p}%`;
}

/** Блоки муқоиса: хароҷот/даромад, тағйироти категорияҳо ва як маслиҳат */
export function comparisonBlock(
  cur: Summary,
  prev: Summary,
  changes: CategoryChange[],
  label: string,
  period: string,
  lang: Lang,
): string[] {
  const t = T[lang];
  const c = cur.viewCurrency;
  const lines = [
    `📊 <b>${label}</b>:`,
    `💸 ${t.expense}: ${fmt(prev.expense, c)} → <b>${fmt(cur.expense, c)}</b> (${pctLabel(pctChange(cur.expense, prev.expense), lang)})`,
    `💰 ${t.income}: ${fmt(prev.income, c)} → <b>${fmt(cur.income, c)}</b> (${pctLabel(pctChange(cur.income, prev.income), lang)})`,
  ];
  if (changes.length) {
    lines.push('', t.changesTitle);
    for (const ch of changes.slice(0, 3)) {
      lines.push(`• ${esc(ch.name === '—' ? '—' : ch.name)}: ${fmt(ch.prev, c)} → ${fmt(ch.cur, c)} (${pctLabel(ch.pct, lang)})`);
    }
    const up = changes.find((ch) => dec(ch.diff).gt(0));
    const down = changes.find((ch) => dec(ch.diff).lt(0) && ch.pct !== null);
    if (up) lines.push('', t.insightUp(up.name, up.pct, period));
    else if (down) lines.push('', t.insightDown(down.name, down.pct!, period));
  }
  return lines;
}

export interface PeriodCompare {
  cur: { summary: Summary; cats: CategoryShare[] };
  prev: { summary: Summary; cats: CategoryShare[] };
  changes: CategoryChange[];
}

export function weeklyMessage(from: string, to: string, d: PeriodCompare, lang: Lang): string {
  const t = T[lang];
  const s = d.cur.summary;
  const c = s.viewCurrency;
  const lines = [
    t.weeklyTitle(dayLabel(from, lang), dayLabel(to, lang)),
    '',
    `💰 ${t.income}: <b>${fmt(s.income, c)}</b>`,
    `💸 ${t.expense}: <b>${fmt(s.expense, c)}</b>`,
    `📈 ${t.net}: <b>${fmt(s.net, c, true)}</b>`,
  ];
  if (d.cur.cats.length) lines.push('', t.where, ...d.cur.cats.slice(0, 4).map((x) => `• ${esc(x.name)} — ${fmt(x.amount, c)} (${Math.round(Number(x.share))}%)`));
  lines.push('', ...comparisonBlock(s, d.prev.summary, d.changes, t.vsPrevWeek, t.periodWeek, lang));
  if (s.missingRates.length) lines.push('', t.missing(s.missingRates.join(', ')));
  return lines.join('\n');
}

const MONTH_NAMES: Record<Lang, string[]> = {
  tg: ['январ', 'феврал', 'март', 'апрел', 'май', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'],
  ru: ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
};
export const monthName = (key: string, lang: Lang) => `${MONTH_NAMES[lang][Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

export function monthlyReportMessage(monthKey: string, d: PeriodCompare, lang: Lang): string {
  const t = T[lang];
  const s = d.cur.summary;
  const c = s.viewCurrency;
  const lines = [
    t.monthlyTitle(monthName(monthKey, lang)),
    '',
    `💰 ${t.income}: <b>${fmt(s.income, c)}</b>`,
    `💸 ${t.expense}: <b>${fmt(s.expense, c)}</b>`,
    `📈 ${t.net}: <b>${fmt(s.net, c, true)}</b>`,
  ];
  if (d.cur.cats.length) lines.push('', t.where, ...d.cur.cats.slice(0, 5).map((x) => `• ${esc(x.name)} — ${fmt(x.amount, c)} (${Math.round(Number(x.share))}%)`));
  lines.push('', ...comparisonBlock(s, d.prev.summary, d.changes, t.vsPrevMonth, t.periodLastMonth, lang));
  if (s.missingRates.length) lines.push('', t.missing(s.missingRates.join(', ')));
  return lines.join('\n');
}

export interface ReminderItem {
  kind: 'tomorrow' | 'today' | 'overdue';
  direction: 'LENT' | 'BORROWED';
  name: string;
  amount: string; // аллакай формат шуда
  days?: number;
}

export function reminderMessage(items: ReminderItem[], lang: Lang): string {
  const t = T[lang];
  const order = { overdue: 0, today: 1, tomorrow: 2 } as const;
  const lines = [t.reminderTitle, ''];
  for (const i of [...items].sort((a, b) => order[a.kind] - order[b.kind])) {
    const lent = i.direction === 'LENT';
    if (i.kind === 'tomorrow') lines.push(lent ? t.dueTomorrowLent(i.name, i.amount) : t.dueTomorrowBorrowed(i.name, i.amount));
    else if (i.kind === 'today') lines.push(lent ? t.dueTodayLent(i.name, i.amount) : t.dueTodayBorrowed(i.name, i.amount));
    else lines.push(lent ? t.overdueLent(i.name, i.amount, i.days ?? 1) : t.overdueBorrowed(i.name, i.amount, i.days ?? 1));
  }
  return lines.join('\n');
}


/** Блоки маслиҳат: баҳо (A–D) ва 2–4 маслиҳат */
export function adviceBlock(a: { grade: Grade | null; savingsRate: number | null; tips: AdviceTip[] }, cur: CurrencyCode, lang: Lang): string[] {
  const t = T[lang];
  const lines = [t.adviceTitle];
  if (a.grade && a.savingsRate !== null) lines.push(t.adviceGrade(a.grade, a.savingsRate));
  for (const tip of a.tips.slice(0, 4)) {
    if (tip.kind === 'cut') lines.push(t.advTip.cut(tip.category, fmt(tip.save, cur)));
    else if (tip.kind === 'up') lines.push(t.advTip.up(tip.category, tip.pct));
    else if (tip.kind === 'down') lines.push(t.advTip.down(tip.category, tip.pct));
    else if (tip.kind === 'budgets') lines.push(t.advTip.budgets(tip.kept, tip.total));
    else if (tip.kind === 'negative') lines.push(t.advTip.negative(fmt(tip.gap, cur)));
    else if (tip.kind === 'great') lines.push(t.advTip.great());
    else if (tip.kind === 'noIncome') lines.push(t.advTip.noIncome());
  }
  return lines;
}


/* ------------------------------ 📩 Ёдраскунӣ ба қарздор ------------------------------ */

/** Рақами телефон барои wa.me (бе +). 9 рақам → 992… (Тоҷикистон) */
export function waPhone(phone: string | null | undefined): string | null {
  const d = (phone ?? '').replace(/\D/g, '');
  if (d.length === 9) return `992${d}`;
  return d.length >= 10 && d.length <= 15 ? d : null;
}

/** Матни мулоими ёдраскунӣ ба касе, ки аз шумо қарз гирифтааст */
export function debtorText(name: string, amount: string, lang: Lang, due?: string | null) {
  return lang === 'ru'
    ? `Здравствуйте, ${name}! Напоминаю про долг ${amount}${due ? ` (срок: ${due})` : ''}. Когда сможете вернуть? Спасибо 🙏`
    : `Салом, ${name}! Ёдрас мекунам: қарзи ${amount}${due ? ` (мӯҳлат: ${due})` : ''}. Кай баргардонида метавонед? Ташаккур 🙏`;
}

export function debtorButtons(text: string, phone: string | null | undefined, lang: Lang) {
  const row: { text: string; url: string }[] = [];
  const wa = waPhone(phone);
  if (wa) row.push({ text: 'WhatsApp', url: `https://wa.me/${wa}?text=${encodeURIComponent(text)}` });
  row.push({ text: lang === 'ru' ? 'Telegram' : 'Telegram', url: `https://t.me/share/url?url=${encodeURIComponent(' ')}&text=${encodeURIComponent(text)}` });
  return { inline_keyboard: [row] };
}
