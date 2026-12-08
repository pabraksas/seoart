/**
 * Шаблоны писем. Возвращают и текст, и HTML: текстовая версия нужна почтовым
 * клиентам без HTML и для того, чтобы письмо читалось в логах Mailpit.
 *
 * Только английский: продукт выходит на англоязычный рынок.
 * Внешние стили и картинки не используем — почтовые клиенты их вырезают,
 * а письмо со ссылкой должно доходить целиком.
 */

/** Срок верификационного токена, часы. Его же называет письмо. */
export const VERIFICATION_TTL_HOURS = 24;

/** Срок токена сброса пароля, часы. Его же называет письмо. */
export const PASSWORD_RESET_TTL_HOURS = 1;

/** Готовое письмо: то, что принимает `sendMail` плюс `from` из вызывающего кода. */
export interface EmailMessage {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

/** Единственный вход шаблонов — ссылка из письма. */
export interface EmailLinkInput {
  readonly link: string;
}

/**
 * Экранирование для HTML: ссылку собираем из APP_URL и токена, но URL приходит
 * из окружения, поэтому вставлять его в разметку как есть нельзя.
 */
function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** «24 hours» / «1 hour»: срок в письме всегда согласован с числом. */
function hoursLabel(value: number): string {
  return value === 1 ? `${value} hour` : `${value} hours`;
}

/** Письмо подтверждения email. */
export function verificationEmail({ link }: EmailLinkInput): EmailMessage {
  const subject = 'Confirm your SEOArt email address';
  const text = [
    'Confirm your email address',
    '',
    'One click and your SEOArt account is ready to go.',
    `The link below expires in ${hoursLabel(VERIFICATION_TTL_HOURS)}.`,
    '',
    link,
    '',
    'If you did not create an SEOArt account, you can ignore this email.',
    '',
    '— The SEOArt team',
  ].join('\n');

  const html = [
    '<!doctype html>',
    '<html lang="en">',
    '<body>',
    '<p>Confirm your email address</p>',
    '<p>One click and your SEOArt account is ready to go.</p>',
    `<p>The link below expires in ${hoursLabel(VERIFICATION_TTL_HOURS)}.</p>`,
    `<p><a href="${escapeHtml(link)}">Confirm my email address</a></p>`,
    `<p>Or copy this link into your browser:<br>${escapeHtml(link)}</p>`,
    '<p>If you did not create an SEOArt account, you can ignore this email.</p>',
    '<p>&mdash; The SEOArt team</p>',
    '</body>',
    '</html>',
  ].join('\n');

  return { subject, text, html };
}

/**
 * Письмо об одобрении статьи.
 */
export function articleApprovedEmail(input: {
  readonly articleSlug: string;
  readonly articleTitle: string;
  readonly link: string;
}): EmailMessage {
  const { articleSlug, articleTitle, link } = input;
  const subject = `Article approved: ${articleTitle}`;
  const text = [
    'Your article has been approved',
    '',
    `Title: ${articleTitle}`,
    `Slug:  ${articleSlug}`,
    '',
    'The article is now published and visible through the public API.',
    '',
    link,
    '',
    '— The SEOArt team',
  ].join('\n');

  const html = [
    '<!doctype html>',
    '<html lang="en">',
    '<body>',
    '<p>Your article has been approved.</p>',
    `<p><strong>Title:</strong> ${escapeHtml(articleTitle)}</p>`,
    `<p><strong>Slug:</strong> ${escapeHtml(articleSlug)}</p>`,
    '<p>The article is now published and visible through the public API.</p>',
    `<p><a href="${escapeHtml(link)}">View article</a></p>`,
    `<p>Or copy this link into your browser:<br>${escapeHtml(link)}</p>`,
    '<p>&mdash; The SEOArt team</p>',
    '</body>',
    '</html>',
  ].join('\n');

  return { subject, text, html };
}

/**
 * Письмо об отклонении статьи.
 */
export function articleDeclinedEmail(input: {
  readonly articleSlug: string;
  readonly articleTitle: string;
  readonly reason: string;
  readonly link: string;
}): EmailMessage {
  const { articleSlug, articleTitle, reason, link } = input;
  const subject = `Article declined: ${articleTitle}`;
  const text = [
    'Your article was not approved',
    '',
    `Title:  ${articleTitle}`,
    `Slug:   ${articleSlug}`,
    '',
    `Reason: ${reason}`,
    '',
    'You can review the article and regenerate it if needed.',
    '',
    link,
    '',
    '— The SEOArt team',
  ].join('\n');

  const html = [
    '<!doctype html>',
    '<html lang="en">',
    '<body>',
    '<p>Your article was not approved.</p>',
    `<p><strong>Title:</strong> ${escapeHtml(articleTitle)}</p>`,
    `<p><strong>Slug:</strong> ${escapeHtml(articleSlug)}</p>`,
    `<p><strong>Reason:</strong> ${escapeHtml(reason)}</p>`,
    '<p>You can review the article and regenerate it if needed.</p>',
    `<p><a href="${escapeHtml(link)}">View article</a></p>`,
    `<p>Or copy this link into your browser:<br>${escapeHtml(link)}</p>`,
    '<p>&mdash; The SEOArt team</p>',
    '</body>',
    '</html>',
  ].join('\n');

  return { subject, text, html };
}

/** Письмо со ссылкой на смену пароля. */
export function passwordResetEmail({ link }: EmailLinkInput): EmailMessage {
  const subject = 'Reset your SEOArt password';
  const text = [
    'Reset your password',
    '',
    'We received a request to change the password on your SEOArt account.',
    `The link below expires in ${hoursLabel(PASSWORD_RESET_TTL_HOURS)} and works once.`,
    '',
    link,
    '',
    'Changing the password signs every device out of your account.',
    'If you did not request this, you can ignore this email — your password stays the same.',
    '',
    '— The SEOArt team',
  ].join('\n');

  const html = [
    '<!doctype html>',
    '<html lang="en">',
    '<body>',
    '<p>Reset your password</p>',
    '<p>We received a request to change the password on your SEOArt account.</p>',
    `<p>The link below expires in ${hoursLabel(PASSWORD_RESET_TTL_HOURS)} and works once.</p>`,
    `<p><a href="${escapeHtml(link)}">Choose a new password</a></p>`,
    `<p>Or copy this link into your browser:<br>${escapeHtml(link)}</p>`,
    '<p>Changing the password signs every device out of your account.</p>',
    '<p>If you did not request this, you can ignore this email.</p>',
    '<p>Your password stays the same.</p>',
    '<p>&mdash; The SEOArt team</p>',
    '</body>',
    '</html>',
  ].join('\n');

  return { subject, text, html };
}
