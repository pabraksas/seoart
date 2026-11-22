/**
 * Потолки длины ответа модели (`LLM_MAX_OUTPUT_TOKENS`).
 *
 * Проверяем ровно то, из-за чего их заводят: потолок есть у каждого вызова,
 * он достаточно велик, чтобы артефакт не обрезался посередине, и достаточно
 * мал, чтобы модель не писала бесконечный текст.
 */

import { describe, expect, it } from 'vitest';

import {
  ARTICLE_DEFAULT_WORDS,
  IDEATION_TOKENS_PER_IDEA,
  LLM_MAX_OUTPUT_TOKENS,
  type LlmTokenBudget,
} from './constants';

/** Потолки, которые обязаны существовать: шаги пайплайна с моделью плюс генерация идей. */
const BUDGETS: readonly LlmTokenBudget[] = [
  'crawl',
  'outline',
  'write',
  'fact-check',
  'meta',
  'ideation',
];

describe('LLM_MAX_OUTPUT_TOKENS', () => {
  it('покрывает все обращения к модели: пять шагов пайплайна и генерация идей', () => {
    expect(Object.keys(LLM_MAX_OUTPUT_TOKENS).sort()).toEqual([...BUDGETS].sort());
  });

  it('каждый потолок — целое число в осмысленном диапазоне', () => {
    for (const key of BUDGETS) {
      const tokens = LLM_MAX_OUTPUT_TOKENS[key];
      expect(Number.isInteger(tokens)).toBe(true);
      expect(tokens).toBeGreaterThanOrEqual(500);
      expect(tokens).toBeLessThanOrEqual(16_000);
    }
  });

  it('статье и фактчеку отведено больше всего, мета — меньше всего', () => {
    expect(LLM_MAX_OUTPUT_TOKENS.write).toBeGreaterThanOrEqual(ARTICLE_DEFAULT_WORDS.max);
    expect(LLM_MAX_OUTPUT_TOKENS['fact-check']).toBeGreaterThanOrEqual(LLM_MAX_OUTPUT_TOKENS.write);
    expect(LLM_MAX_OUTPUT_TOKENS.write).toBeGreaterThan(LLM_MAX_OUTPUT_TOKENS.outline);
    expect(LLM_MAX_OUTPUT_TOKENS.outline).toBeGreaterThan(LLM_MAX_OUTPUT_TOKENS.meta);
  });

  it('потолок идей равен типичному count в токенах на идею', () => {
    expect(LLM_MAX_OUTPUT_TOKENS.ideation).toBe(25 * IDEATION_TOKENS_PER_IDEA);
  });
});
