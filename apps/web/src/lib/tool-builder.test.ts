import { describe, expect, it } from 'vitest';

import {
  evaluateFormula,
  escapeHtml,
  renderResult,
  renderTemplate,
  slugify,
  validateConfig,
  type ToolConfig,
} from './tool-builder';

describe('slugify', () => {
  it('lowercases and turns spaces into dashes', () => {
    expect(slugify('My Cool Tool')).toBe('my-cool-tool');
  });

  it('transliterates cyrillic', () => {
    expect(slugify('Оценка Ad Rank')).toBe('otsenka-ad-rank');
  });

  it('collapses repeated separators', () => {
    expect(slugify('a   b -- c')).toBe('a-b-c');
  });

  it('falls back to "tool" for empty result', () => {
    expect(slugify('!!!')).toBe('tool');
  });
});

describe('validateConfig', () => {
  const base: ToolConfig = {
    kind: 'calculator',
    fields: [{ name: 'a', label: 'A', type: 'number' }],
    formula: 'a * 2',
  };

  it('accepts a valid calculator config', () => {
    expect(validateConfig(base)).toEqual({ ok: true });
  });

  it('rejects more than 8 fields', () => {
    const fields = Array.from({ length: 9 }, (_, i) => ({
      name: `f${i}`,
      label: `L${i}`,
      type: 'number' as const,
    }));
    expect(validateConfig({ ...base, fields }).ok).toBe(false);
  });

  it('rejects duplicate field names', () => {
    expect(
      validateConfig({
        ...base,
        fields: [
          { name: 'a', label: 'A', type: 'number' },
          { name: 'a', label: 'B', type: 'number' },
        ],
      }).ok,
    ).toBe(false);
  });

  it('rejects bad field name', () => {
    expect(
      validateConfig({
        ...base,
        formula: 'x + 1',
        fields: [{ name: '1abc', label: 'A', type: 'number' }],
      }).ok,
    ).toBe(false);
  });

  it('requires formula for calculator', () => {
    expect(
      validateConfig({ kind: 'calculator', fields: base.fields, formula: undefined }).ok,
    ).toBe(false);
  });

  it('rejects bad formula characters', () => {
    expect(
      validateConfig({ ...base, formula: 'a + 1; drop' }).ok,
    ).toBe(false);
  });

  it('requires template for text kind', () => {
    expect(
      validateConfig({ kind: 'text', fields: base.fields, template: undefined }).ok,
    ).toBe(false);
  });
});

describe('escapeHtml', () => {
  it('escapes the five special chars', () => {
    expect(escapeHtml('&<>"\'')).toBe('&amp;&lt;&gt;&quot;&#39;');
  });
});

describe('renderTemplate', () => {
  it('substitutes known placeholders and keeps unknown', () => {
    expect(renderTemplate('Hi {name}, brand: {brand}', { name: 'x', brand: 'y' })).toBe(
      'Hi x, brand: y',
    );
  });
});

describe('evaluateFormula', () => {
  it('respects operator precedence', () => {
    expect(evaluateFormula('2 + 3 * 4', {})).toEqual({ ok: true, value: 14 });
  });

  it('supports unary minus and parens', () => {
    expect(evaluateFormula('-(2 + 3) * 2', {})).toEqual({ ok: true, value: -10 });
  });

  it('rejects division by zero', () => {
    const r = evaluateFormula('1 / 0', {});
    expect(r.ok).toBe(false);
  });

  it('rejects unknown fields', () => {
    expect(evaluateFormula('x + 1', { a: 1 }).ok).toBe(false);
  });

  it('rejects trailing junk', () => {
    expect(evaluateFormula('1 + 1 )', {}).ok).toBe(false);
  });
});

describe('renderResult', () => {
  it('calculates with field values', () => {
    const config: ToolConfig = {
      kind: 'calculator',
      fields: [
        { name: 'clicks', label: 'Clicks', type: 'number' },
        { name: 'impressions', label: 'Impressions', type: 'number' },
      ],
      formula: '(clicks / impressions) * 100',
    };
    const r = renderResult(config, { clicks: '50', impressions: '200' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.html).toBe('25');
  });

  it('escapes text output', () => {
    const config: ToolConfig = {
      kind: 'text',
      fields: [{ name: 'kw', label: 'Keyword', type: 'text' }],
      template: 'Key: {kw}',
    };
    const r = renderResult(config, { kw: '<b>x</b>' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.html).toBe('Key: &lt;b&gt;x&lt;/b&gt;');
  });

  it('reports non-numeric field', () => {
    const config: ToolConfig = {
      kind: 'calculator',
      fields: [{ name: 'a', label: 'A', type: 'number' }],
      formula: 'a + 1',
    };
    const r = renderResult(config, { a: 'abc' });
    expect(r.ok).toBe(false);
  });
});
