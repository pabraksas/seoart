import { sql } from 'drizzle-orm';
import { boolean, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { accounts } from './accounts';
import { timestamptz, timestamps } from './common';
import { projects } from './projects';

/**
 * Ключ публичного API аккаунта.
 * prefix показываем в интерфейсе, чтобы понять, какой это ключ; сам ключ
 * хранится только хэшем, поэтому утечка таблицы не даёт рабочего доступа.
 */
export const apiKeys = pgTable('api_keys', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id')
    .notNull()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  prefix: text('prefix').notNull(),
  hash: text('hash').notNull().unique(),
  lastUsedAt: timestamptz('last_used_at'),
  /** Не null — ключ отозван, но история запросов по нему остаётся. */
  revokedAt: timestamptz('revoked_at'),
  ...timestamps(),
});

/** Webhook проекта: событие пайплайна уходит на адрес клиента. */
export const webhooks = pgTable('webhooks', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  url: text('url').notNull(),
  /** Секрет подписи HMAC полезной нагрузки. */
  secret: text('secret').notNull(),
  /** Список событий, например ['article.published']. */
  events: jsonb('events')
    .notNull()
    .default(sql`'[]'::jsonb`),
  isActive: boolean('is_active').notNull().default(true),
  ...timestamps(),
});
