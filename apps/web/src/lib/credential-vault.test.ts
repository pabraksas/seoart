/**
 * Юнит-тесты `credential-vault.ts` — без сети и без реальной БД.
 *
 * `db.$client` подменяется фейком, который возвращает очередные
 * массивы строк на каждый вызов: достаточно, чтобы проверить SQL-поток
 * (количество запросов, параметры, аудит).
 */

import { describe, expect, it, vi } from 'vitest';

import {
  addCredential,
  decryptCredential,
  decryptSecret,
  encryptSecret,
  listCredentials,
  parseCredentialCreateBody,
  resolveKey,
  revokeCredential,
  CredentialError,
} from './credential-vault';

/** Детерминированный 32-байтовый ключ для тестов. */
const KEY = Buffer.alloc(32, 0x42);

/** Фейк `Db`: `db.$client` вызывается как SQL-тег, возвращает очередные строки. */
function fakeDb(rows: unknown[][]) {
  const calls: string[] = [];
  const client = Object.assign(
    (strings: TemplateStringsArray, ..._params: unknown[]) => {
      calls.push(strings.join('?'));
      return Promise.resolve(rows.length > 0 ? rows.shift() : []);
    },
    { lastCalls: calls },
  );
  return { $client: client } as unknown as Parameters<typeof addCredential>[0] & {
    $client: typeof client;
  };
}

describe('encryptSecret / decryptSecret — round trip', () => {
  it('возвращает три base64-поля и расшифровывает обратно', () => {
    const enc = encryptSecret('top-secret-token', KEY);
    expect(enc.encryptedSecret).toMatch(/^[A-Za-z0-9+/=]+$/);
    expect(enc.iv).toMatch(/^[A-Za-z0-9+/=]+$/);
    expect(enc.authTag).toMatch(/^[A-Za-z0-9+/=]+$/);
    const plain = decryptSecret(enc, KEY);
    expect(plain).toBe('top-secret-token');
  });

  it('подменный auth_tag → ошибка (GCM auth fail)', () => {
    const enc = encryptSecret('abc', KEY);
    const tampered = { ...enc, authTag: Buffer.alloc(16, 0xff).toString('base64') };
    expect(() => decryptSecret(tampered, KEY)).toThrow();
  });

  it('чужой ключ → ошибка', () => {
    const enc = encryptSecret('abc', KEY);
    expect(() => decryptSecret(enc, Buffer.alloc(32, 0x99))).toThrow();
  });

  it('уникальный IV на каждый вызов', () => {
    const a = encryptSecret('same', KEY);
    const b = encryptSecret('same', KEY);
    expect(a.iv).not.toBe(b.iv);
    expect(a.encryptedSecret).not.toBe(b.encryptedSecret);
  });
});

describe('resolveKey', () => {
  it('явный hex-ключ 32 байта — используется как есть', () => {
    const hex = 'ab'.repeat(32);
    const key = resolveKey({ CREDENTIAL_ENCRYPTION_KEY: hex });
    expect(key.length).toBe(32);
    expect(key.toString('hex')).toBe(hex);
  });

  it('пустая строка = не задано → sha256(SESSION_SECRET)', () => {
    const key = resolveKey({
      CREDENTIAL_ENCRYPTION_KEY: '',
      SESSION_SECRET: 's'.repeat(32),
    });
    expect(key.length).toBe(32);
    // sha256 детерминирован
    const key2 = resolveKey({
      CREDENTIAL_ENCRYPTION_KEY: '',
      SESSION_SECRET: 's'.repeat(32),
    });
    expect(key.toString('hex')).toBe(key2.toString('hex'));
  });

  it('битый hex (нечётная длина) → ошибка', () => {
    expect(() => resolveKey({ CREDENTIAL_ENCRYPTION_KEY: 'abc' })).toThrow();
  });

  it('нет ни ключа, ни SESSION_SECRET → ошибка', () => {
    expect(() => resolveKey({})).toThrow(/SESSION_SECRET/);
  });
});

describe('parseCredentialCreateBody', () => {
  it('валидное тело → распарсено, скоупы trim+без дублей', () => {
    const result = parseCredentialCreateBody({
      provider: '  cms  ',
      name: 'prod',
      secret: 'tok',
      scopes: [' read ', 'read', 'write'],
    });
    expect(result).toEqual({
      ok: true,
      provider: 'cms',
      name: 'prod',
      secret: 'tok',
      scopes: ['read', 'write'],
    });
  });

  it('пустой provider → field: provider', () => {
    expect(parseCredentialCreateBody({ provider: '  ', name: 'n', secret: 's' })).toEqual({
      ok: false,
      field: 'provider',
    });
  });

  it('нет name → field: name', () => {
    expect(parseCredentialCreateBody({ provider: 'p', name: '', secret: 's' })).toEqual({
      ok: false,
      field: 'name',
    });
  });

  it('пустой secret → field: secret', () => {
    expect(parseCredentialCreateBody({ provider: 'p', name: 'n', secret: '' })).toEqual({
      ok: false,
      field: 'secret',
    });
  });

  it('scopes не массив → ошибка', () => {
    expect(
      parseCredentialCreateBody({ provider: 'p', name: 'n', secret: 's', scopes: 'x' }),
    ).toEqual({ ok: false, field: 'provider' });
  });
});

