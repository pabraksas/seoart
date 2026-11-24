/**
 * Чистая логика лент новостей — парсинг Bing News RSS без новых зависимостей.
 *
 * `fetchNewsStories(query)` ходит в `https://www.bing.com/news/search?q=...&format=rss`
 * и возвращает до 5 историй `{title, url, publishedAt}`. Сетевой слой принимает
 * `fetch` как параметр, поэтому тесты прогоняют фиктивный транспорт и проверяют
 * только парсинг, лимиты и валидацию — без сети.
 *
 * Ограничения: таймаут 8 с, тело ≤ 1 МБ, только http(s)-ссылки в `<link>`.
 */

/** Таймаут запроса к Bing, мс. */
export const NEWS_TIMEOUT_MS = 8_000;

/** Максимальный размер тела RSS, байты. */
export const NEWS_MAX_BODY_BYTES = 1_000_000;

/** Сколько историй вернуть, максимум. */
export const NEWS_STORY_LIMIT = 5;

/** Одна история из RSS-ленты. */
export interface NewsStory {
  readonly title: string;
  readonly url: string;
  /** ISO-8601 или `null`, если в `<item>` не было `<pubDate>`. */
  readonly publishedAt: string | null;
}

/**
 * Тип `fetch`-совместимого транспорта: единственный входной сетевой вызов.
 * Тесты подменяют его фиктивным, production — глобальный `fetch`.
 */
export type FetchLike = typeof fetch;

/**
 * Ошибка сети / таймаута / размера тела — роут превращает её в HTTP 502.
 * Код `'news_feed_unavailable'` используется как ключ словаря.
 */
export class NewsFeedError extends Error {
  readonly code = 'news_feed_unavailable';
  constructor(message: string) {
    super(message);
    this.name = 'NewsFeedError';
  }
}

/**
 * Удалить XML-сущности из текста узла: `&amp;` → `&`, `&lt;` → `<` и т.д.
 * Внутренние ссылки (`&` внутри сущностей) остаются как есть.
 */
export function decodeXmlEntities(raw: string): string {
  return raw
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');
}

/**
 * Извлечь текст узла из XML-фрагмента вида `<tag>…</tag>`.
 * Возвращает `null`, если узла нет.
 *
 * Алгоритм: ищем первое вхождение `<tag>`, затем ищем его закрытие `</tag>`
 * (поиск через `indexOf`, без regex'ов со жадностью — стабильнее на вложенных
 * тегах типа `<description><![CDATA[...]]></description>`).
 */
export function extractTag(raw: string, tag: string): string | null {
  const open = `<${tag}>`;
  const start = raw.indexOf(open);
  if (start === -1) {
    return null;
  }
  const bodyStart = start + open.length;
  const close = `</${tag}>`;
  const end = raw.indexOf(close, bodyStart);
  if (end === -1) {
    return null;
  }
  return raw.slice(bodyStart, end);
}

/**
 * Разобрать `<item>…</item>` в историю.
 *
 * `null` — item не содержит ни `title`, ни http(s)-ссылки (мусорный элемент).
 * `publishedAt` — `null`, если `<pubDate>` отсутствует или бит.
 *
 * Ссылка берётся из атрибута `<link href="…">` (RSS 2.0 / Atom-стиль,
 * как отдаёт Bing), затем из `<link>`-тела (классический RSS 2.0), и только
 * после этого — из `<guid>`/`<guid isPermaLink="true">`. Протоколы `file://`,
 * `javascript:` и т.п. отбрасываются.
 */
export function parseRssItem(itemXml: string): NewsStory | null {
  const rawTitle = extractTag(itemXml, 'title');
  if (rawTitle === null) {
    return null;
  }
  const title = decodeXmlEntities(rawTitle.trim());
  if (title === '') {
    return null;
  }

  let url: string | null = null;

  const linkAttrMatch = itemXml.match(/<link[^>]*\shref\s*=\s*["']([^"']+)["']/i);
  const linkAttrValue = linkAttrMatch?.[1];
  if (linkAttrValue !== undefined) {
    url = decodeXmlEntities(linkAttrValue.trim());
  }

  if (url === null || url === '') {
    const rawLink = extractTag(itemXml, 'link');
    const linkText = rawLink !== null ? decodeXmlEntities(rawLink.trim()) : null;
    if (linkText !== null && linkText !== '') {
      url = linkText;
    }
  }

  if (url === null || url === '') {
    const rawGuid = extractTag(itemXml, 'guid');
    if (rawGuid !== null) {
      url = decodeXmlEntities(rawGuid.trim());
    }
  }

  if (url === null || !isHttpUrl(url)) {
    return null;
  }

  const rawDate = extractTag(itemXml, 'pubDate') ?? extractTag(itemXml, 'published');
  let publishedAt: string | null = null;
  if (rawDate !== null) {
    const ms = Date.parse(rawDate.trim());
    if (!Number.isNaN(ms)) {
      publishedAt = new Date(ms).toISOString();
    }
  }

  return { title, url, publishedAt };
}

/** Только http/https; остальное (`file:`, `javascript:`) — мусор. */
export function isHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Разобрать полное тело RSS: все `<item>` → до `NEWS_STORY_LIMIT` историй.
 * Пустая лента или все мусорные элементы → пустой массив.
 */
export function parseRssFeed(rss: string): NewsStory[] {
  const stories: NewsStory[] = [];
  const itemOpen = '<item>';
  let cursor = 0;
  while (stories.length < NEWS_STORY_LIMIT) {
    const start = rss.indexOf(itemOpen, cursor);
    if (start === -1) {
      break;
    }
    const bodyStart = start + itemOpen.length;
    const end = rss.indexOf('</item>', bodyStart);
    if (end === -1) {
      break;
    }
    const itemXml = rss.slice(start, end);
    const story = parseRssItem(itemXml);
    if (story !== null) {
      stories.push(story);
    }
    cursor = end + '</item>'.length;
  }
  return stories;
}

/**
 * Проверить заголовок запроса: непустая строка ≤ 500 символов.
 * `null` — пустой/мусорный query.
 */
export function sanitizeQuery(raw: string | null | undefined): string | null {
  const value = (raw ?? '').trim().replace(/\s+/gu, ' ');
  if (value === '' || value.length > 500) {
    return null;
  }
  return value;
}

/**
 * GET Bing News RSS → до 5 историй.
 *
 * `fetchImpl` подменяется в тестах; таймаут — через `AbortSignal.timeout`.
 * Ошибки (нет сети, не-2xx, > 1 МБ, битый XML) бросают `NewsFeedError`;
 * роут отвечает 502.
 */
export async function fetchNewsStories(
  query: string,
  fetchImpl: FetchLike = fetch,
): Promise<NewsStory[]> {
  const url = `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss`;
  let response: Response;
  try {
    response = await fetchImpl(url, {
      signal: AbortSignal.timeout(NEWS_TIMEOUT_MS),
    });
  } catch {
    throw new NewsFeedError(`news feed request failed for «${query}»`);
  }

  if (!response.ok) {
    throw new NewsFeedError(`news feed responded ${response.status} for «${query}»`);
  }

  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > NEWS_MAX_BODY_BYTES) {
    throw new NewsFeedError(`news feed body is ${buffer.byteLength} bytes (limit ${NEWS_MAX_BODY_BYTES})`);
  }

  const rss = new TextDecoder('utf-8').decode(buffer);
  return parseRssFeed(rss);
}
