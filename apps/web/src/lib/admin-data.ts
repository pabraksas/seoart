/**
 * Данные админки: `/admin`, `GET /api/admin/overview`, `POST /api/admin/credits`.
 *
 * Разделение такое: чистые функции (разбор тела, приведение строк БД, суммы,
 * форматирование) проверяются юнит-тестами без базы и без HTTP, а
 * `loadAdminOverview` и `applyCreditAdjustment` — тонкие обёртки над SQL: их
 * проверяет прогон в браузере и curl.
 *
 * `drizzle-orm` в web не завязан: запросы идут через `db.$client` (сырой SQL
 * postgres.js), как в остальных роутах.
 */

import type { Db } from '@seobot/db';

/** Основания движения кредитов — значения enum `credit_reason`. */
export const CREDIT_REASONS = ['grant', 'spend', 'refund', 'adjust'] as const;

export type CreditReasonKey = (typeof CREDIT_REASONS)[number];

/**
 * Потолок одной ручной операции. Опечатка в форме («1000000 вместо 100») не
 * должна накручивать аккаунту миллион кредитов: столько не выдаёт ни один
 * тариф, значит это ошибка ввода.
 */
export const CREDIT_DELTA_LIMIT = 100_000;

/** Сколько последних строк журнала кредитов и вызовов LLM отдаём на страницу. */
export const RECENT_LIMIT = 12;

/** Сколько аккаунтов показывает таблица: выше — только поиском, не в MVP. */
export const ACCOUNTS_LIMIT = 200;

/** scale(12,6) у `llm_calls.cost_usd`: в долларе храним шесть знаков. */
const USD_SCALE = 1_000_000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Формат uuid: им проверяют `accountId` из тела запроса. */
export function isUuid(raw: unknown): raw is string {
  return typeof raw === 'string' && UUID_RE.test(raw);
}

/** Основание из тела — одно из четырёх известных? Иначе это мусорный текст. */
export function isCreditReason(raw: unknown): raw is CreditReasonKey {
  return typeof raw === 'string' && (CREDIT_REASONS as readonly string[]).includes(raw);
}

/**
 * Целое из значения postgres.js (число, строка «5», `null`). Мусор — 0.
 * Знак сохраняем: `delta` бывает отрицательным.
 */
export function toInt(raw: unknown): number {
  const parsed =
    typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? '').trim(), 10);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return Math.trunc(parsed);
}

/** Тот же `toInt`, но отрицательное читается как 0: счётчики не бывают < 0. */
export function toCount(raw: unknown): number {
  return Math.max(0, toInt(raw));
}

/**
 * Долларов из значения numeric → целое число микроцентов (1e-6 USD).
 *
 * Считаем в целых, потому что float на `0.1 + 0.2` даёт хвост
 * `0.30000000000000004`, а себестоимость складываем по десяткам строк.
 * Мусор, `null` и отрицательное — 0: себестоимость не бывает отрицательной.
 */
export function usdMicro(raw: unknown): number {
  const parsed =
    typeof raw === 'number' ? raw : Number.parseFloat(String(raw ?? '').trim());
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }
  return Math.round(parsed * USD_SCALE);
}

/** Обратный ход: микроценты → строка долларов без хвостовых нулей. */
export function fromUsdMicro(micro: unknown): string {
  const total = toCount(micro);
  const whole = Math.floor(total / USD_SCALE);
  const fraction = String(total % USD_SCALE)
    .padStart(6, '0')
    .replace(/0+$/u, '');
  return fraction === '' ? String(whole) : `${whole}.${fraction}`;
}

/** Сумма себестоимости по строкам numeric: точное сложение, результат — строка. */
export function sumUsd(values: readonly unknown[]): string {
  return fromUsdMicro(values.reduce<number>((total, value) => total + usdMicro(value), 0));
}

/** Себестоимость для таблицы: `$1.234567`, максимум 6 знаков, мусор → `$0`. */
export function formatCost(raw: unknown): string {
  return `$${fromUsdMicro(usdMicro(raw))}`;
}

/**
 * Момент времени → ISO-строка. postgres.js отдаёт `Date`, из JSON приходит
 * строка; пустое и битое — пустая строка, а не `Invalid Date`.
 */
