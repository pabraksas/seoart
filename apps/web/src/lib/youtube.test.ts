import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  buildAngle,
  fetchTranscriptPresence,
  fetchVideoInfo,
  fetchVideoMetadata,
  parseYoutubeUrl,
  YoutubeFetchError,
} from './youtube';
import { getYoutubeCopy } from './youtube-copy';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parseYoutubeUrl', () => {
  it('watch?v=', () => {
    const v = parseYoutubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(v).toEqual({ ok: true, videoId: 'dQw4w9WgXcQ' });
  });

  it('watch с дополнительными параметрами', () => {
    const v = parseYoutubeUrl('https://youtube.com/watch?list=PL123&t=42&v=abcdefghijk');
    expect(v).toEqual({ ok: true, videoId: 'abcdefghijk' });
  });

  it('youtu.be/', () => {
    const v = parseYoutubeUrl('https://youtu.be/abcdefghijk?t=10');
    expect(v).toEqual({ ok: true, videoId: 'abcdefghijk' });
  });

  it('shorts/', () => {
    const v = parseYoutubeUrl('https://www.youtube.com/shorts/abcdefghijk');
    expect(v).toEqual({ ok: true, videoId: 'abcdefghijk' });
  });

  it('embed/', () => {
    const v = parseYoutubeUrl('https://www.youtube.com/embed/abcdefghijk?autoplay=1');
    expect(v).toEqual({ ok: true, videoId: 'abcdefghijk' });
  });

  it('http: отклоняем — только https', () => {
    expect(parseYoutubeUrl('http://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({ ok: false });
  });

  it('чужой домен отклоняем', () => {
    expect(parseYoutubeUrl('https://example.com/watch?v=dQw4w9WgXcQ')).toEqual({ ok: false });
  });

  it('id неверной длины отклоняем', () => {
    expect(parseYoutubeUrl('https://youtu.be/short')).toEqual({ ok: false });
    expect(parseYoutubeUrl('https://www.youtube.com/watch?v=')).toEqual({ ok: false });
  });

  it('пустое и мусор отклоняем', () => {
    expect(parseYoutubeUrl('')).toEqual({ ok: false });
    expect(parseYoutubeUrl(null)).toEqual({ ok: false });
    expect(parseYoutubeUrl('не url')).toEqual({ ok: false });
  });
});

describe('fetchVideoMetadata (oEmbed, fetch mocked)', () => {
  it('возвращает title и author_name', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        expect(input).toContain('/oembed?url=');
        expect(input).toContain('format=json');
        return new Response(JSON.stringify({ title: 'My video', author_name: 'Channel' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );
    const meta = await fetchVideoMetadata('dQw4w9WgXcQ');
    expect(meta).toEqual({ title: 'My video', author: 'Channel' });
  });

  it('нет author_name → author=null', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ title: 'Only title' }), { status: 200 }),
      ),
    );
    const meta = await fetchVideoMetadata('dQw4w9WgXcQ');
    expect(meta.author).toBeNull();
  });

  it('оEmbed 404 → YoutubeFetchError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('not found', { status: 404 })));
    await expect(fetchVideoMetadata('dQw4w9WgXcQ')).rejects.toBeInstanceOf(YoutubeFetchError);
  });

  it('пустой title → YoutubeFetchError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ title: '' }), { status: 200 })),
    );
    await expect(fetchVideoMetadata('dQw4w9WgXcQ')).rejects.toBeInstanceOf(YoutubeFetchError);
  });
});

describe('fetchTranscriptPresence (timedtext, fetch mocked)', () => {
  it('находит <text> в ru', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        calls.push(input as string);
        const xml = '<transcript><text start="0.0">Привет</text></transcript>';
        return new Response(xml, { status: 200 });
      }),
    );
    await expect(fetchTranscriptPresence('dQw4w9WgXcQ')).resolves.toBe(true);
    expect(calls[0]).toContain('lang=ru');
  });

  it('нет в ru → пробует en', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        calls.push(input as string);
        const lang = new URL(input as string).searchParams.get('lang');
        if (lang === 'ru') {
          return new Response('no transcript', { status: 404 });
        }
        return new Response('<transcript><text>hello</text></transcript>', { status: 200 });
      }),
    );
    await expect(fetchTranscriptPresence('dQw4w9WgXcQ')).resolves.toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain('lang=ru');
    expect(calls[1]).toContain('lang=en');
  });

  it('нет ни в ru ни в en → false (не ошибка)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 404 })));
    await expect(fetchTranscriptPresence('dQw4w9WgXcQ')).resolves.toBe(false);
  });

  it('XML без непустого <text> → false', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<transcript><text></text></transcript>', { status: 200 })),
    );
    await expect(fetchTranscriptPresence('dQw4w9WgXcQ')).resolves.toBe(false);
  });
});

describe('fetchVideoInfo (сборка)', () => {
  it('оEmbed ok, субтитров нет → hasTranscript=false, текст не выдумывается', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if ((input as string).includes('/oembed')) {
          return new Response(JSON.stringify({ title: 'T', author_name: 'A' }), { status: 200 });
        }
        return new Response('nope', { status: 404 });
      }),
    );
    const info = await fetchVideoInfo('dQw4w9WgXcQ');
    expect(info).toEqual({ title: 'T', author: 'A', hasTranscript: false });
  });

  it('оEmbed упал → YoutubeFetchError, субтитры не просим', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        calls.push(input as string);
        return new Response('err', { status: 500 });
      }),
    );
    await expect(fetchVideoInfo('dQw4w9WgXcQ')).rejects.toBeInstanceOf(YoutubeFetchError);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('/oembed');
  });
});

describe('buildAngle', () => {
  it('собирает URL, флаг субтитров, автора', () => {
    const angle = buildAngle({
      videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      hasTranscript: true,
      author: 'Channel',
    });
    expect(angle).toBe('YouTube: https://youtu.be/dQw4w9WgXcQ. Subtitles: yes. Author: Channel');
  });

  it('без автора — только две части', () => {
    const angle = buildAngle({
      videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      hasTranscript: false,
      author: null,
    });
    expect(angle).toBe('YouTube: https://youtu.be/dQw4w9WgXcQ. Subtitles: no');
  });

  it('режет по пробелу на 1000 символах', () => {
    const angle = buildAngle({
      videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      hasTranscript: true,
      author: 'x'.repeat(1500),
    });
    expect(angle.length).toBeLessThanOrEqual(1000);
  });
});

describe('getYoutubeCopy', () => {
  it('en и ru не пустые, коды ошибок совпадают', () => {
    const en = getYoutubeCopy('en');
    const ru = getYoutubeCopy('ru');
    expect(Object.keys(en.errors).sort()).toEqual(Object.keys(ru.errors).sort());
    expect(en.queueCta).toContain('Queue');
    expect(ru.heading).toContain('YouTube');
  });
});
