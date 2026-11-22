import { describe, expect, it } from 'vitest';

import {
  isFinalAttempt,
  isPublicStatus,
  isTerminalStatus,
  parseArticleStatus,
  PUBLIC_STATUSES,
  statusAfterGeneration,
  TERMINAL_STATUSES,
} from './article-status';

describe('статусы статьи', () => {
  it('известные значения enum распознаются, мусор — нет', () => {
    for (const status of [
      'planned',
      'generating',
      'review',
      'ready',
      'published',
      'failed',
    ] as const) {
      expect(parseArticleStatus(status)).toBe(status);
    }
    expect(parseArticleStatus('in_progress')).toBeUndefined();
    expect(parseArticleStatus('')).toBeUndefined();
  });

  it('терминальные статусы — только ready и published', () => {
    expect([...TERMINAL_STATUSES].sort()).toEqual(['published', 'ready']);
    expect(isTerminalStatus('published')).toBe(true);
    expect(isTerminalStatus('ready')).toBe(true);
    expect(isTerminalStatus('review')).toBe(false);
    expect(isTerminalStatus('generating')).toBe(false);
    // Провал перегенерировать можно: пользователь вправе нажать «ещё раз».
    expect(isTerminalStatus('failed')).toBe(false);
  });

  it('наружу не отдаём ни черновик, ни провал', () => {
    expect([...PUBLIC_STATUSES].sort()).toEqual(['published', 'ready']);
    expect(isPublicStatus('published')).toBe(true);
    expect(isPublicStatus('review')).toBe(false);
    expect(isPublicStatus('generating')).toBe(false);
    expect(isPublicStatus('failed')).toBe(false);
  });

  it('после генерации: review ждёт человека, autopilot публикует', () => {
    expect(statusAfterGeneration('review')).toBe('review');
    expect(statusAfterGeneration('autopilot')).toBe('published');
  });
});

describe('попытки задачи', () => {
  it('провал засчитывается только на последней попытке', () => {
    expect(isFinalAttempt(1, 3)).toBe(false);
    expect(isFinalAttempt(2, 3)).toBe(false);
    expect(isFinalAttempt(3, 3)).toBe(true);
    expect(isFinalAttempt(4, 3)).toBe(true);
    expect(isFinalAttempt(1, 1)).toBe(true);
  });

  it('кривые числа не превращают первую попытку в последнюю и наоборот', () => {
    expect(isFinalAttempt(0, 3)).toBe(false);
    expect(isFinalAttempt(1, 0)).toBe(true);
    expect(isFinalAttempt(Number.NaN, Number.NaN)).toBe(true);
  });
});
