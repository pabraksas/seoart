import { describe, expect, it } from 'vitest';

import { generateToken, hashToken, hoursFromNow } from './tokens';

/** Эталон SHA-256('abc') — его выдаёт и `openssl dgst -sha256`. */
const SHA256_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

describe('hashToken', () => {
  it('это ровно SHA-256 в hex: 64 символа и известный вектор', () => {
    const hash = hashToken('abc');

    expect(hash).toBe(SHA256_ABC);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('детерминирован для одного токена и различает разные токены', () => {
    expect(hashToken('токен')).toBe(hashToken('токен'));
    expect(hashToken('a')).not.toBe(hashToken('b'));
  });
});

describe('generateToken', () => {
  it('выдаёт base64url без спецсимволов URL и хеш от него же', () => {
    const { token, hash } = generateToken();

    // 32 байта в base64url без «=» — 43 символа; `+` и `/` в URL ломали ссылку.
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toBe(hashToken(token));
  });

  it('каждый вызов даёт новый токен', () => {
    const tokens = new Set<string>();
    for (let i = 0; i < 100; i += 1) {
      tokens.add(generateToken().token);
    }

    expect(tokens.size).toBe(100);
  });
});

describe('hoursFromNow', () => {
  it('считает момент «через N часов» от текущего времени', () => {
    const before = Date.now();
    const inTwoHours = hoursFromNow(2).getTime();

    expect(inTwoHours).toBeGreaterThanOrEqual(before + 2 * 60 * 60 * 1000);
    expect(inTwoHours).toBeLessThan(before + 2 * 60 * 60 * 1000 + 5_000);
  });

  it('отрицательные часы дают момент в прошлом', () => {
    expect(hoursFromNow(-1).getTime()).toBeLessThan(Date.now());
  });
});
