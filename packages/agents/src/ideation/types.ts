/**
 * Типы генератора идей и ключевых запросов.
 *
 * Модуль не знает про БД и про Project/Idea: возвращает массив структурных
 * объектов, которые воркер сам вставит в таблицы `keywords` и `ideas`.
 * Поля совпадают со схемами `packages/db/src/schema/projects.ts`,
 * чтобы воркеру не пришлось переименовывать.
 */

import type { CrawlArtifact } from '../pipeline/artifacts';
import type { LlmProvider } from '../llm';
import type { SerpProvider, SuggestProvider } from '../serp';

/**
 * Интент ключевого запроса. Значения совпадают со схемой БД `keyword_intent`
 * (packages/db/src/schema/enums.ts) — это не дублирование, а то, что воркер
 * записывает в базу без преобразования.
 */
export const INTENTS = ['informational', 'commercial', 'transactional', 'navigational'] as const;
export type Intent = (typeof INTENTS)[number];

/**
 * Контекст генерации: всё, что нужно, чтобы превратить crawl-страницы и
 * поисковые подсказки в массив идей. Модуль ничего не пишет, только считает.
 */
export interface IdeationContext {
  /** Адрес сайта, например `https://example.ru/` — для DDG-запросов. */
  readonly siteUrl: string;
  /** Название проекта: «Мебельный магазин», «CRM для кафе» и пр. */
  readonly projectName: string;
  /** Язык контента: `ru`, `en`, `de` — для стоп-слов и промпта. */
  readonly language: string;
  /** Страницы сайта: заголовки и описания дают кандидатов. */
  readonly crawl: CrawlArtifact;
  /**
   * Заголовки, которые уже есть в базе идей: отсев дублей. По умолчанию
   * пустой список — все кандидаты проходят.
   */
  readonly existingTitles?: readonly string[];
  /** Сколько идей вернуть: по умолчанию 25 (в диапазоне 20–30). */
  readonly count?: number;
}

/**
 * Внешние миры, которых не хватает для работы: поисковый выдача, подсказки,
 * языковая модель. Всё за интерфейсами — тесты подставляют стабы,
 * сеть не нужна.
 */
export interface IdeationDeps {
  /** Выдача по теме сайта: DuckDuckGo или другая. */
  readonly serp: SerpProvider;
  /** Подсказки по заглавию и названию продукта. */
  readonly suggest: SuggestProvider;
  /** Генерация финальных идей: один вызов `generateStructured`. */
  readonly llm: LlmProvider;
  /** Текущее время: нужна, если воркер хочет поставить `notBefore`. */
  readonly now?: () => Date;
}

/**
 * Одна идея — то, что воркер вставит в `keywords` + `ideas`.
 *
 * Поля в точности совпадают со схемами:
 * - `title` → `ideas.title`
 * - `angle` → `ideas.angle`
 * - `keyword` → `keywords.phrase`
 * - `intent` → `keywords.intent` (enum `keyword_intent`)
 * - `priority` → `keywords.priority` и `ideas.priority`
 * - `source` → `keywords.source` (enum `keyword_source`)
 */
export interface IdeaCandidate {
  /** Заголовок будущей статьи. */
  readonly title: string;
  /** Угол подачи: под каким ракурсом раскроем тему. */
  readonly angle: string;
  /** Ключевой запрос, под который пишем. */
  readonly keyword: string;
  /** Интент запроса. */
  readonly intent: Intent;
  /** Приоритет: число, чем больше — тем раньше берём в работу. */
  readonly priority: number;
  /** Откуда фраза: `ddg`, `suggest`, `sitemap`. */
  readonly source: 'ddg' | 'suggest' | 'sitemap';
}
