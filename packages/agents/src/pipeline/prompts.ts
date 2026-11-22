/**
 * Промпты шагов.
 *
 * Промпты версионируются прямо в коде (раздел 8 дизайна): `PROMPT_VERSION`
 * попадает в текст промпта, а значит по нему можно понять, какой генерацией
 * получена конкретная статья, когда правила поменяются.
 *
 * Общие требования к текстовым промптам:
 * - язык ответа задаётся явно кодом языка из `projects.language`;
 * - формат ответа — markdown без H1 (заголовок живёт отдельным полем),
 *   H2 для разделов плана и H3 для подразделов;
 * - никаких выдуманных фактов: числа, имена и цены — только из research.
 */

import { collapseInline } from './text';
import type { OutlineArtifact, ResearchArtifact } from './artifacts';

/** Версия промптов: меняется вместе с правилами ниже. */
export const PROMPT_VERSION = 'v1';

export interface Prompt {
  readonly system: string;
  readonly prompt: string;
}

/** Язык ответа: код языка и человеческим языком, чтобы модель не угадывала. */
function languageLine(language: string): string {
  const names: Readonly<Record<string, string>> = {
    ru: 'русском',
    en: 'английском',
    de: 'немецком',
    es: 'испанском',
    fr: 'французском',
    pl: 'польском',
    uk: 'украинском',
    kk: 'казахском',
  };
  const code = language.slice(0, 2).toLowerCase();
  const name = names[code];
  if (name === undefined) {
    return `Пиши на языке с кодом ${language}.`;
  }
  return `Пиши на ${name} языке.`;
}

const MARKDOWN_RULES = [
  'Формат: markdown.',
  'Не используй H1: заголовок статьи передаётся отдельно.',
  'Разделы — H2 (`##`), подразделы — H3 (`###`).',
  'Короткие абзацы по 2–4 предложения. Списки там, где перечисление.',
  'Не выдумывай факты, числа, цены и имена: бери их из источников или формули нейтрально.',
].join(' ');

export function buildBrandSummaryPrompt(input: {
  readonly projectName: string;
  readonly language: string;
  readonly pages: readonly string[];
}): Prompt {
  const pages = input.pages.slice(0, 12).map((line) => `- ${line}`).join('\n');
  return {
    system: `Ты анализируешь сайт и собираешь короткий профиль бренда. Верни один абзац текста, без заголовков и списков. (${PROMPT_VERSION})`,
    prompt: [
      `Сайт: ${input.projectName}.`,
      languageLine(input.language),
      'Вот заголовки и описания его ключевых страниц:',
      pages,
      '',
      'Опиши в 3–5 предложениях: чем занимается компания, кому и что продаёт, какой у неё тон общения.',
    ].join('\n'),
  };
}

export function buildOutlinePrompt(input: {
  readonly ideaTitle: string;
  readonly angle?: string;
  readonly keyword?: string;
  readonly language: string;
  readonly brandSummary: string;
  readonly research: {
    readonly sources: readonly { readonly title: string; readonly thesis: string }[];
    readonly questions: readonly string[];
  };
  readonly targetWords: number;
}): Prompt {
  const theses = input.research.sources
    .map((source) => `- ${source.title}: ${source.thesis}`)
    .join('\n');
  const questions = input.research.questions.map((question) => `- ${question}`).join('\n');

  return {
    system: [
      'Ты редактор SEO-статьи. Собираешь план статьи: разделы, тезис каждого раздела и целевой объём слов.',
      'Разделов 4–7, они идут от задачи читателя к решению. Последний раздел — выводы или практические шаги.',
      'Отвечай строго JSON вида {"title":string,"targetWords":number,"intents":[string],"sections":[{"heading":string,"thesis":string,"wordsTarget":number}]}.',
      `(${PROMPT_VERSION})`,
    ].join(' '),
    prompt: [
      `Тема статьи: ${input.ideaTitle}.`,
      input.angle === undefined || input.angle === '' ? '' : `Угол подачи: ${input.angle}.`,
      input.keyword === undefined || input.keyword === '' ? '' : `Ключевой запрос: ${input.keyword}.`,
      `Бренд: ${input.brandSummary}`,
      languageLine(input.language),
      '',
      'Что нашли источники:',
      theses === '' ? '(источников нет)' : theses,
      '',
      'Вопросы людей:',
      questions === '' ? '(вопросов нет)' : questions,
      '',
      `Целевой объём всей статьи: ${String(input.targetWords)} слов; распредели его по разделам.`,
      'Заголовки разделов — конкретные и полезные, без слов «Введение» и «Заключение».',
    ]
      .filter((line) => line !== '')
      .join('\n'),
  };
}

