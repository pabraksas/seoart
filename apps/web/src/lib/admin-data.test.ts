import { describe, expect, it } from 'vitest';

import {
  ACCOUNTS_LIMIT,
  ACCOUNT_SEARCH_LIMIT,
  CREDIT_DELTA_LIMIT,
  CREDIT_REASONS,
  RECENT_LIMIT,
  budgetPolicyOf,
  diffUsdMicro,
  filterAccountsByEmail,
  formatCost,
  formatDelta,
  formatMoment,
  fromUsdMicro,
  goesNegative,
  isBudgetPolicy,
  isCreditReason,
  isUuid,
  isoOf,
  parseBudgetPolicyCommand,
  parseCreditsCommand,
  sumUsd,
  toAccountView,
  toCount,
  toCreditTxView,
  toInt,
  toLlmCallView,
  totalsOf,
  usdMicro,
  type AccountRow,
  type AccountView,
  type AdminErrorCode,
} from './admin-data';

const ACCOUNT_ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';

describe('константы', () => {
  it('основания движения кредитов — ровно четыре из схемы', () => {
    expect(CREDIT_REASONS).toEqual(['grant', 'spend', 'refund', 'adjust']);
  });

  it('лимиты заданы и они осмысленные', () => {
    expect(CREDIT_DELTA_LIMIT).toBeGreaterThan(0);
    expect(RECENT_LIMIT).toBeGreaterThan(0);
    expect(ACCOUNTS_LIMIT).toBeGreaterThanOrEqual(RECENT_LIMIT);
  });
});

