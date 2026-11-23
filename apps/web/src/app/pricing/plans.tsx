'use client';

import Link from 'next/link';
import { useState, type KeyboardEvent, type MouseEvent } from 'react';

export interface Plan {
  readonly name: string;
  readonly price: string;
  readonly period: string;
  readonly articles: string;
  readonly projects: string;
  readonly cta: string;
  readonly tooltip: string;
  readonly highlighted: boolean;
}

interface PlansProps {
  readonly plans: Plan[];
  /** Базовый путь CTA: /register для гостя, /app для авторизованного. */
  readonly planBase: string;
  readonly articlesLabel: string;
  readonly projectsLabel: string;
}

function planSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

/**
 * Сетка карточек тарифов.
 *
 * Каждая карточка — `div role="radio"` с tabIndex=0: клик или Space/Enter
 * выделяет рамкой, можно переключаться туда-сюда. CTA — отдельный `<Link>`
 * внутри карточки; клик по нему не меняет выбранный тариф (stopPropagation).
 * Тултип с подробным описанием показывается при наведении и фокусе с клавиатуры.
 */
export function Plans({ plans, planBase, articlesLabel, projectsLabel }: PlansProps) {
  // Выбранный по умолчанию — тариф с highlighted: true (или первый).
  const [selected, setSelected] = useState<string>(
    plans.find((p) => p.highlighted)?.name ?? plans[0]?.name ?? '',
  );
  // Карточка, к которой привязан видимый тултип (hover или keyboard focus).
  const [tooltipTarget, setTooltipTarget] = useState<string | null>(null);

  function handleCardClick(event: MouseEvent<HTMLDivElement>, planName: string) {
    // Клик по CTA-ссылке не должен переключать выбор.
    if (event.target instanceof HTMLElement && event.target.closest('a')) {
      return;
    }
    setSelected(planName);
  }

  function handleCardKeyDown(event: KeyboardEvent<HTMLDivElement>, plan: Plan) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      setSelected(plan.name);
    }
  }

  return (
    <ul className="grid gap-6 sm:grid-cols-3" role="radiogroup" aria-label="Plan">
      {plans.map((plan) => {
        const isSelected = plan.name === selected;
        const showTooltip = tooltipTarget === plan.name;
        const tooltipId = `plan-tooltip-${planSlug(plan.name)}`;

        return (
          <li key={plan.name} className="relative">
            <div
              role="radio"
              aria-checked={isSelected}
              aria-describedby={tooltipId}
              tabIndex={0}
              onClick={(e) => handleCardClick(e, plan.name)}
              onKeyDown={(e) => handleCardKeyDown(e, plan)}
              onMouseEnter={() => setTooltipTarget(plan.name)}
              onMouseLeave={() => setTooltipTarget(null)}
              onFocus={() => setTooltipTarget(plan.name)}
              onBlur={() => setTooltipTarget(null)}
              className={
                isSelected
                  ? 'flex h-full w-full cursor-pointer flex-col gap-6 rounded-xl border-2 border-neutral-900 p-6 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900'
                  : 'flex h-full w-full cursor-pointer flex-col gap-6 rounded-xl border border-neutral-200 p-6 text-left hover:border-neutral-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900'
              }
            >
              <div className="flex flex-col gap-1">
                <span className="text-lg font-semibold">{plan.name}</span>
                <span className="text-3xl font-semibold tracking-tight">
                  {plan.price}
                  <span className="ml-1 text-sm font-normal text-neutral-500">{plan.period}</span>
                </span>
              </div>

              <dl className="space-y-2 text-sm text-neutral-600">
                <div className="flex items-baseline justify-between gap-4">
                  <dt>{articlesLabel}</dt>
                  <dd className="font-medium text-neutral-900">{plan.articles}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt>{projectsLabel}</dt>
                  <dd className="font-medium text-neutral-900">{plan.projects}</dd>
                </div>
              </dl>

              {/* CTA ведёт в следующий шаг: регистрация или кабинет; сам checkout появится вместе с биллингом (M5). */}
              <Link
                href={`${planBase}?plan=${planSlug(plan.name)}`}
                className="mt-auto inline-flex justify-center rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700"
              >
                {plan.cta}
              </Link>
            </div>

            {/* Кастомный тултип: виден при hover или keyboard focus карточки. */}
            <div
              id={tooltipId}
              role="tooltip"
              className={
                showTooltip
                  ? 'pointer-events-none absolute -top-2 left-1/2 z-50 w-64 -translate-x-1/2 -translate-y-full rounded-lg border border-neutral-200 bg-white px-4 py-3 text-sm text-neutral-700 shadow-lg'
                  : 'pointer-events-none absolute -top-2 left-1/2 z-50 hidden w-64 -translate-x-1/2 -translate-y-full rounded-lg border border-neutral-200 bg-white px-4 py-3 text-sm text-neutral-700 shadow-lg'
              }
            >
              {plan.tooltip}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
