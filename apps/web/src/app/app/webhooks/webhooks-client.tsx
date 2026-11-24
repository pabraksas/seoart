'use client';

import { useCallback, useEffect, useState } from 'react';

import { KNOWN_EVENTS, type WebhookCopy } from '@/lib/webhook-copy';

interface WebhookItem {
  readonly id: string;
  readonly projectId: string;
  readonly projectName: string;
  readonly url: string;
  readonly events: readonly string[];
  readonly isActive: boolean;
  readonly createdAt: string;
}

interface DeliveryItem {
  readonly id: string;
  readonly event: string;
  readonly requestUrl: string;
  readonly responseStatus: number | null;
  readonly ok: boolean;
  readonly error: string | null;
  readonly attempts: number;
  readonly createdAt: string;
}

interface Props {
  readonly initial: WebhookItem[];
  readonly copy: WebhookCopy;
}

export function WebhooksClient({ initial, copy }: Props) {
  const [webhooks, setWebhooks] = useState<WebhookItem[]>(initial);
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState<Record<string, boolean>>({});
  const [secretBox, setSecretBox] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Доставки одного webhook'а — lazy-загружаем при клике.
  const [openId, setOpenId] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<DeliveryItem[]>([]);
  const [deliveriesLoading, setDeliveriesLoading] = useState(false);

  const toggleEvent = (name: string) => {
    setEvents((current) => ({ ...current, [name]: !current[name] }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const chosen = KNOWN_EVENTS.filter((name) => events[name]);
    if (chosen.length === 0) {
      setError(copy.errors.events);
      setBusy(false);
      return;
    }
    try {
      const res = await fetch('/api/webhooks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), events: chosen }),
      });
      const data: { id?: string; secret?: string; error?: string } = await res
        .json()
        .catch(() => ({}));
      if (!res.ok) {
        const code = data.error ?? 'url';
        const text =
          code === 'unauthorized'
            ? copy.errors.unauthorized
            : code === 'notFound'
              ? copy.errors.notFound
              : code === 'events'
                ? copy.errors.events
                : copy.errors.url;
        setError(text);
        return;
      }
      setUrl('');
      setEvents({});
      if (data.secret !== undefined) {
        setSecretBox(data.secret);
      }
      // Перечитываем список с сервера — источник правды там.
      const list = await (await fetch('/api/webhooks')).json();
      if (list?.webhooks !== undefined) {
        setWebhooks(list.webhooks);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = useCallback(async (id: string) => {
    const res = await fetch(`/api/webhooks/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      return;
    }
    setWebhooks((current) => current.filter((w) => w.id !== id));
    if (openId === id) {
      setOpenId(null);
      setDeliveries([]);
    }
  }, [openId]);

  const loadDeliveries = useCallback(
    async (id: string) => {
      setDeliveriesLoading(true);
      try {
        const res = await fetch(`/api/webhooks/${encodeURIComponent(id)}/deliveries`);
        if (!res.ok) {
          return;
        }
        const data: { deliveries?: DeliveryItem[] } = await res.json().catch(() => ({}));
        setDeliveries(data.deliveries ?? []);
      } finally {
        setDeliveriesLoading(false);
      }
    },
    [],
  );

  const handleToggleDeliveries = (id: string) => {
    if (openId === id) {
      setOpenId(null);
      setDeliveries([]);
      return;
    }
    setOpenId(id);
    void loadDeliveries(id);
  };

  useEffect(() => {
    // Если открыт deliveries и список обновился — перечитываем.
    if (openId !== null) {
      void loadDeliveries(openId);
    }
  }, [webhooks, openId, loadDeliveries]);

  return (
    <div className="space-y-8">
      {secretBox !== null ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
          <p className="text-sm font-medium text-emerald-900">{copy.secretTitle}</p>
          <code className="block break-all rounded bg-white p-3 text-xs text-neutral-800">
            {secretBox}
          </code>
          <p className="text-xs text-emerald-800">{copy.secretOneTime}</p>
        </div>
      ) : null}

      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
        <h2 className="text-lg font-semibold text-neutral-800">{copy.createTitle}</h2>

        <label className="block space-y-1 text-sm text-neutral-600">
          <span className="font-medium text-neutral-800">{copy.urlLabel}</span>
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={copy.urlPlaceholder}
            required
            className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-neutral-900"
          />
        </label>

        <div className="space-y-1 text-sm text-neutral-600">
          <span className="font-medium text-neutral-800">{copy.eventsLabel}</span>
          <p className="text-xs text-neutral-400">{copy.eventsHint}</p>
          <div className="mt-2 flex flex-wrap gap-3">
            {KNOWN_EVENTS.map((name) => (
              <label key={name} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={events[name] ?? false}
                  onChange={() => toggleEvent(name)}
                />
                <code className="text-xs">{name}</code>
              </label>
            ))}
          </div>
        </div>

        {error !== null ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            {error}
          </div>
        ) : null}

        <div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
          >
            {busy ? copy.creatingCta : copy.createCta}
          </button>
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-neutral-800">{copy.heading}</h2>
        {webhooks.length === 0 ? (
          <p className="text-sm text-neutral-500">{copy.emptyList}</p>
        ) : (
          <ul className="space-y-2">
            {webhooks.map((w) => (
              <li
                key={w.id}
                className="rounded-xl border border-neutral-200 bg-white p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <code className="block break-all text-sm text-neutral-800">{w.url}</code>
                    <p className="text-xs text-neutral-500">
                      {w.projectName} · {w.events.join(', ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleDeliveries(w.id)}
                      className="rounded-md border border-neutral-300 px-3 py-1 text-xs hover:bg-neutral-50"
                    >
                      {copy.deliveriesTitle}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(w.id)}
                      className="rounded-md border border-rose-200 px-3 py-1 text-xs text-rose-700 hover:bg-rose-50"
                    >
                      {copy.deleteCta}
                    </button>
                  </div>
                </div>

                {openId === w.id ? (
                  <div className="space-y-2 border-t border-neutral-100 pt-2">
                    {deliveriesLoading ? (
                      <p className="text-xs text-neutral-400">…</p>
                    ) : deliveries.length === 0 ? (
                      <p className="text-xs text-neutral-500">{copy.deliveryNoData}</p>
                    ) : (
                      <ul className="space-y-1">
                        {deliveries.map((d) => (
                          <li
                            key={d.id}
                            className="flex flex-wrap items-center gap-2 text-xs text-neutral-600"
                          >
                            <span
                              className={
                                d.ok
                                  ? 'rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800'
                                  : 'rounded bg-rose-100 px-1.5 py-0.5 text-rose-800'
                              }
                            >
                              {d.ok ? copy.deliveryOk : copy.deliveryFailed}
                            </span>
                            <span>{d.event}</span>
                            {d.responseStatus !== null ? <span>{d.responseStatus}</span> : null}
                            <span>
                              {d.attempts} {copy.deliveryAttempts}
                            </span>
                            {d.error !== null ? <span className="text-rose-600">{d.error}</span> : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
