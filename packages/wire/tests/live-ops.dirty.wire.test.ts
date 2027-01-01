/**
 * ⭐⭐ **Live ops — the drive** (the live-ops build), against the real socket
 * and a real restart. Each wave adds its steps here (the plan's *Waves*).
 *
 * W1 — the version and the ledger: a world's boot writes a `boot` row to
 * `update_events` naming the running build, a stop on purpose writes a
 * `stop` row, and the next boot reads it — `crash: false`. A boot whose
 * newest row is not a `stop` would read `crash: true`.
 *
 * W5 — dependent reload: a real mixin (`lib/mold/Mold`, a set of six
 * files) is edited on disk and reloaded with every file that imports it
 * (`testharness reload-set`); a mold handed after the reload answers with
 * the new code, and one handed before it keeps the old. The file is put
 * back afterwards; the running world keeps the edited copy until it stops.
 *
 * W2 — the boot repairs (drive 13, 14, 16): a stale unique index added by
 * hand is dropped at the next boot and named on its `boot` row, every pack
 * installing (#281); a pack's title moved to a former holder is re-granted
 * at the next boot and no row is left out, moved to a player the rows under
 * it are left out and named (#46); two `archive copy` runs in one minute
 * land two copies, neither overwritten, and the nightly copy stays (#255).
 *
 * W3 — the reboot: `update` reads the version and the schedule (step 1); a
 * non-PM is refused and a bare `reboot in` answers its usage (3); the PM's
 * countdown reaches every connection, a login during it, the status bar's
 * subscription and bare `reboot` (4); `reboot cancel` (5); ⭐ a reboot at
 * zero — a long act warned in the last minute, a connected act stopped
 * with its line, the closing line, the maintenance page, the save that
 * finishes, and everyone back where they stood with what they carried, the
 * clock where it stopped (6, the server half); and a stop from the box — an
 * ARMED world's SIGTERM runs the same countdown and stays up until zero,
 * a second signal ignored (6b).
 *
 * W6 — the box follows master (the follow harness: the worktree detached,
 * a local ref the world follows, merge-shaped commits staged on it): a
 * controller's wording goes live within a look, nobody dropped, the
 * version's commit moved (7); a class goes live for new things only (10); a
 * live edit on the box holds master's version of that file until it is
 * dropped (12); a merge that fails to load leaves the old code running and
 * says so (11); a merge whose build raises it to restart waits, and every
 * merge behind it waits behind it (8); an Api's surface and a widely
 * imported mixin each need a reboot, and say why (10).
 *
 * W7 — packs (the follow harness again): a row's words land and `look`
 * reads them, and only that pack syncs (9); a row an author edited live is
 * held when master changes it, and the PM's `update` names it; a row the
 * pack deletes with one instance in B's hands and one on the plaza's
 * ground: B keeps it, the merge is listed as waiting on what people keep,
 * and the one on the ground is gone (9c).
 *
 * W8 — the box and CI: a client merge waits until CI's bundle for it can be
 * fetched (a `file://` bundle root stands in for the package registry),
 * then the box swaps it in, every connection is told once, and a refresh
 * shows it; a merge that touches nothing of the client fetches nothing
 * (9b). The week's draft (`tools/release-notes`, against this worktree's
 * history and this world's deploy ledger, as the box drafts it — ruling 13)
 * lists every merge and names each crash; posted as the Office of the Prime
 * Minister it shows in the press room and on the front page (17). The box's own
 * `deploy/dev/update.sh`, restarting into a world that cannot boot (a
 * poisoned `MONGODB_URI`), fails within its bound and prints the boot's
 * tail (15).
 *
 * Run (after `reset:db`): `WIRE_BOOT=1 WIRE_PORT=<port> WIRE_BOOT_TIMEOUT=2400000
 * npx vitest run tests/live-ops.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync, spawnSync } from 'child_process';
import { join } from 'path';
import { fileURLToPath } from 'url';
import {
  declareFile,
  restartWorld,
  stopWorld,
  storedRows,
  standIn,
  hand,
  expectOk,
  plain,
  stageIndex,
  indexNames,
  resetArchiveFixture,
  runArchiveTool,
  archiveCopies,
  TESTBED,
  HALL,
  Session,
  uniqueHandle,
  expectRefused,
  worldClockNow,
  realMsFor,
  requestStop,
  signalWorld,
  worldGone,
  SERVER_URL,
  WINTER_COAT,
  startFollowing,
  stopFollowing,
  stageMerge,
  moveFollowTo,
  followedHead,
  headReaches,
  textAtHead,
  dropLiveEdit,
  PLAZA,
  publishClientBundle,
  CLIENT_ROOT,
  deployIntoBrokenBoot,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'writes boot and stop rows to update_events, which a reset keeps; W2 re-keys the archive and writes ' +
  'archive_events rows, which a reset never takes; W3 seats a Prime Minister and reboots the world; W6 ' +
  'follows staged merges, which reload code into the running world; W7 lands drive rows in test-fixtures, ' +
  'edits one live and leaves one waiting on what a player keeps';

declareFile({
  file: 'live-ops.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'trade-ceramics'],
  dirtyReason: DIRTY_REASON,
});

type Row = Record<string, unknown> & { kind: string; at: number };

const ledger = (): Row[] => (storedRows('update_events') as Row[]).sort((a, b) => a.at - b.at);

suite('live ops — W1: the version and the ledger', () => {
  it("a world's second boot writes a boot row reading the first's stop", async () => {
    const before = ledger();
    const firstBoot = before.filter((r) => r.kind === 'boot').at(-1);
    expect(firstBoot, 'the running world wrote a boot row').toBeDefined();
    expect(firstBoot!.sha).toMatch(/^[0-9a-f]{40}$/);
    expect(firstBoot!.version).toMatch(/^\d{4}\.\d{2}\+[0-9a-f]{7}$/);
    expect(firstBoot!.tookMs).toBeGreaterThan(0);
    // Per-kind fields are absent on the other kinds.
    expect(firstBoot).not.toHaveProperty('saved');

    const stopped = await restartWorld();
    expect(stopped?.killed, 'the stop finished its save').toBe(false);

    const after = ledger().filter((r) => r.at > firstBoot!.at);
    const stop = after.find((r) => r.kind === 'stop');
    expect(stop, 'the stop on purpose wrote a stop row').toBeDefined();
    expect(stop!.saved).toEqual(expect.any(Number));
    expect(stop!.saveMs).toEqual(expect.any(Number));
    expect(stop!.planned).toBe(false);
    expect(stop).not.toHaveProperty('crash');

    const secondBoot = after.filter((r) => r.kind === 'boot').at(-1);
    expect(secondBoot, 'the second boot wrote a boot row').toBeDefined();
    expect(secondBoot!.at).toBeGreaterThan(stop!.at);
    expect(secondBoot!.crash, "the second boot read the first's stop").toBe(false);
    expect(secondBoot!.version).toBe(firstBoot!.version);
  }, 2_400_000);
});

/** The mixin W0 named: six files reach it (itself, the kernel `Mold`, a hoop, a pot, a cone, a pan). */
const MOLD = fileURLToPath(new URL('../../server/src/mud/lib/mold/Mold.ts', import.meta.url));
const PLASTER_MOLD = '/trade/ceramics/thing/mold/plaster-mold';

