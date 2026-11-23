import Link from 'next/link';

import { TOOL_SLUGS, toolsCopy, localeFromParam } from '@/lib/tools-copy';
import { type SearchParams } from '@/lib/search-params';

export default async function ToolsPage({ searchParams }: { searchParams: SearchParams }) {
  const locale = localeFromParam(await searchParams);
  const copy = toolsCopy[locale];

  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight">{copy.heading}</h1>
        <p className="max-w-2xl text-lg text-neutral-600">{copy.subheading}</p>
      </header>

      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {TOOL_SLUGS.map((slug) => {
          const tool = copy.tools[slug];
          return (
            <li key={slug}>
              <Link
                href={`/tools/${slug}`}
                className="block h-full rounded-lg border border-neutral-200 p-6 transition hover:border-neutral-400"
              >
                <h2 className="font-medium text-neutral-900">{tool.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-neutral-600">{tool.short}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
