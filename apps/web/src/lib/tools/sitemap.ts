/**
 * Sitemap URL Extractor: достаёт `<loc>` из sitemap.xml.
 *
 * Не парсим XML-документ целиком — берём теги `<loc>` регуляркой: у сапмапов
 * структура плоская, вложенности нет, и такой подход честнее полного парсера
 * без внешних библиотек.
 */

const LOC_TAG = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;

/** Все URL из `<loc>` в sitemap.xml (в порядке появления). */
export function extractSitemapUrls(xml: string): string[] {
  const urls: string[] = [];
  const matches = xml.matchAll(LOC_TAG);
  for (const match of matches) {
    const url = (match[1] ?? '').trim();
    if (url !== '') {
      urls.push(url);
    }
  }
  return urls;
}

/** Сколько URL в сапмапе — для карточки «найдено N». */
export function countSitemapUrls(xml: string): number {
  return extractSitemapUrls(xml).length;
}
