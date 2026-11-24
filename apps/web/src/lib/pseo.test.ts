import { describe, expect, it } from 'vitest';

import {
  escapeHtml,
  parseRows,
  parseTemplate,
  pageTitle,
  renderPage,
  slugFromRow,
  validateTemplateBody,
  type PseoRow,
} from './pseo';

const TEMPLATE = '# Best {{category}} in {{city}}\n\nLook for {{category}} near {{city}}.';

describe('parseTemplate', () => {
  it('возвращает плейсхолдеры по порядку появления', () => {
    expect(parseTemplate(TEMPLATE)).toEqual(['category', 'city']);
  });

  it('не дублирует повторное упоминание', () => {
    expect(parseTemplate('{{a}} and {{b}} and {{a}} again')).toEqual(['a', 'b']);
  });

  it('допускает пробелы внутри плейсхолдера', () => {
    expect(parseTemplate('{{ city }}')).toEqual(['city']);
  });

  it('пустой шаблон — пустой список', () => {
    expect(parseTemplate('no placeholders')).toEqual([]);
  });
});

describe('parseRows', () => {
  it('CSV: строки данных в массив объектов', () => {
    const rows = parseRows('city,category\nMoscow,cafes\nBerlin,bakeries');
    expect(rows).toEqual([
      { city: 'Moscow', category: 'cafes' },
      { city: 'Berlin', category: 'bakeries' },
    ]);
  });

  it('CSV с кавычками: запятая внутри значения — литерал', () => {
    const rows = parseRows('city,note\n"Prague, Czech",old town');
    expect(rows).toEqual([{ city: 'Prague, Czech', note: 'old town' }]);
  });

  it('CSV с табуляцией', () => {
    const rows = parseRows('a\tb\n1\t2');
    expect(rows).toEqual([{ a: '1', b: '2' }]);
  });

  it('ключ=значение: одна строка данных из пар', () => {
    const rows = parseRows('city=Moscow\ncategory=cafes');
    expect(rows).toEqual([{ city: 'Moscow', category: 'cafes' }]);
  });

  it('CSV без данных — null', () => {
    expect(parseRows('city,category')).toBeNull();
  });

  it('пустой ввод — null', () => {
    expect(parseRows('   \n ')).toBeNull();
  });

  it('разное число колонок — null', () => {
    expect(parseRows('a,b\n1')).toBeNull();
  });

  it('ключ=значение без пары — null', () => {
    expect(parseRows('city=Moscow\nno separator here')).toBeNull();
  });
});

describe('renderPage', () => {
  const row: PseoRow = { city: 'Moscow', category: 'cafes' };

  it('подставляет значения в шаблон', () => {
    expect(renderPage('Best {{category}} in {{city}}', row)).toBe('Best cafes in Moscow');
  });

  it('экранирует HTML в значениях', () => {
    expect(renderPage('{{x}}', { x: '<script>alert(1)</script>' })).toBe(
      '&lt;script&gt;alert(1)&lt;/script&gt;',
    );
  });

  it('плейсхолдер без значения — пустая строка', () => {
    expect(renderPage('{{a}}-{{b}}', { a: 'x' })).toBe('x-');
  });

  it('шаблон без плейсхолдеров — без изменений', () => {
    expect(renderPage('plain text', { a: 'x' })).toBe('plain text');
  });
});

describe('escapeHtml', () => {
  it('экранирует и кавычки', () => {
    expect(escapeHtml('a"b\'c<d>e&f')).toBe('a&quot;b&#39;c&lt;d&gt;e&amp;f');
  });
});

describe('pageTitle и slugFromRow', () => {
  const row: PseoRow = { city: 'Moscow', category: 'Cafes' };

  it('заголовок — значение первого плейсхолдера (как в строке)', () => {
    expect(pageTitle(TEMPLATE, row)).toBe('Cafes');
  });

  it('slug — значение первого плейсхолдера, строчные, дефисы', () => {
    expect(slugFromRow(TEMPLATE, row)).toBe('cafes');
  });

  it('slug из значения с пробелами и пунктуацией', () => {
    expect(slugFromRow('best {{topic}}!', { topic: 'Best, Cool Topic!' })).toBe('best-cool-topic');
  });

  it('без плейсхолдеров — пустые строки', () => {
    expect(pageTitle('plain', row)).toBe('');
    expect(slugFromRow('plain', row)).toBe('');
  });
});

describe('validateTemplateBody', () => {
  const valid = {
    name: 'Cities',
    template: 'Best {{city}}',
    rows: [{ city: 'Moscow' }],
  };

  it('корректное тело проходит', () => {
    expect(validateTemplateBody(valid)).toEqual({ ok: true });
  });

  it('пустой name — ошибка', () => {
    expect(validateTemplateBody({ ...valid, name: '  ' })).toEqual({ ok: false, code: 'name' });
  });

  it('пустой template — ошибка', () => {
    expect(validateTemplateBody({ ...valid, template: '' })).toEqual({ ok: false, code: 'template' });
  });

  it('rows не массив — ошибка', () => {
    expect(validateTemplateBody({ ...valid, rows: 'nope' })).toEqual({ ok: false, code: 'rows' });
  });

  it('rows с нестроковым значением — ошибка', () => {
    expect(validateTemplateBody({ ...valid, rows: [{ city: 42 }] })).toEqual({ ok: false, code: 'rows' });
  });

  it('rows больше 500 — ошибка', () => {
    const rows = Array.from({ length: 501 }, (_, i) => ({ city: `c${i}` }));
    expect(validateTemplateBody({ ...valid, rows })).toEqual({ ok: false, code: 'rows' });
  });
});
