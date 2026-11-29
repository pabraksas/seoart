/**
 * Обратный отсчёт до момента в будущем: дни, часы, минуты.
 *
 * Чистая функция без часовых поясов и без текстов: на вход ISO-строка цели и
 * «сейчас» в миллисекундах, на выходе — структура, из которой компонент собирает
 * фразу на нужном языке (подписи живут в `countdown-copy.ts`). Разделение
 * намеренное: единицы измерения проверяются тестом, а тексты — паритетом ключей.
 *
 * Минутная точность — не экономия, а смысл: страница обновляет отсчёт раз в
 * минуту, и показывать секунды, которые всегда устаревают на секунду, честнее
 * не становится.
 */

/** Подписи единиц: короткая форма, которая встаёт после числа («3 дн.»). */
export interface CountdownUnitLabels {
  readonly days: string;
  readonly hours: string;
  readonly minutes: string;
}

/** Отсчёт до цели: осталось, меньше минуты, прошло, или данных нет. */
export type CountdownView =
  /** Больше минуты: разложено по дням, часам и минутам. */
  | {
      readonly kind: 'remaining';
      readonly days: number;
      readonly hours: number;
      readonly minutes: number;
    }
  /** До цели меньше минуты: показывать «меньше минуты», а не «0 мин». */
  | { readonly kind: 'lessThanMinute' }
  /** Момент уже наступил (или просрочен): `now` не раньше цели. */
  | { readonly kind: 'elapsed' }
  /** Даты нет или она не читается — показывать текст про отсутствие данных. */
  | { readonly kind: 'invalid' };

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * Сколько осталось до `endIso` относительно `nowMs`.
 *
 * `endIso` — любой текст, который понимает `Date` (ISO из Postgres, в том числе
 * с миллисекундами и `+00:00`). Пустая строка, `null` и битое значение дают
 * `invalid`: у страницы это состояние «не запланировано», а не «ноль».
 *
 * Отрицательный остаток — тоже штатный случай: цель могла наступить между
 * рендером страницы и обновлением отсчёта. Он даёт `elapsed`, а не ошибку.
 */
export function formatCountdown(
  endIso: string | null | undefined,
  nowMs: number,
): CountdownView {
  if (endIso === null || endIso === undefined || endIso === '') {
    return { kind: 'invalid' };
  }

  const end = Date.parse(endIso);
  if (Number.isNaN(end) || !Number.isFinite(nowMs)) {
    return { kind: 'invalid' };
  }

  const left = end - nowMs;
  if (left <= 0) {
    return { kind: 'elapsed' };
  }
  if (left < MINUTE_MS) {
    return { kind: 'lessThanMinute' };
  }

  // Остаток разбивается целыми числами: дробные минуты («12.4 мин») читаются
  // как неряшливость, а округление вверх показало бы «через 1 минуту» там,
  // где до цели ещё 50 секунд с хвостом.
  const days = Math.floor(left / DAY_MS);
  const hours = Math.floor((left % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((left % HOUR_MS) / MINUTE_MS);

  return { kind: 'remaining', days, hours, minutes };
}

/**
 * Отсчёт текстом: «3 дн. 2 ч. 5 мин», ведущие нули не показываются.
 *
 * Нулевые старшие единицы убираются («42 мин», а не «0 дн. 0 ч. 42 мин»): чем
 * короче фраза, тем легче её читать в карточке проекта. Для `elapsed` и
 * `invalid` — пустая строка: у этих состояний свои тексты, и они принадлежат
 * словарю, а не форматтеру.
 */
export function formatCountdownText(
  view: CountdownView,
  labels: CountdownUnitLabels,
): string {
  if (view.kind !== 'remaining') {
    return '';
  }

  const parts: string[] = [];
  if (view.days > 0) {
    parts.push(`${view.days} ${labels.days}`);
  }
  if (view.hours > 0) {
    parts.push(`${view.hours} ${labels.hours}`);
  }
  if (view.minutes > 0 || parts.length === 0) {
    parts.push(`${view.minutes} ${labels.minutes}`);
  }

  return parts.join(' ');
}
