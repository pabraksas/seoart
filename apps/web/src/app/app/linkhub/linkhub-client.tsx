'use client';

import { useCallback, useEffect, useState } from 'react';

import { formatCount, linkHubErrorText, type LinkHubCopy } from '@/lib/linkhub-copy';
import type { LinkHubPage } from '@/lib/linkhub';

export interface ProjectOption {
  readonly id: string;
  readonly name: string;
  readonly url: string;
}

interface Props {
  readonly locale: 'en' | 'ru';
  readonly copy: LinkHubCopy;
  readonly projects: readonly ProjectOption[];
}

interface Notice {
  readonly tone: 'error' | 'info';
  readonly text: string;
}

/**
 * Клиентская часть /app/linkhub: выбор проекта, импорт из краула, таблица
 * страниц с переключателями Enabled / Dofollow / Key, форма добавления,
 * удаление.
 *
 * Всё через fetch: других зависимостей нет, и клиент не зависит от серверных
 * API Next.js. Сообщения показываем баннером над таблицей, а не alert'ом: их
 * видно на скриншоте, и ввод не блокируется. После каждого мутационного
 * запроса список перечитываем — порядок (ключевые первыми) считает сервер.
 */
export function LinkHubClient({ copy, projects }: Props) {
  const [projectId, setProjectId] = useState<string>(projects[0]?.id ?? '');
  const [pages, setPages] = useState<LinkHubPage[]>([]);
  const [crawlPages, setCrawlPages] = useState(0);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isKey, setIsKey] = useState(false);
  const [dofollow, setDofollow] = useState(true);

  const load = useCallback(async (pid: string) => {
    const res = await fetch(`/api/linkhub?project=${encodeURIComponent(pid)}`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      throw { status: res.status };
    }
    const data: { pages: LinkHubPage[]; crawlPages: number } = await res.json();
    setPages(data.pages);
    setCrawlPages(data.crawlPages);
  }, []);

  useEffect(() => {
    if (projectId === '') {
      setPages([]);
      setCrawlPages(0);
      return;
    }
    setNotice(null);
    void load(projectId).catch(() => {
      setNotice({ tone: 'error', text: copy.errors.unauthorized });
    });
  }, [projectId, load, copy]);

  /** Текст отказа API: код из ответа → строка словаря текущей локали. */
  const noticeFromResponse = async (res: Response): Promise<Notice> => {
    const data: { error?: string } = await res.json().catch(() => ({}));
    return { tone: 'error', text: linkHubErrorText(copy, data.error ?? 'notFound') };
  };

  const importFromCrawl = async () => {
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch('/api/linkhub/import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ project: projectId }),
      });
      if (!res.ok) {
        setNotice(await noticeFromResponse(res));
        return;
      }
      const data: { found: number; imported: number } = await res.json();
      setNotice({
        tone: 'info',
        text: data.imported > 0 ? formatCount(copy.imported, data.imported) : copy.importedNothing,
      });
      await load(projectId);
    } finally {
      setBusy(false);
    }
  };

  const addPage = async (event: React.FormEvent) => {
    event.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const body: Record<string, unknown> = { project: projectId, url, isKey, dofollow };
      if (title.trim() !== '') {
        body.title = title.trim();
      }
      if (description.trim() !== '') {
        body.description = description.trim();
      }
      const res = await fetch('/api/linkhub', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        setNotice(await noticeFromResponse(res));
        return;
      }
      setUrl('');
      setTitle('');
      setDescription('');
      setIsKey(false);
      setDofollow(true);
      await load(projectId);
    } finally {
      setBusy(false);
    }
  };

  const patch = async (page: LinkHubPage, changes: Record<string, unknown>) => {
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/linkhub/${page.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(changes),
      });
      if (!res.ok) {
        setNotice(await noticeFromResponse(res));
        return;
      }
      await load(projectId);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (page: LinkHubPage) => {
    if (!window.confirm(copy.deleteConfirm)) {
      return;
    }
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/linkhub/${page.id}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 204) {
        setNotice(await noticeFromResponse(res));
        return;
      }
      await load(projectId);
    } finally {
      setBusy(false);
    }
  };

  if (projects.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-sm text-neutral-500">
        {copy.projectsEmpty}
      </p>
    );
  }

  const switchClass =
    'h-4 w-4 accent-neutral-900 disabled:opacity-50';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm text-neutral-600">
          <span>{copy.projectLabel}</span>
          <select
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            className="mt-1 block min-w-64 rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name} — {project.url}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => void importFromCrawl()}
          disabled={busy || crawlPages === 0}
          className="rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50"
        >
          {copy.importCta}
          {crawlPages > 0 ? ` (${crawlPages})` : ''}
        </button>
        <span className="pb-2 text-xs text-neutral-400">{copy.importHint}</span>
      </div>

      {notice !== null ? (
        <div
          role="status"
          className={
            notice.tone === 'error'
              ? 'rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-neutral-800'
              : 'rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-neutral-800'
          }
        >
          {notice.text}
        </div>
      ) : null}

      <section className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">{copy.listHeading}</h2>
        {pages.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-sm text-neutral-500">
            {copy.listEmpty}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-neutral-200">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-neutral-50 text-left text-neutral-500">
                <tr>
                  <th className="px-4 py-3 font-medium">{copy.columns.page}</th>
                  <th className="px-4 py-3 font-medium">{copy.columns.source}</th>
                  <th className="px-4 py-3 font-medium">{copy.columns.key}</th>
                  <th className="px-4 py-3 font-medium">{copy.columns.enabled}</th>
                  <th className="px-4 py-3 font-medium">{copy.columns.dofollow}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {pages.map((page) => (
                  <tr key={page.id} className="align-top">
                    <td className="max-w-md px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-neutral-900">{page.path}</span>
                        {page.isKey ? (
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">
                            {copy.keyBadge}
                          </span>
                        ) : null}
                      </div>
                      {page.title !== null ? (
                        <p className="truncate text-neutral-600">{page.title}</p>
                      ) : null}
                      <p className="truncate text-xs text-neutral-400">{page.url}</p>
                    </td>
                    <td className="px-4 py-3 text-neutral-600">{copy.sourceLabel[page.source]}</td>
                    <td className="px-4 py-3">
                      <label className="flex items-center gap-2 text-neutral-600">
                        <input
                          type="checkbox"
                          className={switchClass}
                          checked={page.isKey}
                          disabled={busy}
                          onChange={() => void patch(page, { isKey: !page.isKey })}
                        />
                        <span className="text-xs">{page.isKey ? copy.toggleOn : copy.toggleOff}</span>
                      </label>
                    </td>
                    <td className="px-4 py-3">
                      <label className="flex items-center gap-2 text-neutral-600">
                        <input
                          type="checkbox"
                          className={switchClass}
                          checked={page.enabled}
                          disabled={busy}
                          onChange={() => void patch(page, { enabled: !page.enabled })}
                        />
                        <span className="text-xs">
                          {page.enabled ? copy.statusEnabled : copy.statusDisabled}
                        </span>
                      </label>
                    </td>
                    <td className="px-4 py-3">
                      <label className="flex items-center gap-2 text-neutral-600">
                        <input
                          type="checkbox"
                          className={switchClass}
                          checked={page.dofollow}
                          disabled={busy}
                          onChange={() => void patch(page, { dofollow: !page.dofollow })}
                        />
                        <span className="text-xs">
                          {page.dofollow ? copy.statusDofollow : copy.statusNofollow}
                        </span>
                      </label>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void remove(page)}
                        disabled={busy}
                        className="rounded-md border border-rose-200 bg-white px-3 py-1.5 text-sm text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                      >
                        {copy.deleteCta}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">{copy.formHeading}</h2>
        <form
          onSubmit={(event) => void addPage(event)}
          className="space-y-4 rounded-xl border border-neutral-200 p-6"
        >
          <label className="block space-y-1 text-sm text-neutral-600">
            <span>{copy.urlLabel} *</span>
            <input
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              maxLength={2048}
              required
              placeholder={copy.urlPlaceholder}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
          </label>

          <label className="block space-y-1 text-sm text-neutral-600">
            <span>{copy.titleLabel}</span>
            <input
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={200}
              placeholder={copy.titlePlaceholder}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
          </label>

          <label className="block space-y-1 text-sm text-neutral-600">
            <span>{copy.descriptionLabel}</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
              rows={3}
              placeholder={copy.descriptionPlaceholder}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
          </label>

          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm text-neutral-700">
              <input
                type="checkbox"
                className={switchClass}
                checked={isKey}
                onChange={(event) => setIsKey(event.target.checked)}
              />
              {copy.isKeyFieldLabel}
            </label>
            <label className="flex items-center gap-2 text-sm text-neutral-700">
              <input
                type="checkbox"
                className={switchClass}
                checked={dofollow}
                onChange={(event) => setDofollow(event.target.checked)}
              />
              {copy.dofollowFieldLabel}
            </label>
          </div>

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
