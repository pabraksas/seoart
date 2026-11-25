/**
 * Тексты страницы `/admin` и ошибок `/api/admin/*` (en/ru).
 *
 * Отдельный словарь, а не общий i18n: страница не тянет общий словарь, и
 * параллельная работа над ним не конфликтует. Ключи `errors` — машинные коды,
 * которые возвращают роуты (`accountId`, `insufficient`, …), поэтому интерфейс
 * выведен из `AdminErrorCode`: забыть перевод нового кода = ошибка типов.
 */

import type { BudgetPolicy } from '@seobot/shared';

import type { AdminErrorCode, CreditReasonKey } from './admin-data';

export interface AdminCopy {
  readonly heading: string;
  readonly lead: string;
  readonly backToApp: string;

  /** Подстановка {accounts}. */
  readonly totalsTitle: string;
  readonly totals: {
    readonly accounts: string;
    readonly credits: string;
    readonly projects: string;
    readonly articles: string;
    readonly llmCalls: string;
    /** То, что реально списал провайдер (`cost_usd`). */
    readonly cost: string;
    /** То, что посчитано клиенту (`client_cost_usd`). */
    readonly clientCost: string;
    /** Клиентская цена минус реальная: заработок продукта. */
    readonly margin: string;
  };

  readonly accountsTitle: string;
  readonly accountsHint: string;
  readonly columns: {
    readonly account: string;
    readonly credits: string;
    readonly projects: string;
    readonly articles: string;
    readonly llmCalls: string;
    readonly cost: string;
    readonly clientCost: string;
    readonly margin: string;
  };
  readonly emptyAccounts: string;

  readonly creditsTitle: string;
  readonly creditsHint: string;
  /** Подстановка {balance}. */
  readonly balanceNow: string;
  readonly accountLabel: string;
  readonly accountHint: string;
  readonly deltaLabel: string;
  readonly deltaHint: string;
  readonly reasonLabel: string;
  readonly reasonHint: string;
  readonly reasons: Record<CreditReasonKey, string>;
  readonly submit: string;
  readonly submitting: string;
  /** Подстановка {name}, {delta}, {balance}. */
  readonly applied: string;

  /**
   * Политика бюджета аккаунта: что делает воркер, когда денежный лимит
   * периода (`plans.budget_usd` или снимок подписки) исчерпан.
   */
  readonly policyTitle: string;
  readonly policyHint: string;
  readonly policyAccountLabel: string;
  readonly policyAccountHint: string;
  readonly policyLabel: string;
  readonly policies: Record<BudgetPolicy, string>;
  /** Подстановка {policy}. */
  readonly policyNow: string;
  /** Подстановка {budget}, {spent}, {left}. */
  readonly policyBudget: string;
  readonly policySubmit: string;
  readonly policySubmitting: string;
  /** Подстановка {name}, {policy}. */
  readonly policyApplied: string;

  readonly refresh: string;
  readonly refreshing: string;
  readonly updatedLabel: string;

  readonly costTitle: string;
  readonly costHint: string;
  readonly callsTitle: string;
  readonly callsColumns: {
    readonly when: string;
    readonly account: string;
    readonly step: string;
    readonly model: string;
    readonly tokens: string;
    readonly cost: string;
    /** Сохранённая цена вызова для клиента (`client_cost_usd`). */
    readonly clientCost: string;
  };
  readonly emptyCalls: string;

  readonly txTitle: string;
  readonly txColumns: {
    readonly when: string;
    readonly account: string;
    readonly delta: string;
    readonly reason: string;
  };
  readonly emptyTx: string;

  /** Роль ниже admin: страница показывает 403, API — код `forbidden`. */
  readonly errors: Record<AdminErrorCode, string>;
}

