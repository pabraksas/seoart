import { beforeEach, describe, expect, it } from 'vitest';

import {
  PRICES_FAILURE_TTL_MS,
  PRICES_STALE_MAX_MS,
  PRICES_TTL_MS,
  OPENROUTER_MODELS_URL,
  costUsdFromPrice,
  isFreeModelId,
  isZeroPrice,
  loadPriceTable,
  parseModelsResponse,
  parsePriceValue,
  priceCacheAgeMs,
  priceCacheFreshMs,
  priceOf,
  resetPriceCache,
  type FetchLike,
} from './model-prices';

/**
 * Ответ-заглушка в формате публичного `/models`: семь записей, из которых
 * пригодны ровно две — бесплатная (цена 0) и платная.
 */
const PAYLOAD = {
  data: [
    { id: 'm/free', pricing: { prompt: '0', completion: '0' } },
    { id: 'm/paid', pricing: { prompt: '0.0000003', completion: '0.0000025' } },
    { id: 'm/partial', pricing: { prompt: '0.0000001' } },
    { id: 'm/negative', pricing: { prompt: '-1', completion: 'NA' } },
    { id: 'm/no-pricing' },
    { pricing: { prompt: '0.0000001', completion: '0.0000002' } },
    { id: 'm/paid', pricing: { prompt: '9', completion: '9' } },
  ],
};

/** Транспорт-заглушка: помнит каждый вызов и отвечает тем, что попросили. */
function stub(
  payload: unknown,
  init: { status?: number; throws?: boolean; rawBody?: string } = {},
): { fetchImpl: FetchLike; requests: { url: string; headers: Record<string, string> }[] } {
  const requests: { url: string; headers: Record<string, string> }[] = [];
  const fetchImpl = (async (
    input: string | URL | Request,
    options?: RequestInit,
  ): Promise<Response> => {
    const headers = (options?.headers ?? {}) as Record<string, string>;
    requests.push({ url: String(input), headers });
    if (init.throws === true) {
      throw new TypeError('fetch failed');
    }
    const body =
      init.rawBody ?? (typeof payload === 'string' ? payload : JSON.stringify(payload));
    return new Response(body, { status: init.status ?? 200 });
  }) as unknown as FetchLike;
  return { fetchImpl, requests };
}

/** Часы, которые крутим вручную: кэш проверяет время, а не счётчики. */
function clock(start = 1_700_000_000_000): { now: () => number; advance: (ms: number) => void } {
  let current = start;
  return { now: () => current, advance: (ms: number) => (current += ms) };
}

beforeEach(() => {
  resetPriceCache();
});

describe('parsePriceValue', () => {
  it('читает цену строкой за токен', () => {
    expect(parsePriceValue('0.0000003')).toBe(0.0000003);
  });

  it('ноль — настоящая цена бесплатной модели', () => {
    expect(parsePriceValue('0')).toBe(0);
    expect(parsePriceValue(0)).toBe(0);
  });

  it('принимает число и обрезает пробелы', () => {
    expect(parsePriceValue(0.0000025)).toBe(0.0000025);
    expect(parsePriceValue('  0.0000005 ')).toBe(0.0000005);
  });

  it('отвергает мусор: строки, пустоту, NaN, бесконечность, отрицательные', () => {
    expect(parsePriceValue('NA')).toBeNull();
    expect(parsePriceValue('')).toBeNull();
    expect(parsePriceValue('  ')).toBeNull();
    expect(parsePriceValue(Number.NaN)).toBeNull();
    expect(parsePriceValue(Number.POSITIVE_INFINITY)).toBeNull();
    expect(parsePriceValue('-1')).toBeNull();
    expect(parsePriceValue(-0.5)).toBeNull();
    expect(parsePriceValue(null)).toBeNull();
    expect(parsePriceValue(undefined)).toBeNull();
    expect(parsePriceValue({ prompt: '1' })).toBeNull();
  });
});

describe('parseModelsResponse', () => {
  it('берёт только записи с обеими ценами', () => {
    const table = parseModelsResponse(PAYLOAD);
    expect(Object.keys(table).sort()).toEqual(['m/free', 'm/paid']);
    expect(table['m/paid']).toEqual({ prompt: 0.0000003, completion: 0.0000025 });
    expect(table['m/free']).toEqual({ prompt: 0, completion: 0 });
  });

  it('при равном id первая запись выигрывает', () => {
    expect(parseModelsResponse(PAYLOAD)['m/paid']?.prompt).toBe(0.0000003);
  });

  it('битый ответ — пустая таблица, а не исключение', () => {
    expect(parseModelsResponse(null)).toEqual({});
    expect(parseModelsResponse({})).toEqual({});
    expect(parseModelsResponse({ data: {} })).toEqual({});
    expect(parseModelsResponse([])).toEqual({});
  });
});

