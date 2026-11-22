import { describe, expect, it } from 'vitest';

import {
  buildImagesRequestBody,
  bytesFromBase64,
  COVER_REQUEST_SIZE,
  createOpenAiImageProvider,
  DEFAULT_IMAGE_MODEL,
  detectImageMime,
  parseImagesResponse,
  type ImageFetch,
} from './openai';

/** Заголовок PNG: 8 байт, по которым формат и узнаём. */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const WEBP = new Uint8Array([...[0x52, 0x49, 0x46, 0x46], 0, 0, 0, 0, ...[0x57, 0x45, 0x42, 0x50]]);
const AVIF = new Uint8Array([0, 0, 0, 0x20, ...[0x66, 0x74, 0x79, 0x70], ...[0x61, 0x76, 0x69, 0x66]]);

/** Один ответ заглушки: текст (JSON) или байты для скачивания по ссылке. */
interface StubResult {
  readonly status?: number;
  readonly body?: string;
  readonly bytes?: Uint8Array;
}

function makeFetchStub(results: StubResult[]) {
  const calls: { url: string; headers: Record<string, string>; hasBody: boolean }[] = [];
  const fetchImpl: ImageFetch = async (url, init) => {
    const result = results[calls.length] ?? results[results.length - 1];
    if (result === undefined) {
      throw new Error('в заглушке закончились ответы');
    }
    calls.push({ url, headers: init.headers, hasBody: init.body !== undefined });
    const payload = result.bytes ?? new Uint8Array(0);
    const buffer = new ArrayBuffer(payload.byteLength);
    new Uint8Array(buffer).set(payload);
    return {
      ok: (result.status ?? 200) < 400,
      status: result.status ?? 200,
      text: async () => result.body ?? '',
      arrayBuffer: async () => buffer,
    };
  };
  return { fetchImpl, calls };
}

describe('detectImageMime', () => {
  it('узнаёт форматы по первым байтам', () => {
    expect(detectImageMime(PNG)).toBe('image/png');
    expect(detectImageMime(JPEG)).toBe('image/jpeg');
    expect(detectImageMime(WEBP)).toBe('image/webp');
    expect(detectImageMime(AVIF)).toBe('image/avif');
  });

  it('RIFF без марки WEBP картинкой не считает', () => {
    const wav = new Uint8Array([...[0x52, 0x49, 0x46, 0x46], 0, 0, 0, 0, ...[0x57, 0x41, 0x56, 0x45]]);
    expect(detectImageMime(wav)).toBeUndefined();
  });

  it('неизвестные и обрезанные данные — undefined, а не «png на глаз»', () => {
    expect(detectImageMime(new Uint8Array([1, 2, 3, 4]))).toBeUndefined();
    expect(detectImageMime(new Uint8Array(0))).toBeUndefined();
    expect(detectImageMime(new Uint8Array([0x89, 0x50]))).toBeUndefined();
  });
});

describe('buildImagesRequestBody', () => {
  it('по умолчанию просит ландшафт 1536×1024 и ровно одну картинку', () => {
    expect(buildImagesRequestBody({ prompt: 'обложка статьи' }, DEFAULT_IMAGE_MODEL)).toEqual({
      model: DEFAULT_IMAGE_MODEL,
      prompt: 'обложка статьи',
      size: COVER_REQUEST_SIZE,
      n: 1,
    });
  });

  it('пустой промпт и чужой размер — ошибка валидации', () => {
    expect(() => buildImagesRequestBody({ prompt: '  ' }, 'm')).toThrowError(/пустым/);
    expect(() => buildImagesRequestBody({ prompt: 'текст', size: '2000x630' as never }, 'm')).toThrowError(
      /размер/,
    );
  });
});

