import Link from 'next/link';

import { authCopy } from '@/lib/auth-copy';

/**
 * Экран отказа по роли: его рисует Next, когда серверный компонент зовёт
 * `forbidden()`. Ответ уходит со статусом 403.
 */
export default function Forbidden() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{authCopy.admin.forbiddenTitle}</h1>
        <p className="text-neutral-600">{authCopy.admin.forbiddenBody}</p>
      </section>

      <p className="text-sm text-neutral-500">
        <Link href="/app" className="font-medium text-neutral-900 underline">
          {authCopy.admin.backToApp}
        </Link>
      </p>
    </div>
  );
}
