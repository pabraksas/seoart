import { describe, expect, it } from 'vitest';

import { COUNTDOWN_LOCALES, getCountdownCopy, type CountdownCopy } from './countdown-copy';

/** Плоский список ключей — чтобы сравнение en/ru было по всем вложенностям. */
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

const ALL_KEYS = [
  'nextArticleLabel',
  'nextTickLabel',
  'notScheduled',
  'slotArrived',
  'tickOverdue',
  'noTickData',
  'lessThanMinute',
  'in',
  'units.days',
  'units.hours',
  'units.minutes',
];

describe('getCountdownCopy', () => {
  it('каждая локаль заполнена непустыми строками', () => {
    for (const locale of COUNTDOWN_LOCALES) {
      const copy = getCountdownCopy(locale);
      for (const key of ALL_KEYS) {
        const [group, leaf] = key.split('.');
        const value =
          leaf === undefined
            ? (copy as unknown as Record<string, unknown>)[key]
            : (copy[group as keyof CountdownCopy] as unknown as Record<string, unknown>)[leaf];
        expect(typeof value, `${locale}.${key}`).toBe('string');
        expect((value as string).trim(), `${locale}.${key}`).not.toBe('');
      }
    }
  });

  it('en и ru имеют одинаковые ключи', () => {
    const en = getCountdownCopy('en') as unknown as Record<string, unknown>;
    const ru = getCountdownCopy('ru') as unknown as Record<string, unknown>;
    expect(flatKeys(ru)).toEqual(flatKeys(en));
    expect(flatKeys(en).sort()).toEqual([...ALL_KEYS].sort());
  });

  it('en и ru различаются текстом хотя бы в одной строке', () => {
    expect(getCountdownCopy('en').nextArticleLabel).not.toBe(
      getCountdownCopy('ru').nextArticleLabel,
    );
  });

  it('подписи единиц короткие: они встают после числа', () => {
    for (const locale of COUNTDOWN_LOCALES) {
      const { units } = getCountdownCopy(locale);
      for (const label of [units.days, units.hours, units.minutes]) {
        expect(label.length).toBeLessThanOrEqual(5);
      }
    }
  });

  it('состояние «слот наступил» — законченная фраза, а не предлог', () => {
    // Фраза подставляется вместо отсчёта, поэтому не должна требовать «через …»:
    // предлог + пробел внутри неё означал бы оборванный текст на странице.
    for (const locale of COUNTDOWN_LOCALES) {
      const copy = getCountdownCopy(locale);
      expect(copy.slotArrived).not.toContain(`${copy.in} `);
      expect(copy.slotArrived.split(' ').length).toBeGreaterThan(2);
    }
  });
});
