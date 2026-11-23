'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState, type FormEvent, type MouseEvent } from 'react';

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
  /**
   * Тексты состояния «ключ создан» — живут в модалке, не в inline-блоке.
   * createdHeading/createdLead/createdWarning/copyHint/hideCta.
   */
  created: {
    heading: string;
    lead: string;
    warning: string;
    copyHint: string;
    hideCta: string;
  };
}

/**
 * Клиентская форма создания ключа.
 *
 * После успешного POST полный ключ показывается во всплывающем окне (модалка)
 * один раз. Ключ не сохраняется в localStorage/cookie — только в состоянии
 * React. При возврате на страницу из router cache (Back, переходы) состояние
 * восстанавливается, поэтому полный ключ сбрасываем при монтировании.
 */
export function KeysForm({
  submitLabel,
  nameLabel,
  nameHint,
  heading,
  lead,
  check,
  created,
}: KeysFormProps) {
  const pathname = usePathname();

  const [name, setName] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkBusy, setCheckBusy] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Полный ключ живёт только в памяти React. Router cache восстанавливает
  // состояние компонента при возврате на страницу, поэтому при монтировании
  // сбрасываем его — пользователь «увидел» ключ в прошлом визите, а не в этом.
  useEffect(() => {
    setCreatedKey(null);
    setCheckResult(null);
    setName('');
  }, [pathname]);

  // Esc закрывает модалку.
  useEffect(() => {
    if (createdKey === null) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        handleHide();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createdKey]);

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

  function handleHide() {
    setCreatedKey(null);
    setName('');
    setCheckResult(null);
  }

  function handleBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) {
      handleHide();
    }
  }

  return (
    <>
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

      {createdKey !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={created.heading}
          onClick={handleBackdropClick}
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/60 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2">
                <h3 className="text-base font-semibold text-neutral-900">
                  {created.heading}
                </h3>
                <p className="text-sm text-neutral-600">{created.lead}</p>
              </div>
              <button
                type="button"
                onClick={handleHide}
                aria-label={created.hideCta}
                className="rounded-md p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                  className="h-5 w-5"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18 18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <div className="space-y-2">
              <code className="block select-all break-all rounded-md bg-neutral-50 px-3 py-2 font-mono text-sm text-neutral-900">
                {createdKey}
              </code>
              <p className="text-xs text-neutral-500">{created.copyHint}</p>
            </div>

            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {created.warning}
            </p>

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
              <button
                type="button"
                onClick={handleHide}
                className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
              >
                {created.hideCta}
              </button>
            </div>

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
      ) : null}
    </>
  );
}
