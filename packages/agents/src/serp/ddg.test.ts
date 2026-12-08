import { describe, expect, it } from 'vitest';

import { createDdgSerpProvider, parseDdgResults, resolveDdgHref } from './ddg';
import type { SerpFetch } from './types';

/**
 * Фикстура `lite.duckduckgo.com/lite`: настоящая разметка этого эндпоинта —
 * таблица, где ссылка и сниппет идут двумя соседними `<tr>`. Относительная
 * ссылка «Next» и ссылки без класса результатом не считаются.
 */
const LITE_FIXTURE = `<!DOCTYPE html>
<html><head><link rel="stylesheet" href="/lite/style/lite.css" /></head>
<body>
<form action="/lite/" method="POST"><input type="hidden" name="q" value="кофемолка для дома" /></form>
<table class="results">
<tr><td class='result-link'><a rel="nofollow" href="https://example.com/kofemolka">Как выбрать <b>кофемолку</b></a></td></tr>
<tr><td class='result-snippet'>Разбираем жерновые &amp; лезвийные ножи</td></tr>
<tr><td class='result-link'><a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fsecond.example%2Freview%3Futm%3D1&amp;rut=abc">Обзор моделей 2026</a></td></tr>
<tr><td class='result-snippet'>Тест десяти моделей — <span>таблица</span> цен</td></tr>
<tr><td class='result-link'><a rel="nofollow" href="https://example.com/kofemolka">Как выбрать кофемолку (дубль)</a></td></tr>
<tr><td class='result-snippet'>Этот сниппет лишний: ссылка уже встречалась</td></tr>
<tr><td class='result-link'><a rel="nofollow" href="https://third.example/guide">&#1057;&#1089;&#1099;&#1083;&#1082;&#1072;</a></td></tr>
<tr><td class='result-snippet'></td></tr>
</table>
<nav><a href="/lite/?q=%D0%BA%D0%BE%D1%84%D0%B5%D0%BC%D0%BE%D0%BB%D0%BA%D0%B0&o=10">Next</a></nav>
</body></html>`;

/** Фикстура `html.duckduckgo.com/html`: классы `result__a` / `result__snippet`. */
const HTML_FIXTURE = `<div class="result results_links"><div class="result__body">
<h2 class="result__title"><a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fthird.example%2Fguide&rut=deadbeef">Третье&nbsp;руководство</a></h2>
<a class="result__snippet" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fthird.example%2Fguide">Текст &laquo;сниппета&raquo; со <b>ссылкой</b></a>
</div></div>`;

describe('resolveDdgHref', () => {
  it('разворачивает редирект uddg в адрес источника', () => {
    expect(resolveDdgHref('//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1&rut=x')).toBe(
      'https://example.com/a?b=1',
    );
  });

  it('снимает якорь и добавляет слэш к пустому пути', () => {
    expect(resolveDdgHref('https://example.com/page#section')).toBe('https://example.com/page');
    expect(resolveDdgHref('https://example.com')).toBe('https://example.com/');
  });

  it('отбрасывает относительные, служебные и слишком глубокие редиректы', () => {
    expect(resolveDdgHref('/lite/?q=test')).toBeUndefined();
    expect(resolveDdgHref('javascript:alert(1)')).toBeUndefined();
    expect(resolveDdgHref('')).toBeUndefined();
    expect(resolveDdgHref(undefined)).toBeUndefined();
    expect(resolveDdgHref('https://duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com', 4)).toBeUndefined();
  });
});

describe('parseDdgResults: фикстура lite', () => {
  const results = parseDdgResults(LITE_FIXTURE);

  it('берёт только ссылки результатов и убирает дубли', () => {
    expect(results.map((item) => item.url)).toEqual([
      'https://example.com/kofemolka',
      'https://second.example/review?utm=1',
      'https://third.example/guide',
    ]);
  });

  it('чистит заголовок от подсветки и декодирует сущности в сниппете', () => {
    expect(results[0]?.title).toBe('Как выбрать кофемолку');
    expect(results[0]?.snippet).toBe('Разбираем жерновые & лезвийные ножи');
    expect(results[1]?.snippet).toBe('Тест десяти моделей — таблица цен');
  });

  it('пустой сниппет остаётся пустой строкой, а не undefined', () => {
    expect(results[2]).toEqual({
      url: 'https://third.example/guide',
      title: 'Ссылка',
      snippet: '',
    });
  });

  it('ограничивает число результатов сверху', () => {
    expect(parseDdgResults(LITE_FIXTURE, 1)).toHaveLength(1);
    expect(parseDdgResults(LITE_FIXTURE, 0)).toHaveLength(1);
    expect(parseDdgResults('<html><body>пусто</body></html>')).toEqual([]);
  });
});

describe('parseDdgResults: фикстура html', () => {
  it('понимает классы result__a и result__snippet', () => {
    const results = parseDdgResults(HTML_FIXTURE);

    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      url: 'https://third.example/guide',
      title: 'Третье руководство',
      snippet: 'Текст «сниппета» со ссылкой',
    });
  });
});

describe('createDdgSerpProvider', () => {
  function stub(body: string) {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const fetchImpl: SerpFetch = async (url, init) => {
      calls.push({ url, headers: init.headers });
      return { ok: true, status: 200, text: async () => body };
    };
    return { fetchImpl, calls };
  }

  it('идёт на lite-эндпоинт с запросом и регионом, отдаёт разобранные строки', async () => {
    const { fetchImpl, calls } = stub(LITE_FIXTURE);
    const provider = createDdgSerpProvider({ region: 'ru-ru', fetchImpl });

    const results = await provider.search('  кофемолка для дома  ', 2);

    expect(provider.name).toBe('duckduckgo');
    expect(calls[0]?.url).toContain('https://lite.duckduckgo.com/lite/?q=');
    expect(calls[0]?.url).toContain('kl=ru-ru');
    expect(calls[0]?.url).not.toContain('kl=us');
    expect(calls[0]?.headers['user-agent']).toContain('SEOArtBot');
    expect(results).toHaveLength(2);
  });

  it('пустой запрос — ошибка валидации, сеть не трогается', async () => {
    const { fetchImpl, calls } = stub(LITE_FIXTURE);

    await expect(createDdgSerpProvider({ fetchImpl }).search('   ', 5)).rejects.toMatchObject({
      code: 'validation_error',
    });
    expect(calls).toHaveLength(0);
  });

  it('ответ 429 превращается в rate_limited', async () => {
    const provider = createDdgSerpProvider({
      fetchImpl: async () => ({ ok: false, status: 429, text: async () => 'Too Many Requests' }),
    });

    await expect(provider.search('запрос', 5)).rejects.toMatchObject({
      code: 'rate_limited',
      httpStatus: 429,
    });
  });
});
