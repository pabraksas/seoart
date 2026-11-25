/**
 * Публичные цены моделей OpenRouter — нужны, чтобы оценить будущую статью в
 * долларах, когда в истории ещё нечего усреднять (или история есть, но мы
 * хотим показать цену «на сегодня»).
 *
 * Источник — публичный `GET https://openrouter.ai/api/v1/models`: он отдаёт
 * список моделей без ключа, и ключ мы не читаем и не передаём никогда
 * (в dev-среде `OPENROUTER_API_KEY` в контейнер вообще не попадает). В ответе
 * у каждой модели есть `pricing.prompt` и `pricing.completion` — строки в USD
 * за ОДИН токен (`"0.0000003"` = $0.30 за миллион), поэтому стоимость —
 * токены × цена (см. `costUsdFromPrice`).
 *
 * Четыре правила, которые держит этот файл:
 *   - цена 0 настоящая: модели с суффиксом `:free` стоят 0, и это данные, а не
 *     отсутствие данных (см. `parsePriceValue` — ноль проходит, мусор нет);
 *   - ответ кэшируется в памяти процесса на `PRICES_TTL_MS`: список моделей
 *     меняется редко, а гонять 1 МБ JSON на каждый запрос глупо;
 *   - любой сбой (нет сети, не-2xx, битый JSON, пустой список) — не исключение,
 *     а возврат: сначала последний удачный прайс возрастом до
 *     `PRICES_STALE_MAX_MS`, и только если его нет — `null`. Вызывающий код сам
 *     решает, чем закрывать пробел (в прогнозе — медиана `cost_usd` из
 *     истории), `/api/usage/estimate` всё равно отвечает корректный JSON;
 *   - после сбоя повторный запрос не раньше чем через `PRICES_FAILURE_TTL_MS`,
 *     чтобы недоступный OpenRouter не тормозил каждый запрос.
 *
 * Сеть и время — параметры (`fetchImpl`, `now`), поэтому тесты прогоняют парсинг
 * и кэш без сети.
 */

/** Публичный список моделей: доступен без авторизации. */
export const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';

/** Сколько живёт кэш таблицы цен: 10 минут. */
export const PRICES_TTL_MS = 10 * 60 * 1000;

/** Неудачный запрос повторяем не сразу, а через минуту: сбой чаще временный. */
export const PRICES_FAILURE_TTL_MS = 60 * 1000;

/**
 * Как долго последний удачный прайс годится как запасной при сбое: 24 часа.
 *
 * Цена модели за сутки не успевает стать неправдой, а OpenRouter периодически
 * отвечает 403 «Access denied by security policy» на безключевые запросы со
 * своего же IP. Выбрасывать из-за этого известный прайс и считать статью по
 * старым суммам из истории — значит показать человеку выдуманные доллары.
 */
export const PRICES_STALE_MAX_MS = 24 * 60 * 60 * 1000;

/** Таймаут запроса к OpenRouter, мс. */
export const PRICES_TIMEOUT_MS = 5_000;

/** Ответ список моделей весит ~1 МБ; больше этого — не наш формат. */
export const PRICES_MAX_BODY_BYTES = 4_000_000;

/** Цена одной модели в USD за один токен. */
export interface ModelPrice {
  readonly prompt: number;
  readonly completion: number;
}

/** Таблица цен: ключ — id модели ровно как он лежит в `llm_calls.model`. */
export type PriceTable = Readonly<Record<string, ModelPrice>>;

/** Тот же `fetch`, что подменяют тесты. */
export type FetchLike = typeof fetch;

// ── Парсинг ──────────────────────────────────────────────────────────────────

/**
 * Цена из ответа API: строка `"0.0000003"`, число, `null`, `"NA"`, отрицательная.
 *
 * Возвращает `null`, если цене нельзя верить: не строка/число, не конечное
 * число, отрицательное (у OpenRouter такое бывает как «нет данных», например
 * `-1` или `"NA"`). Ноль — настоящая цена бесплатной модели, его сохраняем.
 */
