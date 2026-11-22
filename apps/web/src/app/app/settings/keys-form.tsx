'use client';

import { useState, type FormEvent } from 'react';

interface KeysFormProps {
  /** Текст для кнопки submit. */
  submitLabel: string;
  /** Подпись поля имени. */
  nameLabel: string;
  /** Подсказка под полем имени. */
  nameHint: string;
  /** Заголовок формы. */
  heading: string;
  /** Введение под заголовком. */
  lead: string;
  /** Кнопка проверки соединения: подписать/состояния. */
  check: {
    button: string;
    busy: string;
    okPrefix: string;
    badPrefix: string;
  };
}

/**
 * Клиентская форма создания ключа.
 *
 * После успешного POST показывает полный ключ один раз с предупреждением.
 * Ключ не сохраняется в localStorage/cookie — только в состоянии React.
 */
export function KeysForm({
  submitLabel,
  nameLabel,
  nameHint,
  heading,
  lead,
  check,
}: KeysFormProps) {
  const [name, setName] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkBusy, setCheckBusy] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const response = await fetch('/api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });

      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        setError(data.error ?? 'name');
        return;
      }

      const data = (await response.json()) as { key: string };
      setCreatedKey(data.key);
      setName('');
      setCheckResult(null);
    } catch {
      setError('name');
    } finally {
      setBusy(false);
    }
  }

  async function handleCheck() {
    if (createdKey === null) {
      return;
    }
    setCheckBusy(true);
    setCheckResult(null);
    try {
      // Ключ уходит только заголовком x-api-key — ни в теле, ни в URL.
      const response = await fetch('/api/keys/check', {
        method: 'POST',
        headers: { 'x-api-key': createdKey },
      });
      const data = (await response.json()) as {
        ok?: boolean;
        articles?: number;
        error?: string;
      };
      if (response.ok && data.ok === true) {
        setCheckResult({ ok: true, message: `${data.articles ?? 0}` });
      } else {
        setCheckResult({ ok: false, message: data.error ?? 'unknown' });
      }
    } catch {
      setCheckResult({ ok: false, message: 'network' });
    } finally {
      setCheckBusy(false);
    }
  }

  if (createdKey !== null) {
    return (
      <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-5">
        <h3 className="text-sm font-semibold text-amber-900">{heading}</h3>
        <p className="text-sm text-amber-800">{lead}</p>
        <div className="flex items-center gap-2">
          <code className="flex-1 select-all break-all rounded-md bg-white px-3 py-2 font-mono text-sm text-neutral-900">
            {createdKey}
          </code>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => {
              void handleCheck();
            }}
            disabled={checkBusy}
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
          >
            {checkBusy ? check.busy : check.button}
          </button>
          {checkResult !== null ? (
            <p
              role="status"
              className={
                checkResult.ok
                  ? 'text-sm text-emerald-700'
                  : 'text-sm text-red-700'
              }
            >
              {checkResult.ok
                ? `${check.okPrefix} ${checkResult.message}`
                : `${check.badPrefix} ${checkResult.message}`}
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <h3 className="text-sm font-semibold text-neutral-900">{heading}</h3>
      <p className="text-sm text-neutral-600">{lead}</p>
      <div className="space-y-1">
        <label htmlFor="key-name" className="text-sm text-neutral-700">
          {nameLabel}
        </label>
        <input
          id="key-name"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={nameHint}
          className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-500 focus:outline-none"
        />
        <p className="text-xs text-neutral-500">{nameHint}</p>
      </div>
      {error !== null ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
      >
        {submitLabel}
      </button>
    </form>
  );
}
