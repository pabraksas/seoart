import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { accounts, users } from './accounts';
import { articles } from './articles';
import { timestamptz, timestamps } from './common';
import {
  billingTransactionKind,
  billingTransactionSource,
  billingTransactionStatus,
  creditReason,
  subscriptionStatus,
} from './enums';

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

/**
 * Транзакция биллинга: что именно и за какие деньги мы должны выдать, и выданы
 * ли уже эти деньги.
 *
 * Это не журнал списаний (`credit_transactions` — про движение кредитов) и не
 * подписка: здесь живёт «заявка на выдачу» вместе с её судьбой. Причина —
 * webhook-событие, которое мы не сумели привязать к аккаунту, или ручная
 * заявка, раньше исчезала вместе с процессом: после перезапуска не оставалось
 * ни следа, ни способа вспомнить, что клиенту были должны.
 *
 * `external_id` — `id` события провайдера. Уникальность по нему и есть
 * идемпотентность, переживающая перезапуск: повторная доставка того же
 * события находит строку и не начисляет кредиты второй раз.
 *
 * `account_id` намеренно nullable: событие, которое не удалось привязать ни к
 * `metadata.account_id`, ни к известной подписке, обязано остаться видимым
 * (`status = 'pending'`), а не пропасть — иначе «клиент заплатил, а денег нет»
 * становится невидимой проблемой.
 */
export const billingTransactions = pgTable(
  'billing_transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'cascade' }),
    kind: billingTransactionKind('kind').notNull(),
    planId: text('plan_id').references(() => plans.id, { onDelete: 'set null' }),
    /** Кредиты к выдаче; `NULL` — транзакция про период, а не про кредиты. */
    credits: integer('credits'),
    /** Сколько денег за это заплатили (или заплатят), numeric(10,2). */
    amountUsd: numeric('amount_usd', { precision: 10, scale: 2 }),
    /** Конец оплаченного периода — то же, что `subscriptions.current_period_end`. */
    periodEnd: timestamptz('period_end'),
    /** `id` события провайдера: ключ идемпотентности доставки. */
    externalId: text('external_id').unique(),
    /** Id подписки у провайдера (или `manual_tx_<id>` для ручных). */
    providerRef: text('provider_ref'),
    status: billingTransactionStatus('status').notNull().default('pending'),
    source: billingTransactionSource('source').notNull().default('manual'),
    /** Комментарий оператора или причина отказа. */
    reason: text('reason'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    completedAt: timestamptz('completed_at'),
    completedByUserId: uuid('completed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    ...timestamps(),
  },
  (table) => [
    index('billing_transactions_account_id_created_at_idx').on(
      table.accountId,
      table.createdAt,
    ),
    index('billing_transactions_status_idx').on(table.status),
  ],
);

/**
 * Что сделал админ и над чем: план, лицензия, транзакция.
 *
 * Отдельная таблица, а не колонка в `billing_transactions`: аудиту нужны и
 * правки тарифной сетки, и перенос даты лицензии — у них нет своей
 * транзакции биллинга. `payload` — jsonb, чтобы не плодить колонки под каждую
 * команду: здесь важен факт «кто, когда, над чем», а не форма записи.
 */
export const adminActions = pgTable(
  'admin_actions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorUserId: uuid('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    /** Id объекта текстом: цели бывают разных типов, в том числе без uuid. */
    targetId: text('target_id').notNull(),
    payload: jsonb('payload').notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (table) => [
    index('admin_actions_created_at_idx').on(table.createdAt),
    index('admin_actions_target_idx').on(table.targetType, table.targetId),
  ],
);
