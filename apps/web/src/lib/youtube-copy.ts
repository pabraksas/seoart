/**
 * Тексты страницы /app/youtube-studio (en/ru).
 *
 * Отдельный словарь, а не общий i18n: страница не тянет общий словарь,
 * и параллельная работа над ним не конфликтует (как в headline-copy).
 */

export interface YoutubeCopy {
  readonly heading: string;
  readonly lead: string;
  readonly projectLabel: string;
  readonly urlLabel: string;
  readonly urlPlaceholder: string;
  readonly queueCta: string;
  readonly queueingCta: string;
  readonly successTitle: string;
  readonly subtitlesYes: string;
  readonly subtitlesNo: string;
  readonly recentTitle: string;
  readonly emptyList: string;
  readonly sourceApi: string;
  readonly errors: {
    readonly unauthorized: string;
    readonly project: string;
    readonly video_url: string;
    readonly notFound: string;
    readonly title_empty: string;
    readonly title_short: string;
    readonly title_long: string;
    readonly youtube_upstream: string;
  };
}

const en: YoutubeCopy = {
  heading: 'YouTube Studio',
  lead: 'Paste a YouTube video URL and we fetch its title and subtitles, then queue a headline so the pipeline can write an article about it.',
  projectLabel: 'Project',
  urlLabel: 'YouTube video URL',
  urlPlaceholder: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  queueCta: 'Queue article',
  queueingCta: 'Queuing…',
  successTitle: 'Queued: ',
  subtitlesYes: 'Subtitles found',
  subtitlesNo: 'No subtitles available',
  recentTitle: 'Recent YouTube headlines',
  emptyList: 'Nothing queued from YouTube yet.',
  sourceApi: 'YouTube',
  errors: {
    unauthorized: 'Sign in again.',
    project: 'Pick your project first.',
    video_url: 'That is not a YouTube video URL. Use youtube.com/watch?v=…, youtu.be/…, youtube.com/shorts/… or youtube.com/embed/… (https only).',
    notFound: 'This project is not in your account.',
    title_empty: 'The video title came back empty.',
    title_short: 'The video title is too short to queue.',
    title_long: 'The video title is too long to queue.',
    youtube_upstream: 'YouTube did not respond. Try again in a moment.',
  },
};

const ru: YoutubeCopy = {
  heading: 'YouTube Studio',
  lead: 'Вставьте ссылку на видео YouTube — мы возьмём название и субтитры и поставим заголовок в очередь генерации статьи.',
  projectLabel: 'Проект',
  urlLabel: 'Ссылка на видео YouTube',
  urlPlaceholder: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  queueCta: 'Поставить статью в очередь',
  queueingCta: 'Ставим…',
  successTitle: 'В очереди: ',
  subtitlesYes: 'Субтитры найдены',
  subtitlesNo: 'Субтитров нет',
  recentTitle: 'Последние YouTube-заголовки',
  emptyList: 'Из YouTube пока ничего не поставлено.',
  sourceApi: 'YouTube',
  errors: {
    unauthorized: 'Войдите снова.',
    project: 'Сначала выберите свой проект.',
    video_url: 'Это не ссылка на видео YouTube. Нужны youtube.com/watch?v=…, youtu.be/…, youtube.com/shorts/… или youtube.com/embed/… (только https).',
    notFound: 'Этот проект не в вашем аккаунте.',
    title_empty: 'Название видео пришло пустым.',
    title_short: 'Название видео слишком короткое.',
    title_long: 'Название видео слишком длинное.',
    youtube_upstream: 'YouTube не ответил. Попробуйте чуть позже.',
  },
};

export function getYoutubeCopy(locale: 'en' | 'ru'): YoutubeCopy {
  return locale === 'ru' ? ru : en;
}
