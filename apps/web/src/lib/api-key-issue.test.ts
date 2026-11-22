import { describe, expect, it } from 'vitest';

import {
  API_KEY_PREFIX,
  DISPLAY_PREFIX_LENGTH,
  generateApiKey,
  isValidKeyName,
} from './api-key-issue';
import { hashApiKey } from './api-key';

describe('generateApiKey', () => {
  it('начинается с префикса sb_live_', () => {
    const { key } = generateApiKey();
    expect(key.startsWith(API_KEY_PREFIX)).toBe(true);
  });

  it('имеет длину префикса + 32 hex-символа', () => {
    const { key } = generateApiKey();
    expect(key.length).toBe(API_KEY_PREFIX.length + 32);
    expect(key.slice(API_KEY_PREFIX.length)).toMatch(/^[0-9a-f]{32}$/);
  });

  it('даёт уникальный ключ при каждом вызове', () => {
    const first = generateApiKey();
    const second = generateApiKey();
    expect(first.key).not.toBe(second.key);
    expect(first.hash).not.toBe(second.hash);
  });

  it('хэш — это SHA-256 от ключа (совпадает с hashApiKey)', () => {
    const { key, hash } = generateApiKey();
    expect(hash).toBe(hashApiKey(key));
  });

  it('префикс — первые 12 символов ключа', () => {
    const { key, prefix } = generateApiKey();
    expect(prefix).toBe(key.slice(0, DISPLAY_PREFIX_LENGTH));
    expect(prefix.length).toBe(DISPLAY_PREFIX_LENGTH);
  });
});

describe('isValidKeyName', () => {
  it('принимает имя от 3 до 60 символов', () => {
    expect(isValidKeyName('abc')).toBe(true);
    expect(isValidKeyName('My production key')).toBe(true);
    expect(isValidKeyName('a'.repeat(60))).toBe(true);
  });

  it('отклоняет имя короче 3 символов', () => {
    expect(isValidKeyName('ab')).toBe(false);
    expect(isValidKeyName('')).toBe(false);
    expect(isValidKeyName(' ')).toBe(false);
    expect(isValidKeyName('   ')).toBe(false);
  });

  it('отклоняет имя длиннее 60 символов', () => {
    expect(isValidKeyName('a'.repeat(61))).toBe(false);
  });

  it('принимает имя с пробелами по краям, если внутренняя длина в пределах', () => {
    expect(isValidKeyName('  abc  ')).toBe(true);
  });
});
