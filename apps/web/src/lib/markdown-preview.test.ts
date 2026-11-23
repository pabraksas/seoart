import { describe, expect, it } from 'vitest';

import { escapeHtml, renderMarkdownPreview } from './markdown-preview';

describe('escapeHtml', () => {
  it('экранирует &, <, >, " и ', () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;',
    );
  });
});

describe('renderMarkdownPreview', () => {
  it('пустая строка → пустой HTML', () => {
    expect(renderMarkdownPreview('')).toBe('');
  });

  it('пробелы/переводы → пустой HTML', () => {
    expect(renderMarkdownPreview('   \n  \n')).toBe('');
  });

  it('абзац экранируется', () => {
    expect(renderMarkdownPreview('hello <b>world</b>')).toBe(
      '<p>hello &lt;b&gt;world&lt;/b&gt;</p>',
    );
  });

  it('заголовки h1..h6', () => {
    const out = renderMarkdownPreview('# a\n## b\n### c\n#### d\n##### e\n###### f');
    expect(out).toContain('<h1>a</h1>');
    expect(out).toContain('<h2>b</h2>');
    expect(out).toContain('<h6>f</h6>');
  });

  it('заголовок без пробела после # не распознаётся', () => {
    expect(renderMarkdownPreview('#nope')).toBe('<p>#nope</p>');
  });

  it('список - и *', () => {
    expect(renderMarkdownPreview('- a\n* b')).toBe('<ul><li>a</li><li>b</li></ul>');
  });

  it('смешение абзац → список → абзац', () => {
    const out = renderMarkdownPreview('para\n- item\nafter');
    expect(out).toBe('<p>para</p><ul><li>item</li></ul><p>after</p>');
  });

  it('жирный **text**', () => {
    expect(renderMarkdownPreview('a **b** c')).toBe('<p>a <strong>b</strong> c</p>');
  });

  it('жирный с экранированием внутри', () => {
    expect(renderMarkdownPreview('**<x> bold**')).toBe(
      '<p><strong>&lt;x&gt; bold</strong></p>',
    );
  });

  it('ссылка http и relative', () => {
    const out = renderMarkdownPreview('[a](https://x.io) [b](/path)');
    expect(out).toContain(
      '<a href="https://x.io" target="_blank" rel="noopener noreferrer">a</a>',
    );
    expect(out).toContain(
      '<a href="/path" target="_blank" rel="noopener noreferrer">b</a>',
    );
  });

  it('ссылка с javascript: url не получает <a>', () => {
    expect(renderMarkdownPreview('[a](javascript:alert(1))')).not.toContain('<a ');
  });

  it('ссылка с пробелом в url не распознаётся', () => {
    expect(renderMarkdownPreview('[a](ht tp://x)')).not.toContain('<a ');
  });

  it('script-тег остаётся текстом', () => {
    const out = renderMarkdownPreview('<script>alert(1)</script>');
    expect(out).not.toContain('<script>');
    expect(out).toContain('&lt;script&gt;');
  });

  it('img с onerror остаётся текстом', () => {
    const out = renderMarkdownPreview('<img src=x onerror=alert(1)>');
    expect(out).not.toContain('<img');
    expect(out).toContain('onerror=alert(1)');
  });

  it('разметка из markdown не проходит в результат', () => {
    const out = renderMarkdownPreview('**bold** <b>not bold</b>');
    expect(out).toContain('<strong>bold</strong>');
    expect(out).not.toContain('<b>');
  });
});
