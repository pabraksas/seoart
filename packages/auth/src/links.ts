/**
 * Ссылки в письмах. Маршруты знает только это место: письмо, проверка токена
 * и будущие тесты ссылаются на одну и ту же сборку URL, иначе «ссылка из
 * письма» и «обработчик ссылки» разъедутся.
 */

import { getEnv } from '@seobot/shared';

/** APP_URL без завершающего слэша, чтобы не получалось «//verify». */
function appUrl(): string {
  return getEnv().APP_URL.replace(/\/$/, '');
}

/** Ссылка подтверждения email. */
export function verificationLink(token: string): string {
  return `${appUrl()}/verify?token=${token}`;
}

/** Ссылка сброса пароля. */
export function passwordResetLink(token: string): string {
  return `${appUrl()}/reset-password?token=${token}`;
}
