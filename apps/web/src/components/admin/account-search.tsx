'use client';

import { useMemo, useState } from 'react';

import type { AccountView } from '@/lib/admin-data';
import { ACCOUNT_SEARCH_LIMIT, filterAccountsByEmail } from '@/lib/admin-data';
import { fill, type AdminCopy } from '@/lib/admin-copy';

interface Props {
  readonly accounts: readonly AccountView[];
  /** Id выбранного аккаунта; `''` — никто не выбран, формы неактивны. */
  readonly selectedId: string;
  /** Выбор аккаунта; `''` — сбросить выбор. */
  readonly onSelect: (accountId: string) => void;
  readonly copy: AdminCopy;
}

/**
 * Поиск аккаунта по почте: поле и выпадающие результаты.
 *
 * Таблицы всех аккаунтов на странице больше нет — `accounts.name` это домен, и
 * три `gmail.com` в списке неразличимы, а различает их почта. Поэтому аккаунт
 * вводят, а не ищут глазами: подстрока без регистра, не больше
 * `ACCOUNT_SEARCH_LIMIT` строк, выбор один на всю страницу.
 *
 * Пустой запрос не показывает ничего: пока аккаунт не выбран, страница пустая —
 * только итоги по всем аккаунтам и это поле.
 */
export function AccountSearch({ accounts, selectedId, onSelect, copy }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const picker = copy.accountPicker;

  const results = useMemo(
    () => filterAccountsByEmail(accounts, query, ACCOUNT_SEARCH_LIMIT),
    [accounts, query],
  );
  const selected = accounts.find((account) => account.id === selectedId);
  /** Список вариантов — только после ввода: пустой запрос ничего не ищет. */
  const showResults = open && query.trim() !== '';

  /** Строка результата становится выбранной почтой: поле показывает выбор. */
  const choose = (account: AccountView): void => {
    onSelect(account.id);
    setQuery(account.email);
    setOpen(false);
  };

  const clear = (): void => {
    onSelect('');
    setQuery('');
    setOpen(false);
  };

  /** Enter берёт первую строку: обычно она и есть то, что искали. */
  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    const first = results[0];
    if (event.key !== 'Enter' || first === undefined) {
      return;
    }
    event.preventDefault();
    choose(first);
  };

  /** Клик мимо поля закрывает список; клик по самому полю — оставляет. */
  const handleBlur = (event: React.FocusEvent<HTMLDivElement>): void => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) {
      return;
    }
    setOpen(false);
  };

  if (accounts.length === 0) {
    return <p className="text-sm text-neutral-500">{copy.emptyAccounts}</p>;
  }

  return (
    <div className="space-y-2" onBlur={handleBlur}>
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-neutral-800">{picker.label}</span>
        <input
          type="search"
          aria-expanded={showResults}
          value={query}
          placeholder={picker.placeholder}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
        />
        <span className="block text-xs text-neutral-400">{picker.hint}</span>
      </label>

      {showResults ? (
        <div className="space-y-1 rounded-xl border border-neutral-200 bg-white p-2">
          <p className="px-2 py-1 text-xs text-neutral-400">
            {results.length === 0
              ? picker.nothing
              : fill(picker.found, { count: results.length })}
          </p>
          <ul className="space-y-1">
            {results.map((account) => (
              <li key={account.id}>
                <button
                  type="button"
                  aria-current={account.id === selectedId ? 'true' : undefined}
                  // `preventDefault` на mousedown: поле не теряет фокус, и наш
                  // `onBlur` не успевает спрятать список до `onClick`.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(account)}
                  className={`w-full rounded-lg px-3 py-2 text-left hover:bg-neutral-100 ${
                    account.id === selectedId ? 'bg-amber-50' : 'bg-white'
                  }`}
                >
                  <span className="block font-medium text-neutral-900">{account.email}</span>
                  <span className="block text-xs text-neutral-400">
                    {account.name} · {account.credits} · {account.id.slice(0, 8)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {selected === undefined ? null : (
        <p className="flex flex-wrap items-center gap-3 text-sm text-emerald-800">
          <span>{fill(picker.selected, { email: selected.email })}</span>
          <button
            type="button"
            onClick={clear}
            className="rounded-md border border-neutral-300 bg-white px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
          >
            {picker.clear}
          </button>
        </p>
      )}
    </div>
  );
}
