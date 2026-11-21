import type { Metadata } from 'next';
import Link from 'next/link';

import { copy } from '@/lib/copy';
import { authCopy } from '@/lib/auth-copy';
import { param, type SearchParams } from '@/lib/search-params';

export const metadata: Metadata = {
  title: `${authCopy.verify.heading} · ${copy.product.name}`,
};

// Текст зависит от того, есть ли `?token=` в ссылке из письма.
export const instant = false;

/**
 * Страница по ссылке из письма. Сама проверка — GET /api/auth/verify, и
 * переход к нему делает человек кнопкой: токен одноразовый, а браузеры
 * умеют предвыбирать ссылки, так что подтверждение «на лету» сожгло бы его.
 */
export default async function VerifyPage({ searchParams }: { searchParams: SearchParams }) {
  const token = param((await searchParams).token);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{authCopy.verify.heading}</h1>
        <p className="text-neutral-600">
          {token === undefined ? authCopy.verify.lead : authCopy.verify.withTokenLead}
        </p>
      </section>

      {token === undefined ? (
        <p className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
          {authCopy.verify.tokenMissing}
        </p>
      ) : (
        <a
          href={`/api/auth/verify?token=${encodeURIComponent(token)}`}
          className="w-full rounded-md bg-neutral-900 px-5 py-2.5 text-center text-sm font-medium text-white hover:bg-neutral-700"
        >
          {authCopy.verify.confirmCta}
        </a>
      )}

      <p className="text-sm text-neutral-500">
        <Link href="/login" className="font-medium text-neutral-900 underline">
          {authCopy.verify.backToLogin}
        </Link>
      </p>
    </div>
  );
}
