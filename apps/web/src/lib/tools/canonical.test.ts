import { describe, expect, it } from 'vitest';

import { checkCanonical, findCanonicalLinks } from './canonical';

describe('findCanonicalLinks', () => {
  it('находит один canonical', () => {
    const html = '<html><head><link rel="canonical" href="https://example.com/page"></head></html>';
    const found = findCanonicalLinks(html);
    expect(found).toHaveLength(1);
    expect(found[0]?.href).toBe('https://example.com/page');
    expect(found[0]?.absolute).toBe(true);
  });

  it('находит относительный canonical', () => {
    const html = '<link rel="canonical" href="/page">';
    const found = findCanonicalLinks(html);
    expect(found).toHaveLength(1);
    expect(found[0]?.absolute).toBe(false);
  });

  it('не путает rel="alternate" с canonical', () => {
    const html = '<link rel="alternate" href="https://example.com/x">';
    expect(findCanonicalLinks(html)).toHaveLength(0);
  });

  it('не находит canonical в пустом HTML', () => {
    expect(findCanonicalLinks('<html></html>')).toHaveLength(0);
  });
});

describe('checkCanonical', () => {
  it('отмечает отсутствие canonical', () => {
    const result = checkCanonical('<html><head></head></html>');
    expect(result.count).toBe(0);
    expect(result.issues).toContain('missing');
  });

  it('отмечает дубли', () => {
    const html =
      '<link rel="canonical" href="https://a.com"><link rel="canonical" href="https://b.com">';
    const result = checkCanonical(html);
    expect(result.count).toBe(2);
    expect(result.issues).toContain('multiple');
  });

  it('отмечает относительный href', () => {
    const html = '<link rel="canonical" href="/page">';
    const result = checkCanonical(html);
    expect(result.issues).toContain('relative_href');
  });

  it('чистый случай: один абсолютный canonical', () => {
    const html = '<link rel="canonical" href="https://example.com/">';
    const result = checkCanonical(html);
    expect(result.count).toBe(1);
    expect(result.issues).toHaveLength(0);
  });
});