describe('isUuid', () => {
  it('принимает uuid и отказывает остальному', () => {
    expect(isUuid(ACCOUNT_ID)).toBe(true);
    expect(isUuid(ACCOUNT_ID.toUpperCase())).toBe(true);
    expect(isUuid('')).toBe(false);
    expect(isUuid('f7a1b2c3')).toBe(false);
    expect(isUuid(ACCOUNT_ID.replace(/-/gu, ''))).toBe(false);
    expect(isUuid(null)).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});

describe('isCreditReason', () => {
  it('четыре известных значения проходят, прочее — нет', () => {
    for (const reason of CREDIT_REASONS) {
      expect(isCreditReason(reason)).toBe(true);
    }
    expect(isCreditReason('donate')).toBe(false);
    expect(isCreditReason('')).toBe(false);
    expect(isCreditReason(1)).toBe(false);
  });
});

describe('parseCreditsCommand', () => {
  it('принимает корректное тело', () => {
    expect(
      parseCreditsCommand({ accountId: ACCOUNT_ID, delta: 10, reason: 'grant' }),
    ).toEqual({
      ok: true,
      value: { accountId: ACCOUNT_ID, delta: 10, reason: 'grant' },
    });
  });

  it('принимает delta строкой («-5» из формы) и обрезает пробелы', () => {
    const result = parseCreditsCommand({
      accountId: ACCOUNT_ID,
      delta: '  -5 ',
      reason: 'spend',
    });

    expect(result).toEqual({
      ok: true,
      value: { accountId: ACCOUNT_ID, delta: -5, reason: 'spend' },
    });
  });

  it('положительный знак в строке не смущает', () => {
    expect(
      parseCreditsCommand({ accountId: ACCOUNT_ID, delta: '+7', reason: 'refund' }),
    ).toEqual({ ok: true, value: { accountId: ACCOUNT_ID, delta: 7, reason: 'refund' } });
  });

  it('не объект — ошибка `body`', () => {
    const codes: AdminErrorCode[] = [];
    for (const body of [null, undefined, [], 'nope', 42, true]) {
      const result = parseCreditsCommand(body);
      expect(result).toEqual({ ok: false, error: 'body' });
      if (!result.ok) {
        codes.push(result.error);
      }
    }
    expect(codes).toHaveLength(6);
  });

  it('отсутствует или битый accountId — ошибка `accountId`', () => {
    expect(parseCreditsCommand({ delta: 1, reason: 'grant' })).toEqual({
      ok: false,
      error: 'accountId',
    });
    expect(parseCreditsCommand({ accountId: 'abc', delta: 1, reason: 'grant' })).toEqual({
      ok: false,
      error: 'accountId',
    });
  });

  it('нулевой delta — ошибка: пустая запись в журнале не нужна', () => {
    expect(parseCreditsCommand({ accountId: ACCOUNT_ID, delta: 0, reason: 'adjust' })).toEqual({
      ok: false,
      error: 'delta',
    });
    expect(parseCreditsCommand({ accountId: ACCOUNT_ID, delta: '0', reason: 'adjust' })).toEqual({
      ok: false,
      error: 'delta',
    });
  });

  it('нецелое, NaN, Infinity, булево, null и массив — ошибка `delta`', () => {
    for (const delta of [1.5, '1.5', 'abc', '', Number.NaN, Number.POSITIVE_INFINITY, true, null, ['2']]) {
      expect(
        parseCreditsCommand({ accountId: ACCOUNT_ID, delta, reason: 'grant' }),
      ).toEqual({ ok: false, error: 'delta' });
    }
  });

  it('дельта по модулю ровно в лимит проходит, больше — нет', () => {
    expect(
      parseCreditsCommand({ accountId: ACCOUNT_ID, delta: CREDIT_DELTA_LIMIT, reason: 'grant' }),
    ).toEqual({ ok: true, value: { accountId: ACCOUNT_ID, delta: CREDIT_DELTA_LIMIT, reason: 'grant' } });

    for (const delta of [CREDIT_DELTA_LIMIT + 1, -(CREDIT_DELTA_LIMIT + 1)]) {
      expect(
        parseCreditsCommand({ accountId: ACCOUNT_ID, delta, reason: 'grant' }),
      ).toEqual({ ok: false, error: 'delta' });
    }
  });

  it('неизвестное основание — ошибка `reason`', () => {
    expect(
      parseCreditsCommand({ accountId: ACCOUNT_ID, delta: 1, reason: 'steal' }),
    ).toEqual({ ok: false, error: 'reason' });
    expect(parseCreditsCommand({ accountId: ACCOUNT_ID, delta: 1 })).toEqual({
      ok: false,
      error: 'reason',
    });
  });

  it('неизвестные поля игнорируются', () => {
    const result = parseCreditsCommand({
      accountId: ACCOUNT_ID,
      delta: 1,
      reason: 'grant',
      credits: 999999,
      id: 'whatever',
    });

    expect(result).toEqual({
      ok: true,
      value: { accountId: ACCOUNT_ID, delta: 1, reason: 'grant' },
    });
  });
});

describe('toInt и toCount', () => {
  it('числа из строк postgres.js читаются, мусор даёт 0', () => {
    expect(toInt('42')).toBe(42);
    expect(toInt('-7')).toBe(-7);
    expect(toInt(3.9)).toBe(3);
    expect(toInt(null)).toBe(0);
    expect(toInt(undefined)).toBe(0);
    expect(toInt(' 12 ')).toBe(12);
    expect(toInt('abc')).toBe(0);
  });

  it('отрицательный счётчик читается как 0', () => {
    expect(toCount('-7')).toBe(0);
    expect(toCount('7')).toBe(7);
  });
});

describe('деньги', () => {
  it('numeric → микроценты, мусор и минус → 0', () => {
    expect(usdMicro('0.012345')).toBe(12345);
    expect(usdMicro(1)).toBe(1_000_000);
    expect(usdMicro(null)).toBe(0);
    expect(usdMicro('-1')).toBe(0);
    expect(usdMicro('abc')).toBe(0);
  });

  it('микроценты → строка без хвостовых нулей', () => {
    expect(fromUsdMicro(0)).toBe('0');
    expect(fromUsdMicro(1)).toBe('0.000001');
    expect(fromUsdMicro(1_500_000)).toBe('1.5');
    expect(fromUsdMicro(12_340_000)).toBe('12.34');
  });

  it('сумма float-слагаемых точная: 0.1 + 0.2 = 0.3', () => {
    expect(sumUsd(['0.1', '0.2'])).toBe('0.3');
    expect(0.1 + 0.2).not.toBe(0.3);
  });

  it('сумма пустого списка — «0», мусор в строках не мешает', () => {
    expect(sumUsd([])).toBe('0');
    expect(sumUsd(['1.000001', null, 'abc', '0.000002'])).toBe('1.000003');
  });

  it('formatCost рисует доллар и не больше шести знаков', () => {
    expect(formatCost('0.012345')).toBe('$0.012345');
    expect(formatCost('1.500000')).toBe('$1.5');
    expect(formatCost(null)).toBe('$0');
    expect(formatCost('0.0000005')).toBe('$0.000001');
  });
});

describe('время', () => {
  it('isoOf принимает Date и строку, битое даёт пустую строку', () => {
    expect(isoOf(new Date('2026-11-24T15:04:05.000Z'))).toBe('2026-11-24T15:04:05.000Z');
    expect(isoOf('2026-11-24T15:04:05.000Z')).toBe('2026-11-24T15:04:05.000Z');
    expect(isoOf('не дата')).toBe('');
    expect(isoOf(null)).toBe('');
    expect(isoOf('')).toBe('');
  });

  it('formatMoment — «дата пробел время», пустое — прочерк', () => {
    expect(formatMoment('2026-11-24T15:04:05.000Z')).toBe('2026-11-24 15:04');
    expect(formatMoment(null)).toBe('—');
    expect(formatMoment('мусор')).toBe('—');
  });
});

describe('formatDelta', () => {
  it('плюс со знаком плюс, минус — настоящий знак минуса, ноль без знака', () => {
    expect(formatDelta(10)).toBe('+10');
    expect(formatDelta(-3)).toBe('−3');
    expect(formatDelta(0)).toBe('0');
  });
});

describe('приведение строк БД', () => {
  const row: AccountRow = {
    id: ACCOUNT_ID,
    name: 'jivosite.ru',
    email: 'owner@jivosite.ru',
    credits: '7',
    projects: '2',
    articles: '5',
    llm_calls: '38',
    cost_usd: '1.234567',
    client_cost_usd: '1.500000',
    budget_usd: '49.00',
    budget_spent_usd: '12.50',
    budget_policy: 'pause',
  };

  it('числа из строк, себестоимость — нормализованная строка', () => {
    expect(toAccountView(row)).toEqual({
      id: ACCOUNT_ID,
      name: 'jivosite.ru',
      email: 'owner@jivosite.ru',
      credits: 7,
      projects: 2,
      articles: 5,
      llmCalls: 38,
      costUsd: '1.234567',
      clientCostUsd: '1.5',
      marginUsd: '0.265433',
      budgetUsd: '49',
      budgetSpentUsd: '12.5',
      budgetRemainingUsd: '36.5',
      budgetPolicy: 'pause',
    });
  });

  it('нулевой аккаунт без вызовов: всё по нулям и политика free, а не NaN', () => {
    expect(
      toAccountView({
        id: ACCOUNT_ID,
        name: 'x',
        email: null,
        credits: null,
        projects: null,
        articles: null,
        llm_calls: null,
        cost_usd: null,
        client_cost_usd: null,
        budget_usd: null,
        budget_spent_usd: null,
        budget_policy: null,
      }),
    ).toEqual({
      id: ACCOUNT_ID,
      name: 'x',
      email: 'x',
      credits: 0,
      projects: 0,
      articles: 0,
      llmCalls: 0,
      costUsd: '0',
      clientCostUsd: '0',
      marginUsd: '0',
      budgetUsd: '0',
      budgetSpentUsd: '0',
      budgetRemainingUsd: '0',
      budgetPolicy: 'free',
    });
  });

  it('перерасход бюджета: остаток ноль, а не минус', () => {
    const spent = toAccountView({ ...row, budget_usd: '49', budget_spent_usd: '60' });
    expect(spent.budgetRemainingUsd).toBe('0');
    expect(spent.budgetSpentUsd).toBe('60');
  });

  it('незнакомая политика из БД показывается как `free`', () => {
    expect(toAccountView({ ...row, budget_policy: 'unlimited' }).budgetPolicy).toBe('free');
  });

  it('отрицательный баланс показываем как есть', () => {
    expect(toAccountView({ ...row, credits: '-4' }).credits).toBe(-4);
  });

  it('вызов LLM: шаг `null` остаётся `null`, модель из null — пустая строка', () => {
    expect(
      toLlmCallView({
        id: 'call-1',
        account_id: ACCOUNT_ID,
        account_name: 'example.com',
        step: null,
        model: 'baidu/ernie',
        prompt_tokens: '100',
        completion_tokens: '50',
        cost_usd: '0.001',
        client_cost_usd: '0.0012',
        markup_percent: '20',
        created_at: new Date('2026-11-24T15:04:05.000Z'),
      }),
    ).toEqual({
      id: 'call-1',
      accountId: ACCOUNT_ID,
      accountName: 'example.com',
      step: null,
      model: 'baidu/ernie',
      promptTokens: 100,
      completionTokens: 50,
      costUsd: '0.001',
      clientCostUsd: '0.0012',
      markupPercent: 20,
      createdAt: '2026-11-24T15:04:05.000Z',
    });
  });

  it('вызов LLM до наценки: клиентская цена 0 и markupPercent 0', () => {
    const view = toLlmCallView({
      id: 'call-2',
      account_id: ACCOUNT_ID,
      account_name: 'example.com',
      step: 'write',
      model: 'baidu/ernie',
      prompt_tokens: '1',
      completion_tokens: '1',
      cost_usd: '0.5',
      client_cost_usd: '0',
      markup_percent: null,
      created_at: null,
    });
    expect(view.costUsd).toBe('0.5');
    expect(view.clientCostUsd).toBe('0');
    expect(view.markupPercent).toBe(0);
  });

  it('журнал кредитов: отрицательный delta сохраняется', () => {
    expect(
      toCreditTxView({
        id: 'tx-1',
        account_id: ACCOUNT_ID,
        account_name: 'example.com',
        delta: '-1',
        reason: 'spend',
        created_at: '2026-11-24T15:04:05.000Z',
      }),
    ).toEqual({
      id: 'tx-1',
      accountId: ACCOUNT_ID,
      accountName: 'example.com',
      delta: -1,
      reason: 'spend',
      createdAt: '2026-11-24T15:04:05.000Z',
    });
  });

  it('незнакомое основание из БД показываем как `adjust`, а не роняем страницу', () => {
    expect(
      toCreditTxView({
        id: 'tx-2',
        account_id: ACCOUNT_ID,
        account_name: 'x',
        delta: '1',
        reason: 'airdrop',
        created_at: null,
      }).reason,
    ).toBe('adjust');
  });
});

describe('totalsOf', () => {
  const accounts = [
    toAccountView({
      id: 'a',
      name: 'a',
      email: 'a@example.com',
      credits: '10',
      projects: '2',
      articles: '3',
      llm_calls: '4',
      cost_usd: '0.1',
      client_cost_usd: '0.12',
      budget_usd: '0',
      budget_spent_usd: '0.12',
      budget_policy: 'free',
    }),
    toAccountView({
      id: 'b',
      name: 'b',
      email: 'b@example.com',
      credits: '5',
      projects: '1',
      articles: '0',
      llm_calls: '0',
      cost_usd: '0.2',
      client_cost_usd: '0.2',
      budget_usd: '99',
      budget_spent_usd: '0',
      budget_policy: 'pause',
    }),
  ];

  it('складывает счётчики и себестоимость', () => {
    expect(totalsOf(accounts)).toEqual({
      accounts: 2,
      credits: 15,
      projects: 3,
      articles: 3,
      llmCalls: 4,
      costUsd: '0.3',
      clientCostUsd: '0.32',
      marginUsd: '0.02',
    });
  });

  it('пустой список — нули, себестоимость «0»', () => {
    expect(totalsOf([])).toEqual({
      accounts: 0,
      credits: 0,
      projects: 0,
      articles: 0,
      llmCalls: 0,
      costUsd: '0',
      clientCostUsd: '0',
      marginUsd: '0',
    });
  });
});

describe('бюджетная политика: разбор и суммы', () => {
  it('parseBudgetPolicyCommand принимает `pause` и `free`', () => {
    expect(
      parseBudgetPolicyCommand({ accountId: ACCOUNT_ID, policy: 'pause' }),
    ).toEqual({ ok: true, value: { accountId: ACCOUNT_ID, policy: 'pause' } });
    expect(
      parseBudgetPolicyCommand({ accountId: ACCOUNT_ID, policy: 'free' }),
    ).toEqual({ ok: true, value: { accountId: ACCOUNT_ID, policy: 'free' } });
  });

  it('parseBudgetPolicyCommand: неизвестные поля игнорируются', () => {
    expect(
      parseBudgetPolicyCommand({
        accountId: ACCOUNT_ID,
        policy: 'pause',
        credits: 999999,
        id: 'whatever',
      }),
    ).toEqual({ ok: true, value: { accountId: ACCOUNT_ID, policy: 'pause' } });
  });

  it('parseBudgetPolicyCommand: не объект — `body`', () => {
    for (const body of [null, undefined, [], 'nope', 42, true]) {
      expect(parseBudgetPolicyCommand(body)).toEqual({ ok: false, error: 'body' });
    }
  });

  it('parseBudgetPolicyCommand: битый accountId — `accountId`', () => {
    expect(parseBudgetPolicyCommand({ policy: 'pause' })).toEqual({
      ok: false,
      error: 'accountId',
    });
    expect(parseBudgetPolicyCommand({ accountId: 'abc', policy: 'pause' })).toEqual({
      ok: false,
      error: 'accountId',
    });
  });

  it('parseBudgetPolicyCommand: политика вне enum — `body`', () => {
    for (const policy of ['PAUSE', 'stop', '', 'бесплатно', null, 1, ['free']]) {
      expect(parseBudgetPolicyCommand({ accountId: ACCOUNT_ID, policy })).toEqual({
        ok: false,
        error: 'body',
      });
    }
    expect(parseBudgetPolicyCommand({ accountId: ACCOUNT_ID })).toEqual({
      ok: false,
      error: 'body',
    });
  });

  it('isBudgetPolicy и budgetPolicyOf: enum проходит, мусор — `free`', () => {
    expect(isBudgetPolicy('free')).toBe(true);
    expect(isBudgetPolicy('pause')).toBe(true);
    expect(isBudgetPolicy('PAUSE')).toBe(false);
    expect(budgetPolicyOf('pause')).toBe('pause');
    expect(budgetPolicyOf('unlimited')).toBe('free');
    expect(budgetPolicyOf(null)).toBe('free');
  });

  it('diffUsdMicro: точная разница и отсечка ниже нуля', () => {
    expect(diffUsdMicro('1.500000', '1.234567')).toBe('0.265433');
    expect(diffUsdMicro('49', '60')).toBe('0');
    expect(diffUsdMicro(null, '1')).toBe('0');
    expect(diffUsdMicro('0.32', '0.3')).toBe('0.02');
  });

  it('маржа аккаунта не бывает отрицательной даже на битовых данных', () => {
    const view = toAccountView({
      id: 'c',
      name: 'c',
      email: 'c@example.com',
      credits: '0',
      projects: '0',
      articles: '0',
      llm_calls: '1',
      cost_usd: '1.0',
      client_cost_usd: '0.4',
      budget_usd: '0',
      budget_spent_usd: '0',
      budget_policy: 'free',
    });
    expect(view.marginUsd).toBe('0');
    expect(view.clientCostUsd).toBe('0.4');
  });
});

describe('goesNegative', () => {
  it('списание ровно в ноль разрешено, ниже — нет', () => {
    expect(goesNegative(5, -5)).toBe(false);
    expect(goesNegative(5, -6)).toBe(true);
  });

  it('выдача никогда не уходит в минус, баланс из строки читается', () => {
    expect(goesNegative('5', 10)).toBe(false);
    expect(goesNegative('2', -3)).toBe(true);
    expect(goesNegative(null, -1)).toBe(true);
  });
});

describe('почта аккаунта: из `users` или именем', () => {
  const blank = {
    credits: '0',
    projects: '0',
    articles: '0',
    llm_calls: '0',
    cost_usd: '0',
    client_cost_usd: '0',
    budget_usd: '0',
    budget_spent_usd: '0',
    budget_policy: 'free',
  };

  it('почта из `users` попадает в представление без изменений', () => {
    expect(
      toAccountView({
        id: 'u-1',
        name: 'gmail.com',
        email: 'test+pavel.abraksas@gmail.com',
        ...blank,
      }).email,
    ).toBe('test+pavel.abraksas@gmail.com');
  });

  it('обрезается по краям, а пустая и `null` — это имя аккаунта', () => {
    const named = (email: unknown): string =>
      toAccountView({ id: 'u-2', name: 'gmail.com', email, ...blank }).email;

    expect(named('  pavel.abraksas@gmail.com ')).toBe('pavel.abraksas@gmail.com');
    expect(named('')).toBe('gmail.com');
    expect(named('   ')).toBe('gmail.com');
    expect(named(null)).toBe('gmail.com');
    expect(named(undefined)).toBe('gmail.com');
  });
});

describe('filterAccountsByEmail', () => {
  /** Аккаунт только что из SQL: почта `null` — пользователей нет. */
  const account = (email: string | null, name: string): AccountView =>
    toAccountView({
      id: name,
      name,
      email,
      credits: '1',
      projects: '0',
      articles: '0',
      llm_calls: '0',
      cost_usd: '0',
      client_cost_usd: '0',
      budget_usd: '0',
      budget_spent_usd: '0',
      budget_policy: 'free',
    });

  const accounts = [
    account('test+pavel.abraksas@gmail.com', 'gmail.com'),
    account('add+Pavel.Abraksas@GMAIL.com', 'gmail.com'),
    account('pavel.abraksas@gmail.com', 'gmail.com'),
    account('nekitminyaevcb@yandex.ru', 'yandex.ru'),
    account(null, 'LinkHub QA'),
  ];

  const emails = (list: readonly AccountView[]): string[] => list.map((item) => item.email);

  it('подстрока `abraksas` находит ровно три почты трёх разных аккаунтов', () => {
    const found = filterAccountsByEmail(accounts, 'abraksas');

    expect(found).toHaveLength(3);
    expect(emails(found)).toEqual([
      'test+pavel.abraksas@gmail.com',
      'add+Pavel.Abraksas@GMAIL.com',
      'pavel.abraksas@gmail.com',
    ]);
  });

  it('регистр запроса и почты не важен', () => {
    expect(emails(filterAccountsByEmail(accounts, 'ABRAKSAS'))).toEqual(
      emails(filterAccountsByEmail(accounts, 'abraksas')),
    );
    expect(emails(filterAccountsByEmail(accounts, 'Pavel.Abraksas'))).toEqual(
      emails(filterAccountsByEmail(accounts, 'pavel.abraksas')),
    );
    expect(filterAccountsByEmail(accounts, 'NEKITMINYAEVCB@YANDEX.RU')).toHaveLength(1);
  });

  it('полная почта находит один аккаунт', () => {
    const found = filterAccountsByEmail(accounts, 'test+pavel.abraksas@gmail.com');

    expect(emails(found)).toEqual(['test+pavel.abraksas@gmail.com']);
    expect(found[0]?.name).toBe('gmail.com');
  });

  it('плюс в адресе — обычный символ поиска', () => {
    expect(emails(filterAccountsByEmail(accounts, '+'))).toEqual([
      'test+pavel.abraksas@gmail.com',
      'add+Pavel.Abraksas@GMAIL.com',
    ]);
  });

  it('пробелы по краям запроса не мешают, внутреннее слово ищется целиком', () => {
    expect(filterAccountsByEmail(accounts, '  abraksas  ')).toHaveLength(3);
    expect(filterAccountsByEmail(accounts, 'abraksas gmail')).toHaveLength(0);
  });

  it('пустой запрос — начало списка: без таблицы аккаунтов иначе не выбрать', () => {
    expect(emails(filterAccountsByEmail(accounts, ''))).toEqual(emails(accounts));
    expect(emails(filterAccountsByEmail(accounts, '   '))).toEqual(emails(accounts));
  });

  it('лимит режет хвост, по умолчанию — десять штук', () => {
    const many = Array.from({ length: 15 }, (_, index) => account(`user${index}@example.com`, 'e'));

    expect(filterAccountsByEmail(many, '')).toHaveLength(ACCOUNT_SEARCH_LIMIT);
    expect(ACCOUNT_SEARCH_LIMIT).toBe(10);
    expect(emails(filterAccountsByEmail(many, '', 2))).toEqual([
      'user0@example.com',
      'user1@example.com',
    ]);
    expect(emails(filterAccountsByEmail(many, 'exam', 1))).toEqual(['user0@example.com']);
  });

  it('нулевой, отрицательный и мусорный лимит — пустой ответ', () => {
    for (const limit of [0, -5, Number.NaN]) {
      expect(filterAccountsByEmail(accounts, 'abraksas', limit)).toEqual([]);
    }
  });

  it('нет совпадения — пустой массив, а не исключение', () => {
    expect(filterAccountsByEmail(accounts, 'abrakadabra')).toEqual([]);
    expect(filterAccountsByEmail([], 'abraksas')).toEqual([]);
    expect(filterAccountsByEmail(accounts, '@')).toHaveLength(4);
  });

  it('аккаунт без пользователя ищется по имени — оно и есть его «почта»', () => {
    expect(emails(filterAccountsByEmail(accounts, 'linkhub'))).toEqual(['LinkHub QA']);
    expect(emails(filterAccountsByEmail(accounts, 'QA'))).toEqual(['LinkHub QA']);
  });

  it('порядок входящего списка сохраняется и сам список не меняется', () => {
    const before = [...accounts];
    const found = filterAccountsByEmail(accounts, 'gmail');

    expect(found.length).toBeLessThan(accounts.length);
    expect(found).toEqual(before.slice(0, found.length));
    expect(accounts).toEqual(before);
  });
});

// ── Планы, лицензии и транзакции: разбор и применение ────────────────────────

import {
  confirmTransaction,
  createPendingTransaction,
  creditReasonForDelta,
  errorBodyOf,
  issueLicense,
  manualProviderRef,
  moveLicensePeriod,
  parseLicenseCommand,
  parseLicensePeriodPatch,
  parseNonNegativeInt,
  parsePeriodEnd,
  parsePlanPatch,
  parseRejectCommand,
  parseTransactionCommand,
  parseUsd,
  rejectTransaction,
  toBillingTxStatus,
  toBillingTxView,
  toLicenseView,
  toPlanAdminView,
  updatePlan,
  type BillingTxRow,
} from './admin-data';
import type { SqlExecutor } from './billing';

const PLAN_ID = 'growth';
const LICENSE_ID = '2b1c9f2e-6f0a-4c3d-9b1a-7e5d4c3b2a19';
const TX_ID = '7a6b5c4d-3e2f-4180-9a7b-6c5d4e3f2a1b';
const ACTOR_ID = '0f1e2d3c-4b5a-4978-8675-64534231201f';

describe('parseUsd', () => {
  it('принимает число и строку, срезает пробелы', () => {
    expect(parseUsd('49')).toBe('49');
    expect(parseUsd(' 49.00 ')).toBe('49.00');
    expect(parseUsd(48.98)).toBe('48.98');
    expect(parseUsd(0)).toBe('0');
  });

  it('отрицательное, дробь тоньше цента, мусор и потолок за колонкой — null', () => {
    expect(parseUsd('-1')).toBeNull();
    expect(parseUsd('49.005')).toBeNull();
    expect(parseUsd('free')).toBeNull();
    expect(parseUsd('100000000')).toBeNull();
    expect(parseUsd(true)).toBeNull();
    expect(parseUsd(null)).toBeNull();
  });
});

describe('parseNonNegativeInt и parsePeriodEnd', () => {
  it('ноль и целые проходят, минус и дробь — нет', () => {
    expect(parseNonNegativeInt(0)).toBe(0);
    expect(parseNonNegativeInt('30')).toBe(30);
    expect(parseNonNegativeInt(-1)).toBeNull();
    expect(parseNonNegativeInt('1.5')).toBeNull();
    expect(parseNonNegativeInt(null)).toBeNull();
  });

  it('дата конца периода: ISO и epoch-секунды → ISO, мусор → null', () => {
    expect(parsePeriodEnd('2026-12-01T00:00:00.000Z')).toBe('2026-12-01T00:00:00.000Z');
    expect(parsePeriodEnd('2026-12-01')).toBe('2026-12-01T00:00:00.000Z');
    expect(parsePeriodEnd(1764547200)).toBe('2025-12-01T00:00:00.000Z');
    expect(parsePeriodEnd('вчера')).toBeNull();
    expect(parsePeriodEnd(null)).toBeNull();
    expect(parsePeriodEnd('')).toBeNull();
  });
});

describe('parsePlanPatch', () => {
  it('меняет только присланные поля, остальные оставляет null', () => {
    const parsed = parsePlanPatch({ priceUsd: '59', isActive: false });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.value).toEqual({
      priceUsd: '59',
      budgetUsd: null,
      creditsPerPeriod: null,
      maxProjects: null,
      isActive: false,
    });
  });

  it('пустое тело и не-объект — отказ', () => {
    expect(parsePlanPatch({})).toEqual({ ok: false, error: 'body' });
    expect(parsePlanPatch([])).toEqual({ ok: false, error: 'body' });
    expect(parsePlanPatch(null)).toEqual({ ok: false, error: 'body' });
  });

  it('битое значение называется полем, чтобы оператор чинил конкретное место', () => {
    expect(parsePlanPatch({ priceUsd: '-5' })).toEqual({
      ok: false,
      error: 'body',
      field: 'priceUsd',
    });
    expect(parsePlanPatch({ creditsPerPeriod: -1 })).toEqual({
      ok: false,
      error: 'body',
      field: 'creditsPerPeriod',
    });
    expect(parsePlanPatch({ maxProjects: 'много' })).toEqual({
      ok: false,
      error: 'body',
      field: 'maxProjects',
    });
    expect(parsePlanPatch({ isActive: 'yes' })).toEqual({
      ok: false,
      error: 'body',
      field: 'isActive',
    });
  });

  it('null в поле означает «не присылали», а не «сбросить»', () => {
    const parsed = parsePlanPatch({ budgetUsd: null, maxProjects: 3 });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.value.budgetUsd).toBeNull();
    expect(parsed.value.maxProjects).toBe(3);
  });
});

