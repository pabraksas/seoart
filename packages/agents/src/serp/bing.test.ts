import { describe, expect, it } from 'vitest';

import {
  BING_SEARCH_ENDPOINT,
  BING_USER_AGENT,
  createBingSerpProvider,
  decodeBingRedirectParam,
  parseBingResults,
  resolveBingHref,
} from './bing';
import { type SerpFetch } from './types';

/**
 * Фикстура — разметка живого ответа `www.bing.com/search?q=seo blog guide`
 * (заголовок со ссылкой в `<h2><a class|href>`, сниппет в
 * `<p class="b_lineclamp2">`, ссылка завёрнута в `ck/a?…&u=a1<base64url>`).
 * Кодировку `u` проверяем на настоящих значениях: `/images/search?…` —
 * служебная вкладка Bing, она результатом считаться не должна.
 *
 * Дополнительно в фикстуре: legacy-блок без `b_lineclamp` (прямая ссылка без
 * редиректа, сниппет в `<div class="b_caption"><p>`), вложенные `<li>` с
 * доп. ссылками, приватный адрес, `javascript:` и дубль первой ссылки.
 */
const U_AHREFS = 'aHR0cHM6Ly9haHJlZnMuY29tL2Jsb2cvc2VvLWd1aWRlLw';
const U_TRAFFIC = 'aHR0cHM6Ly90cmFmZmljLXJpZGVyLmlvLw';
const U_CHECKLIST = 'aHR0cHM6Ly9haHJlZnMuY29tL2Jsb2cvc2VvLWd1aWRlL2NoZWNrbGlzdA';
const U_IMAGES = 'L2ltYWdlcy9zZWFyY2g_cT1zZW8rYmxvZytndWlkZSZGT1JNPUhEUlNDMg';

const CK = (encoded: string): string =>
  `https://www.bing.com/ck/a?!&amp;&amp;p=85ab081a&amp;ptn=3&amp;ver=2&amp;hsh=4&amp;u=a1${encoded}&amp;ntb=1`;

const BING_FIXTURE = `<!DOCTYPE html><html lang="en"><head><title>seo blog guide - Bing</title></head><body>
<div id="b_content"><ol id="b_results" class="">
<li class="b_algo" data-id iid=SERP.5336><link rel="stylesheet" href="https://r.bing.com/rp/dxJh.css" type="text/css"/><div class="b_tpcn"><a class="tilk" aria-label="ahrefs.com" RedirectUrl="" tabindex="-1" target="_blank" href="${CK(U_AHREFS)}" h="ID=SERP,5132.1"><div class="tptxt"><div class="tptt">ahrefs.com</div><div class="tpmeta"><div class="b_attribution" tabindex="-1"><cite>https://ahrefs.com › blog</cite></div></div></div></a></div><h2><a target="_blank" href="${CK(U_AHREFS)}" h="ID=SERP,5132.2"><strong>SEO</strong> Blog Guide &amp; Tips | Ahrefs</a></h2><div class="b_caption"><p class="b_lineclamp2" data-rslinkclamp-iid="">How to write &amp; rank a post: a step-by-step &laquo;guide&raquo; with <b>examples</b> for 2026.<a class="b_algoReadMore" target="_blank" href="${CK(U_AHREFS)}">Читать далее</a></p></div><div class="b_mcl" data-id iid="SERP.5336.1"><ul class="b_vList"><li><a class="sc_a" href="${CK(U_CHECKLIST)}">Checklist</a></li><li><a class="sc_a" href="${CK(U_IMAGES)}">Images</a></li></ul></div></li>
<li class="b_algo" data-id iid=SERP.5337><div class="b_tpcn"><a class="tilk" aria-label="traffic-rider.io" href="${CK(U_TRAFFIC)}" h="ID=SERP,5147.1"><div class="tptxt"><div class="tptt">traffic-rider.io</div></div></a></div><h2><a target="_blank" href="${CK(U_TRAFFIC)}" h="ID=SERP,5147.2"><strong>Traffic Rider</strong></a></h2><div class="b_caption"><p class="b_lineclamp3" data-rslinkclamp-iid="">Traffic Rider is a motorcycle racing game in which players join a high-speed journey.</p></div></li>
<li class="b_algo" data-id iid=SERP.5338><h2><a href="https://backlinko.com/seo-guide" h="ID=SERP,5160.2">SEO: The Complete Guide (2026)</a></h2><div class="b_caption"><div class="b-lines"><p>Everything about rankings, links and content — with screenshots.</p></div></div></li>
<li class="b_algo" data-id iid=SERP.5339><h2><a href="${CK(U_IMAGES)}">Images</a></h2><div class="b_caption"><p>Служебная вкладка Bing, источником не считается</p></div></li>
<li class="b_algo" data-id iid=SERP.5340><h2><a href="http://127.0.0.1/admin">Панель управления</a></h2><div class="b_caption"><p>Приватный адрес из выдачи</p></div></li>
<li class="b_algo" data-id iid=SERP.5341><h2><a href="javascript:void(0)">Скрипт</a></h2></li>
<li class="b_algo" data-id iid=SERP.5342><h2><a href="https://ahrefs.com/blog/seo-guide/#anchor">Дубль первой ссылки с якорем</a></h2><div class="b_caption"><p>Тот же адрес ещё раз</p></div></li>
</ol></div><nav><a href="/search?q=seo+blog+guide&amp;first=11">Next</a></nav></body></html>`;

