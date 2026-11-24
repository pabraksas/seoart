/**
 * Чистая логика YouTube Studio: разбор URL видео, метаданные через oEmbed,
 * субтитры через публичный endpoint timedtext — только https и только youtube.com.
 *
 * Без БД: роут `/api/youtube/prepare` сам проверяет принадлежность проекта
 * и вставляет headline. Тесты мокают `fetch` — в модуле нет глобальных
 * побочных эффектов.
 *
 * Субтитры — «best effort»: если endpoint не ответил, не понял XML или вернул
 * пустую разметку, `hasTranscript=false`. Текст субтитров здесь НЕ хранится:
 * headline получает только флаг и авторство.
 */

/** Таймаут внешних запросов: 8 секунд на oEmbed и на timedtext. */
export const YOUTUBE_TIMEOUT_MS = 8_000;

/** Лимит ответа: 1 МБ — больше не читаем и не храним. */
export const YOUTUBE_MAX_RESPONSE_BYTES = 1_048_576;

/** Идентификатор видео: 11 символов, алфавит YouTube. */
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** Результат разбора URL: `ok:false` — это не ссылка на видео YouTube. */
export type YoutubeUrlVerdict =
  | { readonly ok: true; readonly videoId: string }
  | { readonly ok: false };

/**
 * YouTube URL → videoId.
 *
 * Принимаем `youtube.com/watch?v=`, `youtu.be/`, `youtube.com/shorts/`,
 * `youtube.com/embed/` — с произвольным хостом `www.`/`m.` и произвольными
 * параметрами. `http:` не принимаем: только https. Пустая строка и мусор —
 * отказ: `400` в роуте.
 */
export function parseYoutubeUrl(raw: string | null | undefined): YoutubeUrlVerdict {
  const value = (raw ?? '').trim();
  if (value === '') {
    return { ok: false };
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false };
  }

  if (url.protocol !== 'https:') {
    return { ok: false };
  }

  const host = url.hostname.toLowerCase();
  if (host === 'youtu.be') {
    const id = url.pathname.slice(1).split('/')[0] ?? '';
    return VIDEO_ID_RE.test(id) ? { ok: true, videoId: id } : { ok: false };
  }

  const ytHost = host === 'youtube.com' || host.endsWith('.youtube.com');
  if (!ytHost) {
    return { ok: false };
  }

  if (host === 'm.youtube.com' || host === 'www.youtube.com' || host === 'youtube.com') {
    // watch?v= — основной вариант.
    const v = url.searchParams.get('v');
    if (v !== null && VIDEO_ID_RE.test(v)) {
      return { ok: true, videoId: v };
    }
  }

  // shorts/ и embed/ — id первым сегментом пути.
  const firstSegment = url.pathname.split('/').filter((s) => s !== '')[0] ?? '';
  if ((firstSegment === 'shorts' || firstSegment === 'embed') === false) {
    return { ok: false };
  }
  const id = url.pathname.split('/').filter((s) => s !== '')[1] ?? '';
  return VIDEO_ID_RE.test(id) ? { ok: true, videoId: id } : { ok: false };
}

/** Метаданные видео из oEmbed + попытка подтянуть субтитры. */
export interface VideoInfo {
  readonly title: string;
  readonly author: string | null;
  readonly hasTranscript: boolean;
}

/** Внешний сервис отказался (таймаут, 4xx/5xx, битый JSON/XML). */
export class YoutubeFetchError extends Error {}

/**
 * Считать текст ответа с ограничением размера.
 *
 * Лимит — защита от «ошибочного» оEmbed, который мог бы вернуть мегабайты.
 * Ответ больше лимита — `YoutubeFetchError`: роут отвечает 502.
 */
async function readLimitedText(res: Response, limitBytes: number): Promise<string> {
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > limitBytes) {
    throw new YoutubeFetchError('response_too_large');
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.byteLength > limitBytes) {
    throw new YoutubeFetchError('response_too_large');
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(buf);
}

/** `fetch` с таймаутом и проверкой https: наружу уходим только на youtube.com. */
async function youtubeFetch(input: string, timeoutMs: number): Promise<Response> {
  const url = new URL(input);
  if (url.protocol !== 'https:' || !isYoutubeHost(url.hostname)) {
    throw new YoutubeFetchError('blocked_host');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
      redirect: 'follow',
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new YoutubeFetchError('timeout');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function isYoutubeHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com') {
    return true;
  }
  return host.endsWith('.youtube.com') === true;
}

