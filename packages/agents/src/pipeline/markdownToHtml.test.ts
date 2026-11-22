import { describe, expect, it } from 'vitest';

import { escapeHtml, markdownToHtml, safeHref } from './markdownToHtml';

/**
 * Рендер markdown в HTML для `article_versions.html`. Главный критерий —
 * безопасность: сырой HTML и опасные схемы ссылок не должны пройти, а весь
 * остальной текст обязан быть экранирован.
 */

describe('escapeHtml и safeHref', () => {
  it('экранирует все символы, которые могут начать тег или атрибут', () => {
    expect(escapeHtml(`<script>alert("a" & 'b')</script>`)).toBe(
      '&lt;script&gt;alert(&quot;a&quot; &amp; &#39;b&#39;)&lt;/script&gt;',
    );
  });

  it('разрешает http(s), mailto и относительные адреса', () => {
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a');
    expect(safeHref('/blog/post')).toBe('/blog/post');
    expect(safeHref('#razdel')).toBe('#razdel');
    expect(safeHref('mailto:hi@example.com')).toBe('mailto:hi@example.com');
  });

  it('запрещает javascript, data и vbscript', () => {
    expect(safeHref('javascript:alert(1)')).toBeUndefined();
    expect(safeHref('JaVaScRiPt:alert(1)')).toBeUndefined();
    expect(safeHref('data:text/html,<script>alert(1)</script>')).toBeUndefined();
    expect(safeHref('vbscript:msgbox(1)')).toBeUndefined();
    expect(safeHref('')).toBeUndefined();
  });
});

describe('markdownToHtml', () => {
  it('экранирует чужой HTML вместо того, чтобы его исполнять', () => {
    const html = markdownToHtml('В тексте <script>alert(1)</script> и <img src=x onerror=alert(1)>.');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('не превращает javascript:-ссылку в ссылку', () => {
    const html = markdownToHtml('[нажми](javascript:alert(1))');
    expect(html).not.toContain('<a href="javascript');
    expect(html).toContain('javascript:alert(1)');
  });

  it('делает заголовки с id и абзацы', () => {
    const html = markdownToHtml('# Кофемолки Mola\n\nПервый абзац.\n\n## Как выбрать');
    expect(html).toContain('<h1 id="kofemolki-mola">Кофемолки Mola</h1>');
    expect(html).toContain('<p>Первый абзац.</p>');
    expect(html).toContain('<h2 id="kak-vybrat">Как выбрать</h2>');
  });

  it('рендерит маркированный и нумерованный списки, вложенность по отступу', () => {
    expect(markdownToHtml('- зерно\n- вода')).toBe('<ul><li>зерно</li><li>вода</li></ul>');
    expect(markdownToHtml('1. первое\n2. второе')).toBe('<ol><li>первое</li><li>второе</li></ol>');
    expect(markdownToHtml('- внешнее\n  - внутреннее')).toBe(
      '<ul><li>внешнее<ul><li>внутреннее</li></ul></li></ul>',
    );
  });

  it('рендерит таблицу с шапкой', () => {
    const html = markdownToHtml('| Модель | Цена |\n| --- | --- |\n| Mola 5 | 100 ₽ |');
    expect(html).toBe(
      '<table><thead><tr><th>Модель</th><th>Цена</th></tr></thead>' +
        '<tbody><tr><td>Mola 5</td><td>100 ₽</td></tr></tbody></table>',
    );
  });

  it('ссылки: относительные без rel, внешние с rel, код не линкуется', () => {
    expect(markdownToHtml('[главная](/)')).toBe('<p><a href="/">главная</a></p>');
    expect(markdownToHtml('[статья](https://other.example/a)')).toBe(
      '<p><a href="https://other.example/a" rel="nofollow noopener">статья</a></p>',
    );
    expect(markdownToHtml('Код `[текст](https://evil.example)` не ссылка')).toBe(
      '<p>Код <code>[текст](https://evil.example)</code> не ссылка</p>',
    );
  });

  it('выделения, цитата, разделитель и блок кода', () => {
    expect(markdownToHtml('**важно** и *обычно*')).toBe('<p><strong>важно</strong> и <em>обычно</em></p>');
    expect(markdownToHtml('> мысль автора')).toBe('<blockquote><p>мысль автора</p></blockquote>');
    expect(markdownToHtml('---')).toBe('<hr>');
    expect(markdownToHtml('```\n<b>x</b>\n```')).toBe('<pre><code>&lt;b&gt;x&lt;/b&gt;</code></pre>');
  });

  it('картинка получает alt и безопасный src', () => {
    expect(markdownToHtml('![обложка](/covers/a.png)')).toBe(
      '<p><img src="/covers/a.png" alt="обложка" loading="lazy"></p>',
    );
  });

  it('пустой markdown даёт пустой результат, а не битый HTML', () => {
    expect(markdownToHtml('   \n\n  ')).toBe('');
  });
});
