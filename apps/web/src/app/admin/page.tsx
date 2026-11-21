import { forbidden } from 'next/navigation';
import Link from 'next/link';

import { authCopy } from '@/lib/auth-copy';
import { requireActor } from '@/lib/session';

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
  if (actor.user.role !== 'admin') {
    forbidden();
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{authCopy.admin.heading}</h1>
        <p className="max-w-2xl text-neutral-600">{authCopy.admin.lead}</p>
      </section>

      <p className="text-sm text-neutral-500">
        <Link href="/app" className="font-medium text-neutral-900 underline">
          {authCopy.admin.backToApp}
        </Link>
      </p>
    </div>
  );
}
