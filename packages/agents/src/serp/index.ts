/**
 * Источники поисковой выдачи и всё, что нужно шагам `research` и `crawl`:
 * Bing (основной), DuckDuckGo (запасной), Google Suggest, sitemap и проверка
 * публичности URL.
 *
 * Разбор (парсеры, проверка адресов) отделён от сети: чистые функции
 * тестируются фикстурами, а запросы уходят только из реализаций провайдеров.
 */

export * from './bing';
export * from './ddg';
export * from './fallback';
export * from './html';
export * from './http';
export * from './sitemap';
export * from './suggest';
export * from './types';
export * from './urlGuard';
