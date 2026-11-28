/**
 * Тесты `billing.ts`. Сети нет: `fetchImpl` подменяется, ключи — поддельные.
 *
 * Покрыты четыре группы правил:
 *  - подпись webhook (валидная, битая, протухшая, без заголовка);
 *  - тело checkout-сессии и запрос к Stripe (Bearer, form-urlencoded);
 *  - разбор событий провайдера в доменные;
 *  - решение о начислении кредитов и журнал `event.id`.
 */

import { describe, expect, it, vi } from 'vitest';

import {
  BILLING_TRANSACTION_KINDS,
  BILLING_TRANSACTION_SOURCES,
  BILLING_TRANSACTION_STATUSES,
  buildCheckoutParams,
  buildSignatureHeader,
  canTransition,
  checkoutFormBody,
  createEventLedger,
  createStripeBillingProvider,
  decideBillingAction,
  decideConfirm,
  decideReject,
  decideWebhookTransaction,
  firstIsoDate,
  isBillingTransactionKind,
  isBillingTransactionSource,
  isBillingTransactionStatus,
  isSettledStatus,
  mapProviderStatus,
  parseSignatureHeader,
  parseStripeEvent,
  priceUsdToCents,
  readBillingConfig,
  shouldAccrue,
  signaturePayload,
  signWebhookPayload,
  TRANSACTION_TRANSITIONS,
  toEpochSeconds,
  verifyStripeSignature,
  billingReturnUrls,
  type BillingAction,
  type BillingTransactionStatus,
  type BillingWebhookEvent,
  type CheckoutRequest,
  type ExistingSubscription,
} from './billing';
import { AppError, isAppError } from './errors';

const SECRET = 'whsec_test_secret';
const NOW_SEC = 1_750_000_000;

const REQUEST: CheckoutRequest = {
  planId: 'growth',
  planName: 'Growth',
  priceUsd: '99.00',
  accountId: '8f14e45f-ceea-467a-a2a1-1c0c1f0f0f0f',
  email: 'owner@example.com',
  appUrl: 'http://localhost:3000/',
};

/** Собрать подписанное тело события и заголовок к нему. */
function signed(object: Record<string, unknown>, type = 'checkout.session.completed') {
  const rawBody = JSON.stringify({
    id: 'evt_1',
    type,
    data: { object },
  });
  return { rawBody, signature: buildSignatureHeader(SECRET, NOW_SEC, rawBody) };
}

// ── Конфигурация ─────────────────────────────────────────────────────────────

describe('readBillingConfig', () => {
  it('пустое окружение: ни checkout, ни webhook', () => {
    expect(readBillingConfig({})).toMatchObject({
      checkoutReady: false,
      webhookReady: false,
    });
  });

  it('пустая строка равна «не задано»', () => {
    const config = readBillingConfig({ STRIPE_SECRET_KEY: '   ', STRIPE_WEBHOOK_SECRET: '' });
    expect(config.checkoutReady).toBe(false);
    expect(config.webhookReady).toBe(false);
  });

  it('оба значения на месте — оба готовы', () => {
    const config = readBillingConfig({
      STRIPE_SECRET_KEY: 'sk_test_x',
      STRIPE_WEBHOOK_SECRET: 'whsec_x',
    });
    expect(config).toMatchObject({ checkoutReady: true, webhookReady: true });
  });
});

// ── Подпись ──────────────────────────────────────────────────────────────────

describe('signaturePayload / signWebhookPayload', () => {
  it('строка подписи: `<timestamp>.<rawBody>`', () => {
    expect(signaturePayload(123, 'abc')).toBe('123.abc');
  });

  it('подпись — 64 hex и детерминирована', () => {
    const first = signWebhookPayload(SECRET, NOW_SEC, '{}');
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(first).toBe(signWebhookPayload(SECRET, NOW_SEC, '{}'));
  });

  it('секрет, метка или тело изменились — подпись другая', () => {
    const base = signWebhookPayload(SECRET, NOW_SEC, '{}');
    expect(signWebhookPayload('other', NOW_SEC, '{}')).not.toBe(base);
    expect(signWebhookPayload(SECRET, NOW_SEC + 1, '{}')).not.toBe(base);
    expect(signWebhookPayload(SECRET, NOW_SEC, '{"a":1}')).not.toBe(base);
  });
});

