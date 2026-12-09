/**
 * 🥗 AI-и саломатӣ: «Ин хӯрок/ранги маснуӣ зарар дорад?»
 * Савол (матн) ва/ё сурати маҳсулот (таркиб, этикетка) → баҳо: бехатар / эҳтиёт / хатарнок.
 * Калид: ANTHROPIC_API_KEY. Бе калид — функсия хомӯш.
 */
import Anthropic from '@anthropic-ai/sdk';

export type Verdict = 'safe' | 'caution' | 'danger' | 'info';

export interface FoodCheck {
  verdict: Verdict;
  title: string;
  summary: string;
  items: { name: string; code: string | null; risk: 'low' | 'medium' | 'high'; why: string }[];
  advice: string[];
  see_doctor: boolean;
  /** Тахминан ккал (табақ дар сурат ё тамоми рӯз); null — агар маълум набошад */
  calories: number | null;
}

export interface FoodInput {
  text?: string;
  image?: { data: Buffer; mime: string };
  lang: 'tg' | 'ru';
  /** 'diary' — тамоми рӯзи хӯрокро баҳо медиҳад */
  mode?: 'question' | 'diary';
}

type Checker = (input: FoodInput) => Promise<FoodCheck>;
let checker: Checker | null = null;
/** Барои тестҳо */
export function setFoodChecker(c: Checker | null) {
  checker = c;
}
export const foodEnabled = () => !!process.env.ANTHROPIC_API_KEY || !!checker;

const MODEL = process.env.FOOD_MODEL || 'claude-opus-5-5';

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['verdict', 'title', 'summary', 'items', 'advice', 'see_doctor', 'calories'],
  properties: {
    verdict: {
      type: 'string',
      enum: ['safe', 'caution', 'danger', 'info'],
      description: 'safe = fine to eat normally; caution = limit / avoid for some people; danger = better avoid; info = general question without a food verdict',
    },
    title: { type: 'string', description: 'Very short headline, max 8 words, e.g. "Хатарнок — кӯшиш кунед нахӯред"' },
    summary: { type: 'string', description: '2-4 short, simple sentences for an ordinary person' },
    items: {
      type: 'array',
      description: 'Notable ingredients / additives (max 10), most harmful first. Empty if not applicable.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'code', 'risk', 'why'],
        properties: {
          name: { type: 'string' },
          code: { type: ['string', 'null'], description: 'E-number if any, e.g. "E129"' },
          risk: { type: 'string', enum: ['low', 'medium', 'high'] },
          why: { type: 'string', description: 'One short sentence' },
        },
      },
    },
    advice: { type: 'array', items: { type: 'string' }, description: '1-4 short practical tips (healthier alternative, how much is ok, who should avoid)' },
    calories: {
      type: ['integer', 'null'],
      description: 'Estimated total kcal of the food in the photo/question (a typical portion), or of the whole day in diary mode; null if not about a concrete meal',
    },
    see_doctor: { type: 'boolean', description: 'true if symptoms or a medical condition are mentioned that need a doctor' },
  },
} as const;

const SYSTEM = (lang: 'tg' | 'ru') =>
  'You are the friendly health & food-safety helper inside HISOB PRO, a personal app used in Tajikistan. ' +
  'The user asks about food, drinks, snacks, artificial colours, E-number additives, sugar, salt, energy drinks, etc., ' +
  'or sends a photo of a product, its ingredient list (Russian/Tajik/English) or a meal. ' +
  'Judge using mainstream evidence (WHO, EFSA, national food agencies). Be honest and direct: if something is genuinely harmful ' +
  '(e.g. trans fats, very high sugar for children, azo dyes like E102/E110/E122/E124/E129 linked to hyperactivity in children, ' +
  'nitrites in processed meat, energy drinks for teens), say clearly "better avoid / try not to eat it" and explain why. ' +
  'Do not exaggerate: additives that are considered safe should be called safe. Mention who should be extra careful ' +
  '(children, pregnant women, allergies, diabetes). Never diagnose; if the user describes symptoms, set see_doctor=true and advise a doctor. ' +
  'If the photo shows a meal or a packaged product, estimate its calories (typical portion) in "calories" and mention portion size in the summary. ' +
  'If the photo is unreadable or not food, say so with verdict "info". ' +
  (lang === 'ru'
    ? 'Answer in simple Russian.'
    : 'Answer in simple Tajik (Cyrillic script). Use everyday words; keep E-numbers and product names as they are.');

