import { describe, expect, it } from 'vitest';

import { DESCRIPTION_MAX, TITLE_MAX, checkLength, generateMetaDescriptions, generateTitles } from './meta';

describe('generateMetaDescriptions', () => {
  it('требует ключ', () => {
    expect(generateMetaDescriptions('  ', 'benefit')).toHaveLength(0);
  });

  it('даёт три варианта', () => {
    const out = generateMetaDescriptions('chair', 'comfort');
    expect(out).toHaveLength(3);
  });

  it('все варианты с бенефитом содержат ключ (lowercase)', () => {
    const out = generateMetaDescriptions('Ergonomic Chair', 'back pain relief');
    for (const item of out) {
      expect(item.text.toLowerCase()).toContain('ergonomic chair');
    }
  });

  it('короткие варианты в пределах 160', () => {
    const out = generateMetaDescriptions('chair', 'comfort');
    for (const item of out) {
      expect(item.withinLimit).toBe(true);
      expect(item.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    }
  });
});

describe('generateTitles', () => {
  it('требует ключ', () => {
    expect(generateTitles('', 'Brand')).toHaveLength(0);
  });

  it('с брендом — три варианта', () => {
    const out = generateTitles('chair', 'Brand');
    expect(out).toHaveLength(3);
    expect(out[0]?.text).toBe('Chair — Brand');
  });

  it('без бренда — два варианта', () => {
    const out = generateTitles('chair', '');
    expect(out).toHaveLength(2);
  });

  it('короткие варианты в пределах 60', () => {
    const out = generateTitles('chair', 'Brand');
    for (const item of out) {
      expect(item.withinLimit).toBe(true);
      expect(item.length).toBeLessThanOrEqual(TITLE_MAX);
    }
  });
});

describe('checkLength', () => {
  it('пустой текст — вне лимита', () => {
    expect(checkLength('   ', 60).withinLimit).toBe(false);
  });

  it('в пределах — в пределах', () => {
    expect(checkLength('hi', 60).withinLimit).toBe(true);
    expect(checkLength('hi', 60).length).toBe(2);
  });

  it('пробелы схлопываются', () => {
    expect(checkLength('a   b', 60).length).toBe(3);
  });
});
