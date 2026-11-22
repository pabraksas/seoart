import { describe, expect, it } from 'vitest';

import { parseProjectInput } from './project-input';

describe('parseProjectInput: имя', () => {
  it('короткое имя (меньше 3 символов) — ошибка name', () => {
    const result = parseProjectInput({ name: 'ab', url: 'https://example.com', language: 'en' });
    expect(result).toEqual({ ok: false, error: 'name' });
  });

  it('имя ровно 3 символа принимается', () => {
    const result = parseProjectInput({ name: 'abc', url: 'https://example.com', language: 'en' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.name).toBe('abc');
    }
  });

  it('имя длиннее 80 символов — ошибка name', () => {
    const result = parseProjectInput({ name: 'a'.repeat(81), url: 'https://example.com', language: 'en' });
    expect(result).toEqual({ ok: false, error: 'name' });
  });

  it('пробелы по краям имени обрезаются', () => {
    const result = parseProjectInput({ name: '  My Site  ', url: 'https://example.com', language: 'en' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.name).toBe('My Site');
    }
  });
});

describe('parseProjectInput: URL', () => {
  it('пустой URL — ошибка url_empty', () => {
    const result = parseProjectInput({ name: 'My Site', url: '   ', language: 'en' });
    expect(result).toEqual({ ok: false, error: 'url_empty' });
  });

  it('не-HTTP схема (file:) — ошибка url_invalid', () => {
    const result = parseProjectInput({ name: 'My Site', url: 'file:///etc/passwd', language: 'en' });
    expect(result).toEqual({ ok: false, error: 'url_invalid' });
  });

  it('приватный адрес (127.0.0.1) — ошибка url_invalid', () => {
    const result = parseProjectInput({ name: 'My Site', url: 'http://127.0.0.1:8080/admin', language: 'en' });
    expect(result).toEqual({ ok: false, error: 'url_invalid' });
  });

  it('внутренний домен (.local) — ошибка url_invalid', () => {
    const result = parseProjectInput({ name: 'My Site', url: 'http://router.local/setup', language: 'en' });
    expect(result).toEqual({ ok: false, error: 'url_invalid' });
  });

  it('логин/пароль в URL — ошибка url_invalid', () => {
    const result = parseProjectInput({ name: 'My Site', url: 'https://user:pass@example.com', language: 'en' });
    expect(result).toEqual({ ok: false, error: 'url_invalid' });
  });

  it('валидный https URL с путём и query принимается', () => {
    const result = parseProjectInput({ name: 'My Site', url: 'https://example.com/guides/tea?utm=1', language: 'en' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.url).toBe('https://example.com/guides/tea?utm=1');
    }
  });
});

describe('parseProjectInput: язык', () => {
  it('пустой язык — по умолчанию en', () => {
    const result = parseProjectInput({ name: 'My Site', url: 'https://example.com', language: '' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.language).toBe('en');
    }
  });

  it('language "ru" принимается', () => {
    const result = parseProjectInput({ name: 'My Site', url: 'https://example.com', language: 'ru' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.language).toBe('ru');
    }
  });

  it('несуществующий язык "de" — ошибка language', () => {
    const result = parseProjectInput({ name: 'My Site', url: 'https://example.com', language: 'de' });
    expect(result).toEqual({ ok: false, error: 'language' });
  });
});
