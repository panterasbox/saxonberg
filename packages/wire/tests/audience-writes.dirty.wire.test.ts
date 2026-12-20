/**
 * ⭐ Audience-shaped writes — the blocking drive (the audience-writes build, MR
 * !868; its requirements and plan are retired — renown.md § `reception` and
 * record-layer.md § The search carry what it proves). Seven steps on this
 * worktree's own world:
 *
 * 1. the before number: the lounge bench on master's code, a committed baseline;
 * 2. a speaker's reception counts each listener once per game day;
 * 3. renown within a shared party and a shared group (kept at the maker's ~/groups);
 * 4. recall by part of a word and by every word, owner-only;
 * 5. a moderator's removal reaches every listener's recall;
 * 6. a restart reads recall and standing back, and the day's window holds;
 * 7. the after number: the same bench on this build's code — the cause gone
 *    (no group lookup, one renown write per line at most), growth ≥ 40 % lower.
 *
 *   AW_RECORD=1 → run the bench and write `audience-writes.baseline.json`.
 *   Run ONCE, at W0, on master's server code plus the fixed bench — the only
 *   commit that can produce a before number (the db-performance precedent).
 *   otherwise   → step 1 reads that file and step 7 compares with it.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Session,
  plain,
  uniqueHandle,
  declareFile,
  storedRows,
  advanceWorldClock,
  restartWorld,
  WORKS,
  storageSnapshot,
  collectionStats,
  runVenueCrowd,
  boxLoad,
  founderStager,
  benchVenues,
  type BenchRecord,
  type CollectionStats,
  type VenueFile,
} from '../src/harness';

export const DIRTY_REASON =
  'mints bench characters and fills the lounge with their lines; jumps the game clock a day; ' +
  'writes renown and recall rows a reset never takes back mid-run; restarts the world';

declareFile({
  file: 'audience-writes.dirty.wire.test.ts',
  packs: ['platform', 'panterasbox-lounge', 'tpa', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

const WIRE = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(WIRE, '..', '..');
const VENUES = join(WIRE, 'fixtures', 'venues.json');
const BASELINE = join(WIRE, 'tests', 'audience-writes.baseline.json');
const RECORD = process.env.AW_RECORD === '1';

/** The bench's shape — the same before and after (baseline-same-shape-same-world). */
const SHAPE = { players: 10, minutes: 10, venues: ['lounge'], seed: 20_261_211 } as const;
const WATCHED = ['player_frames', 'renown_events'] as const;
const TEXT_INDEX = 'owner_1_body_text';
/**
 * Where steps 2–6 talk: the testbed's lit works room (plan B1). Not the lounge —
 * the bench leaves its bots' bodies there and later arrivals are seated in copies.
 */
const ROOM = WORKS;
/** Day-old accounts: a first-hour account meets automod's flood limits on its second line. */
const DAY_OLD = 86_400;
/**
 * The requirements' targets. Growth: −40 % (owner, 2026-12-11). Round trips:
 * the CAUSE, not a share (owner, 2026-12-12, "check the cause instead") — on a
 * 10-player bench the audience-sized operations are 51 % of round trips, so a
 * −60 % share is out of reach whatever the build does; the ratios are printed.
 */
const GROWTH_TARGET = 0.4;

interface Baseline {
  about: string;
  commit: string;
  venuesSha: string;
  shape: typeof SHAPE;
  bench: BenchRecord;
  collections: Record<string, { before: CollectionStats; after: CollectionStats }>;
  /** The box around the run (orchestrator, 2026-12-11: run the after bench in a similar slot). */
  box: { loadStart: number[]; loadEnd: number[]; otherWorlds: string[] };
}

const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
  console.log(`  ✓ ${line}`);
};

const sha256 = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');
const git = (args: string): string => execSync(`git ${args}`, { cwd: REPO, encoding: 'utf-8' }).trim();

/** Round trips a player-second, and KB a player-hour. */
function ratios(b: BenchRecord): { r: number; kb: number } {
  const ps = b.players * b.seconds;
  return { r: b.roundTrips / ps, kb: (b.storage?.total ?? 0) / 1024 / (ps / 3600) };
}

