/**
 * Чистая логика Headlines — заголовки будущих статей, которые задаёт человек
 * сам (кабинет `/app/headlines`) или присылает его система через API с ключом,
 * в том числе на отложенную дату (`scheduledFor`).
 *
 * Без БД и сети: роуты `/api/headlines*` и страница `/app/headlines` вызывают
 * эти функции и сами решают, чем ответить (код отказа — строкой, человеческий
 * текст берёт словарь `headline-copy`).
 *
 * Почему вся валидация собрана здесь: одни и те же правила должны работать и
 * для ручного ввода в форме, и для чужой системы в `/api/headlines/api`, и для
 * редактирования, — иначе API начал бы принимать то, что форма отвергает.
 */

/** Границы заголовка: короче — обрывок фразы, длиннее — не влезает ни в H1, ни в сниппет. */
export const TITLE_MIN_LENGTH = 5;
export const TITLE_MAX_LENGTH = 200;

/** Угол подачи (бриф «под каким углом писать»): 1000 символов с запасом, дальше уже статья. */
export const ANGLE_MAX_LENGTH = 1000;

/**
 * Насколько «уже прошедшей» допустима отложенная дата: часы браузера и сервера
 * расходятся на секунды-минуты, и дата «через минуту», приехавшая чуть позже,
 * стала бы отказом.
 */
export const SCHEDULE_TOLERANCE_MS = 60_000;

/** Одна сутка — порог подписи «в ближайшие сутки» в таблице. */
export const SOON_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Откуда взят заголовок — совпадает с перечислением `headline_source`. */
export type HeadlineSource = 'manual' | 'api' | 'generated';

export const HEADLINE_SOURCES: readonly HeadlineSource[] = ['manual', 'api', 'generated'];

/** Судьба заголовка — совпадает с перечислением `headline_status`. */
export type HeadlineStatus = 'planned' | 'used' | 'skipped';

export const HEADLINE_STATUSES: readonly HeadlineStatus[] = ['planned', 'used', 'skipped'];

/** Заголовок в том виде, как его отдаёт API и рисует таблица. */
export interface Headline {
  readonly id: string;
  readonly projectId: string;
  /** Заполняется только в режиме «все проекты»: в списке нужно подписать проект. */
  readonly projectName: string | null;
  readonly title: string;
  readonly angle: string | null;
  readonly source: HeadlineSource;
  readonly status: HeadlineStatus;
  /** ISO-метка, когда заголовок должен стать статьёй; `null` — «когда получится». */
  readonly scheduledFor: string | null;
  readonly createdAt: string;
}

/** Значения для INSERT в `headlines` (id добавляет роут). */
export interface HeadlineDraft {
  readonly projectId: string;
  readonly title: string;
  readonly angle: string | null;
  readonly scheduledFor: string | null;
  readonly source: HeadlineSource;
  readonly status: HeadlineStatus;
}

/** Отказ принять заголовок; код — ключ словаря `headline-copy.errors`. */
export type HeadlineRejection =
  | 'project'
  | 'title_empty'
  | 'title_short'
  | 'title_long'
  | 'angle'
  | 'scheduled_for_invalid'
  | 'scheduled_for_past'
  | 'status';

/** `undefined` в разборе поля означает «поле прислано, но битое». */
type Broken = undefined;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Это uuid? Параметры и пути API живут на строках, поэтому проверка ручная. */
export function isUuid(value: string | null | undefined): boolean {
  if (value === null || value === undefined) {
    return false;
  }
  return UUID_RE.test(value);
}

/**
 * Заголовок «как задуман»: лишние пробелы и переводы строк сворачиваются в
 * один пробел.
 *
 * Один и тот же текст, вставленный из редактора с переносами, не должен
 * считаться другим заголовком — он и в списке выглядел бы дважды.
 */
export function normalizeTitle(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\s+/gu, ' ').trim();
}

export type TitleVerdict =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly error: 'title_empty' | 'title_short' | 'title_long' };

/**
 * Заголовок пользователя → значение для записи.
 *
 * `title_empty` — строки нет вообще, `title_short` — меньше TITLE_MIN_LENGTH
 * («ок»), `title_long` — больше TITLE_MAX_LENGTH. Обрезать заголовок молча
 * нельзя: пользователь увидит в списке не свой текст.
 */
export function validateTitle(raw: string | null | undefined): TitleVerdict {
  const title = normalizeTitle(raw);
  if (title === '') {
    return { ok: false, error: 'title_empty' };
  }
  if (title.length < TITLE_MIN_LENGTH) {
    return { ok: false, error: 'title_short' };
  }
  if (title.length > TITLE_MAX_LENGTH) {
    return { ok: false, error: 'title_long' };
  }
  return { ok: true, value: title };
}

