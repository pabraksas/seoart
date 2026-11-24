'use client';

import { useState } from 'react';

import type { CmsCopy } from '@/lib/cms-copy';

interface ArticleOption {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
}

interface CredentialOption {
  readonly id: string;
  readonly name: string;
}

interface Props {
  readonly articles: ArticleOption[];
  readonly credentials: CredentialOption[];
  readonly copy: CmsCopy;
}

interface PublishSuccess {
  readonly ok: true;
  readonly remoteId: number;
  readonly link: string;
}

interface PublishError {
  readonly ok: false;
  readonly code: string;
}

type PublishState = PublishSuccess | PublishError | null;

function errorText(code: string, copy: CmsCopy): string {
  const key = code as keyof CmsCopy['errors'];
  if (key in copy.errors) {
    return copy.errors[key];
  }
  return copy.errors.other;
}

export function WordPressClient({ articles, credentials, copy }: Props) {
  const [articleId, setArticleId] = useState('');
  const [credentialId, setCredentialId] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PublishState>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (articleId === '' || credentialId === '' || siteUrl.trim() === '') {
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch('/api/integrations/wordpress', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          articleId,
          credentialId,
          siteUrl: siteUrl.trim(),
        }),
      });
      const data: {
        ok?: boolean;
        remoteId?: number;
        link?: string;
        error?: string;
      } = await res.json().catch(() => ({}));

      if (res.ok && data.ok === true) {
        setResult({
          ok: true,
          remoteId: data.remoteId ?? 0,
          link: data.link ?? '',
        });
        setSiteUrl('');
        return;
      }

      setResult({ ok: false, code: data.error ?? 'other' });
    } finally {
      setBusy(false);
    }
  };

  const canSubmit = articleId !== '' && credentialId !== '' && siteUrl.trim() !== '';

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5">
      <div className="space-y-4">
        {/* Статья */}
        <label className="block space-y-1 text-sm text-neutral-600">
          <span className="font-medium text-neutral-800">{copy.articleLabel}</span>
          <select
            value={articleId}
            onChange={(e) => setArticleId(e.target.value)}
            disabled={busy}
            className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900 disabled:opacity-50"
          >
            <option value="">{copy.articlePlaceholder}</option>
            {articles.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title} ({a.slug})
              </option>
            ))}
          </select>
          {articles.length === 0 ? (
            <p className="text-xs text-amber-700">{copy.errors.notFound}</p>
          ) : null}
        </label>

        {/* Credential */}
        <label className="block space-y-1 text-sm text-neutral-600">
          <span className="font-medium text-neutral-800">{copy.credentialLabel}</span>
          <select
            value={credentialId}
            onChange={(e) => setCredentialId(e.target.value)}
            disabled={busy}
            className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900 disabled:opacity-50"
          >
            <option value="">{copy.credentialPlaceholder}</option>
            {credentials.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {credentials.length === 0 ? (
            <p className="text-xs text-amber-700">
              {copy.errors.badProvider}{' '}
              <a href="/app/credentials" className="underline">
                /app/credentials
              </a>
            </p>
          ) : null}
        </label>

        {/* Site URL */}
        <label className="block space-y-1 text-sm text-neutral-600">
          <span className="font-medium text-neutral-800">Site URL</span>
          <input
            type="url"
            value={siteUrl}
            onChange={(e) => setSiteUrl(e.target.value)}
            disabled={busy}
            placeholder="https://yourblog.com"
            required
            className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900 disabled:opacity-50"
          />
        </label>
      </div>

      {/* Result */}
      {result !== null && result.ok ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-1">
          <p className="text-sm font-medium text-emerald-800">{copy.successTitle}</p>
          {result.link !== '' ? (
            <a
              href={result.link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-emerald-700 underline"
            >
              {copy.successLinkLabel}
            </a>
          ) : null}
        </div>
      ) : null}

      {result !== null && !result.ok ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {errorText(result.code, copy)}
        </div>
      ) : null}

      <div>
        <button
          type="submit"
          disabled={busy || !canSubmit}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
        >
          {busy ? copy.publishingCta : copy.publishCta}
        </button>
      </div>
    </form>
  );
}
