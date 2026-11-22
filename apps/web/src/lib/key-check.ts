/**
 * Проверка ключа публичного API (кнопка «Check connection» в /app/settings).
 *
 * Путь проверки — `GET ${APP_URL}/api/v1/articles?limit=1`: минимум статей,
 * максимум информации: 200 — ключ работает, 401 — ключ неверен, 400/500 —
 * проблема на стороне запроса. Чистые функции: URL строится и ответ разбирается
 * без сети, поэтому покрыты юнит-тестами.
 */

/** Путь к списку статей в публичном API. */
export const CHECK_PATH = '/api/v1/articles';

/**
 * URL проверки ключа по базе приложения.
 *
 * База без завершающего слэша (`http://localhost:3000/` →
 * `http://localhost:3000`), чтобы не получалось «//api/...».
 */
export function buildCheckUrl(appBase: string): string {
  const base = appBase.trim().replace(/\/+$/, '');
  return `${base}${CHECK_PATH}?limit=1`;
}

/** Ответ успешной проверки: ключ рабочий, вот сколько видимых статей. */
export type CheckOk = { ok: true; articles: number };

/** Ответ неудачной проверки: `error` — код ошибки API, а не текст с ключом. */
export type CheckFail = { ok: false; error: string };

/** Результат разбора ответа проверки. */
export type CheckResult = CheckOk | CheckFail;

/**
 * Разобрать JSON ответа `GET /api/v1/articles?limit=1`.
 *
 * Ключ нигде не передаём и не возвращаем: в ответе API его по контракту нет,
 * а здесь мы просто не трогаем ничего, кроме `articles` и `error`.
 */
export function parseCheckResponse(
  status: number,
  body: unknown,
): { result: CheckResult; httpStatus: number } {
  // 200 — успешный ответ: считаем статьи, если массив не пришёл.
  if (status === 200) {
    const record = typeof body === 'object' && body !== null ? body as Record<string, unknown> : {};
    const articles = Array.isArray(record.articles) ? record.articles.length : 0;
    return { result: { ok: true, articles }, httpStatus: 200 };
  }

  // Ошибки: 401 — невалидный ключ, 400 — битый запрос, остальное — внутреннее.
  const record = typeof body === 'object' && body !== null ? body as Record<string, unknown> : {};
  const error = typeof record.error === 'string' ? record.error : 'unknown';
  return { result: { ok: false, error }, httpStatus: status };
}
