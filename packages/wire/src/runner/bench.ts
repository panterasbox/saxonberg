/**
 * ⭐ The bench's entry (data-capacity D1): `tools/bench` runs this with the
 * server package's `tsx`. It boots an owned world (`WIRE_BOOT=1`), attaches to
 * a kept one (`WIRE_REUSE=1`), or attaches to `WIRE_SERVER_URL` (the live box),
 * runs the venue crowd, prints the report and records it under `BENCH_DIR`.
 *
 *   --venues a,b,c   (default: every venue in fixtures/venues.json)
 *   --players N      (default 30)
 *   --minutes M      (default 60)
 *   --budget         the weekly shape (10 players, 10 minutes unless given) compared
 *                    with the report `ops/bench/budget` names (`BENCH_BUDGET`); a rise
 *                    over `SOAK_BENCH_LIMIT_PCT` (20) in either ratio exits 3 and, with
 *                    `BENCH_ISSUE_FILE` set, writes the issue's title and body there
 *                    for `tools/bench` to file through the soak lane's `file_issue`
 *
 * Staging (owner, 2026-12-10: *stage them on live*): in a world this runner
 * booted or kept, the founder stocks and funds (`BENCH_STAGER=founder`, the
 * default there); anywhere else the operator does, typing the lines this prints
 * (`BENCH_STAGER=operator`). Exit 0 on a report, 1 on a refused venue or a
 * failed read, 2 on bad arguments. ⭐ A refused venue does not lose the run: the
 * others finish and are reported, the refusal is printed, and the exit is still
 * 1 — with no budget verdict, since a run short a venue is not the same shape.
 *
 * ⚠ Imports the harness modules directly, never `harness/index.ts`: that one
 * pulls in vitest's `expect`.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { createInterface } from 'readline/promises';
import {
  BenchVenueError,
  benchReportFile,
  benchVenues,
  budgetVerdict,
  formatBenchReport,
  formatBudget,
  readBenchReport,
  founderStager,
  runVenueCrowd,
  type BenchRecord,
  type BenchStager,
  type TierTable,
  type VenueFile,
} from '../harness/crowd';
import { storageSnapshot } from '../harness/world';
import { bootOwnedWorld, keptWorld, stopOwnedWorld } from './boot';

const HERE = dirname(fileURLToPath(import.meta.url));
const WIRE = join(HERE, '..', '..');
const REPO = join(WIRE, '..', '..');

/** The parsed command line. */
export interface BenchArgs {
  venues: string[];
  players: number;
  minutes: number;
  budget: boolean;
}

/** @throws on an unknown flag or a value that is not a positive number. */
export function parseBenchArgs(argv: readonly string[]): BenchArgs {
  const out: BenchArgs = { venues: [], players: 0, minutes: 0, budget: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    const value = (): string => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`bench: ${a} needs a value`);
      return v;
    };
    const positive = (v: string): number => {
      const n = Number(v);
      if (!(n > 0)) throw new Error(`bench: ${a} needs a positive number, not ${v}`);
      return n;
    };
    if (a === '--venues') out.venues = value().split(',').filter(Boolean);
    else if (a === '--players') out.players = Math.round(positive(value()));
    else if (a === '--minutes') out.minutes = positive(value());
    else if (a === '--budget') out.budget = true;
    else throw new Error(`bench: unknown argument ${a} (--venues a,b,c · --players N · --minutes M · --budget)`);
  }
  // The live bench's shape, or the weekly check's (D4, the requirements' defaults).
  out.players ||= out.budget ? 10 : 30;
  out.minutes ||= out.budget ? 10 : 60;
  return out;
}

/** The operator's stager: print what to type in the game, wait for Enter. */
function operatorStager(): BenchStager {
  const ask = async (lines: string[]): Promise<void> => {
    console.log(lines.join('\n'));
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    await rl.question('Press Enter when it is done. ');
    rl.close();
  };
  return {
    async hours(venue, [from, to]) {
      await ask([`\nThe way to ${venue.name} asks somebody who is on shift from ${from}:00 to ${to}:00, game time. Go on once it is between them.`]);
    },
    async coin() {
      throw new Error('a newcomer\'s coin can only be handed out in a test world');
    },
    async stock(venue) {
      const clones = (venue.stock ?? []).map(([path, n]) => `clone ${path} --here${n > 1 ? ` --count ${n}` : ''}`);
      await ask([
        `\nStock ${venue.name}: as the Prime Minister, standing in ${venue.place}, type this one line:`,
        `  ${clones.join('; ')}`,
      ]);
    },
    async fund(handles, zorkmids) {
      const lines = handles.map((h) => `reserve override ${zorkmids} to ${h} "data-capacity bench"`);
      await ask([`\nFund ${handles.length} bench players: as the Prime Minister, type this one line:`, `  ${lines.join('; ')}`]);
    },
  };
}

