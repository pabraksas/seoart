import { describe, expect, it } from 'vitest';

import {
  BUDGET_POLICIES,
  DEFAULT_BUDGET_POLICY,
  DEFAULT_CLIENT_MARKUP_PERCENT,
  MAX_CLIENT_MARKUP_PERCENT,
  MIN_CLIENT_MARKUP_PERCENT,
  MONEY_SCALE,
  clientCostForModelUsd,
  clientCostUsd,
  isBudgetExhausted,
  isFreeModel,
  marginUsd,
  remainingBudgetUsd,
  roundUsd,
} from './client-pricing';
import { parseEnv, type EnvSource } from './env';
import { AppError } from './errors';

/** Рабочие бесплатные id из `.env.example` — на них проверяем суффикс. */
const FREE_STRONG = 'baidu/ernie-5.5-flash-preview:free';
const FREE_FAST = 'particle-ai/particle-1:free';

/** Обязательный минимум окружения, чтобы проверить только свои переменные. */
const validEnv = (): EnvSource => ({
  DATABASE_URL: 'postgres://seobot:seobot_dev_password@postgres:5432/seobot',
  REDIS_URL: 'redis://redis:6379',
  SMTP_HOST: 'mailpit',
  MAIL_FROM: 'no-reply@example.com',
  APP_URL: 'http://localhost:3000',
  SESSION_SECRET: 'x'.repeat(32),
});

/** Вытащить AppError: проверяем и код, и текст, а не только факт броска. */
function appError(run: () => unknown): AppError {
  try {
    run();
  } catch (error) {
    if (error instanceof AppError) {
      return error;
    }
    throw error;
  }
  throw new Error('ожидалась AppError, но функция отработала');
}

describe('roundUsd', () => {
  it('округляет до 6 знаков — точности колонки numeric(12,6)', () => {
    expect(MONEY_SCALE).toBe(6);
    expect(roundUsd(1.2345678)).toBe(1.234568);
    expect(roundUsd(0.0000004)).toBe(0);
    expect(roundUsd(0.0000005)).toBe(0.000001);
  });

  it('не двоит двоичную дробь: 0.1 + 0.2 выглядит как 0.3', () => {
    expect(roundUsd(0.1 + 0.2)).toBe(0.3);
    expect(roundUsd(1.005)).toBe(1.005);
    expect(roundUsd(0)).toBe(0);
  });

  it('не возвращает минус ноль', () => {
    expect(Object.is(roundUsd(0), 0)).toBe(true);
    expect(Object.is(roundUsd(-0), 0)).toBe(true);
  });

  it('отрицательное, NaN и Infinity не проходят', () => {
    for (const value of [-0.01, Number.NaN, Number.POSITIVE_INFINITY]) {
      const error = appError(() => roundUsd(value));
      expect(error.code).toBe('validation_error');
    }
  });
});

