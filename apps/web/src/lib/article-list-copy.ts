/**
 * Тексты страницы /app/articles («All Articles») и ошибок API /api/all-articles*.
 *
 * Отдельный словарь, а не общий i18n: страница не тянет общий словарь, и
 * параллельная работа над ним не конфликтует. Ключи ошибок совпадают с
 * машинными кодами, которые возвращают роуты (`notManual`, `duplicateSlug`).
 *
 * В строках с подстановкой placeholders записаны как `{title}`, `{from}` и
 * т. п. — их подставляет `fill`.
 */

import type { ArticleStatus } from './all-articles';

export interface ArticleListCopy {
  readonly heading: string;
  readonly lead: string;
  readonly loading: string;

  readonly searchLabel: string;
  readonly searchPlaceholder: string;
  readonly searchCta: string;
  readonly clearFilters: string;

  readonly projectLabel: string;
  readonly projectAll: string;
  readonly statusLabel: string;
  readonly statusAll: string;
  readonly status: Record<ArticleStatus, string>;

  readonly columns: {
    readonly article: string;
    readonly project: string;
    readonly status: string;
    readonly created: string;
    readonly published: string;
    readonly actions: string;
  };
  readonly manualBadge: string;
  readonly openArticle: string;

  readonly deleteCta: string;
  readonly deleteHint: string;
  readonly deleteConfirm: string;

  readonly createCta: string;
  readonly createHeading: string;
  readonly createHint: string;
  readonly formProjectLabel: string;
  readonly formTitleLabel: string;
  readonly formTitlePlaceholder: string;
  readonly formSlugLabel: string;
  readonly formSlugPlaceholder: string;
  readonly formSubmit: string;
  readonly cancelCta: string;

  /** Подстановка {title}. */
  readonly created: string;
  /** Подстановка {title}. */
  readonly deleted: string;

  readonly projectsEmpty: string;
  readonly projectsCta: string;
  readonly listEmpty: string;
  readonly listEmptyFiltered: string;

  /** Подстановки {from} {to} {total}. */
  readonly summary: string;
  readonly prevPage: string;
  readonly nextPage: string;
  /** Подстановка {page}. */
  readonly pageLabel: string;

  readonly errors: {
    readonly unauthorized: string;
    readonly notFound: string;
    readonly notManual: string;
    readonly duplicateSlug: string;
    readonly body: string;
    readonly project: string;
    readonly status: string;
    readonly page: string;
    readonly limit: string;
    readonly title_missing: string;
    readonly title_short: string;
    readonly title_long: string;
    readonly slug_invalid: string;
    readonly network: string;
  };
}

const en: ArticleListCopy = {
  heading: 'All Articles',
  lead: 'Every article of every project in your account: search by headline, filter by project and status, page through the list, and write an article by hand without spending a credit.',
  loading: 'Loading articles…',

  searchLabel: 'Search',
  searchPlaceholder: 'Search by headline or slug',
  searchCta: 'Search',
  clearFilters: 'Reset filters',

  projectLabel: 'Project',
  projectAll: 'All projects',
  statusLabel: 'Status',
  statusAll: 'Any status',
  status: {
    planned: 'planned',
    generating: 'generating',
    review: 'needs review',
    ready: 'ready',
    published: 'published',
    failed: 'failed',
  },

  columns: {
    article: 'Article',
    project: 'Project',
    status: 'Status',
    created: 'Created',
    published: 'Published',
    actions: 'Actions',
  },
  manualBadge: 'manual',
  openArticle: 'Open article',

  deleteCta: 'Delete',
  deleteHint: 'Manual articles can be deleted; generated ones stay.',
  deleteConfirm: 'Delete this manual article with all its versions?',

  createCta: '+ Empty article',
  createHeading: 'Empty article',
  createHint: 'A manual article costs no credits and opens in the editor right away.',
  formProjectLabel: 'Project',
  formTitleLabel: 'Title',
  formTitlePlaceholder: 'How we priced our plans',
  formSlugLabel: 'Slug (optional)',
  formSlugPlaceholder: 'generated from the title',
  formSubmit: 'Create article',
  cancelCta: 'Cancel',

  created: 'Article “{title}” created. No credits were spent.',
  deleted: 'Article “{title}” deleted.',

  projectsEmpty: 'No projects yet. Add a project first — articles belong to one.',
  projectsCta: 'Add a project',
  listEmpty: 'No articles yet. Generate some or write the first one by hand.',
  listEmptyFiltered: 'No articles match these filters. Try resetting them.',

  summary: 'Showing {from}–{to} of {total}',
  prevPage: 'Previous',
  nextPage: 'Next',
  pageLabel: 'Page {page}',

  errors: {
    unauthorized: 'Sign in again.',
    notFound: 'Article or project not found.',
    notManual: 'Only articles created by hand can be deleted here.',
    duplicateSlug: 'This slug is already used in the project.',
    body: 'Expected a JSON body with article fields.',
    project: 'Choose a project.',
    status: 'Unknown article status.',
    page: 'Page number must be a whole number.',
    limit: 'Page size must be a whole number.',
    title_missing: 'Enter the article title.',
    title_short: 'Title must be at least 3 characters.',
    title_long: 'Title must be at most 200 characters.',
    slug_invalid: 'Slug may contain lowercase letters, digits and single dashes.',
    network: 'Could not load the list — try again.',
  },
};

