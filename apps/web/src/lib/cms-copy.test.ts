import { describe, expect, it } from 'vitest';

import { getCmsCopy, type CmsCopy } from './cms-copy';

/** Все ключи, которые UI-компонент должен найти. */
const REQUIRED_KEYS: Array<keyof CmsCopy> = [
  'heading',
  'lead',
  'articleLabel',
  'articlePlaceholder',
  'credentialLabel',
  'credentialPlaceholder',
  'publishCta',
  'publishingCta',
  'successTitle',
  'successLinkLabel',
  'errorBanner',
  'errors',
];

const REQUIRED_ERROR_KEYS: Array<keyof CmsCopy['errors']> = [
  'unauthorized',
  'notFound',
  'revoked',
  'badProvider',
  'url',
  'wp_auth',
  'timeout',
  'network',
  'other',
];

describe('getCmsCopy', () => {
  it('en — все ключи присутствуют и не пусты', () => {
    const copy = getCmsCopy('en');
    for (const key of REQUIRED_KEYS) {
      const value = copy[key];
      expect(value, `key "${key}"`).toBeDefined();
      if (key === 'errors') {
        for (const errKey of REQUIRED_ERROR_KEYS) {
          expect((value as CmsCopy['errors'])[errKey], `error key "${errKey}"`).toBeTruthy();
        }
      } else {
        expect(String(value), `key "${key}"`).not.toBe('');
      }
    }
  });

  it('ru — все ключи присутствуют и не пусты', () => {
    const copy = getCmsCopy('ru');
    for (const key of REQUIRED_KEYS) {
      const value = copy[key];
      expect(value, `key "${key}"`).toBeDefined();
      if (key === 'errors') {
        for (const errKey of REQUIRED_ERROR_KEYS) {
          expect((value as CmsCopy['errors'])[errKey], `error key "${errKey}"`).toBeTruthy();
        }
      } else {
        expect(String(value), `key "${key}"`).not.toBe('');
      }
    }
  });

  it('en и ru различаются (перевод сделан)', () => {
    const en = getCmsCopy('en');
    const ru = getCmsCopy('ru');
    expect(en.heading).not.toBe(ru.heading);
    expect(en.publishCta).not.toBe(ru.publishCta);
  });

  it('неизвестный locale → en (фолбэк)', () => {
    // @ts-expect-error — специально тестируем невалидный вход
    const copy = getCmsCopy('fr');
    expect(copy.heading).toBe(getCmsCopy('en').heading);
  });
});
