/**
 * Чистый разбор и проверка полей формы «добавить сайт» (name/url/language).
 *
 * Без БД и сети: роут `/api/projects` принимает JSON, вызывает эту функцию и
 * по результату отвечает 201/400. Здесь же живёт валидация URL — только
 * публичные http/https адреса: схема, длина, отсутствие логина/пароля в
 * строке. Приватные хосты по суффиксу и IP-литералы тоже отбрасываем.
 */

import { checkPublicHttpUrl } from './public-url';

export type ProjectInputLanguage = 'en' | 'ru';

/** Границы длины: короче — опечатка, длиннее — мусор или атака. */
const NAME_MIN_LENGTH = 3;
const NAME_MAX_LENGTH = 80;

export interface ProjectInputValue {
  readonly name: string;
  /** Строка URL в виде, который проверила функция `checkPublicHttpUrl`. */
  readonly url: string;
  readonly language: ProjectInputLanguage;
}

export type ProjectInputResult =
  | { readonly ok: true; readonly value: ProjectInputValue }
  | { readonly ok: false; readonly error: string };

const NAME_ERROR = 'name';
const URL_EMPTY_ERROR = 'url_empty';
const URL_INVALID_ERROR = 'url_invalid';
const LANGUAGE_ERROR = 'language';

/**
 * Разбирает поля формы.
 *
 * Порядок проверок: name → url → language. Ошибка — машинный код из словаря
 * (`dictionary.projects.errors.<code>`): человеческий текст роут подставит
 * по локали, здесь только код.
 */
export function parseProjectInput(input: {
  readonly name?: string;
  readonly url?: string;
  readonly language?: string;
}): ProjectInputResult {
  const name = (input.name ?? '').trim();
  if (name.length < NAME_MIN_LENGTH || name.length > NAME_MAX_LENGTH) {
    return { ok: false, error: NAME_ERROR };
  }

  const url = (input.url ?? '').trim();
  if (url === '') {
    return { ok: false, error: URL_EMPTY_ERROR };
  }
  const guard = checkPublicHttpUrl(url);
  if (!guard.ok) {
    return { ok: false, error: URL_INVALID_ERROR };
  }

  const languageRaw = (input.language ?? '').trim();
  const language = languageRaw === '' ? 'en' : languageRaw;
  if (language !== 'en' && language !== 'ru') {
    return { ok: false, error: LANGUAGE_ERROR };
  }

  return { ok: true, value: { name, url, language } };
}
