import type { Metadata } from 'next';
import Link from 'next/link';

import { getDb } from '@seobot/db';
import { getDictionary } from '@/lib/i18n';
import { requireActor } from '@/lib/session';

export async function generateMetadata(): Promise<Metadata> {
  const dictionary = await getDictionary();
  return { title: `${dictionary.auth.app.heading} · ${dictionary.product.name}` };
}

// Кабинет живёт на каждый запрос: контент зависит от cookie, заготавливать на
// сборке нечего.
export const instant = false;

/**
 * Кабинет клиента: приветствие, счётчики аккаунта и список сайтов.
 * Страница закрывает две проверки: путь внутрь — только по живой сессии
 * (`requireActor`), и список читается из БД в рамках аккаунта.
 */
export default async function AppPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireActor();
  const dictionary = await getDictionary();
  const copy = dictionary.auth.projects;

  // «Generate now» на чужом/несуществующем проекте ведёт сюда с
  // ?error=project_not_found — показываем тот же баннер, что и страница проекта.
  const query = await searchParams;
  const error = Array.isArray(query.error) ? query.error[0] : query.error;
  const projectNotFound = error === 'project_not_found';

  const rows: Array<{ id: string; name: string; url: string; status: string }> = await getDb().$client`
    SELECT id, name, url, status
    FROM projects
    WHERE account_id = ${actor.account.id}
    ORDER BY created_at DESC
  `;

  return (
    <div className="space-y-8">
      {projectNotFound ? (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4"
        >
          <p className="text-sm text-neutral-800">{dictionary.auth.project.banners.projectNotFound}</p>
        </div>
      ) : null}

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

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight">{copy.heading}</h2>
          <Link
            href="/app/projects/new"
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
          >
            {copy.addCta}
          </Link>
        </div>

        {rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-sm text-neutral-500">{copy.empty}</p>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
            {rows.map((row) => {
              const statusKey = row.status in copy.status ? (row.status as keyof typeof copy.status) : 'new';
              return (
                <li key={row.id} className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-baseline">
                  <div className="min-w-0 space-y-1">
                    <Link
                      href={`/app/projects/${row.id}`}
                      className="truncate font-medium text-neutral-900 underline hover:text-neutral-700"
                    >
                      {row.name}
                    </Link>
                    <p className="truncate text-sm text-neutral-500">{row.url}</p>
                  </div>
                  <span className="text-sm text-neutral-500">
                    <span className="sr-only">{copy.statusLabel}: </span>
                    {copy.status[statusKey]}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="flex items-center gap-4">
        <form method="post" action="/api/auth/logout">
          <button
            type="submit"
            className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
          >
            {dictionary.nav.logout}
          </button>
        </form>

        <Link href="/app/settings" className="text-sm text-neutral-500 underline">
          {dictionary.auth.keys.heading}
        </Link>

        <Link href="/admin" className="text-sm text-neutral-500 underline">
          {dictionary.auth.app.adminLabel}
        </Link>
      </div>
    </div>
  );
}
