/**
 * Чистая логика Link Hub: список страниц сайта, на которые агент ставит
 * внутренние ссылки, и по которым можно отдавать внешние ссылки.
 *
 * Без БД и сети: роуты `/api/linkhub*` и страница `/app/linkhub` вызывают эти
 * функции и сами решают, чем ответить (код ошибки — строкой, человеческий
 * текст берёт словарь `linkhub-copy`).
 *
 * `path` — ключ дедупликации в базе (`project_id + path`), поэтому правила
 * нормализации здесь единственные для ручного ввода и импорта из краула:
 * путь без флага, с одним ведущим слэшем, без двойных слэшей и без завершающего
 * слэша (кроме корня). Иначе `/about` и `/about/` поселились бы двумя строками.
 */

import { checkPublicHttpUrl } from './public-url';

/** Длина title: crawl-заголовки бывают длинными, обрезаем, а не выбрасываем. */
export const TITLE_MAX_LENGTH = 200;

/** Описание страницы: оно необязательное, но мусора не пускать. */
export const DESCRIPTION_MAX_LENGTH = 500;

/** Сколько страниц за раз поднимает «Import from crawl» (краул держит ~40). */
export const IMPORT_MAX_PAGES = 500;

/** Откуда взялась страница — совпадает с перечислением `link_hub_source`. */
export type LinkHubSource = 'sitemap' | 'gsc' | 'manual';

export const LINK_HUB_SOURCES: readonly LinkHubSource[] = ['sitemap', 'gsc', 'manual'];

/** Страница Link Hub в том виде, как её отдаёт API и рисует таблица. */
export interface LinkHubPage {
  readonly id: string;
  readonly url: string;
  readonly path: string;
  readonly title: string | null;
  readonly description: string | null;
  readonly enabled: boolean;
  readonly isKey: boolean;
  readonly dofollow: boolean;
  readonly source: LinkHubSource;
}

/** Значения для INSERT в `link_hub_pages` (project_id и id добавляет роут). */
export interface LinkHubDraft {
  readonly url: string;
  readonly path: string;
  readonly title: string | null;
  readonly description: string | null;
  /** Новая страница сразу доступна: выключать лишнее проще, чем включать. */
  readonly enabled: boolean;
  readonly isKey: boolean;
  readonly dofollow: boolean;
  readonly source: LinkHubSource;
}

/** Страница из `project_pages` в том виде, как её читает роут импорта. */
export interface CrawlPageRow {
  readonly url: string;
  readonly path: string | null;
  readonly title: string | null;
  readonly description: string | null;
  readonly isKey: boolean;
}

/** Отказ принять URL; код — ключ словаря `linkhub-copy.errors`. */
export type UrlRejection = 'url_empty' | 'url_invalid' | 'url_private';

export type UrlVerdict =
  | { readonly ok: true; readonly url: string; readonly path: string }
  | { readonly ok: false; readonly error: UrlRejection };

/** Служебные схемы: их пользователь вводит по ошибке, а не по делу. */
const ABSOLUTE_RE = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//;

/** Двойные слэши в пути — опечатка или след склейки адресов: `/a//b` → `/a/b`. */
function collapseSlashes(value: string): string {
  return value.replace(/\/{2,}/g, '/');
}

/** Строка → title по правилам Link Hub: обрезать, пустое — в `null`. */
export function cleanTitle(title: string | null | undefined): string | null {
  const trimmed = (title ?? '').trim();
  if (trimmed === '') {
    return null;
  }
  return trimmed.slice(0, TITLE_MAX_LENGTH);
}

/** Строка → description по тем же правилам, что и title. */
export function cleanDescription(description: string | null | undefined): string | null {
  const trimmed = (description ?? '').trim();
  if (trimmed === '') {
    return null;
  }
  return trimmed.slice(0, DESCRIPTION_MAX_LENGTH);
}

/**
 * Путь страницы — канонический ключ дедупликации.
 *
 * Принимаем и полный URL (`https://site.io/a/b?x=1#h`), и путь (`a/b`):
 * схему, хост и `#фрагмент` выбрасываем, query оставляем (со страницей с
 * `?` он различается), добавляем ведущий слэш, схлопываем двойные и убираем
 * завершающий, кроме корня. Пустой вход — корень `/`.
 */
