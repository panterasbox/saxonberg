/**
 * ⭐ Data and capacity — the blocking drive (data-capacity-requirements,
 * § Blocking drive; plan D8). Seven steps on this worktree's own world, every
 * one staged, never more than ten players:
 *
 * 1. the bench runs on go-live content and its report is recorded and read back;
 * 2. the walls are the report's own arithmetic, and a planted cap moves them;
 * 3. the budget catches a planted regression and drafts its soak issue;
 * 4. the budget passes when nothing changed;
 * 5. `archive copy` lands a copy on demand, and refuses with no key;
 * 6. the drill on that copy (owner, 2026-12-10: "drill, not move"); `look`;
 * 7. a restart reads back a bar regular and a Market Street depositor's balance.
 *
 * Steps 3 and 4 run the box tool itself (`tools/bench --budget`) against this
 * world, with a stub GitLab CLI: the issue is drafted, nothing is filed.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Session,
  declareFile,
  plain,
  restartWorld,
  stopWorld,
  resetArchiveFixture,
  runArchiveTool,
  archiveCopies,
  refuseTonight,
  storageSnapshot,
  SERVER_URL,
  runVenueCrowd,
  founderStager,
  benchVenues,
  benchWalls,
  formatBenchReport,
  benchReportFile,
  readBenchReport,
  type BenchRecord,
  type TierTable,
  type VenueFile,
} from '../src/harness';

export const DIRTY_REASON =
  'mints bench characters, moves the clock to Dave\'s hours, stocks the bar\'s rail and drinks it, ' +
  'opens accounts at Goodkin\'s; writes archive_events rows (a re-key, copies, a drill) a reset never takes';

declareFile({
  file: 'data-capacity.dirty.wire.test.ts',
  packs: ['platform', 'panterasbox-lounge', 'eternal-city', 'tpa', 'test-fixtures', 'trade-distilling', 'trade-bottling', 'trade-farming', 'trade-ceramics', ],
  dirtyReason: DIRTY_REASON,
});

const WIRE = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(WIRE, '..', '..');
const SCRATCH = join(WIRE, '.wire', 'data-capacity');
const BOTH = ['pm.share', 'archivist.share'];

const venueFile = JSON.parse(readFileSync(join(WIRE, 'fixtures', 'venues.json'), 'utf8')) as VenueFile;
const tiers = JSON.parse(readFileSync(join(WIRE, 'fixtures', 'tiers.json'), 'utf8')) as TierTable;

const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
  console.log(`  ✓ ${line}`);
};

let step1: BenchRecord;

/** Run the box tool, as an operator would, against this world. */
function bench(args: string[], env: Record<string, string> = {}): { status: number; out: string } {
  const run = spawnSync(join(REPO, 'tools', 'bench'), args, {
    cwd: REPO,
    encoding: 'utf-8',
    timeout: 2_700_000,
    env: {
      ...process.env,
      WIRE_SERVER_URL: SERVER_URL(),
      BENCH_STAGER: 'founder',
      BENCH_DIR: join(SCRATCH, 'reports'),
      BENCH_BUDGET: join(SCRATCH, 'budget', 'budget'),
      SOAK_GLAB: join(SCRATCH, 'glab-stub'),
      SOAK_WORKTREE: REPO,
      WIRE_BOOT: '',
      WIRE_REUSE: '',
      ...env,
    },
  });
  const out = `${run.stdout ?? ''}${run.stderr ?? ''}`.trim();
  console.log(`bench ${args.join(' ')} → ${run.status}\n${out}`);
  return { status: run.status ?? -1, out };
}

async function say(s: Session, line: string): Promise<string> {
  const r = await s.cmd(line);
  return plain(await r.said()).replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
}

