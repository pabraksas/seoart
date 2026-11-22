/**
 * POST /api/projects/[id]/generate — «Generate now».
 *
 * Кнопка НЕ ставит задачу в очередь напрямую: планировщик воркера тикает сам
 * (в dev каждые 15 минут или чаще по SCHEDULER_TICK_MS), и ближайший тик сам
 * подхватит проект, у которого next_run_at ≤ now(), и решит, пора ли создавать
 * статью. Здесь только сдвигаем плановый запуск на «сейчас».
 *
 * Ответы:
 *   202 { queued: true }   — next_run_at обновлён, тик подхватит
 *   401 { error }          — нет сессии
 *   402 { error }          — кредитов нет
 *   404 { error }          — проект не найден или принадлежит чужому аккаунту
 */

import { getDb } from '@seobot/db';
import { getCurrentActor } from '@/lib/session';

/** 404 без деталей: не раскрываем, есть ли проект, просто чужой он. */
function notFound(): Response {
  return Response.json({ error: 'not_found' }, { status: 404 });
}

/** 402: кредиты — валюта генерации, без них запуск бессмыслен. */
function insufficientCredits(): Response {
  return Response.json({ error: 'insufficient_credits' }, { status: 402 });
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
  // Один запрос закрывает и «проект существует?», и «он наш?»: условие
  // account_id делает чужой проект неотличимым от несуществующего — 404 оба.
  const rows: Array<{ id: string; credits: string }> = await db.$client`
    SELECT p.id, a.credits
    FROM projects p
    JOIN accounts a ON a.id = p.account_id
    WHERE p.id = ${id} AND p.account_id = ${actor.account.id}
    LIMIT 1
  `;
  const row = rows[0];
  if (row === undefined) {
    return notFound();
  }

  const credits = Number(row.credits);
  if (credits <= 0) {
    return insufficientCredits();
  }

  // next_run_at = «сейчас»: ближайший тик планировщика увидит проект и сам
  // решит, создавать ли статью. status='ready' — сайт уже прошёл подготовку,
  // повторное нажатие безвредно: тик увидит проект и проверит, не пора ли.
  await db.$client`
    UPDATE projects
    SET next_run_at = NOW(), status = 'ready'
    WHERE id = ${id} AND account_id = ${actor.account.id}
  `;

  return Response.json({ queued: true }, { status: 202 });
}
