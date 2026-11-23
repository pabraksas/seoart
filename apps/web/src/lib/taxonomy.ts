/**
 * Чистая логика категорий блога (taxonomy): slug, валидация, сортировка,
 * форматирование приоритета.
 *
 * Без БД и сети: роуты `/api/taxonomy` и страница `/app/taxonomy` вызывают
 * эти функции и сами решают, как ответить или показать результат.
 *
 * Slug — часть URL категории (например `/blog/{slug}/...`), поэтому:
 * только строчные латинские буквы, цифры, дефисы; пробелы — в дефисы.
 * Русские буквы транслитерируются по фиксированной таблице.
 */

/** Границы длины title: короче — опечатка, длиннее — мусор. */
export const TITLE_MIN_LENGTH = 2;
export const TITLE_MAX_LENGTH = 80;

/** Границы длины описания: оно необязательное, но мусора тоже не пускать. */
export const DESCRIPTION_MAX_LENGTH = 500;

/** Диапазон приоритета: целое, чем больше — тем раньше пишет агент. */
export const PRIORITY_MIN = -100;
export const PRIORITY_MAX = 100;

/** Длина slug после генерации: 1..64 символа (ограничение строки URL). */
export const SLUG_MAX_LENGTH = 64;

const CYPILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh',
  з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts',
  ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu',
  я: 'ya',
};

/**
 * Slug-из-названия: транслитерация + нормализация.
 *
 * Правила: пробелы/подчёрквания/точки — в дефис; повторяющиеся дефисы —
 * один; дефисы по краям срезаны; результат — строчный, не пустой
 * (если пусто — `'category'`), не длиннее `SLUG_MAX_LENGTH`.
 */
export function slugifyTitle(title: string): string {
  let out = '';
  for (const char of title.trim().toLowerCase()) {
    if (char >= 'a' && char <= 'z' || (char >= '0' && char <= '9')) {
      out += char;
    } else if (char === ' ') {
      out += '-';
    } else if (char === '_' || char === '.') {
      out += '-';
    } else if (char in CYPILLIC) {
      out += CYPILLIC[char];
    }
    // всё остальное (эмодзи, «#», «&») — выкидываем: в slug ему не место.
  }
  out = out.replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '');
  if (out === '') {
    out = 'category';
  }
  if (out.length > SLUG_MAX_LENGTH) {
    out = out.slice(0, SLUG_MAX_LENGTH).replace(/-+$/g, '');
  }
  return out;
}

/**
 * Пользовательский slug: принимаем только то, что уже «slug'овое».
 *
 * Формат: 1..64 символа, строчные латинские буквы, цифры, дефис,
 * начинается с буквы/цифры, без дефисов по краям. Иначе — `null`:
 * роут ответит 400, страница — «некорректный slug».
 */
export function isValidSlug(slug: string): boolean {
  if (slug.length < 1 || slug.length > SLUG_MAX_LENGTH) {
    return false;
  }
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return false;
  }
  return slug[0] !== '-' && slug[slug.length - 1] !== '-';
}

/** Категория как её держит клиент: ровно поля, которые API отдаёт/принимает. */
export interface TaxonomyCategory {
  readonly id: string;
  readonly title: string;
  readonly slug: string;
  readonly description: string | null;
  readonly enabled: boolean;
  readonly priority: number;
}

/** Валидный title: 2..80 символов после обрезки пробелов. */
export function isValidTitle(title: string): boolean {
  const trimmed = title.trim();
  return trimmed.length >= TITLE_MIN_LENGTH && trimmed.length <= TITLE_MAX_LENGTH;
}

/** Описание необязательное; если есть — не длиннее 500. */
export function isValidDescription(description: string | null | undefined): boolean {
  const value = description ?? '';
  return value.trim().length <= DESCRIPTION_MAX_LENGTH;
}

/** Приоритет — целое в диапазоне PRIORITY_MIN..PRIORITY_MAX. */
export function isPriority(value: number): boolean {
  return Number.isInteger(value) && value >= PRIORITY_MIN && value <= PRIORITY_MAX;
}

/**
 * Валидация тела POST /api/taxonomy.
 *
 * Возвращает нормализованное значение (title обрезан, description или null,
 * slug либо сгенерирован из title, либо пользовательский) либо ошибку-код:
 * `title` | `slug` | `description` | `priority`.
 */
