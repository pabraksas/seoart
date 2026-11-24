'use client';

import { useCallback, useState } from 'react';

import {
  ANGLE_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  TITLE_MIN_LENGTH,
} from '@/lib/headlines';
import type { HeadlineCopy } from '@/lib/headline-copy';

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

interface Props {
  readonly initial: HeadlineItem[];
  readonly projects: ProjectItem[];
  readonly copy: HeadlineCopy;
}

interface FormState {
  projectId: string;
  title: string;
  angle: string;
  scheduledFor: string;
}

const EMPTY_FORM: FormState = { projectId: '', title: '', angle: '', scheduledFor: '' };

/** Подпись статуса из словаря. */
function statusLabel(copy: HeadlineCopy, status: string): string {
  if (status === 'used') {
    return copy.statusUsed;
  }
  if (status === 'skipped') {
    return copy.statusSkipped;
  }
  return copy.statusPlanned;
}

export function HeadlinesClient({ initial, projects, copy }: Props) {
  const [headlines, setHeadlines] = useState<HeadlineItem[]>(initial);
  const [filterProject, setFilterProject] = useState<string>('all');
  const [form, setForm] = useState<FormState>({
    ...EMPTY_FORM,
    projectId: projects[0]?.id ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editId, setEditId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<FormState>(EMPTY_FORM);
  const [editStatus, setEditStatus] = useState<string>('planned');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const visible =
    filterProject === 'all'
      ? headlines
      : headlines.filter((h) => h.projectId === filterProject);

  const setField = (key: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    if (form.projectId === '') {
      setError(copy.errorBanner);
      setBusy(false);
      return;
    }
    try {
      const res = await fetch('/api/headlines', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          projectId: form.projectId,
          title: form.title.trim(),
          angle: form.angle.trim() === '' ? undefined : form.angle.trim(),
          scheduledFor: form.scheduledFor.trim() === '' ? undefined : form.scheduledFor.trim(),
        }),
      });
      const data: { headline?: HeadlineItem; error?: string } = await res.json().catch(() => ({}));
      if (!res.ok) {
        const code = data.error ?? 'title_empty';
        setError(errorTextFor(code, copy));
        return;
      }
      if (data.headline !== undefined) {
        setHeadlines((current) => [data.headline!, ...current]);
      }
      setForm({ ...EMPTY_FORM, projectId: form.projectId });
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (item: HeadlineItem) => {
    setEditId(item.id);
    setEditForm({
      projectId: item.projectId,
      title: item.title,
      angle: item.angle ?? '',
      scheduledFor: item.scheduledFor ?? '',
    });
    setEditStatus(item.status);
    setEditError(null);
  };

  const cancelEdit = () => {
    setEditId(null);
    setEditError(null);
  };

  const handleSaveEdit = async () => {
    if (editId === null) {
      return;
    }
    setEditBusy(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/headlines/${encodeURIComponent(editId)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: editForm.title.trim(),
          angle: editForm.angle.trim() === '' ? null : editForm.angle.trim(),
          scheduledFor: editForm.scheduledFor.trim() === '' ? null : editForm.scheduledFor.trim(),
          status: editStatus,
        }),
      });
      const data: { headline?: HeadlineItem; error?: string } = await res.json().catch(() => ({}));
      if (!res.ok) {
        const code = data.error ?? 'title';
        setEditError(errorTextFor(code, copy));
        return;
      }
      if (data.headline !== undefined) {
        const updated = data.headline;
        setHeadlines((current) => current.map((h) => (h.id === updated.id ? updated : h)));
      }
      cancelEdit();
    } finally {
      setEditBusy(false);
    }
  };

  const handleDelete = useCallback(async (id: string) => {
    const res = await fetch(`/api/headlines/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      return;
    }
    setHeadlines((current) => current.filter((h) => h.id !== id));
    if (editId === id) {
      setEditId(null);
    }
  }, [editId]);

  return (
    <div className="space-y-8">
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
        <h2 className="text-lg font-semibold text-neutral-800">{copy.createTitle}</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1 text-sm text-neutral-600">
            <span className="font-medium text-neutral-800">{copy.projectLabel}</span>
            <select
              value={form.projectId}
              onChange={(e) => setField('projectId', e.target.value)}
              required
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-sm text-neutral-600">
            <span className="font-medium text-neutral-800">{copy.scheduledLabel}</span>
            <input
              type="datetime-local"
              value={form.scheduledFor}
              onChange={(e) => setField('scheduledFor', e.target.value)}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
          </label>
        </div>

        <p className="text-xs text-neutral-400">{copy.scheduledHint}</p>

        <label className="block space-y-1 text-sm text-neutral-600">
          <span className="font-medium text-neutral-800">{copy.titleLabel}</span>
          <input
            type="text"
            value={form.title}
            onChange={(e) => setField('title', e.target.value)}
            placeholder={copy.titlePlaceholder}
            minLength={TITLE_MIN_LENGTH}
            maxLength={TITLE_MAX_LENGTH}
            required
            className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
          />
        </label>

        <label className="block space-y-1 text-sm text-neutral-600">
          <span className="font-medium text-neutral-800">{copy.angleLabel}</span>
          <p className="text-xs text-neutral-400">{copy.angleHint}</p>
          <textarea
            value={form.angle}
            onChange={(e) => setField('angle', e.target.value)}
            placeholder={copy.anglePlaceholder}
            maxLength={ANGLE_MAX_LENGTH}
            rows={3}
            className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
          />
        </label>

        {error !== null ? (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
          </div>
        ) : null}

        <div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
          >
            {busy ? copy.creatingCta : copy.createCta}
          </button>
        </div>
      </form>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-neutral-800">{copy.heading}</h2>
          <label className="flex items-center gap-2 text-sm text-neutral-600">
            <span className="font-medium text-neutral-800">{copy.projectLabel}</span>
            <select
              value={filterProject}
              onChange={(e) => setFilterProject(e.target.value)}
              className="rounded-md border border-neutral-300 bg-white px-2 py-1 text-sm text-neutral-900"
            >
              <option value="all">{copy.projectAll}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
        </div>

        {visible.length === 0 ? (
          <p className="text-sm text-neutral-500">{copy.emptyList}</p>
        ) : (
          <ul className="space-y-2">
            {visible.map((h) => (
              <li key={h.id} className="rounded-xl border border-neutral-200 bg-white p-4 space-y-2">
                {editId === h.id ? (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-neutral-800">{copy.editTitle}</h3>
                    <label className="block space-y-1 text-sm text-neutral-600">
                      <span className="font-medium text-neutral-800">{copy.titleLabel}</span>
                      <input
                        type="text"
                        value={editForm.title}
                        onChange={(e) => setEditForm((c) => ({ ...c, title: e.target.value }))}
                        minLength={TITLE_MIN_LENGTH}
                        maxLength={TITLE_MAX_LENGTH}
                        required
                        className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
                      />
                    </label>
                    <label className="block space-y-1 text-sm text-neutral-600">
                      <span className="font-medium text-neutral-800">{copy.angleLabel}</span>
                      <textarea
                        value={editForm.angle}
                        onChange={(e) => setEditForm((c) => ({ ...c, angle: e.target.value }))}
                        maxLength={ANGLE_MAX_LENGTH}
                        rows={2}
                        className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
                      />
                    </label>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="block space-y-1 text-sm text-neutral-600">
                        <span className="font-medium text-neutral-800">{copy.scheduledLabel}</span>
                        <input
                          type="datetime-local"
                          value={editForm.scheduledFor}
                          onChange={(e) => setEditForm((c) => ({ ...c, scheduledFor: e.target.value }))}
                          className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
                        />
                      </label>
                      <label className="block space-y-1 text-sm text-neutral-600">
                        <span className="font-medium text-neutral-800">{copy.statusPlanned}</span>
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value)}
                          className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
                        >
                          <option value="planned">{copy.statusPlanned}</option>
                          <option value="used">{copy.statusUsed}</option>
                          <option value="skipped">{copy.statusSkipped}</option>
                        </select>
                      </label>
                    </div>

                    {editError !== null ? (
                      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                        {editError}
                      </div>
                    ) : null}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit()}
                        disabled={editBusy}
                        className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
                      >
                        {editBusy ? copy.savingCta : copy.saveCta}
                      </button>
                      <button
                        type="button"
                        onClick={cancelEdit}
                        disabled={editBusy}
                        className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs hover:bg-neutral-50 disabled:opacity-50"
                      >
                        {copy.deleteCta === 'Delete' ? 'Cancel' : 'Отмена'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <p className="break-words text-sm font-medium text-neutral-900">{h.title}</p>
                        {h.angle !== null ? (
                          <p className="whitespace-pre-wrap break-words text-xs text-neutral-500">{h.angle}</p>
                        ) : null}
                        <p className="text-xs text-neutral-400">
                          <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-700">{statusLabel(copy, h.status)}</span>
                          {' · '}
                          <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-800">{h.source}</span>
                          {h.scheduledFor !== null ? (
                            <>
                              {' · '}
                              <time dateTime={h.scheduledFor}>{h.scheduledFor}</time>
                            </>
                          ) : null}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(h)}
                          className="rounded-md border border-neutral-300 px-3 py-1 text-xs hover:bg-neutral-50"
                        >
                          {copy.editTitle}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(h.id)}
                          className="rounded-md border border-rose-200 px-3 py-1 text-xs text-rose-700 hover:bg-rose-50"
                        >
                          {copy.deleteCta}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Код ошибки API → текст из словаря. */
function errorTextFor(code: string, copy: HeadlineCopy): string {
  if (code === 'title_empty' || code === 'title_short' || code === 'title_long') {
    return copy.errors[code];
  }
  if (code === 'angle') {
    return copy.errors.angle;
  }
  if (code === 'scheduled_for_invalid' || code === 'scheduled_for_past') {
    return copy.errors[code];
  }
  if (code === 'status') {
    return copy.errors.status;
  }
  if (code === 'unauthorized') {
    return copy.errors.unauthorized;
  }
  if (code === 'notFound') {
    return copy.errors.notFound;
  }
  return copy.errorBanner;
}