describe('parseSignatureHeader', () => {
  it('разбирает t и v1', () => {
    expect(parseSignatureHeader(`t=${NOW_SEC},v1=deadbeef`)).toEqual({
      timestamp: NOW_SEC,
      signatures: ['deadbeef'],
    });
  });

  it('несколько v1 собираются вместе (ротация секрета)', () => {
    const fields = parseSignatureHeader('t=1,v1=aa,v1=bb');
    expect(fields?.signatures).toEqual(['aa', 'bb']);
  });

  it('мусор, нет t, нет v1 и пустая строка → null', () => {
    expect(parseSignatureHeader('v1=aa')).toBeNull();
    expect(parseSignatureHeader('t=abc,v1=aa')).toBeNull();
    expect(parseSignatureHeader('t=1')).toBeNull();
    expect(parseSignatureHeader('')).toBeNull();
    expect(parseSignatureHeader(null)).toBeNull();
  });
});

describe('verifyStripeSignature', () => {
  const rawBody = '{"id":"evt_1","type":"ping"}';
  const header = buildSignatureHeader(SECRET, NOW_SEC, rawBody);
  const base = { secret: SECRET, rawBody, nowSec: NOW_SEC };

  it('валидная подпись проходит', () => {
    expect(verifyStripeSignature({ ...base, header })).toEqual({ ok: true });
  });

  it('тело изменено после подписи → mismatch', () => {
    expect(
      verifyStripeSignature({ ...base, header, rawBody: `${rawBody} ` }).ok,
    ).toBe(false);
  });

  it('подпись другим секретом → mismatch', () => {
    expect(
      verifyStripeSignature({ ...base, header, secret: 'whsec_other' }).ok,
    ).toBe(false);
  });

  it('метка времени вне допуска → stale / future', () => {
    expect(
      verifyStripeSignature({ ...base, header, nowSec: NOW_SEC + 301 }),
    ).toEqual({ ok: false, reason: 'stale_timestamp' });
    expect(
      verifyStripeSignature({ ...base, header, nowSec: NOW_SEC - 301 }),
    ).toEqual({ ok: false, reason: 'future_timestamp' });
  });

  it('граница допуска включительно: ровно 300 с — ok', () => {
    expect(verifyStripeSignature({ ...base, header, nowSec: NOW_SEC + 300 }).ok).toBe(true);
  });

  it('нет заголовка / битый заголовок / нет секрета', () => {
    expect(verifyStripeSignature({ ...base, header: null })).toEqual({
      ok: false,
      reason: 'missing_header',
    });
    expect(verifyStripeSignature({ ...base, header: 'v1=aa' })).toEqual({
      ok: false,
      reason: 'malformed_header',
    });
    expect(verifyStripeSignature({ ...base, header, secret: '' })).toEqual({
      ok: false,
      reason: 'no_secret',
    });
  });

  it('подходит любая из нескольких подписей', () => {
    const good = signWebhookPayload(SECRET, NOW_SEC, rawBody);
    expect(
      verifyStripeSignature({ ...base, header: `t=${NOW_SEC},v1=nope,v1=${good}` }).ok,
    ).toBe(true);
  });
});

// ── Цены и адреса ────────────────────────────────────────────────────────────

describe('priceUsdToCents', () => {
  it('читает numeric(10,2)', () => {
    expect(priceUsdToCents('49')).toBe(4900);
    expect(priceUsdToCents('99.00')).toBe(9900);
    expect(priceUsdToCents('9.99')).toBe(999);
    expect(priceUsdToCents('0')).toBe(0);
  });

  it('мусор, отрицательное и лишние знаки → null', () => {
    expect(priceUsdToCents('-1')).toBeNull();
    expect(priceUsdToCents('9.999')).toBeNull();
    expect(priceUsdToCents('евро')).toBeNull();
    expect(priceUsdToCents('')).toBeNull();
  });
});

