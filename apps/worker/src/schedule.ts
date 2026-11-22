/**
 * Календарь публикаций: когда следующий слот запуска и пора ли брать идею.
 *
 * Всё считается в «стеновых часах» проекта (`projects.timezone`), а не в UTC:
 * клиент просит «понедельник, 9 утра» и ждёт девять утра у себя, а не в
 * таймзоне сервера. Отсюда две функции-помощника поверх `Intl.DateTimeFormat`:
 * `wallClockOf` (момент → стеновые часы) и `utcMsOfWallClock` (обратно).
 *
 * Функции чистые: время и таймзона приходят аргументами, базы и сети нет.
 */

/** 7 дней в миллисекундах — знаменатель для `posts_per_week`. */
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Минимальная осмысленная частота: меньше одного поста в неделю не публикуем. */
export const MIN_POSTS_PER_WEEK = 1;

/** Верхняя граница частоты: защищает от `posts_per_week = 1_000_000`. */
export const MAX_POSTS_PER_WEEK = 56;

/** Вход для расчёта следующего слота — поля проекта + момент отсчёта. */
export interface SlotPlan {
  /** От какой точки считаем: обычно наступивший слот (`next_run_at`). */
  readonly from: Date;
  readonly postsPerWeek: number;
  /** 0 = воскресенье … 6 = суббота; `null` — день не задан. */
  readonly preferredWeekday: number | null;
  /** Час запуска, 0..23, в таймзоне проекта; `null` — час не задан. */
  readonly preferredHour: number | null;
  /** IANA-имя таймзоны (`Europe/Moscow`); неизвестное значение → UTC. */
  readonly timezone: string;
}

/** Стеновые часы: год, месяц (1–12), день, час, минута, секунда. */
interface WallClock {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

const partsCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timezone: string): Intl.DateTimeFormat {
  const cached = partsCache.get(timezone);
  if (cached !== undefined) {
    return cached;
  }
  // `h23` вместо `h24`: иначе часть локалей отдаёт полночь как «24».
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  partsCache.set(timezone, format);
  return format;
}

/** Проверить IANA-имя таймзоны: `Intl` бросает исключение на мусоре. */
export function isValidTimeZone(timezone: string): boolean {
  try {
    formatter(timezone);
    return true;
  } catch {
    return false;
  }
}

/** Таймзона значения из БД: пустое или неизвестное — UTC (иначе `Intl` упадёт). */
export function resolveTimeZone(timezone: string | null | undefined): string {
  const trimmed = timezone?.trim() ?? '';
  return trimmed === '' || !isValidTimeZone(trimmed) ? 'UTC' : trimmed;
}

/** Мгновение → стеновые часы в таймзоне. */
export function wallClockOf(at: Date, timezone: string): WallClock {
  const fields = new Map<string, string>();
  for (const part of formatter(timezone).formatToParts(at)) {
    fields.set(part.type, part.value);
  }
  const number = (type: string, fallback: number): number => {
    const value = Number.parseInt(fields.get(type) ?? '', 10);
    return Number.isNaN(value) ? fallback : value;
  };
  return {
    year: number('year', 1970),
    month: number('month', 1),
    day: number('day', 1),
    hour: number('hour', 0),
    minute: number('minute', 0),
    second: number('second', 0),
  };
}

/**
 * Стеновые часы → момент в UTC.
 *
 * Сдвиг таймзоны известен только относительно конкретного момента, а на границе
 * перевода часов один и тот же «стеновой» час встречается дважды (или не
 * встречается вовсе). Поэтому делаем прицел, снимаем сдвиг в этой точке
 * и один раз пересчитываем — этого хватает для всех реальных переходов.
 */
export function utcMsOfWallClock(wall: WallClock, timezone: string): number {
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
  const firstOffset = offsetOf(asUtc, timezone);
  const guess = asUtc - firstOffset;
  const secondOffset = offsetOf(guess, timezone);
  return secondOffset === firstOffset ? guess : asUtc - secondOffset;
}

/** Сдвиг таймзоны в миллисекундах: `стеновое − UTC` для момента `instantMs`. */
function offsetOf(instantMs: number, timezone: string): number {
  // Миллисекунды отбрасываем: стеновые часы показывают только секунды,
  // иначе в сдвиг попадёт остаток до 999 мс и момент уедет на «миллисекунду».
  const floored = Math.floor(instantMs / 1000) * 1000;
  const wall = wallClockOf(new Date(floored), timezone);
  const wallAsUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
  return wallAsUtc - floored;
}

