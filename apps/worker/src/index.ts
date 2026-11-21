/**
 * Точка входа воркера: Redis → очередь BullMQ → выполнение задачи.
 *
 * Запускается как сервис `worker` (pnpm --filter @seobot/worker dev).
 * Пока обрабатывается единственная очередь ping — она доказывает, что связка
 * работает; шаги пайплайна (crawl/research/…) подключатся тем же способом:
 * ещё одна фабрика в src/queues.ts и ещё один Worker здесь.
 *
 * Остановка по SIGTERM/SIGINT корректная: `worker.close()` дожидается текущей
 * задачи, снимает lock и закрывает соединения — задача не остаётся «висеть» в
 * active и не всплывает потом stalled-ошибкой.
 *
 * Важно про `docker compose stop worker`: команда сервиса обёрнута в `sh -c`
 * (docker-compose.dev.yml, править его нельзя), а `sh` сигнал детям не
 * пересылает — до процесса node он доходит только при прямом `kill` или если
 * обёртка использует `exec`. Проверено `kill -TERM` по pid процесса: в логах
 * «получен SIGTERM → остановлен», копия процесса после этого не остаётся.
 */

import { createPingQueue, createPingWorker, QUEUE_NAMES } from './queues';

const queue = createPingQueue();
const worker = createPingWorker();

worker.on('ready', () => {
  console.log(`worker: готов, слушаю очередь ${QUEUE_NAMES.ping} (pid ${process.pid})`);
});

worker.on('failed', (job, error) => {
  const id = job?.id ?? '?';
  const name = job?.name ?? '?';
  const attempt = job === undefined ? '?' : `${job.attemptsMade}/${job.opts.attempts ?? '?'}`;
  console.error(`worker: задача ${name}#${id} (попытка ${attempt}) не выполнена: ${error.message}`);
});

worker.on('error', (error) => {
  console.error(`worker: ошибка подключения: ${error.message}`);
});

let stopping = false;

async function stop(signal: string): Promise<void> {
  if (stopping) {
    return;
  }
  stopping = true;
  console.log(`worker: получен ${signal}, завершаю текущие задачи`);
  try {
    await worker.close();
    await queue.close();
    console.log('worker: остановлен');
  } catch (error: unknown) {
    console.error(`worker: ошибка при остановке: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}

function onStopSignal(signal: string): void {
  void stop(signal);
}

process.on('SIGINT', onStopSignal);
process.on('SIGTERM', onStopSignal);
