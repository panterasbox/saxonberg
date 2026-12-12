/**
 * ⭐ Audience-shaped writes — the blocking drive (audience-writes-requirements,
 * § Blocking drive; plan D11). Seven steps on this worktree's own world:
 *
 * 1. the before number: the lounge bench on master's code, a committed baseline;
 * 2. a speaker's reception counts each listener once per game day;
 * 3. renown within a shared party and a shared managed group;
 * 4. recall by part of a word and by every word, owner-only;
 * 5. a moderator's removal reaches every listener's recall;
 * 6. a restart reads recall and standing back, and the day's window holds;
 * 7. the after number: the same bench on this build's code, compared.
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
  declareFile,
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
  packs: ['platform', 'saxonberg-lounge', 'tpa', 'test-fixtures'],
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
});
