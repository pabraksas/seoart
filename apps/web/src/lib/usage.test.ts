import { describe, expect, it } from 'vitest';

import type { SqlExecutor } from './billing';
import {
  ALL_PROJECTS,
  ARTICLES_LIST_LIMIT,
  DEFAULT_ESTIMATE_ARTICLES,
  DEFAULT_USAGE_DAYS,
  ESTIMATE_ARTICLES_MAX,
  FALLBACK_MODEL,
  FALLBACK_ONBOARDING,
  FALLBACK_STEPS,
  SAMPLE_ARTICLES_MAX,
  UNKNOWN_STEP,
  USAGE_DAYS_ALLOWED,
  buildEstimate,
  buildUsageReport,
  clampArticles,
  clientCostUsdFromParts,
  daySeries,
  dominantModel,
  effectiveClientCostUsd,
  estimateNote,
  fastModelFromRows,
  fetchEstimateSample,
  fetchUsageReport,
  isoOrNull,
  median,
  medianTokens,
  microToUsd,
  normalizeUsd,
  parseArticlesParam,
  parseDaysParam,
  parseProjectParam,
  periodStart,
  sampleSize,
  stepCost,
  stepMedians,
  stepRank,
  sumUsd,
  toByDay,
  toByModel,
  toByStep,
  toNumber,
  toTokenCount,
  toTotals,
  toUsageArticle,
  tokensByModel,
  utcDayKey,
  usdToMicro,
  type ArticleRow,
  type DayGroupRow,
  type EstimateSampleRow,
  type GroupRow,
} from './usage';

const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-11-25T13:45:30.000Z');

/** Заглушка `SqlExecutor`: помнит запросы, ничего не читает. */
function recorder(result: unknown[] = []): {
  sql: SqlExecutor;
  queries: { text: string; params: unknown[] }[];
} {
  const queries: { text: string; params: unknown[] }[] = [];
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    queries.push({ text: strings.join('?'), params: values });
    return Promise.resolve(result);
  }) as unknown as SqlExecutor;
  return { sql, queries };
}

function groupRow(
  key: string,
  prompt: unknown,
  completion: unknown,
  cost: unknown,
  calls: unknown,
): GroupRow {
  return { key, prompt_tokens: prompt, completion_tokens: completion, cost_usd: cost, calls };
}

function dayRow(
  day: string,
  prompt: unknown,
  completion: unknown,
  cost: unknown,
  articles: unknown,
): DayGroupRow {
  return {
    day,
    prompt_tokens: prompt,
    completion_tokens: completion,
    cost_usd: cost,
    calls: articles,
    articles,
  };
}

function articleRow(overrides: Partial<ArticleRow> = {}): ArticleRow {
  return {
    id: 'a1',
    project_id: PROJECT,
    slug: 'kak-sdelat',
    title: 'Как сделать',
    project_name: 'Робофабрика',
    prompt_tokens: '1000',
    completion_tokens: '5000',
    cost_usd: '0.500000',
    published_at: '2026-11-20 10:00:00+00',
    ...overrides,
  };
}

/** Вызов модели одной статьи: `cost` строкой — как numeric(12,6) из базы. */
function call(
  articleId: string,
  step: string | null,
  model: string,
  prompt: number,
  completion: number,
  cost: string,
): EstimateSampleRow {
  return {
    article_id: articleId,
    step,
    model,
    prompt_tokens: prompt,
    completion_tokens: completion,
    cost_usd: cost,
  };
}

/**
 * Выборка из двух успешных статей.
 * A1: crawl два вызова (100/50 + 100/60), write один (1000/5000).
 * A2: crawl один (300/100), write один (2000/9000).
 */
const SAMPLE: EstimateSampleRow[] = [
  call('A1', 'crawl', 'fast/m', 100, 50, '0.010000'),
  call('A1', 'crawl', 'fast/m', 100, 60, '0.010000'),
  call('A1', 'write', 'strong/m', 1000, 5000, '0.500000'),
  call('A2', 'crawl', 'fast/m', 300, 100, '0.050000'),
  call('A2', 'write', 'strong/m', 2000, 9000, '1.500000'),
];

const PRICES = {
  'fast/m': { prompt: 0.000001, completion: 0.000002 },
  'strong/m': { prompt: 0.000002, completion: 0.000003 },
};

describe('median и токены', () => {
  it('медiana нечётного и чётного набора, null для пустого', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 10, 20])).toBe(6);
    expect(median([])).toBeNull();
    expect(median([7])).toBe(7);
  });

  it('medianTokens округляет и не отдаёт отрицательное', () => {
    expect(medianTokens([1, 2])).toBe(2);
    expect(medianTokens([1, 4])).toBe(3);
    expect(medianTokens([])).toBe(0);
    expect(medianTokens([-5, -1])).toBe(0);
  });

  it('stepRank: порядок пайплайна, неизвестный шаг — в конец', () => {
    expect(stepRank('crawl')).toBeLessThan(stepRank('write'));
    expect(stepRank('write')).toBeLessThan(stepRank('meta'));
    expect(stepRank('мусор')).toBeGreaterThan(stepRank('ideas'));
  });
});

