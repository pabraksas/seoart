/**
 * Тексты страницы /app/linkhub и ошибок API /api/linkhub* (en/ru).
 *
 * Отдельный словарь, а не общий i18n: страница не тянет за собой общий
 * словарь, и параллельная работа над ним не конфликтует. Ключи ошибок
 * совпадают с машинными кодами, которые возвращают роуты (`url_private`,
 * `duplicate`, `unauthorized`).
 */

export interface LinkHubCopy {
  readonly heading: string;
  readonly lead: string;
  readonly projectLabel: string;
  readonly projectsEmpty: string;
  readonly importCta: string;
  readonly importHint: string;
  /** Подстановка {count}: «импортировано N страниц». */
  readonly imported: string;
  readonly importedNothing: string;
  readonly listHeading: string;
  readonly listEmpty: string;
  readonly columns: {
    readonly page: string;
    readonly source: string;
    readonly key: string;
    readonly enabled: string;
    readonly dofollow: string;
  };
  readonly sourceLabel: {
    readonly sitemap: string;
    readonly gsc: string;
    readonly manual: string;
  };
  readonly statusEnabled: string;
  readonly statusDisabled: string;
  readonly statusDofollow: string;
  readonly statusNofollow: string;
  readonly keyBadge: string;
  readonly toggleOn: string;
  readonly toggleOff: string;
  readonly deleteCta: string;
  readonly deleteConfirm: string;
  readonly formHeading: string;
  readonly urlLabel: string;
  readonly urlPlaceholder: string;
  readonly titleLabel: string;
  readonly titlePlaceholder: string;
  readonly descriptionLabel: string;
  readonly descriptionPlaceholder: string;
  readonly isKeyFieldLabel: string;
  readonly dofollowFieldLabel: string;
  readonly addCta: string;
  readonly errors: {
    readonly unauthorized: string;
    readonly notFound: string;
    readonly project: string;
    readonly body: string;
    readonly url_empty: string;
    readonly url_invalid: string;
    readonly url_private: string;
    readonly title: string;
    readonly description: string;
    readonly enabled: string;
    readonly dofollow: string;
    readonly is_key: string;
    readonly duplicate: string;
  };
}

const en: LinkHubCopy = {
  heading: 'Link Hub',
  lead: 'Pages of your site the agent can link to internally, and pages that may receive a dofollow link. Import them from the crawl or add them by hand.',
  projectLabel: 'Project',
  projectsEmpty: 'No projects yet. Add a project first.',
  importCta: 'Import from crawl',
  importHint: 'Copies pages found by the crawler. Existing pages are kept.',
  imported: 'Imported {count} page(s).',
  importedNothing: 'Nothing new to import — the crawler found no new pages.',
  listHeading: 'Pages',
  listEmpty: 'No pages yet. Import them from the crawl or add the first one below.',
  columns: {
    page: 'Page',
    source: 'Source',
    key: 'Key',
    enabled: 'Enabled',
    dofollow: 'Dofollow',
  },
  sourceLabel: {
    sitemap: 'crawl',
    gsc: 'Search Console',
    manual: 'manual',
  },
  statusEnabled: 'enabled',
  statusDisabled: 'disabled',
  statusDofollow: 'dofollow',
  statusNofollow: 'nofollow',
  keyBadge: 'key page',
  toggleOn: 'On',
  toggleOff: 'Off',
  deleteCta: 'Delete',
  deleteConfirm: 'Delete this page from the Link Hub?',
  formHeading: 'Add page',
  urlLabel: 'URL',
  urlPlaceholder: 'https://example.com/pricing',
  titleLabel: 'Title (optional)',
  titlePlaceholder: 'Pricing plans',
  descriptionLabel: 'Description (optional)',
  descriptionPlaceholder: 'What a link here would be about',
  isKeyFieldLabel: 'Key page',
  dofollowFieldLabel: 'Dofollow',
  addCta: 'Add page',
  errors: {
    unauthorized: 'Sign in again.',
    notFound: 'Page or project not found.',
    project: 'Choose a project.',
    body: 'Expected a JSON body with page fields.',
    url_empty: 'Enter the page URL.',
    url_invalid: 'URL must be a valid http(s) address, up to 2048 characters, without login and password.',
    url_private: 'This host is private (localhost, 10.x, 192.168.x, .local) — add a public site page instead.',
    title: 'Title must be at most 200 characters.',
    description: 'Description must be at most 500 characters.',
    enabled: 'Enabled must be on or off.',
    dofollow: 'Dofollow must be on or off.',
    is_key: 'Key page must be on or off.',
    duplicate: 'This page is already in the Link Hub.',
  },
};

