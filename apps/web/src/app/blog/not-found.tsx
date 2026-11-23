/**
 * 404 раздела `/blog`: сюда App Router приводит `notFound()` из
 * `/blog/<slug>` — неизвестный адрес, битый slug или черновик.
 *
 * Файл лежит внутри сегмента, поэтому текст берём из словаря `blog`, а не из
 * корневой страницы 404: человек остаётся в разделе и видит ссылку на список.
 */

import type { Metadata } from 'next';
import Link from 'next/link';

import { getDictionary } from '@/lib/i18n';

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const dictionary = await getDictionary();
  return { title: `${dictionary.blog.notFoundHeading} · ${dictionary.product.name}` };
}

export default async function BlogNotFound() {
  const dictionary = await getDictionary();
  const copy = dictionary.blog;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight">{copy.notFoundHeading}</h1>
      <p className="max-w-2xl text-lg text-neutral-600">{copy.notFoundText}</p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/blog"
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
