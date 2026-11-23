import { describe, expect, it } from 'vitest';

import { MAX_URLS_PER_REQUEST, parseUrlList } from './url-list';

describe('parseUrlList', () => {
  it('пусто — empty', () => {
    const result = parseUrlList('   ');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('empty');
    }
  });

  it('по строкам — работает', () => {
    const result = parseUrlList('https://a.com\nhttps://b.com');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.urls).toEqual(['https://a.com', 'https://b.com']);
    }
  });

  it('по запятым — работает', () => {
    const result = parseUrlList('https://a.com, https://b.com');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.urls).toHaveLength(2);
    }
  });

  it('больше 20 — too_many', () => {
    const urls = Array.from({ length: MAX_URLS_PER_REQUEST + 1 }, (_, i) => `https://x${i}.com`);
    const result = parseUrlList(urls.join('\n'));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('too_many');
    }
  });

  it('ровно 20 — ок', () => {
    const urls = Array.from({ length: MAX_URLS_PER_REQUEST }, (_, i) => `https://x${i}.com`);
    const result = parseUrlList(urls.join('\n'));
    expect(result.ok).toBe(true);
  });

  it('приватный IP — invalid_url', () => {
    const result = parseUrlList('http://127.0.0.1/');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('invalid_url');
    }
  });

  it('localhost — invalid_url', () => {
    const result = parseUrlList('http://localhost:3000/');
    expect(result.ok).toBe(false);
  });

  it('не-http схема — invalid_url', () => {
    const result = parseUrlList('ftp://example.com/file');
    expect(result.ok).toBe(false);
  });

  it('битый URL — invalid_url', () => {
    const result = parseUrlList('not a url');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('invalid_url');
    }
  });

  it('убирает полные дубли', () => {
    const result = parseUrlList('https://a.com\nhttps://a.com\nhttps://b.com');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.urls).toEqual(['https://a.com', 'https://b.com']);
    }
  });
});
