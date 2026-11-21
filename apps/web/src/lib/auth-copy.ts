/**
 * Тексты входа, регистрации и сброса пароля.
 *
 * copy.ts на этом этапе не трогаем: он переезжает в словари отдельной задачей.
 * Язык тот же, что и во всём интерфейсе, — английский (продукт выходит на
 * англоязычный рынок).
 */

import { APP_ERROR_CODES, type AppErrorCode } from '@seobot/shared';

export const authCopy = {
  nav: {
    login: 'Log in',
    register: 'Create account',
    logout: 'Log out',
  },

  register: {
    heading: 'Create your account',
    lead: 'One account, one trial credit, no card. Confirm your email to start publishing.',
    emailLabel: 'Email',
    emailPlaceholder: 'you@example.com',
    passwordLabel: 'Password',
    passwordHint: 'At least 10 characters.',
    submit: 'Create account',
    mailHint: 'We send a confirmation link to your inbox — click it before logging in.',
    trouble: 'Already have an account?',
    signIn: 'Log in',
  },

  login: {
    heading: 'Log in',
    lead: 'Sessions last 30 days and live in an http-only cookie.',
    emailLabel: 'Email',
    passwordLabel: 'Password',
    submit: 'Log in',
    forgot: 'Forgot your password?',
    signUp: 'Create an account',
    verifiedBanner: 'Email confirmed. You can log in now.',
    registeredBanner: 'Account created. Check your inbox to confirm the email.',
    resetBanner: 'Password changed. Log in with the new one.',
  },

  verify: {
    heading: 'Confirm your email',
    lead: 'Open the link from our email to confirm your address.',
    withTokenLead: 'Your email is not confirmed yet. Use the button below to confirm it now.',
    confirmCta: 'Confirm email',
    tokenMissing:
      'This page has no token. Confirmation happens through the link in the email we sent when you registered.',
    backToLogin: 'Back to log in',
  },

  reset: {
    requestHeading: 'Reset your password',
    requestLead: 'We email a one-hour link that lets you set a new password.',
    emailLabel: 'Email',
    submit: 'Send reset link',
    backToLogin: 'Back to log in',
    confirmHeading: 'Choose a new password',
    confirmLead: 'The link below works once. After a reset every session is logged out.',
    newPasswordLabel: 'New password',
    passwordHint: 'At least 10 characters.',
    submitConfirm: 'Save new password',
    sentTitle: 'Check your email',
    sentBody: 'If an account exists for this address, the email is on its way.',
  },

  app: {
    heading: 'Welcome to your dashboard',
    lead: 'Projects, content plans and articles land here — this is the placeholder shell.',
    emailLabel: 'Signed in as',
    accountLabel: 'Account',
    creditsLabel: 'Credits',
    roleLabel: 'Role',
    adminLabel: 'Admin area',
    adminDenied: 'Your role does not open the admin area.',
  },

  admin: {
    heading: 'Admin',
    lead: 'Operator tools live here. Only the admin role gets past this door.',
    forbiddenTitle: 'Forbidden',
    forbiddenBody: 'You are logged in, but your role is not allowed to see this page.',
    backToApp: 'Back to the app',
  },
} as const;

/**
 * Подпись ошибки под кодом из `?error=`. Список замкнутый (APP_ERROR_CODES):
 * в URL мы никогда не пишем человеческий текст, поэтому и показать умеем
 * только то, что могли отправить.
 */
const ERROR_TEXT: Readonly<Partial<Record<AppErrorCode, string>>> = {
  validation_error: 'Some details are missing or incorrect. Check the fields and try again.',
  unauthorized: 'That email and password combination did not work.',
  forbidden: 'Your role is not allowed to do that.',
  not_found: 'We could not find what you were looking for.',
  conflict: 'An account with this email already exists.',
  rate_limited: 'Too many attempts. Try again in a minute.',
  external_service_error: 'Our email provider did not answer. Try again shortly.',
  internal_error: 'Something broke on our side. Try again shortly.',
};

/** Только код из замкнутого списка превращается в текст; всё остальное — null. */
export function authErrorText(raw: string | undefined): string | null {
  if (raw === undefined) {
    return null;
  }
  if (!(APP_ERROR_CODES as readonly string[]).includes(raw)) {
    return null;
  }
  return ERROR_TEXT[raw as AppErrorCode] ?? null;
}
