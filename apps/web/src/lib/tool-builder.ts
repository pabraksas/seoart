/**
 * Чистые функции конструктора мини-инструментов (этап P4).
 *
 * Ничего из этой библиотеки не знает про БД, Next или сессии — всё здесь
 * можно покрыть юнит-тестами без подмен окружения:
 *
 *   - `slugify`        — строка → slug;
 *   - `validateConfig` — валидация config перед записью в БД;
 *   - `escapeHtml`     — экранирование HTML-сущностей;
 *   - `renderResult`   — безопасный расчёт результата (без eval).
 *
 * Безопасность формул: принимаем только числовые литералы, идентификаторы
 * полей, скобки и бинарные операторы `+ - * /`. Всё остальное — ошибка.
 * Нет eval, new Function, Function, RegExp на input и т.п.
 */

export type ToolKind = 'text' | 'number' | 'calculator';
export type FieldType = 'text' | 'number';

export interface ToolField {
  readonly name: string;
  readonly label: string;
  readonly type: FieldType;
}

export interface ToolConfig {
  readonly kind: ToolKind;
  readonly fields: ToolField[];
  /** calculator / number: формула, например `(a + b) * rate`. */
  readonly formula?: string;
  /** text: шаблон, например `Ключ: {keyword}, бренд: {brand}`. */
  readonly template?: string;
}

export type ToolError =
  | 'empty_title'
  | 'too_many_fields'
  | 'field_name'
  | 'field_dup'
  | 'field_type'
  | 'formula_required'
  | 'formula_chars'
  | 'formula_unbalanced'
  | 'template_required';

/** 1..8 полей — больше не имеет смысла в ручной форме. */
export const FIELD_COUNT_MIN = 1;
export const FIELD_COUNT_MAX = 8;

/** Имя поля: 1..40 символов, буквы/цифры/underscore, начинается с буквы. */
const FIELD_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/;

/**
 * Строка → slug.
 *
 * Правила:
 *   - нижний регистр;
 *   - кириллица транслитерируется (а→a, б→b, …, я→ya);
 *   - разрешены `[a-z0-9-]`, всё остальное → дефис, схлопывается в один;
 *   - ведущие/хвостовые дефисы обрезаются;
 *   - пустой результат → `tool`.
 *
 * Не зависит от языка интерфейса: только строка на входе.
 */
export function slugify(input: string): string {
  const cyr: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh',
    з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts',
    ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu',
    я: 'ya',
  };

  const translit = input
    .toLowerCase()
    .split('')
    .map((ch) => cyr[ch] ?? ch)
    .join('');

  const collapsed = translit
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return collapsed === '' ? 'tool' : collapsed;
}

export interface ValidateResult {
  readonly ok: boolean;
  readonly field?: ToolError;
}

/**
 * Валидация config: 1..8 полей, уникальные имена, допустимые типы;
 * kind=calculator|number → formula обязана быть, kind=text → template.
 *
 * Чистая функция: принимает уже распарсенный объект, не читает БД.
 */
export function validateConfig(config: ToolConfig): ValidateResult {
  const fields = config.fields;
  if (fields.length < FIELD_COUNT_MIN || fields.length > FIELD_COUNT_MAX) {
    return { ok: false, field: 'too_many_fields' };
  }

  const seen = new Set<string>();
  for (const field of fields) {
    if (typeof field.name !== 'string' || !FIELD_NAME_RE.test(field.name)) {
      return { ok: false, field: 'field_name' };
    }
    if (seen.has(field.name)) {
      return { ok: false, field: 'field_dup' };
    }
    seen.add(field.name);
    if (field.type !== 'text' && field.type !== 'number') {
      return { ok: false, field: 'field_type' };
    }
    if (typeof field.label !== 'string' || field.label.trim() === '') {
      return { ok: false, field: 'field_name' };
    }
  }

  if (config.kind === 'text') {
    if (typeof config.template !== 'string' || config.template.trim() === '') {
      return { ok: false, field: 'template_required' };
    }
    return { ok: true };
  }

  // calculator и number — это формула.
  if (typeof config.formula !== 'string' || config.formula.trim() === '') {
    return { ok: false, field: 'formula_required' };
  }
  const formulaErr = checkFormulaChars(config.formula);
  if (formulaErr !== null) {
    return { ok: false, field: 'formula_chars' };
  }
  if (countUnbalanced(config.formula) !== 0) {
    return { ok: false, field: 'formula_unbalanced' };
  }
  return { ok: true };
}

/**
 * Разрешённые символы формулы: цифры, `.`, `-` (унарный), `+ * /`,
 * скобки, буквы/underscore (имена полей), пробелы.
 *
 * Возвращает `null` при успехе, иначе `undefined`-код ошибки.
 * (Вызывается только внутри `validateConfig`, наружу не вывозим.)
 */
function checkFormulaChars(formula: string): string | null {
  const allowed = /^[0-9a-zA-Z_.+\-*/() ]+$/;
  if (!allowed.test(formula)) {
    return 'bad_chars';
  }
  // `..` — не наш синтаксис (у нас нет экспоненты).
  if (formula.includes('..')) {
    return 'bad_chars';
  }
  // `**`, `//` — не наш синтаксис.
  if (formula.includes('**') || formula.includes('//')) {
    return 'bad_chars';
  }
  return null;
}

function countUnbalanced(formula: string): number {
  let depth = 0;
  for (const ch of formula) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (depth < 0) return -1;
  }
  return depth;
}