describe('clientCostUsd', () => {
  it('по умолчанию добавляет 20% сверху: $1 превращается в $1.20', () => {
    expect(DEFAULT_CLIENT_MARKUP_PERCENT).toBe(20);
    expect(clientCostUsd(1)).toBe(1.2);
    expect(clientCostUsd(0.5)).toBe(0.6);
    expect(clientCostUsd(3.480915)).toBe(4.177098);
  });

  it('от нуля наценка даёт ноль — минимальной платы нет', () => {
    expect(clientCostUsd(0)).toBe(0);
    expect(clientCostUsd(0, 50)).toBe(0);
    expect(clientCostUsd(0, 0)).toBe(0);
  });

  it('наценка 0% оставляет цену равной себестоимости', () => {
    expect(clientCostUsd(2.345678, 0)).toBe(2.345678);
  });

  it('наценка 100% удваивает себестоимость, границы диапазона включены', () => {
    expect(MIN_CLIENT_MARKUP_PERCENT).toBe(0);
    expect(MAX_CLIENT_MARKUP_PERCENT).toBe(100);
    expect(clientCostUsd(7.5, 100)).toBe(15);
  });

  it('произвольная наценка считается пропорционально', () => {
    expect(clientCostUsd(10, 5)).toBe(10.5);
    expect(clientCostUsd(2.5, 33)).toBe(3.325);
    expect(clientCostUsd(0.01, 20)).toBe(0.012);
  });

  it('дробные доли цента округляются до 6 знаков, а не уплывают', () => {
    // 0.1 × 1.2 в двоичной дроби — 0.12000000000000002.
    expect(clientCostUsd(0.1, 20)).toBe(0.12);
    expect(clientCostUsd(2.675, 20)).toBe(3.21);
    // Меньше половины единицы младшего разряда — вниз, ровно половина — от нуля.
    expect(clientCostUsd(0.000001, 20)).toBe(0.000001);
    expect(clientCostUsd(0.0000015, 20)).toBe(0.000002);
  });

  it('отрицательная стоимость, NaN и Infinity не проходят', () => {
    for (const value of [-1, -0.000001, Number.NaN, Number.POSITIVE_INFINITY]) {
      const error = appError(() => clientCostUsd(value));
      expect(error.code).toBe('validation_error');
      expect(error.message).toContain('realUsd');
    }
  });

  it('наценка вне 0..100 и дробная наценка не проходят', () => {
    for (const markup of [-1, 101, 12.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const error = appError(() => clientCostUsd(1, markup));
      expect(error.code).toBe('validation_error');
      expect(error.message).toContain('markupPercent');
    }
  });
});

describe('marginUsd', () => {
  it('маржа — разница между клиентской ценой и себестоимостью', () => {
    expect(marginUsd(1)).toBe(0.2);
    expect(marginUsd(3.480915)).toBe(0.696183);
    expect(marginUsd(1, 50)).toBe(0.5);
  });

  it('нулевая себестоимость и нулевая наценка не дают маржи', () => {
    expect(marginUsd(0)).toBe(0);
    expect(marginUsd(4.2, 0)).toBe(0);
  });

  it('тождество real + margin = client держится в 6 знаках', () => {
    const cases: ReadonlyArray<readonly [number, number]> = [
      [0.123456, 20],
      [0.000001, 20],
      [12.34, 7],
      [3.480915, 20],
      [999.999999, 33],
    ];
    for (const [real, markup] of cases) {
      const client = clientCostUsd(real, markup);
      expect(roundUsd(real + marginUsd(real, markup))).toBe(client);
    }
  });
});

describe('isFreeModel', () => {
  it('бесплатные id OpenRouter узнаются по суффиксу :free', () => {
    expect(isFreeModel(FREE_STRONG)).toBe(true);
    expect(isFreeModel(FREE_FAST)).toBe(true);
    expect(isFreeModel('recursive/flint-v1.0:free')).toBe(true);
  });

  it('платная модель, пустая строка и неизвестная модель — не бесплатные', () => {
    expect(isFreeModel('openai/gpt-5-mini')).toBe(false);
    expect(isFreeModel('')).toBe(false);
    expect(isFreeModel(null)).toBe(false);
    expect(isFreeModel(undefined)).toBe(false);
  });

  it('суффикс должен быть именно в конце; пробел и регистр не ломают разбор', () => {
    expect(isFreeModel('vendor/model:free:exacto')).toBe(false);
    expect(isFreeModel(`  ${FREE_STRONG}  `)).toBe(true);
    expect(isFreeModel('Vendor/Model:FREE')).toBe(true);
  });
});

describe('clientCostForModelUsd', () => {
  it('для :free-модели цена 0, даже если в cost_usd лежит старая оценка', () => {
    expect(clientCostForModelUsd(FREE_STRONG, 3.480915)).toBe(0);
    expect(clientCostForModelUsd(FREE_FAST, 0.61743, 50)).toBe(0);
  });

  it('для платной модели цена считается как clientCostUsd', () => {
    expect(clientCostForModelUsd('openai/gpt-5-mini', 1)).toBe(1.2);
    expect(clientCostForModelUsd(null, 1, 10)).toBe(1.1);
  });

  it('некорректную сумму и процент отклоняет и на бесплатной модели', () => {
    expect(appError(() => clientCostForModelUsd(FREE_STRONG, -1)).code).toBe('validation_error');
    expect(appError(() => clientCostForModelUsd(FREE_STRONG, 1, 101)).code).toBe(
      'validation_error',
    );
  });
});

describe('remainingBudgetUsd', () => {
  it('остаток бюджета — бюджет минус потраченное', () => {
    expect(remainingBudgetUsd(49, 12.5)).toBe(36.5);
    expect(remainingBudgetUsd(99, 0)).toBe(99);
    expect(remainingBudgetUsd(49, 0.1)).toBe(48.9);
  });

  it('перерасход не уходит в минус: остаток не меньше нуля', () => {
    expect(remainingBudgetUsd(49, 49)).toBe(0);
    expect(remainingBudgetUsd(49, 61.2)).toBe(0);
    expect(remainingBudgetUsd(0, 0)).toBe(0);
  });

  it('остаток округляется до 6 знаков, как и цена', () => {
    expect(remainingBudgetUsd(0.3, 0.1)).toBe(0.2);
    expect(remainingBudgetUsd(10, 9.9999996)).toBe(0);
  });

  it('отрицательные суммы, NaN и Infinity не проходят', () => {
    for (const value of [-0.01, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(appError(() => remainingBudgetUsd(value, 1)).code).toBe('validation_error');
      expect(appError(() => remainingBudgetUsd(10, value)).code).toBe('validation_error');
    }
  });
});

describe('isBudgetExhausted', () => {
  it('бюджет исчерпан, когда потрачено не меньше бюджета', () => {
    expect(isBudgetExhausted(49, 48.99)).toBe(false);
    expect(isBudgetExhausted(49, 49)).toBe(true);
    expect(isBudgetExhausted(49, 50)).toBe(true);
  });

  it('нулевой бюджет исчерпан нулевыми расходами — идти можно только на :free', () => {
    expect(isBudgetExhausted(0, 0)).toBe(true);
  });

  it('вход проверяется так же, как у остатка', () => {
    expect(appError(() => isBudgetExhausted(-1, 0)).code).toBe('validation_error');
    expect(appError(() => isBudgetExhausted(10, Number.NaN)).code).toBe('validation_error');
  });
});

describe('политика при исчерпанном бюджете', () => {
  it('значения enum — free и pause, по умолчанию free', () => {
    expect(BUDGET_POLICIES).toEqual(['free', 'pause']);
    expect(DEFAULT_BUDGET_POLICY).toBe('free');
  });
});

describe('переменные окружения наценки и бесплатных моделей', () => {
  it('CLIENT_MARKUP_PERCENT по умолчанию 20, пустая строка — тоже 20', () => {
    expect(parseEnv(validEnv()).CLIENT_MARKUP_PERCENT).toBe(20);
    expect(parseEnv({ ...validEnv(), CLIENT_MARKUP_PERCENT: '' }).CLIENT_MARKUP_PERCENT).toBe(20);
  });

  it('CLIENT_MARKUP_PERCENT читается числом и принимает границы 0 и 100', () => {
    expect(parseEnv({ ...validEnv(), CLIENT_MARKUP_PERCENT: '35' }).CLIENT_MARKUP_PERCENT).toBe(35);
    expect(parseEnv({ ...validEnv(), CLIENT_MARKUP_PERCENT: '0' }).CLIENT_MARKUP_PERCENT).toBe(0);
    expect(parseEnv({ ...validEnv(), CLIENT_MARKUP_PERCENT: '100' }).CLIENT_MARKUP_PERCENT).toBe(100);
  });

  it('наценка вне диапазона и нечисловые значения отклоняются', () => {
    const message = (value: string): string => {
      try {
        parseEnv({ ...validEnv(), CLIENT_MARKUP_PERCENT: value });
      } catch (error) {
        return (error as Error).message;
      }
      throw new Error(`CLIENT_MARKUP_PERCENT=${value} должен был отклоняться`);
    };

    expect(message('-5')).toContain('CLIENT_MARKUP_PERCENT: наценка не может быть отрицательной');
    expect(message('101')).toContain('CLIENT_MARKUP_PERCENT: наценка не может быть больше 100');
    expect(message('12.5')).toContain('CLIENT_MARKUP_PERCENT: ожидалось целое число');
    expect(message('много')).toContain('CLIENT_MARKUP_PERCENT: ожидалось целое число');
  });

  it('бесплатные модели по умолчанию — проверенные :free id, и они бесплатные', () => {
    const env = parseEnv(validEnv());

    expect(env.FREE_MODEL_STRONG).toBe(FREE_STRONG);
    expect(env.FREE_MODEL_FAST).toBe(FREE_FAST);
    expect(isFreeModel(env.FREE_MODEL_STRONG)).toBe(true);
    expect(isFreeModel(env.FREE_MODEL_FAST)).toBe(true);
  });

  it('платную модель под именем бесплатной окружение не принимает', () => {
    try {
      parseEnv({ ...validEnv(), FREE_MODEL_STRONG: 'openai/gpt-5-mini' });
    } catch (error) {
      expect((error as Error).message).toContain('FREE_MODEL_STRONG:');
      return;
    }
    throw new Error('платная модель в FREE_MODEL_STRONG должна отклоняться');
  });
});
