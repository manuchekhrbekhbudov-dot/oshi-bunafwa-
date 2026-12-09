/** 🎁 Коди даъват аз пайванди /register?ref=CODE — то сабти ном нигоҳ дошта мешавад */
const KEY = 'hisob-ref';
export function captureRef() {
  try {
    const r = new URLSearchParams(location.search).get('ref');
    if (r && /^[A-Za-z0-9]{6,12}$/.test(r)) localStorage.setItem(KEY, r);
  } catch {
    /* холӣ */
  }
}
export function getRef(): string | undefined {
  try {
    return localStorage.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
}
