'use client';

import { useState } from 'react';

import { renderResult, type ToolConfig } from '@/lib/tool-builder';

interface FieldDef {
  readonly name: string;
  readonly label: string;
  readonly type: 'text' | 'number';
}

interface Props {
  readonly title: string;
  readonly description: string;
  readonly config: ToolConfig;
  readonly runLabel: string;
  readonly resultLabel: string;
}

/**
 * Клиентская форма публичного кастомного инструмента: поля из config,
 * результат считает `renderResult` (чистая функция, без eval).
 */
export function CustomToolClient({ title: _title, description: _description, config, runLabel, resultLabel }: Props) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function onChange(name: string, value: string): void {
    setValues((prev) => ({ ...prev, [name]: value }));
  }

  function onRun(): void {
    setError(null);
    const r = renderResult(config, values);
    if (!r.ok) {
      setResult(null);
      setError(r.error);
      return;
    }
    setResult(r.html);
  }

  return (
    <div className="max-w-2xl">
      <div className="space-y-4">
        {config.fields.map((f: FieldDef) => (
          <label key={f.name} className="block text-sm text-neutral-700">
            {f.label}
            {f.type === 'number' ? (
              <input
                type="number"
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-500 focus:outline-none"
                value={values[f.name] ?? ''}
                onChange={(e) => onChange(f.name, e.target.value)}
              />
            ) : (
              <input
                type="text"
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-500 focus:outline-none"
                value={values[f.name] ?? ''}
                onChange={(e) => onChange(f.name, e.target.value)}
              />
            )}
          </label>
        ))}
      </div>

      <button
        type="button"
        className="mt-4 rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
        onClick={onRun}
      >
        {runLabel}
      </button>

      {error !== null && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {result !== null && (
        <div className="mt-4 rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3">
          <div className="text-xs uppercase tracking-wide text-neutral-500">{resultLabel}</div>
          <div className="mt-1 whitespace-pre-wrap break-words text-lg font-medium text-neutral-900">
            {result}
          </div>
        </div>
      )}
    </div>
  );
}