describe('parseLicenseCommand', () => {
  const valid = {
    accountId: ACCOUNT_ID,
    planId: PLAN_ID,
    periodEnd: '2026-12-01T00:00:00.000Z',
  };

  it('полное тело проходит, reference срезается', () => {
    const parsed = parseLicenseCommand({ ...valid, reference: ' invoice-77 ' });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.value.reference).toBe('invoice-77');
  });

  it('reference необязателен: не прислали — null', () => {
    const parsed = parseLicenseCommand(valid);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.value.reference).toBeNull();
  });

  it('битый accountId отличается от битых planId и periodEnd', () => {
    expect(parseLicenseCommand({ ...valid, accountId: 'nope' })).toEqual({
      ok: false,
      error: 'accountId',
    });
    expect(parseLicenseCommand({ ...valid, planId: 'не план' })).toEqual({
      ok: false,
      error: 'body',
      field: 'planId',
    });
    expect(parseLicenseCommand({ ...valid, periodEnd: 'завтра' })).toEqual({
      ok: false,
      error: 'body',
      field: 'periodEnd',
    });
  });

  it('пустой или слишком длинный reference — отказ: это номер, а не сочинение', () => {
    expect(parseLicenseCommand({ ...valid, reference: '   ' })).toEqual({
      ok: false,
      error: 'body',
      field: 'reference',
    });
    expect(parseLicenseCommand({ ...valid, reference: 'x'.repeat(251) })).toEqual({
      ok: false,
      error: 'body',
      field: 'reference',
    });
  });
});

