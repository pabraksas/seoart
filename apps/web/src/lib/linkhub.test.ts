import { describe, expect, it } from 'vitest';

import {
  cleanDescription,
  cleanTitle,
  fromCrawlPage,
  normalizePath,
  normalizeSource,
  parseCreatePage,
  parseUpdatePage,
  pathDepth,
  sortPages,
  validateUrl,
  type CrawlPageRow,
  type LinkHubPage,
} from './linkhub';

/** Страница для сортировки: меняем только то, что важно в конкретном тесте. */
function page(overrides: Partial<LinkHubPage> = {}): LinkHubPage {
  return {
    id: 'id',
    url: 'https://example.com/',
    path: '/',
    title: null,
    description: null,
    enabled: true,
    isKey: false,
    dofollow: true,
    source: 'manual',
    ...overrides,
  };
}

describe('normalizePath', () => {
  it('полный URL — в путь без схемы и хоста', () => {
    expect(normalizePath('https://site.io/blog/post')).toBe('/blog/post');
  });

  it('query сохраняется, фрагмент выбрасывается', () => {
    expect(normalizePath('https://site.io/pricing?plan=pro#top')).toBe('/pricing?plan=pro');
    expect(normalizePath('/docs#get-started')).toBe('/docs');
  });

  it('путь без ведущего слэша получает его', () => {
    expect(normalizePath('about/us')).toBe('/about/us');
  });

  it('двойные и завершающий слэши схлопываются, корень остаётся', () => {
    expect(normalizePath('//a//b///')).toBe('/a/b');
    expect(normalizePath('/')).toBe('/');
    expect(normalizePath('')).toBe('/');
    expect(normalizePath('   ')).toBe('/');
  });
});

describe('pathDepth', () => {
  it('корень — 0, раздел — 1, статья — 2, query не считается', () => {
    expect(pathDepth('/')).toBe(0);
    expect(pathDepth('/blog')).toBe(1);
    expect(pathDepth('/blog/post')).toBe(2);
    expect(pathDepth('/blog/post?a=1')).toBe(2);
  });
});

describe('validateUrl', () => {
  it('публичный https — ok, с путём', () => {
    const verdict = validateUrl('https://example.com/about/');
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.path).toBe('/about');
    }
  });

  it('ftp и прочие схемы отклоняются как url_invalid', () => {
    expect(validateUrl('ftp://example.com/x')).toEqual({ ok: false, error: 'url_invalid' });
  });

  it('приватные хосты отклоняются как url_private', () => {
    expect(validateUrl('http://localhost/admin')).toEqual({ ok: false, error: 'url_private' });
    expect(validateUrl('http://127.0.0.1/')).toEqual({ ok: false, error: 'url_private' });
    expect(validateUrl('http://192.168.0.153/')).toEqual({ ok: false, error: 'url_private' });
    expect(validateUrl('http://site.local/')).toEqual({ ok: false, error: 'url_private' });
  });

  it('пусто — url_empty, мусор — url_invalid', () => {
    expect(validateUrl('  ')).toEqual({ ok: false, error: 'url_empty' });
    expect(validateUrl('не url')).toEqual({ ok: false, error: 'url_invalid' });
  });

  it('логин и пароль в URL отклоняются', () => {
    expect(validateUrl('https://user:pass@example.com/')).toEqual({ ok: false, error: 'url_invalid' });
  });
});

describe('cleanTitle / cleanDescription', () => {
  it('пробелы обрезаются, пустое — null', () => {
    expect(cleanTitle('  About  ')).toBe('About');
    expect(cleanTitle('   ')).toBeNull();
    expect(cleanDescription(null)).toBeNull();
  });

  it('длиннее лимита — обрезается, а не выбрасывается', () => {
    expect(cleanTitle('a'.repeat(300))?.length).toBe(200);
    expect(cleanDescription('b'.repeat(900))?.length).toBe(500);
  });
});

