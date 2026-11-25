/**
 * Тесты сборки провайдеров: какие id моделей уходят провайдеру в обычном
 * режиме и в режиме «бюджет исчерпан».
 *
 * Сети здесь нет намеренно: `createOpenRouterProvider` читает окружение лениво
 * и обращается к нему только при первом запросе, поэтому собрать зависимости и
 * рассмотреть выбор моделей можно без ключей и без сети.
 */

import { describe, expect, it } from 'vitest';
import type { StepName } from '@seobot/agents';
import { parseEnv, type Env, type EnvSource } from '@seobot/shared';

import { buildPipelineDeps, llmModelChoice, llmModelLabel } from './deps';

/** Минимальное корректное окружение + модели, отличные от дефолтов схемы. */
function envWith(source: EnvSource = {}): Env {
  return parseEnv({
    DATABASE_URL: 'postgres://seobot:seobot@postgres:5432/seobot',
    REDIS_URL: 'redis://redis:6379',
    SMTP_HOST: 'mailpit',
    MAIL_FROM: 'no-reply@example.com',
    APP_URL: 'http://localhost:3000',
    SESSION_SECRET: 'x'.repeat(32),
    OPENROUTER_MODEL_STRONG: 'paid/strong-model',
    OPENROUTER_MODEL_FAST: 'paid/fast-model',
    FREE_MODEL_STRONG: 'free/strong:free',
    FREE_MODEL_FAST: 'free/fast:free',
    ...source,
  });
}

describe('llmModelChoice: выбор моделей прогоном', () => {
  it('обычный режим — платные модели из окружения', () => {
    expect(llmModelChoice(envWith())).toMatchObject({
      strongModel: 'paid/strong-model',
      fastModel: 'paid/fast-model',
    });
  });

  it('обычный режим не трогает запасные модели: решает окружение', () => {
    // `undefined`, а не пустой список: провайдер подставит OPENROUTER_MODEL_FALLBACKS.
    expect(llmModelChoice(envWith()).fallbackModels).toBeUndefined();
  });

  it('freeOnly — обе модели бесплатные, из FREE_MODEL_*', () => {
    expect(llmModelChoice(envWith(), { freeOnly: true })).toMatchObject({
      strongModel: 'free/strong:free',
      fastModel: 'free/fast:free',
    });
  });

  it('freeOnly запрещает запасной путь пустым списком, а не undefined', () => {
    const choice = llmModelChoice(envWith(), { freeOnly: true });
    expect(choice.fallbackModels).toEqual([]);
  });

  it('freeOnly=false — тот же обычный режим, что и без опции', () => {
    expect(llmModelChoice(envWith(), { freeOnly: false })).toEqual(llmModelChoice(envWith()));
  });

  it('незадавать платные модели не ломает сборку: ключей просто нет', () => {
    const env = envWith({ OPENROUTER_MODEL_STRONG: '', OPENROUTER_MODEL_FAST: '' });
    expect(llmModelChoice(env)).toEqual({});
  });
});

describe('llmModelLabel: подпись модели в llm_calls', () => {
  const strongStep: StepName = 'write';
  const fastStep: StepName = 'meta';

  it('обычный режим: шаг получает модель своего алиаса', () => {
    expect(llmModelLabel(strongStep, envWith())).toBe('paid/strong-model');
    expect(llmModelLabel(fastStep, envWith())).toBe('paid/fast-model');
  });

  it('freeOnly: в журнал идёт бесплатная модель, а не платная', () => {
    expect(llmModelLabel(strongStep, envWith(), { freeOnly: true })).toBe('free/strong:free');
    expect(llmModelLabel(fastStep, envWith(), { freeOnly: true })).toBe('free/fast:free');
  });

  it('алиас не настроен — в журнал попадает сам алиас, а не пустая строка', () => {
    const env = envWith({ OPENROUTER_MODEL_STRONG: '', OPENROUTER_MODEL_FAST: '' });
    expect(llmModelLabel(strongStep, env)).toBe('strong');
    expect(llmModelLabel(fastStep, env)).toBe('fast');
  });
});

describe('buildPipelineDeps: сборка провайдеров', () => {
  it('обычный режим: llm, serp, suggest и storage на месте, обложек нет', () => {
    const deps = buildPipelineDeps('ru', envWith());

    expect(Object.keys(deps).sort()).toEqual(['llm', 'serp', 'storage', 'suggest']);
  });

  it('freeOnly не меняет набор провайдеров — только модели внутри llm', () => {
    const deps = buildPipelineDeps('ru', envWith(), { freeOnly: true });

    expect(Object.keys(deps).sort()).toEqual(['llm', 'serp', 'storage', 'suggest']);
  });

  it('обложки подключаются только при открытом ключе OpenAI', () => {
    const withoutKey = buildPipelineDeps('en', envWith());
    const withKey = buildPipelineDeps('en', envWith({ OPENAI_API_KEY: 'sk-test' }));

    expect(withoutKey).not.toHaveProperty('images');
    expect(withKey).toHaveProperty('images');
  });
});
