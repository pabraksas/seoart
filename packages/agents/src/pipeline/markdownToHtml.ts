/**
 * Минимальный безопасный рендер markdown → HTML для `article_versions.html`.
 *
 * Безопасность здесь важнее полноты. Статья приходит от языковой модели, а
 * HTML отдаётся браузеру с домена клиента, поэтому правило одно:
 * **сначала экранируем всё, потом добавляем только те теги, которые создали сами**.
 * Из разметки не проходят: сырой HTML, `javascript:`/`data:`/`vbscript:` в
 * ссылках, произвольные атрибуты и `svg`. Это сознательный «минимум»:
 * заголовки, абзацы, списки, таблицы, цитаты, код, жирный/курсив и ссылки.
 *
 * Реализация построчная (block-level), без стека парсеров: markdown наших
 * статей генерируем мы сами, и его структура известна.
 */

import { slugify } from '../storage';

/** Символы, которые нельзя отдавать в HTML дословно. */
const ESCAPE_MAP: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char: string) => ESCAPE_MAP[char] ?? char);
}

/**
 * Разрешённые схемы ссылок. `javascript:` и `data:` отрезаются здесь:
 * они могли попасть в текст статьи вместе с цитатой из интернета.
 */
const ALLOWED_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/** Вернуть безопасный `href` или `undefined`, если ссылку надо оставить текстом. */
export function safeHref(raw: string): string | undefined {
  const value = raw.trim().replace(/^<|>$/g, '');
  if (value === '') {
    return undefined;
  }
  // Якорь страницы и путь этого же сайта.
  if (value.startsWith('#')) {
    return value;
  }
  let url: URL;
  try {
    url = new URL(value, 'https://seobot.invalid');
  } catch {
    return undefined;
  }
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    return undefined;
  }
  if (url.hostname === 'seobot.invalid') {
    return value;
  }
  return url.toString();
}

const FENCE_RE = /^\s*(```|~~~)/;
const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const HR_RE = /^\s{0,3}(-{3,}|\*{3,}|_{3,})\s*$/;
const BLOCKQUOTE_RE = /^\s{0,3}>\s?(.*)$/;
const LIST_RE = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TABLE_ROW_RE = /\|/;
const SEPARATOR_ROW_RE = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;

/** Ссылки на чужие домены помечаем `rel`: клиенту это важно для SEO-весa. */
function relAttribute(href: string): string {
  return /^https?:\/\//i.test(href) ? ' rel="nofollow noopener"' : '';
}

/**
 * Строчные элементы. Порядок: код → картинки → ссылки → автолинки (уносятся
 * в токены-заглушки до экранирования), затем экранирование всего остального,
 * затем выделения, и в конце — подстановка токенов.
 */
function renderInline(source: string): string {
  const tokens: string[] = [];
  // Метка токена из приватной области Unicode: таких символов нет ни в одном
  // тексте статьи, а регулярка поиска токенов не цепляет управляющие коды.
  const stash = (html: string): string => {
    tokens.push(html);
    return `\ue000${tokens.length - 1}\ue001`;
  };

  let text = source;
  text = text.replace(/`([^`\n]+)`/g, (_whole: string, code: string) =>
    stash(`<code>${escapeHtml(code)}</code>`),
  );
  text = text.replace(
    /!\[([^\]]*)\]\(\s*([^()\s]+)(?:\s+"[^"]*")?\s*\)/g,
    (whole: string, alt: string, src: string) => {
      const href = safeHref(src);
      if (href === undefined) {
        return whole;
      }
      return stash(`<img src="${escapeHtml(href)}" alt="${escapeHtml(alt)}" loading="lazy">`);
    },
  );
  text = text.replace(
    /\[([^\]]*)\]\(\s*([^()\s]+)(?:\s+"[^"]*")?\s*\)/g,
    (whole: string, label: string, href: string) => {
      const safe = safeHref(href);
      if (safe === undefined) {
        return whole;
      }
      const anchor = label.trim() === '' ? safe : label;
      return stash(`<a href="${escapeHtml(safe)}"${relAttribute(safe)}>${escapeHtml(anchor)}</a>`);
    },
  );
  text = text.replace(/<(https?:\/\/[^\s>]+)>/g, (whole: string, href: string) => {
    const safe = safeHref(href);
    if (safe === undefined) {
      return whole;
    }
    return stash(`<a href="${escapeHtml(safe)}"${relAttribute(safe)}>${escapeHtml(safe)}</a>`);
  });

  let html = escapeHtml(text);
  html = html.replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '<strong>$2</strong>');
  html = html.replace(
    /(^|[^*\p{L}\p{N}_])(\*|_)(?=\S)([^*_]*?\S)\2(?!\*)/gu,
    (_whole: string, before: string, _mark: string, body: string) => `${before}<em>${body}</em>`,
  );
  html = html.replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');

  return html.replace(/\ue000(\d+)\ue001/g, (_whole: string, index: string) => {
    return tokens[Number.parseInt(index, 10)] ?? '';
  });
}

