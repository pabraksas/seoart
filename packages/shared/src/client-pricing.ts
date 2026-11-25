/**
 * Денежные правила биллинга: цена для клиента и бюджет тарифа.
 *
 * Здесь только арифметика над числами — ни сети, ни базы, ни drizzle. Причина
 * простая: те же правила нужны и web (показать клиенту цену статьи и остаток
 * бюджета), и worker (записать затраты в `llm_calls`), и тестам (проверить
 * правило без контейнеров). Значит — чистые функции над `number`.
 *
 * Модель ценообразования (решение пользователя, 2026-11):
 *  - реальная стоимость запроса к LLM — то, что списывает OpenRouter (`cost_usd`);
 *  - клиентская цена — реальная стоимость **плюс** наценка сверху:
 *    real $1 → client $1.20, где $0.20 — маржа продукта (`client_cost_usd`);
 *  - у тарифа есть денежный бюджет (`plans.budget_usd`), равный цене тарифа:
 *    потратили больше — включается политика `accounts.budget_policy`.
 *
 * Почему деньги тут — `number`, а не строка из `numeric(12,6)`: на этом слое
 * мы считаем, а хранилище — строка. Граница честная: все результаты округляются
 * до 6 знаков (`MONEY_SCALE`), ровно до той точности, которую держит БД, поэтому
 * посчитанное число можно записать в колонку без потери смысла.
 */

import { AppError } from './errors';

// ── Масштаб и наценка ────────────────────────────────────────────────────────

/**
 * Знаков после запятой у денежных величин. Столько же держит PostgreSQL:
 * `llm_calls.cost_usd` — `numeric(12,6)`. Округлять до большего бессмысленно
 * (колонка обрез бы лишнее), до меньшего — теряли бы доли цента.
 */
export const MONEY_SCALE = 6;

/**
 * Наценка по умолчанию, процентов: 20% **сверху** реальной стоимости API,
 * то есть real $1 → client $1.20. Значение переопределяется переменной
 * `CLIENT_MARKUP_PERCENT` и фиксируется на каждом вызове модели в
 * `llm_calls.markup_percent`, чтобы история не переписывалась при смене тарифа.
 */
export const DEFAULT_CLIENT_MARKUP_PERCENT = 20;

/** Нижняя граница наценки: 0 — работаем по себестоимости. */
export const MIN_CLIENT_MARKUP_PERCENT = 0;

/** Верхняя граница наценки: 100 — не дороже двойной себестоимости. */
export const MAX_CLIENT_MARKUP_PERCENT = 100;

/** Суффикс id бесплатной модели в OpenRouter (`baidu/ernie-5.5-flash-preview:free`). */
export const FREE_MODEL_SUFFIX = ':free';

/** Значения enum `budget_policy` (packages/db/src/schema/enums.ts). */
export const BUDGET_POLICIES = ['free', 'pause'] as const;

export type BudgetPolicy = (typeof BUDGET_POLICIES)[number];

/** Политика по умолчанию: бюджет кончился — продолжаем на бесплатных моделях. */
export const DEFAULT_BUDGET_POLICY: BudgetPolicy = 'free';

// ── Проверки входа ───────────────────────────────────────────────────────────

/**
 * Денежное значение обязано быть конечным и неотрицательным.
 *
 * `NaN`, `Infinity` и отрицательные суммы приходят из побитого разбора ответа
 * провайдера или из багнутого расчёта. Молча превратить такое в 0 — значит
 * подарить клиенту запросы или нарисовать отрицательный маржащий отчёт,
 * поэтому падаем типизированной ошибкой как можно раньше.
 */
function assertUsd(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new AppError(
      'validation_error',
      `${label}: ожидалось конечное число не меньше 0, получено ${String(value)}`,
      { details: { label, value: String(value) } },
    );
  }
}

/** Проценты наценки: только целое из диапазона 0..100 (схема env — те же границы). */
function assertMarkupPercent(value: number, label = 'markupPercent'): void {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < MIN_CLIENT_MARKUP_PERCENT ||
    value > MAX_CLIENT_MARKUP_PERCENT
  ) {
    throw new AppError(
      'validation_error',
      `${label}: ожидалось целое число от ${MIN_CLIENT_MARKUP_PERCENT} до ${MAX_CLIENT_MARKUP_PERCENT}, получено ${String(value)}`,
      { details: { label, value: String(value) } },
    );
  }
}

// ── Округление ───────────────────────────────────────────────────────────────

/**
 * Сдвинуть десятичную запятую на `exponent` разрядов без двоичной ошибки.
 *
 * Наивное `value * 10 ** 6` даёт `1.005 * 1e6 = 1004.9999999999999`, и
 * округление уедет вниз. Сдвиг через экспоненциальную запись мантиссы точен:
 * `toExponential()` сохраняет все значащие цифры числа, а `Number` от готовой
 * десятичной строки округляется один раз и правильно.
 */
function shiftDecimal(value: number, exponent: number): number {
  const [mantissa, exponentPart] = value.toExponential().split('e');
  return Number(`${mantissa}e${Number(exponentPart) + exponent}`);
}

/**
 * Округлить денежное значение до 6 знаков — до точности колонки `numeric(12,6)`.
 *
 * `Math.round` округляет половину **от нуля**: 0.0000005 → 0.000001. Результат
 * всегда конечен; `-0` приводим к `0`, чтобы в отчётах и тестах не появлялось
 * «минус ноль».
 *
 * @throws AppError('validation_error') — NaN, ±Infinity, отрицательное значение.
 */
export function roundUsd(value: number): number {
  assertUsd(value, 'roundUsd');
  const rounded = Math.round(shiftDecimal(value, MONEY_SCALE));
  return rounded === 0 ? 0 : shiftDecimal(rounded, -MONEY_SCALE);
}