describe('billingReturnUrls', () => {
  it('хвостовой слэш не удваивает слеши', () => {
    const urls = billingReturnUrls('http://localhost:3000/');
    expect(urls.successUrl).toBe(
      'http://localhost:3000/app/billing?status=success&session_id={CHECKOUT_SESSION_ID}',
    );
    expect(urls.cancelUrl).toBe('http://localhost:3000/app/billing?status=cancelled');
  });
});

// ── Тело checkout ────────────────────────────────────────────────────────────

describe('buildCheckoutParams / checkoutFormBody', () => {
  it('подписка с ценой, тарифом и metadata аккаунта', () => {
    const params = buildCheckoutParams(REQUEST, 9900);
    expect(params.get('mode')).toBe('subscription');
    expect(params.get('line_items[0][price_data][currency]')).toBe('usd');
    expect(params.get('line_items[0][price_data][unit_amount]')).toBe('9900');
    expect(params.get('line_items[0][price_data][product_data][name]')).toBe('Growth');
    expect(params.get('line_items[0][price_data][recurring][interval]')).toBe('month');
    expect(params.get('line_items[0][quantity]')).toBe('1');
    expect(params.get('metadata[account_id]')).toBe(REQUEST.accountId);
    expect(params.get('metadata[plan_id]')).toBe('growth');
    expect(params.get('subscription_data[metadata][plan_id]')).toBe('growth');
    expect(params.get('client_reference_id')).toBe(REQUEST.accountId);
    expect(params.get('customer_email')).toBe('owner@example.com');
    expect(params.get('success_url')).toContain('/app/billing?status=success');
    expect(params.get('cancel_url')).toContain('status=cancelled');
  });

  it('email null — поля customer_email нет', () => {
    const params = buildCheckoutParams({ ...REQUEST, email: null }, 9900);
    expect(params.get('customer_email')).toBeNull();
  });

  it('тело — form-urlencoded, ключа в нём нет', () => {
    const body = checkoutFormBody(REQUEST, 9900);
    expect(body).toContain('mode=subscription');
    expect(new URLSearchParams(body).get('line_items[0][price_data][unit_amount]')).toBe('9900');
    expect(body).not.toContain('sk_test');
  });
});

// ── Разбор вспомогательных значений ──────────────────────────────────────────

describe('toEpochSeconds / firstIsoDate / mapProviderStatus', () => {
  it('секунды из числа и строки; мусор → null', () => {
    expect(toEpochSeconds(1_750_000_000)).toBe(1_750_000_000);
    expect(toEpochSeconds('1750000000')).toBe(1_750_000_000);
    expect(toEpochSeconds('-5')).toBeNull();
    expect(toEpochSeconds('abc')).toBeNull();
    expect(toEpochSeconds(null)).toBeNull();
  });

  it('firstIsoDate берёт первое валидное значение в ISO', () => {
    expect(firstIsoDate([null, 'nope', 1_750_000_000])).toBe('2025-06-15T15:06:40.000Z');
    expect(firstIsoDate([null, undefined])).toBeNull();
  });

  it('статусы Stripe сводятся к нашему enum, неизвестные → null', () => {
    expect(mapProviderStatus('trialing')).toBe('active');
    expect(mapProviderStatus('unpaid')).toBe('past_due');
    expect(mapProviderStatus('incomplete_expired')).toBe('canceled');
    expect(mapProviderStatus('incomplete')).toBe('incomplete');
    expect(mapProviderStatus('полный_восторг')).toBeNull();
    expect(mapProviderStatus(null)).toBeNull();
  });
});

// ── Разбор событий ───────────────────────────────────────────────────────────

