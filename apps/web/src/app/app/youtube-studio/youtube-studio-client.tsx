'use client';

import { useState } from 'react';

import type { YoutubeCopy } from '@/lib/youtube-copy';

interface HeadlineItem {
  readonly id: string;
  readonly projectId: string;
  readonly articleId: string | null;
  readonly title: string;
  readonly angle: string | null;
  readonly source: string;
  readonly scheduledFor: string | null;
  readonly status: string;
  readonly createdAt: string;
}

interface ProjectItem {
  readonly id: string;
  readonly name: string;
}

interface PreparedResult {
  readonly id: string;
  readonly title: string;
  readonly hasTranscript: boolean;
}

interface Props {
  readonly initial: HeadlineItem[];
  readonly projects: ProjectItem[];
  readonly copy: YoutubeCopy;
}

export function YoutubeStudioClient({ initial, projects, copy }: Props) {
  const [headlines, setHeadlines] = useState<HeadlineItem[]>(initial);
  const [projectId, setProjectId] = useState<string>(projects[0]?.id ?? '');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PreparedResult | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (projectId === '') {
      setError(copy.errors.project);
      return;
    }
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/youtube/prepare', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ projectId, videoUrl: url.trim() }),
      });
      const data: { id?: string; title?: string; hasTranscript?: boolean; error?: string } =
        await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(errorTextFor(data.error ?? 'video_url', copy));
        return;
      }
      if (data.id !== undefined && data.title !== undefined && data.hasTranscript !== undefined) {
        setResult({ id: data.id, title: data.title, hasTranscript: data.hasTranscript });
        // Свежий headline с source='api' — наверх списка.
        setHeadlines((current) => [
          {
            id: data.id!,
            projectId,
            articleId: null,
            title: data.title!,
            angle: null,
            source: 'api',
            scheduledFor: new Date().toISOString(),
            status: 'planned',
            createdAt: new Date().toISOString(),
          },
          ...current,
        ]);
        setUrl('');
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
          <span className="font-medium text-neutral-800">{copy.urlLabel}</span>
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={copy.urlPlaceholder}
            className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
          />
        </label>

        {error !== null ? (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
          </div>
        ) : null}

        {result !== null ? (
          <div className="space-y-1 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <p>
              {copy.successTitle}
              <span className="font-medium">{result.title}</span>
            </p>
            <p className="text-emerald-700">
              {result.hasTranscript ? copy.subtitlesYes : copy.subtitlesNo}
            </p>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={busy || url.trim() === ''}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? copy.queueingCta : copy.queueCta}
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-neutral-900">{copy.recentTitle}</h2>
        {headlines.length === 0 ? (
          <p className="text-sm text-neutral-500">{copy.emptyList}</p>
        ) : (
          <ul className="space-y-2">
            {headlines.map((h) => (
              <li key={h.id} className="rounded-xl border border-neutral-200 bg-white p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium text-neutral-900">{h.title}</span>
                  <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
                    {copy.sourceApi}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function errorTextFor(code: string, copy: YoutubeCopy): string {
  return copy.errors[code as keyof YoutubeCopy['errors']] ?? copy.errors.video_url;
}
