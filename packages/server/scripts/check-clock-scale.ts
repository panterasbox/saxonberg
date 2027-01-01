/**
 * check-clock-scale — ⭐ **is this on the world clock, or on real seconds?**
 *
 * The world runs at one scale (game seconds per real second), and that
 * scale is the realm's, not a test's or a caller's: it moved from 12× to
 * 4.25× in the one-clock build, and nothing but the clock may assume a
 * value for it. Everything runs on the world clock unless it reads the
 * scale to get OFF it — so the readers of the scale **are** the census of
 * what runs on real seconds (one-clock plan D6; pace-slate § 6 item 1,
 * narrowed by § 5a to this one question).
 *
 * Three rules:
 *
 *   1. **Production code** (the kernel's `src/`, `__tests__` excluded, and
 *      every capability pack's `src/`) reads `getScale()` only in the
 *      clock's own three files and `TimeReading` (which prints it).
 *      Ceiling **0** anywhere else. A duration that must run on real
 *      seconds converts through `WorldClockApi.toRealSeconds` /
 *      `toGameSeconds`; it never does the arithmetic itself.
 *   2. **The callers of `toRealSeconds` / `toGameSeconds`** in production
 *      code are a LIST, here, with each file's count. A new file, or a
 *      file whose count rises, is a new real-time duration — a reviewed
 *      change: add it to {@link CONVERSION_CALLERS} in the commit that
 *      makes it, and say why. The total is a ratchet (it may fall, and a
 *      fall asks for the list to be re-pinned).
 *   3. **Tests** (`__tests__` under the server and every pack, and the
 *      wire drives and harness) assume no scale:
 *        (a) ceiling **0** for a scale literal — `SCALE = 12` and its
 *            spellings (`CLOCK_SCALE = 12`, `scale = 12`), and the
 *            12-based conversion shapes the one-clock W1 sweep removed:
 *            `(x / 12) * 1000`, `(x * 1000) / 12`, `x / 12 * 1000`;
 *        (b) `setScale(` outside the clock's own tests
 *            (`mud/lib/time/__tests__/`) at a ceiling of today's FILE
 *            count — it may fall, never rise. The survivors pin
 *            `setScale(1)` so engaged-act arithmetic reads real
 *            milliseconds as game milliseconds (plan D1); a test that
 *            wants a game span moves the clock by
 *            `WorldClockApi.toRealSeconds(gameS) * 1000` instead.
 *
 * ⚠ What the detectors do NOT see: a raw real-millisecond literal handed
 * to a now-provider (`real += 600_000`) is indistinguishable from any
 * other number. The W1 sweep converted those by hand and proved it by
 * running the converted suites at 4.25×; this gate holds the shapes that
 * CAN be told apart. Comments are stripped before every rule.
 *
 * The full file-by-file census of what was tuned at 12× ships as prose in
 * docs/subsystems/time.md, not here.
 *
 * Self-enrolls: `lint:family` derives its roster from package.json.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { join, relative, resolve, sep } from "path";
import { pathToFileURL } from "url";
import { CONTENT, SERVER_SRC, packSources, packSrcFiles, ratchet, stripComments } from "./pack-roots";

const GATE = "check-clock-scale";
const REPO_ROOT = resolve(SERVER_SRC, "..", "..", "..");

/** The files that may read the scale (repo-relative, `/`-separated). */
export const SCALE_READERS: ReadonlySet<string> = new Set([
  "packages/server/src/mud/api/worldclock.ts",
  "packages/server/src/mud/platform/idea/api/WorldClockLogic.ts",
  "packages/server/src/mud/platform/idea/registry/WorldClockRegistry.ts",
  "packages/server/src/mud/platform/idea/reading/TimeReading.ts",
]);

/**
 * ⭐ Every production caller of the conversion, with its count of call
 * sites. Each is a duration that runs on REAL seconds, with its reason.
 * The clock's own Api and logic (which define the conversion) are not
 * callers.
 */