// ── Цена для клиента ─────────────────────────────────────────────────────────

/**
 * Клиентская цена запроса: реальная стоимость + наценка сверху.
 *
 * `clientCostUsd(1, 20) = 1.2` — за запрос, который обошёлся нам в $1, клиент
 * платит $1.20. При реальной цене 0 (бесплатная модель) клиентская цена тоже 0:
 * наценка от нуля — ноль, а не «минимальная плата».
 *
 * @param realUsd реальная стоимость ответа модели, та что в `llm_calls.cost_usd`.
 * @param markupPercent наценка в процентах, целое 0..100.
 * @throws AppError('validation_error') — отрицательные, NaN, Infinity, дробный процент.
 */
export function clientCostUsd(
  realUsd: number,
  markupPercent: number = DEFAULT_CLIENT_MARKUP_PERCENT,
): number {
  assertUsd(realUsd, 'realUsd');
  assertMarkupPercent(markupPercent);
  if (realUsd === 0 || markupPercent === 0) {
    return realUsd === 0 ? 0 : roundUsd(realUsd);
  }
  return roundUsd(realUsd * (1 + markupPercent / 100));
}

/**
 * Маржа — то, что зарабатывает продукт на запросе: `client − real`.
 *
 * `marginUsd(1, 20) = 0.2`. Считаем из уже округлённой клиентской цены, чтобы
 * выполнялось тождество `real + margin = client` в той же точности, в какой
 * значения лежат в БД (иначе в отчёте на $0.20 маржи не из чего было бы сложить).
 *
 * @throws AppError('validation_error') — те же условия, что и в `clientCostUsd`.
 */
export function marginUsd(
  realUsd: number,
  markupPercent: number = DEFAULT_CLIENT_MARKUP_PERCENT,
): number {
  assertUsd(realUsd, 'realUsd');
  assertMarkupPercent(markupPercent);
  return roundUsd(clientCostUsd(realUsd, markupPercent) - realUsd);
}

// ── Бесплатные модели ────────────────────────────────────────────────────────

/**
 * Бесплатна ли модель: id OpenRouter заканчивается на `:free`.
 *
 * Суффикс — единственный источник правды: у бесплатной модели нулевая цена у
 * провайдера, и строки в `llm_calls` с такими id не должны ни входить в
 * себестоимость, ни расходовать денежный бюджет. Сравнение регистронезависимое
 * и по `trim()`: id приходят из `.env`, где случайный пробел или верхний регистр
 * не должны превращать бесплатную модель в платную.
 *
 * `null` и `undefined` — «модель неизвестна»: это не бесплатная модель.
 */
export function isFreeModel(model: string | null | undefined): boolean {
  if (typeof model !== 'string') {
    return false;
  }
  return model.trim().toLowerCase().endsWith(FREE_MODEL_SUFFIX);
}

/**
 * Клиентская цена с учётом бесплатности модели.
 *
 * Правила встречаются в двух местах — при записи затрат и при прогнозе, — и оба
 * должны отвечать одинаково: у `:free`-модели цена 0 независимо от того, какая
 * сумма случайно оказалась в `cost_usd` (исторические строки до миграции 0008
 * хранили для `:free` консервативную оценку до $3.48 при фактическом нуле).
 *
 * @throws AppError('validation_error') — на некорректной сумме или проценте.
 */
export function clientCostForModelUsd(
  model: string | null | undefined,
  realUsd: number,
  markupPercent: number = DEFAULT_CLIENT_MARKUP_PERCENT,
): number {
  if (isFreeModel(model)) {
    assertUsd(realUsd, 'realUsd');
    assertMarkupPercent(markupPercent);
    return 0;
  }
  return clientCostUsd(realUsd, markupPercent);
}

// ── Денежный бюджет тарифа ───────────────────────────────────────────────────

/**
 * Сколько долларов бюджета тарифа осталось.
 *
 * Остаток не уходит в минус: `plans.budget_usd` — это потолок расходов на
 * период, и отрицательный остаток означал бы «клиент должен нам», чего биллинг
 * не предполагает. Перерасход виден по тому, что остаток равен нулю, а политику
 * (`free` | `pause`) выбирает уже вызывающий код по `accounts.budget_policy`.
 *
 * @param budgetUsd бюджет периода, `plans.budget_usd` или `subscriptions.budget_snapshot`.
 * @param spentUsd сколько уже потрачено, сумма `llm_calls.cost_usd` за период.
 * @throws AppError('validation_error') — отрицательные, NaN, Infinity.
 */
export function remainingBudgetUsd(budgetUsd: number, spentUsd: number): number {
  assertUsd(budgetUsd, 'budgetUsd');
  assertUsd(spentUsd, 'spentUsd');
  const left = budgetUsd - spentUsd;
  if (left <= 0) {
    return 0;
  }
  return roundUsd(left);
}

/**
 * Исчерпан ли бюджет: потрачено не меньше бюджета.
 *
 * Отдельная функция потому, что «остаток = 0» двусмысленно: так же выглядит
 * тариф с нулевым бюджетом, где ещё ничего не потрачено. Здесь ответ честен
 * и для нулевого бюджета: $0 бюджета исчерпан $0 расходов — идти можно только
 * на бесплатные модели.
 *
 * @throws AppError('validation_error') — те же условия, что и в `remainingBudgetUsd`.
 */
export function isBudgetExhausted(budgetUsd: number, spentUsd: number): boolean {
  assertUsd(budgetUsd, 'budgetUsd');
  assertUsd(spentUsd, 'spentUsd');
  return spentUsd >= budgetUsd;
}