const en: AdminCopy = {
  heading: 'Admin',
  lead: 'Accounts, credits and the real cost of generation. Everything here is written to the database.',
  backToApp: 'Back to the app',

  totalsTitle: 'Across {accounts} accounts',
  totals: {
    accounts: 'Accounts',
    credits: 'Credits on hand',
    projects: 'Sites',
    articles: 'Articles',
    llmCalls: 'LLM calls',
    cost: 'Real cost',
    clientCost: 'Billed to clients',
    margin: 'Margin',
  },

  accountsTitle: 'Accounts',
  accountsHint:
    'Credits, sites, articles and three money columns: what models really cost, what we bill the client, and the difference.',
  columns: {
    account: 'Account',
    credits: 'Credits',
    projects: 'Sites',
    articles: 'Articles',
    llmCalls: 'LLM calls',
    cost: 'Real',
    clientCost: 'Billed',
    margin: 'Margin',
  },
  emptyAccounts: 'No accounts yet.',

  creditsTitle: 'Issue or write off credits',
  creditsHint:
    'One operation: the balance changes and a row appears in the ledger at the same time. A negative balance is not allowed.',
  balanceNow: 'Balance now: {balance}',
  accountLabel: 'Account',
  accountHint: 'The client whose balance you are changing.',
  deltaLabel: 'Credits (+ or −)',
  deltaHint: 'Positive issues credits, negative writes them off. Whole numbers only.',
  reasonLabel: 'Reason',
  reasonHint: 'Why the balance moved — this goes into the ledger.',
  reasons: {
    grant: 'Grant',
    spend: 'Spend',
    refund: 'Refund',
    adjust: 'Manual adjustment',
  },
  submit: 'Apply',
  submitting: 'Applying…',
  applied: '{name}: {delta} credits applied, balance {balance}.',

  policyTitle: 'Budget policy',
  policyHint:
    'What happens when the money budget of the period is spent: keep going on free models, or stop runs until the next period. The choice is saved per account.',
  policyAccountLabel: 'Account',
  policyAccountHint: 'Same account as the credits form above, or pick another one.',
  policyLabel: 'When the budget runs out',
  policies: {
    free: 'Free models',
    pause: 'Pause runs',
  },
  policyNow: 'Saved policy: {policy}',
  policyBudget: 'Budget {budget} · spent {spent} · left {left}',
  policySubmit: 'Save policy',
  policySubmitting: 'Saving…',
  policyApplied: '{name}: budget policy is now “{policy}”.',

  refresh: 'Reload',
  refreshing: 'Reloading…',
  updatedLabel: 'Data as of',

  costTitle: 'Cost of generation',
  costHint:
    'What language models really cost us against what we bill for them; the difference is our margin. The margin is fixed on every call, so history does not move when the markup changes.',
  callsTitle: 'Latest LLM calls',
  callsColumns: {
    when: 'When',
    account: 'Account',
    step: 'Step',
    model: 'Model',
    tokens: 'Tokens',
    cost: 'Real',
    clientCost: 'Billed',
  },
  emptyCalls: 'No LLM calls yet.',

  txTitle: 'Latest credit operations',
  txColumns: {
    when: 'When',
    account: 'Account',
    delta: 'Delta',
    reason: 'Reason',
  },
  emptyTx: 'No credit operations yet.',

  errors: {
    body: 'Malformed request body.',
    accountId: 'Pick the account to change.',
    delta: 'Delta must be a non-zero whole number up to 100000.',
    reason: 'Pick a reason for the operation.',
    unauthorized: 'Sign in first.',
    forbidden: 'Your role does not open the admin area.',
    notFound: 'No such account.',
    insufficient: 'The account does not have enough credits to write off.',
    network: 'Could not reach the server — try again.',
  },
};