export function isoOf(raw: unknown): string {
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? '' : raw.toISOString();
  }
  if (typeof raw === 'string' && raw !== '') {
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
  }
  return '';
}

/**
 * Сдвиг кредита со знаком: «+10», «−3».
 *
 * Минус берём «длинным» (U+2212), а не дефисом: в таблице числа с дефисом
 * читаются как тире, а знак минус — как вычитание.
 */
export function formatDelta(delta: number): string {
  const value = toInt(delta);
  if (value > 0) {
    return `+${value}`;
  }
  if (value < 0) {
    return `−${Math.abs(value)}`;
  }
  return '0';
}

/** Момент для таблиц: «2026-11-24 15:04» (UTC); пустое и битое — «—». */
export function formatMoment(raw: unknown): string {
  const iso = isoOf(raw);
  if (iso === '') {
    return '—';
  }
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

/** Машинные коды отказа админки; тексты — `AdminCopy.errors`. */
export type AdminErrorCode =
  | 'body'
  | 'accountId'
  | 'delta'
  | 'reason'
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'insufficient'
  | 'network';

/** Разбор тела POST: значение или код ошибки. */
export type ParseResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: AdminErrorCode };

/** Команда ручной выдачи/списания кредита. */
export interface CreditsCommand {
  readonly accountId: string;
  readonly delta: number;
  readonly reason: CreditReasonKey;
}

/**
 * Целое `delta` из числа или строки («-5»).
 *
 * Дробь, `NaN`, `Infinity`, булево, пустая строка и ноль — отказ: ноль дал бы
 * пустую запись в журнале, а дробь кредит не описывает (кредит — это статья).
 */
function parseDelta(raw: unknown): number | null {
  if (typeof raw === 'boolean' || raw === null || raw === undefined) {
    return null;
  }
  if (typeof raw === 'number') {
    return Number.isInteger(raw) ? raw : null;
  }
  if (typeof raw !== 'string') {
    return null;
  }
  const text = raw.trim();
  if (text === '' || !/^[+-]?\d+$/u.test(text)) {
    return null;
  }
  const parsed = Number.parseInt(text, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/**
 * Разбор тела `POST /api/admin/credits`: `{accountId, delta, reason}`.
 *
 * Порядок проверок — от общего к частному: сначала «это вообще объект», потом
 * аккаунт, дельта, основание. Возвращаем первый код: человеку проще чинить
 * одну ошибку за раз. Неизвестные поля игнорируем — их присылает браузер из
 * формы, ругаться из-за них незачем.
 */
export function parseCreditsCommand(body: unknown): ParseResult<CreditsCommand> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, error: 'body' };
  }

  const fields = body as Record<string, unknown>;

  if (!isUuid(fields['accountId'])) {
    return { ok: false, error: 'accountId' };
  }

  const delta = parseDelta(fields['delta']);
  if (delta === null || delta === 0) {
    return { ok: false, error: 'delta' };
  }
  if (Math.abs(delta) > CREDIT_DELTA_LIMIT) {
    return { ok: false, error: 'delta' };
  }

  const reason = fields['reason'];
  if (!isCreditReason(reason)) {
    return { ok: false, error: 'reason' };
  }

  return { ok: true, value: { accountId: fields['accountId'], delta, reason } };
}

/** Строка `accounts` со счётчиками глазами SQL (числа приходят строками). */
export interface AccountRow {
  readonly id: string;
  readonly name: string;
  readonly credits: unknown;
  readonly projects: unknown;
  readonly articles: unknown;
  readonly llm_calls: unknown;
  readonly cost_usd: unknown;
}

/** Аккаунт в таблице админки. */
export interface AccountView {
  readonly id: string;
  readonly name: string;
  readonly credits: number;
  readonly projects: number;
  readonly articles: number;
  readonly llmCalls: number;
  /** Суммарная себестоимость вызовов LLM, строка numeric («1.234567»). */
  readonly costUsd: string;
}

/** Строка `llm_calls` вместе с именем аккаунта. */
export interface LlmCallRow {
  readonly id: string;
  readonly account_name: string;
  readonly step: string | null;
  readonly model: string | null;
  readonly prompt_tokens: unknown;
  readonly completion_tokens: unknown;
  readonly cost_usd: unknown;
  readonly created_at: unknown;
}

