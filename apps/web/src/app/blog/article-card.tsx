/**
 * Карточка готовой статьи для списков `/blog` и `/news`.
 *
 * Компонент общий у двух разделов (список `/news` импортирует его отсюда),
 * чтобы карточка не разъехалась вёрсткой. Единственное различие разделов —
 * `href`: ссылка ведёт внутрь своего раздела (`/blog/<slug>` или `/news/<slug>`),
 * и текст подписи под датой.
 */

import Link from 'next/link';

import {
  formatPublicDate,
  formatReadingTime,
  type DateFormatCopy,
  type PublicArticleCard,
} from '@/lib/public-articles';

export function ArticleCard({
  card,
  href,
  copy,
}: {
  readonly card: PublicArticleCard;
  readonly href: string;
  readonly copy: DateFormatCopy;
}) {
  const date = formatPublicDate(card.publishedAt, copy);
  const readingTime = formatReadingTime(card.readingTime, copy);

  return (
    <article className="rounded-xl border border-neutral-200 bg-white p-6 transition-colors hover:border-neutral-300">
      <h2 className="text-xl font-semibold tracking-tight">
        <Link href={href} className="text-neutral-900 hover:text-neutral-600">
          {card.headline}
        </Link>
      </h2>

      {card.metaDescription !== null && card.metaDescription !== '' ? (
        <p className="mt-2 text-neutral-600">{card.metaDescription}</p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-neutral-500">
        <span>{date}</span>
        {readingTime !== null ? (
          <>
            <span aria-hidden="true">·</span>
            <span>{readingTime}</span>
          </>
        ) : null}
      </div>

      {card.image !== null && card.image !== '' ? (
        // cover_path — ссылка на обложку из хранилища; в dev-прогоне шаг
        // cover-image пропускается, поэтому картинка факультативна.
        // next/image не берём: разрешённые хосты картинок настраивает следующий
        // этап, а чужой домен в next.config сегодня сломал бы сборку.
        <img
          src={card.image}
          alt=""
          loading="lazy"
          className="mt-4 aspect-[16/9] w-full rounded-lg border border-neutral-200 object-cover"
        />
      ) : null}
    </article>
  );
}

export function ArticleCardList({
  cards,
  basePath,
  copy,
}: {
  readonly cards: readonly PublicArticleCard[];
  readonly basePath: string;
  readonly copy: DateFormatCopy;
}) {
  return (
    <div className="grid gap-6">
      {cards.map((card) => (
        <ArticleCard key={card.slug} card={card} href={`${basePath}/${card.slug}`} copy={copy} />
      ))}
    </div>
  );
}
