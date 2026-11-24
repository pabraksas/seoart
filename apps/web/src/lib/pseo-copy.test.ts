import { describe, expect, it } from 'vitest';

import { localeFromParam, pseoCopy } from './pseo-copy';

describe('localeFromParam', () => {
  it('по умолчанию en', () => {
    expect(localeFromParam({})).toBe('en');
  });

  it('lang=ru → ru', () => {
    expect(localeFromParam({ lang: 'ru' })).toBe('ru');
  });

  it('массив → первое значение', () => {
    expect(localeFromParam({ lang: ['ru', 'en'] })).toBe('ru');
  });

  it('неизвестное значение → en', () => {
    expect(localeFromParam({ lang: 'fr' })).toBe('en');
  });
});

describe('pseoCopy', () => {
  it('ru и en имеют одинаковый набор ключей', () => {
    const keys = (o: object): string[] => Object.keys(o).sort();
    expect(keys(pseoCopy.en)).toEqual(keys(pseoCopy.ru));
    expect(keys(pseoCopy.en.fields)).toEqual(keys(pseoCopy.ru.fields));
    expect(keys(pseoCopy.en.list)).toEqual(keys(pseoCopy.ru.list));
    expect(keys(pseoCopy.en.hints)).toEqual(keys(pseoCopy.ru.hints));
  });

  it('динамические строки подставляют число', () => {
    expect(pseoCopy.en.list.generated(1)).toBe('1 page created');
    expect(pseoCopy.ru.list.generated(3)).toBe('создано страниц: 3');
    expect(pseoCopy.ru.list.rows(12)).toBe('строк: 12');
  });
});
