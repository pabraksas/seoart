/**
 * Точка входа планировщика (сервис `scheduler`): тикер раз в 15 минут.
 *
 * По дизайну (docs/design/mvp-design.md, раздел 4) планировщик раз в 15 минут
 * смотрит, у каких проектов наступил слот (`projects.next_run_at <= now`), и для
 * каждого ставит в `seobot:article.generate` одну задачу: берёт ближайшую идею
 * (`status = 'planned'`, `not_before <= now` или пусто), создаёт статью с
 * уникальным в проекте slug'ом, списывает 1 кредит и сдвигает `next_run_at`.
 *
 * Что не так с идеями и кредитами — не ошибка, а штатный пропуск: проект без
 * идей и проект без кредитов просто получает следующий слот и informative log
 * (кредиты кончаются чаще, чем всё остальное, и молчание здесь читается как
 * поломка).
 *
 * Идеи у проекта, впрочем, тоже могут не кончаться, а ещё не начаться. Тогда
 * тик сначала наполняет очередь сам — онбордингом (`ideation-job.ts`: обход
 * сайта и генератор идей, без списания кредита) — и только если после него
 * идеи так и нет, это `no_ideas`. Проект с сорванным онбордингом помечается
 * `status = 'error'`, но соседние проекты тика продолжают.
 *
 * Структура та же, что была: что делать на тике — `runScheduledGeneration`,
 * как часто — `schedulerTickMs()`, цикл с чистой остановкой — `startScheduler()`.
 *
 * Интервал читается из `SCHEDULER_TICK_MS` (по умолчанию 15 минут) и берётся
 * напрямую из `process.env`: в строгой схеме окружения (`getEnv()`) переменной
 * нет, а пакеты править нельзя.
 */

import { AppError } from '@seobot/shared';
import type { EnvSource } from '@seobot/shared';
import type { Queue } from 'bullmq';
import {
  createArticleGenerateQueue,
  enqueueArticleGenerate,
  type ArticleGenerateJobData,
  type ArticleGenerateJobResult,
} from './queues';
import { describeError } from './errors';
import { plannedFromSeed, runIdeationForProject, type IdeationJobPorts } from './ideation-job';
import { nextRunAt } from './schedule';
import { slugifyTitle, uniqueSlug } from './slug';
import { createRuntime } from './ports';
import type {
  DueProject,
  PlannedHeadline,
  PlannedIdea,
  SchedulerRepository,
} from './repository';

/** Интервал тика по умолчанию: 15 минут. */
export const DEFAULT_SCHEDULER_TICK_MS = 900_000;

/**
 * Нижний предел интервала: меньше 100 мс тикер начинает печатать логи быстрее,
 * чем их читает человек, и это почти всегда опечатка в переменной окружения.
 */
const MIN_SCHEDULER_TICK_MS = 100;

/** Сколько проектов успеть за один тик (порядок — по `next_run_at`). */
export const PROJECTS_PER_TICK = 20;

/**
 * На сколько отложить проект, которому не хватило кредита: час, а не неделя.
 * Покупка кредитов должна подхватиться быстро, а слот по расписанию — это
 * про регулярность публикаций, а не про «мы знаем, что у вас кончились деньги».
 */
export const NO_CREDITS_RETRY_MS = 3_600_000;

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

/** Зависимости одного тика. */
export interface SchedulerPorts {
  readonly repo: SchedulerRepository;
  readonly queue: Queue<ArticleGenerateJobData, ArticleGenerateJobResult>;
  readonly now?: () => Date;
  readonly log?: (message: string) => void;
  readonly errorLog?: (message: string) => void;
  /** Лимит проектов за тик (по умолчанию `PROJECTS_PER_TICK`). */
  readonly limit?: number;
  /** Пауза для проекта без кредитов (по умолчанию `NO_CREDITS_RETRY_MS`). */
  readonly noCreditsRetryMs?: number;
  /**
   * Онбординг идей: чем наполнить очередь проекта, у которого её нет. Без него
   * пустая очередь остаётся штатным пропуском `no_ideas` — так работают тесты
   * и прогоны без ключей модели.
   */
  readonly ideation?: IdeationJobPorts;
}

/** Чем закончился разбор одного проекта. */
export type ProjectTickOutcome =
  | 'scheduled'
  | 'no_ideas'
  | 'no_credits'
  | 'stale_slot'
  | 'duplicate';

/**
 * От какой точки считать следующий слот.
 *
 * Обычно это наступивший `next_run_at`: иначе расписание каждый тик уезжает
 * на время своей же обработки. Но если планировщик стоял неделю, отсчёт от
 * старого слота дал бы серию немедленных повторов; поэтому берём более позднюю
 * из двух точек.
 */
export function slotOrigin(project: DueProject, at: Date): Date {
  if (project.nextRunAt === null || project.nextRunAt.getTime() <= at.getTime()) {
    return at;
  }
  return project.nextRunAt;
}