/** Вызов LLM в списке «последние». */
export interface LlmCallView {
  readonly id: string;
  readonly accountName: string;
  readonly step: string | null;
  readonly model: string;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly costUsd: string;
  readonly createdAt: string;
}

/** Строка `credit_transactions` вместе с именем аккаунта. */
export interface CreditTxRow {
  readonly id: string;
  readonly account_name: string;
  readonly delta: unknown;
  readonly reason: unknown;
  readonly created_at: unknown;
}

/** Движение кредита в журнале. */
export interface CreditTxView {
  readonly id: string;
  readonly accountName: string;
  readonly delta: number;
  readonly reason: CreditReasonKey;
  readonly createdAt: string;
}

/** Итоги по показанной таблице аккаунтов. */
export interface AdminTotals {
  readonly accounts: number;
  readonly credits: number;
  readonly projects: number;
  readonly articles: number;
  readonly llmCalls: number;
  readonly costUsd: string;
}

/** Сводка для страницы и ответа API. */
export interface AdminOverview {
  readonly accounts: readonly AccountView[];
  readonly totals: AdminTotals;
  readonly llmCalls: readonly LlmCallView[];
  readonly creditTransactions: readonly CreditTxView[];
}

/** Строка БД → строка таблицы: числа из строк, себестоимость — нормализованная строка. */
export function toAccountView(row: AccountRow): AccountView {
  return {
    id: row.id,
    name: row.name,
    credits: toInt(row.credits),
    projects: toCount(row.projects),
    articles: toCount(row.articles),
    llmCalls: toCount(row.llm_calls),
    costUsd: fromUsdMicro(usdMicro(row.cost_usd)),
  };
}

/** Строка `llm_calls` → объект списка: `null` шага остаётся `null`, модель — строка. */
export function toLlmCallView(row: LlmCallRow): LlmCallView {
  return {
    id: row.id,
    accountName: row.account_name,
    step: row.step,
    model: row.model ?? '',
    promptTokens: toCount(row.prompt_tokens),
    completionTokens: toCount(row.completion_tokens),
    costUsd: fromUsdMicro(usdMicro(row.cost_usd)),
    createdAt: isoOf(row.created_at),
  };
}

/**
 * Строка журнала → объект списка.
 *
 * Основание из БД обязано быть одним из четырёх; незнакомое (миграция
 * добавила значение раньше, чем мы его знаем) показываем как `adjust` —
 * нейтральное «ручная правка», а не падение страницы.
 */
export function toCreditTxView(row: CreditTxRow): CreditTxView {
  return {
    id: row.id,
    accountName: row.account_name,
    delta: toInt(row.delta),
    reason: isCreditReason(row.reason) ? row.reason : 'adjust',
    createdAt: isoOf(row.created_at),
  };
}

/** Итоги по аккаунтам: сколько денег и работы у каждого, себестоимость — суммой. */
export function totalsOf(accounts: readonly AccountView[]): AdminTotals {
  return {
    accounts: accounts.length,
    credits: accounts.reduce((total, account) => total + account.credits, 0),
    projects: accounts.reduce((total, account) => total + account.projects, 0),
    articles: accounts.reduce((total, account) => total + account.articles, 0),
    llmCalls: accounts.reduce((total, account) => total + account.llmCalls, 0),
    costUsd: sumUsd(accounts.map((account) => account.costUsd)),
  };
}

/** Списание, которое уведёт баланс в минус? Граница (в ноль) разрешена. */
export function goesNegative(balance: unknown, delta: number): boolean {
  return toInt(balance) + delta < 0;
}

/**
 * Сводка оператора: аккаунты со счётчиками, себестоимость и последние строки
 * двух журналов.
 *
 * `articles` жёстко привязан к `projects` (своего `account_id` у статьи нет),
 * поэтому статьи считаются через join. Счётчики — подзапросы: один обход
 * `accounts`, а не четыре склейки с GROUP BY.
 */
