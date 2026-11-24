import { describe, expect, it } from 'vitest';

import {
  REFERRAL_BONUS_CREDITS,
  REFERRAL_CODE_ALPHABET,
  REFERRAL_CODE_LENGTH,
  generateReferralCode,
  isReferralCode,
  normalizeReferralCode,
} from './register';

describe('REFERRAL_BONUS_CREDITS', () => {
  it('равна 5 кредитам и остаётся целым числом', () => {
    expect(REFERRAL_BONUS_CREDITS).toBe(5);
    expect(Number.isInteger(REFERRAL_BONUS_CREDITS)).toBe(true);
    expect(REFERRAL_BONUS_CREDITS).toBeGreaterThan(0);
  });
});

describe('generateReferralCode', () => {
  it('даёт ровно 8 символов из алфавита A–Z0–9', () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateReferralCode();

      expect(code).toHaveLength(REFERRAL_CODE_LENGTH);
      expect(code).toMatch(/^[A-Z0-9]{8}$/);
    }
  });

  it('никогда не выдаёт строчных букв и символов вне алфавита', () => {
    const allowed = new Set(REFERRAL_CODE_ALPHABET.split(''));
    const outside = new Set<string>();

    for (let i = 0; i < 500; i += 1) {
      for (const character of generateReferralCode()) {
        if (!allowed.has(character)) {
          outside.add(character);
        }
      }
    }

    expect([...outside]).toEqual([]);
  });

  it('использует весь алфавит: ни одна буква не выпадает навсегда', () => {
    // 5000 кодов × 8 символов = 40000 выбросов. Шанс ни разу не вытащить
    // конкретный символ из 36 был бы равен (35/36)^40000 — то есть нулю.
    const seen = new Set<string>();
    for (let i = 0; i < 5000; i += 1) {
      for (const character of generateReferralCode()) {
        seen.add(character);
      }
    }

    expect(seen.size).toBe(REFERRAL_CODE_ALPHABET.length);
  });

  it('разные вызовы дают разные коды', () => {
    const codes = new Set<string>();
    for (let i = 0; i < 2000; i += 1) {
      codes.add(generateReferralCode());
    }

    // 2000 кодов из 36^8 ≈ 2,8 трлн вариантов: совпадение было бы новостью.
    expect(codes.size).toBe(2000);
  });
});

describe('normalizeReferralCode', () => {
  it('обреза пробелы и поднимает регистр', () => {
    expect(normalizeReferralCode('  ab12cd34 ')).toBe('AB12CD34');
  });

  it('null и undefined превращает в пустую строку, а не в «undefined»', () => {
    expect(normalizeReferralCode(null)).toBe('');
    expect(normalizeReferralCode(undefined)).toBe('');
    expect(normalizeReferralCode('')).toBe('');
  });

  it('чужие символы не выбрасывает — решает isReferralCode', () => {
    expect(normalizeReferralCode('ab-12_cd')).toBe('AB-12_CD');
  });
});

describe('isReferralCode', () => {
  it('принимает код из 8 символов A–Z0–9, включая строчный ввод', () => {
    expect(isReferralCode('AB12CD34')).toBe(true);
    expect(isReferralCode('ab12cd34')).toBe(true);
    expect(isReferralCode('  AB12CD34  ')).toBe(true);
  });

  it('отклоняет другую длину', () => {
    expect(isReferralCode('AB12CD3')).toBe(false);
    expect(isReferralCode('AB12CD345')).toBe(false);
    expect(isReferralCode('')).toBe(false);
  });

  it('отклоняет символы вне алфавита', () => {
    expect(isReferralCode('AB12CD-4')).toBe(false);
    expect(isReferralCode('АБ12CD34')).toBe(false);
    expect(isReferralCode('AB12 CD34')).toBe(false);
    expect(isReferralCode('ref=AB12CD34')).toBe(false);
  });

  it('не считает кодом отсутствие кода', () => {
    expect(isReferralCode(null)).toBe(false);
    expect(isReferralCode(undefined)).toBe(false);
  });
});
