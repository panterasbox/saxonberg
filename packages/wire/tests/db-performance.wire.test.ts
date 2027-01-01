/**
 * ⭐⭐ The db-performance drive (2026-11; MR !636 — its
 * record and what it left are in db-performance-slate § What db-performance
 * left, and the subsystem docs it names). The world
 * talks to a hosted database ~100 ms away; this build makes it ask less, ask
 * in batches, save everything when it stops, and key participation on the
 * person. The drive proves it against the running world.
 *
 *   - **Steps 2, 4, 5 and 7 run on every MR.** Counts and decisions — no
 *     timing — read off `/stats.db` (the database's own numbers) and the
 *     verbs a player types.
 *   - **Steps 3 and 6 are TIMED** and run only with `WIRE_QUIET=1` (and
 *     `WIRE_BOOT=1`) on a quiet box (docs/testing.md § The quiet box);
 *     otherwise they report themselves skipped, by name. Step 1 — the
 *     baseline — is this file run with `DBP_RECORD=1` on W0's code.
 *
 *   DBP_RECORD=1 → write `db-performance.baseline.json`. A checkpoint that
 *                  the build exists to fix (participation keyed on the
 *                  lineage, a connected body not saved at shutdown) is
 *                  RECORDED as it falls rather than asserted.
 *   DBP_TRACE=1  → the world runs with `SAXONBERG_QUERY_TRACE=1` (set it
 *                  for the runner too) and the caller table is read back
 *                  from `/stats.db.callers` per phase. Untimed.
 *   otherwise    → compare with the baseline: timed p95s within 10%; the
 *                  hot paths this build took at most half their round
 *                  trips per command.
 *
 * ⭐ Stands in the scaffold (test-world-lifecycle D8). It used to stand in
 * the lounge bar, the Goodkin banking hall and the Terminus bakery; it now
 * stands in the testbed hall, bank and shop, with fresh characters on the
 * testbed committee, the testbed bank's Business as the house that appoints
 * and pays, and a handed rope (a platform row) as the consigned good.
 * ⚠ The baseline's COUNTS and TIMES were recorded on Terminus's cast and the
 * Goodkin branch: they are not comparable with a reading here, and want
 * re-recording (`DBP_RECORD=1`, the timed half on a quiet box). Its
 * decision WORDS (step 7) name nothing of the place and stand.
 *
 * ⭐ Standing — Make and Play (W5): the participation log is gone. A player's
 * acts are kept in memory as the account's open PLAY BUCKET and written as
 * one `labor_events` row of raw facts when it rolls, at a sign-out, at the
 * week's close and at shutdown — so acting costs the database nothing per
 * command, and Make is minted only at the week's close (draw). Steps 2 and
 * 4 measure that: no `labor_events` op while acting, one row on a roll, no
 * Make before the close, a login screen keeps nothing.
 */
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  declareFile,
  runCrowd,
  Session,
  uniqueHandle,
  quietBoxRefusal,
  SERVER_URL,
  hand,
  stopWorldWithin,
  restartWorld,
  stageStandingHistory,
  standIn,
  listenerPidOf,
  TESTBED,
  HALL,
  BANK,
  SHOP,
  PLAZA,
  BANK_BUSINESS,
  ROPE,
  owe,
} from '../src/harness';
import type { CrowdRecord, TimedStop } from '../src/harness';

// ⭐ Runs twice on one world: every character is fresh and the purge takes
// it (with the one who dies, and what the thirty consign); the standing
// history it stages is idempotent; the house's payroll money is staged by a
// recorded override and retired by the purge.
declareFile({
  file: 'db-performance.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'nature'],
});

const QUIET = process.env.WIRE_QUIET === '1';
const RECORD = process.env.DBP_RECORD === '1';
const TRACE = process.env.DBP_TRACE === '1';
/**
 * Steps 3 and 6 for their COUNTS on a box that is not quiet: round trips,
 * pool waits, what came back after the stop. The timed figures are taken
 * (and compared) only with WIRE_QUIET=1.
 */
const WORK = QUIET || process.env.DBP_WORK === '1';

/** The hall: where the players who act, and die, stand. */
const ROOM = HALL;
/** The bank's Business: the house that appoints the thirty and pays them. */
const HOUSE = BANK_BUSINESS;
/** What a consignor puts on the shop's shelf (a platform row, handed). */
// The shop's rope, handed. (⚠ The harness's `hand` now returns once the good
// is titled to its holder: the title is derived fire-and-forget after a move,
// and a consign issued at once read "isn't yours to sell" under load.)
const GOOD = ROPE;
const RAG = '/platform/thing/issued/rag';
/** The office `reserve override` asks for (`requiresGovernor`). */
const GOVERNOR = 'central-bank-governor';
/** The standing services' collections: what an idle world must not touch. */
const SCORING = /^\S+ (renown|renown_events|labor_events|standing_ledger)$/;
/** The play bucket's own ops — a flush finds and writes one row. */
const BUCKET_OPS = /^(find|save) labor_events$/;
/** One scheduled scoring pass, and a margin. */
const PASS_MS = 65_000;

