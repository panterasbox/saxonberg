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
import { CardApi } from '../../../../../api/card';
import { MqlApi } from '../../../../../api/mql';
import { CommandApi } from '../../../../../api/command';
import type { TextPageFrame } from '@saxonberg/types';
import { StuffApi } from '../../../../../api/stuff';
import { TestHarnessApi } from '../../../../../api/test-harness';
import type { ReadAsk, Reading } from '../../../../../lib/description/Readable';
import type { TextBody, TextPage } from '../../../../../lib/document/Text';
import { makeStuff } from '../../../../../lib/security/__tests__/test-setup';
import { MarkedMixin } from '../../../../../lib/description/Marked';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import Good from '../../../../../lib/stuff/Good';
import { TextStanding } from '../../../../../lib/document/Text';
import { DefaultCalendar } from '../../../../../lib/time/DefaultCalendar';
import Book from '../../../../thing/Book';

class Sign extends MarkedMixin(Good) {}
class Reader extends CommandGiverMixin(Good) {}

let said: string[];
let notes: Array<Record<string, unknown>>;
let asked: ReadAsk | undefined;
/** The page each read sent to the card. */
let sent: TextPageFrame[];

beforeEach(() => {
  [said, notes, asked, sent] = [[], [], undefined, []];
  vi.spyOn(CardApi, 'open').mockImplementation((_context, _id, opts) => {
    sent.push((opts!.payload as { page: TextPageFrame }).page);
    return 'card';
  });
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) =>
    ({ line: Mml.text(`<${code} ${Object.values(facts).join(' ')}>`), topic: 't' }),
  );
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
  const reader = makeStuff(() => new Reader());
  const context = {
    commandGiver: reader,
    note: (n: Record<string, unknown>) => notes.push(n),
    refuse: (r: { reason: string; facts?: unknown }) => said.push(`<${r.reason} ${JSON.stringify(r.facts)}>`),
  } as unknown as CommandContext;
  const target = facts === null ? { stuff: null, raw: 'city' } : { stuff: book, raw: 'jeruel' };
  await TestHarnessApi.actAs(reader as never, () => makeStuff(() => new ReadController()).execute({ target, ...model } as never, context));
  return said;
}

const page = (label: string, n: number | null, body: TextBody, title = 'The Book of Jeruel', over: Partial<TextPage> = {}): Reading => ({
  kind: 'page',
  page: {
    title, label, heading: label === '' ? [] : label.split(', '), called: null, page: n, pages: 1180, body, line: null,
    copy: { printedAtS: 0 }, offers: { back: true, next: true, contents: true, find: false }, ...over,
  },
  stands: null, device: null, taught: null,
});

