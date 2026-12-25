/**
 * Pipeline stage 1 — the **article dialect**.
 *
 * An article body is markdown. Stage 1 runs
 * `Mml.markdownToMml(body, undefined, { longForm: true })` before
 * parsing, which is what makes `# Heading` a heading rather than a
 * literal hash. The dialect itself is unit-tested in
 * `api/mml/__tests__/mml.longform.test.ts`; **this file asserts the
 * wiring** — that the renderer uses it, that MML tags survive the
 * conversion so an author can mix markdown and `<spoiler>` /
 * `<composition/>` in one text, and that the two things the dialect
 * must NOT do (pass unknown tags, rewrite the stored source) it
 * doesn't.
 *
 * ⚠ The tag passthrough is the security-relevant half. A component
 * name becomes a module basename, so the charset rule in
 * `api/mml/tags.ts` is a boundary, not a nicety — anything that isn't
 * a known tag or a well-formed component name must come out as
 * escaped text.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, vi } from 'vitest';
import WikiRenderer from '../idea/WikiRenderer';
import { Idea } from '../../lib/stuff/Idea';
import { AccessApi } from '../../api/access';
import { AppApi } from '../../api/app';
import { ShellApi } from '../../api/shell';
import { ExecutionContextApi } from '../../api/execution-context';
import { ProxyApi } from '../../api/proxy';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../lib/stuff/Stuff';
import type {
  LinkTarget,
  MentionLookup,
  ReferenceLookup,
  RenderOptions,
  StampDone,
  StampResolveOptions,
} from '../../lib/wiki/render';
import { Reference } from '../../lib/wiki/Reference';
import { Mml } from '../../api/mml';
import { DiagnosticApi } from '../../api/diagnostics';
import { RenderBudgetExceeded } from '../../lib/wiki/RenderBudget';

class Principal extends Idea {}

let renderer: WikiRenderer;
let reader: Stuff;

/** See the sibling suites: the gate is asserted once, through the proxy. */
function raw(): WikiRenderer {
  return ProxyApi.unwrap(
    renderer as unknown as Stuff,
  ) as unknown as WikiRenderer;
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(AppApi, 'setting').mockReturnValue('');
  vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true); // ceiling 3
  vi.spyOn(ShellApi, 'resolveSetting').mockReturnValue(3 as unknown as never);
  renderer = makeStuff(() => new WikiRenderer());
  reader = makeStuff(() => new Principal()) as unknown as Stuff;
});

async function render(body: string, opts: RenderOptions = {}): Promise<string> {
  return ExecutionContextApi.runRoot(null, 'wiki.read', async () => {
    ExecutionContextApi.tagActingAuthor(reader);
    const result = await raw().render(body, opts);
    return result.body;
  }, { acting: { boundary: 'test' } });
}

describe('the renderer parses the ARTICLE dialect, not the chat one', () => {
  it('turns a markdown heading into <h1>, with its sticky anchor', async () => {
    expect(await render('# Overview {#top}')).toBe(
      '<h1 anchor="top">Overview</h1>',
    );
  });

  it('derives an anchor from the text when none is written', async () => {
    const out = await render('## Known Uses');
    expect(out).toContain('<h2');
    expect(out).toContain('Known Uses');
  });

  it('nests a list by indentation — a chat-dialect exclusive', async () => {
    expect(await render('- one\n- two\n  - nested')).toBe(
      '<list><li>one</li><li>two<list><li>nested</li></list></li></list>',
    );
  });

  it('builds a pipe table', async () => {
    const out = await render('| a | b |\n| --- | --- |\n| 1 | 2 |');
    expect(out).toBe(
      '<table><tr><th>a</th><th>b</th></tr><tr><td>1</td><td>2</td></tr></table>',
    );
  });

  it('still carries the shared inline subset (bold, code)', async () => {
    expect(await render('a **bold** and `code` word')).toBe(
      'a <strong>bold</strong> and <code>code</code> word',
    );
  });
});

