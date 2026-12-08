import { describe, expect, it } from 'vitest';

import {
  articleStatusKey,
  formatDate,
  formatDateTime,
  formatUsd,
  ideaStatusKey,
  isApprovable,
  isSuccessBanner,
  projectBannerKey,
} from './project-view';

describe('articleStatusKey', () => {
  it('returns a known status unchanged', () => {
    expect(articleStatusKey('generating')).toBe('generating');
    expect(articleStatusKey('published')).toBe('published');
  });

  it('falls back to planned for unknown status', () => {
    expect(articleStatusKey('bogus')).toBe('planned');
    expect(articleStatusKey('')).toBe('planned');
  });
});

describe('ideaStatusKey', () => {
  it('returns a known status unchanged', () => {
    expect(ideaStatusKey('used')).toBe('used');
  });

  it('falls back to planned for unknown status', () => {
    expect(ideaStatusKey('nope')).toBe('planned');
  });
});

describe('formatUsd', () => {
  it('formats a numeric string from Postgres', () => {
    expect(formatUsd('0.012345')).toBe('$0.012345');
  });

  it('trims trailing zeros', () => {
    expect(formatUsd('1.500000')).toBe('$1.5');
  });

  it('treats null (no LLM calls) as zero', () => {
    expect(formatUsd(null)).toBe('$0');
    expect(formatUsd(undefined)).toBe('$0');
  });

  it('treats unparseable and negative as zero', () => {
    expect(formatUsd('abc')).toBe('$0');
    expect(formatUsd('-0.5')).toBe('$0');
  });
});

describe('isApprovable', () => {
  it('returns true only for review status', () => {
    expect(isApprovable('review')).toBe(true);
    expect(isApprovable('planned')).toBe(false);
    expect(isApprovable('ready')).toBe(false);
    expect(isApprovable('published')).toBe(false);
    expect(isApprovable('failed')).toBe(false);
  });
});

describe('formatDate', () => {
  it('returns just the date part of an ISO string', () => {
    expect(formatDate('2026-11-22T14:03:00Z')).toBe('2026-11-22');
  });

  it('returns dash for null or empty', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('')).toBe('—');
  });

  it('returns dash for unparseable input', () => {
    expect(formatDate('not a date')).toBe('—');
  });
});

describe('formatDateTime', () => {
  it('formats date and time without timezone', () => {
    expect(formatDateTime('2026-11-22T14:03:00Z')).toBe('2026-11-22 14:03');
  });

  it('returns dash for null', () => {
    expect(formatDateTime(null)).toBe('—');
  });
});

describe('projectBannerKey', () => {
  it('узнаёт флаги успеха обеих кнопок', () => {
    expect(projectBannerKey({ started: '1' })).toBe('started');
    expect(projectBannerKey({ approved: '1' })).toBe('approved');
  });

  it('ошибку ставит выше флага успеха', () => {
    expect(projectBannerKey({ error: 'approve_conflict', approved: '1' })).toBe('approveConflict');
    expect(projectBannerKey({ error: 'insufficient_credits', started: '1' })).toBe(
      'insufficientCredits',
    );
    expect(projectBannerKey({ error: 'project_not_found' })).toBe('projectNotFound');
  });

  it('без флагов и с незнакомым кодом баннера нет', () => {
    expect(projectBannerKey({})).toBeNull();
    expect(projectBannerKey({ error: 'made-up', started: '1' })).toBe('started');
    expect(projectBannerKey({ started: '0', approved: '0' })).toBeNull();
  });

  it('успех — зелёный, ошибки — янтарные', () => {
    expect(isSuccessBanner('started')).toBe(true);
    expect(isSuccessBanner('approved')).toBe(true);
    expect(isSuccessBanner('approveConflict')).toBe(false);
    expect(isSuccessBanner('insufficientCredits')).toBe(false);
    expect(isSuccessBanner('projectNotFound')).toBe(false);
    expect(isSuccessBanner(null)).toBe(false);
  });
});
