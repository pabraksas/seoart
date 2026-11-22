/**
 * Пайплайн генерации статьи: восемь шагов и оркестратор.
 *
 * Порядок шагов (`PIPELINE_STEPS`) и их имена совпадают с перечислением
 * `pipeline_step` в БД, а артефакты — с полями `project_pages` и
 * `article_versions`. Ни один шаг не пишет в базу: воркер получает артефакты
 * и события шагов (`onStepStart` / `onStepFinish` с `usage`) и сам решает,
 * что и куда записать.
 *
 * Модули внутри:
 * - `schema` — мини-валидатор (zod в зависимостях пакета нет);
 * - `artifacts` — типы и схемы всех артефактов;
 * - `types` — имена шагов, контекст, зависимости, колбэки, контракт шага;
 * - `netGuard` — SSRF-проверки краулера: URL, DNS, редиректы, лимиты;
 * - `htmlExtract` — разбор HTML страницы (title, description, ссылки, текст);
 * - `markdownToHtml` — безопасный рендер markdown → HTML;
 * - `internalLinks` — вставка ссылок, не ломающая разметку;
 * - `prompts` — промпты с версией;
 * - `steps/*` — сами шаги;
 * - `runPipeline` — последовательный запуск с перезапуском отдельных шагов.
 */

export * from './artifacts';
export * from './htmlExtract';
export * from './internalLinks';
export * from './markdownToHtml';
export * from './netGuard';
export * from './prompts';
export * from './runPipeline';
export * from './schema';
export * from './steps';
export * from './text';
export * from './types';