function slugId(heading: string, taken: Set<string>): string {
  const base = slugify(heading, 60);
  const fallback = `section-${String(taken.size + 1)}`;
  let id = base === '' ? fallback : base;
  let counter = 2;
  while (taken.has(id)) {
    id = `${base}-${String(counter)}`;
    counter += 1;
  }
  taken.add(id);
  return id;
}

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function renderTable(block: readonly string[]): string {
  const header = splitRow(block[0] ?? '');
  const rows = block.slice(2).map(splitRow);
  const headCells = header.map((cell) => `<th>${renderInline(cell)}</th>`).join('');
  const bodyRows = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${renderInline(cell)}</td>`).join('')}</tr>`)
    .join('');
  return `<table><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
}

/**
 * Список из подряд идущих строк. Вложенность определяется отступом:
 * два и более пробелов — вложенный список внутри предыдущего пункта.
 */
function renderList(lines: readonly string[]): string {
  interface Node {
    marker: string;
    text: string;
    children: string[];
  }

  const indentOf = (line: string): number => LIST_RE.exec(line)?.[1]?.length ?? 0;
  const parse = (input: readonly string[], baseIndent: number): Node[] => {
    const nodes: Node[] = [];
    for (let index = 0; index < input.length; index += 1) {
      const line = input[index] ?? '';
      const match = LIST_RE.exec(line);
      if (match === null) {
        continue;
      }
      const indent = match[1]?.length ?? 0;
      if (indent > baseIndent) {
        const nested: string[] = [];
        let cursor = index;
        while (cursor < input.length && indentOf(input[cursor] ?? '') > baseIndent) {
          nested.push(input[cursor] ?? '');
          cursor += 1;
        }
        const parent = nodes[nodes.length - 1];
        if (parent === undefined) {
          nodes.push({ marker: match[2] ?? '-', text: '', children: nested });
        } else {
          parent.children.push(...nested);
        }
        index = cursor - 1;
        continue;
      }
      nodes.push({ marker: match[2] ?? '-', text: match[3] ?? '', children: [] });
    }
    return nodes;
  };

  const renderNodes = (nodes: readonly Node[]): string => {
    if (nodes.length === 0) {
      return '';
    }
    const ordered = /^\d/.test(nodes[0]?.marker ?? '');
    const items = nodes
      .map((node) => {
        const inner = renderInline(node.text);
        const nested = node.children.length > 0 ? renderList(node.children) : '';
        return `<li>${inner}${nested}</li>`;
      })
      .join('');
    return ordered ? `<ol>${items}</ol>` : `<ul>${items}</ul>`;
  };

  return renderNodes(parse(lines, indentOf(lines[0] ?? '')));
}

/**
 * Отрендерить markdown в безопасный HTML.
 *
 * `headingOffset` сдвигает уровень заголовков: статья отдаётся без H1,
 * и вызывающий код может поднять `##` до `h2` как есть (по умолчанию 0).
 */
export function markdownToHtml(markdown: string, headingOffset = 0): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  const takenIds = new Set<string>();

  let paragraph: string[] = [];
  let quote: string[] = [];
  let list: string[] = [];
  let fence: string[] | undefined;

  const flushParagraph = (): void => {
    if (paragraph.length === 0) {
      return;
    }
    out.push(`<p>${renderInline(paragraph.join(' ').trim())}</p>`);
    paragraph = [];
  };
  const flushList = (): void => {
    if (list.length === 0) {
      return;
    }
    out.push(renderList(list));
    list = [];
  };
  const flushQuote = (): void => {
    if (quote.length === 0) {
      return;
    }
    const inner = quote.map((line) => `<p>${renderInline(line.trim())}</p>`).join('');
    out.push(`<blockquote>${inner}</blockquote>`);
    quote = [];
  };
  const flushAll = (): void => {
    flushParagraph();
    flushList();
    flushQuote();
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';

    if (FENCE_RE.test(line)) {
      if (fence === undefined) {
        flushAll();
        fence = [];
        continue;
      }
      out.push(`<pre><code>${escapeHtml(fence.join('\n'))}</code></pre>`);
      fence = undefined;
      continue;
    }
    if (fence !== undefined) {
      fence.push(line);
      continue;
    }

    if (line.trim() === '') {
      flushAll();
      continue;
    }

    const heading = HEADING_RE.exec(line);
    if (heading !== null) {
      flushAll();
      const level = Math.min(6, Math.max(1, (heading[1] ?? '#').length + headingOffset));
      const id = slugId(heading[2] ?? '', takenIds);
      out.push(`<h${String(level)} id="${id}">${renderInline(heading[2] ?? '')}</h${String(level)}>`);
      continue;
    }

    if (HR_RE.test(line)) {
      flushAll();
      out.push('<hr>');
      continue;
    }

    const quoteMatch = BLOCKQUOTE_RE.exec(line);
    if (quoteMatch !== null) {
      flushParagraph();
      flushList();
      quote.push(quoteMatch[1] ?? '');
      continue;
    }
    if (quote.length > 0) {
      // Строка без `>` продолжает цитату (перенос фразы), пустая строка закрыла бы блок.
      quote.push(line.trim());
      continue;
    }

    if (LIST_RE.test(line)) {
      flushParagraph();
      flushQuote();
      list.push(line);
      continue;
    }
    if (list.length > 0 && /^\s{2,}\S/.test(line)) {
      list.push(`- ${line.trim()}`);
      continue;
    }

    if (
      TABLE_ROW_RE.test(line) &&
      SEPARATOR_ROW_RE.test(lines[index + 1] ?? '') &&
      (lines[index + 1] ?? '').includes('|')
    ) {
      flushAll();
      const block = [line];
      let cursor = index + 1;
      while (cursor < lines.length && TABLE_ROW_RE.test(lines[cursor] ?? '') && !(lines[cursor] ?? '').trim().match(FENCE_RE)) {
        block.push(lines[cursor] ?? '');
        cursor += 1;
      }
      out.push(renderTable(block));
      index = cursor - 1;
      continue;
    }

    flushList();
    flushQuote();
    paragraph.push(line.trim());
  }

  if (fence !== undefined) {
    out.push(`<pre><code>${escapeHtml(fence.join('\n'))}</code></pre>`);
  }
  flushAll();

  return out.join('\n');
}
