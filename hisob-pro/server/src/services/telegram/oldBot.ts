/**
 * 🔄 Гузариш ба боти нав. Агар OLD_TELEGRAM_BOT_TOKEN гузошта шавад:
 *  1) ба ҳамаи корбарони пайваст як бор аз боти кӯҳна хабар меравад: «акнун боти нав — @…»;
 *  2) ҳар кас, ки баъд ба боти кӯҳна нависад, ҳамон хабарро бо тугма мегирад.
 * Ҳисобҳо иваз намешаванд — chat_id дар ҳар ду бот якхела аст; танҳо боти навро Start кардан лозим.
 */
import crypto from 'node:crypto';
import { prisma } from '../../lib/prisma.js';
import { getSetting, setSetting } from '../registration.js';
import { botUsername, telegramToken } from './transport.js';

export const oldBotToken = () => {
  const t = process.env.OLD_TELEGRAM_BOT_TOKEN?.trim() || '';
  return t && t !== telegramToken() ? t : '';
};
const apiBase = () => (process.env.TELEGRAM_API_URL?.trim() || 'https://api.telegram.org').replace(/\/$/, '');
const hash = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
export const oldBotSecret = () => hash(`hisob-old-webhook:${oldBotToken()}`).slice(0, 48);

type Caller = (method: string, body: Record<string, unknown>) => Promise<unknown>;
let caller: Caller | null = null;
/** Барои тестҳо */
export function setOldBotCaller(c: Caller | null) {
  caller = c;
}
async function oldCall(method: string, body: Record<string, unknown>) {
  if (caller) return caller(method, body);
  const res = await fetch(`${apiBase()}/bot${oldBotToken()}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: unknown; description?: string };
  if (!data.ok) throw new Error(`old bot ${method}: ${data.description ?? res.status}`);
  return data.result;
}

function moveMessage(newBot: string, lang: 'tg' | 'ru') {
  const url = `https://t.me/${newBot}?start=moved`;
  return {
    text:
      lang === 'ru'
        ? `🔄 <b>У Ganj новый бот!</b>\n\nТеперь все сообщения приходят от @${newBot}.\nНажмите кнопку ниже и затем <b>«Start»</b> — ваш аккаунт и все данные остаются прежними.\n\nЭтот бот больше не работает.`
        : `🔄 <b>Боти Ganj нав шуд!</b>\n\nАкнун ҳамаи паёмҳо аз @${newBot} меоянд.\nТугмаи поёнро пахш кунед ва баъд <b>«Start»</b>-ро — ҳисоб ва ҳамаи маълумоти шумо ҳамон аст.\n\nИн бот дигар кор намекунад.`,
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: [[{ text: lang === 'ru' ? `➡️ Открыть @${newBot}` : `➡️ Кушодани @${newBot}`, url }]] },
  };
}

async function langOfChat(chatId: string): Promise<'tg' | 'ru'> {
  const link = await prisma.telegramLink.findUnique({ where: { chatId }, select: { user: { select: { language: true } } } });
  if (link) return link.user.language === 'ru' ? 'ru' : 'tg';
  const fam = await prisma.familyMember.findUnique({ where: { chatId }, select: { owner: { select: { language: true } } } });
  return fam?.owner.language === 'ru' ? 'ru' : 'tg';
}

/** Ба ҳама як бор (барои ҳар токени кӯҳна) */
export async function broadcastMove(delayMs = 40) {
  if (!oldBotToken()) return { sent: 0, skipped: true as const };
  const newBot = await botUsername();
  if (!newBot) return { sent: 0, skipped: true as const };
  const key = `oldbot:moved:${hash(oldBotToken()).slice(0, 16)}`;
  if (await getSetting(key)) return { sent: 0, skipped: true as const };
  await setSetting(key, new Date().toISOString()); // пеш аз фиристодан — то ҳангоми рестарт такрор нашавад
  const links = await prisma.telegramLink.findMany({ select: { chatId: true } });
  const fam = await prisma.familyMember.findMany({ where: { chatId: { not: null } }, select: { chatId: true } });
  const chats = [...new Set([...links.map((l) => l.chatId), ...fam.map((f) => f.chatId!)])];
  let sent = 0;
  for (const chatId of chats) {
    await oldCall('sendMessage', { chat_id: chatId, ...moveMessage(newBot, await langOfChat(chatId)) }).then(
      () => sent++,
      () => undefined, // ботро баста бошад — мегузарем
    );
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
  }
  return { sent, total: chats.length, skipped: false as const };
}

/** Ҳангоми оғози сервер */
export async function setupOldBot(publicUrl: string) {
  if (!oldBotToken() || !/^https:\/\//.test(publicUrl)) return false;
  await oldCall('setWebhook', { url: `${publicUrl.replace(/\/$/, '')}/api/telegram/old-webhook`, secret_token: oldBotSecret(), allowed_updates: ['message', 'callback_query'] });
  await oldCall('setMyCommands', { commands: [] }).catch(() => undefined);
  await oldCall('setChatMenuButton', { menu_button: { type: 'commands' } }).catch(() => undefined);
  const r = await broadcastMove();
  return r;
}

interface OldUpdate {
  message?: { chat?: { id: number; type: string } };
  callback_query?: { id: string; message?: { chat?: { id: number; type: string } } };
}
/** Ҳар паём ба боти кӯҳна → «ба боти нав гузаред» */
export async function handleOldUpdate(u: OldUpdate) {
  if (u.callback_query) await oldCall('answerCallbackQuery', { callback_query_id: u.callback_query.id }).catch(() => undefined);
  const chat = u.message?.chat ?? u.callback_query?.message?.chat;
  if (!chat || chat.type !== 'private') return;
  const newBot = await botUsername();
  if (!newBot) return;
  const chatId = String(chat.id);
  await oldCall('sendMessage', { chat_id: chatId, ...moveMessage(newBot, await langOfChat(chatId)) }).catch(() => undefined);
}
