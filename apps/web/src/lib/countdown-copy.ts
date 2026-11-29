/**
 * Тексты обратного отсчёта на странице проекта (en/ru).
 *
 * Отдельный словарь, как `schedule-copy.ts`: общий i18n не разрастается —
 * страница с таймером не тянет за собой весь словарь приложения. Единицы
 * измерения («дн.», «мин») — тоже здесь: они часть фразы, а не вычислений.
 *
 * Сами вычисления — в `countdown-view.ts`; здесь только строки и их паритет по
 * ключам (проверяется тестом).
 */

import type { CountdownUnitLabels } from './countdown-view';
import { LOCALES, type Locale } from './i18n';

export interface CountdownCopy {
  /** Строка про статью: «Следующая статья». */
  readonly nextArticleLabel: string;
  /** Строка про тикер: «Ближайший тик планировщика». */
  readonly nextTickLabel: string;
  /** У проекта нет слота (`next_run_at` пустой). */
  readonly notScheduled: string;
  /** Слот статьи уже наступил, но задача ещё не поставлена. */
  readonly slotArrived: string;
  /** Обещанный тик уже просрочен: очередь, по идее, вот-вот снимет задачу. */
  readonly tickOverdue: string;
  /** В `scheduler_state` нет строки: планировщик ещё не запускался. */
  readonly noTickData: string;
  /** Осталось меньше минуты. */
  readonly lessThanMinute: string;
  /** Предлог перед отсчётом: «через 5 мин» / «in 5 min». */
  readonly in: string;
  /** Короткие подписи единиц — их берёт `formatCountdownText`. */
  readonly units: CountdownUnitLabels;
}

const en: CountdownCopy = {
  nextArticleLabel: 'Next article',
  nextTickLabel: 'Next scheduler tick',
  notScheduled: 'Not scheduled',
  slotArrived: 'Slot is due, waiting for the next tick',
  tickOverdue: 'already queued',
  noTickData: 'the scheduler has not reported a tick yet',
  lessThanMinute: 'less than a minute',
  in: 'in',
  units: { days: 'd', hours: 'h', minutes: 'min' },
};

const ru: CountdownCopy = {
  nextArticleLabel: 'Следующая статья',
  nextTickLabel: 'Ближайший тик планировщика',
  notScheduled: 'Не запланировано',
  slotArrived: 'Слот наступил, ждём ближайший тик',
  tickOverdue: 'уже в очереди',
  noTickData: 'планировщик ещё не сообщал о тиках',
  lessThanMinute: 'меньше минуты',
  in: 'через',
  units: { days: 'дн.', hours: 'ч.', minutes: 'мин' },
};

const copy: Record<Locale, CountdownCopy> = { en, ru };

/** Тексты отсчёта для локали; список локалей замкнут (`LOCALES`). */
export function getCountdownCopy(locale: Locale): CountdownCopy {
  return copy[locale];
}

/** Для теста на паритет: ключи обеих локалей должны совпадать. */
export const COUNTDOWN_LOCALES: readonly Locale[] = LOCALES;
