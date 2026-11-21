import type { LegalCopy } from '@/lib/i18n';

/** Юридическая страница: заголовок, подводка и абзацы. Используется для terms и privacy. */
export function LegalPage({ page }: { readonly page: LegalCopy }) {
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
