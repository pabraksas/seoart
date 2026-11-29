/**
 * Тесты «сердцебиения» планировщика: строка `scheduler_state` после тика.
 *
 * Здесь проверяется только запись состояния — что именно в неё попадает и при
 * каких исходах тика. Разбор проектов (статьи, кредиты, идеи) покрыт в
 * `scheduler.test.ts`; тут репозиторий сведён к заглушке, которая либо не находит
 * проектов, либо падает.
 *
 * Смысл тестов в одном: страница проекта показывает клиенту обратный отсчёт до
 * ближайшего тика, поэтому состояние должно писаться и на пустом тике, и на
 * пропущенном из-за наложения, и на развалившемся — иначе интерфейс врёт про
 * «через 5 минут», гляя на вчерашнюю запись.
 */

import { describe, expect, it } from 'vitest';
import type { Queue } from 'bullmq';

import {
  createTickHandler,
  createTickStateWriter,
  DEFAULT_SCHEDULER_TICK_MS,
  schedulerTickState,
  type SchedulerPorts,
  type SchedulerTickState,
} from './scheduler';
import type { ArticleGenerateJobData, ArticleGenerateJobResult } from './queues';
import type { SchedulerRepository } from './repository';

type ArticleQueue = Queue<ArticleGenerateJobData, ArticleGenerateJobResult>;

const NOW = new Date('2026-11-22T12:00:00.000Z');

/** Очередь микрозадач: таймер на 0 мс отрабатывает после всех `.then`. */
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Запись состояния по индексу: без `undefined` в ассертах и без `!`. */
function stateAt(writes: SchedulerTickState[], index: number): SchedulerTickState {
  const state = writes[index];
  if (state === undefined) {
    throw new Error(`записи состояния #${index} нет: планировщик не сохранил тик`);
  }

  return state;
}

/**
 * Заглушка репозитория: проектов нет ни с наступившим слотом, ни без слота,
 * поэтому тик проходит по короткой ветке «пусто» и до статтей не доходит.
 * Остальные методы не вызываются — они нужны только чтобы тип сошёлся.
 */
function emptyRepo(overrides: Partial<SchedulerRepository> = {}): SchedulerRepository {
  const stub = {
    dueProjects: async (): Promise<never[]> => [],
    unslottedProjects: async (): Promise<never[]> => [],
  };
  return { ...stub, ...overrides } as unknown as SchedulerRepository;
}

/** Собирает порты с записывателем состояния и логом в массивы. */
function portsWith(
  stateWrites: SchedulerTickState[],
  options: {
    readonly repo?: SchedulerRepository;
    readonly recorderThrows?: boolean;
  } = {},
): { ports: SchedulerPorts; logs: string[]; errors: string[] } {
  const logs: string[] = [];
  const errors: string[] = [];
  const ports: SchedulerPorts = {
    repo: options.repo ?? emptyRepo(),
    queue: {} as ArticleQueue,
    log: (message: string): void => {
      logs.push(message);
    },
    errorLog: (message: string): void => {
      errors.push(message);
    },
    recordTickState: async (state: SchedulerTickState): Promise<void> => {
      stateWrites.push(state);
      if (options.recorderThrows === true) {
        throw new Error('база недоступна');
      }
    },
  };
  return { ports, logs, errors };
}

describe('schedulerTickState', () => {
  it('last = момент тика, next = момент + интервал, интервал сохранён', () => {
    const state = schedulerTickState(NOW, 900_000);
    expect(state.lastTickAt).toEqual(NOW);
    expect(state.nextTickAt.toISOString()).toBe('2026-11-22T12:15:00.000Z');
    expect(state.intervalMs).toBe(900_000);
  });

  it('короткий dev-интервал тоже даёт честный следующий тик', () => {
    const state = schedulerTickState(NOW, 60_000);
    expect(state.nextTickAt.toISOString()).toBe('2026-11-22T12:01:00.000Z');
  });

  it('нулевой интервал не уходит в прошлое: next совпадает с last', () => {
    const state = schedulerTickState(NOW, 0);
    expect(state.nextTickAt).toEqual(state.lastTickAt);
  });
});

