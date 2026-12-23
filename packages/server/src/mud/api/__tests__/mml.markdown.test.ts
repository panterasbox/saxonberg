/**
 * `Mml.markdownToMml` — Discord-dialect subset parser. Covers:
 *  - Emphasis (`**bold**`, `*italic*` / `_italic_`, `` `code` ``,
 *    ` ```block``` `, `> quote`, `- list`, `~~strike~~`).
 *  - In-world refs via `[label](URI)` with the three custom schemes;
 *    external URLs / unknown schemes strip URI, keep label.
 *  - Mention resolution (`@<word>`) via the supplied resolver.
 *
 * Acceptance criteria gated: #10, #11, #12, #13, #15, #16, #17, #18.
 */

import "../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import { Mml, type MentionResolver } from '../mml';
import { Idea } from '../../lib/stuff/Idea';
import { NamedMixin } from '../../lib/description/Named';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../lib/stuff/Stuff';

class NamedThing extends NamedMixin(Idea) {}

function makeNamed(name: string): Stuff {
  const s = makeStuff(() => new NamedThing());
  (s as InstanceType<typeof NamedThing>).setName(name);
  return s;
}

/**
 * Bag-of-Stuff resolver, used so tests can assert mention behavior
 * without spinning up the chat or perceiver substrates.
 */
function resolverOver(...participants: Stuff[]): MentionResolver {
  return Mml.channelMentionResolver(participants);
}

describe('Mml.markdownToMml — Discord emphasis subset', () => {
  it('**bold** wraps in <strong>', () => {
    expect(Mml.markdownToMml('**hello**').toString()).toBe(
      '<strong>hello</strong>',
    );
  });

  it('*italic* and _italic_ both wrap in <em>', () => {
    expect(Mml.markdownToMml('*hi*').toString()).toBe('<em>hi</em>');
    expect(Mml.markdownToMml('_hi_').toString()).toBe('<em>hi</em>');
  });

  it('`code` wraps in <code> and is opaque to other transforms', () => {
    expect(Mml.markdownToMml('`look **bold**`').toString()).toBe(
      '<code>look **bold**</code>',
    );
  });

  it('```block``` wraps in <pre>', () => {
    expect(Mml.markdownToMml('```\nfoo\nbar\n```').toString()).toBe(
      '<pre>\nfoo\nbar\n</pre>',
    );
  });

  it('~~strike~~ wraps in <strike>', () => {
    expect(Mml.markdownToMml('~~gone~~').toString()).toBe(
      '<strike>gone</strike>',
    );
  });

  it('> quote wraps consecutive lines in <blockquote>', () => {
    expect(
      Mml.markdownToMml('> first\n> second\nnot quote').toString(),
    ).toBe('<blockquote>first\nsecond</blockquote>\nnot quote');
  });

  it('- list and 1. list wrap consecutive lines in <list>', () => {
    expect(Mml.markdownToMml('- apple\n- banana').toString()).toBe(
      '<list><li>apple</li><li>banana</li></list>',
    );
    expect(Mml.markdownToMml('1. first\n2. second').toString()).toBe(
      '<list ordered="true"><li>first</li><li>second</li></list>',
    );
  });
});

describe('Mml.markdownToMml — round-trip through flatten (acceptance #10, #11)', () => {
  it('emphasis subset round-trips through compose → MML → flatten → markdown', () => {
    const md = '**bold** *italic* `code` ~~strike~~';
    const back = Mml.flatten(Mml.markdownToMml(md).toString());
    expect(back).toBe(md);
  });

  it('code block round-trips', () => {
    const md = '```\nfoo\n```';
    const back = Mml.flatten(Mml.markdownToMml(md).toString());
    expect(back).toBe(md);
  });
});

describe('Mml.markdownToMml — link handling (#12, #13, #15, #16)', () => {
  // A `mud*:` link is a clickable that issues a command, so only the
  // wiki (tag policy `all`) may write one. Every speech surface keeps
  // the label: a click never runs a command a player typed (forums D2).
  const WIKI = { longForm: true } as const;

  it('[label](mudcmd:…) compiles to a clickable <link> on the wiki', () => {
    expect(Mml.markdownToMml('[X](mudcmd:look%20sword)', undefined, WIKI).toString()).toBe(
      '<link href="mudcmd:look%20sword">X</link>',
    );
  });

  it('[label](mudref:…) compiles to a stuff-ref <link> on the wiki', () => {
    expect(Mml.markdownToMml('[the sword](mudref:s_42)', undefined, WIKI).toString()).toBe(
      '<link href="mudref:s_42">the sword</link>',
    );
  });

  it('[label](mudq:…) compiles to a query <link> on the wiki (renderer paints inert)', () => {
    expect(
      Mml.markdownToMml('[guards](mudq:guard%20in%20here)', undefined, WIKI).toString(),
    ).toBe('<link href="mudq:guard%20in%20here">guards</link>');
  });

  it.each([
    ['none', undefined],
    ['spoiler', { tags: 'spoiler' } as const],
    ['rich', { longForm: true, tags: 'rich' } as const],
  ])('a mud* link typed under policy %s keeps only its label', (_name, opts) => {
    for (const [src, label] of [
      ['[X](mudcmd:give%20all%20to%20bo)', 'X'],
      ['[the sword](mudref:s_42)', 'the sword'],
      ['[guards](mudq:guard)', 'guards'],
    ] as const) {
      expect(Mml.markdownToMml(src, undefined, opts).toString()).toBe(label);
    }
  });

  it('[evil](https://attacker.com) strips the URI; label survives', () => {
    expect(Mml.markdownToMml('[evil](https://attacker.com)').toString()).toBe(
      'evil',
    );
  });

  it('[bogus](javascript:alert(1)) strips the URI', () => {
    expect(Mml.markdownToMml('[bogus](javascript:alert(1))').toString()).toBe(
      'bogus',
    );
  });

  // ⭐ Owner (cms W4): a wiki page's https links are live. Only the wiki's
  // `'all'` door admits one; a forum post and chat keep the label alone,
  // and no other scheme survives anywhere.
  it('the wiki keeps an https link; a forum post and every other scheme do not', () => {
    const wiki = { longForm: true } as const;
    expect(Mml.markdownToMml('[the site](https://example.com/a)', undefined, wiki).toString()).toBe(
      '<link href="https://example.com/a">the site</link>',
    );
    expect(Mml.markdownToMml('[plain](http://example.com)', undefined, wiki).toString()).toBe('plain');
    expect(Mml.markdownToMml('[bogus](javascript:alert(1))', undefined, wiki).toString()).toBe('bogus');
    expect(
      Mml.markdownToMml('[the site](https://example.com)', undefined, { longForm: true, tags: 'rich' }).toString(),
    ).toBe('the site');
  });
});

