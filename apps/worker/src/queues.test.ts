import type { Job } from 'bullmq';
import { afterAll, describe, expect, it, vi } from 'vitest';

import {
  JOB_ATTEMPTS,
  PING_JOB_NAME,
  QUEUE_NAMES,
  processPing,
  type PingJobData,
  type PingJobResult,
} from './queues';

/**
 * Задача для обработчика: `processPing` читает только `job.data`, поэтому
 * живое соединение с Redis не нужно — Redis проверяется отдельным прогоном
 * `pnpm --filter @seobot/worker enqueue:ping`.
 */
function fakeJob(data: PingJobData): Job<PingJobData, PingJobResult> {
  return { data } as unknown as Job<PingJobData, PingJobResult>;
}

const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

afterAll(() => {
  log.mockRestore();
});

describe('очереди воркера', () => {
  it('имена очередей с префиксом проекта', () => {
    expect(QUEUE_NAMES.ping).toBe('seobot:ping');
    expect(PING_JOB_NAME).toBe('ping');
    expect(JOB_ATTEMPTS).toBeGreaterThan(1);
  });

  it('processPing возвращает сообщение обратно', async () => {
    const job = fakeJob({ message: 'hello', sentAt: new Date().toISOString() });

    await expect(processPing(job)).resolves.toEqual({ ok: true, echoed: 'hello' });
    expect(log.mock.calls.at(-1)?.[0]).toContain('ping: hello');
  });

  it('задержка считается только по корректному ISO-времени', async () => {
    await processPing(fakeJob({ message: 'now', sentAt: new Date().toISOString() }));
    expect(log.mock.calls.at(-1)?.[0]).toMatch(/latency \d+ms/);

    await processPing(fakeJob({ message: 'broken', sentAt: 'не дата' }));
    expect(log.mock.calls.at(-1)?.[0]).toContain('latency n/a');
  });
});
