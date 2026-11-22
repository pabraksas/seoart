/**
 * Выпуск ключа публичного API.
 *
 * Полная строка ключа рождается здесь и существует ровно до ответа POST /api/keys —
 * дальше в БД попадает только SHA-256 хэш (переиспользуем `hashApiKey` из
 * `api-key.ts`, чтобы не дублировать алгоритм) и короткий отображаемый префикс.
 *
 * Чистые функции: без сети и БД, чтобы покрыть юнит-тестами.
 */

import { randomBytes } from 'node:crypto';
import { hashApiKey } from './api-key';

/** Префикс, с которого начинается каждый выданный ключ. */
export const API_KEY_PREFIX = 'sb_live_';

/** Сколько случайных символов идёт после префикса: 32 hex-символа = 128 бит. */
const RANDOM_BYTES = 16;

/** Отображаемый префикс для списка: первые 12 символов ключа. */
export const DISPLAY_PREFIX_LENGTH = 12;

/** Границы длины имени ключа: короче 3 или длиннее 60 — не принимаем. */
export const KEY_NAME_MIN_LENGTH = 3;
export const KEY_NAME_MAX_LENGTH = 60;

/** Сгенерированный ключ и то, что из него уйдёт в БД и интерфейс. */
export interface IssuedKey {
  /** Полный ключ — показывается клиенту один раз, при создании. */
  key: string;
  /** SHA-256 хэш в hex — то, что ищем в колонке `api_keys.hash`. */
  hash: string;
  /** Первые 12 символов ключа — показываем в списке, чтобы отличить ключи. */
  prefix: string;
}

/**
 * Выдаёт новый ключ: `sb_live_` + 32 hex-символа из `randomBytes(16)`.
 *
 * `randomBytes` — криптографически стойкий генератор из node:crypto,
 * 16 байт = 32 hex-символа = 128 бит энтропии, этого достаточно.
 */
export function generateApiKey(): IssuedKey {
  const randomPart = randomBytes(RANDOM_BYTES).toString('hex');
  const key = API_KEY_PREFIX + randomPart;
  return {
    key,
    hash: hashApiKey(key),
    prefix: key.slice(0, DISPLAY_PREFIX_LENGTH),
  };
}

/**
 * Валидация имени ключа: 3..60 символов после `trim()`.
 * Возвращает `true`, если имя приемлемо, иначе `false`.
 */
export function isValidKeyName(name: string): boolean {
  const trimmed = name.trim();
  return (
    trimmed.length >= KEY_NAME_MIN_LENGTH && trimmed.length <= KEY_NAME_MAX_LENGTH
  );
}
