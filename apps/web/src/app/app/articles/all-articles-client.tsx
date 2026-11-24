'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { ARTICLE_STATUSES, pageWindow, type ArticleListItem, type ArticleStatus } from '@/lib/all-articles';
import { articleListErrorText, fill, type ArticleListCopy } from '@/lib/article-list-copy';
import { formatDate } from '@/lib/project-view';

export interface ProjectOption {
  readonly id: string;
  readonly name: string;
  readonly url: string;
}

interface Props {
  readonly copy: ArticleListCopy;
  readonly projects: readonly ProjectOption[];
}

/** Ответ GET /api/all-articles. */
interface ArticlePage {
  readonly articles: ArticleListItem[];
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly pages: number;
}

interface Notice {
  readonly tone: 'error' | 'info';
  readonly text: string;
}

type StatusFilter = ArticleStatus | 'all';
type ProjectFilter = string; // 'all' или uuid проекта

const EMPTY_PAGE: ArticlePage = { articles: [], total: 0, page: 1, limit: 20, pages: 1 };

const inputClass =
  'mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900';

/**
 * Клиентская часть /app/articles: поиск, фильтры по проекту и статусу,
 * пагинация, создание ручной статьи («+ Empty article») и её удаление.
 *
 * Всё через fetch к `/api/all-articles*` — состояние списка живёт на сервере,
 * клиент только переспрашивает его после мутаций. Сообщения показываем
 * баннером (не alert'ом): их видно на скриншоте, и ввод не блокируется.
 */
