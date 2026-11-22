/**
 * Нормализация фраз для дедупликации кандидатов идей.
 *
 * Ключ дедупликации — «нормализованная фраза»: нижний регистр, без
 * пунктуации, без стоп-слов языка, один пробел между словами. «Как выбрать
 * диван, в 2026?» и «как выбрать диван 2026» дают один ключ.
 *
 * Чистая функция: без сети и БД, проверяется тестами.
 */

/** Стоп-слова по языку: служебные слова, несущие смысла дубль. */
const STOP_WORDS: Readonly<Record<string, readonly string[]>> = {
  ru: [
    'и', 'в', 'во', 'на', 'по', 'не', 'но', 'а', 'я', 'ты', 'мы', 'вы',
    'как', 'что', 'кто', 'где', 'зачем', 'почему', 'ли', 'же', 'бы',
    'из', 'к', 'у', 'от', 'до', 'за', 'про', 'о', 'об', 'это', 'тот',
    'этот', 'та', 'то', 'все', 'всё', 'для', 'с', 'со', 'у', 'же',
  ],
  en: ['a', 'an', 'the', 'of', 'to', 'in', 'on', 'for', 'and', 'or', 'is', 'are', 'it', 'its', 'with', 'by', 'as', 'at', 'be'],
  de: ['der', 'die', 'das', 'und', 'oder', 'nicht', 'mit', 'bei', 'auf', 'von', 'zu', 'ist', 'sind', 'im', 'am', 'aus', 'wie', 'was', 'wer', 'wo'],
  es: ['el', 'la', 'los', 'las', 'un', 'una', 'y', 'o', 'no', 'con', 'en', 'por', 'para', 'como', 'que', 'cuál', 'quién', 'dónde', 'es', 'son'],
  fr: ['le', 'la', 'les', 'un', 'une', 'et', 'ou', 'pas', 'avec', 'dans', 'par', 'pour', 'sur', 'comme', 'que', 'qui', 'est', 'sont'],
  pl: ['i', 'w', 'na', 'po', 'nie', 'ale', 'z', 'do', 'od', 'po', 'jak', 'co', 'kto', 'gdzie', 'jest', 'są', 'że', 'ten', 'ta'],
  uk: [
    'і', 'в', 'у', 'на', 'по', 'не', 'але', 'я', 'ти', 'ми', 'ви',
    'як', 'що', 'хто', 'де', 'навіщо', 'чому', 'ли', 'же', 'б',
    'з', 'зі', 'до', 'від', 'до', 'за', 'про', 'про', 'це', 'той',
    'цей', 'та', 'все', 'для', 'з', 'со', 'у', 'ж',
  ],
  kk: [
    'және', 'немесе', 'мен', 'сен', 'біз', 'сіз', 'о', 'и', 'да',
    'қалай', 'не', 'кім', 'қайда', 'неге', 'деп', 'е', 'да', 'со',
    'бұл', 'сол', 'барлық', 'үшін', 'мен', 'пен', 'арқылы', 'бойы',
  ],
};

/** Код языка → стоп-слова; неизвестный язык — пустой список (ничего не режем). */
function stopWordsFor(language: string): readonly string[] {
  const code = language.slice(0, 2).toLowerCase();
  return STOP_WORDS[code] ?? [];
}

/**
 * Нормализовать фразу в ключ дедупликации.
 *
 * Шаги: нижний регистр → убрать знаки препинания и кавычки →
 * убрать цифры-шум (годовые «2026» и пр. — оставляем: они суть запроса) →
 * убрать стоп-слова → схлопнуть пробелы.
 */
export function normalizePhrase(phrase: string, language: string): string {
  const words = phrase
    .toLowerCase()
    // Пунктуация, кавычки, скобки, дефисы, цифры-пунктуация.
    .replace(/[^a-zа-яёіїїєґ\d\s]/gi, ' ')
    .split(/\s+/)
    .filter((word) => word !== '');
  const stops = stopWordsFor(language);
  const cleaned = words.filter((word) => !stops.includes(word));
  return cleaned.join(' ');
}

/**
 * Слово фразы: сколько слов после нормализации. Для оценки качества ключевого
 * запроса (2–6 слов — хороший диапазон для SEO-фразы).
 */
export function phraseWordCount(phrase: string, language: string): number {
  const normalized = normalizePhrase(phrase, language);
  if (normalized === '') {
    return 0;
  }
  return normalized.split(' ').length;
}
