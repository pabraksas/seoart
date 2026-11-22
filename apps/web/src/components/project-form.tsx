'use client';

/**
 * Клиентская форма «добавить сайт»: name/url/language.
 *
 * Чистый React + fetch, без роутинга на стороне формы: ответ 201 →
 * `router.push('/app')` и `router.refresh()`, ошибка → текст под формой.
 * Строки ошибок прилетают машинным кодом из роута; словарь страницы
 * передаётся как проп, потому что клиентский компонент не имеет доступа
 * к cookie и не может сам выбирать локаль.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';

import type { Dictionary } from '@/lib/i18n';

/** Коды ошибок, которые может вернуть `/api/projects`. */
type ProjectErrorCode = keyof Dictionary['auth']['projects']['errors'];

/** Текст ошибки: кодовый → словарь, остальное → общая плашка. */
function errorMessage(dictionary: Dictionary, raw: string | null): string {
  if (raw === null) {
    return dictionary.auth.projects.formErrorGeneric;
  }
  return dictionary.auth.projects.errors[raw as ProjectErrorCode] ?? dictionary.auth.projects.formErrorGeneric;
}

export function ProjectForm({ dictionary }: { readonly dictionary: Dictionary }) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      name: String(data.get('name') ?? ''),
      url: String(data.get('url') ?? ''),
      language: String(data.get('language') ?? 'en'),
    };

    startTransition(async () => {
      let response: Response;
      try {
        response = await fetch('/api/projects', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } catch {
        // Сеть мёртвая или коридор сломан: общий текст, без деталей.
        setError(dictionary.auth.projects.formErrorGeneric);
        return;
      }

      if (response.ok) {
        router.push('/app');
        router.refresh();
        return;
      }

      let code: string | null = null;
      try {
        const body = (await response.json()) as { error?: unknown };
        if (typeof body.error === 'string') {
          code = body.error;
        }
      } catch {
        // Не-JSON тело: общий текст ниже.
      }
      setError(errorMessage(dictionary, code));
    });
  }

  const copy = dictionary.auth.projects;

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error === null ? null : (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          {error}
        </p>
      )}

      <label className="block space-y-2">
        <span className="block text-sm font-medium text-neutral-900">{copy.formNameLabel}</span>
        <input
          name="name"
          type="text"
          required
          minLength={3}
          maxLength={80}
          className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-sm outline-none focus:border-neutral-900"
        />
        <span className="block text-sm text-neutral-500">{copy.formNameHint}</span>
      </label>

      <label className="block space-y-2">
        <span className="block text-sm font-medium text-neutral-900">{copy.formUrlLabel}</span>
        <input
          name="url"
          type="url"
          required
          placeholder="https://example.com"
          className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-sm outline-none focus:border-neutral-900"
        />
        <span className="block text-sm text-neutral-500">{copy.formUrlHint}</span>
      </label>

      <label className="block space-y-2">
        <span className="block text-sm font-medium text-neutral-900">{copy.formLanguageLabel}</span>
        <select
          name="language"
          defaultValue="en"
          className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 shadow-sm outline-none focus:border-neutral-900"
        >
          <option value="en">{copy.language.en}</option>
          <option value="ru">{copy.language.ru}</option>
        </select>
      </label>

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-md bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-60"
      >
        {copy.formSubmit}
      </button>
    </form>
  );
}
