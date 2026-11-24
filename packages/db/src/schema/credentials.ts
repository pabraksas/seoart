import { index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { accounts } from './accounts';
import { timestamptz, timestamps } from './common';

/**
 * Секрет интеграции (CMS, GSC и т.п.) в шифрованном виде.
 *
 * `secret` наружу никогда не отдаётся: список API содержит только
 * метаданные (provider, name, scopes, revoked_at). Расшифровка —
 * server-side, по явным потребностям (пока их нет).
 *
 * Шифр — AES-256-GCM: iv (12 байт), auth_tag (16 байт) и ciphertext
 * хранятся отдельно, base64. Ключ — `CREDENTIAL_ENCRYPTION_KEY` (hex 32 байта)
 * либо sha256(SESSION_SECRET).
 *
 * Отзыв — мягкий: `revoked_at` ставится, строка не удаляется.
 * Аудит действий — отдельная таблица `credential_audit`.
 */
export const credentialVault = pgTable(
  'credential_vault',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    name: text('name').notNull(),
    /** Ciphertext, base64. */
    encryptedSecret: text('encrypted_secret').notNull(),
    /** GCM IV (12 байт), base64. */
    iv: text('iv').notNull(),
    /** GCM auth tag (16 байт), base64. */
    authTag: text('auth_tag').notNull(),
    /** Список скоупов/прав интеграции; '[]' по умолчанию. */
    scopes: jsonb('scopes').notNull().default([]),
    /** Ставится при отзыве; NULL — активен. */
    revokedAt: timestamptz('revoked_at'),
    ...timestamps(),
  },
  (table) => [
    index('credential_vault_account_id_idx').on(table.accountId),
    index('credential_vault_account_provider_idx').on(table.accountId, table.provider),
  ],
);

/**
 * Аудит действий над credential'ом: created, revoked.
 *
 * Строки не удаляются никогда: это история, не состояние.
 * `credential_id` cascade: отзыв/удаление vault'а не оставляет осиротевших
 * записей (хотя vault'ы мы не удаляем — только отзывать).
 */
export const credentialAudit = pgTable(
  'credential_audit',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    credentialId: uuid('credential_id')
      .notNull()
      .references(() => credentialVault.id, { onDelete: 'cascade' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (table) => [
    index('credential_audit_credential_id_idx').on(table.credentialId),
    index('credential_audit_account_id_idx').on(table.accountId),
  ],
);