/**
 * Угол подачи → значение для записи.
 *
 * Пустое поле и поле, которого не прислали, — `null`. Не строка или слишком
 * длинный текст — `undefined`: роут отвечает 400 с кодом `angle`.
 */
export function parseAngle(value: unknown): string | null | Broken {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    return undefined;
  }
  const angle = value.replace(/\s+/gu, ' ').trim();
  if (angle === '') {
    return null;
  }
  return angle.length > ANGLE_MAX_LENGTH ? undefined : angle;
}

/** Разбор отложенной даты: ISO-метка или `null` («без даты»). */
export type ScheduledVerdict =
  | { readonly ok: true; readonly value: string | null }
  | { readonly ok: false; readonly error: 'scheduled_for_invalid' | 'scheduled_for_past' };

/**
 * `scheduledFor` → ISO-метка или `null`.
 *
 * Принимаем ISO 8601 (`2026-12-01T09:00:00Z`, `2026-12-01T09:00`, дату
 * `2026-12-01`) и приводим к UTC с `Z`, чтобы в списке и в ответах API был
 * один формат. Пустая строка, `null` и отсутствие поля — `null`: заголовок
 * «на когда получится». Мусор → `scheduled_for_invalid`, прошедшее время →
 * `scheduled_for_past` с учётом допуска часов.
 */
export function parseScheduledFor(value: unknown, now: Date): ScheduledVerdict {
  if (value === undefined || value === null) {
    return { ok: true, value: null };
  }
  if (typeof value !== 'string') {
    return { ok: false, error: 'scheduled_for_invalid' };
  }

  const raw = value.trim();
  if (raw === '') {
    return { ok: true, value: null };
  }

  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) {
    return { ok: false, error: 'scheduled_for_invalid' };
  }
  if (ms + SCHEDULE_TOLERANCE_MS < now.getTime()) {
    return { ok: false, error: 'scheduled_for_past' };
  }
  return { ok: true, value: new Date(ms).toISOString() };
}

/** Поля создания из тела запроса: проект и источник назначает роут. */
export type HeadlineFields = Pick<HeadlineDraft, 'title' | 'angle' | 'scheduledFor'>;

/**
 * Валидация тела POST `/api/headlines` и `/api/headlines/api`.
 *
 * Ошибка — машинный код, по нему роут подбирает статус и текст словаря.
 * Источник (`source`) и статус здесь не разбираются: их назначает роут —
 * 'manual' для формы, 'api' для ключа, статус всегда 'planned'.
 */
export function parseCreateHeadline(
  body: { readonly title?: unknown; readonly angle?: unknown; readonly scheduledFor?: unknown },
  now: Date,
): { readonly ok: true; readonly value: HeadlineFields } | { readonly ok: false; readonly error: HeadlineRejection } {
  const verdict = validateTitle(typeof body.title === 'string' ? body.title : '');
  if (!verdict.ok) {
    return { ok: false, error: verdict.error };
  }

  const angle = parseAngle(body.angle);
  if (angle === undefined) {
    return { ok: false, error: 'angle' };
  }

  const scheduled = parseScheduledFor(body.scheduledFor, now);
  if (!scheduled.ok) {
    return { ok: false, error: scheduled.error };
  }

  return { ok: true, value: { title: verdict.value, angle, scheduledFor: scheduled.value } };
}

/**
 * Одно поле PATCH: `'unset'` — поле не присылали (не трогать), `null` —
 * очистить, иначе новое значение.
 */
export type PatchValue<T> = T | null | 'unset';

/** Разобранные поля PATCH: заголовок очистить нельзя, он NOT NULL. */
export interface HeadlinePatch {
  readonly title: string | 'unset';
  readonly angle: PatchValue<string>;
  readonly scheduledFor: PatchValue<string>;
  readonly status: PatchValue<HeadlineStatus>;
}

/** Патч ничего не меняет: роут отвечает текущей строкой без UPDATE. */
export function patchIsEmpty(patch: HeadlinePatch): boolean {
  return (
    patch.title === 'unset' &&
    patch.angle === 'unset' &&
    patch.scheduledFor === 'unset' &&
    patch.status === 'unset'
  );
}

/**
 * Валидация тела PATCH `/api/headlines/[id]`.
 *
 * Все поля необязательные, но каждый присланный обязан быть валидным:
 * `title` — строка 5..200 (очистить нельзя, колонка NOT NULL), `angle` —
 * строка до 1000 или `null` (очистить), `scheduledFor` — будущая ISO-метка или
 * `null` (снять дату), `status` — одно из `planned | used | skipped`.
 */
