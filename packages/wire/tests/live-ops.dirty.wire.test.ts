/**
 * ⭐⭐ **Live ops — the drive** (the live-ops build), against the real socket
 * and a real restart. Each wave adds its steps here (the plan's *Waves*).
 *
 * W1 — the version and the ledger: a world's boot writes a `boot` row to
 * `update_events` naming the running build, a stop on purpose writes a
 * `stop` row, and the next boot reads it — `crash: false`. A boot whose
 * newest row is not a `stop` would read `crash: true`.
 *
 * W5 — dependent reload: a real mixin (`lib/mould/Mould`, a set of six
 * files) is edited on disk and reloaded with every file that imports it
 * (`testharness reload-set`); a mould handed after the reload answers with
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
 * Run (after `reset:db`): `WIRE_BOOT=1 WIRE_PORT=<port> WIRE_BOOT_TIMEOUT=2400000
 * npx vitest run tests/live-ops.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll } from 'vitest';
import { readFileSync, writeFileSync } from 'fs';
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
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'writes boot and stop rows to update_events, which a reset keeps; W2 re-keys the archive and writes ' +
  'archive_events rows, which a reset never takes; W3 seats a Prime Minister and reboots the world';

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

/** The mixin W0 named: six files reach it (itself, the kernel `Mould`, a hoop, a pot, a cone, a pan). */
const MOULD = fileURLToPath(new URL('../../server/src/mud/lib/mould/Mould.ts', import.meta.url));
const PLASTER_MOULD = '/trade/ceramics/thing/mould/plaster-mould';

suite('live ops — W5: dependent reload', () => {
  it('a mixin reloads with every file that imports it: new objects get the new code, standing ones keep the old', async () => {
    const w = await standIn(HALL, 'lo-w5', { wizard: true, committees: [TESTBED] });
    const pour = async (id: string): Promise<number> => {
      const r = await w.cmd(`eval --parcel ${TESTBED} --on #${id} return this.getPourDurationS()`);
      const said = (await r.said()).trim();
      expect(r.status, `eval on #${id}: ${said}`).toBe('ok');
      return Number(/-?\d+(\.\d+)?$/.exec(said.split('\n').at(-1) ?? '')?.[0]);
    };
    const original = readFileSync(MOULD, 'utf8');
    try {
      const standing = await hand(w, PLASTER_MOULD);
      const before = await pour(standing);
      expect(Number.isFinite(before)).toBe(true);

      const edited = original.replace(
        'public getPourDurationS(): number {\n      return this.pourDurationS;',
        'public getPourDurationS(): number {\n      return this.pourDurationS + 1000;',
      );
      expect(edited, 'the edit found its line').not.toBe(original);
      writeFileSync(MOULD, edited);

      const r = await w.cmd(`testharness reload-set packages/server/src/mud/lib/mould/Mould.ts`);
      const said = (await r.said()).trim();
      expect(r.status, said).toBe('ok');
      expect(said).toMatch(/^Reloaded 6 file\(s\) as generation \d+ in \d+ ms: Mould\.ts, /);

      const fresh = await hand(w, PLASTER_MOULD);
      expect(await pour(fresh), 'a mould made after the reload runs the new mixin').toBe(before + 1000);
      expect(await pour(standing), 'a mould standing before the reload keeps the old').toBe(before);
    } finally {
      writeFileSync(MOULD, original);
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
    expect(owner()).toEqual({ kind: 'organization', templatePath: '/compact/trade' });

    // A former holder: a group the title only ever reached by a pack's grant.
    let w = await standIn(HALL, 'lo-w2', { wizard: true, committees: [TESTBED] });
    let r = await w.cmd(`testharness title-drift ${CERAMICS} group:ceramics-maintainers`);
    expect(r.status, await r.said()).toBe('ok');
    w.close();
    await restartWorld();
    let boot = newestBoot();
    expect(boot.titlesRegranted).toEqual([`trade-ceramics: ${CERAMICS}`]);
    expect(boot.rowsLeftOut, 'no row is left out').toEqual([]);
    expect(boot.installErrors).toEqual([]);
    expect(owner()).toEqual({ kind: 'organization', templatePath: '/compact/trade' });
    const chain = (storedRows('parcel_events', { extent: CERAMICS }) as Row[]).sort((a, b) => a.at - b.at);
    expect(chain.at(-1)).toMatchObject({
      event: 'grant',
      from: { kind: 'group', name: 'ceramics-maintainers' },
      to: { kind: 'organization', templatePath: '/compact/trade' },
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
    r = await w.cmd(`testharness title-drift ${CERAMICS} org:/compact/trade`);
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
    expectOk(await w.cmd('testharness archive-night'));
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


const notices = (s: Session): string[] => s.framesOf('session.notice').map((f) => plain(f.body));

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
    expect(notices(A).join(' | ')).toMatch(/The world reboots in \d+ seconds?; this will stop when it does\./);

    const before = await worldClockNow();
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
    PM.close();
    A.close();
    B.close();
    B = await Session.open(bHandle);
    await B.cmd('wake');
    expect((await said(await B.cmd('look'))).split('\n')[0], 'B stands where they stood').toBe(stoodIn);
    expect(await said(await B.cmd('inventory')), 'B holds the coat').toMatch(/greatcoat/i);
    const after = await worldClockNow();
    const openAt = boot.at + Number(boot.tookMs);
    const scale = (60 * 1000) / (await realMsFor(60));
    const allowed = ((Date.now() - openAt + 30_000) / 1000) * scale;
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
  }, 2_400_000);
});
