/**
 * 📴 Сабти бе интернет: хароҷот/даромад дар телефон нигоҳ дошта мешавад ва вақте интернет пайдо шуд,
 * худкор фиристода мешавад. Сервер бо clientId такрорро рад мекунад — сабт ҳеҷ гоҳ дукарата намешавад.
 */
import { api, ApiError } from './api';

const KEY = 'hisob-offline-q';
export interface QueuedTx { clientId: string; body: Record<string, unknown>; at: number }

export const newClientId = () => {
  try {
    return `c${crypto.randomUUID().replace(/-/g, '')}`.slice(0, 40);
  } catch {
    return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
  }
};

export function queue(): QueuedTx[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function save(q: QueuedTx[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(q));
  } catch {
    /* холӣ */
  }
  window.dispatchEvent(new CustomEvent('hisob-offline', { detail: q.length }));
}

export function enqueue(item: QueuedTx) {
  save([...queue().filter((x) => x.clientId !== item.clientId), item]);
}

let flushing = false;
/** Навбатро ба сервер мефиристад. Бармегардонад: чандто фиристода шуд */
export async function flushQueue(): Promise<number> {
  if (flushing || !navigator.onLine) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const item of queue()) {
      try {
        await api.post('/transactions', { ...item.body, clientId: item.clientId });
        sent++;
        save(queue().filter((x) => x.clientId !== item.clientId));
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) break; // ҳанӯз бе интернет
        if (e instanceof ApiError && e.status === 401) break; // аввал ворид шавед
        // маълумоти нодуруст (масалан ҳисоб нест шуд) — нигоҳ намедорем, то навбат баста нашавад
        save(queue().filter((x) => x.clientId !== item.clientId));
      }
    }
  } finally {
    flushing = false;
  }
  return sent;
}
