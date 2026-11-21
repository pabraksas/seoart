import type { LegalPageCopy } from '@/lib/copy';

/** Юридическая страница: заголовок, подводка и абзацы. Используется для terms и privacy. */
export function LegalPage({ page }: { page: LegalPageCopy }) {
  return (
    <article className="max-w-2xl space-y-6">
      <h1 className="text-4xl font-semibold tracking-tight">{page.heading}</h1>
      <p className="text-lg text-neutral-600">{page.lead}</p>
      <div className="space-y-4 leading-relaxed text-neutral-700">
        {page.paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
    </article>
  );
}