describe('parseLicensePeriodPatch', () => {
  it('принимает periodEnd и currentPeriodEnd — имя оператор копирует из таблицы', () => {
    expect(parseLicensePeriodPatch({ periodEnd: '2027-01-15' })).toEqual({
      ok: true,
      value: { periodEnd: '2027-01-15T00:00:00.000Z' },
    });
    expect(parseLicensePeriodPatch({ currentPeriodEnd: '2027-01-15' })).toEqual({
      ok: true,
      value: { periodEnd: '2027-01-15T00:00:00.000Z' },
    });
  });

  it('без даты — отказ: молча сдвинуть период нельзя', () => {
    expect(parseLicensePeriodPatch({})).toEqual({ ok: false, error: 'body', field: 'periodEnd' });
    expect(parseLicensePeriodPatch({ periodEnd: '—' })).toEqual({
      ok: false,
      error: 'body',
      field: 'periodEnd',
    });
  });
});

describe('parseTransactionCommand', () => {
  it('credits: сумма обязательна, ненулевая и со знаком', () => {
    expect(parseTransactionCommand({ accountId: ACCOUNT_ID, kind: 'credits' })).toEqual({
      ok: false,
      error: 'delta',
      field: 'credits',
    });
    expect(parseTransactionCommand({ accountId: ACCOUNT_ID, kind: 'credits', credits: 0 })).toEqual({
      ok: false,
      error: 'delta',
      field: 'credits',
    });
    const minus = parseTransactionCommand({ accountId: ACCOUNT_ID, kind: 'credits', credits: -5 });
    expect(minus.ok).toBe(true);
    if (!minus.ok) {
      return;
    }
    expect(minus.value.credits).toBe(-5);
  });

  it('plan: обязателен planId, credits можно не присылать', () => {
    expect(parseTransactionCommand({ accountId: ACCOUNT_ID, kind: 'plan' })).toEqual({
      ok: false,
      error: 'body',
      field: 'planId',
    });
    const parsed = parseTransactionCommand({ accountId: ACCOUNT_ID, kind: 'plan', planId: PLAN_ID });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.value.planId).toBe(PLAN_ID);
    expect(parsed.value.credits).toBeNull();
  });

  it('вид вне схемы, битые деньги и слишком длинная причина — отказ с полем', () => {
    expect(parseTransactionCommand({ accountId: ACCOUNT_ID, kind: 'refund' })).toEqual({
      ok: false,
      error: 'body',
      field: 'kind',
    });
    expect(
      parseTransactionCommand({
        accountId: ACCOUNT_ID,
        kind: 'credits',
        credits: 10,
        amountUsd: '-1',
      }),
    ).toEqual({ ok: false, error: 'body', field: 'amountUsd' });
    expect(
      parseTransactionCommand({
        accountId: ACCOUNT_ID,
        kind: 'credits',
        credits: 10,
        reason: 'x'.repeat(251),
      }),
    ).toEqual({ ok: false, error: 'body', field: 'reason' });
  });

  it('сумма кредита свыше лимита админки не проходит', () => {
    expect(
      parseTransactionCommand({ accountId: ACCOUNT_ID, kind: 'credits', credits: 1_000_000 }),
    ).toEqual({ ok: false, error: 'delta', field: 'credits' });
  });
});