describe('markdown and MML tags mix in one body', () => {
  it('passes a <spoiler> through, and it still GATES', async () => {
    // The tag survives conversion (so the author can write it) and is
    // then read by stage 5 like any other — this is the whole reason
    // the passthrough exists.
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
    vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(false);
    vi.spyOn(AccessApi, 'can').mockResolvedValue(false);
    const out = await render(
      '## Ending\n\nThe hero <spoiler level="2">dies</spoiler> at dawn.',
    );
    expect(out).toContain('<h2');
    expect(out).not.toContain('dies');
  });

  it('passes a self-closing component tag through to stage 4', async () => {
    // Unresolvable here (no module), so the renderer emits its inline
    // "unknown component" error — which is itself the proof the tag
    // reached stage 4 as a TAG. Had the passthrough not fired, the
    // body would have arrived at stage 4 as escaped text and no
    // component lookup would have happened at all.
    const out = await render('<nonesuch of="/stuff/thing/gear/Sword"/>');
    expect(out).toContain('unknown component');
    expect(out).toContain('nonesuch');
  });

  it('resolves [[Page]] links written inside markdown prose', async () => {
    const oak: LinkTarget = { handle: 'main:oak', title: 'Oak' };
    const out = await render('- see [[oak]] for more', {
      resolveLink: async (ref: string) =>
        ref.trim().toLowerCase() === 'oak' ? oak : null,
    });
    expect(out).toContain('<li>');
    expect(out).toContain('main:oak');
  });
});

describe('what the passthrough must NOT let through', () => {
  it('escapes a tag that is neither known nor a legal component name', async () => {
    // `SCRIPT` fails the component charset rule (it is not lowercase
    // kebab), so it must arrive as text.
    const out = await render('before <SCRIPT src="x">alert()</SCRIPT> after');
    expect(out).toContain('&lt;');
    expect(out).not.toContain('<script');
  });

  it('leaves a `<` in ordinary prose escaped', async () => {
    expect(await render('a < b and c > d')).toBe('a &lt; b and c &gt; d');
  });

  it('treats a code span as opaque — no tag is born inside one', async () => {
    const out = await render('write `<spoiler level="1">x</spoiler>` to hide');
    expect(out).toContain('&lt;spoiler');
    expect(out).toContain('<code>');
  });
});

describe('the stored source is the author’s own text', () => {
  it('redactSource returns the markdown unconverted', async () => {
    // History, diff and the edit box all ride redactSource. If it
    // returned MML the author would be editing a translation of what
    // they wrote — which is why the conversion lives at render time.
    const body = '# Title\n\n- a\n- b';
    const out = await ExecutionContextApi.runRoot(null, 'wiki.read', () => {
      ExecutionContextApi.tagActingAuthor(reader);
      return raw().redactSource(body);
    }, { acting: { boundary: 'test' } });
    expect(out).toBe(body);
  });
});

