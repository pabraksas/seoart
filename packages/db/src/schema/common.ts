import { timestamp } from 'drizzle-orm/pg-core';

/**
 * timestamptz в режиме Date — единственный формат времени в схеме.
 * mode: 'date' указываем явно, чтобы не зависеть от дефолта drizzle.
 */
export function timestamptz(name: string) {
  return timestamp(name, { withTimezone: true, mode: 'date' });
}

/**
 * Пара created_at / updated_at для всех таблиц.
 *
 * Именно функция, а не готовый объект: каждый вызов создаёт новые экземпляры
 * колонок. Один и тот же объект колонки, попадая в несколько таблиц,
 * привязывается к первой из них, и drizzle-kit начинает путать имена.
 */
export function timestamps() {
  return {
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at')
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  };
}