describe('запись состояния на тике', () => {
  it('обычный тик пишет состояние с переданным интервалом', async () => {
    const writes: SchedulerTickState[] = [];
    const { ports } = portsWith(writes);

    createTickHandler(ports, 60_000)(NOW);
    await flush();

    const state = stateAt(writes, 0);
    expect(writes).toHaveLength(1);
    expect(state.lastTickAt).toEqual(NOW);
    expect(state.nextTickAt.toISOString()).toBe('2026-11-22T12:01:00.000Z');
    expect(state.intervalMs).toBe(60_000);
  });

  it('без явного интервала пишется интервал по умолчанию', async () => {
    const writes: SchedulerTickState[] = [];
    const { ports } = portsWith(writes);

    createTickHandler(ports)(NOW);
    await flush();

    expect(stateAt(writes, 0).intervalMs).toBe(DEFAULT_SCHEDULER_TICK_MS);
    expect(stateAt(writes, 0).nextTickAt.getTime() - NOW.getTime()).toBe(
      DEFAULT_SCHEDULER_TICK_MS,
    );
  });

  it('пропущенный из-за наложения тик тоже пишет состояние', async () => {
    let releaseFirstTick: () => void = (): void => undefined;
    const blocked = new Promise<void>((resolve) => {
      releaseFirstTick = resolve;
    });
    const dueProjects = async (): Promise<never[]> => {
      await blocked;
      return [];
    };

    const writes: SchedulerTickState[] = [];
    const { ports, errors } = portsWith(writes, { repo: emptyRepo({ dueProjects }) });
    const handler = createTickHandler(ports, 900_000);

    handler(NOW);
    // Очередь микрозадач: первый тик должен успеть уйти в `dueProjects` и занять
    // флаг `running` — только тогда второй вызов считается пропущенным.
    await flush();
    handler(new Date(NOW.getTime() + 900_000));

    expect(writes).toHaveLength(2);
    expect(stateAt(writes, 1).lastTickAt.toISOString()).toBe('2026-11-22T12:15:00.000Z');
    expect(errors.join('\n')).toContain('предыдущий тик ещё выполняется');

    releaseFirstTick();
    await flush();
    expect(writes).toHaveLength(2);
  });

  it('тик, развалившийся с ошибкой, оставляет состояние', async () => {
    const dueProjects = async (): Promise<never[]> => {
      throw new Error('нет соединения с базой');
    };

    const writes: SchedulerTickState[] = [];
    const { ports, errors } = portsWith(writes, { repo: emptyRepo({ dueProjects }) });

    createTickHandler(ports, 120_000)(NOW);
    await flush();

    expect(writes).toHaveLength(1);
    expect(errors.join('\n')).toContain('тик завершился ошибкой');
  });

  it('ошибка записи не ломает тик, а уходит в errorLog', async () => {
    const dueProjects = async (): Promise<never[]> => [];
    const writes: SchedulerTickState[] = [];
    const { ports, errors, logs } = portsWith(writes, {
      repo: emptyRepo({ dueProjects }),
      recorderThrows: true,
    });

    createTickHandler(ports, 60_000)(NOW);
    await flush();

    expect(errors.join('\n')).toContain('не записал состояние тика');
    expect(errors.join('\n')).toContain('база недоступна');
    // Тик при этом состоялся: пустой список проектов попал в обычный лог.
    expect(logs.join('\n')).toContain('проектов с наступившим слотом нет');
  });

  it('без записывателя тик работает как раньше и не падает', async () => {
    const logs: string[] = [];
    const ports: SchedulerPorts = {
      repo: emptyRepo(),
      queue: {} as ArticleQueue,
      log: (message: string): void => {
      logs.push(message);
    },
    };

    createTickHandler(ports, 60_000)(NOW);
    await flush();

    expect(logs.join('\n')).toContain('проектов с наступившим слотом нет');
  });
});

describe('createTickStateWriter', () => {
  interface CapturedQuery {
    readonly text: string;
    readonly values: unknown[];
  }

  /** Подставной `db.$client`: помнит SQL и значения, ничего не выполняет. */
  function fakeClient(captured: CapturedQuery[]): unknown {
    const run = (strings: TemplateStringsArray, ...values: unknown[]): Promise<unknown[]> => {
      captured.push({ text: strings.join('?'), values });
      return Promise.resolve([]);
    };
    return run;
  }

  it('пишет одну строку main через upsert: даты — ISO с явным кастом', async () => {
    const captured: CapturedQuery[] = [];
    const write = createTickStateWriter(fakeClient(captured) as never);

    await write(schedulerTickState(NOW, 900_000));

    expect(captured).toHaveLength(1);
    const { text, values } = captured[0] as CapturedQuery;
    expect(text).toContain('INSERT INTO scheduler_state');
    expect(text).toContain('ON CONFLICT (id) DO UPDATE SET');
    expect(text).toContain("VALUES (");
    expect(text).toContain("'main'");
    expect(text).toContain('::timestamptz');
    expect(text).toContain('updated_at = NOW()');
    expect(values).toEqual(['2026-11-22T12:00:00.000Z', '2026-11-22T12:15:00.000Z', 900_000]);
  });
});
