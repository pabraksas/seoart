import { describe, expect, it } from 'vitest';

import { LLM_MAX_OUTPUT_TOKENS } from '@seobot/shared';
import { FACT_CHECK_MIN_KEEP_RATIO, keepKnownCitations, runFactCheck, rawFactCheckSchema } from './factCheck';
import { stubLlm } from '../testSupport';
import type { ResearchSource } from '../artifacts';
import type { PipelineDeps } from '../types';

/**
 * Шаг `fact-check`: правка статьи по источникам. Главное, что проверяется, —
 * цитаты берутся только из известного списка источников, а текст статьи
 * не может «усохнуть» до нечитаемого.
 */

const SOURCES: ResearchSource[] = [
  {
    url: 'https://coffee.blog/kak-vybrat',
    title: 'Как выбрать кофемолку',
    snippet: 'Жерновые модели мелют равномернее.',
    thesis: 'Жерновые модели мелют равномернее.',
  },
  {
    url: 'https://grind.info/pomol',
    title: 'О помоле',
    snippet: 'Тонкий помол подходит для эспрессо.',
    thesis: 'Тонкий помол подходит для эспрессо.',
  },
];

function paragraph(): string {
  return Array.from({ length: 20 }, () => 'Жерновой помол равномерный и не греет зерно').join(' ');
}

const ARTICLE = `## Виды помольных систем\n\n${paragraph()}\n\n## Выводы\n\n${paragraph()}`;

function depsWith(answer: unknown): PipelineDeps {
  return {
    llm: stubLlm(() => ({ object: answer })),
    serp: { name: 'stub', search: async () => [] },
    suggest: { name: 'stub', suggestions: async () => [] },
  };
}

describe('keepKnownCitations', () => {
  it('оставляет только адреса из списка источников и сообщает об остальных', () => {
    const { citations, rejected } = keepKnownCitations(
      [
        { url: 'https://coffee.blog/kak-vybrat', quote: 'Жерновые модели мелют равномернее.' },
        { url: 'https://fake.example/vymyslen', quote: 'Этого источника нет.' },
        { url: 'https://grind.info/pomol', quote: 'Тонкий помол.' },
        { url: 'https://grind.info/pomol', quote: 'Повтор того же адреса.' },
      ],
      SOURCES,
    );

    expect(citations.map((citation) => citation.url)).toEqual([
      'https://coffee.blog/kak-vybrat',
      'https://grind.info/pomol',
    ]);
    expect(rejected).toEqual(['https://fake.example/vymyslen']);
  });
});

describe('runFactCheck', () => {
  it('принимает правленый текст, фильтрует цитаты и пишет об отброшенных', async () => {
    const fixed = ARTICLE.replace('не греет зерно', 'не перегревает зерно');
    const result = await runFactCheck(
      { language: 'ru', markdown: ARTICLE, sources: SOURCES },
      depsWith({
        markdown: fixed,
        citations: [
          { url: 'https://coffee.blog/kak-vybrat', quote: 'Жерновые модели мелют равномернее.' },
          { url: 'https://vymysel.example/x', quote: 'Придуманная ссылка.' },
        ],
        corrections: ['Исправлена опечатка в слове «перегревает»'],
      }),
    );

    expect(result.artifact.markdown).toContain('не перегревает зерно');
    expect(result.artifact.citations).toHaveLength(1);
    expect(result.artifact.corrections).toHaveLength(2);
    expect(result.artifact.corrections[1]).toContain('vymysel.example');
    expect(result.usage).toHaveLength(1);
  });

  it('не принимает ответ, в котором половина статьи пропала', async () => {
    await expect(
      runFactCheck(
        { language: 'ru', markdown: ARTICLE, sources: SOURCES },
        depsWith({ markdown: '## Выводы\n\nКоротко.' }),
      ),
    ).rejects.toMatchObject({ code: 'external_service_error' });
  });

  it('схема ответа допускает отсутствие цитат и исправлений', () => {
    expect(rawFactCheckSchema.parse({ markdown: ARTICLE })).toEqual({ markdown: ARTICLE });
    expect(FACT_CHECK_MIN_KEEP_RATIO).toBe(0.5);
  });

  it('задаёт явный потолок выхода: статью возвращают целиком, а не обрывком', async () => {
    const llm = stubLlm(() => ({ object: { markdown: ARTICLE } }));
    await runFactCheck(
      { language: 'ru', markdown: ARTICLE, sources: SOURCES },
      { ...depsWith({}), llm },
    );

    expect(llm.structuredCalls[0]?.maxTokens).toBe(LLM_MAX_OUTPUT_TOKENS['fact-check']);
  });

  it('вход `maxTokens` важнее константы', async () => {
    const llm = stubLlm(() => ({ object: { markdown: ARTICLE } }));
    await runFactCheck(
      { language: 'ru', markdown: ARTICLE, sources: SOURCES, maxTokens: 2000 },
      { ...depsWith({}), llm },
    );

    expect(llm.structuredCalls[0]?.maxTokens).toBe(2000);
  });
});
