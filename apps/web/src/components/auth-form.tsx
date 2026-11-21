/**
 * Минимальный набор элементов форм входа: заголовок страницы, поле, кнопка,
 * плашка результата. Классы те же, что на лендинге и в /pricing, — отдельной
 * дизайн-системы пока нет.
 *
 * Формы отправляются нативным `method="post"`: работать должно и без JavaScript,
 * а state на клиенте здесь не для чего — состояние живёт в БД и в cookie.
 */

import type { ReactNode } from 'react';

/** Колонка с заголовком и подводкой: одна ширина на всех страницах аутентификации. */
export function AuthShell({
  title,
  lead,
  children,
}: {
  readonly title: string;
  readonly lead: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-8">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="text-neutral-600">{lead}</p>
      </section>
      {children}
    </div>
  );
}

/** Плашка результата: успех зелёная, ошибка красная, текст приносит страница. */
export function Alert({ tone, children }: { readonly tone: 'success' | 'error'; readonly children: ReactNode }) {
  const classes =
    tone === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : 'border-red-200 bg-red-50 text-red-900';
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${classes}`}>
      {children}
    </p>
  );
}

/** Пост поля формы: подпись, сам input и подсказка под ним. */
export function Field({
  name,
  label,
  type,
  hint,
  placeholder,
  autoComplete,
  defaultValue,
  required = true,
  minLength,
}: {
  readonly name: string;
  readonly label: string;
  readonly type: 'email' | 'password' | 'text';
  readonly hint?: string;
  readonly placeholder?: string;
  readonly autoComplete?: string;
  readonly defaultValue?: string;
  readonly required?: boolean;
  readonly minLength?: number;
}) {
  return (
    <label className="block space-y-2">
      <span className="block text-sm font-medium text-neutral-900">{label}</span>
      <input
        name={name}
        type={type}
        defaultValue={defaultValue}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 shadow-sm outline-none focus:border-neutral-900"
      />
      {hint === undefined ? null : (
        <span className="block text-sm text-neutral-500">{hint}</span>
      )}
    </label>
  );
}

/** Скрытое поле: токен ссылки, который человек не должен видеть и править. */
export function HiddenField({ name, value }: { readonly name: string; readonly value: string }) {
  return <input type="hidden" name={name} value={value} />;
}

/** Кнопка отправки формы. */
export function SubmitButton({ label }: { readonly label: string }) {
  return (
    <button
      type="submit"
      className="w-full rounded-md bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-700"
    >
      {label}
    </button>
  );
}

/** Форма, уходящая POST'ом на route handler. */
export function AuthForm({ action, children }: { readonly action: string; readonly children: ReactNode }) {
  return (
    <form method="post" action={action} className="space-y-5">
      {children}
    </form>
  );
}