/** The lounge bench in the agreed shape, with the watched collections read either side. */
async function lounge(): Promise<Omit<Baseline, 'about' | 'commit' | 'venuesSha' | 'shape'>> {
  const loadStart = boxLoad();
  const otherWorlds = listeningWorlds();
  const file = JSON.parse(readFileSync(VENUES, 'utf8')) as VenueFile;
  const before = Object.fromEntries(WATCHED.map((c) => [c, collectionStats(c)]));
  const bench = await runVenueCrowd({
    players: SHAPE.players,
    minutes: SHAPE.minutes,
    venues: benchVenues(file, [...SHAPE.venues]),
    pace: file.pace,
    fundZorkmids: file.fundZorkmids,
    stager: founderStager(),
    seed: SHAPE.seed,
    storage: async () => storageSnapshot(),
    label: { staged: 'staged by the founder' },
  });
  const collections = Object.fromEntries(WATCHED.map((c) => [c, { before: before[c]!, after: collectionStats(c) }]));
  return { bench, collections, box: { loadStart, loadEnd: boxLoad(), otherWorlds } };
}

/** The other Saxonberg servers listening on this box (ports), not this world's. */
function listeningWorlds(): string[] {
  try {
    const out = execSync("ss -ltnp 2>/dev/null | grep -E ':(20[0-9]{2}|21[0-9]{2}) ' || true", { encoding: 'utf-8' });
    return out.split('\n').map((l) => l.trim().split(/\s+/)[3] ?? '').filter(Boolean);
  } catch {
    return [];
  }
}

/** What the plan's two ceilings (D11) read on a run: the share this build can remove. */
function ceilings(b: Pick<Baseline, 'bench' | 'collections'>): { trips: number; growth: number } {
  const op = (k: string): number => b.bench.byOp[k] ?? 0;
  const trips = (op('find groups') + op('save renown_events')) / Math.max(1, b.bench.roundTrips);
  const grown = (c: string, pick: (s: CollectionStats) => number): number =>
    pick(b.collections[c]!.after) - pick(b.collections[c]!.before);
  const renown = grown('renown_events', (s) => s.size + s.totalIndexSize);
  const text = grown('player_frames', (s) => s.indexSizes[TEXT_INDEX] ?? 0);
  return { trips, growth: (renown + text) / Math.max(1, b.bench.storage?.total ?? 1) };
}

function printBench(label: string, b: Pick<Baseline, 'bench' | 'collections'> & { box?: Baseline['box'] }): void {
  const { r, kb } = ratios(b.bench);
  const c = ceilings(b);
  note(
    `${label}: ${b.bench.players} players × ${b.bench.seconds}s — ${r.toFixed(3)} round trips a player-second, ` +
      `${kb.toFixed(1)} KB a player-hour; removable share: trips ${(c.trips * 100).toFixed(1)} %, growth ${(c.growth * 100).toFixed(1)} %`,
  );
  console.log(`    acts: ${JSON.stringify(b.bench.acts)}`);
  if (b.box) console.log(`    box: load ${b.box.loadStart.join('/')} → ${b.box.loadEnd.join('/')}; listening: ${b.box.otherWorlds.join(', ')}`);
  const top = Object.entries(b.bench.byOp).sort((x, y) => y[1] - x[1]).slice(0, 12);
  console.log(`    top ops: ${top.map(([k, n]) => `${k} ${n}`).join(' · ')}`);
  for (const [name, { before, after }] of Object.entries(b.collections)) {
    const idx = Object.entries(after.indexSizes).map(([k, v]) => `${k} ${v - (before.indexSizes[k] ?? 0)}`);
    console.log(`    ${name}: +${after.count - before.count} rows, +${after.size - before.size} B data; indexes ${idx.join(', ')}`);
  }
}


/** A player, entered, with the identity path their renown rows are keyed by. */
interface Player {
  s: Session;
  id: string;
  /** The name others target them by once introduced. */
  name: string;
  handle: string;
}

async function enter(handle: string): Promise<Player> {
  const { session, playerId } = await Session.openAtRoster(handle, { startLocation: ROOM, accountAgeS: DAY_OLD });
  await session.play(playerId);
  return { s: session, id: `/platform/agent/Avatar/${playerId}`, name: handle.split(' ')[0]!.toLowerCase(), handle };
}