const ru: AdminCopy = {
  heading: 'Администрирование',
  lead: 'Аккаунты, кредиты и реальная себестоимость генерации. Всё отсюда пишется в базу.',
  backToApp: 'Вернуться в приложение',

  totalsTitle: 'По {accounts} аккаунтам',
  totals: {
    accounts: 'Аккаунты',
    credits: 'Кредитов на руках',
    projects: 'Сайты',
    articles: 'Статьи',
    llmCalls: 'Вызовы LLM',
    cost: 'Реально',
    clientCost: 'Клиенту',
    margin: 'Разница',
  },

  accountsTitle: 'Аккаунты',
  accountsHint:
    'Кредиты, сайты, статьи и три денежные колонки: что модели стоят на самом деле, что выставлено клиенту и разница между ними.',
  columns: {
    account: 'Аккаунт',
    credits: 'Кредиты',
    projects: 'Сайты',
    articles: 'Статьи',
    llmCalls: 'Вызовы LLM',
    cost: 'Реально',
    clientCost: 'Клиенту',
    margin: 'Разница',
  },
  emptyAccounts: 'Аккаунтов пока нет.',

  creditsTitle: 'Выдать или списать кредиты',
  creditsHint:
    'Одна операция: баланс меняется и строка появляется в журнале одновременно. Уйти в минус нельзя.',
  balanceNow: 'Баланс сейчас: {balance}',
  accountLabel: 'Аккаунт',
  accountHint: 'Клиент, у которого меняем баланс.',
  deltaLabel: 'Кредиты (+ или −)',
  deltaHint: 'Плюс выдаёт кредиты, минус списывает. Только целые числа.',
  reasonLabel: 'Основание',
  reasonHint: 'Зачем сдвинули баланс — попадёт в журнал.',
  reasons: {
    grant: 'Выдача',
    spend: 'Списание',
    refund: 'Возврат',
    adjust: 'Ручная правка',
  },
  submit: 'Применить',
  submitting: 'Применяю…',
  applied: '{name}: {delta} кредитов, баланс {balance}.',

  policyTitle: 'Политика бюджета',
  policyHint:
    'Что делать, когда денежный бюджет периода исчерпан: писать статьи бесплатными моделями или остановить прогоны до нового периода. Выбор сохраняется на аккаунт.',
  policyAccountLabel: 'Аккаунт',
  policyAccountHint: 'Тот же аккаунт, что в форме кредитов выше, или любой другой.',
  policyLabel: 'При исчерпании бюджета',
  policies: {
    free: 'Бесплатные модели',
    pause: 'Пауза прогонов',
  },
  policyNow: 'Сохранённая политика: {policy}',
  policyBudget: 'Бюджет {budget} · потрачено {spent} · осталось {left}',
  policySubmit: 'Сохранить политику',
  policySubmitting: 'Сохраняю…',
  policyApplied: '{name}: политика бюджета — «{policy}».',

  refresh: 'Обновить',
  refreshing: 'Обновляю…',
  updatedLabel: 'Данные на',

  costTitle: 'Себестоимость генерации',
  costHint:
    'Сколько языковые модели стоят на самом деле и сколько мы выставляем клиенту; разница — наш заработок. Наценка фиксируется на каждом вызове, поэтому история не переписывается при её смене.',
  callsTitle: 'Последние вызовы LLM',
  callsColumns: {
    when: 'Когда',
    account: 'Аккаунт',
    step: 'Шаг',
    model: 'Модель',
    tokens: 'Токены',
    cost: 'Реально',
    clientCost: 'Клиенту',
  },
  emptyCalls: 'Вызовов LLM пока нет.',

  txTitle: 'Последние операции с кредитами',
  txColumns: {
    when: 'Когда',
    account: 'Аккаунт',
    delta: 'Сдвиг',
    reason: 'Основание',
  },
  emptyTx: 'Операций с кредитами пока нет.',

  errors: {
    body: 'Непонятное тело запроса.',
    accountId: 'Выберите аккаунт, которому меняем баланс.',
    delta: 'Сдвиг — ненулевое целое число до 100000.',
    reason: 'Выберите основание операции.',
    unauthorized: 'Сначала войдите.',
    forbidden: 'Ваша роль не открывает зону администратора.',
    notFound: 'Такого аккаунта нет.',
    insufficient: 'На аккаунте не хватает кредитов для списания.',
    network: 'Сервер не ответил — повторите попытку.',
  },
};

export function getAdminCopy(locale: 'en' | 'ru'): AdminCopy {
  return locale === 'ru' ? ru : en;
}

/** Текст отказа API по машинному коду; неизвестный код — общий текст `body`. */
export function adminErrorText(copy: AdminCopy, code: string): string {
  const known = copy.errors[code as AdminErrorCode];
  return known ?? copy.errors.body;
}

/** Подстановка `{ключ}` в строку словаря: `fill('Баланс {balance}', {balance: 5})`. */
export function fill(template: string, values: Record<string, string | number>): string {
  let out = template;
  for (const [key, value] of Object.entries(values)) {
    out = out.split(`{${key}}`).join(String(value));
  }
  return out;
}
