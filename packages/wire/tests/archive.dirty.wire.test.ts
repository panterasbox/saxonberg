/**
 * ⭐⭐ **The archive — the blocking drive** (the archive build;
 * the archive requirements' § The drive, fourteen steps — retired at the
 * sweep, in git history; the design lives in docs/subsystems/archive.md),
 * against the real socket and the real box tool.
 *
 * The drive in one sentence: *no office is anyone's by default; the PM
 * seats the Archivist and everyone's ticker hears it; every night's copy of
 * everything lands on the box and off it; no copy opens with one share; a
 * restore only adds; `archive` always tells the truth about who holds the
 * key; the jury is account tenure; and the wipe and a restart leave the
 * archive as it was.*
 *
 * People: **P** — the `founder` account, so the Prime Minister's seat by
 * rule, and the oldest account (`accountAgeS` ten years); **W** (Wren) and
 * **B**, fresh accounts. Everyone stands at the testbed bank, so `office
 * assign` reaches W by name.
 *
 * The off-box storage is the harness's local stand-in (a directory that
 * refuses to overwrite a copy); the box tool runs in the fixture's "hands"
 * directory, where the share files land. Real S3 Object Lock is checked by
 * hand once at standup (deployment.md), never here.
 *
 * Adapted from the requirements' order, recorded in the plan's drive record:
 * - the ticker is the **livestream overlay's crawl** (owner, 2026-12-06, D37):
 *   W and B are "everyone"; the line is read from a crawl pass P's overlay asks
 *   for, as Rodney does;
 * - after step 9's `rekey` the world restarts (the runbook: the server reads
 *   the public key at start) before step 10;
 * - step 10's late copy and step 11's restore share one stop: the newest copy
 *   is backdated, a slice of the log is deleted, the restore runs, and the
 *   world starts — so it both copies late and reads the restore back;
 * - step 11's staged loss is the archive's own drill rows, read back with
 *   `archive log` (a player verb);
 * - step 12 asks the pool through `court decide`, which asks the pool before
 *   it looks for a case: a non-juror reads *Only the jury pool decides a
 *   case.*, a juror the missing case;
 * - step 14 (a plain restart) runs before step 13 (the wipe), because the
 *   wipe empties accounts and seats (D25, D26).
 *
 * Run (after `reset:db`): `WIRE_BOOT=1 WIRE_PORT=<port> WIRE_BOOT_TIMEOUT=2400000
 * npx vitest run tests/archive.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { statSync, writeFileSync } from 'node:fs';
import WebSocket from 'ws';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  restartWorld,
  stopWorld,
  resetArchiveFixture,
  runArchiveTool,
  setSharesAside,
  archiveCopies,
  refuseTonight,
  offBoxPath,
  stageLoss,
  backdateCopies,
  SERVER_URL,
  BANK,
  realMsFor,
} from '../src/harness';
import type { CapturedEnvelope, CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'writes archive_events rows (re-keys, copies, a drill, a restore, a re-split) that a reset never takes, ' +
  'seats and empties the Archivist, sets court.juryTenure and the nightly wipe\'s dials, ' +
  'and runs the wipe once';

declareFile({
  file: 'archive.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects'],
  dirtyReason: DIRTY_REASON,
});

const TEN_YEARS_S = 10 * 365 * 86_400;
const SHARE = '/ops/archive/share-archivist';
const BOTH = 'pm.share archivist.share';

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

/** A host's overlay — the broadcast socket opened with their own token, as OBS opens it. */
class Overlay {
  readonly heard: CapturedEnvelope[] = [];
  private constructor(private readonly ws: WebSocket) {
    ws.on('message', (data) => this.heard.push(JSON.parse(String(data)) as CapturedEnvelope));
  }
  static async open(token: string): Promise<Overlay> {
    const ws = new WebSocket(`${SERVER_URL().replace(/^http/, 'ws')}/?broadcast=${encodeURIComponent(token)}`);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });
    return new Overlay(ws);
  }
  /**
   * ⭐ Ask for crawl passes, as Rodney does (broadcast D6), until one carries
   * `line` from the office source — the line rides each on-air host's crawl
   * (archive D37). Returns the line.
   */
  async officeLine(line: string, ms = 20_000): Promise<string> {
    const deadline = Date.now() + ms;
    const seen: string[] = [];
    for (;;) {
      const since = this.heard.length;
      this.ws.send(JSON.stringify({ type: 'crawl-next' }));
      const passDeadline = Date.now() + 5_000;
      while (Date.now() < passDeadline && !this.heard.slice(since).some((e) => e.type === 'stream-event' && e.kind === 'crawl')) {
        await new Promise((r) => setTimeout(r, 100));
      }
      const pass = this.heard.slice(since).find((e) => e.type === 'stream-event' && e.kind === 'crawl');
      const lines = ((pass?.lines ?? []) as Array<{ source: string; text: string }>);
      seen.push(...lines.map((l) => `${l.source}: ${l.text}`));
      if (lines.some((l) => l.source === 'office' && l.text === line)) return line;
      if (Date.now() > deadline) throw new Error(`the crawl never carried "${line}"; passes carried ${JSON.stringify(seen.slice(-12))}`);
      await new Promise((r) => setTimeout(r, 1_000));
    }
  }
  close(): void {
    this.ws.close();
  }
}

