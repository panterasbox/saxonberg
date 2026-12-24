/**
 * The floor — the second body: the Moderators' Guild's government (floor
 * bodies plan W12, § The drive), driven over the real socket. The guild is
 * the `saxonberg` pack's (alpha-places; it was test-fixtures' under D212): its organization row and its `body` document both
 * at `/guild/moderators`, one house of its members by heads, the elected
 * Guild Master its seat (the Clerk of the Courts' office caretaker until
 * then), no executive, the Clerk attesting, every rule number its own.
 *
 * - **step 1** — K, the caretaker, rewrites the body's rule numbers (the
 *   plain document write); the Prime Minister's `config` does not reach
 *   them (step 5 proves it: the closing count certifies itself on the
 *   guild's hour while the PM's window is a week);
 * - **step 2** — a member reads the empty docket, the house's line and the
 *   vacant seat; `--in` by path, by trailing part, and naming nothing;
 * - **step 3** — X, off the roll: a draft refused (*You are not on the
 *   Moderators' Guild's roll.*), a read of the books refused with the
 *   store's line, the bare `chamber --in` the public count (R2); a member
 *   cannot write the body or the guild's row (R1);
 * - **step 4** — two members stand; X may not; a ballot waits;
 * - **step 5** — the closing count carries by heads, certifies itself, the
 *   vote opens;
 * - **step 6** — ranked ballots; one changed;
 * - **step 7** — the close: M1 seated Guild Master; `office` lists none;
 * - **step 8** — K attests; the Guild Master now admits (K refused) and
 *   holds the pen (K refused);
 * - **step 9** — the guild's bill 1 beside the Compact's bill 1: drafted,
 *   written, filed (a `--in` naming another body refused — owner ruling
 *   2026-12-12), seconded by a member (the author and X refused); each
 *   discussion named by its shortest suffix; a filed bill is nobody's to
 *   edit;
 * - **step 10** — support; the count waits certification; the Guild
 *   Master certifies; one house and no executive: enacted, the rule in
 *   force under `/guild/moderators/rules`;
 * - **step 11** — the Compact beside it, with no `--in`, untouched;
 * - **step 13** — a member admitted after a settled read is counted at the
 *   next; a member signed out stays on the roll;
 * - **step 12** — restart: every read the same; the seat, who admits and
 *   who holds the pen hold (run last).
 *
 * Step 14 (the Govern rail) is W13's render test. The office-changed event a
 * seating fires is unit-proven (FloorBodies.fixture); this drive casts no
 * streamer, so it does not read the crawl (floor D79's rule).
 *
 * Cast: P the Prime Minister and K the Clerk of the Courts (the test seam),
 * M1–M4 admitted by K, M5 and M6 later, X never admitted.
 *
 * ⚠ `.dirty.`: it admits guild members (`hires`, kept across resets),
 * files bills, opens votes and rewrites the guild's body. Reset the
 * database before each full run.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  advanceWallClock,
  restartWorld,
  PLAZA,
  SERVER_URL,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  "admits members to the Moderators' Guild (hires are kept across resets), files bills, opens votes and rewrites the guild's body";

declareFile({
  file: 'floor-bodies.dirty.wire.test.ts',
  // `saxonberg` ships the guild (its hall on B Street) and `tpa` the Authority its
  // member seat names in `issuedBy`; `compact-law` the `law` kind a draft is.
  packs: ['platform', 'saxonberg', 'tpa', 'generic-objects', 'compact-law'],
  dirtyReason: DIRTY_REASON,
});

const GUILD = '/guild/moderators';
const NOT_ON_ROLL = "You are not on the Moderators' Guild's roll.";
/** The guild's rule numbers, shortened by its caretaker for the drive (an hour stands for each window). */
const SHORT_RULE = {
  carryShare: 0.3333,
  quorumShare: 0.3333,
  buildPeriodSeconds: 3600,
  secondLapseSeconds: 86_400,
  floorLapseSeconds: 5_184_000,
  certifyWindowSeconds: 3600,
  seatVoteSeconds: 3600,
};

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (n.kind === 'refused' || n.kind === 'command-rejected' || n.kind === 'controller-rejected' || n.kind === 'validator-failed') {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

/** The CMS's write (a person's own write): `backend` and a JSON body. Answers the HTTP status and its text. */
async function write(s: Session, backend: 'document' | 'content', path: string, data: Record<string, unknown>): Promise<{ status: number; text: string }> {
  const base = SERVER_URL();
  const headers = { cookie: s.cookie };
  const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
  // A write names the version it read (mcp D8): stat for it ('new' when absent).
  const { version } = (await (
    await fetch(`${base}/api/cms/stat?backend=${backend}&path=${encodeURIComponent(path)}`, { headers })
  ).json()) as { version?: string };
  const res = await fetch(`${base}/api/cms/write`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend, path, body: JSON.stringify(data), version: version ?? 'new' }),
  });
  return { status: res.status, text: await res.text() };
}

