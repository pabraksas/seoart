'use client';

import { useCallback, useState } from 'react';

import type { AdminOverview, CreditReasonKey } from '@/lib/admin-data';
import {
  CREDIT_REASONS,
  formatCost,
  formatDelta,
  formatMoment,
  isUuid,
} from '@/lib/admin-data';
import { adminErrorText, fill, type AdminCopy } from '@/lib/admin-copy';

import { AccountsTable } from './accounts-table';
import { CreditTxTable, LlmCallsTable } from './recent-flows';

interface Props {
  readonly initial: AdminOverview;
  readonly copy: AdminCopy;
  /** Момент, когда сервер собрал первоначальный свод (ISO). */
  readonly generatedAt: string;
}

/** Тело успешного отказа API: `{ error: 'код' }`. */
interface ApiError {
  readonly error?: string;
}

/**
 * Операторская панель: сводка, таблица аккаунтов, форма выдачи кредитов и два
 * журнала.
 *
 * Данные приходят с сервера (страница рендерит их сразу), а после успешной
 * операции и по кнопке «Обновить» перечитываются с `/api/admin/overview` —
 * так таблица показывает реальное сальдо, а не то, что мы сами посчитали.
 */
export function AdminPanel({ initial, copy, generatedAt }: Props) {
  const [overview, setOverview] = useState<AdminOverview>(initial);
  const [updatedAt, setUpdatedAt] = useState(generatedAt);
  const [accountId, setAccountId] = useState(initial.accounts[0]?.id ?? '');
  const [delta, setDelta] = useState('10');
  const [reason, setReason] = useState<CreditReasonKey>('grant');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    setRefreshing(true);
    try {
      const response = await fetch('/api/admin/overview', { cache: 'no-store' });
      if (!response.ok) {
        const body: ApiError = await response.json().catch(() => ({}));
        setError(adminErrorText(copy, body.error ?? 'network'));
        return;
      }
      const data = (await response.json()) as AdminOverview;
      setOverview(data);
      setUpdatedAt(new Date().toISOString());
      // Аккаунт могли удалить между загрузками: снимаем выбор, иначе форма
      // отправит uuid, которого больше нет.
      if (!data.accounts.some((account) => account.id === accountId)) {
        setAccountId(data.accounts[0]?.id ?? '');
      }
    } catch {
      setError(copy.errors.network);
    } finally {
      setRefreshing(false);
    }
  }, [accountId, copy]);

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/credits', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ accountId, delta: delta.trim(), reason }),
      });
      const body: ApiError & { balance?: number } = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(adminErrorText(copy, body.error ?? 'body'));
        return;
      }
      setNotice(
        fill(copy.applied, {
          name: overview.accounts.find((account) => account.id === accountId)?.name ?? accountId,
          delta: formatDelta(Number(delta.trim()) || 0),
          balance: body.balance ?? 0,
        }),
      );
      await reload();
    } catch {
      setError(copy.errors.network);
    } finally {
      setBusy(false);
    }
  };

  const selected = overview.accounts.find((account) => account.id === accountId);
  const canSubmit = isUuid(accountId) && delta.trim() !== '' && !busy;
  const totals = overview.totals;

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-lg font-semibold text-neutral-800">
            {fill(copy.totalsTitle, { accounts: totals.accounts })}
          </h2>
          <div className="flex items-center gap-3">
            <span className="text-xs text-neutral-400">
              {copy.updatedLabel} {formatMoment(updatedAt)}
            </span>
            <button
              type="button"
              onClick={() => void reload()}
              disabled={refreshing}
              className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
            >
              {refreshing ? copy.refreshing : copy.refresh}
            </button>
          </div>
        </div>

        <dl className="grid gap-6 rounded-xl border border-neutral-200 bg-white p-6 sm:grid-cols-3 lg:grid-cols-6">
          <div className="space-y-1">
            <dt className="text-sm text-neutral-500">{copy.totals.credits}</dt>
            <dd className="text-xl font-semibold text-neutral-900">{totals.credits}</dd>
          </div>
          <div className="space-y-1">
            <dt className="text-sm text-neutral-500">{copy.totals.projects}</dt>
            <dd className="text-xl font-semibold text-neutral-900">{totals.projects}</dd>
          </div>
          <div className="space-y-1">
            <dt className="text-sm text-neutral-500">{copy.totals.articles}</dt>
            <dd className="text-xl font-semibold text-neutral-900">{totals.articles}</dd>
          </div>
          <div className="space-y-1">
            <dt className="text-sm text-neutral-500">{copy.totals.llmCalls}</dt>
            <dd className="text-xl font-semibold text-neutral-900">{totals.llmCalls}</dd>
          </div>
          <div className="space-y-1">
            <dt className="text-sm text-neutral-500">{copy.totals.cost}</dt>
            <dd className="text-xl font-semibold text-neutral-900">
              {formatCost(totals.costUsd)}
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="text-sm text-neutral-500">{copy.totals.accounts}</dt>
            <dd className="text-xl font-semibold text-neutral-900">{totals.accounts}</dd>
          </div>
        </dl>
      </section>

      <section className="space-y-3">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-neutral-800">{copy.creditsTitle}</h2>
          <p className="max-w-2xl text-sm text-neutral-600">{copy.creditsHint}</p>
        </div>

        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-6 sm:grid-cols-3"
        >
          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="font-medium text-neutral-800">{copy.accountLabel}</span>
            <select
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            >
              <option value="">—</option>
              {overview.accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.credits}
                </option>
              ))}
            </select>
            <span className="block text-xs text-neutral-400">
              {selected === undefined
                ? copy.accountHint
                : fill(copy.balanceNow, { balance: selected.credits })}
            </span>
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-neutral-800">{copy.deltaLabel}</span>
            <input
              type="number"
              step={1}
              value={delta}
              onChange={(event) => setDelta(event.target.value)}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
            <span className="block text-xs text-neutral-400">{copy.deltaHint}</span>
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-neutral-800">{copy.reasonLabel}</span>
            <select
              value={reason}
              onChange={(event) => setReason(event.target.value as CreditReasonKey)}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            >
              {CREDIT_REASONS.map((value) => (
                <option key={value} value={value}>
                  {copy.reasons[value]}
                </option>
              ))}
            </select>
            <span className="block text-xs text-neutral-400">{copy.reasonHint}</span>
          </label>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={!canSubmit}
              className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
            >
              {busy ? copy.submitting : copy.submit}
            </button>
          </div>
        </form>

        {error !== null ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            {error}
          </div>
        ) : null}

        {notice !== null ? (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
          >
            {notice}
          </div>
        ) : null}
      </section>

      <section className="space-y-3">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-neutral-800">{copy.accountsTitle}</h2>
          <p className="max-w-2xl text-sm text-neutral-600">{copy.accountsHint}</p>
        </div>
        <AccountsTable accounts={overview.accounts} copy={copy} />
      </section>

      <section className="space-y-3">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-neutral-800">{copy.costTitle}</h2>
          <p className="max-w-2xl text-sm text-neutral-600">{copy.costHint}</p>
        </div>
        <LlmCallsTable calls={overview.llmCalls} copy={copy} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-neutral-800">{copy.txTitle}</h2>
        <CreditTxTable rows={overview.creditTransactions} copy={copy} />
      </section>
    </div>
  );
}
