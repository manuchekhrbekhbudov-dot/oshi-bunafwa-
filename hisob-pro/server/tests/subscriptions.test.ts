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
