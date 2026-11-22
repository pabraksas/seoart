/**
 * Сборка воркера: база, репозиторий, провайдеры — в один объект.
 *
 * Нужен ровно в двух местах: `src/index.ts` (процесс воркера) и
 * `src/scheduler.ts` (процесс планировщика). Оба поднимают своё подключение
 * (`@seobot/db` держит пул на процесс), дальше работают с `repo` и не знают,
 * откуда взялись ключи и URL.
 */

import { runPipeline } from '@seobot/agents';
import { getDb, type Db } from '@seobot/db';
import { getEnv, type Env } from '@seobot/shared';
import { buildPipelineDeps, llmModelLabel } from './deps';
import type { ArticleGeneratePorts } from './generate';
import { createRepository, type GenerationRepository, type SchedulerRepository } from './repository';

/** Готовые к работе зависимости процесса. */
export interface WorkerRuntime {
  readonly env: Env;
  readonly db: Db;
  readonly repo: GenerationRepository & SchedulerRepository;
  readonly generatePorts: ArticleGeneratePorts;
}

/**
 * Собрать зависимости одного процесса: база, репозиторий, провайдеры.
 *
 * `env` и `db` — параметры, а не внутренние вызовы: прогон с подставным
 * подключением (например, в разовом скрипте проверки) не должен лезть в
 * `process.env` и в пул синглтона.
 */
export function createRuntime(env: Env = getEnv(), db: Db = getDb()): WorkerRuntime {
  const repo = createRepository(db);
  const generatePorts: ArticleGeneratePorts = {
    repo,
    buildDeps: (language: string) => buildPipelineDeps(language, env),
    modelLabel: (step) => llmModelLabel(step, env),
    runPipeline,
  };
  return { env, db, repo, generatePorts };
}
