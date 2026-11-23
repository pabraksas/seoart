/**
 * Разбор и валидация списка URL для broken-link checker.
 *
 * Лимит 20: больше — либо ошибка пользователя, либо попытка использовать нас
 * как proxy. Только публичные http(s): переиспользуем `checkPublicHttpUrl`.
 */

import { checkPublicHttpUrl } from '../public-url';

/** Сколько URL проверять в одном запросе. */
export const MAX_URLS_PER_REQUEST = 20;

export type UrlListResult =
  | { readonly ok: true; readonly urls: string[] }
  | { readonly ok: false; readonly error: 'empty' | 'too_many' | 'invalid_url'; readonly detail?: string };

/** Разобрать строку (по строкам или запятыми) в список публичных http(s) URL. */
export function parseUrlList(raw: string): UrlListResult {
  const urls = raw
    .split(/[\n,]/)
    .map((line) => line.trim())
    .filter((line) => line !== '');

  if (urls.length === 0) {
    return { ok: false, error: 'empty' };
  }
  if (urls.length > MAX_URLS_PER_REQUEST) {
    return { ok: false, error: 'too_many' };
  }

  for (const line of urls) {
    const check = checkPublicHttpUrl(line);
    if (!check.ok) {
      return { ok: false, error: 'invalid_url', detail: `${line}: ${check.reason}` };
    }
  }

  // Убираем полные дубли, сохраняя порядок.
  const unique = [...new Set(urls)];
  return { ok: true, urls: unique };
}
