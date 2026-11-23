import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { getDb } from '@seobot/db';
import { getDictionary } from '@/lib/i18n';
import { requireActor } from '@/lib/session';
import { articleStatusKey, formatDate, formatUsd } from '@/lib/project-view';

// Данные зависят от cookie и состояния БД: страница за каждый запрос.
export const instant = false;

/**
 * Статья вместе с родительским проектом и текущей версией (`current_version_id`).
 * `v_*` — null, если у статьи ещё нет версии.
 */
interface ArticleRow {
  id: string;
  slug: string;
  title: string;
  status: string;
  published_at: string | null;
  project_name: string;
  /** SUM(llm_calls.cost_usd) по статье; numeric приходит строкой. */
  cost_usd: string | null;
  v_id: string | null;
  v_version: number | null;
  v_markdown: string | null;
  v_outline: unknown;
  v_meta_title: string | null;
  v_meta_description: string | null;
  v_meta_keywords: string | null;
  v_reading_time: number | null;
}

/** Один раздел плана из `article_versions.outline` (JSONB). */
export interface OutlineSection {
  heading: string;
  thesis: string | null;
  wordsTarget: number | null;
}

/**
 * Разделы плана из `article_versions.outline`.
 *
 * JSONB приходит как `unknown`: не объект, не массив или пустой список —
 * пустой ответ. Битый план не должен ронять страницу.
 */
export function outlineSections(outline: unknown): OutlineSection[] {
  if (typeof outline !== 'object' || outline === null) {
    return [];
  }

  const rawSections = (outline as { sections?: unknown }).sections;
  if (!Array.isArray(rawSections)) {
    return [];
  }

  const sections: OutlineSection[] = [];
  for (const raw of rawSections) {
    if (typeof raw !== 'object' || raw === null) {
      continue;
    }
    const entry = raw as { heading?: unknown; thesis?: unknown; wordsTarget?: unknown };
    // Раздела без заголовка показывать нечего.
    if (typeof entry.heading !== 'string' || entry.heading === '') {
      continue;
    }
    sections.push({
      heading: entry.heading,
      thesis: typeof entry.thesis === 'string' && entry.thesis !== '' ? entry.thesis : null,
      wordsTarget: typeof entry.wordsTarget === 'number' ? entry.wordsTarget : null,
    });
  }

  return sections;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; articleId: string }>;
}): Promise<Metadata> {
  const dictionary = await getDictionary();
  const { id, articleId } = await params;
  // Метаданные — только по статье своего аккаунта: чужую строку не раскрываем.
  const actor = await requireActor();
  const rows: Array<{ title: string }> = await getDb().$client`
    SELECT a.title
    FROM articles a
    JOIN projects p ON p.id = a.project_id
    WHERE a.id = ${articleId} AND p.id = ${id} AND p.account_id = ${actor.account.id}
    LIMIT 1
  `;
  const title = rows[0]?.title;
  return {
    title: (title ? `${title} · ` : '') + dictionary.auth.project.article.heading,
  };
}

/**
 * Страница одной статьи проекта: метаданные версии и сам текст.
 *
 * Доступ — так же, как у страницы проекта: статью ищем только в проектах
 * аккаунта (`p.account_id`), чужой или несуществующий id уходит на 404 через
 * `notFound()`. Текст показываем как есть, в `<pre>`: markdown из базы —
 * непроверенный ввод LLM, поэтому никакого `dangerouslySetInnerHTML` и
 * вставки `article_versions.html`.
 */
