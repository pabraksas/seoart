import { describe, expect, it } from 'vitest';

import { publicOrigin } from './public-origin';

/**
 * Фейк заголовков: publicOrigin принимает только `headers.get`.
 * Это не NextRequest — но интерфейс один и тот же.
 */
function makeRequest(headers: Record<string, string>): {
  headers: { get(name: string): string | null };
} {
  return { headers: { get: (name: string) => headers[name.toLowerCase()] ?? null } };
}

describe('publicOrigin', () => {
  it('берёт x-forwarded-host и x-forwarded-proto, если заданы', () => {
    const origin = publicOrigin(
      makeRequest({
        'x-forwarded-host': 'e9c2-aaaa.ngrok-free.app',
        'x-forwarded-proto': 'https',
      }),
    );

    expect(origin).toBe('https://e9c2-aaaa.ngrok-free.app');
  });

  it('без x-forwarded-host берёт host', () => {
    const origin = publicOrigin(
      makeRequest({
        host: 'app.local:8080',
        'x-forwarded-proto': 'https',
      }),
    );

    expect(origin).toBe('https://app.local:8080');
  });

  it('дефолтный протокол — http (ngrok default tunnel)', () => {
    const origin = publicOrigin(makeRequest({ host: 'app.local:3000' }));

    expect(origin).toBe('http://app.local:3000');
  });

  it('x-forwarded-host приоритетнее host', () => {
    const origin = publicOrigin(
      makeRequest({
        host: 'localhost:3000',
        'x-forwarded-host': 'e9c2-aaaa.ngrok-free.app',
      }),
    );

    expect(origin).toBe('http://e9c2-aaaa.ngrok-free.app');
  });

  it('берёт первый хост из списка через запятую', () => {
    const origin = publicOrigin(
      makeRequest({ 'x-forwarded-host': 'a.com, b.com' }),
    );

    expect(origin).toBe('http://a.com');
  });

  it('заглавные буквы hostname приводит к нижнему регистру', () => {
    const origin = publicOrigin(makeRequest({ 'x-forwarded-host': 'App.Example.COM' }));

    expect(origin).toBe('http://app.example.com');
  });

  it('протокол в x-forwarded-proto нормализует к нижнему регистру', () => {
    const origin = publicOrigin(
      makeRequest({ host: 'app.com', 'x-forwarded-proto': 'HTTPS' }),
    );

    expect(origin).toBe('https://app.com');
  });

  it('отклоняет хост с путём', () => {
    expect(
      publicOrigin(makeRequest({ host: 'app.com/verify?token=abc' })),
    ).toBeUndefined();
  });

  it('отклоняет юзернейм в authority', () => {
    expect(publicOrigin(makeRequest({ host: 'user@app.com' }))).toBeUndefined();
  });

  it('отклоняет хост со спецсимволами', () => {
    expect(publicOrigin(makeRequest({ host: 'app com.com' }))).toBeUndefined();
    expect(publicOrigin(makeRequest({ host: '_app.com' }))).toBeUndefined();
  });

  it('отклоняет порт 0', () => {
    expect(publicOrigin(makeRequest({ host: 'app.com:0' }))).toBeUndefined();
  });

  it('отклоняет порт 100000 (слишком большой)', () => {
    expect(publicOrigin(makeRequest({ host: 'app.com:100000' }))).toBeUndefined();
  });

  it('отклоняет порт с пробелом', () => {
    expect(publicOrigin(makeRequest({ host: 'app.com: 3000' }))).toBeUndefined();
  });

  it('отклоняет несуществующий протокол', () => {
    expect(
      publicOrigin(makeRequest({ host: 'app.com', 'x-forwarded-proto': 'ftp' })),
    ).toBeUndefined();
  });

  it('без хостов — undefined, пусть links.ts выберет PUBLIC_URL/APP_URL', () => {
    expect(publicOrigin(makeRequest({}))).toBeUndefined();
  });
});
