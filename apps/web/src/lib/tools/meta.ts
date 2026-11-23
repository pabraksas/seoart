/**
 * AI Meta Description Generator и SEO Title Generator.
 *
 * «AI» здесь — честная эвристика: нет внешних LLM-вызовов, и это не обещание.
 * Генерация — из слов пользователя по шаблону, плюс лимиты длины (поиск
 * обрезает длинный текст: title ~60 символов, description ~160).
 */

/** Лимиты, в которые реально стоит попасть: дальше поиск обрезает. */
export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 160;

/** Сколько заголовков предложить, чтобы пользователь выбрал. */
const VARIANTS = 3;

/** Очистить вход: пробелы схлопнуть, по краям убрать. */
function clean(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Первую букву слова — заглавной, остальное — как есть. */
function capitalize(value: string): string {
  if (value === '') {
    return value;
  }
  const first = value.charAt(0);
  return first.toUpperCase() + value.slice(1);
}

export interface MetaSuggestion {
  readonly text: string;
  readonly length: number;
  readonly withinLimit: boolean;
}

/**
 * Meta Description: три варианта из ключевика и бенефита.
 * `benefit` — чем хорош продукт/страница; если не задан — только ключ.
 */
export function generateMetaDescriptions(keyword: string, benefit: string): MetaSuggestion[] {
  const key = clean(keyword);
  const good = clean(benefit);
  if (key === '') {
    return [];
  }
  const keyLower = key.charAt(0).toLowerCase() + key.slice(1);
  const base = good === '' ? keyLower : `${keyLower} — ${good.toLowerCase()}`;

  const candidates = [
    base,
    good === '' ? `${key} для вас: быстро, понятно, без лишнего.` : `${base} Узнайте, как ${keyLower} решает вашу задачу.`,
    good === '' ? `Всё про ${keyLower}: пошагово и по делу.` : `${capitalize(good)}: как ${keyLower} упрощает процесс.`,
  ];

  return candidates.slice(0, VARIANTS).map((text) => ({
    text,
    length: text.length,
    withinLimit: text.length <= DESCRIPTION_MAX,
  }));
}

/** SEO Title: три варианта, каждый ≤60 символов по возможности. */
export function generateTitles(keyword: string, brand: string): MetaSuggestion[] {
  const key = clean(keyword);
  const name = clean(brand);
  if (key === '') {
    return [];
  }
  const keyCap = capitalize(key);

  const candidates: string[] = [];
  if (name !== '') {
    candidates.push(`${keyCap} — ${name}`);
    candidates.push(`${keyCap} | ${name}`);
  } else {
    candidates.push(`${keyCap} — быстро, по делу`);
  }
  candidates.push(keyCap);

  return candidates.slice(0, VARIANTS).map((text) => ({
    text,
    length: text.length,
    withinLimit: text.length <= TITLE_MAX,
  }));
}

/** Проверить готовый текст: длина и лимит. Честный валидатор, не генератор. */
export function checkLength(text: string, limit: number): { readonly length: number; readonly withinLimit: boolean } {
  const value = clean(text);
  return { length: value.length, withinLimit: value.length > 0 && value.length <= limit };
}
