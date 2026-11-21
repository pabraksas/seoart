/**
 * Одноразовые токены писем и токены сессий.
 *
 * Наружу (в ссылку письма и в cookie) отдаём случайную строку, в базу — только
 * её SHA-256. Утечка таблицы `sessions` или `email_tokens` не должна давать
 * готовый вход: зная хеш, токен не восстановить, а сравнивать в базе будем
 * именно хеш.
 */

import { createHash, randomBytes } from 'node:crypto';

/** 32 байта энтропии — 128 бит: перебор токена не рассматриваем всерьёз. */
const TOKEN_BYTES = 32;

/** Пара «токен для ссылки» и «хеш для базы». */
export interface GeneratedToken {
  readonly token: string;
  readonly hash: string;
}

/** SHA-256 токена в hex — именно это кладём в `token_hash`. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Новый токен: base64url не содержит `+ / =`, его безопасно вставлять в URL. */
export function generateToken(): GeneratedToken {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  return { token, hash: hashToken(token) };
}

/** Момент «через N часов» — срок жизни одноразового токена. */
export function hoursFromNow(hours: number): Date {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}
