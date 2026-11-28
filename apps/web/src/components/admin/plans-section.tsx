'use client';

import { useCallback, useEffect, useState } from 'react';

import type { PlanAdminView } from '@/lib/admin-data';
import { adminErrorText, fill, type AdminCopy } from '@/lib/admin-copy';

interface Props {
  readonly plans: readonly PlanAdminView[];
  readonly copy: AdminCopy;
  readonly onSaved: () => void;
}

interface ApiError {
  readonly error?: string;
}

interface PlanDraft {
  readonly name: string;
  readonly priceUsd: string;
  readonly budgetUsd: string;
  readonly creditsPerPeriod: number;
  readonly maxProjects: number;
  readonly isActive: boolean;
}

/**
 * Секция «Тарифы»: таблица сетки + форма правки выбранного тарифа.
 *
 * Правка отправляет только изменённые поля в `PATCH /api/admin/plans/:id`;
 * после 200 перечитываем список — так строка показывает сохранённые значения,
 * а не то, что мы набрали.
 */
export function PlansSection({ plans, copy, onSaved }: Props) {
  const [selectedId, setSelectedId] = useState(plans[0]?.id ?? '');
  const [drafts, setDrafts] = useState<Record<string, PlanDraft>>(() =>
    Object.fromEntries(plans.map((plan) => [plan.id, toDraft(plan)])),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Тарифы пришли заново (перечитывание после сохранения или по «Обновить») —
  // черновики обязаны стать снимком новых значений, иначе следующая правка
  // сравнялась бы со старыми числами и вернула их в базу.
  useEffect(() => {
    setDrafts(Object.fromEntries(plans.map((plan) => [plan.id, toDraft(plan)])));
    setSelectedId((current) =>
      plans.some((plan) => plan.id === current) ? current : (plans[0]?.id ?? ''),
    );
  }, [plans]);

  const selected = plans.find((plan) => plan.id === selectedId);
  const draft = selectedId !== '' ? drafts[selectedId] : undefined;

  const setDraftField = useCallback(
    (id: string, patch: Partial<PlanDraft>): void => {
      setDrafts((prev) => {
        const current = prev[id];
        if (current === undefined) {
          return prev;
        }
        return { ...prev, [id]: { ...current, ...patch } };
      });
    },
    [],
  );

  const resetDraft = useCallback(
    (id: string): void => {
      const plan = plans.find((candidate) => candidate.id === id);
      if (plan === undefined) {
        return;
      }
      setDrafts((prev) => ({ ...prev, [id]: toDraft(plan) }));
    },
    [plans],
  );

  const handleSave = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (selected === undefined || draft === undefined) {
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);

    const patch: Record<string, unknown> = {};
    const original = plans.find((plan) => plan.id === selected.id);
    if (original === undefined) {
      setSaving(false);
      return;
    }

    if (draft.priceUsd !== original.priceUsd) {
      patch.priceUsd = draft.priceUsd;
    }
    if (draft.budgetUsd !== original.budgetUsd) {
      patch.budgetUsd = draft.budgetUsd;
    }
    if (draft.creditsPerPeriod !== original.creditsPerPeriod) {
      patch.creditsPerPeriod = draft.creditsPerPeriod;
    }
    if (draft.maxProjects !== original.maxProjects) {
      patch.maxProjects = draft.maxProjects;
    }
    if (draft.isActive !== original.isActive) {
      patch.isActive = draft.isActive;
    }

    if (Object.keys(patch).length === 0) {
      setNotice(copy.planApplied.replace('{name}', selected.name));
      setSaving(false);
      return;
    }

    try {
      const response = await fetch(`/api/admin/plans/${selected.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const body: ApiError = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(adminErrorText(copy, body.error ?? 'body'));
        return;
      }
      setNotice(fill(copy.planApplied, { name: selected.name }));
      resetDraft(selected.id);
      onSaved();
    } catch {
      setError(copy.errors.network);
    } finally {
      setSaving(false);
    }
  };

  if (plans.length === 0) {
    return <p className="text-sm text-neutral-500">{copy.emptyPlans}</p>;
  }

  const cells = 'px-3 py-2 text-right tabular-nums';
  const headCells = 'px-3 py-2 text-right font-medium';

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-500">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                {copy.planColumns.name}
              </th>
              <th scope="col" className={headCells}>
                {copy.planColumns.price}
              </th>
              <th scope="col" className={headCells}>
                {copy.planColumns.budget}
              </th>
              <th scope="col" className={headCells}>
                {copy.planColumns.credits}
              </th>
              <th scope="col" className={headCells}>
                {copy.planColumns.maxProjects}
              </th>
              <th scope="col" className={headCells}>
                {copy.planColumns.active}
              </th>
            </tr>
          </thead>
          <tbody>
            {plans.map((plan) => (
              <tr
                key={plan.id}
                className={`cursor-pointer border-b border-neutral-100 last:border-0 ${
                  plan.id === selectedId ? 'bg-amber-50' : 'hover:bg-neutral-50'
                }`}
                onClick={() => setSelectedId(plan.id)}
              >
                <th scope="row" className="px-3 py-2 text-left font-normal">
                  <span className="block font-medium text-neutral-900">{plan.name}</span>
                </th>
                <td className={`${cells} font-medium text-neutral-900`}>{plan.priceUsd}</td>
                <td className={cells}>{plan.budgetUsd}</td>
                <td className={cells}>{plan.creditsPerPeriod}</td>
                <td className={cells}>{plan.maxProjects}</td>
                <td className={cells}>
                  {plan.isActive ? '✓' : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {draft === undefined || selected === undefined ? null : (
        <form
          onSubmit={(event) => void handleSave(event)}
          className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-6 sm:grid-cols-3"
        >
          <label className="space-y-1 text-sm">
            <span className="font-medium text-neutral-800">{copy.planPriceLabel}</span>
            <input
              type="text"
              inputMode="decimal"
              value={draft.priceUsd}
              onChange={(event) => setDraftField(selected.id, { priceUsd: event.target.value })}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-neutral-800">{copy.planBudgetLabel}</span>
            <input
              type="text"
              inputMode="decimal"
              value={draft.budgetUsd}
              onChange={(event) => setDraftField(selected.id, { budgetUsd: event.target.value })}
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-neutral-800">{copy.planCreditsLabel}</span>
            <input
              type="number"
              step={1}
              min={0}
              value={draft.creditsPerPeriod}
              onChange={(event) =>
                setDraftField(selected.id, { creditsPerPeriod: Number(event.target.value) || 0 })
              }
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-neutral-800">{copy.planMaxProjectsLabel}</span>
            <input
              type="number"
              step={1}
              min={1}
              value={draft.maxProjects}
              onChange={(event) =>
                setDraftField(selected.id, { maxProjects: Number(event.target.value) || 1 })
              }
              className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
            />
          </label>

          <label className="flex items-end gap-2 text-sm pb-2">
            <input
              type="checkbox"
              checked={draft.isActive}
              onChange={(event) => setDraftField(selected.id, { isActive: event.target.checked })}
              className="h-4 w-4 rounded border-neutral-300"
            />
            <span className="font-medium text-neutral-800">{copy.planActiveLabel}</span>
          </label>

          <div className="flex items-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
            >
              {saving ? copy.planSaving : copy.planSave}
            </button>
            <button
              type="button"
              onClick={() => resetDraft(selected.id)}
              disabled={saving}
              className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
            >
              ↺
            </button>
          </div>
        </form>
      )}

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

function toDraft(plan: PlanAdminView): PlanDraft {
  return {
    name: plan.name,
    priceUsd: plan.priceUsd,
    budgetUsd: plan.budgetUsd,
    creditsPerPeriod: plan.creditsPerPeriod,
    maxProjects: plan.maxProjects,
    isActive: plan.isActive,
  };
}