describe('числа из postgres.js', () => {
  it('toNumber читает number, bigint и строку numeric', () => {
    expect(toNumber(5)).toBe(5);
    expect(toNumber(123_456_789_012n)).toBe(123_456_789_012);
    expect(toNumber('0.180465')).toBe(0.180465);
    expect(toNumber(' 42 ')).toBe(42);
    expect(toNumber(null)).toBe(0);
    expect(toNumber(undefined)).toBe(0);
    expect(toNumber('abc')).toBe(0);
    expect(toNumber(Number.NaN)).toBe(0);
  });

  it('toTokenCount оставляет целое ≥ 0', () => {
    expect(toTokenCount('1234')).toBe(1234);
    expect(toTokenCount(-7)).toBe(0);
    expect(toTokenCount(2.9)).toBe(2);
  });

  it('деньги складываются без дрейфа плавающей точки', () => {
    expect(sumUsd([0.1, 0.2])).toBe(0.3);
    expect(sumUsd([0.180465, 0.4893, 2.345025, 0.466125, 0])).toBe(3.480915);
    expect(sumUsd([])).toBe(0);
  });

  it('сетка numeric(12,6) сохраняется', () => {
    expect(normalizeUsd('2.345025')).toBe(2.345025);
    expect(normalizeUsd('0.000001')).toBe(0.000001);
    expect(usdToMicro('0.000001')).toBe(1);
    expect(microToUsd(1_000_000)).toBe(1);
  });

  it('нулевая стоимость не превращается в -0', () => {
    expect(Object.is(microToUsd(0), 0)).toBe(true);
    expect(Object.is(normalizeUsd('-0.000000'), 0)).toBe(true);
    expect(Object.is(sumUsd([0, 0]), 0)).toBe(true);
  });
});

describe('параметры запроса', () => {
  it('days принимает только 7, 30, 90; пусто — 30', () => {
    for (const days of USAGE_DAYS_ALLOWED) {
      expect(parseDaysParam(String(days))).toBe(days);
    }
    expect(parseDaysParam(null)).toBe(DEFAULT_USAGE_DAYS);
    expect(parseDaysParam('')).toBe(DEFAULT_USAGE_DAYS);
    expect(parseDaysParam(' 30 ')).toBe(30);
    expect(parseDaysParam('14')).toBeNull();
    expect(parseDaysParam('0')).toBeNull();
    expect(parseDaysParam('-30')).toBeNull();
    expect(parseDaysParam('abc')).toBeNull();
    expect(parseDaysParam('30d')).toBeNull();
    expect(parseDaysParam('3.0')).toBeNull();
  });

  it('project: all и пусто — без фильтра, uuid — фильтр, мусор — отказ', () => {
    expect(parseProjectParam(null)).toEqual({ ok: true, projectId: null });
    expect(parseProjectParam('')).toEqual({ ok: true, projectId: null });
    expect(parseProjectParam(ALL_PROJECTS)).toEqual({ ok: true, projectId: null });
    expect(parseProjectParam(ACCOUNT)).toEqual({ ok: true, projectId: ACCOUNT });
    expect(parseProjectParam('all-projects')).toEqual({ ok: false });
    expect(parseProjectParam(`${ACCOUNT} OR 1=1`)).toEqual({ ok: false });
  });

  it('articles: 1..20, пусто — 1, всё остальное — отказ', () => {
    expect(parseArticlesParam('1')).toBe(1);
    expect(parseArticlesParam(String(ESTIMATE_ARTICLES_MAX))).toBe(ESTIMATE_ARTICLES_MAX);
    expect(parseArticlesParam(null)).toBe(DEFAULT_ESTIMATE_ARTICLES);
    expect(parseArticlesParam('')).toBe(DEFAULT_ESTIMATE_ARTICLES);
    expect(parseArticlesParam('0')).toBeNull();
    expect(parseArticlesParam('21')).toBeNull();
    expect(parseArticlesParam('1.5')).toBeNull();
    expect(parseArticlesParam('-3')).toBeNull();
    expect(parseArticlesParam('abc')).toBeNull();
  });

  it('clampArticles не выпускает за границы даже при прямом вызове', () => {
    expect(clampArticles(0)).toBe(1);
    expect(clampArticles(-10)).toBe(1);
    expect(clampArticles(999)).toBe(ESTIMATE_ARTICLES_MAX);
    expect(clampArticles('7')).toBe(7);
  });
});

