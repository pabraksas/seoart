import { describe, expect, it } from 'vitest';

import {
  ANGLE_MAX_LENGTH,
  HEADLINE_STATUSES,
  TITLE_MAX_LENGTH,
  TITLE_MIN_LENGTH,
  isHeadlineStatus,
  parseCreateHeadline,
  parseScheduledFor,
  parseUpdateHeadline,
  sortHeadlines,
  type Headline,
  type HeadlineStatus,
} from './headlines';

const NOW = new Date('2026-01-01T00:00:00.000Z');

/** Локальный адаптер: роуты принимают только строку, JSON может быть чем угодно. */
function statusOf(value: unknown): HeadlineStatus | null {
  return typeof value === 'string' && isHeadlineStatus(value) ? value : null;
}

function row(overrides: Partial<Headline>): Headline {
  return {
    id: 'id',
    projectId: 'project',
    projectName: null,
    title: 'Some headline title',
    angle: null,
    source: 'manual',
    status: 'planned',
    scheduledFor: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('isHeadlineStatus', () => {
  it('возвращает false для незаданного значения', () => {
    expect(statusOf(null)).toBeNull();
    expect(statusOf(undefined)).toBeNull();
  });

  it('принимает три допустимых статуса', () => {
    for (const status of HEADLINE_STATUSES) {
      expect(statusOf(status)).toBe(status);
    }
  });

  it('отклоняет неизвестные значения', () => {
    expect(statusOf('draft')).toBeNull();
    expect(statusOf('')).toBeNull();
    expect(statusOf('PLANNED')).toBeNull();
  });
});

describe('parseScheduledFor', () => {
  it('принимает валидные ISO-8601 и нормализует в UTC', () => {
    expect(parseScheduledFor('2026-12-01', NOW)).toEqual({
      ok: true,
      value: '2026-12-01T00:00:00.000Z',
    });
    expect(parseScheduledFor('2026-12-01T09:00:00+02:00', NOW)).toEqual({
      ok: true,
      value: '2026-12-01T07:00:00.000Z',
    });
  });

  it('пустое значение означает «без даты»', () => {
    expect(parseScheduledFor('', NOW)).toEqual({ ok: true, value: null });
    expect(parseScheduledFor(null, NOW)).toEqual({ ok: true, value: null });
    expect(parseScheduledFor(undefined, NOW)).toEqual({ ok: true, value: null });
  });

  it('отклоняет битые и прошедшие даты', () => {
    expect(parseScheduledFor('yesterday', NOW)).toEqual({
      ok: false,
      error: 'scheduled_for_invalid',
    });
    expect(parseScheduledFor(42, NOW)).toEqual({ ok: false, error: 'scheduled_for_invalid' });
    expect(parseScheduledFor('2025-01-01T00:00:00Z', NOW)).toEqual({
      ok: false,
      error: 'scheduled_for_past',
    });
  });
});

describe('parseCreateHeadline', () => {
  it('принимает минимальное валидное тело', () => {
    expect(parseCreateHeadline({ title: 'Five words minimum' }, NOW)).toEqual({
      ok: true,
      value: { title: 'Five words minimum', angle: null, scheduledFor: null },
    });
  });

  it('сворачивает пробелы в title и angle', () => {
    const result = parseCreateHeadline(
      { title: '  Hello   world  ', angle: '  some   angle  ' },
      NOW,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.title).toBe('Hello world');
      expect(result.value.angle).toBe('some angle');
    }
  });

  it('пустой angle превращается в null', () => {
    const result = parseCreateHeadline({ title: 'Valid title here', angle: '   ' }, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.angle).toBeNull();
  });

  it('отклоняет короткий, длинный и нестроковый title', () => {
    expect(parseCreateHeadline({ title: 'ab' }, NOW)).toEqual({ ok: false, error: 'title_short' });
    expect(parseCreateHeadline({ title: 'x'.repeat(TITLE_MAX_LENGTH + 1) }, NOW)).toEqual({
      ok: false,
      error: 'title_long',
    });
    expect(parseCreateHeadline({ title: 42 }, NOW)).toEqual({ ok: false, error: 'title_empty' });
    expect(TITLE_MIN_LENGTH).toBeGreaterThan(0);
  });

  it('отклоняет слишком длинный angle', () => {
    expect(
      parseCreateHeadline(
        { title: 'Valid title here', angle: 'a'.repeat(ANGLE_MAX_LENGTH + 1) },
        NOW,
      ),
    ).toEqual({ ok: false, error: 'angle' });
  });

  it('проверяет scheduledFor', () => {
    expect(parseCreateHeadline({ title: 'Valid title here', scheduledFor: 'nope' }, NOW)).toEqual({
      ok: false,
      error: 'scheduled_for_invalid',
    });
    const result = parseCreateHeadline(
      { title: 'Valid title here', scheduledFor: '2026-12-01T09:00:00Z' },
      NOW,
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.scheduledFor).toBe('2026-12-01T09:00:00.000Z');
  });
});

describe('parseUpdateHeadline', () => {
  it('пустой PATCH ничего не меняет', () => {
    const result = parseUpdateHeadline({}, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.title).toBe('unset');
      expect(result.value.scheduledFor).toBe('unset');
    }
  });

  it('помечает присланные поля', () => {
    const result = parseUpdateHeadline({ title: 'New title now', angle: 'new angle' }, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.title).toBe('New title now');
      expect(result.value.angle).toBe('new angle');
      expect(result.value.scheduledFor).toBe('unset');
    }
  });

  it('явное null scheduledFor снимает дату', () => {
    const result = parseUpdateHeadline({ scheduledFor: null }, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.scheduledFor).toBeNull();
  });

  it('отклоняет битые title и scheduledFor', () => {
    expect(parseUpdateHeadline({ title: 'a' }, NOW)).toEqual({ ok: false, error: 'title_short' });
    expect(parseUpdateHeadline({ scheduledFor: 'nope' }, NOW)).toEqual({
      ok: false,
      error: 'scheduled_for_invalid',
    });
  });
});

describe('sortHeadlines', () => {
  it('planned выше остальных, ближайшая дата раньше, null — в конец', () => {
    const rows = [
      row({ id: 'null', scheduledFor: null }),
      row({ id: 'later', scheduledFor: '2026-03-01T00:00:00.000Z' }),
      row({ id: 'soon', scheduledFor: '2026-02-01T00:00:00.000Z' }),
      row({ id: 'used', status: 'used', scheduledFor: '2026-01-02T00:00:00.000Z' }),
    ];
    expect(sortHeadlines(rows).map((r) => r.id)).toEqual(['soon', 'later', 'null', 'used']);
  });

  it('при равных датах свежие заголовки сверху', () => {
    const rows = [
      row({ id: 'old', createdAt: '2026-01-01T00:00:00.000Z' }),
      row({ id: 'new', createdAt: '2026-06-01T00:00:00.000Z' }),
    ];
    expect(sortHeadlines(rows).map((r) => r.id)).toEqual(['new', 'old']);
  });

  it('не мутирует входной массив', () => {
    const rows = [row({ id: 'a' }), row({ id: 'b' })];
    const before = rows.map((r) => r.id);
    sortHeadlines(rows);
    expect(rows.map((r) => r.id)).toEqual(before);
  });
});
