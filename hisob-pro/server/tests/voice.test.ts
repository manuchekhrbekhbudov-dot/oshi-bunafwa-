import { describe, expect, it } from 'vitest';
import { voiceToEntry, wordsToNumbers } from '../src/services/telegram/voice.js';

describe('🎤 овоз → сабт', () => {
  it('рақамҳо бо калима', () => {
    expect(wordsToNumbers('панҷоҳ сомонӣ нон')).toBe('50 сомонӣ нон');
    expect(wordsToNumbers('бисту панҷ такси')).toBe('25 такси');
    expect(wordsToNumbers('се ҳазору панҷсад иҷора')).toBe('3500 иҷора');
    expect(wordsToNumbers('яксаду бист')).toBe('120');
    expect(wordsToNumbers('сиву панҷ')).toBe('35');
    expect(wordsToNumbers('чилу ҳашт')).toBe('48');
    expect(wordsToNumbers('двести пятьдесят такси')).toBe('250 такси');
    expect(wordsToNumbers('две тысячи триста')).toBe('2300');
    expect(wordsToNumbers('3 ҳазор маош')).toBe('3000 маош');
  });

  it('матн → сабт', () => {
    expect(voiceToEntry('Панҷоҳ сомонӣ нон.')).toEqual({ type: 'EXPENSE', amount: '50.00', text: 'нон' });
    expect(voiceToEntry('Нон панҷоҳ сомонӣ')).toEqual({ type: 'EXPENSE', amount: '50.00', text: 'Нон' });
    expect(voiceToEntry('Даромад се ҳазор маош')).toEqual({ type: 'INCOME', amount: '3000.00', text: 'Даромад маош' });
    expect(voiceToEntry('Потратил 200 сомони на такси')).toEqual({ type: 'EXPENSE', amount: '200.00', text: 'такси' });
    expect(voiceToEntry('Зарплата 5 000')).toMatchObject({ type: 'INCOME', amount: '5000.00' });
    expect(voiceToEntry('салом чӣ хел')).toBeNull();
  });
});
