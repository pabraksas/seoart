/**
 * Точка входа планировщика (сервис `scheduler`): тикер раз в 15 минут.
 *
 * По дизайну (docs/design/mvp-design.md, раздел 4) планировщик раз в 15 минут
 * ставит в очередь статьи, у которых наступил слот. Пока тик только виден в
 * логах — постановка задач появится в M5 вместе с очередью `seobot:article.generate`.
 *
 * Структура под это уже разложена: что делать на тике — `tick()`, как часто —
 * `schedulerTickMs()`, цикл с чистой остановкой — `startScheduler()`. В M5 в
 * `tick()` добавляется источник данных и `queue.add()`, цикл не меняется.
 *
 * Интервал читается из `SCHEDULER_TICK_MS` (по умолчанию 15 минут) и берётся
 * напрямую из `process.env`: в строгой схеме окружения (`getEnv()`) переменной
 * нет, а пакеты править нельзя; Redis-окружение планировщику пока не нужен.
 */

import { AppError } from '@seobot/shared';
import type { EnvSource } from '@seobot/shared';

/** Интервал тика по умолчанию: 15 минут. */
export const DEFAULT_SCHEDULER_TICK_MS = 900_000;

/**
 * Нижний предел интервала: меньше 100 мс тикер начинает печатать логи быстрее,
 * чем их читает человек, и это почти всегда опечатка в переменной окружения.
 */
const MIN_SCHEDULER_TICK_MS = 100;

/**
 * Интервал тика из `SCHEDULER_TICK_MS` в миллисекундах.
 *
 * Пустая строка означает «не задано» и даёт значение по умолчанию — как в
 * остальном окружении. Всё, что не целое число миллисекунд, — ошибка на старте,
 * а не таймер с NaN внутри.
 *
 * @throws AppError с текстом про испорченную переменную.
 */
export function schedulerTickMs(source: EnvSource = process.env): number {
  const raw = source.SCHEDULER_TICK_MS;
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_SCHEDULER_TICK_MS;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < MIN_SCHEDULER_TICK_MS) {
    throw new AppError(
      'validation_error',
      `SCHEDULER_TICK_MS: ожидалось целое число миллисекунд не меньше ${MIN_SCHEDULER_TICK_MS}, ` +
        `получено «${raw}»`,
      { details: { SCHEDULER_TICK_MS: raw } },
    );
  }
  return value;
}

/**
 * Один тик: пишем в лог. Здесь M5 будет выбирать статьи с наступившим слотом и
 * ставить их в `seobot:article.generate` (в очереди — только идентификаторы).
 */
export function tick(at: Date = new Date()): void {
  console.log(`scheduler tick ${at.toISOString()}`);
}

/**
 * Запускает цикл тиков: первый сразу, дальше — каждые `tickMs`.
 * Возвращает функцию остановки: снять таймер, чтобы процесс вышел чисто.
 */
export function startScheduler(tickMs: number, onTick: (at: Date) => void = tick): () => void {
  onTick(new Date());
  const timer = setInterval(() => onTick(new Date()), tickMs);
  return () => {
    clearInterval(timer);
  };
}

function main(): void {
  const tickMs = schedulerTickMs();
  console.log(`scheduler: старт, интервал ${tickMs} мс (pid ${process.pid})`);

  const stop = startScheduler(tickMs);
  let stopping = false;

  const onStop = (signal: string): void => {
    if (stopping) {
      return;
    }
    stopping = true;
    console.log(`scheduler: получен ${signal}`);
    stop();
    console.log('scheduler: остановлен');
  };

  process.on('SIGINT', onStop);
  process.on('SIGTERM', onStop);
}

try {
  main();
} catch (error: unknown) {
  console.error(`scheduler: не запустился: ${(error as Error).message}`);
  process.exitCode = 1;
}
