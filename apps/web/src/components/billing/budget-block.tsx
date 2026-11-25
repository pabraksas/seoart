import { BUDGET_ROLLING_DAYS, formatDateTime, type AccountBudget } from '@/lib/billing';
import type { BillingCopy } from '@/lib/billing-copy';
import { formatCost } from '@/lib/admin-data';

interface Props {
  readonly budget: AccountBudget;
  readonly copy: BillingCopy;
  readonly locale: 'en' | 'ru';
}

/** Подстановка `{days}` в строку словаря (свой файл, без чужих хелперов). */
function fillDays(template: string, days: number): string {
  return template.split('{days}').join(String(days));
}

/**
 * Блок «Бюджет тарифа» на `/app/billing`: потолок периода, сколько потрачено,
 * сколько осталось и что включится при исчерпании.
 *
 * Чистое отображение: состояние и арифметика — в `lib/billing.ts`
 * (`loadAccountBudget`), здесь только разбор строки на четыре числа. Клиенту
 * показываем те же цифры, что видит оператор в админке, — расхождения быть не
 * может, потому что запрос один и тот же по правилу.
 */
export function BudgetBlock({ budget, copy, locale }: Props) {
  const noLimit = budget.budgetUsd === '0';
  const period =
    budget.periodEnd === null
      ? fillDays(copy.budgetPeriodRolling, BUDGET_ROLLING_DAYS)
      : formatDateTime(budget.periodEnd, locale);

  const cells = 'rounded-lg bg-neutral-50 px-4 py-3';

  return (
    <section className="space-y-4 rounded-xl border border-neutral-200 bg-white p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-neutral-800">{copy.budgetHeading}</h2>
          <p className="max-w-2xl text-sm text-neutral-600">{copy.budgetHint}</p>
        </div>
        {budget.exhausted ? (
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
            {copy.budgetExhausted}
          </span>
        ) : null}
      </div>

      <dl className="grid gap-4 sm:grid-cols-4">
        <div className={cells}>
          <dt className="text-sm text-neutral-500">{copy.budgetPlanLabel}</dt>
          <dd className="mt-1 text-xl font-semibold text-neutral-900">
            {budget.planName ?? budget.planId ?? '—'}
          </dd>
        </div>
        <div className={cells}>
          <dt className="text-sm text-neutral-500">{copy.budgetLimitLabel}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums text-neutral-900">
            {noLimit ? copy.budgetNoLimit : formatCost(budget.budgetUsd)}
          </dd>
        </div>
        <div className={cells}>
          <dt className="text-sm text-neutral-500">{copy.budgetSpentLabel}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums text-neutral-900">
            {formatCost(budget.spentUsd)}
          </dd>
        </div>
        <div className={cells}>
          <dt className="text-sm text-neutral-500">{copy.budgetRemainingLabel}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums text-neutral-900">
            {formatCost(budget.remainingUsd)}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-baseline justify-between gap-3 text-sm">
        <span className="text-neutral-500">{period}</span>
        <span className="text-neutral-500">
          {copy.budgetModeLabel}:{' '}
          <span className="font-medium text-neutral-900">{copy.budgetPolicies[budget.policy]}</span>
        </span>
      </div>

      {noLimit ? <p className="text-sm text-neutral-500">{copy.budgetNoLimitHint}</p> : null}
    </section>
  );
}
