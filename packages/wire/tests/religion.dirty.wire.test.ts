/**
 * Religion — the blocking drive (docs/requirements/religion-requirements.md
 * § The drive), one pending step per row until the wave that makes it work
 * drives it. A step's number is the requirements' own.
 *
 * ⚠ `it.todo` on purpose: a pending step is counted by every run and claims
 * nothing. The wave that lands a step replaces its line, and none is deleted.
 */

import { afterAll, beforeAll, describe as suite, expect, it } from 'vitest';
import {
  APPROACH,
  EXITS,
  LIBRARY,
  NOTEBOOK,
  PLAZA,
  Session,
  declareFile,
  dress,
  forceDocument,
  fundedAccount,
  hand,
  plain,
  restartWorld,
  stage,
  uniqueHandle,
  storedRows,
} from '../src/harness';

declareFile({
  file: 'religion.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'morality-commons', 'compact-law', 'cultures', 'panterasbox-lounge', 'trade-hospitality', 'trade-printing'],
  dirtyReason:
    'saves texts in homes (the purge takes a home with its person), writes over the testbed\'s daybook and stages thirty ' +
    'published tide tables; writes a chapter of Jeruel and takes it back, fills and empties its committee, turns the pages of the lounge\'s books and holds that room bright; carries off and tears the testbed ' +
    'library\'s pamphlet and writes in its notebook, turns the pages of the books on its shelf, posts jobs on the testbed\'s board, publishes a faith in the testbed, fills and empties the seat over the kit of tropes and two in ' +
    'the Office of the Prime Minister, edits a trope and puts it back, and restarts the world',
});

const URL_ = (): string => process.env.WIRE_SERVER_URL!;

/** Prose as a person reads it: no markup, and none of the space a tag leaves behind it. */
const flat = (said: string): string => plain(said).replace(/&quot;/g, '"').replace(/\s+/g, ' ').replace(/ ([,.])/g, '$1').trim();

/** One typed line and everything it said. */
async function say(s: Session, line: string): Promise<string> {
  await s.drainProse();
  const r = await s.cmd(line);
  return flat(`${await r.said()} ${await s.listen(600).catch(() => '')}`);
}

/** Dress somebody, and hear out the coat: its last line comes after the act is over, and would open their next answer. */
async function dressed(s: Session): Promise<void> {
  await dress(s);
  await s.listen(1_500).catch(() => '');
}

/** The CMS's answer to a person, by route. */
async function cms(s: Session, route: string, query: Record<string, string>): Promise<{ status: number; text: string }> {
  const res = await fetch(`${URL_()}/api/cms/${route}?${new URLSearchParams(query).toString()}`, { headers: { cookie: s.cookie } });
  return { status: res.status, text: await res.text() };
}

/** Save a document as a person does, through the CMS (which keeps the kind already there; a new one's is its folder's). */
async function save(s: Session, path: string, data: Record<string, unknown>, backend = 'document'): Promise<{ status: number; text: string }> {
  const { token } = JSON.parse((await cms(s, 'csrf', {})).text) as { token: string };
  const { version } = JSON.parse((await cms(s, 'stat', { backend, path })).text) as { version?: string };
  const res = await fetch(`${URL_()}/api/cms/write`, {
    method: 'POST',
    headers: { cookie: s.cookie, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend, path, body: JSON.stringify(data), version: version ?? 'new' }),
  });
  return { status: res.status, text: await res.text() };
}

suite('texts in the store (W1)', () => {
  let ana: Session;
  let ben: Session;
  let draft = '';
  beforeAll(async () => {
    ana = await Session.open(uniqueHandle('rel-ana'), { startLocation: '/world/testbed/place/yard' });
    ben = await Session.open(uniqueHandle('rel-ben'), { startLocation: '/world/testbed/place/yard' });
    draft = `/home/${ana.playerId}/texts/quietword`;
    const made = await save(ana, draft, { title: 'A Quiet Word', lines: ['nothing yet'] });
    expect(made.status, made.text).toBe(200);
  }, 180_000);
  afterAll(() => {
    ana?.close();
    ben?.close();
  });

  it('⭐ a draft in a home is its writer\'s alone: `cat`, `ls` and the CMS answer nobody else', async () => {
    const saved = await save(ana, draft, { title: 'A Quiet Word', keywords: ['quietword'], lines: ['the heron knows'] });
    expect(saved.status, saved.text).toBe(200);
    const kept = await say(ana, `cat ${draft}`);
    expect(kept).toContain('the heron knows');
    const refused = await say(ben, `cat ${draft}`);
    expect(refused).toMatch(/not public/);
    expect(refused).not.toContain('heron');
    expect(await say(ben, 'ls -R /home')).not.toContain('quietword');
    expect(await say(ana, 'ls -R /home')).toContain('quietword');
    const read = await cms(ben, 'read', { backend: 'document', path: draft });
    expect(read.status).toBeGreaterThanOrEqual(400);
    expect(read.text).not.toContain('heron');
    expect((await cms(ana, 'read', { backend: 'document', path: draft })).text).toContain('heron');
    expect((await cms(ben, 'search', { q: 'quietword' })).text).not.toContain(draft);
  }, 60_000);

  it('a text that does not read is refused at the save, by name', async () => {
    const bad = await save(ana, draft, { title: 'Bad', parts: [{ id: 2 }, { id: 1 }] });
    expect(bad.status).toBeGreaterThanOrEqual(400);
    expect(bad.text).toMatch(/numbers run upward/);
    expect(await say(ana, `cat ${draft}`)).toContain('the heron knows');
  }, 60_000);
});

const SHELF_LINE = 'A small bookshelf leans against the wall with two books on it.';
/** Who heads the faith: nobody, as shipped. */
const COMMITTEE = '/religion/jeruelism/groups/committee';
/**
 * Who holds that roll until the committee has somebody: the team of whichever
 * pack carries the faith, read off the title (it is to move when there is a realm for it).
 */
