/**
 * Общий пакет провайдеров и шагов пайплайна.
 *
 * Здесь живут внешние миры: почта, языковые модели, поисковая выдача,
 * генерация картинок и файловое хранилище. Ни один провайдер не пишет в базу
 * и не знает про Project/Article: он получает данные, а учёт и сохранение
 * делает шаг пайплайна. Шаги (`crawl`, `research`, `write`, …) добавляются
 * поверх этих провайдеров.
 */

export * from './images';
export * from './ideation';
export * from './llm';
export * from './mail';
export * from './pipeline';
export * from './serp';
export * from './storage';
