import type { Metadata } from 'next';
import { forbidden } from 'next/navigation';
import Link from 'next/link';

import { getDb } from '@seobot/db';
import { getLocale } from '@/lib/i18n';
import { getAdminCopy } from '@/lib/admin-copy';
import { loadAdminOverview } from '@/lib/admin-data';
import { requireActor } from '@/lib/session';

import { AdminPanel } from '@/components/admin/admin-panel';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: getAdminCopy(locale).heading };
}

// Роль и сессия видны только на конкретном запросе, да и сводка читается из
// базы — страница не заготавливается на сборке (см. `instant` в /app).
export const instant = false;

/**
 * Операторская зона: доступна только роли `admin`.
 *
 * Разделение такое: `requireActor` решает, вошёл ли человек (нет — на /login),
 * `forbidden` — что роль не та. Статус 403 рисует `src/app/forbidden.tsx`.
 * Тот же порядок проверяет и `/api/admin/*`, иначе страница была бы защитой
 * только для честного браузера.
 */
export default async function AdminPage() {
  const actor = await requireActor();
  const locale = await getLocale();
  const copy = getAdminCopy(locale);
  if (actor.user.role !== 'admin') {
    forbidden();
  }

  const overview = await loadAdminOverview(getDb());

  return (
    <div className="mx-auto max-w-6xl space-y-8 py-8">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{copy.heading}</h1>
        <p className="max-w-2xl text-neutral-600">{copy.lead}</p>
      </header>

      <AdminPanel initial={overview} copy={copy} generatedAt={new Date().toISOString()} />

      <p className="text-sm text-neutral-500">
        <Link href="/app" className="font-medium text-neutral-900 underline">
          {copy.backToApp}
        </Link>
      </p>
    </div>
  );
}
