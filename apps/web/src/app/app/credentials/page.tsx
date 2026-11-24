import type { Metadata } from 'next';

import { getDb } from '@seobot/db';
import { getLocale } from '@/lib/i18n';
import { getCredentialCopy } from '@/lib/credential-copy';
import { requireActor } from '@/lib/session';

import { CredentialsClient } from './credentials-client';

/** Строка credential_vault для передачи в клиент. Секретов нет. */
interface Row {
  id: string;
  provider: string;
  name: string;
  scopes: unknown;
  revoked_at: Date | string | null;
  created_at: Date | string;
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const copy = getCredentialCopy(locale);
  return { title: copy.heading };
}

// Данные зависят от cookie и от состояния БД — страница за каждый запрос.
export const instant = false;

/**
 * /app/credentials — список секретов интеграций, форма добавления, отзыв.
 *
 * Секрет показывается один раз — при вводе в форму; дальше в списке только
 * метаданные (provider, name, scopes, revokedAt).
 */
export default async function CredentialsPage(): Promise<React.ReactNode> {
  const actor = await requireActor();
  const locale = await getLocale();
  const copy = getCredentialCopy(locale);

  const db = getDb();
  const rows: Row[] = await db.$client`
    SELECT id, provider, name, scopes, revoked_at, created_at
    FROM credential_vault
    WHERE account_id = ${actor.account.id}
    ORDER BY created_at DESC, id DESC
  `;

  const list = rows.map((row) => ({
    id: row.id,
    provider: row.provider,
    name: row.name,
    scopes: Array.isArray(row.scopes) ? (row.scopes as string[]) : [],
    revokedAt: row.revoked_at === null ? null : new Date(row.revoked_at).toISOString(),
    createdAt: new Date(row.created_at).toISOString(),
  }));

  return (
    <div className="mx-auto max-w-3xl space-y-8 py-8">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{copy.heading}</h1>
        <p className="max-w-2xl text-neutral-600">{copy.lead}</p>
      </header>

      <CredentialsClient initial={list} copy={copy} />
    </div>
  );
}
