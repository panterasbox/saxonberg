/**
 * Religion — the blocking drive (docs/requirements/religion-requirements.md
 * § The drive), one pending step per row until the wave that makes it work
 * drives it. A step's number is the requirements' own.
 *
 * ⚠ `it.todo` on purpose: a pending step is counted by every run and claims
 * nothing. The wave that lands a step replaces its line, and none is deleted.
 */

import { afterAll, beforeAll, describe as suite, expect, it } from 'vitest';
import { Session, declareFile, forceDocument, plain, uniqueHandle } from '../src/harness';

declareFile({
  file: 'religion.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'compact-law', 'cultures', 'panterasbox-lounge', 'trade-hospitality'],
  dirtyReason: 'saves a private text in a home (the purge takes the home with its person)',
});

const URL_ = (): string => process.env.WIRE_SERVER_URL!;

/** One typed line and everything it said. */
async function say(s: Session, line: string): Promise<string> {
  await s.drainProse();
  const r = await s.cmd(line);
  return plain(`${await r.said()} ${await s.listen(600).catch(() => '')}`).replace(/\s+/g, ' ').trim();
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

suite('paper, in the testbed (W2)', () => {
  it.todo('10. opens the pamphlet, the novel, the directory and the manuscript: contents suit each');
  it.todo('11. writes in the notebook and reads it back in the same interface, in their own hand');
  it.todo('12. tears a page from a testbed book: the stub shows; the phone copy is whole');
  it.todo('13. reads a paper book in a dark room, and cannot; the phone still reads');
});

suite('the phone (W3)', () => {
  it.todo('6. runs `books` with none, finds Jeruel, keeps it, walks out of reach of the shelf and reads it');
  it.todo('7. searches it for coat, opens a result at its verse, leaves, returns to the same place');
  it.todo('8. every command on the sheet once by typing alone; a sign, a sheet, a screen, a ledger and the tally board read as before');
  it.todo('14. opens the Count on paper and on a phone, not knowing the hold tongue: closed in both');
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
