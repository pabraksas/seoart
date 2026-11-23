import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ToolClient } from '@/components/tools/ToolClient';
import { TOOL_SLUGS, toolsCopy, localeFromParam, type ToolSlug } from '@/lib/tools-copy';
import { type SearchParams } from '@/lib/search-params';

export default async function ToolPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const locale = localeFromParam(await searchParams);
  const copy = toolsCopy[locale];

  if (!TOOL_SLUGS.includes(slug as ToolSlug)) {
    notFound();
  }

  const tool = copy.tools[slug as ToolSlug];

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <p className="text-sm text-neutral-500">
          <Link href="/tools" className="underline hover:text-neutral-900">
            {copy.heading}
          </Link>
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">{tool.title}</h1>
        <p className="max-w-2xl text-neutral-600">{tool.description}</p>
      </header>

      <section className="max-w-2xl">
        <h2 className="mb-4 text-lg font-medium">{tool.formTitle}</h2>
        <ToolClient
          slug={slug}
          fields={tool.fields}
          runLabel={tool.runLabel}
          resultLabel={tool.resultLabel}
          disclaimer={tool.disclaimer}
        />
      </section>
    </div>
  );
}
