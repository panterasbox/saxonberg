/**
 * What `read` says of everything that is not a book, pinned line for line
 * before the protocol widened from a page number to an ask (religion W2,
 * census 1): a sign, a sheet, a handwritten and a printed one, the tally
 * board, a screen, a ledger. Books changed; these did not.
 */
import '../../../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReadController from '../ReadController';
import type { CommandContext } from '../../../../../api/command';
import { DocumentApi } from '../../../../../api/document';
import { Mml } from '../../../../../api/mml';
import { MessageApi } from '../../../../../api/message';
import { PerceptionApi } from '../../../../../api/perception';
import { StuffApi } from '../../../../../api/stuff';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { CultureApi } from '../../../../../api/culture';
import { makeStuff, makeStuffAtPath } from '../../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { MarkedMixin } from '../../../../../lib/description/Marked';
import Good from '../../../../../lib/stuff/Good';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import RegisterBook from '../../../../thing/RegisterBook';
import Screen from '../../../../thing/Screen';
import Sheet from '../../../../thing/Sheet';

class Sign extends MarkedMixin(Good) {}

const TALLY = '/culture/_read/scripts/tally';
const PRINTED = '/x/feed/r1/editions/abc';

let said: string[];
let reader: Stuff;

beforeEach(() => {
  installV1QuantityMarshallers();
  said = [];
  const scene = {
    topic: () => scene,
    toPeers: () => scene,
    toSelf: (line: Mml) => (said.push(Mml.stripTags(line.toString())), scene),
    send: () => undefined,
  };
  vi.spyOn(MessageApi, 'scene').mockReturnValue(scene as never);
  vi.spyOn(PerceptionApi, 'canMakeOutMarks').mockReturnValue(true);
  vi.spyOn(DocumentApi, 'pagesOf').mockImplementation(async (path) =>
    path === PRINTED ? { title: 'Prices', pages: ['PRICES UP', 'Wheat is dear.'] } : null,
  );
  reader = makeStuffAtPath(() => new Good(), '/platform/agent/Avatar/ann');
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

function named<T extends Good>(make: () => T, name: string): T {
  const s = makeStuff(make);
  s.setShortDescription(name);
  return s;
}

/** `read` of a thing as bound: the lines, and any refusal passed on wordless. */
async function read(target: Stuff, extra: Record<string, unknown> = {}): Promise<string[]> {
  said = [];
  const context = {
    commandGiver: reader,
    note: () => undefined,
    refuse: (r: { reason: string }) => said.push(`<${r.reason}>`),
  } as unknown as CommandContext;
  const controller = makeStuff(() => new ReadController());
  await TestHarnessApi.actAs(reader as never, () =>
    controller.execute({ target: { stuff: target, raw: 'it' }, ...extra } as never, context),
  );
  return said;
}

describe('⭐ every written thing that is not a book reads as it did', () => {
  it('a sign: its words, its maker, and a blank one', async () => {
    const s = named(() => new Sign(), 'sign');
    expect(await read(s)).toEqual(['A sign is blank.']);
    s.setMarkText('Mind the step.');
    expect(await read(s)).toEqual(['A sign reads: Mind the step.']);
    s.setMarkDevice('/platform/agent/Avatar/ann');
    expect(await read(s)).toEqual(['A sign reads: Mind the step. It bears your own mark.']);
  });

  it('a sign in the dark, and one asked for a page', async () => {
    const s = named(() => new Sign(), 'sign');
    s.setMarkText('Mind the step.');
    expect(await read(s, ASKED)).toEqual(['A sign has no pages to turn to.']);
    vi.spyOn(PerceptionApi, 'canMakeOutMarks').mockReturnValue(false);
    expect(await read(s)).toEqual(['There is writing on a sign, but you cannot make out a word of it in this light.']);
  });

  it('a handwritten sheet, a printed one, and a printed page past its edition', async () => {
    const hand = named(() => new Sheet(), 'sheet');
    hand.takePassages([{ text: 'noon', hand: '/platform/agent/Avatar/ann' }, { text: 'no', hand: '/platform/agent/Avatar/bob' }], 0);
    expect(await read(hand)).toEqual(['A sheet reads: (in your hand) noon / (in a hand you do not know) no']);
    const printed = named(() => new Sheet(), 'sheet');
    printed.bindTo(PRINTED, 1);
    expect(await read(printed)).toEqual(['A sheet reads: Wheat is dear.']);
    printed.bindTo(PRINTED, 9);
    expect(await read(printed)).toEqual(['A sheet is blank.']);
  });

  it('the tally board: a script the reader cannot read is refused by its row', async () => {
    const board = named(() => new Sign(), 'tally board');
    board.setMarkText('The count is true.');
    CultureApi.scripts().remember(TALLY, CultureApi.scripts().parse({ name: 'tally', described: 'carved tally script' }, TALLY));
    await board.setMarkScript(TALLY);
    expect(await read(board)).toEqual(['<script-named>']);
  });

  it('a screen: dark, lit, and showing a document', async () => {
    const screen = named(() => new Screen(), 'screen');
    expect(await read(screen)).toEqual(['A screen is dark.']);
    screen.show({ kind: 'prose', body: Mml.text('Gate 4, noon.') });
    expect(await read(screen)).toEqual(['A screen reads: Gate 4, noon.']);
    expect(await read(screen, ASKED)).toEqual(['A screen reads: Gate 4, noon.']);
    vi.spyOn(DocumentApi, 'shownOn').mockResolvedValue({
      doc: { getData: () => ({}) }, pages: { title: 'Prices', pages: ['PRICES UP', 'Wheat is dear.'] },
    } as never);
    screen.show({ kind: 'document', path: '/x/feed/r1', title: 'Prices' });
    expect(await read(screen)).toEqual(['A screen reads: PRICES UP\n\nWheat is dear.']);
  });

  it('a ledger: one line to a record, and nothing entered', async () => {
    const book = named(() => new RegisterBook(), 'ledger');
    book.setRegisterPrefix('/x/feed');
    book.setRegisterTitle('the Gazette');
    const list = vi.spyOn(DocumentApi, 'list').mockResolvedValue([]);
    expect(await read(book)).toEqual(['A ledger reads: The Gazette. Nothing is entered.']);
    list.mockResolvedValue([{ getKind: () => 'release', getPath: () => '/x/feed/r1', getData: () => ({}) }] as never);
    expect(await read(book)).toEqual(['A ledger reads: The Gazette. release r1: a paper.']);
  });

  it('nothing by that name', async () => {
    expect(await read(null as never)).toEqual(["You don't see any 'it' to read."]);
  });
});

/** What the view binds when more than the thing is typed. */
const ASKED = { place: 'page 3' };
