'use client';

/**
 * Интерактив `/referral`: сборка пригласительной ссылки, её копирование и
 * проверка формата кода.
 *
 * Запросов на сервер нет намеренно: реферальной программы ещё нет (этап P5
 * плана parity), поэтому спрашивать не о чем — страница умеет только собрать
 * `…/register?ref=<код>`, положить его в буфер обмена и сказать, похож ли
 * введённый код на код. Про «начислили ли что-нибудь» здесь говорит текст
 * словаря, а не код: наград пока нет ни у кого.
 *
 * Кнопки не отключаются, когда код не подошёл: нажатие должно давать видимый
 * ответ («сначала введите код», «не похоже на код»), а не молча не работать.
 */

import Link from 'next/link';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';

import type { Dictionary } from '@/lib/i18n';

/**
 * Формат кода: 4–32 символа, латиница, цифры, дефис и подчёркивание. Тот же
 * набор, что переживает URL без экранирования, — ссылка остаётся читаемой.
 */
const CODE_RE = /^[A-Za-z0-9_-]{4,32}$/;

/** Подходит ли строка под код? Пустая и «с пробелами внутри» — нет. */
function isCode(raw: string): boolean {
  return CODE_RE.test(raw.trim());
}

type CopyState = 'idle' | 'copied' | 'invalid' | 'failed';
type CheckState = 'idle' | 'ok' | 'bad';

interface InvitePanelProps {
  /** `APP_URL/register?ref=` — основу приносит страница, код добавляем здесь. */
  readonly registerUrlPrefix: string;
  /** Код из `?ref=`: пришли по чужой ссылке — поле уже заполнено. */
  readonly initialCode: string;
  readonly copy: Dictionary['referral'];
}

export function InvitePanel({ registerUrlPrefix, initialCode, copy }: InvitePanelProps) {
  const [code, setCode] = useState(initialCode);
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [friendCode, setFriendCode] = useState('');
  const [checkState, setCheckState] = useState<CheckState>('idle');
  const linkRef = useRef<HTMLInputElement>(null);

  const trimmed = code.trim();
  const codeOk = isCode(trimmed);
  const link = `${registerUrlPrefix}${encodeURIComponent(trimmed)}`;
  const friendTrimmed = friendCode.trim();
  const checkedCodeOk = checkState === 'ok' && isCode(friendTrimmed);

  /** Копируем ссылку: Clipboard API, а если браузер его не дал — резервный путь. */
  async function copyLink(): Promise<void> {
    if (!codeOk) {
      setCopyState('invalid');
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopyState('copied');
      return;
    } catch {
      // Не https, фокус на другой вкладке, старый браузер: writeText недоступен.
    }
    const field = linkRef.current;
    if (field === null) {
      setCopyState('failed');
      return;
    }
    field.select();
    setCopyState(document.execCommand('copy') ? 'copied' : 'failed');
  }

  function checkFriendCode(): void {
    setCheckState(isCode(friendTrimmed) ? 'ok' : 'bad');
  }

  const copyStatusText =
    copyState === 'copied'
      ? copy.copiedText
      : copyState === 'invalid'
        ? copy.copyInvalidText
        : copyState === 'failed'
          ? copy.copyFailedText
          : '';
  const copyStatusClass =
    copyState === 'copied' ? 'text-emerald-700' : copyState === 'idle' ? 'text-neutral-500' : 'text-red-700';

  const checkStatusText =
    checkState === 'ok' ? copy.checkOkText : checkState === 'bad' ? copy.checkBadText : '';
  const checkStatusClass = checkState === 'ok' ? 'text-emerald-700' : checkState === 'bad' ? 'text-red-700' : 'text-neutral-500';

  return (
    <>
      <section
        className="space-y-5 rounded-xl border border-neutral-200 p-6"
        aria-labelledby="referral-share"
      >
        <h2 id="referral-share" className="text-xl font-semibold tracking-tight">
          {copy.shareHeading}
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-neutral-600">{copy.shareText}</p>

        <div className="space-y-2">
          <label htmlFor="referral-code" className="block text-sm font-medium text-neutral-900">
            {copy.codeLabel}
          </label>
          <input
            id="referral-code"
            type="text"
            value={code}
            placeholder={copy.codePlaceholder}
            autoComplete="off"
            spellCheck={false}
            aria-describedby="referral-code-hint referral-code-format referral-copy-status"
            aria-invalid={code.trim() !== '' && !codeOk}
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              setCode(event.currentTarget.value);
              setCopyState('idle');
            }}
            className={
              code.trim() !== '' && !codeOk
                ? 'w-full rounded-md border border-red-300 px-3 py-2 text-sm text-neutral-900 shadow-sm outline-none focus:border-neutral-900'
                : 'w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-sm outline-none focus:border-neutral-900'
            }
          />
          <p id="referral-code-hint" className="text-sm leading-relaxed text-neutral-500">
            {copy.codeHint}
          </p>
          <p id="referral-code-format" className="text-sm text-neutral-500">
            {copy.codeFormat}
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="sr-only" htmlFor="referral-link">
            {copy.linkLabel}
          </label>
          <input
            id="referral-link"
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
              void copyLink();
            }}
            className="shrink-0 cursor-pointer rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
          >
            {copy.copyCta}
          </button>
        </div>

        {/* Живой регион: сообщение о копировании появляется и без перезагрузки,
            и скринридер его успевает прочитать. */}
        <p
          id="referral-copy-status"
          role="status"
          aria-live="polite"
          className={`min-h-5 text-sm ${copyStatusClass}`}
        >
          {copyStatusText}
        </p>
      </section>

      <section
        className="space-y-5 rounded-xl border border-neutral-200 p-6"
        aria-labelledby="referral-check"
      >
        <h2 id="referral-check" className="text-xl font-semibold tracking-tight">
          {copy.checkHeading}
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-neutral-600">{copy.checkText}</p>

        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            checkFriendCode();
          }}
        >
          <label className="sr-only" htmlFor="referral-friend-code">
            {copy.checkLabel}
          </label>
          <input
            id="referral-friend-code"
            type="text"
            value={friendCode}
            placeholder={copy.codePlaceholder}
            autoComplete="off"
            spellCheck={false}
            aria-describedby="referral-check-status"
            aria-invalid={checkState === 'bad'}
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              setFriendCode(event.currentTarget.value);
              setCheckState('idle');
            }}
            className={
              checkState === 'bad'
                ? 'w-full rounded-md border border-red-300 px-3 py-2 text-sm text-neutral-900 shadow-sm outline-none focus:border-neutral-900'
                : 'w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-sm outline-none focus:border-neutral-900'
            }
          />
          <button
            type="submit"
            className="shrink-0 cursor-pointer rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
          >
            {copy.checkCta}
          </button>
        </form>

        <p
          id="referral-check-status"
          role="status"
          aria-live="polite"
          className={`min-h-5 text-sm ${checkStatusClass}`}
        >
          {checkStatusText}
        </p>

        {checkedCodeOk ? (
          <Link
            href={`/register?ref=${encodeURIComponent(friendTrimmed)}`}
            className="inline-flex justify-center rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
          >
            {copy.registerCta}
          </Link>
        ) : null}
      </section>
    </>
  );
}