let p: Session;
let w: Session;
let b: Session;
let wName = '';
let bName = '';
let overlay: Overlay | undefined;

const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
};

async function openAll(): Promise<void> {
  p = await Session.open('founder', { startLocation: BANK, accountAgeS: TEN_YEARS_S });
  w = await Session.open(wName, { startLocation: BANK });
  b = await Session.open(bName, { startLocation: BANK });
  for (const x of [w, b]) await say(x, 'introduce');
}

function closeAll(): void {
  overlay?.close();
  overlay = undefined;
  for (const x of [p, w, b]) if (x?.isOpen()) x.close();
}

/** P hosts a show and opens its overlay (the livestream ticker the office line goes to). */
async function openOverlay(): Promise<void> {
  await p.cmd('apps install rodney');
  const program = `archive-${Date.now().toString(36)}`;
  expectOk(await p.cmd(`program create ${program}`));
  expectOk(await p.cmd(`program run ${program}`));
  // On air (broadcast D6): the crawl carries lines only for an on-air host.
  expectOk(await p.cmd('rodney start'));
  const issued = plain(await (await p.cmd('rodney token')).said());
  const token = issued.split(/\s+/).find((t) => /^[A-Za-z0-9_-]{40,}$/.test(t));
  expect(token, issued).toBeDefined();
  overlay = await Overlay.open(token!);
}

async function archive(s: Session = b): Promise<string> {
  return (await say(s, 'archive')).text;
}

