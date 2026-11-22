/**
 * Тесты тика планировщика: что он берёт в работу и чего не делает.
 *
 * База и Redis подменены: репозиторий и очередь — заглушки, помнящие вызовы.
 * Так видно, что планировщик создаёт статью со сдвигом слота, а при отсутствии
 * идей или кредитов — только пишет в лог причину и уходит.
 */

import { describe, expect, it, vi } from 'vitest';
import type { Queue } from 'bullmq';
import type { IdeaCandidate, PipelineDeps, RawCandidate } from '@seobot/agents';

import {
  createTickHandler,
  NO_CREDITS_RETRY_MS,
  projectNextRunAt,
  runScheduledGeneration,
  slotOrigin,
  tickProject,
  type SchedulerPorts,
} from './scheduler';
import type { IdeationJobPorts } from './ideation-job';
import type { ArticleGenerateJobData, ArticleGenerateJobResult } from './queues';
import type {
  DueProject,
  IdeaInsert,
  IdeationRepository,
  KeywordInsert,
  PlannedIdea,
  ScheduleArticleInput,
  ScheduleResult,
  SchedulerRepository,
  SeededIdea,
} from './repository';

type ArticleQueue = Queue<ArticleGenerateJobData, ArticleGenerateJobResult>;

const NOW = new Date('2026-11-22T12:00:00.000Z'); // воскресенье

function dueProject(overrides: Partial<DueProject> = {}): DueProject {
  return {
    id: 'project-1',
    accountId: 'account-1',
    name: 'Кофейня рога',
    siteUrl: 'https://kovery.example/',
    language: 'ru',
    mode: 'review',
    postsPerWeek: 1,
    preferredWeekday: 1, // понедельник
    preferredHour: 9,
    timezone: 'UTC',
    // Просроченный плановый запуск: понедельник неделей раньше.
    nextRunAt: new Date('2026-11-16T09:00:00.000Z'),
    ...overrides,
  };
}

function plannedIdea(overrides: Partial<PlannedIdea> = {}): PlannedIdea {
  return {
    id: 'idea-1',
    title: 'Как выбрать кофемолку',
    angle: 'для дома',
    keywordId: 'keyword-1',
    keyword: 'кофемолка',
    priority: 0,
    notBefore: null,
    ...overrides,
  };
}

interface FakeRepoOptions {
  readonly projects?: DueProject[];
  /** `null` — идей нет; по умолчанию одна planned-идея. */
  readonly idea?: PlannedIdea | null;
  readonly scheduleResult?: ScheduleResult;
  readonly scheduleError?: Error;
  readonly takenSlugs?: string[];
}

/** Репозиторий планировщика-шпион: помнит `scheduleArticle` и `shiftNextRun`. */
function createFakeRepo(options: FakeRepoOptions = {}) {
  const projects = options.projects ?? [dueProject()];

  const dueProjects = vi.fn(async () => projects);
  const nextPlannedIdea = vi.fn(async () =>
    options.idea === undefined ? plannedIdea() : options.idea,
  );
  const takenSlugs = vi.fn(async () => options.takenSlugs ?? []);
  const shiftNextRun = vi.fn(async (_projectId: string, _nextRunAt: Date) => undefined);
  const scheduleArticle = vi.fn(async (input: ScheduleArticleInput): Promise<ScheduleResult> => {
    if (options.scheduleError !== undefined) {
      throw options.scheduleError;
    }
    const result: ScheduleResult =
      options.scheduleResult ?? { ok: true, articleId: `article-of-${input.ideaId}` };
    if (!result.ok) {
      // Как настоящая транзакция: отказ (нет кредита, слот перехвачен) — и
      // постановка задачи не происходит вовсе.
      return result;
    }
    await input.afterInsert(result.articleId);
    return result;
  });

  const repo = {
    dueProjects,
    nextPlannedIdea,
    takenSlugs,
    shiftNextRun,
    scheduleArticle,
  } as unknown as SchedulerRepository;

  return { repo, dueProjects, nextPlannedIdea, shiftNextRun, scheduleArticle };
}

/** Очередь-заглушка: помнит, что в неё клали, и «помнит» состояние задачи. */
function createFakeQueue(state = 'unknown') {
  const add = vi.fn(
    async (_name: string, _data: ArticleGenerateJobData, opts: { jobId?: string }) => ({
      id: opts?.jobId ?? 'auto-id',
    }),
  );
  const remove = vi.fn(async () => undefined);
  const getJobState = vi.fn(async () => state);
  const getJob = vi.fn(async () => ({ remove }) as unknown);
  const queue = { add, getJobState, getJob } as unknown as ArticleQueue;
  return { queue, add, remove, getJobState };
}

