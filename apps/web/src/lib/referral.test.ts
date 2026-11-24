import { describe, expect, it } from 'vitest';

import {
  REFERRAL_BONUS_CREDITS,
  bonusTotal,
  buildReferralOverview,
  fillTemplate,
  formatInviteDate,
  referralLink,
  referralNotice,
  REFERRAL_LINK_PATH,
  type DateCopy,
} from './referral';

/** Минимальный словарь для `referralNotice`: только секция `register`. */
const registerCopy = {
  label: 'Friend’s code (optional)',
  hint: 'Filled in by itself.',
  appliedText: 'Code {{code}} checks out: {{bonus}} credits.',
  unknownText: 'We have no account with code {{code}}.',
  invalidText: 'That is not one of our codes.',
};

const EN_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const enDate: DateCopy = {
  months: EN_MONTHS,
  dateFormat: '{{month}} {{day}}, {{year}}',
  noDate: '—',
};

const ruDate: DateCopy = {
  months: [
    'января',
    'февраля',
    'марта',
    'апреля',
    'мая',
    'июня',
    'июля',
    'августа',
    'сентября',
    'октября',
    'ноября',
    'декабря',
  ],
  dateFormat: '{{day}} {{month}} {{year}}',
  noDate: '—',
};

describe('REFERRAL_LINK_PATH', () => {
  it('ведёт на страницу регистрации', () => {
    expect(REFERRAL_LINK_PATH).toBe('/register');
  });
});

describe('referralLink', () => {
  it('собирает APP_URL + /register?ref=<код>', () => {
    expect(referralLink('http://localhost:3000', 'AB12CD34')).toBe(
      'http://localhost:3000/register?ref=AB12CD34',
    );
  });

  it('съедает хвостовой слэш, чтобы не получилось //register', () => {
    expect(referralLink('https://seobotai.com/', 'AB12CD34')).toBe(
      'https://seobotai.com/register?ref=AB12CD34',
    );
  });

  it('экранирует код: ссылка остаётся валидной даже для мусора', () => {
    expect(referralLink('http://localhost:3000', 'a b&c')).toBe(
      'http://localhost:3000/register?ref=a%20b%26c',
    );
  });

  it('пустой код даёт ссылку без кода, а не исключение', () => {
    expect(referralLink('http://localhost:3000', '')).toBe(
      'http://localhost:3000/register?ref=',
    );
  });
});

describe('bonusTotal', () => {
  it('считает 5 кредитов за приглашение', () => {
    expect(bonusTotal(1)).toBe(REFERRAL_BONUS_CREDITS);
    expect(bonusTotal(4)).toBe(4 * REFERRAL_BONUS_CREDITS);
  });

  it('нулю приглашений соответствует ноль кредитов', () => {
    expect(bonusTotal(0)).toBe(0);
  });

  it('отрицательное число не делает бонус отрицательным', () => {
    expect(bonusTotal(-7)).toBe(0);
  });

  it('NaN и Infinity не отравляют сумму', () => {
    expect(bonusTotal(Number.NaN)).toBe(0);
    expect(bonusTotal(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('дробное число приглашений округляется вниз', () => {
    expect(bonusTotal(2.9)).toBe(2 * REFERRAL_BONUS_CREDITS);
  });
});

describe('buildReferralOverview', () => {
  const invited = [
    { email: 'a@example.com', createdAt: '2026-11-24T10:00:00.000Z' },
    { email: 'b@example.com', createdAt: '2026-11-23T10:00:00.000Z' },
  ];

  it('считает приглашённых и бонусы по одному основанию', () => {
    const overview = buildReferralOverview({
      appUrl: 'http://localhost:3000',
      code: 'AB12CD34',
      credits: 42,
      invited,
    });

    expect(overview.invitedCount).toBe(2);
    expect(overview.bonusCredits).toBe(overview.invitedCount * REFERRAL_BONUS_CREDITS);
    expect(overview.bonusCredits).toBe(bonusTotal(overview.invitedCount));
  });

  it('носит код, ссылку и баланс в одном объекте', () => {
    const overview = buildReferralOverview({
      appUrl: 'http://localhost:3000',
      code: 'AB12CD34',
      credits: 42,
      invited: [],
    });

    expect(overview.code).toBe('AB12CD34');
    expect(overview.link).toBe(referralLink('http://localhost:3000', 'AB12CD34'));
    expect(overview.credits).toBe(42);
    expect(overview.bonusCredits).toBe(0);
  });
});

describe('fillTemplate', () => {
  it('подставляет токен, сколько бы раз он ни встретился', () => {
    expect(fillTemplate('{{bonus}} + {{bonus}} = {{total}}', { bonus: 5, total: 10 })).toBe(
      '5 + 5 = 10',
    );
  });

  it('не трогает чужие токены и не ломается на пустом наборе', () => {
    expect(fillTemplate('осталось {{unknown}}', {})).toBe('осталось {{unknown}}');
  });

  it('числа превращает в строки', () => {
    expect(fillTemplate('приглашено: {{count}}', { count: 0 })).toBe('приглашено: 0');
  });
});

describe('referralNotice', () => {
  it('молчит, когда кода в ссылке не было', () => {
    expect(referralNotice(registerCopy, 'none', '')).toBeNull();
  });

  it('объясняет кривой формат, не упоминая несуществующий код', () => {
    const notice = referralNotice(registerCopy, 'invalid', 'AB-12');

    expect(notice).toBe(registerCopy.invalidText);
    expect(notice).not.toContain('{{');
  });

  it('для незнакомому коду показывает сам код и не обещает кредитов', () => {
    const notice = referralNotice(registerCopy, 'unknown', 'ZZZZ9999');

    expect(notice).toContain('ZZZZ9999');
    expect(notice).not.toContain('{{');
  });

  it('для верного кода называет код и сумму бонуса из константы', () => {
    const notice = referralNotice(registerCopy, 'applied', 'AB12CD34');

    expect(notice).toContain('AB12CD34');
    expect(notice).toContain(String(REFERRAL_BONUS_CREDITS));
    expect(notice).not.toContain('{{');
  });
});

describe('formatInviteDate', () => {
  it('форматирует дату по шаблону словаря', () => {
    expect(formatInviteDate('2026-11-24T10:00:00.000Z', enDate)).toBe('November 24, 2026');
  });

  it('ту же дату показывает в другом порядке для русского шаблона', () => {
    expect(formatInviteDate('2026-03-07T21:00:00.000Z', ruDate)).toBe('7 марта 2026');
  });

  it('считает по UTC: полночь не перепрыгивает на предыдущий день', () => {
    expect(formatInviteDate('2026-01-01T00:30:00.000Z', enDate)).toBe('January 1, 2026');
  });

  it('принимает Date, а не только строку', () => {
    expect(formatInviteDate(new Date('2026-02-14T12:00:00.000Z'), enDate)).toBe('February 14, 2026');
  });

  it('кривую дату и пустоту отдаёт как «даты нет»', () => {
    expect(formatInviteDate('не дата', enDate)).toBe(enDate.noDate);
    expect(formatInviteDate(null, enDate)).toBe(enDate.noDate);
    expect(formatInviteDate(undefined, enDate)).toBe(enDate.noDate);
  });
});
