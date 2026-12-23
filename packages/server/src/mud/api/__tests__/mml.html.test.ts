/**
 * ⭐ `Mml.toHtml` — the public wiki page's renderer (cms D17, P29). The
 * allowlist is the fence between a player-written page and an anonymous
 * browser, so every tag the grammar knows has a decided rendering (this
 * test fails when the grammar gains one — cms Risk 7) and raw markup
 * arrives escaped.
 */

import '../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { Mml } from '../mml';
import { KNOWN_TAGS } from '../mml/tags';
import { HTML_TAGS } from '../mml/html';

describe('Mml.toHtml', () => {
  it('decides every tag the grammar knows — no more, no fewer', () => {
    expect(new Set(Object.keys(HTML_TAGS))).toEqual(new Set(KNOWN_TAGS));
  });

  it('renders every known tag without leaking its markup or an author attribute', () => {
    for (const tag of KNOWN_TAGS) {
      const html = Mml.toHtml(`<${tag} onclick="steal()" style="x" href="javascript:alert(1)">words &lt;b&gt;</${tag}>`);
      expect(html, tag).toContain('words &lt;b&gt;');
      expect(html, tag).not.toContain('onclick');
      expect(html, tag).not.toContain('style=');
      expect(html, tag).not.toContain('javascript:');
      // No element carries an attribute: the author's were never copied.
      expect(html, tag).not.toMatch(/<[a-z0-9]+ /);
    }
  });

  it('escapes a raw <script> body — a tag it does not know drops to its text', () => {
    const html = Mml.toHtml('before <script>alert("x")</script> after');
    expect(html).not.toContain('<script');
    expect(html).toContain('alert(&quot;x&quot;)');
    expect(Mml.toHtml('&lt;script&gt;alert(1)&lt;/script&gt;')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('maps the article tags onto HTML, headings one rung below the frame title', () => {
    expect(Mml.toHtml('<strong>a</strong><em>b</em><strike>c</strike>')).toBe('<strong>a</strong><em>b</em><s>c</s>');
    expect(Mml.toHtml('<h1 anchor="lambret">Lambret</h1>')).toBe('<h2 id="lambret">Lambret</h2>');
    expect(Mml.toHtml('<h2 anchor="x&quot; onload=&quot;y">T</h2>')).toBe('<h3>T</h3>');
    expect(Mml.toHtml('<list ordered="true"><li>a</li></list><list><li>b</li></list>')).toBe(
      '<ol><li>a</li></ol><ul><li>b</li></ul>',
    );
    expect(Mml.toHtml('<table><tr><th>h</th><td>d</td></tr></table>')).toBe(
      '<table><tr><th>h</th><td>d</td></tr></table>',
    );
  });

  it('gives identity tags, colors and a surviving spoiler their words', () => {
    expect(Mml.toHtml('<thing id="1">a lamp</thing> <color value="red">red</color> <spoiler level="0">open</spoiler>')).toBe(
      'a lamp red open',
    );
    expect(Mml.toHtml('<image key="k"/>')).toBe('');
  });

  it('keeps a page link and an https link live; every other link is its words', () => {
    expect(Mml.toHtml('<link href="/wiki/main/ringtail">the ringtail</link>')).toBe(
      '<a href="/wiki/main/ringtail">the ringtail</a>',
    );
    expect(Mml.toHtml('<link href="https://example.org/x">Full reference ↗</link>')).toBe(
      '<a href="https://example.org/x" target="_blank" rel="noopener noreferrer">Full reference ↗</a>',
    );
    expect(Mml.toHtml('<link href="https://example.org/">site</link>')).toBe(
      '<a href="https://example.org/" target="_blank" rel="noopener noreferrer">site ↗</a>',
    );
    for (const href of ['mudcmd:wiki main:x', 'mudcmd:help mixin.Container', 'javascript:alert(1)', 'http://example.org', '/auth/logout', '//evil.example/wiki/main/x']) {
      expect(Mml.toHtml(`<link href="${href}">words</link>`), href).toBe('words');
    }
  });
});
