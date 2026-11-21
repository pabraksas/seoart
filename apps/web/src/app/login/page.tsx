import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';

import { copy } from '@/lib/copy';
import { Alert, AuthForm, AuthShell, Field, SubmitButton } from '@/components/auth-form';
import { authCopy, authErrorText } from '@/lib/auth-copy';
import { param, type SearchParams } from '@/lib/search-params';

export const metadata: Metadata = {
  title: `${authCopy.login.heading} · ${copy.product.name}`,
};

// Баннеры собираются из `?error=` и флагов письма: ответ зависит от запроса.
export const instant = false;

/**
 * Плашки над формой входа. Отвечаем только на наши флаги: `?verified=1`,
 * `?registered=1`, `?reset=1` ставят route handler'ы, `?error=<code>` — отказ.
 */
function banners(query: Record<string, string | string[] | undefined>): ReactNode[] {
  const items: ReactNode[] = [];

  if (param(query.verified) === '1') {
    items.push(
      <Alert key="verified" tone="success">
        {authCopy.login.verifiedBanner}
      </Alert>,
    );
  }
  if (param(query.registered) === '1') {
    items.push(
      <Alert key="registered" tone="success">
        {authCopy.login.registeredBanner}
      </Alert>,
    );
  }
  if (param(query.reset) === '1') {
    items.push(
      <Alert key="reset" tone="success">
        {authCopy.login.resetBanner}
      </Alert>,
    );
  }

  const error = authErrorText(param(query.error));
  if (error !== null) {
    items.push(
      <Alert key="error" tone="error">
        {error}
      </Alert>,
    );
  }

  return items;
}

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const messages = banners(query);

  return (
    <AuthShell title={authCopy.login.heading} lead={authCopy.login.lead}>
      {messages.length === 0 ? null : <div className="space-y-3">{messages}</div>}

      <AuthForm action="/api/auth/login">
        <Field
          name="email"
          type="email"
          label={authCopy.login.emailLabel}
          placeholder={authCopy.register.emailPlaceholder}
          autoComplete="email"
        />
        <Field
          name="password"
          type="password"
          label={authCopy.login.passwordLabel}
          autoComplete="current-password"
        />
        <SubmitButton label={authCopy.login.submit} />
      </AuthForm>

      <div className="space-y-2 text-sm text-neutral-500">
        <p>
          <Link href="/reset-password" className="font-medium text-neutral-900 underline">
            {authCopy.login.forgot}
          </Link>
        </p>
        <p>
          <Link href="/register" className="font-medium text-neutral-900 underline">
            {authCopy.login.signUp}
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
