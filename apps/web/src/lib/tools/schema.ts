/**
 * Генерация JSON-LD для трёх инструментов: FAQ Schema, Q&A Schema, Article.
 *
 * Выход — плоский объект, который можно вложить в `<script type="application/ld+json">`.
 * Валидация входа строга: битый ввод — `{ ok: false, error }`, без исключений.
 * Строки в JSON-LD экранируем, собирая объект вручную через `JSON.stringify` —
 * так и проще, и без внешних библиотек.
 */

/** Максимальная длина одной строки входа: защита от мусора и атак через объём. */
const MAX_FIELD_LENGTH = 5000;

/** Количество вопросов/ответов в одном документе. */
const MIN_ITEMS = 1;
const MAX_ITEMS = 100;

export type ToolResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

function clean(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function parsePairs(raw: string, error: string): Array<{ readonly question: string; readonly answer: string }> | { readonly error: string } {
  // Формат: «Вопрос\nОтвет» разделённые пустой строкой.
  const blocks = raw
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block !== '');
  if (blocks.length < MIN_ITEMS || blocks.length > MAX_ITEMS) {
    return { error };
  }

  const pairs: Array<{ question: string; answer: string }> = [];
  for (const block of blocks) {
    // Внутри блока: первая непустая строка — вопрос, остаток — ответ.
    const lines = block.split('\n');
    const question = (lines[0] ?? '').trim();
    const answer = lines
      .slice(1)
      .join('\n')
      .trim();
    if (question === '' || answer === '') {
      return { error };
    }
    if (question.length > MAX_FIELD_LENGTH || answer.length > MAX_FIELD_LENGTH) {
      return { error };
    }
    pairs.push({ question, answer });
  }
  return pairs;
}

/** FAQPage: список вопросов и ответов. Ввод — текст, блоки разделены пустой строкой. */
export function generateFaqSchema(raw: string): ToolResult<object> {
  const pairs = parsePairs(raw, 'invalid_pairs');
  if ('error' in pairs) {
    return { ok: false, error: pairs.error };
  }

  const document = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: pairs.map((pair) => ({
      '@type': 'Question',
      name: pair.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: pair.answer,
      },
    })),
  };
  return { ok: true, value: document };
}

/**
 * Q&A Schema: тот же FAQPage-формат, но один вопрос/ответ.
 * Отдельный инструмент у конкурентов: у нас — то же самое, только строже (ровно одна пара).
 */
export function generateQaSchema(raw: string): ToolResult<object> {
  const pairs = parsePairs(raw, 'invalid_pairs');
  if ('error' in pairs) {
    return { ok: false, error: pairs.error };
  }
  if (pairs.length !== 1) {
    return { ok: false, error: 'expected_single_pair' };
  }
  const pair = pairs[0];
  if (pair === undefined) {
    return { ok: false, error: 'expected_single_pair' };
  }

  const document = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: pair.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: pair.answer,
        },
      },
    ],
  };
  return { ok: true, value: document };
}

/** Поля Article: title обязателен, остальные — опционально. */
export interface ArticleInput {
  title: string;
  description?: string;
  author?: string;
  publisher?: string;
  datePublished?: string;
  image?: string;
  url?: string;
}

/** Article: мета-данные страницы-статьи. */
export function generateArticleSchema(input: ArticleInput): ToolResult<object> {
  const title = clean(input.title);
  if (title === '') {
    return { ok: false, error: 'empty_title' };
  }
  if (title.length > MAX_FIELD_LENGTH) {
    return { ok: false, error: 'title_too_long' };
  }

  const document: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
  };

  const description = clean(input.description ?? '');
  if (description !== '') {
    document.description = description;
  }
  const author = clean(input.author ?? '');
  if (author !== '') {
    document.author = { '@type': 'Person', name: author };
  }
  const publisher = clean(input.publisher ?? '');
  if (publisher !== '') {
    document.publisher = { '@type': 'Organization', name: publisher };
  }
  const datePublished = clean(input.datePublished ?? '');
  if (datePublished !== '') {
    if (!/^\d{4}-\d{2}-\d{2}/.test(datePublished)) {
      return { ok: false, error: 'bad_date' };
    }
    document.datePublished = datePublished;
  }
  const image = clean(input.image ?? '');
  if (image !== '') {
    document.image = image;
  }
  const url = clean(input.url ?? '');
  if (url !== '') {
    document.url = url;
  }

  return { ok: true, value: document };
}

/** Готовый текст `<script>`-тега: удобно вставить как есть. */
export function scriptTag(document: object): string {
  return `<script type="application/ld+json">\n${JSON.stringify(document, null, 2)}\n</script>`;
}