// ── the database's numbers ───────────────────────────────────────────────

interface DbStats {
  pool: { max: number; inUse: number; waiting: number; waited: number; waitMs: number; peakWaiting: number };
  roundTrips: number;
  ops: { n: number; ms: number };
  byOp: Record<string, { n: number; ms: number }>;
  callers?: Array<{ key: string; n: number; ms: number }>;
}
interface Stats {
  uptime?: number;
  db?: DbStats;
}
async function stats(): Promise<Stats> {
  const res = await fetch(`${SERVER_URL()}/stats`).catch(() => null);
  if (!res?.ok) throw new Error('/stats did not answer');
  return (await res.json()) as Stats;
}
/** Ops per byOp key between two reads (keys that moved only). */
function opsBetween(a: Stats, b: Stats): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(b.db?.byOp ?? {})) {
    const d = v.n - (a.db?.byOp[k]?.n ?? 0);
    if (d > 0) out[k] = d;
  }
  return out;
}
const sumWhere = (ops: Record<string, number>, re: RegExp): number =>
  Object.entries(ops).reduce((acc, [k, n]) => (re.test(k) ? acc + n : acc), 0);

/**
 * The hot paths (db-performance D11), by the byOp keys that are theirs. A path's cost
 * is its ops per command typed in the working phase.
 */
const PATHS: Record<string, RegExp> = {
  // ⭐ W5: the play bucket — kept in memory, written on a flush; per command, nothing.
  'H1 taps dedup': BUCKET_OPS,
  'H2 accounts and ledger': /^find (bank_accounts|bank_ledger)$/,
  'H3 competence bands': /^find transcripts$/,
  'H4 chattel place and stamp': /^(find|save|saveMany) (chattel|chattel_events)$/,
  'H5 frames': /^(save|saveMany) player_frames$/,
  'captures': /^(find|save|saveMany) holder_snapshots$/,
  // Found by W0, not among the planned paths: the producer tap's
  // "who authored this place" on every command (P1 line in the plan).
  'H6 authorship read': /^find authoring_events$/,
};

function p95(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)] ?? 0;
}
const listenerPid = listenerPidOf;
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

// ── the record ───────────────────────────────────────────────────────────

interface Measured {
  /** Scoring ops while nobody acts, over the idle window. */
  idleScoringOps?: number;
  idleWindowS?: number;
  idleScoringByOp?: Record<string, number>;
  /** Scoring ops while one player acts across a pass. */
  actingScoringOps?: number;
  actingScoringByOp?: Record<string, number>;
  /** Step 3. */
  workCommands?: number;
  workOps?: Record<string, number>;
  workPathPerCmd?: Record<string, number>;
  workRoundTrips?: number;
  poolWaited?: number;
  poolPeakWaiting?: number;
  poolWaitMs?: number;
  paidP95?: number;
  sayOneP95?: number;
  sayRoundP95?: number;
  lookP95?: number;
  box?: unknown;
  foreignCores?: number | null;
  /** Step 6. */
  stop?: TimedStop;
  /** Steps 4/6 checkpoints the build fixes: true = held, false = fell. */
  claims?: Record<string, boolean>;
  /** Step 7: what each check decided. */
  decisions?: Record<string, string>;
  /** DBP_TRACE: the top callers per phase. */
  callers?: Record<string, Array<{ key: string; n: number; ms: number }>>;
}
const BASELINE_PATH = new URL('./db-performance.baseline.json', import.meta.url);
const baseline: { measured: Measured } | null = existsSync(BASELINE_PATH)
  ? (JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as { measured: Measured })
  : null;
const measured: Measured = { claims: {}, decisions: {}, callers: {} };

const found: string[] = [];
const say = (line: string): void => {
  found.push(line);
  console.log(`dbp: ${line}`);
};

/**
 * A checkpoint the build exists to make true. Recording on W0's code, it is
 * written down as it falls (step 4 is expected to fall there — the B2 proof
 * that the checkpoint can fail); otherwise it is asserted.
 */
function claim(name: string, ok: boolean, why: string): void {
  measured.claims![name] = ok;
  say(`${ok ? 'HOLDS' : 'FALLS'} ${name}: ${why}`);
  if (!RECORD) expect(ok, `${name}: ${why}`).toBe(true);
}

