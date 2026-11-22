/**
 * Промпт финального шага: модель получает список кандидатов и возвращает
 * ровно `count` идей с `title`/`angle`/`keyword`/`intent`.
 *
 * Версия промпта — константа, попадает в текст. Так можно понять, какой
 * генерацией получена конкретная идея, когда правила поменяются (раздел 8
 * дизайна, как в `pipeline/prompts.ts`).
 */

import type { IdeationContext, Intent } from './types';
import type { RawCandidateLike } from './promptTypes';

/** Версия промпта. Меняется вместе с правилами ниже. */
export const IDEATION_PROMPT_VERSION = 'v1';

export interface IdeationPrompt {
  readonly system: string;
  readonly prompt: string;
}

/**
 * Язык ответа: код языка и человеческим языком, чтобы модель не угадывала.
 * Дублируем маппинг из `pipeline/prompts.ts`: пакет `agents` не должен
 * зависеть от конкретного шага.
 */
function languageLine(language: string): string {
  const names: Readonly<Record<string, string>> = {
    ru: 'русском',
    en: 'английском',
    de: 'немецком',
    es: 'испанском',
    fr: 'французском',
    pl: 'польском',
    uk: 'украинском',
    kk: 'казахском',
  };
  const code = language.slice(0, 2).toLowerCase();
  const name = names[code];
  if (name === undefined) {
    return `Пиши на языке с кодом ${language}.`;
  }
  return `Пиши на ${name} языке.`;
}

/**
 * Построить промпт.
 *
 * `candidates` — уже отфильтрованные и отсортированные по приоритету;
 * порядок сохраняется: модель видит кандидатов от важного к менее важному,
 * но финальный список идей она сама выбирает из этого списка.
 */
export function buildIdeationPrompt(
  ctx: IdeationContext,
  candidates: readonly RawCandidateLike[],
  count: number,
): IdeationPrompt {
  const lines = candidates.slice(0, 60).map((c) => `- ${c.phrase}`).join('\n');
  const intents = 'informational | commercial | transactional | navigational';
  return {
    system: [
      'Ты генератор SEO-идей для сайта проекта.',
      'Верни JSON-объект `{ "ideas": [...] }`, где `ideas` — массив ровно из ' + count + ' идей.',
      'Каждая идея: `title` (заголовок статьи, 5–12 слов), `angle` (угол подачи, 10–30 слов), ' +
        '`keyword` (ключевой запрос, 2–6 слов), `intent` (один из: ' + intents + ').',
      'Не выдумывай фразы: `keyword` бери из списка кандидатов, `title` и `angle` — ' +
        'на основе этого `keyword` и контекста проекта.',
      `(${IDEATION_PROMPT_VERSION})`,
    ].join(' '),
    prompt: [
      `Проект: ${ctx.projectName}.`,
      languageLine(ctx.language),
      `Сайт: ${ctx.siteUrl}`,
      'Кандидаты (фразы из заголовков страниц, подсказок Google и выдачи DuckDuckGo, ' +
        'отсортированы по приоритету — сверху важные):',
      lines,
      '',
      'Составь ровно ' + count + ' идей. Каждая — отдельная статья, без повторов по смыслу.',
      'Приоритет идеи = приоритет её `keyword`. Не придумывай новые фразы для `keyword`. ',
      'В `intent` указывай тот, который лучше всего подходит к `keyword`.',
    ].join('\n'),
  };
}

/**
 * Список допустимых значений `intent`. Публичный, чтобы схема валидатора
 * и тесты брали его отсюда.
 */
export function allowedIntents(): readonly Intent[] {
  return ['informational', 'commercial', 'transactional', 'navigational'];
}
