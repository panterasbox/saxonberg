/**
 * Religion — the SOAK drive (the requirements' § Soak drive), run by the soak
 * lane after merge (`pnpm wire:soak religion`), never by a build, a review
 * round or `/finalize`.
 *
 * - **S1 · span** — over a game month a reader keeps a text through ten edits
 *   and never loses their place: chapters before theirs are written longer,
 *   cut short, described, and written back. The reader logs out and comes
 *   home between them. Staged twin: blocking step 20 (one edit), and
 *   `BooksApp`'s own unit test (the arithmetic).
 * - **S2 · span** — in the same month, a word kept each week pays each week
 *   under the filed kit, and nothing a book does pays anybody. Staged twin:
 *   `standing-make-play.dirty` step 4 (one word).
 * - **S3 · span** — the lounge's main room is lost and made again twenty times
 *   with a day between: each time there is one shelf in it, with two books, and
 *   nothing doubled. ⚠ Not where they lie open: a room unmade by hand takes what
 *   was read since its shelf was last saved; a restart does not (step 26). Staged
 *   twin: blocking steps 1 and 26, and `bookshelf.integration.test.ts`.
 *
 * ⚠⚠ `.dirty.`: the clock moves about two months, a text is published in the
 * testbed, jobs are posted and paid, and the lounge's main room is destroyed.
 */

import { afterAll, describe as suite, expect, it } from 'vitest';
import {
  APPROACH,
  BANK,
  EXITS,
  LIBRARY,
  NOTEBOOK,
  PLAZA,
  Session,
  advanceWorldClock,
  declareFile,
  expectOk,
  fundedAccount,
  hand,
  isOwnedTestWorld,
  plain,
  storedRows,
  uniqueHandle,
} from '../src/harness';

declareFile({
  file: import.meta.url,
  packs: ['platform', 'test-fixtures', 'morality-commons', 'compact-law', 'panterasbox-lounge'],
  dirtyReason:
    'moves the clock about two months, publishes and rewrites a text in the testbed, posts and pays jobs, and destroys the lounge\'s main room twenty times',
});

const SERVER = (): string => process.env.WIRE_SERVER_URL!;
const TEXT = '/world/testbed/texts/long-road';
const EDITS = 10;
const ROOMS = Number(process.env.RELIGION_SOAK_ROOMS ?? '20');
const SHELF_LINE = 'A small bookshelf leans against the wall with two books on it.';

const log = (line: string): void => console.info(`[religion soak] ${line}`);
const flat = (said: string): string => plain(said).replace(/&quot;/g, '"').replace(/\s+/g, ' ').replace(/ ([,.])/g, '$1').trim();

const open: Session[] = [];
const kept = (s: Session): Session => {
  open.push(s);
  return s;
};
afterAll(() => {
  for (const s of open) if (s.isOpen()) s.close();
});

async function say(s: Session, line: string): Promise<string> {
  await s.drainProse();
  const r = await s.cmd(line);
  return flat(`${await r.said()} ${await s.listen(600).catch(() => '')}`);
}

/** Save a text as its author does, through the CMS. */
async function save(s: Session, path: string, data: Record<string, unknown>): Promise<void> {
  const headers = { cookie: s.cookie };
  const at = `${SERVER()}/api/cms`;
  const { token } = (await (await fetch(`${at}/csrf`, { headers })).json()) as { token: string };
  const { version } = (await (await fetch(`${at}/stat?backend=document&path=${encodeURIComponent(path)}`, { headers })).json()) as { version?: string };
  const res = await fetch(`${at}/write`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend: 'document', path, body: JSON.stringify(data), version: version ?? 'new', kind: 'text' }),
  });
  expect(res.status, await res.text()).toBe(200);
}

/** Twelve chapters, whose first six are as long as `edit` makes them; the seventh is the reader's, and never changes. */
function road(edit: number): Record<string, unknown> {
  const chapter = (id: number): Record<string, unknown> => {
    if (id === 7) return { id, lines: ['The seventh day it rained, and we walked anyway.', 'Nobody said a word until the bridge.'] };
    if (id < 7 && (id + edit) % 3 === 0) return { id, described: { pages: 1 + ((edit * id) % 9), text: `The day ${id} stopping places, and who slept badly at each.` } };
    const lines = id < 7 ? 1 + ((edit * 7 + id * 5) % 40) : 3;
    return { id, lines: Array.from({ length: lines }, (_, i) => `Day ${id}, mile ${i + 1}: the road went on, and so did we, and the cart complained of it.`) };
  };
  return { title: 'The Long Road', keywords: ['longroad'], divisions: ['chapter'], parts: Array.from({ length: 12 }, (_, i) => chapter(i + 1)) };
}