/** Страница «результатов нет»: блоков `b_algo` на ней нет вовсе. */
const BING_NO_RESULTS_FIXTURE = `<!DOCTYPE html><html><body><ol id="b_results" class="">
<li class="b_no"><h1>There are no results for <strong>asdfghjklqwertyuiop</strong></h1><ul><li><span>Check your spelling</span></li></ul></li>
</ol></body></html>`;

describe('decodeBingRedirectParam', () => {
  it('разворачивает base64url из параметра u без заполнения', () => {
    expect(decodeBingRedirectParam('a1aHR0cHM6Ly9haHJlZnMuY29tL2Jsb2cvc2VvLWd1aWRlLw')).toBe(
      'https://ahrefs.com/blog/seo-guide/',
    );
  });

  it('отсекает мусор: слишком короткое, бинарное, не-адрес', () => {
    expect(decodeBingRedirectParam('a1YWJj')).toBeUndefined();
    expect(decodeBingRedirectParam('a1//v//w==')).toBeUndefined();
    expect(decodeBingRedirectParam('a100000000')).toBeUndefined();
    expect(decodeBingRedirectParam('')).toBeUndefined();
  });

  it('относительный адрес вкладок Bing декодируется, но до источника не доживает', () => {
    expect(decodeBingRedirectParam(`a1${U_IMAGES}`)).toBe('/images/search?q=seo+blog+guide&FORM=HDRSC2');
    expect(resolveBingHref(CK(U_IMAGES))).toBeUndefined();
  });
});

describe('resolveBingHref', () => {
  it('разворачивает редирект ck/a, декодируя &amp;&amp; из HTML', () => {
    expect(resolveBingHref(CK(U_TRAFFIC))).toBe('https://traffic-rider.io/');
  });

  it('снимает якорь и принимает прямые ссылки', () => {
    expect(resolveBingHref('https://backlinko.com/seo-guide?x=1#s2')).toBe(
      'https://backlinko.com/seo-guide?x=1',
    );
  });

  it('отбрасывает вкладки Bing, относительные адреса, схемы и глубокие цепочки', () => {
    expect(resolveBingHref(CK(U_IMAGES))).toBeUndefined();
    expect(resolveBingHref('https://www.bing.com/search?q=test')).toBeUndefined();
    expect(resolveBingHref('/search?first=11')).toBeUndefined();
    expect(resolveBingHref('javascript:void(0)')).toBeUndefined();
    expect(resolveBingHref('')).toBeUndefined();
    expect(resolveBingHref(undefined)).toBeUndefined();
    expect(resolveBingHref(CK(U_AHREFS), 3)).toBeUndefined();
  });
});

