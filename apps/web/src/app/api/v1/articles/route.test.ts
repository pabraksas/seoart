import { describe, expect, it } from 'vitest';

import { parsePagination } from '../../../../lib/article-dto';

describe('parsePagination', () => {
  it('без параметров — page 0, limit 10', () => {
    expect(parsePagination(undefined, undefined)).toEqual({
      ok: true,
      page: 0,
      limit: 10,
    });
  });

  it('корректные page/limit разбираются в числа', () => {
    expect(parsePagination('2', '25')).toEqual({ ok: true, page: 2, limit: 25 });
  });

  it('limit за пределами 1..50 — ошибка с диапазоном', () => {
    expect(parsePagination('0', '0').ok).toBe(false);
    expect(parsePagination('0', '51').ok).toBe(false);
  });

  it('не-числа — ошибка', () => {
    expect(parsePagination('x', '10').ok).toBe(false);
    expect(parsePagination('0', '1.5').ok).toBe(false);
  });

  it('отрицательные числа — ошибка', () => {
    expect(parsePagination('-1', '10').ok).toBe(false);
  });
});