export const CONVERSION_CALLERS: Readonly<Record<string, number>> = {
  // An engagement's progress is wall time since it started (elapsedFraction);
  // and a reboot is wall time, so the last-minute warning asks whether an
  // act's game duration outruns the real seconds left.
  "packages/server/src/mud/platform/idea/registry/SchedulerRegistry.ts": 2,
  // A haul's effort and a swim's crossing are real seconds, engaged as game ms.
  "packages/server/src/mud/platform/idea/cmd/inventory/cordage/PullController.ts": 1,
  "packages/server/src/mud/platform/idea/cmd/movement/LocomotionControllerBase.ts": 1,
  // A held breath is done at the keyboard: respiration's intervals and the
  // breath's beat. (Its rescue window is game seconds since one-clock W3.)
  "packages/server/src/mud/lib/respiration/Respiration.ts": 1,
  "packages/server/src/mud/lib/respiration/RespirationDrain.ts": 1,
  // A sustained working's standby bill (real watts) and the body alarm's
  // real-ms courtesy schedule.
  "packages/server/src/mud/lib/vitals/Vitals.ts": 2,
  // The always-on standby draw: real watts over real seconds.
  "packages/server/src/mud/lib/magic/Charged.ts": 1,
  "packages/content/arcana/source/lib/ManaPowered.ts": 1,
  // A line's tug signals, and the tender counting a diver's silence on it.
  "packages/server/src/mud/lib/spatial/Line.ts": 1,
  "packages/content/trade-diving/source/behavior/tends.ts": 1,
  // A crossing poled or stroked in game seconds, handed back as the real wait.
  "packages/content/transport/source/idea/FerryExit.ts": 1,
  "packages/content/water/source/idea/ReachWarren.ts": 1,
  // `journey` prints the road left "by the clock on the wall".
  "packages/content/transport/source/idea/cmd/movement/JourneyStatusController.ts": 1,
  // The phone's clock app (bare `calendar`, one-clock W6) speaks real time:
  // the sun's next change and the house's next opening change, and how
  // long until a game entry.
  "packages/server/src/mud/platform/idea/cmd/social/gathering/calendar/CalendarController.ts": 2,
  "packages/server/src/mud/lib/calendar/CalendarEntry.ts": 1,
  // Counting in your head (`timer 10m` with nothing to time it by) is out by
  // some of the player's own minutes: a real span, engaged as game ms
  // (wearables W9; owner, 2026-12-27).
  "packages/server/src/mud/lib/character/Character.ts": 1,
  // The wire harness's test-clock route answers the scale (one-clock W1).
  "packages/server/src/backend/TestHooks.ts": 1,
  // A rate quoted per game-year says what that is in real time — the
  // counter's rate, a loan paper's face, the Governor's dashboard all word
  // it through `Terms.describeRatePerGameYear` (one-clock W3).
  "packages/server/src/mud/lib/banking/Terms.ts": 1,
};

/** The total of {@link CONVERSION_CALLERS} — the ratchet's ceiling. */
export const CONVERSION_CEILING = Object.values(CONVERSION_CALLERS).reduce((a, b) => a + b, 0);

/**
 * Test files outside the clock's own tests that call `setScale(` — every
 * one `setScale(1)` (D1). May fall, never rise.
 */
export const SET_SCALE_FILE_CEILING = 32;

/** The clock's own tests: they set scales on purpose. */
const CLOCK_TESTS = "packages/server/src/mud/lib/time/__tests__/";

const rel = (p: string): string => relative(REPO_ROOT, p).split(sep).join("/");

function walk(dir: string, keep: (file: string, inTests: boolean) => boolean, out: string[], inTests = false): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules") continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, keep, out, inTests || entry === "__tests__");
    else if (/\.ts$/.test(entry) && !entry.endsWith(".d.ts") && keep(full, inTests)) out.push(full);
  }
}

/** Production code: the server's `src/` and every pack's `src/`, tests excluded. */
export function productionFiles(): string[] {
  const out: string[] = [];
  walk(SERVER_SRC, (f, inTests) => !inTests && !/\.test\.ts$/.test(f), out);
  for (const pack of packSources(CONTENT)) out.push(...packSrcFiles(pack.srcDir).filter((f) => !/\.test\.ts$/.test(f)));
  return out.sort();
}

/** Test code: `__tests__` under the server and every pack, and the wire drives and harness. */
export function testFiles(): string[] {
  const out: string[] = [];
  walk(SERVER_SRC, (f, inTests) => inTests || /\.test\.ts$/.test(f), out);
  if (existsSync(CONTENT)) {
    for (const pack of readdirSync(CONTENT)) {
      walk(join(CONTENT, pack, "src"), (f, inTests) => inTests || /\.test\.ts$/.test(f), out);
      walk(join(CONTENT, pack, "wire"), () => true, out);
    }
  }
  const wire = join(REPO_ROOT, "packages", "wire");
  walk(join(wire, "tests"), () => true, out);
  walk(join(wire, "src"), () => true, out);
  return out.sort();
}