/** "No worse": within the box's 10% noise bound of the baseline (quiet box only). */
function noWorse(name: keyof Measured, now: number): void {
  const was = baseline?.measured[name];
  if (RECORD || !QUIET || typeof was !== 'number') return;
  expect.soft(now, `${String(name)}: ${Math.round(now)} vs baseline ${Math.round(was)} (+10%)`).toBeLessThanOrEqual(
    was * 1.1
  );
}

/** The traced run's caller table for a phase (DBP_TRACE only). */
function keepCallers(phase: string, s: Stats): void {
  if (TRACE && s.db?.callers) measured.callers![phase] = s.db.callers.slice(0, 40);
}

/**
 * A step 7 decision, recorded on W0 and compared after. Digits and names
 * vary per run, so the comparison is on the words.
 */
function decided(name: string, value: string): void {
  const norm = value.replace(/\s+/g, ' ').replace(/\d+/g, '#').trim();
  measured.decisions![name] = norm;
  const was = baseline?.measured.decisions?.[name];
  say(`7 ${name}: ${norm.slice(0, 200)}`);
  if (!RECORD && was !== undefined) expect(norm, `7 ${name}: unchanged from the baseline`).toBe(was);
}

/** Every recorded line, and the JSON when recording. Called once, last. */
function writeRecord(): void {
  if (RECORD) {
    // A run records what it measured and keeps the rest: the timed figures
    // come from a quiet-box run, the counts from any run.
    const merged: Measured = { ...(baseline?.measured ?? {}) };
    for (const [k, v] of Object.entries(measured) as [keyof Measured, unknown][]) {
      if (v === undefined) continue;
      if (typeof v === 'object' && v !== null && !Array.isArray(v) && typeof merged[k] === 'object' && merged[k] !== null) {
        (merged as Record<string, unknown>)[k] = { ...(merged[k] as object), ...(v as object) };
      } else {
        (merged as Record<string, unknown>)[k] = v;
      }
    }
    writeFileSync(
      BASELINE_PATH,
      `${JSON.stringify(
        {
          _comment:
            'Written by DBP_RECORD=1 on W0’s code (master’s behavior plus the instrument) — compared on every other run. ' +
            'Timed figures only from a quiet-box run (WIRE_QUIET=1).',
          measured: merged,
        },
        null,
        2
      )}\n`
    );
  }
  console.log(`\n── db-performance record ──\n${found.join('\n')}\n`);
}

// ── sessions ─────────────────────────────────────────────────────────────

/**
 * The operator: a wizard on the testbed committee, at the bank. It acts for
 * step 5, stages the standing history, and appoints and pays in step 3.
 */
let op: Session;
/**
 * `founder`, only for `config` — the Prime Minister's dial, which the
 * founder's seat holds by default (step 4's short buckets, restored after).
 */
let founder: Session;

/** As `s` (a wizard on the testbed committee), read one expression's value. */
async function evalSelf(s: Session, expr: string): Promise<string> {
  await s.drainProse();
  const r = await s.cmd(`eval --parcel ${TESTBED} return 'DBP[' + (${expr}) + ']DBP'`);
  const m = /DBP\[([\s\S]*?)\]DBP/.exec(await r.said());
  if (!m) throw new Error(`eval returned no DBP[…]: ${JSON.stringify((await r.said()).slice(0, 400))}`);
  return m[1]!;
}
/** The Make figure `s`'s person reads under — draw mints it only at the week's close. */
async function makeOf(s: Session): Promise<number> {
  return Number(await evalSelf(s, "StandingApi.standingOf(self.getIdentityPath(), 'labor').scalar"));
}
/**
 * The play band `s`'s person reads under (where the roster reads it), and
 * `standing`'s Make line.
 */
async function standingOf(s: Session): Promise<{ band: string; make: string; prose: string }> {
  const prose = await s.prose('standing');
  return {
    band: String(await evalSelf(s, "StandingApi.bandOf(self.getIdentityPath(), 'consumer').name")),
    make: /^Make\s+.*$/m.exec(prose)?.[0]?.trim() ?? '?',
    prose,
  };
}

beforeAll(async () => {
  op = await standIn(BANK, 'dbp-op', { wizard: true, committees: [TESTBED] });
  founder = await Session.open('founder', { startLocation: PLAZA });
}, 240_000);

afterAll(async () => {
  await founder?.cmd('testharness setting labor.bucketSeconds 600').catch(() => undefined);
  founder?.close();
  op?.close();
});

// ── step 5: the operator's view (first: it needs nothing staged) ─────────

