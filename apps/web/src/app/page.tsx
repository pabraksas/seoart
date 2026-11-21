import Link from 'next/link';

import { authCopy } from '@/lib/auth-copy';
import { copy } from '@/lib/copy';

export default function HomePage() {
  return (
    <div className="space-y-16">
      <section className="space-y-6">
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
          {copy.home.heading}
        </h1>
        <p className="max-w-2xl text-lg text-neutral-600">{copy.home.subheading}</p>
        <Link
          href="/pricing"
          className="inline-flex rounded-md bg-neutral-900 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-700"
        >
          {copy.home.cta}
        </Link>

        {/* Ссылки входа: строк нет в copy.ts — он следующий на переезд в словари. */}
        <p className="flex items-center gap-6 text-sm text-neutral-600">
          <Link href="/login" className="font-medium text-neutral-900 underline">
            {authCopy.nav.login}
          </Link>
          <Link href="/register" className="font-medium text-neutral-900 underline">
            {authCopy.nav.register}
          </Link>
        </p>
      </section>

      <section className="space-y-6">
        <h2 className="text-2xl font-semibold tracking-tight">{copy.home.howItWorksHeading}</h2>
        <ol className="grid gap-6 sm:grid-cols-3">
          {copy.home.steps.map((step) => (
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
