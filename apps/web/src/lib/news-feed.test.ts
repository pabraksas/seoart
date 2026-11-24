import { describe, expect, it } from 'vitest';

import {
  NEWS_STORY_LIMIT,
  type FetchLike,
  decodeXmlEntities,
  extractTag,
  fetchNewsStories,
  isHttpUrl,
  parseRssFeed,
  parseRssItem,
  sanitizeQuery,
} from './news-feed';

function rss(items: string[]): string {
  return `<?xml version="1.0"?><rss><channel>${items.join('')}</channel></rss>`;
}

function item(title: string, url: string, pubDate?: string): string {
  const date = pubDate === undefined ? '' : `<pubDate>${pubDate}</pubDate>`;
  return `<item><title>${title}</title><link>${url}</link>${date}</item>`;
}

describe('decodeXmlEntities', () => {
  it('раскрывает основные сущности', () => {
    expect(decodeXmlEntities('A &amp; B &lt;tag&gt; &quot;q&quot; &apos;a&apos;')).toBe(
      'A & B <tag> "q" \'a\'',
    );
  });
});

describe('extractTag', () => {
  it('извлекает текст узла', () => {
    expect(extractTag('<title>Hello</title>', 'title')).toBe('Hello');
  });
  it('возвращает null, если узла нет', () => {
    expect(extractTag('<title>Hello</title>', 'description')).toBeNull();
  });
  it('не ломается на вложенных тегах внутри тела', () => {
    const xml = '<description><![CDATA[<b>bold</b>]]></description>';
    expect(extractTag(xml, 'description')).toBe('<![CDATA[<b>bold</b>]]>');
  });
});

describe('isHttpUrl', () => {
  it('принимает http и https', () => {
    expect(isHttpUrl('http://a.example')).toBe(true);
    expect(isHttpUrl('https://a.example/x?y=1')).toBe(true);
  });
  it('отклоняет file:, javascript: и мусор', () => {
    expect(isHttpUrl('file:///etc/passwd')).toBe(false);
    expect(isHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isHttpUrl('notaurl')).toBe(false);
  });
});

describe('sanitizeQuery', () => {
  it('сжимает пробелы и обривает края', () => {
    expect(sanitizeQuery('  ai   agents  ')).toBe('ai agents');
  });
  it('возвращает null для пустого и сверхдлинного', () => {
    expect(sanitizeQuery('   ')).toBeNull();
    expect(sanitizeQuery(undefined)).toBeNull();
    expect(sanitizeQuery('x'.repeat(501))).toBeNull();
  });
});

describe('parseRssItem', () => {
  it('парсит обычный item (title + link + pubDate)', () => {
    const story = parseRssItem(item('Breaking <b>news</b>', 'https://a.example/1', 'Mon, 24 Nov 2026 10:00:00 GMT'));
    expect(story).toMatchObject({ title: 'Breaking <b>news</b>', url: 'https://a.example/1' });
    expect(story?.publishedAt).toBe('2026-11-24T10:00:00.000Z');
  });
  it('без pubDate — publishedAt: null', () => {
    expect(parseRssItem(item('T', 'https://a.example'))?.publishedAt).toBeNull();
  });
  it('отклоняет item без title', () => {
    expect(parseRssItem('<item><link>https://a.example</link></item>')).toBeNull();
  });
  it('отклоняет item без http(s)-ссылки', () => {
    expect(parseRssItem(item('T', 'javascript:void(0)'))).toBeNull();
    expect(parseRssItem('<item><title>T</title></item>')).toBeNull();
  });
  it('берёт ссылку из href-атрибута <link href="…">', () => {
    const xml = '<item><title>T</title><link href="https://href.example"/>pubDate></item>';
    expect(parseRssItem(xml)?.url).toBe('https://href.example');
  });
  it('берёт ссылку из <guid>, если <link> пуст', () => {
    const xml = '<item><title>T</title><link></link><guid>https://guid.example</guid></item>';
    expect(parseRssItem(xml)?.url).toBe('https://guid.example');
  });
});

describe('parseRssFeed', () => {
  it('возвращает все item-ы до лимита', () => {
    const xml = rss([
      item('a', 'https://a.example/1', 'Mon, 24 Nov 2026 10:00:00 GMT'),
      item('b', 'https://a.example/2'),
      item('c', 'https://a.example/3'),
    ]);
    expect(parseRssFeed(xml)).toHaveLength(3);
    expect(parseRssFeed(xml)[0]).toMatchObject({ title: 'a', url: 'https://a.example/1' });
  });
  it('отсекает сверх лимита', () => {
    const many = Array.from({ length: NEWS_STORY_LIMIT + 3 }, (_, i) =>
      item(`t${i}`, `https://a.example/${i}`),
    );
    expect(parseRssFeed(rss(many))).toHaveLength(NEWS_STORY_LIMIT);
  });
  it('пропускает мусорные item-ы', () => {
    const xml = rss([
      '<item><title></title><link>https://a.example/1</link></item>',
      item('ok', 'https://a.example/2'),
      '<item><title>no link</title></item>',
    ]);
    expect(parseRssFeed(xml)).toEqual([
      expect.objectContaining({ title: 'ok', url: 'https://a.example/2' }),
    ]);
  });
  it('пустая лента — пустой массив', () => {
    expect(parseRssFeed('<rss><channel/></rss>')).toEqual([]);
  });
});

describe('fetchNewsStories (фиктивный fetch)', () => {
  function fakeFetch(body: string | { status: number }): FetchLike {
    const impl = (async (): Promise<Response> => {
      if (typeof body === 'object') {
        return new Response(null, { status: body.status });
      }
      return new Response(body, { status: 200 });
    }) as FetchLike;
    return impl;
  }

  it('декодирует RSS из ответа', async () => {
    const xml = rss([item('one', 'https://a.example/1')]);
    const stories = await fetchNewsStories('test', fakeFetch(xml));
    expect(stories).toHaveLength(1);
  });
  it('бросает NewsFeedError на не-2xx', async () => {
    await expect(fetchNewsStories('test', fakeFetch({ status: 503 }))).rejects.toThrow();
  });
  it('бросает NewsFeedError на сетевом ошибке', async () => {
    const boom: FetchLike = (async (): Promise<Response> => {
      throw new TypeError('network down');
    }) as FetchLike;
    await expect(fetchNewsStories('test', boom)).rejects.toThrow();
  });
  it('бросает NewsFeedError на теле больше 1 МБ', async () => {
    const big = new Response('x'.repeat(1_000_001), { status: 200 });
    const fetchBig = (async (): Promise<Response> => big) as FetchLike;
    await expect(fetchNewsStories('test', fetchBig)).rejects.toThrow();
  });
  it('передаёт query в URL с encodeURIComponent', async () => {
    let seenUrl = '';
    const spyFetch = (async (url: string): Promise<Response> => {
      seenUrl = url;
      return new Response(rss([item('t', 'https://a.example/1')]), { status: 200 });
    }) as FetchLike;
    await fetchNewsStories('ai agents & robots', spyFetch);
    expect(seenUrl).toContain('q=ai%20agents%20%26%20robots');
  });
});