describe('⭐ a page, in the approved words', () => {
  it('written: the title, the part and the page, then a line to a verse', async () => {
    const lines = [{ id: '1', text: 'A man named Reuben.' }, { id: '2', text: null }, { id: '3', text: 'A roof.' }];
    expect(await type({}, page('The Judges, chapter 7', 381, { kind: 'lines', lines, numbered: true }))).toEqual([
      'The Book of Jeruel · The Judges, chapter 7 · page 381 of 1,180\n1 A man named Reuben.\n3 A roof.',
    ]);
  });

  it("⭐ a numbered part's own title is under its heading, and a line of verse keeps its break", async () => {
    const lines = [{ id: '1', text: 'I used to go up in the dark,\ncounting my steps.' }];
    expect(await type({}, page('The Psalms, psalm 14', 9, { kind: 'lines', lines, numbered: true }, undefined, { called: 'A song for the way up.' }))).toEqual([
      `The Book of Jeruel · The Psalms, psalm 14 · page 9 of 1,180\n${Mml.em('A song for the way up.').toString()}\n1 I used to go up in the dark,\ncounting my steps.`,
    ]);
    expect(sent[0]).toMatchObject({ called: 'A song for the way up.' });
  });

  it('words set apart are in italic, in the transcript and on the card', async () => {
    const runs = [{ text: 'They kept this: ', em: false }, { text: 'Give your reasons.', em: true }];
    const line = { id: '26', text: 'They kept this: Give your reasons.', runs };
    expect(await type({}, page('The Judges, chapter 9', 9, { kind: 'lines', lines: [line], numbered: true }))).toEqual([
      `The Book of Jeruel · The Judges, chapter 9 · page 9 of 1,180\n26 They kept this: ${Mml.em('Give your reasons.').toString()}`,
    ]);
    expect(sent[0]).toMatchObject({ body: { lines: [line] } });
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
      kind: 'contents', title: 'The Constitution', pages: 12, here: '', copy: 'live', entries: [
        { ...at, id: 'II', label: 'article II', name: 'article II', listed: 'article II', typed: 'II', title: 'The Houses', state: 'written', page: 3 },
        { ...at, id: '3', label: 'article III', name: 'article III', listed: 'article III', typed: '3', title: null, state: 'described', page: 5 },
        { ...at, id: 'x', label: 'The Schedule', name: 'The Schedule', listed: 'The Schedule', typed: 'x', title: 'The Schedule', state: 'missing', page: 12 },
      ],
    });
    expect(asked).toEqual({ contents: true });
    expect(out).toBe(
      `The Constitution · 12 pages\narticle II · The Houses · page 3\n${Mml.em('article III · page 5').toString()}\nThe Schedule · missing`,
    );
  });

  it('⭐ a Bible lists whole, and a line of ten thousand words set apart is read', async () => {
    const at = { at: '', depth: 1, turn: 0, id: '1', name: 'x', typed: '1', title: null, state: 'written' as const, page: 1 };
    const [out] = await type({ contents: true }, {
      kind: 'contents', title: 'All of it', pages: 1266, here: '', copy: 'live',
      entries: Array.from({ length: 5000 }, (_, i) => ({ ...at, label: `part ${i}`, listed: `part ${i}` })),
    });
    expect(out!.split('\n')).toHaveLength(5001);
    said.length = 0;
    const runs = Array.from({ length: 10_000 }, (_, i) => ({ text: i % 2 === 0 ? 'a' : ' ', em: i % 2 === 0 }));
    const [line] = await type({}, page('', 1, { kind: 'lines', lines: [{ id: '1', text: runs.map((r) => r.text).join(''), runs }], numbered: true }));
    expect(Mml.stripTags(line!)).toHaveLength(10_000 + 'The Book of Jeruel · page 1 of 1,180\n1 '.length);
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

describe('⭐ the page the card is sent', () => {
  const LINES: TextBody = { kind: 'lines', numbered: true, lines: [{ id: '1', text: 'A coat.' }, { id: '2', text: null }, { id: '3', text: 'A crown.' }] };

  it('carries what is on it, how old it is, and the whole of every command its buttons send', async () => {
    await type({}, page('The Kings, chapter 14', 412, LINES, undefined, { line: '3' }));
    expect(sent[0]).toEqual({
      title: 'The Book of Jeruel', heading: ['The Kings', 'chapter 14'], called: null, page: 412, pages: 1180,
      body: { kind: 'lines', numbered: true, marked: '3', lines: [{ id: '1', text: 'A coat.' }, { id: '3', text: 'A crown.' }] },
      footer: `printed 1 ${DefaultCalendar.singleton().monthNames[0]}`,
      commands: { again: 'read jeruel', page: null, back: 'read jeruel --back', next: 'read jeruel --next', contents: 'read jeruel --contents', find: null },
    });
  });

  it('at an end, or in a book with nothing to list, brings no command for what is not there', async () => {
    await type({}, page('', 2, LINES, 'Before You Drink It', { offers: { back: true, next: false, contents: false, find: false } }));
    expect(sent[0]!.commands).toMatchObject({ next: null, contents: null, find: null });
  });

  it("each hand is apart, and the transcript's line is the one it always was", async () => {
    const hands = [{ whose: 'your hand', passages: ['noon', 'and after'] }, { whose: "Hester's hand", passages: ['no'] }];
    const [line] = await type({}, page('', 3, { kind: 'hands', hands }, 'A notebook', { copy: 'handwritten' }));
    expect(line).toBe("A notebook · page 3 of 1,180\n(in your hand) noon / and after / (in Hester's hand) no");
    expect(sent[0]).toMatchObject({ body: { kind: 'hands', hands }, footer: '' });
  });

  it('torn, blank and closed pages are a line that says so', async () => {
    await type({}, page('The Kings, chapter 14', 412, { kind: 'torn' }));
    await type({}, page('', 4, { kind: 'blank' }));
    await type({}, page('', 1, { kind: 'closed', language: 'the hold tongue' }));
    expect(sent.map((p) => p.body)).toEqual([
      { kind: 'torn', line: 'Page 412 of 1,180 has been torn out; a stub of it is left at the spine.' },
      { kind: 'blank', line: 'A notebook is blank.' },
      { kind: 'closed', line: '<language-closed the hold tongue>' },
    ]);
  });

  it('⛔ where the page stands in the text is never in it', async () => {
    const stands = new TextStanding('/x/texts/count', 'lumarbrik', '1', { turn: 0, page: 1 });
    await type({}, { ...page('', 1, { kind: 'closed', language: 'the hold tongue' }), stands } as Reading);
    expect(JSON.stringify(sent)).not.toMatch(/lumarbrik|texts\/count/);
  });

  it('contents: a row to a part, and the command that opens each', async () => {
    const at = { turn: 0, page: 3 };
    const [said] = await type({ contents: true }, {
      kind: 'contents', title: 'The Book of Jeruel', pages: 1180, here: 'the-kings/14', copy: { printedAtS: 0 }, entries: [
        { ...at, at: 'the-kings', id: 'the-kings', label: 'The Kings', name: 'The Kings', listed: 'The Kings', typed: 'the kings', title: 'The Kings', depth: 1, state: 'written' },
        { ...at, at: 'the-kings/14', id: '14', label: 'The Kings, chapter 14', name: 'chapter 14', listed: 'The Kings, chapter 14', typed: 'the kings 14', title: null, depth: 2, state: 'written' },
        { ...at, at: 'the-kings/15', id: '15', label: 'The Kings, chapter 15', name: 'chapter 15', listed: 'The Kings, chapter 15', typed: 'the kings 15', title: null, depth: 2, state: 'missing' },
        { ...at, at: 'the-kings/17', id: '17', label: 'The Kings, chapter 17', name: 'chapter 17', listed: 'The Kings, chapters 17 to 18', typed: 'the kings 17', title: null, depth: 2, state: 'described', page: 124 },
        { ...at, at: 'the-kings/18', id: '18', label: 'The Kings, chapter 18', name: 'chapter 18', listed: null, typed: 'the kings 18', title: null, depth: 2, state: 'described', page: 124 },
      ],
    });
    // ⭐ A described run is one line of the list, and every number of it a row of the page.
    expect(said!.split('\n').slice(1)).toEqual([
      'The Kings · page 3', 'The Kings, chapter 14 · page 3', 'The Kings, chapter 15 · missing', '<em>The Kings, chapters 17 to 18 · page 124</em>',
    ]);
    expect(sent[0]!.body).toMatchObject({ kind: 'contents', entries: [
      { name: 'The Kings', title: null, number: null, here: false, open: 'read jeruel the kings' },
      { name: 'chapter 14', number: '14', here: true, page: 3, open: 'read jeruel the kings 14' },
      { state: 'missing', page: null, open: 'read jeruel the kings 15' },
      { name: 'chapter 17', open: 'read jeruel the kings 17' },
      { name: 'chapter 18', open: 'read jeruel the kings 18' },
    ] });
    expect(sent[0]!.commands).toMatchObject({ page: 'read jeruel', again: 'read jeruel --contents', next: null, find: null });
  });

  it('the word it is asked for by: as typed, quoted when it is two; its own when it was clicked, unless that finds another', async () => {
    const book = makeStuff(() => new Book());
    book.setKeywords(['novel']);
    const reach = vi.spyOn(MqlApi, 'resolveMany').mockReturnValue({ stuff: [book] } as never);
    await type({ target: { stuff: book, raw: 'low water' } }, page('', 1, LINES));
    await type({ target: { stuff: book, raw: '$focus' } }, page('', 1, LINES));
    await type({ target: { stuff: book, raw: `#${book.stuffId}` } }, page('', 1, LINES));
    reach.mockReturnValue({ stuff: [book, makeStuff(() => new Book())] } as never);
    await type({ target: { stuff: book, raw: `#${book.stuffId}` } }, page('', 1, LINES));
    expect(sent.map((p) => p.commands.next)).toEqual([
      'read "low water" --next', 'read novel --next', 'read novel --next', `read #${book.stuffId} --next`,
    ]);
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
