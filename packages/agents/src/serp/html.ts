/**
 * Разбор HTML-фрагментов без сторонних библиотек.
 *
 * Полноценный парсер (jsdom, cheerio) в зависимости не берём: он весит
 * мегабайты, а из выдачи нужны только текст и пара атрибутов. Регулярки здесь
 * — осознанный компромисс: разметку DuckDuckGo мы читаем фикстурами в тестах,
 * и при её смене тест упадёт первым.
 */

/** Именованные HTML-сущности, которые реально встречаются в выдаче. */
const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  laquo: '«',
  raquo: '»',
  middot: '·',
};

const ENTITY_RE = /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi;

/**
 * Раскодировать HTML-сущности: `&amp;`, `&#39;`, `&#x2F;`.
 * Неизвестную сущность оставляем как есть — угадывать не за что.
 */
export function decodeEntities(text: string): string {
  return text.replace(ENTITY_RE, (whole: string, body: string) => {
    if (body.startsWith('#')) {
      const isHex = body[1] === 'x' || body[1] === 'X';
      const codePoint = Number.parseInt(isHex ? body.slice(2) : body.slice(1), isHex ? 16 : 10);
      if (!Number.isFinite(codePoint) || codePoint < 1 || codePoint > 0x10_ff_ff) {
        return whole;
      }
      try {
        return String.fromCodePoint(codePoint);
      } catch {
        return whole;
      }
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

/** Убрать теги, подставляя пробел вместо них: иначе `a<b>b</b>` склеится в `ab`. */
export function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, ' ');
}

/** Текст для хранения: без тегов, с раскрытыми сущностями, одна строка. */
export function cleanText(html: string): string {
  return decodeEntities(stripTags(html)).replace(/\s+/g, ' ').trim();
}

/**
 * Значение атрибута из строки атрибутов тега. Кавычки обязательны: выдача
 * их всегда ставит, а разбор бескавычечного синтаксиса только плодит ложные
 * срабатывания.
 */
export function attributeValue(attrs: string, name: string): string | undefined {
  // Имя атрибута обязано начинаться с начала строки или после пробела:
  // иначе `href` найдётся внутри `data-href`.
  const pattern = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = pattern.exec(attrs);
  return match?.[1] ?? match?.[2];
}