describe('parseBingResults: фикстура живого ответа', () => {
  const results = parseBingResults(BING_FIXTURE);

  it('берёт три настоящих результата, отсекши вкладки, приватные адреса и мусор', () => {
    expect(results.map((item) => item.url)).toEqual([
      'https://ahrefs.com/blog/seo-guide/',
      'https://traffic-rider.io/',
      'https://backlinko.com/seo-guide',
    ]);
  });

  it('берёт заголовок из h2, а не домен из ссылки-иконки, и декодирует сущности', () => {
    expect(results[0]?.title).toBe('SEO Blog Guide & Tips | Ahrefs');
    expect(results[2]?.title).toBe('SEO: The Complete Guide (2026)');
  });

  it('сниппет берёт из b_lineclamp и из b_caption, без ссылки «читать далее»', () => {
    expect(results[0]?.snippet).toBe(
      'How to write & rank a post: a step-by-step «guide» with examples for 2026.',
    );
    expect(results[1]?.snippet).toContain('motorcycle racing game');
    expect(results[2]?.snippet).toContain('rankings, links and content');
  });

  it('дубль той же ссылки (с якорем) не попадает в выдачу', () => {
    expect(results.filter((item) => item.url === 'https://ahrefs.com/blog/seo-guide/')).toHaveLength(1);
  });

  it('ограничивает число результатов и терпит пустую выдачу', () => {
    expect(parseBingResults(BING_FIXTURE, 1)).toHaveLength(1);
    expect(parseBingResults(BING_FIXTURE, 0)).toHaveLength(1);
    expect(parseBingResults(BING_NO_RESULTS_FIXTURE)).toEqual([]);
    expect(parseBingResults('<html><body>капча</body></html>')).toEqual([]);
  });

  it('не тащит в результат ссылки из хвоста страницы после блока результата', () => {
    const page = `<ol id="b_results"><li class="b_algo" data-id iid=SERP.1><h2><a href="https://first.example/guide">Первый</a></h2><div class="b_caption"><p>Текст результата</p></div></li>${'<div>мусор</div>'.repeat(20_000)}<h2><a href="https://after.example/deal">После списка</a></h2></ol>`;

    expect(parseBingResults(page).map((item) => item.url)).toEqual([
      'https://first.example/guide',
    ]);
  });
});

describe('createBingSerpProvider', () => {
  function stub(body: string) {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const fetchImpl: SerpFetch = async (url, init) => {
      calls.push({ url, headers: init.headers });
      return { ok: true, status: 200, text: async () => body };
    };
    return { fetchImpl, calls };
  }

  it('идёт на www.bing.com с запросом и count, отдаёт разобранные строки', async () => {
    const { fetchImpl, calls } = stub(BING_FIXTURE);
    const provider = createBingSerpProvider({ fetchImpl });

    const results = await provider.search('  seo blog guide  ', 5);

    expect(provider.name).toBe('bing');
    expect(calls[0]?.url).toContain(`${BING_SEARCH_ENDPOINT}?q=seo+blog+guide`);
    expect(calls[0]?.url).toContain('count=5');
    expect(calls[0]?.headers['user-agent']).toBe(BING_USER_AGENT);
    expect(calls[0]?.headers['user-agent']).toContain('Mozilla/5.0');
    expect(results).toHaveLength(3);
  });

  it('добавляет рынок и язык, ограничивает count сверху', async () => {
    const { fetchImpl, calls } = stub(BING_FIXTURE);

    await createBingSerpProvider({ market: 'ru-RU', fetchImpl }).search('запрос', 500);

    expect(calls[0]?.url).toContain('setmkt=ru-RU');
    expect(calls[0]?.url).toContain('setlang=ru');
    expect(calls[0]?.url).toContain('count=30');
  });

  it('обрезает слишком большой ответ перед разбором', async () => {
    const huge = `${BING_FIXTURE}${'<div>мусор</div>'.repeat(2000)}`;
    const { fetchImpl } = stub(huge);

    const results = await createBingSerpProvider({ maxHtmlChars: 500, fetchImpl }).search('q', 5);

    expect(results).toEqual([]);
  });

  it('пустой запрос — ошибка валидации, сеть не трогается', async () => {
    const { fetchImpl, calls } = stub(BING_FIXTURE);

    await expect(createBingSerpProvider({ fetchImpl }).search('   ', 5)).rejects.toMatchObject({
      code: 'validation_error',
    });
    expect(calls).toHaveLength(0);
  });

  it('капча-ответ Bing (403) превращается в forbidden, 429 — в rate_limited', async () => {
    const forbidden = createBingSerpProvider({
      fetchImpl: async () => ({ ok: false, status: 403, text: async () => 'Blocked' }),
    });
    await expect(forbidden.search('запрос', 5)).rejects.toMatchObject({
      code: 'forbidden',
      httpStatus: 403,
    });

    const limited = createBingSerpProvider({
      fetchImpl: async () => ({ ok: false, status: 429, text: async () => 'Too Many Requests' }),
    });
    await expect(limited.search('запрос', 5)).rejects.toMatchObject({ code: 'rate_limited' });
  });
});