suite('5 — the operator reads the database on /stats', () => {
  it('5 — /stats.db has the pool, round trips and time, and they move when someone acts', async () => {
    const a = await stats();
    expect(a.db, '/stats has a db field').toBeTruthy();
    for (const k of ['inUse', 'waiting', 'waited', 'waitMs', 'peakWaiting'] as const) {
      expect(typeof a.db!.pool[k], `pool.${k}`).toBe('number');
    }
    expect(a.db!.pool.max).toBeGreaterThan(0);
    for (let i = 0; i < 10; i++) await op.cmd(`say the operator counts ${i}`);
    await sleep(2_000); // the frame drain's second
    const b = await stats();
    say(
      `5: ten commands → round trips +${b.db!.roundTrips - a.db!.roundTrips}, ops +${b.db!.ops.n - a.db!.ops.n} ` +
        `(+${b.db!.ops.ms - a.db!.ops.ms} ms in the database); pool now ${JSON.stringify(b.db!.pool)}`
    );
    expect(b.db!.roundTrips).toBeGreaterThan(a.db!.roundTrips);
    expect(b.db!.ops.ms).toBeGreaterThanOrEqual(a.db!.ops.ms);
    expect(b.db!.ops.n).toBeGreaterThan(a.db!.ops.n);
  }, 120_000);
});

// ── step 2: a long-lived, quiet world ────────────────────────────────────

suite('2 — a long-lived, quiet world', () => {
  it('2a — two hundred past players are staged; idle, the scoring services touch the database not at all', async () => {
    const subjects = await stageStandingHistory(op, 200);
    expect(subjects).toBe(200);
    // Two scheduled passes fold what was staged (a full pass after a start).
    await sleep(2 * PASS_MS);
    const a = await stats();
    const idleMs = 180_000;
    await sleep(idleMs);
    const b = await stats();
    keepCallers('idle', b);
    const ops = opsBetween(a, b);
    const scoring = Object.fromEntries(Object.entries(ops).filter(([k]) => SCORING.test(k)));
    measured.idleScoringOps = sumWhere(ops, SCORING);
    measured.idleWindowS = idleMs / 1000;
    measured.idleScoringByOp = scoring;
    say(`2a: idle ${idleMs / 1000} s → scoring ops ${measured.idleScoringOps} ${JSON.stringify(scoring)}`);
    // A pass with nothing to do makes NO round trip; a whole-history pass
    // reads three ledgers and writes every subject, every minute.
    // "No round trips beyond a constant" (the requirement): the passes
    // write nothing, and what is left does not scale with the 200 — a
    // whole-history pass was ~600 ops a service a minute.
    const passWrites = sumWhere(ops, /^(save|saveMany) (renown|standing_ledger|labor_events)$/);
    claim(
      '2a idle scoring is constant',
      passWrites === 0 && measured.idleScoringOps <= 10,
      `${measured.idleScoringOps} scoring ops (${passWrites} standing writes) in ${idleMs / 1000} s idle`,
    );
  }, 600_000);

  it('2b — one player acts across a pass: a pass stays cheap; the play bucket costs nothing per command and one row on a roll; acting mints no Make', async () => {
    const p = await standIn(ROOM, 'dbp-one', { wizard: true, committees: [TESTBED] });
    try {
      const makeBefore = await makeOf(p);
      const a = await stats();
      await p.cmd('say good evening');
      await sleep(PASS_MS / 2);
      await p.cmd('say is anybody about');
      await sleep(PASS_MS / 2);
      await p.cmd('say well then');
      await sleep(PASS_MS);
      const b = await stats();
      keepCallers('acting', b);
      const ops = opsBetween(a, b);
      measured.actingScoringOps = sumWhere(ops, SCORING);
      measured.actingScoringByOp = Object.fromEntries(Object.entries(ops).filter(([k]) => SCORING.test(k)));
      say(`2b: one player, three lines, ~two passes → scoring ops ${measured.actingScoringOps} ${JSON.stringify(measured.actingScoringByOp)}`);
      // The PASSES' cost, not the acts': a player's own appends
      // (`save *_events`) are what acting is.
      const passOps = sumWhere(ops, /^(saveMany|save) (renown|standing_ledger)$|^find (renown|standing_ledger)$/) +
        sumWhere(ops, /^find renown_events$/);
      claim('2b one act costs a few scoring ops', passOps <= 12, `${passOps} pass ops of ${measured.actingScoringOps} scoring ops (≤ 12)`);
      // ⭐ The bucket is memory until a flush: three lines, no bucket op.
      const bucketWhileActing = sumWhere(ops, BUCKET_OPS);
      claim('2b acting keeps the bucket in memory', bucketWhileActing === 0, `${bucketWhileActing} labor_events ops while acting`);
      // A roll keeps it: one row, found (to merge) and written.
      const c = await stats();
      const rolled = await p.prose('testharness bucket-roll');
      const d = await stats();
      const bucketOnRoll = sumWhere(opsBetween(c, d), BUCKET_OPS);
      say(`2b: ${rolled.trim()} → labor_events ops ${bucketOnRoll}`);
      // ⚠ A roll keeps EVERY open bucket in the world (anyone else acting —
      // another drive's player in a shared world — has one too): one find
      // and one write per bucket kept, never more (W13's run: 3 kept, 6 ops).
      const kept = Number(/Rolled: (\d+)/.exec(rolled)?.[1] ?? '0');
      claim('2b a roll keeps the bucket as one row', kept >= 1 && bucketOnRoll >= 1 && bucketOnRoll <= 2 * kept + 2, `"${rolled.trim()}", ${bucketOnRoll} ops`);
      const st = await standingOf(p);
      const make = await makeOf(p);
      say(`2b: standing "${st.make}", play ${st.band}; Make by person ${make.toFixed(3)} (was ${makeBefore.toFixed(3)})`);
      // ⭐ Draw mints at the week's close, never on an act.
      claim('2b acting mints no Make', make === makeBefore, `Make ${makeBefore} → ${make}, "${st.make}"`);
    } finally {
      p.close();
    }
  }, 600_000);
});