suite('live ops — W5: dependent reload', () => {
  it('a mixin reloads with every file that imports it: new objects get the new code, standing ones keep the old', async () => {
    const w = await standIn(HALL, 'lo-w5', { wizard: true, committees: [TESTBED] });
    const pour = async (id: string): Promise<number> => {
      const r = await w.cmd(`eval --parcel ${TESTBED} --on #${id} return this.getPourDurationS()`);
      const said = (await r.said()).trim();
      expect(r.status, `eval on #${id}: ${said}`).toBe('ok');
      return Number(/-?\d+(\.\d+)?$/.exec(said.split('\n').at(-1) ?? '')?.[0]);
    };
    const original = readFileSync(MOLD, 'utf8');
    try {
      const standing = await hand(w, PLASTER_MOLD);
      const before = await pour(standing);
      expect(Number.isFinite(before)).toBe(true);

      const edited = original.replace(
        'public getPourDurationS(): number {\n      return this.pourDurationS;',
        'public getPourDurationS(): number {\n      return this.pourDurationS + 1000;',
      );
      expect(edited, 'the edit found its line').not.toBe(original);
      writeFileSync(MOLD, edited);

      const r = await w.cmd(`testharness reload-set packages/server/src/mud/lib/mold/Mold.ts`);
      const said = (await r.said()).trim();
      expect(r.status, said).toBe('ok');
      expect(said).toMatch(/^Reloaded 6 file\(s\) as generation \d+ in \d+ ms: Mold\.ts, /);

      const fresh = await hand(w, PLASTER_MOLD);
      expect(await pour(fresh), 'a mold made after the reload runs the new mixin').toBe(before + 1000);
      expect(await pour(standing), 'a mold standing before the reload keeps the old').toBe(before);
    } finally {
      writeFileSync(MOLD, original);
      w.close();
    }
  }, 300_000);
});

/** The newest `boot` row on the ledger. */
const newestBoot = (): Row => ledger().filter((r) => r.kind === 'boot').at(-1)!;

const CERAMICS = '/trade/ceramics';

suite('live ops — W2: the boot repairs', () => {
  it('13 — a stale unique index added by hand: the next boot drops it and names it, and every pack installs', async () => {
    // A boot on a database holding only what the docs declare drops nothing.
    const before = newestBoot();
    expect(before.indexesDropped, 'a fresh world drops no index').toEqual([]);
    expect(before.installErrors).toEqual([]);

    // The index the live world died of (#281): the retired per-kind recipe loop's.
    stageIndex('documents', { kind: 1, 'data.recipeId': 1 }, {
      name: 'stale_recipe_id',
      unique: true,
      partialFilterExpression: { 'data.recipeId': { $exists: true } },
    });
    expect(indexNames('documents')).toContain('stale_recipe_id');

    await restartWorld();
    const boot = newestBoot();
    expect(boot.at).toBeGreaterThan(before.at);
    expect(boot.indexesDropped).toEqual(['documents.stale_recipe_id']);
    expect(boot.installErrors, 'every pack installs').toEqual([]);
    expect(indexNames('documents')).not.toContain('stale_recipe_id');
  }, 2_400_000);

  it("14 — a pack's title moved to a former holder is re-granted and no row is left out; moved to a player, the rows are left out and named", async () => {
    const owner = (): Record<string, unknown> =>
      (storedRows('parcels', { extent: CERAMICS })[0]?.owner ?? {}) as Record<string, unknown>;
    expect(owner()).toEqual({ kind: 'organization', templatePath: '/compact/executive/organization/trade' });

    // A former holder: a group the title only ever reached by a pack's grant.
    let w = await standIn(HALL, 'lo-w2', { wizard: true, committees: [TESTBED] });
    let r = await w.cmd(`testharness title-drift ${CERAMICS} group:/trade/ceramics/groups/maintainers`);
    expect(r.status, await r.said()).toBe('ok');
    w.close();
    await restartWorld();
    let boot = newestBoot();
    expect(boot.titlesRegranted).toEqual([`trade-ceramics: ${CERAMICS}`]);
    expect(boot.rowsLeftOut, 'no row is left out').toEqual([]);
    expect(boot.installErrors).toEqual([]);
    expect(owner()).toEqual({ kind: 'organization', templatePath: '/compact/executive/organization/trade' });
    const chain = (storedRows('parcel_events', { extent: CERAMICS }) as Row[]).sort((a, b) => a.at - b.at);
    expect(chain.at(-1)).toMatchObject({
      event: 'grant',
      from: { kind: 'group', path: '/trade/ceramics/groups/maintainers' },
      to: { kind: 'organization', templatePath: '/compact/executive/organization/trade' },
    });

    // A buyer: the title is a sale, the rows under it are left out and named.
    w = await standIn(HALL, 'lo-w2b', { wizard: true, committees: [TESTBED] });
    r = await w.cmd(`testharness title-drift ${CERAMICS} player:/platform/agent/Avatar/lo-w2-buyer`);
    expect(r.status, await r.said()).toBe('ok');
    w.close();
    await restartWorld();
    boot = newestBoot();
    expect(boot.titlesRegranted).toEqual([]);
    const leftOut = boot.rowsLeftOut as string[];
    expect(leftOut.length, 'the rows under the sold extent are named').toBeGreaterThan(0);
    for (const line of leftOut) {
      expect(line).toMatch(/^trade-ceramics: \/trade\/ceramics\/\S+ — held by player '\/platform\/agent\/Avatar\/lo-w2-buyer'$/);
    }
    expect(boot.installErrors).toEqual([]);

    // Put it back for what follows (a sale back to the pack's holder).
    w = await standIn(HALL, 'lo-w2c', { wizard: true, committees: [TESTBED] });
    r = await w.cmd(`testharness title-drift ${CERAMICS} org:/compact/executive/organization/trade`);
    expect(r.status, await r.said()).toBe('ok');
    w.close();
  }, 3_600_000);

  it('16 — `archive copy` twice in one minute: two copies, neither overwritten, the nightly copy still kept', async () => {
    // A fresh fixture and a key the world reads at its start.
    await stopWorld();
    resetArchiveFixture();
    const made = runArchiveTool(['keygen']);
    if (made.status !== 0) {
      // This database kept an earlier run's key (archive_events survive a reset).
      expect(made.out).toMatch(/already has a key/);
      expect(runArchiveTool(['rekey', 'live-ops drive 16']).status).toBe(0);
    }
    await restartWorld();
    const w = await standIn(HALL, 'lo-w2d', { wizard: true, committees: [TESTBED] });
    // The night dumps and seals the whole database: minutes on a loaded box, not the 30 s default.
    expectOk(await w.cmd('testharness archive-night', { timeoutMs: 300_000 }));
    const nightly = archiveCopies().box.filter((n) => !n.endsWith('-hand.age'));
    expect(nightly).toHaveLength(1);
    const handBefore = archiveCopies().box.filter((n) => n.endsWith('-hand.age'));

    const t0 = Date.now();
    const first = runArchiveTool(['copy']);
    const second = runArchiveTool(['copy']);
    expect(first.status, first.out).toBe(0);
    expect(second.status, second.out).toBe(0);
    expect(Date.now() - t0, 'both copies inside one minute').toBeLessThan(60_000);

    const after = archiveCopies();
    const made2 = after.box.filter((n) => n.endsWith('-hand.age') && !handBefore.includes(n));
    expect(made2, 'two copies, two names').toHaveLength(2);
    expect(new Set(made2).size).toBe(2);
    for (const n of made2) expect(after.offBox, 'each landed off the box too').toContain(n);
    for (const n of nightly) expect(after.box, 'the nightly copy is still kept').toContain(n);

    const log = await w.cmd('archive log');
    const said = plain(await log.said());
    expect(log.status, said).toBe('ok');
    const copies = said.split('\n').filter((l) => /\bcopy\b/.test(l) && /box \+ off-box/.test(l));
    expect(copies.length, said).toBeGreaterThanOrEqual(3);
    w.close();
  }, 2_400_000);
});