describe('priceOf', () => {
  it('известная модель — её цена, неизвестная — null', () => {
    const table = parseModelsResponse(PAYLOAD);
    expect(priceOf(table, 'm/free')).toEqual({ prompt: 0, completion: 0 });
    expect(priceOf(table, 'm/нет-такой')).toBeNull();
  });
});

describe('isFreeModelId и isZeroPrice', () => {
  it('суффикс :free — бесплатная модель OpenRouter', () => {
    expect(isFreeModelId('baidu/ernie-5.5-flash-preview:free')).toBe(true);
    expect(isFreeModelId('particle-ai/particle-1:free')).toBe(true);
  });

  it('платная модель не считается бесплатной', () => {
    expect(isFreeModelId('particle-ai/particle-1')).toBe(false);
    expect(isFreeModelId('vendor/free-run')).toBe(false);
    expect(isFreeModelId('')).toBe(false);
  });

  it('ноль в прайсе с обеих сторон — бесплатная цена', () => {
    expect(isZeroPrice({ prompt: 0, completion: 0 })).toBe(true);
    expect(isZeroPrice({ prompt: 0, completion: 0.0000001 })).toBe(false);
  });
});

describe('costUsdFromPrice', () => {
  it('миллион токенов входа по $0.30/млн = 0.30 USD', () => {
    const price = { prompt: 0.0000003, completion: 0.0000025 };
    expect(costUsdFromPrice({ promptTokens: 1_000_000, completionTokens: 0 }, price)).toBe(0.3);
  });

  it('вход и выход считаются раздельно', () => {
    const price = { prompt: 0.0000003, completion: 0.0000025 };
    expect(costUsdFromPrice({ promptTokens: 2000, completionTokens: 30_000 }, price)).toBe(0.0756);
  });

  it('бесплатная модель даёт ровно 0, а не -0', () => {
    const cost = costUsdFromPrice({ promptTokens: 12_345, completionTokens: 678 }, {
      prompt: 0,
      completion: 0,
    });
    expect(cost).toBe(0);
    expect(Object.is(cost, -0)).toBe(false);
  });

  it('округляет до сетки numeric(12,6)', () => {
    const price = { prompt: 0.00000037, completion: 0 };
    expect(costUsdFromPrice({ promptTokens: 333, completionTokens: 0 }, price)).toBe(0.000123);
  });
});