/** A free report name for today under `dir`: `<date>.md`, then `<date>-2.md`, … */
function reportPath(dir: string, at: string): string {
  const day = at.slice(0, 10);
  for (let n = 1; ; n++) {
    const p = join(dir, n === 1 ? `${day}.md` : `${day}-${n}.md`);
    if (!existsSync(p)) return p;
  }
}

async function main(): Promise<number> {
  let args: BenchArgs;
  try {
    args = parseBenchArgs(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    return 2;
  }
  const venueFile = JSON.parse(readFileSync(join(WIRE, 'fixtures', 'venues.json'), 'utf8')) as VenueFile;
  const tiers = JSON.parse(readFileSync(join(WIRE, 'fixtures', 'tiers.json'), 'utf8')) as TierTable;
  const venues = benchVenues(venueFile, args.venues);
  const budgetFile = process.env.BENCH_BUDGET ?? join(REPO, 'ops', 'bench', 'budget');
  let budget: { record: BenchRecord; name: string } | null = null;
  if (args.budget && existsSync(budgetFile)) {
    const name = readFileSync(budgetFile, 'utf8').trim();
    // The pointer names a report beside it, or an absolute path.
    const report = resolve(dirname(budgetFile), name);
    try {
      budget = { record: readBenchReport(readFileSync(report, 'utf8')), name };
    } catch (e) {
      console.error(`bench: the budget names ${report}, which cannot be read: ${(e as Error).message}`);
      return 2;
    }
  }

  let booted = false;
  if (process.env.WIRE_BOOT === '1') {
    process.env.WIRE_SERVER_URL = await bootOwnedWorld();
    booted = true;
  } else if (process.env.WIRE_REUSE === '1') {
    const kept = keptWorld();
    if (!kept) throw new Error('bench: WIRE_REUSE=1 but no kept world is recorded');
    process.env.WIRE_SERVER_URL = kept.url;
  }
  const ownWorld = booted || process.env.WIRE_REUSE === '1';
  const stagerName = process.env.BENCH_STAGER ?? (ownWorld ? 'founder' : 'operator');
  const stager = stagerName === 'founder' ? founderStager() : operatorStager();
  try {
    const record = await runVenueCrowd({
      players: args.players,
      minutes: args.minutes,
      venues,
      pace: venueFile.pace,
      fundZorkmids: venueFile.fundZorkmids,
      stager,
      storage: async () => storageSnapshot(),
      ...(process.env.BENCH_PLANT ? { plant: process.env.BENCH_PLANT } : {}),
      label: {
        where: process.env.BENCH_WHERE ?? 'this worktree',
        tier: process.env.BENCH_TIER ?? 'M0',
        region: process.env.BENCH_REGION ?? '?',
        staged: `staged by the ${stagerName === 'founder' ? 'founder' : 'operator'}`,
      },
    });
    const dir = process.env.BENCH_DIR ?? join(REPO, 'ops', 'bench');
    mkdirSync(dir, { recursive: true });
    const path = reportPath(dir, record.at);
    const shown = path.startsWith(REPO) ? path.slice(REPO.length + 1) : path;
    const text = formatBenchReport(record, tiers, shown, 'budget unchanged');
    writeFileSync(path, benchReportFile(record, text));
    console.log(text);
    if (record.refused) {
      console.error(`bench: ${Object.keys(record.refused).join(', ')} refused; the report covers the other venues only`);
      return 1;
    }
    if (!args.budget) return 0;
    if (!budget) {
      console.log(`budget  none recorded (${budgetFile} names no report) — nothing to compare`);
      return 0;
    }
    const limit = Number(process.env.SOAK_BENCH_LIMIT_PCT ?? 20);
    const verdict = budgetVerdict(record, budget.record, tiers, limit);
    console.log(formatBudget(verdict));
    if (!verdict.over) return 0;
    const since = budget.record.at.slice(0, 10);
    const [what, pct] =
      verdict.opsPct > limit || verdict.kbPct === null
        ? ['ops/player-second', verdict.opsPct]
        : ['KB/player-hour', verdict.kbPct];
    const title = `bench budget: ${what} +${Math.round(pct)} % since ${since}`;
    if (process.env.BENCH_ISSUE_FILE) {
      const body = [
        `The weekly bench (\`tools/bench --budget\`) rose past the ${limit} % limit against the budget \`${budget.name}\`.`,
        '',
        '```',
        formatBudget(verdict),
        '```',
        '',
        `This run's report: \`${shown}\`.`,
        '',
        '```',
        text,
        '```',
      ].join('\n');
      writeFileSync(process.env.BENCH_ISSUE_FILE, `${title}\n${body}\n`);
    }
    return 3;
  } catch (e) {
    if (e instanceof BenchVenueError) {
      console.error(e.message);
      return 1;
    }
    throw e;
  } finally {
    if (booted) await stopOwnedWorld();
  }
}

main().then(
  (code) => process.exit(code),
  (e: unknown) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  },
);
