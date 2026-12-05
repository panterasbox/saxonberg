/**
 * ⭐⭐ The durable-record drive — the exit criterion for the durable-record
 * build (the requirements' blocking drive; the model is
 * docs/subsystems/archive.md).
 *
 * Tests build state; this USES it. A person outlives the night: a newcomer
 * makes a character, earns standing and makes it their Compact character;
 * the Record is copied (encrypted, to the box and the archive repo); the
 * Archivist arms the reset; the reset runs and the person comes back as
 * themselves, with their standing, arriving as a newcomer would; a copy that
 * cannot reach the repo is said; the drill passes; the world's database is
 * dropped outright and restored from the copy; and a restart reads it all
 * back.
 *
 * ⚠ Staging (plan § Test & gate strategy):
 *  - "jump past 04:00" is `testharness archive-night` — the warden's night,
 *    fired now: the copy, then the reset in its mode;
 *  - standing is `testharness standing-history 1 <player>` — a week of the
 *    three ledgers for one present person;
 *  - the repo failing is `breakArchiveRepo()` (the bare remote moved away);
 *  - the drill and the restore are the box tool (`runArchiveTool`), as the
 *    operator runs them, against the worktree's own database;
 *  - total loss is `dropWorldDatabase()`, with the world down.
 *
 * ⚠ The world is dropped at the start too, so step 3 can read *"none yet"*:
 * the Record's log is durable, and a reused database carries the last run's.
 *
 * Step 12 reads the LIVE world and is the owner's (the standup, then a
 * deploy) — it is not in this file.
 *
 * Run: `WIRE_BOOT=1 pnpm -C packages/wire wire durable-record.dirty` (owned
 * world — the drop, the restore and the restarts need it).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  restartWorld,
  stopWorld,
  isOwnedTestWorld,
  dropWorldDatabase,
  runArchiveTool,
  breakArchiveRepo,
  mendArchiveRepo,
  newestBoxCopy,
  WIRE_ARCHIVE_REMOTE,
} from '../src/harness';
import { SERVER_URL } from '../src/harness/session';

export const DIRTY_REASON =
  'drops the worktree database twice (once to start from an empty Record, once as the staged total ' +
  'loss) and restores it from a copy; arms the nightly reset in enforce and runs it, which wipes the ' +
  'world state; writes copies to the test box and commits them to the test archive repo';

declareFile({
  file: 'durable-record.dirty.wire.test.ts',
  packs: ['platform', 'world-seed'],
  dirtyReason: DIRTY_REASON,
});

const OWNED = isOwnedTestWorld();
const MOT = 'minister-of-trade';

const REASON = 'the demo world resets nightly';
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** Prose as read: tags stripped, the entities a row's markup carries decoded. */
const text = (s: string): string =>
  plain(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+$/gm, '');
const log = (label: string, t: string): void => console.info(`[durable drive] ${label}: ${t.slice(0, 1500)}`);

let aHandle = '';
let aName = '';
let a: Session | undefined;
let founder: Session | undefined;
let seated: Session | undefined;
/** The `office` roster's Minister of Trade line, seated before the night. */
let seatedLine = '';
/** What `standing` and `score` said before the night, to read back after it. */
let standingBefore = '';
let fingerprintShort = '';
/** The first copy's counts — the standing and the identities the Record held before the night. */
let copiedBefore = { identities: 0, standing: 0 };

/** A copy's counts on the dashboard, or null. */
function copyCounts(dash: string): { identities: number; standing: number } | null {
  const m = /(\d[\d,]*) identities, (\d[\d,]*) standing entries/.exec(dash);
  return m ? { identities: Number(m[1]!.replace(/,/g, '')), standing: Number(m[2]!.replace(/,/g, '')) } : null;
}

async function say(s: Session, cmd: string): Promise<string> {
  return text(await (await s.cmd(cmd)).said());
}

