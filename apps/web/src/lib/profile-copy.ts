/**
 * Тексты страницы /app/projects/[id]/settings (en/ru) и чистая проверка полей
 * профиля сайта.
 *
 * Отдельный словарь, а не общий i18n: так страница не тянет за собой общий
 * словарь, и параллельная работа над общим i18n не конфликтует.
 *
 * Здесь же живёт разбор полей (`parseProfileFields`): роут `/api/projects/:id/profile`
 * не должен тянуть за собой Next-зависимости, чтобы проверку можно было
 * прогнать юнит-тестом без БД и без HTTP. Ключи ошибок — машинные коды,
 * которые возвращает роут; человеческий текст берётся из `errors`.
 */

/** Поля профиля в порядке, в котором их показывает форма. */
export const PROFILE_FIELD_KEYS = [
  'summary',
  'blogTheme',
  'keyFeatures',
  'pricingNotes',
  'faqNotes',
  'targetAudience',
] as const;

export type ProfileFieldKey = (typeof PROFILE_FIELD_KEYS)[number];

/**
 * Лимит на поле. 4000 символов — примерно две страницы текста: больше человек
 * про свой сайт не пишет, а длиннее —paste всего сайта, который модель всё
 * равно не прочитает.
 */
export const PROFILE_FIELD_MAX_LENGTH = 4000;

/** Значения профиля: `null` — поле не заполнено. */
export type ProfileValues = {
  readonly [K in ProfileFieldKey]: string | null;
};

/**
 * Изменения для PATCH: ключа нет — поле не присылали и не трогаем; `null` —
 * поле очистили.
 */
export type ProfilePatch = {
  readonly [K in ProfileFieldKey]?: string | null;
};

/**
 * Машинные коды ошибок профиля. Их возвращает роут, текст страницы берёт из
 * `ProfileCopy.errors`, где ключи — ровно эти коды.
 */
export type ProfileErrorCode =
  | 'body'
  | 'unauthorized'
  | 'notFound'
  | `${ProfileFieldKey}_too_long`
  | `${ProfileFieldKey}_invalid`;

export type ProfileParseResult =
  | { readonly ok: true; readonly patch: ProfilePatch }
  | { readonly ok: false; readonly error: ProfileErrorCode };

/**
 * Нормализация текста поля: переводим переводы строк textarea (`\r\n` и `\r`)
 * к `\n` и срезаем пробельные края. Так «один и тот же» текст, вставленный из
 * Windows-буфера обмена и набранного в браузере, хранится одинаково.
 */
export function normalizeProfileText(raw: string): string {
  return raw.replace(/\r\n?/gu, '\n').trim();
}

/** Проверка длины уже нормализованного значения. */
export function isProfileTextLengthOk(value: string): boolean {
  return value.length <= PROFILE_FIELD_MAX_LENGTH;
}

/**
 * Разбор тела PATCH: только шесть известных полей, только строки или `null`.
 *
 * Пустая строка (и строка из одних пробелов) — это «очистить», то есть `null`,
 * а не ошибка: человек мог стереть поле намеренно. Лимит длины считаем после
 * нормализации — хвост из пробелов не должен съедать место.
 *
 * Неизвестные ключи игнорируем: клиент мог прислать лишнее, падать из-за этого
 * незачем, а в базу лишнее не попадёт — обновляем только свои поля.
 */
export function parseProfileFields(input: Record<string, unknown>): ProfileParseResult {
  const patch: Partial<Record<ProfileFieldKey, string | null>> = {};

  for (const key of PROFILE_FIELD_KEYS) {
    if (!(key in input)) {
      continue;
    }

    const raw = input[key];
    if (raw === null) {
      patch[key] = null;
      continue;
    }
    if (typeof raw !== 'string') {
      return { ok: false, error: `${key}_invalid` };
    }

    const value = normalizeProfileText(raw);
    if (value === '') {
      patch[key] = null;
      continue;
    }
    if (!isProfileTextLengthOk(value)) {
      return { ok: false, error: `${key}_too_long` };
    }

    patch[key] = value;
  }

  return { ok: true, patch };
}

