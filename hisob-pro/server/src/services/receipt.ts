/**
 * 🧾 Хондани чек аз сурат бо Claude (vision + structured outputs).
 * Калид: ANTHROPIC_API_KEY. Бе калид — функсия хомӯш.
 */
import Anthropic from '@anthropic-ai/sdk';

export interface ReceiptData {
  is_receipt: boolean;
  total: number | null;
  currency: 'TJS' | 'USD' | 'RUB' | null;
  merchant: string | null;
  date: string | null;
  category: string | null;
  items: { name: string; amount: number | null }[];
}

type Reader = (image: Buffer, mime: string, categories: string[]) => Promise<ReceiptData>;
let reader: Reader | null = null;
/** Барои тестҳо */
export function setReceiptReader(r: Reader | null) {
  reader = r;
}
export const receiptEnabled = () => !!process.env.ANTHROPIC_API_KEY || !!reader;

const MODEL = process.env.RECEIPT_MODEL || 'claude-opus-5-5';

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['is_receipt', 'total', 'currency', 'merchant', 'date', 'category', 'items'],
  properties: {
    is_receipt: { type: 'boolean', description: 'true if the image is a purchase receipt, invoice or bill' },
    total: { type: ['number', 'null'], description: 'Final amount paid (ИТОГ / ҶАМЪ / Total), as a number' },
    currency: { type: ['string', 'null'], enum: ['TJS', 'USD', 'RUB', null], description: 'сомонӣ/смн/с. = TJS' },
    merchant: { type: ['string', 'null'], description: 'Shop or company name' },
    date: { type: ['string', 'null'], description: 'Purchase date as YYYY-MM-DD' },
    category: { type: ['string', 'null'], description: 'Best matching category name from the provided list, exactly as written' },
    items: {
      type: 'array',
      description: 'Up to 15 purchased line items',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'amount'],
        properties: { name: { type: 'string' }, amount: { type: ['number', 'null'] } },
      },
    },
  },
} as const;

let client: Anthropic | null = null;

export async function readReceipt(image: Buffer, mime: string, categories: string[]): Promise<ReceiptData> {
  if (reader) return reader(image, mime, categories);
  client ??= new Anthropic();
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    // агар модел дархостро рад кунад — сервер худкор бо модели эҳтиётӣ такрор мекунад
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA as unknown as Record<string, unknown> } },
    system:
      'You read shop receipts from Tajikistan (Tajik, Russian or English). Extract the final total actually paid, the shop name, date and items. ' +
      'If the image is not a receipt or the total is unreadable, set is_receipt=false or total=null. Never guess numbers you cannot read.',
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mime as 'image/jpeg', data: image.toString('base64') } },
          { type: 'text', text: `Categories: ${categories.join(', ')}` },
        ],
      },
    ],
  });
  if (response.stop_reason === 'refusal') throw new Error('receipt: refused');
  if (response.stop_reason === 'max_tokens') throw new Error('receipt: truncated');
  const text = response.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new Error('receipt: empty response');
  const data = JSON.parse(text.text) as ReceiptData;
  data.items = (data.items ?? []).slice(0, 15);
  return data;
}

/** Маблағи ниҳоӣ (2 рақами даҳӣ) ё null */
export function receiptTotal(r: ReceiptData): string | null {
  if (!r.is_receipt || r.total === null || !Number.isFinite(r.total) || r.total <= 0 || r.total > 1e9) return null;
  return r.total.toFixed(2);
}
