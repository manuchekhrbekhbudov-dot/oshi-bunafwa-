import { describe, expect, it } from 'vitest';
import { detectRecurring, type TxLite } from '../src/services/subscriptions.js';

const tx = (day: string, amount: number, note: string | null, cat = 'c1', name = 'Алоқа'): TxLite => ({
  occurredAt: new Date(`${day}T07:00:00Z`), amount, currency: 'TJS', categoryId: cat, categoryName: name, note, accountId: 'a1',
});

describe('🔍 ёфтани пардохтҳои такрорӣ', () => {
  it('интернет ҳар моҳ ~5-ум → пешниҳод; хӯроки ҳаррӯза ва як бор → не', () => {
    const list: TxLite[] = [
      tx('2026-09-05', 150, 'Интернет'), tx('2026-10-04', 150, 'интернет'), tx('2026-11-06', 155, 'Интернет 11'),
      // иҷора 2 моҳ
      tx('2026-10-01', 1500, 'Иҷора', 'c2', 'Хона'), tx('2026-11-02', 1500, 'Иҷора', 'c2', 'Хона'),
      // хӯрок ҳар рӯз
      ...[1, 2, 3, 4, 5].flatMap((d) => [tx(`2026-10-0${d}`, 20, 'нон', 'c3', 'Хӯрок'), tx(`2026-11-0${d}`, 20, 'нон', 'c3', 'Хӯрок')]),
      // маблағҳои хеле гуногун
      tx('2026-10-10', 100, 'Подарок', 'c4', 'Тӯҳфа'), tx('2026-11-10', 400, 'Подарок', 'c4', 'Тӯҳфа'),
      // як бор
      tx('2026-11-15', 300, 'Телефон', 'c5', 'Техника'),
    ];
    const s = detectRecurring(list);
    expect(s.map((x) => x.title)).toEqual(['Интернет 11', 'Иҷора']);
    expect(s[0]).toMatchObject({ amount: '150.00', dayOfMonth: 5, months: 3, categoryId: 'c1' });
    // аллакай ҳаст → пешниҳод намешавад
    expect(detectRecurring(list, [{ categoryId: 'c2', amount: 1500, title: 'Хона' }]).map((x) => x.title)).toEqual(['Интернет 11']);
  });
});

import { debtorButtons, waPhone } from '../src/services/telegram/insights.js';
describe('📩 ёдраскунӣ ба қарздор', () => {
  it('рақам ва тугмаҳо', () => {
    expect(waPhone('93 123 45 67')).toBe('992931234567');
    expect(waPhone('+992 93 123 4567')).toBe('992931234567');
    expect(waPhone('12')).toBeNull();
    const b = debtorButtons('Салом!', '931234567', 'tg').inline_keyboard[0];
    expect(b[0].url).toBe('https://wa.me/992931234567?text=%D0%A1%D0%B0%D0%BB%D0%BE%D0%BC!');
    expect(b[1].url).toContain('t.me/share/url');
    expect(debtorButtons('x', null, 'tg').inline_keyboard[0]).toHaveLength(1);
  });
});

import { parseKidCommand } from '../src/services/kids.js';
describe('👶 /kudak', () => {
  it('parse', () => {
    expect(parseKidCommand('Алӣ -20 шоколад')).toEqual({ name: 'Алӣ', amount: '-20.00', note: 'шоколад' });
    expect(parseKidCommand('Алӣ +50')).toEqual({ name: 'Алӣ', amount: '50.00', note: '' });
    expect(parseKidCommand('Модина 15,5 ручка')).toEqual({ name: 'Модина', amount: '-15.50', note: 'ручка' });
    expect(parseKidCommand('Алӣ')).toBeNull();
  });
});

import { rateAlertText } from '../src/services/rates.js';
describe('💱 матни огоҳии қурб', () => {
  it('тағйирот бо аломат ва фоиз', () => {
    const t = { source: 'nbt' as const, date: '2026-12-10', tjsPer: { TJS: '1', USD: '10.950000', RUB: '0.135000' } };
    const m = rateAlertText(t, { USD: '10.900000', RUB: '0.136000' }, 'tg');
    expect(m).toContain('1 USD = <b>10.95 смн</b> (+0.05, +0.46%)');
    expect(m).toContain('🔻 100 RUB = <b>13.50 смн</b> (-0.10, -0.74%)');
    expect(rateAlertText(t, null, 'ru')).toContain('Курс валют');
  });
});