describe('parseRejectCommand и errorBodyOf', () => {
  it('причина нужна: без неё отказ ничего не объясняет', () => {
    expect(parseRejectCommand({ reason: 'платёж отозван банком' })).toEqual({
      ok: true,
      value: { reason: 'платёж отозван банком' },
    });
    expect(parseRejectCommand({})).toEqual({ ok: false, error: 'reason' });
    expect(parseRejectCommand({ reason: '  ' })).toEqual({ ok: false, error: 'reason' });
  });

  it('errorBodyOf добавляет поле, только если оно известно', () => {
    expect(errorBodyOf({ error: 'body' })).toEqual({ error: 'body' });
    expect(errorBodyOf({ error: 'body', field: 'periodEnd' })).toEqual({
      error: 'body',
      field: 'periodEnd',
    });
  });
});

describe('чтение строк БД', () => {
  it('тариф: строки numeric становятся числами и нормализованными строками', () => {
    const view = toPlanAdminView({
      id: PLAN_ID,
      name: 'Growth',
      price_usd: '49.00',
      budget_usd: '48.988',
      credits_per_period: '30',
      max_projects: '5',
      is_active: true,
    });
    expect(view.priceUsd).toBe('49');
    expect(view.budgetUsd).toBe('48.988');
    expect(view.creditsPerPeriod).toBe(30);
    expect(view.maxProjects).toBe(5);
    expect(view.isActive).toBe(true);
  });

  it('лицензия: снимки и дата читаются из строки подписки', () => {
    const view = toLicenseView({
      id: LICENSE_ID,
      account_id: ACCOUNT_ID,
      provider: 'manual',
      provider_ref: 'invoice-77',
      plan_id: PLAN_ID,
      status: 'active',
      current_period_end: new Date('2026-12-01T00:00:00.000Z'),
      credits_snapshot: '30',
      budget_snapshot: '49.00',
    });
    expect(view.provider).toBe('manual');
    expect(view.currentPeriodEnd).toBe('2026-12-01T00:00:00.000Z');
    expect(view.creditsSnapshot).toBe(30);
    expect(view.budgetSnapshot).toBe('49');
  });

  it('транзакция: null в деньгах остаётся null, моменты — ISO или пустая строка', () => {
    const view = toBillingTxView(txRow({ credits: null, amount_usd: null, period_end: null }));
    expect(view.credits).toBeNull();
    expect(view.amountUsd).toBeNull();
    expect(view.periodEnd).toBe('');
    expect(view.completedAt).toBe('');
    expect(view.status).toBe('pending');
    expect(view.source).toBe('manual');
  });

  it('незнакомые статус и вид читаются безопасно: pending и credits', () => {
    expect(toBillingTxStatus('confirmed')).toBe('pending');
    expect(toBillingTxStatus('duplicate')).toBe('duplicate');
    const view = toBillingTxView(txRow({ kind: 'refund', status: 'confirmed' }));
    expect(view.kind).toBe('credits');
    expect(view.status).toBe('pending');
  });
});

