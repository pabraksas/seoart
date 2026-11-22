/**
 * Шаг `internal-links`: перелинковка готовой статьи.
 *
 * Шаг детерминированный и без обращений к модели: вставка ссылки в markdown —
 * задача на точность, а не на креатив, и её надо уметь проверять тестом.
 * Логика вставки живёт в `../internalLinks`, здесь только сборка целей:
 *
 * - внутренние — страницы проекта из `crawl` (ключевые вперёд) и связанные
 *   статьи проекта; цель, совпадающая с путём самой статьи, исключается;
 * - внешние — источники из `fact-check`: они собираются в блок «Источники»
 *   в конце статьи, а не вперемешку с текстом.
 *
 * Разметка при вставке не ломается: код, существующие ссылки и заголовки
 * защищены от правок (см. `insertLinks`).
 */

import {
  internalLinksArtifactSchema,
  type Citation,
  type CrawledPage,
  type InsertedLink,
  type InternalLinksArtifact,
  type ResearchSource,
} from '../artifacts';
import {
  appendSourcesSection,
  buildInternalTargets,
  insertLinks,
  sourcesHeading,
  type SourceEntry,
} from '../internalLinks';
import { STEP_DEFAULT_MODEL, defineStep, type PipelineDeps, type RelatedArticle, type StepResult } from '../types';

export interface InternalLinksInput {
  readonly language: string;
  readonly markdown: string;
  /** Страницы сайта из `crawl`; без них остаются только внешние ссылки. */
  readonly pages: readonly CrawledPage[];
  readonly citations: readonly Citation[];
  /** Источники research — по ним блок «Источники» получает человеческие заголовки. */
  readonly sources: readonly ResearchSource[];
  readonly siteUrl: string;
  readonly blogBasePath?: string;
  /** Путь этой статьи (`/blog/slug`) — на неё ссылаться нельзя. */
  readonly selfPath?: string;
  readonly relatedArticles?: readonly RelatedArticle[];
  readonly maxInternalLinks?: number;
  /** Добавлять ли блок «Источники». */
  readonly withSourcesSection?: boolean;
}

/** Заголовки источников для блока: title из research, иначе сам адрес. */
function sourceEntries(
  citations: readonly Citation[],
  sources: readonly ResearchSource[],
): SourceEntry[] {
  const titles = new Map(sources.map((source) => [source.url, source.title]));
  return citations.map((citation) => ({
    url: citation.url,
    title: titles.get(citation.url) ?? citation.url,
  }));
}

export async function runInternalLinks(
  input: InternalLinksInput,
  _deps: PipelineDeps,
): Promise<StepResult<InternalLinksArtifact>> {
  const targets = buildInternalTargets({
    pages: input.pages,
    ...(input.relatedArticles === undefined ? {} : { relatedArticles: input.relatedArticles }),
    siteUrl: input.siteUrl,
    ...(input.blogBasePath === undefined ? {} : { blogBasePath: input.blogBasePath }),
    ...(input.selfPath === undefined ? {} : { selfPath: input.selfPath }),
  });

  const inserted = insertLinks(input.markdown, {
    targets,
    maxLinks: input.maxInternalLinks ?? 3,
  });

  const withSources =
    input.withSourcesSection === false
      ? { markdown: inserted.markdown, added: false }
      : appendSourcesSection(
          inserted.markdown,
          sourceEntries(input.citations, input.sources),
          sourcesHeading(input.language),
        );

  const externalLinks: InsertedLink[] = withSources.added
    ? sourceEntries(input.citations, input.sources).map((source) => ({
        url: source.url,
        anchor: source.title,
        kind: 'external' as const,
      }))
    : [];

  const artifact: InternalLinksArtifact = {
    markdown: withSources.markdown,
    links: [...inserted.links, ...externalLinks],
    sourcesSectionAdded: withSources.added,
  };
  return { artifact: internalLinksArtifactSchema.parse(artifact), usage: [] };
}

export const internalLinksStep = defineStep<InternalLinksInput, InternalLinksArtifact>({
  name: 'internal-links',
  model: STEP_DEFAULT_MODEL['internal-links'],
  output: internalLinksArtifactSchema,
  run: runInternalLinks,
});
