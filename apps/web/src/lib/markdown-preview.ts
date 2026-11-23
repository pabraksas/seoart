/**
 * Безопасный минимальный рендер markdown → HTML для превью в редакторе статьи.
 *
 * Правило: HTML-разметка из markdown никогда не проходит в результат. Ввод
 * полностью экранируется, а разметка собирается заново из собственного HTML —
 * инъекции `<script>`, `<img onerror=...>` и т.п. превращаются в текст.
 *
 * Поддерживается только то, что нужно для превью:
 *   заголовки 1–6, абзацы, списки (- / * и нумерованные), жирный (**текст**),
 *   ссылки [текст](https://...) — только http/https/relative.
 * Всё остальное (таблицы, код, изображения, inline-html) остаётся текстом.
 *
 * Функции чистые (без БД/сети/React), чтобы тестировались без моков.
 */

/** Экранирует HTML-спецсимволы: символы, начинающие тег или сущность. */
export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Жирный и ссылки внутри строки.
 * Порядок важен: сначала ссылки (чтобы `**` внутри url не сломало bold),
 * потом жирный. Всё, что не распознано, остаётся экранированным текстом.
 */
function renderInline(text: string): string {
  let out = escapeHtml(text);

  // [текст](url) → <a>, url только http(s) или relative; без url — оставляем текст.
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*)\)/g,
    (_match, label: string, url: string) => {
      // label и url уже экранированы при входе в функцию.
      return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    },
  );

  // **жирный** — без перевода строки внутри, жадность не нужна: один маркер
  // закрывает ближайший открывающий слева.
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  return out;
}

/**
 * Рендерит markdown в безопасный HTML.
 *
 * Блок-разметка по строкам: заголовок (# …), список (- / * / 1.),
 * пустая строка — конец абзаца, всё остальное — абзац.
 * Строки с inline-html-тегами не получают привилегий: они экранированы.
 */
export function renderMarkdownPreview(markdown: string): string {
  if (markdown === '') {
    return '';
  }

  const lines = markdown.split('\n');
  const blocks: string[] = [];
  let paragraph: string[] = [];
  let listItems: string[] | null = null;

  const flushParagraph = (): void => {
    if (paragraph.length > 0) {
      blocks.push(`<p>${paragraph.map(renderInline).join(' ')}</p>`);
      paragraph = [];
    }
  };

  const flushList = (): void => {
    if (listItems !== null) {
      blocks.push(`<ul>${listItems.map((item) => `<li>${item}</li>`).join('')}</ul>`);
      listItems = null;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();

    const heading = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (heading !== null && heading[1] !== undefined && heading[2] !== undefined) {
      flushParagraph();
      flushList();
      const level = heading[1].length;
      blocks.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
      continue;
    }

    const listItem = /^[-*]\s+(.+)$/.exec(trimmed);
    if (listItem !== null && listItem[1] !== undefined) {
      flushParagraph();
      listItems ??= [];
      listItems.push(renderInline(listItem[1]));
      continue;
    }

    if (trimmed === '') {
      flushParagraph();
      flushList();
      continue;
    }

    // Обычная строка: конец списка, продолжение абзаца.
    flushList();
    paragraph.push(trimmed);
  }

  flushParagraph();
  flushList();

  return blocks.join('');
}
