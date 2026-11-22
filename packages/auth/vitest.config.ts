import { defineConfig } from 'vitest/config';

/**
 * Тесты пакета: только unit-проверки чистых функций. Сети, базы и почтового
 * транспорта тут нет — тесты должны проходить в чистом контейнере без .env.
 */
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