describe('parseStripeEvent', () => {
  it('checkout.session.completed → activate, аккаунт, план, id подписки', () => {
    const event = parseStripeEvent({
      id: 'evt_checkout',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_1',
          object: 'checkout.session',
          customer: 'cus_1',
          subscription: 'sub_1',
          status: 'complete',
          metadata: { account_id: 'acc-1', plan_id: 'starter' },
        },
      },
    });

    expect(event).toMatchObject({
      kind: 'activate',
      eventId: 'evt_checkout',
      provider: 'stripe',
      providerRef: 'sub_1',
      accountId: 'acc-1',
      planId: 'starter',
      customerRef: 'cus_1',
      status: 'active',
    });
  });

  it('checkout без subscription: providerRef — id сессии, аккаунт из client_reference_id', () => {
    const event = parseStripeEvent({
      id: 'evt_2',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_test_2', client_reference_id: 'acc-2', metadata: { plan_id: 'free' } } },
    });
    expect(event.providerRef).toBe('cs_test_2');
    expect(event.accountId).toBe('acc-2');
    expect(event.planId).toBe('free');
  });

  it('invoice.payment_succeeded → renew с концом периода из строки инвойса', () => {
    const event = parseStripeEvent({
      id: 'evt_invoice',
      type: 'invoice.payment_succeeded',
      data: {
        object: {
          id: 'in_1',
          subscription: 'sub_1',
          status: 'paid',
          lines: { data: [{ period: { end: 1_780_000_000 }, metadata: { account_id: 'acc-3', plan_id: 'growth' } }] },
        },
      },
    });

    expect(event.kind).toBe('renew');
    expect(event.providerRef).toBe('sub_1');
    expect(event.accountId).toBe('acc-3');
    expect(event.planId).toBe('growth');
    expect(event.currentPeriodEnd).toBe('2026-05-28T20:26:40.000Z');
  });

  it('customer.subscription.deleted → cancel со статусом canceled', () => {
    const event = parseStripeEvent({
      id: 'evt_deleted',
      type: 'customer.subscription.deleted',
      data: { object: { id: 'sub_9', status: 'canceled', metadata: { account_id: 'acc-4' } } },
    });
    expect(event.kind).toBe('cancel');
    expect(event.providerRef).toBe('sub_9');
    expect(event.accountId).toBe('acc-4');
    expect(event.status).toBe('canceled');
  });

  it('чужое событие → ignored, а не ошибка', () => {
    const event = parseStripeEvent({
      id: 'evt_ping',
      type: 'customer.created',
      data: { object: { id: 'cus_1' } },
    });
    expect(event.kind).toBe('ignored');
    expect(event.providerRef).toBeNull();
  });

  it('metadata читается из развёрнутой подписки, если у объекта его нет', () => {
    const event = parseStripeEvent({
      id: 'evt_3',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_3',
          subscription: { id: 'sub_3', metadata: { account_id: 'acc-5', plan_id: 'starter' } },
        },
      },
    });
    expect(event.providerRef).toBe('sub_3');
    expect(event.accountId).toBe('acc-5');
    expect(event.planId).toBe('starter');
  });

  it('нет id или type → AppError validation_error', () => {
    expect(() => parseStripeEvent({ type: 'ping' })).toThrowError(AppError);
    expect(() => parseStripeEvent({ id: 'evt' })).toThrowError(/id и type/);
    expect(() => parseStripeEvent('не JSON')).toThrowError(AppError);
    try {
      parseStripeEvent([]);
      expect.unreachable();
    } catch (error) {
      expect(isAppError(error) && error.code).toBe('validation_error');
    }
  });
});

// ── Решение о начислении ─────────────────────────────────────────────────────

function event(patch: Partial<BillingWebhookEvent>): BillingWebhookEvent {
  return {
    kind: 'activate',
    eventId: 'evt_1',
    eventType: 'checkout.session.completed',
    provider: 'stripe',
    providerRef: 'sub_1',
    accountId: 'acc-1',
    planId: 'starter',
    customerRef: null,
    status: 'active',
    currentPeriodEnd: '2026-12-01T00:00:00.000Z',
    ...patch,
  };
}

