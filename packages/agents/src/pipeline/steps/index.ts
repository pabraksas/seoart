/**
 * Шаги пайплайна: по одному файлу на шаг, у каждого — типизированные вход
 * и выход и своя схема проверки результата. Наружу отдаём и функцию шага
 * (`runCrawl`), и собранный шаг (`crawlStep`) — первыми пользуются тесты и
 * ручной перезапуск одного шага, вторым — оркестратор.
 */

export * from './crawl';
export * from './research';
export * from './outline';
export * from './write';
export * from './factCheck';
export * from './internalLinks';
export * from './coverImage';
export * from './meta';
