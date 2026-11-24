import { describe, expect, it } from 'vitest';

import {
  PROFILE_FIELD_KEYS,
  PROFILE_FIELD_MAX_LENGTH,
  formatMaxLengthHint,
  getProfileCopy,
  isProfileTextLengthOk,
  normalizeProfileText,
  parseProfileFields,
  type ProfileErrorCode,
} from './profile-copy';

describe('PROFILE_FIELD_KEYS', () => {
  it('содержит ровно шесть полей профиля', () => {
    expect(PROFILE_FIELD_KEYS).toEqual([
      'summary',
      'blogTheme',
      'keyFeatures',
      'pricingNotes',
      'faqNotes',
      'targetAudience',
    ]);
  });
});

describe('normalizeProfileText', () => {
  it('срезает пробелы и переводы строк по краям', () => {
    expect(normalizeProfileText('\n\n  текст  \n')).toBe('текст');
  });

  it('CRLF и CR переводит в LF, внутренние переносы сохраняет', () => {
    expect(normalizeProfileText('раз\r\nдва\rтри')).toBe('раз\nдва\nтри');
  });

  it('пустая строка остаётся пустой', () => {
    expect(normalizeProfileText('   \r\n  ')).toBe('');
  });
});

describe('isProfileTextLengthOk', () => {
  it('4000 символов проходит, 4001 — нет', () => {
    expect(isProfileTextLengthOk('a'.repeat(PROFILE_FIELD_MAX_LENGTH))).toBe(true);
    expect(isProfileTextLengthOk('a'.repeat(PROFILE_FIELD_MAX_LENGTH + 1))).toBe(false);
  });
});

describe('parseProfileFields', () => {
  it('принимает все шесть полей и нормализует их', () => {
    const result = parseProfileFields({
      summary: '  Кофейня у дома \n',
      blogTheme: 'Обжарка кофе',
      keyFeatures: 'Свежая обжарка',
      pricingNotes: 'От 300 ₽',
      faqNotes: 'Доставка? — Да',
      targetAudience: 'Любители кофе',
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.patch).toEqual({
      summary: 'Кофейня у дома',
      blogTheme: 'Обжарка кофе',
      keyFeatures: 'Свежая обжарка',
      pricingNotes: 'От 300 ₽',
      faqNotes: 'Доставка? — Да',
      targetAudience: 'Любители кофе',
    });
  });

  it('пустая строка и строка из пробелов означают «очистить» (null)', () => {
    const result = parseProfileFields({ blogTheme: '', targetAudience: '  \r\n ' });

    expect(result).toEqual({
      ok: true,
      patch: { blogTheme: null, targetAudience: null },
    });
  });

  it('null принимается как очистка поля', () => {
    expect(parseProfileFields({ pricingNotes: null })).toEqual({
      ok: true,
      patch: { pricingNotes: null },
    });
  });

  it('от присланного без полей тела патч пустой', () => {
    expect(parseProfileFields({})).toEqual({ ok: true, patch: {} });
  });

  it('неизвестные поля игнорируются и в патч не попадают', () => {
    const result = parseProfileFields({
      blogTheme: 'Кофе',
      status: 'ready',
      id: 'f7a1b2c3',
    });

    expect(result).toEqual({ ok: true, patch: { blogTheme: 'Кофе' } });
  });

  it('значение ровно в лимит проходит', () => {
    const value = 'a'.repeat(PROFILE_FIELD_MAX_LENGTH);
    expect(parseProfileFields({ faqNotes: value })).toEqual({
      ok: true,
      patch: { faqNotes: value },
    });
  });

  it('значение длиннее лимита — ошибка с именем поля', () => {
    expect(parseProfileFields({ blogTheme: 'a'.repeat(PROFILE_FIELD_MAX_LENGTH + 1) })).toEqual({
      ok: false,
      error: 'blogTheme_too_long',
    });
  });

  it('лимит считается после обрезки краёв: пробелы место не съедают', () => {
    const value = `${'a'.repeat(PROFILE_FIELD_MAX_LENGTH)}\n\n   `;
    const result = parseProfileFields({ keyFeatures: value });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.patch.keyFeatures?.length).toBe(PROFILE_FIELD_MAX_LENGTH);
    }
  });

  it('первое слишком длинное поле сообщает его имя', () => {
    expect(
      parseProfileFields({
        summary: 'a'.repeat(PROFILE_FIELD_MAX_LENGTH + 5),
        faqNotes: 'b'.repeat(PROFILE_FIELD_MAX_LENGTH + 5),
      }),
    ).toEqual({ ok: false, error: 'summary_too_long' });
  });

  it('число вместо текста — ошибка типа с именем поля', () => {
    expect(parseProfileFields({ targetAudience: 42 })).toEqual({
      ok: false,
      error: 'targetAudience_invalid',
    });
  });

  it('объект и массив вместо текста — тоже ошибка типа', () => {
    expect(parseProfileFields({ summary: { text: 'a' } })).toEqual({
      ok: false,
      error: 'summary_invalid',
    });
    expect(parseProfileFields({ faqNotes: ['a'] })).toEqual({
      ok: false,
      error: 'faqNotes_invalid',
    });
  });

  it('булево значение не принимается молча', () => {
    expect(parseProfileFields({ pricingNotes: true })).toEqual({
      ok: false,
      error: 'pricingNotes_invalid',
    });
  });
});

describe('словари профиля', () => {
  const locales = ['en', 'ru'] as const;

  it('у обеих локалей есть текст для каждого поля', () => {
    for (const locale of locales) {
      const copy = getProfileCopy(locale);
      for (const key of PROFILE_FIELD_KEYS) {
        const field = copy.fields[key];
        expect(field.label.length).toBeGreaterThan(0);
        expect(field.hint.length).toBeGreaterThan(0);
      }
    }
  });

  it('тексты en и ru различаются', () => {
    const en = getProfileCopy('en');
    const ru = getProfileCopy('ru');
    expect(en.fields.blogTheme.label).not.toBe(ru.fields.blogTheme.label);
    expect(en.savedBanner).not.toBe(ru.savedBanner);
  });

  it('у каждой ошибки из кодов есть человеческий текст', () => {
    const codes: readonly ProfileErrorCode[] = [
      'body',
      'unauthorized',
      'notFound',
      ...PROFILE_FIELD_KEYS.flatMap((key) => [
        `${key}_too_long`,
        `${key}_invalid`,
      ] as ProfileErrorCode[]),
    ];

    for (const locale of locales) {
      const { errors } = getProfileCopy(locale);
      for (const code of codes) {
        expect(errors[code]?.length ?? 0).toBeGreaterThan(0);
      }
    }
  });

  it('подсказка про лимит подставляет число', () => {
    expect(formatMaxLengthHint(getProfileCopy('en').maxLengthHint, 4000)).toContain('4000');
    expect(formatMaxLengthHint('до {max} символов', 42)).toBe('до 42 символов');
  });
});
