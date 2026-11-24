import type { AccountView } from '@/lib/admin-data';
import { formatCost } from '@/lib/admin-data';
import type { AdminCopy } from '@/lib/admin-copy';

interface Props {
  readonly accounts: readonly AccountView[];
  readonly copy: AdminCopy;
}

/**
 * Таблица аккаунтов: сальдо, число сайтов и статей, вызовы LLM и их
 * себестоимость. Чистое отображение — состояния нет, данные приходят с сервера
 * или после перезагрузки свода.
 */
export function AccountsTable({ accounts, copy }: Props) {
  if (accounts.length === 0) {
    return <p className="text-sm text-neutral-500">{copy.emptyAccounts}</p>;
  }

  const cells = 'px-3 py-2 text-right tabular-nums';
  const headCells = 'px-3 py-2 text-right font-medium';

  return (
    <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
      <table className="w-full text-sm">
        <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-500">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              {copy.columns.account}
            </th>
            <th scope="col" className={headCells}>
              {copy.columns.credits}
            </th>
            <th scope="col" className={headCells}>
              {copy.columns.projects}
            </th>
            <th scope="col" className={headCells}>
              {copy.columns.articles}
            </th>
            <th scope="col" className={headCells}>
              {copy.columns.llmCalls}
            </th>
            <th scope="col" className={headCells}>
              {copy.columns.cost}
            </th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((account) => (
            <tr key={account.id} className="border-b border-neutral-100 last:border-0">
              <th scope="row" className="px-3 py-2 text-left font-normal">
                <span className="block font-medium text-neutral-900">{account.name}</span>
                <span className="block text-xs text-neutral-400">{account.id.slice(0, 8)}</span>
              </th>
              <td className={`${cells} font-medium text-neutral-900`}>{account.credits}</td>
              <td className={cells}>{account.projects}</td>
              <td className={cells}>{account.articles}</td>
              <td className={cells}>{account.llmCalls}</td>
              <td className={cells}>{formatCost(account.costUsd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
