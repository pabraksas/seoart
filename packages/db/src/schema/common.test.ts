import { getTableName, getTableColumns } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { accounts } from './accounts';
import { timestamps } from './common';

/**
 * Проверяем построитель пар created_at/updated_at на реальной таблице:
 * свободный билдер колонок (до привязки к таблице) имён ещё не знает,
 * поэтому смотрим результат через публичный API drizzle.
 */
describe('timestamps', () => {
  it('даёт паре created_at / updated_at snake_case имена, NOT NULL и default', () => {
    const columns = getTableColumns(accounts);

    expect(getTableName(accounts)).toBe('accounts');
    expect(columns.createdAt.name).toBe('created_at');
    expect(columns.updatedAt.name).toBe('updated_at');

    for (const column of [columns.createdAt, columns.updatedAt]) {
      expect(column.notNull).toBe(true);
      expect(column.hasDefault).toBe(true);
      // mode: 'date' — время везде отдаём объектом Date, а не строкой.
      expect(column.dataType).toBe('date');
    }
  });

  it('каждый вызов создаёт новые экземпляры колонок', () => {
    // Иначе drizzle привяжет один и тот же объект колонки к первой таблице
    // и drizzle-kit начнёт путать имена между таблицами (см. common.ts).
    const first = timestamps();
    const second = timestamps();

    expect(first.createdAt).not.toBe(second.createdAt);
    expect(first.updatedAt).not.toBe(second.updatedAt);
  });
});