function createPorts(repo: SchedulerRepository, queue: ArticleQueue, at = NOW) {
  const logs: string[] = [];
  const ports: SchedulerPorts = {
    repo,
    queue,
    now: () => at,
    log: (message: string) => logs.push(message),
    errorLog: (message: string) => logs.push(message),
  };
  return { ports, logs };
}

function firstCall<T>(mock: ReturnType<typeof vi.fn>): T | undefined {
  return mock.mock.calls[0]?.[0] as T | undefined;
}

/** Что онбординг-шпион найдёт в очереди и чем ответит на пустоту. */
interface FakeIdeationOptions {
  /** Число `planned`-идей на момент проверки (0 → онбординг запускается). */
  readonly plannedCount?: number;
  /** Что вернёт запись пачки: по умолчанию одна новая идея. */
  readonly seeded?: SeededIdea[];
  /** Ошибка обхода сайта: имитация недоступного сайта или мёртвой модели. */
  readonly crawlError?: Error;
}

/** Новая идея по умолчанию — её планировщик и возьмёт в работу. */
function seededIdea(overrides: Partial<SeededIdea> = {}): SeededIdea {
  return {
    id: 'idea-new',
    title: 'Как ухаживать за кожаным диваном',
    angle: 'средства и периодичность',
    keywordId: 'keyword-new',
    keyword: 'уход за кожаным диваном',
    priority: 7,
    status: 'planned',
    notBefore: null,
    ...overrides,
  };
}

/**
 * Онбординг-шпион: репозиторий, обход и генератор идей на заглушках — ни базы,
 * ни сети, ни ключей модели. Помнит вызовы, чтобы тест видел, запускался
 * онбординг или нет.
 */
function createFakeIdeation(options: FakeIdeationOptions = {}) {
  const markProjectError = vi.fn(async () => undefined);
  const runCrawl = vi.fn(async (input: { readonly siteUrl: string }) => {
    if (options.crawlError !== undefined) {
      throw options.crawlError;
    }
    return {
      artifact: {
        pages: [{ url: input.siteUrl, path: '/', title: 'Главная', isKey: true }],
        brandSummary: 'Магазин мебели из кожи',
        sitemapUsed: false,
      },
      usage: [],
    };
  });
  const collectCandidates = vi.fn(async (): Promise<RawCandidate[]> =>
    Array.from({ length: 25 }, (_unused, index) => ({
      phrase: `кандидат ${index + 1}`,
      normalized: `кандидат ${index + 1}`,
      occurrences: 1,
      inKeyPage: false,
      sources: new Set<IdeaCandidate['source']>(['sitemap']),
    })),
  );
  const generateIdeas = vi.fn(async () => [
    {
      title: 'Как ухаживать за кожаным диваном',
      angle: 'средства и периодичность',
      keyword: 'уход за кожаным диваном',
      intent: 'informational' as const,
      priority: 7,
      source: 'sitemap' as const,
    },
  ]);
  const insertIdeationBatch = vi.fn(
    async (_input: {
      projectId: string;
      keywords: readonly KeywordInsert[];
      ideas: readonly IdeaInsert[];
    }) => options.seeded ?? [seededIdea()],
  );
  const plannedIdeasCount = vi.fn(async () => options.plannedCount ?? 0);

  const repo = {
    plannedIdeasCount,
    existingIdeaTitles: vi.fn(async () => []),
    existingKeywordPhrases: vi.fn(async () => []),
    insertIdeationBatch,
    markProjectError,
  } as unknown as IdeationRepository;

  const ports: IdeationJobPorts = {
    repo,
    buildDeps: () => ({ llm: {}, serp: {}, suggest: {} }) as unknown as PipelineDeps,
    runCrawl,
    collectCandidates,
    generateIdeas,
  };

  return {
    ports,
    plannedIdeasCount,
    insertIdeationBatch,
    markProjectError,
    runCrawl,
    collectCandidates,
    generateIdeas,
  };
}

