import type { CreditReasonKey, CreditTxView, LlmCallView } from '@/lib/admin-data';
import { formatCost, formatDelta, formatMoment } from '@/lib/admin-data';
import type { AdminCopy } from '@/lib/admin-copy';

/** Цвет бейджа основания: выдача — зелёный, списание — красный, прочее — нейтрально. */
const REASON_TONE: Record<CreditReasonKey, string> = {
  grant: 'bg-emerald-100 text-emerald-800',
  spend: 'bg-rose-100 text-rose-800',
  refund: 'bg-sky-100 text-sky-800',
  adjust: 'bg-amber-100 text-amber-800',
};

/**
 * Последние вызовы LLM: модель, шаг пайплайна, токены, реальная стоимость и
 * цена, выставленная клиенту (сохранённая `client_cost_usd` с наценкой
 * `markup_percent`). Шаг бывает `null` — вызов вне пайплайна (например профиль
 * бренда), тогда показываем прочерк.
 */
export function LlmCallsTable({ calls, copy }: { calls: readonly LlmCallView[]; copy: AdminCopy }) {
  if (calls.length === 0) {
    return <p className="text-sm text-neutral-500">{copy.emptyCalls}</p>;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
      <table className="w-full text-sm">
        <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-500">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              {copy.callsColumns.when}
            </th>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              {copy.callsColumns.account}
            </th>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              {copy.callsColumns.step}
            </th>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              {copy.callsColumns.model}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {copy.callsColumns.tokens}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {copy.callsColumns.cost}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {copy.callsColumns.clientCost}
            </th>
          </tr>
        </thead>
        <tbody>
          {calls.map((call) => (
            <tr key={call.id} className="border-b border-neutral-100 last:border-0">
              <td className="px-3 py-2 whitespace-nowrap text-neutral-500">
                {formatMoment(call.createdAt)}
              </td>
              <td className="px-3 py-2 text-neutral-900">{call.accountName}</td>
              <td className="px-3 py-2 text-neutral-500">{call.step ?? '—'}</td>
              <td className="px-3 py-2 text-neutral-500">{call.model || '—'}</td>
              <td className="px-3 py-2 text-right tabular-nums text-neutral-900">
                {call.promptTokens + call.completionTokens}
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-neutral-900">
                {formatCost(call.costUsd)}
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-neutral-900">
                {formatCost(call.clientCostUsd)}
                {call.markupPercent === 0 ? null : (
                  <span className="ml-1 text-xs text-neutral-400">+{call.markupPercent}%</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Последние движения кредитов: кто, на сколько и по какому основанию. */
export function CreditTxTable({ rows, copy }: { rows: readonly CreditTxView[]; copy: AdminCopy }) {
  if (rows.length === 0) {
    return <p className="text-sm text-neutral-500">{copy.emptyTx}</p>;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
      <table className="w-full text-sm">
        <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-500">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              {copy.txColumns.when}
            </th>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              {copy.txColumns.account}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {copy.txColumns.delta}
            </th>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              {copy.txColumns.reason}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-neutral-100 last:border-0">
              <td className="px-3 py-2 whitespace-nowrap text-neutral-500">
                {formatMoment(row.createdAt)}
              </td>
              <td className="px-3 py-2 text-neutral-900">{row.accountName}</td>
              <td className="px-3 py-2 text-right tabular-nums font-medium text-neutral-900">
                {formatDelta(row.delta)}
              </td>
              <td className="px-3 py-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${REASON_TONE[row.reason]}`}
                >
                  {copy.reasons[row.reason]}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
