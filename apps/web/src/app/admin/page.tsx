import type { Metadata } from 'next';
import { forbidden } from 'next/navigation';
import Link from 'next/link';

import { getDictionary } from '@/lib/i18n';
import { requireActor } from '@/lib/session';

export async function generateMetadata(): Promise<Metadata> {
  const dictionary = await getDictionary();
  return { title: `${dictionary.auth.admin.heading} · ${dictionary.product.name}` };
}

// Роль и сессия видны только на конкретном запросе, поэтому страница не
// заготавливается на сборке (см. `instant` в /app).
export const instant = false;

/**
 * Операторская зона: доступна только роли `admin`.
 *
 * Разделение такое: `requireActor` решает, вошёл ли человек (нет — на /login),
 * `forbidden` — что роль не та. Статус 403 рисует `src/app/forbidden.tsx`.
 */
export default async function AdminPage() {
  const actor = await requireActor();
  const dictionary = await getDictionary();
  if (actor.user.role !== 'admin') {
    forbidden();
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{dictionary.auth.admin.heading}</h1>
        <p className="max-w-2xl text-neutral-600">{dictionary.auth.admin.lead}</p>
      </section>

      <p className="text-sm text-neutral-500">
        <Link href="/app" className="font-medium text-neutral-900 underline">
          {dictionary.auth.admin.backToApp}
        </Link>
      </p>
    </div>
  );
}
