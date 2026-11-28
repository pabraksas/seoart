import { describe, expect, it } from 'vitest';

import { getScheduleCopy, type ScheduleErrorCode, type ScheduleCopy } from './schedule-copy';

const LOCALES = ['en', 'ru'] as const;

function flatKeys(value: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [key, entry] of Object.entries(value)) {
    const full = prefix === '' ? key : `${prefix}.${key}`;
    if (entry !== null && typeof entry === 'object' && !Array.isArray(entry)) {
      keys.push(...flatKeys(entry as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}

describe('getScheduleCopy', () => {
  it('возвращает объект с заголовком и CTA для обоих языков', () => {
    for (const locale of LOCALES) {
      const copy = getScheduleCopy(locale);
      expect(copy.heading).toBeTruthy();
      expect(copy.saveCta).toBeTruthy();
      expect(copy.savingCta).toBeTruthy();
    }
  });

  it('en и ru имеют одинаковые ключи', () => {
    const en = getScheduleCopy('en');
    const ru = getScheduleCopy('ru');
    expect(flatKeys(ru as unknown as Record<string, unknown>)).toEqual(
      flatKeys(en as unknown as Record<string, unknown>),
    );
  });

  it('объект ошибок одинаков по ключам в en и ru', () => {
    const en = getScheduleCopy('en');
    const ru = getScheduleCopy('ru');
    expect(Object.keys(ru.errors).sort()).toEqual(Object.keys(en.errors).sort());
  });

  it('каждый ключ ошибок в en и ru не пустой', () => {
    for (const locale of LOCALES) {
      const copy = getScheduleCopy(locale);
      for (const value of Object.values(copy.errors)) {
        expect(value.length).toBeGreaterThan(0);
      }
    }
  });

  it('все коды ScheduleErrorCode присутствуют в errors', () => {
    const codes: ScheduleErrorCode[] = [
      'body',
      'unauthorized',
      'notFound',
      'postsPerWeek',
      'preferredWeekday',
      'preferredHour',
      'timezone',
    ];
    for (const locale of LOCALES) {
      const copy: ScheduleCopy = getScheduleCopy(locale);
      for (const code of codes) {
        expect(copy.errors[code], `${locale}/${code}`).toBeTruthy();
      }
    }
  });

  it('не содержит неиспользуемых ключей ошибок', () => {
    const codes: ScheduleErrorCode[] = [
      'body',
      'unauthorized',
      'notFound',
      'postsPerWeek',
      'preferredWeekday',
      'preferredHour',
      'timezone',
    ];
    for (const locale of LOCALES) {
      const copy = getScheduleCopy(locale);
      expect(Object.keys(copy.errors).sort()).toEqual(codes.slice().sort());
    }
  });
});