/** Следующий слот проекта по его расписанию. */
export function projectNextRunAt(project: DueProject, at: Date): Date {
  return nextRunAt({
    from: slotOrigin(project, at),
    postsPerWeek: project.postsPerWeek,
    preferredWeekday: project.preferredWeekday,
    preferredHour: project.preferredHour,
    timezone: project.timezone,
  });
}

/** Что тик создаёт как статью: headline клиента (приоритет) или идею. */
type TickTopic =
  | ({ readonly kind: 'headline' } & PlannedHeadline)
  | ({ readonly kind: 'idea' } & PlannedIdea);

/**
 * Тема тика: сначала planned-headline проекта (заголовок, назначенный
 * клиентом), затем очередь идей, и если она пуста — онбординг.
 *
 * Headline приоритетен, даже если идей в очереди уже много: это именно тот
 * заголовок, который клиент попросил опубликовать, и статья создаётся с ним
 * как `custom_headline`. Headline со `scheduled_for` в будущем тик не берёт —
 * его время ещё не наступило (проверка живёт в `repo.nextPlannedHeadline`).
 *
 * Онбординг вправе ничего не дать (генерация не удалось или проект уже наполнен
 * другим тиком): тогда `null`, и `tickProject` оформляет штатный пропуск.
 * Логи онбординга идут в те же потоки, что и логи тика.
 */
async function pickTopicForTick(
  project: DueProject,
  ports: SchedulerPorts,
  at: Date,
): Promise<TickTopic | null> {
  const headline = await ports.repo.nextPlannedHeadline(project.id, at);
  if (headline !== null) {
    const log = ports.log ?? ((message: string): void => console.log(message));
    log(
      `scheduler: «${project.name}» — беру planned-headline «${headline.title}» ` +
        'вместо идеи очереди',
    );
    return { kind: 'headline', ...headline };
  }

  const idea = await ports.repo.nextPlannedIdea(project.id, at);
  if (idea !== null) {
    return { kind: 'idea', ...idea };
  }

  const ideation = ports.ideation;
  if (ideation === undefined) {
    return null;
  }

  const seeded = await runIdeationForProject(project, {
    ...ideation,
    now: (): Date => at,
    log: ports.log,
    errorLog: ports.errorLog,
  });
  if (seeded === null) {
    return null;
  }

  const log = ports.log ?? ((message: string): void => console.log(message));
  log(
    `scheduler: «${project.name}» — онбординг дал первую идею «${seeded.title}», ` +
      'беру её в работу тем же тиком',
  );
  return { kind: 'idea', ...plannedFromSeed(seeded) };
}

/**
 * Один проект: идея → slug → статья + кредит + задача → новый слот.
 *
 * Транзакцию со списанием делает `repo.scheduleArticle`; постановка задачи в
 * очередь происходит внутри неё, поэтому кредит без задачи не остаётся.
 */
export async function tickProject(
  project: DueProject,
  ports: SchedulerPorts,
): Promise<ProjectTickOutcome> {
  const at = ports.now?.() ?? new Date();
  const log = ports.log ?? ((message: string): void => console.log(message));

  const topic = await pickTopicForTick(project, ports, at);
  if (topic === null) {
    const next = projectNextRunAt(project, at);
    await ports.repo.shiftNextRun(project.id, next);
    log(
      `scheduler: проект «${project.name}» — нет ни одного planned-headline ` +
        `и ни одной идеи planned к ${at.toISOString()}, ` +
        `следующий слот ${next.toISOString()}`,
    );
    return 'no_ideas';
  }

  const base = slugifyTitle(topic.title);
  const taken = await ports.repo.takenSlugs(project.id, base);
  const slug = uniqueSlug(base, taken);
  const next = projectNextRunAt(project, at);
  const isHeadline = topic.kind === 'headline';
  const ideaId = topic.kind === 'idea' ? topic.id : null;
  const headlineId = topic.kind === 'headline' ? topic.id : undefined;
  /** Headline из новостной ленты (source='generated') → статья с is_news=true. */
  const isNews = isHeadline && topic.source === 'generated';

  const result = await ports.repo.scheduleArticle({
    projectId: project.id,
    accountId: project.accountId,
    ideaId,
    slug,
    title: topic.title,
    ...(isHeadline ? { customHeadline: topic.title, headlineId, ...(isNews ? { isNews: true as const } : {}) } : {}),
    nextRunAt: next,
    at,
    afterInsert: async (articleId: string): Promise<void> => {
      const enqueued = await enqueueArticleGenerate(ports.queue, {
        articleId,
        projectId: project.id,
      });
      const label = enqueued.outcome === 'queued' ? 'поставлена задача' : 'задача уже в очереди';
      const origin = isHeadline ? 'headline' : 'идея';
      log(
        `scheduler: «${project.name}» → ${label} ${enqueued.jobId} (статья ${articleId}, slug «${slug}», ` +
          `${origin} «${topic.title}»); следующий слот ${next.toISOString()}`,
      );
    },
  });

  if (result.ok) {
    return 'scheduled';
  }

  if (result.reason === 'insufficient_credits') {
    const retryAt = new Date(at.getTime() + (ports.noCreditsRetryMs ?? NO_CREDITS_RETRY_MS));
    await ports.repo.shiftNextRun(project.id, retryAt);
    log(
      `scheduler: проект «${project.name}» — кредиты кончились, статья не создана; ` +
        `вернёмся к ${retryAt.toISOString()}`,
    );
    return 'no_credits';
  }

  log(
    `scheduler: проект «${project.name}» — пропускаю (${result.reason}): ` +
      `слот уже обработан другим тиком или статья по идее уже есть`,
  );
  return result.reason === 'stale_slot' ? 'stale_slot' : 'duplicate';
}

