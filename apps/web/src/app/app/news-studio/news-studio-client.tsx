'use client';

import { useState } from 'react';

import type { NewsStudioCopy } from '@/lib/news-copy';

interface NewsArticleItem {
  readonly id: string;
  readonly projectId: string;
  readonly title: string;
  readonly status: string;
  readonly createdAt: string;
}

interface ProjectItem {
  readonly id: string;
  readonly name: string;
}

interface QueuedResult {
  readonly id: string;
  readonly title: string;
  readonly storyUrl: string;
}

interface Props {
  readonly initial: NewsArticleItem[];
  readonly projects: ProjectItem[];
  readonly copy: NewsStudioCopy;
}

export function NewsStudioClient({ initial, projects, copy }: Props) {
  const [articles] = useState<NewsArticleItem[]>(initial);
  const [projectId, setProjectId] = useState<string>(projects[0]?.id ?? '');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState<QueuedResult | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setQueued(null);
    if (projectId === '') {
      setError(copy.errors.project);
      setBusy(false);
      return;
    }
    try {
      const res = await fetch('/api/news', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          projectId,
          query: query.trim() === '' ? undefined : query.trim(),
        }),
      });
      const data: { id?: string; title?: string; storyUrl?: string; error?: string } =
        await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(errorTextFor(data.error ?? 'invalid_body', copy));
        return;
      }
      if (data.id !== undefined && data.title !== undefined && data.storyUrl !== undefined) {
        setQueued({ id: data.id, title: data.title, storyUrl: data.storyUrl });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5">
        <label className="block space-y-1 text-sm text-neutral-600">
          <span className="font-medium text-neutral-800">{copy.projectLabel}</span>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            required
            className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>

        <label className="block space-y-1 text-sm text-neutral-600">
          <span className="font-medium text-neutral-800">{copy.queryLabel}</span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.queryPlaceholder}
            maxLength={500}
            className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
          />
        </label>

        {error !== null ? (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
          </div>
        ) : null}

        {queued !== null ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-1">
            <p>
              {copy.queuedTitle}{' '}
              <span className="font-medium">{queued.title}</span>
            </p>
            <a className="break-all text-emerald-800 underline" href={queued.storyUrl} target="_blank" rel="noreferrer">
              {queued.storyUrl}
            </a>
            <p className="text-emerald-700">{copy.queuedHint}</p>
          </div>
        ) : null}

        <div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
          >
            {busy ? copy.findingCta : copy.findCta}
          </button>
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-neutral-800">{copy.newsListTitle}</h2>

        {articles.length === 0 ? (
          <p className="text-sm text-neutral-500">{copy.newsEmpty}</p>
        ) : (
          <ul className="space-y-2">
            {articles.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4">
                <div className="min-w-0 space-y-1">
                  <p className="break-words text-sm font-medium text-neutral-900">{a.title}</p>
                  <p className="text-xs text-neutral-400">
                    <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-700">{a.status}</span>
                    {' · '}
                    <time dateTime={a.createdAt}>{a.createdAt}</time>
                  </p>
                </div>
                <a
                  className="shrink-0 rounded-md border border-neutral-300 px-3 py-1 text-xs hover:bg-neutral-50"
                  href={`/app/articles/${a.id}`}
                >
                  {copy.editorLink}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Код ошибки API → текст из словаря. */
function errorTextFor(code: string, copy: NewsStudioCopy): string {
  if (code in copy.errors) {
    return copy.errors[code as keyof NewsStudioCopy['errors']];
  }
  return copy.errorBanner;
}