describe('addCredential — INSERT + audit', () => {
  vi.stubEnv('CREDENTIAL_ENCRYPTION_KEY', 'ab'.repeat(32));

  it('делает 2 запроса (INSERT vault, INSERT audit) и возвращает id', async () => {
    const db = fakeDb([[{ id: 'cred-1' }], []]);
    const result = await addCredential(db, 'acc-1', {
      provider: 'cms',
      name: 'prod',
      secret: 'secret-value',
      scopes: ['read'],
    });
    expect(result.id).toBe('cred-1');
    const client = db.$client as unknown as { lastCalls: string[] };
    expect(client.lastCalls.length).toBe(2);
    expect(client.lastCalls[0]).toMatch(/INSERT INTO credential_vault/);
    expect(client.lastCalls[1]).toMatch(/INSERT INTO credential_audit/);
  });

  it('битое тело → CredentialError("validation"), без запросов к БД', async () => {
    const db = fakeDb([]);
    await expect(
      addCredential(db, 'acc-1', { provider: '', name: 'n', secret: 's' }),
    ).rejects.toMatchObject({ code: 'validation' });
    const client = db.$client as unknown as { lastCalls: string[] };
    expect(client.lastCalls.length).toBe(0);
  });
});

describe('revokeCredential', () => {
  vi.stubEnv('CREDENTIAL_ENCRYPTION_KEY', 'ab'.repeat(32));

  it('не нашла → CredentialError("not_found")', async () => {
    const db = fakeDb([[], []]);
    await expect(revokeCredential(db, 'acc-1', 'cred-x')).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('уже отозван → CredentialError("already_revoked"), UPDATE не идёт', async () => {
    const db = fakeDb([[{ revoked_at: new Date('2026-01-01T00:00:00Z') }], []]);
    await expect(revokeCredential(db, 'acc-1', 'cred-x')).rejects.toMatchObject({
      code: 'already_revoked',
    });
    const client = db.$client as unknown as { lastCalls: string[] };
    // только SELECT, UPDATE не шёл
    expect(client.lastCalls.length).toBe(1);
  });

  it('активен → UPDATE + INSERT audit (2 запроса)', async () => {
    const db = fakeDb([[{ revoked_at: null }], [{ id: 'cred-1' }], []]);
    await revokeCredential(db, 'acc-1', 'cred-1');
    const client = db.$client as unknown as { lastCalls: string[] };
    expect(client.lastCalls.length).toBe(3);
    expect(client.lastCalls[1]).toMatch(/UPDATE credential_vault/);
    expect(client.lastCalls[2]).toMatch(/INSERT INTO credential_audit/);
  });
});

describe('listCredentials — метаданные, без секретов', () => {
  it('проецирует строки и не берёт encrypted_secret', async () => {
    const row = {
      id: 'cred-1',
      provider: 'gsc',
      name: 'prod',
      scopes: ['searchanalytics'],
      revoked_at: null,
      created_at: new Date('2026-01-01T00:00:00Z'),
    };
    const db = fakeDb([[row]]);
    const items = await listCredentials(db, 'acc-1');
    expect(items).toHaveLength(1);
    expect(items[0]).toEqual({
      id: 'cred-1',
      provider: 'gsc',
      name: 'prod',
      scopes: ['searchanalytics'],
      revokedAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    // SQL содержит только метаданные
    const client = db.$client as unknown as { lastCalls: string[] };
    expect(client.lastCalls[0]).not.toMatch(/encrypted_secret/);
  });
});

describe('decryptCredential', () => {
  vi.stubEnv('CREDENTIAL_ENCRYPTION_KEY', 'ab'.repeat(32));

  it('расшифровывает сохранённый секрет', async () => {
    const enc = encryptSecret('my-secret', Buffer.from('ab'.repeat(32), 'hex'));
    const row = {
      encrypted_secret: enc.encryptedSecret,
      iv: enc.iv,
      auth_tag: enc.authTag,
      revoked_at: null,
    };
    const db = fakeDb([[row]]);
    const plain = await decryptCredential(db, 'acc-1', 'cred-1');
    expect(plain).toBe('my-secret');
  });

  it('отозванный → CredentialError("revoked")', async () => {
    const row = {
      encrypted_secret: 'x',
      iv: 'x',
      auth_tag: 'x',
      revoked_at: new Date('2026-01-01T00:00:00Z'),
    };
    const db = fakeDb([[row]]);
    await expect(decryptCredential(db, 'acc-1', 'cred-1')).rejects.toMatchObject({
      code: 'revoked',
    });
  });

  it('CredentialError наследует Error', () => {
    const err = new CredentialError('x', 'y');
    expect(err).toBeInstanceOf(Error);
    expect(err.code).toBe('x');
  });
});
