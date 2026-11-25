import { describe, expect, it } from 'vitest';

import {
  averagePerArticle,
  barPercent,
  countArticles,
  formatCostUsd,
  formatDay,
  formatEstimateLine,
  formatTokens,
} from './usage-view';

describe('formatTokens', () => {
  it('округляет до целого и ставит разделители тысяч', () => {
    expect(formatTokens(1234567)).toBe('1\u202f234\u202f567');
    expect(formatTokens(1234567.4)).toBe('1\u202f234\u202f567');
  });

  it('возвращает «0» для null, строки-мусора и отрицательных', () => {
    expect(formatTokens(null)).toBe('0');
    expect(formatTokens(undefined)).toBe('0');
    expect(formatTokens('abc')).toBe('0');
    expect(formatTokens(-5)).toBe('0');
  });
});

describe('formatCostUsd', () => {
  it('ставит знак $ и не показывает хвостовые нули', () => {
    expect(formatCostUsd(0.0125)).toBe('$0.0125');
    expect(formatCostUsd(1)).toBe('$1');
    expect(formatCostUsd('0.5')).toBe('$0.5');
  });

  it('держит очень маленькие суммы и мусор', () => {
    expect(formatCostUsd(0.000001)).toBe('$0.000001');
    expect(formatCostUsd(null)).toBe('$0');
    expect(formatCostUsd('bad')).toBe('$0');
    expect(formatCostUsd(-3)).toBe('$0');
  });
});

describe('formatEstimateLine', () => {
  it('собирает строку прогноза «≈ N · ≈ $X»', () => {
    expect(formatEstimateLine(12000, 0.05)).toBe('≈ 12\u202f000 · ≈ $0.05');
  });
});

describe('formatDay', () => {
  it('режет ISO с временем до даты', () => {
    expect(formatDay('2026-11-22T10:30:00Z')).toBe('2026-11-22');
    expect(formatDay('2026-11-22')).toBe('2026-11-22');
  });

  it('пустое — «—», неизвестный формат — как есть', () => {
    expect(formatDay(null)).toBe('—');
    expect(formatDay('')).toBe('—');
    expect(formatDay('yesterday')).toBe('yesterday');
  });
});

describe('barPercent', () => {
  it('считает процент от максимума и ограничивает 100', () => {
    expect(barPercent(50, 100)).toBe(50);
    expect(barPercent(200, 100)).toBe(100);
  });

  it('нули и мусор не дают NaN/Infinity', () => {
    expect(barPercent(0, 100)).toBe(0);
    expect(barPercent(10, 0)).toBe(0);
    expect(barPercent(NaN, 10)).toBe(0);
  });
});

describe('averagePerArticle', () => {
  it('округляет среднее', () => {
    expect(averagePerArticle(100001, 10)).toBe(10000);
  });

  it('ноль статей — 0, а не Infinity', () => {
    expect(averagePerArticle(100, 0)).toBe(0);
    expect(averagePerArticle(-10, 5)).toBe(0);
  });
});

describe('countArticles', () => {
  it('принимает число и строку, мусор — 0', () => {
    expect(countArticles(3)).toBe(3);
    expect(countArticles('7')).toBe(7);
    expect(countArticles('x')).toBe(0);
  });
});
