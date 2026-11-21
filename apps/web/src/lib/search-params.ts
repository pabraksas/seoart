/**
 * Параметры строки запроса страниц.
 *
 * App Router отдаёт `searchParams` промисом, а на одно имя вполне может
 * прийтись несколько значений (`?error=a&error=b`) — берём первое, остальное
 * страница всё равно не покажет.
 */

export type SearchParams = Promise<
  Readonly<Record<string, string | string[] | undefined>>
>;

/** Первое значение параметра либо `undefined`, если параметра нет. */
export function param(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}