describe('fromCrawlPage', () => {
  const row: CrawlPageRow = {
    url: 'https://example.com/blog/post/',
    path: '/blog/post/',
    title: '  Post title ',
    description: '',
    isKey: false,
  };

  it('нормализует путь и заполняет поля по умолчанию', () => {
    const draft = fromCrawlPage(row);
    expect(draft).not.toBeNull();
    expect(draft?.path).toBe('/blog/post');
    expect(draft?.title).toBe('Post title');
    expect(draft?.description).toBeNull();
    expect(draft?.enabled).toBe(true);
    expect(draft?.dofollow).toBe(true);
    expect(draft?.source).toBe('sitemap');
  });

  it('is_key из краула сохраняется', () => {
    expect(fromCrawlPage({ ...row, isKey: true })?.isKey).toBe(true);
  });

  it('path отсутствует — берётся из url; url отсутствует — path', () => {
    expect(fromCrawlPage({ ...row, path: null })?.path).toBe('/blog/post');
    expect(fromCrawlPage({ ...row, url: '', path: '/only-path' })?.url).toBe('/only-path');
  });

  it('пустые url и path — null', () => {
    expect(fromCrawlPage({ url: '', path: null, title: null, description: null, isKey: false })).toBeNull();
  });
});

describe('parseCreatePage', () => {
  it('корректное тело — ok, source manual, dofollow по умолчанию true', () => {
    const parsed = parseCreatePage({ url: 'https://example.com/a' });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value).toEqual({
        url: 'https://example.com/a',
        path: '/a',
        title: null,
        description: null,
        enabled: true,
        isKey: false,
        dofollow: true,
        source: 'manual',
      });
    }
  });

  it('битой url — код из проверки URL, а не абстрактный error', () => {
    expect(parseCreatePage({ url: 'http://10.0.0.1/' })).toEqual({ ok: false, error: 'url_private' });
    expect(parseCreatePage({})).toEqual({ ok: false, error: 'url_empty' });
  });

  it('слишком длинное description — description; неboolean isKey — is_key', () => {
    expect(
      parseCreatePage({ url: 'https://example.com/a', description: 'x'.repeat(501) }),
    ).toEqual({ ok: false, error: 'description' });
    expect(
      parseCreatePage({ url: 'https://example.com/a', isKey: 'yes' }),
    ).toEqual({ ok: false, error: 'is_key' });
  });
});

describe('parseUpdatePage', () => {
  it('пустое тело — все поля не заданы', () => {
    expect(parseUpdatePage({})).toEqual({
      ok: true,
      value: { enabled: null, dofollow: null, isKey: null, title: 'unset' },
    });
  });

  it('присланные флаги разбираются', () => {
    expect(parseUpdatePage({ enabled: false, dofollow: false, isKey: true })).toEqual({
      ok: true,
      value: { enabled: false, dofollow: false, isKey: true, title: 'unset' },
    });
  });

  it('title: обрезка, пустая строка и null — очистить', () => {
    const set = parseUpdatePage({ title: '  New title ' });
    const cleared = parseUpdatePage({ title: '' });
    const nulled = parseUpdatePage({ title: null });
    if (!set.ok || !cleared.ok || !nulled.ok) {
      throw new Error('title корректен — отказа быть не должно');
    }
    expect(set.value.title).toBe('New title');
    expect(cleared.value.title).toBeNull();
    expect(nulled.value.title).toBeNull();
  });

  it('неboolean dofollow — dofollow, слишком длинный title — title', () => {
    expect(parseUpdatePage({ dofollow: 'true' })).toEqual({ ok: false, error: 'dofollow' });
    expect(parseUpdatePage({ title: 't'.repeat(201) })).toEqual({ ok: false, error: 'title' });
  });
});

describe('sortPages', () => {
  it('ключевые первыми, затем включённые, затем по глубине и лексикографически', () => {
    const pages = [
      page({ id: 'p1', path: '/blog/zebra' }),
      page({ id: 'p2', path: '/blog', isKey: true }),
      page({ id: 'p3', path: '/', enabled: false }),
      page({ id: 'p4', path: '/about' }),
      page({ id: 'p5', path: '/blog/apple' }),
    ];
    expect(sortPages(pages).map((p) => p.id)).toEqual(['p2', 'p4', 'p5', 'p1', 'p3']);
  });

  it('не мутирует входной массив', () => {
    const pages = [page({ id: 'b', path: '/b' }), page({ id: 'a', path: '/a' })];
    const snapshot = pages.map((p) => p.id);
    sortPages(pages);
    expect(pages.map((p) => p.id)).toEqual(snapshot);
  });
});

describe('normalizeSource', () => {
  it('известные значения проходят, чужие становятся manual', () => {
    expect(normalizeSource('gsc')).toBe('gsc');
    expect(normalizeSource('sitemap')).toBe('sitemap');
    expect(normalizeSource('crawl')).toBe('manual');
    expect(normalizeSource(null)).toBe('manual');
  });
});