const GET_SCALE = /\.getScale\s*\(/g;
const CONVERSION = /\.(?:toRealSeconds|toGameSeconds)\s*\(/g;
/** A scale constant spelled as twelve. */
const SCALE_LITERAL = /\b\w*scale\w*\s*=\s*12(?![\d.])/gi;
/** The 12-based conversion shapes the W1 sweep removed. */
const TWELVE_SHAPES = [
  /\/\s*12\s*\)\s*\*\s*1000\b/g, // (x / 12) * 1000
  /\*\s*1000\s*\)\s*\/\s*12(?![\d.])/g, // (x * 1000) / 12
  /\/\s*12\s*\*\s*1000\b/g, // x / 12 * 1000
];
const SET_SCALE = /\bsetScale\s*\(/;

/** The 1-based line of `index` in `src`, and that line's text. */
function lineOf(src: string, index: number): string {
  const n = src.slice(0, index).split("\n").length;
  const from = src.lastIndexOf("\n", index - 1) + 1;
  const to = src.indexOf("\n", index);
  return `:${n}  ${src.slice(from, to < 0 ? undefined : to).trim()}`;
}

export interface ClockScaleCensus {
  /** Rule 1: production `getScale()` readers outside the four files. */
  readers: string[];
  /** Rule 2: production conversion call sites, by file. */
  conversions: Map<string, number>;
  /** Rule 3a: scale literals and 12-based shapes in tests. */
  literals: string[];
  /** Rule 3b: test files outside the clock's own that call `setScale(`. */
  setScaleFiles: string[];
}

export function census(): ClockScaleCensus {
  const readers: string[] = [];
  const conversions = new Map<string, number>();
  for (const f of productionFiles()) {
    const r = rel(f);
    const code = stripComments(readFileSync(f, "utf8"));
    if (!SCALE_READERS.has(r)) {
      for (const m of code.matchAll(GET_SCALE)) readers.push(r + lineOf(code, m.index));
    }
    if (r === "packages/server/src/mud/api/worldclock.ts" || r === "packages/server/src/mud/platform/idea/api/WorldClockLogic.ts") {
      continue;
    }
    const n = [...code.matchAll(CONVERSION)].length;
    if (n > 0) conversions.set(r, n);
  }
  const literals: string[] = [];
  const setScaleFiles: string[] = [];
  for (const f of testFiles()) {
    const r = rel(f);
    const code = stripComments(readFileSync(f, "utf8"));
    for (const re of [SCALE_LITERAL, ...TWELVE_SHAPES]) {
      for (const m of code.matchAll(re)) literals.push(r + lineOf(code, m.index));
    }
    if (!r.startsWith(CLOCK_TESTS) && SET_SCALE.test(code)) setScaleFiles.push(r);
  }
  return { readers, conversions, literals, setScaleFiles };
}

function main(): void {
  const { readers, conversions, literals, setScaleFiles } = census();
  let ok = true;

  // Rule 1.
  if (readers.length > 0) {
    ok = false;
    console.error(`${GATE}: ✗ ${readers.length} production read(s) of the scale outside the clock (ceiling 0):`);
    for (const r of readers) console.error(`  ✗ ${r}`);
    console.error(
      "\n  A real-time duration converts through WorldClockApi.toRealSeconds /\n" +
        "  toGameSeconds (and is listed in rule 2); only the clock and\n" +
        "  `analyze time` read the scale itself.\n",
    );
  } else {
    console.log(`${GATE}: production scale readers outside the clock 0 / ceiling 0 ✔`);
  }

  // Rule 2.
  const unlisted: string[] = [];
  for (const [file, n] of conversions) {
    const allowed = CONVERSION_CALLERS[file];
    if (allowed === undefined) unlisted.push(`${file} — ${n} call(s), not on the list`);
    else if (n > allowed) unlisted.push(`${file} — ${n} call(s), listed at ${allowed}`);
  }
  if (unlisted.length > 0) {
    ok = false;
    console.error(`${GATE}: ✗ a new real-time duration (a conversion caller off the list):`);
    for (const u of unlisted) console.error(`  ✗ ${u}`);
    console.error(
      "\n  A duration on real seconds is a reviewed change: add the file to\n" +
        "  CONVERSION_CALLERS with its count and its reason, in the same commit.\n",
    );
  }
  const total = [...conversions.values()].reduce((a, b) => a + b, 0);
  const stale = Object.keys(CONVERSION_CALLERS).filter((f) => !conversions.has(f));
  for (const f of stale) console.error(`${GATE}: ${f} no longer converts — drop it from CONVERSION_CALLERS.`);
  ok =
    ratchet(
      GATE,
      "production conversion call sites",
      total,
      CONVERSION_CEILING,
      [...conversions].map(([f, n]) => `${f} (${n})`),
      "Each caller is a duration on real seconds; list it with its reason.",
    ) && stale.length === 0 && ok;

  // Rule 3a.
  if (literals.length > 0) {
    ok = false;
    console.error(`${GATE}: ✗ ${literals.length} test(s) assume the scale (ceiling 0):`);
    for (const l of literals) console.error(`  ✗ ${l}`);
    console.error(
      "\n  Move the clock by a game span: `WorldClockApi.toRealSeconds(gameS) * 1000`\n" +
        "  (a unit test) or `realMsFor(gameS)` / `advanceWorldClock` (a wire drive).\n",
    );
  } else {
    console.log(`${GATE}: tests assuming the scale 0 / ceiling 0 ✔`);
  }

  // Rule 3b.
  ok =
    ratchet(
      GATE,
      "test files calling setScale( outside the clock's own tests",
      setScaleFiles.length,
      SET_SCALE_FILE_CEILING,
      setScaleFiles,
      "Move the clock by `WorldClockApi.toRealSeconds(gameS) * 1000` instead of setting a scale.",
    ) && ok;

  process.exit(ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
