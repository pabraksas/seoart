import { describe, expect, it } from 'vitest';

import type { SerpResult } from '../../serp';
import { runResearch } from './research';
import { stubSerp, stubSuggest } from '../testSupport';
import type { PipelineDeps } from '../types';

/**
 * Шаг `research`: 3–5 источников с тезисами и вопросы людей.
 * Выдача и подсказки фиксированные — проверяем отбор: чужой сайт не должен
 * попадать в источники, один домен не должен занять весь список, а вопросы
 * должны отличаться от простых фраз.
 */

const RESULTS: SerpResult[] = [
  {
    url: 'https://coffee.blog/kak-vybrat',
    title: 'Как выбрать кофемолку',
    snippet: 'Жерновые модели мелют равномернее. Ножевые дешевле, но греют зерно.',
  },
  { url: 'https://mola.example/blog/uhod', title: 'Наша статья', snippet: 'Страница самого проекта.' },
  { url: 'https://other.site/reyting', title: 'Рейтинг', snippet: 'Топ моделей 2026 года.' },
  { url: 'https://other.site/vtoraya', title: 'Вторая этого же домена', snippet: 'Тоже полезно.' },
  { url: 'https://other.site/tretya', title: 'Третья этого же домена', snippet: 'Уже лишняя.' },
  { url: 'https://first.site/a', title: 'Первый другой домен', snippet: 'Первое предложение. Второе.' },
  { url: 'https://second.site/b', title: 'Ещё один домен', snippet: 'Короткий сниппет.' },
];

const SUGGESTIONS = [
  'как выбрать кофемолку',
  'кофемолка для дома',
  'почему кофемолка греет зерно',
  'жерновая или ножевая кофемолка',
];

function deps(serp: ReturnType<typeof stubSerp>, suggest: ReturnType<typeof stubSuggest>): PipelineDeps {
  return {
    llm: {
      name: 'stub',
      generate: async () => ({ model: 'stub', text: '', usage: { promptTokens: 0, completionTokens: 0, costUsd: 0 } }),
      generateStructured: async (_request, schema) => ({
        model: 'stub',
        text: '',
        usage: { promptTokens: 0, completionTokens: 0, costUsd: 0 },
        object: schema.parse({}),
      }),
    },
    serp,
    suggest,
  };
}

const baseInput = {
  keyword: 'кофемолка для дома',
  ideaTitle: 'Как выбрать кофемолку для дома',
  language: 'ru',
  siteHost: 'mola.example',
};

describe('runResearch', () => {
  it('берёт до пяти источников с разных доменов, исключая сайт проекта', async () => {
    const serp = stubSerp(RESULTS);
    const result = await runResearch(baseInput, deps(serp, stubSuggest(SUGGESTIONS)));

    expect(result.artifact.query).toBe('кофемолка для дома');
    expect(result.artifact.sources.map((source) => source.url)).toEqual([
      'https://coffee.blog/kak-vybrat',
      'https://other.site/reyting',
      'https://other.site/vtoraya',
      'https://first.site/a',
      'https://second.site/b',
    ]);
    expect(result.artifact.sources[0]?.thesis).toBe(
      'Жерновые модели мелют равномернее. Ножевые дешевле, но греют зерно.',
    );
    expect(result.usage).toEqual([]);
    expect(serp.queries).toEqual(['кофемолка для дома']);
  });

  it('оставляет из подсказок вопросительные формулировки', async () => {
    const result = await runResearch(baseInput, deps(stubSerp(RESULTS), stubSuggest(SUGGESTIONS)));

    expect(result.artifact.questions).toEqual([
      'как выбрать кофемолку',
      'почему кофемолка греет зерно',
    ]);
  });

  it('без вопросительных подсказок берёт фразы как есть, а без выдачи падает', async () => {
    const flat = await runResearch(
      baseInput,
      deps(stubSerp(RESULTS), stubSuggest(['кофемолка для дома', 'кофемолка mola'])),
    );
    expect(flat.artifact.questions).toEqual(['кофемолка для дома', 'кофемолка mola']);

    await expect(
      runResearch(baseInput, deps(stubSerp([]), stubSuggest(SUGGESTIONS))),
    ).rejects.toMatchObject({ code: 'external_service_error' });
  });

  it('без ключевики ищет по заголовку идеи, без подсказок — работает дальше', async () => {
    const serp = stubSerp(RESULTS);
    const suggest = stubSuggest([]);
    suggest.suggestions = async () => {
      throw new Error('подсказки недоступны');
    };

    const result = await runResearch(
      { ...baseInput, keyword: undefined },
      deps(serp, suggest as unknown as ReturnType<typeof stubSuggest>),
    );

    expect(result.artifact.query).toBe('Как выбрать кофемолку для дома');
    expect(serp.queries).toEqual(['Как выбрать кофемолку для дома']);
    expect(result.artifact.questions).toEqual([]);
  });

  it('пустой запрос — ошибка валидации, сеть не трогается', async () => {
    const serp = stubSerp(RESULTS);
    await expect(
      runResearch({ ...baseInput, keyword: '   ', ideaTitle: ' ' }, deps(serp, stubSuggest([]))),
    ).rejects.toMatchObject({ code: 'validation_error' });
    expect(serp.queries).toEqual([]);
  });
});