suite('data and capacity — the blocking drive', () => {
  beforeAll(async () => {
    rmSync(SCRATCH, { recursive: true, force: true });
    mkdirSync(join(SCRATCH, 'budget'), { recursive: true });
    // The stub GitLab CLI: records each call; `issue create` answers a URL.
    writeFileSync(
      join(SCRATCH, 'glab-stub'),
      `#!/bin/sh\necho "$@" >> "${join(SCRATCH, 'glab-calls.txt')}"\ncase "$1 $2" in "issue create") echo "https://gitlab.example/issues/999" ;; esac\nexit 0\n`,
    );
    chmodSync(join(SCRATCH, 'glab-stub'), 0o755);
    // A fresh archive fixture: no key from a previous run.
    await stopWorld();
    resetArchiveFixture();
    await restartWorld();
  }, 2_400_000);

  afterAll(() => {
    console.log(`\n── data-capacity drive record ──\n${record.join('\n')}\n`);
  });

  it('step 1 [short · staged] — a 10-player, 10-minute bench through the lounge, bar and market: every number present, the venues did business, the report recorded and read back', async () => {
    step1 = await runVenueCrowd({
      players: 10,
      minutes: 10,
      venues: benchVenues(venueFile),
      pace: venueFile.pace,
      fundZorkmids: venueFile.fundZorkmids,
      stager: founderStager(),
      storage: async () => storageSnapshot(),
      label: { staged: 'staged by the founder' },
    });
    for (const [k, v] of Object.entries({ commands: step1.commands, roundTrips: step1.roundTrips, seconds: step1.seconds })) {
      expect(v, k).toBeGreaterThan(0);
    }
    expect(step1.storage?.total, 'growth').toBeGreaterThan(0);
    expect(step1.storage?.usedBefore, 'storage used').toBeGreaterThan(0);
    for (const v of ['lounge', 'bar', 'market']) expect(step1.acts[v]?.say?.ok ?? 0, `${v} talked`).toBeGreaterThan(0);
    expect(step1.acts.bar?.order?.ok ?? 0, 'the bar served an order').toBeGreaterThan(0);
    expect(step1.refused, 'no venue was refused').toBeUndefined();
    // Market Street sells to the trade only: a person's business there is the bank.
    expect(step1.acts.market?.bank?.ok ?? 0, 'the bank did business').toBeGreaterThan(0);
    const text = formatBenchReport(step1, tiers, 'ops/bench/drive.md', 'budget unchanged');
    const file = join(SCRATCH, 'step1.md');
    writeFileSync(file, benchReportFile(step1, text));
    expect(readBenchReport(readFileSync(file, 'utf8'))).toEqual(step1);
    for (const line of ['commands', 'db operations', 'growth', 'response p50/p95', 'pool waits', 'connection pool', 'M0 ops cap', 'response ', 'storage (512 MB)', 'next lever:']) {
      expect(text, line).toContain(line);
    }
    note(`1 green: ${step1.commands} commands, ${step1.roundTrips} round trips, ${Math.round((step1.storage?.total ?? 0) / 1024)} KB grown; ` +
      `orders ${step1.acts.bar?.order?.ok}, bank visits ${step1.acts.market?.bank?.ok}\n${text}`);
  }, 1_800_000);

  it('step 2 [instant · staged] — the walls are the report\'s own arithmetic; a planted ops cap of 10 drops the ops wall in proportion', () => {
    const w = benchWalls(step1, tiers);
    const r = step1.roundTrips / (step1.players * step1.seconds);
    expect(w.r).toBeCloseTo(r, 9);
    expect(w.opsCap.M0).toBeCloseTo(100 / r, 6);
    expect(w.opsCap.Flex).toBeCloseTo(500 / r, 6);
    const t = (step1.ops.ms - step1.pool.waitMs) / step1.ops.n;
    expect(w.pool).toBeCloseTo(step1.pool.max / (r * (t / 1000) * w.burst), 6);
    const planted: TierTable = { tiers: { ...tiers.tiers, M0: { opsPerS: 10, storageMB: 512 } } };
    const p = benchWalls(step1, planted);
    expect(p.opsCap.M0).toBeCloseTo(w.opsCap.M0! / 10, 6);
    note(`2 green: r ${r.toFixed(3)}; M0 wall ${Math.round(w.opsCap.M0!)} → ${Math.round(p.opsCap.M0!)} at a cap of 10; pool ${Math.round(w.pool)}`);
  });

  it('step 3 [short · staged] — with a recorded budget, a planted read after every act makes `--budget` exit 3, name the top movers and draft the issue', () => {
    // The weekly shape (10 × 10): three-minute runs swing by half in KB a
    // player-hour (the first drive runs), so steps 3–4 run what the lane runs.
    const base = bench(['--players', '10', '--minutes', '10']);
    expect(base.status, base.out).toBe(0);
    const made = /recorded: (\S+)/.exec(base.out)?.[1];
    expect(made, base.out).toBeDefined();
    writeFileSync(join(SCRATCH, 'budget', 'budget'), `${join(SCRATCH, 'reports', made!.split('/').pop()!)}\n`);
    // The plant is a database read after every act (`inventory` is answered
    // from memory and moved ops by 2 %). Three of them: one alone moved ops by
    // 17 % where two honest runs on a busy box differed by 19 % (2027-01-01).
    const planted = bench(['--budget', '--players', '10', '--minutes', '10'], { BENCH_PLANT: 'archive log;archive log;archive log' });
    expect(planted.status, planted.out).toBe(3);
    // Either ratio may be the one over (a read also writes its recall frame);
    // what proves the check is the exit, the planted read named first, the issue.
    expect(planted.out).toMatch(/budget {2}ops a player-second [\d.]+ → [\d.]+ \(\+\d+ %\)/);
    expect(planted.out).toMatch(/✗ over the 20 % limit/);
    expect(planted.out).toMatch(/top movers: find archive_events \+[\d,]+/);
    expect(planted.out).toMatch(/→ soak issue filed: "bench budget: (ops\/player-second|KB\/player-hour) \+\d+ % since \d{4}-\d\d-\d\d"/);
    const calls = readFileSync(join(SCRATCH, 'glab-calls.txt'), 'utf8');
    expect(calls).toMatch(/issue create -y -l soak -t bench budget: /);
    note(`3 green: a planted read after every act → exit 3; ${/top movers: .*/.exec(planted.out)?.[0]}; issue drafted to the stub`);
  }, 3_600_000);

  it('step 4 [short · staged] — a re-run on the same code is within 20 % of the budget', () => {
    const same = bench(['--budget', '--players', '10', '--minutes', '10']);
    expect(same.status, same.out).toBe(0);
    expect(same.out).toMatch(/budget {2}ops a player-second [\d.]+ → [\d.]+ \([+-]\d+ %\) ✓/);
    expect(same.out).toMatch(/KB a player-hour {4}\d+ → \d+ \([+-]\d+ %\) ✓/);
    note(`4 green: ${/budget {2}ops.*/.exec(same.out)?.[0]}`);
  }, 1_800_000);

  it('step 5 [short · staged] — the world stopped, `archive copy` lands a copy on the box and off it and logs it; with no key configured it refuses', async () => {
    const made = runArchiveTool(['keygen']);
    expect(made.status, made.out).toBe(0);
    await restartWorld();
    await stopWorld();
    const before = archiveCopies();
    const saved = process.env.ARCHIVE_RECIPIENT;
    process.env.ARCHIVE_RECIPIENT = '';
    const none = runArchiveTool(['copy']);
    if (saved === undefined) delete process.env.ARCHIVE_RECIPIENT;
    else process.env.ARCHIVE_RECIPIENT = saved;
    expect(none.status).toBe(1);
    expect(none.out).toMatch(/ARCHIVE_RECIPIENT.*must be set/);
    expect(archiveCopies().box).toEqual(before.box);
    const copy = runArchiveTool(['copy']);
    expect(copy.status, copy.out).toBe(0);
    expect(copy.out).toMatch(/^copy \S+ \d\d:\d\d · \d+ collections · [\d.]+ (B|KB|MB|GB) · on the box and off it · logged$/m);
    const after = archiveCopies();
    expect(after.box.length).toBe(before.box.length + 1);
    expect(after.offBox).toEqual(after.box);
    // B2: off-box storage refusing tonight's name makes the copy a logged failure.
    refuseTonight();
    const refused = runArchiveTool(['copy']);
    expect(refused.status).toBe(1);
    expect(refused.out).toMatch(/FAILED/);
    note(`5 green: copy landed (${after.box.at(-1)}), refused with no key, and a refused off-box landing is a logged failure`);
  }, 900_000);

  it('step 6 [short · staged] — the drill on that copy with both shares: digests match and it is logged; the world starts and the lounge answers `look`', async () => {
    const one = runArchiveTool(['drill', '--shares', 'pm.share']);
    expect(one.status).toBe(1);
    const drill = runArchiveTool(['drill', '--shares', ...BOTH]);
    expect(drill.status, drill.out).toBe(0);
    expect(drill.out).toMatch(/digest matches/);
    expect(drill.out).toMatch(/Drill passed\. Logged\./);
    await restartWorld();
    const s = await Session.open('founder');
    try {
      expect(await say(s, 'archive log')).toMatch(/drill passed/);
      expect(await say(s, 'archive log')).toMatch(/copy \d+ collections/);
    } finally {
      s.close();
    }
    const fresh = await Session.open(`dc-look-${Date.now().toString(36)}`);
    try {
      expect(await say(fresh, 'look')).toContain("The Pantera's Box Lounge");
    } finally {
      fresh.close();
    }
    note('6 green: one share refused; both shares — digest matches, drill passed, logged; the lounge answers look');
  }, 2_400_000);

  it('step 7 [instant · staged] — a restart reads back a bar regular where they drank in step 1, and a Market Street depositor whose balance is still theirs', async () => {
    const regular = step1.handles.bar?.[0];
    const depositor = step1.handles.market?.[0];
    expect(regular && depositor).toBeTruthy();
    // The bench stops them anywhere on their round, so they are stood in the bank.
    const bank = { startLocation: venueFile.venues.market!.place };
    const balance = async (s: Session): Promise<string> => {
      const said = await say(s, 'bank balance');
      const held = /balance is ([\d.]+) zorkmids?/.exec(said)?.[1];
      expect(held, said).toBeDefined();
      return held!;
    };
    const before = await Session.open(depositor!, bank);
    let held: string;
    try {
      held = await balance(before);
    } finally {
      before.close();
    }
    await restartWorld();
    const r = await Session.open(regular!);
    try {
      // ⚠ Dave's Bar keeps no tab: a drink is set down in front of you, unpaid
      // (step 1's bar bots were never funded). The bar regular reads back as
      // themselves, where they stood.
      expect(await say(r, 'look')).toContain("Dave's Bar");
    } finally {
      r.close();
    }
    const m = await Session.open(depositor!, bank);
    try {
      expect(await balance(m)).toBe(held);
    } finally {
      m.close();
    }
    note(`7 green: ${regular} back in Dave's Bar; ${depositor}'s ⊙${held} at Goodkin's read the same after the restart`);
  }, 2_400_000);
});