/** Back into the world as the same character (after a sign-out or a restart). */
async function reenter(p: Player): Promise<void> {
  const { session, playerId } = await Session.openAtRoster(p.handle, { startLocation: ROOM, accountAgeS: DAY_OLD });
  await session.play(playerId);
  p.s = session;
}

async function text(s: Session, line: string): Promise<{ ok: boolean; said: string }> {
  const r = await s.cmd(line);
  return { ok: r.status === 'ok', said: plain(await r.said()).replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim() };
}

/** Type `line` and require it to succeed, showing the refusal's words if not. */
async function ok(s: Session, line: string): Promise<string> {
  const r = await text(s, line);
  expect(r.ok, `${line} → ${r.said}`).toBe(true);
  return r.said;
}

const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The speaker's reception rows, by who heard (a staged read: no player surface shows them). */
function heardBy(speaker: Player, listeners: Player[]): string[] {
  const ids = new Set(listeners.map((l) => l.id));
  return storedRows('renown_events', { subject: speaker.id, kind: 'reception' })
    .map((r) => String(r.source))
    .filter((src) => ids.has(src))
    .sort();
}

/** Re-read until `ok`, or the deadline. */
async function until<T>(read: () => T, ok: (v: T) => boolean, ms: number): Promise<T> {
  const deadline = Date.now() + ms;
  let v = read();
  while (!ok(v) && Date.now() < deadline) {
    await pause(1_000);
    v = read();
  }
  return v;
}