/* ───────────────────────── W3 — the reboot ───────────────────────── */


// The countdown's lines are log lines; an act's own warning is a notice.
const notices = (s: Session): string[] => [...s.framesOf('session.notice').map((f) => plain(f.body)), ...s.logLines()];

/** Wait until `s` has been told a line matching `re` (since its last command). */
async function told(s: Session, re: RegExp, ms: number): Promise<string> {
  const deadline = Date.now() + ms;
  for (;;) {
    const hit = notices(s).find((l) => re.test(l));
    if (hit !== undefined) return hit;
    if (Date.now() > deadline) throw new Error(`${s.handle} was never told ${re} — heard: ${notices(s).join(' | ')}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** What a command said, plain. */
const said = async (r: CommandResult): Promise<string> => plain(await r.said()).trim();

/** A long act anyone can start anywhere: a search, made to last (the PM set `concealment.searchSeconds`). */
async function longAct(s: Session): Promise<CommandResult> {
  const r = await s.cmd('search');
  expectOk(r);
  return r;
}

/** A GET of the site's front page: its status and text. */
async function frontPage(): Promise<{ status: number; text: string } | null> {
  try {
    const res = await fetch(`${SERVER_URL()}/`, { signal: AbortSignal.timeout(3_000) });
    return { status: res.status, text: await res.text() };
  } catch {
    return null; // nobody listening this instant (between two processes)
  }
}

/** The /healthz answer: its status and `world`. */
async function health(): Promise<{ status: number; world: string } | null> {
  try {
    const res = await fetch(`${SERVER_URL()}/healthz`, { signal: AbortSignal.timeout(3_000) });
    const body = (await res.json()) as { world?: string };
    return { status: res.status, world: body.world ?? '' };
  } catch {
    return null;
  }
}

const VERSION_LINE = /^Saxonberg \d{4}\.\d{2}( · \w+)? — build [0-9a-f]{7}, live since \w{3} \d{1,2} \w{3} (\d\d):(\d\d)\.$/m;

suite('live ops — W3: the reboot', () => {
  const pmHandle = uniqueHandle('lo-pm');
  const aHandle = uniqueHandle('lo-a');
  const bHandle = uniqueHandle('lo-b');
  let PM: Session;
  let A: Session;
  let B: Session;

  beforeAll(async () => {
    PM = await Session.open(pmHandle, { offices: ['prime-minister'], startLocation: HALL });
    A = await Session.open(aHandle, { startLocation: HALL });
    B = await Session.open(bHandle, { startLocation: HALL });
  }, 600_000);

  it('1 · `update`: the version, live since, and no reboot', async () => {
    const out = await said(await A.cmd('update'));
    expect(out, out).toMatch(VERSION_LINE);
    expect(out).toMatch(/No reboot is scheduled\./);
    // The status bar's snapshot rode the connection.
    const r = await A.cmd('reboot');
    expect(await said(r)).toMatch(/No reboot is scheduled\./);
  });

  it('3 · a non-PM is refused; a bare `reboot in` answers its usage', async () => {
    const r = await A.cmd('reboot in 10m');
    expectRefused(r);
    expect(await said(r)).toMatch(/Only the Prime Minister schedules a reboot\./);
    const bare = await PM.cmd('reboot in');
    expectRefused(bare);
    // The binder's own answer to a line that fits no shape: the view's usage.
    const usage = bare.notes.find((n) => n.kind === 'command-rejected') as { reason?: string; detail?: string } | undefined;
    expect(usage?.reason, JSON.stringify(bare.notes)).toBe('shape-fall-through');
    expect(usage?.detail).toMatch(/^reboot <in\|at\|cancel>/);
    const soon = await PM.cmd('reboot in 30s');
    expect(await said(soon)).toMatch(/A reboot needs at least a minute\./);
    const passed = await PM.cmd('reboot at 0:00');
    expect(await said(passed)).toMatch(/That time has passed\./);
  });

  it('4 · the countdown: every connection, the status bar, a login during it, bare `reboot`', async () => {
    A.clearCaptures();
    B.clearCaptures();
    const r = await PM.cmd('reboot in 2m --reason "test"');
    expectOk(r);
    expect(await said(r)).toMatch(/^The world reboots in 2 minutes\./);
    expect(await told(A, /^The world reboots in 2 minutes — test\.$/, 10_000)).toBeTruthy();
    expect(await told(B, /^The world reboots in 2 minutes — test\.$/, 10_000)).toBeTruthy();
    // The status bar counts from the build subscription's reboot.
    const delta = await A.awaitEnvelope<{ subscriptionId: string; changes: Array<{ fields?: { reboot?: { at: number; reason: string } } }> }>(
      'subscription-delta',
      (e) => e.subscriptionId === 'session:build',
    );
    expect(delta.changes[0]?.fields?.reboot?.reason).toBe('test');
    // Someone who logs in during it is told at once, after the usual arrival.
    const C = await Session.open(uniqueHandle('lo-c'), { startLocation: HALL });
    expect(C.arrival() + ' ' + notices(C).join(' '), 'the login line').toMatch(/The world reboots in (2 minutes|1 minute|\d+ seconds) — test\./);
    C.close();
    expect(await said(await A.cmd('reboot'))).toMatch(/^The world reboots in (2 minutes|1 minute|\d+ seconds) — test\.$/);
  });

  it('5 · `reboot cancel`: everyone sees it called off, and nothing reboots', async () => {
    B.clearCaptures();
    const r = await PM.cmd('reboot cancel');
    expectOk(r);
    expect(await said(r)).toMatch(/The reboot is called off\./);
    expect(await told(B, /^The reboot is called off\.$/, 10_000)).toBeTruthy();
    expect(await said(await A.cmd('reboot'))).toMatch(/No reboot is scheduled\./);
    const again = await PM.cmd('reboot cancel');
    expect(await said(again)).toMatch(/No reboot is scheduled\./);
    // The two minutes the first one named pass without a reboot.
    expect((await health())?.world).toBe('open');
  });

  it('⭐ 6 · a reboot: the warning, the closing line, the page, the save that finishes, and everyone back', async () => {
    await hand(B, WINTER_COAT);
    const stoodIn = (await said(await B.cmd('look'))).split('\n')[0]!;
    const holding = await said(await B.cmd('inventory'));
    expect(holding, holding).toMatch(/greatcoat/i);
    // A search made to last an hour of game time — a long act anyone has.
    expectOk(await PM.cmd('config concealment.searchSeconds 3600'));
    const busy = await longAct(B);
    const engagement = (busy.notes.find((n) => n.kind === 'engagement-started') as { engagementId?: string } | undefined)?.engagementId;
    expect(engagement, 'B is mid-act').toBeTruthy();

    expectOk(await PM.cmd('reboot in 1m'));
    // In the last minute a long act warns it will stop — and still starts.
    await longAct(A);
    // The warning is worded by its row after the act starts, so it may land just after the answer.
    expect(await told(A, /The world reboots in \d+ seconds?; this will stop when it does\./, 15_000)).toBeTruthy();

    const before = await worldClockNow();
    const beforeAt = Date.now();
    A.clearCaptures();
    B.clearCaptures();
    expect(await told(B, /^The world reboots now\. Where you stand and what you carry are kept\./, 90_000)).toBeTruthy();
    expect(await told(A, /^The world reboots now\./, 10_000)).toBeTruthy();
    // B's act stopped with the restart, through its own line.
    const ended = (await B.awaitActivity(engagement!, 30_000).catch(() => [])) as Array<{ kind?: string; reason?: string }>;
    expect(ended.map((n) => `${n.kind}:${n.reason}`).join(' '), 'the act stopped').toMatch(/cancelled:restart/);

    // A browser loading the site sees the maintenance page — the old
    // process's from zero, or the next one's while it boots.
    let page = await frontPage();
    const health0 = await health();
    if (health0) expect(health0.world).toBe('stopping');
    const goneMs = await worldGone(600_000);
    console.log(`live-ops: zero → the process gone in ${goneMs} ms`);
    const booting = restartWorld();
    let sawPage = page?.status === 503 && /Saxonberg is rebooting/.test(page.text);
    for (let i = 0; i < 120 && !sawPage; i++) {
      page = await frontPage();
      sawPage = page?.status === 503 && /Saxonberg is rebooting/.test(page.text);
      if (!sawPage) await new Promise((r) => setTimeout(r, 500));
    }
    expect(sawPage, 'a browser saw the maintenance page').toBe(true);
    const stopped = await booting;
    expect(stopped, 'the process had ended by itself at zero').toBeNull();

    // The save finished and said so on the ledger.
    const rows = (storedRows('update_events') as Row[]).sort((a, b) => a.at - b.at);
    const stop = rows.filter((r) => r.kind === 'stop').at(-1)!;
    expect(stop.planned).toBe(true);
    expect(String(stop.by)).toMatch(/^\/platform\/agent\/Avatar\//);
    expect(stop.saved).toEqual(expect.any(Number));
    expect(stop.saveMs).toEqual(expect.any(Number));
    const boot = rows.filter((r) => r.kind === 'boot').at(-1)!;
    expect(boot.crash).toBe(false);
    console.log(`live-ops: the reboot took ${Math.round((boot.at + Number(boot.tookMs) - stop.at) / 1000)} s; the save ${stop.saveMs} ms for ${stop.saved} host(s)`);

    // Back: B where they stood, with what they carried; the clock where it stopped.
    // ⭐ B comes back on the cookie it already held — no new sign-in: the
    // session outlived the process (ruling 15, the `sessions` collection).
    PM.close();
    A.close();
    B.close();
    B = await Session.open(bHandle, { cookie: B.cookie });
    await B.cmd('wake');
    expect((await said(await B.cmd('look'))).split('\n')[0], 'B stands where they stood').toBe(stoodIn);
    expect(await said(await B.cmd('inventory')), 'B holds the coat').toMatch(/greatcoat/i);
    const after = await worldClockNow();
    const openAt = boot.at + Number(boot.tookMs);
    const scale = (60 * 1000) / (await realMsFor(60));
    // The clock runs until the zero (`before` is read in the last minute)
    // and again from the open — never between (the clock stands still while
    // the world is down, the boot included).
    const allowed = ((stop.at - beforeAt + (Date.now() - openAt) + 30_000) / 1000) * scale;
    expect(after - before, `the clock moved ${after - before} game s; it may move ${allowed}`).toBeLessThan(allowed);
    // `update` shows live since now.
    A = await Session.open(aHandle);
    const upd = await said(await A.cmd('update'));
    const m = VERSION_LINE.exec(upd);
    expect(m, upd).not.toBeNull();
    const nowHm = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .format(new Date())
      .split(':')
      .map(Number);
    const since = Number(m![2]) * 60 + Number(m![3]);
    const now = nowHm[0]! * 60 + nowHm[1]!;
    expect(Math.abs(now - since) % (24 * 60), `live since ${m![2]}:${m![3]}`).toBeLessThanOrEqual(15);
    PM = await Session.open(pmHandle, { offices: ['prime-minister'] });
    expectOk(await PM.cmd('config concealment.searchSeconds 4'));
  }, 2_400_000);

  it('6b · a stop from the box: an armed SIGTERM runs the same countdown and the server stays up until zero', async () => {
    PM.close();
    A.close();
    B.close();
    await restartWorld({ armed: true });
    A = await Session.open(aHandle);
    B = await Session.open(bHandle);
    requestStop({ inMs: 60_000, reason: 'deploy' });
    signalWorld('SIGTERM');
    expect(await told(A, /^The world reboots in 1 minute — deploy\.$/, 15_000)).toBeTruthy();
    expect(await told(B, /^The world reboots in 1 minute — deploy\.$/, 15_000)).toBeTruthy();
    // systemd, pnpm and tsx may each deliver one: a second signal joins it.
    signalWorld('SIGTERM');
    await new Promise((r) => setTimeout(r, 20_000));
    const up = await health();
    expect(up, 'the server is still up mid-countdown').toEqual({ status: 200, world: 'open' });
    expect(await said(await A.cmd('reboot'))).toMatch(/^The world reboots in \d+ seconds — deploy\.$/);
    expect(await told(B, /^The world reboots now\./, 90_000)).toBeTruthy();
    await worldGone(600_000);
    const stop = (storedRows('update_events', { kind: 'stop' }) as Row[]).sort((a, b) => a.at - b.at).at(-1)!;
    expect(stop).toMatchObject({ planned: true, by: 'box', reason: 'deploy' });
    // Leave an unarmed world standing for whatever runs next.
    A.close();
    B.close();
    await restartWorld();
  }, 3_600_000); // three boots; a boot on a loaded box measured 15–25 min (W9)
});

/* ───────────────────────── W6 — following master ───────────────────────── */

const REPO = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '');
/** A controller whose one line a drive can read: `testharness clock`. */
const CLOCK = 'packages/server/src/mud/platform/idea/cmd/system/testharness/TestHarnessClockController.ts';
/** A test-fixtures class nothing imports: a set of one file. */
const TINKER = 'packages/content/test-fixtures/source/city/wharfside/agent/Tinker.ts';
/** A file the drive lands, then edits live. */
const NOTE = 'packages/wire/fixtures/follow-drive.txt';
const APP_API = 'packages/server/src/mud/api/app.ts';
const CONTAINABLE = 'packages/server/src/mud/lib/spatial/Containable.ts';
const RAISE = 'deploy/needs/drive-counters.yaml';
const ROW = 'packages/content/platform/documents/reasons/update/update-version.reason.yaml';
/** How long a look may take to land (a look every 3 s, a reload, a re-read). */
const LOOK_MS = 90_000;

suite('live ops — W6: the box follows master', () => {
  let PM: Session;
  let A: Session;
  let W: Session;

  beforeAll(async () => {
    await startFollowing({ intervalS: 3 });
    PM = await Session.open(uniqueHandle('lo-pm6'), { offices: ['prime-minister'], startLocation: HALL });
    A = await Session.open(uniqueHandle('lo-a6'), { startLocation: HALL });
    W = await standIn(HALL, 'lo-w6', { wizard: true, committees: [TESTBED] });
  }, 2_400_000);

  afterAll(() => {
    stopFollowing([NOTE]);
    for (const s of [PM, A, W]) s?.close();
  });

  /** The PM's `update`, polled until it says `re`. */
  async function pmSays(re: RegExp, ms = LOOK_MS): Promise<string> {
    const deadline = Date.now() + ms;
    for (;;) {
      const out = await said(await PM.cmd('update'));
      if (re.test(out)) return out;
      if (Date.now() > deadline) throw new Error(`the PM's update never said ${re} — it said:\n${out}`);
      await new Promise((r) => setTimeout(r, 2_000));
    }
  }

  const applyRow = (iid: number): Row | undefined =>
    (storedRows('update_events', { kind: 'apply', iid }) as Row[]).sort((a, b) => a.at - b.at).at(-1);

  it("7 · a controller's wording lands: live within a look, nobody dropped, the version's commit moved", async () => {
    const before = await said(await W.cmd('testharness clock'));
    expect(before).not.toMatch(/the followed build/);
    const sha = stageMerge({
      iid: 9701,
      title: 'the clock says where it came from',
      changes: [
        {
          path: CLOCK,
          text: textAtHead(CLOCK).replace(
            'await TestHarnessControllerBase.clockLine(context.commandGiver),',
            '`${await TestHarnessControllerBase.clockLine(context.commandGiver)} (the followed build)`,',
          ),
        },
      ],
    });
    const took = await headReaches(sha, LOOK_MS);
    console.log(`live-ops W6: !9701 reached HEAD ${took} ms after it landed`);
    const out = await pmSays(/^Live: !9701 the clock says where it came from — 1 file reloaded\.$/m);
    expect(out).not.toMatch(/standing ones/);
    expect(await said(await W.cmd('testharness clock'))).toMatch(/\(the followed build\)$/);
    // Nobody dropped: the same sockets answer, and the version names the new commit.
    expect(await said(await A.cmd('update'))).toMatch(new RegExp(`— build ${sha.slice(0, 7)}, live since`));
    expect(applyRow(9701)).toMatchObject({ outcome: 'applied', need: 'live', reloaded: 1, sha });
  }, 300_000);

  it('10 · a class lands: live for new things, listed apart for the PM', async () => {
    const sha = stageMerge({
      iid: 9702,
      title: "the tinker's note",
      changes: [{ path: TINKER, text: `${textAtHead(TINKER)}\n// The round is the roster's.\n` }],
    });
    await headReaches(sha, LOOK_MS);
    await pmSays(/^Live: !9702 the tinker's note — 1 file reloaded; new things get it, standing ones at the next reboot\.$/m);
    expect(applyRow(9702)).toMatchObject({ outcome: 'applied', need: 'new things only', reloaded: 1 });
  }, 300_000);

  it('12 · a live edit on the box holds master\'s version of that file until it is dropped', async () => {
    const landed = stageMerge({ iid: 9703, title: 'a drive note', changes: [{ path: NOTE, text: 'one\n' }] });
    await headReaches(landed, LOOK_MS);
    writeFileSync(`${REPO}/${NOTE}`, 'a live edit\n');
    const next = stageMerge({ iid: 9704, title: 'the note changes', changes: [{ path: NOTE, text: 'two\n' }] });
    await pmSays(
      new RegExp(`^Waiting: ${NOTE.replace(/\./g, '\\.')} has a live edit on the box; master's version is held until it is published or dropped\\.$`, 'm'),
    );
    expect(followedHead(), 'the tree did not pass the held merge').toBe(landed);
    expect(readFileSync(`${REPO}/${NOTE}`, 'utf8'), 'the edit stands').toBe('a live edit\n');
    expect(applyRow(9704)).toMatchObject({ outcome: 'held', held: NOTE });
    dropLiveEdit(NOTE);
    await headReaches(next, LOOK_MS);
    expect(readFileSync(`${REPO}/${NOTE}`, 'utf8')).toBe('two\n');
  }, 300_000);

  it('11 · a merge that fails to load: the old code runs, the world stays up, and update says so', async () => {
    const base = followedHead();
    stageMerge({
      iid: 9705,
      title: 'a broken clock',
      changes: [{ path: CLOCK, text: `${readFileSync(`${REPO}/${CLOCK}`, 'utf8')}\nexport const = ;\n` }],
    });
    await pmSays(/^Waiting: !9705 a broken clock failed to load — the old code is still running\. \(see the box's log\)$/m);
    expect(followedHead(), 'the checkout was rewound').toBe(base);
    expect(await said(await W.cmd('testharness clock')), 'the old code still runs').toMatch(/\(the followed build\)$/);
    expectOk(await A.cmd('look'));
    expect(applyRow(9705)).toMatchObject({ outcome: 'failed' });
    expect(String(applyRow(9705)!.error)).not.toBe('');
    // The merge comes off the followed branch; the follower looks again.
    moveFollowTo(base);
    await pmSays(/^(?![\s\S]*failed to load)/);
  }, 300_000);

  it('8 · a raise to restart waits, and every merge behind it waits behind it; 10 · an Api and a wide mixin say why', async () => {
    const base = followedHead();
    const appText = `${textAtHead(APP_API)}\n// The follower's drive: a comment on an Api.\n`;
    const containerText = `${textAtHead(CONTAINABLE)}\n// The follower's drive: a comment on a mixin everything composes.\n`;

    // A mixin every holder composes, alone: it reaches too many files.
    stageMerge({ iid: 9708, title: 'containers', changes: [{ path: CONTAINABLE, text: containerText }] });
    const wide = await pmSays(/^Needs a reboot: !9708 containers — reaches (\d+) files\.$/m);
    expect(Number(/reaches (\d+) files/.exec(wide)![1])).toBeGreaterThan(40);
    moveFollowTo(base);

    // An Api's surface, with nothing stated: the server's core.
    stageMerge({ iid: 9707, title: 'the app surface', changes: [{ path: APP_API, text: appText }] });
    await pmSays(/^Needs a reboot: !9707 the app surface — changes the server's core\.$/m);
    moveFollowTo(base);

    // A content row the build says needs a restart; the two behind it wait behind it.
    stageMerge({
      iid: 9706,
      title: 'the counters',
      changes: [
        { path: ROW, text: `${textAtHead(ROW)}\n` },
        { path: RAISE, text: "need: restart\nwhy: the reserve's counters move\n" },
      ],
    });
    stageMerge({ iid: 9707, title: 'the app surface', changes: [{ path: APP_API, text: appText }] });
    stageMerge({ iid: 9708, title: 'containers', changes: [{ path: CONTAINABLE, text: containerText }] });
    const out = await pmSays(/^Waiting behind !9706: !9707 the app surface, !9708 containers\.$/m);
    expect(out).toMatch(/^Needs a reboot: !9706 the counters — the build asks for one: the reserve's counters move\.$/m);
    expect(followedHead(), 'nothing waiting was applied').toBe(base);
    expect(applyRow(9706)).toMatchObject({ outcome: 'waiting', need: 'restart', cause: 'raised' });
    moveFollowTo(base);
  }, 600_000);
});

/* ─────────────────────────────── W7 — packs ─────────────────────────────── */

/** The drive's three rows, landed by the first staged merge (test-fixtures, under the testbed). */
const DRIVE_ROWS = 'packages/content/test-fixtures/elsewhere/world/content/testbed/thing/drive';
const TOKEN = (name: string): string => `/world/testbed/thing/drive/token-${name}`;
const tokenRow = (name: string, words: string): string =>
  [
    `# A drive's token (live-ops W7) — staged on the followed branch only.`,
    'class: /platform/thing/Good',
    'data:',
    `  shortDescription: token ${name}`,
    `  keywords: [token, ${name}]`,
    `  longDescription: ${words}`,
    '  _materialPath: /nature/idea/material/wood/oak',
    '  mass: 0.1',
    '',
  ].join('\n');

suite('live ops — W7: a sync never destroys what somebody keeps', () => {
  let PM: Session;
  let B: Session;
  let W: Session;

  beforeAll(async () => {
    await startFollowing({ intervalS: 3 });
    PM = await Session.open(uniqueHandle('lo-pm7'), { offices: ['prime-minister'], startLocation: HALL });
    B = await Session.open(uniqueHandle('lo-b7'), { startLocation: PLAZA });
    W = await standIn(PLAZA, 'lo-w7', { wizard: true, committees: [TESTBED] });
  }, 2_400_000);

  afterAll(() => {
    stopFollowing();
    for (const s of [PM, B, W]) s?.close();
  });

  async function pmSays(re: RegExp, ms = LOOK_MS): Promise<string> {
    const deadline = Date.now() + ms;
    for (;;) {
      const out = await said(await PM.cmd('update'));
      if (re.test(out)) return out;
      if (Date.now() > deadline) throw new Error(`the PM's update never said ${re} — it said:\n${out}`);
      await new Promise((r) => setTimeout(r, 2_000));
    }
  }

  /** A command's own answer, with any earlier prose drained first. */
  async function fresh(s: Session, line: string): Promise<string> {
    await s.drainProse();
    return said(await s.cmd(line));
  }

  const applyRow = (iid: number): Row | undefined =>
    (storedRows('update_events', { kind: 'apply', iid }) as Row[]).sort((a, b) => a.at - b.at).at(-1);
  const appliedAt = (packId: string): string =>
    String((storedRows('pack_installs', { packId })[0] as { appliedAt?: string } | undefined)?.appliedAt ?? '');

  /** Edit a row live through the CMS — the REST surface an author saves a row with. */
  async function editLive(s: Session, path: string, words: string): Promise<void> {
    const base = SERVER_URL();
    const headers = { cookie: s.cookie };
    const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
    const read = (await (
      await fetch(`${base}/api/cms/read?backend=content&path=${encodeURIComponent(path)}`, { headers })
    ).json()) as { content?: string; body?: string; version?: string };
    const row = JSON.parse(read.content ?? read.body ?? '{}') as Record<string, unknown>;
    const data = (row.data ?? row) as Record<string, unknown>;
    data.longDescription = words;
    const res = await fetch(`${base}/api/cms/write`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
      body: JSON.stringify({ backend: 'content', path, body: JSON.stringify(row), version: read.version }),
    });
    expect(res.status, `the CMS took the row: ${await res.clone().text()}`).toBe(200);
  }

  it("9 · a row's words land: the live instance reads them, and only that pack syncs", async () => {
    const rows = stageMerge({
      iid: 9710,
      title: 'drive tokens',
      changes: ['note', 'cup', 'mug'].map((n) => ({ path: `${DRIVE_ROWS}/token-${n}.yaml`, text: tokenRow(n, `A plain ${n}.`) })),
    });
    await headReaches(rows, LOOK_MS);
    await pmSays(/^Live: !9710 drive tokens\.$/m);

    await hand(PM, TOKEN('note'));
    expect(await said(await PM.cmd('look note'))).toMatch(/A plain note\./);
    const platformAt = appliedAt('platform');
    const fixturesAt = appliedAt('test-fixtures');
    const words = stageMerge({
      iid: 9711,
      title: "the note's words",
      changes: [{ path: `${DRIVE_ROWS}/token-note.yaml`, text: tokenRow('note', 'A slip of card that says the box followed master.') }],
    });
    const took = await headReaches(words, LOOK_MS);
    console.log(`live-ops W7: !9711 reached HEAD ${took} ms after it landed`);
    await pmSays(/^Live: !9711 the note's words\.$/m);
    expect(await said(await PM.cmd('look note'))).toMatch(/A slip of card that says the box followed master\./);
    expect(appliedAt('test-fixtures'), 'the pack whose rows changed synced').not.toBe(fixturesAt);
    expect(appliedAt('platform'), 'no other pack synced').toBe(platformAt);
    expect(applyRow(9711)).toMatchObject({ outcome: 'applied', need: 'content' });
  }, 300_000);

  it('9c · a row edited live is held, and named; a deleted row B keeps waits, and the one nobody keeps is gone', async () => {
    // An author edits the cup live (the CMS asks the title of the cup in
    // their hands); then master changes it too.
    await hand(W, TOKEN('cup'));
    await editLive(W, TOKEN('cup'), 'A cup an author changed on the box.');
    const held = stageMerge({
      iid: 9712,
      title: 'the cup changes',
      changes: [{ path: `${DRIVE_ROWS}/token-cup.yaml`, text: tokenRow('cup', 'A cup as master has it.') }],
    });
    await headReaches(held, LOOK_MS);
    await pmSays(/^Content: !9712 applied; 1 row held — edited live \(pack status test-fixtures\)\.$/m);
    expect(applyRow(9712)).toMatchObject({ outcome: 'applied', held: `test-fixtures:${TOKEN('cup')}` });
    expect(await fresh(W, 'look cup'), 'the live edit stands').toMatch(/A cup an author changed on the box\./);

    // A mug in B's hands, and one on the plaza's ground, which keeps nothing.
    await hand(B, TOKEN('mug'));
    await hand(W, TOKEN('mug'));
    expectOk(await W.cmd('drop mug'));
    // B looks: W has just looked at the cup, and a bare look after it reads the cup again.
    const plaza = await fresh(B, 'look');
    expect(plaza, 'the plaza keeps nothing').toMatch(/Not kept/);
    expect(plaza, 'the mug is on the ground').toMatch(/token mug/);

    const gone = stageMerge({ iid: 9713, title: 'the mug goes', changes: [{ path: `${DRIVE_ROWS}/token-mug.yaml`, text: null }] });
    await headReaches(gone, LOOK_MS);
    await pmSays(/^Waiting: !9713 deletes the token mug row; 1 is in people's keeping — needs a migration or a content reset\.$/m);
    expect(applyRow(9713)).toMatchObject({ outcome: 'applied', kept: 1 });
    expect(await fresh(B, 'inventory'), 'B keeps it').toMatch(/token mug/);
    expect(await fresh(B, 'look'), 'the one nobody kept is gone').not.toMatch(/token mug/);
    expect(storedRows('content', { path: TOKEN('mug') }), 'the row stays while it is kept').toHaveLength(1);
    const status = await fresh(PM, 'pack status test-fixtures');
    expect(status).toContain(`${TOKEN('mug')} — deleted-vs-kept: 1 in somebody's keeping`);
    expect(status).toContain(`${TOKEN('cup')} — both-changed`);
  }, 300_000);
});

/* ───────────────────────── W8 — the box and CI ───────────────────────── */

/** A client file a staged merge changes (a comment — the bundle is CI's stand-in). */
const CLIENT_FILE = 'packages/client/src/services/reboot.ts';
/** A file no build serves, for a merge that touches nothing of the client. */
const NOTE_9B = 'packages/wire/fixtures/follow-drive-9b.txt';
/** The client the world serves before the drive's merge. */
const FIRST_CLIENT = 'drive-client-first';

type BuildDelta = { subscriptionId: string; changes: Array<{ fields?: { client?: string } }> };

suite('live ops — W8: the client builds itself and the box serves it', () => {
  let A: Session;
  let B: Session;

  beforeAll(async () => {
    await startFollowing({ intervalS: 3, client: { sha: FIRST_CLIENT, marker: 'the first client' } });
    A = await Session.open(uniqueHandle('lo-a8'), { startLocation: HALL });
    B = await Session.open(uniqueHandle('lo-b8'), { startLocation: HALL });
  }, 2_400_000);

  afterAll(() => {
    stopFollowing([NOTE_9B]);
    for (const s of [A, B]) s?.close();
  });

  /** The page a browser loading the site gets. */
  async function servedPage(): Promise<string> {
    const res = await fetch(`${SERVER_URL()}/`, { signal: AbortSignal.timeout(5_000) });
    expect(res.status).toBe(200);
    return res.text();
  }

  /** The build deltas `s` has been sent that name a client. */
  const clientDeltas = (s: Session): string[] =>
    s
      .envelopesOf<BuildDelta>('subscription-delta')
      .filter((e) => e.subscriptionId === 'session:build')
      .map((e) => e.changes[0]?.fields?.client ?? '')
      .filter((c) => c !== '');

  it('9b · a client merge: it waits for its bundle, then the box serves it, both clients are told once, a refresh shows it; a merge that does not touch the client fetches nothing', async () => {
    // Both connections came in knowing the client the box serves.
    expect(A.connectionBuild()?.client).toBe(FIRST_CLIENT);
    expect(B.connectionBuild()?.client).toBe(FIRST_CLIENT);
    expect(await servedPage()).toContain('the first client');
    A.clearCaptures();
    B.clearCaptures();

    // A merge that touches the client lands — and CI has not published its bundle yet.
    const merge = stageMerge({
      iid: 9720,
      title: 'the client says so',
      changes: [{ path: CLIENT_FILE, text: `${textAtHead(CLIENT_FILE)}\n// drive 9b\n` }],
    });
    await new Promise((r) => setTimeout(r, 12_000)); // four looks
    expect(followedHead(), 'the box does not pass a merge whose bundle it cannot fetch').not.toBe(merge);
    expect(clientDeltas(A)).toEqual([]);

    // CI's build-client publishes it: the next look applies the merge and swaps the bundle in.
    publishClientBundle(merge, 'the second client');
    const took = await headReaches(merge, LOOK_MS);
    console.log(`live-ops W8: !9720 reached HEAD ${took} ms after its bundle was published`);
    const deadline = Date.now() + 30_000;
    while ((clientDeltas(A).length === 0 || clientDeltas(B).length === 0) && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 250));
    }
    // Each connection is told the box now serves a newer client — exactly once.
    expect(clientDeltas(A)).toEqual([merge]);
    expect(clientDeltas(B)).toEqual([merge]);
    expect(await servedPage(), 'a refresh shows the new client').toContain('the second client');
    expect(storedRows('update_events', { kind: 'apply', iid: 9720 })).toEqual(
      expect.arrayContaining([expect.objectContaining({ outcome: 'applied', need: 'client', sha: merge })]),
    );

    // A merge that touches nothing of the client: no bundle exists for it, and it applies anyway.
    const plainMerge = stageMerge({ iid: 9721, title: 'a note', changes: [{ path: NOTE_9B, text: 'nothing of the client\n' }] });
    await headReaches(plainMerge, LOOK_MS);
    await new Promise((r) => setTimeout(r, 2_000));
    expect(await servedPage(), 'the served client is unchanged').toContain('the second client');
    // Its version delta still names the same client — no second notice.
    expect(new Set(clientDeltas(A))).toEqual(new Set([merge]));
    const late = await Session.open(uniqueHandle('lo-c8'), { startLocation: HALL });
    expect(late.connectionBuild()?.client, 'a new connection comes in knowing the new client').toBe(merge);
    late.close();
  }, 600_000);
});

/** The ISO week of an instant, told in Pacific time (the version's week, D3): `2026.51`. */
function pacificWeek(iso: string): string {
  const civil = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date(iso));
  const [y, m, d] = civil.split('-').map(Number) as [number, number, number];
  const day = Date.UTC(y, m - 1, d);
  const thursday = day + (3 - ((new Date(day).getUTCDay() + 6) % 7)) * 86_400_000;
  const year = new Date(thursday).getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * 86_400_000)) + 1;
  return `${year}.${String(week).padStart(2, '0')}`;
}

