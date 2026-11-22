import { describe, expect, it } from 'vitest';

import {
  anchorFromTitle,
  anchorPattern,
  appendSourcesSection,
  buildInternalTargets,
  insertLinks,
  sourcesHeading,
} from './internalLinks';

/**
 * Вставка ссылок. Проверяем главное: разметка не должна ломаться, ссылка
 * не должна попадать в код, в существующую ссылку и в заголовок, и статья
 * не должна ссылаться сама на себя.
 */

const CATALOG = 'https://mola.example/catalog';

describe('anchorPattern', () => {
  it('находит слово по основанию, игнорируя регистр и окончания', () => {
    const pattern = anchorPattern('Кофемолки');
    const matched = 'Брать КОФЕМОЛКУ в дар'.match(pattern ?? /никак/u);
    expect(matched?.[0]).toBe('КОФЕМОЛКУ');
  });

  it('не строит шаблон из служебного слова', () => {
    expect(anchorPattern('как')).toBeUndefined();
    expect(anchorPattern('the')).toBeUndefined();
  });
});

describe('insertLinks', () => {
  it('вставляет первую подходящую находку вне заголовков', () => {
    const markdown = '# Кофемолки Mola\n\nМы собрали кофемолки для дома.\n';
    const result = insertLinks(markdown, {
      targets: [{ url: CATALOG, anchor: 'Кофемолки', kind: 'internal' }],
    });

    expect(result.markdown).toBe(
      '# Кофемолки Mola\n\nМы собрали [кофемолки](https://mola.example/catalog) для дома.\n',
    );
    expect(result.links).toEqual([{ url: CATALOG, anchor: 'кофемолки', kind: 'internal' }]);
  });

  it('пропускает уже ссылкающийся текст и инлайн-код', () => {
    const result = insertLinks('[кофемолки](https://old.example) и кофемолки снова.\n', {
      targets: [{ url: CATALOG, anchor: 'Кофемолки', kind: 'internal' }],
    });
    expect(result.markdown).toBe(
      '[кофемолки](https://old.example) и [кофемолки](https://mola.example/catalog) снова.\n',
    );

    const withCode = insertLinks('Формат `кофемолки` и кофемолки в тексте.\n', {
      targets: [{ url: CATALOG, anchor: 'Кофемолки', kind: 'internal' }],
    });
    expect(withCode.markdown).toBe(
      'Формат `кофемолки` и [кофемолки](https://mola.example/catalog) в тексте.\n',
    );
  });

  it('не трогает содержимое блока кода', () => {
    const result = insertLinks('```\nкофемолки\n```\n\nкофемолки вне блока.\n', {
      targets: [{ url: CATALOG, anchor: 'Кофемолки', kind: 'internal' }],
    });
    expect(result.markdown).toBe('```\nкофемолки\n```\n\n[кофемолки](https://mola.example/catalog) вне блока.\n');
  });

  it('ставит не больше одной ссылки на цель и уважает maxLinks', () => {
    const twice = insertLinks('кофемолки и кофемолки.\n', {
      targets: [{ url: CATALOG, anchor: 'Кофемолки', kind: 'internal' }],
    });
    expect(twice.links).toHaveLength(1);

    const limited = insertLinks('кофемолки, жернова и помол.\n', {
      targets: [
        { url: CATALOG, anchor: 'Кофемолки', kind: 'internal' },
        { url: 'https://mola.example/zhernova', anchor: 'Жернова', kind: 'internal' },
      ],
      maxLinks: 1,
    });
    expect(limited.links).toHaveLength(1);
  });

  it('не ссылается на тот же URL повторно и не ломает таблицу', () => {
    const table = '| Помол | Кофемолки |\n| --- | --- |\n| Тонкий | кофемолки |\n';
    const result = insertLinks(table, {
      targets: [{ url: CATALOG, anchor: 'Кофемолки', kind: 'internal' }],
    });
    expect(result.links).toHaveLength(1);
    expect(result.markdown).toContain('| Помол | [Кофемолки](https://mola.example/catalog) |');
  });
});

describe('buildInternalTargets', () => {
  const pages = [
    { url: 'https://mola.example/', path: '/', title: 'Mola — кофемолки', isKey: true },
    { url: 'https://mola.example/catalog', path: '/catalog', title: 'Каталог кофемолок', isKey: true },
    {
      url: 'https://mola.example/blog/kofemolka-dlya-doma',
      path: '/blog/kofemolka-dlya-doma',
      title: 'Кофемолка для дома',
      isKey: false,
    },
  ];

  it('исключает саму статью, ключевые страницы ставит вперёд', () => {
    const targets = buildInternalTargets({
      pages,
      siteUrl: 'https://mola.example/',
      selfPath: '/blog/kofemolka-dlya-doma',
    });

    expect(targets.map((target) => target.url)).toEqual([
      'https://mola.example/',
      'https://mola.example/catalog',
    ]);
    expect(targets.some((target) => target.url.includes('kofemolka-dlya-doma'))).toBe(false);
    expect(targets[1]?.anchor).toBe('Каталог кофемолок');
  });

  it('строит адреса связанных статей от каталога блога и не берёт свой slug', () => {
    const targets = buildInternalTargets({
      pages: [],
      relatedArticles: [
        { slug: 'uhod-za-zhernami', title: 'Уход за жерновами' },
        { slug: 'kofemolka-dlya-doma', title: 'Кофемолка для дома' },
      ],
      siteUrl: 'https://mola.example/',
      blogBasePath: '/blog',
      selfPath: '/blog/kofemolka-dlya-doma',
    });

    expect(targets).toEqual([{ url: 'https://mola.example/blog/uhod-za-zhernami', anchor: 'Уход за жерновами', kind: 'internal' }]);
  });

  it('берёт заголовок без бренда и слова из пути, когда заголовка нет', () => {
    expect(anchorFromTitle('Mola — кофемолки для дома')).toBe('Mola');
    const targets = buildInternalTargets({
      pages: [{ url: 'https://mola.example/zhernova', path: '/zhernova', isKey: true }],
      siteUrl: 'https://mola.example/',
    });
    expect(targets[0]?.anchor).toBe('zhernova');
  });
});

describe('appendSourcesSection и заголовок блока', () => {
  it('дописывает блок источников один раз', () => {
    const first = appendSourcesSection(
      'Текст статьи.\n',
      [{ url: 'https://a.example/x', title: 'Источник X' }],
      'Источники',
    );
    expect(first.added).toBe(true);
    expect(first.markdown).toBe('Текст статьи.\n\n## Источники\n\n- [Источник X](https://a.example/x)\n');

    const second = appendSourcesSection(
      first.markdown,
      [{ url: 'https://b.example/y', title: 'Источник Y' }],
      'Источники',
    );
    expect(second.added).toBe(false);
    expect(second.markdown).toBe(first.markdown);
  });

  it('не добавляет пустой блок и подбирает заголовок по языку', () => {
    expect(appendSourcesSection('Текст.', [], 'Источники').added).toBe(false);
    expect(sourcesHeading('ru')).toBe('Источники');
    expect(sourcesHeading('en')).toBe('Sources');
    expect(sourcesHeading('de')).toBe('Quellen');
    expect(sourcesHeading('sw')).toBe('Sources');
  });
});