export function parsePriceValue(raw: unknown): number | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') {
    return null;
  }
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (typeof raw === 'string' && text === '') {
    return null;
  }
  const value = typeof raw === 'number' ? raw : Number(text);
  if (!Number.isFinite(value) || value < 0) {
    return null;
  }
  return value;
}

/**
 * Ответ `/models` → таблица цен.
 *
 * Разбираются только записи вида `{ id: string, pricing: { prompt, completion } }`,
 * у которых обе цены пригодны: половина цены не лучше ничего — по одной цене
 * стоимость не посчитать, а отличить «дешёвая» от «неизвестная» потом нельзя.
 * Дубликаты id: первая запись выигрывает.
 */
export function parseModelsResponse(payload: unknown): PriceTable {
  const data = (payload as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) {
    return {};
  }

  const table: Record<string, ModelPrice> = {};
  for (const entry of data) {
    const id = (entry as { id?: unknown } | null)?.id;
    if (typeof id !== 'string' || id === '' || id in table) {
      continue;
    }
    const pricing = (entry as { pricing?: unknown } | null)?.pricing as
      | { prompt?: unknown; completion?: unknown }
      | null
      | undefined;
    const prompt = parsePriceValue(pricing?.prompt);
    const completion = parsePriceValue(pricing?.completion);
    if (prompt === null || completion === null) {
      continue;
    }
    table[id] = { prompt, completion };
  }
  return table;
}

/** Цена модели или `null`, если её нет в таблице (модель известна, цены нет). */
export function priceOf(table: PriceTable, model: string): ModelPrice | null {
  return table[model] ?? null;
}

/**
 * Бесплатна ли модель по одному своему id, без обращения к API.
 *
 * OpenRouter помечает бесплатные варианты суффиксом `:free` — это и есть его
 * прайс (0 USD за токен), поэтому такой id самодостаточен: если список моделей
 * не загрузился, бесплатную модель всё равно нельзя оценивать по деньгам из
 * истории. История `llm_calls` тут не источник истины: в ней лежат и старые
 * суммы, посчитанные консервативной ценой-запасом до того, как воркер начал
 * писать реальные 0.
 */
export function isFreeModelId(model: string): boolean {
  return model.endsWith(':free');
}

/** Цена «ноль за вход и за выход» — бесплатный вариант модели в прайсе. */
export function isZeroPrice(price: ModelPrice): boolean {
  return price.prompt === 0 && price.completion === 0;
}

// ── Стоимость по цене ────────────────────────────────────────────────────────

/** Знаков после запятой у денег: столько же, сколько у `llm_calls.cost_usd`. */
const COST_SCALE = 1_000_000;

/**
 * Стоимость вызова по цене OpenRouter.
 *
 * ВАЖНО про размерности. `pricing.prompt` в ответе API — USD за ОДИН токен
 * (например `"0.0000003"` для `google/gemini-2.5-flash`, что и есть
 * $0.30 за миллион). Поэтому стоимость — это токены × цена, а не
 * «токены / 1e6 × цена»: деление на миллион нужно только когда цена
 * выражена за миллион токенов (как в `DEFAULT_PRICING` пакета agents).
 * Проверка порядка: 1 000 000 токенов входа по $0.30/млн (то есть по
 * 0.0000003 за токен) = ровно 0.30 USD. Округление — до 6 знаков, та же
 * сетка, что у `llm_calls.cost_usd`. Отрицательный ноль плавающей точки
 * сводим к нулю, иначе в JSON появится «-0».
 */
export function costUsdFromPrice(
  usage: { readonly promptTokens: number; readonly completionTokens: number },
  price: ModelPrice,
): number {
  const usd = usage.promptTokens * price.prompt + usage.completionTokens * price.completion;
  const rounded = Math.round(usd * COST_SCALE) / COST_SCALE;
  return rounded === 0 ? 0 : rounded;
}

// ── Кэш процесса ─────────────────────────────────────────────────────────────