suite('live ops — W8: the notes', () => {
  it("17 · the week's draft, drafted from the deploy ledger, lists every merge with its lineage and names each crash; posted as the Office of the PM it shows in the press room and on the front page", async () => {
    const PM = await Session.open(uniqueHandle('lo-pm8'), { offices: ['prime-minister'], startLocation: HALL });
    // The week of the build that runs — the version every surface names.
    const week = /Saxonberg (\d{4}\.\d{2})/.exec(await said(await PM.cmd('update')))?.[1] ?? '';
    expect(week).toMatch(/^\d{4}\.\d{2}$/);

    // Drafted where the box drafts it (ruling 13): against this world's own
    // ledger — the database the server's .env names.
    const out = join(CLIENT_ROOT, '..', `notes-${week}.md`);
    const run = spawnSync(join(REPO, 'tools', 'release-notes'), [week, '--ref', 'HEAD', '--no-glab', '--out', out], {
      encoding: 'utf8',
      env: { ...process.env, NODE_OPTIONS: '' },
    });
    expect(run.status, run.stderr).toBe(0);
    const draft = readFileSync(out, 'utf8');
    // Every first-parent commit of the week, by its MR number (or its sha), in the draft.
    const week_ = execFileSync('git', ['log', '--first-parent', '-n', '300', '--format=%H%x1f%cI%x1f%B%x1e', 'HEAD'], { cwd: REPO, encoding: 'utf8' })
      .split('\x1e')
      .map((r) => r.replace(/^\n/, '').split('\x1f'))
      .filter(([sha, at]) => sha && at && pacificWeek(at) === week);
    expect(week_.length, 'the week has merges to list').toBeGreaterThan(0);
    for (const [sha, , body] of week_) {
      const iid = /See merge request [\w./-]+!(\d+)/.exec(body ?? '')?.[1];
      expect(draft, `the draft names ${iid ? `!${iid}` : sha!.slice(0, 7)}`).toContain(iid ? `(!${iid}` : `(${sha!.slice(0, 7)}`);
    }
    const headline = `Saxonberg ${week} — the week's changes`;
    expect(draft.split('\n')[0]).toBe(`# ${headline}`);
    expect(draft).toContain('--as /compact/executive/organization/prime-minister');

    // The ledger's week: every boot counted, each crash named by when the world came back.
    const boots = ledger().filter((r) => r.kind === 'boot' && pacificWeek(new Date(r.at).toISOString()) === week);
    expect(boots.length, 'this drive rebooted the world this week').toBeGreaterThan(1);
    const crashes = boots.filter((r) => r.crash === true);
    const planned = boots.length - crashes.length;
    expect(draft).toContain(`The world rebooted ${planned === 1 ? 'once' : `${planned} times`} this week`);
    expect(draft.split('\n').filter((l) => l.startsWith('• A crash: back ')).length, 'each crash, named').toBe(crashes.length);

    // The Office's communications director (the PM appoints, and may hold it) posts the draft's lines.
    expectOk(await PM.cmd('house appoint me to communications-director at /compact/executive/organization/prime-minister'));
    const lines = draft
      .split('\n')
      .filter((l) => l.startsWith('• '))
      .slice(0, 4)
      .map((l) => l.slice(2).replace(/"/g, "'"))
      .join(' · ');
    expectOk(await PM.cmd(`press post "${headline}" --body "${lines}" --kind changelog --as /compact/executive/organization/prime-minister`));

    // The press room: anyone in the game reads it on the ticker.
    const reader = await Session.open(uniqueHandle('lo-r8'), { startLocation: HALL });
    expect(plain(await reader.prose('press')), 'the press room').toContain(headline);
    reader.close();
    // The front page: the anonymous press room speaks as the Office (D14), so it is there too.
    const front = (await (await fetch(`${SERVER_URL()}/api/press/releases`)).json()) as Array<{ headline: string; kind?: string }>;
    expect(front.map((r) => r.headline), 'the front page').toContain(headline);
    PM.close();
  }, 300_000);
});

suite('live ops — W8: a deploy that cannot boot', () => {
  it("15 · a world that cannot boot: the deploy fails within its bound and shows the boot's tail", async () => {
    await stopWorld();
    const run = await deployIntoBrokenBoot({ waitS: 60 });
    console.log(`live-ops W8: update.sh gave up after ${run.ms} ms (exit ${run.code})`);
    expect(run.code, run.stdout + run.stderr).toBe(1);
    expect(run.ms, 'within its bound (60 s, a poll and the tail)').toBeLessThan(90_000);
    expect(run.ms).toBeGreaterThanOrEqual(60_000);
    expect(run.stderr).toMatch(/the world did not open within 60s — the boot's tail:/);
    // The tail is the boot's own: the poisoned setting's failure is in it.
    expect(run.stderr).toMatch(/MongoParseError|Invalid scheme|mongodb/i);
    // The world comes back for whatever runs next.
    await restartWorld();
  }, 2_400_000); // the bound, then a full boot on a loaded box (W9)
});
