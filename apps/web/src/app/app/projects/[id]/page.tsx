import type { Metadata } from 'next';
import Link from 'next/link';

import { getDb } from '@seobot/db';
import { NextRunTimer } from '@/components/project/next-run-timer';
import { EstimateBlock } from '@/components/usage/estimate-block';
import { getCountdownCopy } from '@/lib/countdown-copy';
import { getDictionary, getLocale } from '@/lib/i18n';
import { loadSchedulerTickState } from '@/lib/scheduler-state';
import { requireActor } from '@/lib/session';
import {
  articleStatusKey,
  formatDate,
  formatUsd,
  ideaStatusKey,
  isApprovable,
  isSuccessBanner,
  projectBannerKey,
} from '@/lib/project-view';
import { AutoScheduleToggle } from './auto-schedule-toggle';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const dictionary = await getDictionary();
  const { id } = await params;
  const rows: Array<{ name: string }> = await getDb().$client`
    SELECT name FROM projects WHERE id = ${id} LIMIT 1
  `;
  const name = rows[0]?.name;
  return {
    title: (name ? `${name} · ` : '') + dictionary.auth.project.back,
  };
}

// Страница за каждый запрос: данные зависят от cookie и от состояния БД.
export const instant = false;

interface IdeaRow {
  title: string;
  status: string;
}

interface ArticleRow {
  id: string;
  title: string;
  slug: string;
  status: string;
  published_at: string | null;
  cost_usd: string | null;
}

/**
 * Страница одного проекта: детали сайта, контент-план (идеи), список статей
 * и кнопка «Generate now». Кнопка — обычная HTML-форма без JS: POST шлёт
 * next_run_at = now(), планировщик подхватит проект ближайшим тиком, а
 * редирект 303 возвращает пользователя сюда же с флагом `?started=1` или
 * `?error=…` — страницу это превращает в баннер над деталями.
 */
