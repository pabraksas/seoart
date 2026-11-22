import { defineConfig } from 'vitest/config';

/**
 * Тесты приложения: только чистые функции из `src/lib` (разбор параметров
 * строки запроса, словари). Компоненты и роуты тут не тестируем — им нужны
 * jsdom и контекст Next.js, это появится вместе с интеграционными тестами.
 *
 * Расширение `.mts`: в apps/web нет `"type": "module"` (Next.js собирается
 * сам), а Vite читает `.ts` конфиг как CommonJS и ругается на `import`.
 */
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