describe('основание кредита и provider_ref ручной транзакции', () => {
  it('плюс — выдача, минус и ноль — корректировка', () => {
    expect(creditReasonForDelta(30)).toBe('grant');
    expect(creditReasonForDelta(-30)).toBe('adjust');
    expect(creditReasonForDelta(0)).toBe('adjust');
  });

  it('ref выводится из id транзакции: повтор упирается в уникальный индекс', () => {
    expect(manualProviderRef(TX_ID)).toBe(`manual_tx_${TX_ID}`);
  });
});

// ── Заглушка базы для команд применения ───────────────────────────────────────

interface SqlCall {
  readonly text: string;
  readonly values: readonly unknown[];
}

type Responder = (text: string, values: readonly unknown[]) => unknown[];

function renderSql(strings: TemplateStringsArray): string {
  return strings.raw.join('$?');
}

function createFakeSql(respond: Responder): { calls: SqlCall[]; sql: SqlExecutor } {
  const calls: SqlCall[] = [];
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]): Promise<unknown[]> => {
    const text = renderSql(strings);
    calls.push({ text, values });
    return Promise.resolve(respond(text, values));
  }) as SqlExecutor;
  sql.begin = <T>(handler: (tx: SqlExecutor) => Promise<T>): Promise<T> => handler(sql);
  return { calls, sql };
}

const hasCall = (calls: readonly SqlCall[], needle: string): boolean =>
  calls.some((call) => call.text.includes(needle));

function txRow(patch: Partial<BillingTxRow> = {}): BillingTxRow {
  return {
    id: TX_ID,
    account_id: ACCOUNT_ID,
    kind: 'credits',
    plan_id: null,
    credits: 10,
    amount_usd: '10.00',
    period_end: null,
    external_id: null,
    provider_ref: null,
    status: 'pending',
    source: 'manual',
    reason: null,
    created_at: new Date('2026-11-20T10:00:00.000Z'),
    completed_at: null,
    ...patch,
  };
}

const planRow = {
  id: PLAN_ID,
  name: 'Growth',
  price_usd: '49.00',
  budget_usd: '49.00',
  credits_per_period: 30,
  max_projects: 5,
  is_active: true,
};

describe('updatePlan', () => {
  it('один запрос с COALESCE и строка аудита', async () => {
    const { calls, sql } = createFakeSql((text) =>
      text.includes('UPDATE plans') ? [{ ...planRow, price_usd: '59.00' }] : [],
    );

    const result = await updatePlan(
      sql,
      PLAN_ID,
      { priceUsd: '59', budgetUsd: null, creditsPerPeriod: null, maxProjects: null, isActive: null },
      ACTOR_ID,
    );

    expect(result.kind).toBe('applied');
    if (result.kind !== 'applied') {
      return;
    }
    expect(result.plan.priceUsd).toBe('59');
    expect(hasCall(calls, 'COALESCE')).toBe(true);
    expect(hasCall(calls, 'INSERT INTO admin_actions')).toBe(true);
    const audit = calls.find((call) => call.text.includes('INSERT INTO admin_actions'));
    expect(audit?.values).toContain('plan.update');
    expect(audit?.values).toContain(PLAN_ID);
  });

  it('плана нет — notFound и ни одной строки аудита', async () => {
    const { calls, sql } = createFakeSql(() => []);
    const result = await updatePlan(
      sql,
      'ghost',
      { priceUsd: '59', budgetUsd: null, creditsPerPeriod: null, maxProjects: null, isActive: null },
      ACTOR_ID,
    );

    expect(result).toEqual({ kind: 'notFound' });
    expect(hasCall(calls, 'INSERT INTO admin_actions')).toBe(false);
  });
});