describe('loadPriceTable', () => {
  it('один запрос на несколько обращений: кэш 10 минут', async () => {
    const { fetchImpl, requests } = stub(PAYLOAD);
    const time = clock();

    const first = await loadPriceTable({ fetchImpl, now: time.now });
    const second = await loadPriceTable({ fetchImpl, now: time.now });

    expect(first?.['m/paid']?.completion).toBe(0.0000025);
    expect(second).toBe(first);
    expect(requests).toHaveLength(1);
  });

  it('после истечения TTL таблицу запрашивает заново', async () => {
    const { fetchImpl, requests } = stub(PAYLOAD);
    const time = clock();

    await loadPriceTable({ fetchImpl, now: time.now });
    time.advance(PRICES_TTL_MS - 1);
    await loadPriceTable({ fetchImpl, now: time.now });
    expect(requests).toHaveLength(1);

    time.advance(1);
    await loadPriceTable({ fetchImpl, now: time.now });
    expect(requests).toHaveLength(2);
  });

  it('ходит на публичный url без ключа', async () => {
    const { fetchImpl, requests } = stub(PAYLOAD);
    await loadPriceTable({ fetchImpl, now: clock().now });

    expect(requests[0]?.url).toBe(OPENROUTER_MODELS_URL);
    const headers = requests[0]?.headers ?? {};
    const authKeys = Object.keys(headers).filter((key) => key.toLowerCase() === 'authorization');
    expect(authKeys).toHaveLength(0);
  });

  it('сбой сети — null, и повторная попытка не раньше короткого TTL', async () => {
    const { fetchImpl, requests } = stub(null, { throws: true });
    const time = clock();

    expect(await loadPriceTable({ fetchImpl, now: time.now })).toBeNull();
    time.advance(PRICES_FAILURE_TTL_MS - 1);
    expect(await loadPriceTable({ fetchImpl, now: time.now })).toBeNull();
    expect(requests).toHaveLength(1);

    time.advance(1);
    expect(await loadPriceTable({ fetchImpl, now: time.now })).toBeNull();
    expect(requests).toHaveLength(2);
  });

  it('сбой — не надоедает: успех после короткого TTL всё ещё возможен', async () => {
    const failing = stub(null, { throws: true });
    const time = clock();
    expect(await loadPriceTable({ fetchImpl: failing.fetchImpl, now: time.now })).toBeNull();

    time.advance(PRICES_FAILURE_TTL_MS + 1);
    const working = stub(PAYLOAD);
    const table = await loadPriceTable({ fetchImpl: working.fetchImpl, now: time.now });
    expect(table?.['m/free']).toEqual({ prompt: 0, completion: 0 });
  });

  it('сбой после TTL — отдаём последний удачный прайс, а не null', async () => {
    const good = stub(PAYLOAD);
    const time = clock();
    const first = await loadPriceTable({ fetchImpl: good.fetchImpl, now: time.now });

    time.advance(PRICES_TTL_MS + 1);
    const broken = stub(null, { status: 403 });
    const afterFailure = await loadPriceTable({ fetchImpl: broken.fetchImpl, now: time.now });

    expect(afterFailure).not.toBeNull();
    expect(afterFailure?.['m/paid']).toEqual({ prompt: 0.0000003, completion: 0.0000025 });
    expect(good.requests).toHaveLength(1);

    // В окно ретрая сеть не трогаем, но прайс всё равно отдаём.
    time.advance(1_000);
    const cachedFailure = await loadPriceTable({ fetchImpl: broken.fetchImpl, now: time.now });
    expect(cachedFailure).toEqual(afterFailure);
    expect(broken.requests).toHaveLength(1);
    expect(first).not.toBeNull();
  });

  it('последний удачный старше stale-окна — уже null, историю не подменяем выдумкой', async () => {
    const good = stub(PAYLOAD);
    const time = clock();
    await loadPriceTable({ fetchImpl: good.fetchImpl, now: time.now });

    time.advance(PRICES_TTL_MS + PRICES_STALE_MAX_MS + 1);
    const broken = stub(null, { throws: true });
    expect(await loadPriceTable({ fetchImpl: broken.fetchImpl, now: time.now })).toBeNull();
  });

  it('окно ретрая бережёт сеть: даже рабочий транспорт не дёргается раньше срока', async () => {
    const broken = stub(null, { status: 403 });
    const time = clock();
    await loadPriceTable({ fetchImpl: broken.fetchImpl, now: time.now });

    const working = stub(PAYLOAD);
    expect(await loadPriceTable({ fetchImpl: working.fetchImpl, now: time.now })).toBeNull();
    expect(working.requests).toHaveLength(0);

    time.advance(PRICES_FAILURE_TTL_MS + 1);
    const table = await loadPriceTable({ fetchImpl: working.fetchImpl, now: time.now });
    expect(table?.['m/paid']?.completion).toBe(0.0000025);
  });

  it('fresh: сколько ещё живёт свежий прайс, у сбоя — 0', async () => {
    const { fetchImpl } = stub(PAYLOAD);
    const time = clock();
    expect(priceCacheFreshMs(time.now())).toBe(0);

    await loadPriceTable({ fetchImpl, now: time.now });
    expect(priceCacheFreshMs(time.now())).toBe(PRICES_TTL_MS);
    time.advance(PRICES_TTL_MS);
    expect(priceCacheFreshMs(time.now())).toBe(0);
  });

  it('не-2xx — null', async () => {
    const { fetchImpl } = stub({ data: [] }, { status: 503 });
    expect(await loadPriceTable({ fetchImpl, now: clock().now })).toBeNull();
  });

  it('битый JSON — null', async () => {
    const { fetchImpl } = stub(null, { rawBody: '{not json' });
    expect(await loadPriceTable({ fetchImpl, now: clock().now })).toBeNull();
  });

  it('пустой список моделей — null: цен по нему не взять', async () => {
    const { fetchImpl } = stub({ data: [] });
    expect(await loadPriceTable({ fetchImpl, now: clock().now })).toBeNull();
  });

  it('resetPriceCache заставляет запросить заново', async () => {
    const { fetchImpl, requests } = stub(PAYLOAD);
    const time = clock();

    await loadPriceTable({ fetchImpl, now: time.now });
    resetPriceCache();
    await loadPriceTable({ fetchImpl, now: time.now });
    expect(requests).toHaveLength(2);
  });

  it('age кэша: нет кэша — null, есть — сколько прошло', async () => {
    const { fetchImpl } = stub(PAYLOAD);
    const time = clock();
    expect(priceCacheAgeMs(time.now())).toBeNull();

    await loadPriceTable({ fetchImpl, now: time.now });
    time.advance(5_000);
    expect(priceCacheAgeMs(time.now())).toBe(5_000);
  });
});
