/**
 * `/faq` — частые вопросы о продукте.
 *
 * Темами вопросы взяты с опорой на базу знаний конкурента (FAQs, Getting
 * Started, Billing в docs.seobotai.com): автономность и модерация, качество и
 * факты, языки, публикация через API и CMS, кредиты и аккаунт. Формулировки и
 * ответы — наши, описывают то, как устроено у нас, включая честное «этого ещё
 * нет» (адаптеры CMS, webhooks, встроенный редактор).
 *
 * Аккордеон — на родных `details`/`summary`: состояние раскрытия ведёт браузер,
 * JavaScript на странице не нужен вовсе, поэтому контент виден и без JS, и
 * поисковику.
 */

import type { Metadata } from 'next';
import Link from 'next/link';

import { getDictionary } from '@/lib/i18n';
import type { SearchParams } from '@/lib/search-params';

export async function generateMetadata({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}): Promise<Metadata> {
  const dictionary = await getDictionary(await searchParams);
  return {
    title: `${dictionary.faq.heading} · ${dictionary.product.name}`,
    description: dictionary.faq.subheading,
  };
}

export default async function FaqPage({ searchParams }: { readonly searchParams: SearchParams }) {
  const dictionary = await getDictionary(await searchParams);
  const copy = dictionary.faq;

  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <h1 className="text-4xl font-semibold tracking-tight">{copy.heading}</h1>
        <p className="max-w-2xl text-lg text-neutral-600">{copy.subheading}</p>
      </header>

      <div className="space-y-10">
        {/* id — по индексу группы: в заголовке пробелы и кириллица, это плохой id
            для `aria-labelledby`, а порядок групп в словаре фиксированный. */}
        {copy.groups.map((group, index) => (
          <section key={group.title} className="space-y-4" aria-labelledby={`faq-group-${index}`}>
            <h2
              id={`faq-group-${index}`}
              className="text-xl font-semibold tracking-tight text-neutral-900"
            >
              {group.title}
            </h2>
            <div className="space-y-3">
              {group.items.map((item) => (
                <details key={item.q} className="group rounded-xl border border-neutral-200">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 px-5 py-4 text-sm font-medium text-neutral-900 [&::-webkit-details-marker]:hidden">
                    <span>{item.q}</span>
                    {/* «Плюс» в закрытом состоянии, после поворота на 45° — крестик;
                        единственная индикация раскрытия, держится на CSS без скриптов. */}
                    <span
                      aria-hidden="true"
                      className="mt-0.5 shrink-0 text-lg leading-none text-neutral-400 transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <div className="border-t border-neutral-100 px-5 py-4 text-sm leading-relaxed text-neutral-600">
                    <p>{item.a}</p>
                  </div>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>

      <p className="text-sm text-neutral-600">
        <Link href="/" className="font-medium text-neutral-900 underline">
          {copy.backHome}
        </Link>
      </p>
    </div>
  );
}
