import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createLocalStorage } from './local';

/**
 * Тесты трогают файловую систему, но только временный каталог: сети, базы и
 * ключей тут нет. Корень хранилища задаём явно — иначе тест зависел бы от
 * STORAGE_DIR и от того, поднят ли `.env`.
 */
let rootDir = '';
const publicBaseUrl = 'https://cdn.example.test/media';

const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function storage() {
  return createLocalStorage({ rootDir, publicBaseUrl });
}

beforeAll(async () => {
  rootDir = await mkdtemp(join(tmpdir(), 'seobot-storage-test-'));
});

afterAll(async () => {
  await rm(rootDir, { recursive: true, force: true });
});

describe('createLocalStorage.put', () => {
  it('создаёт вложенные каталоги и пишет байты, возвращая адрес и размер', async () => {
    const created = await storage().put('covers/2026/obzor-4b71c0de.png', pngBytes, 'image/png');

    expect(created).toEqual({
      key: 'covers/2026/obzor-4b71c0de.png',
      mime: 'image/png',
      url: 'https://cdn.example.test/media/covers/2026/obzor-4b71c0de.png',
      size: pngBytes.byteLength,
    });
    expect(await readFile(join(rootDir, 'covers/2026/obzor-4b71c0de.png'))).toEqual(Buffer.from(pngBytes));
  });

  it('нормализует ключ и MIME перед записью', async () => {
    const created = await storage().put('  covers/x.png  ', pngBytes, 'IMAGE/PNG; charset=binary');

    expect(created.key).toBe('covers/x.png');
    expect(created.mime).toBe('image/png');
  });

  it('повторная запись того же ключа — conflict, файл остаётся прежним', async () => {
    const store = storage();
    await store.put('covers/unique.png', pngBytes, 'image/png');

    await expect(store.put('covers/unique.png', new Uint8Array([1, 2, 3]), 'image/png')).rejects.toMatchObject(
      { code: 'conflict' },
    );
    expect(await readFile(join(rootDir, 'covers/unique.png'))).toEqual(Buffer.from(pngBytes));
  });

  it('кривой ключ или MIME не приводят к появлению файла', async () => {
    const store = storage();

    await expect(store.put('../escape.png', pngBytes, 'image/png')).rejects.toMatchObject({
      code: 'validation_error',
      httpStatus: 400,
    });
    await expect(store.put('/etc/passwd', pngBytes, 'text/plain')).rejects.toMatchObject({
      code: 'validation_error',
    });
    await expect(store.put('covers/x.svg', pngBytes, 'image/svg+xml')).rejects.toMatchObject({
      code: 'validation_error',
    });

    await expect(readFile(join(rootDir, '..', 'escape.png'))).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(readFile(join(rootDir, 'covers', 'x.svg'))).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

describe('createLocalStorage.getUrl', () => {
  it('собирает адрес из публичной базы и ключа', () => {
    expect(storage().getUrl('covers/x.png')).toBe('https://cdn.example.test/media/covers/x.png');
  });

  it('не принимает чужой путь и не строит адрес вне базы', () => {
    expect(() => storage().getUrl('../x.png')).toThrowError(/Недопустимый ключ хранилища/);
    expect(() => storage().getUrl('')).toThrowError(/Недопустимый ключ хранилища/);
  });

  it('по умолчанию берёт APP_URL и режет хвостовой слэш у базы', () => {
    expect(createLocalStorage({ rootDir, publicBaseUrl: 'https://cdn.test/media/' }).getUrl('a.png')).toBe(
      'https://cdn.test/media/a.png',
    );
  });
});
