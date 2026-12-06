/**
 * Telegram Mini App: сайт дар дохили Telegram кушода мешавад ва корбар бе парол ворид мешавад.
 * Telegram ба сайт «initData»-и имзошуда медиҳад; имзоро бо токени бот месанҷем:
 *   secret = HMAC_SHA256("WebAppData", botToken); hash = HMAC_SHA256(secret, data_check_string)
 */
import crypto from 'node:crypto';

export function verifyInitData(initData: string, botToken: string, maxAgeSec = 86_400, now = Date.now()) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null;
  params.delete('hash');
  const check = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = crypto.createHmac('sha256', secret).update(check).digest('hex');
  if (!crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(hash.toLowerCase(), 'hex'))) return null;
  const authDate = Number(params.get('auth_date'));
  if (!authDate || now / 1000 - authDate > maxAgeSec) return null;
  try {
    const user = JSON.parse(params.get('user') ?? 'null') as { id?: number; first_name?: string; username?: string } | null;
    if (!user?.id) return null;
    return { telegramId: String(user.id), user };
  } catch {
    return null;
  }
}

/** Барои тестҳо: initData-и дуруст месозад */
export function signInitData(fields: Record<string, string>, botToken: string) {
  const params = new URLSearchParams(fields);
  const check = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  params.set('hash', crypto.createHmac('sha256', secret).update(check).digest('hex'));
  return params.toString();
}
