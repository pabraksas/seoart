import Link from 'next/link';

import { getDictionary } from '@/lib/i18n';

/**
 * Экран отказа по роли: его рисует Next, когда серверный компонент зовёт
 * `forbidden()`. Ответ уходит со статусом 403.
 *
 * Локаль читаем из той же cookie: отказ тоже читает человек, а не машина.
 */
export default async function Forbidden() {
  const dictionary = await getDictionary();

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          {dictionary.auth.admin.forbiddenTitle}
        </h1>
        <p className="text-neutral-600">{dictionary.auth.admin.forbiddenBody}</p>
      </section>

      <p className="text-sm text-neutral-500">
        <Link href="/app" className="font-medium text-neutral-900 underline">
          {dictionary.auth.admin.backToApp}
        </Link>
      </p>
    </div>
  );
}
