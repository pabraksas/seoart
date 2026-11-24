import { describe, expect, it } from 'vitest';

import { CREDIT_REASONS, type AdminErrorCode } from './admin-data';
import { adminErrorText, fill, getAdminCopy, type AdminCopy } from './admin-copy';

const LOCALES = ['en', 'ru'] as const;

/** Все коды отказа: запись typed как Record обязана быть полной. */
const ERROR_CODES: Record<AdminErrorCode, true> = {
  body: true,
  accountId: true,
  delta: true,
  reason: true,
  unauthorized: true,
  forbidden: true,
  notFound: true,
  insufficient: true,
  network: true,
};

/** Обходит словарь и возвращает все строки, какие в нём есть. */
function stringsOf(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(stringsOf);
  }
  if (value !== null && typeof value === 'object') {
    return Object.values(value).flatMap(stringsOf);
  }
  return [];
}

describe('getAdminCopy', () => {
  it('обе локали отдают словарь', () => {
    for (const locale of LOCALES) {
      expect(getAdminCopy(locale).heading.length).toBeGreaterThan(0);
    }
  });

  it('в словаре нет пустых строк', () => {
    for (const locale of LOCALES) {
      const texts = stringsOf(getAdminCopy(locale));
      expect(texts.length).toBeGreaterThan(20);
      for (const text of texts) {
        expect(text.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('en и ru различаются', () => {
    const en = getAdminCopy('en');
    const ru = getAdminCopy('ru');
    expect(en.heading).not.toBe(ru.heading);
    expect(en.submit).not.toBe(ru.submit);
    expect(en.errors.insufficient).not.toBe(ru.errors.insufficient);
  });
});

describe('errors', () => {
  it('у каждого кода отказа есть текст на обеих локалях', () => {
    for (const locale of LOCALES) {
      const { errors } = getAdminCopy(locale);
      for (const code of Object.keys(ERROR_CODES)) {
        expect(errors[code as AdminErrorCode].length).toBeGreaterThan(0);
      }
    }
  });

  it('adminErrorText отдаёт текст по коду, неизвестный код — общий текст body', () => {
    for (const locale of LOCALES) {
      const copy = getAdminCopy(locale);
      expect(adminErrorText(copy, 'insufficient')).toBe(copy.errors.insufficient);
      expect(adminErrorText(copy, 'notFound')).toBe(copy.errors.notFound);
      expect(adminErrorText(copy, 'made-up')).toBe(copy.errors.body);
      expect(adminErrorText(copy, '')).toBe(copy.errors.body);
    }
  });
});

describe('основания движения кредитов', () => {
  it('подписаны все четыре основания', () => {
    for (const locale of LOCALES) {
      const { reasons } = getAdminCopy(locale);
      for (const reason of CREDIT_REASONS) {
        expect(reasons[reason].length).toBeGreaterThan(0);
      }
    }
  });

  it('разные основания не подписаны одним словом', () => {
    for (const locale of LOCALES) {
      const { reasons } = getAdminCopy(locale);
      const labels = CREDIT_REASONS.map((reason) => reasons[reason]);
      expect(new Set(labels).size).toBe(labels.length);
    }
  });
});

describe('подстановки', () => {
  it('в заголовке итогов, баннере операции и подсказке баланса есть плейсхолдеры', () => {
    for (const locale of LOCALES) {
      const copy = getAdminCopy(locale);
      expect(copy.totalsTitle).toContain('{accounts}');
      expect(copy.balanceNow).toContain('{balance}');
      for (const token of ['{name}', '{delta}', '{balance}']) {
        expect(copy.applied).toContain(token);
      }
    }
  });

  it('fill подставляет значения и не трогает чужие скобки', () => {
    expect(fill('Баланс {balance}', { balance: 12 })).toBe('Баланс 12');
    expect(fill('{a} и {b}', { a: 1, b: 'x' })).toBe('1 и x');
    expect(fill('{known} {unknown}', { known: 'ok' })).toBe('ok {unknown}');
    expect(fill('без подстановок', {})).toBe('без подстановок');
  });

  it('баннер операции собирается целиком', () => {
    const copy = getAdminCopy('en');
    const notice = fill(copy.applied, { name: 'example.com', delta: '+10', balance: 11 });
    expect(notice).toContain('example.com');
    expect(notice).toContain('+10');
    expect(notice).toContain('11');
    expect(notice).not.toContain('{');
  });
});

describe('колонки таблиц', () => {
  const check = (copy: AdminCopy, keys: readonly string[]) => {
    for (const key of keys) {
      const label = copy.columns[key as keyof AdminCopy['columns']];
      expect(label.length).toBeGreaterThan(0);
    }
  };

  it('у таблицы аккаунтов подписаны все шесть колонок', () => {
    for (const locale of LOCALES) {
      check(getAdminCopy(locale), [
        'account',
        'credits',
        'projects',
        'articles',
        'llmCalls',
        'cost',
      ]);
    }
  });

  it('у журналов вызовов и кредитов подписаны все колонки', () => {
    for (const locale of LOCALES) {
      const copy = getAdminCopy(locale);
      for (const label of Object.values(copy.callsColumns)) {
        expect(label.length).toBeGreaterThan(0);
      }
      for (const label of Object.values(copy.txColumns)) {
        expect(label.length).toBeGreaterThan(0);
      }
    }
  });
});