describe('⭐ the stamped faces (forums D4): stamp at write, renderStamped at read', () => {
  it('rich stamps the article dialect and the presentation set — no affordance, no claim', async () => {
    const { body } = await stampOk(
      '# Notes\n\n<strong>x</strong> <mention who="/a">@a</mention> <link href="mudcmd:look">l</link> [go](mudcmd:give%20all)',
      { policy: 'rich' },
    );
    expect(body).toContain('<h1');
    expect(body).toContain('<strong>x</strong>');
    expect(body).toContain('&lt;mention');
    expect(body).toContain('&lt;link');
    expect(body).not.toContain('mudcmd:give');
  });

  it('spoiler stamps the chat dialect: <spoiler> alone survives', async () => {
    const { body } = await stampOk('# no <spoiler>s</spoiler> <strong>b</strong>', { policy: 'spoiler' });
    expect(body).toContain('<spoiler>s</spoiler>');
    expect(body).toContain('&lt;strong&gt;');
    expect(body).not.toContain('<h1');
  });

  it('renderStamped deletes over the reader’s ceiling, folds over their appetite, keeps a bare fold', async () => {
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);
    vi.spyOn(ShellApi, 'resolveSetting').mockReturnValue(0 as unknown as never);
    const stored = '<h1>T</h1><spoiler level="2">deep</spoiler><spoiler>bare</spoiler>';
    // A named reader who is no player and holds no pen: ceiling 0.
    const low = await raw().renderStamped(stored, { policy: 'rich', path: '/s', reader });
    expect(low.body).toBe('<h1>T</h1><spoiler>bare</spoiler>');
    // The pen at the path reads at 2: kept, folded at appetite 0.
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    const held = await raw().renderStamped(stored, { policy: 'rich', path: '/s', reader });
    expect(held.body).toBe('<h1>T</h1><spoiler level="2">deep</spoiler><spoiler>bare</spoiler>');
  });

  it('⭐ renderStamped: a bound renders inline; a defect is recorded and thrown, never swallowed (the audit fix wave)', async () => {
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    const resolve = vi.spyOn(WikiRenderer.prototype as never, 'resolveComponents' as never);
    resolve.mockRejectedValueOnce(new RenderBudgetExceeded('maxOutputChars', 'too long to render') as never);
    const bound = await raw().renderStamped('<p>x</p>', { policy: 'rich', path: '/s', reader });
    expect(bound.diagnostics).toEqual(['too long to render']);
    expect(bound.body).toContain('too long to render');
    expect(record).not.toHaveBeenCalled();

    const defect = new Error('a component broke');
    resolve.mockRejectedValueOnce(defect as never);
    await expect(raw().renderStamped('<p>x</p>', { policy: 'rich', path: '/s', reader })).rejects.toBe(defect);
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ path: '/s', message: expect.stringContaining('a component broke') }));
  });

  it('renderStamped resolves only the policy’s embeds — never a component the policy does not admit', async () => {
    const out = await raw().renderStamped('<composition of="/x"/>', { policy: 'rich', reader });
    expect(out.body).toBe('<composition of="/x"></composition>');
    expect(out.diagnostics).toEqual([]);
  });
});

/** A stamp that must succeed. */
async function stampOk(source: string, opts: StampResolveOptions): Promise<StampDone> {
  const answer = await raw().stamp(source, opts);
  if (!answer.ok) throw new Error(`refused: ${answer.reason}`);
  return answer;
}

