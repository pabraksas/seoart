/**
 * Тексты страницы /app/headlines (en/ru).
 *
 * Отдельный словарь, а не общий i18n: страница не тянет общий словарь,
 * и параллельная работа над ним не конфликтует (как в webhook-copy).
 */

export interface HeadlineCopy {
  readonly heading: string;
  readonly lead: string;
  readonly projectLabel: string;
  readonly projectAll: string;
  readonly statusPlanned: string;
  readonly statusUsed: string;
  readonly statusSkipped: string;
  readonly createTitle: string;
  readonly titleLabel: string;
  readonly titlePlaceholder: string;
  readonly angleLabel: string;
  readonly angleHint: string;
  readonly anglePlaceholder: string;
  readonly scheduledLabel: string;
  readonly scheduledHint: string;
  readonly createCta: string;
  readonly creatingCta: string;
  readonly editTitle: string;
  readonly saveCta: string;
  readonly savingCta: string;
  readonly deleteCta: string;
  readonly emptyList: string;
  readonly errorBanner: string;
  readonly errors: {
    readonly title_empty: string;
    readonly title_short: string;
    readonly title_long: string;
    readonly angle: string;
    readonly scheduled_for_invalid: string;
    readonly scheduled_for_past: string;
    readonly status: string;
    readonly unauthorized: string;
    readonly notFound: string;
  };
}

const en: HeadlineCopy = {
  heading: 'Headlines',
  lead: 'Headlines are article titles queued for the pipeline. Add them by hand or via the Headlines API; the scheduled date tells the agent when to start writing.',
  projectLabel: 'Project',
  projectAll: 'All projects',
  statusPlanned: 'Planned',
  statusUsed: 'Used',
  statusSkipped: 'Skipped',
  createTitle: 'New headline',
  titleLabel: 'Title',
  titlePlaceholder: '10 ways to cut cloud spend without breaking things',
  angleLabel: 'Angle (optional)',
  angleHint: 'How the article should be written: tone, audience, must-cover points. Up to 1000 characters.',
  anglePlaceholder: 'Practical, for platform engineers; start with the cost dashboard, end with the checklist.',
  scheduledLabel: 'Scheduled for (optional)',
  scheduledHint: 'ISO-8601 date/time, e.g. 2026-12-01T09:00:00Z. Leave empty to let the pipeline pick its own timing.',
  createCta: 'Add headline',
  creatingCta: 'Adding…',
  editTitle: 'Edit headline',
  saveCta: 'Save',
  savingCta: 'Saving…',
  deleteCta: 'Delete',
  emptyList: 'No headlines yet. Add one above or call POST /api/headlines/api with an API key.',
  errorBanner: 'Request failed.',
  errors: {
    title_empty: 'Title is required.',
    title_short: 'Title must be at least 5 characters.',
    title_long: 'Title must be at most 200 characters.',
    angle: 'Angle must be at most 1000 characters.',
    scheduled_for_invalid: 'Scheduled must be a valid ISO-8601 date.',
    scheduled_for_past: 'Scheduled must be in the future.',
    status: 'Unknown status.',
    unauthorized: 'Sign in again.',
    notFound: 'This headline is not in your account.',
  },
};

const ru: HeadlineCopy = {
  heading: 'Заголовки статей',
  lead: 'Заголовки — это очереди статей для пайплайна. Добавляйте вручную или через Headlines API; отложенная дата говорит агенту, когда начать писать.',
  projectLabel: 'Проект',
  projectAll: 'Все проекты',
  statusPlanned: 'В плане',
  statusUsed: 'Использован',
  statusSkipped: 'Пропущен',
  createTitle: 'Новый заголовок',
  titleLabel: 'Заголовок',
  titlePlaceholder: '10 способов сократить облачные расходы без поломок',
  angleLabel: 'Угол подачи (необязательно)',
  angleHint: 'Как писать: тон, аудитория, что обязательно затронуть. До 1000 символов.',
  anglePlaceholder: 'Практично, для platform-инженеров; начать с дашборда затрат, закончить чек-листом.',
  scheduledLabel: 'Отложено до (необязательно)',
  scheduledHint: 'Дата/время ISO-8601, например 2026-12-01T09:00:00Z. Пусто — пайплайн сам выберет момент.',
  createCta: 'Добавить заголовок',
  creatingCta: 'Добавляем…',
  editTitle: 'Изменить заголовок',
  saveCta: 'Сохранить',
  savingCta: 'Сохраняем…',
  deleteCta: 'Удалить',
  emptyList: 'Заголовков пока нет. Добавьте выше или вызовите POST /api/headlines/api с API-ключом.',
  errorBanner: 'Запрос не выполнен.',
  errors: {
    title_empty: 'Заголовок обязателен.',
    title_short: 'Заголовок — минимум 5 символов.',
    title_long: 'Заголовок — максимум 200 символов.',
    angle: 'Угол подачи — не более 1000 символов.',
    scheduled_for_invalid: 'Отложенная дата должна быть валидной ISO-8601.',
    scheduled_for_past: 'Отложенная дата должна быть в будущем.',
    status: 'Неизвестный статус.',
    unauthorized: 'Войдите снова.',
    notFound: 'Этот заголовок не в вашем аккаунте.',
  },
};

export function getHeadlineCopy(locale: 'en' | 'ru'): HeadlineCopy {
  return locale === 'ru' ? ru : en;
}
