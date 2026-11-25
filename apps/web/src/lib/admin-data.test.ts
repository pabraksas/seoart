import { describe, expect, it } from 'vitest';

import {
  ACCOUNTS_LIMIT,
  CREDIT_DELTA_LIMIT,
  CREDIT_REASONS,
  RECENT_LIMIT,
  budgetPolicyOf,
  diffUsdMicro,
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
        account_name: 'example.com',
        delta: '-1',
        reason: 'spend',
        created_at: '2026-11-24T15:04:05.000Z',
      }),
    ).toEqual({
      id: 'tx-1',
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
