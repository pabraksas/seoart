/**
 * 404 раздела `/news`: сюда приводит `notFound()` из `/news/<slug>` —
 * неизвестный адрес, битый slug или черновик.
 *
 * Отдельный файл нужен, чтобы гость остался в разделе: текст из словаря `news`
 * и ссылка на список новостей, а не дефолтная страница Next.js.
 */

import type { Metadata } from 'next';
import Link from 'next/link';

import { getDictionary } from '@/lib/i18n';

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const dictionary = await getDictionary();
  return { title: `${dictionary.news.notFoundHeading} · ${dictionary.product.name}` };
}

export default async function NewsNotFound() {
  const dictionary = await getDictionary();
  const copy = dictionary.news;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight">{copy.notFoundHeading}</h1>
      <p className="max-w-2xl text-lg text-neutral-600">{copy.notFoundText}</p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/news"
          className="inline-block rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 hover:text-neutral-900"
        >
          {`← ${copy.backToList}`}
        </Link>
        <Link
          href="/"
          className="inline-block rounded-md px-3 py-1.5 text-sm text-neutral-500 underline hover:text-neutral-900"
        >
          {copy.backHome}
        </Link>
      </div>
    </div>
  );
}
