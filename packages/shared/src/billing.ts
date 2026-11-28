/**
 * Биллинг за интерфейсом `BillingProvider` (ADR 0005).
 *
 * Здесь живут правила, а не подключения:
 *  - как заявка на оплату превращается в тело Stripe Checkout;
 *  - как проверяется подпись webhook и как событие провайдера становится
 *    доменным (`activate` | `renew` | `cancel`);
 *  - начислять ли кредиты за это событие повторно.
 *
 * Сети и базы здесь нет: Stripe-адаптер получает `fetchImpl` и конфигурацию
 * аргументами, поэтому весь цикл «checkout → webhook → кредиты» проверяется
 * тестами без сети и без ключей. Кредиты и цены берёт БД (`plans`), а не поля
 * события: провайдер не решает, сколько выдать, — он только сообщает, что
 * платёж прошёл и за какой тариф.
 *
 * Реального ключа не требуется: пустой `STRIPE_SECRET_KEY` — штатный режим
 * разработки. Провайдер в нём отвечает `checkoutReady: false`, и UI честно
 * показывает «оплата не настроена», вместо того чтобы падать или врать.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';
import { AppError } from './errors';
import { type EnvSource } from './env';

// ── Справочники ──────────────────────────────────────────────────────────────

/** Имя провайдера в `subscriptions.provider`. */
export const BILLING_PROVIDER = 'stripe' as const;

/** Значения enum `subscription_status` (packages/db/src/schema/enums.ts). */
export const SUBSCRIPTION_STATUSES = ['active', 'past_due', 'canceled', 'incomplete'] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** События провайдера, на которые мы реагируем. Остальные — `ignored`. */
export const HANDLED_EVENT_TYPES = [
  'checkout.session.completed',
  'invoice.payment_succeeded',
  'customer.subscription.deleted',
] as const;

export type HandledEventType = (typeof HANDLED_EVENT_TYPES)[number];

/** Что событие означает для нашего домена. */
export type BillingEventKind = 'activate' | 'renew' | 'cancel' | 'ignored';

/** Заголовок подписи Stripe и допуск по возрасту события. */
export const WEBHOOK_SIGNATURE_HEADER = 'stripe-signature';

/**
 * Допуск по времени, в секундах.
 *
 * Stripe повторяет доставку, а часы хостов расходятся; без допуска повторный
 * запрос через сутки выглядел бы «протухшим». 5 минут — столько же, сколько
 * сам Stripe считает разумным дрейфом, и этого хватает на ретраи.
 */
export const WEBHOOK_TOLERANCE_SEC = 300;

// ── Конфигурация ─────────────────────────────────────────────────────────────

/**
 * Что читаем из окружения. Пустая строка равна «не задано» — так же трактует
 * `.env` весь остальной проект (`emptyToUndefined` в `env.ts`).
 */
export interface BillingConfig {
  /** `STRIPE_SECRET_KEY`: ключ API, `sk_test_…`. */
  readonly secretKey: string;
  /** `STRIPE_WEBHOOK_SECRET`: секрет подписи, `whsec_…`. */
  readonly webhookSecret: string;
  /** Можно ли создавать checkout. */
  readonly checkoutReady: boolean;
  /** Можно ли принимать webhook. */
  readonly webhookReady: boolean;
}

const trimmed = (value: string | undefined): string => (value ?? '').trim();

export function readBillingConfig(source: EnvSource = process.env): BillingConfig {
  const secretKey = trimmed(source.STRIPE_SECRET_KEY);
  const webhookSecret = trimmed(source.STRIPE_WEBHOOK_SECRET);
  return {
    secretKey,
    webhookSecret,
    checkoutReady: secretKey !== '',
    webhookReady: webhookSecret !== '',
  };
}

// ── Запрос на оплату ─────────────────────────────────────────────────────────

/**
 * Заявка на checkout. Данные о деньгах приходят из БД (`plans`), а не из
 * пожеланий клиента: иначе браузер мог бы попросить «Growth за 1 доллар».
 */
export interface CheckoutRequest {
  readonly planId: string;
  readonly planName: string;
  /** Цена из `plans.price_usd`, numeric(10,2) строкой: `'49'` или `'49.00'`. */
  readonly priceUsd: string;
  readonly accountId: string;
  /** Email владельца — предзаполняет форму Stripe; `null`, если неизвестен. */
  readonly email: string | null;
  /** Базовый адрес приложения: `http://localhost:3000` или `https://app…`. */
  readonly appUrl: string;
}

