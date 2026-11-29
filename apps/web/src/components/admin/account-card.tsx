import type { AccountView } from '@/lib/admin-data';
import { formatCost } from '@/lib/admin-data';
import { fill, type AdminCopy } from '@/lib/admin-copy';

interface Props {
  /** Выбранный аккаунт; `undefined` — никто не выбран. */
  readonly account: AccountView | undefined;
  readonly copy: AdminCopy;
}

/**
 * Карточка выбранного аккаунта: почта, имя, id, кредиты, сайты, статьи, вызовы
 * LLM, три денежные колонки, бюджет периода и его политика.
 *
 * Это замена таблице всех аккаунтов: оператору нужны числа одного счёта, а не
 * простыня из двух сотен доменов. Числа приходят из свода (`/api/admin/overview`)
 * и после каждой операции перечитываются из базы — карточка показывает то, что
 * легло, а не то, что мы отправили.
 */
export function AccountCard({ account, copy }: Props) {
  const card = copy.accountCard;

  if (account === undefined) {
    return (
      <p
        role="status"
        className="rounded-xl border border-dashed border-neutral-300 bg-white p-6 text-sm text-neutral-500"
      >
        {card.empty}
      </p>
    );
  }

  const counters: readonly { readonly label: string; readonly value: number }[] = [
    { label: copy.columns.credits, value: account.credits },
    { label: copy.columns.projects, value: account.projects },
    { label: copy.columns.articles, value: account.articles },
    { label: copy.columns.llmCalls, value: account.llmCalls },
  ];

  const money: readonly { readonly label: string; readonly value: string; readonly tone: string }[] =
    [
      { label: copy.columns.cost, value: formatCost(account.costUsd), tone: 'text-neutral-900' },
      {
        label: copy.columns.clientCost,
        value: formatCost(account.clientCostUsd),
        tone: 'text-neutral-900',
      },
      { label: copy.columns.margin, value: formatCost(account.marginUsd), tone: 'text-emerald-700' },
    ];

  return (
    <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-6">
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-neutral-800">{card.title}</h3>
        <p className="break-all text-lg font-semibold text-neutral-900">{account.email}</p>
      </div>

      <p className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-neutral-500">
        <span>
          {card.nameLabel}: <span className="text-neutral-700">{account.name}</span>
        </span>
        <span>
          {card.idLabel}: <span className="tabular-nums text-neutral-700">{account.id}</span>
        </span>
      </p>

      <dl className="grid gap-6 sm:grid-cols-3 lg:grid-cols-4">
        {counters.map((item) => (
          <div key={item.label} className="space-y-1">
            <dt className="text-sm text-neutral-500">{item.label}</dt>
            <dd className="text-xl font-semibold tabular-nums text-neutral-900">{item.value}</dd>
          </div>
        ))}
        {money.map((item) => (
          <div key={item.label} className="space-y-1">
            <dt className="text-sm text-neutral-500">{item.label}</dt>
            <dd className={`text-xl font-semibold tabular-nums ${item.tone}`}>{item.value}</dd>
          </div>
        ))}
      </dl>

      <p className="space-y-1 text-sm text-neutral-600">
        <span className="block">
          {fill(copy.policyBudget, {
            budget: formatCost(account.budgetUsd),
            spent: formatCost(account.budgetSpentUsd),
            left: formatCost(account.budgetRemainingUsd),
          })}
        </span>
        <span className="block text-xs text-neutral-500">
          {card.policyLabel}: {copy.policies[account.budgetPolicy]}
        </span>
      </p>
    </div>
  );
}