/**
 * Один тик планировщика: все проекты с наступившим слотом.
 *
 * Ошибка одного проекта не отменяет остальные — иначе один кривой проект
 * останавливает весь автопилот. Возвращает число поставленных задач.
 */
export async function runScheduledGeneration(ports: SchedulerPorts): Promise<number> {
  const at = ports.now?.() ?? new Date();
  const log = ports.log ?? ((message: string): void => console.log(message));
  const errorLog =
    ports.errorLog ?? ((message: string): void => console.error(message));

  const projects = await ports.repo.dueProjects(at, ports.limit ?? PROJECTS_PER_TICK);
  if (projects.length === 0) {
    log(`scheduler tick ${at.toISOString()}: проектов с наступившим слотом нет`);
    return 0;
  }

  let scheduled = 0;
  for (const project of projects) {
    try {
      const outcome = await tickProject(project, ports);
      if (outcome === 'scheduled') {
        scheduled += 1;
      }
    } catch (error: unknown) {
      errorLog(`scheduler: проект ${project.id} развалился: ${describeError(error)}`);
    }
  }
  log(`scheduler tick ${at.toISOString()}: проектов ${projects.length}, задач поставлено ${scheduled}`);
  return scheduled;
}

/**
 * Функция для `startScheduler`: один тик, но без наложения.
 *
 * Тик ходит в базу и в Redis и вполне может оказаться дольше интервала; два
 * одновременных тика удвоили бы нагрузку, а `next_run_at` уже защищает от
 * двойных статей — но предупреждение в логе полезнее, чем молчаливая гонка.
 */
export function createTickHandler(ports: SchedulerPorts): (at: Date) => void {
  let running = false;
  const errorLog =
    ports.errorLog ?? ((message: string): void => console.error(message));

  return (at: Date): void => {
    if (running) {
      errorLog('scheduler: предыдущий тик ещё выполняется — этот пропускаю');
      return;
    }
    running = true;
    runScheduledGeneration({ ...ports, now: (): Date => at })
      .catch((error: unknown): void => {
        errorLog(`scheduler: тик завершился ошибкой: ${describeError(error)}`);
      })
      .finally(() => {
        running = false;
      });
  };
}

/**
 * Тик «только лог» — для запуска без базы и Redis (например, проверка, что
 * тикер вообще живёт). Продакционный процесс использует `createTickHandler`.
 */
export function tick(at: Date = new Date()): void {
  console.log(`scheduler tick ${at.toISOString()}`);
}

/**
 * Запускает цикл тиков: первый сразу, дальше — каждые `tickMs`.
 * Возвращает функцию остановки: снять таймер, чтобы процесс вышел чисто.
 */
export function startScheduler(
  tickMs: number,
  onTick: (at: Date) => void = (at: Date): void => tick(at),
): () => void {
  onTick(new Date());
  const timer = setInterval(() => onTick(new Date()), tickMs);
  return () => {
    clearInterval(timer);
  };
}

function main(): void {
  const tickMs = schedulerTickMs();
  const runtime = createRuntime();
  const queue = createArticleGenerateQueue();

  console.log(
    `scheduler: старт, интервал ${tickMs} мс, очередь seobot:article.generate (pid ${process.pid})`,
  );

  const stopTicker = startScheduler(
    tickMs,
    createTickHandler({ repo: runtime.repo, queue, ideation: runtime.ideationPorts }),
  );

  let stopping = false;
  const onStop = (signal: string): void => {
    if (stopping) {
      return;
    }
    stopping = true;
    console.log(`scheduler: получен ${signal}`);
    stopTicker();
    queue
      .close()
      .then(() => console.log('scheduler: остановлен'))
      .catch((error: unknown) => {
        console.error(`scheduler: ошибка при остановке: ${describeError(error)}`);
        process.exitCode = 1;
      });
  };

  process.on('SIGINT', onStop);
  process.on('SIGTERM', onStop);
}

// Модуль импортируют тесты (`import type` и чистые функции), поэтому запуск
// процесса остаётся только когда файл запустили как точку входа.
const entrypoint = process.argv[1] ?? '';
if (entrypoint.endsWith('scheduler.ts') || entrypoint.endsWith('scheduler.js')) {
  try {
    main();
  } catch (error: unknown) {
    console.error(`scheduler: не запустился: ${describeError(error)}`);
    process.exitCode = 1;
  }
}
