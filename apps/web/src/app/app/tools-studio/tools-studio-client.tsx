'use client';

import { useState } from 'react';

import type { ToolStudioCopy } from '@/lib/tool-copy';
import { slugify } from '@/lib/tool-builder';

interface ToolRow {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly kind: string;
  readonly config: unknown;
  readonly isPublic: boolean;
  readonly createdAt: string;
}

interface FieldRow {
  name: string;
  label: string;
  type: 'text' | 'number';
}

interface Props {
  readonly initial: ToolRow[];
  readonly copy: ToolStudioCopy;
}

/**
 * /app/tools-studio: форма создания + список (publish/unpublish/delete).
 * Всё через REST /api/custom-tools — компонент не знает про БД.
 */
export function ToolsStudioClient({ initial, copy }: Props) {
  const [tools, setTools] = useState<ToolRow[]>(initial);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<'text' | 'number' | 'calculator'>('calculator');
  const [fields, setFields] = useState<FieldRow[]>([
    { name: 'a', label: 'A', type: 'number' },
  ]);
  const [formula, setFormula] = useState('a * 2');
  const [template, setTemplate] = useState('{a}');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function postJson(url: string, init: RequestInit): Promise<Response> {
    return await fetch(url, {
      ...init,
      headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
    });
  }

  async function onCreate(): Promise<void> {
    setBusy(true);
    setError(null);
    const body: Record<string, unknown> = { title, description, kind, fields };
    if (kind === 'text') body.template = template;
    else body.formula = formula;
    const res = await postJson('/api/custom-tools', { method: 'POST', body: JSON.stringify(body) });
    setBusy(false);
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? 'error');
      return;
    }
    // Успех: перечитываем список.
    const listRes = await postJson('/api/custom-tools', { method: 'GET' });
    if (listRes.ok) {
      const data = (await listRes.json()) as { tools?: ToolRow[] };
      if (Array.isArray(data.tools)) setTools(data.tools);
    }
    setTitle('');
    setDescription('');
  }

  async function onTogglePublish(row: ToolRow): Promise<void> {
    const res = await postJson(`/api/custom-tools/${row.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isPublic: !row.isPublic }),
    });
    if (res.ok) {
      const data = (await res.json()) as { tool?: ToolRow };
      if (data.tool) {
        setTools((prev) => prev.map((t) => (t.id === row.id ? data.tool as ToolRow : t)));
      }
    }
  }

  async function onDelete(row: ToolRow): Promise<void> {
    if (!window.confirm(`${copy.deleteCta}: ${row.title}?`)) return;
    const res = await fetch(`/api/custom-tools/${row.id}`, { method: 'DELETE' });
    if (res.ok) {
      setTools((prev) => prev.filter((t) => t.id !== row.id));
    }
  }

  function updateField(i: number, patch: Partial<FieldRow>): void {
    setFields((prev) => prev.map((f, idx) => (idx === i ? { ...f, ...patch } : f)));
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">{copy.heading}</h1>
      <p className="mt-1 text-sm text-neutral-500">{copy.lead}</p>

      {/* Форма создания */}
      <section className="mt-8 rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-base font-medium text-neutral-900">{copy.createTitle}</h2>

        <label className="mt-4 block text-sm text-neutral-600">
          {copy.nameLabel}
          <input
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-500 focus:outline-none"
            value={title}
            placeholder={copy.namePlaceholder}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>

        <label className="mt-3 block text-sm text-neutral-600">
          {copy.descLabel}
          <input
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-500 focus:outline-none"
            value={description}
            placeholder={copy.descPlaceholder}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        <label className="mt-3 block text-sm text-neutral-600">
          {copy.kindLabel}
          <select
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
            value={kind}
            onChange={(e) => setKind(e.target.value as 'text' | 'number' | 'calculator')}
          >
            <option value="text">{copy.kindText}</option>
            <option value="number">{copy.kindNumber}</option>
            <option value="calculator">{copy.kindCalculator}</option>
          </select>
        </label>

        {/* Поля */}
        <div className="mt-4">
          <div className="text-sm font-medium text-neutral-700">{copy.fieldsTitle}</div>
          <div className="mt-2 space-y-2">
            {fields.map((f, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_90px_auto] gap-2">
                <input
                  className="rounded border border-neutral-300 px-2 py-1.5 text-sm"
                  placeholder={copy.fieldPlaceholder}
                  value={f.name}
                  onChange={(e) => updateField(i, { name: e.target.value })}
                />
                <input
                  className="rounded border border-neutral-300 px-2 py-1.5 text-sm"
                  placeholder={copy.fieldLabelPlaceholder}
                  value={f.label}
                  onChange={(e) => updateField(i, { label: e.target.value })}
                />
                <select
                  className="rounded border border-neutral-300 px-2 py-1.5 text-sm"
                  value={f.type}
                  onChange={(e) => updateField(i, { type: e.target.value as 'text' | 'number' })}
                >
                  <option value="text">text</option>
                  <option value="number">number</option>
                </select>
                <button
                  type="button"
                  className="rounded border border-neutral-300 px-2 py-1.5 text-xs text-neutral-600 hover:bg-neutral-50"
                  onClick={() => setFields((prev) => prev.filter((_, idx) => idx !== i))}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="mt-2 rounded border border-dashed border-neutral-300 px-3 py-1.5 text-xs text-neutral-600 hover:bg-neutral-50"
            onClick={() =>
              setFields((prev) => [
                ...prev,
                { name: `f${prev.length + 1}`, label: `Field ${prev.length + 1}`, type: 'text' },
              ])
            }
          >
            + {copy.fieldAdd}
          </button>
        </div>

        {/* Формула или шаблон */}
        {kind === 'text' ? (
          <label className="mt-4 block text-sm text-neutral-600">
            {copy.templateLabel}
            <textarea
              className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
              rows={3}
              value={template}
              placeholder={copy.templatePlaceholder}
              onChange={(e) => setTemplate(e.target.value)}
            />
          </label>
        ) : (
          <label className="mt-4 block text-sm text-neutral-600">
            {copy.formulaLabel}
            <input
              className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
              value={formula}
              placeholder={copy.formulaPlaceholder}
              onChange={(e) => setFormula(e.target.value)}
            />
          </label>
        )}

        {error !== null && (
          <p className="mt-3 text-sm text-red-600">
            {copy.errors[error] ?? error} <span className="text-neutral-400">({slugify(title || 'x')})</span>
          </p>
        )}

        <button
          type="button"
          className="mt-4 rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          disabled={busy}
          onClick={() => void onCreate()}
        >
          {busy ? copy.creatingCta : copy.createCta}
        </button>
      </section>

      {/* Список */}
      <section className="mt-8">
        <h2 className="text-base font-medium text-neutral-900">{tools.length}</h2>
        {tools.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">{copy.emptyList}</p>
        ) : (
          <ul className="mt-2 divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
            {tools.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-neutral-900">{t.title}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${
                        t.isPublic
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-neutral-100 text-neutral-500'
                      }`}
                    >
                      {t.isPublic ? copy.publicBadge : copy.privateBadge}
                    </span>
                  </div>
                  <div className="truncate text-xs text-neutral-400">
                    /tools/{t.slug} · {t.kind}
                  </div>
                </div>
                <a
                  href={`/tools/${t.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-neutral-500 underline-offset-2 hover:underline"
                >
                  {copy.publicLinkLabel}
                </a>
                <button
                  type="button"
                  className="rounded border border-neutral-300 px-2.5 py-1 text-xs text-neutral-700 hover:bg-neutral-50"
                  onClick={() => void onTogglePublish(t)}
                >
                  {t.isPublic ? copy.unpublishCta : copy.publishCta}
                </button>
                <button
                  type="button"
                  className="rounded border border-red-200 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50"
                  onClick={() => void onDelete(t)}
                >
                  {copy.deleteCta}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
