/**
 * How `read` words a book (religion W2): the approved lines, word for word —
 * a written page, a described one, a missing one, a torn one, a language the
 * reader does not know — the contents list, and the hint an unquoted name of
 * two words still gets.
 */
import '../../../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReadController from '../ReadController';
import type { CommandContext } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { StuffApi } from '../../../../../api/stuff';
import { TestHarnessApi } from '../../../../../api/test-harness';
import type { ReadAsk, Reading } from '../../../../../lib/description/Readable';
import type { TextBody } from '../../../../../lib/document/Text';
import { makeStuff } from '../../../../../lib/security/__tests__/test-setup';
import { MarkedMixin } from '../../../../../lib/description/Marked';
import Good from '../../../../../lib/stuff/Good';
import Book from '../../../../thing/Book';

class Sign extends MarkedMixin(Good) {}

let said: string[];
let notes: Array<Record<string, unknown>>;
let asked: ReadAsk | undefined;

beforeEach(() => {
  [said, notes, asked] = [[], [], undefined];
  const scene = {
    topic: () => scene, toPeers: () => scene, send: () => undefined,
    toSelf: (line: Mml) => (said.push(line.toString()), scene),
  };
  vi.spyOn(MessageApi, 'scene').mockReturnValue(scene as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

async function type(model: Record<string, unknown>, facts: Reading | null): Promise<string[]> {
  const book = makeStuff(() => new Book());
  book.setShortDescription('notebook');
  vi.spyOn(Book.prototype, 'readFor').mockImplementation(async (_v, ask) => {
    asked = ask;
    return { ok: true, facts: facts! };
  });
  const reader = makeStuff(() => new Good());
  const context = {
    commandGiver: reader,
    note: (n: Record<string, unknown>) => notes.push(n),
    refuse: (r: { reason: string; facts?: unknown }) => said.push(`<${r.reason} ${JSON.stringify(r.facts)}>`),
  } as unknown as CommandContext;
  const target = facts === null ? { stuff: null, raw: 'city' } : { stuff: book, raw: 'jeruel' };
  await TestHarnessApi.actAs(reader as never, () => makeStuff(() => new ReadController()).execute({ target, ...model } as never, context));
  return said;
}

const page = (label: string, n: number | null, body: TextBody, title = 'The Book of Jeruel'): Reading =>
  ({ kind: 'page', page: { title, label, page: n, pages: 1180, body }, stands: null, device: null, taught: null });

describe('⭐ a page, in the approved words', () => {
  it('written: the title, the part and the page, then a line to a verse', async () => {
    const lines = [{ id: '1', text: 'A man named Reuben.' }, { id: '2', text: null }, { id: '3', text: 'A roof.' }];
    expect(await type({}, page('The Judges, chapter 7', 381, { kind: 'lines', lines, numbered: true }))).toEqual([
      'The Book of Jeruel · The Judges, chapter 7 · page 381 of 1,180\n1 A man named Reuben.\n3 A roof.',
    ]);
  });

  it('described, and missing: headed by the part alone, in italic, no numbers', async () => {
    await type({}, page('The Kings, chapter 1', 398, { kind: 'described', text: 'The names of everyone.' }));
    await type({}, page('The Wandering, chapter 6', null, { kind: 'missing', note: 'This chapter was eaten.' }));
    expect(said).toEqual([
      `The Kings, chapter 1 · page 398 of 1,180\n${Mml.em('The names of everyone.').toString()}`,
      `The Wandering, chapter 6\n${Mml.em('This chapter was eaten.').toString()}`,
    ]);
  });

  it('torn: the stub and nothing else', async () => {
    expect(await type({}, page('The Kings, chapter 14', 412, { kind: 'torn' }))).toEqual([
      'Page 412 of 1,180 has been torn out; a stub of it is left at the spine.',
    ]);
  });

  it('closed: the title and the page, then the row that names the language', async () => {
    expect(await type({}, page('', 1, { kind: 'closed', language: 'the hold tongue' }, 'The Count of the Fourth Hall'))).toEqual([
      'The Count of the Fourth Hall · page 1 of 1,180',
      '<language-closed {"language":"the hold tongue"}>',
    ]);
  });

  it('contents: a line to a part, a missing one said to be', async () => {
    const at = { at: '', depth: 1, turn: 0 };
    const [out] = await type({ contents: true }, {
      kind: 'contents', title: 'The Constitution', pages: 12, entries: [
        { ...at, id: 'II', label: 'article II', title: 'The Houses', state: 'written', page: 3 },
        { ...at, id: '3', label: 'article III', title: null, state: 'described', page: 5 },
        { ...at, id: 'x', label: 'The Schedule', title: 'The Schedule', state: 'missing', page: 12 },
      ],
    });
    expect(asked).toEqual({ contents: true });
    expect(out).toBe(
      `The Constitution · 12 pages\narticle II · The Houses · page 3\n${Mml.em('article III · page 5').toString()}\nThe Schedule · missing`,
    );
  });

  it('what was typed is handed on, unread', async () => {
    const blank = page('', 1, { kind: 'blank' });
    await type({ place: 'kings 14:3' }, blank);
    expect(asked).toEqual({ place: 'kings 14:3' });
    await type({ next: true }, blank);
    expect(asked).toEqual({ turn: 'next' });
    await type({ back: true }, blank);
    expect(asked).toEqual({ turn: 'back' });
    await type({}, blank);
    expect(asked).toBeUndefined();
  });
});

describe('⭐ a name of two words nobody quoted', () => {
  it('is told how to quote it, as it always was', async () => {
    expect(await type({ place: 'directory' }, null)).toEqual([]);
    const quoted = 'read "city directory"';
    expect(notes).toEqual([{ kind: 'command-rejected', reason: 'bind-failed', detail: quoted, suggestion: quoted }]);
  });

  it('and so is one whose first word found the thing: the rest was its name, not a place in it', async () => {
    const sign = makeStuff(() => new Sign());
    sign.setKeywords(['board', 'tally board']);
    const target = { stuff: sign, raw: 'tally' };
    const quoted = 'read "tally board"';
    await type({ target, place: 'board' }, null);
    expect([said, notes]).toEqual([[], [{ kind: 'command-rejected', reason: 'bind-failed', detail: quoted, suggestion: quoted }]]);
    await type({ target, place: 'chapter 3' }, null);
    expect(said.join()).toMatch(/has no pages to turn to\.$/);
  });

  it('a page of something that is not here is not a name', async () => {
    expect(await type({ place: 'page 3' }, null)).toEqual(["You don't see any 'city' to read."]);
  });
});
