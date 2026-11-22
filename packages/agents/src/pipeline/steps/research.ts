/**
 * Шаг `research`: что уже написано по теме.
 *
 * Два бесплатных источника дают два разных типа данных:
 * - `SerpProvider` (Bing с фолбэком на DuckDuckGo) — ссылки с заголовками и сниппетами: из них
 *   собираются **источники** (3–5 штук) и их тезисы;
 * - `SuggestProvider` (Google Suggest) — формулировки людей: из них получаются
 *   **вопросы**, которые потом становятся подзаголовками и FAQ-блоком.
 *
 * Собственный сайт проекта из выдачи исключается: он уже есть в артефакте
 * `crawl`, и ссылаться на себя как на внешний источник — значит надуть
 * цитирования и увести `internal-links` в неверную сторону.
 *
 * Тезис источника выводится из сниппета детерминированно (первые два
 * предложения): вызов модели здесь добавил бы стоимость и нестабильность,
 * а на качестве тезисов — почти нет.
 */

import { AppError } from '@seobot/shared';
import { researchArtifactSchema, type ResearchArtifact, type ResearchSource } from '../artifacts';
import { collapseInline, dedupe, firstSentences, truncate } from '../text';
import { STEP_DEFAULT_MODEL, defineStep, type PipelineDeps, type StepResult } from '../types';

/** Сколько источников берём: дизайн требует 3–5. */
export const RESEARCH_SOURCE_LIMIT = 5;
export const RESEARCH_SOURCE_MIN = 3;
export const RESEARCH_QUESTION_LIMIT = 8;

/** Сколько результатов запросить у выдачи: часть отсеется по хостам и мусору. */
const SERP_OVERFETCH = 3;

/** Слово вопросительного предложения для разных языков. */
const QUESTION_HINT_RE =
  /^(\s*)(как|что|чем|какой|какие|какая|какое|сколько|когда|где|куда|почему|зачем|каким|какой|кто|ли\b|how|what|why|when|where|which|who|is\b|are\b|can\b|do\b|does\b)/iu;

export interface ResearchInput {
  /** Ключевой запрос идеи; если пуст — берём заголовок идеи. */
  readonly keyword?: string;
  readonly ideaTitle: string;
  readonly angle?: string;
  readonly language: string;
  /** Хост сайта проекта: его страницы из выдачи убираем. */
  readonly siteHost?: string;
  readonly sourceLimit?: number;
  readonly questionLimit?: number;
  readonly signal?: AbortSignal;
}

/** Поиск не дал ничего: шаг повторим, но не молча. */
function noResultsError(query: string): AppError {
  return new AppError('external_service_error', 'Поиск не дал результатов', {
    details: { reason: 'empty_serp', query },
  });
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Хост из любой записи: `example.com`, `https://example.com/`, `www.example.com`. */
function normalizeHostInput(raw: string): string {
  const withoutScheme = raw.trim().replace(/^https?:\/\//i, '');
  const withoutPath = withoutScheme.split('/')[0] ?? '';
  return withoutPath.toLowerCase().replace(/^www\./, '');
}

/** Хост уже использован `used` раз: не больше двух ссылок на один домен. */
function tooManyFromSameHost(host: string, counts: Map<string, number>, max = 2): boolean {
  return host !== '' && (counts.get(host) ?? 0) >= max;
}

/**
 * Превратить строку выдачи в источник: тезис — первые два предложения
 * сниппета, а если сниппета нет — заголовок.
 */
function toSource(result: { url: string; title: string; snippet: string }): ResearchSource {
  const title = collapseInline(result.title);
  const snippet = collapseInline(result.snippet);
  const thesis = snippet === '' ? title : firstSentences(snippet, 2);
  return {
    url: result.url,
    title: truncate(title === '' ? hostOf(result.url) : title, 300),
    snippet: truncate(snippet, 1000),
    thesis: truncate(thesis === '' ? title : thesis, 600),
  };
}

/** Вопрос ли это: подсказки ввода бывают и простыми фразами. */
function isQuestion(phrase: string): boolean {
  return QUESTION_HINT_RE.test(phrase) || phrase.includes('?');
}

export async function runResearch(
  input: ResearchInput,
  deps: PipelineDeps,
): Promise<StepResult<ResearchArtifact>> {
  const query = collapseInline(input.keyword ?? '') || collapseInline(input.ideaTitle);
  if (query === '') {
    throw new AppError('validation_error', 'Для research нужен ключевик или заголовок идеи');
  }

  const sourceLimit = Math.min(
    input.sourceLimit ?? RESEARCH_SOURCE_LIMIT,
    RESEARCH_SOURCE_LIMIT,
  );
  const questionLimit = Math.min(
    input.questionLimit ?? RESEARCH_QUESTION_LIMIT,
    RESEARCH_QUESTION_LIMIT,
  );
  const siteHost = input.siteHost === undefined ? '' : normalizeHostInput(input.siteHost);

  const results = await deps.serp.search(query, sourceLimit * SERP_OVERFETCH);
  const counts = new Map<string, number>();
  const sources: ResearchSource[] = [];
  for (const result of results) {
    const host = hostOf(result.url);
    if (host === '' || (siteHost !== '' && host === siteHost) || tooManyFromSameHost(host, counts)) {
      continue;
    }
    counts.set(host, (counts.get(host) ?? 0) + 1);
    sources.push(toSource(result));
    if (sources.length >= sourceLimit) {
      break;
    }
  }
  if (sources.length === 0) {
    throw noResultsError(query);
  }

  let questions: string[];
  try {
    const suggestions = await deps.suggest.suggestions(query, questionLimit * 2);
    const questionLike = dedupe(suggestions.filter(isQuestion)).slice(0, questionLimit);
    // Вопросительных фраз может не быть вовсе: берём обычные подсказки, они
    // всё равно формулировки людей, а не наши догадки.
    questions = questionLike.length > 0 ? questionLike : dedupe(suggestions).slice(0, questionLimit);
  } catch (error) {
    if (error instanceof AppError && error.code === 'internal_error') {
      throw error;
    }
    // Подсказки — источник идей, а не обязательные данные: без них идём дальше.
    questions = [];
  }

  const artifact: ResearchArtifact = { query, sources, questions };
  return { artifact: researchArtifactSchema.parse(artifact), usage: [] };
}

export const researchStep = defineStep<ResearchInput, ResearchArtifact>({
  name: 'research',
  model: STEP_DEFAULT_MODEL.research,
  output: researchArtifactSchema,
  run: runResearch,
});
