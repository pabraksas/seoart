/**
 * Чистые функции форматирования для раздела «Статистика» (/app/usage) и
 * блока прогноза на странице проекта.
 *
 * Без БД, словаря и DOM: на входе — числа из JSON API, на выходе — строки.
 * Токены — целые (Math.round + разделители тысяч), доллары — до четырёх
 * знаков после точки (стоимость статьи часто ниже доллара). Даты — ISO из
 * API; «2026-11-22» показываем целиком, «2026-11-22T10:30:00Z» — до даты,
 * чтобы строка по дням и строка статьи читались одинаково.
 */

/** Токены: целое, разделитель тысяч — «», (U+202F narrow no-break space). */
export function formatTokens(value: number | string | null | undefined): string {
  const parsed = toNumber(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return '0';
  }
  return Math.round(parsed)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
}

/**
 * Стоимость в долларах: знак «$», не больше 4 знаков после точки, без
 * хвостовых нулей; «0.000001» не обнуляется и не превращается в научную
 * запись — показываем «$0.000001» с тем же правилом хвостовых нулей.
 */
export function formatCostUsd(value: number | string | null | undefined): string {
  const parsed = toNumber(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return '$0';
  }
  // 6 знаков покрывает scale(cost_usd) схемы и не даёт экспонентной записи
  // для значений до 0.000001; хвостовые нули срезаем.
  const trimmed = parsed.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
  return `$${trimmed}`;
}

/**
 * «≈ N токенов · ≈ $X · 1 кредит»: готовые числа из прогноза API — в строку
 * для подписи рядом с кнопкой Generate now.
 */
export function formatEstimateLine(totalTokens: number, costUsd: number): string {
  return `≈ ${formatTokens(totalTokens)} · ≈ ${formatCostUsd(costUsd)}`;
}

/** Дата из byDay/articles: «2026-11-22» или ISO с временем — до даты. */
export function formatDay(date: string | null | undefined): string {
  if (date === null || date === undefined || date === '') {
    return '—';
  }
  if (!/^\d{4}-\d{2}-\d{2}/.test(date)) {
    // Строка, которую мы не умеем читать: не додумываем, показываем как есть.
    return date;
  }
  return date.slice(0, 10);
}

/**
 * Высота столбика по дням в процентах: значение против максимума серии.
 * Ноль и пустая серия — 0, не NaN и не Infinity.
 */
export function barPercent(value: number, maxValue: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  if (!Number.isFinite(maxValue) || maxValue <= 0) {
    return 0;
  }
  const percent = (value / maxValue) * 100;
  return Number.isFinite(percent) ? Math.min(100, percent) : 0;
}

/** Среднее на статью: деление с защитой от нуля; 2 знака не нужны — округляем до целого. */
export function averagePerArticle(totalTokens: number, articles: number): number {
  if (!Number.isFinite(totalTokens) || totalTokens < 0) {
    return 0;
  }
  if (!Number.isFinite(articles) || articles <= 0) {
    return 0;
  }
  return Math.round(totalTokens / articles);
}

/** Число статей: число или строка из API, мусор — 0. */
export function countArticles(value: number | string | null | undefined): number {
  const parsed = toNumber(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return Math.round(parsed);
}

function toNumber(value: number | string | null | undefined): number {
  if (value === null || value === undefined) {
    return NaN;
  }
  if (typeof value === 'number') {
    return value;
  }
  return parseFloat(value);
}