// ── step 4: each person's own standing, across death ─────────────────────

suite('4 — each person’s own standing, across death', () => {
  let a: Session;
  let b: Session;

  beforeAll(async () => {
    a = await standIn(ROOM, 'dbp-alice', { wizard: true, committees: [TESTBED] });
    b = await standIn(ROOM, 'dbp-bram', { wizard: true, committees: [TESTBED] });
    // A play bucket is one per ACCOUNT per bucket: short buckets, so a death
    // inside the step spans several (db-performance D13). The bucket is a
    // law-set dial (Standing Act S.1), so the test world stages it.
    // Restored in afterAll.
    expect(await founder.prose('testharness setting labor.bucketSeconds 2')).toMatch(/Staged: labor\.bucketSeconds/);
  }, 240_000);

  afterAll(async () => {
    await founder.cmd('testharness setting labor.bucketSeconds 600');
    a?.close();
    b?.close();
  });

  it('4 — two players act, die and act as a shade: no Make is minted by acting; the roster reads the person', async () => {
    for (let i = 0; i < 5; i++) {
      await a.cmd(`say the first life, line ${i}`);
      await sleep(3_000);
    }
    await b.cmd('say I was only listening');
    await sleep(PASS_MS);
    const aLiving = await makeOf(a);
    const bLiving = await makeOf(b);
    const aStand = await standingOf(a);
    say(`4: alive — A ${aLiving.toFixed(3)} (${aStand.make}, ${aStand.band}), B ${bLiving.toFixed(3)}`);
    // ⭐ Acting mints no Make (draw is the week's close's) — alive or as a shade.
    claim('4 acting alive mints nothing', aLiving === 0 && bLiving === 0, `A ${aLiving}, B ${bLiving}`);

    // Death: the body's own method through the eval receiver; the scheduler
    // performs the death outside the eval (mortality.spec.ts).
    await a.cmd(`eval --parcel ${TESTBED} this.beginDying("exsanguination", 1)`);
    let shade = false;
    for (let i = 0; i < 45 && !shade; i++) {
      await a.cmd('assess');
      const got = await a.prose('get all');
      shade = /passes through/i.test(got);
      if (!shade) await sleep(2_000);
    }
    expect(shade, 'A reads as a shade (get passes through) within 90 s').toBe(true);
    for (let i = 0; i < 5; i++) {
      await a.cmd(`say the second life, line ${i}`);
      await sleep(3_000);
    }
    await sleep(PASS_MS);
    const aShade = await makeOf(a);
    const aShadeStand = await standingOf(a);
    say(`4: as a shade — A ${aShade.toFixed(3)} (${aShadeStand.make}, ${aShadeStand.band})`);
    claim('4 acting as a shade mints nothing', aShade === 0, `living ${aLiving} → shade ${aShade}`);

    // The roster reads the person: logged out, A's band on the roster is
    // the band `standing` printed.
    const handle = a.handle;
    a.close();
    await sleep(3_000);
    const { session: roster } = await Session.openAtRoster(handle, { wizard: true, committees: [TESTBED] });
    try {
      const band = String(roster.rosterCharacters()[0]?.playStanding ?? '?');
      say(`4: roster play band "${band}" vs standing "${aShadeStand.band}"`);
      claim('4 the roster reads the person', band === aShadeStand.band, `roster "${band}", standing "${aShadeStand.band}"`);
    } finally {
      roster.close();
    }
  }, 900_000);

  it('4 — a login screen earns nothing', async () => {
    const { session: parked } = await Session.openAtRoster(uniqueHandle('dbp-parked'), {});
    try {
      const before = await stats();
      for (let i = 0; i < 3; i++) await parked.cmd('cockpit').catch(() => undefined);
      await sleep(1_000);
      const after = await stats();
      // A login screen is nobody's play (no account's body acts): it writes
      // no bucket. ⚠ A bucket is memory until a flush, so this reads the
      // database's side only; that a roster giver opens no bucket at all is
      // the play log's unit test (LaborLogic: a body with no account).
      const appended = sumWhere(opsBetween(before, after), BUCKET_OPS);
      say(`4: three commands at the roster → play-bucket ops ${appended}`);
      claim('4 a login screen earns nothing', appended === 0, `${appended} play-bucket ops from a login screen`);
    } finally {
      parked.close();
    }
  }, 240_000);
});

