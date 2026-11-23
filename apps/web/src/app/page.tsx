import Link from 'next/link';

import { getDictionary } from '@/lib/i18n';
import { getCurrentActor } from '@/lib/session';
import { type SearchParams } from '@/lib/search-params';

export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const dictionary = await getDictionary(await searchParams);
  // Авторизованный уже прошёл регистрацию: вместо Login/Register показываем
  // «Open dashboard» и ведём CTA сразу в кабинет.
  const actor = await getCurrentActor();
  const isSignedIn = actor !== null;
  const ctaHref = isSignedIn ? '/app' : '/pricing';

  return (
    <div className="space-y-16">
      <section className="space-y-6">
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
          {dictionary.home.heading}
        </h1>
        <p className="max-w-2xl text-lg text-neutral-600">{dictionary.home.subheading}</p>
        <Link
          href={ctaHref}
          className="inline-flex rounded-md bg-neutral-900 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-700"
        >
          {isSignedIn ? dictionary.home.openDashboard : dictionary.home.cta}
        </Link>

        {isSignedIn ? (
          <p className="text-sm text-neutral-600">
            <Link href="/app" className="font-medium text-neutral-900 underline">
              {dictionary.home.openDashboard}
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

      <section className="space-y-6">
        <h2 className="text-2xl font-semibold tracking-tight">
          {dictionary.home.howItWorksHeading}
        </h2>
        <ol className="grid gap-6 sm:grid-cols-3">
          {dictionary.home.steps.map((step) => (
            <li key={step.title} className="rounded-lg border border-neutral-200 p-6">
              <h3 className="font-medium">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
