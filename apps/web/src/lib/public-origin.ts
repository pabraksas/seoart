/**
 * Публичный origin для ссылок в письмах.
 *
 * Если пользователь заходит через прокси/туннель (ngrok), «хост запроса» —
 * это публичный адрес: ссылка из письма должна открываться без ручной замены
 * хоста. Протокол берём из x-forwarded-proto, дефолт http — ровно как у
 * ngrok за дефолтным туннелем.
 *
 * Хост валидируем строго: только hostname (латиница, цифры, точки, дефисы)
 * и опциональный порт. Запрещаем пути, запятые (несколько хостов в одном
 * заголовке), пробелы, юзернеймы в authority — иначе можно подставить
 * чужой адрес в письмо.
 */

/** Валидный hostname: латиница/цифры/точки/дефисы, без путей и запятых. */
const HOSTNAME_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i;

/** Портируем: цифры 1–9, не начинается с нуля. */
const PORT_RE = /^[1-9]\d{0,3}$/;

/**
 * Возвращает origin запроса, пригодный для ссылок в письмах, или undefined —
 * пусть links.ts упадёт на PUBLIC_URL/APP_URL. Чистая функция: request не
 * мутируем, header'ы читаем по одному.
 */
export function publicOrigin(request: {
  headers: { get(name: string): string | null };
}): string | undefined {
  const rawHost = firstHeader(request.headers.get('x-forwarded-host')) ??
    firstHeader(request.headers.get('host'));
  if (rawHost === undefined) {
    return undefined;
  }

  const authority = rawHost.trim();
  // Юзернейм в authority («user@host») и пути — отклоняем.
  if (authority.includes('@') || authority.includes('/')) {
    return undefined;
  }

  // Порт отделён двоеточием, если есть.
  const hostPortSplit = authority.match(/^(.*):(\d+)$/);
  const hostname = hostPortSplit !== null ? (hostPortSplit[1] ?? '') : authority;
  const port = hostPortSplit !== null ? (hostPortSplit[2] ?? undefined) : undefined;

  if (hostname === '' || HOSTNAME_RE.test(hostname) === false) {
    return undefined;
  }
  if (port !== undefined && PORT_RE.test(port) === false) {
    return undefined;
  }

  const proto = (firstHeader(request.headers.get('x-forwarded-proto')) ?? 'http')
    .trim()
    .toLowerCase();
  if (proto !== 'http' && proto !== 'https') {
    return undefined;
  }

  return `${proto}://${hostname.toLowerCase()}${port !== undefined ? `:${port}` : ''}`;
}

/**
 * Заголовок может содержать несколько значений через запятую
 * (x-forwarded-host: a.com, b.com). Берём первое — он ближе к клиенту.
 */
function firstHeader(value: string | null): string | undefined {
  if (value === null || value === '') {
    return undefined;
  }
  const first = value.split(',')[0];
  if (first === undefined) {
    return undefined;
  }
  const trimmed = first.trim();
  return trimmed === '' ? undefined : trimmed;
}