suite('the archive — the blocking drive', () => {
  beforeAll(async () => {
    wName = uniqueHandle('ar-wren');
    bName = uniqueHandle('ar-b');
    // A fresh fixture: no key on the box from a previous run, and the world
    // booted without one.
    await stopWorld();
    resetArchiveFixture();
    await restartWorld();
    await openAll();
  }, 2_400_000);

  afterAll(async () => {
    closeAll();
    console.log(`\n── archive drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('step 1 [instant · player] — `office`: executive seats vacant with duties with the PM, the Speakers vacant, no founder; the front page has no "Acting"', async () => {
    const { text } = await say(b, 'office');
    expect(text).toContain('Prime Minister [executive/constituted] —');
    expect(text).toMatch(/Archivist \[executive\/statute\] — vacant · duties with the Prime Minister/);
    expect(text).toMatch(/Speaker of the Capital House \[legislative\/constituted\] — vacant(?! ·)/);
    expect(text).toMatch(/\[executive\/established\] — vacant · duties with the Prime Minister/);
    // The test account is NAMED `founder`; what must never appear is a founder rule.
    expect(text).not.toMatch(/by default|the founder/i);
    const front = await (await fetch(`${SERVER_URL()}/api/front`)).text();
    expect(front).not.toMatch(/"acting"|Acting /);
    note('1 green: the roster reads vacant · duties with the PM; no founder; no Acting on the front page');
  }, 120_000);

  it('step 2 [staged] — `archive keygen` writes two shares and logs a re-key; `archive` shows the PM holding both', async () => {
    const made = runArchiveTool(['keygen']);
    expect(made.status, made.out).toBe(0);
    expect(made.out).toContain('Made the archive key and split it in two.');
    expect(made.out).toContain("Archivist's share:       written to ./archivist.share — the Archivist's seat is vacant, so this is the Prime Minister's to keep");
    expect(made.out).toContain("The public key is in the box's config. Logged: re-key.");
    // The world reads the public key at start (the runbook's restart).
    closeAll();
    await restartWorld();
    await openAll();
    const a = await archive();
    expect(a).toContain('The archive · kept by the Archivist (vacant — duties with the Prime Minister)');
    expect(a).toContain("Key: split in two · the Prime Minister holds both shares while the Archivist's seat is vacant");
    expect(a).toContain('Last copy: never');
    note('2 green: keygen; the key line reads the PM holding both');
  }, 2_400_000);

  it('step 3 [staged] — the night: `archive` shows the copy with its size, fingerprint and both places; `archive log` has it; the copy is on the box and off it, and off-box refuses an overwrite', async () => {
    expectOk(await p.cmd('testharness archive-night'));
    const a = await archive();
    expect(a).toMatch(/Last copy: \d\d:\d\d today · \d+ collections · [\d.]+ (MB|KB) · fingerprint [0-9a-f]{4}…[0-9a-f]{4} · on the box and in off-box storage/);
    expect(a).toContain('Kept: the newest 14 on the box, 30 days off the box');
    const log = (await say(b, 'archive log')).text;
    expect(log).toMatch(/today \d\d:\d\d copy \d+ collections · [\d.]+ (MB|KB) · [0-9a-f]{4}…[0-9a-f]{4} · box \+ off-box/);
    const copies = archiveCopies();
    expect(copies.box).toHaveLength(1);
    expect(copies.offBox).toEqual(copies.box);
    // The stand-in keeps it read-only and will not take the name again.
    const kept = offBoxPath(copies.offBox[0]!);
    expect(statSync(kept).mode & 0o222).toBe(0);
    expect(() => writeFileSync(kept, 'altered', { flag: 'wx' })).toThrow();
    note(`3 green: one copy, ${copies.box[0]}, on the box and off it; off-box is read-only and refuses its name again`);
  }, 300_000);

  it('step 4 [staged] — `archive drill` with both shares passes and logs; with one share it is refused', async () => {
    const one = runArchiveTool(['drill', '--shares', 'pm.share']);
    expect(one.status).toBe(1);
    expect(one.out).toBe('Opening a copy takes both shares.');
    const both = runArchiveTool(['drill', '--shares', ...BOTH.split(' ')]);
    expect(both.status, both.out).toBe(0);
    expect(both.out).toMatch(/^Opened \d+ \w{3} \d\d:\d\d's copy into a scratch database · \d+ collections · digest matches · scratch dropped\.\nDrill passed\. Logged\.$/);
    expect(await archive()).toMatch(/Last drill: \d\d:\d\d today · passed · both shares \(Prime Minister, Archivist's share held by the Prime Minister\)/);
    note('4 green: one share refused; both shares passed and logged');
  }, 600_000);

  it('step 5 [instant · player] — B cannot seat the Archivist; P cannot seat a Speaker', async () => {
    expect((await say(b, `office assign ${wName} archivist`)).text).toContain('Only the Prime Minister seats that office.');
    expect((await say(p, `office assign ${wName} speaker-capital-house`)).text).toContain(
      'The Speaker of the Capital House is elected, not appointed.',
    );
    note('5 green: both refusals in their own words');
  }, 120_000);

  it('step 6 [instant · player] — P seats W: the seating line, the ticker line on the overlay, `office` shows W, `archive` shows the gap', async () => {
    await openOverlay();
    const seated = await say(p, `office assign ${wName} archivist`);
    expect(seated.text).toContain(`${wName} is now the Archivist, appointed by the Prime Minister.`);
    await overlay!.officeLine(`The Prime Minister appointed ${wName} as Archivist.`);
    expect((await say(b, 'office')).text).toContain(`Archivist [executive/statute] — ${wName}`);
    expect(await archive()).toContain(
      `Key: split in two · the Archivist's share is ${wName}'s by title, but the key has not been re-split since ${wName} was appointed — the Prime Minister still holds both`,
    );
    note('6 green: seated; the overlay heard the line; the gap line');
  }, 300_000);

  it('step 7 [instant · player] — W reads her share; B is refused; anyone lists the three', async () => {
    const mine = (await say(w, `cat ${SHARE}`)).text;
    expect(mine).toContain(`path: ${SHARE}`);
    expect(mine).toContain(`The Archivist's half of the archive key. Held by: the Archivist (${wName}).`);
    expect(mine).toContain("Unlocks: opening any copy, with the Prime Minister's share.");
    expect((await say(b, `cat ${SHARE}`)).text).toContain(`You hold no title over ${SHARE}, and it is not public.`);
    expect((await say(p, `cat ${SHARE}`)).text).toContain(`You hold no title over ${SHARE}, and it is not public.`);
    const ls = (await say(b, 'ls /ops/archive')).text;
    for (const leaf of ['bucket', 'share-archivist', 'share-pm']) expect(ls).toContain(`/ops/archive/${leaf}`);
    note('7 green: W reads; B and P refused; the three listed');
  }, 120_000);

  it('step 8 [staged] — `archive resplit` with both shares: the gap clears; the log has the re-split', async () => {
    const r = runArchiveTool(['resplit', '--shares', ...BOTH.split(' ')]);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toBe(`Split the key afresh. The Archivist's new share: ./archivist.share — hand it to ${wName}. Logged: re-split.`);
    expect(await archive()).toContain(`Key: split in two · the Prime Minister and the Archivist (${wName}) each hold one`);
    expect((await say(b, 'archive log')).text).toContain(`re-split ${wName} took the Archivist's share`);
    note('8 green: re-split; each holds one');
  }, 300_000);

  it('step 9 [instant + staged] — P vacates: the ticker; vacant with duties with the PM; the gap until `archive rekey`', async () => {
    expect((await say(p, 'office vacate archivist')).text).toContain(
      "The Archivist's seat is vacant; its duties return to the Prime Minister.",
    );
    await overlay!.officeLine("The Archivist's seat is vacant.");
    expect((await say(b, 'office')).text).toMatch(/Archivist \[executive\/statute\] — vacant · duties with the Prime Minister/);
    expect(await archive()).toContain(
      `Key: split in two · the Archivist's seat is vacant, but the key has not been re-keyed since ${wName} left it — ${wName} still holds a share`,
    );
    setSharesAside('before-rekey');
    const re = runArchiveTool(['rekey', `${wName}'s share was lost`]);
    expect(re.status, re.out).toBe(0);
    expect(re.out).toContain('Made a new key and split it in two. Copies from tonight use it; older copies keep the old key.');
    expect(await archive()).toContain("Key: split in two · the Prime Minister holds both shares while the Archivist's seat is vacant");
    expect((await say(b, 'archive log')).text).toContain(`re-key the key was made and split · the Prime Minister, the Archivist's share (vacant) · "${wName}'s share was lost"`);
    note('9 green: vacated; the overlay heard it; the gap; rekey cleared it and made a copy');
    // The runbook: the server reads the new public key at start.
    closeAll();
    await restartWorld();
    await openAll();
  }, 2_400_000);

  it('step 10a [staged] — a copy off-box storage refuses: FAILED, and kept on the box', async () => {
    const before = archiveCopies().box.length;
    refuseTonight();
    expectOk(await p.cmd('testharness archive-night'));
    expect(await archive()).toMatch(/Last copy: FAILED at \d\d:\d\d today — off-box storage refused it; kept on the box/);
    expect(archiveCopies().box.length).toBe(before + 1);
    note('10a green: FAILED line; the box kept it');
  }, 300_000);

  it('step 11 + 10b [staged] — restore refused with the world up; stopped, with both shares, it adds what was lost; a late copy at boot; the log has the restore', async () => {
    const up = runArchiveTool(['restore', 'the drill rows were lost', '--shares', ...BOTH.split(' ')]);
    expect(up.status).toBe(1);
    expect(up.out).toBe('The world must be stopped first.');
    closeAll();
    await stopWorld();
    // A night the server missed (every copy moved two days back, so none is
    // newer than the last copy hour), and a staged loss: the drill rows.
    backdateCopies(2 * 86_400_000);
    expect(stageLoss('archive_events', { kind: 'drill' })).toBeGreaterThan(0);
    const restored = runArchiveTool(['restore', 'the drill rows were lost', '--shares', ...BOTH.split(' ')]);
    expect(restored.status, restored.out).toBe(0);
    expect(restored.out).toMatch(/^Restored from \d+ \w{3} \d\d:\d\d's copy: [1-9][\d,]* rows added, 0 overwritten\. Logged\.$/);
    await restartWorld();
    await openAll();
    // The late copy runs a game-minute after boot: that minute in real
    // time, and slack for the copy itself.
    const lateCopy = (await realMsFor(60)) + 15_000;
    await new Promise((r) => setTimeout(r, lateCopy));
    const a = await archive();
    expect(a).toMatch(/Last copy: \d\d:\d\d today \(late: the server was down at the hour\)/);
    expect(a).toMatch(/Last restore: \d\d:\d\d today · [1-9][\d,]* rows added, 0 overwritten · "the drill rows were lost"/);
    const log = (await say(b, 'archive log')).text;
    expect(log).toMatch(/drill passed · opened/);
    expect(log).toMatch(/restore [1-9][\d,]* rows added, 0 overwritten · from .*'s copy · "the drill rows were lost"/);
    note('10b + 11 green: refused while up; restored the drill rows; a late copy at boot');
  }, 2_400_000);

  it('step 12 [instant · staged] — the jury: only P (the oldest account) is in the pool; `config court.juryTenure 0` admits B', async () => {
    expect((await say(b, 'court decide 999999 uphold')).text).toContain('Only the jury pool decides a case.');
    expect((await say(p, 'court decide 999999 uphold')).text).not.toContain('Only the jury pool decides a case.');
    expect((await say(p, 'config court.juryTenure 0')).text).toContain(
      'court.juryTenure is now 0 days: a member whose account is at least 0 days old may sit on a jury.',
    );
    expect((await say(b, 'court decide 999999 uphold')).text).not.toContain('Only the jury pool decides a case.');
    note('12 green: B refused, P not; tenure 0 admits B');
  }, 120_000);

  it('step 14 [restart] — a restart reads back `office`, `archive`, `archive log` and the titles the same', async () => {
    // Seat W again, so the readback has a seat and a gap to carry.
    expectOk((await say(p, `office assign ${wName} archivist`)).r);
    const before = { office: (await say(b, 'office')).text, archive: await archive(), log: (await say(b, 'archive log')).text };
    closeAll();
    const stop = await restartWorld();
    expect(stop?.killed ?? false).toBe(false);
    await openAll();
    expect((await say(b, 'office')).text).toBe(before.office);
    expect(await archive()).toBe(before.archive);
    expect((await say(b, 'archive log')).text).toBe(before.log);
    expect((await say(w, `cat ${SHARE}`)).text).toContain(`Held by: the Archivist (${wName}).`);
    note('14 green: office, archive, the log and the share\'s title read back the same');
  }, 2_400_000);

  it('step 13 [staged] — the nightly wipe runs: the archive\'s log, its copies and the share titles are untouched; the copy hour is unaffected', async () => {
    const logBefore = (await say(b, 'archive log')).text;
    const copiesBefore = archiveCopies();
    const hourBefore = (await say(p, 'config archive.copyHour')).text;
    for (const line of [
      'config world.resetPolicy archive-drive-resets-the-world',
      'config world.reset.intervalMs 60000',
      'config world.reset.mode enforce',
    ]) expectOk((await say(p, line)).r);
    closeAll();
    await restartWorld();
    // At least one wipe (a minute after the reset armed at boot), then turn it
    // off between wipes: a wipe can take the PM's fresh account mid-sign-in,
    // so the sign-in and the `config` are retried until the order lands.
    await new Promise((r) => setTimeout(r, 75_000));
    let off = false;
    for (let attempt = 0; attempt < 8 && !off; attempt++) {
      try {
        p = await Session.open('founder', { startLocation: BANK, accountAgeS: TEN_YEARS_S });
        off = (await say(p, 'config world.reset.mode off')).r.status === 'ok';
      } catch (err) {
        console.log(`wire: step 13 — signing in between wipes, attempt ${attempt + 1}: ${String(err)}`);
      }
      if (p?.isOpen()) p.close();
    }
    expect(off, 'the wipe was turned off between wipes').toBe(true);
    await restartWorld();
    await openAll();
    const logAfter = (await say(b, 'archive log')).text;
    // The log kept every act (a late copy may have been added after the restart, never one taken away).
    for (const line of logBefore.split(/(?=today|\d+ \w{3} \d\d:\d\d)/).filter((l) => l.trim() !== '')) {
      expect(logAfter).toContain(line.trim());
    }
    const copiesAfter = archiveCopies();
    for (const n of copiesBefore.box) expect(copiesAfter.box).toContain(n);
    for (const n of copiesBefore.offBox) expect(copiesAfter.offBox).toContain(n);
    expect((await say(p, 'config archive.copyHour')).text).toBe(hourBefore);
    // The seat was wiped with the accounts (D26), so the share's title answers to the
    // vacant seat: the PM reads it, and the key line is the vacant seat's again (the
    // last key event — the re-key — was made while the seat was vacant).
    expect((await say(p, `cat ${SHARE}`)).text).toContain('Held by: the Archivist (vacant — duties with the Prime Minister).');
    expect(await archive(p)).toContain("Key: split in two · the Prime Minister holds both shares while the Archivist's seat is vacant");
    note('13 green: the wipe ran; the log, copies, copy hour and the share\'s title survived');
  }, 2_400_000);
});