/** Подстановка {max} в подсказке про лимит. */
export function formatMaxLengthHint(hint: string, max: number): string {
  return hint.replace('{max}', String(max));
}

/** Один текст для поля: подпись, пример и подсказка. */
export interface ProfileFieldCopy {
  readonly label: string;
  readonly placeholder: string;
  readonly hint: string;
}

export interface ProfileCopy {
  readonly heading: string;
  readonly lead: string;
  /** Подсказка про то, что Blog Theme важнее остальных для выбора тем. */
  readonly blogThemeHint: string;
  /** Подстановка {max}. */
  readonly maxLengthHint: string;
  readonly backCta: string;
  readonly projectNotFound: string;
  readonly fields: { readonly [K in ProfileFieldKey]: ProfileFieldCopy };
  readonly saveCta: string;
  readonly savingCta: string;
  readonly savedBanner: string;
  readonly errorBanner: string;
  readonly errors: { readonly [K in ProfileErrorCode]: string };
}

const en: ProfileCopy = {
  heading: 'Site profile',
  lead: 'What the agent knows about your site before it picks topics. Fill these fields and the next articles will follow them.',
  blogThemeHint:
    'Blog Theme matters most: it steers which topics and headlines the agent chooses. Key Features, Pricing and FAQ shape what the article says.',
  maxLengthHint: 'Up to {max} characters. Empty field means “not set”.',
  backCta: 'Back to the site',
  projectNotFound: 'This site is not in your account.',
  fields: {
    summary: {
      label: 'Summary',
      placeholder: 'What your site is about and who it is for, in a few sentences.',
      hint: 'A short description of the business. It supplements the summary our crawler collected.',
    },
    blogTheme: {
      label: 'Blog Theme',
      placeholder: 'Guides and comparisons for home coffee roasting.',
      hint: 'The topic space of the blog. The agent picks article topics inside it.',
    },
    keyFeatures: {
      label: 'Key features and benefits',
      placeholder: 'One feature or benefit per line.',
      hint: 'What to mention inside articles. Plain text or a list — both work.',
    },
    pricingNotes: {
      label: 'Pricing',
      placeholder: 'Plans, trial length, what is included.',
      hint: 'How your prices are structured, so the agent does not invent them.',
    },
    faqNotes: {
      label: 'FAQ',
      placeholder: 'Shipping time? — Three business days inside the EU.',
      hint: 'Questions customers keep asking. The agent answers them in articles.',
    },
    targetAudience: {
      label: 'Target audience',
      placeholder: 'Home baristas who roast beans once a week.',
      hint: 'Who reads the blog: their tasks, experience and language.',
    },
  },
  saveCta: 'Save',
  savingCta: 'Saving…',
  savedBanner: 'Saved.',
  errorBanner: 'Could not save the profile.',
  errors: {
    body: 'The request could not be read. Reload the page and try again.',
    unauthorized: 'Sign in again.',
    notFound: 'This site is not in your account.',
    summary_too_long: `Summary is too long (max ${PROFILE_FIELD_MAX_LENGTH} characters).`,
    summary_invalid: 'Summary must be text.',
    blogTheme_too_long: `Blog Theme is too long (max ${PROFILE_FIELD_MAX_LENGTH} characters).`,
    blogTheme_invalid: 'Blog Theme must be text.',
    keyFeatures_too_long: `Key Features are too long (max ${PROFILE_FIELD_MAX_LENGTH} characters).`,
    keyFeatures_invalid: 'Key Features must be text.',
    pricingNotes_too_long: `Pricing is too long (max ${PROFILE_FIELD_MAX_LENGTH} characters).`,
    pricingNotes_invalid: 'Pricing must be text.',
    faqNotes_too_long: `FAQ is too long (max ${PROFILE_FIELD_MAX_LENGTH} characters).`,
    faqNotes_invalid: 'FAQ must be text.',
    targetAudience_too_long: `Target Audience is too long (max ${PROFILE_FIELD_MAX_LENGTH} characters).`,
    targetAudience_invalid: 'Target Audience must be text.',
  },
};

