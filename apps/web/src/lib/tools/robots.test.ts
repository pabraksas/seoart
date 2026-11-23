import { describe, expect, it } from 'vitest';

import { generateRobots, validateRobots } from './robots';

describe('generateRobots', () => {
  it('собирает robots.txt из полей', () => {
    const text = generateRobots({
      userAgents: ['*', 'GPTBot'],
      disallowPath: '/admin/',
      sitemap: 'https://example.com/sitemap.xml',
    });
    expect(text).toContain('User-agent: *');
    expect(text).toContain('User-agent: GPTBot');
    expect(text).toContain('Disallow: /admin/');
    expect(text).toContain('Sitemap: https://example.com/sitemap.xml');
  });

  it('пустой disallow — «Disallow:»', () => {
    const text = generateRobots({ userAgents: ['*'], disallowPath: '', sitemap: '' });
    expect(text).toContain('Disallow:');
    expect(text).not.toContain('Sitemap');
  });

  it('нет user-agents — ставим *', () => {
    const text = generateRobots({ userAgents: [], disallowPath: '', sitemap: '' });
    expect(text).toContain('User-agent: *');
  });
});

describe('validateRobots', () => {
  it('пустой файл — empty', () => {
    const issues = validateRobots('   \n  ');
    expect(issues.some((issue) => issue.code === 'empty')).toBe(true);
  });

  it('неизвестная директива — unknown_directive', () => {
    const issues = validateRobots('Bogus: /x');
    expect(issues.some((issue) => issue.code === 'unknown_directive')).toBe(true);
  });

  it('sitemap с неправильной схемой — bad_sitemap', () => {
    const issues = validateRobots('Sitemap: ftp://example.com/sitemap.xml');
    expect(issues.some((issue) => issue.code === 'bad_sitemap')).toBe(true);
  });

  it('Disallow: / у агента — blocks_everything', () => {
    const issues = validateRobots('User-agent: *\nDisallow: /');
    expect(issues.some((issue) => issue.code === 'blocks_everything')).toBe(true);
  });

  it('чистый robots.txt — без проблем', () => {
    const text = 'User-agent: *\nDisallow:\nSitemap: https://example.com/sitemap.xml';
    const issues = validateRobots(text);
    expect(issues).toHaveLength(0);
  });
});
