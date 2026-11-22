import { describe, expect, it } from 'vitest';

import { createGoogleSuggestProvider, GOOGLE_SUGGEST_ENDPOINT, parseSuggestPayload } from './suggest';
import type { SerpFetch } from './types';

describe('parseSuggestPayload', () => {
  it('берёт список подсказок из второго элемента массива', () => {
    const text = '["кофемолка",["кофемолка для дома","кофемолка жерновая","купить кофемолку"]]';

    expect(parseSuggestPayload(text)).toEqual([
      'кофемолка для дома',
      'кофемолка жерновая',
      'купить кофемолку',
    ]);
  });

  it('складывает повторные пробелы, убирает пустые строки и дубли', () => {
    const text = JSON.stringify(['q', ['  одна   и   та же  ', 'одна и та же', '', '  ', 42, null]]);

    expect(parseSuggestPayload(text)).toEqual(['одна и та же']);
  });

  it('битый JSON и неожиданная структура — external_service_error', () => {
    expect(() => parseSuggestPayload('suggest(["то","не","json")')).toThrowError(/не JSON/);
    expect(() => parseSuggestPayload('{"suggestions":[]}')).toThrowError(/неожиданную структуру/);
    expect(() => parseSuggestPayload('["только запрос"]')).toThrowError(/неожиданную структуру/);
  });
});

describe('createGoogleSuggestProvider', () => {
  function stub(body: string) {
    const urls: string[] = [];
    const fetchImpl: SerpFetch = async (url) => {
      urls.push(url);
      return { ok: true, status: 200, text: async () => body };
    };
    return { fetchImpl, urls };
  }

  it('просит подсказки на нужном языке и обрезает по limit', async () => {
    const body = JSON.stringify(['q', ['одна', 'две', 'три', 'четыре']]);
    const { fetchImpl, urls } = stub(body);
    const provider = createGoogleSuggestProvider({ language: 'ru', fetchImpl });

    const suggestions = await provider.suggestions('кофемолка', 2);

    expect(provider.name).toBe('google-suggest');
    expect(urls[0]).toContain(GOOGLE_SUGGEST_ENDPOINT);
    expect(urls[0]).toContain('client=firefox');
    expect(urls[0]).toContain('hl=ru');
    expect(urls[0]).toContain('q=%D0%BA%D0%BE%D1%84%D0%B5%D0%BC%D0%BE%D0%BB%D0%BA%D0%B0');
    expect(suggestions).toEqual(['одна', 'две']);
  });

  it('пустой запрос — validation_error, сети нет', async () => {
    const { fetchImpl, urls } = stub('["",[]]');

    await expect(createGoogleSuggestProvider({ fetchImpl }).suggestions('  ', 5)).rejects.toMatchObject({
      code: 'validation_error',
    });
    expect(urls).toHaveLength(0);
  });

  it('отказ источника — forbidden, а не падение шага', async () => {
    const provider = createGoogleSuggestProvider({
      fetchImpl: async () => ({ ok: false, status: 403, text: async () => 'Blocked' }),
    });

    await expect(provider.suggestions('запрос', 5)).rejects.toMatchObject({
      code: 'forbidden',
      httpStatus: 403,
    });
  });
});