describe('issueLicense', () => {
  const command = {
    accountId: ACCOUNT_ID,
    planId: PLAN_ID,
    periodEnd: '2026-12-01T00:00:00.000Z',
    reference: 'invoice-77',
  };

  it('выдача: подписка manual, кредиты в accounts, журнал и транзакция completed', async () => {
    const { calls, sql } = createFakeSql((text) => {
      if (text.includes('FROM plans')) {
        return [planRow];
      }
      if (text.includes('FROM accounts')) {
        return [{ credits: 5 }];
      }
      if (text.includes('INSERT INTO subscriptions')) {
        return [{ id: LICENSE_ID, inserted: true }];
      }
      if (text.includes('INSERT INTO billing_transactions')) {
        return [txRow({ kind: 'plan', plan_id: PLAN_ID, credits: 30, status: 'completed' })];
      }
      return [];
    });

    const result = await issueLicense(sql, command, ACTOR_ID);

    expect(result.kind).toBe('issued');
    if (result.kind !== 'issued') {
      return;
    }
    expect(result.credits).toBe(30);
    expect(result.balance).toBe(35);
    expect(result.subscription.provider).toBe('manual');
    expect(result.subscription.providerRef).toBe('invoice-77');
    expect(result.subscription.creditsSnapshot).toBe(30);
    expect(result.subscription.budgetSnapshot).toBe('49');
    expect(result.transaction.status).toBe('completed');

    expect(hasCall(calls, "'manual'")).toBe(true);
    expect(hasCall(calls, "INSERT INTO credit_transactions")).toBe(true);
    const creditInsert = calls.find((call) =>
      call.text.includes('INSERT INTO credit_transactions'),
    );
    expect(creditInsert?.values).toEqual([ACCOUNT_ID, 30]);
    expect(hasCall(calls, 'INSERT INTO admin_actions')).toBe(true);
  });

  it('тот же reference — duplicate без начисления кредитов', async () => {
    const { calls, sql } = createFakeSql((text) => {
      if (text.includes('FROM plans')) {
        return [planRow];
      }
      if (text.includes('FROM accounts')) {
        return [{ credits: 5 }];
      }
      if (text.includes('INSERT INTO subscriptions')) {
        return [{ id: LICENSE_ID, inserted: false }];
      }
      return [];
    });

    const result = await issueLicense(sql, command, ACTOR_ID);

    expect(result).toEqual({ kind: 'duplicate', providerRef: 'invoice-77' });
    expect(hasCall(calls, 'UPDATE accounts')).toBe(false);
    expect(hasCall(calls, 'INSERT INTO credit_transactions')).toBe(false);
    expect(hasCall(calls, 'INSERT INTO billing_transactions')).toBe(false);
  });

  it('плана или аккаунта нет — отказ до всякой записи', async () => {
    const noPlan = createFakeSql((text) =>
      text.includes('FROM accounts') ? [{ credits: 0 }] : [],
    );
    expect(await issueLicense(noPlan.sql, command, ACTOR_ID)).toEqual({ kind: 'planNotFound' });
    expect(noPlan.calls.some((call) => call.text.startsWith('INSERT'))).toBe(false);

    const noAccount = createFakeSql((text) => (text.includes('FROM plans') ? [planRow] : []));
    expect(await issueLicense(noAccount.sql, command, ACTOR_ID)).toEqual({ kind: 'noAccount' });
    expect(hasCall(noAccount.calls, 'INSERT INTO subscriptions')).toBe(false);
  });
});

describe('moveLicensePeriod', () => {
  it('меняет только дату и пишет аудит со старой датой', async () => {
    const { calls, sql } = createFakeSql((text) => {
      if (text.includes('SELECT id, current_period_end FROM subscriptions')) {
        return [{ id: LICENSE_ID, current_period_end: new Date('2026-12-01T00:00:00.000Z') }];
      }
      if (text.includes('UPDATE subscriptions')) {
        return [
          {
            id: LICENSE_ID,
            account_id: ACCOUNT_ID,
            provider: 'manual',
            provider_ref: 'invoice-77',
            plan_id: PLAN_ID,
            status: 'active',
            current_period_end: new Date('2027-01-15T00:00:00.000Z'),
            credits_snapshot: 30,
            budget_snapshot: '49.00',
          },
        ];
      }
      return [];
    });

    const result = await moveLicensePeriod(sql, LICENSE_ID, '2027-01-15T00:00:00.000Z', ACTOR_ID);

    expect(result.kind).toBe('applied');
    if (result.kind !== 'applied') {
      return;
    }
    expect(result.subscription.currentPeriodEnd).toBe('2027-01-15T00:00:00.000Z');
    expect(hasCall(calls, 'UPDATE accounts')).toBe(false);
    expect(hasCall(calls, 'INSERT INTO credit_transactions')).toBe(false);
    const audit = calls.find((call) => call.text.includes('INSERT INTO admin_actions'));
    expect(audit?.values).toContain('license.period_move');
  });

  it('лицензии нет — notFound и ни одного UPDATE', async () => {
    const { calls, sql } = createFakeSql(() => []);
    const result = await moveLicensePeriod(sql, LICENSE_ID, '2027-01-15T00:00:00.000Z', ACTOR_ID);

    expect(result).toEqual({ kind: 'notFound' });
    expect(hasCall(calls, 'UPDATE subscriptions')).toBe(false);
  });
});

describe('createPendingTransaction', () => {
  it('заявка создаётся в pending с автором и аудитом', async () => {
    const { calls, sql } = createFakeSql((text) => {
      if (text.includes('FROM accounts')) {
        return [{ id: ACCOUNT_ID }];
      }
      if (text.includes('INSERT INTO billing_transactions')) {
        return [txRow()];
      }
      return [];
    });

    const result = await createPendingTransaction(
      sql,
      {
        accountId: ACCOUNT_ID,
        kind: 'credits',
        planId: null,
        credits: 10,
        amountUsd: '10',
        periodEnd: null,
        reason: 'зависший платёж',
      },
      ACTOR_ID,
    );

    expect(result.kind).toBe('created');
    const insert = calls.find((call) => call.text.includes('INSERT INTO billing_transactions'));
    expect(insert?.text).toContain("'pending'");
    expect(insert?.text).toContain("'manual'");
    expect(insert?.values).toContain(ACCOUNT_ID);
    expect(insert?.values).toContain(10);
    expect(hasCall(calls, 'INSERT INTO admin_actions')).toBe(true);
    expect(hasCall(calls, 'UPDATE accounts')).toBe(false);
  });

  it('аккаунта или плана нет — отказ, строки нет', async () => {
    const noAccount = createFakeSql(() => []);
    const missing = await createPendingTransaction(
      noAccount.sql,
      {
        accountId: ACCOUNT_ID,
        kind: 'credits',
        planId: null,
        credits: 10,
        amountUsd: null,
        periodEnd: null,
        reason: null,
      },
      ACTOR_ID,
    );
    expect(missing).toEqual({ kind: 'noAccount' });
    expect(noAccount.calls.some((call) => call.text.startsWith('INSERT'))).toBe(false);

    const noPlan = createFakeSql((text) =>
      text.includes('FROM accounts') ? [{ id: ACCOUNT_ID }] : [],
    );
    const result = await createPendingTransaction(
      noPlan.sql,
      {
        accountId: ACCOUNT_ID,
        kind: 'plan',
        planId: PLAN_ID,
        credits: null,
        amountUsd: null,
        periodEnd: null,
        reason: null,
      },
      ACTOR_ID,
    );
    expect(result).toEqual({ kind: 'planNotFound' });
    expect(hasCall(noPlan.calls, 'INSERT INTO billing_transactions')).toBe(false);
  });
});