async function refused(s: Session, cmd: string): Promise<string> {
  const r = await s.cmd(cmd);
  const said = text(await r.said());
  expect(r.status, `'${cmd}' should be refused: ${said}`).not.toBe('ok');
  return said;
}

/** `standing`, without the lines that move by the minute (none should, but read only the bands). */
function bands(s: string): string {
  return s
    .split('\n')
    .filter((l) => /Play|Make|Fund|Renown|band|dormant|shown on/i.test(l))
    .join('\n')
    .trim();
}

function sha256(b: Buffer): string {
  return createHash('sha256').update(b).digest('hex');
}

async function frontDoor(): Promise<{ resetPolicy?: string }> {
  const res = await fetch(`${SERVER_URL()}/auth/status`);
  return (await res.json()) as { resetPolicy?: string };
}

async function signIn(handle: string): Promise<Session> {
  const s = await Session.open(handle);
  await s.drainProse();
  await s.cmd('wake');
  return s;
}

beforeAll(async () => {
  if (!OWNED) return;
  // An empty Record to start from (see the header).
  await stopWorld();
  await dropWorldDatabase();
  mendArchiveRepo();
  await restartWorld();
}, 900_000);

afterAll(() => {
  mendArchiveRepo();
  for (const s of [a, founder, seated]) if (s?.isOpen()) s.close();
});

