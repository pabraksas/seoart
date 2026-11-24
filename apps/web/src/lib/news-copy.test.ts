import { describe, expect, it } from 'vitest';

import { getNewsStudioCopy } from './news-copy';

describe('getNewsStudioCopy', () => {
  it('en/ru — разные тексты', () => {
    expect(getNewsStudioCopy('en').heading).toBe('News studio');
    expect(getNewsStudioCopy('ru').heading).toBe('News-студия');
  });
  it('есть ключи ошибок', () => {
    for (const locale of ['en', 'ru'] as const) {
      const copy = getNewsStudioCopy(locale);
      expect(copy.errors.news_feed_unavailable).toBeTruthy();
      expect(copy.errors.project).toBeTruthy();
      expect(copy.findCta).toBeTruthy();
    }
  });
});
