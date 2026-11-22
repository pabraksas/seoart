/**
 * Шаг `fact-check`: сверка статьи с источниками.
 *
 * Модель получает полный текст и список источников и возвращает правленый
 * markdown, цитаты и список исправлений. Три страховки после ответа:
 *
 * 1. **Цитаты только из нашего списка источников.** Ссылка, которой нет в
 *    `research`, — галлюцинация модели: такая цитата отбрасывается, иначе
 *    клиент получил бы ссылку в никуда.
 * 2. **Текст не должен исчезнуть.** Если после «правки» осталось меньше половины
 *    слов, статья не проверена, а съедена — это ошибка шага, а не результат.
 * 3. **Формат остаётся markdown'ом** (см. `normalizeArticleMarkdown`).
 *
 * Потолок длины ответа задаём явно (`LLM_MAX_OUTPUT_TOKENS['fact-check']`):
 * модель возвращает статью целиком, ограничения шлюза «по умолчанию» на такой
 * ответ не хватает — правленый текст обрывался и шаг падал на проверке схемы.
 */

import { AppError, LLM_MAX_OUTPUT_TOKENS } from '@seobot/shared';
import {
  factCheckArtifactSchema,
  type Citation,
  type FactCheckArtifact,
  type ResearchSource,
} from '../artifacts';
import { buildFactCheckPrompt } from '../prompts';
import { arraySchema, objectSchema, optionalSchema, stringSchema, httpUrlSchema } from '../schema';
import { collapseInline, countWords, dedupe } from '../text';
import { STEP_DEFAULT_MODEL, defineStep, type PipelineDeps, type StepResult } from '../types';
import { normalizeArticleMarkdown } from './write';
import type { ModelAlias } from '../../llm';

/** Доля слов, которую фактчек имеет право «съесть». */
export const FACT_CHECK_MIN_KEEP_RATIO = 0.5;

export interface FactCheckInput {
  readonly language: string;
  readonly markdown: string;
  readonly sources: readonly ResearchSource[];
  readonly model?: ModelAlias;
  /** Потолок длины ответа: по умолчанию `LLM_MAX_OUTPUT_TOKENS['fact-check']`. */
  readonly maxTokens?: number;
  readonly signal?: AbortSignal;
}

/** Ответ модели: `citations` и `corrections` могут отсутствовать. */
export const rawFactCheckSchema = objectSchema({
  markdown: stringSchema({ minLength: 1, maxLength: 200000, normalize: 'none' }),
  citations: optionalSchema(
    arraySchema(
      objectSchema({
        url: httpUrlSchema(),
        quote: optionalSchema(stringSchema({ maxLength: 600 })),
      }),
    ),
  ),
  corrections: optionalSchema(arraySchema(stringSchema({ maxLength: 400 }))),
});

/**
 * Оставить только цитаты по адресам из `sources` и только непротиворечивые.
 * Возвращает также адреса, которые модель придумала, — их видно в журнале.
 */
export function keepKnownCitations(
  citations: readonly { readonly url: string; readonly quote?: string }[],
  sources: readonly ResearchSource[],
): { readonly citations: Citation[]; readonly rejected: string[] } {
  const known = new Set(sources.map((source) => source.url));
  const accepted: Citation[] = [];
  const seen = new Set<string>();
  const rejected: string[] = [];

  for (const citation of citations) {
    if (!known.has(citation.url)) {
      rejected.push(citation.url);
      continue;
    }
    if (seen.has(citation.url)) {
      continue;
    }
    seen.add(citation.url);
    accepted.push({ url: citation.url, quote: collapseInline(citation.quote ?? '') });
  }

  return { citations: accepted, rejected };
}

export async function runFactCheck(
  input: FactCheckInput,
  deps: PipelineDeps,
): Promise<StepResult<FactCheckArtifact>> {
  const prompt = buildFactCheckPrompt({
    language: input.language,
    markdown: input.markdown,
    sources: input.sources,
  });

  const answer = await deps.llm.generateStructured(
    {
      prompt: prompt.prompt,
      system: prompt.system,
      model: input.model ?? STEP_DEFAULT_MODEL['fact-check'],
      temperature: 0.2,
      maxTokens: input.maxTokens ?? LLM_MAX_OUTPUT_TOKENS['fact-check'],
      ...(input.signal === undefined ? {} : { signal: input.signal }),
    },
    rawFactCheckSchema,
  );

  const markdown = normalizeArticleMarkdown(answer.object.markdown);
  const before = countWords(input.markdown);
  const after = countWords(markdown);
  if (after < before * FACT_CHECK_MIN_KEEP_RATIO) {
    throw new AppError('external_service_error', 'После фактчека осталось слишком мало текста', {
      details: { reason: 'article_lost', before, after },
    });
  }

  const { citations, rejected } = keepKnownCitations(answer.object.citations ?? [], input.sources);
  const corrections = dedupe((answer.object.corrections ?? []).map(collapseInline)).slice(0, 20);
  if (rejected.length > 0) {
    corrections.push(`Отброшены цитаты по неизвестным адресам: ${rejected.join(', ')}`);
  }

  const artifact: FactCheckArtifact = { markdown, citations, corrections };
  return { artifact: factCheckArtifactSchema.parse(artifact), usage: [answer.usage] };
}

export const factCheckStep = defineStep<FactCheckInput, FactCheckArtifact>({
  name: 'fact-check',
  model: STEP_DEFAULT_MODEL['fact-check'],
  output: factCheckArtifactSchema,
  run: runFactCheck,
});
