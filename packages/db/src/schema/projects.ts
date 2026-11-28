import {
  boolean,
  index,
  integer,
  pgTable,
  smallint,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { accounts } from './accounts';
import { timestamptz, timestamps } from './common';
import {
  ideaStatus,
  keywordIntent,
  keywordSource,
  projectMode,
  projectStatus,
} from './enums';

/** Сайт клиента: то, о чём агент пишет и куда публикует. */
export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    url: text('url').notNull(),
    language: text('language').notNull().default('en'),
    /** Выжимка о бренде, которую собирает шаг crawl и используют остальные. */
    brandSummary: text('brand_summary'),
    // Поля профиля сайта, которые заполняет человек (Settings → General &
    // Target Audience). Из них ideation берёт темы и углы подачи; пустое поле
    // — «не задано», агент опирается на brandSummary из краула.
    /** Коротко: что это за сайт и чем он полезен. */
    profileSummary: text('profile_summary'),
    /** О чём блог: влияет на выбор тем и заголовков сильнее остальных полей. */
    blogTheme: text('blog_theme'),
    /** Ключевые преимущества и выгоды продукта. */
    keyFeatures: text('key_features'),
    /** Как устроена оплата и тарифы. */
    pricingNotes: text('pricing_notes'),
    /** Вопросы и ответы о продукте, которые важно подсвечивать в статьях. */
    faqNotes: text('faq_notes'),
    /** Для кого пишем: аудитория, её задачи и язык разговора. */
    targetAudience: text('target_audience'),
    mode: projectMode('mode').notNull().default('review'),
    postsPerWeek: integer('posts_per_week').notNull().default(1),
    /**
     * Автопланирование: планировщик сам ставит проекту первый слот, если у него
     * `next_run_at` пуст. Выключенный флаг означает «расписание ведёт человек» —
     * такой проект стартует только от кнопки «Generate now».
     */
    autoSchedule: boolean('auto_schedule').notNull().default(true),
    /** 0 = воскресенье … 6 = суббота; null — день не задан. */
    preferredWeekday: smallint('preferred_weekday'),
    /** Час запуска в 24-часовом формате таймзоны проекта. */
    preferredHour: smallint('preferred_hour'),
    timezone: text('timezone').notNull().default('UTC'),
    status: projectStatus('status').notNull().default('new'),
    lastCrawlAt: timestamptz('last_crawl_at'),
    /** Плановый запуск пайплайна — по нему работает планировщик. */
    nextRunAt: timestamptz('next_run_at'),
    ...timestamps(),
  },
  (table) => [
    index('projects_account_id_idx').on(table.accountId),
    index('projects_next_run_at_idx').on(table.nextRunAt),
  ],
);

/** Страница сайта проекта, найденная краулером. */
export const projectPages = pgTable(
  'project_pages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    /** Путь относительно домена — он же ключ дедупликации. */
    path: text('path').notNull(),
    title: text('title'),
    description: text('description'),
    summary: text('summary'),
    /** Страница описывает продукт или услугу — лучший источник для брифа. */
    isKey: boolean('is_key').notNull().default(false),
    ...timestamps(),
  },
  (table) => [
    unique('project_pages_project_id_path_key').on(table.projectId, table.path),
  ],
);

/** Ключевой запрос, под который можно написать статью. */
export const keywords = pgTable(
  'keywords',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    phrase: text('phrase').notNull(),
    intent: keywordIntent('intent').notNull().default('informational'),
    source: keywordSource('source').notNull().default('manual'),
    priority: integer('priority').notNull().default(0),
    volume: integer('volume'),
    difficulty: integer('difficulty'),
    ...timestamps(),
  },
  (table) => [
    unique('keywords_project_id_phrase_key').on(
      table.projectId,
      table.phrase,
    ),
  ],
);

/** Идея статьи: связка «ключевик + угол подачи» в очереди на написание. */
export const ideas = pgTable(
  'ideas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    keywordId: uuid('keyword_id').references(() => keywords.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    /** Под каким углом раскрываем тему. */
    angle: text('angle'),
    priority: integer('priority').notNull().default(0),
    /** Ранее этого времени идея не берётся в работу. */
    notBefore: timestamptz('not_before'),
    status: ideaStatus('status').notNull().default('planned'),
    ...timestamps(),
  },
  (table) => [index('ideas_project_id_status_idx').on(table.projectId, table.status)],
);
