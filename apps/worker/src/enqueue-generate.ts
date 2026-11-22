/**
 * Ставит в очередь `seobot:article.generate` задачу для уже существующей статьи.
 *
 *   docker compose -f docker-compose.dev.yml run --rm --no-deps worker \
 *     pnpm --filter @seobot/worker enqueue:generate -- <articleId> [--attempts 3]
 *
 * Нужен для ручного перезапуска («сгенерируй эту статью заново») и для проверки
 * связки «Redis → воркер → база» на конкретной статье: `jobId` детерминирован
 * из `articleId`, поэтому повторный запуск не создаёт вторую задачу.
 *
 * `projectId` берётся из базы, а не из аргументов: обработчик сверяет его со
 * статьёй, и рука, которая печатает два uuid подряд, — лишний источник правды.
 */

import { getDb } from '@seobot/db';
import { createRepository } from './repository';
import {
  createArticleGenerateQueue,
  enqueueArticleGenerate,
  type ArticleGenerateJobData,
} from './queues';

/** `--attempts 2` → 2; не задано → undefined (возьмёт default очереди). */
function parseAttempts(argv: readonly string[]): number | undefined {
  const index = argv.indexOf('--attempts');
  if (index < 0) {
    return undefined;
  }
  const raw = argv[index + 1];
  const value = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(value) && value >= 1 ? value : undefined;
}

function parseArticleId(argv: readonly string[]): string | undefined {
  return argv.find((argument) => !argument.startsWith('--'));
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const articleId = parseArticleId(argv);
  if (articleId === undefined) {
    throw new Error('нужен articleId: pnpm --filter @seobot/worker enqueue:generate -- <articleId>');
  }

  const db = getDb();
  try {
    const article = await createRepository(db).loadArticle(articleId);
    if (article === null) {
      throw new Error(`статья ${articleId} не найдена — сначала создайте её (планировщик или INSERT)`);
    }

    const attempts = parseAttempts(argv);
    const data: ArticleGenerateJobData = {
      articleId,
      projectId: article.projectId,
      ...(attempts === undefined ? {} : { attempts }),
    };

    const queue = createArticleGenerateQueue();
    try {
      const enqueued = await enqueueArticleGenerate(queue, data);
      console.log(
        `${enqueued.outcome === 'queued' ? 'queued' : 'already-queued'} ${enqueued.jobId} ` +
          `article=${articleId} project=${article.projectId} status=${article.status}`,
      );
    } finally {
      await queue.close();
    }
  } finally {
    await db.$client.end({ timeout: 1 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
