/**
 * Генератор идей и ключевых запросов для сайта проекта.
 *
 * Модуль ничего не пишет в БД и не знает про Project/Idea: возвращает
 * массив `IdeaCandidate[]`, который воркер вставит в таблицы
 * `keywords` и `ideas`. Внешние миры (поисковая выдача, подсказки,
 * языковая модель) приходят через `IdeationDeps`.
 *
 * Публичный API:
 * - `generateIdeas` — главная функция;
 * - типы `IdeationContext`, `IdeationDeps`, `IdeaCandidate`, `Intent`, `INTENTS`;
 * - `scorePriority` — детерминированная оценка, доступна для теста;
 * - `normalizePhrase`, `phraseWordCount` — нормализация фраз;
 * - `llmIdeasSchema`, `llmIdeaSchema` — валидатор ответа модели;
 * - `buildIdeationPrompt`, `IDEATION_PROMPT_VERSION` — промпт и его версия.
 */

export * from './collect';
export * from './generateIdeas';
export * from './normalize';
export * from './prompt';
export * from './promptTypes';
export * from './responseSchema';
export * from './scoring';
export * from './types';