export default async function ArticlePage({
  params,
}: {
  params: Promise<{ id: string; articleId: string }>;
}) {
  const actor = await requireActor();
  const dictionary = await getDictionary();
  const copy = dictionary.auth.project;
  const articleCopy = copy.article;
  const { id, articleId } = await params;

  const rows: ArticleRow[] = await getDb().$client`
    SELECT
      a.id, a.slug, a.title, a.status, a.published_at,
      p.name AS project_name,
      (
        SELECT COALESCE(SUM(l.cost_usd), 0)::text
        FROM llm_calls l
        WHERE l.article_id = a.id
      ) AS cost_usd,
      av.id AS v_id,
      av.version AS v_version,
      av.markdown AS v_markdown,
      av.outline AS v_outline,
      av.meta_title AS v_meta_title,
      av.meta_description AS v_meta_description,
      av.meta_keywords AS v_meta_keywords,
      av.reading_time AS v_reading_time
    FROM articles a
    JOIN projects p ON p.id = a.project_id
    LEFT JOIN article_versions av ON av.id = a.current_version_id
    WHERE a.id = ${articleId} AND p.id = ${id} AND p.account_id = ${actor.account.id}
    LIMIT 1
  `;

  const article = rows[0];
  if (article === undefined) {
    notFound();
  }

  const statusKey = articleStatusKey(article.status);
  const sections = outlineSections(article.v_outline);

  return (
    <div className="space-y-8">
      <nav className="space-y-1 text-sm text-neutral-500" aria-label="breadcrumb">
        <Link href="/app" className="underline">
          {copy.back}
        </Link>
        <span aria-hidden="true"> · </span>
        <Link href={`/app/projects/${id}#articles`} className="underline">
          {article.project_name}
        </Link>
      </nav>

      <div>
        <Link
          href={`/app/projects/${id}#articles`}
          className="text-sm font-medium text-neutral-700 underline"
        >
          ← {articleCopy.back}
        </Link>
      </div>

      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{article.title}</h1>
        <p className="font-mono text-sm text-neutral-500">/{article.slug}</p>
      </header>

      <dl className="grid gap-6 rounded-xl border border-neutral-200 p-6 sm:grid-cols-3">
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{copy.articlesStatusLabel}</dt>
          <dd className="font-medium text-neutral-900">
            {copy.articleStatuses[statusKey]}
          </dd>
        </div>
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{copy.articlesDateLabel}</dt>
          <dd className="font-medium text-neutral-900">
            {formatDate(article.published_at)}
          </dd>
        </div>
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{copy.articlesCostLabel}</dt>
          <dd className="font-medium text-neutral-900">{formatUsd(article.cost_usd)}</dd>
        </div>
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{articleCopy.versionLabel}</dt>
          <dd className="font-medium text-neutral-900">
            {article.v_version === null ? '—' : article.v_version}
          </dd>
        </div>
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{articleCopy.readingTimeLabel}</dt>
          <dd className="font-medium text-neutral-900">
            {article.v_reading_time === null
              ? '—'
              : `${article.v_reading_time} ${articleCopy.readingTimeUnit}`}
          </dd>
        </div>
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{articleCopy.slugLabel}</dt>
          <dd className="truncate font-mono text-sm text-neutral-900">{article.slug}</dd>
        </div>
      </dl>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">{articleCopy.metaHeading}</h2>
        <dl className="grid gap-6 rounded-xl border border-neutral-200 p-6">
          <div className="space-y-1">
            <dt className="text-sm text-neutral-500">{articleCopy.metaTitleLabel}</dt>
            <dd className="text-neutral-900">{article.v_meta_title ?? '—'}</dd>
          </div>
          <div className="space-y-1">
            <dt className="text-sm text-neutral-500">{articleCopy.metaDescriptionLabel}</dt>
            <dd className="text-neutral-900">{article.v_meta_description ?? '—'}</dd>
          </div>
          <div className="space-y-1">
            <dt className="text-sm text-neutral-500">{articleCopy.metaKeywordsLabel}</dt>
            <dd className="text-neutral-900">{article.v_meta_keywords ?? '—'}</dd>
          </div>
        </dl>
      </section>

      {sections.length > 0 ? (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold tracking-tight">{articleCopy.outlineHeading}</h2>
          <ol className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
            {sections.map((section, index) => (
              <li key={`${index}-${section.heading}`} className="space-y-1 p-4">
                <p className="font-medium text-neutral-900">{section.heading}</p>
                {section.thesis !== null ? (
                  <p className="text-sm text-neutral-600">{section.thesis}</p>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">{articleCopy.bodyHeading}</h2>
        {article.v_markdown === null || article.v_markdown === '' ? (
          <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-sm text-neutral-500">
            {articleCopy.noVersion}
          </p>
        ) : (
          <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-xl border border-neutral-200 bg-white p-6 font-sans text-sm leading-relaxed text-neutral-800">
            {article.v_markdown}
          </pre>
        )}
      </section>
    </div>
  );
}
