/**
 * Canonical URL Checker: разбирает HTML и отвечает по `<link rel="canonical">`.
 *
 * Вопросы, на которые отвечает инструмент:
 *  - есть ли канонический тег вообще;
 *  - один ли он (дубли — конфликт сигналов для поисковика);
 *  - абсолютный ли адрес (относительный canonical — почти всегда опечатка).
 *
 * HTML-парсинг на regular expression'ах: для канонического тега этого
 * достаточно — тег короткий, атрибутов немного, вложенности нет.
 */

export interface CanonicalCheckItem {
  /** Значение href в виде, как написано в HTML. */
  readonly href: string;
  /** Абсолютный ли адрес (есть схема и хост). */
  readonly absolute: boolean;
}

export interface CanonicalCheckResult {
  /** Сколько тегов canonical найдено на странице. */
  readonly count: number;
  /** Все найденные значения (если больше одного — конфликт). */
  readonly values: CanonicalCheckItem[];
  readonly issues: string[];
}

/** Тег `<link rel="canonical" ...>`, атрибуты в любом порядке, без вложенности. */
const CANONICAL_TAG = /<link\b[^>]*>/gi;
const REL_CANONICAL = /\brel\s*=\s*(?:"canonical"|'canonical'|canonical)/i;
const HREF_VALUE = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;

/** Абсолютный ли http(s) адрес: без базы в `new URL` относительный падает. */
function isAbsoluteHttpUrl(href: string): boolean {
  try {
    return new URL(href).protocol.startsWith('http');
  } catch {
    return false;
  }
}

/** Все `<link rel="canonical">` в HTML со значениями href. */
export function findCanonicalLinks(html: string): CanonicalCheckItem[] {
  const found: CanonicalCheckItem[] = [];
  const tags = html.match(CANONICAL_TAG);
  if (tags === null || tags === undefined) {
    return found;
  }

  for (const tag of tags) {
    if (!REL_CANONICAL.test(tag)) {
      continue;
    }
    const hrefMatch = HREF_VALUE.exec(tag);
    const href = hrefMatch === null ? '' : (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '').trim();
    if (href === '') {
      continue;
    }
    // Относительный адрес без базы падает в конструкторе: значит — relative.
    const absolute = isAbsoluteHttpUrl(href);
    found.push({ href, absolute });
  }
  return found;
}

/** Полный вердикт: наличие, единственность, абсолютность. */
export function checkCanonical(html: string): CanonicalCheckResult {
  const values = findCanonicalLinks(html);
  const issues: string[] = [];

  if (values.length === 0) {
    issues.push('missing');
  } else if (values.length > 1) {
    issues.push('multiple');
  }
  for (const value of values) {
    if (!value.absolute) {
      issues.push('relative_href');
      break; // один факт достаточно: хотя бы один относительный
    }
  }

  return { count: values.length, values, issues };
}
