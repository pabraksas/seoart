import { describe, expect, it } from 'vitest';

import { buildCheckUrl, CHECK_PATH, parseCheckResponse } from './key-check';

describe('buildCheckUrl', () => {
  it('строит URL с базой без хвостового слэша', () => {
    expect(buildCheckUrl('http://localhost:3000')).toBe(
      'http://localhost:3000/api/v1/articles?limit=1',
    );
  });

  it('отрезает один хвостовой слэш у базы', () => {
    expect(buildCheckUrl('http://localhost:3000/')).toBe(
      'http://localhost:3000/api/v1/articles?limit=1',
    );
  });

  it('отрезает несколько хвостовых слэшей', () => {
    expect(buildCheckUrl('http://localhost:3000///')).toBe(
      'http://localhost:3000/api/v1/articles?limit=1',
    );
  });

  it('путь проверки — список статей', () => {
    expect(CHECK_PATH).toBe('/api/v1/articles');
  });
});

describe('parseCheckResponse', () => {
  it('200 с массивом статей → ok:true и их количество', () => {
    const parsed = parseCheckResponse(200, {
      articles: [{ id: 'a', slug: 's' }],
      total: 1,
      page: 0,
      limit: 1,
    });
    expect(parsed).toEqual({ result: { ok: true, articles: 1 }, httpStatus: 200 });
  });

  it('200 с пустым списком → ok:true и 0', () => {
    const parsed = parseCheckResponse(200, { articles: [], total: 0, page: 0, limit: 1 });
    expect(parsed).toEqual({ result: { ok: true, articles: 0 }, httpStatus: 200 });
  });

  it('200 без массива → ok:true и 0, не падает', () => {
    const parsed = parseCheckResponse(200, { error: 'weird' });
    expect(parsed).toEqual({ result: { ok: true, articles: 0 }, httpStatus: 200 });
  });

  it('401 → ok:false, error: invalid_api_key', () => {
    const parsed = parseCheckResponse(401, { error: 'invalid_api_key' });
    expect(parsed).toEqual({ result: { ok: false, error: 'invalid_api_key' }, httpStatus: 401 });
  });

  it('400 → ok:false с текстом ошибки из ответа', () => {
    const parsed = parseCheckResponse(400, { error: 'limit должен быть в диапазоне 1..50' });
    expect(parsed).toEqual({
      result: { ok: false, error: 'limit должен быть в диапазоне 1..50' },
      httpStatus: 400,
    });
  });

  it('неизвестный статус без тела → ok:false, error: unknown', () => {
    const parsed = parseCheckResponse(503, null);
    expect(parsed).toEqual({ result: { ok: false, error: 'unknown' }, httpStatus: 503 });
  });
});
