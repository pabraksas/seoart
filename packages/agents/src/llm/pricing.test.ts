import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PRICING,
  estimateCostUsd,
  FALLBACK_PRICE,
  priceFor,
  reportedCostUsd,
  roundUsd,
} from './pricing';

describe('roundUsd', () => {
  it('оставляет не больше шести знаков', () => {
    expect(roundUsd(1 / 3)).toBe(0.333333);
    expect(roundUsd(0.1 + 0.2)).toBe(0.3);
    expect(roundUsd(0.000_004_9)).toBe(0.000_005);
  });

  it('округляет половину вверх', () => {
    expect(roundUsd(0.000_000_5)).toBe(0.000_001);
    expect(roundUsd(0.000_001_5)).toBe(0.000_002);
  });

  it('нулевую стоимость оставляет нулём, а не -0', () => {
    expect(roundUsd(0)).toBe(0);
    expect(Object.is(roundUsd(-0), 0)).toBe(true);
  });

  it('NaN и бесконечность считает ошибкой, а не нулём', () => {
    expect(() => roundUsd(Number.NaN)).toThrowError(/посчитать стоимость/);
    expect(() => roundUsd(Number.POSITIVE_INFINITY)).toThrowError(/посчитать стоимость/);
  });
});

describe('reportedCostUsd', () => {
  it('числу верит, в том числе нулю бесплатной модели', () => {
    expect(reportedCostUsd(0)).toBe(0);
    expect(Object.is(reportedCostUsd(0), 0)).toBe(true);
    expect(reportedCostUsd(0.0123)).toBe(0.0123);
  });

  it('округляет до шести знаков llm_calls', () => {
    expect(reportedCostUsd(0.0123456789)).toBe(0.012346);
  });

  it('строке, булю, объекту и отсутствию поля не верит', () => {
    expect(reportedCostUsd('0.0123')).toBeNull();
    expect(reportedCostUsd('0')).toBeNull();
    expect(reportedCostUsd(false)).toBeNull();
    expect(reportedCostUsd({ usd: 0 })).toBeNull();
    expect(reportedCostUsd(undefined)).toBeNull();
    expect(reportedCostUsd(null)).toBeNull();
  });

  it('NaN, бесконечность и отрицательное — null, то есть расчёт по таблице', () => {
    expect(reportedCostUsd(Number.NaN)).toBeNull();
    expect(reportedCostUsd(Number.POSITIVE_INFINITY)).toBeNull();
    expect(reportedCostUsd(Number.NEGATIVE_INFINITY)).toBeNull();
    expect(reportedCostUsd(-0.5)).toBeNull();
  });
});

describe('priceFor', () => {
  it('берёт цену из таблицы по id модели', () => {
    const table = { 'test/model': { prompt: 1, completion: 2 } };
    expect(priceFor('test/model', table)).toEqual({ prompt: 1, completion: 2 });
  });

  it('для неизвестной модели отдаёт fallback, а не undefined', () => {
    expect(priceFor('нет-такой/модели', {})).toEqual(FALLBACK_PRICE);
  });

  it('таблица по умолчанию содержит модели из обоих алиасов', () => {
    expect(DEFAULT_PRICING['anthropic/claude-sonnet-4.5']?.completion).toBeGreaterThan(
      DEFAULT_PRICING['google/gemini-2.5-flash']?.completion ?? 0,
    );
  });
});

describe('estimateCostUsd', () => {
  const table = { 'test/model': { prompt: 3, completion: 15 } };

  it('считает вход и выход по отдельным ценам', () => {
    const cost = estimateCostUsd({
      model: 'test/model',
      usage: { promptTokens: 1200, completionTokens: 600 },
      table,
    });

    // 1200 * 3 + 600 * 15 = 9000 USD на миллион токенов → 0.0126 за вызов.
    expect(cost).toBe(0.0126);
  });

  it('округляет результат до шести знаков', () => {
    const cost = estimateCostUsd({
      model: 'test/model',
      usage: { promptTokens: 7, completionTokens: 0 },
      table: { 'test/model': { prompt: 1.234_567, completion: 0 } },
    });

    expect(cost).toBe(0.000_009);
  });

  it('нулевые токены дают нулевую стоимость', () => {
    expect(estimateCostUsd({ model: 'test/model', usage: { promptTokens: 0, completionTokens: 0 }, table })).toBe(0);
  });

  it('модель вне таблицы считается по консервативной цене', () => {
    const cost = estimateCostUsd({
      model: 'новая/модель',
      usage: { promptTokens: 1_000_000, completionTokens: 0 },
      table,
    });

    expect(cost).toBe(FALLBACK_PRICE.prompt);
  });

  it('отрицательные и дробные токены — ошибка провайдера, а не молчаливый ноль', () => {
    expect(() =>
      estimateCostUsd({ model: 'test/model', usage: { promptTokens: -1, completionTokens: 0 }, table }),
    ).toThrowError(/некорректные токены/);
    expect(() =>
      estimateCostUsd({ model: 'test/model', usage: { promptTokens: 1.5, completionTokens: 0 }, table }),
    ).toThrowError(/некорректные токены/);
  });
});
