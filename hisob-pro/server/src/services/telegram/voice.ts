/**
 * 🎤 Паёми овозӣ → сабт: «панҷоҳ сомонӣ нон» → 50 нон.
 * Нутқ ба матн: Groq Whisper (GROQ_API_KEY). Бе калид — функсия хомӯш.
 */
import type { QuickEntry } from './insights.js';

export const voiceEnabled = () => !!process.env.GROQ_API_KEY || !!transcriber;

type Transcriber = (audio: Buffer, filename: string) => Promise<string>;
let transcriber: Transcriber | null = null;
/** Барои тестҳо */
export function setTranscriber(t: Transcriber | null) {
  transcriber = t;
}

export async function transcribe(audio: Buffer, filename = 'voice.ogg'): Promise<string> {
  if (transcriber) return transcriber(audio, filename);
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('GROQ_API_KEY нест');
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(audio)]), filename);
  form.append('model', process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3');
  form.append('response_format', 'json');
  form.append('temperature', '0');
  // ишора ба модел: калимаҳои маъмул дар сабтҳо
  form.append('prompt', 'Панҷоҳ сомонӣ нон. Сад сомонӣ такси. Даромад се ҳазор маош. Пятьсот сомони продукты.');
  const res = await fetch(process.env.GROQ_API_URL || 'https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { text?: string };
  return (data.text ?? '').trim();
}

/* ----------------------------- Рақамҳо бо калима ----------------------------- */

const TJ: Record<string, string> = { 'қ': 'к', 'ғ': 'г', 'ҳ': 'х', 'ҷ': 'ч', 'ӣ': 'и', 'ӯ': 'у', 'ё': 'е' };
const norm = (s: string) => s.toLowerCase().replace(/[қғҳҷӣӯё]/g, (c) => TJ[c]!);

const NUM: Record<string, number> = {
  // тоҷикӣ (бо ҳарфҳои соддашуда)
  як: 1, ду: 2, се: 3, чор: 4, чахор: 4, панч: 5, шаш: 6, хафт: 7, хашт: 8, нух: 9, дах: 10,
  ездах: 11, дувоздах: 12, сенздах: 13, чордах: 14, понздах: 15, шонздах: 16, хабдах: 17, хаждах: 18, нуздах: 19,
  бист: 20, си: 30, чил: 40, панчох: 50, шаст: 60, хафтод: 70, хаштод: 80, навад: 90,
  сад: 100, яксад: 100, дусад: 200, сесад: 300, чорсад: 400, панчсад: 500, шашсад: 600, хафтсад: 700, хаштсад: 800, нухсад: 900,
  хазор: 1000, хозор: 1000,
  // русӣ
  ноль: 0, один: 1, одна: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10,
  одиннадцать: 11, двенадцать: 12, тринадцать: 13, четырнадцать: 14, пятнадцать: 15, шестнадцать: 16, семнадцать: 17, восемнадцать: 18, девятнадцать: 19,
  двадцать: 20, тридцать: 30, сорок: 40, пятьдесят: 50, шестьдесят: 60, семьдесят: 70, восемьдесят: 80, девяносто: 90,
  сто: 100, двести: 200, триста: 300, четыреста: 400, пятьсот: 500, шестьсот: 600, семьсот: 700, восемьсот: 800, девятьсот: 900,
  тысяча: 1000, тысячи: 1000, тысяч: 1000, тыща: 1000, тыщи: 1000,
};

/** Калимаи рақамӣ → қимат («бисту» → 20, «саду» → 100) */
function numWord(w: string): number | null {
  const n = norm(w);
  if (n in NUM) return NUM[n]!;
  // пайвандаки тоҷикӣ: бисту, саду, ҳазору, сию
  for (const suf of ['ву', 'ю', 'у', 'и']) {
    if (n.endsWith(suf) && n.slice(0, -suf.length) in NUM) return NUM[n.slice(0, -suf.length)]!;
  }
  return null;
}

/** «се ҳазору панҷсад нон» → «3500 нон», «двести пятьдесят такси» → «250 такси» */
export function wordsToNumbers(text: string): string {
  const tokens = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let total = 0;
  let cur = 0;
  let inNum = false;
  const flush = () => {
    if (inNum) out.push(String(total + cur));
    total = 0; cur = 0; inNum = false;
  };
  for (const tok of tokens) {
    const clean = tok.replace(/[.,!?;:«»"]+$/g, '');
    // «3 ҳазор» / «2 тысячи»
    const digit = /^\d+$/.test(clean) ? Number(clean) : null;
    const v = digit ?? numWord(clean);
    if (v === null) { flush(); out.push(tok); continue; }
    if (digit !== null && inNum && cur % 1000 !== 0) { flush(); }
    inNum = true;
    if (v === 1000) { cur = (cur || 1) * 1000; total += cur; cur = 0; }
    else cur += v;
  }
  flush();
  return out.join(' ');
}

const INCOME_WORDS = ['даромад', 'маош', 'доход', 'зарплата', 'зарплату', 'аванс', 'гирифтам', 'получил', 'получила', 'пришло', 'омад'];
const CURRENCY = /^(сомон[иӣ]?|сомонӣ|сомона|сомон|смн|сом|tjs|сомони|сомоний|рубл\w*|сум)$/i;
const FILLER = new Set(['барои', 'ба', 'за', 'на', 'дар', 'и', 'ва', 'потратил', 'потратила', 'харидам', 'купил', 'купила', 'додам', 'дадам', 'хароч', 'харочот', 'расход']);

/** Матни овозӣ → сабти зуд (ё null агар маблағ набошад) */
export function voiceToEntry(raw: string): QuickEntry | null {
  const text = wordsToNumbers(raw.replace(/[,]/g, ' ').replace(/(\d)\s+(\d{3})\b/g, '$1$2'));
  const words = text.split(/\s+/).map((w) => w.replace(/^[.,!?;:«»"]+|[.,!?;:«»"]+$/g, '')).filter(Boolean);
  const idx = words.findIndex((w) => /^\d+([.,]\d{1,2})?$/.test(w));
  if (idx < 0) return null;
  const amount = Number(words[idx]!.replace(',', '.'));
  if (!(amount > 0) || amount > 1e12) return null;
  const lower = words.map(norm);
  const income = lower.some((w) => INCOME_WORDS.map(norm).includes(w));
  const rest = words.filter((w, i) => i !== idx && !CURRENCY.test(w));
  while (rest.length && FILLER.has(norm(rest[0]!))) rest.shift();
  const note = rest.join(' ').trim();
  return { type: income ? 'INCOME' : 'EXPENSE', amount: amount.toFixed(2), text: note.slice(0, 200) };
}