/** Экранирование HTML: &, <, >, ", '. */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Безопасный парсер + интерпретатор формул.
 *
 * Грамматика (стандартный приоритет):
 *   expr     := term (('+'|'-') term)*
 *   term     := factor (('*'|'/') factor)*
 *   factor   := ('-'|'+') factor | number | field | '(' expr ')'
 *
 * Числовые литералы — `[0-9]+(\.[0-9]+)?`; идентификаторы — `[a-zA-Z][a-zA-Z0-9_]*`.
 *
 * Возвращает:
 *   - `{ ok: true, value: number }` — при успехе;
 *   - `{ ok: false, error: 'formula_chars' | 'formula_unbalanced' | 'unknown_field' | 'syntax' }`.
 *
 * Без eval, new Function, Function: только рекурсивный спуск.
 */
export function evaluateFormula(
  formula: string,
  values: Record<string, number>,
): { ok: true; value: number } | { ok: false; error: string } {
  let pos = 0;

  const peek = (): string => formula[pos] ?? '';
  const eat = (): void => { pos += 1; };
  const skipWs = (): void => {
    while (formula[pos] === ' ') pos += 1;
  };

  function parseExpr(): { ok: true; value: number } | { ok: false; error: string } {
    let left = parseTerm();
    if (!left.ok) return left;
    for (;;) {
      skipWs();
      const op = peek();
      if (op === '+') {
        eat();
        const right = parseTerm();
        if (!right.ok) return right;
        left = { ok: true, value: left.value + right.value };
      } else if (op === '-') {
        eat();
        const right = parseTerm();
        if (!right.ok) return right;
        left = { ok: true, value: left.value - right.value };
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): { ok: true; value: number } | { ok: false; error: string } {
    let left = parseFactor();
    if (!left.ok) return left;
    for (;;) {
      skipWs();
      const op = peek();
      if (op === '*') {
        eat();
        const right = parseFactor();
        if (!right.ok) return right;
        left = { ok: true, value: left.value * right.value };
      } else if (op === '/') {
        eat();
        const right = parseFactor();
        if (!right.ok) return right;
        if (right.value === 0) return { ok: false, error: 'division_by_zero' };
        left = { ok: true, value: left.value / right.value };
      } else {
        break;
      }
    }
    return left;
  }

  function parseFactor(): { ok: true; value: number } | { ok: false; error: string } {
    skipWs();
    const op = peek();
    if (op === '+') {
      eat();
      return parseFactor();
    }
    if (op === '-') {
      eat();
      const inner = parseFactor();
      if (!inner.ok) return inner;
      return { ok: true, value: -inner.value };
    }
    if (op === '(') {
      eat();
      const inner = parseExpr();
      if (!inner.ok) return inner;
      skipWs();
      if (peek() !== ')') {
        return { ok: false, error: 'syntax' };
      }
      eat();
      return inner;
    }

    // число
    const numMatch = /^[0-9]+(\.[0-9]+)?/.exec(formula.slice(pos));
    if (numMatch !== null) {
      pos += numMatch[0].length;
      return { ok: true, value: Number(numMatch[0]) };
    }

    // идентификатор
    const idMatch = /^[a-zA-Z][a-zA-Z0-9_]*/.exec(formula.slice(pos));
    if (idMatch !== null) {
      const name = idMatch[0];
      pos += name.length;
      if (Object.prototype.hasOwnProperty.call(values, name)) {
        const v = values[name];
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          return { ok: false, error: 'bad_value' };
        }
        return { ok: true, value: v };
      }
      return { ok: false, error: 'unknown_field' };
    }

    if (pos >= formula.length) {
      return { ok: false, error: 'syntax' };
    }
    return { ok: false, error: 'syntax' };
  }

  const result = parseExpr();
  if (!result.ok) return result;
  skipWs();
  if (pos !== formula.length) {
    return { ok: false, error: 'syntax' };
  }
  if (!Number.isFinite(result.value)) {
    return { ok: false, error: 'overflow' };
  }
  return result;
}

/**
 * Подстановка `{name}` в шаблон. Имя — `[a-zA-Z][a-zA-Z0-9_]*`.
 * Неизвестные плейсхолдеры остаются как есть (не ошибка).
 */
export function renderTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g, (whole, name: string) => {
    if (Object.prototype.hasOwnProperty.call(values, name)) {
      return values[name] ?? whole;
    }
    return whole;
  });
}

/**
 * Единая точка входа: config + значения полей → строка результата.
 *
 * Возвращает `{ ok: true, html: string }` или `{ ok: false, error: string }`.
 * `html` уже экранирован — его можно вставлять в `<pre>`/`<div>` напрямую.
 */
export function renderResult(
  config: ToolConfig,
  values: Record<string, string>,
): { ok: true; html: string } | { ok: false; error: string } {
  if (config.kind === 'text') {
    if (typeof config.template !== 'string') {
      return { ok: false, error: 'template_required' };
    }
    const html = escapeHtml(renderTemplate(config.template, values));
    return { ok: true, html };
  }

  const nums: Record<string, number> = {};
  for (const field of config.fields) {
    const raw = values[field.name] ?? '';
    if (field.type === 'number') {
      const parsed = Number(raw);
      if (raw.trim() === '' || !Number.isFinite(parsed)) {
        return { ok: false, error: `field_not_number:${field.name}` };
      }
      nums[field.name] = parsed;
    } else {
      // text-поле в формуле — это 0, не ошибка: формула знает, чего хочет.
      const parsed = Number(raw);
      nums[field.name] = Number.isFinite(parsed) ? parsed : 0;
    }
  }

  if (typeof config.formula !== 'string') {
    return { ok: false, error: 'formula_required' };
  }
  const result = evaluateFormula(config.formula, nums);
  if (!result.ok) return result;
  const shown = Number.isInteger(result.value) ? String(result.value) : result.value.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  return { ok: true, html: escapeHtml(String(shown)) };
}
