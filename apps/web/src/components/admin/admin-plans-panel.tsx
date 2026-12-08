'use client';

import { useCallback, useState } from 'react';

import type { PlanAdminView } from '@/lib/admin-data';
import { adminErrorText, type AdminCopy } from '@/lib/admin-copy';

import { PlansSection } from './plans-section';

interface Props {
  /** Сетка, прочитанная на сервере при открытии страницы. */
  readonly initial: readonly PlanAdminView[];
  readonly copy: AdminCopy;
}

/** Тело отказа API: `{ error: 'код' }`. */
interface ApiError {
  readonly error?: string;
}

/**
 * Страница тарифов: держит сетку в состоянии и перечитывает её после правки.
 *
 * `PlansSection` — презентационная: сама правит выбранный тариф, а после 200
 * зовёт `onSaved`. Здесь `onSaved` перечитывает `GET /api/admin/plans`, поэтому
 * таблица показывает сохранённые значения, а не то, что мы отправили.
 */
export function AdminPlansPanel({ initial, copy }: Props) {
  const [plans, setPlans] = useState<readonly PlanAdminView[]>(initial);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    try {
      const response = await fetch('/api/admin/plans', { cache: 'no-store' });
      if (!response.ok) {
        const body: ApiError = await response.json().catch(() => ({}));
        setError(adminErrorText(copy, body.error ?? 'network'));
        return;
      }
      const data = (await response.json()) as { plans?: PlanAdminView[] };
      setPlans(data.plans ?? []);
    } catch {
      setError(copy.errors.network);
    }
  }, [copy]);

  return (
    <div className="space-y-4">
      <PlansSection plans={plans} copy={copy} onSaved={() => void reload()} />

      {error !== null ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {error}
        </div>
      ) : null}
    </div>
  );
}
