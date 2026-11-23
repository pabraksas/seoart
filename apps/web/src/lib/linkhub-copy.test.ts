import { describe, expect, it } from 'vitest';

import {
  formatCount,
  getLinkHubCopy,
  linkHubErrorText,
} from './linkhub-copy';
import { LINK_HUB_SOURCES } from './linkhub';

const ERROR_CODES = [
  'unauthorized',
  'notFound',
  'project',
  'body',
  'url_empty',
  'url_invalid',
  'url_private',
  'title',
  'description',
  'enabled',
  'dofollow',
  'is_key',
  'duplicate',
] as const;

describe('getLinkHubCopy', () => {
  it('ru и en отличаются — словарь действительно двуязычный', () => {
    expect(getLinkHubCopy('ru').lead).not.toBe(getLinkHubCopy('en').lead);
    expect(getLinkHubCopy('ru').importCta).toContain('краул');
  });

  it('у обеих локалей есть перевод каждой ошибки', () => {
    for (const locale of ['en', 'ru'] as const) {
      const copy = getLinkHubCopy(locale);
      for (const code of ERROR_CODES) {
        expect(copy.errors[code].trim().length, `${locale}.${code}`).toBeGreaterThan(0);
      }
    }
  });

  it('подписи источников покрывают всё перечисление link_hub_source', () => {
    for (const locale of ['en', 'ru'] as const) {
      const copy = getLinkHubCopy(locale);
      for (const source of LINK_HUB_SOURCES) {
        expect(copy.sourceLabel[source].trim().length, `${locale}.${source}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('formatCount', () => {
  it('число подставляется в шаблон', () => {
    expect(formatCount('Imported {count} page(s).', 3)).toBe('Imported 3 page(s).');
    expect(formatCount(getLinkHubCopy('ru').imported, 0)).toBe('Импортировано страниц: 0.');
  });
});

describe('linkHubErrorText', () => {
  it('известный код — свой текст', () => {
    const copy = getLinkHubCopy('en');
    expect(linkHubErrorText(copy, 'duplicate')).toBe(copy.errors.duplicate);
  });

  it('неизвестный код — текст notFound, а не undefined', () => {
    const copy = getLinkHubCopy('en');
    expect(linkHubErrorText(copy, 'nonsense')).toBe(copy.errors.notFound);
  });
});
