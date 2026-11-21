import type { Metadata } from 'next';
import Link from 'next/link';

import { copy } from '@/lib/copy';
import { PASSWORD_MIN_LENGTH } from '@seobot/shared';
import { Alert, AuthForm, AuthShell, Field, HiddenField, SubmitButton } from '@/components/auth-form';
import { authCopy, authErrorText } from '@/lib/auth-copy';
import { param, type SearchParams } from '@/lib/search-params';

export const metadata: Metadata = {
  title: `${authCopy.reset.requestHeading} · ${copy.product.name}`,
};

// Режим страницы (просить email или новый пароль) диктует `?token=`.
export const instant = false;

/** Ссылка на вход — одна на оба режима страницы. */
function BackToLogin() {
  return (
    <p className="text-sm text-neutral-500">
      <Link href="/login" className="font-medium text-neutral-900 underline">
        {authCopy.reset.backToLogin}
      </Link>
    </p>
  );
}

/**
 * Один экран и два его состояния: с `?token=` просим новый пароль, без него —
 * email. Формулировка ответа намеренно одна и та же: «письмо отправлено» по
 * любому адресу, иначе страница стала бы проверкой «есть такой аккаунт».
 */
export default async function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const token = param(query.token);
  const error = authErrorText(param(query.error));

  if (token !== undefined) {
    return (
      <AuthShell title={authCopy.reset.confirmHeading} lead={authCopy.reset.confirmLead}>
        {error === null ? null : <Alert tone="error">{error}</Alert>}

        <AuthForm action="/api/auth/reset-confirm">
          <HiddenField name="token" value={token} />
          <Field
            name="password"
            type="password"
            label={authCopy.reset.newPasswordLabel}
            hint={authCopy.reset.passwordHint}
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
          />
          <SubmitButton label={authCopy.reset.submitConfirm} />
        </AuthForm>

        <p className="text-sm text-neutral-600">{authCopy.reset.sentBody}</p>
        <BackToLogin />
      </AuthShell>
    );
  }

  if (param(query.sent) === '1') {
    return (
      <AuthShell title={authCopy.reset.sentTitle} lead={authCopy.reset.sentBody}>
        <Alert tone="success">{authCopy.reset.sentBody}</Alert>
        <BackToLogin />
      </AuthShell>
    );
  }

  return (
    <AuthShell title={authCopy.reset.requestHeading} lead={authCopy.reset.requestLead}>
      {error === null ? null : <Alert tone="error">{error}</Alert>}

      <AuthForm action="/api/auth/reset-request">
        <Field
          name="email"
          type="email"
          label={authCopy.reset.emailLabel}
          placeholder={authCopy.register.emailPlaceholder}
          autoComplete="email"
        />
        <SubmitButton label={authCopy.reset.submit} />
      </AuthForm>

      <p className="text-sm text-neutral-600">{authCopy.reset.sentBody}</p>
      <BackToLogin />
    </AuthShell>
  );
}
