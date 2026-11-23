/**
 * Текст готовой статьи на `/blog/<slug>` и `/news/<slug>`.
 *
 * Вёрстка одна на оба раздела — иначе две копии разъезжаются при первой же
 * правке; различаются только ссылка «назад» и тексты вокруг.
 *
 * Про `dangerouslySetInnerHTML`: HTML берём из `article_versions.html`, а его
 * делает пайплайн `markdownToHtml` (packages/agents/src/pipeline/markdownToHtml.ts) —
 * там весь исходный текст проходит через `escapeHtml`, теги добавляет только
 * сам рендерер (заголовки, списки, таблицы, ссылки). То есть в поле не бывает
 * чужого разметочного ввода: статья либо результат генерации, либо пустота.
 * Markdown — запасной вывод на случай версии без HTML.
 */

import Link from 'next/link';

import {
  formatPublicDate,
  formatReadingTime,
  type DateFormatCopy,
  type PublicArticle,
} from '@/lib/public-articles';

import './article-body.css';

export function ArticleView({
  article,
  copy,
  backHref,
  backLabel,
  noTextLabel,
}: {
  readonly article: PublicArticle;
  readonly copy: DateFormatCopy;
  readonly backHref: string;
  readonly backLabel: string;
  readonly noTextLabel: string;
}) {
  const date = formatPublicDate(article.publishedAt, copy);
  const readingTime = formatReadingTime(article.readingTime, copy);

  return (
    <div className="space-y-8">
      <Link
        href={backHref}
        className="inline-block text-sm font-medium text-neutral-700 underline underline-offset-2 hover:text-neutral-500"
      >
        {`← ${backLabel}`}
      </Link>

      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{article.headline}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-500">
          <span>{date}</span>
          {readingTime !== null ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{readingTime}</span>
            </>
          ) : null}
        </div>
      </header>

      {article.html !== null && article.html !== '' ? (
        <article className="article-body" dangerouslySetInnerHTML={{ __html: article.html }} />
      ) : article.markdown !== null && article.markdown !== '' ? (
        <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-neutral-200 bg-neutral-50 p-6 font-mono text-sm leading-relaxed text-neutral-800">
          {article.markdown}
        </pre>
      ) : (
        <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-neutral-500">
          {noTextLabel}
        </p>
      )}
    </div>
  );
}
