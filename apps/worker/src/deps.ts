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
 * Переключатели одного прогона: чем `buildPipelineDeps` и `llmModelLabel`
 * отличаются друг от друга в рамках одного процесса.
 *
 * Пока переключатель один — `freeOnly`: «денежный бюджет тарифа исчерпан,
 * пишем бесплатными моделями». Он приходит из решения планировщика
 * (`budgetDecision`) через задачу очереди, поэтому его нельзя вывести из
 * окружения: окружение общее для всех аккаунтов, а бюджет — у каждого свой.
 */
export interface DepsOptions {
  readonly freeOnly?: boolean;
}

/** Модели, которые получит провайдер LLM в одном из двух режимов. */
export interface LlmModelChoice {
  readonly strongModel?: string;
  readonly fastModel?: string;
  /**
   * Запасные модели. В бесплатном режиме — пустой список: он и запрещает
   * платный fallback, к которому провайдер иначе ушёл бы по `OPENROUTER_MODEL_FALLBACKS`.
   */
  readonly fallbackModels?: readonly string[];
}

/**
 * Какие модели отдать провайдеру: обычные или бесплатные.
 *
 * Отдельная чистая функция — потому что это единственное место, где режим
 * превращается в конкретные id моделей, и его надо уметь проверить без сети.
 * В бесплатном режиме `fallbackModels` пустой списком, а не `undefined`:
 * `undefined` провайдер толкует как «возьми из окружения», то есть платный
 * запас, которого при исчерпанном бюджете быть не должно.
 */
export function llmModelChoice(env: Env, options: DepsOptions = {}): LlmModelChoice {
  if (options.freeOnly === true) {
    return {
      strongModel: env.FREE_MODEL_STRONG,
      fastModel: env.FREE_MODEL_FAST,
      fallbackModels: [],
    };
  }
  return {
    ...(env.OPENROUTER_MODEL_STRONG === undefined ? {} : { strongModel: env.OPENROUTER_MODEL_STRONG }),
    ...(env.OPENROUTER_MODEL_FAST === undefined ? {} : { fastModel: env.OPENROUTER_MODEL_FAST }),
  };
}

/**
 * Провайдеры для одного прогона. `language` — `projects.language`: он влияет
 * на регион выдачи и язык подсказок, но не на сами провайдеры.
 *
 * Окружение читается один раз (или приходит аргументом — так тесты не зависят
 * от `process.env`).
 *
 * `options.freeOnly` — режим исчерпанного бюджета: вместо платных
 * `OPENROUTER_MODEL_*` берём `FREE_MODEL_*` и запрещаем платный запасной путь
 * (см. `llmModelChoice`). Иначе провайдер при 429 ушёл бы в
 * `OPENROUTER_MODEL_FALLBACKS` и потратил бы деньги, которых по бюджету уже нет.
 */
export function buildPipelineDeps(
  language: string,
  env: Env = getEnv(),
  options: DepsOptions = {},
): PipelineDeps {
  const region = serpRegion(language);
  const market = serpMarket(language);
  const suggestLanguage = language.trim().toLowerCase() || undefined;

  const openAiKey = env.OPENAI_API_KEY?.trim();
  const deps: PipelineDeps = {
    llm: createOpenRouterProvider({
      ...(env.OPENROUTER_API_KEY === undefined ? {} : { apiKey: env.OPENROUTER_API_KEY }),
      baseUrl: env.OPENROUTER_BASE_URL,
      ...llmModelChoice(env, options),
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
 *
 * `options.freeOnly` обязывает писать `FREE_MODEL_*`: подпись «платная модель»
 * у строки, которую на самом деле отработала бесплатная, приписала бы статье
 * нулевые затраты от платного вызова и исказила прогноз цены.
 */
export function llmModelLabel(
  step: StepName,
  env: Env = getEnv(),
  options: DepsOptions = {},
): string {
  const alias = STEP_DEFAULT_MODEL[step];
  const models = llmModelChoice(env, options);
  const configured = alias === 'fast' ? models.fastModel : models.strongModel;
  const trimmed = configured?.trim() ?? '';
  return trimmed === '' ? alias : trimmed;
}
