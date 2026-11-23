/**
 * Robots.txt: генератор (из формы) и валидатор (существующего файла).
 *
 * Валидатор — не полноценный парсер спецификации RFC 9309, а честный набор
 * проверок: синтаксис директив, неизвестные User-agent, пустой файл,
 * запрет всего сайта (`Disallow: /` без исключений) — самые частые реальные боли.
 */

export interface RobotsField {
  readonly userAgent: string;
  readonly disallow: string;
}

export interface GenerateRobotsInput {
  readonly userAgents: string[];
  /** Путь, который блокируем. Пустая строка — разрешаем всё. */
  readonly disallowPath: string;
  readonly sitemap: string;
}

const KNOWN_DIRECTIVES: ReadonlySet<string> = new Set(['user-agent', 'disallow', 'allow', 'sitemap', 'crawl-delay']);

/** http(s) URL? Без базы в конструкторе относительный/битый падает. */
function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Сгенерировать robots.txt из полей формы. */
export function generateRobots(input: GenerateRobotsInput): string {
  const agents = input.userAgents
    .map((agent) => agent.trim())
    .filter((agent) => agent !== '');
  const userAgents = agents.length === 0 ? ['*'] : agents;

  const lines: string[] = [];
  for (const agent of userAgents) {
    lines.push(`User-agent: ${agent}`);
    lines.push(input.disallowPath.trim() === '' ? 'Disallow:' : `Disallow: ${input.disallowPath.trim()}`);
    lines.push('');
  }
  const sitemap = input.sitemap.trim();
  if (sitemap !== '') {
    lines.push(`Sitemap: ${sitemap}`);
  }
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

export type RobotsIssue = {
  readonly line: number;
  readonly code: 'unknown_directive' | 'missing_value' | 'bad_sitemap' | 'empty' | 'blocks_everything';
};

/** Проверить robots.txt: синтаксис директив, пустой файл, запрет всего. */
export function validateRobots(raw: string): RobotsIssue[] {
  const lines = raw.split('\n').map((line) => line.trim());
  const issues: RobotsIssue[] = [];

  const hasContent = lines.some((line) => line !== '');
  if (!hasContent) {
    issues.push({ line: 0, code: 'empty' });
  }

  let blocksEverything = false;
  let sawAnyAgent = false;

  lines.forEach((line, index) => {
    const number = index + 1;
    if (line === '' || line.startsWith('#')) {
      return;
    }

    // «user-agent: *» и «user-agent:*» — разделитель опционален.
    const separator = line.indexOf(':');
    if (separator === -1) {
      issues.push({ line: number, code: 'unknown_directive' });
      return;
    }
    const directive = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (!KNOWN_DIRECTIVES.has(directive)) {
      issues.push({ line: number, code: 'unknown_directive' });
      return;
    }
    if ((directive === 'disallow' || directive === 'allow') && value === '') {
      // Пустое значение у disallow/allow — легально (разрешить всё / запретить ничего).
      return;
    }
    if (value === '') {
      issues.push({ line: number, code: 'missing_value' });
      return;
    }
    if (directive === 'sitemap') {
      if (!isHttpUrl(value)) {
        issues.push({ line: number, code: 'bad_sitemap' });
      }
    }
    if (directive === 'disallow' && value === '/') {
      blocksEverything = true;
    }
    if (directive === 'user-agent') {
      sawAnyAgent = true;
    }
  });

  if (blocksEverything && sawAnyAgent) {
    issues.push({ line: 0, code: 'blocks_everything' });
  }

  return issues;
}
