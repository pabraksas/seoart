import { defineConfig } from 'vitest/config';

/**
 * Тесты пакета: только unit-проверки чистых функций. Реального подключения к
 * Postgres тут нет — проверяем построители колонок и перечисления схемы.
 */
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