export function normalizePath(raw: string): string {
  const trimmed = (raw ?? '').trim();
  if (trimmed === '') {
    return '/';
  }

  let candidate = trimmed;
  if (ABSOLUTE_RE.test(candidate)) {
    try {
      const parsed = new URL(candidate);
      candidate = `${parsed.pathname}${parsed.search}`;
    } catch {
      // Разобрать не удалось — считаем вход путём и чистим ниже.
    }
  }

  const hashIndex = candidate.indexOf('#');
  if (hashIndex !== -1) {
    candidate = candidate.slice(0, hashIndex);
  }

  candidate = collapseSlashes(candidate);
  if (!candidate.startsWith('/')) {
    candidate = `/${candidate}`;
  }
  if (candidate.length > 1) {
    // Завершающий слэш не значим: '/about/' и '/about' — одна страница.
    candidate = candidate.replace(/\/+$/, '');
  }
  return candidate === '' ? '/' : candidate;
}

/** Глубина пути: корень — 0, `/a` — 1, `/a/b` — 2; query не считается. */
export function pathDepth(path: string): number {
  const pathname = path.split('?')[0] ?? '';
  return pathname.split('/').filter((segment) => segment !== '').length;
}

/**
 * Проверка пользовательского URL для ручного добавления.
 *
 * Только http/https, длина в разумных пределах, без логина/пароля и без
 * приватных хостов (`localhost`, `10.x`, `192.168.x`, `.local`) — правила
 * держит `checkPublicHttpUrl`, здесь лишь переводим её отказ в коды словаря.
 * Успех несёт и путь: он же ключ строки в таблице.
 */
export function validateUrl(raw: string): UrlVerdict {
  const trimmed = (raw ?? '').trim();
  if (trimmed === '') {
    return { ok: false, error: 'url_empty' };
  }

  const guard = checkPublicHttpUrl(trimmed);
  if (guard.ok) {
    const url = guard.url.toString();
    return { ok: true, url, path: normalizePath(url) };
  }
  if (guard.reason === 'private_address') {
    return { ok: false, error: 'url_private' };
  }
  // empty / too_long / malformed / unsupported_scheme / credentials / missing_host
  return { ok: false, error: 'url_invalid' };
}

/**
 * Страница краула → строка Link Hub.
 *
 * Внутренняя страница сайта становится целью ссылки включённой и dofollow:
 * лишнее пользователь выключает сам, а не включает нужное по одной. `source` —
 * 'sitemap': краул находит страницы по sitemap и по ссылкам на сайте,
 * отдельного значения 'crawl' в перечислении `link_hub_source` нет.
 *
 * `null` — если из строки нечего взять: нет ни url, ни path.
 */
export function fromCrawlPage(row: CrawlPageRow): LinkHubDraft | null {
  const url = (row.url ?? '').trim();
  const pathRaw = (row.path ?? '').trim();
  if (url === '' && pathRaw === '') {
    return null;
  }

  const path = normalizePath(pathRaw !== '' ? pathRaw : url);
  return {
    url: url !== '' ? url : path,
    path,
    title: cleanTitle(row.title),
    description: cleanDescription(row.description),
    isKey: row.isKey,
    enabled: true,
    dofollow: true,
    source: 'sitemap',
  };
}

/**
 * Необязательное строковое поле: `null`/`undefined` → `null` (поля нет),
 * строка → она сама, всё остальное → `undefined` — сигнал «поле битое».
 */
function optionalString(value: unknown): string | null | undefined {
  if (value === undefined || value === null) {
    return null;
  }
  return typeof value === 'string' ? value : undefined;
}

/**
 * Валидация тела POST /api/linkhub.
 *
 * Ошибка — машинный код (`url_empty` | `url_invalid` | `url_private` |
 * `title` | `description` | `is_key` | `dofollow`): роут по нему подбирает
 * статус и текст словаря.
 */
