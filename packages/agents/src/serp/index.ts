/**
 * Источники поисковой выдачи и всё, что нужно шагам `research` и `crawl`:
 * DuckDuckGo, Google Suggest, sitemap и проверка публичности URL.
 *
 * Разбор (парсеры, проверка адресов) отделён от сети: чистые функции
 * тестируются фикстурами, а запросы уходят только из реализаций провайдеров.
 */

export * from './ddg';
export * from './html';
export * from './http';
export * from './sitemap';
export * from './suggest';
export * from './types';
export * from './urlGuard';
