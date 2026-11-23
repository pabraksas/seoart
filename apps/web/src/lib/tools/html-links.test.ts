import { describe, expect, it } from 'vitest';

import { extractLinks, resolveLink } from './html-links';

describe('extractLinks', () => {
  it('достаёт <a href>', () => {
    const html = '<a href="https://example.com/a">link</a>';
    expect(extractLinks(html)).toEqual(['https://example.com/a']);
  });

  it('достаёт <img src>', () => {
    const html = '<img src="/images/logo.png">';
    expect(extractLinks(html)).toContain('/images/logo.png');
  });

  it('достаёт <script src> и <link href>', () => {
    const html = '<script src="/js/app.js"></script><link href="/css/a.css">';
    const out = extractLinks(html);
    expect(out).toContain('/js/app.js');
    expect(out).toContain('/css/a.css');
  });

  it('пропускает якоря и javascript:', () => {
    const html = '<a href="#top">x</a><a href="javascript:void(0)">y</a><a href="/real">z</a>';
    const out = extractLinks(html);
    expect(out).not.toContain('#top');
    expect(out).not.toContain('javascript:void(0)');
    expect(out).toContain('/real');
  });

  it('убирает дубли', () => {
    const html = '<a href="/x">1</a><a href="/x">2</a>';
    expect(extractLinks(html)).toEqual(['/x']);
  });

  it('пустой html — пустой список', () => {
    expect(extractLinks('')).toEqual([]);
  });
});

describe('resolveLink', () => {
  it('абсолютные — как есть', () => {
    expect(resolveLink('https://example.com/a', 'https://base.com/')).toBe('https://example.com/a');
  });

  it('относительные — против базы', () => {
    expect(resolveLink('/a', 'https://base.com/page')).toBe('https://base.com/a');
  });

  it('якоря — null', () => {
    expect(resolveLink('#x', 'https://base.com/')).toBeNull();
  });

  it('javascript: — null', () => {
    expect(resolveLink('javascript:void(0)', 'https://base.com/')).toBeNull();
  });

  it('мусор приклеивается к базе (честное поведение new URL)', () => {
    // new URL(value, base) не бросает на относительном мусоре — приклеивает к базе.
    expect(resolveLink(':::', 'https://base.com/')).toBe('https://base.com/:::');
  });
});