const DIARY =
  ' MODE: DAILY FOOD DIARY. The user lists what they ate today with times (and maybe today\'s purchases from their expenses — use them only as hints). ' +
  'Judge the WHOLE DAY. verdict: "safe" = mostly healthy day; "caution" = some junk/sugar but not a lot; ' +
  '"danger" = a lot of harmful food (several sugary drinks, energy drinks, fast food, chips, processed meat, sweets with artificial colours, very late heavy meals). ' +
  'items: every food/drink eaten, name prefixed with its time like "13:00 — Кола" (no time → just the name), risk per item, why = one short sentence; for harmful items say plainly not to eat it. ' +
  'title: short verdict for the day. advice: concrete tips for tomorrow (what to replace with what). Be encouraging when the day was good.';

let client: Anthropic | null = null;

export async function checkFood(input: FoodInput): Promise<FoodCheck> {
  if (checker) return checker(input);
  client ??= new Anthropic();
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (input.image)
    content.push({ type: 'image', source: { type: 'base64', media_type: input.image.mime as 'image/jpeg', data: input.image.data.toString('base64') } });
  content.push({
    type: 'text',
    text: input.text?.trim() || (input.lang === 'ru' ? 'Это вредно? Можно ли это есть?' : 'Ин зарар дорад? Хӯрдан мумкин аст?'),
  });
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA as unknown as Record<string, unknown> } },
    system: SYSTEM(input.lang) + (input.mode === 'diary' ? DIARY : ''),
    messages: [{ role: 'user', content }],
  });
  if (response.stop_reason === 'refusal') throw new Error('food: refused');
  if (response.stop_reason === 'max_tokens') throw new Error('food: truncated');
  const text = response.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new Error('food: empty response');
  return normalize(JSON.parse(text.text) as FoodCheck);
}

export function normalize(r: FoodCheck): FoodCheck {
  const verdicts: Verdict[] = ['safe', 'caution', 'danger', 'info'];
  return {
    verdict: verdicts.includes(r.verdict) ? r.verdict : 'info',
    title: String(r.title ?? '').slice(0, 120),
    summary: String(r.summary ?? '').slice(0, 1200),
    items: (r.items ?? []).slice(0, 10).map((i) => ({
      name: String(i.name).slice(0, 80),
      code: i.code ? String(i.code).slice(0, 12) : null,
      risk: (['low', 'medium', 'high'] as const).includes(i.risk) ? i.risk : 'low',
      why: String(i.why ?? '').slice(0, 300),
    })),
    advice: (r.advice ?? []).slice(0, 4).map((a) => String(a).slice(0, 300)),
    see_doctor: !!r.see_doctor,
    calories: typeof r.calories === 'number' && Number.isFinite(r.calories) && r.calories > 0 && r.calories < 20000 ? Math.round(r.calories) : null,
  };
}

const ICON: Record<Verdict, string> = { safe: '✅', caution: '⚠️', danger: '⛔', info: '💡' };
const RISK: Record<'low' | 'medium' | 'high', string> = { low: '🟢', medium: '🟡', high: '🔴' };

/** Матн барои Telegram (HTML) */
export function foodToTelegram(r: FoodCheck, lang: 'tg' | 'ru', esc: (s: string) => string): string {
  const lines = [`${ICON[r.verdict]} <b>${esc(r.title)}</b>`, '', esc(r.summary)];
  if (r.calories) lines.push('', `🔥 ${lang === 'ru' ? 'Калории' : 'Калория'}: <b>~${r.calories} ${lang === 'ru' ? 'ккал' : 'ккал'}</b>`);
  if (r.items.length) {
    lines.push('');
    for (const i of r.items) lines.push(`${RISK[i.risk]} <b>${esc(i.name)}</b>${i.code ? ` (${esc(i.code)})` : ''} — ${esc(i.why)}`);
  }
  if (r.advice.length) {
    lines.push('', lang === 'ru' ? '💬 <b>Совет:</b>' : '💬 <b>Маслиҳат:</b>');
    for (const a of r.advice) lines.push(`• ${esc(a)}`);
  }
  if (r.see_doctor) lines.push('', lang === 'ru' ? '🩺 Обратитесь к врачу.' : '🩺 Ба духтур муроҷиат кунед.');
  lines.push('', lang === 'ru' ? '<i>AI-подсказка, не заменяет врача.</i>' : '<i>Маслиҳати AI — ҷои духтурро намегирад.</i>');
  return lines.join('\n');
}