const teamOf = (roll: string): string => {
  const [parcel] = storedRows('parcels', { extent: roll }) as Array<{ owner?: { path?: string } }>;
  expect(parcel?.owner?.path, `who holds ${roll}`).toMatch(/^\//);
  return parcel!.owner!.path!;
};
/** A page of the Book of Jeruel, headed as the transcript heads it. */
const jeruel = (part: string, first = ''): RegExp => new RegExp(`^The Book of Jeruel · ${part} · page [\\d,]+ of [\\d,]+ ${first}`);

suite('the shelf in the main room, and the Book of Jeruel (W8, W9)', () => {
  let ana: Session;
  let ben: Session;
  const handles = { ana: uniqueHandle('rel-ana9'), ben: uniqueHandle('rel-ben9') };
  /** ⭐ With no place named, where everybody wakes: the room with the shelf in it. */
  const enter = (handle: string): Promise<Session> => Session.open(handle);
  beforeAll(async () => {
    ana = await enter(handles.ana);
    ben = await enter(handles.ben);
    // ⚠ Nobody is dressed for it: the lounge is warm, and a coat in there is a line about sweating.
  }, 240_000);
  afterAll(async () => {
    for (const s of [ana, ben]) s?.close();
  });

  it('1. a new player wakes and looks: the shelf is there, with two books', async () => {
    const room = await say(ana, 'look');
    expect(room).toContain(SHELF_LINE);
    expect(room.split(SHELF_LINE)).toHaveLength(2);
    expect(room).toMatch(/You also see: .*a small bookshelf/);
    const shelf = await say(ana, 'look shelf');
    expect(shelf).toContain('a copy of the Constitution');
    expect(shelf).toContain('a copy of the Book of Jeruel');
    expect(await ana.query('~reachable:bookshelf', { fields: ['displayName'] })).toHaveLength(1);
  }, 60_000);

  it('2. reads Jeruel from the shelf, opens the contents, goes to Crossing 2, turns to the next page', async () => {
    expect(await say(ana, 'read jeruel')).toMatch(jeruel('The Crossing, chapter 1', '1 In the beginning there was talking\\.'));
    const contents = await say(ana, 'read jeruel --contents');
    expect(contents).toMatch(/^The Book of Jeruel · [\d,]+ pages The Crossing · page 1 The Crossing, chapter 1 · page 1 The Crossing, chapter 2 · page \d+ /);
    expect(contents).toContain('The Wandering, chapter 6 · missing');
    expect(contents).toMatch(/The Kings, chapters 17 to 18 · page \d+/);
    expect(contents).toMatch(/The Names · page [\d,]+$/);
    // The page the list gives a chapter is the page it opens at.
    const at = /The Crossing, chapter 2 · page (\d+)/.exec(contents)![1]!;
    const second = await say(ana, 'read jeruel crossing 2');
    expect(second).toMatch(new RegExp(`^The Book of Jeruel · The Crossing, chapter 2 · page ${at} of `));
    const next = await say(ana, 'read jeruel --next');
    expect(next).toContain(`page ${Number(at) + 1} of `);
    expect(await say(ana, 'read jeruel kings 14')).toMatch(jeruel('The Kings, chapter 14', '1 There was a catfolk named Naaman who had a coat of wyvern hide\\.'));
    expect(await say(ana, 'read jeruel kings 40')).toContain('The Kings has 22 chapters.');
    expect(await say(ana, 'read jeruel leviticus')).toContain('There is no Leviticus in the Book of Jeruel.');
    expect(await say(ana, 'read jeruel page 2000')).toMatch(/^The Book of Jeruel has [\d,]+ pages\.$/);
    // The laws they kept are set apart, as they were approved.
    await say(ana, 'read jeruel signing 7');
    const leant = ana.allFrames().map((f) => f.body).join('\n');
    for (const law of ['If you see it, go.', 'Give your reasons.', 'Take your turn at the gate.']) expect(leant).toContain(`<em>${law}</em>`);
    // Its last page is the open book's, and a psalm is headed by what it is called.
    expect(await say(ana, 'read jeruel names')).toMatch(/^The Names · page ([\d,]+) of \1 This book is not finished\.$/);
    expect(await say(ana, 'read jeruel --next')).toContain('That is the last page.');
    expect(await say(ana, 'read jeruel psalm 14')).toMatch(jeruel('The Psalms, psalm 14', 'A song for the way up\\. Of Zebulun the halfling\\. For seven voices, or one hydra\\. 1 I used to go up in the dark'));
  }, 180_000);

  it('3. reads on past Wandering 5: the eaten chapter, then a described run as one turn', async () => {
    expect(await say(ana, 'read jeruel wandering 5')).toMatch(jeruel('The Wandering, chapter 5', '1 '));
    let turned = '';
    for (let i = 0; i < 4 && !turned.includes('chapter 6'); i++) turned = await say(ana, 'read jeruel --next');
    expect(turned).toBe('The Wandering, chapter 6 The account of the mage. This chapter was eaten.');
    expect(await say(ana, 'read jeruel --next')).toMatch(/^The Wandering, chapter 7 · page \d+ of [\d,]+ The hour of sunrise /);
    const run = /^The Wandering, chapters 8 to 10 · page (\d+) of /.exec(await say(ana, 'read jeruel --next'));
    expect(run).not.toBeNull();
    const after = await say(ana, 'read jeruel --next');
    expect(after).toMatch(jeruel('The Wandering, chapter 11', '1 '));
    // Twenty-one pages, one turn.
    expect(after).toContain(`page ${Number(run![1]) + 21} of `);
  }, 120_000);

  it('4. tries to take it, tear it and search it: refused each time, in the approved lines', async () => {
    expect(await say(ana, 'get jeruel')).toBe('It belongs on the shelf. You can read it here.');
    expect(await say(ana, 'tear jeruel page 3')).toBe('It belongs to the lounge, and somebody else will want that page.');
    expect(await say(ana, 'read jeruel --find coat')).toBe("You'd have to turn the pages and look. The copy on your phone can search.");
    expect(await say(ana, 'get constitution')).toBe('It belongs on the shelf. You can read it here.');
  }, 60_000);

  it("5. a second player reads the same copy at another chapter: neither page moves the other's, and a look says where it lies", async () => {
    await say(ana, 'read jeruel kings 14');
    expect(await say(ben, 'read jeruel judges 7')).toMatch(jeruel('The Judges, chapter 7', '1 A man named Reuben promised an elf named Keturah'));
    expect(await say(ana, 'read jeruel')).toMatch(jeruel('The Kings, chapter 14'));
    expect(await say(ana, 'look jeruel')).toContain('It lies open at The Judges 7.');
  }, 60_000);

  it('6. finds Jeruel, keeps it, walks out of reach of the shelf and reads it', async () => {
    expect(await say(ana, 'books find bees')).toMatch(/^The Book of Jeruel \(scripture, [\d,]+ pages\)\.$/);
    expect(await say(ana, 'read jeruel --phone')).toBe("You don't have the Book of Jeruel. `books keep jeruel` puts it on your phone.");
    expect(await say(ana, 'books keep jeruel')).toBe('The Book of Jeruel is on your phone.');
    expect(await say(ana, 'books keep scripture')).toBe('You already have the Book of Jeruel.');
    expect(await say(ana, 'books')).toBe('On your phone: the Book of Jeruel, not started.');
    expect((await ana.cmd('go north')).status).toBe('ok');
    expect(await say(ana, 'read jeruel')).toMatch(jeruel('The Crossing, chapter 1', '1 In the beginning'));
  }, 120_000);

  it('7. searches it for coat, opens a result at its verse, leaves, returns to the same place', async () => {
    const found = await say(ana, 'read jeruel --find coat');
    expect(found).toMatch(/^"coat" is in \d+ places in the Book of Jeruel: The Wandering 5:\d+ — /);
    expect(found).toMatch(/The Kings 14:1 — …had a coat of wyvern hide\./);
    expect(await say(ana, 'read jeruel --find zeppelin')).toBe('"zeppelin" isn\'t in the Book of Jeruel.');
    expect(await say(ana, 'read jeruel kings 14:1')).toMatch(jeruel('The Kings, chapter 14'));
    expect((await ana.cmd('go south')).status).toBe('ok');
    expect(await say(ana, 'read jeruel --phone')).toMatch(jeruel('The Kings, chapter 14'));
    expect(await say(ana, 'books')).toBe('On your phone: the Book of Jeruel, at The Kings 14.');
  }, 120_000);

  it('9. reads the Constitution at an article, on paper and phone', async () => {
    const paper = await say(ana, 'read constitution II.3');
    expect(paper).toMatch(/^The Constitution of the Compact · article II · page \d+ of \d+ /);
    expect(paper).toMatch(/II\.3 /);
    expect(await say(ana, 'read constitution II.4')).toBe('There is no II.4 in the Constitution of the Compact.');
    expect(await say(ana, 'read constitution --contents')).toMatch(/article II · Influence · page \d+/);
    expect(await say(ana, 'books keep constitution')).toBe('The Constitution of the Compact is on your phone.');
    expect(await say(ana, 'read constitution II.3 --phone')).toBe(paper);
    expect(await say(ana, 'read constitution III')).toMatch(/^The Constitution of the Compact · article III · page \d+ of \d+ The Legislature III\.1 /);
  }, 60_000);

  it('20. a member of the committee writes a described chapter: the phone has it at once and the reader keeps their place; the shelf still describes it', async () => {
    const HEAD = '/religion/jeruelism/texts/jeruel';
    const DESCRIBED = /^The Kings, chapter 1 · page \d+ of [\d,]+ The names of everyone who asked for a king/;
    expect(await say(ana, 'read jeruel kings 1 --phone')).toMatch(DESCRIBED);
    await say(ana, 'read jeruel kings 14 --phone');
    // ⭐ The committee is empty as shipped: the Prime Minister has no pen over the faith, and puts themselves on it.
    const pm = await Session.open(uniqueHandle('rel-pm9'), { startLocation: LIBRARY, offices: ['prime-minister'] });
    const head = JSON.parse((await cms(pm, 'read', { backend: 'document', path: HEAD })).text) as { body: string };
    const book = JSON.parse(head.body) as { parts: Array<{ id: string; parts?: Array<Record<string, unknown>> }> };
    const written = structuredClone(book);
    written.parts.find((p) => p.id === 'the-kings')!.parts![0] = { id: 1 };
    try {
      for (const s of [ana, pm]) expect((await save(s, HEAD, written)).status, 'nobody has the pen by default').toBe(403);
      // As at launch: onto the team that carries the faith, and from there onto its committee.
      for (const roll of [teamOf(COMMITTEE), COMMITTEE]) expect(await say(pm, `group add ${roll} me`), roll).toMatch(/ is now a member of /);
      const words = await save(pm, `${HEAD}/the-kings/1`, { lines: ['Nobody asked for a king.', 'They asked who would mind the road.'] });
      expect(words.status, words.text).toBe(200);
      const said = await save(pm, HEAD, written);
      expect(said.status, said.text).toBe(200);
      // Twelve pages are one now, and she is in Kings 14 still.
      expect(await say(ana, 'read jeruel --phone')).toMatch(jeruel('The Kings, chapter 14', '1 There was a catfolk'));
      expect(await say(ana, 'read jeruel kings 1 --phone')).toMatch(jeruel('The Kings, chapter 1', '1 Nobody asked for a king\\. 2 They asked'));
      expect(await say(ana, 'read jeruel kings 1')).toMatch(DESCRIBED);
    } finally {
      const back = await save(pm, HEAD, book);
      expect(back.status, back.text).toBe(200);
      for (const roll of [COMMITTEE, teamOf(COMMITTEE)]) await say(pm, `group remove ${roll} ${pm.playerId}`);
      pm.close();
      (await Session.open(uniqueHandle('rel-vacate9'), { startLocation: LIBRARY, vacate: ['prime-minister'] })).close();
    }
    expect(await say(ana, 'read jeruel kings 1 --phone')).toMatch(DESCRIBED);
    await say(ana, 'read jeruel kings 14 --phone');
  }, 180_000);

  it('26. the world restarts: the shelf, its open page, the kept books, places and the quieted book are as they were', async () => {
    expect(await say(ana, 'books quiet constitution')).toBe("Your chronicle won't point to the Constitution of the Compact.");
    await say(ben, 'read jeruel psalm 14');
    for (const s of [ana, ben]) s.close();
    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the shutdown save finished inside its grace').toBe(false);
    ana = await enter(handles.ana);
    ben = await enter(handles.ben);
    const room = await say(ana, 'look');
    expect(room).toContain(SHELF_LINE);
    expect(await ana.query('~reachable:bookshelf', { fields: ['displayName'] })).toHaveLength(1);
    const shelf = await say(ana, 'look shelf');
    for (const one of ['a copy of the Constitution', 'a copy of the Book of Jeruel']) expect(shelf.split(one), shelf).toHaveLength(2);
    expect(await say(ana, 'look jeruel')).toContain('It lies open at The Psalms 14.');
    expect(await say(ana, 'read jeruel')).toMatch(jeruel('The Psalms, psalm 14'));
    expect(await say(ana, 'get jeruel')).toBe('It belongs on the shelf. You can read it here.');
    expect(await say(ana, 'books')).toBe('On your phone: the Book of Jeruel, at The Kings 14 · the Constitution of the Compact, at article II.');
    expect(await say(ana, 'read jeruel --phone')).toMatch(jeruel('The Kings, chapter 14'));
    expect(await say(ana, 'books quiet constitution --off')).toBe('Your chronicle points to the Constitution of the Compact again.');
  }, 1_200_000);
});

/** The rows a drive is handed a copy of. */
const INK = '/trade/printing/thing/ink-pot';
const COUNT_COPY = '/world/testbed/thing/book/count';
const HOLD = '/culture/ninefold-hold/languages/hold-tongue';
/** Words of the Count's first page, any one of which would open it. */
const COUNT_WORDS = /brik|akar|grommak|lumar|dorn/i;
const CLOSED = "This is written in the hold tongue, which you can't read.";

suite('paper, in the testbed (W2)', () => {
  let ana: Session;
  let ben: Session;
  let kay: Session;
  const handles = { ana: uniqueHandle('rel-ana2'), ben: uniqueHandle('rel-ben2'), kay: uniqueHandle('rel-kay') };
  const enter = (handle: string): Promise<Session> => Session.open(handle, { startLocation: LIBRARY });
  beforeAll(async () => {
    ana = await enter(handles.ana);
    ben = await enter(handles.ben);
    kay = await enter(handles.kay);
    const [me] = await kay.query('me', { fields: ['displayName'] });
    await stage(`#${String(me!.stuffId)}`, 'addLanguage', HOLD);
    await hand(ana, INK);
    // The clock runs, and a cold reader's own shivering is a line of its own.
    for (const s of [ana, ben, kay]) await dressed(s);
  }, 180_000);
  afterAll(() => {
    for (const s of [ana, ben, kay]) s?.close();
  });

  it('10. opens the pamphlet, the novel, the directory and the manuscript: contents suit each', async () => {
    const pamphlet = await say(ana, 'read pamphlet');
    expect(pamphlet).toMatch(/^Before You Drink It · page 1 of 2 Water that looks clean may not be\./);
    expect(await say(ana, 'read pamphlet --contents')).toContain('Before You Drink It · 2 pages');

    const novel = await say(ana, 'read novel --contents');
    expect(novel).toMatch(/^Low Water · \d+ pages chapter 1 · page 1 chapter 2 · page \d+ /);
    // The page the list gives a chapter is the page it opens at.
    const at = /chapter 12 · page (\d+)/.exec(novel)![1]!;
    const chapter = await say(ana, 'read novel 12');
    expect(chapter).toMatch(new RegExp(`^Low Water · chapter 12 · page ${at} of \\d+ `));
    expect(await say(ana, 'read novel --next')).toMatch(new RegExp(`^Low Water · chapter 12 · page ${Number(at) + 1} of `));
    expect(await say(ana, 'read novel --back')).toBe(chapter);
    expect(await say(ana, 'read novel 25')).toContain('Low Water has 24 chapters.');
    expect(await say(ana, 'read novel page 2000')).toMatch(/^Low Water has \d+ pages\.$/);
    expect(await say(ana, 'read novel leviticus')).toContain('There is no Leviticus in Low Water.');
    await say(ana, 'read novel page 1');
    expect(await say(ana, 'read novel --back')).toContain('That is the first page.');

    expect(await say(ana, 'read "terminus directory" harrow')).toMatch(/^The Terminus Directory · Harrow, Ruth · page \d+ of 15 Harbormaster/);
    expect(await say(ana, 'read directory --contents')).toMatch(/Cassady, Miren · page 1 .*Wenna · page 15$/);
    expect(await say(ana, 'read directory wenna')).toMatch(/page 15 of 15/);
    expect(await say(ana, 'read directory --next')).toContain('That is the last page.');

    expect(await say(ana, 'read daybook --contents')).toMatch(/folio 2 · page 2 folio 3 · missing folio 4 · missing folio 5 · page 3 folio 6 · page 4 /);
    expect(await say(ana, 'read daybook 3')).toContain('folio 3 This folio has been cut out with a knife.');
    expect(await say(ana, 'read daybook 2')).toContain('Page 2 of 6 has been torn out; a stub of it is left at the spine.');
    expect(await say(ana, 'read daybook 6')).toMatch(/^folio 6 · page 4 of 6 Two sides of close writing/);
  }, 120_000);

  it('10b. an unquoted name of two words is told how to quote it', async () => {
    const r = await ana.cmd('read terminus directory');
    expect(JSON.stringify(r.notes)).toContain('read \\"terminus directory\\"');
  }, 60_000);

  it('10c. the shelf: a second reader moves nobody\'s page, a look says where a book lies, and its books stay', async () => {
    await say(ana, 'read novel 12');
    expect(await say(ben, 'read novel 20')).toMatch(/^Low Water · chapter 20 /);
    expect(await say(ana, 'read novel')).toMatch(/^Low Water · chapter 12 /);
    expect(await say(ana, 'look novel')).toContain('It lies open at chapter 20.');
    expect(await say(ana, 'get novel')).toContain('It belongs on the shelf. You can read it here.');
    expect(await say(ana, 'tear novel page 3')).toContain('It belongs to the library, and somebody else will want that page.');
    expect(await say(ana, 'read novel page 3')).not.toMatch(/torn/);
  }, 120_000);

  it('11. writes in the notebook and reads it back in the same interface, in their own hand', async () => {
    expect(await say(ana, 'get notebook')).toMatch(/You pick up/);
    expect(await say(ana, 'read notebook')).toMatch(/^A notebook · page 1 of 16 .*is blank\.$/);
    expect(await say(ana, 'write the bridge holds on notebook page 3')).toMatch(/You write "the bridge holds" on page 3/);
    expect(await say(ana, 'read notebook page 3')).toContain('A notebook · page 3 of 16 (in your hand) the bridge holds');
    expect(await say(ana, 'read notebook page 17')).toContain('A notebook has 16 pages.');
    expect(await say(ana, 'read notebook --contents')).toContain('A notebook · 16 pages');
  }, 120_000);

  it('12. tears a page from a testbed book: the stub shows', async () => {
    expect(await say(ana, 'get pamphlet')).toMatch(/You pick up/);
    const second = await say(ana, 'read pamphlet page 2');
    expect(second).toMatch(/^Before You Drink It · page 2 of 2 /);
    expect(await say(ana, 'tear pamphlet page 2')).toMatch(/^You tear page 2 out of /);
    expect(await say(ana, 'read pamphlet page 2')).toContain('Page 2 of 2 has been torn out; a stub of it is left at the spine.');
    expect(await say(ana, 'look pamphlet')).toContain('Page 2 has been torn out of it; a stub is left at the spine.');
    // The words went with the page.
    expect(await say(ana, 'read "torn-out page"')).toContain(second.replace(/^.*? of 2 /, '').slice(0, 60));
  }, 120_000);

  it('13. reads a paper book in a dark room, and cannot', async () => {
    expect((await ana.cmd('open door')).status).toBe('ok');
    expect((await ana.cmd(`go ${EXITS.library.stacks}`)).status).toBe('ok');
    expect((await ana.cmd('close door')).status).toBe('ok');
    expect(await say(ana, 'read pamphlet')).toMatch(
      /^There is writing on (?:a|the|your) pamphlet, but you cannot make out a word of it in this light\.$/,
    );
    expect((await ana.cmd('open door')).status).toBe('ok');
    expect((await ana.cmd(`go ${EXITS.stacks.library}`)).status).toBe('ok');
    expect((await ana.cmd('close door')).status).toBe('ok');
    expect(await say(ana, 'read pamphlet page 1')).toMatch(/^Before You Drink It · page 1 of 2 /);
  }, 120_000);

  it('14. (paper) opens the Count not knowing the hold tongue: closed, and no word of it reaches them', async () => {
    // Everything the person was sent, whatever its shape: each frame, its data, and what the command answered.
    const sent: string[] = [];
    const typed = async (s: Session, line: string): Promise<string> => {
      await s.drainProse();
      const r = await s.cmd(line);
      const said = flat(`${await r.said()} ${await s.listen(600).catch(() => '')}`);
      sent.push(JSON.stringify([said, r, s.allFrames(), s.allEnvelopes()]));
      return said;
    };
    expect(await typed(ben, 'read count')).toMatch(/^The Count of the Fourth Hall · page 1 of \d+ This is written in the hold tongue, which you can't read\.$/);
    expect(await typed(ben, 'read count --next')).toMatch(/· page 2 of \d+ This is written in the hold tongue/);
    // ⭐ The reading page was sent too (W4), closed, and so it is in the search below.
    const card = sent.at(-1)!;
    expect(card).toMatch(/"kind":"textPage"/);
    expect(card).toMatch(/"kind":"closed","line":"This is written in the hold tongue/);
    expect(await typed(ben, 'read count --contents')).toContain(CLOSED);
    expect(await typed(ben, 'read count 7')).toContain(CLOSED);
    expect(await typed(ben, 'look count')).toMatch(/It lies open at page \d+\./);
    // A page out of a copy of their own, and half of that page.
    await hand(ben, COUNT_COPY);
    await typed(ben, 'tear me:i:count page 1');
    expect(await typed(ben, 'read "torn-out page"')).toBe(CLOSED);
    await typed(ben, 'tear "torn-out page"');
    expect(await typed(ben, 'read me:i:page')).toContain(CLOSED);
    // What the server kept of it for them to call back.
    await typed(ben, 'recall count');
    await typed(ben, 'recall written');
    expect(sent.join('\n')).not.toMatch(COUNT_WORDS);

    // ⭐ The control: somebody who knows it is sent the words, from the same shelf.
    expect(await typed(kay, 'read count page 1')).toMatch(COUNT_WORDS);
    expect(sent.at(-1)).toMatch(COUNT_WORDS);
  }, 180_000);

  it('26. (paper, and the phone) the world restarts: the shelf, where its books lie, the torn page, the notebook, the kept books and their places are as they were', async () => {
    await say(ben, 'read novel 20');
    for (const line of ['books keep low water', 'read low 12 --phone', 'books keep daybook']) await say(ben, line);
    for (const s of [ana, ben, kay]) s.close();
    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the shutdown save finished inside its grace').toBe(false);
    ana = await enter(handles.ana);
    ben = await enter(handles.ben);
    expect(await say(ben, 'look novel')).toContain('It lies open at chapter 20.');
    // ⭐ The phone remembers its reader, where the shelf's copy forgets them.
    expect(await say(ben, 'books')).toBe('On your phone: Low Water, at chapter 12 · the Drowned Daybook, not started.');
    expect(await say(ben, 'read low --phone')).toMatch(/^Low Water · chapter 12 /);
    // Nobody's own page is remembered: a reader finds it where it lies.
    expect(await say(ana, 'read novel')).toMatch(/^Low Water · chapter 20 /);
    expect(await say(ana, 'read daybook 2')).toMatch(/has been torn out/);
    kay = await enter(handles.kay);
    expect(await say(kay, 'get novel')).toContain('It belongs on the shelf. You can read it here.');
    expect(await say(ana, 'read me:i:notebook page 3')).toContain('(in your hand) the bridge holds');
    // Theirs, from their pocket: what is on you is found before the fresh one on the table.
    expect(await say(ana, 'read pamphlet page 2')).toMatch(/has been torn out/);
    expect(await say(ana, 'read "torn-out page"')).toMatch(/reads: /);
    expect(await say(ben, 'read "torn-out page"')).not.toMatch(COUNT_WORDS);
  }, 1_200_000);
});

/** Which phone a person carries, for staging its battery. */
async function phoneOf(s: Session): Promise<string> {
  const [phone] = await s.query('phone', { cardinality: 'one', fields: 'ref' });
  expect(phone, 'a phone in reach').toBeDefined();
  return String(phone!.stuffId);
}

/** Where the testbed's daybook is kept, as the CMS finds it; the other testbed texts are beside it. */
async function daybookPath(s: Session): Promise<string> {
  const found = /"([^"]*\/texts\/drowned-daybook)"/.exec((await cms(s, 'search', { q: 'drowned-daybook' })).text);
  expect(found, 'the daybook, by the CMS\'s search').not.toBeNull();
  return found![1]!;
}

/**
 * The phone, over texts of every shape: the same lines the shelf's suite types at
 * Jeruel, at a novel, a manuscript and a directory.
 */
suite('the phone (W3)', () => {
  let ana: Session;
  let ben: Session;
  let kay: Session;
  const open = (who: string): Promise<Session> => Session.open(uniqueHandle(`rel-${who}`), { startLocation: LIBRARY });
  beforeAll(async () => {
    ana = await open('ana3');
    ben = await open('ben3');
    kay = await open('kay3');
    const [me] = await kay.query('me', { fields: ['displayName'] });
    await stage(`#${String(me!.stuffId)}`, 'addLanguage', HOLD);
    for (const s of [ana, ben, kay]) await dressed(s);
  }, 180_000);
  afterAll(() => {
    for (const s of [ana, ben, kay]) s?.close();
  });

  it('6. runs `books` with none, finds a book, keeps it, walks out of reach of the shelf and reads it', async () => {
    expect(await say(ana, 'books')).toBe('There are no books on your phone. `books find` looks for some.');
    expect(await say(ana, 'books find ferries')).toMatch(/^Low Water \(novel, \d+ pages\)\.$/);
    // By its author, however she is typed; and by the start of nothing.
    expect(await say(ana, 'books find edda marsh')).toMatch(/^Low Water \(novel, /);
    expect(await say(ana, 'books find Marsh')).toMatch(/^Low Water \(novel, /);
    expect(await say(ana, 'books find zeppelin')).toBe('Nothing published matches "zeppelin".');
    expect(await say(ana, 'books keep zeppelin')).toBe('Nothing published is called "zeppelin".');
    expect(await say(ana, 'books keep low water')).toBe('Low Water is on your phone.');
    expect(await say(ana, 'books keep low water')).toBe('You already have Low Water.');
    expect(await say(ana, 'books')).toBe('On your phone: Low Water, not started.');

    // In reach of the shelf's copy it is the paper that is read.
    await say(ana, 'read novel 3');
    expect(await say(ana, 'books')).toBe('On your phone: Low Water, not started.');
    expect((await ana.cmd('open door')).status).toBe('ok');
    expect((await ana.cmd(`go ${EXITS.library.stacks}`)).status).toBe('ok');
    expect(await say(ana, 'read "low water"')).toMatch(/^Low Water · chapter 1 · page 1 of \d+ /);
    expect(await say(ana, 'read low 12')).toMatch(/^Low Water · chapter 12 · page \d+ of \d+ /);
    expect(await say(ana, 'books')).toBe('On your phone: Low Water, at chapter 12.');
  }, 180_000);

  it('13b. in the same dark that hides a paper book, the phone reads', async () => {
    await hand(ana, '/world/testbed/thing/book/pamphlet');
    expect((await ana.cmd('close door')).status).toBe('ok');
    expect(await say(ana, 'read pamphlet')).toMatch(/you cannot make out a word of it in this light\.$/);
    expect(await say(ana, 'read low 12')).toMatch(/^Low Water · chapter 12 · page \d+ of \d+ [A-Z]/);
  }, 60_000);

  it('7. searches it, opens a result at its place, leaves, and returns to the same place', async () => {
    const found = await say(ana, 'read low --find midwife');
    expect(found).toMatch(/^"midwife" is in \d+ places? in Low Water: Page \d+ — /);
    const page = /Page (\d+) — /.exec(found)![1]!;
    expect(await say(ana, `read low page ${page}`)).toMatch(/midwife/);
    // Several words are one search, quoted as any option's are, wherever the option is.
    const together = await say(ana, 'read low --find "the midwife on the wrong side"');
    expect(together).toMatch(/^"the midwife on the wrong side" is in 1 place in Low Water: Page \d+ — .*the midwife on the wrong side of the river\.$/);
    expect(await say(ana, 'read --find "the midwife on the wrong side" low')).toBe(together);
    // Unquoted, the second word is a place in it, and there is none.
    expect(await say(ana, 'read low --find wrong side')).toContain('There is no side in Low Water.');
    expect(await say(ana, 'read low --find zeppelin')).toBe('"zeppelin" isn\'t in Low Water.');
    // A common word stops at twenty, and says how many more there are.
    const many = await say(ana, 'read low --find the');
    expect(many.match(/Page [\d,]+ — /g)).toHaveLength(20);
    expect(many).toMatch(/ and \d+ more\.$/);
    // Searching moved nothing.
    expect(await say(ana, 'read low')).toMatch(new RegExp(`^Low Water · chapter \\d+ · page ${page} of `));
    expect((await ana.cmd('open door')).status).toBe('ok');
    expect((await ana.cmd(`go ${EXITS.stacks.library}`)).status).toBe('ok');
    expect((await ana.cmd('close door')).status).toBe('ok');
    // The shelf's copy lies where it lay; the phone is where she left it.
    expect(await say(ana, 'read novel')).toMatch(/^Low Water · chapter 3 /);
    expect(await say(ana, 'read low --phone')).toMatch(new RegExp(`· page ${page} of `));
  }, 180_000);

  it('8. every command on the sheet once by typing, with its refusals', async () => {
    expect(await say(ana, 'read novel --find midwife')).toBe("You'd have to turn the pages and look. The copy on your phone can search.");
    const next = await say(ana, 'read low --phone --next');
    expect(next).toMatch(/^Low Water · chapter \d+ · page \d+ of /);
    expect(await say(ana, 'read low --phone --back')).not.toBe(next);
    expect(await say(ana, 'read low --phone --contents')).toMatch(/^Low Water · \d+ pages chapter 1 · page 1 chapter 2 · page \d+ /);
    expect(await say(ana, 'read low 25 --phone')).toBe('Low Water has 24 chapters.');
    expect(await say(ana, 'read low leviticus --phone')).toBe('There is no Leviticus in Low Water.');
    expect(await say(ana, 'read low page 2000 --phone')).toMatch(/^Low Water has \d+ pages\.$/);
    // What is no book reads as it did, whatever is asked of it.
    await hand(ben, '/world/testbed/thing/tablet');
    expect(await say(ben, 'read tablet')).toMatch(/ is dark\.$/);
    // A published text she does not have, by the word she typed for it.
    expect(await say(ben, 'read manuscript --phone')).toBe("You don't have the Drowned Daybook. `books keep manuscript` puts it on your phone.");
    expect(await say(ben, 'read zeppelin')).toBe("You don't see any 'zeppelin' to read.");
    expect(await say(ana, 'books drop manuscript')).toBe("You don't have the Drowned Daybook.");
    expect(await say(ana, 'books quiet low water')).toBe("Your chronicle won't point to Low Water.");
    expect(await say(ana, 'books quiet low water --off')).toBe('Your chronicle points to Low Water again.');
    expect(await say(ana, 'books drop low water')).toBe('You take Low Water off your phone.');
    expect(await say(ana, 'books drop low water')).toBe("You don't have Low Water.");
    // Kept again, it is opened from the start: dropping it forgot the place.
    await say(ana, 'books keep low water');
    expect(await say(ana, 'books')).toBe('On your phone: Low Water, not started.');
  }, 180_000);

  it('8b. two that answer to one word are named; more than twenty are counted', async () => {
    const texts = (await daybookPath(ana)).replace(/drowned-daybook$/, '');
    await forceDocument(`${texts}harbor-directory`, 'text', { title: 'The Harbor Directory', keywords: ['directory'], subjects: ['tides'], lines: ['Berths.'] });
    expect(await say(ana, 'books keep directory')).toBe('Which directory? The Harbor Directory, or the Terminus Directory.');
    for (let i = 10; i < 41; i++) {
      await forceDocument(`${texts}tide-table-${i}`, 'text', { title: `Tide Table ${i}`, subjects: ['tides'], lines: ['High.'] });
    }
    const tides = await say(ana, 'books find tides');
    expect(tides).toMatch(/^The Harbor Directory \(book, 1 page\)\. Tide Table 10 \(book, 1 page\)\. /);
    expect(tides.match(/\(book, 1 page\)\./g)).toHaveLength(20);
    expect(tides).toMatch(/ and 12 more\.$/);
  }, 120_000);

  it('8c. ⛔ nobody else sees any of it, and nobody can ask', async () => {
    const mark = async (): Promise<void> => {
      await ben.drainProse();
      ben.clearCaptures();
    };
    await mark();
    for (const line of ['books', 'books keep manuscript', 'read low 3 --phone', 'read low --phone --find midwife', 'books quiet manuscript', 'books drop manuscript']) {
      await say(ana, line);
    }
    await ben.listen(1_500).catch(() => '');
    const saw = JSON.stringify([ben.allFrames(), ben.allEnvelopes()]);
    expect(saw).not.toMatch(/Low Water|Daybook|manuscript|books|phone/i);

    // Asked every way there is to ask.
    const [her] = await ana.query('me', { fields: ['displayName'] });
    const id = `#${String(her!.stuffId)}`;
    const asked: string[] = [];
    for (const line of [`look ${id}`, `look ${id}:~apps`, `query ${id}:~apps`, `read ${id}:~apps`, `which ${id}:~apps`, 'recall low']) {
      asked.push(await say(ben, line));
    }
    for (const fields of ['detail', ['displayName', 'keptTexts', 'kept']] as const) {
      asked.push(JSON.stringify(await ben.query(`${id}:~apps`, { fields: fields as never }).catch((e: unknown) => String(e))));
    }
    expect(asked.join('\n')).not.toMatch(/Low Water|low-water|Daybook/i);

    // …with the source of the game open in front of them.
    const wiz = await Session.open(uniqueHandle('rel-wiz'), { startLocation: LIBRARY, wizard: true });
    try {
      const book = `(await (async () => { const her = StuffApi.findById('${String(her!.stuffId)}'); return her.getHostedApps().find((a) => a.getAppName() === 'Books'); })())`;
      const tries: string[] = [];
      for (const expr of [`await ${book}.kept()`, `${book}.keptTexts`, `${book}._kept`, `Object.values(${book})`, `await ${book}.copyNamed('low')`]) {
        tries.push(await say(wiz, `eval return (async () => 'EXV' + JSON.stringify(${expr}))()`));
      }
      expect(tries.join('\n')).not.toMatch(/Low Water|low-water/i);
      // Her line is outside an eval's reach altogether; the app's own refusal of
      // one is `BooksApp.test.ts`'s, where nothing stands in front of it.
      for (const tried of tries) expect(tried).toMatch(/denied/i);
    } finally {
      wiz.close();
    }
  }, 240_000);

  it('⛔ 8e. a wizard at the testbed\'s own console, with her app in hand, cannot make it theirs', async () => {
    await say(ana, 'books keep low');
    const [her] = await ana.query('me', { fields: ['displayName'] });
    const wiz = await Session.open(uniqueHandle('rel-host'), { startLocation: LIBRARY, wizard: true, committees: ['/world/testbed'] });
    try {
      const run = (code: string): Promise<string> =>
        say(wiz, `eval --parcel /world/testbed return (async () => { const app = StuffApi.findById('${String(her!.stuffId)}').getHostedApps().find((a) => a.getAppName() === 'Books'); const said = async (f) => { try { return JSON.stringify(await f()); } catch (e) { return String(e.message); } }; return 'EXV ' + (${code}); })()`);
      // The app is in their hands: it says what it is, and nothing of what is on it.
      expect(await run('app.getAppName()')).toContain('EXV Books');
      const got = [
        await run('(await said(() => self.hostApp(app))) + " / " + (await said(() => app.kept()))'),
        await run('(await said(() => app.setHost(self))) + " / " + (await said(() => app.kept()))'),
        await run('(await said(() => { app._host = self; self._hostedApps.push(app); })) + " / " + (await said(() => app.kept()))'),
        await run('(await said(() => app.keptTexts)) + " / " + (await said(() => app.copyNamed("low")))'),
      ];
      for (const one of got) {
        expect(one).toMatch(/EXV .*denied.*$/i);
        expect(one).not.toMatch(/Low Water|low-water/i);
      }
      expect(await run('app.getHost().stuffId')).toContain(String(her!.stuffId));
    } finally {
      wiz.close();
    }
    expect(await say(ana, 'books')).toContain('Low Water');
  }, 240_000);

  it('8d. with a dead phone it answers as every app does, and paper still reads; without the app it says how to get it', async () => {
    await stage(`#${await phoneOf(ana)}`, 'setChargeFraction', 0);
    const dead = /^Books can't reach your line: your Hollis Pal is dead\. Charge it\.$/;
    expect(await say(ana, 'books')).toMatch(dead);
    expect(await say(ana, 'read low --phone')).toMatch(dead);
    expect(await say(ana, 'read novel 4')).toMatch(/^Low Water · chapter 4 /);
    await stage(`#${await phoneOf(ana)}`, 'setChargeFraction', 1);
    expect(await say(ana, 'books')).toMatch(/^On your phone: Low Water, /);
    expect(await say(ana, 'apps uninstall books')).toMatch(/You uninstall Books\./);
    const gone = "You don't have the Books app. `apps install books` gets it back.";
    expect(await say(ana, 'read low --phone')).toBe(gone);
    expect(await say(ana, 'read manuscript --phone')).toBe(gone);
    expect(await say(ana, 'read novel 4')).toMatch(/^Low Water · chapter 4 /);
    expect(await say(ana, 'apps install books')).toMatch(/You install Books — free\./);
    expect(await say(ana, 'books')).toBe('There are no books on your phone. `books find` looks for some.');
  }, 180_000);

  it('12b. the phone copy of a torn book is whole', async () => {
    expect(await say(ana, 'read daybook 2')).toContain('Page 2 of 6 has been torn out; a stub of it is left at the spine.');
    await say(ana, 'books keep daybook');
    expect(await say(ana, 'read daybook 2 --phone')).toMatch(/^The Drowned Daybook · folio 2 · page 2 of 6 Water up a foot\./);
  }, 60_000);

  it('14. (phone) opens the Count not knowing the hold tongue: closed there too, in everything it was sent', async () => {
    const sent: string[] = [];
    const typed = async (s: Session, line: string): Promise<string> => {
      await s.drainProse();
      const r = await s.cmd(line);
      const said = flat(`${await r.said()} ${await s.listen(600).catch(() => '')}`);
      sent.push(JSON.stringify([said, r, s.allFrames(), s.allEnvelopes()]));
      return said;
    };
    expect(await typed(ben, 'books find halls')).toMatch(/The Count of the Fourth Hall \(book, \d+ pages\)\./);
    expect(await typed(ben, 'books keep count')).toBe('The Count of the Fourth Hall is on your phone.');
    expect(await typed(ben, 'read count --phone')).toMatch(/^The Count of the Fourth Hall · page 1 of \d+ This is written in the hold tongue, which you can't read\.$/);
    expect(await typed(ben, 'read count --phone --next')).toMatch(/· page 2 of \d+ This is written in/);
    expect(await typed(ben, 'read count 7 --phone')).toContain(CLOSED);
    expect(await typed(ben, 'read count --phone --contents')).toContain(CLOSED);
    expect(await typed(ben, 'read count --phone --find lumar')).toBe(CLOSED);
    expect(await typed(ben, 'books')).toMatch(/^On your phone: the Count of the Fourth Hall, at page \d+\.$/);
    await typed(ben, 'recall count');
    // What he typed himself is his own word, not the text's.
    expect(sent.join('\n').replace(/--find lumar|"lumar"/g, '')).not.toMatch(COUNT_WORDS);
    // ⭐ The control: somebody who knows it is sent the words by the same phone.
    await say(kay, 'books keep count');
    expect(await typed(kay, 'read count page 1 --phone')).toMatch(COUNT_WORDS);
    expect(await typed(kay, 'read count --phone --find lumar')).toMatch(/^"lumar" is in \d+ places in the Count of the Fourth Hall: Line \d+ — /);
  }, 180_000);

  it('15. opens it knowing the hold tongue, and switches to the translation at the same line', async () => {
    const LINE_7 = '7 A trader from the outside said: the count is nine.';
    expect(await say(kay, 'read count 7 --phone')).toMatch(/7 Ik taggar dun ul hottar kald/);
    expect(await say(kay, 'read count 7 --in trade --phone')).toMatch(/^The Count of the Fourth Hall, in the Trade Tongue · page \d+ of \d+ /);
    expect(await say(kay, 'read count 7 --in trade --phone')).toContain(LINE_7);
    // From the paper copy, and for somebody who cannot read the original.
    expect(await say(ben, 'read count 7 --in trade')).toContain(LINE_7);
    // ⭐ Turned there, it is the translation's own pages that turn, and each line of it comes once.
    const lines = (said: string): number[] => [...said.matchAll(/(?<=^|\D )(\d+) (?=[A-Z])/g)].map((m) => Number(m[1]));
    const read = lines((await say(ben, 'read count 1 --in trade')).replace(/^.*? of \d+ /, ''));
    for (let turned = await say(ben, 'read count --next --in trade'); !/That is the last page\./.test(turned); turned = await say(ben, 'read count --next --in trade')) {
      read.push(...lines(turned.replace(/^.*? of \d+ /, '')));
    }
    expect(read).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    expect(await say(ben, 'read novel --in hold')).toBe('Nobody has put Low Water into the hold tongue.');
    expect(await say(ben, 'read count --in elvish')).toMatch(/^There's no language called "elvish"\. Languages: /);
    // It was opened, not kept.
    expect(await say(kay, 'books')).toMatch(/^On your phone: the Count of the Fourth Hall, at page \d+\.$/);
  }, 120_000);

  it('20. an author writes a described folio: the phone has it at once and the reader keeps their place; the paper still describes it', async () => {
    const DESCRIBED = /^folio 6 · page 4 of 6 Two sides of close writing/;
    expect(await say(ana, 'read daybook 6 --phone')).toMatch(DESCRIBED);
    expect(await say(ana, 'read daybook 6')).toMatch(DESCRIBED);
    const path = await daybookPath(ana);
    const stored = JSON.parse((await cms(ana, 'read', { backend: 'document', path })).text) as { body: string };
    const book = JSON.parse(stored.body) as { parts: Array<Record<string, unknown>> };
    book.parts = book.parts.map((p) =>
      String(p.id) === '6' ? { id: 6, lines: ['The box is warm.'] }
        : String(p.id) === '2' ? { ...p, lines: Array.from({ length: 40 }, (_, n) => `Sounding ${n + 1}: ${'the water is deep here and very cold, '.repeat(4)}`) } : p);
    await forceDocument(path, 'text', book);
    // Folio 2 is now several pages longer, and she is in folio 6 still.
    expect(await say(ana, 'read daybook --phone')).toMatch(/^The Drowned Daybook · folio 6 · page (?:[7-9]|\d\d) of \d+ The box is warm\.$/);
    expect(await say(ana, 'read daybook 6')).toMatch(DESCRIBED);
  }, 120_000);
});

suite('a text of your own (W3)', () => {
  let ana: Session;
  let ben: Session;
  let home = '';
  beforeAll(async () => {
    ana = await Session.open(uniqueHandle('rel-ana4'), { startLocation: LIBRARY });
    ben = await Session.open(uniqueHandle('rel-ben4'), { startLocation: LIBRARY });
    home = `/home/${ana.playerId}/texts`;
  }, 180_000);
  afterAll(() => {
    ana?.close();
    ben?.close();
  });

  it('⭐ a new document saved in a folder of texts is a text, private until its folder is opened, then anybody\'s to keep', async () => {
    const saved = await save(ana, `${home}/herons`, { title: 'On Herons', author: 'Ana', subjects: ['Wading Birds'], divisions: ['chapter'], parts: [{ id: 1 }, { id: 2, described: { pages: 3, text: 'What a heron eats.' } }] });
    expect(saved.status, saved.text).toBe(200);
    expect((await save(ana, `${home}/herons/1`, { lines: ['It stands on one leg.'] })).status).toBe(200);
    for (const s of [ana, ben]) expect(await say(s, 'books find wading birds')).toBe('Nothing published matches "wading birds".');
    expect(await say(ben, 'books keep on herons')).toBe('Nothing published is called "on herons".');
    expect((await ana.cmd(`title readers ${home} public`)).status).toBe('ok');
    expect(await say(ben, 'books find wading birds')).toBe('On Herons (book, 4 pages).');
    expect(await say(ben, 'books keep on herons')).toBe('On Herons is on your phone.');
    expect(await say(ben, 'read herons')).toBe('On Herons · chapter 1 · page 1 of 4 It stands on one leg.');
  }, 120_000);

  it('⛔ nobody writes one in somebody else\'s home, open or not, and one that does not read is refused by name', async () => {
    const theirs = await save(ben, `${home}/mine-now`, { title: 'Mine Now', lines: ['x'] });
    expect(theirs.status, theirs.text).toBe(403);
    const over = await save(ben, `${home}/herons/1`, { lines: ['It falls over.'] });
    expect(over.status, over.text).toBe(403);
    const bad = await save(ana, `${home}/bad`, { title: 'Bad', parts: [{ id: 2 }, { id: 1 }] });
    expect(bad.status, bad.text).toBe(400);
    expect(bad.text).toMatch(/numbers run upward/);
    expect(await say(ben, 'read herons 1')).toContain('It stands on one leg.');
  }, 60_000);

  it('⭐ one she calls The Book of Jeruel takes nothing from the book on the shelf', async () => {
    const mine = await save(ana, `${home}/jeruel`, { title: 'The Book of Jeruel', keywords: ['jeruel'], lines: ['I wrote this one.'] });
    expect(mine.status, mine.text).toBe(200);
    expect(await say(ben, 'books find jeruel')).toMatch(/The Book of Jeruel \(book, 1 page\)\./);
    expect(await say(ben, 'books keep jeruel')).toBe('The Book of Jeruel is on your phone.');
    expect(await say(ben, 'read jeruel --phone')).toMatch(jeruel('The Crossing, chapter 1', '1 In the beginning there was talking'));
    expect(await say(ben, 'books drop jeruel')).toBe('You take The Book of Jeruel off your phone.');
  }, 120_000);

  it('⛔ taken back, it is a name on the phone and nothing more', async () => {
    expect((await ana.cmd(`title readers ${home} private`)).status).toBe('ok');
    const GONE = "On Herons isn't published any more.";
    for (const line of ['read herons', 'read herons --next', 'read herons 1', 'read herons --contents', 'read herons --find leg', 'books']) {
      expect(await say(ben, line), line).toBe(GONE);
    }
    expect(await say(ben, 'books drop herons')).toBe('You take On Herons off your phone.');
    expect(await say(ben, 'books')).toBe('There are no books on your phone. `books find` looks for some.');
  }, 60_000);
});

/** The links in what a line said, as they were sent: each one's words, and the command it types. */
async function links(s: Session, line: string): Promise<Array<{ says: string; types: string }>> {
  await say(s, line);
  const said = s.allFrames().map((f) => f.body).join('\n');
  return [...said.matchAll(/<link href="mudcmd:([^"]*)">(.*?)<\/link>/g)].map((m) => ({ says: flat(m[2]!), types: decodeURIComponent(m[1]!) }));
}

const idOf = async (s: Session): Promise<string> => `#${String((await s.query('me', { fields: ['displayName'] }))[0]!.stuffId)}`;

suite('the chronicle (W6)', () => {
  const BROKE = /gave their word to .*?, and broke it\./;
  let mara: Session;
  let ben: Session;
  let boss: Session;
  const handles = { mara: uniqueHandle('rel-mara'), ben: uniqueHandle('rel-ben6'), boss: uniqueHandle('rel-boss') };
  /** The one line of her chronicle that tells it, as `reader` is shown it. */
  const lineFor = async (reader: Session, whose = ''): Promise<string> => {
    const said = await say(reader, `chronicle ${whose}`.trim());
    const from = said.search(BROKE);
    expect(from, said).toBeGreaterThan(-1);
    return said.slice(from).replace(BROKE, '').trim();
  };
  beforeAll(async () => {
    await fundedAccount(handles.boss, 100, 'religion drive: the board');
    boss = await Session.open(handles.boss, { startLocation: PLAZA });
    mara = await Session.open(handles.mara, { startLocation: PLAZA });
    ben = await Session.open(handles.ben, { startLocation: PLAZA });
  }, 420_000);
  afterAll(() => {
    for (const s of [mara, ben, boss]) s?.close();
  });

  it('16. gives their word on a job and breaks it: the chronicle line has no reference', async () => {
    const parcel = await hand(boss, NOTEBOOK);
    const onBoard = async (): Promise<string[]> => [...(await boss.prose('job')).matchAll(/\[(\d+)\]/g)].map((m) => m[1]!);
    const before = await onBoard();
    expect((await boss.cmd(`job post deliver #${parcel} to ${APPROACH} for 10`)).status).toBe('ok');
    const job = (await onBoard()).find((id) => !before.includes(id));
    expect(job, 'the new job').toBeDefined();
    expect((await boss.cmd(`drop #${parcel}`)).status).toBe('ok');
    expect((await mara.cmd(`job claim ${job}`)).status).toBe('ok');
    expect((await mara.cmd(`job abandon ${job}`)).status).toBe('ok');
    // The matcher reads off the act's path.
    for (let i = 0; i < 20 && !BROKE.test(await say(mara, 'chronicle')); i++) await mara.listen(500).catch(() => '');
    expect(await lineFor(mara)).toBe('');
    expect(await links(mara, 'chronicle')).toEqual([]);
  }, 180_000);

  it('17. keeps a book that tells it: the old line now cites the chapter, and its link opens the chapter', async () => {
    expect(await say(mara, 'books keep jeruel')).toBe('The Book of Jeruel is on your phone.');
    expect(await lineFor(mara)).toBe('· Judges 7');
    const [link, ...more] = await links(mara, 'chronicle');
    expect(more).toEqual([]);
    expect(link).toEqual({ says: 'Judges 7', types: 'read jeruel the judges 7 --phone' });
    expect(await say(mara, link!.types)).toMatch(jeruel('The Judges, chapter 7', '1 A man named Reuben promised an elf named Keturah'));
  }, 120_000);

  it('18. quiets it, and the reference goes; turns it back on', async () => {
    expect(await say(mara, 'books quiet jeruel')).toBe("Your chronicle won't point to the Book of Jeruel.");
    expect(await lineFor(mara)).toBe('');
    expect(await say(mara, 'books quiet jeruel --off')).toBe('Your chronicle points to the Book of Jeruel again.');
    expect(await lineFor(mara)).toBe('· Judges 7');
  }, 60_000);

  it('19. a second player who keeps nothing reads that chronicle: no reference, and nothing says there might be one', async () => {
    expect((await mara.cmd('privacy history public')).status).toBe('ok');
    const her = await idOf(mara);
    expect(await lineFor(ben, her)).toBe('');
    expect(await links(ben, `chronicle ${her}`)).toEqual([]);
    expect(JSON.stringify([ben.allFrames(), ben.allEnvelopes()])).not.toMatch(/Jeruel|Judges/);
    // ⭐ With a book of his own, and another faith's, her line points into his.
    expect(await say(ben, 'books keep bridge')).toBe('The Book of the Bridge is on your phone.');
    expect(await lineFor(ben, her)).toBe('· Tolls 2');
    expect(await say(ben, 'books drop bridge')).toMatch(/^You take /);
  }, 60_000);

  it('21. an author publishes a second small faith that tells The Promise: the line carries both references', async () => {
    const author = await Session.open(uniqueHandle('rel-author'), { startLocation: PLAZA, committees: ['/world/testbed'] });
    try {
      const saved = await save(author, '/world/testbed/texts/ferry-sayings', {
        title: 'The Sayings of the Ferry', short: 'The Ferry', genre: 'scripture', keywords: ['ferry'], divisions: ['line'], tells: ['the-promise'],
        lines: ['The river does not wait for you either.', 'Pay on the far side.', { text: 'A man who says Thursday has told you which day he will be sorry.', tells: 'the-promise' }],
      });
      expect(saved.status, saved.text).toBe(200);
    } finally {
      author.close();
    }
    expect(await say(mara, 'books keep ferry')).toBe('The Sayings of the Ferry is on your phone.');
    expect(await lineFor(mara)).toBe('· Jeruel, Judges 7 · the Ferry, line 3');
    const both = await links(mara, 'chronicle');
    expect(both.map((l) => l.types)).toEqual(['read jeruel the judges 7 --phone', 'read ferry 3 --phone']);
    expect(await say(mara, both[1]!.types)).toMatch(/^The Sayings of the Ferry · page 1 of 1 .*3 A man who says Thursday/);
  }, 180_000);

  it('24. writes and publishes a short text that tells The Promise, in a place they hold: their own line cites it, and as a draft no second player finds it', async () => {
    // ⭐ From the page: *writing with it* says what the story needs and where its file is, and the file says how it is named.
    expect(flat(await (async () => { await say(mara, 'wiki the promise --spoiler 1'); return mara.allFrames().map((f) => f.body).join('\n'); })())).toContain('Two people and something to promise.');
    const file = (await links(mara, 'wiki the promise --spoiler 1')).at(-1)!;
    expect(file.types).toBe('cat /morality/keep-or-break/tropes/the-promise');
    expect(await say(mara, file.types)).toContain('Somebody gives their word');
    const texts = `/home/${mara.playerId}/texts`;
    // A word of this run's own: a kept world may hold an earlier one's.
    const word = `thursday${Date.now() % 1_000_000}`;
    const own = await save(mara, `${texts}/${word}`, { title: 'What I Said on Thursday', keywords: [word], divisions: ['line'], tells: ['the-promise'], lines: ['I meant it.', { text: 'I did mean it.', tells: 'the-promise' }] });
    expect(own.status, own.text).toBe(200);
    // ⛔ A draft: by its title, by its path, in a listing, in a search of the land, and in the CMS.
    expect(await say(ben, `books find ${word}`)).toBe(`Nothing published matches "${word}".`);
    expect(await say(ben, `cat ${texts}/${word}`)).toMatch(/not public/);
    expect(await say(ben, 'ls -R /home')).not.toContain(word);
    expect(await say(ben, 'grep -r "I did mean it" /home')).not.toContain(word);
    expect(await say(mara, `grep -r "I did mean it" ${texts}`)).toContain(`${texts}/${word}:`);
    expect(await say(ben, `grep -r "I did mean it" ${texts}`)).not.toContain(`${word}:`);
    expect((await cms(ben, 'search', { q: word })).text).not.toContain(texts);
    expect((await mara.cmd(`title readers ${texts} public`)).status).toBe('ok');
    expect(await say(mara, `books keep ${word}`)).toBe('What I Said on Thursday is on your phone.');
    expect(await lineFor(mara)).toMatch(/ · What I Said on Thursday, line 2$/);
    const mine = (await links(mara, 'chronicle')).at(-1)!;
    expect(await say(mara, mine.types)).toMatch(/^What I Said on Thursday · page 1 of 1 1 I meant it\. 2 I did mean it\.$/);
    // …and the page it began on says where hers is told, to anybody.
    expect((await links(ben, 'wiki the promise --spoiler 1')).map((l) => l.types)).toContain(`read ${word} 2 --phone`);
    // One that names a story nobody ships reads as any other, and points to nothing.
    const odd = await save(mara, `${texts}/oddment`, { title: 'An Oddment', keywords: [`odd${word}`], tells: ['no-such-story'], lines: ['Nobody asked.'] });
    expect(odd.status, odd.text).toBe(200);
    expect(await say(mara, `books keep odd${word}`)).toBe('An Oddment is on your phone.');
    expect(await say(mara, `read odd${word}`)).toBe('An Oddment · page 1 of 1 Nobody asked.');
    expect(await links(mara, 'chronicle')).toHaveLength(3);
  }, 180_000);

  it('⛔ nothing her chronicle sends names a trope', async () => {
    await say(mara, 'chronicle');
    // The wiki is where they are named, and only there. These are what came of the one line.
    expect(JSON.stringify([mara.allFrames(), mara.allEnvelopes()])).not.toMatch(/the-promise|broken-promise|trope|The Promise/i);
  }, 60_000);
});

suite('the kit and the wiki (W5, W7)', () => {
  const PROMISE = '/morality/keep-or-break/tropes/the-promise';

  it('22. browses the kit in the CMS, then finds The Promise with grep from each of its two acts, and one the game cannot see', async () => {
    const ana = await Session.open(uniqueHandle('rel-kit'), { startLocation: LIBRARY });
    try {
      const found = await cms(ana, 'search', { q: 'the-promise' });
      expect(found.text).toContain(PROMISE);
      const row = await cms(ana, 'read', { backend: 'document', path: PROMISE });
      expect(row.status, row.text).toBe(200);
      expect(row.text).toContain('Somebody gives their word, someone else relies on it');
      for (const act of ['keep or break', 'stand by or desert']) {
        expect(await say(ana, `grep -r "${act}" /morality`), act).toContain(`${PROMISE}:`);
      }
      expect(await say(ana, 'grep -r "somebody who is relying" /morality')).toContain(`${PROMISE}:`);
      // One no game could see: Somebody Will Have Gone.
      const unseen = await say(ana, 'grep -r "being handled" /morality');
      expect(unseen).toContain('/morality/stand-by-or-desert/tropes/somebody-will-have-gone:');
      expect(await say(ana, 'cat /morality/stand-by-or-desert/tropes/somebody-will-have-gone')).not.toMatch(/key:|"key"|plot/);
      // Nobody has the pen by default.
      const theirs = await save(ana, PROMISE, { name: 'Mine' });
      expect(theirs.status, theirs.text).toBe(403);
    } finally {
      ana.close();
    }
  }, 180_000);

  it('⛔ 22b. a trope filed in a home is matched, listed and told by nobody', async () => {
    // ⚠ The CMS files a new document there as a script, whoever saves it: only code makes it a trope.
    const ana = await Session.open(uniqueHandle('rel-own'), { startLocation: LIBRARY, wizard: true });
    const ben = await Session.open(uniqueHandle('rel-met'), { startLocation: LIBRARY });
    try {
      const own = `/home/${ana.playerId}/tropes/hero${Date.now() % 1_000_000}`;
      const data = {
        name: 'The Hero', happens: 'Somebody says their name.', acts: ['keep or break', 'stand by or desert'], involved: ['everybody'], heard: ['here'], choice: 'Say it.',
        // The cast and plot of *Making an Acquaintance*, which the law pays.
        endings: [{
          name: 'You say it.', key: 'making-an-acquaintance', title: 'The Hero', cast: { teller: {}, told: {} },
          plot: [{ beat: 'tell', roles: { teller: 'teller', told: 'told' }, where: { what: 'identity' } }],
          writes: [{ to: 'teller', trait: 'honesty', valence: 100 }], telling: { text: 'Everybody heard of {{ teller }}.' },
        }],
      };
      const made = await say(ana, `eval return (async () => { await DocumentApi.save('${own}', 'trope', ${JSON.stringify(data)}); return 'EXV ' + (await DocumentApi.read('${own}')).getKind(); })()`);
      expect(made).toContain('EXV trope');
      expect(await say(ana, `cat ${own}`)).toContain('Somebody says their name.');
      await say(ana, 'introduce');
      await ana.listen(3_000).catch(() => '');
      for (const s of [ana, ben]) expect(await say(s, 'chronicle')).not.toContain('Everybody heard of');
      expect(await say(ana, 'wiki tropes --spoiler 1')).not.toContain('The Hero');
    } finally {
      for (const s of [ana, ben]) s.close();
    }
  }, 180_000);

  /** The article as it was sent, markup and all. */
  async function article(s: Session, line: string): Promise<string> {
    await say(s, line);
    return s.allFrames().map((f) => f.body).join('\n');
  }

  it('23. opens The Promise in the wiki with spoilers off, sees them folded, opens one, turns spoilers on; on the public web they are left out', async () => {
    const ana = await Session.open(uniqueHandle('rel-wiki'), { startLocation: LIBRARY });
    try {
      const folded = await article(ana, 'wiki the promise');
      expect(flat(folded)).toContain(
        'The Promise. Somebody gives their word, someone else relies on it, and then it stops being convenient. People have told it as the Pied Piper, and as the two sons, one of whom says "I will" and does not go.',
      );
      const labels = [...folded.matchAll(/<spoiler level="1" label="([^"]*)">/g)].map((m) => m[1]);
      expect(new Set(labels)).toEqual(new Set(['how it can end', 'what the game can see, and what it does about it', 'where it is told', 'writing with it']));
      expect(folded).not.toMatch(/<spoiler level="[23]"/);
      // Opening one is the client's click (the walk); asked for by typing, the whole reading is open.
      expect(await article(ana, 'wiki the promise --spoiler 1')).not.toContain('<spoiler');

      expect((await ana.cmd('settings set spoiler.appetite 1')).status).toBe('ok');
      const open = await article(ana, 'wiki the promise');
      expect(open).not.toContain('<spoiler');
      for (const fact of ['You break it and own up.', 'The Word Kept pays its promiser 3 each match, at most 15 a week.', 'The promiser gave their word to the promisee, and broke it.', 'Judges 7, in the Book of Jeruel', 'Two people and something to promise.', `Its file is ${PROMISE}.`]) {
        expect(flat(open), fact).toContain(fact);
      }
      // ⛔ Who keeps a book is on no page.
      expect(open).not.toMatch(/kept by|keeps it|readers of/i);

      // ⭐ The public web: a spoiler is not in the answer at all.
      const web = await fetch(`${URL_()}/wiki/main/the-promise`);
      const html = await web.text();
      expect(web.status).toBe(200);
      expect(html).toContain('Somebody gives their word, someone else relies on it');
      expect(html).toContain('keep or break');
      expect(html).not.toMatch(/spoiler|own up\.|Jeruel|\/morality\/|pays its promiser|something to promise|It sees|\[wiki:/i);
      const kit = await (await fetch(`${URL_()}/wiki/main/tropes`)).text();
      expect(kit).toContain('/wiki/main/the-promise');
      expect(kit).not.toMatch(/Making an Acquaintance|\[wiki:/);
      const people = await (await fetch(`${URL_()}/wiki/main/people-of-jeruel`)).text();
      expect(people).toContain('Zebulun');
      expect(people).not.toMatch(/dies old|barn burns|loses his pen/);

      expect((await ana.cmd('settings set spoiler.appetite 0')).status).toBe('ok');
      expect(await article(ana, 'wiki the promise')).toContain('<spoiler level="1"');
    } finally {
      ana.close();
    }
  }, 180_000);

  // ⚠ G1: one act or one trope alone comes later; what ships hands on the whole kit.
  it('25. the Prime Minister hands the kit on, the new holder edits a trope, and it is taken back; the two who speak for the office never had it', async () => {
    const KIT = '/compact/executive/organization/tropes';
    const OFFICE = '/compact/executive/organization/prime-minister';
    const open = (who: string): Promise<Session> => Session.open(uniqueHandle(`rel-${who}`), { startLocation: LIBRARY });
    const [ana, ben, kay] = [await open('keeper'), await open('comms'), await open('press')];
    const pm = await Session.open(uniqueHandle('rel-pm'), { startLocation: LIBRARY, offices: ['prime-minister'] });
    const stored = JSON.parse((await cms(pm, 'read', { backend: 'document', path: PROMISE })).text) as { body: string };
    const kit = JSON.parse(stored.body) as { heard: string[] };
    const edited = { ...kit, heard: [...kit.heard, 'Horatius, who said he would hold the bridge'] };
    try {
      expect(await say(pm, `house appoint ${await idOf(ben)} to communications-director at ${OFFICE}`)).toMatch(/ is now communications-director at the Office of the Prime Minister\./);
      expect(await say(pm, `house appoint ${await idOf(kay)} to press-secretary at ${OFFICE}`)).toMatch(/ is now press-secretary at the Office of the Prime Minister\./);
      const refused = async (s: Session, who: string, path = PROMISE, data: Record<string, unknown> = edited): Promise<void> => {
        const tried = await save(s, path, data);
        expect(tried.status, `${who}: ${tried.text}`).toBe(403);
      };
      await refused(ana, 'nobody yet');
      // ⛔ Nobody puts themselves in the seat, by the door every other job has.
      await say(ana, `job apply for keeper at ${KIT}`);
      await refused(ana, 'somebody who asked for the job');
      await refused(ben, 'the Communications Director');
      await refused(kay, 'the Press Secretary');

      expect(await say(pm, `house appoint ${await idOf(ana)} to keeper at ${KIT}`)).toMatch(/ is now keeper at the kit of tropes\./);
      const wrote = await save(ana, PROMISE, edited);
      expect(wrote.status, wrote.text).toBe(200);
      expect(await say(ana, 'grep -r Horatius /morality')).toContain(`${PROMISE}:`);
      const courtesy = JSON.parse((await cms(ana, 'read', { backend: 'document', path: '/morality/tropes/the-courtesy' })).text) as { body: string };
      const trope = await save(ana, '/morality/tropes/the-courtesy', JSON.parse(courtesy.body) as Record<string, unknown>);
      expect(trope.status, trope.text).toBe(200);
      // One that does not read is refused by name, and the pen reaches nothing else.
      const bad = await save(ana, PROMISE, { ...kit, acts: ['keep or break'] });
      expect(bad.status).toBe(400);
      expect(bad.text).toMatch(/the two it pulls between/);
      await refused(ben, 'the Communications Director, while somebody keeps it');

      expect(await say(pm, `house dismiss ${await idOf(ana)} at ${KIT}`)).toMatch(/ is off the books/);
      await refused(ana, 'dismissed', PROMISE, kit);
      await refused(ana, 'dismissed, a trope', '/morality/tropes/the-courtesy', JSON.parse(courtesy.body) as Record<string, unknown>);
      // ⭐ The office itself writes, whoever is or is not in the seat.
      const back = await save(pm, PROMISE, kit);
      expect(back.status, back.text).toBe(200);
    } finally {
      for (const s of [ben, kay]) await pm.cmd(`house dismiss ${await idOf(s)} at ${OFFICE}`).catch(() => undefined);
      for (const s of [ana, ben, kay, pm]) s.close();
      // The seat goes back to whom the law gives it.
      (await Session.open(uniqueHandle('rel-vacate'), { startLocation: LIBRARY, vacate: ['prime-minister'] })).close();
    }
  }, 300_000);

  it('25b. a faith is its committee\'s: a member hands on the Book of Jeruel, the scribe writes in it and nowhere else, a new Prime Minister changes nothing, and it is taken back', async () => {
    const FAITH = '/religion/jeruelism';
    const HEAD = `${FAITH}/texts/jeruel`;
    const ana = await Session.open(uniqueHandle('rel-scribe'), { startLocation: LIBRARY });
    const kay = await Session.open(uniqueHandle('rel-keeper'), { startLocation: LIBRARY });
    const pm = await Session.open(uniqueHandle('rel-pm2'), { startLocation: LIBRARY, offices: ['prime-minister'] });
    const was = JSON.parse((JSON.parse((await cms(pm, 'read', { backend: 'document', path: HEAD })).text) as { body: string }).body) as { subjects: string[] };
    const edited = { ...was, subjects: [...was.subjects, 'chimneys'] };
    let next: Session | null = null;
    try {
      expect(await say(kay, `group add ${COMMITTEE} me`), 'a stranger').not.toMatch(/is now a member/);
      expect(await say(pm, `group add ${teamOf(COMMITTEE)} me`)).toMatch(/ is now a member of /);
      expect(await say(pm, `group add ${COMMITTEE} ${await idOf(kay)}`)).toMatch(/ is now a member of the Jeruelites' committee\./);
      // The Prime Minister put her there, and has no pen over the faith.
      expect(await say(pm, `house appoint ${await idOf(ana)} to scribe at ${FAITH}`)).not.toMatch(/is now scribe/);
      expect((await save(pm, HEAD, edited)).status, 'the Prime Minister').toBe(403);
      expect((await save(ana, HEAD, edited)).status, 'before').toBe(403);
      expect(await say(kay, `house appoint ${await idOf(ana)} to scribe at ${FAITH}`)).toMatch(/ is now scribe at the Jeruelites\./);
      const wrote = await save(ana, HEAD, edited);
      expect(wrote.status, wrote.text).toBe(200);
      expect(await say(ana, 'books find chimneys')).toMatch(/^The Book of Jeruel \(scripture, [\d,]+ pages\)\.$/);
      // The pen is over the faith's own book, and nothing else: not the kit, nor who heads the faith.
      expect((await save(ana, PROMISE, {})).status, 'the kit').toBe(403);
      expect(await say(ana, `group add ${COMMITTEE} me`), 'the scribe').not.toMatch(/is now a member/);
      const row = await save(ana, FAITH, { class: '/platform/idea/Organization', data: { positions: [] } }, 'content');
      expect(row.status, row.text).toBe(403);
      // ⭐ A change of Prime Minister takes nobody off it, and the pen is still hers.
      pm.close();
      next = await Session.open(uniqueHandle('rel-pm3'), { startLocation: LIBRARY, offices: ['prime-minister'] });
      expect((await save(next, HEAD, was)).status, 'the next Prime Minister').toBe(403);
      expect((await save(kay, HEAD, was)).status, 'the committee').toBe(200);
      expect(await say(kay, `house dismiss ${await idOf(ana)} at ${FAITH}`)).toMatch(/ is off the books/);
      expect((await save(ana, HEAD, was)).status, 'after').toBe(403);
    } finally {
      const back = await save(kay, HEAD, was);
      expect(back.status, back.text).toBe(200);
      const last = await Session.open(uniqueHandle('rel-pm4'), { startLocation: LIBRARY, offices: ['prime-minister'] });
      await say(last, `group add ${teamOf(COMMITTEE)} me`);
      await say(last, `group remove ${COMMITTEE} ${kay.playerId}`);
      for (const who of [pm.playerId, last.playerId]) await say(last, `group remove ${teamOf(COMMITTEE)} ${who}`);
      last.close();
      for (const s of [ana, kay, pm, next]) if (s?.isOpen()) s.close();
      (await Session.open(uniqueHandle('rel-vacate2'), { startLocation: LIBRARY, vacate: ['prime-minister'] })).close();
    }
  }, 240_000);
});
