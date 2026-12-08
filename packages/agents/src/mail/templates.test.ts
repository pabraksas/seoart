import { describe, expect, it } from 'vitest';

import {
  PASSWORD_RESET_TTL_HOURS,
  VERIFICATION_TTL_HOURS,
  passwordResetEmail,
  verificationEmail,
} from './templates';

/** Ссылка с символами, которые нельзя вставлять в HTML как есть. */
const nastyLink = 'https://example.com/verify?token=<script>"&x=1';

describe('verificationEmail', () => {
  it('собирает письмо с темой, текстом и ссылкой в тексте как есть', () => {
    const { subject, text, html } = verificationEmail({ link: 'https://example.com/verify?token=abc' });

    expect(subject).toBe('Confirm your SEOArt email address');
    expect(text).toContain('https://example.com/verify?token=abc');
    expect(html).toContain('<a href="https://example.com/verify?token=abc">');
    expect(html).toContain('<!doctype html>');
  });

  it('срок в письме совпадает с константой и согласован с числом', () => {
    const confirmText = verificationEmail({ link: 'https://example.com/verify?token=abc' }).text;
    const resetText = passwordResetEmail({ link: 'https://example.com/reset?token=abc' }).text;

    expect(confirmText).toContain(`expires in ${VERIFICATION_TTL_HOURS} hours`);
    // 1 час — «hour» без -s: письмо не должно выглядеть как опечатка.
    expect(resetText).toContain(`expires in ${PASSWORD_RESET_TTL_HOURS} hour`);
    expect(VERIFICATION_TTL_HOURS).toBeGreaterThan(1);
  });

  it('экранирует ссылку в HTML и оставляет её в тексте', () => {
    const { text, html } = verificationEmail({ link: nastyLink });

    expect(text).toContain(nastyLink);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&quot;');
    // Текст письма — не HTML, экранирование ему только повредило бы.
    expect(text).not.toContain('&lt;');
  });
});

describe('passwordResetEmail', () => {
  it('отличается от письма подтверждения и говорит про одноразовость', () => {
    const reset = passwordResetEmail({ link: 'https://example.com/reset?token=abc' });
    const confirm = verificationEmail({ link: 'https://example.com/verify?token=abc' });

    expect(reset.subject).toBe('Reset your SEOArt password');
    expect(reset.subject).not.toBe(confirm.subject);
    expect(reset.text).toContain('works once');
    expect(reset.html).toContain('Choose a new password');
  });
});
