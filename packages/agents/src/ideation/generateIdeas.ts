/**
 * Генератор идей: `generateIdeas(ctx, deps) → IdeaCandidate[]`.
 *
 * Порядок работы:
 * 1. Собрать кандидатов из `crawl.pages`, Suggest и DDG (collect.ts).
 * 2. Прогнать каждого через `scorePriority` (scoring.ts), отсортировать
 *    по убыванию.
 * 3. Один вызов `llm.generateStructured` с `llmIdeasSchema` и промптом
 *    из `prompt.ts`. Модель возвращает ровно `count` идей.
 * 4. Для каждой идеи взять её `keyword`, найти совпадающего кандидата по
 *    нормализованной фразе, взять его `priority` и `source`. Если модель
 *    выдумала фразу — отбрасываем идею (контракт: не выдумывать).
 * 5. Если после отбрасывания идей меньше `count` — ошибка `validation_error`.
 *
 * Модуль ничего не пишет в БД: воркер получает массив `IdeaCandidate[]`
 * и сам решает, что вставлять в `keywords` и `ideas`.
 */

import { AppError, IDEATION_TOKENS_PER_IDEA, LLM_MAX_OUTPUT_TOKENS } from '@seobot/shared';
import { collectCandidates, assertNonEmpty, type RawCandidate } from './collect';
import { buildIdeationPrompt, IDEATION_PROMPT_VERSION } from './prompt';
import { assertIdeaCount, llmIdeasSchema } from './responseSchema';
import { normalizePhrase, phraseWordCount } from './normalize';
import { scorePriority } from './scoring';
import type { IdeationContext, IdeationDeps, IdeaCandidate } from './types';

/** Сколько слов в `keyword` модели — нормальный диапазон. */
const KEYWORD_MIN_WORDS = 2;
const KEYWORD_MAX_WORDS = 8;

/**
 * Приоритет кандидата: детерминированная функция по его полям.
 * Интент здесь — `informational`, потому что сам кандидат ещё не знает
 * интента; интент придёт от модели в финальной идее и попадёт в
 * `IdeaCandidate.intent`, а в приоритет он уже не входит — только в
 * ранжирование кандидатов перед промптом.
 */
function priorityOf(c: RawCandidate, language: string): number {
  return scorePriority({
    occurrences: c.occurrences,
    inKeyPage: c.inKeyPage,
    wordCount: phraseWordCount(c.phrase, language),
    intent: 'informational',
  });
}

/** Отсортировать кандидатов по убыванию приоритета. */
function rank(candidates: readonly RawCandidate[], language: string) {
  return [...candidates]
    .map((candidate) => ({ candidate, priority: priorityOf(candidate, language) }))
    .sort((a, b) => b.priority - a.priority);
}

/**
 * Сгенерировать идеи.
 *
 * @throws AppError с кодом `validation_error`, если:
 *   - кандидатов нет вообще (collect.ts);
 *   - модель вернула не тот список идей (responseSchema.ts);
 *   - ни одна идея не совпала с кандидатом (модель выдумала фразы).
 */
export async function generateIdeas(
  ctx: IdeationContext,
  deps: IdeationDeps,
): Promise<IdeaCandidate[]> {
  const count = ctx.count ?? 25;

  // 1. Кандидаты из трёх источников, дедуплицированные и отфильтрованные.
  const rawCandidates = await collectCandidates(ctx, deps);
  assertNonEmpty(rawCandidates);

  // 2. Приоритеты: детерминированная функция, доступна для теста.
  const ranked = rank(rawCandidates, ctx.language);

  // 3. Промпт и один вызов модели. Потолок выхода — явно: на 25 идей это
  //    `LLM_MAX_OUTPUT_TOKENS.ideation`, больше идей — пропорционально выше,
  //    иначе шлюз оборвёт JSON посередине списка.
  const maxTokens = Math.max(
    LLM_MAX_OUTPUT_TOKENS.ideation,
    count * IDEATION_TOKENS_PER_IDEA,
  );
  const prompt = buildIdeationPrompt(ctx, ranked.map((r) => r.candidate), count);
  const result = await deps.llm.generateStructured(
    {
      prompt: prompt.prompt,
      system: prompt.system,
      model: 'fast',
      temperature: 0.2,
      maxTokens,
    },
    llmIdeasSchema,
  );

  // 4. Контракт: ровно `count` идей.
  assertIdeaCount(result.object.ideas, count);

  // 5. Каждой идее — приоритет и источник из её `keyword`.
  const byNormalized = new Map<string, (typeof ranked)[number]>();
  for (const r of ranked) {
    byNormalized.set(r.candidate.normalized, r);
  }

  const out: IdeaCandidate[] = [];
  for (const idea of result.object.ideas) {
    const match = byNormalized.get(normalizePhrase(idea.keyword, ctx.language));
    if (match === undefined) {
      // Модель выдумала фразу, которой нет в кандидатах: отбрасываем идею.
      // Это нарушение контракта промпта, но не роняем весь шаг — ниже
      // проверяем, сколько идей осталось.
      continue;
    }
    const words = idea.keyword
      .toLowerCase()
      .replace(/[^a-zа-яёіїїєґ\d\s]/gi, ' ')
      .split(/\s+/)
      .filter((w) => w !== '').length;
    if (words < KEYWORD_MIN_WORDS || words > KEYWORD_MAX_WORDS) {
      continue;
    }
    out.push({
      title: idea.title,
      angle: idea.angle,
      keyword: idea.keyword,
      intent: idea.intent,
      priority: match.priority,
      source: [...match.candidate.sources][0] ?? 'sitemap',
    });
  }

  if (out.length === 0) {
    throw new AppError('validation_error', 'Ни одна идея модели не совпала с кандидатами', {
      details: {
        promptVersion: IDEATION_PROMPT_VERSION,
        model: result.model,
        hint: 'проверьте, что `keyword` в промпте — из списка кандидатов',
      },
    });
  }
  if (out.length < count) {
    throw new AppError('validation_error', 'Модель вернула меньше идей, чем просили', {
      details: { expected: count, got: out.length, promptVersion: IDEATION_PROMPT_VERSION },
    });
  }

  return out;
}
