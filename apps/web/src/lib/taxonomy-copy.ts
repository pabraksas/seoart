/**
 * Тексты страницы /app/taxonomy и ошибок API /api/taxonomy (en/ru).
 *
 * Отдельный словарь, а не общий i18n: так страница не тянет за собой общий
 * словарь, и параллельная работа над общим i18n не конфликтует.
 * Ключи ошибок совпадают с кодами, которые возвращают роуты
 * (`taxonomy` в 400, `duplicate` в 409, `unauthorized` в 401).
 */

export interface TaxonomyCopy {
  readonly heading: string;
  readonly lead: string;
  readonly projectLabel: string;
  readonly projectsEmpty: string;
  readonly listHeading: string;
  readonly listEmpty: string;
  readonly formHeading: string;
  readonly titleLabel: string;
  readonly titlePlaceholder: string;
  readonly slugLabel: string;
  readonly slugPlaceholder: string;
  readonly slugHint: string;
  readonly descriptionLabel: string;
  readonly descriptionPlaceholder: string;
  readonly priorityLabel: string;
  readonly addCta: string;
  readonly toggleEnabled: string;
  readonly toggleDisabled: string;
  readonly deleteCta: string;
  readonly deleteConfirm: string;
  readonly editCta: string;
  readonly editHeading: string;
  readonly editSaveCta: string;
  readonly editCancelCta: string;
  readonly statusEnabled: string;
  readonly statusDisabled: string;
  readonly priority: {
    readonly normal: string;
    readonly above: string;
    readonly below: string;
  };
  readonly errors: {
    readonly unauthorized: string;
    readonly notFound: string;
    readonly title: string;
    readonly slug: string;
    readonly description: string;
    readonly priority: string;
    readonly duplicate: string;
  };
}

const en: TaxonomyCopy = {
  heading: 'Blog topics',
  lead: 'Categories of your site blog. The agent only writes inside enabled categories.',
  projectLabel: 'Project',
  projectsEmpty: 'No projects yet. Add a project first.',
  listHeading: 'Categories',
  listEmpty: 'No categories yet. Add the first one below.',
  formHeading: 'New category',
  titleLabel: 'Title',
  titlePlaceholder: 'e.g. Coffee brewing',
  slugLabel: 'Slug (optional)',
  slugPlaceholder: 'coffee-brewing',
  slugHint: 'Lowercase Latin letters, digits, dashes. Generated from the title if left empty.',
  descriptionLabel: 'Description (optional)',
  descriptionPlaceholder: 'What this category is about',
  priorityLabel: 'Priority',
  addCta: 'Add category',
  toggleEnabled: 'Disable',
  toggleDisabled: 'Enable',
  deleteCta: 'Delete',
  deleteConfirm: 'Delete this category?',
  editCta: 'Edit',
  editHeading: 'Edit category',
  editSaveCta: 'Save changes',
  editCancelCta: 'Cancel',
  statusEnabled: 'enabled',
  statusDisabled: 'disabled',
  priority: {
    normal: 'standard',
    above: '+{delta} above standard',
    below: '{delta} below standard',
  },
  errors: {
    unauthorized: 'Sign in again.',
    notFound: 'Category or project not found.',
    title: 'Title must be 2–80 characters.',
    slug: 'Slug: lowercase Latin letters, digits, dashes; no dashes at the edges.',
    description: 'Description must be at most 500 characters.',
    priority: 'Priority must be an integer between -100 and 100.',
    duplicate: 'A category with this slug already exists for this project.',
  },
};

const ru: TaxonomyCopy = {
  heading: 'Темы блога',
  lead: 'Категории блога вашего сайта. Агент пишет только внутри включённых категорий.',
  projectLabel: 'Проект',
  projectsEmpty: 'Пока нет проектов. Сначала добавьте проект.',
  listHeading: 'Категории',
  listEmpty: 'Категорий пока нет. Добавьте первую ниже.',
  formHeading: 'Новая категория',
  titleLabel: 'Название',
  titlePlaceholder: 'Например: Заваривание кофе',
  slugLabel: 'Slug (необязательно)',
  slugPlaceholder: 'coffee-brewing',
  slugHint: 'Строчная латиница, цифры, дефисы. Если пусто — сгенерируется из названия.',
  descriptionLabel: 'Описание (необязательно)',
  descriptionPlaceholder: 'О чём эта категория',
  priorityLabel: 'Приоритет',
  addCta: 'Добавить категорию',
  toggleEnabled: 'Выключить',
  toggleDisabled: 'Включить',
  deleteCta: 'Удалить',
  deleteConfirm: 'Удалить эту категорию?',
  editCta: 'Изменить',
  editHeading: 'Изменить категорию',
  editSaveCta: 'Сохранить',
  editCancelCta: 'Отмена',
  statusEnabled: 'включена',
  statusDisabled: 'выключена',
  priority: {
    normal: 'обычный',
    above: '+{delta} выше обычного',
    below: '{delta} ниже обычного',
  },
  errors: {
    unauthorized: 'Войдите снова.',
    notFound: 'Категория или проект не найдены.',
    title: 'Название должно быть от 2 до 80 символов.',
    slug: 'Slug: строчная латиница, цифры, дефисы; без дефисов по краям.',
    description: 'Описание — не длиннее 500 символов.',
    priority: 'Приоритет — целое от -100 до 100.',
    duplicate: 'Категория с таким slug уже есть в этом проекте.',
  },
};

export function getTaxonomyCopy(locale: 'en' | 'ru'): TaxonomyCopy {
  return locale === 'ru' ? ru : en;
}

/** Подстановка {delta} в строке приоритета. */
export function formatPriority(copy: TaxonomyCopy, label: { code: 'normal' | 'above' | 'below'; delta: number }): string {
  const template = copy.priority[label.code];
  return template.replace('{delta}', String(label.delta));
}
