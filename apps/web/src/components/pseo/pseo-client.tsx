'use client';

import { useCallback, useEffect, useState } from 'react';

import { parseRows } from '@/lib/pseo';
import { pseoCopy, type PseoLocale } from '@/lib/pseo-copy';

interface Project {
  readonly id: string;
  readonly name: string;
}

interface Template {
  readonly id: string;
  readonly projectId: string;
  readonly name: string;
  readonly template: string;
  readonly rows: Array<Record<string, string>>;
  readonly createdAt: string;
}

export function PseoClient({ locale, projects }: { locale: PseoLocale; projects: Project[] }) {
  const copy = pseoCopy[locale];

  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [template, setTemplate] = useState('');
  const [rowsText, setRowsText] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/pseo/templates');
    if (!res.ok) {
      setError(copy.list.error);
      return;
    }
    const data = (await res.json()) as { templates: Template[] };
    setTemplates(data.templates);
  }, [copy.list.error]);

  useEffect(() => {
    void load();
  }, [load]);

  const createTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const rows = parseRows(rowsText) ?? [];
    const res = await fetch('/api/pseo/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId, name, template, rows }),
    });
    setBusy(false);
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? copy.list.error);
      return;
    }
    setName('');
    setTemplate('');
    setRowsText('');
    setMessage(copy.fields.created);
    await load();
  };

  const generate = async (id: string) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/pseo/templates/${id}/generate`, { method: 'POST' });
    setBusy(false);
    if (!res.ok) {
      setError(copy.list.error);
      return;
    }
    const data = (await res.json()) as { created: number };
    setMessage(copy.list.generated(data.created));
  };

  const remove = async (id: string) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/pseo/templates/${id}`, { method: 'DELETE' });
    setBusy(false);
    if (!res.ok) {
      setError(copy.list.error);
      return;
    }
    setMessage(copy.list.deleted);
    await load();
  };

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{copy.heading}</h1>
        <p className="max-w-2xl text-neutral-600">{copy.subheading}</p>
      </header>

      {error !== null ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {message !== null ? (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {message}
        </p>
      ) : null}

      <section className="max-w-2xl space-y-4 rounded-xl border border-neutral-200 p-6">
        <h2 className="text-lg font-medium">{copy.newTemplate}</h2>
        <form onSubmit={createTemplate} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-sm text-neutral-700">{copy.fields.name}</span>
            <input
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-500 focus:outline-none"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={copy.fields.namePlaceholder}
              required
            />
          </label>

          <label className="block space-y-1">
            <span className="text-sm text-neutral-700">{copy.fields.project}</span>
            <select
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-500 focus:outline-none"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-sm text-neutral-700">{copy.fields.template}</span>
            <textarea
              className="min-h-32 w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-sm focus:border-neutral-500 focus:outline-none"
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              placeholder={copy.fields.templatePlaceholder}
              required
            />
            <span className="text-xs text-neutral-500">{copy.hints.placeholders}</span>
          </label>

          <label className="block space-y-1">
            <span className="text-sm text-neutral-700">{copy.fields.rows}</span>
            <textarea
              className="min-h-24 w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-sm focus:border-neutral-500 focus:outline-none"
              value={rowsText}
              onChange={(e) => setRowsText(e.target.value)}
              placeholder={copy.fields.rowsPlaceholder}
            />
            <span className="text-xs text-neutral-500">{copy.hints.rowsFormat}</span>
          </label>

          <button
            type="submit"
            disabled={busy || projectId === ''}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {copy.fields.create}
          </button>
        </form>
      </section>

      <section className="space-y-4">
        {templates === null ? (
          <p className="text-sm text-neutral-500">…</p>
        ) : templates.length === 0 ? (
          <p className="text-sm text-neutral-500">{copy.list.empty}</p>
        ) : (
          <ul className="space-y-4">
            {templates.map((t) => (
              <li key={t.id} className="rounded-xl border border-neutral-200 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-neutral-900">{t.name}</p>
                    <p className="text-sm text-neutral-500">{copy.list.rows(t.rows.length)}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => generate(t.id)}
                      className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:opacity-50"
                    >
                      {copy.list.generate}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => remove(t.id)}
                      className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm text-neutral-700 transition hover:border-neutral-500 disabled:opacity-50"
                    >
                      {copy.list.delete}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