export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireActor();
  const dictionary = await getDictionary();
  const copy = dictionary.auth.project;
  const { id } = await params;

  // Баннер «после действия»: результат POST-формы приходит в URL, а не в сессии.
  // Кнопки на странице — обычные HTML-формы, поэтому роуты отвечают редиректом
  // 303 со флагом (`?started=1`, `?approved=1`, `?error=…`), а флаг здесь
  // превращается в баннер (см. `projectBannerKey`). Показываем ровно один баннер.
  const query = await searchParams;
  const countdownCopy = getCountdownCopy(await getLocale(query));
  const first = (key: string): string | undefined => {
    const value = query[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const bannerKey = projectBannerKey({
    error: first('error'),
    started: first('started'),
    approved: first('approved'),
  });
  const banner = bannerKey === null ? null : copy.banners[bannerKey];
  const successBanner = isSuccessBanner(bannerKey);

  const db = getDb();
  // Проект только в рамках аккаунта: чужой — не показываем, а уводим на список.
  const projects: Array<{
    id: string;
    name: string;
    url: string;
    language: string;
    mode: string;
    status: string;
    next_run_at: string | null;
    auto_schedule: boolean;
  }> = await db.$client`
    SELECT id, name, url, language, mode, status, next_run_at, auto_schedule
    FROM projects
    WHERE id = ${id} AND account_id = ${actor.account.id}
    LIMIT 1
  `;
  const project = projects[0];
  if (project === undefined) {
    return (
      <div className="space-y-4">
        <p className="text-neutral-600">{dictionary.auth.errors.not_found}</p>
        <Link href="/app" className="text-sm underline">
          {copy.back}
        </Link>
      </div>
    );
  }

  // Состояние планировщика: «когда ближайший тик» пишет сам планировщик, web
  // только читает. Отдельного API для этого нет — запрос идёт в ту же базу, что
  // и остальная страница, и мимо проекта (404) мы сюда не заходим.
  const tickState = await loadSchedulerTickState(db);
  // Момент рендера: от него стартует отсчёт на сервере, а клиент потом сам
  // ведёт часы (см. `NextRunTimer`).
  const nowIso = new Date().toISOString();

  const ideas: IdeaRow[] = await db.$client`
    SELECT title, status
    FROM ideas
    WHERE project_id = ${project.id}
    ORDER BY priority DESC, created_at ASC
  `;

  const articles: ArticleRow[] = await db.$client`
    SELECT
      a.id, a.title, a.slug, a.status, a.published_at,
      COALESCE(SUM(l.cost_usd)::text, NULL) AS cost_usd
    FROM articles a
    LEFT JOIN llm_calls l ON l.article_id = a.id
    WHERE a.project_id = ${project.id}
    GROUP BY a.id, a.title, a.slug, a.status, a.published_at
    ORDER BY a.created_at DESC
  `;

  const projectStatusKey =
    project.status in copy.projectStatuses
      ? (project.status as keyof typeof copy.projectStatuses)
      : 'new';
  const modeKey =
    project.mode in copy.modes ? (project.mode as keyof typeof copy.modes) : 'review';

  return (
    <div className="space-y-8">
      <div>
        <Link href="/app" className="text-sm text-neutral-500 underline">
          {copy.back}
        </Link>
      </div>

      {banner !== null ? (
        <div
          className={
            successBanner
              ? 'rounded-xl border border-emerald-200 bg-emerald-50 p-4'
              : 'rounded-xl border border-amber-200 bg-amber-50 p-4'
          }
          role="status"
        >
          <p className="text-sm text-neutral-800">{banner}</p>
          {bannerKey === 'started' || bannerKey === 'approved' ? (
            <a href="#articles" className="mt-1 inline-block text-sm font-medium text-emerald-700 underline">
              {copy.banners.viewArticles}
            </a>
          ) : null}
        </div>
      ) : null}

      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{project.name}</h1>
        <p className="max-w-2xl text-neutral-600">{project.url}</p>
      </header>

      <dl className="grid gap-6 rounded-xl border border-neutral-200 p-6 sm:grid-cols-3">
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{copy.languageLabel}</dt>
          <dd className="font-medium text-neutral-900">{project.language}</dd>
        </div>
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{copy.modeLabel}</dt>
          <dd className="font-medium text-neutral-900">{copy.modes[modeKey]}</dd>
        </div>
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{copy.statusLabel}</dt>
          <dd className="font-medium text-neutral-900">
            {copy.projectStatuses[projectStatusKey]}
          </dd>
        </div>
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{copy.nextRunLabel}</dt>
          {/* Две строки: слот статьи (с обратным отсчётом) и ближайший тик
              планировщика — из `scheduler_state`, не из округлённого интервала. */}
          <dd>
            <NextRunTimer
              nextRunAt={project.next_run_at}
              nextTickAt={tickState.nextTickAt}
              nowIso={nowIso}
              copy={countdownCopy}
            />
          </dd>
        </div>
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{copy.creditsLabel}</dt>
          <dd className="font-medium text-neutral-900">{actor.account.credits}</dd>
        </div>
      </dl>

      <div className="space-y-3 rounded-xl border border-neutral-200 p-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <form method="post" action={`/api/projects/${project.id}/generate`}>
            <button
              type="submit"
              className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
            >
              {copy.generateCta}
            </button>
          </form>
          <AutoScheduleToggle
            projectId={project.id}
            initialChecked={project.auto_schedule}
            label={copy.autoScheduleLabel}
            hint={copy.autoScheduleHint}
          />
        </div>
        <p className="max-w-2xl text-sm text-neutral-500">{copy.generateHint}</p>
      </div>

      <EstimateBlock projectId={project.id} copy={dictionary.estimate} />

      <section className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">{copy.ideasHeading}</h2>
        {ideas.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-sm text-neutral-500">
            {copy.ideasEmpty}
          </p>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
            {ideas.map((idea, index) => {
              const statusKey = ideaStatusKey(idea.status);
              return (
                <li key={`${idea.title}-${index}`} className="flex items-baseline justify-between gap-4 p-4">
                  <span className="min-w-0 truncate font-medium text-neutral-900">
                    {idea.title}
                  </span>
                  <span className="shrink-0 text-sm text-neutral-500">
                    <span className="sr-only">{copy.ideasStatusLabel}: </span>
                    {copy.ideaStatuses[statusKey]}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section id="articles" className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">{copy.articlesHeading}</h2>
        {articles.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-sm text-neutral-500">
            {copy.articlesEmpty}
          </p>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
            {articles.map((article) => {
              const statusKey = articleStatusKey(article.status);
              return (
                <li key={article.slug} className="grid gap-2 p-4 sm:grid-cols-[1fr_auto_auto_auto_auto] sm:items-baseline">
                  <div className="min-w-0 space-y-1">
                    <p className="truncate font-medium text-neutral-900">
                      <Link
                        href={`/app/projects/${project.id}/articles/${article.id}`}
                        className="underline decoration-neutral-300 underline-offset-2 hover:text-neutral-700"
                      >
                        {article.title}
                      </Link>
                    </p>
                    <p className="truncate text-sm text-neutral-500">/{article.slug}</p>
                  </div>
                  <span className="text-sm text-neutral-500">
                    <span className="sr-only">{copy.articlesStatusLabel}: </span>
                    {copy.articleStatuses[statusKey]}
                  </span>
                  {isApprovable(article.status) ? (
                    <form method="post" action={`/api/articles/${article.id}/approve`}>
                      <button
                        type="submit"
                        className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700"
                      >
                        {copy.approveCta}
                      </button>
                    </form>
                  ) : null}
                  <span className="text-sm text-neutral-500">
                    <span className="sr-only">{copy.articlesDateLabel}: </span>
                    {formatDate(article.published_at)}
                  </span>
                  <span className="text-sm text-neutral-500">
                    <span className="sr-only">{copy.articlesCostLabel}: </span>
                    {formatUsd(article.cost_usd)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