// ── step 7: nothing a check decided changed ──────────────────────────────

/** `competence`'s own block — the ambient lines a body hears around it (a shiver) are not it. */
function competenceBlock(prose: string): string {
  const i = prose.indexOf('Competence');
  return i < 0 ? prose.trim() : prose.slice(i).trim();
}

let checker: Session;
let competenceBefore = '';

suite('7 — nothing a check decided changed', () => {
  afterAll(() => checker?.close());

  it('7a — a payment past what the payer holds is refused, in the same words', async () => {
    checker = await standIn(BANK, 'dbp-checker', { wizard: true, committees: [TESTBED] });
    await checker.cmd('bank open');
    // A draw past the balance: the banking chokepoint's refusal (W5 caches
    // the account reads in front of it; the decision must not move).
    const r = await checker.cmd('bank withdraw 100000');
    // ⭐ A worded refusal since money-sweep W5 (`withdraw-over-balance`).
    const reason = r.notes.find((n) => n.kind === 'refused' || n.kind === 'controller-rejected') as { reason?: string } | undefined;
    decided('payment refused', `${r.status} ${reason?.reason ?? '-'} ${(await r.said()).slice(0, 240)}`);
  }, 180_000);

  it('7b — a consigned rope: its consignor reclaims it; a third player may not', async () => {
    const owner = await standIn(BANK, 'dbp-consignor');
    await owner.cmd('bank open');
    owner.close();
    await sleep(1_500);
    const at = await Session.open(owner.handle, { startLocation: SHOP });
    const other = await standIn(SHOP, 'dbp-other');
    try {
      // Consigned by id (the counter also sells rope, and `consign` binds
      // what you carry); reclaimed by word, below.
      const good = await hand(at, GOOD);
      const on = await at.cmd(`shelf consign #${good} --ask 5`);
      if (on.status !== 'ok') say(`7 consign refused: ${JSON.stringify(on.notes)} ${await on.said()}`);
      decided('consign', on.status);
      // By WORD: a shelf finds what it holds by keyword (`resolveHeld`), never
      // by `#id`, and only among goods it holds — the counter's stock is not
      // on the shelf.
      const theirs = await other.cmd('shelf reclaim rope');
      const why = theirs.notes.find((n) => n.kind === 'controller-rejected') as { reason?: string } | undefined;
      decided('reclaim by another', `${theirs.status} ${why?.reason ?? '-'}`);
      const back = await at.cmd('shelf reclaim rope');
      decided('reclaim by the consignor', back.status);
    } finally {
      at.close();
      other.close();
    }
  }, 240_000);

  it('7c — competence bands read the same twice for an unchanged transcript', async () => {
    const one = competenceBlock(await checker.prose('competence'));
    const two = competenceBlock(await checker.prose('competence'));
    expect(two).toBe(one);
    competenceBefore = one;
    decided('competence', one.slice(0, 400));
  }, 120_000);
});

// ── steps 3 and 6: the quiet box ─────────────────────────────────────────

