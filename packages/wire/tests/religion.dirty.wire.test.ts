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
  EXITS,
  LIBRARY,
  Session,
  declareFile,
  dress,
  forceDocument,
  hand,
  plain,
  restartWorld,
  stage,
  uniqueHandle,
} from '../src/harness';

declareFile({
  file: 'religion.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'compact-law', 'cultures', 'panterasbox-lounge', 'trade-hospitality', 'trade-printing'],
  dirtyReason:
    'saves a private text in a home (the purge takes the home with its person); carries off and tears the testbed ' +
    'library\'s pamphlet and writes in its notebook, turns the pages of the books on its shelf, and restarts the world',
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

/** The CMS's answer to a person, by route. */
async function cms(s: Session, route: string, query: Record<string, string>): Promise<{ status: number; text: string }> {
  const res = await fetch(`${URL_()}/api/cms/${route}?${new URLSearchParams(query).toString()}`, { headers: { cookie: s.cookie } });
  return { status: res.status, text: await res.text() };
}

/** Save over a document as a person does, through the CMS (which keeps the kind already there). */
async function save(s: Session, path: string, data: Record<string, unknown>): Promise<{ status: number; text: string }> {
  const { token } = JSON.parse((await cms(s, 'csrf', {})).text) as { token: string };
  const { version } = JSON.parse((await cms(s, 'stat', { backend: 'document', path })).text) as { version?: string };
  const res = await fetch(`${URL_()}/api/cms/write`, {
    method: 'POST',
    headers: { cookie: s.cookie, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend: 'document', path, body: JSON.stringify(data), version: version ?? 'new' }),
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
    // ⚠ Staged: nothing in the game creates a `text` yet — a new document
    // saved in the CMS is always a script. Ana edits it as her own from here.
    await forceDocument(draft, 'text', { title: 'A Quiet Word', lines: ['nothing yet'] });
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

suite('the shelf in the main room (W9)', () => {
  it.todo('1. a new player wakes and looks: the shelf is there, with two books');
  it.todo('2. reads Jeruel from the shelf, opens the contents, goes to Crossing 2, turns to the next page');
  it.todo('3. reads on past Wandering 5: the eaten chapter, then a described run as one turn');
  it.todo('4. tries to take it, tear it and search it: refused each time, in the approved lines');
  it.todo("5. a second player reads the same copy at another chapter: neither page moves the other's");
  it.todo('9. reads the Constitution at an article, on paper and phone');
  it.todo('26. the world restarts: the shelf, its open page, the kept books, places, quieted book and torn page are as they were');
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
    for (const s of [ana, ben, kay]) await dress(s);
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
    expect(await say(ana, 'tear novel page 3')).toContain('It belongs to the testbed library, and somebody else will want that page.');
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
  it.todo('12b. the phone copy of the same text is whole (W3)');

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
  it.todo('13b. in the same dark, the phone still reads (W3)');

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

  it('26. (paper) the world restarts: the shelf, where its books lie, the torn page and the notebook are as they were', async () => {
    await say(ben, 'read novel 20');
    for (const s of [ana, ben, kay]) s.close();
    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the shutdown save finished inside its grace').toBe(false);
    ana = await enter(handles.ana);
    ben = await enter(handles.ben);
    expect(await say(ben, 'look novel')).toContain('It lies open at chapter 20.');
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

suite('the phone (W3)', () => {
  it.todo('6. runs `books` with none, finds Jeruel, keeps it, walks out of reach of the shelf and reads it');
  it.todo('7. searches it for coat, opens a result at its verse, leaves, returns to the same place');
  it.todo('8. every command on the sheet once by typing alone; a sign, a sheet, a screen, a ledger and the tally board read as before');
  it.todo('14. (phone) opens the Count not knowing the hold tongue: closed there too');
  it.todo('15. opens it knowing the hold tongue, and switches to the translation at the same line');
  it.todo('20. an author replaces a described chapter with words: the phone shows them at once and the reader keeps their place; the paper copy still describes it');
});

suite('the chronicle (W6)', () => {
  it.todo('16. gives their word on a job and breaks it: the chronicle line has no reference');
  it.todo('17. keeps Jeruel: the old line now reads Judges 7, and its link opens the chapter');
  it.todo('18. quiets it, and the reference goes; turns it back on');
  it.todo('19. a second player who keeps nothing reads that chronicle: no reference');
  it.todo('21. an author publishes a second small faith that tells The Promise: the line carries both references');
  it.todo('24. writes and publishes a short text that tells The Promise, in a place they hold: their own line cites it, and as a draft no second player finds it');
});

suite('the kit and the wiki (W5, W7)', () => {
  it.todo('22. browses the kit in the CMS, then finds The Promise with grep from each of its two acts, and a situation the game cannot see');
  it.todo('23. opens The Promise in the wiki with spoilers off, sees them folded, opens one, turns spoilers on; on the public web they are left out');
  it.todo('25. the Prime Minister hands the kit on, the new holder edits a situation, and it is taken back');
});
