import type { ReactNode } from 'react';
import Link from 'next/link';

import { getAdminCopy } from '@/lib/admin-copy';
import { getLocale } from '@/lib/i18n';

import { AdminNav } from '@/components/admin/admin-nav';

/**
 * Каркас операторской зоны: заголовок, вкладки разделов и ссылка в приложение.
 *
 * Проверка роли живёт в страницах (`/admin`, `/admin/plans`): layout отвечает
 * только за общий вид, чтобы обе страницы не дублировали шапку. Гость и не
 * админ всё равно до данных не дойдут — страницы зовут `requireActor` и
 * `forbidden`, а `/api/admin/*` проверяет роль сам.
 */
export default async function AdminLayout({
  children,
}: {
  readonly children: ReactNode;
}): Promise<ReactNode> {
  const locale = await getLocale();
  const copy = getAdminCopy(locale);

  return (
    <div className="mx-auto max-w-6xl space-y-8 py-8">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{copy.heading}</h1>
        <p className="max-w-2xl text-neutral-600">{copy.lead}</p>
        <AdminNav copy={copy} />
      </header>

      {children}

      <p className="text-sm text-neutral-500">
        <Link href="/app" className="font-medium text-neutral-900 underline">
          {copy.backToApp}
        </Link>
      </p>
    </div>
  );
}
