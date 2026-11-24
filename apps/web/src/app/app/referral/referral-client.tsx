'use client';

/**
 * Интерактив `/app/referral`: копирование кода и ссылки + список приглашённых.
 *
 * Данные приносит страница (`page.tsx`), здесь они только показываются:
 * начисления считает `registerAccount` в `@seobot/auth`, и клиенту нечем тут
 * командовать. Кнопки не отключаются, а дают видимый ответ: Clipboard API
 * может быть недоступен (не https, старый браузер, фокус на другой вкладке),
 * и тогда в дело идёт резервный путь — выделение текста и `execCommand`.
 */

import { useRef, useState } from 'react';

import type { Dictionary } from '@/lib/i18n';

type AppCopy = Dictionary['referral']['app'];
type Stat = { readonly label: string; readonly value: string };
type InviteRow = { readonly email: string; readonly registeredAt: string };
type Field = 'code' | 'link';

interface Props {
  readonly code: string;
  readonly link: string;
  readonly stats: readonly Stat[];
  readonly invited: readonly InviteRow[];
  readonly copy: AppCopy;
}

export function ReferralClient({ code, link, stats, invited, copy }: Props) {
  const [copied, setCopied] = useState<Field | null>(null);
  const [failed, setFailed] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);

  /** Копируем код или ссылку: Clipboard API, а если его нет — выделение. */
  async function copyValue(field: Field): Promise<void> {
    const value = field === 'code' ? code : link;
    setCopied(null);
    setFailed(false);

    try {
      await navigator.clipboard.writeText(value);
      setCopied(field);
      return;
    } catch {
      // Clipboard API живёт только в безопасном контексте — пробуем резервный путь.
    }

    const input = field === 'code' ? codeRef.current : linkRef.current;
    if (input === null) {
      setFailed(true);
      return;
    }

    input.select();
    const copiedByCommand = document.execCommand('copy');
    setCopied(copiedByCommand ? field : null);
    setFailed(!copiedByCommand);
  }

  const statusText = failed ? copy.copyFailedText : copied === null ? '' : copy.copiedText;

  return (
    <div className="space-y-8">
      <section className="space-y-5 rounded-xl border border-neutral-200 p-6">
        <h2 className="text-xl font-semibold tracking-tight">{copy.codeHeading}</h2>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="sr-only" htmlFor="referral-own-code">
            {copy.codeHeading}
          </label>
          <input
            id="referral-own-code"
            ref={codeRef}
            type="text"
            readOnly
            value={code}
            onFocus={(event) => event.currentTarget.select()}
            className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 font-mono text-lg tracking-widest text-neutral-900 shadow-sm"
          />
          <button
            type="button"
            onClick={() => {
              void copyValue('code');
            }}
            className="shrink-0 cursor-pointer rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
          >
            {copy.copyCodeCta}
          </button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="sr-only" htmlFor="referral-own-link">
            {copy.linkHeading}
          </label>
          <input
            id="referral-own-link"
            ref={linkRef}
            type="text"
            readOnly
            value={link}
            onFocus={(event) => event.currentTarget.select()}
            className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-700 shadow-sm"
          />
          <button
            type="button"
            onClick={() => {
              void copyValue('link');
            }}
            className="shrink-0 cursor-pointer rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
          >
            {copy.copyLinkCta}
          </button>
        </div>

        {/* Живой регион: сообщение о копировании появляется без перезагрузки,
            и скринридер его успевает прочитать. */}
        <p role="status" aria-live="polite" className="min-h-5 text-sm text-neutral-600">
          {statusText}
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-3" aria-label={copy.balanceHeading}>
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-neutral-200 p-5">
            <p className="text-3xl font-semibold tracking-tight text-neutral-900">{stat.value}</p>
            <p className="mt-1 text-sm text-neutral-600">{stat.label}</p>
          </div>
        ))}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">{copy.listHeading}</h2>

        {invited.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-300 px-5 py-8 text-center text-sm text-neutral-500">
            {copy.listEmpty}
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-neutral-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-neutral-50 text-neutral-600">
                <tr>
                  <th className="px-5 py-3 font-medium" scope="col">
                    {copy.columnEmail}
                  </th>
                  <th className="px-5 py-3 font-medium" scope="col">
                    {copy.columnDate}
                  </th>
                </tr>
              </thead>
              <tbody>
                {invited.map((row) => (
                  <tr key={row.email} className="border-t border-neutral-200">
                    <td className="px-5 py-3 text-neutral-900">{row.email}</td>
                    <td className="px-5 py-3 text-neutral-600">{row.registeredAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
