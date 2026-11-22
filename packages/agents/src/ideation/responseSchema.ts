/**
 * Валидатор ответа модели: один JSON-объект `{ "ideas": [...] }`.
 *
 * Схемы из `pipeline/schema.ts` совместимы с `StructuredSchema` из `llm`
 * (имеют `parse(data): T`). Используем их — не дублируем код валидации.
 *
 * При ошибке — `AppError` с кодом `validation_error` и путём до поля.
 * Воркер поймает и решит, повторять ли шаг.
 */

import { AppError } from '@seobot/shared';
import {
  arraySchema,
  enumSchema,
  objectSchema,
  stringSchema,
} from '../pipeline/schema';
import { allowedIntents } from './prompt';
import type { Intent } from './types';

/** Одна идея, которую модель должна вернуть. */
export interface LlmIdea {
  readonly title: string;
  readonly angle: string;
  readonly keyword: string;
  readonly intent: Intent;
}

export const llmIdeaSchema = objectSchema({
  title: stringSchema({ minLength: 3, maxLength: 200 }),
  angle: stringSchema({ minLength: 3, maxLength: 400 }),
  keyword: stringSchema({ minLength: 2, maxLength: 120 }),
  intent: enumSchema(allowedIntents()),
});

/** Корневой объект ответа модели. */
export interface LlmIdeasResponse {
  readonly ideas: LlmIdea[];
}

export const llmIdeasSchema = objectSchema({
  ideas: arraySchema(llmIdeaSchema, { minItems: 1 }),
});

/**
 * Проверить `count`: ровно столько идей, сколько просили. Модель может
 * вернуть меньше — это нарушение контракта, и шаг падает с понятным кодом.
 *
 * @throws AppError `validation_error` с `path: $.ideas`.
 */
export function assertIdeaCount(ideas: readonly LlmIdea[], expected: number): void {
  if (ideas.length !== expected) {
    throw new AppError('validation_error', 'Модель вернула не тот список идей', {
      details: { expected, got: ideas.length, path: '$.ideas' },
    });
  }
}
