import { describe, expect, it } from 'vitest';

import { attributeValue, cleanText, decodeEntities, stripTags } from './html';

describe('decodeEntities', () => {
  it('раскрывает именованные и числовые сущности', () => {
    expect(decodeEntities('A &amp; B &lt;C&gt; &quot;D&quot; &#39;E&#39;')).toBe('A & B <C> "D" \'E\'');
    expect(decodeEntities('&laquo;Русские кавычки&raquo; &hellip; &mdash;')).toBe('«Русские кавычки» … —');
    expect(decodeEntities('&#1057;&#1089; &#x441;')).toBe('Сс с');
  });

  it('неизвестную сущность и мусор оставляет как есть', () => {
    expect(decodeEntities('&nosuchentity; &amp')).toBe('&nosuchentity; &amp');
    expect(decodeEntities('&#xZZ;')).toBe('&#xZZ;');
    expect(decodeEntities('&#0;')).toBe('&#0;');
  });
});

describe('stripTags и cleanText', () => {
  it('тег заменяется пробелом, чтобы слова не склеивались', () => {
    expect(stripTags('a<b>b</b>c')).toBe('a b c');
  });

  it('cleanText даёт одну строку без тегов и с раскрытыми сущностями', () => {
    expect(cleanText('\n  <b>Как</b> выбрать&nbsp;кофемолку &amp; не\n  ошибиться  ')).toBe(
      'Как выбрать кофемолку & не ошибиться',
    );
    expect(cleanText('')).toBe('');
  });
});

describe('attributeValue', () => {
  it('читает атрибут в двойных и одинарных кавычках', () => {
    expect(attributeValue(` class="a b" href='https://example.com' `, 'href')).toBe(
      'https://example.com',
    );
    expect(attributeValue("rel='nofollow'", 'class')).toBeUndefined();
  });

  it('не путает имя атрибута с частью другого имени', () => {
    expect(attributeValue('data-href="/x" href="/y"', 'href')).toBe('/y');
    expect(attributeValue('<a href="/y"', 'href')).toBe('/y');
  });
});
