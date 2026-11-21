import type { Metadata } from 'next';

import { copy } from '@/lib/copy';

export const metadata: Metadata = {
  title: `${copy.pricing.heading} · ${copy.product.name}`,
  description: copy.pricing.subheading,
};

export default function PricingPage() {
  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <h1 className="text-4xl font-semibold tracking-tight">{copy.pricing.heading}</h1>
        <p className="max-w-2xl text-lg text-neutral-600">{copy.pricing.subheading}</p>
      </section>

      <ul className="grid gap-6 sm:grid-cols-3">
        {copy.pricing.plans.map((plan) => (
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
                <dt>{copy.pricing.articlesLabel}</dt>
                <dd className="font-medium text-neutral-900">{plan.articles}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt>{copy.pricing.projectsLabel}</dt>
                <dd className="font-medium text-neutral-900">{plan.projects}</dd>
              </div>
            </dl>

            {/* Ссылки на оплату и регистрацию появятся вместе с биллингом. */}
            <span className="mt-auto inline-flex justify-center rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
              {plan.cta}
            </span>
          </li>
        ))}
      </ul>

      <p className="text-sm text-neutral-500">{copy.pricing.note}</p>
    </div>
  );
}
