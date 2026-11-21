import type { Metadata } from 'next';
import Link from 'next/link';

import { PASSWORD_MIN_LENGTH } from '@seobot/shared';
import { Alert, AuthForm, AuthShell, Field, SubmitButton } from '@/components/auth-form';
import { authErrorText, getDictionary } from '@/lib/i18n';
import { param, type SearchParams } from '@/lib/search-params';

export async function generateMetadata({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}): Promise<Metadata> {
  const dictionary = await getDictionary(await searchParams);
  return { title: `${dictionary.auth.register.heading} · ${dictionary.product.name}` };
}

// Отказ route handler'а приходит сюда как `?error=<code>` — страницу отдаём
// на каждый запрос, иначе подпись ошибки не появится вовсе.
export const instant = false;

export default async function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const dictionary = await getDictionary(query);
  const error = authErrorText(dictionary, param(query.error));

  return (
    <AuthShell title={dictionary.auth.register.heading} lead={dictionary.auth.register.lead}>
      {error === null ? null : <Alert tone="error">{error}</Alert>}

      <AuthForm action="/api/auth/register">
        <Field
          name="email"
          type="email"
          label={dictionary.auth.register.emailLabel}
          placeholder={dictionary.auth.register.emailPlaceholder}
          autoComplete="email"
        />
        <Field
          name="password"
          type="password"
          label={dictionary.auth.register.passwordLabel}
          hint={dictionary.auth.register.passwordHint}
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
        />
        <SubmitButton label={dictionary.auth.register.submit} />
      </AuthForm>

      <p className="text-sm text-neutral-600">{dictionary.auth.register.mailHint}</p>

      <p className="text-sm text-neutral-500">
        {dictionary.auth.register.trouble}{' '}
        <Link href="/login" className="font-medium text-neutral-900 underline">
          {dictionary.auth.register.signIn}
        </Link>
      </p>
    </AuthShell>
  );
}