describe('decideBillingAction', () => {
  function existing(patch: Partial<ExistingSubscription> = {}): ExistingSubscription {
    return { status: 'active', planId: 'starter', currentPeriodEnd: null, ...patch };
  }

  it('новой подписке — начислить', () => {
    expect(decideBillingAction(event({}), null)).toMatchObject({
      kind: 'grant',
      status: 'active',
      currentPeriodEnd: '2026-12-01T00:00:00.000Z',
    });
  });

  it('тот же период, что уже оплачен, — дубликат', () => {
    expect(
      decideBillingAction(event({}), existing({ currentPeriodEnd: '2026-12-01T00:00:00.000Z' })),
    ).toEqual({ kind: 'duplicate' });
  });

  it('повтор за прошлый период — дубликат', () => {
    expect(
      decideBillingAction(event({}), existing({ currentPeriodEnd: '2027-01-01T00:00:00.000Z' })),
    ).toEqual({ kind: 'duplicate' });
  });

  it('новый период — начислить', () => {
    expect(
      decideBillingAction(event({}), existing({ currentPeriodEnd: '2026-11-01T00:00:00.000Z' })),
    ).toMatchObject({ kind: 'grant' });
  });

  it('период не пришёл, подписка активна на том же плане — дубликат', () => {
    expect(decideBillingAction(event({ currentPeriodEnd: null }), existing())).toEqual({
      kind: 'duplicate',
    });
  });

  it('отменённую подписку того же плана активируем заново', () => {
    expect(
      decideBillingAction(event({ currentPeriodEnd: null }), existing({ status: 'canceled' })),
    ).toMatchObject({ kind: 'grant' });
  });

  it('смена плана без периода — начислить', () => {
    expect(
      decideBillingAction(event({ currentPeriodEnd: null }), existing({ planId: 'free' })),
    ).toMatchObject({ kind: 'grant' });
  });

  it('cancel → cancel, ignored → skip', () => {
    expect(decideBillingAction(event({ kind: 'cancel' }), null)).toEqual({ kind: 'cancel' });
    expect(decideBillingAction(event({ kind: 'ignored' }), null)).toEqual({ kind: 'skip' });
  });
});

// ── Журнал event.id ──────────────────────────────────────────────────────────

describe('createEventLedger', () => {
  it('первая отметка — true, повтор — false', () => {
    const ledger = createEventLedger(10);
    expect(ledger.remember('evt_1')).toBe(true);
    expect(ledger.remember('evt_1')).toBe(false);
    expect(ledger.has('evt_1')).toBe(true);
    expect(ledger.has('evt_2')).toBe(false);
  });

  it('пустой id не отмечается: иначе журнал забивается мусором', () => {
    const ledger = createEventLedger(10);
    expect(ledger.remember('')).toBe(false);
    expect(ledger.size()).toBe(0);
  });

  it('лимит: старейшие id вытесняются', () => {
    const ledger = createEventLedger(2);
    ledger.remember('a');
    ledger.remember('b');
    ledger.remember('c');
    expect(ledger.size()).toBe(2);
    expect(ledger.has('a')).toBe(false);
    expect(ledger.has('c')).toBe(true);
  });
});

// ── Провайдер: checkout ──────────────────────────────────────────────────────

interface FetchCall {
  readonly url: string;
  readonly init: RequestInit;
}

/** fetch-заглушка: пишет вызовы и отвечает тем, что попросили. */
function stubFetch(response: { status: number; body: unknown }) {
  const calls: FetchCall[] = [];
  const fetchImpl = vi.fn(async (input: unknown, init?: RequestInit): Promise<Response> => {
    calls.push({ url: String(input), init: init ?? {} });
    return new Response(JSON.stringify(response.body), {
      status: response.status,
      headers: { 'content-type': 'application/json' },
    });
  });
  return { calls, fetchImpl };
}

