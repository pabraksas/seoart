/**
 * Тексты страницы /app/news-studio (en/ru).
 */

export interface NewsStudioCopy {
  readonly heading: string;
  readonly lead: string;
  readonly projectLabel: string;
  readonly queryLabel: string;
  readonly queryPlaceholder: string;
  readonly findCta: string;
  readonly findingCta: string;
  readonly queuedTitle: string;
  readonly queuedHint: string;
  readonly errorBanner: string;
  readonly newsListTitle: string;
  readonly newsEmpty: string;
  readonly editorLink: string;
  readonly errors: {
    readonly project: string;
    readonly notFound: string;
    readonly unauthorized: string;
    readonly news_feed_unavailable: string;
    readonly invalid_body: string;
  };
}

const en: NewsStudioCopy = {
  heading: 'News studio',
  lead: 'Find a fresh news story about your project topic and queue it as an article. The pipeline writes it with the news story as the source angle.',
  projectLabel: 'Project',
  queryLabel: 'News query (optional)',
  queryPlaceholder: 'e.g. "AI agents" — leave empty to use the project blog theme',
  findCta: 'Find & queue',
  findingCta: 'Searching…',
  queuedTitle: 'Queued:',
  queuedHint: 'The headline is in the pipeline queue. The article will appear under your articles once it is written.',
  errorBanner: 'Request failed.',
  newsListTitle: 'News articles',
  newsEmpty: 'No news articles yet. Queue one above.',
  editorLink: 'Open editor',
  errors: {
    project: 'Choose a valid project.',
    notFound: 'Project not found in your account.',
    unauthorized: 'Sign in again.',
    news_feed_unavailable: 'News feed is unavailable right now. Try again later.',
    invalid_body: 'Invalid request.',
  },
};

const ru: NewsStudioCopy = {
  heading: 'News-студия',
  lead: 'Найдите свежую новость по теме проекта и поставьте её в очередь генерации. Пайплайн напишет статью, используя новость как источник угла.',
  projectLabel: 'Проект',
  queryLabel: 'Запрос новости (необязательно)',
  queryPlaceholder: 'напр. «ИИ-агенты» — пусто: используется тема блога проекта',
  findCta: 'Найти и поставить',
  findingCta: 'Ищем…',
  queuedTitle: 'Поставлено:',
  queuedHint: 'Headline в очереди пайплайна. Статья появится в вашем списке, когда будет написана.',
  errorBanner: 'Запрос не выполнен.',
  newsListTitle: 'Новостные статьи',
  newsEmpty: 'Новостных статей пока нет. Поставьте выше.',
  editorLink: 'Открыть редактор',
  errors: {
    project: 'Выберите корректный проект.',
    notFound: 'Проект не найден в вашем аккаунте.',
    unauthorized: 'Войдите снова.',
    news_feed_unavailable: 'Лента новостей сейчас недоступна. Попробуйте позже.',
    invalid_body: 'Неверный запрос.',
  },
};

export function getNewsStudioCopy(locale: 'en' | 'ru'): NewsStudioCopy {
  return locale === 'ru' ? ru : en;
}