describe('тикер: проекты с наступившим слотом', () => {
  it('ни одного проекта — ноль задач и понятная строка в логе', async () => {
    const { repo } = createFakeRepo({ projects: [] });
    const { queue } = createFakeQueue();
    const { ports, logs } = createPorts(repo, queue);

    await expect(runScheduledGeneration(ports)).resolves.toBe(0);
    expect(logs.join('\n')).toContain('проектов с наступившим слотом нет');
  });

  it('идея есть: статья создана, задача в очереди, слот сдвинут на понедельник', async () => {
    const { repo, scheduleArticle } = createFakeRepo();
    const { queue, add } = createFakeQueue();
    const { ports } = createPorts(repo, queue);

    await expect(runScheduledGeneration(ports)).resolves.toBe(1);

    expect(firstCall<ScheduleArticleInput>(scheduleArticle)).toMatchObject({
      projectId: 'project-1',
      accountId: 'account-1',
      ideaId: 'idea-1',
      slug: 'kak-vybrat-kofemolku',
      title: 'Как выбрать кофемолку',
    });
    // Отсчёт от NOW (слот просрочен): ближайший понедельник 9:00 — завтра.
    expect(firstCall<ScheduleArticleInput>(scheduleArticle)?.nextRunAt.toISOString()).toBe(
      '2026-11-23T09:00:00.000Z',
    );
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('занятый slug получает счётчик, а не конфликт UNIQUE', async () => {
    const { repo, scheduleArticle } = createFakeRepo({
      takenSlugs: ['kak-vybrat-kofemolku'],
    });
    const { queue } = createFakeQueue();
    const { ports } = createPorts(repo, queue);

    await runScheduledGeneration(ports);

    expect(firstCall<ScheduleArticleInput>(scheduleArticle)?.slug).toBe('kak-vybrat-kofemolku-2');
  });

  it('задача ставится с детерминированным jobId из articleId', async () => {
    const { repo } = createFakeRepo();
    const { queue, add } = createFakeQueue();
    const { ports } = createPorts(repo, queue);

    await runScheduledGeneration(ports);

    const call = add.mock.calls[0];
    expect(call?.[0]).toBe('generate');
    expect(call?.[1]).toMatchObject({
      articleId: 'article-of-idea-1',
      projectId: 'project-1',
    });
    expect(call?.[2]).toMatchObject({ jobId: 'generate-article-of-idea-1' });
  });
});

describe('тикер: штатные пропуски', () => {
  it('нет идей — слот сдвигаем, задачу не ставим, в логе причина', async () => {
    const { repo, scheduleArticle, shiftNextRun } = createFakeRepo({ idea: null });
    const { queue, add } = createFakeQueue();
    const { ports, logs } = createPorts(repo, queue);

    await expect(runScheduledGeneration(ports)).resolves.toBe(0);
    expect(scheduleArticle).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
    expect(shiftNextRun).toHaveBeenCalledTimes(1);
    expect(logs.join('\n')).toContain('нет ни одной идеи planned');
  });

  it('не хватило кредита — статьи нет, слот сдвинут на час, в логе причина', async () => {
    const { repo, shiftNextRun } = createFakeRepo({
      scheduleResult: { ok: false, reason: 'insufficient_credits' },
    });
    const { queue, add } = createFakeQueue();
    const { ports, logs } = createPorts(repo, queue);

    await expect(runScheduledGeneration(ports)).resolves.toBe(0);
    expect(add).not.toHaveBeenCalled();

    // shiftNextRun(projectId, nextRunAt): интересующий нас аргумент — второй.
    const shifted = shiftNextRun.mock.calls[0]?.[1];
    expect(shifted instanceof Date).toBe(true);
    expect((shifted as Date).getTime() - NOW.getTime()).toBe(NO_CREDITS_RETRY_MS);
    expect(logs.join('\n')).toContain('кредиты кончились');
  });

  it('слот уже перехвачен другим тиком — пропуск без паники', async () => {
    const { repo, shiftNextRun } = createFakeRepo({
      scheduleResult: { ok: false, reason: 'stale_slot' },
    });
    const { queue, add } = createFakeQueue();
    const { ports, logs } = createPorts(repo, queue);

    await expect(runScheduledGeneration(ports)).resolves.toBe(0);
    expect(add).not.toHaveBeenCalled();
    expect(shiftNextRun).not.toHaveBeenCalled();
    expect(logs.join('\n')).toContain('stale_slot');
  });
});

describe('тикер: онбординг идей', () => {
  it('своих идей нет, онбординг дал — статья создана этим же тиком', async () => {
    const { repo, scheduleArticle } = createFakeRepo({ idea: null });
    const { queue, add } = createFakeQueue();
    const ideation = createFakeIdeation();
    const { ports, logs } = createPorts(repo, queue);

    await expect(runScheduledGeneration({ ...ports, ideation: ideation.ports })).resolves.toBe(1);

    expect(ideation.runCrawl).toHaveBeenCalledTimes(1);
    expect(ideation.generateIdeas).toHaveBeenCalledTimes(1);
    expect(ideation.insertIdeationBatch).toHaveBeenCalledTimes(1);

    const input = firstCall<ScheduleArticleInput>(scheduleArticle);
    expect(input).toMatchObject({
      projectId: 'project-1',
      ideaId: 'idea-new',
      title: 'Как ухаживать за кожаным диваном',
    });
    // Slug — из заголовка новой идеи, а не заглушка.
    expect(input?.slug).toMatch(/^kak-/);
    // Одна задача и, соответственно, один кредит: за сам онбординг не платим.
    expect(add).toHaveBeenCalledTimes(1);
    expect(logs.join('\n')).toContain('запускаю онбординг');
    expect(logs.join('\n')).toContain('беру её в работу тем же тиком');
  });

  it('идея есть — обход и генерация не вызываются вовсе', async () => {
    const { repo } = createFakeRepo();
    const { queue } = createFakeQueue();
    const ideation = createFakeIdeation();
    const { ports } = createPorts(repo, queue);

    await expect(runScheduledGeneration({ ...ports, ideation: ideation.ports })).resolves.toBe(1);

    expect(ideation.plannedIdeasCount).not.toHaveBeenCalled();
    expect(ideation.runCrawl).not.toHaveBeenCalled();
    expect(ideation.generateIdeas).not.toHaveBeenCalled();
  });

  it('идеи planned уже есть (просто не наступили) — генерация идей не повторяется', async () => {
    const { repo, shiftNextRun } = createFakeRepo({ idea: null });
    const { queue, add } = createFakeQueue();
    const ideation = createFakeIdeation({ plannedCount: 12 });
    const { ports, logs } = createPorts(repo, queue);

    await expect(runScheduledGeneration({ ...ports, ideation: ideation.ports })).resolves.toBe(0);

    expect(ideation.plannedIdeasCount).toHaveBeenCalledTimes(1);
    expect(ideation.runCrawl).not.toHaveBeenCalled();
    expect(ideation.insertIdeationBatch).not.toHaveBeenCalled();
    expect(ideation.markProjectError).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
    expect(shiftNextRun).toHaveBeenCalledTimes(1);
    expect(logs.join('\n')).toContain('идей planned 12, генерация не нужна');
  });

  it('онбординг не дал идей — штатный no_ideas, проект не помечается ошибкой', async () => {
    const { repo, shiftNextRun } = createFakeRepo({ idea: null });
    const { queue, add } = createFakeQueue();
    const ideation = createFakeIdeation({ seeded: [] });
    const { ports, logs } = createPorts(repo, queue);

    await expect(tickProject(dueProject(), { ...ports, ideation: ideation.ports })).resolves.toBe('no_ideas');

    expect(ideation.insertIdeationBatch).toHaveBeenCalledTimes(1);
    expect(ideation.markProjectError).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
    expect(shiftNextRun).toHaveBeenCalledTimes(1);
    expect(logs.join('\n')).toContain('нет ни одной идеи planned');
  });

  it('сбой онбординга одного проекта не мешает второму', async () => {
    const projects = [
      dueProject({ id: 'project-bad', siteUrl: 'https://bad.example/' }),
      dueProject({ id: 'project-good', siteUrl: 'https://good.example/' }),
    ];
    const scheduleArticle = vi.fn(async (input: ScheduleArticleInput) => {
      await input.afterInsert(`article-of-${input.ideaId}`);
      return { ok: true as const, articleId: `article-of-${input.ideaId}` };
    });
    const repo = {
      dueProjects: vi.fn(async () => projects),
      nextPlannedIdea: vi.fn(async () => null),
      takenSlugs: vi.fn(async () => []),
      shiftNextRun: vi.fn(async () => undefined),
      scheduleArticle,
    } as unknown as SchedulerRepository;

    const { queue, add } = createFakeQueue();
    const ideation = createFakeIdeation({ crawlError: new Error('сайт недоступен') });
    // Падает только обход «плохого» сайта; хорошему онбординг отвечает идеей.
    ideation.runCrawl.mockImplementation(async (input: { readonly siteUrl: string }) => {
      if (input.siteUrl.includes('bad')) {
        throw new Error('сайт недоступен');
      }
      return {
        artifact: {
          pages: [{ url: input.siteUrl, path: '/', title: 'Главная', isKey: true }],
          brandSummary: 'Магазин мебели из кожи',
          sitemapUsed: false,
        },
        usage: [],
      };
    });
    const { ports, logs } = createPorts(repo, queue);

    await expect(runScheduledGeneration({ ...ports, ideation: ideation.ports })).resolves.toBe(1);

    expect(ideation.markProjectError).toHaveBeenCalledTimes(1);
    expect(ideation.markProjectError).toHaveBeenCalledWith('project-bad');
    expect(add).toHaveBeenCalledTimes(1);
    expect(logs.join('\n')).toContain('сайт недоступен');
  });
});

describe('тикер: устойчивость', () => {
  it('ошибка одного проекта не мешает второму', async () => {
    const projects = [dueProject({ id: 'project-bad' }), dueProject({ id: 'project-good' })];
    let attempts = 0;
    const scheduleArticle = vi.fn(async (input: ScheduleArticleInput) => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error('redis лёг');
      }
      await input.afterInsert('article-2');
      return { ok: true as const, articleId: 'article-2' };
    });
    const repo = {
      dueProjects: vi.fn(async () => projects),
      nextPlannedIdea: vi.fn(async () => plannedIdea()),
      takenSlugs: vi.fn(async () => []),
      shiftNextRun: vi.fn(async () => undefined),
      scheduleArticle,
    } as unknown as SchedulerRepository;

    const { queue, add } = createFakeQueue();
    const { ports, logs } = createPorts(repo, queue);

    await expect(runScheduledGeneration(ports)).resolves.toBe(1);
    expect(add).toHaveBeenCalledTimes(1);
    expect(logs.join('\n')).toContain('redis лёг');
  });

  it('tickProject возвращает исход, а не бросает на штатных отказах', async () => {
    const { repo } = createFakeRepo({ idea: null });
    const { queue } = createFakeQueue();
    const { ports } = createPorts(repo, queue);

    await expect(tickProject(dueProject(), ports)).resolves.toBe('no_ideas');
  });

  it('тики не накладываются: пока первый идёт, второй пропускается', async () => {
    let release = (): void => undefined;
    const block = new Promise<void>((resolve) => {
      release = resolve;
    });
    const dueProjects = vi.fn(async () => {
      await block;
      return [];
    });
    const repo = {
      dueProjects,
      nextPlannedIdea: vi.fn(async () => null),
      takenSlugs: vi.fn(async () => []),
      shiftNextRun: vi.fn(async () => undefined),
      scheduleArticle: vi.fn(async () => ({ ok: true as const, articleId: 'x' })),
    } as unknown as SchedulerRepository;

    const { queue } = createFakeQueue();
    const { ports, logs } = createPorts(repo, queue);
    const handler = createTickHandler(ports);

    handler(new Date());
    handler(new Date());

    expect(dueProjects).toHaveBeenCalledTimes(1);
    expect(logs.join('\n')).toContain('предыдущий тик ещё выполняется');

    release();
    await Promise.resolve();
    expect(dueProjects).toHaveBeenCalledTimes(1);
  });
});

describe('расчёт следующего слота в планировщике', () => {
  it('просроченный слот: отсчёт от NOW, а не от недельной давности даты', () => {
    const project = dueProject({ nextRunAt: new Date('2026-11-15T09:00:00.000Z') });
    expect(slotOrigin(project, NOW)).toEqual(NOW);
    expect(projectNextRunAt(project, NOW).toISOString()).toBe('2026-11-23T09:00:00.000Z');
  });

  it('будущий next_run_at не подтягивается к NOW: считаем от него', () => {
    const future = new Date('2026-12-01T09:00:00.000Z');
    expect(slotOrigin(dueProject({ nextRunAt: future }), NOW)).toEqual(future);
    expect(projectNextRunAt(dueProject({ nextRunAt: future }), NOW).getTime()).toBeGreaterThan(
      future.getTime(),
    );
  });
});
