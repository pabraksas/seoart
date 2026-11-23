import type { Metadata } from 'next';
import Link from 'next/link';

import { getDictionary } from '@/lib/i18n';
import { getCurrentActor } from '@/lib/session';
import { type SearchParams } from '@/lib/search-params';

/** Детерминированный slug тарифа из его названия: латиница, в нижнем регистре. */
function planSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

export async function generateMetadata({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}): Promise<Metadata> {
  const dictionary = await getDictionary(await searchParams);
  return {
    title: `${dictionary.pricing.heading} · ${dictionary.product.name}`,
    description: dictionary.pricing.subheading,
  };
}

export default async function PricingPage({ searchParams }: { searchParams: SearchParams }) {
  const dictionary = await getDictionary(await searchParams);
  // Гость идёт регистрироваться с выбранным тарифом, авторизованный — в кабинет;
  // настоящий checkout подключат с биллингом (M5), параметр ?plan= уже передаётся.
  const isSignedIn = (await getCurrentActor()) !== null;
  const planBase = isSignedIn ? '/app' : '/register';

  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <h1 className="text-4xl font-semibold tracking-tight">{dictionary.pricing.heading}</h1>
        <p className="max-w-2xl text-lg text-neutral-600">{dictionary.pricing.subheading}</p>
      </section>

      <ul className="grid gap-6 sm:grid-cols-3">
        {dictionary.pricing.plans.map((plan) => (
          <li
            key={plan.name}
            className={
              plan.highlighted
                ? 'flex flex-col gap-6 rounded-xl border-2 border-neutral-900 p-6'
                : 'flex flex-col gap-6 rounded-xl border border-neutral-200 p-6'
            }
          >
            <div className="space-y-1">
              <h2 className="text-lg font-semibold">{plan.name}</h2>
              <p className="text-3xl font-semibold tracking-tight">
                {plan.price}
                <span className="ml-1 text-sm font-normal text-neutral-500">{plan.period}</span>
              </p>
            </div>

            <dl className="space-y-2 text-sm text-neutral-600">
              <div className="flex items-baseline justify-between gap-4">
                <dt>{dictionary.pricing.articlesLabel}</dt>
                <dd className="font-medium text-neutral-900">{plan.articles}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt>{dictionary.pricing.projectsLabel}</dt>
                <dd className="font-medium text-neutral-900">{plan.projects}</dd>
              </div>
            </dl>

            {/* CTA ведёт в следующий шаг: регистрация или кабинет; сам checkout появится вместе с биллингом (M5). */}
            <Link
              href={`${planBase}?plan=${planSlug(plan.name)}`}
              className="mt-auto inline-flex justify-center rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
            >
              {plan.cta}
            </Link>
          </li>
        ))}
      </ul>

      <p className="text-sm text-neutral-500">{dictionary.pricing.note}</p>
    </div>
  );
}