suite.skipIf(!OWNED)('the durable record — a person outlives the night', () => {
  it('step 1 [instant · player] — a newcomer makes a character and makes it their Compact character', async () => {
    aHandle = uniqueHandle('dr-new');
    aName = `Durab${Math.random().toString(36).replace(/[^a-z]/g, '').slice(0, 5)}`;
    a = await Session.embody(aHandle, { name: aName });
    // Arrived dressed, with the phone and the Note — the issuance moved onto the body (D17).
    expect(await say(a, 'wallet')).toMatch(/Arrival Note/);
    expect(await say(a, 'inventory')).toMatch(/phone/i);
    const compact = await say(a, 'player compact');
    // An account's first character is its Compact character already.
    expect(compact).toMatch(new RegExp(`${aName} is (?:already )?your Compact character`));
  }, 240_000);

  it('step 2 [instant · staged] — staged standing shows on the Compact character', async () => {
    founder = await Session.open('founder');
    const staged = await say(founder, `testharness standing-history 1 ${aName}`);
    log('2 staged', staged);
    expect(staged).toMatch(/has standing history/);
    // The folds run on their own cadence; read the ledger-backed bands.
    await pause(3_000);
    standingBefore = bands(await say(a!, 'standing'));
    log('2 standing', standingBefore);
    expect(standingBefore.length).toBeGreaterThan(0);
  }, 180_000);

  it('step 3 [instant · player] — the Archivist is the founder by default, nothing copied yet, and `office` lists the seat', async () => {
    const dash = await say(a!, 'archive');
    log('3 archive', dash);
    expect(dash).toMatch(/The Record · kept by the Archivist \(the founder, by default\)/);
    expect(dash).toMatch(/Last copy: none yet\./);
    expect(dash).toMatch(/Last drill: none yet\./);
    expect(dash).toMatch(/The nightly reset: off\./);
    expect(await say(a!, 'office')).toMatch(/Archivist/);
  }, 120_000);

  it('step 4 [short · staged] — the night: a copy, both places, a fingerprint, unreadable without the key', async () => {
    // A seated holder now, so step 7 can read the seat back across the reset.
    seated = await Session.open(uniqueHandle('dr-seat'), { offices: [MOT] });
    seatedLine = (await say(a!, 'office')).split('\n').find((l) => l.includes('Minister of Trade'))?.trim() ?? '';
    expect(seatedLine).not.toMatch(/by default|the founder$/);
    expect(await say(founder!, 'testharness archive-night')).toMatch(/The night has run/);
    const dash = await say(a!, 'archive');
    log('4 archive', dash);
    const copy = /Last copy: (\d\d:\d\d today) · (\d[\d,]*) identities, (\d[\d,]*) standing entries · [\d.]+ (?:MB|KB|B) · fingerprint (\w{4}…\w{4})/.exec(dash);
    expect(copy, dash).not.toBeNull();
    expect(Number(copy![2]!.replace(/,/g, ''))).toBeGreaterThanOrEqual(3);
    expect(Number(copy![3]!.replace(/,/g, ''))).toBeGreaterThan(0);
    expect(dash).toMatch(/landed in the archive repo and on the box\./);
    fingerprintShort = copy![4]!;
    copiedBefore = copyCounts(dash)!;
    // The file on the box, and the same file in the archive repo.
    const file = newestBoxCopy();
    expect(file).not.toBeNull();
    const bytes = readFileSync(file!);
    const fp = sha256(bytes);
    expect(`${fp.slice(0, 4)}…${fp.slice(-4)}`).toBe(fingerprintShort);
    const pushed = execFileSync('git', ['--git-dir', WIRE_ARCHIVE_REMOTE, 'show', 'main:record.age']);
    expect(sha256(pushed)).toBe(fp);
    // ⭐ Not readable without the key: not JSON, not gzip, no names in it.
    expect(() => JSON.parse(bytes.toString('utf-8'))).toThrow();
    expect(() => gunzipSync(bytes)).toThrow();
    expect(bytes.toString('latin1')).not.toContain(aName);
  }, 240_000);

  it('step 5 [instant · player] — a non-Archivist is refused, and `config` points at `archive`', async () => {
    expect(await refused(a!, 'archive reset enforce "x"')).toMatch(/Only the Archivist may arm or disarm the nightly reset\./);
    expect(await refused(a!, 'archive reset enforce')).toMatch(/Only the Archivist may arm or disarm the nightly reset\./);
    // The founder holds the Prime Minister's seat, so `config` reaches the write — and the write says whose dial it is.
    expect(await refused(founder!, 'config world.reset.mode enforce')).toMatch(/The nightly reset is the Archivist's: archive reset\./);
    // A reason is required, of the Archivist too.
    expect(await refused(founder!, 'archive reset enforce')).toMatch(/Say why: archive reset enforce "<reason>"\./);
  }, 120_000);

  it('step 6 [instant · staged] — the Archivist arms the reset with a reason; the log and the front door say so', async () => {
    const armed = await say(founder!, `archive reset enforce "${REASON}"`);
    expect(armed).toMatch(/The nightly reset: armed \(enforce\) · next at 04:00 · never touches identities or standing\./);
    const logged = await say(a!, 'archive log');
    log('6 log', logged);
    expect(logged).toMatch(new RegExp(`reset +armed \\(enforce\\) · the founder · "${REASON}"`));
    expect((await frontDoor()).resetPolicy).toBe(REASON);
  }, 120_000);

  it('step 7 [short · staged] — the reset: the world is fresh, the person is themselves', async () => {
    const newcomerKit = await say(a!, 'inventory');
    a!.close();
    seated!.close();
    await pause(8_000);
    expect(await say(founder!, 'testharness archive-night')).toMatch(/The night has run/);
    a = await signIn(aHandle);
    // The same character: name and species.
    const score = await say(a, 'score');
    log('7 score', score);
    expect(score).toContain(aName);
    // Arrived as a newcomer: dressed, the phone, a fresh Arrival Note — and nothing else.
    expect(await say(a, 'wallet')).toMatch(/Arrival Note/);
    expect(await say(a, 'inventory')).toBe(newcomerKit);
    // Still the Compact character, with the same standing.
    expect(bands(await say(a, 'standing'))).toBe(standingBefore);
    // The census: the seat held before is held after; the reserve and the conduct log still read.
    expect(await say(a, 'office')).toContain(seatedLine);
    expect((await founder!.cmd('reserve')).status).toBe('ok');
    expect((await a.cmd('conduct log')).status).toBe('ok');
  }, 300_000);

  it('step 8 [staged] — a copy the repo cannot take is said; the box copy landed', async () => {
    breakArchiveRepo();
    try {
      expect(await say(founder!, 'testharness archive-night')).toMatch(/The night has run/);
    } finally {
      mendArchiveRepo();
    }
    a = a!.isOpen() ? a : await signIn(aHandle);
    const dash = await say(a!, 'archive');
    log('8 archive', dash);
    expect(dash).toMatch(/Last copy: \d\d:\d\d today · FAILED: the archive repo could not be reached\. Landed on the box only\./);
    expect(newestBoxCopy()).not.toBeNull();
  }, 300_000);

  it('step 9 [staged] — the drill passes, and the log has it', async () => {
    // A good copy first (the last night's push failed): the drill reads the box's newest.
    expect(await say(founder!, 'testharness archive-night')).toMatch(/The night has run/);
    // ⭐ Two resets later, the Record still holds every identity and every
    // standing entry it held before the first (the B2 proof that standing
    // survived — the bands read *dormant* either way).
    a = a!.isOpen() ? a : await signIn(aHandle);
    const after = copyCounts(await say(a!, 'archive'));
    expect(after, 'the night after the resets made a copy').not.toBeNull();
    expect(after!.identities).toBeGreaterThanOrEqual(copiedBefore.identities);
    expect(after!.standing).toBeGreaterThanOrEqual(copiedBefore.standing);
    const run = runArchiveTool(['drill', 'the monthly drill']);
    expect(run.status, run.stderr || run.stdout).toBe(0);
    a = a!.isOpen() ? a : await signIn(aHandle);
    expect(await say(a!, 'archive')).toMatch(/Last drill: \d\d:\d\d today · restored into a scratch world and read back · passed\./);
    expect(await say(a!, 'archive log')).toMatch(/drill +passed · the founder · "the monthly drill"/);
  }, 300_000);

  it('step 10 [staged] — total loss: the database dropped, restored from the copy, the world rebuilt', async () => {
    for (const s of [a, founder, seated]) if (s?.isOpen()) s.close();
    await stopWorld();
    await dropWorldDatabase();
    const run = runArchiveTool(['restore', 'the cluster was lost']);
    expect(run.status, run.stderr || run.stdout).toBe(0);
    expect(run.stdout).toMatch(/users/);
    await restartWorld();
    a = await signIn(aHandle);
    expect(await say(a, 'score')).toContain(aName);
    expect(await say(a, 'wallet')).toMatch(/Arrival Note/);
    expect(bands(await say(a, 'standing'))).toBe(standingBefore);
    expect(await say(a, 'office')).toContain(seatedLine);
    const logged = await say(a, 'archive log');
    log('10 log', logged);
    const first = logged.split('\n').find((l) => /^\s+\S/.test(l)) ?? '';
    expect(first).toMatch(/restore +.*users.* · the founder · "the cluster was lost"/);
    // ⭐ The reset's arming lives in `app_settings`, which is not in the
    // durable set: after a total loss the reset is OFF until the Archivist
    // arms it again — the safe side of a lost setting.
    expect(await say(a, 'archive')).toMatch(/The nightly reset: off\./);
    founder = await Session.open('founder');
  }, 900_000);

  it('step 11 [restart] — a restart reads identity, standing, the log and the reset mode back the same', async () => {
    const logBefore = await say(a!, 'archive log');
    const resetBefore = (await say(a!, 'archive')).split('\n').find((l) => l.includes('The nightly reset:'))?.trim() ?? '';
    expect(resetBefore).not.toBe('');
    for (const s of [a, founder]) if (s?.isOpen()) s.close();
    await restartWorld();
    a = await signIn(aHandle);
    expect(await say(a, 'score')).toContain(aName);
    expect(bands(await say(a, 'standing'))).toBe(standingBefore);
    expect(await say(a, 'archive log')).toBe(logBefore);
    expect(await say(a, 'archive')).toContain(resetBefore);
  }, 900_000);
});
