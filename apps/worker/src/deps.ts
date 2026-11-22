/**
 * Сборка `PipelineDeps` из окружения процесса.
 *
 * Пайплайн (`packages/agents`) получает провайдеры извне и сам решает, какие
 * шаги без них пропустить. Задача воркера — отдать ровно то, что настроено:
 *
 * - LLM — OpenRouter: без `OPENROUTER_API_KEY` провайдер создаётся, но шаг
 *   падёт на первом запросе; так и должно быть, генерация без модели невозможна;
 * - SERP и подсказки — публичные эндпоинты, ключа не требуют;
 * - обложка — только если есть `OPENAI_API_KEY`: иначе `runPipeline` честно
 *   помечает `cover-image` пропущенным, и статья выходит без картинки, а не
 *   падает (обложка не должна ломать генерацию).
 */

import {
  STEP_DEFAULT_MODEL,
  createBingSerpProvider,
  createDdgSerpProvider,
  createFallbackSerpProvider,
  createGoogleSuggestProvider,
  createLocalStorage,
  createOpenAiImageProvider,
  createOpenRouterProvider,
  type PipelineDeps,
  type StepName,
} from '@seobot/agents';
import { getEnv, type Env } from '@seobot/shared';

/** Регион выдачи DuckDuckGo (`kl`): по языку проекта, иначе DDG решает сам. */
export function serpRegion(language: string): string | undefined {
  const code = language.trim().toLowerCase();
  if (code === 'ru') {
    return 'ru-ru';
  }
  if (code === 'en') {
    return 'us-en';
  }
  return undefined;
}

/** Рынок выдачи Bing (`setmkt`): по языку проекта, иначе Bing решает сам. */
export function serpMarket(language: string): string | undefined {
  const code = language.trim().toLowerCase();
  if (code === 'ru') {
    return 'ru-RU';
  }
  if (code === 'en') {
    return 'en-US';
  }
  return undefined;
}

/**
 * Провайдеры для одного прогона. `language` — `projects.language`: он влияет
 * на регион выдачи и язык подсказок, но не на сами провайдеры.
 *
 * Окружение читается один раз (или приходит аргументом — так тесты не зависят
 * от `process.env`).
 */
export function buildPipelineDeps(language: string, env: Env = getEnv()): PipelineDeps {
  const region = serpRegion(language);
  const market = serpMarket(language);
  const suggestLanguage = language.trim().toLowerCase() || undefined;

  const openAiKey = env.OPENAI_API_KEY?.trim();
  const deps: PipelineDeps = {
    llm: createOpenRouterProvider({
      ...(env.OPENROUTER_API_KEY === undefined ? {} : { apiKey: env.OPENROUTER_API_KEY }),
      baseUrl: env.OPENROUTER_BASE_URL,
      ...(env.OPENROUTER_MODEL_STRONG === undefined ? {} : { strongModel: env.OPENROUTER_MODEL_STRONG }),
      ...(env.OPENROUTER_MODEL_FAST === undefined ? {} : { fastModel: env.OPENROUTER_MODEL_FAST }),
    }),
    // Bing первый: DDG на живом прогоне отвечает 202 и капчей, то есть нулём
    // результатов, а `research` без источников падает. Порядок — основной и
    // запасной: берём первый непустой ответ.
    serp: createFallbackSerpProvider([
      createBingSerpProvider(market === undefined ? {} : { market }),
      createDdgSerpProvider(region === undefined ? {} : { region }),
    ]),
    suggest: createGoogleSuggestProvider(
      suggestLanguage === undefined ? {} : { language: suggestLanguage },
    ),
    storage: createLocalStorage({ rootDir: env.STORAGE_DIR }),
  };

  if (openAiKey !== undefined && openAiKey !== '') {
    return {
      ...deps,
      images: createOpenAiImageProvider({
        apiKey: openAiKey,
        ...(env.OPENAI_IMAGE_MODEL === undefined ? {} : { model: env.OPENAI_IMAGE_MODEL }),
      }),
    };
  }
  return deps;
}

/**
 * Какую модель подписать в `llm_calls` для шага.
 *
 * Шаги отдают в `usage` только токены и стоимость — id модели там не едет,
 * поэтому пишем то, что реально запрошено: значение из окружения для алиаса
 * шага, а если алиас не настроен — сам алиас (`strong`/`fast`). Пустая строка
 * в журнал хуже: по ней себестоимость статьи не разберёшь.
 */
export function llmModelLabel(step: StepName, env: Env = getEnv()): string {
  const alias = STEP_DEFAULT_MODEL[step];
  const configured = alias === 'fast' ? env.OPENROUTER_MODEL_FAST : env.OPENROUTER_MODEL_STRONG;
  const trimmed = configured?.trim() ?? '';
  return trimmed === '' ? alias : trimmed;
}
