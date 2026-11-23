'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { formatPriority, type TaxonomyCopy } from '@/lib/taxonomy-copy';
import { priorityLabel, type TaxonomyCategory } from '@/lib/taxonomy';

export interface ProjectOption {
  readonly id: string;
  readonly name: string;
  readonly url: string;
}

interface Props {
  readonly locale: 'en' | 'ru';
  readonly copy: TaxonomyCopy;
  readonly projects: readonly ProjectOption[];
}

interface ErrorState {
  readonly code: string;
  readonly text: string;
}

/**
 * Клиентская часть /app/taxonomy: выбор проекта, список категорий, форма
 * добавления, кнопки вкл/выкл и удаления.
 *
 * Всё через fetch: нет других зависимостей, и клиент не зависит от серверных
 * API Next.js. Ошибки показываем баннером вверху списка, а не alert'ом: так
 * их видно при скриншоте и не блокируется ввод.
 */
export function TaxonomyClient({ copy, projects }: Props) {
  const [projectId, setProjectId] = useState<string>(projects[0]?.id ?? '');
  const [categories, setCategories] = useState<TaxonomyCategory[]>([]);
  const [error, setError] = useState<ErrorState | null>(null);
  const [busy, setBusy] = useState(false);

  // Поля формы добавления.
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('0');

  // Редактирование: id категории, чью форму мы сейчас показываем, и её поля.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPriority, setEditPriority] = useState('0');

  // «Изменение в списке видны сразу»: после любого мутационного запроса
  // перечитываем список. Единая функция — и для toggle, и для delete, и для
  // create, чтобы не дублировать сетку заголовков/колонн.
  const load = useCallback(
    async (pid: string) => {
      const res = await fetch(`/api/taxonomy?project=${encodeURIComponent(pid)}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        throw { status: res.status };
      }
      const data: { categories: TaxonomyCategory[] } = await res.json();
      setCategories(data.categories);
    },
    [],
  );

  useEffect(() => {
    if (projectId === '') {
      setCategories([]);
      return;
    }
    setError(null);
    void load(projectId).catch((err) => {
      const status = (err as { status?: number } | null)?.status;
      setError({
        code: status === 404 ? 'notFound' : 'unauthorized',
        text: status === 404 ? copy.errors.notFound : copy.errors.unauthorized,
      });
    });
  }, [projectId, load, copy]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        project: projectId,
        title,
      };
      if (slug.trim() !== '') {
        body.slug = slug.trim();
      }
      if (description.trim() !== '') {
        body.description = description.trim();
      }
      if (priority.trim() !== '' && priority !== '0') {
        body.priority = Number(priority);
      }
      const res = await fetch('/api/taxonomy', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}));
        const code = data.error ?? 'title';
        const text = copy.errors[code as keyof typeof copy.errors] ?? copy.errors.title;
        setError({ code, text });
        return;
      }
      setTitle('');
      setSlug('');
      setDescription('');
      setPriority('0');
      await load(projectId);
    } finally {
      setBusy(false);
    }
  };

  const toggleEnabled = async (category: TaxonomyCategory) => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/taxonomy/${category.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ enabled: !category.enabled }),
      });
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}));
        const code = data.error ?? 'notFound';
        setError({ code, text: copy.errors[code as keyof typeof copy.errors] ?? copy.errors.notFound });
        return;
      }
      await load(projectId);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (category: TaxonomyCategory) => {
    setEditingId(category.id);
    setEditTitle(category.title);
    setEditDescription(category.description ?? '');
    setEditPriority(String(category.priority));
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditTitle('');
    setEditDescription('');
    setEditPriority('0');
  };

  const saveEdit = async (category: TaxonomyCategory) => {
    setError(null);
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        title: editTitle,
        description: editDescription.trim() === '' ? null : editDescription.trim(),
        priority: Number(editPriority),
      };
      const res = await fetch(`/api/taxonomy/${category.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}));
        const code = data.error ?? 'notFound';
        setError({ code, text: copy.errors[code as keyof typeof copy.errors] ?? copy.errors.notFound });
        return;
      }
      cancelEdit();
      await load(projectId);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (category: TaxonomyCategory) => {
    if (!window.confirm(copy.deleteConfirm)) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/taxonomy/${category.id}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 204) {
        const data: { error?: string } = await res.json().catch(() => ({}));
        const code = data.error ?? 'notFound';
        setError({ code, text: copy.errors[code as keyof typeof copy.errors] ?? copy.errors.notFound });
        return;
      }
      await load(projectId);
    } finally {
      setBusy(false);
    }
  };

  const projectsList = useMemo(() => projects, [projects]);

  if (projectsList.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-sm text-neutral-500">
        {copy.projectsEmpty}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end gap-3">
        <label className="space-y-1 text-sm text-neutral-600">
          <span>{copy.projectLabel}</span>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="mt-1 block min-w-64 rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
          >
            {projectsList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.url}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error !== null ? (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-neutral-800">
          {error.text}
        </div>
      ) : null}

      <section className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">{copy.listHeading}</h2>
        {categories.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-sm text-neutral-500">
            {copy.listEmpty}
          </p>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
            {categories.map((c) =>
              editingId === c.id ? (
                <li key={c.id} className="space-y-4 p-4">
                  <h3 className="text-sm font-semibold text-neutral-700">
                    {copy.editHeading}: <span className="font-normal text-neutral-500">/{c.slug}</span>
                  </h3>
                  <label className="block space-y-1 text-sm text-neutral-600">
                    <span>{copy.titleLabel} *</span>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      minLength={2}
                      maxLength={80}
                      required
                      className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
                    />
                  </label>
                  <label className="block space-y-1 text-sm text-neutral-600">
                    <span>{copy.descriptionLabel}</span>
                    <textarea
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      maxLength={500}
                      rows={3}
                      className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
                    />
                  </label>
                  <label className="block space-y-1 text-sm text-neutral-600">
                    <span>{copy.priorityLabel}</span>
                    <input
                      type="number"
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value)}
                      min={-100}
                      max={100}
                      step={1}
                      className="mt-1 block w-32 rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void saveEdit(c)}
                      disabled={busy}
                      className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
                    >
                      {copy.editSaveCta}
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      disabled={busy}
                      className="rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                    >
                      {copy.editCancelCta}
                    </button>
                  </div>
                </li>
              ) : (
                <li key={c.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium text-neutral-900">{c.title}</span>
                      <span
                        className={
                          c.enabled
                            ? 'rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700'
                            : 'rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-500'
                        }
                      >
                        {c.enabled ? copy.statusEnabled : copy.statusDisabled}
                      </span>
                    </div>
                    <p className="truncate text-sm text-neutral-500">/{c.slug}</p>
                    {c.description !== null ? (
                      <p className="truncate text-sm text-neutral-500">{c.description}</p>
                    ) : null}
                  </div>
                  <span className="text-sm text-neutral-500">
                    {formatPriority(copy, priorityLabel(c.priority))}
                  </span>
                  <button
                    type="button"
                    onClick={() => startEdit(c)}
                    disabled={busy}
                    className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                  >
                    {copy.editCta}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleEnabled(c)}
                    disabled={busy}
                    className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                  >
                    {c.enabled ? copy.toggleEnabled : copy.toggleDisabled}
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(c)}
                    disabled={busy}
                    className="rounded-md border border-rose-200 bg-white px-3 py-1.5 text-sm text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    {copy.deleteCta}
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">{copy.formHeading}</h2>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 rounded-xl border border-neutral-200 p-6">
          <label className="block space-y-1 text-sm text-neutral-600">
            <span>{copy.titleLabel} *</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              minLength={2}
              maxLength={80}
              required
              placeholder={copy.titlePlaceholder}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
          </label>

          <label className="block space-y-1 text-sm text-neutral-600">
            <span>{copy.slugLabel}</span>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              maxLength={64}
              placeholder={copy.slugPlaceholder}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
            <span className="block text-xs text-neutral-400">{copy.slugHint}</span>
          </label>

          <label className="block space-y-1 text-sm text-neutral-600">
            <span>{copy.descriptionLabel}</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder={copy.descriptionPlaceholder}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
          </label>

          <label className="block space-y-1 text-sm text-neutral-600">
            <span>{copy.priorityLabel}</span>
            <input
              type="number"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              min={-100}
              max={100}
              step={1}
              className="mt-1 block w-32 rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
          >
            {copy.addCta}
          </button>
        </form>
      </section>
    </div>
  );
}
