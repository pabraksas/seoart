/**
 * Лендинг витрины.
 *
 * Секции: hero, «в цифрах», как это работает, фичи, интеграции, языки, примеры
 * статей, подводка к FAQ, финальный CTA. Порядок повторяет структуру витрины
 * конкурента (пункт 1 этапа P1 в docs/design/seobot-parity-plan.md), тексты —
 * наши.
 *
 * Числа в полосе статистики не выдуманы: три из них — свойства продукта из
 * словаря (шаги пайплайна, цена генерации), четвёртое — реальное количество
 * готовых статей в нашей базе, тот же запрос, что у `/blog`. Если база не
 * ответила, секция с числом просто не показывается: лендинг не имеет права
 * падать из-за витрины.
 *
 * Стиль один на всю страницу: светлый, `rounded-xl` + `border-neutral-200`,
 * как у остальных публичных страниц.
 */

import Link from 'next/link';

import { getDictionary } from '@/lib/i18n';
import {
  countPublicArticles,
  fetchLatestPublicArticleCards,
  formatPublicDate,
  formatReadingTime,
} from '@/lib/public-articles';
import { getCurrentActor } from '@/lib/session';
import { type SearchParams } from '@/lib/search-params';

/** Сколько примеров статей показывать на лендинге. */
const EXAMPLES_LIMIT = 3;

// Секции «статистика» и «примеры» читают базу, поэтому заготовки на сборке нет.
export const instant = false;

