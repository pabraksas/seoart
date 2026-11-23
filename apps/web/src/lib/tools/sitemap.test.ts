import { describe, expect, it } from 'vitest';

import { countSitemapUrls, extractSitemapUrls } from './sitemap';

describe('extractSitemapUrls', () => {
  it('достаёт URL из <loc>', () => {
    const xml = `<?xml version="1.0"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/a</loc></url>
  <url><loc>https://example.com/b</loc></url>
</urlset>`;
    expect(extractSitemapUrls(xml)).toEqual(['https://example.com/a', 'https://example.com/b']);
  });

  it('пустой сапмап — пустой список', () => {
    expect(extractSitemapUrls('<urlset></urlset>')).toEqual([]);
  });

  it('пробелы вокруг URL убрал', () => {
    const xml = '<urlset><url><loc>  https://example.com  </loc></url></urlset>';
    expect(extractSitemapUrls(xml)).toEqual(['https://example.com']);
  });
});

describe('countSitemapUrls', () => {
  it('считает', () => {
    const xml = '<urlset><url><loc>a</loc></url><url><loc>b</loc></url></urlset>';
    expect(countSitemapUrls(xml)).toBe(2);
  });
});