describe('⭐ references (forums W2): stamped at write, and they only open', () => {
  const votes: ReferenceLookup = { found: 'one', ref: new Reference('law', '/compact/legislature/floor/votes-act', 'Votes Act') };
  const lookups = (map: Record<string, ReferenceLookup>) => async (typed: string): Promise<ReferenceLookup> =>
    map[typed] ?? { found: 'none' };

  it('a resolved [[…]] becomes <ref kind to>label</ref>; an unresolved one stays as typed', async () => {
    const { body, hasLink } = await stampOk('agreed — see [[Votes Act]] and [[Nowhere]]', {
      policy: 'spoiler',
      resolveReference: lookups({ 'Votes Act': votes }),
    });
    expect(body).toBe(
      'agreed — see <ref kind="law" to="/compact/legislature/floor/votes-act">Votes Act</ref> and [[Nowhere]]',
    );
    expect(hasLink).toBe(false);
    // The terminal reads the label.
    expect(Mml.flatten(body)).toBe('agreed — see Votes Act and [[Nowhere]]');
  });

  it('a bare http(s) address is a web ref, its trailing punctuation left out, and hasLink is set', async () => {
    const { body, hasLink } = await stampOk('source https://example.com/a?b=1&c=2.', { policy: 'rich' });
    expect(body).toContain(
      'source <ref kind="web" to="https://example.com/a?b=1&amp;c=2">https://example.com/a?b=1&amp;c=2</ref>.',
    );
    expect(hasLink).toBe(true);
    expect(Mml.flatten(body)).toBe('source https://example.com/a?b=1&c=2 (example.com).');
  });

  it('a non-web scheme is never a reference', async () => {
    const { body, hasLink } = await stampOk('javascript:alert(1) ftp://x.org', { policy: 'spoiler' });
    expect(body).not.toContain('<ref');
    expect(hasLink).toBe(false);
  });

  it('code is opaque: an author can show the syntax', async () => {
    const { body } = await stampOk('`[[Votes Act]]` and `https://example.com`', {
      policy: 'spoiler',
      resolveReference: lookups({ 'Votes Act': votes }),
    });
    expect(body).not.toContain('<ref');
  });

  it('a typed <ref> or <link> is text under both stamped policies (drive 9)', async () => {
    for (const policy of ['spoiler', 'rich'] as const) {
      const { body } = await stampOk('<ref kind="web" to="javascript:x">a</ref> <link href="mudcmd:give all">b</link>', { policy });
      expect(body).not.toMatch(/<ref|<link/);
      expect(body).toContain('&lt;ref');
      expect(body).toContain('&lt;link');
    }
  });

  it('a title naming two kinds refuses the line with the asking-which facts', async () => {
    const answer = await raw().stamp('see [[Votes Act]]', {
      policy: 'spoiler',
      resolveReference: async () => ({
        found: 'many',
        choices: [
          { words: 'the wiki page', write: '[[wiki:Votes Act]]' },
          { words: 'the law', write: '[[law:votes-act]]' },
        ],
      }),
    });
    expect(answer).toEqual({
      ok: false,
      reason: 'reference-ambiguous',
      facts: { title: 'Votes Act', choices: 'the wiki page, the law', writes: '[[wiki:Votes Act]] or [[law:votes-act]]' },
    });
  });
});

describe('⭐ mentions (forums W3, D7): a person, by identity path, stamped at write', () => {
  const REMY = '/platform/agent/Avatar/remy';
  const people = (map: Record<string, MentionLookup>) => async (word: string): Promise<MentionLookup> =>
    map[word] ?? { found: 'none' };

  it('a known @name becomes <mention who>, the label frozen as typed; an unknown one stays text', async () => {
    for (const policy of ['spoiler', 'rich'] as const) {
      const { body, mentions } = await stampOk('agreed @Remy, ask @Zed', {
        policy,
        resolveMention: people({ Remy: { found: 'one', who: REMY } }),
      });
      expect(body).toContain(`<mention who="${REMY}">@Remy</mention>`);
      expect(body).toContain('ask @Zed');
      expect(mentions).toEqual([REMY]);
    }
  });

  it('an @ after a letter is no mention, and code is opaque', async () => {
    const { body, mentions } = await stampOk('mail a@Remy.org and `@Remy`', {
      policy: 'spoiler',
      resolveMention: people({ Remy: { found: 'one', who: REMY } }),
    });
    expect(body).not.toContain('<mention');
    expect(mentions).toEqual([]);
  });

  it('@here and @channel are not people: they come back as mass, the text unchanged', async () => {
    const here = await stampOk('@here vote now', { policy: 'spoiler', resolveMention: people({}) });
    expect(here.mass).toBe('here');
    expect(here.body).toContain('@here vote now');
    const both = await stampOk('@here and @channel', { policy: 'spoiler' });
    expect(both.mass).toBe('channel');
  });

  it('two people of one name refuse the line, asking which', async () => {
    const answer = await raw().stamp('chat @Re', {
      policy: 'spoiler',
      resolveMention: async () => ({
        found: 'many',
        choices: [
          { words: 'Remy (the Floor)', write: '@Remy' },
          { words: 'Reese (Help)', write: '@Reese' },
        ],
      }),
    });
    expect(answer).toEqual({
      ok: false,
      reason: 'mention-ambiguous',
      facts: { word: 'Re', choices: 'Remy (the Floor), Reese (Help)', writes: '@Remy or @Reese' },
    });
  });

  it('a pick nobody the writer knows refuses the line (P3)', async () => {
    const answer = await raw().stamp('hi @Zed', { policy: 'rich', resolveMention: async () => ({ found: 'unknown' }) });
    expect(answer).toEqual({ ok: false, reason: 'mention-unknown', facts: { word: 'Zed' } });
  });

  it('a typed <mention> is text under both policies (drive 9)', async () => {
    for (const policy of ['spoiler', 'rich'] as const) {
      const { body } = await stampOk(`<mention who="${REMY}">@x</mention>`, { policy });
      expect(body).not.toContain('<mention');
    }
  });
});