/** The CMS's read: the status, and the JSON body when there is one. */
async function read(s: Session, backend: 'document' | 'content', path: string): Promise<{ status: number; data: Record<string, unknown> }> {
  const url = `${SERVER_URL()}/api/cms/read?backend=${backend}&path=${encodeURIComponent(path)}`;
  // A read is safe to repeat: one retry when a kept-alive socket was reset under load (ECONNRESET, seen once).
  const res = await fetch(url, { headers: { cookie: s.cookie } }).catch(() => fetch(url, { headers: { cookie: s.cookie } }));
  const body = (await res.json().catch(() => ({}))) as { content?: string; body?: string };
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(body.content ?? body.body ?? '{}') as Record<string, unknown>;
  } catch {
    data = {};
  }
  return { status: res.status, data };
}

/** A guild rule's text, as its author writes it. */
function ruleText(title: string, provision: string): Record<string, unknown> {
  return {
    title,
    instrument: 'directive',
    status: 'draft',
    version: 'v0',
    enactment: { process: 'enacted', body: "the Moderators' Guild", when: '' },
    articles: [{ id: '1', title: 'Tallies', provisions: [{ id: '1.1', text: provision }] }],
  };
}

/** The words a prompt asks (its note's `label`). */
function labelOf(prompt: unknown): string {
  const m = /"label":"((?:[^"\\]|\\.)*)"/.exec(JSON.stringify(prompt));
  return m ? (JSON.parse(`"${m[1]!}"`) as string) : '';
}

/** The `prompt-*` note a prompt frame carries. */
function promptNote(prompt: unknown): { kind: string; message?: string } {
  const notes = (prompt as { outcome?: { notes?: Array<{ kind?: string; message?: string }> } }).outcome?.notes ?? [];
  const n = notes.find((x) => x.kind?.startsWith('prompt-'));
  return { kind: n?.kind ?? '', ...(n?.message !== undefined ? { message: n.message } : {}) };
}

/** Run an application, answering each question it asks with the next answer (the hiring drive's helper). */
async function applyWith(s: Session, line: string, answers: readonly string[]): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const pending = s.cmd(line);
  for (const answer of answers) {
    let prompt = await s.awaitPrompt(20_000);
    while (promptNote(prompt).kind === 'prompt-dismissed') prompt = await s.awaitPrompt(20_000);
    const note = promptNote(prompt);
    if (note.kind === 'prompt-validation-failed') {
      s.cancelPrompt(prompt.promptId);
      await pending.catch(() => undefined);
      throw new Error(`'${line}': an answer was refused — ${note.message ?? '(no message)'} (${labelOf(prompt)})`);
    }
    s.answerPrompt(prompt.promptId, answer);
  }
  for (;;) {
    const next = await Promise.race([s.awaitPrompt(2_000).catch(() => null), pending.then(() => null)]);
    if (next === null) break;
    if (promptNote(next).kind === 'prompt-dismissed') continue;
    s.cancelPrompt(next.promptId);
    await pending.catch(() => undefined);
    throw new Error(`'${line}': asked one more question than answered — "${labelOf(next)}"`);
  }
  const r = await pending;
  return { r, text: squash(`${await r.said()} ${await s.listen(600).catch(() => '')}`) };
}

