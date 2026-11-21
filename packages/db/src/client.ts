import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

/**
 * Тип подключённой базы: drizzle поверх postgres.js со всей схемой.
 * Выводится из createDb, поэтому аннотацию возврата у createDb писать
 * нельзя — получится циклическая ссылка.
 */
export type Db = ReturnType<typeof createDb>;

/**
 * Подключение к базе по URL.
 * Вызывать один раз на процесс: пул соединений держит клиент postgres.js.
 */
export function createDb(url: string) {
  const client = postgres(url);
  return drizzle(client, { schema });
}

let singleton: Db | undefined;

/**
 * Отложенный синглтон подключения для web и worker: база появляется только
 * при первом обращении и только если задан DATABASE_URL.
 */
export function getDb(): Db {
  if (singleton !== undefined) {
    return singleton;
  }

  const url = process.env.DATABASE_URL;
  if (url === undefined || url === '') {
    throw new Error(
      'DATABASE_URL не задан: подключите .env (например postgres://seobot:seobot_dev_password@postgres:5432/seobot)',
    );
  }

  singleton = createDb(url);
  return singleton;
}
