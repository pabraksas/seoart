/**
 * Юнит-тесты `credential-copy.ts`: en/ru наборы полные, ключи совпадают,
 * `getCredentialCopy` выбирает верный язык.
 */

import { describe, expect, it } from 'vitest';

import { getCredentialCopy } from './credential-copy';

/** Рекурсивный набор всех строковых ключей (вложенность ≤ 2 уровня). */
function keysOf(value: object, prefix = ''): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(value)) {
    const path = prefix === '' ? k : `${prefix}.${k}`;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      out.push(...keysOf(v, path));
    } else {
      out.push(path);
    }
  }
  return out.sort();
}

describe('getCredentialCopy', () => {
  it('en и ru имеют одинаковый набор ключей', () => {
    expect(keysOf(getCredentialCopy('en'))).toEqual(keysOf(getCredentialCopy('ru')));
  });

  it('en ≠ ru: тексты отличаются', () => {
    const en = getCredentialCopy('en');
    const ru = getCredentialCopy('ru');
    expect(en.heading).not.toBe(ru.heading);
    expect(en.addCta).not.toBe(ru.addCta);
  });

  it('все значения — непустые строки', () => {
    for (const locale of ['en', 'ru'] as const) {
      const copy = getCredentialCopy(locale);
      const walk = (v: unknown): void => {
        if (v === null || typeof v === 'object') {
          for (const item of Object.values(v as Record<string, unknown>)) {
            walk(item);
          }
          return;
        }
        expect(typeof v).toBe('string');
        expect((v as string).length).toBeGreaterThan(0);
      };
      walk(copy);
    }
  });

  it('ошибки: все 6 кодов заданы в обоих языках', () => {
    for (const locale of ['en', 'ru'] as const) {
      const errors = getCredentialCopy(locale).errors;
      expect(Object.keys(errors).sort()).toEqual(
        ['alreadyRevoked', 'name', 'notFound', 'provider', 'secret', 'unauthorized'],
      );
    }
  });
});
