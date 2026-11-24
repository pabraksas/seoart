import { describe, expect, it } from 'vitest';

import {
  ARTICLE_PUBLISHED_EVENT,
  buildPayload,
  isPrivateHost,
  signatureHeader,
  validateWebhookUrl,
} from './webhook-delivery';
import { KNOWN_EVENTS, parseWebhookCreateBody } from './webhook-copy';

describe('signatureHeader', () => {
  it('формат: sha256=<64 hex>', () => {
    expect(signatureHeader('secret', 'body')).toMatch(/^sha256=[0-9a-f]{64}$/);
  });

  it('детерминирован: тот же секрет + тело → та же подпись', () => {
    expect(signatureHeader('s', 'b')).toBe(signatureHeader('s', 'b'));
  });

  it('разный секрет → разная подпись', () => {
    expect(signatureHeader('s1', 'b')).not.toBe(signatureHeader('s2', 'b'));
  });

  it('разное тело → разная подпись', () => {
    expect(signatureHeader('s', 'b1')).not.toBe(signatureHeader('s', 'b2'));
  });
});

describe('buildPayload', () => {
  it('содержит event, article.slug/title/publishedAt и sentAt', () => {
    const body = buildPayload({
      slug: 'my-slug',
      title: 'My title',
      publishedAt: '2026-11-24T00:00:00.000Z',
      sentAt: '2026-11-24T00:00:01.000Z',
    });
    const parsed = JSON.parse(body) as Record<string, unknown>;
    expect(parsed.event).toBe(ARTICLE_PUBLISHED_EVENT);
    expect(parsed.article).toEqual({
      slug: 'my-slug',
      title: 'My title',
      publishedAt: '2026-11-24T00:00:00.000Z',
    });
    expect(parsed.sentAt).toBe('2026-11-24T00:00:01.000Z');
  });

  it('детерминирован: те же аргументы → те же байты', () => {
    const args = {
      slug: 'a',
      title: 'b',
      publishedAt: 'p',
      sentAt: 's',
    };
    expect(buildPayload(args)).toBe(buildPayload(args));
  });
});

describe('isPrivateHost', () => {
  it('отклоняет localhost и пустой хост', () => {
    expect(isPrivateHost('localhost')).toBe(true);
    expect(isPrivateHost('')).toBe(true);
  });

  it('отклоняет RFC1918 и link-local IPv4', () => {
    expect(isPrivateHost('127.0.0.1')).toBe(true);
    expect(isPrivateHost('10.0.0.1')).toBe(true);
    expect(isPrivateHost('172.16.0.1')).toBe(true);
    expect(isPrivateHost('172.31.255.255')).toBe(true);
    expect(isPrivateHost('169.254.1.1')).toBe(true);
    expect(isPrivateHost('0.0.0.0')).toBe(true);
  });

  it('отклоняет .local / .internal / .lan суффиксы', () => {
    expect(isPrivateHost('foo.local')).toBe(true);
    expect(isPrivateHost('db.internal')).toBe(true);
    expect(isPrivateHost('nas.lan')).toBe(true);
  });

  it('принимает публичные хосты', () => {
    expect(isPrivateHost('example.com')).toBe(false);
    expect(isPrivateHost('api.seobotai.com')).toBe(false);
    expect(isPrivateHost('8.8.8.8')).toBe(false);
    expect(isPrivateHost('1.1.1.1')).toBe(false);
  });
});

describe('validateWebhookUrl', () => {
  it('принимает https-URL', () => {
    expect(validateWebhookUrl('https://example.com/hooks')).toBeNull();
  });

  it('отклоняет ftp:// и file://', () => {
    expect(validateWebhookUrl('ftp://example.com')).toBe('url_scheme');
    expect(validateWebhookUrl('file:///etc/passwd')).toBe('url_scheme');
  });

  it('отклоняет localhost', () => {
    expect(validateWebhookUrl('http://localhost:3000/x')).toBe('url_private_host');
  });

  it('отклоняет битые URL', () => {
    expect(validateWebhookUrl('not a url')).toBe('url_parse');
    expect(validateWebhookUrl('')).toBe('url_length');
  });
});

describe('parseWebhookCreateBody', () => {
  it('принимает валидное тело', () => {
    const result = parseWebhookCreateBody({
      url: 'https://example.com/h',
      events: ['article.published'],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.events).toEqual(KNOWN_EVENTS);
    }
  });

  it('отклоняет пустой events', () => {
    const result = parseWebhookCreateBody({ url: 'https://example.com', events: [] });
    expect(result.ok).toBe(false);
    if (result.ok === false) {
      expect(result.code).toBe('events_empty');
    }
  });

  it('отклоняет неизвестное событие', () => {
    const result = parseWebhookCreateBody({
      url: 'https://example.com',
      events: ['article.deleted'],
    });
    expect(result.ok).toBe(false);
    if (result.ok === false) {
      expect(result.code).toBe('events_unknown');
    }
  });

  it('убирает дубли в events', () => {
    const result = parseWebhookCreateBody({
      url: 'https://example.com',
      events: ['article.published', 'article.published'],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.events).toEqual(['article.published']);
    }
  });
});