suite('audience-shaped writes — the blocking drive', () => {
  afterAll(() => {
    console.log(`\n── audience-writes drive record ──\n${record.join('\n')}\n`);
  });

  if (RECORD) {
    it('records the before number (AW_RECORD=1, W0 only)', async () => {
      const run = await lounge();
      const out: Baseline = {
        about:
          'Written by AW_RECORD=1 on W0’s commit (master’s server code plus the fixed bench) — the before number ' +
          'step 1 prints and step 7 compares with. Re-record only on a commit with master’s server code.',
        commit: git('rev-parse HEAD'),
        venuesSha: sha256(VENUES),
        shape: SHAPE,
        ...run,
      };
      writeFileSync(BASELINE, `${JSON.stringify(out, null, 2)}\n`);
      printBench('baseline recorded', out);
      expect(run.bench.acts.lounge?.say?.ok ?? 0, 'the lounge talked').toBeGreaterThan(0);
    }, 2_400_000);
    return;
  }

  let baseline: Baseline;
  beforeAll(() => {
    expect(existsSync(BASELINE), 'the baseline exists (record it with AW_RECORD=1 at W0)').toBe(true);
    baseline = JSON.parse(readFileSync(BASELINE, 'utf8')) as Baseline;
  });

  it('step 1 [instant · staged] — the before number: the committed baseline, same shape, same fixture, an ancestor commit', () => {
    expect(baseline.shape, 'the same shape').toEqual(SHAPE);
    expect(baseline.venuesSha, 'the same venues fixture').toBe(sha256(VENUES));
    expect(() => git(`merge-base --is-ancestor ${baseline.commit} HEAD`), 'recorded on an ancestor of HEAD').not.toThrow();
    expect(baseline.bench.roundTrips).toBeGreaterThan(0);
    expect(baseline.bench.storage?.total ?? 0).toBeGreaterThan(0);
    printBench(`step 1 — before (${baseline.commit.slice(0, 10)})`, baseline);
  });

  // AW_SKIP_BENCH=1 skips step 7's 11-minute bench on a re-run that changed nothing it measures (its last green
  // run is the record; the judgement goes on the drive line).
  it.skipIf(process.env.AW_SKIP_BENCH === '1')('step 7 [short · staged] — the after number: the same bench on HEAD — no group lookup reaches the database, at most one renown write per line said, growth ≥ 40 % under the baseline (run SECOND, on the fresh world, so its shape is the baseline\'s)', async () => {
    const now = await lounge();
    printBench(`step 7 — after (${git('rev-parse --short HEAD')})`, now);
    const was = ratios(baseline.bench);
    const is = ratios(now.bench);
    const trips = 1 - is.r / was.r;
    const growth = 1 - is.kb / was.kb;
    note(
      `step 7: round trips ${was.r.toFixed(3)} → ${is.r.toFixed(3)} a player-second (−${(trips * 100).toFixed(1)} %), ` +
        `growth ${was.kb.toFixed(0)} → ${is.kb.toFixed(0)} KB a player-hour (−${(growth * 100).toFixed(1)} %)`,
    );
    // The cause, shape-independent: the audience-sized operations against the lines said.
    const groupFinds = (b: BenchRecord): number => b.byOp['find groups'] ?? 0;
    const renownWrites = (b: BenchRecord): number => (b.byOp['save renown_events'] ?? 0) + (b.byOp['saveMany renown_events'] ?? 0);
    const linesSaid = (b: BenchRecord): number => b.acts.lounge?.say?.ok ?? 0;
    const cause = (b: BenchRecord): string =>
      `find groups ${groupFinds(b)}, renown writes ${renownWrites(b)}, lines said ${linesSaid(b)}`;
    note(`step 7 (cause): before — ${cause(baseline.bench)}; after — ${cause(now.bench)}`);
    const by = (b: BenchRecord): Record<string, number> => b.storage?.byCollection ?? {};
    for (const c of new Set([...Object.keys(by(baseline.bench)), ...Object.keys(by(now.bench))])) {
      console.log(`    ${c}: ${by(baseline.bench)[c] ?? 0} → ${by(now.bench)[c] ?? 0} B`);
    }
    expect(now.bench.acts.lounge?.say?.ok ?? 0, 'the lounge talked').toBeGreaterThan(0);
    expect(now.collections.player_frames!.after.indexSizes[TEXT_INDEX], 'no text index on a fresh world').toBeUndefined();
    // One `find groups` per arriving player is the sign-in's own refresh (Contacts.refreshGroups) — not a line's.
    expect(groupFinds(now.bench), 'no group lookup per line heard (one per sign-in at most)').toBeLessThanOrEqual(now.bench.players);
    // ⭐ The batch, not just the day (audit): with a day's window a 10-player bench admits at most 90 pairs, so
    // "writes ≤ lines" alone would pass a per-listener write too. No per-row save may happen at all.
    expect(now.bench.byOp['save renown_events'] ?? 0, 'receptions are written in batches, never one save a row').toBe(0);
    expect(renownWrites(now.bench), 'at most one renown write per line said (it was one per listener)').toBeLessThanOrEqual(linesSaid(now.bench));
    expect(growth, 'growth a player-hour ≥ 40 % lower').toBeGreaterThanOrEqual(GROWTH_TARGET);
    expect(trips, 'round trips fell (printed; the share is the shape\'s)').toBeGreaterThan(0);
  }, 3_600_000);

  let founder: Session;
  let a: Player;
  let b: Player;
  let c: Player;

  it('step 2 [short · staged] — A says five lines to B and C: 2 receptions, each naming who heard; a game day later one more counts again (and a 1-second window counts every line)', async () => {
    founder = await Session.open('founder', { startLocation: ROOM });
    a = await enter(uniqueHandle('aw-a'));
    b = await enter(uniqueHandle('aw-b'));
    c = await enter(uniqueHandle('aw-c'));
    for (const p of [a, b, c]) await ok(p.s, 'introduce');

    await ok(a.s, 'say Bring the lantern down to the bar.');
    for (let i = 2; i <= 5; i++) await ok(a.s, `say small talk number ${i}`);
    await until(() => heardBy(a, [b, c]), (v) => v.length >= 2, 10_000);
    await pause(2_000);
    expect(heardBy(a, [b, c]), 'one reception per listener, not one per line').toEqual([b.id, c.id].sort());
    note('step 2: five lines → 2 receptions (B, C)');

    // A game day later — bodies signed out across the jump (plan B4).
    for (const p of [a, b, c]) p.s.close();
    await pause(2_000);
    await advanceWorldClock('1 day');
    for (const p of [a, b, c]) await reenter(p);
    await ok(a.s, 'say one more, a day later');
    const day = await until(() => heardBy(a, [b, c]), (v) => v.length >= 4, 15_000);
    expect(day, 'a game day later, each listener counts again').toHaveLength(4);
    note('step 2: a game day later → 4 receptions');

    // B2 — the checkpoint can fail: a 1-second window counts every line.
    await ok(founder, 'config renown.receptionWindowS 1');
    try {
      for (const i of [1, 2]) {
        await ok(a.s, `say window check ${i}`);
        await pause(2_500);
      }
      const many = await until(() => heardBy(a, [b, c]), (v) => v.length >= 8, 15_000);
      expect(many, 'with the window at 1 game second every line counts').toHaveLength(8);
      note('step 2 (B2): a 1-second window → every line counted (8)');
    } finally {
      await ok(founder, 'config renown.receptionWindowS 86400');
    }
  }, 600_000);

  it("step 3 [short · staged] — renown within a shared party and a shared group (kept at the maker's ~/groups) is above zero; a stranger records no group", async () => {
    const p = await enter(uniqueHandle('aw-p'));
    const q = await enter(uniqueHandle('aw-q'));
    const r = await enter(uniqueHandle('aw-r'));
    const x = await enter(uniqueHandle('aw-x'));
    for (const who of [p, q, r, x]) await ok(who.s, 'introduce');
    await pause(1_000);
    const crew = `awcrew${Date.now().toString(36)}`;
    await ok(p.s, `party form ${crew}`);
    const inv = await text(p.s, `party invite ${q.name}`);
    expect(inv.ok, inv.said).toBe(true);
    await ok(q.s, 'party accept');
    const guild = `awguild${Date.now().toString(36)}`;
    await ok(p.s, `group make ${guild}`);
    const add = await text(p.s, `group add ${guild} ${r.name}`);
    expect(add.ok, add.said).toBe(true);

    await ok(p.s, 'say We sail at dawn.');
    const rows = await until(
      () => storedRows('renown_events', { subject: p.id, kind: 'reception' }),
      (v) => [q, r, x].every((who) => v.some((row) => row.source === who.id)),
      15_000,
    );
    const groupsOf = (who: Player): string[] => (rows.find((row) => row.source === who.id)?.groups as string[] | undefined) ?? ['(no row)'];
    expect(groupsOf(q).some((g) => g.startsWith('party:')), `Q's row: ${JSON.stringify(groupsOf(q))}`).toBe(true);
    expect(groupsOf(r).some((g) => g.startsWith('/home/')), `R's row: ${JSON.stringify(groupsOf(r))}`).toBe(true);
    expect(groupsOf(x), "the stranger's row").toEqual([]);

    // The pass (every 60 real seconds) folds them into standing by scope.
    const standing = await until(
      () => storedRows('renown', { subject: p.id }),
      (v) => v.some((row) => String(row.scope).startsWith('party:')) && v.some((row) => String(row.scope).startsWith('/home/')),
      150_000,
    );
    const scoped = (prefix: string): number => Number(standing.find((row) => String(row.scope).startsWith(prefix))?.value ?? 0);
    expect(scoped('party:'), "P's renown within the party").toBeGreaterThan(0);
    expect(scoped('/home/'), "P's renown within the guild").toBeGreaterThan(0);
    note(`step 3: party ${scoped('party:').toFixed(3)}, guild ${scoped('/home/').toFixed(3)}; the stranger's reception names no group`);
    for (const who of [p, q, r, x]) who.s.close();
  }, 600_000);

  it('step 4 [instant · player] — B recalls A\'s line by part of a word and by two of its words; a word it lacks finds nothing; someone who was not there recalls nothing', async () => {
    await pause(1_500); // one flush: a search reads what is stored
    const part = await text(b.s, 'recall lant');
    expect(part.said, part.said).toMatch(/in frames for "lant"/);
    expect(part.said).toMatch(/lantern/i);
    // ⚠ A recall's own answer is a frame too (it quotes what it found), so the checks look for A's LINE among the
    // hits, never a hit count.
    const both = await text(b.s, 'recall bring lantern');
    expect(both.said, both.said).toMatch(/in frames for "bring lantern"/);
    expect(both.said).toMatch(/Bring the lantern down to the bar/);
    const lacks = await text(b.s, 'recall lantern zebra');
    expect(lacks.said, lacks.said).toMatch(/Nothing in frames matches/);
    const w = await enter(uniqueHandle('aw-w'));
    const absent = await text(w.s, 'recall lantern');
    expect(absent.said, absent.said).toMatch(/Nothing in frames matches/);
    w.s.close();
    note('step 4: B recalls by part and by both words; a missing word and an absentee find nothing');
  }, 300_000);

  it('step 5 [instant · staged] — a moderator removes A\'s line: neither B nor C can recall it, and B\'s backfill no longer carries it', async () => {
    founder.clearCaptures();
    await ok(a.s, 'say the quartz kettle is cracked');
    await founder.listen(1_000).catch(() => '');
    const seen = founder.framesOf('speech.vocal').find((f) => String(f.body ?? '').includes('quartz kettle'));
    const gutter = seen?.meta?.frameId;
    expect(gutter, "the line has a gutter number on the moderator's screen").toBeTypeOf('number');
    await pause(1_500);
    // The moderator confirms the line is there; B and C never search for it before the removal, so their
    // records hold only the line itself (a recall's answer is a frame that would quote it).
    expect((await text(founder, 'recall quartz')).said).toMatch(/the quartz kettle is cracked/);
    const act = await text(founder, `mod delete ${gutter} --rule 2`);
    expect(act.ok, act.said).toBe(true);
    await pause(1_500);
    for (const who of [b, c]) {
      const r = await text(who.s, 'recall quartz');
      expect(r.said, r.said).toMatch(/Nothing in frames matches/);
    }
    b.s.close();
    await reenter(b);
    const back = b.s.connectionBackfill().map((f) => f.body).join(' ');
    expect(back).not.toContain('quartz kettle');
    note('step 5: removed — B and C recall nothing; B\'s backfill no longer carries it');
  }, 300_000);

  it('step 6 [instant · staged] — a restart: B\'s recall and A\'s standing read back the same; A speaks again inside the day and earns nothing more', async () => {
    const LINE = /Bring the lantern down to the bar/;
    expect((await text(b.s, 'recall lant')).said, 'B recalls the line before the restart').toMatch(LINE);
    const standingBefore = (await text(a.s, 'standing')).said;
    const rowsBefore = storedRows('renown_events', { subject: a.id, kind: 'reception' });
    const receptionsBefore = rowsBefore.length;
    const seenIds = new Set(rowsBefore.map((r) => JSON.stringify(r._id)));
    for (const p of [a, b, c]) p.s.close();
    founder.close();
    await restartWorld();
    for (const p of [a, b, c]) await reenter(p);
    expect((await text(b.s, 'recall lant')).said, 'B recalls the same line after the restart').toMatch(LINE);
    expect((await text(a.s, 'standing')).said, 'A\'s standing reads the same').toBe(standingBefore);
    // 6b — the day's window survived the restart, and the tap did too: a fresh
    // listener (the positive control — the audit's) counts, B and C do not.
    const d = await enter(uniqueHandle('aw-d'));
    await ok(a.s, 'say still the same day');
    const after = await until(
      () => storedRows('renown_events', { subject: a.id, kind: 'reception' }),
      (v) => v.length > receptionsBefore,
      15_000,
    );
    await pause(3_000);
    const added = storedRows('renown_events', { subject: a.id, kind: 'reception' }).filter((r) => !seenIds.has(JSON.stringify(r._id)))
      .map((r) => String(r.source))
      // The players under test. A room NPC last counted more than a game day ago counts again, correctly (drive run 3).
      .filter((src) => [b.id, c.id, d.id].includes(src));
    expect(after.length, 'the tap is armed after the restart').toBeGreaterThan(receptionsBefore);
    expect(added, 'only the fresh listener counted; B and C were heard earlier this day').toEqual([d.id]);
    d.s.close();
    note("step 6: after a restart B recalls A's line, A's standing unchanged; inside the day only a fresh listener counted");
    for (const p of [a, b, c]) p.s.close();
  }, 1_800_000);
});
