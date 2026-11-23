/**
 * POST /api/tools/broken-links — проверить список URL server-side.
 *
 * Ввод: `{ "urls": "..." }` — строка со списком (по строкам или запятыми).
 * Лимит 20 URL, только публичные http(s) — `checkPublicHttpUrl` отсекает
 * приватные адреса, localhost, не-http схемы.
 *
 * Метод: HEAD, таймаут 5 секунд. Если HEAD упал (405/403) — пробуем GET.
 * Ответ: `{ results: [{ url, status, ok, error? }] }`.
 *
 * Статусы:
 *   200 — все проверены
 *   400 — битый ввод (пусто / >20 / приватный/мусорный URL)
 */

import { checkPublicHttpUrl } from '@/lib/public-url';
import { parseUrlList } from '@/lib/tools/url-list';

/** Сколько ждать ответа от удалённого сервера. */
const TIMEOUT_MS = 5000;

interface LinkCheckResult {
  url: string;
  /** HTTP-статус или -1, если не дошли (таймаут/сбой сети). */
  status: number;
  ok: boolean;
  error?: string;
}

async function checkOne(url: string): Promise<LinkCheckResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: controller.signal });
    // HEAD может быть запрещён (405/403): тогда GET, но только HEAD-метод не
    // всегда работает — повтор один раз.
    if (res.status === 405 || res.status === 403) {
      const controller2 = new AbortController();
      const timer2 = setTimeout(() => controller2.abort(), TIMEOUT_MS);
      try {
        const res2 = await fetch(url, { method: 'GET', redirect: 'follow', signal: controller2.signal });
        clearTimeout(timer2);
        return { url, status: res2.status, ok: res2.status >= 200 && res2.status < 400 };
      } finally {
        clearTimeout(timer2);
      }
    }
    return { url, status: res.status, ok: res.status >= 200 && res.status < 400 };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network_error';
    return { url, status: -1, ok: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'empty' }, { status: 400 });
  }
  if (typeof body !== 'object' || body === null) {
    return Response.json({ error: 'empty' }, { status: 400 });
  }
  const raw = (body as Record<string, unknown>).urls;
  if (typeof raw !== 'string') {
    return Response.json({ error: 'empty' }, { status: 400 });
  }

  const parsed = parseUrlList(raw);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error, detail: parsed.detail }, { status: 400 });
  }

  // Двойная проверка на стороне API: parseUrlList уже валидирует, но на
  // границе сети повторяем — защита от будущих рефакторингов.
  for (const url of parsed.urls) {
    const check = checkPublicHttpUrl(url);
    if (!check.ok) {
      return Response.json({ error: 'invalid_url', detail: check.reason }, { status: 400 });
    }
  }

  const results = await Promise.all(parsed.urls.map((url) => checkOne(url)));
  return Response.json({ results }, { status: 200 });
}
