/**
 * Оценка приоритета ключевого запроса.
 *
 * Детерминированная чистая функция: по тем же входам даёт тот же результат,
 * потому что порядок «сколько раз фраза встречается в источниках» и
 * «попала ли в ключевые страницы сайта» фиксирован. Тест может передать
 * любые входы и проверить точное число, а не «похоже на число».
 */

import type { Intent } from './types';

/** Входы, от которых зависит приоритет. */
export interface ScoreInput {
  /** Сколько раз нормализованная фраза встретилась в источниках. */
  readonly occurrences: number;
  /** Была ли фраза в заголовке/описании ключевой страницы (isKey). */
  readonly inKeyPage: boolean;
  /** Сколько слов в фразе после нормализации. */
  readonly wordCount: number;
  /** Интент запроса. */
  readonly intent: Intent;
}

/**
 * Приоритет = вес частоты + бонус ключевой страницы + бонус длины + бонус интента.
 *
 * - Частота: +5 за каждый вхождение. Фраза, повторившаяся 3 раза в 3 разных
 *   источниках, важнее той, что попала в один заголовок.
 * - Ключевая страница: +10. Если фраза в заголовке главной или раздела —
 *   это тема, которой сайт реально занимается.
 * - Длина 2–6 слов: +5. Слишком короткие — слишком общие, слишком длинные —
 *   слишком узкие. 1 и 7+ слов — без бонуса.
 * - Интент: transactional +4 (покупка/конверсия), commercial +3 (сравнение/
 *   выбор), navigational +2 (бренд/название), informational +0 (фон).
 */
export function scorePriority(input: ScoreInput): number {
  const frequency = input.occurrences * 5;
  const keyPage = input.inKeyPage ? 10 : 0;
  const length = input.wordCount >= 2 && input.wordCount <= 6 ? 5 : 0;
  const intent =
    input.intent === 'transactional' ? 4 :
    input.intent === 'commercial' ? 3 :
    input.intent === 'navigational' ? 2 : 0;
  return frequency + keyPage + length + intent;
}
