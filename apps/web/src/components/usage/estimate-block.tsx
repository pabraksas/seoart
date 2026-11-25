'use client';

import { useEffect, useState } from 'react';

import { formatCostUsd, formatTokens } from '@/lib/usage-view';

export interface EstimateCopy {
  title: string;
  tokensWord: string;
  credits: string;
  basisMedian: string;
  basisFallback: string;
  onboarding: string;
  /** Пояснение: цена для клиента = стоимость API + 20%. */
  costNote: string;
}

interface EstimateData {
  basis: string;
  perArticle: { totalTokens: number; costUsd: number; clientCostUsd: number };
  oneTimeOnboarding?: { costUsd?: number; clientCostUsd?: number } | null;
}

/** `basis` из API: «median» — по успешным статьям, иначе — запасная оценка. */
const FALLBACK_BASES = new Set(['fallback', 'default', 'flat', 'global']);

/**
 * Прогноз токенов и стоимости рядом с кнопкой «Generate now».
 * Данные — из /api/usage/estimate?project=…; при любой ошибке блок просто
 * не появляется, страница проекта не ломается.
 */
export function EstimateBlock({ projectId, copy }: { projectId: string; copy: EstimateCopy }) {
  const [estimate, setEstimate] = useState<EstimateData | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/usage/estimate?project=${encodeURIComponent(projectId)}`, { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`status ${response.status}`);
        }
        return response.json() as Promise<EstimateData>;
      })
      .then((data) => {
        if (!cancelled) {
          setEstimate(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEstimate(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  if (estimate === null) {
    return null;
  }

  const fallback = FALLBACK_BASES.has(String(estimate.basis).toLowerCase());

  return (
    <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
      <p className="text-sm font-medium text-neutral-900">
        {copy.title}: ≈ {formatTokens(estimate.perArticle.totalTokens)} {copy.tokensWord} · ≈ {formatCostUsd(estimate.perArticle.clientCostUsd)} · {copy.credits}
      </p>
      <p className="mt-1 text-xs text-neutral-500">{copy.costNote}</p>
      <p className="mt-1 text-xs text-neutral-500">
        {fallback ? copy.basisFallback : copy.basisMedian}
      </p>
      <p className="mt-1 text-xs text-neutral-500">{copy.onboarding}</p>
    </div>
  );
}
