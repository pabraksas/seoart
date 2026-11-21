import type { Metadata } from 'next';
import Link from 'next/link';

import { copy } from '@/lib/copy';
import { PASSWORD_MIN_LENGTH } from '@seobot/shared';
import { Alert, AuthForm, AuthShell, Field, SubmitButton } from '@/components/auth-form';
import { authCopy, authErrorText } from '@/lib/auth-copy';
import { param, type SearchParams } from '@/lib/search-params';

export const metadata: Metadata = {
  title: `${authCopy.register.heading} · ${copy.product.name}`,
};

// Отказ route handler'а приходит сюда как `?error=<code>` — страницу отдаём
// на каждый запрос, иначе подпись ошибки не появится вовсе.
export const instant = false;

export default async function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  const error = authErrorText(param((await searchParams).error));

  return (
    <AuthShell title={authCopy.register.heading} lead={authCopy.register.lead}>
      {error === null ? null : <Alert tone="error">{error}</Alert>}

      <AuthForm action="/api/auth/register">
        <Field
          name="email"
          type="email"
          label={authCopy.register.emailLabel}
          placeholder={authCopy.register.emailPlaceholder}
          autoComplete="email"
        />
        <Field
          name="password"
          type="password"
          label={authCopy.register.passwordLabel}
          hint={authCopy.register.passwordHint}
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
        />
        <SubmitButton label={authCopy.register.submit} />
      </AuthForm>

      <p className="text-sm text-neutral-600">{authCopy.register.mailHint}</p>

      <p className="text-sm text-neutral-500">
        {authCopy.register.trouble}{' '}
        <Link href="/login" className="font-medium text-neutral-900 underline">
          {authCopy.register.signIn}
        </Link>
      </p>
    </AuthShell>
  );
}
