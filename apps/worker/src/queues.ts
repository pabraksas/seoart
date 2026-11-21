/**
 * Очереди воркера: имена, формы задач, режим повторов и фабрики Queue/Worker.
 *
 * Правила разделения (docs/design/mvp-design.md, раздел 4):
 * - `createPingQueue()` нужен тому, кто **ставит** задачи (web, scheduler, скрипты);
 * - `createPingWorker()` — только процессу воркера;
 * - по очереди ездят идентификаторы и короткие данные, не полезная нагрузка.
 *
 * Порядок generic'ов в bullmq: сначала данные задачи, потом результат —
 * `Queue<PingJobData, PingJobResult>` / `Worker<PingJobData, PingJobResult>`.
 */

import { Worker, Queue, type Processor } from 'bullmq';
import { getRedisConnection } from './connection';

/**
 * Имена очередей. Префикс `seobot:` обязателен: Redis на машине общий
 * с другими проектами, ключи без префикса перепутать легче лёгкого.
 * Значение — полное имя очереди, его и пишем в логи.
 */
export const QUEUE_NAMES = {
  ping: 'seobot:ping',
  // M5: очередь генерации — articleGenerate: 'seobot:article.generate',
} as const;

/** Префикс ключей, если в имени очереди вдруг не оказалось `:`. */
const DEFAULT_KEY_PREFIX = 'bull';

/**
 * Нюанс BullMQ: имя очереди не может содержать `:` (проверка в `QueueBase`),
 * потому что имя — часть ключа Redis: `{prefix}:{name}:wait`. Полное имя из
 * `QUEUE_NAMES` поэтому раскладывается на пару prefix/name, и в Redis получаются
 * ровно ключи `seobot:ping:*`.
 */
function queueRef(qualifiedName: string): { prefix: string; name: string } {
  const separator = qualifiedName.indexOf(':');
  if (separator < 0) {
    return { prefix: DEFAULT_KEY_PREFIX, name: qualifiedName };
  }
  return {
    prefix: qualifiedName.slice(0, separator),
    name: qualifiedName.slice(separator + 1),
  };
}

/** Имя задачи ping внутри очереди. */
export const PING_JOB_NAME = 'ping';

/**
 * Данные задачи ping: сообщение и время постановки в очередь.
 * `sentAt` нужен, чтобы померить задержку «постановили → выполнили» и показать,
 * что очередь действительно работает, а не крутится на месте.
 */
export interface PingJobData {
  readonly message: string;
  readonly sentAt: string;
}

/** Результат ping: тот же текст обратно и признак успеха. */
export interface PingJobResult {
  readonly ok: true;
  readonly echoed: string;
}

/** Число попыток на задачу: первая + две повторные (раздел 4, ретраи пайплайна). */
export const JOB_ATTEMPTS = 3;

/**
 * Паузы перед повторными попытками: 30 секунд → 2 минуты → 10 минут.
 *
 * Встроенные стратегии BullMQ так не умеют: `fixed` даёт одну паузу,
 * `exponential` — степени двойки от `delay` (30с, 60с, 120с). Поэтому тип
 * backoff'а свой (`RETRY_BACKOFF_TYPE`), а значение считает `retryDelayMs`
 * через `settings.backoffStrategy` на воркере.
 *
 * С `JOB_ATTEMPTS = 3` используются первые два значения; третье вступит в силу,
 * когда попыток станет больше — расписание правим в одном месте.
 */
export const RETRY_DELAYS_MS: readonly number[] = [30_000, 120_000, 600_000];

/** Резерв, если расписание пустое: без него тип паузы был бы `number | undefined`. */
const FALLBACK_RETRY_DELAY_MS = 30_000;

/** Имя нестандартной стратегии паузы: по нему BullMQ поймёт, что звать нашу функцию. */
const RETRY_BACKOFF_TYPE = 'seobot-retry';

/**
 * Пауза перед следующей попыткой. BullMQ передаёт сюда число уже сделанных
 * попыток: после первого провала приходит 1. То есть 1 → 30 секунд, 2 → 2 минуты,
 * 3 и дальше → 10 минут (дальше чаще не нужно, поэтому держимся последней паузы).
 */
function retryDelayMs(attemptsMade: number): number {
  const lastIndex = RETRY_DELAYS_MS.length - 1;
  const index = Math.min(Math.max(attemptsMade - 1, 0), lastIndex);
  return RETRY_DELAYS_MS[index] ?? FALLBACK_RETRY_DELAY_MS;
}

/** Задержку считаем по ISO-времени постановки; кривое время — задержка неизвестна. */
function latencySince(sentAt: string): number | undefined {
  const sent = Date.parse(sentAt);
  if (Number.isNaN(sent)) {
    return undefined;
  }
  return Math.max(0, Date.now() - sent);
}

/** Форматируем задержку так, чтобы строка лога осталась односложной. */
function formatLatency(latencyMs: number | undefined): string {
  return latencyMs === undefined ? 'latency n/a' : `latency ${latencyMs}ms`;
}

/**
 * Обработчик ping: логируем сообщение с задержкой и возвращаем его же.
 * Задержка непустая ровно в том случае, если задача действительно прошла через
 * Redis, — это и есть доказательство связки «Redis → очередь → воркер».
 */
export const processPing: Processor<PingJobData, PingJobResult> = async (job) => {
  const { message, sentAt } = job.data;
  console.log(`ping: ${message} (${formatLatency(latencySince(sentAt))})`);
  return { ok: true, echoed: message };
};

/**
 * Очередь ping. `defaultJobOptions` — те самые attempts/паузы/уборка:
 * BullMQ подмешивает их к каждой задаче, поставленной без явных опций.
 * Удаление из `failed` выключено (`removeOnFail: false`): упавшую задачу видно
 * в очереди, и по ней разбираешься, а не гадаешь по логам.
 */
export function createPingQueue(): Queue<PingJobData, PingJobResult> {
  const ref = queueRef(QUEUE_NAMES.ping);
  return new Queue<PingJobData, PingJobResult>(ref.name, {
    connection: getRedisConnection(),
    prefix: ref.prefix,
    defaultJobOptions: {
      attempts: JOB_ATTEMPTS,
      backoff: { type: RETRY_BACKOFF_TYPE, delay: retryDelayMs(1) },
      removeOnComplete: true,
      removeOnFail: false,
    },
  });
}

/**
 * Воркер очереди ping: одна задача за раз (`concurrency: 1`), паузы повторов —
 * `retryDelayMs`.
 *
 * `removeOnComplete`/`removeOnFail` здесь не дублируем: bullmq 6.7.8 берёт их из
 * опций самой задачи (`job.opts`, то есть из `defaultJobOptions` очереди), а в
 * типе `WorkerOptions` эти поля приняты только объектом `KeepJobs` и в коде
 * воркера не читаются. Attempts/backoff — из тех же опций задачи.
 */
export function createPingWorker(): Worker<PingJobData, PingJobResult> {
  const ref = queueRef(QUEUE_NAMES.ping);
  return new Worker<PingJobData, PingJobResult>(ref.name, processPing, {
    connection: getRedisConnection(),
    prefix: ref.prefix,
    concurrency: 1,
    settings: { backoffStrategy: retryDelayMs },
  });
}
