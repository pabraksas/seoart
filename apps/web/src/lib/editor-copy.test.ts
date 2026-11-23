import { describe, expect, it } from 'vitest';

import {
  MAX_REASON_LENGTH,
  MAX_TEXT_LENGTH,
  editorCopy,
  validateMarkdown,
  validateReason,
  validateVersion,
} from './editor-copy';

describe('editorCopy', () => {
  it('имеет не пустые тексты', () => {
    for (const value of Object.values(editorCopy)) {
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('validateMarkdown', () => {
  it('принимает обычную строку', () => {
    expect(validateMarkdown('hello')).toBeNull();
  });

  it('отклоняет пустую строку и пробелы', () => {
    expect(validateMarkdown('')).toBe('markdown_empty');
    expect(validateMarkdown('   \n')).toBe('markdown_empty');
  });

  it('отклоняет не строку', () => {
    expect(validateMarkdown(null)).toBe('markdown_must_be_string');
    expect(validateMarkdown(42)).toBe('markdown_must_be_string');
    expect(validateMarkdown(undefined)).toBe('markdown_must_be_string');
  });

  it('отклоняет слишком длинную строку', () => {
    expect(validateMarkdown('x'.repeat(MAX_TEXT_LENGTH + 1))).toBe(
      'markdown_too_long',
    );
  });
});

describe('validateVersion', () => {
  it('принимает целые ≥1', () => {
    expect(validateVersion(1)).toBeNull();
    expect(validateVersion(42)).toBeNull();
  });

  it('отклоняет 0 и отрицательные', () => {
    expect(validateVersion(0)).toBe('version_must_be_positive');
    expect(validateVersion(-1)).toBe('version_must_be_positive');
  });

  it('отклоняет дробные', () => {
    expect(validateVersion(1.5)).toBe('version_must_be_integer');
  });

  it('отклоняет не число', () => {
    expect(validateVersion('1')).toBe('version_must_be_integer');
    expect(validateVersion(null)).toBe('version_must_be_integer');
  });
});

describe('validateReason', () => {
  it('принимает обычную строку', () => {
    expect(validateReason('не подходит')).toBeNull();
  });

  it('отклоняет пустую и пробелы', () => {
    expect(validateReason('')).toBe('reason_empty');
    expect(validateReason('   ')).toBe('reason_empty');
  });

  it('отклоняет не строку', () => {
    expect(validateReason(0)).toBe('reason_must_be_string');
    expect(validateReason(null)).toBe('reason_must_be_string');
  });

  it('отклоняет слишком длинную строку', () => {
    expect(validateReason('р'.repeat(MAX_REASON_LENGTH + 1))).toBe(
      'reason_too_long',
    );
  });
});