describe('createStripeBillingProvider — createCheckoutSession', () => {
  it('пустой ключ: провайдер не готов и отвечает типизированной ошибкой', async () => {
    const provider = createStripeBillingProvider(readBillingConfig({}));
    expect(provider.checkoutReady).toBe(false);
    await expect(provider.createCheckoutSession(REQUEST)).rejects.toThrowError(
      /STRIPE_SECRET_KEY не задан/,
    );
  });

  it('POST на /v1/checkout/sessions: Bearer, form-urlencoded, тело заявки', async () => {
    const { calls, fetchImpl } = stubFetch({
      status: 200,
      body: { id: 'cs_test_abc', url: 'https://checkout.stripe.com/pay/cs_test_abc' },
    });
    const provider = createStripeBillingProvider(
      readBillingConfig({ STRIPE_SECRET_KEY: 'sk_test_top' }),
      { fetchImpl },
    );

    const result = await provider.createCheckoutSession(REQUEST);

    expect(result).toEqual({
      sessionId: 'cs_test_abc',
      url: 'https://checkout.stripe.com/pay/cs_test_abc',
    });
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.url).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect(call?.init.method).toBe('POST');
    expect(call?.init.headers).toMatchObject({
      authorization: 'Bearer sk_test_top',
      'content-type': 'application/x-www-form-urlencoded; charset=utf-8',
    });
    const body = new URLSearchParams(String(call?.init.body));
    expect(body.get('mode')).toBe('subscription');
    expect(body.get('line_items[0][price_data][unit_amount]')).toBe('9900');
    expect(body.get('metadata[account_id]')).toBe(REQUEST.accountId);
  });

  it('свой apiBaseUrl для тестов и прокси', async () => {
    const { calls, fetchImpl } = stubFetch({
      status: 200,
      body: { id: 'cs_1', url: 'https://checkout.example/cash/cs_1' },
    });
    const provider = createStripeBillingProvider(readBillingConfig({ STRIPE_SECRET_KEY: 'sk_test_x' }), {
      fetchImpl,
      apiBaseUrl: 'http://127.0.0.1:4500/',
    });

    await provider.createCheckoutSession(REQUEST);
    expect(calls[0]?.url).toBe('http://127.0.0.1:4500/v1/checkout/sessions');
  });

  it('ошибка Stripe 402 → external_service_error с сообщением провайдера', async () => {
    const { fetchImpl } = stubFetch({
      status: 402,
      body: { error: { message: 'No such plan: growth' } },
    });
    const provider = createStripeBillingProvider(readBillingConfig({ STRIPE_SECRET_KEY: 'sk_test_x' }), {
      fetchImpl,
    });

    await expect(provider.createCheckoutSession(REQUEST)).rejects.toThrowError(
      /No such plan: growth/,
    );
  });

  it('ответ без url → external_service_error', async () => {
    const { fetchImpl } = stubFetch({ status: 200, body: { id: 'cs_1' } });
    const provider = createStripeBillingProvider(readBillingConfig({ STRIPE_SECRET_KEY: 'sk_test_x' }), {
      fetchImpl,
    });
    await expect(provider.createCheckoutSession(REQUEST)).rejects.toThrowError(/без url или id/);
  });

  it('бесплатная и мусорная цена не уходят в сеть', async () => {
    const { calls, fetchImpl } = stubFetch({ status: 200, body: { id: 'cs', url: 'u' } });
    const provider = createStripeBillingProvider(readBillingConfig({ STRIPE_SECRET_KEY: 'sk_test_x' }), {
      fetchImpl,
    });

    await expect(provider.createCheckoutSession({ ...REQUEST, priceUsd: '0' })).rejects.toThrowError(
      /Бесплатный план/,
    );
    await expect(provider.createCheckoutSession({ ...REQUEST, priceUsd: '—' })).rejects.toThrowError(
      /некорректная цена/,
    );
    expect(calls).toHaveLength(0);
  });

  it('сеть упала → external_service_error, а не необработанное исключение', async () => {
    const fetchImpl = vi.fn(async (): Promise<Response> => {
      throw new TypeError('fetch failed');
    });
    const provider = createStripeBillingProvider(readBillingConfig({ STRIPE_SECRET_KEY: 'sk_test_x' }), {
      fetchImpl,
    });
    await expect(provider.createCheckoutSession(REQUEST)).rejects.toThrowError(
      /запрос не выполнен/,
    );
  });
});

// ── Провайдер: webhook ───────────────────────────────────────────────────────

