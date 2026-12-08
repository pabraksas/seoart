/**
 * Чистые подписи и форматирование для страницы проекта.
 *
 * Без БД и словаря: функция получает «сырое» значение из строки БД и ключ
 * словаря, а текст подставляет страница. numeric из Postgres приходит строкой
 * («0.012345»): парсим и форматируем в долларах.
 */

/** Статусы проекта, как в схеме (project_status). */
export type ProjectStatusKey = 'new' | 'crawling' | 'ready' | 'error';

/** Статусы статьи, как в схеме (article_status). */
export type ArticleStatusKey =
  | 'planned'
  | 'generating'
  | 'review'
  | 'ready'
  | 'published'
  | 'failed';

/** Статус идеи, как в схеме (idea_status). */
export type IdeaStatusKey = 'planned' | 'used' | 'skipped';

/** Режим проекта, как в схеме (project_mode). */
export type ProjectModeKey = 'review' | 'autopilot';

/**
 * Статус статьи — ключ словаря `articleStatuses[статус]`; незнакомый статус
 * (схема могла вырасти) отдаём как есть, чтобы страница не падала на ключ.
 */
export function articleStatusKey(status: string): ArticleStatusKey {
  const known: readonly ArticleStatusKey[] = [
    'planned',
    'generating',
    'review',
    'ready',
    'published',
    'failed',
  ];
  return (known as readonly string[]).includes(status)
    ? (status as ArticleStatusKey)
    : 'planned';
}

/** Статус идеи — аналогично: незнакомый статус не ломает страницу. */
export function ideaStatusKey(status: string): IdeaStatusKey {
  const known: readonly IdeaStatusKey[] = ['planned', 'used', 'skipped'];
  return (known as readonly string[]).includes(status)
    ? (status as IdeaStatusKey)
    : 'planned';
}

/**
 * Стоимость в долларах из строки numeric.
 *
 * Входы: строка из Postgres («0.012345»), null (нет вызовов LLM) или
 * нечисловая строка — последние два случая читаются как ноль.
 * Округление до 6 знаков хранится в схеме; показываем столько знаков после
 * запятой, сколько нужно, но не больше 6, и без хвостовых нулей.
 */
export function formatUsd(value: string | number | null | undefined): string {
  const parsed = typeof value === 'number' ? value : parseFloat(String(value ?? ''));
  if (!Number.isFinite(parsed) || parsed < 0) {
    return '$0';
  }
  // 6 знаков — scale схемы llm_calls.cost_usd; хвостовые нули не нужны.
  const trimmed = parsed.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
  return `$${trimmed}`;
}

/**
 * Дата публикации статьи для подписи: null — «—», иначе ISO без таймзоны.
 * Формат — «2026-11-22», читаем строку как ISO, чтобы не зависеть от локали.
 */
export function formatDate(iso: string | null | undefined): string {
  if (iso === null || iso === undefined || iso === '') {
    return '—';
  }
  // Провинимся через Date, чтобы отформатировать «2026-11-22T00:00:00Z»
  // в «2026-11-22»; битая строка вернёт «—», страница не падает.
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  return parsed.toISOString().slice(0, 10);
}

/**
 * Может ли модератор нажать «Approve» на статью в этом статусе.
 *
 * Только review: в ready/published одобрение уже случилось, в planned/generating
 * нечего одобрять, в failed — нужен перезапуск, а не подпись.
 */
export function isApprovable(status: string): boolean {
  return status === 'review';
}

/** Подпись времени (дата + время) для next_run_at: null — «—». */
export function formatDateTime(iso: string | null | undefined): string {
  if (iso === null || iso === undefined || iso === '') {
    return '—';
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  return parsed.toISOString().slice(0, 16).replace('T', ' ');
}

/**
 * Баннер над страницей проекта: какой текст показать после POST-формы.
 *
 * Кнопки проекта («Сгенерировать сейчас», «Одобрить») — обычные HTML-формы,
 * поэтому ответ — редирект 303 со флагами в URL: `?started=1`, `?approved=1`,
 * `?error=<код>`. JSON в ответ на такую форму браузер показал бы голым текстом
 * вместо страницы, так что флаги — единственный канал результата.
 *
 * Приоритет — ошибке: если и флаг успеха, и ошибка, человеку важнее узнать, что
 * не сработало. Незнакомый код ошибки баннера не даёт: показывать «что-то
 * пошло не так» без причины значит пугать без повода.
 */
export type ProjectBannerKey =
  | 'started'
  | 'approved'
  | 'insufficientCredits'
  | 'projectNotFound'
  | 'approveConflict';

export interface ProjectBannerQuery {
  readonly error?: string | undefined;
  readonly started?: string | undefined;
  readonly approved?: string | undefined;
}

export function projectBannerKey(query: ProjectBannerQuery): ProjectBannerKey | null {
  if (query.error === 'approve_conflict') {
    return 'approveConflict';
  }
  if (query.error === 'insufficient_credits') {
    return 'insufficientCredits';
  }
  if (query.error === 'project_not_found') {
    return 'projectNotFound';
  }
  if (query.approved === '1') {
    return 'approved';
  }
  if (query.started === '1') {
    return 'started';
  }
  return null;
}

/** Баннер-успех (зелёный) или предупреждение/ошибка (янтарный). */
export function isSuccessBanner(key: ProjectBannerKey | null): boolean {
  return key === 'started' || key === 'approved';
}