suite.skipIf(!isOwnedTestWorld())('religion · span', () => {
  it('S1, S2 · a month of edits and a word kept each week: the place is never lost, and the kept words go on paying', async () => {
    const author = kept(await Session.open(uniqueHandle('rels-author'), { startLocation: LIBRARY, committees: ['/world/testbed'] }));
    await save(author, TEXT, road(0));
    const handle = uniqueHandle('rels-reader');
    let reader = kept(await Session.open(handle, { startLocation: BANK }));
    expect(await say(reader, 'bank open')).toMatch(/account/i);
    expect(await say(reader, 'books keep longroad')).toBe('The Long Road is on your phone.');
    expect(await say(reader, 'read longroad 7 --phone')).toMatch(/^The Long Road · chapter 7 · page \d+ of \d+ The seventh day it rained/);
    expect(await say(reader, 'books')).toContain('the Long Road, at chapter 7');
    const boss = uniqueHandle('rels-boss');
    await fundedAccount(boss, 200, 'religion soak: the runs');

    const pages = new Set<string>();
    const paid: number[] = [];
    for (let edit = 1; edit <= EDITS; edit++) {
      await reader.signOut();
      await advanceWorldClock('3 days');
      await save(author, TEXT, road(edit));
      reader = kept(await Session.open(handle, { startLocation: PLAZA }));
      const page = await say(reader, 'read longroad --phone');
      log(`S1: edit ${edit} → ${page.slice(0, 60)}`);
      expect(page, `edit ${edit}`).toMatch(/^The Long Road · chapter 7 · page \d+ of \d+ The seventh day it rained, and we walked anyway\. Nobody said a word until the bridge\.$/);
      pages.add(/page (\d+ of \d+)/.exec(page)![1]!);

      if (edit % 3 !== 1) continue;
      // S2: this week's word, given and kept.
      const poster = kept(await Session.open(boss, { startLocation: PLAZA }));
      const book = await hand(poster, NOTEBOOK);
      const board = async (): Promise<string[]> => [...(await poster.prose('job')).matchAll(/\[(\d+)\]/g)].map((m) => m[1]!);
      const before = await board();
      expectOk(await poster.cmd(`job post deliver #${book} to ${APPROACH} for 3`));
      const job = (await board()).find((id) => !before.includes(id));
      expect(job, 'the week\'s job').toBeDefined();
      expectOk(await poster.cmd(`drop #${book}`));
      for (const line of [`job claim ${job}`, `get #${book}`, EXITS.plaza.approach, `drop #${book}`, 'job fulfill', EXITS.approach.plaza, `job complete ${job}`]) {
        expectOk(await reader.cmd(line));
      }
      await poster.signOut();
      await reader.listen(1_500).catch(() => '');
      // A second word to the same poster in a week pays less than the first, so the sum is not whole (+5.1).
      const lines = await say(reader, 'standing --ledger --chamber play');
      const matches = /the Word Kept \+[\d.]+ Schedule C\.3 · (\d+) match/.exec(lines);
      paid.push(Number(matches?.[1] ?? 0));
      log(`S2: after ${paid.length} kept word(s), the ledger counts ${paid.at(-1)}`);
    }
    // The page moved under them; the place did not.
    expect(pages.size).toBeGreaterThan(3);
    // ⚠ A real week may close between two of them, which starts its line again at one.
    expect(paid, paid.join(' ')).toHaveLength(4);
    for (const n of paid) expect(n, paid.join(' ')).toBeGreaterThan(0);
    const ledger = await say(reader, 'standing --ledger --chamber play');
    expect(ledger).not.toMatch(/read|book|Long Road/i);
    // Out of the winter before S3 moves the clock: a body left on the plaza freezes, and its death stops the jump.
    await reader.signOut();
    await author.signOut();
  }, 7_200_000);

  it('S3 · the lounge\'s main room changes twenty times: one shelf, two books, and nothing doubled', async () => {
    const handle = uniqueHandle('rels-lounge');
    // Whose room everybody wakes in is the world's to say, and unmaking it takes the title over it.
    const landing = JSON.stringify(storedRows('app_settings')).match(/"defaultStartLocation"[^/]*(\/world\/[a-z-]+)\//);
    expect(landing, 'where a new character wakes').not.toBeNull();
    const land = landing![1]!;
    for (let i = 1; i <= ROOMS; i++) {
      // ⭐ With no place named, everybody wakes in the main room. A wizard, when
      // the reader has gone, unmakes the room they are standing in.
      const maker = kept(await Session.open(uniqueHandle(`rels-wiz${i}`), { wizard: true, committees: [land] }));
      const reader = kept(await Session.open(handle));
      expect(await say(reader, `read jeruel ${i % 2 === 0 ? 'judges 7' : 'kings 14'}`)).toContain('The Book of Jeruel');
      await reader.signOut();
      const [room] = await maker.query('me:e', { fields: ['displayName'] });
      expectOk(await maker.cmd('destruct here'));
      maker.close();
      await advanceWorldClock('1 day');

      const back = kept(await Session.open(handle));
      const [now] = await back.query('me:e', { fields: ['displayName'] });
      expect(now!.stuffId, `change ${i}: it is another room`).not.toBe(room!.stuffId);
      const look = await say(back, 'look');
      expect(look.split(SHELF_LINE), `change ${i}: ${look}`).toHaveLength(2);
      expect(await back.query('~reachable:bookshelf', { fields: ['displayName'] }), `change ${i}`).toHaveLength(1);
      const shelf = await say(back, 'look shelf');
      for (const one of ['a copy of the Constitution', 'a copy of the Book of Jeruel']) expect(shelf.split(one), `change ${i}: ${shelf}`).toHaveLength(2);
      await back.signOut();
      log(`S3: change ${i} of ${ROOMS} held`);
    }
  }, 7_200_000);
});