export function parseUpdateHeadline(
  body: {
    readonly title?: unknown;
    readonly angle?: unknown;
    readonly scheduledFor?: unknown;
    readonly status?: unknown;
  },
  now: Date,
): { readonly ok: true; readonly value: HeadlinePatch } | { readonly ok: false; readonly error: HeadlineRejection } {
  let title: string | 'unset' = 'unset';
  if (body.title !== undefined) {
    const verdict = validateTitle(typeof body.title === 'string' ? body.title : '');
    if (!verdict.ok) {
      return { ok: false, error: verdict.error };
    }
    title = verdict.value;
  }

  let angle: PatchValue<string> = 'unset';
  if (body.angle !== undefined) {
    const parsed = parseAngle(body.angle);
    if (parsed === undefined) {
      return { ok: false, error: 'angle' };
    }
    angle = parsed;
  }

  let scheduledFor: PatchValue<string> = 'unset';
  if (body.scheduledFor !== undefined) {
    const parsed = parseScheduledFor(body.scheduledFor, now);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    scheduledFor = parsed.value;
  }

  let status: PatchValue<HeadlineStatus> = 'unset';
  if (body.status !== undefined) {
    if (body.status === null || body.status === '') {
      status = null;
    } else if (typeof body.status === 'string' && isHeadlineStatus(body.status)) {
      status = body.status;
    } else {
      return { ok: false, error: 'status' };
    }
  }

  return { ok: true, value: { title, angle, scheduledFor, status } };
}

/** Значение из перечисления `headline_status`? */
export function isHeadlineStatus(value: string): value is HeadlineStatus {
  return (HEADLINE_STATUSES as readonly string[]).includes(value);
}

/** Значение из перечисления `headline_source`; чужое — 'manual'. */
export function normalizeSource(source: string | null | undefined): HeadlineSource {
  return (HEADLINE_SOURCES as readonly string[]).includes(source ?? '')
    ? (source as HeadlineSource)
    : 'manual';
}

/** Фильтр по статусу: конкретный статус или «все». */
export type StatusFilter =
  | { readonly ok: true; readonly status: HeadlineStatus | 'all' }
  | { readonly ok: false };

/**
 * Query-параметр `status`: `planned` | `used` | `skipped` | `all`.
 *
 * Пустой параметр или его отсутствие — 'all'. Мусор → отказ: опечатка в
 * фильтре не должна молча показывать весь список.
 */
export function parseStatusFilter(raw: string | null | undefined): StatusFilter {
  const value = (raw ?? '').trim();
  if (value === '' || value === 'all') {
    return { ok: true, status: 'all' };
  }
  if (!isHeadlineStatus(value)) {
    return { ok: false };
  }
  return { ok: true, status: value };
}

/** Фильтр по проекту: один проект аккаунта или все проекты сразу. */
export type ProjectFilter =
  | { readonly ok: true; readonly all: true }
  | { readonly ok: true; readonly all: false; readonly projectId: string }
  | { readonly ok: false };

/**
 * Query-параметр `project`: uuid проекта или `all`.
 *
 * Принадлежность проекта аккаунту роут проверяет сам — здесь только форма
 * значения.
 */
export function parseProjectFilter(raw: string | null | undefined): ProjectFilter {
  const value = (raw ?? '').trim();
  if (value === 'all') {
    return { ok: true, all: true };
  }
  if (!isUuid(value)) {
    return { ok: false };
  }
  return { ok: true, all: false, projectId: value };
}

/** Порядок групп в списке: живые планы вперёд, затем использованные и пропущенные. */
const STATUS_ORDER: Record<HeadlineStatus, number> = { planned: 0, used: 1, skipped: 2 };

/**
 * Порядок строк в таблице.
 *
 * Сначала `planned`, внутри группы — по отложенной дате от ближайшей к дальним,
 * а заголовки без даты («когда получится») — после датированных и уже между
 * собой по дате создания, свежие первыми. Использованные и пропущенные —
 * те же правила, поэтому архив читается хронологически.
 *
 * Входной массив не мутируется.
 */
export function sortHeadlines(rows: readonly Headline[]): Headline[] {
  return [...rows].sort((a, b) => {
    const group = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (group !== 0) {
      return group;
    }

    const dateCompare = compareScheduled(a.scheduledFor, b.scheduledFor);
    if (dateCompare !== 0) {
      return dateCompare;
    }

    const created = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    if (created !== 0) {
      return created;
    }
    return a.title.localeCompare(b.title);
  });
}

