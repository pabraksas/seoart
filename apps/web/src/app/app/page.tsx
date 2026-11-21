import type { Metadata } from 'next';
import Link from 'next/link';

import { getDictionary } from '@/lib/i18n';
import { requireActor } from '@/lib/session';

export async function generateMetadata(): Promise<Metadata> {
  const dictionary = await getDictionary();
  return { title: `${dictionary.auth.app.heading} · ${dictionary.product.name}` };
}

// Кабинет живёт на каждый запрос: контент зависит от cookie, заготавливать на
// сборке нечего, и стримить пока тоже нечего — одна строка приветствия.
export const instant = false;

/**
 * Кабинет клиента. Пока это заглушка: проекты, контент-план и статьи появятся
 * следующей задачей. Важно и то, что проверено уже здесь — путь внутрь только
 * по живой сессии, страницу отдаёт requireActor.
 */
export default async function AppPage() {
  const actor = await requireActor();
  const dictionary = await getDictionary();

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{dictionary.auth.app.heading}</h1>
        <p className="max-w-2xl text-neutral-600">{dictionary.auth.app.lead}</p>
      </section>

      <dl className="grid gap-6 rounded-xl border border-neutral-200 p-6 sm:grid-cols-2">
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{dictionary.auth.app.emailLabel}</dt>
          <dd className="font-medium text-neutral-900">{actor.user.email}</dd>
        </div>
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{dictionary.auth.app.accountLabel}</dt>
          <dd className="font-medium text-neutral-900">{actor.account.name}</dd>
        </div>
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{dictionary.auth.app.creditsLabel}</dt>
          <dd className="font-medium text-neutral-900">{actor.account.credits}</dd>
        </div>
        <div className="space-y-1">
          <dt className="text-sm text-neutral-500">{dictionary.auth.app.roleLabel}</dt>
          <dd className="font-medium text-neutral-900">{actor.user.role}</dd>
        </div>
      </dl>

      <div className="flex items-center gap-4">
        <form method="post" action="/api/auth/logout">
          <button
            type="submit"
            className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
          >
            {dictionary.nav.logout}
          </button>
        </form>

        <Link href="/admin" className="text-sm text-neutral-500 underline">
          {dictionary.auth.app.adminLabel}
        </Link>
      </div>
    </div>
  );
}
