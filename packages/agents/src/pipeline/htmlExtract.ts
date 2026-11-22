/**
 * Разбор HTML-страницы сайта клиента для шага `crawl`.
 *
 * Библиотечного DOM-парсера нет (см. AGENTS.md: новых зависимостей не берём),
 * поэтому разбираем то, что реально нужно краулеру: `<title>`, `meta
 * description`, заголовки `h1`–`h3`, ссылки и текст. Регулярки здесь — тот же
 * осознанный компромисс, что и в `../serp/html.ts`: страницы мы проверяем
 * фикстурами, и при смене разметки тест упадёт первым.
 *
 * Главное правило: из разметки выкидываем всё, что не является человекочитаемым
 * содержимым (`script`, `style`, `noscript`, навигацию, подвал), иначе в
 * `summary` и в контекст модели попадёт JavaScript и рекламные скрипты.
 */

import { attributeValue, cleanText, decodeEntities, stripTags } from '../serp';

/** Заголовок раздела страницы. */
export interface PageHeading {
  readonly level: number;
  readonly text: string;
}

export interface ParsedPage {
  readonly title?: string;
  readonly description?: string;
  readonly headings: PageHeading[];
  /** Абсолютные ссылки со страницы (без якорей), только http(s). */
  readonly links: string[];
  /** Человекочитаемый текст страницы. */
  readonly text: string;
}

/** Блоки, которые не относятся к содержимому страницы. */
const NOISE_BLOCK_RE =
  /<(script|style|noscript|template|svg|nav|header|footer|aside|form)\b[\s\S]*?<\/\1>/gi;

const COMMENT_RE = /<!--[\s\S]*?-->/g;
const TITLE_RE = /<title\b[^>]*>([\s\S]*?)<\/title>/i;
const META_RE = /<meta\b([^>]*)>/gi;
const HEADING_RE = /<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
const ANCHOR_RE = /<a\b([^>]*)>/gi;

/** Ключевые meta-поля: сначала обычные, потом Open Graph как запасной вариант. */
const DESCRIPTION_KEYS = ['description', 'og:description', 'twitter:description'] as const;
const TITLE_KEYS = ['title', 'og:title'] as const;

/** Убрать скрипты, стили и служебные блоки, оставив содержимое. */
function contentOnly(html: string): string {
  return html.replace(COMMENT_RE, ' ').replace(NOISE_BLOCK_RE, ' ');
}

/**
 * Собрать значения всех `<meta>` в карту по `name`/`property`.
 * Порядок атрибутов в теге произвольный, поэтому читаем оба варианта.
 */
function metaMap(html: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const match of html.matchAll(META_RE)) {
    const attrs = match[1] ?? '';
    const key = attributeValue(attrs, 'name') ?? attributeValue(attrs, 'property');
    const content = attributeValue(attrs, 'content');
    if (key === undefined || content === undefined) {
      continue;
    }
    const normalized = decodeEntities(key).trim().toLowerCase();
    const value = decodeEntities(content).replace(/\s+/g, ' ').trim();
    if (normalized === '' || value === '' || map.has(normalized)) {
      continue;
    }
    map.set(normalized, value);
  }
  return map;
}

function pickMeta(meta: ReadonlyMap<string, string>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = meta.get(key);
    if (value !== undefined && value !== '') {
      return value;
    }
  }
  return undefined;
}

/**
 * Развернуть `href` в абсолютный адрес. Служебные схемы (`mailto:`, `tel:`,
 * `javascript:`), якоря и чужие протоколы отбрасываются: краулер ходит только
 * по страницам того же сайта.
 */
function absoluteHttpUrl(href: string | undefined, baseUrl: URL): string | undefined {
  if (href === undefined) {
    return undefined;
  }
  const trimmed = href.trim();
  if (trimmed === '' || trimmed.startsWith('#')) {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(trimmed, baseUrl);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return undefined;
  }
  url.hash = '';
  return url.toString();
}

/**
 * Разобрать страницу. `baseUrl` нужен, чтобы превратить относительные ссылки
 * в абсолютные: sitemap даёт адреса страниц, а `<a href="/about">` в HTML — нет.
 */
export function parseHtmlPage(html: string, baseUrl: string | URL): ParsedPage {
  const base = baseUrl instanceof URL ? baseUrl : new URL(baseUrl);
  const meta = metaMap(html);
  const content = contentOnly(html);

  const rawTitle = cleanText(TITLE_RE.exec(html)?.[1] ?? '');
  const title = rawTitle !== '' ? rawTitle : pickMeta(meta, TITLE_KEYS);
  const description = pickMeta(meta, DESCRIPTION_KEYS);

  const headings: PageHeading[] = [];
  for (const match of content.matchAll(HEADING_RE)) {
    const text = cleanText(match[2] ?? '');
    if (text === '') {
      continue;
    }
    headings.push({ level: Number.parseInt(match[1] ?? '2', 10), text });
  }

  const links: string[] = [];
  const seen = new Set<string>();
  for (const match of content.matchAll(ANCHOR_RE)) {
    const url = absoluteHttpUrl(attributeValue(match[1] ?? '', 'href'), base);
    if (url === undefined || seen.has(url)) {
      continue;
    }
    seen.add(url);
    links.push(url);
  }

  return {
    ...(title === undefined ? {} : { title }),
    ...(description === undefined ? {} : { description }),
    headings,
    links,
    text: stripTags(content).replace(/\s+/g, ' ').trim(),
  };
}

/**
 * Краткое содержание страницы: кусок текста до границы слова.
 * Заголовки добавляют контекст, если текста мало — такое бывает на лендингах.
 */
export function pageSummary(
  page: Pick<ParsedPage, 'text' | 'headings'>,
  maxLength = 900,
): string {
  const source = page.text.length > 0 ? page.text : page.headings.map((h) => h.text).join('. ');
  const collapsed = source.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLength) {
    return collapsed;
  }
  const head = collapsed.slice(0, maxLength);
  const lastSpace = head.lastIndexOf(' ');
  return (lastSpace > maxLength / 2 ? head.slice(0, lastSpace) : head).trim();
}

/** Путь страницы относительно домена — он же ключ дедупликации в `project_pages`. */
export function pagePath(url: string | URL): string {
  const parsed = url instanceof URL ? url : new URL(url);
  const search = parsed.search;
  const path = parsed.pathname === '' ? '/' : parsed.pathname;
  return `${path}${search}`;
}

/** Глубина пути: главная — 0, `/about` — 1, `/blog/post` — 2. */
export function pathDepth(path: string): number {
  const segments = path.split('?')[0]?.split('/').filter((segment) => segment !== '') ?? [];
  return segments.length;
}