const ru: ProfileCopy = {
  heading: 'Профиль сайта',
  lead: 'Что агент знает о вашем сайте, прежде чем выбирать темы. Заполните поля — следующие статьи будут им следовать.',
  blogThemeHint:
    'Blog Theme важнее остальных: он определяет, какие темы и заголовки выберет агент. Key Features, Pricing и FAQ влияют на то, что статья говорит о продукте.',
  maxLengthHint: 'Не больше {max} символов. Пустое поле — «не задано».',
  backCta: 'Назад к сайту',
  projectNotFound: 'Такого сайта нет в вашем аккаунте.',
  fields: {
    summary: {
      label: 'Кратко о сайте',
      placeholder: 'О чём ваш сайт и для кого он, в нескольких предложениях.',
      hint: 'Короткое описание бизнеса. Дополняет выжимку, которую собрал наш краулер.',
    },
    blogTheme: {
      label: 'Тема блога',
      placeholder: 'Гайды и сравнения для домашней обжарки кофе.',
      hint: 'Тематическое поле блога. Агент выбирает темы статей внутри него.',
    },
    keyFeatures: {
      label: 'Ключевые преимущества и выгоды',
      placeholder: 'Одно преимущество или выгода на строку.',
      hint: 'Что упомянуть в статьях. Подходит и обычный текст, и список.',
    },
    pricingNotes: {
      label: 'Тарифы и цены',
      placeholder: 'Тарифы, срок пробного периода, что входит.',
      hint: 'Как у вас устроены цены, чтобы агент их не выдумывал.',
    },
    faqNotes: {
      label: 'Вопросы и ответы',
      placeholder: 'Сколько идёт доставка? — Три рабочих дня по ЕС.',
      hint: 'Вопросы, которые постоянно задают клиенты. Агент отвечает на них в статьях.',
    },
    targetAudience: {
      label: 'Целевая аудитория',
      placeholder: 'Домашние бариста, которые обжаривают зерно раз в неделю.',
      hint: 'Для кого блог: задачи читателей, их опыт и язык разговора.',
    },
  },
  saveCta: 'Сохранить',
  savingCta: 'Сохраняем…',
  savedBanner: 'Сохранено.',
  errorBanner: 'Сохранить профиль не получилось.',
  errors: {
    body: 'Запрос не прочитан. Обновите страницу и попробуйте снова.',
    unauthorized: 'Войдите снова.',
    notFound: 'Такого сайта нет в вашем аккаунте.',
    summary_too_long: `«Кратко о сайте» слишком длинное (не больше ${PROFILE_FIELD_MAX_LENGTH} символов).`,
    summary_invalid: '«Кратко о сайте» должно быть текстом.',
    blogTheme_too_long: `«Тема блога» слишком длинная (не больше ${PROFILE_FIELD_MAX_LENGTH} символов).`,
    blogTheme_invalid: '«Тема блога» должна быть текстом.',
    keyFeatures_too_long: `«Ключевые преимущества» слишком длинные (не больше ${PROFILE_FIELD_MAX_LENGTH} символов).`,
    keyFeatures_invalid: '«Ключевые преимущества» должны быть текстом.',
    pricingNotes_too_long: `Раздел о ценах слишком длинный (не больше ${PROFILE_FIELD_MAX_LENGTH} символов).`,
    pricingNotes_invalid: 'Раздел о ценах должен быть текстом.',
    faqNotes_too_long: `Раздел FAQ слишком длинный (не больше ${PROFILE_FIELD_MAX_LENGTH} символов).`,
    faqNotes_invalid: 'Раздел FAQ должен быть текстом.',
    targetAudience_too_long: `«Целевая аудитория» слишком длинная (не больше ${PROFILE_FIELD_MAX_LENGTH} символов).`,
    targetAudience_invalid: '«Целевая аудитория» должна быть текстом.',
  },
};

export function getProfileCopy(locale: 'en' | 'ru'): ProfileCopy {
  return locale === 'ru' ? ru : en;
}