export async function loadAdminOverview(db: Db): Promise<AdminOverview> {
  const accountRows: AccountRow[] = await db.$client`
    SELECT a.id,
           a.name,
           a.credits,
           (SELECT count(*)::int FROM projects p WHERE p.account_id = a.id) AS projects,
           (SELECT count(*)::int
              FROM articles ar
              JOIN projects p2 ON p2.id = ar.project_id
             WHERE p2.account_id = a.id) AS articles,
           (SELECT count(*)::int FROM llm_calls l WHERE l.account_id = a.id) AS llm_calls,
           COALESCE((SELECT sum(l2.cost_usd) FROM llm_calls l2 WHERE l2.account_id = a.id), 0)
             AS cost_usd
      FROM accounts a
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT ${ACCOUNTS_LIMIT}
  `;

  const callRows: LlmCallRow[] = await db.$client`
    SELECT l.id,
           a.name AS account_name,
           l.step,
           l.model,
           l.prompt_tokens,
           l.completion_tokens,
           l.cost_usd,
           l.created_at
      FROM llm_calls l
      JOIN accounts a ON a.id = l.account_id
     ORDER BY l.created_at DESC, l.id DESC
     LIMIT ${RECENT_LIMIT}
  `;

  const txRows: CreditTxRow[] = await db.$client`
    SELECT t.id,
           a.name AS account_name,
           t.delta,
           t.reason,
           t.created_at
      FROM credit_transactions t
      JOIN accounts a ON a.id = t.account_id
     ORDER BY t.created_at DESC, t.id DESC
     LIMIT ${RECENT_LIMIT}
  `;

  const accounts = accountRows.map(toAccountView);

  return {
    accounts,
    totals: totalsOf(accounts),
    llmCalls: callRows.map(toLlmCallView),
    creditTransactions: txRows.map(toCreditTxView),
  };
}

/** Результат ручной операции: применено, аккаунта нет или баланс уйдёт в минус. */
export type ApplyCreditsResult =
  | { readonly kind: 'applied'; readonly transaction: CreditTxView; readonly balance: number }
  | { readonly kind: 'notFound' }
  | { readonly kind: 'insufficient'; readonly balance: number };

/**
 * Выдача или списание кредитов: `UPDATE accounts` и запись в журнал — в одной
 * транзакции, чтобы сальдо и история не разъехались.
 *
 * Счёт блокируется (`FOR UPDATE`) до чтения баланса: две параллельные выдачи
 * не должны прочитать одно и то же сальдо и записать два «последних» числа.
 * Отказ возвращаем значением, а не исключением: к этому моменту в транзакции
 * ещё нет ни одной записи, откатывать нечего.
 */
export async function applyCreditAdjustment(
  db: Db,
  command: CreditsCommand,
): Promise<ApplyCreditsResult> {
  return db.$client.begin(async (tx) => {
    const locked: Array<{ credits: unknown }> = await tx`
      SELECT credits FROM accounts WHERE id = ${command.accountId} FOR UPDATE
    `;
    const account = locked[0];
    if (account === undefined) {
      return { kind: 'notFound' } as const;
    }

    const balance = toInt(account.credits);
    if (goesNegative(balance, command.delta)) {
      return { kind: 'insufficient', balance } as const;
    }

    const inserted: Array<{
      id: string;
      delta: unknown;
      reason: unknown;
      created_at: unknown;
    }> = await tx`
      INSERT INTO credit_transactions (account_id, delta, reason)
      VALUES (${command.accountId}, ${command.delta}, ${command.reason})
      RETURNING id, delta, reason, created_at
    `;
    await tx`
      UPDATE accounts
      SET credits = credits + ${command.delta}, updated_at = NOW()
      WHERE id = ${command.accountId}
    `;

    const row = inserted[0];
    if (row === undefined) {
      return { kind: 'notFound' } as const;
    }

    // Имя аккаунта — из уже заблокированной строки: журнал показываем читаемо.
    const names: Array<{ name: string }> = await tx`
      SELECT name FROM accounts WHERE id = ${command.accountId}
    `;

    return {
      kind: 'applied',
      transaction: toCreditTxView({
        ...row,
        account_name: names[0]?.name ?? '',
      }),
      balance: balance + command.delta,
    } as const;
  });
}