const ru: ArticleListCopy = {
  heading: 'Все статьи',
  lead: 'Все статьи всех проектов аккаунта: поиск по заголовку, фильтры по проекту и статусу, переход по страницам и статья, написанная вручную без списания кредита.',
  loading: 'Загружаем статьи…',

  searchLabel: 'Поиск',
  searchPlaceholder: 'Поиск по заголовку или slug',
  searchCta: 'Найти',
  clearFilters: 'Сбросить фильтры',

  projectLabel: 'Проект',
  projectAll: 'Все проекты',
  statusLabel: 'Статус',
  statusAll: 'Любой статус',
  status: {
    planned: 'запланирована',
    generating: 'генерируется',
    review: 'на проверке',
    ready: 'готова',
    published: 'опубликована',
    failed: 'с ошибкой',
  },

  columns: {
    article: 'Статья',
    project: 'Проект',
    status: 'Статус',
    created: 'Создана',
    published: 'Опубликована',
    actions: 'Действия',
  },
  manualBadge: 'вручную',
  openArticle: 'Открыть статью',

  deleteCta: 'Удалить',
  deleteHint: 'Удаляются только статьи, созданные вручную; сгенерированные остаются.',
  deleteConfirm: 'Удалить эту статью, созданную вручную, со всеми версиями?',

  createCta: '+ Пустая статья',
  createHeading: 'Пустая статья',
  createHint: 'Ручная статья не списывает кредит и сразу открывается в редакторе.',
  formProjectLabel: 'Проект',
  formTitleLabel: 'Заголовок',
  formTitlePlaceholder: 'Как мы считали тарифы',
  formSlugLabel: 'Slug (необязательно)',
  formSlugPlaceholder: 'придумаем из заголовка',
  formSubmit: 'Создать статью',
  cancelCta: 'Отмена',

  created: 'Статья «{title}» создана. Кредит не списан.',
  deleted: 'Статья «{title}» удалена.',

  projectsEmpty: 'Пока нет проектов. Сначала добавьте проект — статьи принадлежат ему.',
  projectsCta: 'Добавить проект',
  listEmpty: 'Статей пока нет. Сгенерируйте их или напишите первую вручную.',
  listEmptyFiltered: 'Под эти фильтры статей нет. Попробуйте сбросить фильтры.',

  summary: 'Показаны {from}–{to} из {total}',
  prevPage: 'Назад',
  nextPage: 'Вперёд',
  pageLabel: 'Страница {page}',

  errors: {
    unauthorized: 'Войдите снова.',
    notFound: 'Статья или проект не найдены.',
    notManual: 'Здесь удаляют только статьи, созданные вручную.',
    duplicateSlug: 'Такой slug уже занят в проекте.',
    body: 'Ожидается JSON с полями статьи.',
    project: 'Выберите проект.',
    status: 'Неизвестный статус статьи.',
    page: 'Номер страницы — целое число.',
    limit: 'Размер страницы — целое число.',
    title_missing: 'Введите заголовок статьи.',
    title_short: 'Заголовок — не короче 3 символов.',
    title_long: 'Заголовок — не длиннее 200 символов.',
    slug_invalid: 'Slug — строчные буквы, цифры и одиночные дефисы.',
    network: 'Не удалось загрузить список — повторите попытку.',
  },
};

export function getAllArticlesCopy(locale: 'en' | 'ru'): ArticleListCopy {
  return locale === 'ru' ? ru : en;
}

/** Текст отказа API по машинному коду; неизвестный код — общий текст `notFound`. */
export function articleListErrorText(copy: ArticleListCopy, code: string): string {
  const known = copy.errors[code as keyof ArticleListCopy['errors']];
  return known ?? copy.errors.notFound;
}

/** Подстановка `{ключ}` в строку словаря: `fill('Статья {title}', {title: 'X'})`. */
export function fill(template: string, values: Record<string, string | number>): string {
  let out = template;
  for (const [key, value] of Object.entries(values)) {
    out = out.split(`{${key}}`).join(String(value));
  }
  return out;
}
