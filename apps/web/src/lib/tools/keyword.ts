/**
 * Keyword Difficulty Checker — ЧЕСТНАЯ эвристика, не реальная оценка конкуренции.
 *
 * Реальный difficulty (Ahrefs/Semrush) строится на данных бэлинков и выдачи.
 * У нас их нет. Оцениваем только то, что видно в самом слове:
 *  - длина: короткие ключи шире → конкуренция выше;
 *  - цифры/коды (sku, модель): нишевые → конкуренция ниже;
 *  - коммерческие слова (купить, цена, near me): намерение покупки → выше;
 *  - вопросительные/инфо-маркеры (что, как, why, how): информационное → ниже.
 *
 * Итог — балл 0–100 и подпись «эвристика по словам, не по данным выдачи».
 */

const COMMERCIAL: ReadonlySet<string> = new Set([
  'купить', 'цена', 'цены', 'стоимость', 'заказать', 'купити', 'buy', 'price', 'prices',
  'order', 'cheap', 'discount', 'скидка', 'акция', 'sale', 'near me', 'рядом', 'услуги',
  'service', 'services', 'for sale', 'аренда', 'rent', 'rental',
]);

const INFORMATIONAL: ReadonlySet<string> = new Set([
  'что', 'как', 'почему', 'зачем', 'сколько', 'какой', 'какая', 'какие', 'когда',
  'what', 'how', 'why', 'when', 'where', 'which', 'who', 'guide', 'tutorial',
  'обзор', 'инструкция', 'пример', 'примеры', 'советы', 'tips', 'vs',
]);

/** Разбить ключ на слова: по пробелам, маленькие. */
function words(keyword: string): string[] {
  return keyword
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '');
}

/**
 * Оценить сложность 0–100.
 *
 * Базовая ставка 50. Короткий ключ (≤2 слова) +15. Есть цифры +(-20) — нишево.
 * Коммерческое слово +15, информационное −10. Ограничение по шкале 5–95.
 */
export function estimateKeywordDifficulty(keyword: string): { readonly score: number; readonly level: 'low' | 'medium' | 'high'; readonly reasons: string[] } {
  const kw = keyword.trim();
  if (kw === '') {
    return { score: 0, level: 'low', reasons: ['empty keyword'] };
  }

  const list = words(kw);
  const reasons: string[] = [];
  let score = 50;

  if (list.length <= 2) {
    score += 15;
    reasons.push('short keyword → broader, more competitive');
  }
  if (/\d/.test(kw)) {
    score -= 20;
    reasons.push('contains digits → more specific');
  }
  const commercialCount = list.filter((word) => COMMERCIAL.has(word)).length;
  if (commercialCount > 0) {
    // Коммерческое намерение сильнее «короткого» бонуса: +15 за слово, минимум +20.
    score += Math.max(20, 15 * commercialCount);
    reasons.push('commercial intent words');
  }
  const infoCount = list.filter((word) => INFORMATIONAL.has(word)).length;
  if (infoCount > 0) {
    // Информационный запрос шире и обычно длиннее — -10 за слово, минимум -15.
    score -= Math.max(15, 10 * infoCount);
    reasons.push('informational intent words');
  }

  const clamped = Math.max(5, Math.min(95, score));
  const level = clamped < 40 ? 'low' : clamped < 70 ? 'medium' : 'high';
  return { score: clamped, level, reasons };
}
