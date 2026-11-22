/**
 * Вставка ссылок в готовый markdown: внутренних (страницы проекта и связанные
 * статьи) и внешних (источники из research).
 *
 * Три правила, вокруг которых построена вся логика:
 *
 * 1. **Не ломать markdown.** В тексте уже могут быть ссылки, картинки,
 *    инлайн-код и блоки кода, и вставка внутрь них испортит разметку. Поэтому
 *    перед вставкой строка размечается защищёнными интервалами, и вставка
 *    возможна только вне их. Заголовки тоже не трогаем: ссылка в `<h2>` —
 *    плохая практика и для чтения, и для SEO.
 * 2. **Не ссылаться на саму себя.** Адрес статьи исключается из целей
 *    до начала работы, по совпадению пути.
 * 3. **Анкор берётся из текста, а не из заголовка цели.** В русском языке
 *    «кофемолка» и «кофемолки» — разные строки, поэтому ищем по основанию
 *    слова и вставляем ссылку ровно на то совпадение, которое нашли:
 *    так фраза в статье остаётся грамматически целой.
 *
 * Внешние ссылки на источники собираются в блок «Источники» в конце статьи:
 * вставка чужих URL в середине текста читателя только путает.
 */

import { pathDepth } from './htmlExtract';
import { dedupe } from './text';
import type { CrawledPage, InsertedLink } from './artifacts';
import type { RelatedArticle } from './types';

const FENCE_RE = /^\s*(```|~~~)/;
const HEADING_RE = /^#{1,6}\s/;
/** Инлайн-код, ссылки, картинки и сырой HTML — вставлять внутрь нельзя. */
const PROTECTED_RE = /`[^`\n]*`|!?\[[^\]]*\]\([^)]*\)|<\/?[a-zA-Z][^>]*>/g;

/** Короткие и служебные слова не годятся в анкеры: слишком много ложных совпадений. */
const STOP_ANCHORS: ReadonlySet<string> = new Set([
  'и',
  'или',
  'the',
  'and',
  'for',
  'with',
  'how',
  'что',
  'как',
  'это',
  'для',
  'под',
  'об',
  'на',
  'о',
]);

/** Минимальная длина anchor-слова: до неё совпадения слишком случайны. */
const MIN_ANCHOR_LENGTH = 4;

/** Сколько находок просмотреть в строке, прежде чем сдаться. */
const MAX_MATCH_ATTEMPTS = 20;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Шаблон поиска по anchor'у: каждое слово — основание (длиннее трёх букв
 * минус два последних символа) плюс возможные окончания. Слова соединяются
 * любым пробелом.
 */
export function anchorPattern(anchor: string): RegExp | undefined {
  const words = anchor
    .split(/\s+/)
    .map((word) => word.trim())
    .filter((word) => word !== '' && /[\p{L}\p{N}]/u.test(word))
    .slice(0, 4);
  if (words.length === 0) {
    return undefined;
  }
  if (words.length === 1 && (STOP_ANCHORS.has(words[0]?.toLowerCase() ?? '') || (words[0]?.length ?? 0) < MIN_ANCHOR_LENGTH)) {
    return undefined;
  }
  const stems = words.map((word) => {
    const normalized = word.toLowerCase();
    const stem = normalized.length > 5 ? normalized.slice(0, normalized.length - 2) : normalized;
    return `${escapeRegExp(stem)}[\\p{L}\\p{N}]*`;
  });
  return new RegExp(`(?<![\\p{L}\\p{N}])${stems.join('\\s+')}(?![\\p{L}\\p{N}])`, 'giu');
}

/** Интервалы строки, в которые вставка запрещена. */
function protectedRanges(line: string): Array<readonly [number, number]> {
  const ranges: Array<readonly [number, number]> = [];
  for (const match of line.matchAll(PROTECTED_RE)) {
    const start = match.index;
    ranges.push([start, start + match[0].length]);
  }
  return ranges;
}

function overlaps(ranges: readonly (readonly [number, number])[], start: number, end: number): boolean {
  return ranges.some(([from, to]) => start < to && end > from);
}

export interface LinkTarget {
  readonly url: string;
  /** Что искать в тексте статьи. */
  readonly anchor: string;
  readonly kind: 'internal' | 'external';
}