describe('окно и дни', () => {
  it('periodStart: полночь UTC, days включая сегодня', () => {
    expect(periodStart(NOW, 7).toISOString()).toBe('2026-11-19T00:00:00.000Z');
    expect(periodStart(NOW, 30).toISOString()).toBe('2026-10-27T00:00:00.000Z');
    expect(periodStart(NOW, 90).toISOString()).toBe('2026-08-28T00:00:00.000Z');
  });

  it('daySeries даёт ровно days дат без пропусков', () => {
    const series = daySeries(periodStart(NOW, 30), 30);
    expect(series).toHaveLength(30);
    expect(series[0]).toBe('2026-10-27');
    expect(series[29]).toBe('2026-11-25');
  });

  it('daySeries переходит через границу месяца и года', () => {
    const yearStart = new Date('2027-01-03T05:00:00.000Z');
    expect(daySeries(periodStart(yearStart, 7), 7)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });

  it('utcDayKey и isoOrNull читают Date и строку, мусор — null', () => {
    expect(utcDayKey(new Date('2026-11-25T23:59:00Z'))).toBe('2026-11-25');
    expect(utcDayKey('2026-11-25T00:00:00Z')).toBe('2026-11-25');
    expect(utcDayKey('не дата')).toBeNull();
    expect(utcDayKey(null)).toBeNull();
    expect(isoOrNull('2026-11-20 10:00:00+00')).toBe('2026-11-20T10:00:00.000Z');
    expect(isoOrNull(null)).toBeNull();
    expect(isoOrNull('')).toBeNull();
    expect(isoOrNull('мусор')).toBeNull();
  });
});

describe('сборка статистики', () => {
  it('toTotals: bigint-строки, money из numeric, totalTokens из слагаемых', () => {
    const totals = toTotals({
      prompt_tokens: '18628',
      completion_tokens: 40861n,
      cost_usd: '3.480915',
      calls: '38',
      articles: '2',
    });
    expect(totals).toEqual({
      promptTokens: 18628,
      completionTokens: 40861,
      totalTokens: 59489,
      costUsd: 3.480915,
      clientCostUsd: 4.177098,
      calls: 38,
      articles: 2,
    });
  });

  it('toTotals для пустого окна — нули', () => {
    expect(toTotals(undefined).totalTokens).toBe(0);
    expect(toTotals(undefined).costUsd).toBe(0);
  });

  it('toByStep: порядок пайплайна и unknown для шага без имени', () => {
    const steps = toByStep([
      groupRow('write', '5000', '30000', '2.345025', '5'),
      groupRow('', '10', '10', '0', '1'),
      groupRow('crawl', '2000', '1000', '0.180465', '8'),
    ]);
    expect(steps.map((row) => row.step)).toEqual(['crawl', 'write', UNKNOWN_STEP]);
    expect(steps[0]?.costUsd).toBe(0.180465);
    expect(steps[1]?.calls).toBe(5);
  });

  it('toByModel: по весу, при равенстве — по имени', () => {
    const models = toByModel([
      groupRow('b/ernie', '1000', '5000', '0.5', '3'),
      groupRow('a/particle', '1000', '5000', '0', '4'),
      groupRow('c/big', '9000', '5000', '1', '2'),
    ]);
    expect(models.map((row) => row.model)).toEqual(['c/big', 'a/particle', 'b/ernie']);
  });

  it('toByDay: пустые дни достроены, дубликаты сложены, дни вне окна отброшены', () => {
    const from = periodStart(NOW, 7);
    const rows = [
      dayRow('2026-11-25', '100', '200', '0.000001', '1'),
      dayRow('2026-11-25', '100', '200', '0.000002', '1'),
      dayRow('2026-11-24', '7', '8', '0', '0'),
      dayRow('2026-11-01', '999', '999', '9', '9'),
      dayRow('мусор', '1', '1', '1', '1'),
    ];
    const days = toByDay(rows, daySeries(from, 7));

    expect(days).toHaveLength(7);
    expect(days[6]).toEqual({
      date: '2026-11-25',
      promptTokens: 200,
      completionTokens: 400,
      costUsd: 0.000003,
      clientCostUsd: 0.000004,
      articles: 2,
    });
    expect(days[5]?.costUsd).toBe(0);
    expect(days.filter((day) => day.date === '2026-11-01')).toHaveLength(0);
    expect(days.reduce((acc, day) => acc + day.promptTokens, 0)).toBe(207);
  });

  it('toUsageArticle: snake_case → поля контракта, projectId есть, дата → ISO или null', () => {
    const article = toUsageArticle(articleRow());
    expect(article).toEqual({
      id: 'a1',
      projectId: PROJECT,
      slug: 'kak-sdelat',
      title: 'Как сделать',
      projectName: 'Робофабрика',
      promptTokens: 1000,
      completionTokens: 5000,
      costUsd: 0.5,
      clientCostUsd: 0.6,
      publishedAt: '2026-11-20T10:00:00.000Z',
    });
    expect(toUsageArticle(articleRow({ published_at: null })).publishedAt).toBeNull();
  });

  it('buildUsageReport: весь контракт и период из now/days', () => {
    const report = buildUsageReport({
      now: NOW,
      days: 30,
      totals: {
        prompt_tokens: '18628',
        completion_tokens: '40861',
        cost_usd: '3.480915',
        calls: '38',
        articles: '2',
      },
      byStep: [groupRow('write', '5000', '30000', '2.345025', '5')],
      byModel: [groupRow('strong/m', '5000', '30000', '2.345025', '5')],
      byDay: [dayRow('2026-11-22', '5000', '30000', '2.345025', '1')],
      articles: [articleRow()],
    });

    expect(report.period).toEqual({
      days: 30,
      from: '2026-10-27T00:00:00.000Z',
      to: '2026-11-25T13:45:30.000Z',
    });
    expect(report.totals.totalTokens).toBe(59489);
    expect(report.byDay).toHaveLength(30);
    expect(report.byDay[26]?.date).toBe('2026-11-22');
    expect(report.byDay[26]?.costUsd).toBe(2.345025);
    expect(report.byStep[0]?.step).toBe('write');
    expect(report.articles[0]?.projectName).toBe('Робофабрика');
  });
});

describe('SQL статистики', () => {
  it('все пять запросов ограничены аккаунтом и окном', async () => {
    const { sql, queries } = recorder();
    await fetchUsageReport(sql, { accountId: ACCOUNT, projectId: null, days: 7, now: NOW });

    expect(queries).toHaveLength(5);
    for (const query of queries) {
      expect(query.text).toContain('l.account_id = ?');
      expect(query.text).toContain('l.created_at >= ?');
      expect(query.text).toContain('l.created_at < ?');
      expect(query.text).toContain('::uuid IS NULL OR l.project_id = ?::uuid');
      expect(query.params[0]).toBe(ACCOUNT);
    }
    expect(queries[4]?.text).toContain('LIMIT ?');
    expect(queries[4]?.params).toContain(ARTICLES_LIST_LIMIT);
    // projectId нужен ссылке на статью в UI — он в выборке и в GROUP BY.
    expect(queries[4]?.text).toContain('a.project_id');
  });

  it('фильтр проекта уходит параметром, текст запроса не меняется', async () => {
    const without = recorder();
    await fetchUsageReport(without.sql, { accountId: ACCOUNT, projectId: null, days: 30, now: NOW });

    const withProject = recorder();
    await fetchUsageReport(withProject.sql, {
      accountId: ACCOUNT,
      projectId: OTHER,
      days: 30,
      now: NOW,
    });

    expect(withProject.queries[0]?.text).toBe(without.queries[0]?.text);
    expect(withProject.queries[0]?.params).toContain(OTHER);
  });

  it('выборка прогноза берёт только ready/published своего аккаунта и ≤20 статей', async () => {
    const { sql, queries } = recorder();
    await fetchEstimateSample(sql, { accountId: ACCOUNT, projectId: null });

    const [query] = queries;
    expect(query?.text).toContain('p.account_id = ?');
    expect(query?.text).toContain("a.status IN ('ready', 'published')");
    expect(query?.text).toContain('ORDER BY coalesce(a.published_at, a.updated_at) DESC');
    expect(query?.text).toContain('LIMIT ?');
    expect(query?.params).toEqual([ACCOUNT, null, null, SAMPLE_ARTICLES_MAX, ACCOUNT]);
  });
});

describe('медианы прогноза', () => {
  it('sampleSize и tokensByModel по статьям и моделям', () => {
    expect(sampleSize(SAMPLE)).toBe(2);
    expect(sampleSize([])).toBe(0);
    expect(tokensByModel(SAMPLE).get('strong/m')).toBe(17_000);
    expect(tokensByModel(SAMPLE).get('fast/m')).toBe(710);
  });

  it('stepMedians сворачивает вызовы к «статья × шаг», потом медиана по статьям', () => {
    const steps = stepMedians(SAMPLE);
    expect(steps.map((step) => step.step)).toEqual(['crawl', 'write']);
    expect(steps[0]).toEqual({
      step: 'crawl',
      model: 'fast/m',
      promptTokens: 250,
      completionTokens: 105,
      costUsd: 0.035,
    });
    expect(steps[1]).toEqual({
      step: 'write',
      model: 'strong/m',
      promptTokens: 1500,
      completionTokens: 7000,
      costUsd: 1,
    });
  });

  it('шаг без имени попадает в bucket unknown и не роняет медиану', () => {
    const steps = stepMedians([
      call('A1', null, 'fast/m', 10, 20, '0'),
      call('A2', null, 'fast/m', 30, 40, '0'),
    ]);
    expect(steps).toHaveLength(1);
    expect(steps[0]?.step).toBe(UNKNOWN_STEP);
    expect(steps[0]?.promptTokens).toBe(20);
  });

  it('dominantModel: максимум токенов, при равенстве — имя раньше', () => {
    expect(dominantModel(new Map([['a/m', 1], ['b/m', 5]]), 'fallback')).toBe('b/m');
    expect(dominantModel(new Map([['b/m', 5], ['a/m', 5]]), 'fallback')).toBe('a/m');
    expect(dominantModel(new Map<string, number>(), 'fallback')).toBe('fallback');
  });

  it('fastModelFromRows ищет crawl, потом meta, потом research', () => {
    expect(fastModelFromRows(SAMPLE)).toBe('fast/m');
    expect(fastModelFromRows([call('A1', 'meta', 'meta/m', 1, 1, '0')])).toBe('meta/m');
    expect(fastModelFromRows([call('A1', 'write', 'strong/m', 1, 1, '0')])).toBeNull();
  });
});

describe('buildEstimate: история', () => {
  it('токены статьи — сумма медиан шагов, модель — доминирующая', () => {
    const estimate = buildEstimate({ rows: SAMPLE, articles: 1, priceTable: null });

    expect(estimate.basis).toBe('history');
    expect(estimate.sampleSize).toBe(2);
    expect(estimate.perArticle.promptTokens).toBe(1750);
    expect(estimate.perArticle.completionTokens).toBe(7105);
    expect(estimate.perArticle.totalTokens).toBe(8855);
    expect(estimate.perArticle.model).toBe('strong/m');
  });

  it('без таблицы цен деньги — медиана cost_usd истории, priceSource=history', () => {
    const estimate = buildEstimate({ rows: SAMPLE, articles: 1, priceTable: null });
    expect(estimate.priceSource).toBe('history');
    expect(estimate.perArticle.costUsd).toBe(1.035);
  });

  it('с ценами OpenRouter стоимость считается по ним', () => {
    const estimate = buildEstimate({ rows: SAMPLE, articles: 1, priceTable: PRICES });
    expect(estimate.priceSource).toBe('openrouter');
    expect(estimate.perArticle.costUsd).toBe(0.02446);
  });

  it('бесплатные модели: цена 0 настоящая, и статья стоит 0 USD', () => {
    const free = {
      'fast/m': { prompt: 0, completion: 0 },
      'strong/m': { prompt: 0, completion: 0 },
    };
    const estimate = buildEstimate({ rows: SAMPLE, articles: 5, priceTable: free });
    expect(estimate.priceSource).toBe('openrouter');
    expect(estimate.perArticle.costUsd).toBe(0);
    expect(estimate.total.costUsd).toBe(0);
  });

  it('цены не хватает по одной платной модели — её шаг берётся из истории, остальные по прайсу', () => {
    const partial = { 'fast/m': PRICES['fast/m'] };
    const estimate = buildEstimate({ rows: SAMPLE, articles: 2, priceTable: partial });

    expect(estimate.priceSource).toBe('history');
    // crawl по прайсу (0.00046) + write по медиане cost_usd этого шага (1.0)
    expect(estimate.perArticle.costUsd).toBe(1.00046);
  });

  it('total = perArticle × articles, деньги в сетке 6 знаков', () => {
    const estimate = buildEstimate({ rows: SAMPLE, articles: 3, priceTable: PRICES });
    expect(estimate.total).toEqual({
      promptTokens: 5250,
      completionTokens: 21_315,
      totalTokens: 26_565,
      costUsd: 0.07338,
      clientCostUsd: 0.088056,
    });
  });

  it('онбординг — отдельная оценка по быстрой модели истории', () => {
    const estimate = buildEstimate({ rows: SAMPLE, articles: 1, priceTable: PRICES });
    expect(estimate.oneTimeOnboarding).toEqual({
      promptTokens: FALLBACK_ONBOARDING.promptTokens,
      completionTokens: FALLBACK_ONBOARDING.completionTokens,
      costUsd: 0.021,
      clientCostUsd: 0.0252,
    });
    expect(estimate.total.costUsd).not.toBe(
      estimate.perArticle.costUsd + estimate.oneTimeOnboarding.costUsd,
    );
  });
});

describe('buildEstimate: пустая история', () => {
  it('basis=fallback: константы по токенам, деньги 0 (модели справочные — :free)', () => {
    const estimate = buildEstimate({ rows: [], articles: 1, priceTable: null });

    expect(estimate.basis).toBe('fallback');
    expect(estimate.sampleSize).toBe(0);
    expect(estimate.perArticle.model).toBe(FALLBACK_MODEL);
    // 3.480915 здесь быть не может: это сумма старых консервативных оценок,
    // а справочные модели бесплатны (`:free`) — стоимость 0.
    expect(estimate.perArticle.costUsd).toBe(0);
    expect(estimate.total.costUsd).toBe(0);
    expect(estimate.oneTimeOnboarding.costUsd).toBe(0);
    expect(estimate.priceSource).toBe('openrouter');
    expect(estimate.note).toContain('no successful articles yet');
    expect(estimate.note).toContain('every model is free (:free)');
  });

  it('константы складываются в ~59 500 токенов на статью', () => {
    const prompt = FALLBACK_STEPS.reduce((acc, step) => acc + step.promptTokens, 0);
    const completion = FALLBACK_STEPS.reduce((acc, step) => acc + step.completionTokens, 0);
    const estimate = buildEstimate({ rows: [], articles: 1, priceTable: null });

    expect(estimate.perArticle.promptTokens).toBe(prompt);
    expect(estimate.perArticle.completionTokens).toBe(completion);
    expect(estimate.perArticle.totalTokens).toBe(59_489);
  });

  it('если цена OpenRouter есть — она и используется, включая 0 для :free', () => {
    const table = {
      'particle-ai/particle-1:free': { prompt: 0, completion: 0 },
      'baidu/ernie-5.5-flash-preview:free': { prompt: 0, completion: 0.000001 },
    };
    const estimate = buildEstimate({ rows: [], articles: 2, priceTable: table });

    // 7700 + 25410 + 4304 completion-токена платных шагов по $1/млн.
    expect(estimate.priceSource).toBe('openrouter');
    expect(estimate.perArticle.costUsd).toBe(0.037414);
    expect(estimate.total.costUsd).toBe(0.074828);
    // Онбординг идёт по «быстрой» модели истории, а её нет → сильная модель.
    expect(estimate.oneTimeOnboarding.costUsd).toBe(0.006);
  });
});

describe('clientCostUsd: клиентская цена = реальная + 20% сверху', () => {
  it('toTotals: 3.480915 → 4.177098', () => {
    const totals = toTotals({
      prompt_tokens: '18628',
      completion_tokens: '40861',
      cost_usd: '3.480915',
      calls: '38',
      articles: '2',
    });
    expect(totals.costUsd).toBe(3.480915);
    expect(totals.clientCostUsd).toBe(4.177098);
  });

  it('toTotals: free (0) → 0, наценка от нуля — ноль', () => {
    const totals = toTotals({
      prompt_tokens: '100',
      completion_tokens: '200',
      cost_usd: '0',
      calls: '1',
      articles: '1',
    });
    expect(totals.clientCostUsd).toBe(0);
  });

  it('toByStep: клиентская цена у каждой строки', () => {
    const steps = toByStep([groupRow('write', '5000', '30000', '2.345025', '5')]);
    expect(steps[0]?.costUsd).toBe(2.345025);
    expect(steps[0]?.clientCostUsd).toBe(2.81403);
  });

  it('toByModel: клиентская цена у каждой строки', () => {
    const models = toByModel([groupRow('strong/m', '5000', '30000', '2.345025', '5')]);
    expect(models[0]?.costUsd).toBe(2.345025);
    expect(models[0]?.clientCostUsd).toBe(2.81403);
  });

  it('toByDay: 0.000003 → 0.000004 (сетка 6 знаков)', () => {
    const from = periodStart(NOW, 7);
    const days = toByDay([dayRow('2026-11-25', '100', '200', '0.000003', '1')], daySeries(from, 7));
    expect(days[6]?.costUsd).toBe(0.000003);
    expect(days[6]?.clientCostUsd).toBe(0.000004);
  });

  it('toUsageArticle: 0.5 → 0.6', () => {
    const article = toUsageArticle(articleRow());
    expect(article.costUsd).toBe(0.5);
    expect(article.clientCostUsd).toBe(0.6);
  });

  it('buildEstimate: perArticle и total несут clientCostUsd (0.02446 → 0.029352; total ×3 → 0.088056)', () => {
    const estimate = buildEstimate({ rows: SAMPLE, articles: 3, priceTable: PRICES });
    expect(estimate.perArticle.costUsd).toBe(0.02446);
    expect(estimate.perArticle.clientCostUsd).toBe(0.029352);
    expect(estimate.total.costUsd).toBe(0.07338);
    expect(estimate.total.clientCostUsd).toBe(0.088056);
  });

  it('buildEstimate: один article — total.clientCostUsd = clientCostUsd(perArticle.costUsd)', () => {
    const estimate = buildEstimate({ rows: SAMPLE, articles: 1, priceTable: PRICES });
    expect(estimate.total.costUsd).toBe(0.02446);
    expect(estimate.total.clientCostUsd).toBe(0.029352);
    expect(estimate.perArticle.clientCostUsd).toBe(0.029352);
  });

  it('buildEstimate: oneTimeOnboarding 0.021 → 0.0252', () => {
    const estimate = buildEstimate({ rows: SAMPLE, articles: 1, priceTable: PRICES });
    expect(estimate.oneTimeOnboarding?.costUsd).toBe(0.021);
    expect(estimate.oneTimeOnboarding?.clientCostUsd).toBe(0.0252);
  });

  it('buildEstimate: пустая история, :free-модели — клиентская цена 0', () => {
    const estimate = buildEstimate({ rows: [], articles: 1, priceTable: null });
    expect(estimate.perArticle.costUsd).toBe(0);
    expect(estimate.perArticle.clientCostUsd).toBe(0);
    expect(estimate.total.clientCostUsd).toBe(0);
    expect(estimate.oneTimeOnboarding?.clientCostUsd).toBe(0);
  });

  it('FALLBACK_ONBOARDING несёт согласованную clientCostUsd (0.00363 → 0.004356)', () => {
    expect(FALLBACK_ONBOARDING.costUsd).toBe(0.00363);
    expect(FALLBACK_ONBOARDING.clientCostUsd).toBe(0.004356);
  });
});

describe('clientCostUsd: приоритет сохранённой колонки client_cost_usd', () => {
  it('effectiveClientCostUsd: сохранённая > 0 — берём её, даже когда ×1.2 дала бы другое', () => {
    // Строка записана при наценке 30%: сохранено 1.30, а правило ×1.2 дало бы 1.20.
    expect(effectiveClientCostUsd('1.300000', '1.000000', 30)).toBe(1.3);
    expect(effectiveClientCostUsd(5, 1, 20)).toBe(5);
  });

  it('effectiveClientCostUsd: free-строка (хранится 0, наценка записана) — клиентская цена 0', () => {
    expect(effectiveClientCostUsd('0', '0.000465', 20)).toBe(0);
    expect(effectiveClientCostUsd('0', '0.000465', '20')).toBe(0);
  });

  it('effectiveClientCostUsd: старая строка (0 и 0) — фолбэк clientCostUsd(real, 20)', () => {
    expect(effectiveClientCostUsd('0', '3.480915', '0')).toBe(4.177098);
    expect(effectiveClientCostUsd(null, undefined, null)).toBe(0);
  });

  it('clientCostUsdFromParts: сохранённая часть + фолбэк только по legacy-части', () => {
    // Группа из старой строки на 1.00 и новой на 2.40 (уже с наценкой): итог 3.60,
    // а не 2.40 (старая не потерялась) и не 4.08 (наценка не начислена дважды).
    expect(clientCostUsdFromParts('2.400000', '1.000000')).toBe(3.6);
    expect(clientCostUsdFromParts('0', '0')).toBe(0);
    expect(clientCostUsdFromParts('1.200000', null)).toBe(1.2);
  });

  it('toTotals: сохранённая колонка важнее расчёта ×1.2', () => {
    const totals = toTotals({
      prompt_tokens: '100',
      completion_tokens: '200',
      cost_usd: '1.000000',
      client_cost_usd: '1.300000',
      legacy_cost_usd: '0',
      calls: '1',
      articles: '1',
    });
    expect(totals.costUsd).toBe(1);
    expect(totals.clientCostUsd).toBe(1.3);
  });

  it('toTotals: смешанная группа — 2.4 сохранённого + 1.2 фолбэка = 3.6', () => {
    const totals = toTotals({
      prompt_tokens: '100',
      completion_tokens: '200',
      cost_usd: '3.400000',
      client_cost_usd: '2.400000',
      legacy_cost_usd: '1.000000',
      calls: '3',
      articles: '1',
    });
    expect(totals.costUsd).toBe(3.4);
    expect(totals.clientCostUsd).toBe(3.6);
  });

  it('toByStep и toByModel: сохранённая цена строки, без расщепления — фолбэк ×1.2', () => {
    const steps = toByStep([
      { ...groupRow('write', '5000', '30000', '1.000000', '5'),
        client_cost_usd: '1.300000',
        legacy_cost_usd: '0' },
    ]);
    expect(steps[0]?.costUsd).toBe(1);
    expect(steps[0]?.clientCostUsd).toBe(1.3);

    const models = toByModel([groupRow('strong/m', '5000', '30000', '2.345025', '5')]);
    expect(models[0]?.clientCostUsd).toBe(2.81403);
  });

  it('toByDay: сохранённое и legacy складываются по дням, фолбэк — один на день', () => {
    const from = periodStart(NOW, 7);
    const rows: DayGroupRow[] = [
      { ...dayRow('2026-11-25', '100', '200', '1.000000', '1'),
        client_cost_usd: '2.400000',
        legacy_cost_usd: '1.000000' },
    ];
    const days = toByDay(rows, daySeries(from, 7));
    expect(days[6]?.costUsd).toBe(1);
    expect(days[6]?.clientCostUsd).toBe(3.6);
  });

  it('toUsageArticle: сохранённая цена статьи, для старой строки — фолбэк ×1.2', () => {
    const stored = toUsageArticle(
      articleRow({ cost_usd: '1.000000', client_cost_usd: '1.100000', legacy_cost_usd: '0' }),
    );
    expect(stored.costUsd).toBe(1);
    expect(stored.clientCostUsd).toBe(1.1);
    expect(toUsageArticle(articleRow()).clientCostUsd).toBe(0.6);
  });

  it('SQL статистики расщепляет деньги: client_cost_usd и legacy_cost_usd во всех пяти запросах', async () => {
    const { sql, queries } = recorder();
    await fetchUsageReport(sql, { accountId: ACCOUNT, projectId: null, days: 7, now: NOW });

    expect(queries).toHaveLength(5);
    for (const query of queries) {
      expect(query.text).toContain('AS client_cost_usd');
      expect(query.text).toContain('AS legacy_cost_usd');
      expect(query.text).toContain('l.client_cost_usd > 0 OR l.markup_percent > 0');
    }
  });
});

describe('note', () => {
  it('в note видно базу, источник цен и сколько статей', () => {
    const history = estimateNote({
      basis: 'history',
      sampleSize: 1,
      articles: 1,
      priceSource: 'history',
      steps: stepMedians(SAMPLE),
      freeSteps: 0,
    });
    expect(history).toContain('median of 1 article');
    expect(history).toContain('priced from your own history');
    expect(history).toContain('1 article in total');

    const fallback = estimateNote({
      basis: 'fallback',
      sampleSize: 0,
      articles: 20,
      priceSource: 'openrouter',
      steps: FALLBACK_STEPS,
      freeSteps: 0,
    });
    expect(fallback).toContain('no successful articles yet');
    expect(fallback).toContain('priced at OpenRouter list price');
    expect(fallback).toContain('20 articles in total');
  });

  it('отдельно про бесплатные шаги: все — «cost is 0», часть — «N of M steps are :free»', () => {
    const all = estimateNote({
      basis: 'history',
      sampleSize: 2,
      articles: 1,
      priceSource: 'openrouter',
      steps: FALLBACK_STEPS,
      freeSteps: FALLBACK_STEPS.length,
    });
    expect(all).toContain('every model is free (:free) — cost is 0');

    const some = estimateNote({
      basis: 'history',
      sampleSize: 2,
      articles: 1,
      priceSource: 'openrouter',
      steps: FALLBACK_STEPS,
      freeSteps: 2,
    });
    expect(some).toContain('2 of 5 steps are :free (cost 0)');
  });
});

describe('лестница цены шага: прайс OpenRouter → :free → история', () => {
  const paid = { step: 'write', model: 'vendor/paid-model', promptTokens: 1000, completionTokens: 2000, costUsd: 9.99 };
  const free = { step: 'write', model: 'vendor/paid-model:free', promptTokens: 1000, completionTokens: 2000, costUsd: 9.99 };

  it('цена в прайсе — считаем по ней, даже если id выглядит бесплатно', () => {
    const table = { 'vendor/paid-model:free': { prompt: 0.000001, completion: 0.000002 } };
    const cost = stepCost(free, table);
    expect(cost.source).toBe('openrouter');
    expect(cost.usd).toBe(0.005);
  });

  it('цена 0 в прайсе — источник free и 0 USD', () => {
    const cost = stepCost(paid, { 'vendor/paid-model': { prompt: 0, completion: 0 } });
    expect(cost).toEqual({ usd: 0, source: 'free' });
  });

  it('прайса нет, но id `:free` — это 0 USD, а не деньги из истории', () => {
    const cost = stepCost(free, null);
    expect(cost).toEqual({ usd: 0, source: 'free' });
    expect(stepCost(free, {}).source).toBe('free');
  });

  it('прайса нет и модель платная — единственные деньги из истории', () => {
    expect(stepCost(paid, null)).toEqual({ usd: 9.99, source: 'history' });
    expect(stepCost(paid, { 'другая/модель': { prompt: 1, completion: 1 } })).toEqual({
      usd: 9.99,
      source: 'history',
    });
  });
});

describe('бесплатные модели в прогнозе', () => {
  const FREE_SAMPLE: EstimateSampleRow[] = [
    call('A1', 'write', 'vendor/ernie:free', 1000, 5000, '2.345025'),
    call('A1', 'crawl', 'vendor/particle:free', 300, 100, '0.180465'),
  ];

  it('история в долларах не может перекрыть :free — 0 без сети', () => {
    const estimate = buildEstimate({ rows: FREE_SAMPLE, articles: 4, priceTable: null });

    expect(estimate.basis).toBe('history');
    expect(estimate.perArticle.costUsd).toBe(0);
    expect(estimate.total.costUsd).toBe(0);
    expect(estimate.oneTimeOnboarding.costUsd).toBe(0);
    expect(estimate.priceSource).toBe('openrouter');
    expect(estimate.note).toContain('every model is free (:free)');
    // Токены при этом настоящие — из медианы истории.
    expect(estimate.perArticle.totalTokens).toBe(6400);
  });

  it('смешанный набор: бесплатные шаги 0, платный — по прайсу, priceSource openrouter', () => {
    const rows = [
      call('A1', 'crawl', 'vendor/particle:free', 300, 100, '0.180465'),
      call('A1', 'write', 'vendor/paid', 1000, 2000, '9.990000'),
    ];
    const estimate = buildEstimate({
      rows,
      articles: 1,
      priceTable: { 'vendor/paid': { prompt: 0.000001, completion: 0.000002 } },
    });

    expect(estimate.priceSource).toBe('openrouter');
    expect(estimate.perArticle.costUsd).toBe(0.005);
    expect(estimate.note).toContain('1 of 2 steps are :free (cost 0)');
  });

  it('онбординг по бесплатной «быстрой» модели — 0 USD', () => {
    const estimate = buildEstimate({ rows: FREE_SAMPLE, articles: 1, priceTable: null });
    expect(estimate.oneTimeOnboarding).toEqual({
      promptTokens: FALLBACK_ONBOARDING.promptTokens,
      completionTokens: FALLBACK_ONBOARDING.completionTokens,
      costUsd: 0,
      clientCostUsd: 0,
    });
  });
});
