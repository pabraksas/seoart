import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { runCoverImage } from './coverImage';
import { createLocalStorage } from '../../storage';
import { stubImages } from '../testSupport';
import type { PipelineDeps } from '../types';

/**
 * Шаг `cover-image`: картинка в хранилище, наружу ключ и публичный адрес.
 * Провайдер картинок — заглушка, хранилище — настоящее, но во временном
 * каталоге: так проверяется и вызов провайдера, и реальная запись файла.
 */

let rootDir = '';

beforeAll(async () => {
  rootDir = await mkdtemp(join(tmpdir(), 'seobot-cover-test-'));
});

afterAll(async () => {
  await rm(rootDir, { recursive: true, force: true });
});

function deps(images = stubImages()): PipelineDeps & { images: ReturnType<typeof stubImages> } {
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
    serp: { name: 'stub', search: async () => [] },
    suggest: { name: 'stub', suggestions: async () => [] },
    images,
    storage: createLocalStorage({ rootDir, publicBaseUrl: 'https://cdn.example.test/media' }),
  };
}

const input = {
  headline: 'Как выбрать кофемолку для дома',
  language: 'ru',
  projectId: 'p-1',
  articleSlug: 'kak-vybrat-kofemolku',
  entropy: 'abcd1234',
};

describe('runCoverImage', () => {
  it('сохраняет обложку и возвращает ключ, публичный адрес и размер', async () => {
    const withImages = deps();

    const result = await runCoverImage(input, withImages);

    expect(result.artifact.key).toBe('covers/p-1/kak-vybrat-kofemolku-abcd1234.png');
    expect(result.artifact.url).toBe(
      'https://cdn.example.test/media/covers/p-1/kak-vybrat-kofemolku-abcd1234.png',
    );
    expect(result.artifact.mime).toBe('image/png');
    expect(result.artifact.width).toBe(1536);
    expect(result.artifact.height).toBe(1024);
    expect(result.artifact.model).toBe('stub-image-model');
    expect(withImages.images.prompts[0]).toContain('Как выбрать кофемолку для дома');
    expect(withImages.images.prompts[0]).toContain('без текста');

    const saved = await stat(join(rootDir, 'covers/p-1/kak-vybrat-kofemolku-abcd1234.png'));
    expect(saved.size).toBe(result.artifact.bytes);
  });

  it('именует файл по заголовку, если slug статьи не передан', async () => {
    const result = await runCoverImage({ ...input, entropy: '9f2c1a', articleSlug: undefined }, deps());

    expect(result.artifact.key).toBe('covers/p-1/kak-vybrat-kofemolku-dlya-doma-9f2c1a.png');
  });

  it('без провайдера картинок или хранилища — ошибка конфигурации', async () => {
    const bare = deps();
    const withoutImages: PipelineDeps = { ...bare, images: undefined };
    const withoutStorage: PipelineDeps = { ...bare, storage: undefined };

    await expect(runCoverImage(input, withoutImages)).rejects.toMatchObject({
      code: 'internal_error',
    });
    await expect(runCoverImage(input, withoutStorage)).rejects.toMatchObject({
      code: 'internal_error',
    });
  });
});
