/**
 * DELETE /api/keys/[id] — отозвать ключ публичного API.
 *
 * Помечает `revoked_at = NOW()` только для ключа **своего** аккаунта.
 * Чужой ключ неотличим от несуществующего — 404 в обоих случаях.
 *
 * Повторный вызов идемпотентен: у уже отозванного ключа `revoked_at`
 * уже не null, WHERE `revoked_at IS NULL` не находит строк → 404.
 *
 * Ответы:
 *   204                 — ключ отозван
 *   401 { error }       — нет сессии
 *   404 { error }       — ключа нет или он чужого аккаунта
 */

import { getDb } from '@seobot/db';
import { getCurrentActor } from '@/lib/session';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const actor = await getCurrentActor();
  if (actor === null) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const db = getDb();

  // WHERE с id + account_id — чужой ключ неотличим от несуществующего.
  // revoked_at IS NULL — повторный отзыв не проходит, идемпотентность.
  const updated: Array<{ id: string }> = await db.$client`
    UPDATE api_keys
    SET revoked_at = NOW()
    WHERE id = ${id} AND account_id = ${actor.account.id} AND revoked_at IS NULL
    RETURNING id
  `;

  if (updated.length === 0) {
    return Response.json({ error: 'not_found' }, { status: 404 });
  }

  return new Response(null, { status: 204 });
}

/**
 * POST /api/keys/[id] — прокси на DELETE.
 *
 * HTML-формы умеют только GET и POST; кнопка «Revoke» отправляет POST с
 * `_method=DELETE` в теле. Здесь проверяем этот флаг и идем тем же путем.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  let methodOverride: string | undefined;
  try {
    const contentType = request.headers.get('content-type') ?? '';
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const params = new URLSearchParams(await request.text());
      methodOverride = params.get('_method') ?? undefined;
    }
  } catch {
    // Тело не распарсилось — дальше попробуем json.
  }

  if (methodOverride !== 'DELETE') {
    return Response.json({ error: 'not_found' }, { status: 405 });
  }


  return DELETE(new Request(request.url, { method: 'DELETE' }), context);
}
