import { describe, expect, it } from 'vitest';

import { param } from './search-params';

describe('param', () => {
  it('отдаёт скалярное значение параметра', () => {
    expect(param('ready')).toBe('ready');
  });

  it('из массива берёт первое значение', () => {
    // `?error=a&error=b` — App Router отдаёт массив, страница покажет одно.
    expect(param(['a', 'b'])).toBe('a');
  });

  it('пустой массив и отсутствие параметра — undefined', () => {
    expect(param([])).toBeUndefined();
    expect(param(undefined)).toBeUndefined();
  });

  it('пустую строку не превращает в undefined: это значение пользователя', () => {
    expect(param('')).toBe('');
  });
});
