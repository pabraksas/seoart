/**
 * POST /api/articles/[id]/approve — модератор одобряет статью в статусе review.
 *
 * Статья переходит в ready и получает published_at: именно ready/published
 * видит публичный API /api/v1/articles, поэтому одобрение — единственный путь
 * из-за «внутренней» стены в наружу. Кредиты не трогаем: списание случилось
 * в момент генерации, а не публикации.
 *
 * Повторный вызов идемпотентен по статусу: article уже в ready → 409.
 *
 * Ответы:
 *   200 { id, status: 'ready' } — одобрена, видна публичному API
 *   401 { error }               — нет сессии
 *   404 { error }               — статьи нет или она чужого аккаунта
 *   409 { error }               — статус не review
 */

import { getDb } from '@seobot/db';
import { notifyArticleApproved } from '@seobot/auth';
import { getCurrentActor } from '@/lib/session';
import { deliverArticlePublished } from '@/lib/webhook-delivery';

function notFound(): Response {
  return Response.json({ error: 'not_found' }, { status: 404 });
}

function conflict(): Response {
  return Response.json({ error: 'conflict' }, { status: 409 });
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const actor = await getCurrentActor();
  if (actor === null) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const db = getDb();

  // Статья + проект в одном запросе: и статус берём, и владение проверяем.
  // Чужая статья неотличима от несуществующей — 404 в обоих случаях.
  const rows: Array<{ id: string; status: string }> = await db.$client`
    SELECT a.id, a.status
    FROM articles a
    JOIN projects p ON p.id = a.project_id
    WHERE a.id = ${id} AND p.account_id = ${actor.account.id}
    LIMIT 1
  `;
  const article = rows[0];
  if (article === undefined) {
    return notFound();
  }

  if (article.status !== 'review') {
    return conflict();
  }

  // published_at = NOW(): готовая статья «опубликована» в публичной модели,
  // публичный API сортирует по ней. WHERE с id + account — защита от TOCTOU:
  // если статус успел смениться между SELECT и UPDATE — 0 строк, идемпотент.
  const updated: Array<{ id: string }> = await db.$client`
    UPDATE articles
    SET status = 'ready', published_at = NOW()
    WHERE id = ${id}
      AND status = 'review'
    RETURNING id
  `;
  if (updated.length === 0) {
    // Статус поменялся параллельно — повторный вызов увидит 409.
    return conflict();
  }

  // Webhook-доставка идёт до ответа: `deliverArticlePublished` сам ловит все
  // сетевые ошибки и не пробрасывает — одобрение не падает из-за чужого endpoint.
  // Дожидаемся завершения: Next.js обрывает `void` при завершении запроса.
  await deliverArticlePublished(db, id).catch((err: unknown) => {
    console.error('webhook-delivery-failed', err instanceof Error ? err.message : err);
  });

  // Письмо владельцу: ошибки SMTP не роняют запрос — notifyArticleApproved
  // сам ловит и логирует.
  await notifyArticleApproved(db, id, process.env.APP_URL ?? 'http://localhost:3000').catch(
    (err: unknown) => {
      console.error('notify-approve-failed', err instanceof Error ? err.message : err);
    },
  );

  return Response.json({ id, status: 'ready' }, { status: 200 });
}
