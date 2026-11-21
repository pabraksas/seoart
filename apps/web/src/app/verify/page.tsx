import type { Metadata } from 'next';
import Link from 'next/link';

import { getDictionary } from '@/lib/i18n';
import { param, type SearchParams } from '@/lib/search-params';

export async function generateMetadata({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}): Promise<Metadata> {
  const dictionary = await getDictionary(await searchParams);
  return { title: `${dictionary.auth.verify.heading} · ${dictionary.product.name}` };
}

// Текст зависит от того, есть ли `?token=` в ссылке из письма.
export const instant = false;

/**
 * Страница по ссылке из письма. Сама проверка — GET /api/auth/verify, и
 * переход к нему делает человек кнопкой: токен одноразовый, а браузеры
 * умеют предвыбирать ссылки, так что подтверждение «на лету» сожгло бы его.
 */
export default async function VerifyPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const dictionary = await getDictionary(query);
  const token = param(query.token);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{dictionary.auth.verify.heading}</h1>
        <p className="text-neutral-600">
          {token === undefined ? dictionary.auth.verify.lead : dictionary.auth.verify.withTokenLead}
        </p>
      </section>

      {token === undefined ? (
        <p className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
          {dictionary.auth.verify.tokenMissing}
        </p>
      ) : (
        <a
          href={`/api/auth/verify?token=${encodeURIComponent(token)}`}
          className="w-full rounded-md bg-neutral-900 px-5 py-2.5 text-center text-sm font-medium text-white hover:bg-neutral-700"
        >
          {dictionary.auth.verify.confirmCta}
        </a>
      )}

      <p className="text-sm text-neutral-500">
        <Link href="/login" className="font-medium text-neutral-900 underline">
          {dictionary.auth.verify.backToLogin}
        </Link>
      </p>
    </div>
  );
}
