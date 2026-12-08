/**
 * Тексты раздела /tools — отдельно от основного i18n, потому что /tools
 * добавляется параллельно с /blog и /news и не должен конфликтовать с
 * правками словаря в `i18n/ru.ts`/`en.ts`.
 *
 * Структура: slug → { title, description, short, fields }.
 * `fields` — описание полей формы для инструмента (если инструмент с формой).
 */

export type ToolSlug =
  | 'faq-schema-generator'
  | 'qa-schema-generator'
  | 'article-schema-generator'
  | 'canonical-checker'
  | 'robots-txt-generator'
  | 'meta-description-generator'
  | 'seo-title-generator'
  | 'sitemap-url-extractor'
  | 'broken-link-checker'
  | 'keyword-difficulty-checker';

export interface ToolFieldCopy {
  readonly label: string;
  readonly placeholder: string;
}

export interface ToolCopy {
  /** Заголовок карточки на /tools. */
  readonly title: string;
  /** Короткое описание для карточки (1–2 строки). */
  readonly short: string;
  /** Описание на странице инструмента (длиннее). */
  readonly description: string;
  /** Заголовок формы. */
  readonly formTitle: string;
  readonly fields: ToolFieldCopy[];
  readonly runLabel: string;
  readonly resultLabel: string;
  readonly disclaimer?: string;
}

export interface ToolsCopy {
  readonly heading: string;
  readonly subheading: string;
  readonly tools: Record<ToolSlug, ToolCopy>;
}

export type Locale = 'en' | 'ru';