const APPLICANT_ANSWERS = ['the floor', 'never', 'to help', 'separate them and ask each what happened', 'no', 'yes', ''] as const;

let p: Session;
let k: Session;
let x: Session;
const m: Session[] = [];
const handles: Record<string, string> = {};
const mh: string[] = [];
const record: string[] = [];
/** The guild's body document as shipped (step 1 reads it). */
let shipped: Record<string, unknown> = {};

/** Guild Master — the elected member (step 7). */
const gm = (): Session => m[0]!;

suite("the floor — the second body: the Moderators' Guild's government", () => {
  beforeAll(async () => {
    handles.p = uniqueHandle('guild-p');
    handles.k = uniqueHandle('guild-k');
    handles.x = uniqueHandle('guild-x');
    p = await Session.open(handles.p!, { startLocation: PLAZA, offices: ['prime-minister'] });
    k = await Session.open(handles.k!, { startLocation: PLAZA, offices: ['clerk-of-the-courts'] });
    x = await Session.open(handles.x!, { startLocation: PLAZA });
    for (let i = 1; i <= 4; i++) {
      mh.push(uniqueHandle(`guild-m${i}`));
      m.push(await Session.open(mh[i - 1]!, { startLocation: PLAZA }));
    }
    for (const s of [x, ...m]) expectOk(await s.cmd('introduce'));
    // M1–M4 admitted by the caretaker (the Clerk's office, the guild's appointing authority until its first election).
    for (const h of mh) {
      const admitted = await say(k, `house appoint ${h} to member at ${GUILD}`);
      expectOk(admitted.r);
      expect(admitted.text, admitted.text).toMatch(/is now a member of the Moderators' Guild/);
    }
  }, 600_000);

  afterAll(async () => {
    await p?.cmd('config legislature.certifyWindowSeconds 259200').catch(() => undefined);
    for (const s of [p, k, x, ...m]) if (s?.isOpen()) s.close();
    console.log(`\n── guild drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it("step 1 [instant · player] — K, the caretaker, rewrites the body's rule numbers; the PM's `config` does not reach them", async () => {
    const before = await read(k, 'document', GUILD);
    expect(before.status, JSON.stringify(before.data)).toBe(200);
    shipped = before.data;
    expect(shipped.name).toBe("Moderators' Guild");
    expect((shipped.rule as Record<string, unknown>).certifyWindowSeconds).toBe(259_200);
    const wrote = await write(k, 'document', GUILD, { ...shipped, rule: SHORT_RULE });
    expect(wrote.status, wrote.text).toBe(200);
    const after = await read(k, 'document', GUILD);
    expect(after.data.rule).toEqual(SHORT_RULE);
    // The PM's window for the Compact moves to a week; the guild's stays its own hour (step 5).
    expectOk(await p.cmd('config legislature.certifyWindowSeconds 604800'));
    record.push("1 green: K rewrote the guild's rule numbers (an hour each); the PM set the Compact's certification window to a week");
  }, 120_000);

  it("step 2 [instant · player] — a member reads the empty docket, the house, the vacant seat; `--in` by path, by part, naming nothing", async () => {
    const docket = await say(m[0]!, 'bill --in moderators');
    expectOk(docket.r);
    expect(docket.text, docket.text).toContain('Seeking a second: none.');
    expect(docket.text, docket.text).toContain('On the floor: none.');
    expect(docket.text, docket.text).not.toContain('Prime Minister');
    const house = await say(m[0]!, 'chamber --in moderators');
    expectOk(house.r);
    expect(house.text, house.text).toContain("The Moderators' Guild — Guild Master: vacant · members 4 · quorum 1 of 4");
    // ⭐ Owner ruling 2026-12-12: nothing waits, so the line says nothing of waiting.
    expect(house.text, house.text).not.toMatch(/waiting certification/i);
    const seat = await say(m[0]!, 'election --in moderators');
    expectOk(seat.r);
    expect(seat.text, seat.text).toContain("Guild Master of the Moderators' Guild — vacant. Nominations open: nobody standing.");
    for (const word of ['guild/moderators', '/guild/moderators']) {
      expect((await say(m[0]!, `chamber --in ${word}`)).text).toBe(house.text);
    }
    const none = await say(m[0]!, 'chamber --in nothing');
    expect(none.text, none.text).toContain('There is no body called nothing.');
    expect(reasonOf(none.r)).toBe('floor-no-such-body');
    record.push(`2 green: the docket empty; "${house.text}"; "${seat.text}"; --in by path and by part the same; --in nothing refused`);
  }, 120_000);

  it("step 3 [instant · player] — X, off the roll: the draft refused; the books refused; the bare `chamber --in` the count; a member writes nothing (R1)", async () => {
    const draft = await say(x, 'bill draft "Publish every tally" --in moderators');
    expect(draft.text, draft.text).toContain(NOT_ON_ROLL);
    expect(reasonOf(draft.r)).toBe('floor-not-on-roll');
    const books = await say(x, 'bill --in moderators');
    expect(reasonOf(books.r), books.text).toBe('document-read-denied');
    expect(books.text, books.text).toMatch(/You hold no title over \/guild\/moderators\S*, and it is not public\./);
    for (const line of ['election --in moderators', 'chamber members --in moderators']) {
      expect(reasonOf((await say(x, line)).r), line).toBe('document-read-denied');
    }
    // R2: the bare `chamber --in` — the count, never a name.
    const counted = await say(x, 'chamber --in moderators');
    expect(counted.text, counted.text).toContain("The Moderators' Guild — Guild Master: vacant · members 4");
    expect(counted.text, counted.text).not.toMatch(/quorum/);
    // R1: a member reads and does not write — not the body, not the guild's row.
    const body = await write(m[3]!, 'document', GUILD, { ...shipped, rule: { ...SHORT_RULE, seatVoteSeconds: 60 } });
    expect(body.status, body.text).not.toBe(200);
    const row = await read(k, 'content', GUILD);
    expect(row.status).toBe(200);
    const rowWrite = await write(m[3]!, 'content', GUILD, row.data);
    expect(rowWrite.status, rowWrite.text).not.toBe(200);
    expect((await read(k, 'document', GUILD)).data.rule).toEqual(SHORT_RULE);
    record.push(`3 green: X's draft refused (${NOT_ON_ROLL}); X's reads refused (${books.text}); X's count "${counted.text}"; M4's writes refused (${body.status}, ${rowWrite.status})`);
  }, 120_000);

  it("step 4 [instant · player] — M1 and M2 stand; X may not; a ballot is refused while nominations are open", async () => {
    const stood = await say(m[0]!, `election stand --in moderators "I'll publish every case's tally the day it closes."`);
    expect(stood.text, stood.text).toContain("You stand for Guild Master of the Moderators' Guild. Your statement is on the record.");
    expect((await say(m[1]!, 'election stand --in moderators "Steady hands."')).text).toContain("You stand for Guild Master of the Moderators' Guild.");
    const stranger = await say(x, 'election stand --in moderators "me too"');
    expect(stranger.text, stranger.text).toContain(NOT_ON_ROLL);
    const ballot = await say(m[2]!, `election vote --in moderators ${mh[0]}`);
    expect(ballot.text, ballot.text).toContain('Nominations are still open.');
    const list = await say(m[2]!, 'election --in moderators');
    expect(list.text, list.text).toContain(`: "I'll publish every case's tally the day it closes."`);
    expect(list.text, list.text).toContain(': "Steady hands."');
    record.push(`4 green: M1 and M2 stood; X refused; a ballot refused while open — "${list.text}"`);
  }, 120_000);

  it('step 5 [staged] — M1–M3 close, M4 keeps; the closing count carries by heads, certifies itself on the guild\'s hour; the vote opens', async () => {
    for (const s of m.slice(0, 3)) {
      const r = await say(s, 'election close --in moderators');
      expect(r.text, r.text).toContain("You support closing nominations for Guild Master of the Moderators' Guild. Your support grows the longer you hold it.");
    }
    expect((await say(m[3]!, 'election keep --in moderators')).text).toContain('You support keeping nominations open.');
    await advanceWallClock('40 minutes');
    const waiting = await say(m[3]!, 'election --in moderators');
    expect(waiting.text, waiting.text).toMatch(/Closing nominations: support \d+% · keep \d+% · quorum met · certifies itself [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?/);
    // The guild's own hour, not the PM's week (step 1).
    await advanceWallClock('70 minutes');
    const open = await say(m[3]!, 'election --in moderators');
    expect(open.text, open.text).toMatch(/nominations closed [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?\. The vote is open until [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?\./);
    record.push(`5 green: the closing count carried by heads and certified itself within the guild's hour — "${open.text}"`);
  }, 600_000);

  it('step 6 [instant · player] — ranked ballots; one changed', async () => {
    const first = await say(m[0]!, `election vote --in moderators ${mh[0]} ${mh[1]}`);
    expect(first.text, first.text).toMatch(/Your ballot: 1\. \S+, 2\. \S+\. You can change it until/);
    expect((await say(m[1]!, `election vote --in moderators ${mh[1]} ${mh[0]}`)).text).toContain('Your ballot: 1.');
    expect((await say(m[2]!, `election vote --in moderators ${mh[0]}`)).text).toContain('Your ballot: 1.');
    expect((await say(m[3]!, `election vote --in moderators ${mh[1]}`)).text).toContain('Your ballot: 1.');
    // M4 changes theirs.
    expect((await say(m[3]!, `election vote --in moderators ${mh[0]} ${mh[1]}`)).text).toContain('Your ballot: 1.');
    const stranger = await say(x, `election vote --in moderators ${mh[0]}`);
    expect(stranger.text, stranger.text).toContain(NOT_ON_ROLL);
    record.push('6 green: M1–M4 ranked; M4 changed theirs; X refused');
  }, 120_000);

  it('step 7 [staged] — the close: M1 seated Guild Master; unattested; `office` lists no Guild Master', async () => {
    await advanceWallClock('70 minutes');
    const one = await say(m[2]!, 'election --in moderators');
    expect(one.text.toLowerCase(), one.text).toMatch(
      new RegExp(`guild master of the moderators' guild — ${mh[0]!.toLowerCase()}, seated [a-z]{3} [a-z]{3} \\d{1,2}, \\d{1,2}:\\d\\d [ap]m ?( \\d\\d:\\d\\d)?\\. unattested\\.`),
    );
    expect(one.text, one.text).toMatch(/Round 1: /);
    const house = await say(m[2]!, 'chamber --in moderators');
    expect(house.text.toLowerCase(), house.text).toContain(`the moderators' guild — guild master: ${mh[0]!.toLowerCase()}`);
    const counted = await say(x, 'chamber --in moderators');
    expect(counted.text.toLowerCase(), counted.text).toContain(`guild master: ${mh[0]!.toLowerCase()} · members 4`);
    const office = await say(x, 'office');
    expect(office.text, office.text).not.toMatch(/Guild Master/);
    record.push(`7 green: M1 seated — "${one.text}"; the count names them; office lists no Guild Master`);
  }, 600_000);

  it('step 8 [instant · player] — K attests; the Guild Master now admits (K refused) and holds the pen (K refused)', async () => {
    const attested = await say(k, 'election attest --in moderators');
    expect(attested.text.toLowerCase(), attested.text).toContain(`you attest the moderators' guild's election of ${mh[0]!.toLowerCase()}. on the record.`);
    expect((await say(m[2]!, 'election --in moderators')).text).toMatch(/Attested\./);
    // A fifth applies through the guild's ad.
    mh.push(uniqueHandle('guild-m5'));
    m.push(await Session.open(mh[4]!, { startLocation: PLAZA }));
    expectOk(await m[4]!.cmd('introduce'));
    const ads = await say(m[4]!, 'job ads');
    const n = /(\d+) Moderators' Guild — by the Moderators' Guild/.exec(ads.text)?.[1];
    expect(n, ads.text).toBeTruthy();
    const applied = await applyWith(m[4]!, `job apply ${n}`, APPLICANT_ANSWERS);
    expect(applied.text, applied.text).toContain("to the Moderators' Guild is filed.");
    // G-B3: the caretaker no longer admits; the Guild Master does.
    const caretaker = await say(k, `house appoint ${mh[4]} to member at ${GUILD}`);
    expect(reasonOf(caretaker.r), caretaker.text).not.toBeNull();
    const waiting = await say(gm(), 'house applications');
    expect(waiting.text.toLowerCase(), waiting.text).toContain(mh[4]!.toLowerCase());
    const admitted = await say(gm(), `house appoint ${mh[4]} to member at ${GUILD}`);
    expectOk(admitted.r);
    expect(admitted.text, admitted.text).toMatch(/is now a member of the Moderators' Guild/);
    // The pen: the Guild Master writes the body; the caretaker no longer can.
    const kWrite = await write(k, 'document', GUILD, { ...shipped, rule: SHORT_RULE });
    expect(kWrite.status, kWrite.text).not.toBe(200);
    const gmWrite = await write(gm(), 'document', GUILD, { ...shipped, rule: SHORT_RULE });
    expect(gmWrite.status, gmWrite.text).toBe(200);
    record.push(`8 green: K attested; K's admission refused (${reasonOf(caretaker.r)}: ${caretaker.text}); the Guild Master admitted M5; K's write refused, the Guild Master's written`);
  }, 300_000);

  it("step 9 [instant · player] — the guild's bill 1 beside the Compact's bill 1: filed, seconded; each discussion its shortest suffix; a filed bill is nobody's to edit", async () => {
    // The Compact's bill 1, by X (the Compact's floor is everyone's).
    const compactDraft = await say(x, 'bill draft "Standing from tallies"');
    const cm = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./.exec(compactDraft.text);
    expect(cm, compactDraft.text).not.toBeNull();
    expect((await write(x, 'document', cm![1]!, ruleText('Standing from tallies', 'A tally is standing.'))).status).toBe(200);
    expect((await say(x, `bill file ${cm![2]}`)).text).toMatch(/Filed bill 1, /);

    const drafted = await say(m[1]!, 'bill draft "Publish every tally" --in moderators');
    const dm = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\. Write its text, then `?bill file ([a-z0-9-]+)/.exec(drafted.text);
    expect(dm, drafted.text).not.toBeNull();
    const [, path, name] = dm!;
    // The author writes the text and keeps the draft's own markers (its body among them, D139).
    const draft = await read(m[1]!, 'document', path!);
    expect(draft.data.body, JSON.stringify(draft.data)).toBe(GUILD);
    const text = { ...draft.data, ...ruleText('Publish every tally', "Every case's tally is published the day it closes.") };
    expect((await write(m[1]!, 'document', path!, text)).status).toBe(200);
    // ⭐ Owner ruling 2026-12-12 (D196): a `--in` naming another body than the draft's is refused.
    const other = await say(m[1]!, `bill file ${name} --in legislature`);
    expect(other.text, other.text).toContain(`${name} is a draft for the Moderators' Guild.`);
    const filed = await say(m[1]!, `bill file ${name} --in moderators`);
    expect(filed.text, filed.text).toContain('Filed bill 1, "Publish every tally". Its text is frozen. It needs a second.');
    // The Compact's docket does not show it; the guild's does.
    const compactDocket = await say(m[1]!, 'bill');
    expect(compactDocket.text, compactDocket.text).not.toContain('Publish every tally');
    expect((await say(m[1]!, 'bill --in moderators')).text).toMatch(/Seeking a second: 1 Publish every tally/);
    // Seconds: not the author's, not X's; M3's.
    expect((await say(m[1]!, 'bill second 1 --in moderators')).text).toContain('A bill needs a second from another member.');
    expect((await say(x, 'bill second 1 --in moderators')).text).toContain(NOT_ON_ROLL);
    const seconded = await say(m[2]!, 'bill second 1 --in moderators');
    expect(seconded.text, seconded.text).toContain('Seconded bill 1. It is on the floor. (A second is not support.)');
    // ⭐ G-B8: each discussion named by its shortest unambiguous suffix, for its reader.
    const guildBill = await say(m[1]!, 'bill 1 --in moderators');
    expect(guildBill.text, guildBill.text).toContain('Discussion: forum moderators/bill-1');
    const compactBill = await say(m[1]!, 'bill 1');
    const compactName = /Discussion: forum (\S+)/.exec(compactBill.text)?.[1] ?? '';
    expect(compactName, compactBill.text).toMatch(/\/bill-1$/);
    expect(compactName).not.toBe('moderators/bill-1');
    expect((await say(x, 'bill 1')).text).toContain('Discussion: forum bill-1');
    const opened = await say(m[1]!, 'forum read moderators/bill-1');
    expect(reasonOf(opened.r), opened.text).toBeNull();
    const ambiguous = await say(m[1]!, 'forum read bill-1');
    expect(ambiguous.text, ambiguous.text).toMatch(/bill-1 names more than one subject: \S+, \S+\. Give the path\./);
    const xs = await say(x, 'forum read bill-1');
    expect(reasonOf(xs.r), xs.text).toBeNull();
    // A filed bill is nobody's to edit — not even the Guild Master's; X cannot read it.
    const bill = await read(gm(), 'document', `${GUILD}/bills/1`);
    expect(bill.status).toBe(200);
    expect((await write(gm(), 'document', `${GUILD}/bills/1`, bill.data)).status).not.toBe(200);
    expect((await read(x, 'document', `${GUILD}/bills/1`)).status).not.toBe(200);
    record.push(`9 green: guild bill 1 filed (--in legislature refused), seconded by M3; the Compact's bill 1 beside it; discussions moderators/bill-1 and ${compactName}; a bare bill-1 ambiguous for M2, the Compact's for X; the filed bill unwritable, unreadable by X`);
  }, 300_000);

  it('step 10 [staged] — support; the count waits; the Guild Master certifies; one house, no executive: enacted, the rule in force', async () => {
    for (const s of m.slice(0, 3)) expect((await say(s, 'bill support 1 --in moderators')).text).toContain('You support bill 1.');
    await advanceWallClock('40 minutes');
    const house = await say(m[3]!, 'chamber --in moderators');
    expect(house.text, house.text).toMatch(/waiting certification: bill 1/);
    expect((await say(m[3]!, 'chamber certify 1 --in moderators')).text).toMatch(/Only the house's Guild Master certifies its count early\./);
    const certified = await say(gm(), 'chamber certify 1 --in moderators');
    expect(certified.text, certified.text).toContain("You certify the Moderators' Guild's count on bill 1: carried.");
    const docket = await say(m[3]!, 'bill --in moderators');
    expect(docket.text, docket.text).toContain('1 passed — enacted.');
    const one = await say(m[3]!, 'bill 1 --in moderators');
    expect(one.text, one.text).toMatch(/Passed by the Moderators' Guild, [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?; enacted\./);
    const law = await read(m[3]!, 'document', `${GUILD}/rules/publish-every-tally`);
    expect(law.status, JSON.stringify(law.data)).toBe(200);
    expect(law.data.status).toBe('in-force');
    expect((law.data.enactment as { deliberation?: string[] }).deliberation).toEqual([`${GUILD}/bills/1`]);
    record.push(`10 green: the Guild Master certified; "${one.text.slice(0, 160)}…"; the rule in force at ${GUILD}/rules/publish-every-tally`);
  }, 600_000);

  it('step 11 [instant · player] — the Compact beside it, with no `--in`: its three houses and seats, untouched', async () => {
    const chambers = await say(x, 'chamber');
    expect(chambers.text, chambers.text).toMatch(/The Capital House — Speaker: vacant · members \d+ · quorum [\d,]+ of [\d,]+/);
    expect(chambers.text, chambers.text).toMatch(/The Labor House — Speaker: vacant/);
    expect(chambers.text, chambers.text).toMatch(/The Consumer House — Speaker: vacant/);
    const elections = await say(x, 'election');
    expect(elections.text, elections.text).toContain(
      'Speakers: Capital House — vacant. Nominations open: nobody standing. Labor House — vacant. Nominations open: nobody standing. Consumer House — vacant. Nominations open: nobody standing.',
    );
    const docket = await say(x, 'bill');
    expect(docket.text, docket.text).toMatch(/Seeking a second: 1 Standing from tallies/);
    expect(docket.text, docket.text).toContain('Awaiting the Prime Minister: none.');
    record.push('11 green: the Compact reads as it always has');
  }, 120_000);

  it('step 13 [staged] — a member admitted after a settled read is counted at the next; a member signed out stays on the roll', async () => {
    const before = await say(m[2]!, 'chamber --in moderators');
    expect(before.text, before.text).toMatch(/members 5 /);
    mh.push(uniqueHandle('guild-m6'));
    m.push(await Session.open(mh[5]!, { startLocation: PLAZA }));
    expectOk(await m[5]!.cmd('introduce'));
    expectOk((await say(gm(), `house appoint ${mh[5]} to member at ${GUILD}`)).r);
    expect((await say(m[2]!, 'chamber --in moderators')).text).toMatch(/members 6 /);
    m[3]!.close();
    await new Promise((res) => setTimeout(res, 3_000));
    await advanceWallClock('10 minutes');
    expect((await say(m[2]!, 'chamber --in moderators')).text).toMatch(/members 6 /);
    record.push('13 green: M6 admitted after a read and counted at the next; M4 signed out and still on the roll');
  }, 300_000);

  it('step 12 [staged] — restart: every read the same; the seat, who admits and who holds the pen hold', async () => {
    const reads = ['bill --in moderators', 'bill 1 --in moderators', 'chamber --in moderators', 'election --in moderators'];
    const before = new Map<string, string>();
    for (const line of reads) before.set(line, (await say(m[2]!, line)).text);
    const lawBefore = await read(m[2]!, 'document', `${GUILD}/rules/publish-every-tally`);
    const electionBefore = await read(m[2]!, 'document', `${GUILD}/elections/members/1`);
    expect(electionBefore.status).toBe(200);

    for (const s of [p, k, x, ...m]) if (s.isOpen()) s.close();
    await restartWorld();
    m[0] = await Session.open(mh[0]!, { startLocation: PLAZA });
    m[2] = await Session.open(mh[2]!, { startLocation: PLAZA });
    k = await Session.open(handles.k!, { startLocation: PLAZA });
    for (const line of reads) {
      const after = (await say(m[2]!, line)).text;
      expect(after, `\`${line}\` after the restart\n  before: ${before.get(line)}\n  after:  ${after}`).toBe(before.get(line));
    }
    expect(await read(m[2]!, 'document', `${GUILD}/rules/publish-every-tally`)).toEqual(lawBefore);
    expect(await read(m[2]!, 'document', `${GUILD}/elections/members/1`)).toEqual(electionBefore);
    // The seat, and with it the pen: the Guild Master writes; the caretaker does not.
    expect((await write(k, 'document', GUILD, { ...shipped, rule: SHORT_RULE })).status).not.toBe(200);
    expect((await write(gm(), 'document', GUILD, { ...shipped, rule: SHORT_RULE })).status).toBe(200);
    record.push(`12 green: after a restart ${reads.length} reads, the rule and the election record read the same; the Guild Master holds the pen, the caretaker does not`);
  }, 2_000_000);
});
