/**
 * ⭐ The spike (forums D22): every markdown input of the server's
 * `mml.longform.test.ts` that the `rich` policy admits round-trips
 * markdown → editor document → markdown **byte for byte**, through the
 * real schema both chromes share. If this cannot pass, the editor engine
 * is the wrong one — the plan's stop condition, not something to work
 * around.
 *
 * Left out, and why: `[X](mudcmd:…)` (rich strips a `mud*:` link, D2) and
 * the component / illegal tag names (`<composition …/>`, `<../evil>`,
 * `<SCRIPT>`…) — `rich` escapes those, so they are not inputs it admits.
 */

import { describe, it, expect } from 'vitest';
import { getSchema } from '@tiptap/core';
import { editorExtensions } from '../extensions';
import { parseMarkdown, serializeMarkdown, picksOf } from '../markdown';

const schema = getSchema(editorExtensions());

function roundTrip(md: string): string {
  const doc = schema.nodeFromJSON(parseMarkdown(md));
  doc.check();
  return serializeMarkdown(doc);
}

/** The longform test's article inputs that `rich` admits, in its order. */
const ROWS: readonly string[] = [
  // headings
  '# Title',
  '## Uses',
  '### Detail',
  '#### too deep',
  '## Uses {#uses}',
  '## Working Oak {#working}',
  '## What It Is Good For {#uses}',
  '## The **hard** part',
  // nested lists
  '- one\n  - inner\n- two',
  '- a\n  - b\n    - c',
  '- bullet\n  1. first\n  2. second',
  '- one\n- two',
  // tables
  '| Property | Value |\n| --- | --- |\n| Density | 0.75 |',
  '| a | b |\n| c | d |',
  '| a |\n| :---: |\n| b |',
  '| **bold** |',
  '| a |\n> quoted',
  // mid-line inline
  'text `code` more',
  'a **b** c',
  // the passthrough
  'a <spoiler level="2">x</spoiler> b',
  '<spoiler level="1">the **big** twist</spoiler>',
  'a < b and c > d',
  'if x<y then',
  '<3',
  'a <spoiler level="2" b',
  'write `<spoiler level="1">`',
  // what driving it found
  'renders red. **That is not an\nerror.** It grows.',
  'prose\n- one\n- two',
  '| a |\n| --- |\n| `x` |',
  '## the `wiki` verb',
  'the CS3 signal',
  'write `` `code` `` here',
  '`a`, `` `b` ``, `c`',
  // the policy table's `rich` rows
  '<spoiler level="1">x</spoiler>',
  '<strong>x</strong>',
  '# Heading',
];

describe('the spike — markdown → doc → markdown is byte-stable (D22)', () => {
  it.each(ROWS)('%j', (md) => {
    expect(roundTrip(md)).toBe(md);
  });
});

describe('what the editor makes of the dialect', () => {
  const docOf = (md: string) => schema.nodeFromJSON(parseMarkdown(md));

  it('reads structure, not text: a heading, a nested list, a table, a spoiler', () => {
    expect(docOf('## Uses {#uses}').firstChild?.attrs).toMatchObject({ level: 2, anchor: 'uses' });
    expect(docOf('- a\n  - b').firstChild?.type.name).toBe('bulletList');
    const table = docOf('| A |\n| --- |\n| b |').firstChild!;
    expect(table.type.name).toBe('table');
    expect(table.firstChild?.firstChild?.type.name).toBe('tableHeader');
    const spoiler = docOf('<spoiler level="2">x</spoiler>').firstChild!.firstChild!;
    expect(spoiler.marks.map((m) => `${m.type.name}:${String(m.attrs.level)}`)).toEqual(['spoiler:2']);
  });

  it('keeps a typed @word and [[title]] as text — the server stamps them', () => {
    const p = docOf('hi @Remy see [[Votes Act]]').firstChild!;
    expect(p.childCount).toBe(1);
    expect(p.textContent).toBe('hi @Remy see [[Votes Act]]');
  });

  it('writes a picked mention as @word and a picked reference in brackets, and lists the picks', () => {
    const doc = schema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'agreed ' },
            { type: 'mention', attrs: { id: '/platform/agent/Avatar/p1', label: 'Remy' } },
            { type: 'text', text: ' see ' },
            { type: 'reference', attrs: { write: 'law:votes-act', label: 'Votes Act' } },
          ],
        },
      ],
    });
    expect(serializeMarkdown(doc)).toBe('agreed @Remy see [[law:votes-act]]');
    expect(picksOf(doc)).toEqual([{ word: 'Remy', who: '/platform/agent/Avatar/p1' }]);
  });

  it('parts blocks the author made by one blank line', () => {
    const doc = schema.nodeFromJSON({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Plan' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'weekly' }] },
      ],
    });
    expect(serializeMarkdown(doc)).toBe('## Plan\n\nweekly');
  });

  it('keeps nested marks open: *a **b** c*', () => {
    expect(roundTrip('*a **b** c*')).toBe('*a **b** c*');
    expect(roundTrip('**a `b` c**')).toBe('**a `b` c**');
    expect(roundTrip('_x_ and ~~y~~')).toBe('_x_ and ~~y~~');
  });

  it('round-trips blank lines, a fenced block and a quote of two paragraphs', () => {
    for (const md of ['a\n\nb', 'a\n\n\nb', '```\ncode\n```', 'x\n```\ny\n```', '> a\n>\n> b']) {
      expect(roundTrip(md)).toBe(md);
    }
  });
});