describe('parseImagesResponse и bytesFromBase64', () => {
  it('достаёт base64 или ссылку', () => {
    expect(parseImagesResponse(JSON.stringify({ data: [{ b64_json: 'iVBORw0KGgo=' }] }))).toEqual({
      kind: 'b64',
      data: 'iVBORw0KGgo=',
    });
    expect(parseImagesResponse(JSON.stringify({ data: [{ url: 'https://cdn.test/x.png' }] }))).toEqual({
      kind: 'url',
      data: 'https://cdn.test/x.png',
    });
  });

  it('битый JSON, ошибка и пустой ответ — external_service_error', () => {
    expect(() => parseImagesResponse('not json')).toThrowError(/не JSON/);
    expect(() => parseImagesResponse(JSON.stringify({ error: { message: 'no credits' } }))).toThrowError(
      /отклонил запрос/,
    );
    expect(() => parseImagesResponse(JSON.stringify({ data: [] }))).toThrowError(/пустой ответ/);
    expect(() => parseImagesResponse(JSON.stringify({ data: [{}] }))).toThrowError(/не вернул изображение/);
  });

  it('base64 раскрывается в байты, мусор отклоняется', () => {
    expect(Array.from(bytesFromBase64(Buffer.from(PNG).toString('base64')))).toEqual(Array.from(PNG));
    expect(() => bytesFromBase64('!!не base64!!')).toThrowError(/повреждённые данные/);
    expect(() => bytesFromBase64('')).toThrowError(/повреждённые данные/);
  });
});

describe('createOpenAiImageProvider.generateCover', () => {
  const base64Png = Buffer.from(PNG).toString('base64');
  // Модель указана явно: иначе тест зависел бы от OPENAI_IMAGE_MODEL в окружении.
  const baseOptions = {
    apiKey: 'sk-openai-test',
    baseUrl: 'https://api.openai.test/v1',
    model: DEFAULT_IMAGE_MODEL,
  };

  it('отправляет Bearer-ключ и возвращает байты с MIME по факту содержимого', async () => {
    const { fetchImpl, calls } = makeFetchStub([{ body: JSON.stringify({ data: [{ b64_json: base64Png }] }) }]);

    const cover = await createOpenAiImageProvider({ ...baseOptions, fetchImpl }).generateCover({
      prompt: 'Обложка: кофемолка на кухне',
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://api.openai.test/v1/images/generations');
    expect(calls[0]?.headers.authorization).toBe('Bearer sk-openai-test');
    expect(calls[0]?.hasBody).toBe(true);
    expect(cover.mime).toBe('image/png');
    expect(cover.size).toBe(COVER_REQUEST_SIZE);
    expect(cover.model).toBe(DEFAULT_IMAGE_MODEL);
    expect(Array.from(cover.bytes)).toEqual(Array.from(PNG));
  });

  it('ответ со ссылкой скачивается отдельным запросом без ключа', async () => {
    const { fetchImpl, calls } = makeFetchStub([
      { body: JSON.stringify({ data: [{ url: 'https://cdn.openai.test/tmp.png' }] }) },
      { bytes: PNG },
    ]);

    const cover = await createOpenAiImageProvider({ ...baseOptions, fetchImpl }).generateCover({
      prompt: 'текст',
      model: 'dall-e-3',
    });

    expect(calls).toHaveLength(2);
    expect(calls[1]?.url).toBe('https://cdn.openai.test/tmp.png');
    expect(calls[1]?.headers).toEqual({});
    expect(cover.model).toBe('dall-e-3');
    expect(cover.mime).toBe('image/png');
  });

  it('неизвестный формат ответа — ошибка, а не октет-стрим', async () => {
    const { fetchImpl } = makeFetchStub([
      { body: JSON.stringify({ data: [{ b64_json: Buffer.from([9, 9, 9, 9]).toString('base64') }] }) },
    ]);

    await expect(
      createOpenAiImageProvider({ ...baseOptions, fetchImpl }).generateCover({ prompt: 'текст' }),
    ).rejects.toMatchObject({ code: 'external_service_error' });
  });

  it('401 и обрыв соединения — типизированные ошибки', async () => {
    await expect(
      createOpenAiImageProvider({
        ...baseOptions,
        fetchImpl: makeFetchStub([{ status: 401, body: 'invalid api key' }]).fetchImpl,
      }).generateCover({ prompt: 'текст' }),
    ).rejects.toMatchObject({ code: 'unauthorized', httpStatus: 401 });

    await expect(
      createOpenAiImageProvider({
        ...baseOptions,
        fetchImpl: async () => {
          throw new Error('socket hang up');
        },
      }).generateCover({ prompt: 'текст' }),
    ).rejects.toMatchObject({ code: 'external_service_error' });
  });

  it('без ключа в сеть не ходит', async () => {
    const { fetchImpl, calls } = makeFetchStub([{ body: '{}' }]);

    await expect(
      createOpenAiImageProvider({ ...baseOptions, apiKey: '', fetchImpl }).generateCover({ prompt: 'текст' }),
    ).rejects.toMatchObject({ code: 'internal_error' });
    expect(calls).toHaveLength(0);
  });
});