interface PriceCacheEntry {
  readonly url: string;
  /** Момент записи, мс с эпохи. */
  readonly at: number;
  readonly prices: PriceTable;
}

/**
 * Кэш на весь процесс Next (один модуль — одно состояние). Между запросами
 * таблица цен не нужна нигде, кроме `/api/usage/estimate`, поэтому инвалидация
 * по времени, без подписок.
 *
 * Держим два факта: последний удачный ответ (`good`) и до какого момента
 * повторную сеть не трогаем (`retryAfter`). Такая форма нужна, чтобы сбой
 * не обесценивал уже известное: OpenRouter иногда отвечает 403 по своей
 * политике доступа, и тогда честнее посчитать прогноз по недавно полученному
 * прайсу, чем выбросить его и уйти в историю.
 */
let good: PriceCacheEntry | null = null;
let retryAfter = 0;

/** Забыть кэш — только для тестов. */
export function resetPriceCache(): void {
  good = null;
  retryAfter = 0;
}

/** Возраст последней удачной таблицы в мс, или `null`, если её нет. */
export function priceCacheAgeMs(now: number = Date.now()): number | null {
  return good === null ? null : now - good.at;
}

/** Сколько мс последняя удачная таблица ещё считается свежей. */
export function priceCacheFreshMs(now: number = Date.now()): number {
  if (good === null) {
    return 0;
  }
  return Math.max(0, PRICES_TTL_MS - (now - good.at));
}

/**
 * Таблица цен OpenRouter: из кэша или одним запросом.
 *
 * `null` означает «цен мы не знаем вовсе» — вызывающий решает сам, чем
 * закрывать пробел (в прогнозе это медиана `cost_usd` из истории). Порядок:
 * свежий кэш → если он протух, но не старше `PRICES_STALE_MAX_MS`, отдать его
 * же при сбое сети → иначе `null`. Пустой список моделей в ответе считается
 * сбоем: цены по нему не взять.
 *
 * Запрос без `Authorization`: эндпоинт публичный, ключ здесь не нужен и брать
 * его из окружения мы не имеем права.
 */
export async function loadPriceTable(options: {
  readonly fetchImpl?: FetchLike;
  readonly now?: () => number;
  readonly url?: string;
  readonly timeoutMs?: number;
} = {}): Promise<PriceTable | null> {
  const now = options.now?.() ?? Date.now();
  const url = options.url ?? OPENROUTER_MODELS_URL;
  const fetchImpl: FetchLike = options.fetchImpl ?? fetch;

  if (good !== null && good.url === url && now - good.at < PRICES_TTL_MS) {
    return good.prices;
  }
  if (now < retryAfter) {
    return stalePrices(url, now);
  }

  const prices = await requestPriceTable(url, fetchImpl, options.timeoutMs ?? PRICES_TIMEOUT_MS);
  if (prices !== null) {
    good = { url, at: now, prices };
    retryAfter = 0;
    return prices;
  }

  retryAfter = now + PRICES_FAILURE_TTL_MS;
  return stalePrices(url, now);
}

/** Последний удачный ответ, если он ещё не старше `PRICES_STALE_MAX_MS`. */
function stalePrices(url: string, now: number): PriceTable | null {
  if (good === null || good.url !== url || now - good.at > PRICES_STALE_MAX_MS) {
    return null;
  }
  return good.prices;
}

/** Один запрос + парсинг. Любая неприятность — `null`, исключений наружу не пускаем. */
async function requestPriceTable(
  url: string,
  fetchImpl: FetchLike,
  timeoutMs: number,
): Promise<PriceTable | null> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return null;
  }

  if (!response.ok) {
    return null;
  }

  let body: ArrayBuffer;
  try {
    body = await response.arrayBuffer();
  } catch {
    return null;
  }

  if (body.byteLength > PRICES_MAX_BODY_BYTES) {
    return null;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder('utf-8').decode(body));
  } catch {
    return null;
  }

  const table = parseModelsResponse(payload);
  return Object.keys(table).length === 0 ? null : table;
}
