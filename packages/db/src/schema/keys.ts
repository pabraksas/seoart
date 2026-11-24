import { sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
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

/**
 * Попытка доставки события на webhook.
 *
 * Один webhook — несколько строк: каждая попытка (retry) — отдельная строка.
 * `ok` — итог последней попытки для этого (webhook, article, event).
 * Секреты здесь не живут — только результат: статус, ошибка, число попыток.
 */
export const webhookDeliveries = pgTable(
  'webhook_deliveries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    webhookId: uuid('webhook_id')
      .notNull()
      .references(() => webhooks.id, { onDelete: 'cascade' }),
    /** Статья, публикация которой вызвала доставку. */
    articleId: uuid('article_id').notNull(),
    /** Событие, например 'article.published'. */
    event: text('event').notNull(),
    /** Куда шло: адрес webhook'а (может измениться при редактировании). */
    requestUrl: text('request_url').notNull(),
    /** HTTP-статус ответа; null — сеть упала и ответа не было. */
    responseStatus: integer('response_status'),
    /** Успех последней попытки (2xx). */
    ok: boolean('ok').notNull().default(false),
    /** Текст ошибки последней неудачной попытки; null — всё ок. */
    error: text('error'),
    /** Сколько попыток потрачено (1..3). */
    attempts: integer('attempts').notNull().default(1),
    ...timestamps(),
  },
  (table) => [index('webhook_deliveries_webhook_id_idx').on(table.webhookId)],
);