export interface InsertLinksOptions {
  readonly targets: readonly LinkTarget[];
  /** Потолок ссылок на статью: перелинкованная статья выглядит спамом. */
  readonly maxLinks?: number;
  /** Разрешить вставку в заголовки (по умолчанию запрещена). */
  readonly allowInHeadings?: boolean;
}

export interface InsertLinksResult {
  readonly markdown: string;
  readonly links: InsertedLink[];
}

/**
 * Вставить ссылки в markdown. Одна цель — максимум одна ссылка, порядок
 * целей задаёт приоритет (сначала ключевые страницы проекта).
 */
export function insertLinks(markdown: string, options: InsertLinksOptions): InsertLinksResult {
  const maxLinks = options.maxLinks ?? 5;
  const lines = markdown.split('\n');
  const links: InsertedLink[] = [];
  const used = new Set<string>();
  let inFence = false;

  for (let index = 0; index < lines.length && links.length < maxLinks; index += 1) {
    let line = lines[index] ?? '';
    if (FENCE_RE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence || line.trim() === '') {
      continue;
    }
    if (!options.allowInHeadings && HEADING_RE.test(line)) {
      continue;
    }

    for (const target of options.targets) {
      if (links.length >= maxLinks) {
        break;
      }
      const key = `${target.kind}:${target.url.toLowerCase()}`;
      if (used.has(key) || line.toLowerCase().includes(target.url.toLowerCase())) {
        continue;
      }
      const pattern = anchorPattern(target.anchor);
      if (pattern === undefined) {
        continue;
      }
      const inserted = insertIntoLine(line, pattern, target.url);
      if (inserted === undefined) {
        continue;
      }
      line = inserted.markdown;
      links.push({ url: target.url, anchor: inserted.anchor, kind: target.kind });
      used.add(key);
    }
    lines[index] = line;
  }

  return { markdown: lines.join('\n'), links };
}

/** Одна вставка в строку: первая находка, не попавшая в защищённый интервал. */
function insertIntoLine(
  line: string,
  pattern: RegExp,
  url: string,
): { readonly markdown: string; readonly anchor: string } | undefined {
  const ranges = protectedRanges(line);
  pattern.lastIndex = 0;
  for (let attempt = 0; attempt < MAX_MATCH_ATTEMPTS; attempt += 1) {
    const match = pattern.exec(line);
    if (match === null) {
      return undefined;
    }
    const start = match.index;
    const end = start + match[0].length;
    if (!overlaps(ranges, start, end)) {
      const anchor = match[0];
      return {
        markdown: `${line.slice(0, start)}[${anchor}](${url})${line.slice(end)}`,
        anchor,
      };
    }
    if (pattern.lastIndex >= line.length) {
      return undefined;
    }
  }
  return undefined;
}

/** Заголовок страницы без « | Бренд» и « — Бренд»: он и есть анкор. */
export function anchorFromTitle(title: string | undefined): string | undefined {
  if (title === undefined) {
    return undefined;
  }
  const head = title.split(/\s[|｜·—–]\s/)[0]?.trim() ?? '';
  return head === '' ? undefined : head;
}

