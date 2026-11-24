import { boolean, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { accounts } from './accounts';
import { timestamptz } from './common';

/**
 * Пользовательский SEO-мини-инструмент (этап P4).
 *
 * Владелец — аккаунт (`account_id`): инструмент виден в /app/tools-studio
 * и при публикации доступен всем по `slug`. `slug` уникален по всей базе —
 * публичная страница /tools/<slug> не знает, чей это инструмент, только его
 * публичность.
 *
 * `kind` — тип результата:
 *   - `text`        — шаблон с подстановками `{name}`;
 *   - `calculator`  — формула из чисел и операций + - * / с именами полей;
 *   - `number`      — отдельный числовой вывод (подмножество calculator).
 *
 * `config` — jsonb: `{ fields: [{ name, label, type }], formula?: string, template?: string }`.
 * Тип поля: `text` | `number`.
 */
export const customTools = pgTable(
  'custom_tools',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    kind: text('kind').notNull(),
    config: jsonb('config').notNull(),
    isPublic: boolean('is_public').notNull().default(false),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (table) => [index('custom_tools_account_id_idx').on(table.accountId)],
);
