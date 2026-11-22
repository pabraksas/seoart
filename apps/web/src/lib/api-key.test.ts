import { describe, expect, it } from 'vitest';

import { hashApiKey, isValidApiKeyFormat } from './api-key';

describe('isValidApiKeyFormat', () => {
  it('принимает ключ из букв, цифр и _/- длиной ≥ 8', () => {
    expect(isValidApiKeyFormat('sk_live_abc123_-XYZ')).toBe(true);
    expect(isValidApiKeyFormat('abcdefgh')).toBe(true);
  });

  it('отклоняет слишком короткий ключ', () => {
    expect(isValidApiKeyFormat('short1')).toBe(false);
    expect(isValidApiKeyFormat('')).toBe(false);
  });

  it('отклоняет пробелы и спецсимволы', () => {
    expect(isValidApiKeyFormat('sk live 1234')).toBe(false);
    expect(isValidApiKeyFormat('sk/live-1234')).toBe(false);
    expect(isValidApiKeyFormat('sk_live_1234 ')).toBe(false);
  });
});

describe('hashApiKey', () => {
  it('даёт 64 hex-символа', () => {
    expect(hashApiKey('sk_test_123')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('детерминирован: один и тот же ключ — один хэш', () => {
    expect(hashApiKey('sk_test_123')).toBe(hashApiKey('sk_test_123'));
    expect(hashApiKey('sk_test_123')).not.toBe(hashApiKey('sk_test_456'));
  });
});