describe('⭐ embeds (owner, after W8/W9): `{{kind:target}}` on a line of its own, rich only', () => {
  const placed = async (kind: string, target: string): Promise<import('../../api/mml').MmlNode | null> =>
    target === 'nowhere/1' ? null : { kind: 'tag', tag: kind, attrs: { at: target }, children: [] };

  it('a line that is one embed becomes the tag the resolver names; the lines around it stay', async () => {
    const { body } = await stampOk('Read this:\n\n{{law:votes-act/4.2}}\n\nthen vote:\n{{poll:/compact/executive/show/polls/3}}', {
      policy: 'rich',
      resolveEmbed: placed,
    });
    expect(body).toBe(
      'Read this:\n\n<law at="votes-act/4.2"></law>\n\nthen vote:\n<poll at="/compact/executive/show/polls/3"></poll>',
    );
  });

  it('an embed with other words on its line, in a list, or one the resolver names nothing for, stays as typed', async () => {
    const { body } = await stampOk('see {{help:chat}} here\n- {{help:chat}}\n{{law:nowhere/1}}\n{{wiki:x}}', {
      policy: 'rich',
      resolveEmbed: placed,
    });
    expect(body).not.toMatch(/<help|<law|<wiki/);
    expect(body).toContain('see {{help:chat}} here');
    expect(body).toContain('{{law:nowhere/1}}');
  });

  it('only a rich body places one; a typed <law>/<poll>/<help> is text', async () => {
    const chat = await stampOk('{{help:chat}}', { policy: 'spoiler', resolveEmbed: placed });
    expect(chat.body).toBe('{{help:chat}}');
    const typed = await stampOk('<law path="/x" provision="1"/>\n<poll path="/p"></poll>\n<help id="command.look"/>', {
      policy: 'rich',
      resolveEmbed: placed,
    });
    expect(typed.body).not.toMatch(/<law|<poll|<help/);
    expect(typed.body).toContain('&lt;law');
  });
});

describe('⭐ the `none` stamp (a bill’s provision line, owner after W8/W9): links and mentions only', () => {
  it('no markup is made and none typed survives; [[…]] and @name are stamped', async () => {
    const { body, mentions } = await stampOk('# Under **[[votes]]**, @Remy chairs <link href="mudcmd:quit">x</link> & so on', {
      policy: 'none',
      resolveReference: async (t) =>
        t === 'votes' ? { found: 'one', ref: new Reference('law', '/compact/legislature/floor/votes-act', 'votes') } : { found: 'none' },
      resolveMention: async (w) => (w === 'Remy' ? { found: 'one', who: '/platform/agent/Avatar/remy' } : { found: 'none' }),
    });
    expect(body).toBe(
      '# Under **<ref kind="law" to="/compact/legislature/floor/votes-act">votes</ref>**, ' +
        '<mention who="/platform/agent/Avatar/remy">@Remy</mention> chairs &lt;link href=&quot;mudcmd:quit&quot;&gt;x&lt;/link&gt; &amp; so on',
    );
    expect(mentions).toEqual(['/platform/agent/Avatar/remy']);
  });
});
