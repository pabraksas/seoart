import { boolean, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { timestamps } from './common';
import { linkHubSource } from './enums';
import { projects } from './projects';

/**
 * Страница сайта клиента, доступная для внутренних ссылок (Link Hub).
 * Отличается от project_pages тем, что это управляемый клиентом список
 * целей: включение/выключение, ключевость, dofollow/nofollow.
 */
export const linkHubPages = pgTable(
  'link_hub_pages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    /** Путь относительно домена — ключ дедупликации, как в project_pages. */
    path: text('path').notNull(),
    title: text('title'),
    description: text('description'),
    enabled: boolean('enabled').notNull().default(true),
    /** Ключевая страница — лучший кандидат для ссылки. */
    isKey: boolean('is_key').notNull().default(false),
    /** Разрешена ли ссылка: dofollow (true) или nofollow (false). */
    dofollow: boolean('dofollow').notNull().default(true),
    source: linkHubSource('source').notNull().default('manual'),
    ...timestamps(),
  },
  (table) => [
    unique('link_hub_pages_project_id_path_key').on(
      table.projectId,
      table.path,
    ),
  ],
);
