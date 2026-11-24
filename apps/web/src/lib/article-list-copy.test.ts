import { describe, expect, it } from 'vitest';

import { ARTICLE_STATUSES } from './all-articles';
import { articleListErrorText, fill, getAllArticlesCopy } from './article-list-copy';

const ERROR_CODES = [
  'unauthorized',
  'notFound',
  'notManual',
  'duplicateSlug',
  'body',
  'project',
  'status',
  'page',
  'limit',
  'title_missing',
  'title_short',
  'title_long',
  'slug_invalid',
  'network',
] as const;

const COLUMNS = ['article', 'project', 'status', 'created', 'published', 'actions'] as const;

describe('getAllArticlesCopy', () => {
  it('ru и en отличаются — словарь действительно двуязычный', () => {
    expect(getAllArticlesCopy('ru').heading).not.toBe(getAllArticlesCopy('en').heading);
    expect(getAllArticlesCopy('ru').createCta).toContain('Пустая статья');
    expect(getAllArticlesCopy('en').createCta).toContain('Empty article');
  });

  it('у обеих локалей переведена каждая ошибка API', () => {
    for (const locale of ['en', 'ru'] as const) {
      const copy = getAllArticlesCopy(locale);
      for (const code of ERROR_CODES) {
        expect(copy.errors[code].trim().length, `${locale}.${code}`).toBeGreaterThan(0);
      }
    }
  });

  it('у обеих локалей переведён каждый статус схемы и каждая колонка', () => {
    for (const locale of ['en', 'ru'] as const) {
      const copy = getAllArticlesCopy(locale);
      for (const status of ARTICLE_STATUSES) {
        expect(copy.status[status].trim().length, `${locale}.${status}`).toBeGreaterThan(0);
      }
      for (const column of COLUMNS) {
        expect(copy.columns[column].trim().length, `${locale}.${column}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('articleListErrorText', () => {
  it('известный код — свой текст', () => {
    const copy = getAllArticlesCopy('ru');
    expect(articleListErrorText(copy, 'notManual')).toBe(copy.errors.notManual);
    expect(articleListErrorText(copy, 'title_short')).toBe(copy.errors.title_short);
  });

  it('неизвестный код — общий текст notFound, а не undefined', () => {
    const copy = getAllArticlesCopy('en');
    expect(articleListErrorText(copy, 'nope')).toBe(copy.errors.notFound);
    expect(articleListErrorText(copy, '')).toBe(copy.errors.notFound);
  });
});

describe('fill', () => {
  it('подставляет числа и строки, повторяющиеся плейсхолдеры — тоже', () => {
    expect(fill('Статья «{title}» создана', { title: 'Кофе' })).toBe('Статья «Кофе» создана');
    expect(fill('{from}–{to} из {total}', { from: 1, to: 20, total: 42 })).toBe('1–20 из 42');
    expect(fill('{a}{a}', { a: 'x' })).toBe('xx');
  });

  it('чужой плейсхолдер остаётся как есть — словарь заметит это в тесте', () => {
    expect(fill('Показаны {from}', { total: 3 })).toBe('Показаны {from}');
  });

  it('каждая строка со скобками подставляется без leftovers', () => {
    for (const locale of ['en', 'ru'] as const) {
      const copy = getAllArticlesCopy(locale);
      expect(copy.created.includes('{title}')).toBe(true);
      expect(fill(copy.created, { title: 'X' })).not.toContain('{title}');
      expect(fill(copy.summary, { from: 1, to: 2, total: 2 })).not.toContain('{');
      expect(fill(copy.pageLabel, { page: 3 })).not.toContain('{');
    }
  });
});
