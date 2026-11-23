import { boolean, integer, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { timestamps } from './common';
import { taxonomySource } from './enums';
import { projects } from './projects';

/**
 * Категория (тема) блога проекта: управляет тем, о чём пишет агент
 * и какие заголовки ему разрешены. Slug — часть URL категории,
 * уникальная в рамках проекта.
 */
export const taxonomyCategories = pgTable(
  'taxonomy_categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    slug: text('slug').notNull(),
    description: text('description'),
    enabled: boolean('enabled').notNull().default(true),
    source: taxonomySource('source').notNull().default('generated'),
    priority: integer('priority').notNull().default(0),
    ...timestamps(),
  },
  (table) => [
    unique('taxonomy_categories_project_id_slug_key').on(
      table.projectId,
      table.slug,
    ),
  ],
);
