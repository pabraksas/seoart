'use client';

import { useState } from 'react';

import {
  formatDateTime,
  isFreePlanPrice,
  usdLabel,
  type AccountBilling,
  type Plan,
} from '@/lib/billing';
import { checkoutErrorText, type BillingCopy } from '@/lib/billing-copy';

/** Возврат из формы оплаты: `?status=success|cancelled`. */
export type BillingQueryStatus = 'success' | 'cancelled' | null;

interface Props {
  readonly plans: readonly Plan[];
  readonly billing: AccountBilling;
  readonly copy: BillingCopy;
  /** Ложь, если `STRIPE_SECRET_KEY` пуст: кнопка остаётся, но объясняем зачем. */
  readonly checkoutReady: boolean;
  readonly webhookReady: boolean;
  readonly queryStatus: BillingQueryStatus;
  readonly locale: 'en' | 'ru';
}

/**
 * Карточки тарифов, подписка и журнал кредитов.
 *
 * Кнопка не прячется при незаблокированном платеже: она ведёт к честному
 * 503 с текстом «оплата не настроена». Так разработчик видит и кнопку, и
 * причину, по которой она не работает, а не пустую страницу.
 */
export function BillingClient({
  plans,
  billing,
  copy,
  checkoutReady,
  webhookReady,
  queryStatus,
  locale,
}: Props) {
  const [pendingPlan, setPendingPlan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const subscribe = async (planId: string): Promise<void> => {
    setPendingPlan(planId);
    setError(null);
    try {
      const response = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ planId }),
      });
      const data: { url?: string; error?: string } = await response.json().catch(() => ({}));

      if (response.ok && typeof data.url === 'string') {
        window.location.assign(data.url);
        return;
      }

      setPendingPlan(null);
      setError(checkoutErrorText(data.error ?? 'unknown', copy));
    } catch {
      setPendingPlan(null);
      setError(copy.errors.network);
    }
  };

  const statusBanner =
    queryStatus === 'success'
      ? { title: copy.paidTitle, text: copy.paidText, tone: 'emerald' as const }
      : queryStatus === 'cancelled'
        ? { title: copy.cancelledTitle, text: copy.cancelledText, tone: 'amber' as const }
        : null;

  return (
    <div className="space-y-8">
      {statusBanner !== null ? (
        <div
          role="status"
          className={`rounded-xl border p-4 ${
            statusBanner.tone === 'emerald'
              ? 'border-emerald-200 bg-emerald-50'
              : 'border-amber-200 bg-amber-50'
          }`}
        >
          <p className="text-sm font-medium text-neutral-900">{statusBanner.title}</p>
          <p className="mt-1 text-sm text-neutral-700">{statusBanner.text}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-3 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
          >
            {copy.refreshCta}
          </button>
        </div>
      ) : null}

      {!checkoutReady || !webhookReady ? (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-medium text-neutral-900">{copy.notConfiguredTitle}</p>
          <p className="mt-1 text-sm text-neutral-700">{copy.notConfiguredText}</p>
        </div>
      ) : null}

      <section className="grid gap-6 sm:grid-cols-2">
        <div className="rounded-xl border border-neutral-200 p-6">
          <p className="text-sm text-neutral-500">{copy.balanceLabel}</p>
          <p className="mt-2 text-4xl font-semibold tracking-tight text-neutral-900">
            {billing.credits}
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 p-6">
          <h2 className="text-sm font-semibold text-neutral-800">{copy.subscriptionHeading}</h2>
          {billing.subscription === null ? (
            <p className="mt-2 text-sm text-neutral-600">{copy.noSubscription}</p>
          ) : (
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-neutral-500">{copy.subscriptionPlanLabel}</dt>
                <dd className="font-medium text-neutral-900">
                  {billing.subscription.planId ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-neutral-500">{copy.subscriptionStatusLabel}</dt>
                <dd className="font-medium text-neutral-900">
                  {copy.statuses[billing.subscription.status]}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-neutral-500">{copy.subscriptionPeriodEndLabel}</dt>
                <dd className="font-medium text-neutral-900">
                  {formatDateTime(billing.subscription.currentPeriodEnd, locale) || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-neutral-500">{copy.subscriptionSnapshotLabel}</dt>
                <dd className="font-medium text-neutral-900">
                  {billing.subscription.creditsSnapshot ?? '—'}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-neutral-800">{copy.plansHeading}</h2>

        {error !== null ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-900">{error}</p>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          {plans.map((plan) => {
            const free = isFreePlanPrice(plan.priceUsd);
            const current = billing.planId === plan.id;
            const price = usdLabel(plan.priceUsd);

            return (
              <article
                key={plan.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-neutral-200 p-6"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-neutral-900">{plan.name}</h3>
                    {current ? (
                      <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
                        {copy.currentPlanBadge}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-2xl font-semibold tracking-tight text-neutral-900">
                    {price === '' ? copy.priceUnknown : price}
                    {free ? null : (
                      <span className="text-sm font-normal text-neutral-500">{copy.perMonth}</span>
                    )}
                  </p>
                  <ul className="space-y-1 text-sm text-neutral-600">
                    <li>
                      {plan.creditsPerPeriod} {copy.creditsUnit}
                    </li>
                    <li>
                      {plan.maxProjects} {copy.projectsUnit}
                    </li>
                  </ul>
                </div>

                {free ? (
                  <span className="rounded-md border border-neutral-200 px-3 py-2 text-center text-sm text-neutral-600">
                    {copy.freeBadge}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void subscribe(plan.id)}
                    disabled={pendingPlan !== null}
                    className="rounded-md bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60"
                  >
                    {pendingPlan === plan.id ? copy.processingCta : copy.chooseCta}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-neutral-800">{copy.historyHeading}</h2>
        {billing.transactions.length === 0 ? (
          <p className="text-sm text-neutral-600">{copy.historyEmpty}</p>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
            {billing.transactions.map((transaction) => (
              <li
                key={transaction.id}
                className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
              >
                <span className="text-neutral-600">
                  {copy.historyReasons[
                    transaction.reason as keyof BillingCopy['historyReasons']
                  ] ?? transaction.reason}
                  <span className="text-neutral-400">
                    {' · '}
                    {formatDateTime(transaction.createdAt, locale)}
                  </span>
                </span>
                <span
                  className={`font-medium ${
                    transaction.delta >= 0 ? 'text-emerald-700' : 'text-neutral-900'
                  }`}
                >
                  {transaction.delta >= 0 ? `+${transaction.delta}` : transaction.delta}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
