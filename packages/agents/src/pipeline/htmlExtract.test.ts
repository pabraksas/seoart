import { describe, expect, it } from 'vitest';

import { pagePath, pageSummary, parseHtmlPage, pathDepth } from './htmlExtract';

/**
 * Разбор страницы сайта клиента. Фикстура намеренно «грязная»: скрипты,
 * навигация, относительные и служебные ссылки, Open Graph вместо description.
 */
const PAGE = `<!doctype html>
<html>
  <head>
    <title>Mola — кофемолки для дома</title>
    <meta name="description" content="Жерновые кофемолки Mola: выбор, уход, гарантия два года." />
    <meta name="og:description" content="Запасное описание из Open Graph" />
    <script>var secret = "не должно попасть в текст";</script>
    <style>.hidden { display: none }</style>
  </head>
  <body>
    <nav><a href="/">Главная</a> Меню</nav>
    <h1>Кофемолки Mola</h1>
    <p>Жерновой помол сохраняет аромат зерна. Модельный ряд рассчитан на дом и на маленькую кофейню.</p>
    <p>Уход простой: раз в месяц чистить жерны сухой щёткой.</p>
    <h2>Как выбрать</h2>
    <h3>Материал жерновов</h3>
    <a href="/about">О нас</a>
    <a href="/catalog?sort=price#list">Каталог</a>
    <a href="https://mola.example/blog/uhod">Уход</a>
    <a href="https://mola.example/blog/uhod">Уход повторно</a>
    <a href="mailto:hi@mola.example">Почта</a>
    <a href="#top">Наверх</a>
    <a href="javascript:void(0)">Скрипт</a>
    <footer>Подвал со спамом</footer>
  </body>
</html>`;

describe('parseHtmlPage', () => {
  const page = parseHtmlPage(PAGE, 'https://mola.example/');

  it('берёт title и meta description', () => {
    expect(page.title).toBe('Mola — кофемолки для дома');
    expect(page.description).toBe('Жерновые кофемолки Mola: выбор, уход, гарантия два года.');
  });

  it('собирает заголовки h1–h3 в порядке документа', () => {
    expect(page.headings).toEqual([
      { level: 1, text: 'Кофемолки Mola' },
      { level: 2, text: 'Как выбрать' },
      { level: 3, text: 'Материал жерновов' },
    ]);
  });

  it('разворачивает относительные ссылки и отбрасывает служебные', () => {
    expect(page.links).toEqual([
      'https://mola.example/about',
      'https://mola.example/catalog?sort=price',
      'https://mola.example/blog/uhod',
    ]);
  });

  it('не пропускает содержимое script, style, nav и footer в текст', () => {
    expect(page.text).toContain('Жерновой помол сохраняет аромат зерна.');
    expect(page.text).not.toContain('secret');
    expect(page.text).not.toContain('Меню');
    expect(page.text).not.toContain('Подвал со спамом');
  });

  it('берёт og:description, когда обычного description нет', () => {
    const html = PAGE.replace(/<meta name="description"[^>]*>/, '');
    expect(parseHtmlPage(html, 'https://mola.example/').description).toBe(
      'Запасное описание из Open Graph',
    );
  });
});

describe('pageSummary и путь страницы', () => {
  it('обрезает краткое содержание по границе слова', () => {
    const summary = pageSummary({ text: 'раз два три четыре пять', headings: [] }, 12);
    expect(summary).toBe('раз два три');
  });

  it('складывает заголовки, если текста нет', () => {
    expect(pageSummary({ text: '', headings: [{ level: 2, text: 'Доставка' }] }, 100)).toBe('Доставка');
  });

  it('путь и глубина: query сохраняется, вложенность считается', () => {
    expect(pagePath('https://mola.example/blog/uhod?a=1')).toBe('/blog/uhod?a=1');
    expect(pagePath('https://mola.example')).toBe('/');
    expect(pathDepth('/')).toBe(0);
    expect(pathDepth('/about')).toBe(1);
    expect(pathDepth('/blog/uhod?a=1')).toBe(2);
  });
});
