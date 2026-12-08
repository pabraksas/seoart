/**
 * SERP (search engine results page, поисковая выдача): контракты источников.
 *
 * В MVP источники бесплатные и потому капризные: DuckDuckGo отдаёт разметку в
 * двух вариантах, Suggest — JSON без CORS, sitemap бывает индексом. Поэтому
 * интерфейс тонкий (одна выдача), а вся капризность спрятана в реализациях.
 *
 * Провайдер не пишет в базу и не знает про Project: им пользуется шаг
 * `research`, который и решает, что сохранять.
 */

/** Одна строка выдачи: ссылка, заголовок и сниппет (кусок текста из выдачи). */
export interface SerpResult {
  readonly url: string;
  readonly title: string;
  readonly snippet: string;
}

/** Отмена одного запроса выдачи: снятая задача очереди не должна его докачивать. */
export interface SerpCallOptions {
  readonly signal?: AbortSignal;
}

/** Источник поисковой выдачи. Реализации: Bing, DuckDuckGo, позже — платные API. */
export interface SerpProvider {
  readonly name: string;
  /** Выдача по запросу, не больше `limit` строк. */
  search(query: string, limit: number, callOptions?: SerpCallOptions): Promise<SerpResult[]>;
}

/**
 * Подсказки ввода (Google Suggest): это не выдача со ссылками, а формулировки
 * вопросов людей, поэтому тип отдельный — выдачу он не подменяет.
 */
export interface SuggestProvider {
  readonly name: string;
  suggestions(query: string, limit: number): Promise<string[]>;
}

/**
 * Seam (точка подмены) для HTTP: нужен только статус и текст ответа.
 * Узкий тип позволяет подставить заглушку в тестах и не зависеть от полного
 * `RequestInit`/`Response` из типов Node.
 */
export type SerpFetch = (url: string, init: SerpFetchInit) => Promise<SerpFetchResponse>;

export interface SerpFetchInit {
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly signal?: AbortSignal;
}

export interface SerpFetchResponse {
  readonly ok: boolean;
  readonly status: number;
  text(): Promise<string>;
}

/**
 * Идентичность запроса: бесплатные источники режут трафик анонимному
 * «curl/8» и отвечают заглушкой, поэтому представляемся ботом проекта.
 */
export const SERP_USER_AGENT =
  'Mozilla/5.0 (compatible; SEOArtBot/0.1; +https://seoart.local/bot)';

/** Бесплатные источники тормозят; дольше этого ждать смысла нет — шаг повторится. */
export const DEFAULT_SERP_TIMEOUT_MS = 10_000;
