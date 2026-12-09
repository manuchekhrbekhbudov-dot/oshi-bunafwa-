/**
 * 🕌 Вақтҳои намоз барои Душанбе (ҳисоби астрономӣ, мазҳаби ҳанафӣ — асри дуюм).
 * Метавонад аз ҷадвали масҷиди маҳал чанд дақиқа фарқ кунад.
 */
import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';
import { formatInTimeZone } from 'date-fns-tz';
import { TZ } from '../lib/dates.js';
import { localClock, toMinutes } from './routines.js';

export const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type Prayer = (typeof PRAYERS)[number];
export const PRAYER_NAMES: Record<Prayer, { tg: string; ru: string; icon: string }> = {
  fajr: { tg: 'Бомдод', ru: 'Фаджр', icon: '🌄' },
  sunrise: { tg: 'Тулӯи офтоб', ru: 'Восход', icon: '☀️' },
  dhuhr: { tg: 'Пешин', ru: 'Зухр', icon: '🌞' },
  asr: { tg: 'Аср', ru: 'Аср', icon: '🌤' },
  maghrib: { tg: 'Шом', ru: 'Магриб', icon: '🌇' },
  isha: { tg: 'Хуфтан', ru: 'Иша', icon: '🌙' },
};

const DUSHANBE = new Coordinates(38.5598, 68.787);

/** Вақтҳо барои рӯзи 'yyyy-MM-dd' дар Душанбе → 'HH:mm' */
export function prayerTimes(day: string): Record<Prayer, string> {
  const [y, m, d] = day.split('-').map(Number);
  const params = CalculationMethod.MuslimWorldLeague();
  params.madhab = Madhab.Hanafi;
  const t = new PrayerTimes(DUSHANBE, new Date(y, m - 1, d), params);
  const f = (x: Date) => formatInTimeZone(x, TZ, 'HH:mm');
  return { fajr: f(t.fajr), sunrise: f(t.sunrise), dhuhr: f(t.dhuhr), asr: f(t.asr), maghrib: f(t.maghrib), isha: f(t.isha) };
}

/** Намози ҳозир барои ёдраскунӣ (аз вақташ то 10 дақиқа баъд), бе тулӯи офтоб */
export function prayerDue(now: Date, lastKey: string | null): { key: string; prayer: Prayer; time: string } | null {
  const c = localClock(now);
  const times = prayerTimes(c.day);
  for (const p of PRAYERS) {
    if (p === 'sunrise') continue;
    const late = c.minutes - toMinutes(times[p]);
    const key = `${c.day}:${p}`;
    if (late >= 0 && late <= 10 && lastKey !== key) return { key, prayer: p, time: times[p] };
  }
  return null;
}

/** Намози навбатӣ (барои ҳисобкунаки баръакс) */
export function nextPrayer(now: Date) {
  const c = localClock(now);
  const times = prayerTimes(c.day);
  for (const p of PRAYERS) if (toMinutes(times[p]) > c.minutes) return { prayer: p, time: times[p], inMinutes: toMinutes(times[p]) - c.minutes };
  return null;
}

export function prayerText(day: string, lang: 'tg' | 'ru') {
  const t = prayerTimes(day);
  const [, m, d] = day.split('-');
  return [
    `🕌 <b>${lang === 'ru' ? 'Время намаза' : 'Вақтҳои намоз'} — ${lang === 'ru' ? 'Душанбе' : 'Душанбе'}, ${d}.${m}</b>`,
    '',
    ...PRAYERS.map((p) => `${PRAYER_NAMES[p].icon} ${PRAYER_NAMES[p][lang]}: <b>${t[p]}</b>`),
    '',
    lang === 'ru' ? '<i>Ханафитский мазхаб. Возможна разница в несколько минут с мечетью.</i>' : '<i>Мазҳаби ҳанафӣ. Бо ҷадвали масҷид то чанд дақиқа фарқ шуданаш мумкин.</i>',
  ].join('\n');
}
