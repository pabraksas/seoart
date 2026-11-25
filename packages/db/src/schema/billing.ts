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
  /**
   * Денежный бюджет периода в долларах: сколько реально стоит нам прогон
   * статей клиента, пока тариф считается оплаченным. По умолчанию равен
   * `price_usd` (см. миграцию 0008): $49 тарифа → $49 расходов на LLM.
   * Отдельная колонка, а не `price_usd`, потому что наценка (`CLIENT_MARKUP_PERCENT`)
   * делает цену для клиента выше нашей себестоимости, и бюджет — именно про
   * себестоимость: его меняют независимо от прайса.
   */
  budgetUsd: numeric('budget_usd', { precision: 10, scale: 2 })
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
  /**
   * Денежный бюджет, выданный на этом периоде. `NULL` — подписка до появления
   * бюджетов (исторические строки): тогда берут `plans.budget_usd`. Как и
   * `credits_snapshot`, снимок защищает историю от правок тарифной сетки:
   * изменив бюджет Growth, уже оплаченный период мы не трогаем.
   */
  budgetSnapshot: numeric('budget_snapshot', { precision: 10, scale: 2 }),
  ...timestamps(),
});
