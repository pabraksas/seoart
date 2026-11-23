import type { Metadata } from 'next';

import { getDb } from '@seobot/db';
import { getDictionary, getLocale } from '@/lib/i18n';

import { getTaxonomyCopy } from '@/lib/taxonomy-copy';
import { requireActor } from '@/lib/session';
import { TaxonomyClient } from './taxonomy-client';

export async function generateMetadata(): Promise<Metadata> {
  const dictionary = await getDictionary();
  return { title: `Taxonomy · ${dictionary.product.name}` };
}

export const instant = false;

/**
 * Кабинет: категории блога (Taxonomy).
 *
 * Страница — серверная: берёт актора, локаль, список проектов. Клиентская
 * часть (выбор проекта, таблица, форма) — в `TaxonomyClient`, работает
 * только через `/api/taxonomy` fetch'ами.
 */
export default async function TaxonomyPage() {
  const actor = await requireActor();
  const locale = await getLocale();
  const copy = getTaxonomyCopy(locale);

  const rows: Array<{ id: string; name: string; url: string }> = await getDb().$client`
    SELECT id, name, url
    FROM projects
    WHERE account_id = ${actor.account.id}
    ORDER BY created_at DESC
  `;

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{copy.heading}</h1>
        <p className="max-w-2xl text-neutral-600">{copy.lead}</p>
      </section>

      <TaxonomyClient locale={locale} copy={copy} projects={rows} />
    </div>
  );
}
