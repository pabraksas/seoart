'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import type { AccountView, LicenseView, PlanAdminView } from '@/lib/admin-data';
import { formatCost, formatMoment, isUuid } from '@/lib/admin-data';
import { adminErrorText, fill, type AdminCopy } from '@/lib/admin-copy';

interface Props {
  /** Лицензии выбранного аккаунта: список фильтрует родитель. */
  readonly licenses: readonly LicenseView[];
  /** Все аккаунты — нужны только для подписей строк (почты). */
  readonly accounts: readonly AccountView[];
  /** Аккаунт, выбранный поиском: он же адресат выдачи лицензии. */
  readonly selectedAccountId: string;
  readonly plans: readonly PlanAdminView[];
  readonly copy: AdminCopy;
  /**
   * Перечитать лицензии и сводку аккаунтов: выдача лицензии зачисляет кредиты,
   * поэтому баланс в карточке аккаунта тоже становится просроченным.
   */
  readonly onSaved: () => void;
}

interface ApiError {
  readonly error?: string;
  readonly credits?: number;
  readonly balance?: number;
}

/** Период по умолчанию в форме выдачи: 30 дней от сегодняшнего момента. */
const DEFAULT_PERIOD_DAYS = 30;

const DAY_MS = 86_400_000;

/**
 * ISO-момент → значение поля `datetime-local`.
 *
 * Берём компоненты UTC, потому что так же показываются даты во всей админке
 * (`formatMoment` печатает UTC), и потому что сервер разбирает строку без
 * смещения тоже в UTC. В местном времени браузера значение уехало бы на
 * часовой пояс при каждом сохранении, а так поле и таблица показывают одно и то
 * же, и повторная отправка неизменного значения ничего не сдвигает.
 */