export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const dictionary = await getDictionary(await searchParams);
  const copy = dictionary.home;
  const common = dictionary.common;
  // Авторизованный уже прошёл регистрацию: вместо Login/Register показываем
  // «Open dashboard» и ведём CTA сразу в кабинет.
  const actor = await getCurrentActor();
  const isSignedIn = actor !== null;
  const ctaHref = isSignedIn ? '/app' : '/pricing';

  const [articlesCount, examples] = await Promise.all([
    countPublicArticles().catch(() => null),
    fetchLatestPublicArticleCards(EXAMPLES_LIMIT).catch(() => []),
  ]);

  return (
    <div className="space-y-16">
      <section className="space-y-6">
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
          {copy.heading}
        </h1>
        <p className="max-w-2xl text-lg text-neutral-600">{copy.subheading}</p>
        <Link
          href={ctaHref}
          className="inline-flex rounded-md bg-neutral-900 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-700"
        >
          {isSignedIn ? copy.openDashboard : copy.cta}
        </Link>

        {isSignedIn ? (
          <p className="text-sm text-neutral-600">
            <Link href="/app" className="font-medium text-neutral-900 underline">
              {copy.openDashboard}
            </Link>
          </p>
        ) : (
          <p className="flex items-center gap-6 text-sm text-neutral-600">
            <Link href="/login" className="font-medium text-neutral-900 underline">
              {dictionary.nav.login}
            </Link>
            <Link href="/register" className="font-medium text-neutral-900 underline">
              {dictionary.nav.register}
            </Link>
          </p>
        )}
      </section>

      <section className="space-y-6" aria-labelledby="home-stats">
        <h2 id="home-stats" className="text-2xl font-semibold tracking-tight">
          {copy.stats.heading}
        </h2>
        <dl className="grid gap-px overflow-hidden rounded-xl border border-neutral-200 bg-neutral-200 sm:grid-cols-2 lg:grid-cols-4">
          {copy.stats.items.map((item) => (
            <div key={item.label} className="bg-white p-6">
              <dt className="text-3xl font-semibold tracking-tight text-neutral-900">
                {item.value}
              </dt>
              <dd className="mt-2 text-sm leading-relaxed text-neutral-600">{item.label}</dd>
            </div>
          ))}
          {articlesCount === null ? null : (
            <div className="bg-white p-6">
              <dt className="text-3xl font-semibold tracking-tight text-neutral-900">
                {articlesCount}
              </dt>
              <dd className="mt-2 text-sm leading-relaxed text-neutral-600">
                {copy.stats.articlesLabel}
              </dd>
            </div>
          )}
        </dl>
      </section>

      <section className="space-y-6" aria-labelledby="home-how">
        <h2 id="home-how" className="text-2xl font-semibold tracking-tight">
          {copy.howItWorksHeading}
        </h2>
        <ol className="grid gap-6 sm:grid-cols-3">
          {copy.steps.map((step) => (
            <li key={step.title} className="rounded-lg border border-neutral-200 p-6">
              <h3 className="font-medium">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-6" aria-labelledby="home-features">
        <h2 id="home-features" className="text-2xl font-semibold tracking-tight">
          {copy.features.heading}
        </h2>
        <p className="max-w-2xl text-neutral-600">{copy.features.subheading}</p>
        <div className="grid gap-6 sm:grid-cols-2">
          {copy.features.items.map((item) => (
            <article key={item.title} className="rounded-xl border border-neutral-200 p-6">
              <h3 className="font-medium">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600">{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="space-y-6" aria-labelledby="home-integrations">
        <h2 id="home-integrations" className="text-2xl font-semibold tracking-tight">
          {copy.integrations.heading}
        </h2>
        <p className="max-w-2xl text-neutral-600">{copy.integrations.subheading}</p>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {copy.integrations.items.map((item) => (
            <li key={item.title} className="rounded-xl border border-neutral-200 p-5">
              <h3 className="font-medium">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600">{item.text}</p>
            </li>
          ))}
        </ul>
        <p className="text-sm leading-relaxed text-neutral-500">{copy.integrations.note}</p>
      </section>

      <section className="space-y-6" aria-labelledby="home-languages">
        <h2 id="home-languages" className="text-2xl font-semibold tracking-tight">
          {copy.languages.heading}
        </h2>
        <p className="max-w-2xl text-neutral-600">{copy.languages.text}</p>
        <div className="grid gap-6 sm:grid-cols-2">
          {copy.languages.items.map((item) => (
            <div key={item.title} className="rounded-xl border border-neutral-200 p-6">
              <h3 className="font-medium">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600">{item.text}</p>
            </div>
          ))}
        </div>
        <p className="text-sm leading-relaxed text-neutral-500">{copy.languages.note}</p>
      </section>

      <section className="space-y-6" aria-labelledby="home-examples">
        <h2 id="home-examples" className="text-2xl font-semibold tracking-tight">
          {copy.examples.heading}
        </h2>
        <p className="max-w-2xl text-neutral-600">{copy.examples.subheading}</p>

        {examples.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 p-8">
            <p className="text-neutral-600">{copy.examples.empty}</p>
          </div>
        ) : (
          <ul className="grid gap-6 sm:grid-cols-3">
            {examples.map((card) => {
              const readingTime = formatReadingTime(card.readingTime, common);
              return (
                <li key={card.slug} className="rounded-xl border border-neutral-200 p-6">
                  <Link
                    href={`/blog/${card.slug}`}
                    className="block text-base font-medium text-neutral-900 hover:underline"
                  >
                    {card.headline}
                  </Link>
                  <p className="mt-2 text-sm text-neutral-500">
                    {formatPublicDate(card.publishedAt, common)}
                    {readingTime === null ? '' : ` · ${readingTime}`}
                  </p>
                </li>
              );
            })}
          </ul>
        )}

        <p className="flex flex-wrap gap-4">
          <Link
            href="/blog"
            className="inline-flex rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
          >
            {copy.examples.cta}
          </Link>
          <Link
            href="/news"
            className="inline-flex rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
          >
            {copy.examples.newsCta}
          </Link>
        </p>
      </section>

      <section className="space-y-6" aria-labelledby="home-faq">
        <div className="rounded-xl border border-neutral-200 p-8">
          <h2 id="home-faq" className="text-2xl font-semibold tracking-tight">
            {copy.faqTeaser.heading}
          </h2>
          <p className="mt-3 max-w-2xl text-neutral-600">{copy.faqTeaser.text}</p>
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-neutral-600">
            {copy.faqTeaser.topics.map((topic) => (
              <li key={topic}>{topic}</li>
            ))}
          </ul>
          <Link
            href="/faq"
            className="mt-6 inline-flex rounded-md bg-neutral-900 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-700"
          >
            {copy.faqTeaser.cta}
          </Link>
        </div>
      </section>

      <section className="rounded-xl border border-neutral-300 bg-neutral-50 p-8">
        <h2 className="text-2xl font-semibold tracking-tight">{copy.finalCta.heading}</h2>
        <p className="mt-3 max-w-2xl text-neutral-600">{copy.finalCta.text}</p>
        <p className="mt-6 flex flex-wrap gap-4">
          <Link
            href={ctaHref}
            className="inline-flex rounded-md bg-neutral-900 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-700"
          >
            {isSignedIn ? copy.openDashboard : copy.finalCta.primary}
          </Link>
          <Link
            href="/blog"
            className="inline-flex rounded-md border border-neutral-300 bg-white px-5 py-3 text-sm font-medium text-neutral-900 hover:bg-neutral-100"
          >
            {copy.finalCta.secondary}
          </Link>
        </p>
      </section>
    </div>
  );
}