/** Метка раньше метки; `null` (без даты) — в конец. */
function compareScheduled(left: string | null, right: string | null): number {
  if (left === null && right === null) {
    return 0;
  }
  if (left === null) {
    return 1;
  }
  if (right === null) {
    return -1;
  }
  return Date.parse(left) - Date.parse(right);
}

/** Сколько заголовков в каждом статусе: подписи фильтров над списком. */
export type StatusCounts = Record<HeadlineStatus, number>;

export function countByStatus(rows: readonly Headline[]): StatusCounts {
  const counts: StatusCounts = { planned: 0, used: 0, skipped: 0 };
  for (const row of rows) {
    counts[row.status] += 1;
  }
  return counts;
}

/**
 * Такой же заголовок уже есть в наборе?
 *
 * Сравнение по нормализованному тексту без учёта регистра: «Осенние распродажи»
 * и «осенние  распродажи» — один и тот же план, и второй раз его заводить
 * незачем. Набор — уже нормализованные заголовки проекта из БД.
 */
export function isDuplicateTitle(title: string, existing: Iterable<string>): boolean {
  const needle = normalizeTitle(title).toLocaleLowerCase('en');
  if (needle === '') {
    return false;
  }
  for (const candidate of existing) {
    if (normalizeTitle(candidate).toLocaleLowerCase('en') === needle) {
      return true;
    }
  }
  return false;
}

/** Как подписать отложенную дату в таблице. */
export type ScheduleBucket = 'none' | 'overdue' | 'soon' | 'later';

/**
 * Срок прошёл, в ближайшие сутки или позже.
 *
 * Считаем от переданного `now` в миллисекундах, а не по календарным дням:
 * «сегодня» зависит от зоны браузера, а «через сутки» — нет, и тест одинаково
 * проходит в любой зоне.
 */
export function scheduleBucket(iso: string | null | undefined, now: Date): ScheduleBucket {
  if (iso === null || iso === undefined || iso === '') {
    return 'none';
  }
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return 'none';
  }
  if (ms + SCHEDULE_TOLERANCE_MS < now.getTime()) {
    return 'overdue';
  }
  if (ms - now.getTime() <= SOON_WINDOW_MS) {
    return 'soon';
  }
  return 'later';
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function dateTimeFormat(locale: 'en' | 'ru', timeZone: string | undefined): Intl.DateTimeFormat {
  const cacheKey = `${locale}|${timeZone ?? 'local'}`;
  const cached = formatters.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }
  const created = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  });
  formatters.set(cacheKey, created);
  return created;
}

/**
 * Дата для таблицы: `Nov 24, 2026, 3:30 PM` / `24 нояб. 2026 г., 15:30`.
 *
 * Без `timeZone` — по зоне того, кто рендерит (браузера), поэтому один и тот
 * же заголовок пользователь видит в своём времени. Пустое или битое значение —
 * пустая строка: колонка остаётся пустой, а не «Invalid Date».
 */
export function formatDateTime(
  iso: string | null | undefined,
  locale: 'en' | 'ru',
  timeZone?: string,
): string {
  if (iso === null || iso === undefined || iso === '') {
    return '';
  }
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return '';
  }
  return dateTimeFormat(locale, timeZone).format(ms);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * ISO → значение `input type="datetime-local"` («2026-11-24T15:30»).
 *
 * Такой инпут оперирует «местным временем без зоны», поэтому метку сдвигаем на
 * смещение зоны (`tzOffsetMinutes`, восток — положительные числа, в браузере
 * это `-date.getTimezoneOffset()`) и читаем UTC-части. Пустое или битое
 * значение — пустая строка.
 */
export function toLocalInputValue(iso: string | null | undefined, tzOffsetMinutes: number): string {
  if (iso === null || iso === undefined || iso === '') {
    return '';
  }
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return '';
  }
  const local = new Date(ms + tzOffsetMinutes * 60_000);
  return (
    `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}` +
    `T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`
  );
}

/**
 * Значение `input type="datetime-local"` → ISO с `Z`.
 *
 * Обратная к `toLocalInputValue` операция: «2026-11-24T15:30» в зоне +180 —
 * это 12:30 UTC. В API уходит абсолютный момент, а не «местное время браузера
 * без зоны», иначе сервер понял бы дату по своей зоне. Пустое или битое
 * значение — `null`: заголовок остаётся без даты.
 */
export function fromLocalInputValue(value: string, tzOffsetMinutes: number): string | null {
  const raw = (value ?? '').trim();
  if (raw === '') {
    return null;
  }
  const localOnly = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(raw);
  const ms = Date.parse(localOnly ? `${raw}Z` : raw);
  if (Number.isNaN(ms)) {
    return null;
  }
  return new Date(ms - tzOffsetMinutes * 60_000).toISOString();
}