export function buildWritePrompt(input: {
  readonly language: string;
  readonly outline: OutlineArtifact;
  readonly research: ResearchArtifact;
  readonly brandSummary: string;
}): Prompt {
  const sections = input.outline.sections
    .map(
      (section, index) =>
        `${String(index + 1)}. ## ${section.heading} (${String(section.wordsTarget)} слов) — ${section.thesis}`,
    )
    .join('\n');
  const theses = input.research.sources
    .map((source) => `- ${source.title} (${source.url}): ${source.thesis}`)
    .join('\n');

  return {
    system: [
      'Ты пишешь SEO-статьи для блога компании. Ты редактор предметной области: ясно, по делу, без воды.',
      MARKDOWN_RULES,
      'Держись плана: каждый раздел раскрыть полностью и примерно в указанном объёме.',
      `(${PROMPT_VERSION})`,
    ].join(' '),
    prompt: [
      `Заголовок статьи: ${input.outline.title}.`,
      `Бренд: ${input.brandSummary}`,
      languageLine(input.language),
      '',
      'План:',
      sections,
      '',
      'Источники и их тезисы:',
      theses === '' ? '(источников нет — пиши общо, без чисел и конкретных обещаний)' : theses,
      '',
      'Добавь там, где уместно: маркированный список, одну сравнительную таблицу и практические выводы.',
      'Верни только текст статьи в markdown, без пояснений и без обрамляющих ```.',
    ].join('\n'),
  };
}

/**
 * Числа в тексте промпта синхронизированы с константами шага:
 * `FACT_CHECK_MAX_CORRECTIONS`, `FACT_CHECK_MIN_ORIGINAL_CHARS` и
 * `FACT_CHECK_MAX_EDIT_CHARS` из `./steps/factCheck.ts`.
 */
export function buildFactCheckPrompt(input: {
  readonly language: string;
  readonly markdown: string;
  readonly sources: readonly { url: string; title: string; thesis: string }[];
}): Prompt {
  const sources = input.sources
    .map((source) => `- ${source.url} — ${source.title}: ${source.thesis}`)
    .join('\n');

  return {
    system: [
      'Ты фактчекер. Проверяешь статью по списку источников: убираешь утверждения, которых нет в источниках,',
      'исправляешь опечатки и согласование, ничего не добавляешь от себя.',
      'Текст статьи не переписывай и не возвращай — правки применяются к нему автоматически.',
      'Отвечай строго JSON вида {"corrections":[{"original":string,"replacement":string,"reason":string}],"citations":[{"url":string,"quote":string}]}.',
      'corrections — список правок, не больше 25. original — фрагмент статьи (от 3 до 2000 символов),',
      'скопированный из текста дословно, одна фраза, не целый абзац; replacement — чем заменить',
      '(пустая строка, если фрагмент нужно удалить); reason — короткое обоснование одной строкой.',
      'Ошибок нет — верни пустой список corrections. Целые абзацы и всю статью не присылай никогда.',
      'В citations — только адреса из списка источников и короткую цитату, подтверждающую фразу статьи.',
      `(${PROMPT_VERSION})`,
    ].join(' '),
    prompt: [
      languageLine(input.language),
      '',
      'Статья (верни только список правок к ней, без пересказа):',
      input.markdown,
      '',
      'Источники:',
      sources === '' ? '(источников нет — оставь текст, удалив лишь явные выдуманные числа и имена)' : sources,
    ].join('\n'),
  };
}

export function buildMetaPrompt(input: {
  readonly language: string;
  readonly headline: string;
  readonly markdown: string;
  readonly keyword?: string;
  readonly brandName: string;
}): Prompt {
  return {
    system: [
      'Ты собираешь поисковые метаданные статьи.',
      'Отвечай строго JSON вида {"headline":string,"metaTitle":string,"metaDescription":string,"metaKeywords":[string],"tags":[string],"slug":string}.',
      'metaTitle — до 60 символов, metaDescription — до 155 символов, tags — 3–5 коротких слов, slug — латиницей через дефис.',
      `(${PROMPT_VERSION})`,
    ].join(' '),
    prompt: [
      `Заголовок: ${input.headline}`,
      `Бренд: ${input.brandName}`,
      input.keyword === undefined || input.keyword === '' ? '' : `Ключевой запрос: ${input.keyword}`,
      languageLine(input.language),
      '',
      'Текст статьи:',
      input.markdown.slice(0, 6000),
    ]
      .filter((line) => line !== '')
      .join('\n'),
  };
}

/** Промпт обложки: 1200×630 без текста на картинке — текст делает редактор. */
export function buildCoverPrompt(headline: string, language: string): string {
  const topic = collapseInline(headline);
  return [
    `Обложка для статьи «${topic}».`,
    `Язык статьи: ${language}.`,
    'Минималистичная современная иллюстрация по теме статьи, много воздуха, спокойные цвета,',
    'без текста, букв, логотипов и водяных знаков, соотношение 1200×630.',
  ].join(' ');
}