function toInputValue(raw: string): string {
  if (raw === '') {
    return '';
  }
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (value: number): string => String(value).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`
  );
}

/** Конец периода по умолчанию: ровно через 30 дней, в формате поля. */
function defaultPeriodEnd(): string {
  return toInputValue(new Date(Date.now() + DEFAULT_PERIOD_DAYS * DAY_MS).toISOString());
}

/**
 * Секция «Лицензии»: список выданных подписок, форма выдачи и форма переноса
 * конца периода.
 *
 * Формы написаны намеренно раздельно: выдача трогает кредиты и оставляет строку
 * биллинга, а перенос даты меняет только дату и ничего не начисляет. После 200
 * обе формы зовут `onSaved()` — список показывает то, что легло в базу, а не то,
 * что мы отправили.
 */
export function LicensesSection({
  licenses,
  accounts,
  selectedAccountId,
  plans,
  copy,
  onSaved,
}: Props) {
  const [planId, setPlanId] = useState(plans[0]?.id ?? '');
  const [periodEnd, setPeriodEnd] = useState<string>(defaultPeriodEnd);
  const [reference, setReference] = useState('');
  const [issuing, setIssuing] = useState(false);

  const [moveId, setMoveId] = useState('');
  const [moveDate, setMoveDate] = useState('');
  const [moving, setMoving] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Подпись аккаунта — почта: доменов (`accounts.name`) у нас несколько одинаковых. */
  const accountLabels = useMemo(
    () => new Map(accounts.map((account) => [account.id, account.email])),
    [accounts],
  );
  const planNames = useMemo(() => new Map(plans.map((plan) => [plan.id, plan.name])), [plans]);
  const selected = accounts.find((account) => account.id === selectedAccountId);

  // Тарифы приходят после гидратации: первоначальный выбор мог остаться пустым
  // или указать на удалённый план — подставляем первый доступный.
  useEffect(() => {
    setPlanId((current) =>
      plans.some((plan) => plan.id === current) ? current : (plans[0]?.id ?? ''),
    );
  }, [plans]);

  const canIssue =
    isUuid(selectedAccountId) && planId !== '' && periodEnd !== '' && !issuing;
  const canMove = isUuid(moveId) && moveDate !== '' && !moving;

  /** Строка таблицы выбирает лицензию для формы переноса и подставляет её дату. */
  const selectLicense = useCallback(
    (id: string): void => {
      const license = licenses.find((candidate) => candidate.id === id);
      setMoveId(id);
      setMoveDate(toInputValue(license?.currentPeriodEnd ?? ''));
    },
    [licenses],
  );

  const handleIssue = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setIssuing(true);
    setError(null);
    setNotice(null);
    try {
      const trimmed = reference.trim();
      const response = await fetch('/api/admin/licenses', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          accountId: selectedAccountId,
          planId,
          periodEnd,
          reference: trimmed === '' ? null : trimmed,
        }),
      });
      const body: ApiError = await response.json().catch(() => ({}));
      if (response.status === 409) {
        setError(copy.licenseDuplicate);
        return;
      }
      if (!response.ok) {
        setError(adminErrorText(copy, body.error ?? 'body'));
        return;
      }
      setNotice(
        fill(copy.licenseIssued, {
          name: accountLabels.get(selectedAccountId) ?? selectedAccountId,
          credits: body.credits ?? 0,
          balance: body.balance ?? 0,
        }),
      );
      setReference('');
      onSaved();
    } catch {
      setError(copy.errors.network);
    } finally {
      setIssuing(false);
    }
  };

  const handleMove = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (!isUuid(moveId)) {
      setError(copy.errors.notFound);
      return;
    }

    setMoving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/licenses/${moveId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ periodEnd: moveDate }),
      });
      const body: ApiError = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(adminErrorText(copy, body.error ?? 'body'));
        return;
      }
      setNotice(copy.licenseMoved);
      onSaved();
    } catch {
      setError(copy.errors.network);
    } finally {
      setMoving(false);
    }
  };

  const cells = 'px-3 py-2 text-right tabular-nums';
  const headCells = 'px-3 py-2 text-right font-medium';
  const fieldClass =
    'mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900';

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        {licenses.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">
            {selected === undefined ? copy.noAccountHint : copy.emptyLicenses}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-500">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  {copy.licenseColumns.account}
                </th>
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  {copy.licenseColumns.plan}
                </th>
                <th scope="col" className={headCells}>
                  {copy.licenseColumns.periodEnd}
                </th>
                <th scope="col" className={headCells}>
                  {copy.licenseColumns.credits}
                </th>
                <th scope="col" className={headCells}>
                  {copy.licenseColumns.budget}
                </th>
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  {copy.licenseColumns.provider}
                </th>
              </tr>
            </thead>
            <tbody>
              {licenses.map((license) => (
                <tr
                  key={license.id}
                  className={`cursor-pointer border-b border-neutral-100 last:border-0 ${
                    license.id === moveId ? 'bg-amber-50' : 'hover:bg-neutral-50'
                  }`}
                  onClick={() => selectLicense(license.id)}
                >
                  <th scope="row" className="px-3 py-2 text-left font-normal">
                    <span className="block font-medium text-neutral-900">
                      {(license.accountId === null
                        ? undefined
                        : accountLabels.get(license.accountId)) ?? '—'}
                    </span>
                    <span className="block text-xs text-neutral-400">{license.id.slice(0, 8)}</span>
                  </th>
                  <td className="px-3 py-2 text-left text-neutral-700">
                    {(license.planId === null ? undefined : planNames.get(license.planId)) ?? '—'}
                  </td>
                  <td className={cells}>{formatMoment(license.currentPeriodEnd)}</td>
                  <td className={cells}>{license.creditsSnapshot}</td>
                  <td className={cells}>{formatCost(license.budgetSnapshot)}</td>
                  <td className="px-3 py-2 text-left text-neutral-700">
                    <span className="block">{license.provider}</span>
                    <span className="block text-xs text-neutral-400">
                      {license.providerRef} · {license.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <form
        onSubmit={(event) => void handleIssue(event)}
        className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-6 sm:grid-cols-2"
      >
        <h3 className="text-base font-semibold text-neutral-800 sm:col-span-2">
          {copy.licenseIssueTitle}
        </h3>
        <p className="text-sm text-neutral-600 sm:col-span-2">{copy.licenseIssueHint}</p>

        <div className="space-y-1 text-sm">
          <span className="font-medium text-neutral-800">{copy.licenseAccountLabel}</span>
          <p
            className={`mt-1 block w-full rounded-md border px-3 py-2 ${
              selected === undefined
                ? 'border-dashed border-neutral-300 bg-neutral-50 text-neutral-400'
                : 'border-neutral-200 bg-neutral-50 text-neutral-900'
            }`}
          >
            {selected === undefined
              ? copy.noAccountHint
              : `${selected.email} · ${selected.credits}`}
          </p>
        </div>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-neutral-800">{copy.licensePlanLabel}</span>
          <select value={planId} onChange={(event) => setPlanId(event.target.value)} className={fieldClass}>
            <option value="">—</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name} · {plan.creditsPerPeriod}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-neutral-800">{copy.licensePeriodEndLabel}</span>
          <input
            type="datetime-local"
            value={periodEnd}
            onChange={(event) => setPeriodEnd(event.target.value)}
            className={fieldClass}
          />
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-neutral-800">{copy.licenseReferenceLabel}</span>
          <input
            type="text"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            className={fieldClass}
          />
          <span className="block text-xs text-neutral-400">{copy.licenseReferenceHint}</span>
        </label>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={!canIssue}
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
          >
            {issuing ? copy.licenseIssueSubmitting : copy.licenseIssueSubmit}
          </button>
        </div>
      </form>

      <form
        onSubmit={(event) => void handleMove(event)}
        className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-6 sm:grid-cols-3"
      >
        <h3 className="text-base font-semibold text-neutral-800 sm:col-span-3">
          {copy.licenseMoveTitle}
        </h3>
        <p className="text-sm text-neutral-600 sm:col-span-3">{copy.licenseMoveHint}</p>

        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="font-medium text-neutral-800">{copy.licenseMoveIdLabel}</span>
          <select
            value={moveId}
            onChange={(event) => selectLicense(event.target.value)}
            className={fieldClass}
          >
            <option value="">—</option>
            {licenses.map((license) => (
              <option key={license.id} value={license.id}>
                {(license.accountId === null ? undefined : accountLabels.get(license.accountId)) ??
                  '—'}{' '}
                · {license.id.slice(0, 8)} · {formatMoment(license.currentPeriodEnd)}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-neutral-800">{copy.licenseMoveDateLabel}</span>
          <input
            type="datetime-local"
            value={moveDate}
            onChange={(event) => setMoveDate(event.target.value)}
            className={fieldClass}
          />
        </label>

        <div className="flex items-end sm:col-span-3">
          <button
            type="submit"
            disabled={!canMove}
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
          >
            {moving ? copy.licenseMoveSubmitting : copy.licenseMoveSubmit}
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
    </div>
  );
}