export interface CheckoutSessionResult {
  /** `id` созданной сессии: `cs_test_…`. */
  readonly sessionId: string;
  /** Адрес, на который ведём браузер. */
  readonly url: string;
}

/** Что нужно, чтобы принять webhook: сырое тело и заголовок подписи. */
export interface WebhookInput {
  /** Ровно те байты, что прислал провайдер: правка тела ломает подпись. */
  readonly rawBody: string;
  readonly signatureHeader: string | null;
}

/**
 * Событие провайдера в доменных терминах. Поля `null`, когда провайдер их не
 * прислал: угадывать нечем, и вызывающий код сам решает, можно ли работать
 * дальше (см. `applyBillingEvent` в web).
 */
export interface BillingWebhookEvent {
  readonly kind: BillingEventKind;
  /** `id` события — ключ идемпотентности. */
  readonly eventId: string;
  readonly eventType: string;
  readonly provider: typeof BILLING_PROVIDER;
  /** Id подписки Stripe; если подписки нет — id сессии/инвойса. */
  readonly providerRef: string | null;
  /** Наш `accounts.id` из `metadata`, который мы сами положили при checkout. */
  readonly accountId: string | null;
  readonly planId: string | null;
  readonly customerRef: string | null;
  readonly status: SubscriptionStatus | null;
  /** Конец оплаченного периода, ISO строкой. */
  readonly currentPeriodEnd: string | null;
}

/**
 * Интерфейс платёжного провайдера (ADR 0005). Единственная точка, где web
 * спрашивает про деньги; замена Stripe на другого мерчанта — новая реализация
 * здесь, без правок роутов и UI.
 */
export interface BillingProvider {
  readonly id: typeof BILLING_PROVIDER;
  readonly checkoutReady: boolean;
  readonly webhookReady: boolean;
  /** Создать сессию оплаты и вернуть адрес для редиректа браузера. */
  createCheckoutSession(request: CheckoutRequest): Promise<CheckoutSessionResult>;
  /**
   * Проверить подпись и превратить тело webhook в доменное событие.
   *
   * @throws AppError('validation_error') — битая подпись или тело.
   */
  handleWebhook(input: WebhookInput): Promise<BillingWebhookEvent>;
}

// ── Подпись webhook ──────────────────────────────────────────────────────────

export type StripeSignatureReason =
  | 'missing_header'
  | 'malformed_header'
  | 'no_secret'
  | 'stale_timestamp'
  | 'future_timestamp'
  | 'mismatch';

export type StripeSignatureCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: StripeSignatureReason };

export interface StripeSignatureFields {
  /** Метка времени в секундах с эпохи Unix. */
  readonly timestamp: number;
  /** Значения `v1`: их может быть несколько на время ротации секрета. */
  readonly signatures: readonly string[];
}

/**
 * Разобрать `Stripe-Signature: t=1700000000,v1=<hex>[,v1=<hex>]`.
 *
 * Возвращаем `null` на любом мусоре: различать «нет заголовка» и «мусор»
 * обязан вызывающий код (см. `verifyStripeSignature`), здесь только разбор.
 */
export function parseSignatureHeader(header: string | null): StripeSignatureFields | null {
  if (header === null || header.trim() === '') {
    return null;
  }

  let timestamp: number | null = null;
  const signatures: string[] = [];

  for (const part of header.split(',')) {
    const separator = part.indexOf('=');
    if (separator < 0) {
      return null;
    }
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (value === '') {
      return null;
    }
    if (key === 't') {
      const parsed = Number(value);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        return null;
      }
      timestamp = parsed;
      continue;
    }
    if (key === 'v1') {
      signatures.push(value);
    }
  }

  if (timestamp === null || signatures.length === 0) {
    return null;
  }
  return { timestamp, signatures };
}

/** Строка, которую подписывают: `"<timestamp>.<rawBody>"` (спецификация Stripe). */
export function signaturePayload(timestamp: number | string, rawBody: string): string {
  return `${timestamp}.${rawBody}`;
}