/** День недели стеновой даты: 0 = воскресенье … 6 = суббота (как в схеме БД). */
function weekdayOfWallClock(wall: WallClock): number {
  return new Date(Date.UTC(wall.year, wall.month - 1, wall.day)).getUTCDay();
}

/**
 * Ближайший момент строго позже `from`, когда в таймзоне проекта указанный
 * день недели и час. Перебор 8 дней покрывает и «сегодня», и «следующую неделю».
 */
export function nextWallClockSlot(
  from: Date,
  timezone: string,
  weekday: number,
  hour: number,
): Date {
  const wall = wallClockOf(from, timezone);
  const todayWeekday = weekdayOfWallClock(wall);

  for (let dayShift = 0; dayShift <= 7; dayShift += 1) {
    const candidateWeekday = (todayWeekday + dayShift) % 7;
    if (candidateWeekday !== weekday) {
      continue;
    }
    const base = Date.UTC(wall.year, wall.month - 1, wall.day + dayShift);
    const candidate: WallClock = {
      year: new Date(base).getUTCFullYear(),
      month: new Date(base).getUTCMonth() + 1,
      day: new Date(base).getUTCDate(),
      hour,
      minute: 0,
      second: 0,
    };
    const ms = utcMsOfWallClock(candidate, timezone);
    if (ms > from.getTime()) {
      return new Date(ms);
    }
  }

  // Сюда не доходим: один из восьми дней всегда подходит.
  return new Date(from.getTime() + WEEK_MS);
}

/** Равномерный интервал между публикациями: 7 дней / постов в неделю. */
export function periodMs(postsPerWeek: number): number {
  const posts = clampPostsPerWeek(postsPerWeek);
  return WEEK_MS / posts;
}

/** Привести частоту к диапазону: не целое или ноль → один пост в неделю. */
export function clampPostsPerWeek(postsPerWeek: number): number {
  if (!Number.isFinite(postsPerWeek)) {
    return MIN_POSTS_PER_WEEK;
  }
  const value = Math.trunc(postsPerWeek);
  if (value < MIN_POSTS_PER_WEEK) {
    return MIN_POSTS_PER_WEEK;
  }
  return Math.min(value, MAX_POSTS_PER_WEEK);
}

/**
 * Следующий слот запуска проекта.
 *
 * - Один пост в неделю и заданы день с часом → ровно этот день и час
 *   (следующий после `from`, строго позже — иначе тик зациклится).
 * - Постов несколько или пожеланий по дню нет → равномерный интервал
 *   `7 / posts_per_week` дней: «два дня в неделю» однозначного расписания
 *   не задаёт, а предсказуемый шаг лучше, чем молчаливый пропуск.
 */
export function nextRunAt(plan: SlotPlan): Date {
  const timezone = resolveTimeZone(plan.timezone);
  const posts = clampPostsPerWeek(plan.postsPerWeek);
  const fromMs = plan.from instanceof Date && !Number.isNaN(plan.from.getTime())
    ? plan.from.getTime()
    : Date.now();

  const hasDay = plan.preferredWeekday !== null && plan.preferredWeekday !== undefined;
  const hasHour = plan.preferredHour !== null && plan.preferredHour !== undefined;
  if (posts === MIN_POSTS_PER_WEEK && hasDay && hasHour) {
    const weekday = clampWeekday(plan.preferredWeekday);
    const hour = clampHour(plan.preferredHour);
    return nextWallClockSlot(new Date(fromMs), timezone, weekday, hour);
  }
  return new Date(fromMs + periodMs(posts));
}

/** День недели в диапазон 0..6: за его пределами — понедельник (рабочий день). */
function clampWeekday(weekday: number | null): number {
  if (weekday === null || !Number.isFinite(weekday)) {
    return 1;
  }
  const value = Math.trunc(weekday);
  return value >= 0 && value <= 6 ? value : 1;
}

/** Час в диапазон 0..23: за границей — 9 утра по местному. */
function clampHour(hour: number | null): number {
  if (hour === null || !Number.isFinite(hour)) {
    return 9;
  }
  const value = Math.trunc(hour);
  return value >= 0 && value <= 23 ? value : 9;
}

/**
 * Настало ли время брать идею: `not_before` пусто — брать можно сразу,
 * иначе — не раньше этого момента.
 */
export function isIdeaDue(notBefore: Date | null, at: Date): boolean {
  if (notBefore === null) {
    return true;
  }
  return notBefore.getTime() <= at.getTime();
}