const ru: LinkHubCopy = {
  heading: 'Link Hub',
  lead: 'Страницы вашего сайта, на которые агент ставит внутренние ссылки, и страницы, которым можно отдать dofollow-ссылку. Импортируйте их из краула или добавляйте вручную.',
  projectLabel: 'Проект',
  projectsEmpty: 'Пока нет проектов. Сначала добавьте проект.',
  importCta: 'Импорт из краула',
  importHint: 'Копирует страницы, найденные краулером. Уже добавленные остаются как есть.',
  imported: 'Импортировано страниц: {count}.',
  importedNothing: 'Нового нет: краулер не нашёл страниц, которых ещё нет в списке.',
  listHeading: 'Страницы',
  listEmpty: 'Страниц пока нет. Импортируйте их из краула или добавьте первую ниже.',
  columns: {
    page: 'Страница',
    source: 'Источник',
    key: 'Ключевая',
    enabled: 'Включена',
    dofollow: 'Dofollow',
  },
  sourceLabel: {
    sitemap: 'краул',
    gsc: 'Search Console',
    manual: 'вручную',
  },
  statusEnabled: 'включена',
  statusDisabled: 'выключена',
  statusDofollow: 'dofollow',
  statusNofollow: 'nofollow',
  keyBadge: 'ключевая страница',
  toggleOn: 'Вкл',
  toggleOff: 'Выкл',
  deleteCta: 'Удалить',
  deleteConfirm: 'Удалить эту страницу из Link Hub?',
  formHeading: 'Добавить страницу',
  urlLabel: 'URL',
  urlPlaceholder: 'https://example.com/pricing',
  titleLabel: 'Заголовок (необязательно)',
  titlePlaceholder: 'Тарифы',
  descriptionLabel: 'Описание (необязательно)',
  descriptionPlaceholder: 'О чём была бы ссылка сюда',
  isKeyFieldLabel: 'Ключевая страница',
  dofollowFieldLabel: 'Dofollow',
  addCta: 'Добавить страницу',
  errors: {
    unauthorized: 'Войдите снова.',
    notFound: 'Страница или проект не найдены.',
    project: 'Выберите проект.',
    body: 'Ожидается JSON с полями страницы.',
    url_empty: 'Введите URL страницы.',
    url_invalid: 'URL — корректный адрес http(s) длиной до 2048 символов, без логина и пароля.',
    url_private: 'Этот хост приватный (localhost, 10.x, 192.168.x, .local) — добавьте страницу публичного сайта.',
    title: 'Заголовок — не длиннее 200 символов.',
    description: 'Описание — не длиннее 500 символов.',
    enabled: 'Признак «включена» — только вкл или выкл.',
    dofollow: 'Признак dofollow — только вкл или выкл.',
    is_key: 'Признак ключевой страницы — только вкл или выкл.',
    duplicate: 'Такая страница уже есть в Link Hub.',
  },
};

export function getLinkHubCopy(locale: 'en' | 'ru'): LinkHubCopy {
  return locale === 'ru' ? ru : en;
}

/** Подстановка {count} в строку результата импорта. */
export function formatCount(template: string, count: number): string {
  return template.replace('{count}', String(count));
}

/** Текст ошибки API по её машинному коду; неизвестный код — общий текст notFound. */
export function linkHubErrorText(copy: LinkHubCopy, code: string): string {
  const known = copy.errors[code as keyof LinkHubCopy['errors']];
  return known ?? copy.errors.notFound;
}
