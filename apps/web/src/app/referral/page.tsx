/**
 * `/referral` — витрина реферальной программы: «пригласи друга, кредиты получают
 * оба».
 *
 * Честно о статусе: самой программы ещё нет — выдача кодов, учёт приглашений и
 * награды кредитами это этап P5 плана parity (`docs/design/seobot-parity-plan.md`).
 * Поэтому на странице нет ни одной суммы, а над формой висит плашка «начислений
 * пока нет». Работает сегодня ровно то, что можно сделать без бэкенда: собрать
 * ссылку `APP_URL/register?ref=<код>`, скопировать её и проверить формат кода.
 *
 * Сам интерактив живёт в `invite-panel.tsx`: буфер обмена и состояние полей
 * существуют только в браузере, серверной части про них знать нечего.
 */

import type { Metadata } from 'next';
import Link from 'next/link';

import { getEnv } from '@seobot/shared';
import { getDictionary } from '@/lib/i18n';
import { param, type SearchParams } from '@/lib/search-params';

import { InvitePanel } from './invite-panel';

// Страница читает `?ref=` и cookie локали, поэтому отдаётся на каждый запрос:
// заготовки для неё нет, а Next иначе ругается на доступ к URL-данным вне
// `<Suspense>` (instant-shell-url-data).
export const instant = false;

export async function generateMetadata({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}): Promise<Metadata> {
  const dictionary = await getDictionary(await searchParams);
  return {
    title: `${dictionary.referral.heading} · ${dictionary.product.name}`,
    description: dictionary.referral.subheading,
  };
}

/**
 * Основа пригласительной ссылки: `APP_URL` без хвостового слэша плюс путь
 * регистрации. Код дописывает клиент — его набирает человек, и он же приходит
 * из `?ref=`.
 */
function registerUrlPrefix(): string {
  const appUrl = getEnv().APP_URL;
  const base = appUrl.endsWith('/') ? appUrl.slice(0, -1) : appUrl;
  return `${base}/register?ref=`;
}

export default async function ReferralPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  const query = await searchParams;
  const dictionary = await getDictionary(query);
  const copy = dictionary.referral;
  // Пришли по чужой ссылке: код уже в URL. Показываем его в поле — человек
  // видит, с чем он пришёл, и может отправить такую же ссылку дальше.
  const initialCode = param(query.ref) ?? '';

  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <h1 className="text-4xl font-semibold tracking-tight">{copy.heading}</h1>
        <p className="max-w-2xl text-lg text-neutral-600">{copy.subheading}</p>
      </header>

      <p className="max-w-2xl rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900">
        {copy.notice}
      </p>

      <InvitePanel
        copy={copy}
        registerUrlPrefix={registerUrlPrefix()}
        initialCode={initialCode}
      />

      <section className="space-y-6" aria-labelledby="referral-how">
        <h2 id="referral-how" className="text-2xl font-semibold tracking-tight">
          {copy.howHeading}
        </h2>
        <ol className="grid gap-6 sm:grid-cols-3">
          {copy.how.map((step) => (
            <li key={step.title} className="rounded-lg border border-neutral-200 p-6">
              <h3 className="font-medium">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="flex flex-wrap gap-6 text-sm">
        <Link href="/faq" className="font-medium text-neutral-900 underline">
          {copy.faqCta}
        </Link>
        <Link href="/" className="text-neutral-600 hover:text-neutral-900">
          {copy.backHome}
        </Link>
      </div>
    </div>
  );
}