describe('createStripeBillingProvider — handleWebhook', () => {
  const provider = createStripeBillingProvider(readBillingConfig({ STRIPE_WEBHOOK_SECRET: SECRET }), {
    nowSec: () => NOW_SEC,
  });

  it('подписанное событие превращается в доменное', async () => {
    const { rawBody, signature } = signed({
      id: 'cs_test_1',
      subscription: 'sub_1',
      metadata: { account_id: 'acc-1', plan_id: 'growth' },
    });
    const event = await provider.handleWebhook({ rawBody, signatureHeader: signature });
    expect(event).toMatchObject({
      kind: 'activate',
      eventId: 'evt_1',
      accountId: 'acc-1',
      planId: 'growth',
      providerRef: 'sub_1',
    });
  });

  it('битая подпись → validation_error с причиной', async () => {
    const { rawBody } = signed({ id: 'cs_test_1' });
    await expect(
      provider.handleWebhook({ rawBody, signatureHeader: `t=${NOW_SEC},v1=${'0'.repeat(64)}` }),
    ).rejects.toThrowError(/подпись не прошла/);
  });

  it('нет заголовка → validation_error', async () => {
    await expect(provider.handleWebhook({ rawBody: '{}', signatureHeader: null })).rejects.toThrowError(
      AppError,
    );
  });

  it('тело не JSON, но подпись верна → validation_error про JSON', async () => {
    const rawBody = 'не JSON вовсе';
    const header = buildSignatureHeader(SECRET, NOW_SEC, rawBody);
    await expect(provider.handleWebhook({ rawBody, signatureHeader: header })).rejects.toThrowError(
      /не является JSON/,
    );
  });

  it('без STRIPE_WEBHOOK_SECRET webhook отключён', async () => {
    const silent = createStripeBillingProvider(readBillingConfig({}));
    expect(silent.webhookReady).toBe(false);
    await expect(silent.handleWebhook({ rawBody: '{}', signatureHeader: 't=1,v1=aa' })).rejects.toThrowError(
      /STRIPE_WEBHOOK_SECRET не задан/,
    );
  });
});

// ── Транзакция биллинга: статусы и решения ──────────────────────────────────

const GRANT: BillingAction = { kind: 'grant', status: 'active', currentPeriodEnd: null };
const CANCEL: BillingAction = { kind: 'cancel' };
const DUPLICATE: BillingAction = { kind: 'duplicate' };
const SKIP: BillingAction = { kind: 'skip' };

const webhookOf = (
  resolved: boolean,
  action: BillingAction,
  signatureValid = true,
) => decideWebhookTransaction({ signatureValid, resolved, action });

describe('справочники транзакций биллинга', () => {
  it('виды, статусы и источники — ровно как в enum схемы', () => {
    expect(BILLING_TRANSACTION_KINDS).toEqual(['credits', 'plan']);
    expect(BILLING_TRANSACTION_STATUSES).toEqual([
      'pending',
      'completed',
      'rejected',
      'duplicate',
    ]);
    expect(BILLING_TRANSACTION_SOURCES).toEqual(['webhook', 'manual']);
  });

  it('type guards принимают свои значения и отвергают чужие', () => {
    expect(isBillingTransactionKind('credits')).toBe(true);
    expect(isBillingTransactionKind('plan')).toBe(true);
    expect(isBillingTransactionKind('refund')).toBe(false);
    expect(isBillingTransactionStatus('pending')).toBe(true);
    expect(isBillingTransactionStatus('confirmed')).toBe(false);
    expect(isBillingTransactionStatus(null)).toBe(false);
    expect(isBillingTransactionSource('webhook')).toBe(true);
    expect(isBillingTransactionSource('stripe')).toBe(false);
  });
});

describe('переходы статусов', () => {
  it('из pending доступны все три решения', () => {
    expect(canTransition('pending', 'completed')).toBe(true);
    expect(canTransition('pending', 'rejected')).toBe(true);
    expect(canTransition('pending', 'duplicate')).toBe(true);
  });

  it('у принятых решений исходящих переходов нет', () => {
    for (const from of ['completed', 'rejected', 'duplicate'] as const) {
      expect(TRANSACTION_TRANSITIONS[from]).toEqual([]);
      for (const to of BILLING_TRANSACTION_STATUSES) {
        expect(canTransition(from, to)).toBe(false);
      }
    }
  });

  it('сам переход не разрешён: pending → pending ничего не решает', () => {
    expect(canTransition('pending', 'pending')).toBe(false);
  });

  it('settled — всё, что не pending', () => {
    expect(isSettledStatus('pending')).toBe(false);
    expect(isSettledStatus('completed')).toBe(true);
    expect(isSettledStatus('rejected')).toBe(true);
    expect(isSettledStatus('duplicate')).toBe(true);
  });
});

