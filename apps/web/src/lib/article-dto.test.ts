import { describe, expect, it } from 'vitest';

import {
  mapArticleWithVersion,
  toArticleDto,
  type ArticleListDbRow,
  type ArticleRow,
  type ArticleVersionRow,
} from './article-dto';

function listRow(overrides: Partial<ArticleListDbRow> = {}): ArticleListDbRow {
  return {
    id: 'a1',
    slug: 'post-slug',
    title: 'Заголовок',
    status: 'ready',
    cover_path: '/media/cover.png',
    published_at: null,
    v_id: 'v1',
    v_meta_title: 'Headline',
    v_meta_description: 'desc',
    v_meta_keywords: 'kw',
    v_outline: { sections: [] },
    v_html: '<p>Текст</p>',
    v_markdown: '# Текст',
    v_reading_time: 7,
    ...overrides,
  };
}

function article(overrides: Partial<ArticleRow> = {}): ArticleRow {
  return {
    id: 'a1',
    slug: 'post-slug',
    title: 'Заголовок',
    status: 'ready',
    coverPath: '/media/cover.png',
    publishedAt: null,
    ...overrides,
  };
}

function version(overrides: Partial<ArticleVersionRow> = {}): ArticleVersionRow {
  return {
    metaTitle: 'Headline',
    metaDescription: 'desc',
    metaKeywords: 'kw',
    outline: { sections: [] },
    html: '<p>Текст</p>',
    markdown: '# Текст',
    readingTime: 7,
    ...overrides,
  };
}

describe('toArticleDto', () => {
  it('мапит статью с текущей версией в формат контракта', () => {
    const dto = toArticleDto(article(), version());

    expect(dto).toMatchObject({
      id: 'a1',
      slug: 'post-slug',
      title: 'Заголовок',
      headline: 'Headline',
      metaDescription: 'desc',
      metaKeywords: 'kw',
      html: '<p>Текст</p>',
      markdown: '# Текст',
      readingTime: 7,
      image: '/media/cover.png',
      published: false,
      publishedAt: null,
      tags: [],
      category: null,
      relatedPosts: [],
    });
  });

  it('без версии контент пустой, headline падает на заголовок статьи', () => {
    const dto = toArticleDto(article(), null);

    expect(dto.headline).toBe('Заголовок');
    expect(dto.html).toBeNull();
    expect(dto.markdown).toBeNull();
    expect(dto.outline).toBeNull();
    expect(dto.readingTime).toBeNull();
  });

  it('status=published даёт published=true и ISO publishedAt', () => {
    const dto = toArticleDto(
      article({
        status: 'published',
        publishedAt: new Date('2026-11-16T10:00:00.000Z'),
      }),
      version(),
    );

    expect(dto.published).toBe(true);
    expect(dto.publishedAt).toBe('2026-11-16T10:00:00.000Z');
  });

  it('headline берётся из metaTitle версии, а не из title', () => {
    const dto = toArticleDto(article(), version({ metaTitle: 'Свой H1' }));
    expect(dto.headline).toBe('Свой H1');
  });
});

describe('toArticleDto: publishedAt (баг живого прогона)', () => {
  it('Date из postgres.js → ISO-строка', () => {
    const dto = toArticleDto(
      article({ publishedAt: new Date('2026-11-23T08:30:00.000Z') }),
      version(),
    );
    expect(dto.publishedAt).toBe('2026-11-23T08:30:00.000Z');
  });

  it('ISO-строка из postgres.js → та же ISO-строка, без двойного преобразования', () => {
    const iso = '2026-11-23T08:30:00.000Z';
    const dto = toArticleDto(article({ publishedAt: iso }), version());
    expect(dto.publishedAt).toBe(iso);
  });

  it('невалидная строка → null, а не «Invalid Date»', () => {
    const dto = toArticleDto(
      article({ publishedAt: 'not-a-date' }),
      version(),
    );
    expect(dto.publishedAt).toBeNull();
  });

  it('null → null', () => {
    const dto = toArticleDto(article({ publishedAt: null }), version());
    expect(dto.publishedAt).toBeNull();
  });

  it('полный DTO со статусом published: markdown/html версии не теряются', () => {
    const dto = toArticleDto(
      article({ status: 'published', publishedAt: '2026-11-23T08:30:00.000Z' }),
      version({ html: '<h1>Длинный текст</h1>', markdown: '## Длинный текст' }),
    );
    expect(dto.published).toBe(true);
    expect(dto.html).toBe('<h1>Длинный текст</h1>');
    expect(dto.markdown).toBe('## Длинный текст');
    expect(dto.publishedAt).toBe('2026-11-23T08:30:00.000Z');
  });
});

describe('mapArticleWithVersion', () => {
  it('строка списка с версией даёт статью и полную версию (html, markdown, метаданные)', () => {
    const { article: art, version: ver } = mapArticleWithVersion(listRow());

    expect(art.id).toBe('a1');
    expect(art.slug).toBe('post-slug');
    expect(ver).toMatchObject({
      metaTitle: 'Headline',
      metaDescription: 'desc',
      metaKeywords: 'kw',
      html: '<p>Текст</p>',
      markdown: '# Текст',
      readingTime: 7,
    });
  });

  it('строка списка без версии (v_id null) даёт version = null', () => {
    const { version } = mapArticleWithVersion(
      listRow({
        v_id: null,
        v_meta_title: null,
        v_meta_description: null,
        v_meta_keywords: null,
        v_outline: null,
        v_html: null,
        v_markdown: null,
        v_reading_time: null,
      }),
    );

    expect(version).toBeNull();
  });

  it('энд-ту-энд: DTO из строки списка несёт контент версии, а не nullы', () => {
    const { article, version } = mapArticleWithVersion(listRow());
    const dto = toArticleDto(article, version);

    expect(dto.html).toBe('<p>Текст</p>');
    expect(dto.markdown).toBe('# Текст');
    expect(dto.headline).toBe('Headline');
    expect(dto.metaDescription).toBe('desc');
    expect(dto.readingTime).toBe(7);
  });
});
