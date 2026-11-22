import { defineConfig } from 'vitest/config';

/**
 * Тесты воркера: формы задач и обработчики. Redis в тестах не поднимаем —
 * проверяем то, что не требует соединения (имена очередей, паузы повторов,
 * обработчик ping).
 */
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