/** Последний сегмент пути → слова: запасной анкор, когда заголовка нет. */
function anchorFromPath(path: string): string | undefined {
  const withoutQuery = path.split('?')[0] ?? path;
  const segments = withoutQuery.split('/').filter((segment) => segment !== '');
  const last = segments[segments.length - 1];
  if (last === undefined) {
    return undefined;
  }
  const words = decodeURIComponent(last)
    .replace(/\.(html?|php)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  return words === '' || STOP_ANCHORS.has(words.toLowerCase()) ? undefined : words;
}

export interface InternalTargetsInput {
  readonly pages: readonly CrawledPage[];
  readonly relatedArticles?: readonly RelatedArticle[];
  /** Адрес сайта проекта: из него строятся адреса связанных статей. */
  readonly siteUrl: string;
  readonly blogBasePath?: string;
  /** Путь самой статьи (`/blog/slug`) — такие цели исключаются. */
  readonly selfPath?: string;
}

/**
 * Собрать цели для внутренних ссылок: страницы проекта и связанные статьи.
 * Порядок — ключевые страницы вперёд, затем по возрастанию глубины пути.
 */
export function buildInternalTargets(input: InternalTargetsInput): LinkTarget[] {
  const selfPath = normalizeSelfPath(input.selfPath);
  const origin = siteOrigin(input.siteUrl);
  const blogBase = normalizeBasePath(input.blogBasePath ?? '/blog');

  const targets: LinkTarget[] = [];
  const seen = new Set<string>();

  const ordered = [...input.pages].sort((a, b) => {
    if (a.isKey !== b.isKey) {
      return a.isKey ? -1 : 1;
    }
    return pathDepth(a.path) - pathDepth(b.path);
  });

  for (const page of ordered) {
    const path = normalizeSelfPath(page.path);
    if (path === undefined || path === selfPath) {
      continue;
    }
    const anchor = anchorFromTitle(page.title) ?? anchorFromPath(page.path);
    if (anchor === undefined || anchor.length < MIN_ANCHOR_LENGTH) {
      continue;
    }
    if (seen.has(page.url)) {
      continue;
    }
    seen.add(page.url);
    targets.push({ url: page.url, anchor, kind: 'internal' });
  }

  for (const article of input.relatedArticles ?? []) {
    const slug = article.slug.trim().replace(/^\/+/, '');
    if (slug === '') {
      continue;
    }
    const url = `${origin}${blogBase}/${slug}`;
    if (normalizeSelfPath(url) === selfPath || seen.has(url)) {
      continue;
    }
    const anchor = anchorFromTitle(article.title);
    if (anchor === undefined || anchor.length < MIN_ANCHOR_LENGTH) {
      continue;
    }
    seen.add(url);
    targets.push({ url, anchor, kind: 'internal' });
  }

  return targets;
}

/** Путь для сравнения: с ведущим слэшем, без хоста, query и завершающего слэша. */
function normalizeSelfPath(raw: string | undefined): string | undefined {
  if (raw === undefined || raw.trim() === '') {
    return undefined;
  }
  let path = raw.trim();
  try {
    path = new URL(raw.trim(), 'https://self.invalid').pathname;
  } catch {
    // оставляем как есть: строка и так похожа на путь
  }
  const withoutTrailing = path.replace(/\/+$/, '');
  return withoutTrailing === '' ? '/' : withoutTrailing;
}

function siteOrigin(siteUrl: string): string {
  try {
    return new URL(siteUrl).origin;
  } catch {
    return '';
  }
}

function normalizeBasePath(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (trimmed === '' || !trimmed.startsWith('/')) {
    return `/${trimmed.replace(/^\/+/, '')}`;
  }
  return trimmed;
}

/** Заголовки блока источников по языку статьи. */
const SOURCES_HEADINGS: Readonly<Record<string, string>> = {
  ru: 'Источники',
  uk: 'Джерела',
  be: 'Крыніцы',
  kk: 'Деректер',
  en: 'Sources',
  de: 'Quellen',
  es: 'Fuentes',
  fr: 'Sources',
  pl: 'Źródła',
};

export function sourcesHeading(language: string): string {
  return SOURCES_HEADINGS[language.slice(0, 2).toLowerCase()] ?? 'Sources';
}

export interface SourceEntry {
  readonly url: string;
  readonly title: string;
}

/**
 * Добавить в конец статьи блок «Источники». Если такой заголовок уже есть
 * (модель могла его написать), ничего не добавляем — дубль хуже, чем молчание.
 */
export function appendSourcesSection(
  markdown: string,
  sources: readonly SourceEntry[],
  label: string,
): { readonly markdown: string; readonly added: boolean } {
  const unique = dedupe(sources.map((source) => source.url));
  if (unique.length === 0) {
    return { markdown, added: false };
  }
  const existing = new RegExp(`^\\s{0,3}#{1,6}\\s+${escapeRegExp(label)}\\s*$`, 'im');
  if (existing.test(markdown)) {
    return { markdown, added: false };
  }

  const byUrl = new Map(sources.map((source) => [source.url, source.title]));
  const lines = unique.map((url) => `- [${byUrl.get(url) ?? url}](${url})`);
  const body = markdown.replace(/\s+$/, '');
  return { markdown: `${body}\n\n## ${label}\n\n${lines.join('\n')}\n`, added: true };
}
