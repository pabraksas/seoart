/**
 * Мелкие текстовые операции шагов: подсчёт слов, обрезка, первые предложения.
 *
 * Всё это влияет на артефакты (число слов в статье, длина meta description),
 * поэтому собрано в одном месте и покрыто тестами: «на глаз» длина мета-описания
 * в 155 символов считается по-разному в разных концах пайплайна.
 */

/** Средняя скорость чтения, слов в минуту: от неё считается `readingTime`. */
export const DEFAULT_READING_WPM = 200;

/** Признак конца предложения: точка, вопрос, восклицательный знак или перевод строки. */
const SENTENCE_END = /(?<=[.!?…])\s+/u;

const MD_SYNTAX = /```[\s\S]*?```|`[^`]*`|!?\[([^\]]*)\]\([^)]*\)|[*_~>#|]/g;

/**
 * Посчитать слова в markdown: код, содержимое ссылок и разметка не считаются,
 * ссылки оставляют свой текст.
 */
export function countWords(text: string): number {
  const plain = text
    .replace(MD_SYNTAX, (_match: string, linkText?: string) => linkText ?? ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain === '') {
    return 0;
  }
  return plain.split(' ').filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

/** Время чтения в минутах: округляем вверх, минимальная статья — одна минута. */
export function readingTimeMinutes(words: number, wpm: number = DEFAULT_READING_WPM): number {
  const speed = wpm > 0 ? wpm : DEFAULT_READING_WPM;
  return Math.max(1, Math.ceil(words / speed));
}

/** Один пробельный символ вместо любых последовательностей, концы обрезаны. */
export function collapseInline(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Обрезать по границе слова, добавив многоточие, если резали. */
export function truncate(text: string, maxLength: number): string {
  const value = collapseInline(text);
  if (value.length <= maxLength) {
    return value;
  }
  const head = value.slice(0, Math.max(1, maxLength - 1));
  const lastSpace = head.lastIndexOf(' ');
  const trimmed = lastSpace > maxLength * 0.5 ? head.slice(0, lastSpace) : head;
  return `${trimmed.replace(/[,;:.\s]+$/, '')}…`;
}

/** Первые `count` предложений текста. */
export function firstSentences(text: string, count: number): string {
  const sentences = collapseInline(text).split(SENTENCE_END).filter((part) => part.trim() !== '');
  return sentences.slice(0, Math.max(1, count)).join(' ');
}

/** Первый абзац markdown: строки до пустой строки, без заголовков и блоков кода. */
export function firstParagraph(markdown: string): string {
  let inCodeFence = false;
  const collected: string[] = [];
  for (const rawLine of markdown.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(rawLine)) {
      inCodeFence = !inCodeFence;
      if (collected.length > 0) {
        break;
      }
      continue;
    }
    if (inCodeFence) {
      continue;
    }
    const line = rawLine.trim();
    if (line === '') {
      if (collected.length > 0) {
        break;
      }
      continue;
    }
    if (/^#{1,6}\s/.test(line) || /^[-*+]\s/.test(line) || /^\d+[.)]\s/.test(line)) {
      if (collected.length > 0) {
        break;
      }
      continue;
    }
    collected.push(line);
  }
  return collapseInline(collected.join(' ').replace(MD_SYNTAX, ' '));
}

/** Заголовок markdown: текст первого заголовка любого уровня. */
export function headlineOf(markdown: string): string | undefined {
  for (const match of markdown.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const heading = collapseInline((match[1] ?? '').replace(MD_SYNTAX, ' '));
    if (heading !== '') {
      return heading;
    }
  }
  return undefined;
}

/** Убрать повторы, сохранив порядок. */
export function dedupe(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = value.toLocaleLowerCase('ru-RU');
    if (key === '' || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(value);
  }
  return result;
}
