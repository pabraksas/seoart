import { describe, expect, it } from 'vitest';

import {
  clampPostsPerWeek,
  isIdeaDue,
  isValidTimeZone,
  nextRunAt,
  nextWallClockSlot,
  periodMs,
  resolveTimeZone,
  wallClockOf,
  WEEK_MS,
} from './schedule';

describe('следующий слот публикации', () => {
  it('один пост в неделю с днём и часом: ближайший этот день и час (UTC)', () => {
    const next = nextRunAt({
      from: new Date('2026-11-18T12:00:00.000Z'), // среда
      postsPerWeek: 1,
      preferredWeekday: 1, // понедельник
      preferredHour: 9,
      timezone: 'UTC',
    });
    expect(next.toISOString()).toBe('2026-11-23T09:00:00.000Z');
  });

  it('если заданный час ещё не наступил, берём сегодняшний день', () => {
    const next = nextRunAt({
      from: new Date('2026-11-23T08:00:00.000Z'), // понедельник, 8 утра
      postsPerWeek: 1,
      preferredWeekday: 1,
      preferredHour: 9,
      timezone: 'UTC',
    });
    expect(next.toISOString()).toBe('2026-11-23T09:00:00.000Z');
  });

  it('момент ровно в слот — это уже занятый слот, берём следующую неделю', () => {
    const next = nextRunAt({
      from: new Date('2026-11-23T09:00:00.000Z'),
      postsPerWeek: 1,
      preferredWeekday: 1,
      preferredHour: 9,
      timezone: 'UTC',
    });
    expect(next.toISOString()).toBe('2026-11-30T09:00:00.000Z');
  });

  it('несколько постов в неделю: равномерный шаг 7/n дней', () => {
    const next = nextRunAt({
      from: new Date('2026-11-18T12:00:00.000Z'),
      postsPerWeek: 2,
      preferredWeekday: null,
      preferredHour: null,
      timezone: 'UTC',
    });
    expect(next.getTime()).toBe(Date.parse('2026-11-18T12:00:00.000Z') + WEEK_MS / 2);
  });

  it('posts_per_week = 0 или мусор — это один пост в неделю, а не деление на ноль', () => {
    expect(clampPostsPerWeek(0)).toBe(1);
    expect(clampPostsPerWeek(Number.NaN)).toBe(1);
    expect(clampPostsPerWeek(1000)).toBe(56);
    expect(periodMs(4)).toBe(WEEK_MS / 4);

    const next = nextRunAt({
      from: new Date('2026-11-18T12:00:00.000Z'),
      postsPerWeek: 0,
      preferredWeekday: 1,
      preferredHour: 9,
      timezone: 'UTC',
    });
    expect(next.toISOString()).toBe('2026-11-23T09:00:00.000Z');
  });

  it('час считается в таймзоне проекта, а не в UTC', () => {
    const next = nextRunAt({
      from: new Date('2026-11-18T12:00:00.000Z'),
      postsPerWeek: 1,
      preferredWeekday: 1,
      preferredHour: 9,
      timezone: 'Europe/Moscow',
    });
    // 9:00 по Москве = 06:00 UTC.
    expect(next.toISOString()).toBe('2026-11-23T06:00:00.000Z');
  });

  it('после перевода часов в America/New_York слот остаётся 9:00 по местному', () => {
    const next = nextRunAt({
      from: new Date('2026-11-20T12:00:00.000Z'), // пятница, уже после перехода на зимнее время
      postsPerWeek: 1,
      preferredWeekday: 2, // вторник
      preferredHour: 9,
      timezone: 'America/New_York',
    });
    // EST = UTC−5, значит 9:00 по местному — 14:00 UTC.
    expect(next.toISOString()).toBe('2026-11-24T14:00:00.000Z');
  });

  it('неизвестная таймзона не роняет тик: считаем по UTC', () => {
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false);
    expect(resolveTimeZone('Mars/Olympus_Mons')).toBe('UTC');
    expect(resolveTimeZone(null)).toBe('UTC');
    expect(resolveTimeZone('Europe/Moscow')).toBe('Europe/Moscow');

    const next = nextRunAt({
      from: new Date('2026-11-18T12:00:00.000Z'),
      postsPerWeek: 1,
      preferredWeekday: 1,
      preferredHour: 9,
      timezone: 'Mars/Olympus_Mons',
    });
    expect(next.toISOString()).toBe('2026-11-23T09:00:00.000Z');
  });

  it('wallClockOf показывает стеновое время таймзоны', () => {
    const wall = wallClockOf(new Date('2026-11-23T06:00:00.000Z'), 'Europe/Moscow');
    expect(wall).toMatchObject({ year: 2026, month: 11, day: 23, hour: 9, minute: 0 });
  });

  it('nextWallClockSlot всегда строго позже исходного момента', () => {
    const from = new Date('2026-11-23T09:00:00.000Z');
    const next = nextWallClockSlot(from, 'UTC', 1, 9);
    expect(next.getTime()).toBeGreaterThan(from.getTime());
  });
});

describe('идея по not_before', () => {
  const at = new Date('2026-11-22T12:00:00.000Z');

  it('без not_before брать можно сразу', () => {
    expect(isIdeaDue(null, at)).toBe(true);
  });

  it('раньше not_before — нельзя, в момент и позже — можно', () => {
    expect(isIdeaDue(new Date('2026-11-22T12:00:01.000Z'), at)).toBe(false);
    expect(isIdeaDue(new Date('2026-11-22T12:00:00.000Z'), at)).toBe(true);
    expect(isIdeaDue(new Date('2026-11-21T00:00:00.000Z'), at)).toBe(true);
  });
});
