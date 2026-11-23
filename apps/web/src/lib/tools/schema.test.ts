import { describe, expect, it } from 'vitest';

import { generateArticleSchema, generateFaqSchema, generateQaSchema, scriptTag } from './schema';

describe('generateFaqSchema', () => {
  it('разбирает одну пару вопрос/ответ', () => {
    const result = generateFaqSchema('Что такое SEO?\nОптимизация поиска.');
    expect(result.ok).toBe(true);
    if (result.ok) {
      const doc = result.value as { '@type': string; mainEntity: Array<{ name: string }> };
      expect(doc['@type']).toBe('FAQPage');
      expect(doc.mainEntity).toHaveLength(1);
      expect(doc.mainEntity[0]?.name).toBe('Что такое SEO?');
    }
  });

  it('разбирает несколько пар через пустую строку', () => {
    const raw = 'Q1\nA1\n\nQ2\nA2\n\nQ3\nA3';
    const result = generateFaqSchema(raw);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const doc = result.value as { mainEntity: unknown[] };
      expect(doc.mainEntity).toHaveLength(3);
    }
  });

  it('отклоняет пустой ввод', () => {
    const result = generateFaqSchema('   ');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('invalid_pairs');
    }
  });

  it('отклоняет блок без ответа', () => {
    const result = generateFaqSchema('Only a question?');
    expect(result.ok).toBe(false);
  });

  it('отклоняет блок без вопроса', () => {
    const result = generateFaqSchema('\nAnswer only');
    expect(result.ok).toBe(false);
  });

  it('отклоняет больше 100 пар', () => {
    const raw = Array.from({ length: 101 }, (_, i) => `Q${i}\nA${i}`).join('\n\n');
    const result = generateFaqSchema(raw);
    expect(result.ok).toBe(false);
  });
});

describe('generateQaSchema', () => {
  it('разбирает ровно одну пару', () => {
    const result = generateQaSchema('Solo question?\nSolo answer.');
    expect(result.ok).toBe(true);
    if (result.ok) {
      const doc = result.value as { mainEntity: unknown[] };
      expect(doc.mainEntity).toHaveLength(1);
    }
  });

  it('отклоняет две пары', () => {
    const result = generateQaSchema('Q1\nA1\n\nQ2\nA2');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('expected_single_pair');
    }
  });
});

describe('generateArticleSchema', () => {
  it('требует заголовок', () => {
    const result = generateArticleSchema({ title: '   ' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('empty_title');
    }
  });

  it('собирает документ из полей', () => {
    const result = generateArticleSchema({
      title: 'My post',
      author: 'Jane',
      publisher: 'Acme',
      datePublished: '2026-01-15',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      const doc = result.value as Record<string, unknown>;
      expect(doc['@type']).toBe('Article');
      expect(doc.headline).toBe('My post');
      expect(doc.author).toEqual({ '@type': 'Person', name: 'Jane' });
      expect(doc.publisher).toEqual({ '@type': 'Organization', name: 'Acme' });
      expect(doc.datePublished).toBe('2026-01-15');
    }
  });

  it('отклоняет битую дату', () => {
    const result = generateArticleSchema({ title: 'T', datePublished: '15-01-2026' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('bad_date');
    }
  });
});

describe('scriptTag', () => {
  it('оборачивает документ в script-тег', () => {
    const tag = scriptTag({ a: 1 });
    expect(tag).toContain('<script type="application/ld+json">');
    expect(tag).toContain('"a": 1');
  });
});
