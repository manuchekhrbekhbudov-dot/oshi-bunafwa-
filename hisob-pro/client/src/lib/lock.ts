/** Ҳолати қулфи барнома дар ин ҷадвал (tab) */
const KEY = 'hisob-unlocked';
export const LOCK_AFTER_MS = 2 * 60_000;

export function markUnlocked() {
  try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ }
}
export function clearUnlocked() {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}
export function isUnlocked() {
  try { return !!sessionStorage.getItem(KEY); } catch { return false; }
}
