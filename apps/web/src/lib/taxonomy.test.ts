import { describe, expect, it } from 'vitest';

import {
  formatPriority,
  getTaxonomyCopy,
} from './taxonomy-copy';
import {
  isValidDescription,
  isValidSlug,
  isValidTitle,
  isPriority,
  parseCreateCategory,
  parseUpdateCategory,
  priorityLabel,
  slugifyTitle,
  sortCategories,
  type TaxonomyCategory,
} from './taxonomy';

describe('slugifyTitle', () => {
  it('латинский title — в нижнем регистре с дефисами', () => {
    expect(slugifyTitle('Coffee Brewing Tips')).toBe('coffee-brewing-tips');
  });

  it('русский title транслитерируется', () => {
    expect(slugifyTitle('Заваривание кофе')).toBe('zavarivanie-kofe');
  });

  it('специальные символы (#, &) выкидываются', () => {
    expect(slugifyTitle('Coffee & Tea #1')).toBe('coffee-tea-1');
  });

  it('только символы без букв — fallback category', () => {
    expect(slugifyTitle('!!!')).toBe('category');
  });

  it('длинный title обрезается до 64 символов', () => {
    const out = slugifyTitle('a'.repeat(100));
    expect(out.length).toBeLessThanOrEqual(64);
  });
});

describe('isValidSlug', () => {
  it('корректный slug принимается', () => {
    expect(isValidSlug('coffee-brewing')).toBe(true);
  });

  it('дефис в начале или конце — отклоняется', () => {
    expect(isValidSlug('-coffee')).toBe(false);
    expect(isValidSlug('coffee-')).toBe(false);
  });

  it('заглавные или пробелы — отклоняются', () => {
    expect(isValidSlug('Coffee')).toBe(false);
    expect(isValidSlug('coffee brewing')).toBe(false);
  });
});

describe('parseCreateCategory', () => {
  it('корректный body — ok, slug из title', () => {
    const result = parseCreateCategory({ title: '  Coffee Brewing  ' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual({
        title: 'Coffee Brewing',
        slug: 'coffee-brewing',
        description: null,
        priority: 0,
      });
    }
  });

  it('короткий title (1 символ) — ошибка title', () => {
    expect(parseCreateCategory({ title: 'a' })).toEqual({ ok: false, error: 'title' });
  });

  it('пустой description — null, а не ошибка', () => {
    const result = parseCreateCategory({ title: 'Coffee', description: '   ' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.description).toBeNull();
    }
  });

  it('приоритет не целое — ошибка priority', () => {
    expect(parseCreateCategory({ title: 'Coffee', priority: 1.5 })).toEqual({
      ok: false,
      error: 'priority',
    });
  });
});

describe('parseUpdateCategory', () => {
  it('пустое тело — ok со всеми null', () => {
    const result = parseUpdateCategory({});
    expect(result.ok).toBe(true);
  });

  it('enabled не boolean — ошибка enabled', () => {
    expect(parseUpdateCategory({ enabled: 'yes' })).toEqual({ ok: false, error: 'enabled' });
  });

  it('description=null — сброс описания', () => {
    const result = parseUpdateCategory({ description: null });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.description).toBeNull();
    }
  });
});

describe('sortCategories', () => {
  const cat = (over: Partial<TaxonomyCategory>): TaxonomyCategory => ({
    id: over.id ?? 'id',
    title: over.title ?? 't',
    slug: over.slug ?? 's',
    description: null,
    enabled: over.enabled ?? true,
    priority: over.priority ?? 0,
  });

  it('enabled первыми, потом по приоритету, потом по названию', () => {
    const input = [
      cat({ id: '1', title: 'Beta', enabled: false, priority: 5 }),
      cat({ id: '2', title: 'Alpha', priority: 1 }),
      cat({ id: '3', title: 'Zeta', priority: 10 }),
    ];
    const out = sortCategories(input);
    // enabled: Zeta(10), Alpha(1) → Zeta, Alpha; disabled: Beta → последним.
    expect(out.map((c) => c.id)).toEqual(['3', '2', '1']);
  });

  it('не мутирует исходный массив', () => {
    const input = [cat({ id: '1', title: 'A' }), cat({ id: '2', title: 'B' })];
    const copy = [...input];
    sortCategories(input);
    expect(input).toEqual(copy);
  });
});

describe('priorityLabel', () => {
  it('0 — normal', () => {
    expect(priorityLabel(0)).toEqual({ code: 'normal', delta: 0 });
  });

  it('положительный — above с delta', () => {
    expect(priorityLabel(3)).toEqual({ code: 'above', delta: 3 });
  });

  it('отрицательный — below с delta', () => {
    expect(priorityLabel(-2)).toEqual({ code: 'below', delta: 2 });
  });
});

describe('formatPriority', () => {
  it('подставляет delta в шаблон', () => {
    const copy = getTaxonomyCopy('ru');
    expect(formatPriority(copy, { code: 'above', delta: 5 })).toBe('+5 выше обычного');
  });
});

describe('isValidTitle / isValidDescription / isPriority', () => {
  it('title 1 символ — нет, 2 — да, 81 — нет', () => {
    expect(isValidTitle('a')).toBe(false);
    expect(isValidTitle('ab')).toBe(true);
    expect(isValidTitle('a'.repeat(81))).toBe(false);
  });

  it('description 501 символ — нет', () => {
    expect(isValidDescription('a'.repeat(501))).toBe(false);
  });

  it('priority 101 — нет, -100 — да', () => {
    expect(isPriority(101)).toBe(false);
    expect(isPriority(-100)).toBe(true);
  });
});
