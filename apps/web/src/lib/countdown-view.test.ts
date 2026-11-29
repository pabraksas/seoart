import { describe, expect, it } from 'vitest';

import {
  formatCountdown,
  formatCountdownText,
  type CountdownUnitLabels,
} from './countdown-view';

const LABELS: CountdownUnitLabels = { days: 'дн.', hours: 'ч.', minutes: 'мин' };

/** Отсчёт от фиксированного «сейчас»: 2026-11-22T12:00:00Z. */
const NOW = Date.parse('2026-11-22T12:00:00.000Z');

/** Все три единицы одним числом — удобно сравнивать два момента времени. */
function totalMinutes(view: ReturnType<typeof formatCountdown>): number | null {
  if (view.kind !== 'remaining') {
    return null;
  }

  return view.days * 24 * 60 + view.hours * 60 + view.minutes;
}

describe('formatCountdown', () => {
  it('полтора суток раскладываются на дни, часы и минуты', () => {
    expect(formatCountdown('2026-11-24T00:30:00.000Z', NOW)).toEqual({
      kind: 'remaining',
      days: 1,
      hours: 12,
      minutes: 30,
    });
  });

  it('неделя вперёд — семь дней без остатка', () => {
    expect(formatCountdown('2026-11-29T12:00:00.000Z', NOW)).toEqual({
      kind: 'remaining',
      days: 7,
      hours: 0,
      minutes: 0,
    });
  });

  it('меньше минуты — отдельное состояние, а не «0 мин»', () => {
    expect(formatCountdown('2026-11-22T12:00:59.000Z', NOW)).toEqual({
      kind: 'lessThanMinute',
    });
  });

  it('ровно минута — уже «remaining» с одной минутой', () => {
    expect(formatCountdown('2026-11-22T12:01:00.000Z', NOW)).toEqual({
      kind: 'remaining',
      days: 0,
      hours: 0,
      minutes: 1,
    });
  });

  it('момент в прошлом и ровно наступивший дают elapsed', () => {
    expect(formatCountdown('2026-11-22T11:59:00.000Z', NOW).kind).toBe('elapsed');
    expect(formatCountdown('2026-11-22T12:00:00.000Z', NOW).kind).toBe('elapsed');
  });

  it('нет даты и битая дата — invalid', () => {
    expect(formatCountdown(null, NOW).kind).toBe('invalid');
    expect(formatCountdown(undefined, NOW).kind).toBe('invalid');
    expect(formatCountdown('', NOW).kind).toBe('invalid');
    expect(formatCountdown('не дата', NOW).kind).toBe('invalid');
  });

  it('битое «сейчас» — тоже invalid, а не NaN в интерфейсе', () => {
    expect(formatCountdown('2026-11-22T13:00:00.000Z', Number.NaN).kind).toBe('invalid');
  });

  it('принимает смещение в зоне (+03:00) и дату без миллисекунд', () => {
    // 15:05+03:00 — это 12:05Z: отсчёт в пять минут.
    expect(formatCountdown('2026-11-22T15:05:00+03:00', NOW)).toEqual({
      kind: 'remaining',
      days: 0,
      hours: 0,
      minutes: 5,
    });
    expect(formatCountdown('2026-11-22T14:00:00Z', NOW)).toEqual({
      kind: 'remaining',
      days: 0,
      hours: 2,
      minutes: 0,
    });
  });

  it('секундный остаток внутри минуты не превращается в дробь', () => {
    const view = formatCountdown('2026-11-22T12:02:59.000Z', NOW);
    expect(view).toEqual({ kind: 'remaining', days: 0, hours: 0, minutes: 2 });
  });
});

describe('formatCountdownText', () => {
  it('старшие нулевые единицы не показываются', () => {
    expect(
      formatCountdownText({ kind: 'remaining', days: 0, hours: 0, minutes: 42 }, LABELS),
    ).toBe('42 мин');
    expect(
      formatCountdownText({ kind: 'remaining', days: 0, hours: 3, minutes: 12 }, LABELS),
    ).toBe('3 ч. 12 мин');
  });

  it('полный набор единиц склеивается через пробел', () => {
    expect(
      formatCountdownText({ kind: 'remaining', days: 6, hours: 17, minutes: 42 }, LABELS),
    ).toBe('6 дн. 17 ч. 42 мин');
  });

  it('ровно N дней — без «0 ч. 0 мин»', () => {
    expect(
      formatCountdownText({ kind: 'remaining', days: 2, hours: 0, minutes: 0 }, LABELS),
    ).toBe('2 дн.');
  });

  it('elapsed, lessThanMinute и invalid не получают текста', () => {
    expect(formatCountdownText({ kind: 'elapsed' }, LABELS)).toBe('');
    expect(formatCountdownText({ kind: 'lessThanMinute' }, LABELS)).toBe('');
    expect(formatCountdownText({ kind: 'invalid' }, LABELS)).toBe('');
  });

  it('единицы берутся из подписок, а не из функции', () => {
    expect(
      formatCountdownText(
        { kind: 'remaining', days: 1, hours: 2, minutes: 3 },
        { days: 'd', hours: 'h', minutes: 'min' },
      ),
    ).toBe('1 d 2 h 3 min');
  });
});

describe('отсчёт в два момента времени', () => {
  it('через 70 секунд отсчёт уменьшается — страница не стоит на месте', () => {
    // Дальняя цель (сутки с хвостом): именно так она выглядит на живой странице.
    const target = '2026-11-23T13:02:00.000Z';
    const first = formatCountdown(target, NOW);
    const later = formatCountdown(target, NOW + 70_000);

    expect(totalMinutes(first)).toBe(1502);
    expect(totalMinutes(later)).toBe(1500);
    expect(formatCountdownText(later, LABELS)).not.toBe(formatCountdownText(first, LABELS));
  });
});
