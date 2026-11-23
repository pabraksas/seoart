'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import {
  editorCopy,
  validateMarkdown,
  validateReason,
  validateVersion,
} from '@/lib/editor-copy';
import { renderMarkdownPreview } from '@/lib/markdown-preview';

interface Version {
  id: string;
  version: number;
  createdAt: string | null;
}

interface EditorClientProps {
  articleId: string;
  projectId: string;
  currentVersion: number;
  initialMarkdown: string;
  initialPreviewHtml: string;
  status: string;
  versions: Version[];
}

type Tone = 'idle' | 'busy' | 'ok' | 'error';

async function postJson<T>(
  url: string,
  body: unknown,
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as T | null;
  return { ok: res.ok, status: res.status, data };
}

function formatDateShort(value: string | null): string {
  if (value === null) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Клиентский редактор: textarea markdown + превью + версии + decline.
 *
 * Превью обновляется на лету (renderMarkdownPreview).
 * Сохранение: POST /api/articles/[id]/edit.
 * Откат: POST /api/articles/[id]/rollback (с подтверждением).
 * Отказ: POST /api/articles/[id]/decline (только если status === 'review').
 */
export default function EditorClient(props: EditorClientProps) {
  const {
    articleId,
    currentVersion,
    initialMarkdown,
    initialPreviewHtml,
    status,
    versions,
  } = props;

  const [markdown, setMarkdown] = useState<string>(initialMarkdown);
  const [previewHtml, setPreviewHtml] = useState<string>(initialPreviewHtml);

  // Превью пересчитываем только при смене текста, не на каждый render.
  useEffect(() => {
    setPreviewHtml(renderMarkdownPreview(markdown));
  }, [markdown]);

  const [saveState, setSaveState] = useState<{
    tone: Tone;
    message: string;
  }>({ tone: 'idle', message: '' });

  const [rollbackState, setRollbackState] = useState<{
    tone: Tone;
    message: string;
  }>({ tone: 'idle', message: '' });

  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState('');
  const [declineState, setDeclineState] = useState<{
    tone: Tone;
    message: string;
  }>({ tone: 'idle', message: '' });

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const canSave = useMemo(() => {
    const err = validateMarkdown(markdown);
    if (err !== null) return { ok: false, error: err };
    if (markdown === initialMarkdown) return { ok: false, error: 'no_changes' };
    return { ok: true, error: null };
  }, [markdown, initialMarkdown]);

  async function handleSave() {
    const err = validateMarkdown(markdown);
    if (err !== null) {
      setSaveState({ tone: 'error', message: err });
      return;
    }
    setSaveState({ tone: 'busy', message: editorCopy.savingLabel });
    const res = await postJson<{ version?: number; error?: string }>(
      `/api/articles/${articleId}/edit`,
      { markdown },
    );
    if (res.ok && res.data !== null) {
      setSaveState({
        tone: 'ok',
        message: `${editorCopy.savedLabel} · v${res.data.version}`,
      });
      // Перезагружаем страницу: markdown и превью — текущей версии,
      // список версий — с новой записью.
      window.location.reload();
    } else {
      setSaveState({
        tone: 'error',
        message: `${editorCopy.saveErrorLabel} (${res.status})`,
      });
    }
  }

  async function handleRollback(target: Version) {
    const ok = window.confirm(
      `${editorCopy.rollbackConfirm} v${target.version}`,
    );
    if (!ok) return;
    const err = validateVersion(target.version);
    if (err !== null) {
      setRollbackState({ tone: 'error', message: err });
      return;
    }
    setRollbackState({ tone: 'busy', message: editorCopy.savingLabel });
    const res = await postJson<{ currentVersionId?: string; error?: string }>(
      `/api/articles/${articleId}/rollback`,
      { version: target.version },
    );
    if (res.ok && res.data !== null) {
      setRollbackState({
        tone: 'ok',
        message: `${editorCopy.rolledBackLabel} → v${target.version}`,
      });
      // Перезагружаем страницу, чтобы markdown и превью были текущей версии.
      window.location.reload();
    } else {
      setRollbackState({
        tone: 'error',
        message: `${editorCopy.rollbackErrorLabel} (${res.status})`,
      });
    }
  }

  async function handleDecline() {
    const err = validateReason(declineReason);
    if (err !== null) {
      setDeclineState({ tone: 'error', message: err });
      return;
    }
    setDeclineState({ tone: 'busy', message: '…' });
    const res = await postJson<{ declineReason?: string; error?: string }>(
      `/api/articles/${articleId}/decline`,
      { reason: declineReason.trim() },
    );
    if (res.ok && res.data !== null) {
      setDeclineState({ tone: 'ok', message: editorCopy.declinedLabel });
      setDeclineOpen(false);
    } else {
      setDeclineState({
        tone: 'error',
        message: `${editorCopy.declineErrorLabel} (${res.status})`,
      });
    }
  }

  const toneClass = (tone: Tone): string => {
    if (tone === 'ok')
      return 'border-green-200 bg-green-50 text-green-700';
    if (tone === 'error') return 'border-red-200 bg-red-50 text-red-700';
    if (tone === 'busy') return 'border-neutral-200 bg-neutral-50 text-neutral-600';
    return 'border-transparent bg-transparent text-transparent';
  };

  return (
    <div className="space-y-8">
      {/* Правка markdown */}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight">
          {editorCopy.editHeading}
        </h2>
        <label
          htmlFor="article-markdown"
          className="block text-sm font-medium text-neutral-700"
        >
          {editorCopy.markdownLabel}
        </label>
        <textarea
          id="article-markdown"
          ref={textareaRef}
          value={markdown}
          onChange={(e) => setMarkdown(e.target.value)}
          placeholder={editorCopy.markdownPlaceholder}
          rows={18}
          spellCheck={false}
          className="w-full rounded-xl border border-neutral-300 bg-white p-4 font-mono text-sm leading-relaxed text-neutral-900 outline-none focus:border-neutral-500 focus:ring-2 focus:ring-neutral-200"
        />

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleSave}
            disabled={saveState.tone === 'busy' || !canSave.ok}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saveState.tone === 'busy'
              ? editorCopy.savingLabel
              : editorCopy.saveLabel}
          </button>
          {!canSave.ok && canSave.error === 'no_changes' ? (
            <span className="text-sm text-neutral-500">
              нет изменений
            </span>
          ) : null}
        </div>

        <div
          role="status"
          aria-live="polite"
          className={`rounded-lg border p-3 text-sm ${toneClass(saveState.tone)}`}
        >
          {saveState.message}
        </div>
      </section>

      {/* Превью */}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight">
          {editorCopy.previewHeading}
        </h2>
        <div
          className="prose-preview max-w-none overflow-x-auto rounded-xl border border-neutral-200 bg-white p-6 text-sm leading-relaxed text-neutral-800 [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_p]:mb-2 [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_a]:text-blue-700 [&_a]:underline"
          // Превью собирается только из escapeHtml + собственных тегов
          // (h1–h6, p, ul, li, strong, a), так что это безопасно.
          dangerouslySetInnerHTML={{ __html: previewHtml }}
        />
      </section>

      {/* Версии */}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight">
          {editorCopy.versionsHeading}
        </h2>
        {versions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-sm text-neutral-500">
            {editorCopy.noVersions}
          </p>
        ) : (
          <ol className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
            {versions.map((v) => {
              const isCurrent = v.version === currentVersion;
              return (
                <li
                  key={v.id}
                  className="flex items-center justify-between gap-4 p-4"
                >
                  <div className="space-y-1">
                    <p className="font-medium text-neutral-900">
                      v{v.version}{' '}
                      {isCurrent ? (
                        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
                          {editorCopy.currentVersionBadge}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {formatDateShort(v.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRollback(v)}
                    disabled={isCurrent || rollbackState.tone === 'busy'}
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {editorCopy.rollbackLabel}
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        <div
          role="status"
          aria-live="polite"
          className={`rounded-lg border p-3 text-sm ${toneClass(rollbackState.tone)}`}
        >
          {rollbackState.message}
        </div>
      </section>

      {/* Отказ */}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight">
          {editorCopy.declineHeading}
        </h2>
        {status === 'review' ? (
          <div className="space-y-3">
            <label
              htmlFor="decline-reason"
              className="block text-sm font-medium text-neutral-700"
            >
              {editorCopy.declineLabel}
            </label>
            <textarea
              id="decline-reason"
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder={editorCopy.declinePlaceholder}
              rows={3}
              className="w-full rounded-xl border border-neutral-300 bg-white p-3 text-sm text-neutral-900 outline-none focus:border-neutral-500 focus:ring-2 focus:ring-neutral-200"
            />
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDeclineOpen((v) => !v)}
                className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 transition-colors hover:bg-red-50"
              >
                {declineOpen ? 'Скрыть' : 'Показать'}
              </button>
              {declineOpen ? (
                <button
                  type="button"
                  onClick={handleDecline}
                  disabled={declineState.tone === 'busy'}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {declineState.tone === 'busy'
                    ? '…'
                    : editorCopy.declineSubmit}
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-sm text-neutral-500">
            отказ доступен только когда статус — review
          </p>
        )}
        <div
          role="status"
          aria-live="polite"
          className={`rounded-lg border p-3 text-sm ${toneClass(declineState.tone)}`}
        >
          {declineState.message}
        </div>
      </section>
    </div>
  );
}