describe('Mml.markdownToMml — mentions (#17, #18)', () => {
  it('@Word with a matching resolver target emits <mention>', () => {
    const alice = makeNamed('Alice');
    const out = Mml.markdownToMml('hi @Alice', resolverOver(alice)).toString();
    expect(out).toBe(
      `hi <mention stuff-id="${alice.stuffId}">@Alice</mention>`,
    );
  });

  it('@Word with no match leaves the literal text', () => {
    const out = Mml.markdownToMml(
      'hi @Nobody',
      resolverOver(makeNamed('Alice')),
    ).toString();
    expect(out).toBe('hi @Nobody');
  });

  it('no resolver supplied leaves @ refs as literal text', () => {
    expect(Mml.markdownToMml('hi @whoever').toString()).toBe('hi @whoever');
  });

  it('mention match is case-insensitive on the head word', () => {
    const alice = makeNamed('Alice Smallberries');
    const out = Mml.markdownToMml('@alice', resolverOver(alice)).toString();
    expect(out).toBe(
      `<mention stuff-id="${alice.stuffId}">@alice</mention>`,
    );
  });

  it('email-like @ in a word is not a mention', () => {
    expect(Mml.markdownToMml('mailto:foo@example.com').toString()).toBe(
      'mailto:foo@example.com',
    );
  });
});

describe('Mml.markdownToMml — escape safety', () => {
  it('escapes raw <, >, & in user prose', () => {
    expect(Mml.markdownToMml('<script>').toString()).toBe(
      '&lt;script&gt;',
    );
  });

  it('does not double-escape inside an emphasis span', () => {
    expect(Mml.markdownToMml('**<x>**').toString()).toBe(
      '<strong>&lt;x&gt;</strong>',
    );
  });
});

/**
 * #263 — a construct typed MID-LINE is parsed and escaped exactly like
 * one at the start of a line. The chat dialect once copied every
 * second word verbatim, so typed markup reached other players as
 * markup.
 */
describe('Mml.markdownToMml — mid-line (#263)', () => {
  it.each([
    ['a <bold>b</bold> c', 'a &lt;bold&gt;b&lt;/bold&gt; c'],
    ['hi *there* you', 'hi <em>there</em> you'],
    ['x **y** z', 'x <strong>y</strong> z'],
    ['a ~~b~~ c', 'a <strike>b</strike> c'],
    ['a [l](mudcmd:x) b', 'a l b'],
    ['a `x` b', 'a <code>x</code> b'],
    [
      'hi <bold>there</bold> and *you*',
      'hi &lt;bold&gt;there&lt;/bold&gt; and <em>you</em>',
    ],
    [
      'a <mention stuff-id="s_1">@Bo</mention> b',
      'a &lt;mention stuff-id=&quot;s_1&quot;&gt;@Bo&lt;/mention&gt; b',
    ],
    [
      'x <link href="mudcmd:look">y</link> z',
      'x &lt;link href=&quot;mudcmd:look&quot;&gt;y&lt;/link&gt; z',
    ],
    // An emphasis run's delimiters hug its content, so arithmetic stays
    // arithmetic — mid-line and at the start of a line alike.
    ['2 * 3 * 4', '2 * 3 * 4'],
    ['* b * c', '* b * c'],
    ['x ** y ** z', 'x ** y ** z'],
    ['a *`code`* b', 'a <em><code>code</code></em> b'],
    ['a **`code`** b', 'a <strong><code>code</code></strong> b'],
  ])('%j', (src, expected) => {
    expect(Mml.markdownToMml(src).toString()).toBe(expected);
  });

  it('see @Name now — a mid-line mention resolves', () => {
    const bo = makeNamed('Bo');
    expect(
      Mml.markdownToMml('see @Bo now', resolverOver(bo)).toString(),
    ).toBe(`see <mention stuff-id="${bo.stuffId}">@Bo</mention> now`);
  });

  it('a typed sentinel look-alike beside a real code span stays the sender\'s own text', () => {
    // R1: ` CS0 ` typed between spaces is substituted with the line's
    // own first code span — the sender's text, escaped, never markup
    // from anyone else.
    expect(Mml.markdownToMml('a CS0 b `<x>` c').toString()).toBe(
      'a<code>&lt;x&gt;</code>b <code>&lt;x&gt;</code> c',
    );
    expect(Mml.markdownToMml('a CS9 b `x` c').toString()).toBe(
      'a CS9 b <code>x</code> c',
    );
  });
});