(WORK ? suite : suite.skip)(
  WORK
    ? `steps 3 and 6 (${QUIET ? 'quiet box: timed' : 'DBP_WORK: counts only'})`
    : 'steps 3 and 6 — SKIPPED: set WIRE_QUIET=1 on a quiet box (docs/testing.md), or DBP_WORK=1 for counts',
  () => {
    let thirty: CrowdRecord | null = null;
    const workers: Session[] = [];
    const before = new Map<string, { place: string; holds: string; band: string }>();

    it('precheck: the box is quiet', async () => {
      if (!QUIET) return;
      let refusal = quietBoxRefusal(listenerPid());
      for (let waited = 0; refusal !== null && waited < 300_000; waited += 15_000) {
        await sleep(15_000);
        refusal = quietBoxRefusal(listenerPid());
      }
      expect(refusal, `box not quiet: ${refusal}`).toBeNull();
    }, 360_000);

    it('3 — thirty at work: appointed, paid, banking, consigning, reading their standing — no wait for a connection', async () => {
      const paid: number[] = [];
      const looks: number[] = [];
      let commands = 0;
      const timed = async (s: Session, line: string, into?: number[]): Promise<void> => {
        const t = performance.now();
        await s.cmd(line);
        commands++;
        into?.push(performance.now() - t);
      };
      thirty = await runCrowd('dbp-30', {
        size: 30,
        during: async (crowd) => {
          // To the bank: the thirty re-enter there.
          const handles = crowd.map((s) => s.handle);
          for (const s of crowd) s.close();
          await sleep(1_500);
          for (const h of handles) workers.push(await Session.open(h, { startLocation: BANK }));
          await op.cmd(`goto ${BANK}`);
          await op.cmd(`house appoint me to officer at ${HOUSE}`);
          // ⭐ Staged: the house's payroll money — a recorded override into
          // the bank Business's account (the purge retires what is left).
          // The governor's seat moves to a fresh session and is put back.
          const gov = await standIn(BANK, 'dbp-gov', { offices: [GOVERNOR] });
          try {
            const minted = await gov.cmd(`reserve override 500 to ${HOUSE} "wire: db-performance payroll"`);
            expect(await minted.said(), 'the house is funded for thirty wages').toMatch(/mints/i);
          } finally {
            gov.close();
            await founder.cmd(`office vacate ${GOVERNOR}`);
          }
          const names = await Promise.all(
            workers.map(async (w) => String((await w.queryOne('me', ['displayName']))?.displayName ?? ''))
          );

          const a = await stats();
          // Everyone at once: an account, and their name.
          await Promise.all(workers.map(async (w) => {
            await timed(w, 'bank open');
            await timed(w, 'introduce');
            await timed(w, 'look', looks);
          }));
          // The house appoints and pays each — the payroll and the venue's
          // account, one paid act per worker.
          // ⭐ money-sweep Q3: payroll pays only what the house owes, so each
          // wage stands on the book first (staging, untimed).
          for (const w of workers) await owe(HOUSE, w, 5);
          for (const n of names) {
            await timed(op, `house appoint "${n}" to teller at ${HOUSE}`);
            await timed(op, `house payroll "${n}" 5`, paid);
          }
          // Everyone at once: draw some, bank it back, read it.
          await Promise.all(workers.map(async (w) => {
            await timed(w, 'bank withdraw 2', paid);
            await timed(w, 'bank deposit coins', paid);
            await timed(w, 'bank');
          }));
          // To the shop: each consigns a rope and reads their standing.
          // ⚠ The Terminus run also fired a farm hand's consignment beat
          // alongside (an NPC with the shopkeeping `consigns` brain); the
          // testbed has no such NPC, so that load is not in this reading.
          for (const w of workers) w.close();
          await sleep(1_500);
          workers.length = 0;
          for (const h of handles) workers.push(await Session.open(h, { startLocation: SHOP }));
          await Promise.all(workers.map(async (w) => {
            const good = await hand(w, GOOD);
            await hand(w, RAG);
            await timed(w, `shelf consign #${good} --ask 5`, paid);
            await timed(w, 'standing');
            await timed(w, 'look', looks);
          }));
          await sleep(2_000);
          const b = await stats();
          keepCallers('work', b);
          const ops = opsBetween(a, b);
          measured.workCommands = commands;
          measured.workOps = ops;
          measured.workRoundTrips = b.db!.roundTrips - a.db!.roundTrips;
          measured.poolWaited = b.db!.pool.waited - a.db!.pool.waited;
          measured.poolWaitMs = b.db!.pool.waitMs - a.db!.pool.waitMs;
          measured.poolPeakWaiting = b.db!.pool.peakWaiting;
          measured.workPathPerCmd = Object.fromEntries(
            Object.entries(PATHS).map(([name, re]) => [name, sumWhere(ops, re) / Math.max(1, commands)])
          );
          if (QUIET) {
            measured.paidP95 = p95(paid);
            measured.lookP95 = p95(looks);
          }
          say(`3: paid p95 ${Math.round(p95(paid))} ms · look p95 ${Math.round(p95(looks))} ms${QUIET ? '' : ' (not quiet: not recorded)'}`);
        },
      });
      const r = thirty;
      if (QUIET) {
        measured.sayOneP95 = r.sayOne.p95;
        measured.sayRoundP95 = r.sayRound.p95;
        measured.box = r.box;
        measured.foreignCores = r.foreignCores;
      }
      say(
        `3: ${measured.workCommands} commands, ${measured.workRoundTrips} round trips; pool waited ` +
          `${measured.poolWaited} (${measured.poolWaitMs} ms; peak ${measured.poolPeakWaiting}); paid p95 ` +
          `${Math.round(measured.paidP95 ?? 0)} ms · look p95 ${Math.round(measured.lookP95 ?? 0)} ms · say p95 ` +
          `${Math.round(r.sayOne.p95)} ms · foreign ${r.foreignCores}`
      );
      say(`3: per command by path ${JSON.stringify(measured.workPathPerCmd)}`);
      const top = Object.entries(measured.workOps ?? {}).sort((x, y) => y[1] - x[1]).slice(0, 25);
      say(`3: top ops ${JSON.stringify(top)}`);
      if (QUIET) expect(r.foreignCores ?? 0, 'inconclusive: foreign CPU').toBeLessThanOrEqual(0.5);
      claim('3 no command waits for a connection', (measured.poolWaited ?? 1) === 0, `${measured.poolWaited} waited`);
      noWorse('paidP95', measured.paidP95 ?? 0);
      noWorse('sayOneP95', r.sayOne.p95);
      noWorse('lookP95', measured.lookP95 ?? 0);
      // Each path this build took: at most half its baseline per command.
      const was = baseline?.measured.workPathPerCmd ?? {};
      for (const name of TAKEN) {
        const now = measured.workPathPerCmd?.[name] ?? 0;
        if (!RECORD && typeof was[name] === 'number') {
          expect.soft(now, `3 ${name}: ${now.toFixed(3)} vs baseline ${was[name]!.toFixed(3)} per command (≤ half)`).toBeLessThanOrEqual(
            was[name]! / 2
          );
        }
      }
    }, 2_400_000);

    it('6 — the loaded world stops inside 30 s having saved everything, and comes back with all of it', async () => {
      expect(workers.length).toBe(30);
      for (const w of workers) {
        const here = await w.queryOne('~here', ['displayName']);
        const holds = (await w.query('me:i', { fields: ['displayName'] }))
          .map((x) => String((x as { displayName?: string }).displayName ?? ''))
          .sort()
          .join(' | ');
        before.set(w.handle, { place: String(here?.displayName ?? ''), holds, band: (await standingOf(w)).band });
      }
      // Still connected: the stop is an operator's, with a deadline.
      const stop = await stopWorldWithin(30_000);
      measured.stop = stop;
      say(`6: stop ${JSON.stringify(stop)}`);
      for (const w of workers) w.close();
      claim('6 the stop fits 30 s', !stop.killed, `exited in ${stop.exitedMs} ms, killed ${stop.killed}`);
      claim('6 nothing failed to save', (stop.report?.failed ?? 0) === 0 && stop.report !== null, JSON.stringify(stop.report));
      await restartWorld();
      let wrongPlace = 0;
      let wrongHolds = 0;
      let wrongBand = 0;
      for (const [h, was] of before) {
        const s = await Session.open(h, {});
        try {
          const here = await s.queryOne('~here', ['displayName']);
          const holds = (await s.query('me:i', { fields: ['displayName'] }))
            .map((x) => String((x as { displayName?: string }).displayName ?? ''))
            .sort()
            .join(' | ');
          if (String(here?.displayName ?? '') !== was.place) wrongPlace++;
          if (holds !== was.holds) {
            wrongHolds++;
            say(`6: ${h} held "${was.holds}", holds "${holds}"`);
          }
          if ((await standingOf(s)).band !== was.band) wrongBand++;
        } finally {
          s.close();
        }
      }
      say(`6: after the restart — ${wrongPlace} elsewhere, ${wrongHolds} holding otherwise, ${wrongBand} with another band`);
      claim('6 everyone back in place', wrongPlace === 0, `${wrongPlace} of 30 elsewhere`);
      claim('6 everyone holds what they held', wrongHolds === 0, `${wrongHolds} of 30 holding otherwise`);
      claim('6 everyone has the standing they had', wrongBand === 0, `${wrongBand} of 30 with another band`);
      // 7c again, across the restart.
      const c = await Session.open(checker.handle, {});
      try {
        const after = competenceBlock(await c.prose('competence'));
        expect(after, '7c competence reads the same after the restart').toBe(competenceBefore);
      } finally {
        c.close();
      }
    }, 1_800_000);
  }
);

/**
 * The hot paths this build took (db-performance D11): the frame drain (W2), the
 * capture write (W4), and W5's four cuts in W0's rank order.
 */
const TAKEN: string[] = [
  'H5 frames',
  // ⚠ Not 'captures': its keys also count the logins' RESTORE reads (≈ 90
  // of W0's 121 `find holder_snapshots` are the thirty workers logging in,
  // in both runs). The capture's own cost went from a read and a write to
  // one write — proved per capture in PersistableShutdownSweep.test.ts.
  'H2 accounts and ledger',
  'H3 competence bands',
  'H4 chattel place and stamp',
  'H1 taps dedup',
  'H6 authorship read',
];

suite('record', () => {
  it('prints the record (and writes the baseline when recording)', () => {
    writeRecord();
  });
});