export function parseCreatePage(body: {
  readonly url?: unknown;
  readonly title?: unknown;
  readonly description?: unknown;
  readonly isKey?: unknown;
  readonly dofollow?: unknown;
}):
  | { readonly ok: true; readonly value: LinkHubDraft }
  | {
      readonly ok: false;
      readonly error: UrlRejection | 'title' | 'description' | 'is_key' | 'dofollow';
    } {
  const urlRaw = typeof body.url === 'string' ? body.url : '';
  const verdict = validateUrl(urlRaw);
  if (!verdict.ok) {
    return { ok: false, error: verdict.error };
  }

  const title = optionalString(body.title);
  if (title === undefined || (title !== null && title.length > TITLE_MAX_LENGTH)) {
    return { ok: false, error: 'title' };
  }

  const description = optionalString(body.description);
  if (description === undefined || (description !== null && description.length > DESCRIPTION_MAX_LENGTH)) {
    return { ok: false, error: 'description' };
  }

  const isKey = body.isKey ?? false;
  if (typeof isKey !== 'boolean') {
    return { ok: false, error: 'is_key' };
  }

  const dofollow = body.dofollow ?? true;
  if (typeof dofollow !== 'boolean') {
    return { ok: false, error: 'dofollow' };
  }

  return {
    ok: true,
    value: {
      url: verdict.url,
      path: verdict.path,
      title: cleanTitle(title),
      description: cleanDescription(description),
      enabled: true,
      isKey,
      dofollow,
      source: 'manual',
    },
  };
}

/**
 * Title из PATCH: `'unset'` — поле не присылали, `null` — очистить
 * (прислан `null` или пустая строка), иначе обрезанное значение.
 * `undefined` — поле прислано, но битое: слишком длинное или не строка.
 */
function parseTitlePatch(value: unknown): string | null | 'unset' | undefined {
  if (value === undefined) {
    return 'unset';
  }
  if (value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }
  return trimmed.length > TITLE_MAX_LENGTH ? undefined : trimmed;
}

/**
 * Валидация тела PATCH /api/linkhub/[id]: enabled / dofollow / title / is_key.
 *
 * Все поля необязательные, но каждый присланный обязан быть валидным.
 * `null` в `value` — поле не присылали; в `title` отдельный `'unset'`, чтобы
 * отличить «очистить заголовок» (прислан `null`) от «не трогай».
 */
export type PagePatch =
  | {
      readonly ok: true;
      readonly value: {
        readonly enabled: boolean | null;
        readonly dofollow: boolean | null;
        readonly isKey: boolean | null;
        readonly title: string | null | 'unset';
      };
    }
  | { readonly ok: false; readonly error: 'enabled' | 'dofollow' | 'is_key' | 'title' };

export function parseUpdatePage(body: {
  readonly enabled?: unknown;
  readonly dofollow?: unknown;
  readonly isKey?: unknown;
  readonly title?: unknown;
}): PagePatch {
  const flags: ReadonlyArray<['enabled' | 'dofollow' | 'is_key', unknown]> = [
    ['enabled', body.enabled],
    ['dofollow', body.dofollow],
    ['is_key', body.isKey],
  ];

  const parsed: Record<'enabled' | 'dofollow' | 'is_key', boolean | null> = {
    enabled: null,
    dofollow: null,
    is_key: null,
  };
  for (const [code, value] of flags) {
    if (value === undefined) {
      continue;
    }
    if (typeof value !== 'boolean') {
      return { ok: false, error: code };
    }
    parsed[code] = value;
  }

  const title = parseTitlePatch(body.title);
  if (title === undefined) {
    return { ok: false, error: 'title' };
  }

  return {
    ok: true,
    value: {
      enabled: parsed.enabled,
      dofollow: parsed.dofollow,
      isKey: parsed.is_key,
      title,
    },
  };
}

/**
 * Порядок строк в таблице: ключевые первыми, внутри — включённые, затем по
 * глубине пути (корень и разделы раньше статей) и лексикографически.
 *
 * Входной массив не мутируется.
 */
export function sortPages(pages: readonly LinkHubPage[]): LinkHubPage[] {
  return [...pages].sort((a, b) => {
    if (a.isKey !== b.isKey) {
      return a.isKey ? -1 : 1;
    }
    if (a.enabled !== b.enabled) {
      return a.enabled ? -1 : 1;
    }
    const depth = pathDepth(a.path) - pathDepth(b.path);
    if (depth !== 0) {
      return depth;
    }
    return a.path.localeCompare(b.path);
  });
}

/** Считает значения словаря источника; чужое значение — 'manual'. */
export function normalizeSource(source: string | null | undefined): LinkHubSource {
  return LINK_HUB_SOURCES.includes(source as LinkHubSource)
    ? (source as LinkHubSource)
    : 'manual';
}
