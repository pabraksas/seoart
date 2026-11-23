import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { timestamptz, timestamps } from './common';
import { articleStatus } from './enums';
import { ideas, projects } from './projects';

/**
 * Статья проекта. Slug не меняется после создания (инвариант раздела 7):
 * перегенерация даёт новую article_version с тем же slug.
 */
export const articles = pgTable(
  'articles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    /** Уникальность (project_id, idea_id) делает повторный запуск идемпотентным. */
    ideaId: uuid('idea_id').references(() => ideas.id, {
      onDelete: 'set null',
    }),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    status: articleStatus('status').notNull().default('planned'),
    /**
     * Указатель на текущую версию. Foreign key здесь сознательно нет:
     * articles -> article_versions -> articles получился бы цикл,
     * и его нельзя было бы разорвать ни удалением, ни порядком миграций.
     */
    currentVersionId: uuid('current_version_id'),
    coverPath: text('cover_path'),
    publishedAt: timestamptz('published_at'),
    /** Статья-новость: короткая, без глубокой генерации. */
    isNews: boolean('is_news').notNull().default(false),
    /** Ручная статья: создана человеком, без списания кредита. */
    isManual: boolean('is_manual').notNull().default(false),
    /** Причина отказа от статьи (decline) в режиме review. */
    declineReason: text('decline_reason'),
    /** Заголовок, назначенный клиентом вручную вместо сгенерированного. */
    customHeadline: text('custom_headline'),
    error: text('error'),
    ...timestamps(),
  },
  (table) => [
    unique('articles_project_id_slug_key').on(table.projectId, table.slug),
    unique('articles_project_id_idea_id_key').on(table.projectId, table.ideaId),
  ],
);

/**
 * Версия статьи. История полная: откат и сравнение — выбором другой версии.
 */
export const articleVersions = pgTable(
  'article_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    articleId: uuid('article_id')
      .notNull()
      .references(() => articles.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    markdown: text('markdown'),
    html: text('html'),
    /** План статьи: разделы с тезисами, целевая длина, интенты. */
    outline: jsonb('outline'),
    metaTitle: text('meta_title'),
    metaDescription: text('meta_description'),
    metaKeywords: text('meta_keywords'),
    readingTime: integer('reading_time'),
    ...timestamps(),
  },
  (table) => [
    unique('article_versions_article_id_version_key').on(
      table.articleId,
      table.version,
    ),
  ],
);