export function AllArticlesClient({ copy, projects }: Props) {
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [project, setProject] = useState<ProjectFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<ArticlePage>(EMPTY_PAGE);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [formProject, setFormProject] = useState(projects[0]?.id ?? '');
  const [formTitle, setFormTitle] = useState('');
  const [formSlug, setFormSlug] = useState('');

  const filtersActive = appliedSearch !== '' || project !== 'all' || status !== 'all';

  /**
   * Перечитать список.
   *
   * `pageOverride` нужен после мутации: состояние `page` обновляется асинхронно,
   * а статью хочется увидеть первой сразу, не дожидаясь эффекта.
   */
  const fetchList = useCallback(
    async (pageOverride?: number) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('project', project);
        params.set('status', status);
        if (appliedSearch !== '') {
          params.set('q', appliedSearch);
        }
        params.set('page', String(pageOverride ?? page));

        const res = await fetch(`/api/all-articles?${params.toString()}`, { cache: 'no-store' });
        if (!res.ok) {
          const body: { error?: string } = await res.json().catch(() => ({}));
          setNotice({ tone: 'error', text: articleListErrorText(copy, body.error ?? 'notFound') });
          setData(EMPTY_PAGE);
          return;
        }
        setData(await res.json());
      } catch {
        setNotice({ tone: 'error', text: copy.errors.network });
        setData(EMPTY_PAGE);
      } finally {
        setLoading(false);
      }
    },
    [appliedSearch, copy, page, project, status],
  );

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const resetFilters = () => {
    setSearch('');
    setAppliedSearch('');
    setProject('all');
    setStatus('all');
    setPage(1);
    setNotice(null);
  };

  const applySearch = (event: React.FormEvent) => {
    event.preventDefault();
    setNotice(null);
    setPage(1);
    setAppliedSearch(search.trim());
  };

  const openForm = () => {
    setFormOpen(true);
    setNotice(null);
    if (project !== 'all') {
      setFormProject(project);
    }
  };

  const createArticle = async (event: React.FormEvent) => {
    event.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const body: Record<string, string> = { project: formProject, title: formTitle };
      if (formSlug.trim() !== '') {
        body['slug'] = formSlug.trim();
      }
      const res = await fetch('/api/all-articles', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const failure: { error?: string } = await res.json().catch(() => ({}));
        setNotice({ tone: 'error', text: articleListErrorText(copy, failure.error ?? 'notFound') });
        return;
      }
      const created: { title: string } = await res.json();
      setNotice({ tone: 'info', text: fill(copy.created, { title: created.title }) });
      setFormTitle('');
      setFormSlug('');
      setFormOpen(false);
      setPage(1);
      await fetchList(1);
    } catch {
      setNotice({ tone: 'error', text: copy.errors.network });
    } finally {
      setBusy(false);
    }
  };

  const removeArticle = async (article: ArticleListItem) => {
    if (!window.confirm(copy.deleteConfirm)) {
      return;
    }
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/all-articles/${article.id}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 204) {
        const body: { error?: string } = await res.json().catch(() => ({}));
        setNotice({ tone: 'error', text: articleListErrorText(copy, body.error ?? 'notFound') });
        return;
      }
      setNotice({ tone: 'info', text: fill(copy.deleted, { title: article.title }) });
      await fetchList();
    } catch {
      setNotice({ tone: 'error', text: copy.errors.network });
    } finally {
      setBusy(false);
    }
  };

  if (projects.length === 0) {
    return (
      <div className="space-y-4 rounded-xl border border-dashed border-neutral-300 p-6">
        <p className="text-sm text-neutral-500">{copy.projectsEmpty}</p>
        <Link
          href="/app/projects/new"
          className="inline-block rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
        >
          {copy.projectsCta}
        </Link>
      </div>
    );
  }

  const from = data.total === 0 ? 0 : (data.page - 1) * data.limit + 1;
  const to = Math.min(data.total, (data.page - 1) * data.limit + data.articles.length);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <form onSubmit={applySearch} className="flex flex-wrap items-end gap-3">
          <label className="space-y-1 text-sm text-neutral-600">
            <span>{copy.searchLabel}</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={copy.searchPlaceholder}
              aria-label={copy.searchLabel}
              className="mt-1 block w-64 rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
          </label>
          <button
            type="submit"
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
          >
            {copy.searchCta}
          </button>
        </form>

        <label className="space-y-1 text-sm text-neutral-600">
          <span>{copy.projectLabel}</span>
          <select
            value={project}
            aria-label={copy.projectLabel}
            onChange={(event) => {
              setProject(event.target.value);
              setPage(1);
              setNotice(null);
            }}
            className="mt-1 block min-w-56 rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
          >
            <option value="all">{copy.projectAll}</option>
            {projects.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-sm text-neutral-600">
          <span>{copy.statusLabel}</span>
          <select
            value={status}
            aria-label={copy.statusLabel}
            onChange={(event) => {
              setStatus(event.target.value as StatusFilter);
              setPage(1);
              setNotice(null);
            }}
            className="mt-1 block min-w-40 rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
          >
            <option value="all">{copy.statusAll}</option>
            {ARTICLE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {copy.status[value]}
              </option>
            ))}
          </select>
        </label>

        {filtersActive ? (
          <button
            type="button"
            onClick={resetFilters}
            className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-50"
          >
            {copy.clearFilters}
          </button>
        ) : null}

        <button
          type="button"
          onClick={openForm}
          disabled={formOpen}
          className="ml-auto rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
        >
          {copy.createCta}
        </button>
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

      {formOpen ? (
        <section className="space-y-4 rounded-xl border border-neutral-200 p-6">
          <h2 className="text-xl font-semibold tracking-tight">{copy.createHeading}</h2>
          <p className="text-sm text-neutral-500">{copy.createHint}</p>
          <form onSubmit={(event) => void createArticle(event)} className="space-y-4">
            <label className="block space-y-1 text-sm text-neutral-600">
              <span>{copy.formProjectLabel}</span>
              <select
                value={formProject}
                onChange={(event) => setFormProject(event.target.value)}
                className={inputClass}
              >
                {projects.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name} — {option.url}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-sm text-neutral-600">
              <span>{copy.formTitleLabel} *</span>
              <input
                type="text"
                value={formTitle}
                onChange={(event) => setFormTitle(event.target.value)}
                minLength={3}
                maxLength={200}
                required
                placeholder={copy.formTitlePlaceholder}
                className={inputClass}
              />
            </label>

            <label className="block space-y-1 text-sm text-neutral-600">
              <span>{copy.formSlugLabel}</span>
              <input
                type="text"
                value={formSlug}
                onChange={(event) => setFormSlug(event.target.value)}
                maxLength={80}
                placeholder={copy.formSlugPlaceholder}
                className={inputClass}
              />
            </label>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
              >
                {copy.formSubmit}
              </button>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-700 hover:bg-neutral-50"
              >
                {copy.cancelCta}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-xl font-semibold tracking-tight">
            {copy.heading}
            <span className="ml-2 text-base font-normal text-neutral-500">({data.total})</span>
          </h2>
          <span className="text-sm text-neutral-500">
            {loading ? copy.loading : fill(copy.summary, { from, to, total: data.total })}
          </span>
        </div>

        {data.articles.length === 0 && !loading ? (
          <div className="space-y-3 rounded-xl border border-dashed border-neutral-300 p-6">
            <p className="text-sm text-neutral-500">
              {filtersActive ? copy.listEmptyFiltered : copy.listEmpty}
            </p>
            {filtersActive ? (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50"
              >
                {copy.clearFilters}
              </button>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-neutral-200">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-neutral-50 text-left text-neutral-500">
                <tr>
                  <th className="px-4 py-3 font-medium">{copy.columns.article}</th>
                  <th className="px-4 py-3 font-medium">{copy.columns.project}</th>
                  <th className="px-4 py-3 font-medium">{copy.columns.status}</th>
                  <th className="px-4 py-3 font-medium">{copy.columns.created}</th>
                  <th className="px-4 py-3 font-medium">{copy.columns.published}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {data.articles.map((article) => (
                  <tr key={article.id} className="align-top">
                    <td className="max-w-md px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/app/projects/${article.projectId}/articles/${article.id}`}
                          className="font-medium text-neutral-900 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-700"
                          title={copy.openArticle}
                        >
                          {article.title}
                        </Link>
                        {article.isManual ? (
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">
                            {copy.manualBadge}
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-xs text-neutral-400">/{article.slug}</p>
                    </td>
                    <td className="px-4 py-3 text-neutral-600">{article.projectName}</td>
                    <td className="px-4 py-3 text-neutral-600">{copy.status[article.status]}</td>
                    <td className="px-4 py-3 text-neutral-600">{formatDate(article.createdAt)}</td>
                    <td className="px-4 py-3 text-neutral-600">
                      {formatDate(article.publishedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {article.isManual ? (
                        <button
                          type="button"
                          onClick={() => void removeArticle(article)}
                          disabled={busy}
                          className="rounded-md border border-rose-200 bg-white px-3 py-1.5 text-sm text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          {copy.deleteCta}
                        </button>
                      ) : (
                        <span className="text-xs text-neutral-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data.pages > 1 ? (
          <nav className="flex flex-wrap items-center gap-2" aria-label={copy.heading}>
            <button
              type="button"
              onClick={() => setPage(Math.max(1, data.page - 1))}
              disabled={data.page <= 1 || busy}
              className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
            >
              {copy.prevPage}
            </button>
            {pageWindow(data.page, data.pages).map((slot, index) =>
              slot === 'gap' ? (
                <span key={`gap-${String(index)}`} className="px-1 text-sm text-neutral-400">
                  …
                </span>
              ) : (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setPage(slot)}
                  aria-label={fill(copy.pageLabel, { page: slot })}
                  aria-current={slot === data.page ? 'page' : undefined}
                  className={
                    slot === data.page
                      ? 'rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white'
                      : 'rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50'
                  }
                >
                  {slot}
                </button>
              ),
            )}
            <button
              type="button"
              onClick={() => setPage(Math.min(data.pages, data.page + 1))}
              disabled={data.page >= data.pages || busy}
              className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
            >
              {copy.nextPage}
            </button>
          </nav>
        ) : null}

        <p className="text-xs text-neutral-400">{copy.deleteHint}</p>
      </section>
    </div>
  );
}