/** HMAC SHA25 от `"<timestamp>.<rawBody>"`, hex — одна подпись `v1`. */
export function signWebhookPayload(
  secret: string,
  timestamp: number | string,
  rawBody: string,
): string {
  return createHmac('sha256', secret).update(signaturePayload(timestamp, rawBody)).digest('hex');
}

/** Собрать заголовок подписи — для тестов и для ручной отправки события. */
export function buildSignatureHeader(
  secret: string,
  timestampSec: number,
  rawBody: string,
): string {
  return `t=${timestampSec},v1=${signWebhookPayload(secret, timestampSec, rawBody)}`;
}

/**
 * Сравнение подписей за константное время.
 *
 * Наивное `===` сравнивает побайтово и останавливается на первом несовпадении:
 * по времени ответа подбирают подпись побайтово. `timingSafeEqual` требует
 * одинаковой длины, поэтому длины сверяем заранее — длина секрета не секрет.
 */
function signatureMatches(expected: string, candidate: string): boolean {
  const left = Buffer.from(expected, 'utf8');
  const right = Buffer.from(candidate, 'utf8');
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

/**
 * Проверить подпись события.
 *
 * Порядок проверок — от дешёвых к дорогим: сначала заголовок, потом возраст,
 * только потом HMAC. Метка времени внутри подписи, поэтому подделать её и
 * остаться в допуске нельзя.
 */
export function verifyStripeSignature(input: {
  readonly secret: string;
  readonly header: string | null;
  readonly rawBody: string;
  readonly nowSec?: number;
  readonly toleranceSec?: number;
}): StripeSignatureCheck {
  if (input.secret.trim() === '') {
    return { ok: false, reason: 'no_secret' };
  }

  const fields = parseSignatureHeader(input.header);
  if (fields === null) {
    const reason =
      input.header === null || input.header.trim() === '' ? 'missing_header' : 'malformed_header';
    return { ok: false, reason };
  }

  const nowSec = input.nowSec ?? Math.floor(Date.now() / 1000);
  const tolerance = input.toleranceSec ?? WEBHOOK_TOLERANCE_SEC;
  const age = nowSec - fields.timestamp;
  if (age > tolerance) {
    return { ok: false, reason: 'stale_timestamp' };
  }
  if (age < -tolerance) {
    return { ok: false, reason: 'future_timestamp' };
  }

  const expected = signWebhookPayload(input.secret, fields.timestamp, input.rawBody);
  const matched = fields.signatures.some((candidate) => signatureMatches(expected, candidate));
  return matched ? { ok: true } : { ok: false, reason: 'mismatch' };
}

// ── Цены и адреса возврата ───────────────────────────────────────────────────

/**
 * Доллары numeric(10,2) строкой → центы целым. `null` — мусор или отрицательная
 * цена: Stripe принимает только неотрицательные целые центы.
 */
export function priceUsdToCents(priceUsd: string): number | null {
  const raw = priceUsd.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    return null;
  }
  const cents = Math.round(Number.parseFloat(raw) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

export interface BillingReturnUrls {
  readonly successUrl: string;
  readonly cancelUrl: string;
}

/**
 * Адреса возврата checkout.
 *
 * `{CHECKOUT_SESSION_ID}` — подстановка Stripe: он раскроет id сессии прямо в
 * URL. Хвостовые слеши срезаем, чтобы не получалось `/app//app/billing`.
 */
export function billingReturnUrls(appUrl: string): BillingReturnUrls {
  const base = appUrl.trim().replace(/\/+$/, '');
  return {
    successUrl: `${base}/app/billing?status=success&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${base}/app/billing?status=cancelled`,
  };
}

/**
 * Тело `POST /v1/checkout/sessions` (form-urlencoded) на одну подписку.
 *
 * Готового `price` в аккаунте нет, поэтому создаём цену прямо в запросе
 * (`price_data`): тарифная сетка живёт в БД, и её правка не требует ходить в
 * дашборд Stripe. `metadata` кладём и на сессию, и на подписку — по нему
 * webhook-событие находит нашего клиента.
 */
export function buildCheckoutParams(
  request: CheckoutRequest,
  cents: number,
): URLSearchParams {
  const { successUrl, cancelUrl } = billingReturnUrls(request.appUrl);
  const params = new URLSearchParams();

  params.set('mode', 'subscription');
  params.set('line_items[0][price_data][currency]', 'usd');
  params.set('line_items[0][price_data][product_data][name]', request.planName);
  params.set('line_items[0][price_data][unit_amount]', String(cents));
  params.set('line_items[0][price_data][recurring][interval]', 'month');
  params.set('line_items[0][quantity]', '1');
  params.set('allow_promotion_codes', 'true');
  params.set('client_reference_id', request.accountId);
  params.set('success_url', successUrl);
  params.set('cancel_url', cancelUrl);
  params.set('metadata[account_id]', request.accountId);
  params.set('metadata[plan_id]', request.planId);
  params.set('subscription_data[metadata][account_id]', request.accountId);
  params.set('subscription_data[metadata][plan_id]', request.planId);

  const email = request.email === null ? '' : request.email.trim();
  if (email !== '') {
    params.set('customer_email', email);
  }

  return params;
}

/** Та же заявка строкой для тела HTTP-запроса. */
export function checkoutFormBody(request: CheckoutRequest, cents: number): string {
  return buildCheckoutParams(request, cents).toString();
}

// ── Разбор события ───────────────────────────────────────────────────────────

type JsonObject = Record<string, unknown>;

function asRecord(value: unknown): JsonObject | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return value as JsonObject;
}

function readString(source: JsonObject | null, key: string): string | null {
  if (source === null) {
    return null;
  }
  const value = source[key];
  if (typeof value !== 'string') {
    return null;
  }
  const trimmedValue = value.trim();
  return trimmedValue === '' ? null : trimmedValue;
}

/** Целое из числа или строки цифр (`"1700000000"`); всё остальное — `null`. */
export function toEpochSeconds(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : null;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

/** Первое валидное значение → ISO строка; ни одного — `null`. */
export function firstIsoDate(values: readonly unknown[]): string | null {
  for (const value of values) {
    const seconds = toEpochSeconds(value);
    if (seconds === null) {
      continue;
    }
    return new Date(seconds * 1000).toISOString();
  }
  return null;
}

/**
 * Статус провайдера → наш enum.
 *
 * У Stripe статусов больше, чем у нас (`trialing`, `unpaid`,
 * `incomplete_expired`, `paused`); сводим их к четырём состояниям, а
 * неизвестное отдаём `null` — не надо выдумывать состояние из опечатки.
 */
export function mapProviderStatus(raw: string | null): SubscriptionStatus | null {
  switch (raw) {
    case 'active':
    case 'trialing':
    case 'open':
      return 'active';
    case 'past_due':
    case 'unpaid':
    case 'past_due_attempt':
      return 'past_due';
    case 'canceled':
    case 'cancelled':
    case 'incomplete_expired':
    case 'deleted':
      return 'canceled';
    case 'incomplete':
    case 'requires':
      return 'incomplete';
    default:
      return null;
  }
}

function kindOfEvent(eventType: string): BillingEventKind {
  if (eventType === 'checkout.session.completed') {
    return 'activate';
  }
  if (eventType === 'invoice.payment_succeeded') {
    return 'renew';
  }
  if (eventType === 'customer.subscription.deleted') {
    return 'cancel';
  }
  return 'ignored';
}

/** Метаданные: сначала у объекта, затем у развёрнутой подписки, затем у строки инвойса. */
function readMetadata(object: JsonObject): JsonObject | null {
  const own = asRecord(object.metadata);
  if (own !== null) {
    return own;
  }
  const subscription = asRecord(object.subscription);
  const fromSubscription = asRecord(subscription?.metadata);
  if (fromSubscription !== null) {
    return fromSubscription;
  }
  const lines = asRecord(object.lines);
  const rows = Array.isArray(lines?.data) ? lines.data : [];
  return asRecord(asRecord(rows[0])?.metadata);
}

/** Id подписки: строкой, или внутри развёрнутого объекта, или у самого объекта. */
function readSubscriptionId(object: JsonObject): string | null {
  const direct = readString(object, 'subscription');
  if (direct !== null) {
    return direct;
  }
  const subscription = asRecord(object.subscription);
  return readString(subscription, 'id');
}

/** Конец периода: сначала строка инвойса, затем сам объект, затем подписка. */
function readPeriodEnd(object: JsonObject): string | null {
  const lines = asRecord(object.lines);
  const rows = Array.isArray(lines?.data) ? lines.data : [];
  const firstLine = asRecord(rows[0]);
  const period = asRecord(firstLine?.period);

  const subscription = asRecord(object.subscription);
  return firstIsoDate([
    period?.end,
    object.period_end,
    object.current_period_end,
    subscription?.current_period_end,
  ]);
}

/**
 * Тело события Stripe → доменное событие.
 *
 * Неизвестный `type` — не ошибка, а `ignored`: Stripe шлёт всю корзину событий
 * подписки, и отвечать 400 на чужое событие значит получить бесконечные
 * ретраи с его стороны.
 *
 * @throws AppError('validation_error') — не JSON, нет `id` или нет `type`.
 */
export function parseStripeEvent(payload: unknown): BillingWebhookEvent {
  const envelope = asRecord(payload);
  const eventId = readString(envelope, 'id');
  const eventType = readString(envelope, 'type');
  if (envelope === null || eventId === null || eventType === null) {
    throw new AppError('validation_error', 'Webhook: ожидался JSON с полями id и type');
  }

  const data = asRecord(envelope.data);
  const object = asRecord(data?.object) ?? {};
  const metadata = readMetadata(object);
  const kind = kindOfEvent(eventType);
  const subscriptionId = readSubscriptionId(object);

  const statusFromProvider =
    mapProviderStatus(readString(object, 'status')) ??
    mapProviderStatus(readString(asRecord(object.subscription), 'status'));

  const fallbackStatus: SubscriptionStatus | null =
    kind === 'cancel' ? 'canceled' : kind === 'ignored' ? null : 'active';

  return {
    kind,
    eventId,
    eventType,
    provider: BILLING_PROVIDER,
    providerRef: kind === 'ignored' ? null : (subscriptionId ?? readString(object, 'id')),
    accountId: readString(metadata, 'account_id') ?? readString(object, 'client_reference_id'),
    planId: readString(metadata, 'plan_id'),
    customerRef: readString(object, 'customer'),
    status: statusFromProvider ?? fallbackStatus,
    currentPeriodEnd: readPeriodEnd(object),
  };
}

// ── Идемпотентность и решение о начислении ───────────────────────────────────

/**
 * Журнал обработанных `event.id`.
 *
 * Провайдер повторяет доставку, и повтор не должен начислять кредиты. Здесь
 * журнал живёт в памяти процесса: пережить перезапуск ему помогает второй
 * уровень — сверка `subscriptions.current_period_end` в
 * `decideBillingAction`. Дurable-версия — таблица `billing_events`, но она
 * требует миграции, а правила от этого не меняются.
 */
export interface EventLedger {
  /** Обрабатывали ли уже событие с таким id. */
  has(eventId: string): boolean;
  /** Отметить обработанным; `false` — такое уже отмечали. */
  remember(eventId: string): boolean;
  /** Сколько id в журнале (для тестов и диагностики утечки). */
  size(): number;
}

/** Сколько id держать: события подписок редкие, лимит — от утечки памяти. */
export const LEDGER_LIMIT = 2048;

export function createEventLedger(limit: number = LEDGER_LIMIT): EventLedger {
  const seen = new Set<string>();
  const order: string[] = [];

  return {
    has: (eventId: string): boolean => seen.has(eventId),
    remember: (eventId: string): boolean => {
      if (eventId === '' || seen.has(eventId)) {
        return false;
      }
      seen.add(eventId);
      order.push(eventId);
      while (order.length > limit) {
        const oldest = order.shift();
        if (oldest !== undefined) {
          seen.delete(oldest);
        }
      }
      return true;
    },
    size: (): number => seen.size,
  };
}

/** Подписка аккаунта в том виде, в каком её видит решение о начислении. */
export interface ExistingSubscription {
  readonly status: SubscriptionStatus;
  readonly planId: string | null;
  readonly currentPeriodEnd: string | null;
}

export type BillingAction =
  | {
      readonly kind: 'grant';
      readonly status: SubscriptionStatus;
      readonly currentPeriodEnd: string | null;
    }
  | { readonly kind: 'duplicate' }
  | { readonly kind: 'cancel' }
  | { readonly kind: 'skip' };

/**
 * Начислять ли кредиты за событие.
 *
 * Дубликат ловим по концу периода: у уже оплаченного периода кредиты были
 * выданы, и повторное `invoice.payment_succeeded` (ретрай доставки, повторная
 * операция Stripe) не должно удваивать баланс. Если провайдер не прислал период
 * и подписка уже активна на том же тарифе — тоже дубликат: недодать при
 * сомнении безопаснее, чем дать дважды.
 */
export function decideBillingAction(
  event: BillingWebhookEvent,
  existing: ExistingSubscription | null,
): BillingAction {
  if (event.kind === 'ignored') {
    return { kind: 'skip' };
  }
  if (event.kind === 'cancel') {
    return { kind: 'cancel' };
  }

  if (existing === null) {
    return grantAction(event);
  }

  const periodEnd = event.currentPeriodEnd;
  if (periodEnd !== null) {
    const known = existing.currentPeriodEnd;
    if (known !== null && known >= periodEnd) {
      return { kind: 'duplicate' };
    }
    return grantAction(event);
  }

  if (existing.status === 'active' && existing.planId === event.planId) {
    return { kind: 'duplicate' };
  }
  return grantAction(event);
}

function grantAction(event: BillingWebhookEvent): BillingAction {
  return {
    kind: 'grant',
    status: event.status ?? 'active',
    currentPeriodEnd: event.currentPeriodEnd,
  };
}

// ── Транзакция биллинга: статусы и решение по ним ───────────────────────────

/**
 * Транзакция биллинга — запись «нам должны выдать деньги/кредиты» с её судьбой
 * (таблица `billing_transactions`). Правила ниже отвечают только на три вопроса:
 * можно ли переходить из статуса в статус, выдавать ли при этом деньги и с
 * каким статусом сохранить событие провайдера. SQL и HTTP к ним не относятся.
 */
export const BILLING_TRANSACTION_KINDS = ['credits', 'plan'] as const;

export type BillingTransactionKind = (typeof BILLING_TRANSACTION_KINDS)[number];

export const BILLING_TRANSACTION_STATUSES = [
  'pending',
  'completed',
  'rejected',
  'duplicate',
] as const;

export type BillingTransactionStatus = (typeof BILLING_TRANSACTION_STATUSES)[number];

export const BILLING_TRANSACTION_SOURCES = ['webhook', 'manual'] as const;

export type BillingTransactionSource = (typeof BILLING_TRANSACTION_SOURCES)[number];

export function isBillingTransactionKind(raw: unknown): raw is BillingTransactionKind {
  return typeof raw === 'string' && (BILLING_TRANSACTION_KINDS as readonly string[]).includes(raw);
}

export function isBillingTransactionStatus(
  raw: unknown,
): raw is BillingTransactionStatus {
  return (
    typeof raw === 'string' && (BILLING_TRANSACTION_STATUSES as readonly string[]).includes(raw)
  );
}

export function isBillingTransactionSource(
  raw: unknown,
): raw is BillingTransactionSource {
  return (
    typeof raw === 'string' && (BILLING_TRANSACTION_SOURCES as readonly string[]).includes(raw)
  );
}

/**
 * Разрешённые переходы. `pending` — единственный «живой» статус: из него можно
 * выдать (`completed`), отказаться (`rejected`) или признать повтором
 * (`duplicate`). Обратных ходов нет: выдача кредита уже отразилась в балансе,
 * и «развыдать» её нельзя — для этого существует отдельная ручная операция
 * (`/api/admin/credits`), которая оставляет свой след в журнале
 * `credit_transactions`.
 */
export const TRANSACTION_TRANSITIONS: Readonly<
  Record<BillingTransactionStatus, readonly BillingTransactionStatus[]>
> = {
  pending: ['completed', 'rejected', 'duplicate'],
  completed: [],
  rejected: [],
  duplicate: [],
};

/** Переход разрешён схемой состояний? */
export function canTransition(
  from: BillingTransactionStatus,
  to: BillingTransactionStatus,
): boolean {
  return TRANSACTION_TRANSITIONS[from].includes(to);
}

/** Статус, из которого ничего не делается: решение принято и оно окончательное. */
export function isSettledStatus(status: BillingTransactionStatus): boolean {
  return status !== 'pending';
}

/**
 * Решение по подтверждению транзакции.
 *
 * `apply` — единственная ветка, которая трогает баланс. `settled` — транзакция
 * уже улажена (`completed` или `duplicate`): повторный confirm обязан пройти
 * без начислений, иначе перезагрузка страницы или ретрай HTTP удвоят кредиты.
 * `refused` — оператор отказал: подтверждение возможно только новой транзакцией,
 * чтобы в аудите остались оба решения.
 */
export type ConfirmDecision =
  | { readonly kind: 'apply'; readonly status: 'completed' }
  | { readonly kind: 'settled' }
  | { readonly kind: 'refused' };

export function decideConfirm(status: BillingTransactionStatus): ConfirmDecision {
  if (status === 'pending') {
    return { kind: 'apply', status: 'completed' };
  }
  if (status === 'completed' || status === 'duplicate') {
    return { kind: 'settled' };
  }
  return { kind: 'refused' };
}

/**
 * Решение по отказу. Отказ по уже улаженной транзакции — тоже «ничего не делать»:
 * `duplicate` и так не начислял, а `completed` отменить отказом нельзя.
 */
export type RejectDecision =
  | { readonly kind: 'apply'; readonly status: 'rejected' }
  | { readonly kind: 'settled' }
  | { readonly kind: 'refused' };

export function decideReject(status: BillingTransactionStatus): RejectDecision {
  if (status === 'pending') {
    return { kind: 'apply', status: 'rejected' };
  }
  if (status === 'completed') {
    return { kind: 'refused' };
  }
  return { kind: 'settled' };
}

/**
 * Деньги выдавать? Только на переходе `pending → completed`.
 *
 * Все остальные ветки — в том числе повторный confirm уже применённой
 * транзакции — не имеют права менять баланс: правило «не начислить дважды»
 * держится на этом предикате, а не на аккуратности вызывающего кода.
 */
export function shouldAccrue(
  from: BillingTransactionStatus,
  to: BillingTransactionStatus,
): boolean {
  return canTransition(from, to) && from === 'pending' && to === 'completed';
}

/** Что делать с событием провайдера в книге транзакций. */
export type WebhookDisposition =
  /** В книгу не пишем: событие не про деньги или подпись не проверена. */
  | { readonly record: false; readonly status: null; readonly grant: false }
  /** Аккаунт не удалось привязать: ждёт человека. */
  | { readonly record: true; readonly status: 'pending'; readonly grant: false }
  /** Такой платёж уже учтён. */
  | { readonly record: true; readonly status: 'duplicate'; readonly grant: false }
  /** Событие отрабатываем; `grant` — начислять ли кредиты (отмена их не даёт). */
  | { readonly record: true; readonly status: 'completed'; readonly grant: boolean };

/**
 * Статус новой транзакции для события с проверенной подписью.
 *
 * Порядок мыслей тот же, что у оператора: сначала «это вообще про деньги?»
 * (чужие типы событий не заводят строк), потом «кому это?» (не привязали —
 * оставляем `pending`, чтобы долг не исчез), и только потом «начислять ли?»
 * (решает `decideBillingAction`: он знает про конец периода и дубликаты).
 */
export function decideWebhookTransaction(input: {
  readonly signatureValid: boolean;
  readonly resolved: boolean;
  readonly action: BillingAction;
}): WebhookDisposition {
  if (!input.signatureValid || input.action.kind === 'skip') {
    return { record: false, status: null, grant: false };
  }
  if (!input.resolved) {
    return { record: true, status: 'pending', grant: false };
  }
  if (input.action.kind === 'duplicate') {
    return { record: true, status: 'duplicate', grant: false };
  }
  return { record: true, status: 'completed', grant: input.action.kind === 'grant' };
}

// ── Stripe-адаптер ───────────────────────────────────────────────────────────

/** Адрес API Stripe; свое значение нужно тестам и прокси. */
export const STRIPE_API_BASE_URL = 'https://api.stripe.com';

/** Таймаут запроса к Stripe, мс: без него висящее соединение держит роут. */
export const STRIPE_TIMEOUT_MS = 10_000;

export interface BillingProviderDependencies {
  readonly fetchImpl?: typeof fetch;
  readonly apiBaseUrl?: string;
  readonly timeoutMs?: number;
  /** Часы, секунды с эпохи Unix: тестам нужна неизменная метка времени. */
  readonly nowSec?: () => number;
}

const wallClockSec = (): number => Math.floor(Date.now() / 1000);

/** Сообщение об ошибке из тела Stripe: `{ error: { message } }`, иначе — статус. */
function providerErrorMessage(payload: unknown, status: number): string {
  const envelope = asRecord(payload);
  const error = asRecord(envelope?.error);
  return readString(error, 'message') ?? `HTTP ${status}`;
}

/**
 * Stripe-адаптер поверх `fetch` — без SDK и без новых зависимостей (ADR 0005:
 * в MVP достаточно Checkout Sessions и webhook'ов).
 *
 * Пустые ключи — не исключение при старте, а состояние `checkoutReady:false`:
 * приложение поднимается, а оплата отвечает типизированной ошибкой.
 */
export function createStripeBillingProvider(
  config: BillingConfig = readBillingConfig(),
  dependencies: BillingProviderDependencies = {},
): BillingProvider {
  const apiBaseUrl = (dependencies.apiBaseUrl ?? STRIPE_API_BASE_URL).replace(/\/+$/, '');
  const timeoutMs = dependencies.timeoutMs ?? STRIPE_TIMEOUT_MS;

  async function requestStripe(path: string, body: string): Promise<JsonObject> {
    const fetchImpl = dependencies.fetchImpl ?? fetch;

    let response: Response;
    try {
      response = await fetchImpl(`${apiBaseUrl}${path}`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${config.secretKey}`,
          'content-type': 'application/x-www-form-urlencoded; charset=utf-8',
        },
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (cause) {
      throw new AppError('external_service_error', 'Stripe: запрос не выполнен', { cause });
    }

    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      throw new AppError(
        'external_service_error',
        `Stripe вернул ошибку: ${providerErrorMessage(payload, response.status)}`,
        { details: { status: response.status } },
      );
    }

    const object = asRecord(payload);
    if (object === null) {
      throw new AppError('external_service_error', 'Stripe вернул не JSON');
    }
    return object;
  }

  return {
    id: BILLING_PROVIDER,
    checkoutReady: config.checkoutReady,
    webhookReady: config.webhookReady,

    async createCheckoutSession(request: CheckoutRequest): Promise<CheckoutSessionResult> {
      if (!config.checkoutReady) {
        throw new AppError(
          'external_service_error',
          'STRIPE_SECRET_KEY не задан: оплата отключена',
        );
      }

      const cents = priceUsdToCents(request.priceUsd);
      if (cents === null) {
        throw new AppError('validation_error', `План: некорректная цена «${request.priceUsd}»`, {
          details: { planId: request.planId },
        });
      }
      if (cents === 0) {
        throw new AppError('validation_error', 'Бесплатный план не оформляют через checkout', {
          details: { planId: request.planId },
        });
      }

      const session = await requestStripe(
        '/v1/checkout/sessions',
        checkoutFormBody(request, cents),
      );

      const url = readString(session, 'url');
      const sessionId = readString(session, 'id');
      if (url === null || sessionId === null) {
        throw new AppError('external_service_error', 'Stripe вернул сессию без url или id');
      }
      return { sessionId, url };
    },

    async handleWebhook(input: WebhookInput): Promise<BillingWebhookEvent> {
      if (!config.webhookReady) {
        throw new AppError(
          'external_service_error',
          'STRIPE_WEBHOOK_SECRET не задан: webhook отключён',
        );
      }

      const check = verifyStripeSignature({
        secret: config.webhookSecret,
        header: input.signatureHeader,
        rawBody: input.rawBody,
        nowSec: (dependencies.nowSec ?? wallClockSec)(),
      });
      if (!check.ok) {
        throw new AppError('validation_error', 'Webhook: подпись не прошла проверку', {
          details: { reason: check.reason },
        });
      }

      let payload: unknown;
      try {
        payload = JSON.parse(input.rawBody) as unknown;
      } catch {
        throw new AppError('validation_error', 'Webhook: тело не является JSON');
      }

      return parseStripeEvent(payload);
    },
  };
}

/**
 * Провайдер по умолчанию: читает `STRIPE_*` из окружения.
 *
 * Выбор реализации за ADR 0005 один — Stripe test; когда появится второй
 * мерчант, здесь появится развилка по `BILLING_PROVIDER`, а вызывающий код
 * останется нетронутым.
 */
export function createBillingProvider(
  source: EnvSource = process.env,
  dependencies: BillingProviderDependencies = {},
): BillingProvider {
  return createStripeBillingProvider(readBillingConfig(source), dependencies);
}
