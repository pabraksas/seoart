import { describe, expect, it } from 'vitest';

import { fetchSitemap, parseSitemap } from './sitemap';
import type { SerpFetch } from './types';

/** Обычный sitemap страниц: дубли, пустой `<loc>` и `&amp;` в адресе. */
const URLSET_FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/</loc><lastmod>2026-11-01</lastmod></url>
  <url><loc>https://example.com/guides/kofemolka</loc></url>
  <url><loc>https://example.com/blog?utm=a&amp;ref=sitemap</loc><lastmod>2026-10-30T12:00:00+03:00</lastmod></url>
  <url><loc>https://example.com/guides/kofemolka</loc></url>
  <url><loc>   </loc><lastmod>2026-01-01</lastmod></url>
</urlset>`;

/** Индекс: внутри ссылки на другие sitemap, а не страницы. */
const INDEX_FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>https://example.com/sitemap-posts.xml</loc><lastmod>2026-11-20</lastmod></sitemap>
  <sitemap><loc>https://example.com/sitemap-pages.xml</loc></sitemap>
</sitemapindex>`;

describe('parseSitemap', () => {
  it('разбирает urlset: адреса, даты, без дублей и пустых ссылок', () => {
    const parsed = parseSitemap(URLSET_FIXTURE);

    expect(parsed.kind).toBe('urlset');
    expect(parsed.entries).toEqual([
      { url: 'https://example.com/', lastmod: '2026-11-01' },
      { url: 'https://example.com/guides/kofemolka' },
      {
        url: 'https://example.com/blog?utm=a&ref=sitemap',
        lastmod: '2026-10-30T12:00:00+03:00',
      },
    ]);
  });

  it('отличает индекс от списка страниц', () => {
    const parsed = parseSitemap(INDEX_FIXTURE);

    expect(parsed.kind).toBe('sitemapindex');
    expect(parsed.entries.map((entry) => entry.url)).toEqual([
      'https://example.com/sitemap-posts.xml',
      'https://example.com/sitemap-pages.xml',
    ]);
  });

  it('не путает <url> с <urlset> и терпит BOM и переводы строк внутри loc', () => {
    const bom = `\uFEFF<urlset><url>
      <loc>
        https://example.com/slow-page
      </loc>
    </url></urlset>`;

    expect(parseSitemap(bom).entries).toEqual([{ url: 'https://example.com/slow-page' }]);
  });

  it('чужой файл и пустой sitemap — ошибка провайдера, а не пустой список', () => {
    expect(() => parseSitemap('<html><body>404 Not Found</body></html>')).toThrowError(
      /не похож на sitemap/,
    );
    expect(() => parseSitemap('<urlset></urlset>')).toThrowError(/нет ни одной ссылки/);
  });
});

describe('fetchSitemap', () => {
  function stub(body: string) {
    const urls: string[] = [];
    const fetchImpl: SerpFetch = async (url) => {
      urls.push(url);
      return { ok: true, status: 200, text: async () => body };
    };
    return { fetchImpl, urls };
  }

  it('скачивает и разбирает публичный sitemap', async () => {
    const { fetchImpl, urls } = stub(URLSET_FIXTURE);

    const parsed = await fetchSitemap('https://example.com/sitemap.xml', { fetchImpl });

    expect(urls).toEqual(['https://example.com/sitemap.xml']);
    expect(parsed.entries).toHaveLength(3);
  });

  it('приватный адрес отсекается до обращения в сеть', async () => {
    const { fetchImpl, urls } = stub(URLSET_FIXTURE);

    await expect(
      fetchSitemap('http://169.254.169.254/sitemap.xml', { fetchImpl }),
    ).rejects.toMatchObject({ code: 'validation_error' });
    await expect(fetchSitemap('http://localhost:9200/sitemap.xml', { fetchImpl })).rejects.toMatchObject({
      code: 'validation_error',
    });
    expect(urls).toHaveLength(0);
  });

  it('ошибку сети превращает в AppError', async () => {
    await expect(
      fetchSitemap('https://example.com/sitemap.xml', {
        fetchImpl: async () => {
          throw new Error('ETIMEDOUT');
        },
      }),
    ).rejects.toMatchObject({ code: 'external_service_error' });
  });
});
