/**
 * Извлечение ссылок из HTML: `<a href>`, картинки, скрипты, стили, формы.
 *
 * Broken Link Checker собирает из этого список URL и ходит по ним server-side.
 * Относительные ссылки разрешаем против базового URL страницы.
 */

const A_HREF = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
const IMG_SRC = /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
const SCRIPT_SRC = /<script\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
const LINK_HREF = /<link\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
const FORM_ACTION = /<form\b[^>]*\baction\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

/** Собрать все ссылок-источники из HTML-разметки (без дублей, в порядке). */
export function extractLinks(html: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  const collect = (re: RegExp) => {
    for (const match of html.matchAll(re)) {
      const value = (match[1] ?? match[2] ?? match[3] ?? '').trim();
      // Пустые, якоря и javascript: — не ссылки, по ним не ходим.
      if (value === '' || value.startsWith('#') || /^javascript:/i.test(value)) {
        continue;
      }
      if (!seen.has(value)) {
        seen.add(value);
        out.push(value);
      }
    }
  };

  collect(A_HREF);
  collect(IMG_SRC);
  collect(SCRIPT_SRC);
  collect(LINK_HREF);
  collect(FORM_ACTION);
  return out;
}

/** Разрешить относительные ссылки против базового URL; абсолютные — как есть. */
export function resolveLink(href: string, baseUrl: string): string | null {
  const value = href.trim();
  if (value === '' || value.startsWith('#') || /^javascript:/i.test(value)) {
    return null;
  }
  // «not a url at all ::::» — `new URL` с базой не бросает (приклеит к базе).
  // Честный отсеч: только http(s) с host — допустимые ссылки.
  try {
    const url = new URL(value, baseUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    if (!url.hostname || url.hostname === 'localhost') {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}