export const toolsCopy: Record<Locale, ToolsCopy> = {
  en: {
    heading: 'Free SEO Tools',
    subheading: 'Ten practical tools for daily SEO work. No signup, no tracking.',
    tools: {
      'faq-schema-generator': {
        title: 'FAQ Schema Generator',
        short: 'Turn questions and answers into FAQPage JSON-LD for search snippets.',
        description:
          'Paste your Q&A pairs (one per block, separated by a blank line). We generate valid FAQPage JSON-LD that you can drop into your page to earn rich results.',
        formTitle: 'Questions and answers',
        fields: [
          { label: 'Q&A pairs', placeholder: 'What is X?\nX is…' },
        ],
        runLabel: 'Generate JSON-LD',
        resultLabel: 'JSON-LD',
      },
      'qa-schema-generator': {
        title: 'Q&A Schema Generator',
        short: 'One question, one answer — clean Q&A JSON-LD.',
        description:
          'For a single Q&A pair (e.g. a Knowledge Panel entry). Strictly one block: question on the first line, answer below.',
        formTitle: 'Question and answer',
        fields: [{ label: 'Pair', placeholder: 'Question?\nAnswer…' }],
        runLabel: 'Generate JSON-LD',
        resultLabel: 'JSON-LD',
      },
      'article-schema-generator': {
        title: 'Article Schema Generator',
        short: 'Article JSON-LD with author, publisher, date and image.',
        description:
          'Fill the fields you have — the rest is optional. Output is Article JSON-LD ready to paste.',
        formTitle: 'Article metadata',
        fields: [
          { label: 'Title *', placeholder: 'Article headline' },
          { label: 'Description', placeholder: 'Short summary' },
          { label: 'Author', placeholder: 'Jane Doe' },
          { label: 'Publisher', placeholder: 'Acme Inc.' },
          { label: 'Date published', placeholder: '2026-01-15' },
          { label: 'Image URL', placeholder: 'https://…/cover.jpg' },
          { label: 'Canonical URL', placeholder: 'https://…/article' },
        ],
        runLabel: 'Generate JSON-LD',
        resultLabel: 'JSON-LD',
      },
      'canonical-checker': {
        title: 'Canonical URL Checker',
        short: 'Paste HTML — we check the canonical tag: present, single, absolute.',
        description:
          'Duplicated or relative canonicals confuse search engines. Paste your page HTML and we report what we find and what to fix.',
        formTitle: 'Page HTML',
        fields: [{ label: 'HTML', placeholder: '<html>…<link rel="canonical" …>…</html>' }],
        runLabel: 'Check canonical',
        resultLabel: 'Report',
      },
      'robots-txt-generator': {
        title: 'Robots.txt Generator',
        short: 'Build a valid robots.txt and validate an existing one.',
        description:
          'Two modes: generate from fields (user-agents, disallow path, sitemap) or paste an existing file and get a list of issues.',
        formTitle: 'Generate',
        fields: [
          { label: 'User-agents (one per line)', placeholder: '*\nGPTBot' },
          { label: 'Disallow path', placeholder: '/admin/' },
          { label: 'Sitemap URL', placeholder: 'https://…/sitemap.xml' },
        ],
        runLabel: 'Generate robots.txt',
        resultLabel: 'robots.txt',
      },
      'meta-description-generator': {
        title: 'AI Meta Description Generator',
        short: 'Three meta description variants within 160 characters.',
        description:
          'Honest note: “AI” here means a template over your keywords and benefit — no external LLM call. You pick the best variant.',
        formTitle: 'Keywords',
        fields: [
          { label: 'Keyword *', placeholder: 'ergonomic chair' },
          { label: 'Benefit', placeholder: 'back pain relief' },
        ],
        runLabel: 'Generate',
        resultLabel: 'Suggestions',
        disclaimer: 'Heuristic over your words, not an LLM.',
      },
      'seo-title-generator': {
        title: 'SEO Title Generator',
        short: 'Three title variants within 60 characters.',
        description:
          'Same honest approach: template over keyword and brand. Pick the one that fits your SERP.',
        formTitle: 'Keywords',
        fields: [
          { label: 'Keyword *', placeholder: 'ergonomic chair' },
          { label: 'Brand', placeholder: 'SEOArt' },
        ],
        runLabel: 'Generate',
        resultLabel: 'Suggestions',
        disclaimer: 'Heuristic over your words, not an LLM.',
      },
      'sitemap-url-extractor': {
        title: 'Sitemap URL Extractor',
        short: 'Paste sitemap.xml — get the URL list.',
        description: 'Extracts every <loc> from your sitemap.xml, in order, no duplicates.',
        formTitle: 'Sitemap XML',
        fields: [{ label: 'sitemap.xml', placeholder: '<?xml …><urlset>…' }],
        runLabel: 'Extract URLs',
        resultLabel: 'URLs',
      },
      'broken-link-checker': {
        title: 'Broken Link Checker',
        short: 'Up to 20 URLs, server-side HEAD with 5s timeout.',
        description:
          'We check each URL from our server (HEAD, falling back to GET). Private IPs, localhost and non-http schemes are rejected.',
        formTitle: 'URLs (one per line, max 20)',
        fields: [{ label: 'URLs', placeholder: 'https://example.com\nhttps://…' }],
        runLabel: 'Check links',
        resultLabel: 'Results',
      },
      'keyword-difficulty-checker': {
        title: 'Keyword Difficulty Checker',
        short: 'Honest heuristic: length, digits, intent words. 0–100 score.',
        description:
          'We do not have backlink or SERP data — this is a keyword-level heuristic only. Real difficulty needs Ahrefs/Semrush-class data.',
        formTitle: 'Keyword',
        fields: [{ label: 'Keyword *', placeholder: 'buy ergonomic chair' }],
        runLabel: 'Estimate',
        resultLabel: 'Score',
        disclaimer: 'Heuristic on the word itself, not on SERP data.',
      },
    },
  },
  ru: {
    heading: 'Бесплатные SEO-инструменты',
    subheading: 'Десять практичных инструментов для ежедневной SEO-работы. Без регистрации.',
    tools: {
      'faq-schema-generator': {
        title: 'FAQ Schema Generator',
        short: 'Вопросы и ответы в JSON-LD FAQPage для сниппетов.',
        description:
          'Вставьте пары «вопрос/ответ» (каждая пара в своём блоке, разделённом пустой строкой). Получите валидный JSON-LD FAQPage.',
        formTitle: 'Вопросы и ответы',
        fields: [{ label: 'Пары «вопрос/ответ»', placeholder: 'Что такое X?\nX — это…' }],
        runLabel: 'Сгенерировать JSON-LD',
        resultLabel: 'JSON-LD',
      },
      'qa-schema-generator': {
        title: 'Q&A Schema Generator',
        short: 'Один вопрос, один ответ — чистый JSON-LD Q&A.',
        description:
          'Для одной пары (например, для Knowledge Panel). Строго один блок: вопрос первой строкой, ответ ниже.',
        formTitle: 'Вопрос и ответ',
        fields: [{ label: 'Пара', placeholder: 'Вопрос?\nОтвет…' }],
        runLabel: 'Сгенерировать JSON-LD',
        resultLabel: 'JSON-LD',
      },
      'article-schema-generator': {
        title: 'Article Schema Generator',
        short: 'JSON-LD Article с автором, издателем, датой и картинкой.',
        description: 'Заполните то, что есть — остальное опционально. Готовый Article JSON-LD можно сразу вставить.',
        formTitle: 'Метаданные статьи',
        fields: [
          { label: 'Заголовок *', placeholder: 'Заголовок статьи' },
          { label: 'Описание', placeholder: 'Короткое резюме' },
          { label: 'Автор', placeholder: 'Иван Иванов' },
          { label: 'Издатель', placeholder: 'ООО «Рога»' },
          { label: 'Дата публикации', placeholder: '2026-01-15' },
          { label: 'URL картинки', placeholder: 'https://…/cover.jpg' },
          { label: 'Канонический URL', placeholder: 'https://…/article' },
        ],
        runLabel: 'Сгенерировать JSON-LD',
        resultLabel: 'JSON-LD',
      },
      'canonical-checker': {
        title: 'Canonical URL Checker',
        short: 'Вставьте HTML — проверим canonical: есть ли, один, абсолютный.',
        description:
          'Дубли и относительные canonical сбивают поисковиков. Вставьте HTML страницы — получим отчёт: что найдено и что исправить.',
        formTitle: 'HTML страницы',
        fields: [{ label: 'HTML', placeholder: '<html>…<link rel="canonical" …>…</html>' }],
        runLabel: 'Проверить canonical',
        resultLabel: 'Отчёт',
      },
      'robots-txt-generator': {
        title: 'Robots.txt Generator',
        short: 'Создаём валидный robots.txt и проверяем существующий.',
        description:
          'Два режима: сгенерировать из полей (user-agents, disallow, sitemap) или вставить готовый файл и получить список проблем.',
        formTitle: 'Генерация',
        fields: [
          { label: 'User-agents (по строке)', placeholder: '*\nGPTBot' },
          { label: 'Путь Disallow', placeholder: '/admin/' },
          { label: 'URL sitemap', placeholder: 'https://…/sitemap.xml' },
        ],
        runLabel: 'Сгенерировать robots.txt',
        resultLabel: 'robots.txt',
      },
      'meta-description-generator': {
        title: 'AI Meta Description Generator',
        short: 'Три варианта meta description в пределах 160 символов.',
        description:
          'Честно: «AI» здесь — шаблон по вашим ключу и бенефиту, без внешнего LLM-вызова. Выбирайте лучший вариант.',
        formTitle: 'Ключевое слово',
        fields: [
          { label: 'Ключ *', placeholder: 'эргономичный стул' },
          { label: 'Бенефит', placeholder: 'облегчение боли в спине' },
        ],
        runLabel: 'Сгенерировать',
        resultLabel: 'Варианты',
        disclaimer: 'Эвристика по вашим словам, не LLM.',
      },
      'seo-title-generator': {
        title: 'SEO Title Generator',
        short: 'Три варианта title в пределах 60 символов.',
        description: 'Тот же честный подход: шаблон по ключу и бренду. Выберите тот, что впишется в выдачу.',
        formTitle: 'Ключевое слово',
        fields: [
          { label: 'Ключ *', placeholder: 'эргономичный стул' },
          { label: 'Бренд', placeholder: 'SEOArt' },
        ],
        runLabel: 'Сгенерировать',
        resultLabel: 'Варианты',
        disclaimer: 'Эвристика по вашим словам, не LLM.',
      },
      'sitemap-url-extractor': {
        title: 'Sitemap URL Extractor',
        short: 'Вставьте sitemap.xml — получите список URL.',
        description: 'Достаём все <loc> из вашего sitemap.xml, по порядку, без дублей.',
        formTitle: 'Sitemap XML',
        fields: [{ label: 'sitemap.xml', placeholder: '<?xml …><urlset>…' }],
        runLabel: 'Извлечь URL',
        resultLabel: 'URL',
      },
      'broken-link-checker': {
        title: 'Broken Link Checker',
        short: 'До 20 URL, server-side HEAD с таймаутом 5 секунд.',
        description:
          'Проверяем каждый URL с нашего сервера (HEAD, fallback на GET). Приватные IP, localhost и не-http схемы отклоняются.',
        formTitle: 'URL (по строке, максимум 20)',
        fields: [{ label: 'URL', placeholder: 'https://example.com\nhttps://…' }],
        runLabel: 'Проверить ссылки',
        resultLabel: 'Результаты',
      },
      'keyword-difficulty-checker': {
        title: 'Keyword Difficulty Checker',
        short: 'Честная эвристика: длина, цифры, слова намерения. Оценка 0–100.',
        description:
          'У нас нет данных бэлинков и выдачи — это эвристика только по самому слову. Реальный difficulty требует данных класса Ahrefs/Semrush.',
        formTitle: 'Ключевое слово',
        fields: [{ label: 'Ключ *', placeholder: 'купить эргономичный стул' }],
        runLabel: 'Оценить',
        resultLabel: 'Оценка',
        disclaimer: 'Эвристика по слову, не по данным выдачи.',
      },
    },
  },
};

export const TOOL_SLUGS: readonly ToolSlug[] = [
  'faq-schema-generator',
  'qa-schema-generator',
  'article-schema-generator',
  'canonical-checker',
  'robots-txt-generator',
  'meta-description-generator',
  'seo-title-generator',
  'sitemap-url-extractor',
  'broken-link-checker',
  'keyword-difficulty-checker',
];

/** Простая локаль: `searchParams.locale` → ru, иначе en. */
export function localeFromParam(searchParams: Readonly<Record<string, string | string[] | undefined>>): 'en' | 'ru' {
  const value = searchParams.locale;
  const first = Array.isArray(value) ? value[0] : value;
  return first === 'ru' ? 'ru' : 'en';
}
