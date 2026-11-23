import { pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { timestamptz, timestamps } from './common';
import { headlineSource, headlineStatus } from './enums';
import { articles } from './articles';
import { projects } from './projects';

/**
 * Headline — заголовок будущей статьи: ручной (Manual Article),
 * из Headlines API клиента или сгенерированный. Связан со статьёй
 * необязательно: до того, как статья создана, article_id = null.
 */
export const headlines = pgTable(
  'headlines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    articleId: uuid('article_id').references(() => articles.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    /** Угол подачи, если задан. */
    angle: text('angle'),
    source: headlineSource('source').notNull().default('manual'),
    /** Когда headline должен стать статьёй (scheduled API). */
    scheduledFor: timestamptz('scheduled_for'),
    status: headlineStatus('status').notNull().default('planned'),
    ...timestamps(),
  },
);
