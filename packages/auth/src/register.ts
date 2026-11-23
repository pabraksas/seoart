/**
 * Регистрация: один шаг «аккаунт + пользователь-владелец + пробный кредит».
 *
 * Правило из раздела 9 дизайна: trial — 1 кредит без карты, но email обязан
 * подтверждаться, поэтому верификационный токен выпускаем сразу в той же
 * транзакции. Письмо отправляем уже после коммита: почта может лежать,
 * а зарегистрированный аккаунт не должен исчезать из-за SMTP.
 */

import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { sendVerificationEmail, VERIFICATION_TTL_HOURS } from '@seobot/agents';
import { accounts, creditTransactions, emailTokens, users, type Db } from '@seobot/db';
import { AppError } from '@seobot/shared';
import { verificationLink } from './links';
import { assertPasswordPolicy, hashPassword } from './password';
import { generateToken, hoursFromNow } from './tokens';
import { emailSchema, parseInput, passwordSchema } from './validation';

/** Пробный кредит без карты (раздел 9 дизайна). */
export const TRIAL_CREDIT = 1;

/** Данные регистрации. `accountName` — отображаемое имя клиента. */
export interface RegisterInput {
  readonly email: string;
  readonly password: string;
  readonly accountName?: string;
}

/** Итог регистрации: id нужны вызывающему, чтобы поставить cookie или показать следующий шаг. */
export interface RegisteredAccount {
  readonly userId: string;
  readonly accountId: string;
}

const registerInputSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  accountName: z.string().min(1, { error: 'имя аккаунта не может быть пустым' }).optional(),
});

/** Имя аккаунта по умолчанию — домен почты: «acme.ru» для ivan@acme.ru. */
function emailDomain(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) {
    return email;
  }
  return email.slice(at + 1);
}

/** drizzle обязан вернуть ровно одну строку после вставки с returning. */
function insertedId(rows: readonly { readonly id: string }[], what: string): string {
  const row = rows[0];
  if (row === undefined) {
    throw new AppError('internal_error', `Не удалось создать ${what}`);
  }
  return row.id;
}

/**
 * Ошибка Postgres «уникальность нарушена» (SQLSTATE 23505). Приходит и сама,
 * и обёрнутая в cause — смотрим оба варианта.
 */
function isUniqueViolation(error: unknown): boolean {
  const candidates: readonly unknown[] = [
    error,
    error instanceof Error ? error.cause : undefined,
  ];
  return candidates.some(
    (candidate) =>
      typeof candidate === 'object' &&
      candidate !== null &&
      (candidate as { code?: unknown }).code === '23505',
  );
}

/**
 * Создаёт аккаунт, пользователя-владельца и пробный кредит.
 *
 * @throws AppError('validation_error') — кривой email или короткий пароль.
 * @throws AppError('conflict') — email уже занят.
 * @throws AppError('external_service_error') — письмо не ушло.
 */
/** Необязательные детали: origin запроса для ссылки в письме. */
export interface RegisterOptions {
  readonly origin?: string;
}

export async function registerAccount(
  db: Db,
  input: RegisterInput,
  options: RegisterOptions = {},
): Promise<RegisteredAccount> {
  const data = parseInput(registerInputSchema, input);
  assertPasswordPolicy(data.password);

  const email = data.email;
  const trimmedName = data.accountName?.trim() ?? '';
  const accountName = trimmedName === '' ? emailDomain(email) : trimmedName;

  // bcrypt считается ~250 мс: хешируем до транзакции, чтобы не держать её открытой.
  const passwordHash = await hashPassword(data.password);
  const verifyToken = generateToken();
  const tokenExpiresAt = hoursFromNow(VERIFICATION_TTL_HOURS);

  const created = await db
    .transaction(async (tx) => {
      const clash = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (clash[0] !== undefined) {
        throw new AppError('conflict', 'Аккаунт с таким email уже существует');
      }

      const accountRow = await tx
        .insert(accounts)
        .values({ name: accountName, credits: TRIAL_CREDIT })
        .returning({ id: accounts.id });
      const accountId = insertedId(accountRow, 'аккаунт');

      const userRow = await tx
        .insert(users)
        .values({ accountId, email, passwordHash, role: 'owner' })
        .returning({ id: users.id });
      const userId = insertedId(userRow, 'пользователя');

      await tx
        .insert(creditTransactions)
        .values({ accountId, delta: TRIAL_CREDIT, reason: 'grant' });
      await tx.insert(emailTokens).values({
        userId,
        kind: 'verify',
        tokenHash: verifyToken.hash,
        expiresAt: tokenExpiresAt,
      });

      return { userId, accountId };
    })
    .catch((error: unknown) => {
      if (isUniqueViolation(error)) {
        throw new AppError('conflict', 'Аккаунт с таким email уже существует');
      }
      throw error;
    });

  await sendVerificationEmail({
    to: email,
    link: verificationLink(verifyToken.token, options.origin),
  });
  return created;
}