export function parseCreateCategory(body: {
  readonly title?: unknown;
  readonly slug?: unknown;
  readonly description?: unknown;
  readonly priority?: unknown;
}):
  | { readonly ok: true; readonly value: { title: string; slug: string; description: string | null; priority: number } }
  | { readonly ok: false; readonly error: 'title' | 'slug' | 'description' | 'priority' } {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!isValidTitle(title)) {
    return { ok: false, error: 'title' };
  }

  let slug: string;
  if (body.slug !== undefined && body.slug !== '') {
    const candidate = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    if (!isValidSlug(candidate)) {
      return { ok: false, error: 'slug' };
    }
    slug = candidate;
  } else {
    slug = slugifyTitle(title);
  }

  const description =
    body.description === undefined || body.description === null
      ? null
      : typeof body.description === 'string'
        ? body.description.trim() === ''
          ? null
          : body.description.trim()
        : undefined;
  if (description === undefined || !isValidDescription(description)) {
    return { ok: false, error: 'description' };
  }

  const priority = body.priority === undefined ? 0 : body.priority;
  if (typeof priority !== 'number' || !isPriority(priority)) {
    return { ok: false, error: 'priority' };
  }

  return { ok: true, value: { title, slug, description, priority } };
}

/**
 * Валидация тела PATCH /api/taxonomy/[id]: все поля необязательные,
 * но каждый, кто прислан, обязан быть валидным.
 */
export function parseUpdateCategory(body: {
  readonly title?: unknown;
  readonly description?: unknown;
  readonly enabled?: unknown;
  readonly priority?: unknown;
}):
  | {
      readonly ok: true;
      readonly value: {
        title: string | null;
        description: string | null | 'unset';
        enabled: boolean | null;
        priority: number | null;
      };
    }
  | { readonly ok: false; readonly error: 'title' | 'description' | 'enabled' | 'priority' } {
  let title: string | null = null;
  if (body.title !== undefined) {
    if (typeof body.title !== 'string' || !isValidTitle(body.title)) {
      return { ok: false, error: 'title' };
    }
    title = body.title.trim();
  }

  let description: string | null | 'unset' = 'unset';
  if (body.description !== undefined) {
    if (body.description === null || (typeof body.description === 'string' && body.description.trim() === '')) {
      description = null;
    } else if (typeof body.description === 'string') {
      if (!isValidDescription(body.description)) {
        return { ok: false, error: 'description' };
      }
      description = body.description.trim();
    } else {
      return { ok: false, error: 'description' };
    }
  }

  let enabled: boolean | null = null;
  if (body.enabled !== undefined) {
    if (typeof body.enabled !== 'boolean') {
      return { ok: false, error: 'enabled' };
    }
    enabled = body.enabled;
  }

  let priority: number | null = null;
  if (body.priority !== undefined) {
    if (typeof body.priority !== 'number' || !isPriority(body.priority)) {
      return { ok: false, error: 'priority' };
    }
    priority = body.priority;
  }

  return { ok: true, value: { title, description, enabled, priority } };
}

/**
 * Сортировка списка категорий для вывода: enabled-категории первыми,
 * внутри групп по приорититу (больше — раньше), потом по названию.
 *
 * Чистая функция, без мутации входного массива.
 */
export function sortCategories(categories: readonly TaxonomyCategory[]): TaxonomyCategory[] {
  return [...categories].sort((a, b) => {
    if (a.enabled !== b.enabled) {
      return a.enabled ? -1 : 1;
    }
    if (a.priority !== b.priority) {
      return b.priority - a.priority;
    }
    return a.title.localeCompare(b.title);
  });
}

/**
 * Человекочитаемый приоритет: 0 — «обычный», 1.. — «выше обычного на N»,
 * 1-.. — «ниже обычного на N». Текст подставит словарь по локали.
 */
export function priorityLabel(priority: number): {
  readonly code: 'normal' | 'above' | 'below';
  readonly delta: number;
} {
  if (priority === 0) {
    return { code: 'normal', delta: 0 };
  }
  if (priority > 0) {
    return { code: 'above', delta: priority };
  }
  return { code: 'below', delta: -priority };
}