describe('confirm и reject', () => {
  it('pending подтверждается в completed', () => {
    expect(decideConfirm('pending')).toEqual({ kind: 'apply', status: 'completed' });
  });

  it('повторный confirm улаженной транзакции ничего не делает', () => {
    expect(decideConfirm('completed')).toEqual({ kind: 'settled' });
    expect(decideConfirm('duplicate')).toEqual({ kind: 'settled' });
  });

  it('отклонённую транзакцию подтвердить нельзя', () => {
    expect(decideConfirm('rejected')).toEqual({ kind: 'refused' });
  });

  it('pending отклоняется в rejected', () => {
    expect(decideReject('pending')).toEqual({ kind: 'apply', status: 'rejected' });
  });

  it('отказ по duplicate и rejected — уже улажено', () => {
    expect(decideReject('duplicate')).toEqual({ kind: 'settled' });
    expect(decideReject('rejected')).toEqual({ kind: 'settled' });
  });

  it('выданное отказом не откатить', () => {
    expect(decideReject('completed')).toEqual({ kind: 'refused' });
  });
});

describe('правило «не начислить дважды»', () => {
  it('деньги даёт только pending → completed', () => {
    expect(shouldAccrue('pending', 'completed')).toBe(true);
  });

  it('остальные переходы и повторные подтверждения денег не дают', () => {
    const pairs: Array<[BillingTransactionStatus, BillingTransactionStatus]> = [
      ['completed', 'completed'],
      ['duplicate', 'completed'],
      ['rejected', 'completed'],
      ['pending', 'rejected'],
      ['pending', 'duplicate'],
      ['pending', 'pending'],
    ];
    for (const [from, to] of pairs) {
      expect(shouldAccrue(from, to)).toBe(false);
    }
  });

  it('второй confirm применённой транзакции не начисляет', () => {
    const first = decideConfirm('pending');
    const applied: BillingTransactionStatus = first.kind === 'apply' ? first.status : 'rejected';
    const second = decideConfirm(applied);
    expect(second.kind).toBe('settled');
    expect(shouldAccrue(applied, 'completed')).toBe(false);
  });
});

describe('решение по webhook-событию', () => {
  it('непроверенная подпись — в книгу не пишем', () => {
    expect(webhookOf(true, GRANT, false)).toEqual({ record: false, status: null, grant: false });
  });

  it('чужое событие (skip) — не транзакция', () => {
    expect(webhookOf(true, SKIP)).toEqual({ record: false, status: null, grant: false });
  });

  it('аккаунт не привязан — pending, денег нет', () => {
    expect(webhookOf(false, GRANT)).toEqual({
      record: true,
      status: 'pending',
      grant: false,
    });
  });

  it('повтор периода — duplicate без начисления', () => {
    expect(webhookOf(true, DUPLICATE)).toEqual({
      record: true,
      status: 'duplicate',
      grant: false,
    });
  });

  it('валидная оплата — completed с начислением', () => {
    expect(webhookOf(true, GRANT)).toEqual({
      record: true,
      status: 'completed',
      grant: true,
    });
  });

  it('отмена подписки — completed, но кредиты не начисляем', () => {
    expect(webhookOf(true, CANCEL)).toEqual({
      record: true,
      status: 'completed',
      grant: false,
    });
  });

  it('неразобранный grant остаётся pending и не начисляет — правило для любого статуса', () => {
    const decision = webhookOf(false, GRANT);
    expect(decision.status).toBe('pending');
    expect(decision.grant).toBe(false);
    expect(shouldAccrue('pending', 'pending')).toBe(false);
  });
});
