import { describe, expect, it } from 'vitest';

import {
  collapseInline,
  countWords,
  dedupe,
  firstParagraph,
  firstSentences,
  headlineOf,
  readingTimeMinutes,
  truncate,
} from './text';

/**
 * Мелкие текстовые функции влияют на артефакты: `words` в статье,
 * `readingTime` и длина meta description. Собираем их здесь, чтобы
 * расхождение «в одном месте 155 символов, в другом 160» не повторилось.
 */

describe('countWords и readingTimeMinutes', () => {
  it('не считает markdown-разметку, но оставляет текст ссылок', () => {
    expect(countWords('## Раздел\n\nОдин два три.')).toBe(4);
    expect(countWords('[кофемолка](https://example.com/a) — это одно слово')).toBe(4);
    expect(countWords('```\nкод не считается\n```')).toBe(0);
    expect(countWords('   ')).toBe(0);
  });

  it('округляет время чтения вверх и никогда не даёт ноль', () => {
    expect(readingTimeMinutes(1)).toBe(1);
    expect(readingTimeMinutes(400)).toBe(2);
    expect(readingTimeMinutes(450, 150)).toBe(3);
  });
});

describe('truncate, firstSentences, firstParagraph, headlineOf', () => {
  it('обрезает по границе слова с многоточием', () => {
    expect(truncate('abcdef ghijkl', 8)).toBe('abcdef…');
    expect(truncate('коротко', 20)).toBe('коротко');
    expect(truncate('Очень    длинные     пробелы', 20)).toBe('Очень длинные…');
  });

  it('берёт первые предложения и первый абзац markdown', () => {
    expect(firstSentences('Первое. Второе! Третье?', 2)).toBe('Первое. Второе!');
    expect(
      firstParagraph('# Заголовок\n\nПервый абзац целиком.\n\nВторой абзац.\n\n- пункт\n'),
    ).toBe('Первый абзац целиком.');
    expect(headlineOf('Текст\n\n## Раздел с заголовком\n\nЕщё текст')).toBe('Раздел с заголовком');
    expect(headlineOf('Без заголовков')).toBeUndefined();
  });

  it('нормализует пробелы и убирает повторы без потери порядка', () => {
    expect(collapseInline('  а \n\t б  ')).toBe('а б');
    expect(dedupe(['Кофемолка', 'кофемолка', 'Жернова'])).toEqual(['Кофемолка', 'Жернова']);
    expect(dedupe(['', 'раз', ''])).toEqual(['раз']);
  });
});
