import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { accounts } from './accounts';
import { articles } from './articles';
import { timestamptz, timestamps } from './common';
import { creditReason, subscriptionStatus } from './enums';

/**
 * Тарифная сетка. id — человекочитаемый slug ('free'), он же ключ подписки,
 * поэтому primary key текстовый, а не uuid.
 */
export const plans = pgTable('plans', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  priceUsd: numeric('price_usd', { precision: 10, scale: 2 })
    .notNull()
    .default(sql`0`),
  creditsPerPeriod: integer('credits_per_period').notNull(),
  maxProjects: integer('max_projects').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  ...timestamps(),
});

/**
 * Движок кредитов: гранулярный журнал списаний и начислений.
 * Сальдо аккаунта лежит в accounts.credits, здесь — история для разборов.
 */
export const creditTransactions = pgTable(
  'credit_transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    delta: integer('delta').notNull(),
    reason: creditReason('reason').notNull(),
    articleId: uuid('article_id').references(() => articles.id, {
      onDelete: 'set null',
    }),
    ...timestamps(),
  },
  (table) => [
    index('credit_transactions_account_id_created_at_idx').on(
      table.accountId,
      table.createdAt,
    ),
  ],
);

/**
 * Подписка в платёжном провайдере.
 * credits_snapshot фиксирует, сколько кредитов дал тариф на этом периоде:
 * смена тарифной сетки не должна переписывать историю (раздел 7, инварианты).
 */
export const subscriptions = pgTable('subscriptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id')
    .notNull()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(),
  providerRef: text('provider_ref').notNull().unique(),
  planId: text('plan_id').references(() => plans.id, { onDelete: 'set null' }),
  status: subscriptionStatus('status').notNull().default('incomplete'),
  currentPeriodEnd: timestamptz('current_period_end'),
  creditsSnapshot: integer('credits_snapshot'),
  ...timestamps(),
});
