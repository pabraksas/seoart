import { index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { plans } from './billing';
import { timestamptz, timestamps } from './common';
import { emailTokenKind, userRole } from './enums';

/**
 * Клиент: владелец проектов, кредитов и подписки.
 * Все права проверяются по account_id (раздел 7 дизайна).
 */
export const accounts = pgTable('accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  planId: text('plan_id').references(() => plans.id, { onDelete: 'set null' }),
  credits: integer('credits').notNull().default(0),
  trialUsedAt: timestamptz('trial_used_at'),
  ...timestamps(),
});

/** Учётная запись человека. Один пользователь принадлежит одному аккаунту. */
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id')
    .notNull()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRole('role').notNull().default('owner'),
  emailVerifiedAt: timestamptz('email_verified_at'),
  ...timestamps(),
});

/**
 * Сессия входа. Храним не сам токен, а его хэш: утечка таблицы
 * не должна давать доступ к аккаунтам.
 */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamptz('expires_at').notNull(),
    ...timestamps(),
  },
  (table) => [index('sessions_token_hash_idx').on(table.tokenHash)],
);

/** Одноразовые токены писем: подтверждение почты и сброс пароля. */
export const emailTokens = pgTable(
  'email_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: emailTokenKind('kind').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamptz('expires_at').notNull(),
    usedAt: timestamptz('used_at'),
    ...timestamps(),
  },
  (table) => [index('email_tokens_token_hash_idx').on(table.tokenHash)],
);
