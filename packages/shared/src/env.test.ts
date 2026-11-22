import { describe, expect, it } from 'vitest';

import { parseEnv, type EnvSource } from './env';

/** Корректный набор: всё обязательное задано, defaults не проверяем в нем. */
const validEnv = (): EnvSource => ({
  DATABASE_URL: 'postgres://seobot:seobot_dev_password@postgres:5432/seobot',
  REDIS_URL: 'redis://redis:6379',
  SMTP_HOST: 'mailpit',
  MAIL_FROM: 'no-reply@example.com',
  APP_URL: 'http://localhost:3000',
  SESSION_SECRET: 'x'.repeat(32),
});

/** Собрать текст ошибки parseEnv: он и есть интерфейс для человека. */
function envError(source: EnvSource): string {
  try {
    parseEnv(source);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('parseEnv должен был бросить ошибку');
}

describe('parseEnv', () => {
  it('принимает корректное окружение и подставляет defaults', () => {
    const env = parseEnv(validEnv());

    expect(env.NODE_ENV).toBe('development');
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.SMTP_PORT).toBe(1025);
    expect(env.WEB_PORT).toBe(3000);
    expect(env.SMTP_USER).toBeUndefined();
    expect(env.DATABASE_URL).toContain('postgres://');
  });

  it('порт приводит к числу, пустую строку считает «не задано»', () => {
    const env = parseEnv({
      ...validEnv(),
      WEB_PORT: '8080',
      SMTP_USER: '',
      SMTP_PASSWORD: 'secret',
    });

    expect(env.WEB_PORT).toBe(8080);
    expect(env.SMTP_USER).toBeUndefined();
    expect(env.SMTP_PASSWORD).toBe('secret');
  });

  it('не принимает порт вне диапазона', () => {
    expect(envError({ ...validEnv(), WEB_PORT: '0' })).toContain(
      'WEB_PORT: порт должен быть больше 0',
    );
    expect(envError({ ...validEnv(), SMTP_PORT: '70000' })).toContain(
      'SMTP_PORT: порт должен быть меньше 65536',
    );
    expect(envError({ ...validEnv(), SMTP_PORT: 'smtp' })).toContain(
      'SMTP_PORT: ожидалось число',
    );
  });

  it('отсутствующую и пустую переменную называет «не задана», а не «неверная»', () => {
    const withoutRedis = { ...validEnv() };
    delete withoutRedis.REDIS_URL;

    expect(envError(withoutRedis)).toContain('REDIS_URL: переменная не задана');
    expect(envError({ ...validEnv(), MAIL_FROM: '' })).toContain(
      'MAIL_FROM: переменная не задана',
    );
  });

  it('секрет короче 32 символов отклоняет с подсказкой', () => {
    expect(envError({ ...validEnv(), SESSION_SECRET: 'short' })).toContain(
      'SESSION_SECRET:',
    );
  });

  it('собирает все проблемы в одно сообщение со ссылкой на .env.example', () => {
    const message = envError({ NODE_ENV: 'stage', DATABASE_URL: 'не-url' });

    expect(message).toContain('NODE_ENV:');
    expect(message).toContain('DATABASE_URL:');
    expect(message).toContain('REDIS_URL:');
    expect(message).toContain('.env.example');
  });
});