/**
 * oEmbed: `{ title, author_name }` — заголовок и канал.
 *
 * `title` обязан быть непустым: без него headline не создадим. `author_name`
 * может отсутствовать — `null`.
 */
export async function fetchVideoMetadata(videoId: string, timeoutMs = YOUTUBE_TIMEOUT_MS): Promise<{ title: string; author: string | null }> {
  const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
  const res = await youtubeFetch(url, timeoutMs);
  if (res.status !== 200) {
    throw new YoutubeFetchError(`oembed_${res.status}`);
  }
  const body = await readLimitedText(res, YOUTUBE_MAX_RESPONSE_BYTES);
  const parsed = JSON.parse(body) as Record<string, unknown>;
  const title = typeof parsed.title === 'string' ? parsed.title.trim() : '';
  if (title === '') {
    throw new YoutubeFetchError('oembed_no_title');
  }
  const author = typeof parsed.author_name === 'string' ? parsed.author_name.trim() : '';
  return { title, author: author === '' ? null : author };
}

/**
 * Subtitles (timedtext): пробуем ru, потом en; XML разбираем регулярками.
 *
 * Формат `<transcript>` / `<text start="...">...</text>`; если XML не узнаём
 * или `<text>` нет вообще — субтитров нет, `false`. Это не ошибка: YouTube
 * честно может не отдавать треки для видео.
 */
export async function fetchTranscriptPresence(videoId: string, timeoutMs = YOUTUBE_TIMEOUT_MS): Promise<boolean> {
  for (const lang of ['ru', 'en'] as const) {
    const url = `https://www.youtube.com/api/timedtext?v=${encodeURIComponent(videoId)}&lang=${lang}`;
    let res: Response;
    try {
      res = await youtubeFetch(url, timeoutMs);
    } catch {
      continue;
    }
    if (res.status !== 200) {
      continue;
    }
    const body = await readLimitedText(res, YOUTUBE_MAX_RESPONSE_BYTES);
    if (transcriptHasText(body)) {
      return true;
    }
  }
  return false;
}

/** XML с хотя бы одним непустым `<text>`? Регулярки, без парсера. */
function transcriptHasText(xml: string): boolean {
  const matches = xml.match(/<text\b[^>]*>([\s\S]*?)<\/text>/gu) ?? [];
  for (const raw of matches) {
    const inner = raw.replace(/^<text\b[^>]*>/, '').replace(/<\/text>$/, '');
    const stripped = inner.replace(/&nbsp;/gu, ' ').replace(/&amp;/gu, '&').replace(/\s+/gu, ' ').trim();
    if (stripped !== '') {
      return true;
    }
  }
  return false;
}

/**
 * Собрать `VideoInfo` целиком.
 *
 * Ошибки: таймаут, `4xx/5xx` на oEmbed, битый JSON — `YoutubeFetchError`
 * (роут → 502). Отсутствие субтитров — НЕ ошибка: `hasTranscript=false`.
 */
export async function fetchVideoInfo(videoId: string, timeoutMs = YOUTUBE_TIMEOUT_MS): Promise<VideoInfo> {
  const meta = await fetchVideoMetadata(videoId, timeoutMs);
  // Начальное значение не нужно: обе ветки (успех и catch) присваивают сами.
  let hasTranscript: boolean;
  try {
    hasTranscript = await fetchTranscriptPresence(videoId, timeoutMs);
  } catch {
    hasTranscript = false;
  }
  return { title: meta.title, author: meta.author, hasTranscript };
}

/**
 * Угол подачи (бриф) для headline из YouTube.
 *
 * `angle` — человек-читатель в /app/headlines: откуда видео, есть ли субтитры,
 * кто автор. Максимум 1000 символов (ограничение `ANGLE_MAX_LENGTH` в
 * `headlines.ts`): обрезаем по пробелу, не посреди слова.
 */
export function buildAngle(args: {
  videoUrl: string;
  hasTranscript: boolean;
  author: string | null;
}): string {
  const parts = [
    `YouTube: ${args.videoUrl.trim()}`,
    `Subtitles: ${args.hasTranscript ? 'yes' : 'no'}`,
  ];
  if (args.author !== null && args.author.trim() !== '') {
    parts.push(`Author: ${args.author.trim()}`);
  }
  let angle = parts.join('. ');
  if (angle.length > 1000) {
    angle = angle.slice(0, 1000);
    const cut = angle.lastIndexOf(' ');
    if (cut > 0) {
      angle = angle.slice(0, cut);
    }
  }
  return angle;
}
