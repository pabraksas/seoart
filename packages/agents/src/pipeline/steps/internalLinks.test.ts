import { describe, expect, it } from 'vitest';

import { runInternalLinks } from './internalLinks';
import type { CrawledPage, Citation, ResearchSource } from '../artifacts';
import type { PipelineDeps } from '../types';

/**
 * Шаг `internal-links`: перелинковка и блок источников. Проверяем на живом
 * примере статьи: внутренняя ссылка вставлена, на саму себя — нет, блок
 * «Источники» добавлен один раз, markdown не испорчен.
 */

const PAGES: CrawledPage[] = [
  { url: 'https://mola.example/catalog', path: '/catalog', title: 'Каталог кофемолок', isKey: true },
  {
    url: 'https://mola.example/blog/kak-vybrat',
    path: '/blog/kak-vybrat',
    title: 'Как выбрать кофемолку',
    isKey: false,
  },
];

const CITATIONS: Citation[] = [
  { url: 'https://coffee.blog/kak-vybrat', quote: 'Жерновые модели мелют равномернее.' },
];

const SOURCES: ResearchSource[] = [
  {
    url: 'https://coffee.blog/kak-vybrat',
    title: 'Как выбрать кофемолку',
    snippet: 'Жерновые модели мелют равномернее.',
    thesis: 'Жерновые модели мелют равномернее.',
  },
];

const MARKDOWN = [
  '## Выбор помольной системы',
  '',
  'Мы собрали кофемолки для дома: смотрите каталог кофемолок перед покупкой.',
  '',
  '```',
  'каталог кофемолок — это не ссылка в блоке кода',
  '```',
  '',
].join('\n');

const deps: PipelineDeps = {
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
  serp: { name: 'stub', search: async () => [] },
  suggest: { name: 'stub', suggestions: async () => [] },
};

const baseInput = {
  language: 'ru',
  markdown: MARKDOWN,
  pages: PAGES,
  citations: CITATIONS,
  sources: SOURCES,
  siteUrl: 'https://mola.example',
  selfPath: '/blog/kak-vybrat',
};

describe('runInternalLinks', () => {
  it('вставляет внутреннюю ссылку, добавляет источники и не ссылается на себя', async () => {
    const result = await runInternalLinks(baseInput, deps);
    const { markdown, links, sourcesSectionAdded } = result.artifact;

    expect(markdown).toContain('[каталог кофемолок](https://mola.example/catalog)');
    expect(markdown).toContain('## Источники');
    expect(markdown).toContain('- [Как выбрать кофемолку](https://coffee.blog/kak-vybrat)');
    expect(markdown).toContain('каталог кофемолок — это не ссылка в блоке кода');
    expect(markdown).not.toContain('(https://mola.example/blog/kak-vybrat)');
    expect(sourcesSectionAdded).toBe(true);

    expect(links.map((link) => link.kind)).toEqual(['internal', 'external']);
    expect(result.usage).toEqual([]);
  });

  it('не добавляет второй блок источников, если он уже есть', async () => {
    const withSources = `${MARKDOWN}\n## Источники\n\n- [Уже есть](https://coffee.blog/kak-vybrat)\n`;
    const result = await runInternalLinks({ ...baseInput, markdown: withSources }, deps);

    expect(result.artifact.sourcesSectionAdded).toBe(false);
    expect(result.artifact.markdown.match(/## Источники/g) ?? []).toHaveLength(1);
  });

  it('без страниц проекта остаются только внешние ссылки', async () => {
    const result = await runInternalLinks({ ...baseInput, pages: [] }, deps);

    expect(result.artifact.links.map((link) => link.kind)).toEqual(['external']);
  });

  it('учитывает связанные статьи проекта', async () => {
    const result = await runInternalLinks(
      {
        ...baseInput,
        pages: [],
        markdown: `## Уход

Про уход за жерновами мы писали отдельно: чистите жернова раз в месяц сухой щёткой,
не мойте корпус под струёй воды и меняйте уплотнитель, если он задубел. Регулярный
уход продлевает срок службы кофемолки и сохраняет вкус напитка постоянным.
`,
        relatedArticles: [{ slug: 'uhod-za-zhernami', title: 'Уход за жерновами' }],
      },
      deps,
    );

    expect(result.artifact.markdown).toContain(
      'Про [уход за жерновами](https://mola.example/blog/uhod-za-zhernami) мы писали отдельно:',
    );
  });
});