describe('confirmTransaction', () => {
  it('credits-заявка: баланс, журнал кредита и строка закрыта completed', async () => {
    const { calls, sql } = createFakeSql((text) => {
      if (text.includes('FROM billing_transactions')) {
        return [txRow()];
      }
      if (text.includes('FROM accounts')) {
        return [{ credits: 5 }];
      }
      if (text.includes('UPDATE billing_transactions')) {
        return [txRow({ status: 'completed' })];
      }
      return [];
    });

    const result = await confirmTransaction(sql, TX_ID, ACTOR_ID);

    expect(result.kind).toBe('applied');
    if (result.kind !== 'applied') {
      return;
    }
    expect(result.balance).toBe(15);
    expect(result.transaction.status).toBe('completed');
    expect(hasCall(calls, 'FOR UPDATE')).toBe(true);
    expect(hasCall(calls, 'UPDATE accounts')).toBe(true);
    const creditInsert = calls.find((call) =>
      call.text.includes('INSERT INTO credit_transactions'),
    );
    expect(creditInsert?.values).toEqual([ACCOUNT_ID, 10, 'grant']);
    expect(hasCall(calls, 'INSERT INTO subscriptions')).toBe(false);
  });

  it('plan-заявка: лицензия по manual_tx_<id>, кредиты по тарифу, amount из плана', async () => {
    const { calls, sql } = createFakeSql((text) => {
      if (text.includes('FROM billing_transactions')) {
        return [txRow({ kind: 'plan', plan_id: PLAN_ID, credits: null, amount_usd: null })];
      }
      if (text.includes('FROM plans')) {
        return [planRow];
      }
      if (text.includes('FROM accounts')) {
        return [{ credits: 0 }];
      }
      if (text.includes('INSERT INTO subscriptions')) {
        return [{ current_period_end: new Date('2026-12-29T10:00:00.000Z'), inserted: true }];
      }
      if (text.includes('UPDATE billing_transactions')) {
        return [txRow({ kind: 'plan', plan_id: PLAN_ID, credits: 30, status: 'completed' })];
      }
      return [];
    });

    const result = await confirmTransaction(sql, TX_ID, ACTOR_ID);

    expect(result.kind).toBe('applied');
    if (result.kind !== 'applied') {
      return;
    }
    expect(result.balance).toBe(30);
    const insert = calls.find((call) => call.text.includes('INSERT INTO subscriptions'));
    expect(insert?.values).toContain(`manual_tx_${TX_ID}`);
    expect(insert?.values).toContain(30);
    expect(hasCall(calls, "INSERT INTO credit_transactions")).toBe(true);
  });

  it('повторный confirm выданной транзакции ничего не начисляет', async () => {
    const { calls, sql } = createFakeSql((text) =>
      text.includes('FROM billing_transactions') ? [txRow({ status: 'completed' })] : [],
    );

    const result = await confirmTransaction(sql, TX_ID, ACTOR_ID);

    expect(result.kind).toBe('settled');
    expect(hasCall(calls, 'UPDATE accounts')).toBe(false);
    expect(hasCall(calls, 'INSERT INTO credit_transactions')).toBe(false);
    expect(hasCall(calls, 'INSERT INTO admin_actions')).toBe(false);
  });

  it('подписка уже создана (конкурс) — settled без начисления', async () => {
    const { calls, sql } = createFakeSql((text) => {
      if (text.includes('FROM billing_transactions')) {
        return [txRow({ kind: 'plan', plan_id: PLAN_ID, credits: null })];
      }
      if (text.includes('FROM plans')) {
        return [planRow];
      }
      if (text.includes('FROM accounts')) {
        return [{ credits: 0 }];
      }
      if (text.includes('INSERT INTO subscriptions')) {
        return [{ current_period_end: new Date('2026-12-29T10:00:00.000Z'), inserted: false }];
      }
      return [];
    });

    const result = await confirmTransaction(sql, TX_ID, ACTOR_ID);

    expect(result.kind).toBe('settled');
    expect(hasCall(calls, 'UPDATE accounts')).toBe(false);
  });

  it('отказанную транзакцию подтвердить нельзя', async () => {
    const { calls, sql } = createFakeSql((text) =>
      text.includes('FROM billing_transactions') ? [txRow({ status: 'rejected' })] : [],
    );

    const result = await confirmTransaction(sql, TX_ID, ACTOR_ID);

    expect(result.kind).toBe('refused');
    expect(hasCall(calls, 'UPDATE accounts')).toBe(false);
  });

  it('в заявке нет суммы — noCredits, баланс не тронут', async () => {
    const { calls, sql } = createFakeSql((text) => {
      if (text.includes('FROM billing_transactions')) {
        return [txRow({ credits: null })];
      }
      if (text.includes('FROM accounts')) {
        return [{ credits: 5 }];
      }
      return [];
    });

    const result = await confirmTransaction(sql, TX_ID, ACTOR_ID);

    expect(result.kind).toBe('noCredits');
    expect(hasCall(calls, 'UPDATE accounts')).toBe(false);
  });

  it('у заявки нет аккаунта (непривязанный webhook) — noAccount', async () => {
    const { sql } = createFakeSql((text) =>
      text.includes('FROM billing_transactions') ? [txRow({ account_id: null })] : [],
    );

    expect(await confirmTransaction(sql, TX_ID, ACTOR_ID)).toMatchObject({ kind: 'noAccount' });
  });

  it('списание уводит баланс в минус — insufficient, без записей', async () => {
    const { calls, sql } = createFakeSql((text) => {
      if (text.includes('FROM billing_transactions')) {
        return [txRow({ credits: -50 })];
      }
      if (text.includes('FROM accounts')) {
        return [{ credits: 20 }];
      }
      return [];
    });

    const result = await confirmTransaction(sql, TX_ID, ACTOR_ID);

    expect(result).toMatchObject({ kind: 'insufficient', balance: 20 });
    expect(hasCall(calls, 'UPDATE accounts')).toBe(false);
    expect(hasCall(calls, 'INSERT INTO credit_transactions')).toBe(false);
  });

  it('транзакции нет — notFound', async () => {
    const { sql } = createFakeSql(() => []);
    expect(await confirmTransaction(sql, TX_ID, ACTOR_ID)).toEqual({ kind: 'notFound' });
  });
});

describe('rejectTransaction', () => {
  it('pending отклоняется с причиной и аудитом', async () => {
    const { calls, sql } = createFakeSql((text) => {
      if (text.includes('FROM billing_transactions')) {
        return [txRow()];
      }
      if (text.includes('UPDATE billing_transactions')) {
        return [txRow({ status: 'rejected', reason: 'платёж отозван' })];
      }
      return [];
    });

    const result = await rejectTransaction(sql, TX_ID, 'платёж отозван', ACTOR_ID);

    expect(result.kind).toBe('applied');
    if (result.kind !== 'applied') {
      return;
    }
    expect(result.transaction.status).toBe('rejected');
    expect(result.transaction.reason).toBe('платёж отозван');
    expect(hasCall(calls, "SET status = 'rejected'")).toBe(true);
    expect(hasCall(calls, 'UPDATE accounts')).toBe(false);
    expect(hasCall(calls, 'INSERT INTO admin_actions')).toBe(true);
  });

  it('выданное отказом не откатить — refused', async () => {
    const { calls, sql } = createFakeSql((text) =>
      text.includes('FROM billing_transactions') ? [txRow({ status: 'completed' })] : [],
    );

    const result = await rejectTransaction(sql, TX_ID, 'опоздал', ACTOR_ID);

    expect(result.kind).toBe('refused');
    expect(hasCall(calls, "SET status = 'rejected'")).toBe(false);
  });

  it('повторный отказ уже отклонённой — settled', async () => {
    const { calls, sql } = createFakeSql((text) =>
      text.includes('FROM billing_transactions') ? [txRow({ status: 'rejected' })] : [],
    );

    const result = await rejectTransaction(sql, TX_ID, 'ещё раз', ACTOR_ID);

    expect(result.kind).toBe('settled');
    expect(hasCall(calls, 'INSERT INTO admin_actions')).toBe(false);
  });
});
