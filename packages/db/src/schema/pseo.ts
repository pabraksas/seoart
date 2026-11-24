import { index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { accounts } from './accounts';
import { timestamps } from './common';
import { projects } from './projects';

/**
 * Шаблон pSEO-страницы: текст с плейсхолдерами `{{column}}` и строки данных.
 *
 * Каждая строка данных превращается генерацией в отдельную статью проекта
 * (`articles.is_manual = true`, статус `ready`); сама страница — это шаблон,
 * в который подставлены значения строки.
 */
export const pseoTemplates = pgTable(
  'pseo_templates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    /** Название шаблона — как его видит человек в списке. */
    name: text('name').notNull(),
    /** Текст страницы с плейсхолдерами вида `{{city}}`. */
    template: text('template').notNull(),
    /** Строки данных: массив объектов с ключами-плейсхолдерами. */
    rows: jsonb('rows').notNull().default([]),
    /**
     * `active` — доступен к генерации; `disabled` — скрыт из генерации,
     * но сохраняется с историей.
     */
    status: text('status').notNull().default('active'),
    ...timestamps(),
  },
  (table) => [
    index('pseo_templates_account_id_idx').on(table.accountId),
    index('pseo_templates_project_id_idx').on(table.projectId),
  ],
);
