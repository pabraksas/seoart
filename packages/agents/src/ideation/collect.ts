/**
 * Сбор кандидатов до обращения к модели.
 *
 * Три источника: заголовки и описания страниц из `crawl.pages`
 * (включая `isKey`), подсказки Google Suggest по заглавию проекта и
 * названию продукта, результаты DDG по теме сайта. Всё дедуплицируется
 * по нормализованной фразе, существующие заголовки отсекаются.
 *
 * Чистая функция: нет сети внутри (сеть только в вызове `deps.ser.search`
 * и `deps.suggest.suggestions`), нет БД.
 */

import { AppError } from '@seobot/shared';
import type { SerpResult } from '../serp';
import { normalizePhrase, phraseWordCount } from './normalize';
import type { IdeationContext, IdeationDeps, IdeaCandidate } from './types';

/** Внутренний кандидат до оценки: фраза, где она была и сколько раз. */
export interface RawCandidate {
  readonly phrase: string;
  readonly normalized: string;
  /** Сколько раз встретилась: мутируем при слиянии источников. */
  occurrences: number;
  /** Была ли в заголовке/описании ключевой страницы: мутируем. */
  inKeyPage: boolean;
  /** Откуда фраза: мутируем (`.add` при слиянии). */
  sources: Set<IdeaCandidate['source']>;
}

/** Сколько слов — нормальный диапазон для SEO-фразы. */
const MIN_WORDS = 2;
const MAX_WORDS = 6;

/**
 * Кандидаты из crawl-страниц: заголовки и описания.
 * `isKey` страниц даёт бонус в приоритете (см. scoring).
 */
function fromCrawl(ctx: IdeationContext): RawCandidate[] {
  const out: RawCandidate[] = [];
  for (const page of ctx.crawl.pages) {
    const texts: ReadonlyArray<readonly [string, boolean]> = [
      [page.title ?? '', page.isKey],
      [page.description ?? '', page.isKey],
    ];
    for (const [text, isKey] of texts) {
      if (text.trim() === '') {
        continue;
      }
      const normalized = normalizePhrase(text, ctx.language);
      if (normalized === '') {
        continue;
      }
      const existing = out.find((c) => c.normalized === normalized);
      if (existing !== undefined) {
        existing.occurrences += 1;
        existing.inKeyPage = existing.inKeyPage || isKey;
        existing.sources.add('sitemap');
      } else {
        out.push({
          phrase: text.trim(),
          normalized,
          occurrences: 1,
          inKeyPage: isKey,
          sources: new Set<IdeaCandidate['source']>(['sitemap']),
        });
      }
    }
  }
  return out;
}

/** Кандидаты из Google Suggest: подсказки по заглавию проекта. */
async function fromSuggest(ctx: IdeationContext, deps: IdeationDeps): Promise<RawCandidate[]> {
  // По заглавию проекта: это даёт варианты «как выбрать X», «X цена» и пр.
  const byTitle = await deps.suggest.suggestions(ctx.projectName, 10);
  // По слову из названия продукта: берём первое содержательное слово.
  const productWord = ctx.projectName
    .split(/\s+/)
    .map((w) => w.trim())
    .find((w) => w.length >= 3 && !/^\d+$/.test(w)) ?? ctx.projectName;
  const byProduct = await deps.suggest.suggestions(productWord, 10);

  const out: RawCandidate[] = [];
  for (const phrase of [...byTitle, ...byProduct]) {
    if (typeof phrase !== 'string' || phrase.trim() === '') {
      continue;
    }
    const normalized = normalizePhrase(phrase, ctx.language);
    if (normalized === '') {
      continue;
    }
    const existing = out.find((c) => c.normalized === normalized);
    if (existing !== undefined) {
      existing.occurrences += 1;
    } else {
      out.push({
        phrase: phrase.trim(),
        normalized,
        occurrences: 1,
        inKeyPage: false,
        sources: new Set<IdeaCandidate['source']>(['suggest']),
      });
    }
  }
  return out;
}

/** Кандидаты из выдачи DDG: заголовки и сниппеты. */
async function fromSerp(ctx: IdeationContext, deps: IdeationDeps): Promise<RawCandidate[]> {
  // Запрос по теме сайта: домен + название проекта.
  const host = ctx.siteUrl.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const query = `${host} ${ctx.projectName}`;
  const results: SerpResult[] = await deps.serp.search(query, 10);

  const out: RawCandidate[] = [];
  for (const result of results) {
    for (const text of [result.title, result.snippet]) {
      if (typeof text !== 'string' || text.trim() === '') {
        continue;
      }
      const normalized = normalizePhrase(text, ctx.language);
      if (normalized === '') {
        continue;
      }
      const existing = out.find((c) => c.normalized === normalized);
      if (existing !== undefined) {
        existing.occurrences += 1;
      } else {
        out.push({
          phrase: text.trim(),
          normalized,
          occurrences: 1,
          inKeyPage: false,
          sources: new Set<IdeaCandidate['source']>(['ddg']),
        });
      }
    }
  }
  return out;
}

/** Слить списки кандидатов и удалить дубли (по нормализованной фразе). */
function merge(raw: RawCandidate[]): RawCandidate[] {
  const byNormalized = new Map<string, RawCandidate>();
  for (const candidate of raw) {
    const existing = byNormalized.get(candidate.normalized);
    if (existing === undefined) {
      byNormalized.set(candidate.normalized, {
        ...candidate,
        sources: new Set(candidate.sources),
      });
      continue;
    }
    existing.occurrences += candidate.occurrences;
    existing.inKeyPage = existing.inKeyPage || candidate.inKeyPage;
    for (const source of candidate.sources) {
      existing.sources.add(source);
    }
  }
  return [...byNormalized.values()];
}

/**
 * Собрать кандидатов и отфильтровать: дубли, слишком короткие/длинные фразы,
 * уже существующие заголовки.
 *
 * @throws AppError `validation_error`, если в контексте нет ни одного
 * кандидата (пустой crawl + пустые источники).
 */
export async function collectCandidates(
  ctx: IdeationContext,
  deps: IdeationDeps,
): Promise<RawCandidate[]> {
  const [crawl, suggest, serp] = await Promise.all([
    fromCrawl(ctx),
    fromSuggest(ctx, deps),
    fromSerp(ctx, deps),
  ]);
  const merged = merge([...crawl, ...suggest, ...serp]);

  const existingTitles = new Set(
    (ctx.existingTitles ?? []).map((t) => normalizePhrase(t, ctx.language)),
  );

  return merged.filter((c) => {
    const words = phraseWordCount(c.phrase, ctx.language);
    if (words < MIN_WORDS || words > MAX_WORDS) {
      return false;
    }
    if (existingTitles.has(c.normalized)) {
      return false;
    }
    return true;
  });
}

/**
 * Ошибка, если кандидатов нет вообще: crawl пустой, suggest пустой,
 * выдача пуста. Воркер решит, повторять ли шаг.
 */
export function assertNonEmpty(candidates: readonly RawCandidate[]): void {
  if (candidates.length === 0) {
    throw new AppError('validation_error', 'Кандидатов для генерации идей нет', {
      details: { hint: 'crawl.pages пуст, или все фразы отфильтрованы' },
    });
  }
}
