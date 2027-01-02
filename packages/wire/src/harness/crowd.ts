/**
 * ⭐ A crowded place, measured — the two crowd files' shared staging.
 *
 * The owner: *"the game needs to be able to handle crowded rooms; this isn't
 * just a test-only sort of concern."* (controllers-are-io D27.) Thirty bodies
 * walk into the plaza one at a time, the way people do, and then speak. What
 * comes back is the record a person reads: how many times each arriver was
 * greeted, how long a line took to round-trip, and whether the server's own
 * loop stalled, read from the server side by sampling `/healthz` (a timer in
 * this process is not the server's loop).
 *
 * The greeting COUNT is deterministic and gates in `crowd.wire.test.ts`;
 * the TIMING is honest only on an idle box, so its bound lives in
 * `crowd.soak.wire.test.ts`. No `eval`, no wizard: thirty ordinary players.
 */

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { Worker } from 'worker_threads';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { Session, uniqueHandle, SERVER_URL, type CommandResult } from './session';
import { APPROACH, EXITS, PLAZA } from './scaffold';
import { advanceToHour, arrive as arriveWithCoin, worldClockNow } from './world';

/**
 * The place a crowd gathers — the scaffold's plaza, where the greeter stands
 * — and the place one walk away it gathers from (test-world-lifecycle D8).
 */
export const CROWD_PLACE = PLAZA;
const STAGING = APPROACH;
const WALK_IN = `go ${EXITS.approach.plaza}`;

/** The number D27 fixes: the crowd that pegged the core. */
export const CROWD_SIZE = Number(process.env.WIRE_CROWD_SIZE ?? 30);
const CROWD_SIZE_DEFAULT = CROWD_SIZE;

/** What `runCrowd` may be told (crowded-rooms D11): the crowd's size. */
export interface CrowdOptions {
  size?: number;
  /**
   * ⭐ Run with the crowd STANDING in the square, after the speech and
   * before they leave, with the freeze sampler still running (crowded-rooms
   * W6: the card phases, the mold, the logins into the full square).
   */
  during?: (crowd: Session[]) => Promise<void>;
}

/** p50/p95/max of a set of round trips, in milliseconds. */
export interface Timing {
  n: number;
  p50: number;
  p95: number;
  max: number;
}

/** What the server's loop did while a phase ran. */
export interface LoopRead {
  samples: number;
  max: number;
  over100: number;
  over500: number;
  /**
   * The server's OWN loop-delay histogram across the phase (`/stats.loop`,
   * read at both ends and subtracted) — diagnosis beside the `/healthz` gate,
   * never the argument for a pass (crowded-rooms D12). Null on a server that
   * does not report it.
   */
  server: { count: number; over100: number; maxMs: number; p99Ms: number } | null;
  /** The server process's CPU across the phase, in cores (user + system). */
  serverCores: number | null;
}

/** The box's load around a run: nothing timed is honest without it. */
export interface BoxLoad {
  loadStart: number[];
  loadEnd: number[];
  cores: number;
}

export interface CrowdRecord {
  size: number;
  box: BoxLoad;
  /** One login, socket to first room, with the crowd standing so far. */
  logins: Timing;
  /** speaker → the most times ONE arriver heard that speaker greet them. */
  greetedOwnMax: Record<string, number>;
  /** Every "says to you" any arriver heard. */
  greetingsToArrivers: number;
  /** Every "says to <someone>" the first body overheard. */
  greetingsOverheard: number;
  /** Greetings the first body overheard in the quiet window, nobody arriving. */
  greetingsInQuiet: number;
  arrivalWalk: Timing;
  /** `say` by one body in the full room, 20 times, the envelope. */
  sayOne: Timing;
  /** Everyone says one line, in turn. */
  sayRound: Timing;
  /** Everyone says one line at once. */
  sayBurst: Timing;
  /** Send of the burst to the last line reaching the first body. */
  burstHeardMs: number;
  /** One witness's frames per second while the room stood idle. */
  idleLinesPerMinute: number;
  loop: LoopRead;
  /**
   * The server's uptime (seconds) at each phase boundary — the key a CPU
   * profile is sliced by (crowded-rooms W0).
   */
  marks: Record<string, number | null>;
  /**
   * CPU the box spent OUTSIDE this harness and its server across the run,
   * in cores — over half a core marks a quiet-box phase inconclusive
   * (crowded-rooms D12). Null off Linux.
   */
  foreignCores: number | null;
  /** What the server remembers of bodies after the crowd signed out. */
  statsObjectsBefore: number | null;
  statsObjectsAfter: number | null;
}

/** Sort-based percentile; a small sample's p95 is its next-to-worst. */
function timing(values: number[]): Timing {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number): number =>
    sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)] ?? 0;
  return {
    n: sorted.length,
    p50: Math.round(at(0.5)),
    p95: Math.round(at(0.95)),
    max: Math.round(sorted[sorted.length - 1] ?? 0),
  };
}

interface ServerStats {
  cpu?: { user: number; system: number };
  loop?: { count: number; over100: number; maxMs: number; p99Ms: number };
  uptime?: number;
  objects?: number;
}

async function serverStats(): Promise<ServerStats | null> {
  const res = await fetch(`${SERVER_URL()}/stats`).catch(() => null);
  if (!res?.ok) return null;
  return ((await res.json().catch(() => null)) as ServerStats | null) ?? null;
}

/** `/proc/loadavg`'s three figures; empty off Linux. */
export function boxLoad(): number[] {
  try {
    return readFileSync('/proc/loadavg', 'utf8').split(' ').slice(0, 3).map(Number);
  } catch {
    return [];
  }
}

/**
 * The worker's body: fetch `/healthz` every 500 ms and post each round trip.
 * ⭐ It runs on its OWN thread (crowded-rooms D12) — the vitest main thread
 * also holds thirty sockets, and a sampler that shares their loop measures
 * the harness as much as the server.
 */
const SAMPLER = `
const { parentPort, workerData } = require('worker_threads');
let running = true;
parentPort.on('message', (m) => { if (m === 'stop') running = false; });
(async () => {
  while (running) {
    const start = performance.now();
    await fetch(workerData.url + '/healthz').catch(() => undefined);
    const took = performance.now() - start;
    parentPort.postMessage(took);
    await new Promise((r) => setTimeout(r, Math.max(0, 500 - took)));
  }
  parentPort.postMessage('done');
})();
`;

/**
 * Sample `/healthz` every 500 ms until stopped — the owner's own measure —
 * from a worker thread, and read the server's own loop histogram and CPU at
 * both ends.
 */
export function sampleLoop(): () => Promise<LoopRead> {
  const taken: number[] = [];
  const startStats = serverStats();
  const startWall = performance.now();
  const worker = new Worker(SAMPLER, { eval: true, workerData: { url: SERVER_URL() } });
  let finished: () => void = () => undefined;
  const done = new Promise<void>((r) => (finished = r));
  worker.on('message', (m: number | string) => {
    if (m === 'done') finished();
    else if (typeof m === 'number') taken.push(m);
  });
  worker.on('error', () => finished());
  worker.on('exit', () => finished());
  let read: LoopRead | null = null;
  return async () => {
    if (read) return read;
    worker.postMessage('stop');
    await Promise.race([done, new Promise((r) => setTimeout(r, 5_000))]);
    await worker.terminate();
    const [a, b] = [await startStats, await serverStats()];
    const wallS = (performance.now() - startWall) / 1000;
    let server: LoopRead['server'] = null;
    if (a?.loop && b?.loop) {
      server = {
        count: b.loop.count - a.loop.count,
        over100: Math.max(0, b.loop.over100 - a.loop.over100),
        maxMs: b.loop.maxMs,
        p99Ms: b.loop.p99Ms,
      };
    }
    const serverCores =
      a?.cpu && b?.cpu && wallS > 0
        ? Math.round(((b.cpu.user + b.cpu.system - a.cpu.user - a.cpu.system) / 1e6 / wallS) * 1000) / 1000
        : null;
    read = {
      samples: taken.length,
      max: Math.round(Math.max(0, ...taken)),
      over100: taken.filter((t) => t > 100).length,
      over500: taken.filter((t) => t > 500).length,
      server,
      serverCores,
    };
    return read;
  };
}

async function objectCount(): Promise<number | null> {
  const res = await fetch(`${SERVER_URL()}/stats`).catch(() => null);
  if (!res?.ok) return null;
  const body = (await res.json().catch(() => null)) as { objects?: unknown } | null;
  return typeof body?.objects === 'number' ? body.objects : null;
}

async function timed(s: Session, text: string): Promise<number> {
  const start = performance.now();
  await s.cmd(text);
  return performance.now() - start;
}

/** The speakers in `text` of lines saying something TO `whom`. */
function speakersTo(text: string, whom: string): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    const at = line.indexOf(` says to ${whom}`);
    if (at > 0) out.push(line.slice(0, at).trim());
  }
  return out;
}

/**
 * Stage the crowd, take every measure, and sign everybody out. Prints the
 * record and leaves a copy at `.wire/crowd-<label>.json`.
 */
export async function runCrowd(label: string, opts: CrowdOptions = {}): Promise<CrowdRecord> {
  const CROWD_SIZE = opts.size ?? CROWD_SIZE_DEFAULT;
  const loadStart = boxLoad();
  const foreign = foreignMeter();
  const statsObjectsBefore = await objectCount();
  const marks: Record<string, number | null> = {};
  const mark = async (name: string): Promise<void> => {
    marks[name] = (await serverStats())?.uptime ?? null;
  };
  await mark('loginsStart');
  const crowd: Session[] = [];
  const logins: number[] = [];
  await arriveOneAtATime(CROWD_SIZE, 0, async (i) => {
    if (i === CROWD_SIZE - 5) await mark('lastFiveLoginsStart');
    const start = performance.now();
    crowd.push(await Session.open(uniqueHandle(`crowd${i}`), { startLocation: STAGING }));
    logins.push(performance.now() - start);
  });
  await mark('loginsEnd');
  const first = crowd[0]!;
  const stop = sampleLoop();
  let restoreAutomod: (() => Promise<void>) | null = null;
  try {
    // ── arrivals, one at a time. A walk's envelope is the arrival. ──
    const walks: number[] = [];
    for (const s of crowd) walks.push(await timed(s, WALK_IN));
    await mark('walksEnd');
    // The greeting is a beat; let the last of them land.
    const heardByEach = await Promise.all(
      crowd.map((s) => s.listen(8_000, { sinceDrain: true })),
    );

    const greetedOwnMax: Record<string, number> = {};
    let greetingsToArrivers = 0;
    for (const heard of heardByEach) {
      const counts = new Map<string, number>();
      for (const speaker of speakersTo(heard, 'you')) {
        greetingsToArrivers += 1;
        counts.set(speaker, (counts.get(speaker) ?? 0) + 1);
      }
      for (const [speaker, n] of counts) {
        greetedOwnMax[speaker] = Math.max(greetedOwnMax[speaker] ?? 0, n);
      }
    }
    const greetingsOverheard = speakersTo(heardByEach[0] ?? '', '').length;

    // ── the room stands: nobody arrives, so nobody may be greeted. ──
    const quiet = await first.listen(30_000);
    const greetingsInQuiet = speakersTo(quiet, '').length;
    const idleLinesPerMinute = quiet.split('\n').filter(Boolean).length * 2;

    await mark('quietEnd');
    // ⭐ Thirty people speaking this fast IS a flood by automod's own dials
    // (moderation-go-live W6): one body's twenty lines would be slowed after
    // five and the room's eighty in a minute would trip the circuit breaker.
    // This run measures speech, not automod, so the dials are raised for it
    // — by the founder, as Prime Minister, with `config` — and put back.
    restoreAutomod = await raiseAutomodDials();
    // ── one person types in a crowd. ──
    const one: number[] = [];
    for (let i = 0; i < 20; i++) one.push(await timed(first, `say hello number ${i}`));

    // ── everyone speaks once, in turn. ──
    const round: number[] = [];
    for (const [i, s] of crowd.entries()) {
      round.push(await timed(s, `say the round line ${i}`));
    }

    // ── everyone speaks at once. The first body hears them all. ──
    await first.drainProse();
    const start = performance.now();
    const burst = await Promise.all(
      crowd.map((s, i) => timed(s, `say the burst line ${i}`)),
    );
    let burstHeardMs = performance.now() - start;
    const deadline = start + 60_000;
    let heardLines = 0;
    while (performance.now() < deadline && heardLines < CROWD_SIZE - 1) {
      const got = await first.listen(250, { sinceDrain: true });
      heardLines += got.split('\n').filter((l) => l.includes('the burst line')).length;
      burstHeardMs = performance.now() - start;
    }

    await mark('speechEnd');
    if (opts.during) await opts.during(crowd);
    await mark('duringEnd');
    const record: CrowdRecord = {
      size: CROWD_SIZE,
      box: { loadStart, loadEnd: [], cores: 0 },
      logins: timing(logins),
      greetedOwnMax,
      greetingsToArrivers,
      greetingsOverheard,
      greetingsInQuiet,
      arrivalWalk: timing(walks),
      sayOne: timing(one),
      sayRound: timing(round),
      sayBurst: timing(burst),
      burstHeardMs: Math.round(burstHeardMs),
      idleLinesPerMinute,
      loop: await stop(),
      marks,
      foreignCores: await foreign(),
      statsObjectsBefore,
      statsObjectsAfter: null,
    };
    for (const s of crowd) s.close();
    await new Promise((r) => setTimeout(r, 3_000));
    record.statsObjectsAfter = await objectCount();
    record.box = { loadStart, loadEnd: boxLoad(), cores: (await import('os')).cpus().length };
    report(label, record);
    return record;
  } finally {
    await stop();
    for (const s of crowd) s.close();
    if (restoreAutomod) await restoreAutomod();
  }
}

/** Automod's dials a crowd's speech would trip, and the values they ship at. */
const AUTOMOD_DIALS: ReadonlyArray<[string, string, string]> = [
  ['moderation.automod.flood.burst', '50', '5'],
  ['moderation.automod.flood.perMinute', '600', '12'],
  ['moderation.automod.repeats', '20', '3'],
  ['moderation.automod.breaker.nodePerMinute', '10000', '60'],
  ['moderation.automod.breaker.newAccountsPerMinute', '10000', '20'],
];

/**
 * Raise automod's dials for a crowd run — or a staged step that measures something
 * else than automod — and resolve to the call that puts them back.
 */
export async function raiseAutomodDials(): Promise<() => Promise<void>> {
  const founder = await Session.open('founder', { startLocation: STAGING });
  for (const [key, high] of AUTOMOD_DIALS) await founder.cmd(`config ${key} ${high}`);
  return async () => {
    for (const [key, , shipped] of AUTOMOD_DIALS) await founder.cmd(`config ${key} ${shipped}`);
    founder.close();
  };
}

function report(label: string, record: CrowdRecord): void {
  console.log(`\n── crowd record [${label}] ──\n${JSON.stringify(record, null, 2)}\n`);
  const here = dirname(fileURLToPath(import.meta.url));
  const file = join(here, '..', '..', '.wire', `crowd-${label}.json`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(record, null, 2));
}

/** Busy and total jiffies across the box, from `/proc/stat`'s first line. */
function boxJiffies(): { busy: number; total: number } | null {
  try {
    const cpu = readFileSync('/proc/stat', 'utf8').split('\n')[0]!.trim().split(/\s+/).slice(1).map(Number);
    const idle = (cpu[3] ?? 0) + (cpu[4] ?? 0);
    const total = cpu.reduce((a, b) => a + b, 0);
    return { busy: total - idle, total };
  } catch {
    return null;
  }
}

/**
 * Start a meter of the CPU the box spends outside this process and its
 * server (crowded-rooms D12): the box's busy time, less the server's own
 * (`/stats.cpu`) and this process's (its workers included).
 */
export function foreignMeter(): () => Promise<number | null> {
  const t0 = performance.now();
  const box0 = boxJiffies();
  const me0 = process.cpuUsage();
  const server0 = serverStats();
  return async () => {
    const box1 = boxJiffies();
    const server1 = await serverStats();
    const s0 = await server0;
    if (!box0 || !box1 || !s0?.cpu || !server1?.cpu) return null;
    const wallS = (performance.now() - t0) / 1000;
    if (!(wallS > 0)) return null;
    const hz = 100; // USER_HZ on Linux
    const boxCores = (box1.busy - box0.busy) / hz / wallS;
    const serverCores = (server1.cpu.user + server1.cpu.system - s0.cpu.user - s0.cpu.system) / 1e6 / wallS;
    const me = process.cpuUsage(me0);
    const meCores = (me.user + me.system) / 1e6 / wallS;
    return Math.round(Math.max(0, boxCores - serverCores - meCores) * 1000) / 1000;
  };
}

/**
 * ⭐ The quiet-box precheck (crowded-rooms D12): a timing run starts only on
 * a box whose 1-minute load is under 1.0 and that runs no other Saxonberg
 * server or vitest outside this process's own tree. Returns the reason the
 * box is NOT quiet, or null.
 */
export function quietBoxRefusal(ownServerPid: number | null): string | null {
  const load = boxLoad()[0];
  if (load !== undefined && load >= 1.0) return `1-minute load ${load} (needs < 1.0)`;
  const ancestors = new Set<number>();
  for (let pid = process.pid; pid > 1; ) {
    ancestors.add(pid);
    try {
      pid = Number(readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1]!.split(' ')[1]);
    } catch {
      break;
    }
  }
  const mine = (pid: number): boolean => {
    for (let p = pid; p > 1; ) {
      if (ancestors.has(p) || p === ownServerPid) return true;
      try {
        p = Number(readFileSync(`/proc/${p}/stat`, 'utf8').split(') ')[1]!.split(' ')[1]);
      } catch {
        return false;
      }
    }
    return false;
  };
  const foreign: string[] = [];
  for (const entry of readdirSync('/proc')) {
    const pid = Number(entry);
    if (!Number.isInteger(pid) || pid <= 1) continue;
    let cmd = '';
    try {
      cmd = readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' ');
    } catch {
      continue;
    }
    if (!/preload\.js|vitest/.test(cmd)) continue;
    if (mine(pid)) continue;
    foreign.push(`${pid} ${cmd.slice(0, 80)}`);
  }
  return foreign.length > 0 ? `other worlds or suites running: ${foreign.join('; ')}` : null;
}


/**
 * People arrive one at a time, the way they do (both crowds): `arrive(i)` for
 * each of `n`, with `gapMs` between one arrival and the next.
 */
async function arriveOneAtATime(
  n: number,
  gapMs: number,
  arrive: (i: number) => Promise<void>,
): Promise<void> {
  for (let i = 0; i < n; i++) {
    if (i > 0 && gapMs > 0) await new Promise((r) => setTimeout(r, gapMs));
    await arrive(i);
  }
}

// ─────────────────────────────────────────────────────────────────────────
// ⭐ The bench (data-capacity D1–D3): ordinary play through named go-live
// venues, counted with the server's own database counter (`/stats.db`).
// ─────────────────────────────────────────────────────────────────────────

/**
 * One venue of the bench, as `fixtures/venues.json` writes it: the commands a
 * fresh arrival types from the lounge to get there, what a person does there,
 * the stock its rail needs before the hour, and whether its people need money.
 */
export interface VenueRoute {
  name: string;
  place: string;
  way: WayStep[];
  acts: string[];
  /** Acts typed in order every `everyS` seconds, between the others (a round of drinks). */
  spaced?: { acts: string[]; everyS: number };
  /** Each player holds a newcomer's coin (the Arrival Note's), as a real arrival does. */
  coin?: boolean;
  stock?: Array<[string, number]>;
  fund?: boolean;
  /** The hours of the game day `[from, to)` the way works in (the person it asks is on shift). */
  hours?: [number, number];
}

/**
 * One step of a venue's way: a command, or — where where you stand decides
 * which way leads on (a crowded lounge seats arrivals in copies of itself) —
 * a step that tries alternatives. Each round types the first command in `try`
 * that is not refused, and the step is done when the answer (or a `look`
 * after it) contains `until`; `max` rounds without it is a refused way.
 *
 * `type` is a command worth waiting on: a refused one is typed again every
 * `everyS` seconds, `tries` times in all (a TPA terminal that a burst of
 * riders has drained recovers). `talk` is a conversation: `talk <whom>`, then
 * the first line on the wheel that contains `choose`; the whom `bartender` is
 * whoever `look` shows behind the bar.
 */
export type WayStep =
  | string
  | { try: string[]; until: string; max: number }
  | { type: string; tries: number; everyS: number }
  | { talk: string; choose: string };

/** The verbs a venue's way types — not counted as the venue's own business. */
function wayVerbs(v: VenueRoute): string[] {
  return v.way
    .flatMap((w) => (typeof w === 'string' ? [w] : 'try' in w ? w.try : 'type' in w ? [w.type] : ['talk']))
    .map((w) => w.split(' ')[0]!);
}

/** `fixtures/venues.json`. */
export interface VenueFile {
  pace: { minS: number; maxS: number };
  fundZorkmids: number;
  venues: Record<string, Omit<VenueRoute, 'name'>>;
}

/**
 * ⭐ How a bench hour is made ready (the owner, 2026-12-10: *stage them on
 * live*): a venue's rail stocked before anyone arrives, and the players who
 * need money funded once they have opened their accounts. In a test world the
 * founder does it ({@link founderStager}); on the live world the Prime Minister
 * types what the tool prints.
 */
export interface BenchStager {
  /** See that the game day is inside the venue's `hours`, before anyone arrives. */
  hours(venue: VenueRoute, hours: [number, number]): Promise<void>;
  stock(venue: VenueRoute): Promise<void>;
  /** Put a newcomer's coin in the player's hand. */
  coin(s: Session): Promise<void>;
  fund(handles: string[], zorkmids: number): Promise<void>;
}

/** p50/p95 of a verb's round trips, in ms, and how its envelopes came back. */
export interface ActCount {
  ok: number;
  refused: number;
  /** Command → the first refusal it met, in the game's words. */
  why?: Record<string, string>;
  /** Not answered within the bench's answer timeout: that player left. */
  unanswered?: number;
}

/** Cumulative `/stats.db`, as the server serves it. */
export interface DbStats {
  pool: { max: number; inUse: number; waiting: number; waited: number; waitMs: number; peakWaiting: number };
  roundTrips: number;
  ops: { n: number; ms: number };
  byOp: Record<string, { n: number; ms: number }>;
}

/** What one bench run measured — the report's `json` block (D3). */
export interface BenchRecord {
  at: string;
  where: string;
  tier: string;
  region: string;
  staged: string;
  seed: number;
  players: number;
  minutes: number;
  venues: string[];
  /** Seconds of play counted: arrivals and acts, the staging pause excluded. */
  seconds: number;
  commands: number;
  roundTrips: number;
  ops: { n: number; ms: number };
  /** `<op> <collection>` → round trips during the counted seconds. */
  byOp: Record<string, number>;
  /** Bytes (data + indexes) before the first arrival, and the growth. */
  storage: { usedBefore: number; total: number; byCollection: Record<string, number> } | null;
  /** verb → its round trips; `look:solo` is one player alone, the baseline. */
  response: Record<string, Timing>;
  pool: { max: number; waited: number; waitMs: number; peakDemand: number; meanDemand: number; p95Demand: number };
  loop: LoopRead;
  /** venue → verb → envelopes. */
  acts: Record<string, Record<string, ActCount>>;
  /**
   * venue → why nobody played there: its way, its stock or its money was
   * refused, or nobody did anything but look. The other venues' players took
   * its places, so the numbers are not a full run's.
   */
  refused?: Record<string, string>;
  /** venue → the bots' handles (a restart step signs the same people back in). */
  handles: Record<string, string[]>;
}

/** What `runVenueCrowd` may be told. */
export interface VenueCrowdOptions {
  players: number;
  minutes: number;
  venues: VenueRoute[];
  pace: { minS: number; maxS: number };
  fundZorkmids: number;
  stager: BenchStager;
  seed?: number;
  /** Seconds between arrivals (under automod's new-account breaker). */
  arrivalGapS?: number;
  /** Seconds a command may go unanswered before its player leaves (default 120). */
  answerTimeoutS?: number;
  /** Per-collection storage, read before the first arrival and after the last act. */
  storage?: () => Promise<Record<string, number>>;
  /** Labels the record: where, the tier, the region, how it was staged. */
  label?: { where?: string; tier?: string; region?: string; staged?: string };
  /**
   * ⚠ A planted regression (drive step 3): this command (or several, parted by
   * `;`) is typed after every act and NOT counted as a command — the hidden extra reads a build that made
   * play cost more would add. Never set outside the drive.
   */
  plant?: string;
}

/** A refused way or a venue where nothing but `look` succeeded (P3). */
export class BenchVenueError extends Error {}

/** mulberry32: a bench's pace is seeded, never drawn (uncertainty.md). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function dbStats(): Promise<DbStats> {
  const res = await fetch(`${SERVER_URL()}/stats`);
  if (!res.ok) throw new Error(`bench: /stats answered ${res.status} at ${SERVER_URL()}`);
  const body = (await res.json()) as { db?: DbStats };
  if (!body.db) throw new Error(`bench: /stats at ${SERVER_URL()} has no db counter`);
  return body.db;
}

/** b − a for the cumulative counters, over one counted window. */
function dbDelta(a: DbStats, b: DbStats): { roundTrips: number; ops: { n: number; ms: number }; waited: number; waitMs: number; byOp: Record<string, number> } {
  const byOp: Record<string, number> = {};
  for (const [k, v] of Object.entries(b.byOp)) {
    const n = v.n - (a.byOp[k]?.n ?? 0);
    if (n > 0) byOp[k] = n;
  }
  return {
    roundTrips: b.roundTrips - a.roundTrips,
    ops: { n: b.ops.n - a.ops.n, ms: b.ops.ms - a.ops.ms },
    waited: b.pool.waited - a.pool.waited,
    waitMs: b.pool.waitMs - a.pool.waitMs,
    byOp,
  };
}

/** Pool demand (`inUse + waiting`), read once a second until stopped. */
function samplePool(): () => { peak: number; mean: number; p95: number } {
  const seen: number[] = [];
  let running = true;
  void (async () => {
    while (running) {
      const db = await dbStats().catch(() => null);
      if (db) seen.push(db.pool.inUse + db.pool.waiting);
      await new Promise((r) => setTimeout(r, 1_000));
    }
  })();
  return () => {
    running = false;
    const sorted = [...seen].sort((x, y) => x - y);
    const mean = seen.reduce((x, y) => x + y, 0) / Math.max(1, seen.length);
    return {
      peak: sorted[sorted.length - 1] ?? 0,
      mean: Math.round(mean * 100) / 100,
      p95: sorted[Math.max(0, Math.ceil(0.95 * sorted.length) - 1)] ?? 0,
    };
  };
}

/** The last word a stranger's `look` gives whoever is behind the bar. */
function bartenderWord(look: string): string {
  const here = /Here: (.*?)(?:── |$)/.exec(look)?.[1] ?? '';
  const m = /(?:^|, |and )(?:an? )?([^,]*?), behind the bar/.exec(here);
  return (m?.[1] ?? '').trim().split(/\s+/).pop() ?? '';
}

/** Answer the next choice wheel with the first line that contains `want`. */
async function chooseLine(s: Session, want: string): Promise<void> {
  type Choice = { label?: string; response?: string };
  type Body = { promptId?: string; outcome?: { notes?: Array<{ kind?: string; choices?: Choice[] }> } };
  for (let i = 0; i < 5; i++) {
    const p = (await s.awaitPrompt(15_000)) as unknown as Body & { payload?: Body };
    const body = p.payload?.promptId ? p.payload : p;
    const choices = body.outcome?.notes?.find((n) => n.kind === 'prompt-choice')?.choices ?? [];
    if (choices.length === 0) continue;
    const pick = choices.find((c) => c.label?.includes(want));
    if (!pick) throw new Error(`no line "${want}" among ${JSON.stringify(choices.map((c) => c.label))}`);
    s.answerPrompt(body.promptId!, pick.response ?? '');
    return;
  }
  throw new Error('no choice wheel came');
}

/** A refusal's reason, for a way step that failed. */
function why(r: CommandResult): string {
  const n = r.notes[0] as { kind: string; reason?: unknown } | undefined;
  return n ? String(n.reason ?? n.kind) : 'no reason given';
}

/**
 * ⭐ The bench's crowd (D2): players arrive in the lounge one at a time, walk
 * to their venue by typing its way, and — once the stager has funded whoever
 * needs money — each types one act every `pace` seconds until the minutes are
 * up: `look`, `say`, then the venue's acts in turn. Every envelope is counted
 * by venue and verb; the database counter is read around the counted time.
 *
 * ⭐ A venue that is refused — its stock, a step of its way, its money, or
 * nobody there did anything but look — is named in the record's `refused` and
 * the run goes on without it: its players leave, and the arrivals left go to
 * the venues still open. The caller decides what a partial run is worth.
 *
 * @throws {BenchVenueError} when no venue is left — a bench that measured
 *   people standing still is not reported.
 */
export async function runVenueCrowd(opts: VenueCrowdOptions): Promise<BenchRecord> {
  const seed = opts.seed ?? Date.now() % 2 ** 31;
  const rand = seeded(seed);
  const gap = (opts.arrivalGapS ?? 5) * 1000;
  const answer = { timeoutMs: (opts.answerTimeoutS ?? 120) * 1000 };
  const venues = opts.venues;
  if (venues.length === 0) throw new BenchVenueError('bench: no venues named');
  const usedBefore = opts.storage ? await opts.storage() : null;
  const refused: Record<string, string> = {};
  const isOpen = (v: VenueRoute): boolean => refused[v.name] === undefined;
  let players: Array<{ s: Session; venue: VenueRoute; n: number }> = [];
  const handles: Record<string, string[]> = Object.fromEntries(venues.map((v) => [v.name, []]));
  /** Name the venue refused and send its players home; the last one ends the run. */
  const close = (venue: VenueRoute, e: unknown): void => {
    if (!(e instanceof BenchVenueError)) throw e;
    if (isOpen(venue)) {
      refused[venue.name] = e.message;
      console.error(e.message);
    }
    for (const p of players) if (p.venue === venue) p.s.close();
    players = players.filter((p) => p.venue !== venue);
    if (!venues.some(isOpen)) throw new BenchVenueError(Object.values(refused).join('\n'));
  };
  for (const v of venues) {
    try {
      if (v.hours) await opts.stager.hours(v, v.hours);
      if (v.stock?.length) await opts.stager.stock(v);
    } catch (e) {
      close(v, e);
    }
  }

  const acts: BenchRecord['acts'] = {};
  const times: Record<string, number[]> = {};
  const count = (venue: string, verb: string, ok: boolean, ms: number): void => {
    const row = ((acts[venue] ??= {})[verb] ??= { ok: 0, refused: 0 });
    if (ok) row.ok++;
    else row.refused++;
    (times[verb] ??= []).push(ms);
  };
  let commands = 0;
  /**
   * One act. ⚠ A command the server does not answer within the harness's
   * frame timeout is counted `unanswered`, and that player LEAVES (returns
   * null): correlation is by order on a socket, so a late answer would be read
   * as the next command's. On a loaded box this is the response wall arriving,
   * which is what a bench is for — not a crash.
   */
  const type = async (p: { s: Session; venue: VenueRoute }, text: string): Promise<boolean | null> => {
    const start = performance.now();
    const verb = text.split(' ')[0]!;
    let r: CommandResult;
    try {
      r = await p.s.cmd(text, answer);
    } catch (e) {
      if (!/no dispatch-response/.test((e as Error).message)) throw e;
      commands++;
      const row = ((acts[p.venue.name] ??= {})[verb] ??= { ok: 0, refused: 0 });
      row.unanswered = (row.unanswered ?? 0) + 1;
      return null;
    }
    commands++;
    const ok = r.status === 'ok';
    count(p.venue.name, verb, ok, performance.now() - start);
    if (!ok) {
      const row = acts[p.venue.name]![verb]!;
      if (row.why?.[text] === undefined) {
        const said = (await r.said()).replace(/\s+/g, ' ').trim().slice(0, 200);
        // A verb that is not understood is a player who is not where the venue is: say where.
        const where = why(r) === 'unknown-verb' ? ` · standing in: ${(await (await p.s.cmd('look', answer)).said()).replace(/\s+/g, ' ').trim().slice(0, 160)}` : '';
        (row.why ??= {})[text] = `${why(r)} — "${said}"${where}`;
      }
    }
    return ok;
  };

  // ── window 1: arrivals and ways ──
  const db0 = await dbStats();
  const t0 = performance.now();
  const stopLoop = sampleLoop();
  const stopPool = samplePool();
  try {
    /** One arrival: signs in, looks around, walks the venue's way. */
    const arrive = async (i: number, venue: VenueRoute): Promise<void> => {
      const s = await Session.open(uniqueHandle(`bench-${venue.name}`));
      const p = { s, venue, n: 0 };
      players.push(p);
      handles[venue.name]!.push(s.handle);
      if (i === 0) {
        // The solo baseline the response wall needs (D3): one player, alone.
        const solo: number[] = [];
        for (let k = 0; k < 5; k++) {
          const start = performance.now();
          await s.cmd('look', answer);
          commands++;
          solo.push(performance.now() - start);
        }
        times['look:solo'] = solo;
      }
      // ⭐ Every bot looks around first, as a person does on arrival. On the
      // live box a way typed the instant the character was made was refused
      // (the bar's gate; the network fell through to casting) — the body was
      // not settled yet (2026-12-11, the first live bench).
      if (i > 0) {
        const start = performance.now();
        const r = await s.cmd('look', answer);
        commands++;
        count(venue.name, 'look', r.status === 'ok', performance.now() - start);
      }
      if (venue.coin) {
        await opts.stager.coin(s).catch((e: Error) => {
          throw new BenchVenueError(`bench: a player for ${venue.name} was refused a newcomer's coin: ${e.message}`);
        });
      }
      const typeWay = async (step: string): Promise<CommandResult> => {
        const start = performance.now();
        const r = await s.cmd(step, answer);
        commands++;
        count(venue.name, step.split(' ')[0]!, r.status === 'ok', performance.now() - start);
        return r;
      };
      const flat = async (r: CommandResult): Promise<string> => (await r.said()).replace(/\s+/g, ' ').trim();
      for (const step of venue.way) {
        if (typeof step === 'string' || 'type' in step) {
          const { type: text, tries, everyS } = typeof step === 'string' ? { type: step, tries: 1, everyS: 0 } : step;
          let r = await typeWay(text);
          for (let n = 1; n < tries && r.status !== 'ok'; n++) {
            await new Promise((go) => setTimeout(go, everyS * 1000));
            r = await typeWay(text);
          }
          if (r.status !== 'ok') {
            throw new BenchVenueError(`bench: the way to ${venue.name} was refused at \`${text}\`${tries > 1 ? ` (${tries} times)` : ''}: ${why(r)} — "${(await flat(r)).slice(0, 300)}"`);
          }
          continue;
        }
        if ('talk' in step) {
          let whom = step.talk;
          if (whom === 'bartender') {
            // The rail is empty for a minute now and then (a shift changes hands,
            // a bartender steps out): a person waits and looks again.
            whom = bartenderWord(await flat(await typeWay('look')));
            for (let n = 0; n < 12 && !whom; n++) {
              await new Promise((go) => setTimeout(go, 15_000));
              whom = bartenderWord(await flat(await typeWay('look')));
            }
          }
          if (!whom) throw new BenchVenueError(`bench: the way to ${venue.name} found nobody behind the bar to ask`);
          let r = await typeWay(`talk ${whom}`);
          // Somebody else has their ear: wait for them to be done.
          for (let n = 0; n < 12 && r.status !== 'ok'; n++) {
            await new Promise((go) => setTimeout(go, 10_000));
            r = await typeWay(`talk ${whom}`);
          }
          if (r.status !== 'ok') {
            throw new BenchVenueError(`bench: the way to ${venue.name} was refused at \`talk ${whom}\`: ${why(r)} — "${(await flat(r)).slice(0, 300)}"`);
          }
          await chooseLine(s, step.choose).catch((e: Error) => {
            throw new BenchVenueError(`bench: the way to ${venue.name} was refused talking to ${whom}: ${e.message}`);
          });
          await s.listen(6_000); // what they do about it: fetch the owner, hand over a ticket
          continue;
        }
        let arrived = false;
        let last = '';
        for (let round = 0; round < step.max && !arrived; round++) {
          let moved: CommandResult | null = null;
          for (const alt of step.try) {
            const r = await typeWay(alt);
            if (r.status === 'ok') {
              moved = r;
              break;
            }
            last = `${alt}: ${why(r)} — "${(await flat(r)).slice(0, 200)}"`;
          }
          if (!moved) break;
          last = await flat(moved);
          arrived = last.includes(step.until);
          if (!arrived) {
            const looked = await typeWay('look');
            last = await flat(looked);
            arrived = last.includes(step.until);
          }
        }
        if (!arrived) {
          throw new BenchVenueError(`bench: the way to ${venue.name} never reached "${step.until}" in ${step.max} rounds of ${JSON.stringify(step.try)}; last: ${last.slice(0, 300)}`);
        }
      }
    };
    // ⭐ Whoever walks on goes before whoever stays: a full lounge seats the
    // next arrival in an overflow room with no way to the bar (#411).
    const order = Array.from({ length: opts.players }, (_, i) => venues[i % venues.length]!)
      .sort((a, b) => Number(b.way.length > 0) - Number(a.way.length > 0));
    const strikes: Record<string, number> = {};
    const seat = async (i: number): Promise<void> => {
      // ⭐ One player turned away leaves and another tries the same way; the
      // third closes the venue, and this place goes to the next one.
      for (;;) {
        const still = venues.filter(isOpen);
        const meant = order[i % order.length]!;
        const venue = isOpen(meant) ? meant : still[i % still.length]!;
        try {
          return await arrive(i, venue);
        } catch (thrown) {
          // A command nobody answered on the way in is that player's refusal, not the run's end.
          const e = /no dispatch-response/.test((thrown as Error).message)
            ? new BenchVenueError(`bench: a player on the way to ${venue.name} went unanswered: ${(thrown as Error).message}`)
            : thrown;
          if (e instanceof BenchVenueError && (strikes[venue.name] = (strikes[venue.name] ?? 0) + 1) < 3) {
            console.error(`${e.message} (that player left; another tries)`);
            const gone = players.filter((p) => p.venue === venue).pop();
            gone?.s.close();
            players = players.filter((p) => p !== gone);
            continue;
          }
          close(venue, e);
        }
      }
    };
    await arriveOneAtATime(opts.players, gap, seat);
    // A venue that closed late sent its players home: fill their places.
    while (players.length < opts.players) {
      const short = opts.players - players.length;
      await arriveOneAtATime(short, gap, seat);
    }
    const db1 = await dbStats();
    const t1 = performance.now();

    // ── the staging pause: not counted ──
    for (const v of venues.filter((x) => x.fund && isOpen(x))) {
      const needMoney = players.filter((p) => p.venue === v).map((p) => p.s.handle);
      await opts.stager.fund(needMoney, opts.fundZorkmids).catch((e: unknown) => close(v, e));
    }

    // ── window 2: play ──
    const db2 = await dbStats();
    const t2 = performance.now();
    const until = t2 + opts.minutes * 60_000;
    const playing = players.length;
    let left = 0;
    await Promise.all(
      players.map(async (p, i) => {
        const cycle = ['look', 'say', ...p.venue.acts];
        const spaced = p.venue.spaced;
        // The first round comes at a different moment for each player.
        let due = spaced ? t2 + rand() * spaced.everyS * 1000 : Infinity;
        const queue: string[] = [];
        while (performance.now() < until) {
          if (spaced && performance.now() >= due) {
            queue.push(...spaced.acts);
            due += spaced.everyS * 1000;
          }
          const next = queue.shift() ?? cycle[p.n++ % cycle.length]!;
          const text = next === 'say' ? `say ${p.venue.name} line ${p.n} from bench ${i}` : next;
          if ((await type(p, text)) === null) {
            left++;
            return;
          }
          for (const plant of opts.plant?.split(';') ?? []) {
            // The plant is an act too: unanswered, its player leaves (never a crash).
            const planted = await p.s.cmd(plant, answer).catch((e: Error) => {
              if (!/no dispatch-response/.test(e.message)) throw e;
              return null;
            });
            if (planted === null) {
              const row = ((acts[p.venue.name] ??= {})[plant.split(' ')[0]!] ??= { ok: 0, refused: 0 });
              row.unanswered = (row.unanswered ?? 0) + 1;
              left++;
              return;
            }
          }
          const waitMs = (opts.pace.minS + rand() * (opts.pace.maxS - opts.pace.minS)) * 1000;
          if (performance.now() + waitMs >= until) break;
          await new Promise((r) => setTimeout(r, waitMs));
        }
      }),
    );
    const db3 = await dbStats();
    const t3 = performance.now();
    const pool = stopPool();
    const loop = await stopLoop();
    if (left === players.length) throw new BenchVenueError(`bench: every player left on an unanswered command: ${JSON.stringify(acts)}`);

    for (const v of venues.filter(isOpen)) {
      const row = acts[v.name] ?? {};
      const doing = Object.entries(row).some(
        ([verb, c]) => verb !== 'look' && !wayVerbs(v).includes(verb) && c.ok > 0,
      );
      if (!doing) close(v, new BenchVenueError(`bench: nobody at ${v.name} did anything but look: ${JSON.stringify(row)}`));
    }

    // Let the last writes land before the storage read: recall frames flush
    // once a second and a sign-out saves the body (the drive's first runs read
    // growth before they had, and a 3-minute run's KB swung by half).
    if (opts.storage) {
      const settleUntil = performance.now() + 30_000;
      let quietSince = 0;
      while (performance.now() < settleUntil) {
        const db = await dbStats().catch(() => null);
        if (db && db.pool.inUse + db.pool.waiting === 0) {
          quietSince ||= performance.now();
          if (performance.now() - quietSince >= 3_000) break;
        } else quietSince = 0;
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    const after = opts.storage ? await opts.storage() : null;
    const a = dbDelta(db0, db1);
    const b = dbDelta(db2, db3);
    const byOp: Record<string, number> = { ...a.byOp };
    for (const [k, n] of Object.entries(b.byOp)) byOp[k] = (byOp[k] ?? 0) + n;
    let storage: BenchRecord['storage'] = null;
    if (usedBefore && after) {
      const byCollection: Record<string, number> = {};
      for (const [c, bytes] of Object.entries(after)) {
        const grown = bytes - (usedBefore[c] ?? 0);
        if (grown !== 0) byCollection[c] = grown;
      }
      storage = {
        usedBefore: Object.values(usedBefore).reduce((x, y) => x + y, 0),
        total: Object.values(byCollection).reduce((x, y) => x + y, 0),
        byCollection,
      };
    }
    const response: Record<string, Timing> = {};
    for (const [verb, v] of Object.entries(times)) response[verb] = timing(v);
    return {
      at: new Date().toISOString(),
      where: opts.label?.where ?? 'this worktree',
      tier: opts.label?.tier ?? 'M0',
      region: opts.label?.region ?? '?',
      staged: opts.label?.staged ?? 'unstaged',
      seed,
      players: playing,
      minutes: opts.minutes,
      venues: venues.map((v) => v.name),
      seconds: Math.round(((t1 - t0) + (t3 - t2)) / 100) / 10,
      commands,
      roundTrips: a.roundTrips + b.roundTrips,
      ops: { n: a.ops.n + b.ops.n, ms: a.ops.ms + b.ops.ms },
      byOp,
      storage,
      response,
      pool: {
        max: db3.pool.max,
        waited: a.waited + b.waited,
        waitMs: a.waitMs + b.waitMs,
        peakDemand: pool.peak,
        meanDemand: pool.mean,
        p95Demand: pool.p95,
      },
      loop,
      acts,
      ...(Object.keys(refused).length ? { refused } : {}),
      handles,
    };
  } finally {
    stopPool();
    await stopLoop();
    for (const p of players) p.s.close();
  }
}

/**
 * The test world's stager: the founder clones each venue's stock where it is
 * poured, and funds players through the reserve's recorded override — the same
 * two acts the Prime Minister types on the live world.
 */
export function founderStager(): BenchStager {
  return {
    async hours(_venue, [from, to]) {
      // ⚠ Only when it is outside them. Going to one exact hour skipped most of
      // a day on a world already past it, and every body then lived that day at
      // once: an 82 s stop, and a crowd nobody answered (2027-01-01).
      const hour = ((((await worldClockNow()) % 86_400) + 86_400) % 86_400) / 3600;
      if (hour >= from && hour < to) return;
      await advanceToHour(from);
      // …and a jump's backlog is not play: wait until the world answers promptly.
      for (let prompt = 0, n = 0; prompt < 5 && n < 120; n++) {
        const start = performance.now();
        await fetch(`${SERVER_URL()}/stats`).catch(() => null);
        prompt = performance.now() - start < 300 ? prompt + 1 : 0;
        await new Promise((go) => setTimeout(go, 5_000));
      }
    },
    async coin(s) {
      await arriveWithCoin(s);
    },
    async stock(venue) {
      const f = await Session.open('founder', { startLocation: venue.place });
      try {
        for (const [path, n] of venue.stock ?? []) {
          const r = await f.cmd(`clone ${path} --here${n > 1 ? ` --count ${n}` : ''}`);
          if (r.status !== 'ok') throw new BenchVenueError(`bench: stocking ${venue.name} with ${path} was refused: ${why(r)}`);
        }
      } finally {
        f.close();
      }
    },
    async fund(handles, zorkmids) {
      const f = await Session.open('founder');
      try {
        for (const h of handles) {
          const r = await f.cmd(`reserve override ${zorkmids} to ${h} "data-capacity bench"`);
          if (r.status !== 'ok') throw new BenchVenueError(`bench: funding ${h} was refused: ${why(r)}`);
        }
      } finally {
        f.close();
      }
    },
  };
}

/** The venues file, with the names asked for (all of them if none). */
export function benchVenues(file: VenueFile, names?: string[]): VenueRoute[] {
  const keys = names?.length ? names : Object.keys(file.venues);
  return keys.map((name) => {
    const v = file.venues[name];
    if (!v) throw new BenchVenueError(`bench: no venue named ${name} (known: ${Object.keys(file.venues).join(', ')})`);
    return { name, ...v };
  });
}

/** `fixtures/tiers.json`: each Atlas tier's published caps. */
export interface TierTable {
  tiers: Record<string, { opsPerS: number | null; storageMB: number }>;
}

/** The walls (D3): the player count at which each limit arrives, at the run's ratios. */
export interface Walls {
  /** Round trips a player-second. */
  r: number;
  /** Bytes a player-hour (null: storage was not read). */
  g: number | null;
  /** Mean ms a round trip holds a connection. */
  t: number;
  /** The measured burst: p95 demand over mean demand (1 when demand never rose). */
  burst: number;
  pool: number;
  /** The pool wall at 2 ms a round trip: what caching and nearness are worth. */
  poolAt2ms: number;
  opsCap: Record<string, number>;
  /** `look`'s p95 passes 2 s at this many players; `> P` when it was not approached. */
  response: { players: number; approached: boolean; solo: number; crowd: number };
  storage: { playerHours: number; usedBefore: number; tierMB: number } | null;
  nextLever: string;
}

/**
 * ⭐ The walls, a pure function of a record and the tier table (D3) — so the
 * drive recomputes the report's own numbers, and a planted cap moves them.
 */
export function benchWalls(rec: BenchRecord, tiers: TierTable): Walls {
  const P = rec.players;
  const T = rec.seconds;
  const r = rec.roundTrips / (P * T);
  const g = rec.storage ? rec.storage.total / ((P * T) / 3600) : null;
  const t = rec.ops.n > 0 ? Math.max(0.001, (rec.ops.ms - rec.pool.waitMs) / rec.ops.n) : 0.001;
  const burst = rec.pool.meanDemand > 0 ? Math.max(1, rec.pool.p95Demand / rec.pool.meanDemand) : 1;
  const poolWall = (tMs: number): number => rec.pool.max / (r * (tMs / 1000) * burst);
  const opsCap: Record<string, number> = {};
  for (const [name, tier] of Object.entries(tiers.tiers)) if (tier.opsPerS) opsCap[name] = tier.opsPerS / r;
  const solo = rec.response['look:solo']?.p95 ?? 0;
  const crowd = rec.response.look?.p95 ?? 0;
  let responseWall: number;
  let approached = true;
  if (solo >= 2000) responseWall = 1;
  else if (crowd <= solo) {
    responseWall = P;
    approached = false;
  } else responseWall = 1 + ((2000 - solo) * (P - 1)) / (crowd - solo);
  const tier = tiers.tiers[rec.tier];
  const storage =
    rec.storage && g && g > 0 && tier
      ? { playerHours: (tier.storageMB * 1024 * 1024 - rec.storage.usedBefore) / g, usedBefore: rec.storage.usedBefore, tierMB: tier.storageMB }
      : null;
  const walls: Array<[string, number]> = [
    ['pool', poolWall(t)],
    ['ops', opsCap[rec.tier] ?? Infinity],
    ['response', approached ? responseWall : Infinity],
    ['storage', storage ? storage.playerHours : Infinity],
  ];
  walls.sort((a, b) => a[1] - b[1]);
  // The slate's § 5 lever names, verbatim. ⚠ "Put the database next to the box"
  // is not offered: the cluster is already in the box's region (W0, 2026-12-10).
  const top = Object.entries(rec.byOp).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
  const writes = top.filter((k) => /^(save|insert|update|upsert|delete|replace|bulk)/i.test(k)).length;
  const lever: Record<string, string> = {
    pool: 'cache hot reads',
    ops: 'cache hot reads',
    response: writes > top.length / 2 ? 'batch the writes that can wait' : 'debounce the rest',
    storage: 'retention of ephemeral growth',
  };
  return {
    r,
    g,
    t,
    burst,
    pool: poolWall(t),
    poolAt2ms: poolWall(2),
    opsCap,
    response: { players: responseWall, approached, solo, crowd },
    storage,
    nextLever: lever[walls[0]![0]]!,
  };
}

const fmt = (n: number): string => Math.round(n).toLocaleString('en-US');
const bytes = (n: number): string =>
  n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : n >= 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;
const secs = (ms: number): string => (ms / 1000).toFixed(1);

/** The report a person reads (the requirements' transcript), from a record. */
export function formatBenchReport(rec: BenchRecord, tiers: TierTable, recorded: string, budgetLine: string): string {
  const w = benchWalls(rec, tiers);
  const P = rec.players;
  const at = rec.at.slice(0, 16).replace('T', ' ');
  const lines: string[] = [];
  lines.push(`bench ${at} · ${rec.where} · Atlas ${rec.tier} (${rec.region}) · ${P} players · ${rec.minutes} min · ${rec.venues.join(', ')} · ${rec.staged}`);
  for (const said of Object.values(rec.refused ?? {})) lines.push(`  ⚠ REFUSED       ${said.replace(/^bench: /, '')}`);
  lines.push(`  commands        ${fmt(rec.commands)}   (${(rec.commands / P / (rec.seconds / 60)).toFixed(1)} a player-minute)`);
  lines.push(`  db operations   ${fmt(rec.roundTrips)}   ${(rec.roundTrips / Math.max(1, rec.commands)).toFixed(1)} a command · ${w.r.toFixed(2)} a player-second`);
  if (rec.storage) {
    const parts = Object.entries(rec.storage.byCollection).sort((a, b) => b[1] - a[1]);
    const shown = parts.slice(0, 3).map(([c, n]) => `${c} ${bytes(n)}`);
    const rest = parts.slice(3).reduce((x, [, n]) => x + n, 0);
    if (rest) shown.push(`other ${bytes(rest)}`);
    lines.push(`  growth          ${bytes(rec.storage.total)}   ${bytes(w.g ?? 0)} a player-hour   (${shown.join(' · ')})`);
  } else lines.push('  growth          not read (no database access from here)');
  const verbs = ['look', 'say', ...Object.keys(rec.response).filter((v) => !['look', 'say', 'look:solo', 'go', 'teleport', 'talk'].includes(v))];
  lines.push(`  response p50/p95   ${verbs.filter((v) => rec.response[v]).map((v) => `${v} ${secs(rec.response[v]!.p50)}/${secs(rec.response[v]!.p95)} s`).join(' · ')}`);
  const unanswered = Object.values(rec.acts).flatMap((row) => Object.entries(row)).filter(([, c]) => c.unanswered);
  if (unanswered.length) {
    const n = unanswered.reduce((x, [, c]) => x + (c.unanswered ?? 0), 0);
    lines.push(`  unanswered      ${n} past the answer timeout (${unanswered.map(([v, c]) => `${v} ${c.unanswered}`).join(' · ')}) — those players left`);
  }
  for (const [venue, row] of Object.entries(rec.acts)) {
    for (const [verb, c] of Object.entries(row)) {
      // An act refused more often than it is done is not the play it stands for.
      if (!c.why || c.refused <= c.ok) continue;
      for (const [text, said] of Object.entries(c.why)) lines.push(`  ⚠ mostly refused  ${venue}: ${verb} ${c.refused} of ${c.refused + c.ok} · \`${text}\` ${said}`);
    }
  }
  lines.push(`  pool waits      ${fmt(rec.pool.waited)} (peak ${rec.pool.peakDemand} in demand at ${rec.pool.max})`);
  lines.push(`  server loop     max stall ${rec.loop.max} ms`);
  lines.push('walls (at these ratios)');
  lines.push(`  connection pool   ~${fmt(w.pool)} players   (${rec.pool.max} connections, ${w.r.toFixed(2)} ops/player-s, ~${w.t.toFixed(0)} ms a round trip, burst ×${w.burst.toFixed(1)})`);
  for (const [name, n] of Object.entries(w.opsCap)) {
    lines.push(`  ${`${name} ops cap`.padEnd(17)} ~${fmt(n)} players  (${tiers.tiers[name]!.opsPerS} ops/s)`);
  }
  lines.push(
    w.response.approached
      ? `  response          ~${fmt(w.response.players)} players   (look p95 passes 2 s; ${secs(w.response.solo)} s alone, ${secs(w.response.crowd)} s with ${P})`
      : `  response          > ${P} players   (look p95 ${secs(w.response.crowd)} s with ${P}, ${secs(w.response.solo)} s alone: not approached)`,
  );
  if (w.storage) {
    lines.push(`  storage (${w.storage.tierMB} MB)  ~${fmt(w.storage.playerHours)} player-hours   (${bytes(w.storage.usedBefore)} used)`);
  }
  lines.push(`next lever: ${w.nextLever} (the pool wall moves to ~${fmt(w.poolAt2ms)} at 2 ms)`);
  lines.push(`recorded: ${recorded} · ${budgetLine}`);
  return lines.join('\n');
}

/** A report file: the transcript in a code block, then the record (D3). */
export function benchReportFile(rec: BenchRecord, text: string): string {
  return `# Bench ${rec.at.slice(0, 10)}\n\n\`\`\`\n${text}\n\`\`\`\n\n\`\`\`json\n${JSON.stringify(rec, null, 2)}\n\`\`\`\n`;
}

/** The record a report file carries. @throws if the file has no record. */
export function readBenchReport(file: string): BenchRecord {
  const m = /```json\n([\s\S]*?)\n```/.exec(file);
  if (!m) throw new Error('bench: the report has no ```json record block');
  return JSON.parse(m[1]!) as BenchRecord;
}

/** The budget's verdict (D4): this run's ratios against the budget's. */
export interface BudgetVerdict {
  opsBefore: number;
  opsNow: number;
  opsPct: number;
  kbBefore: number | null;
  kbNow: number | null;
  kbPct: number | null;
  limitPct: number;
  over: boolean;
  /** `<op> <collection>` → the rise in round trips, per command, scaled to this run's commands. */
  movers: Array<[string, number]>;
}

/** Compare a run with the budget's record, in ratios (D4). */
export function budgetVerdict(now: BenchRecord, budget: BenchRecord, tiers: TierTable, limitPct: number): BudgetVerdict {
  const a = benchWalls(budget, tiers);
  const b = benchWalls(now, tiers);
  const pct = (x: number, y: number): number => (y / x - 1) * 100;
  // ⚠ A budget with no round trips cannot be compared with (P3: say so, never
  // pass a NaN). Growth that is zero or negative (the store compacted under the
  // run) is not a baseline either: that ratio is reported as not compared.
  if (!(a.r > 0)) throw new BenchVenueError(`bench: the budget's record has no round trips to compare with (${budget.at})`);
  const kbBefore = a.g !== null && a.g > 0 ? a.g / 1024 : null;
  const kbNow = b.g === null ? null : b.g / 1024;
  const opsPct = pct(a.r, b.r);
  const kbPct = kbBefore !== null && kbNow !== null ? pct(kbBefore, kbNow) : null;
  const perCommand = (rec: BenchRecord, k: string): number => (rec.byOp[k] ?? 0) / Math.max(1, rec.commands);
  const keys = new Set([...Object.keys(now.byOp), ...Object.keys(budget.byOp)]);
  const movers = [...keys]
    .map((k): [string, number] => [k, (perCommand(now, k) - perCommand(budget, k)) * now.commands])
    .filter(([, n]) => n > 0)
    .sort((x, y) => y[1] - x[1])
    .slice(0, 3);
  return {
    opsBefore: a.r,
    opsNow: b.r,
    opsPct,
    kbBefore,
    kbNow,
    kbPct,
    limitPct,
    over: opsPct > limitPct || (kbPct !== null && kbPct > limitPct),
    movers,
  };
}

/** The budget's lines (the requirements' transcript); the shell adds the issue line. */
export function formatBudget(v: BudgetVerdict): string {
  const signed = (n: number): string => `${n >= 0 ? '+' : ''}${Math.round(n)} %`;
  const mark = (n: number | null): string => (n !== null && n > v.limitPct ? `✗ over the ${v.limitPct} % limit` : '✓');
  const lines = [
    `budget  ops a player-second ${v.opsBefore.toFixed(2)} → ${v.opsNow.toFixed(2)} (${signed(v.opsPct)}) ${mark(v.opsPct)}`,
    v.kbPct === null
      ? '        KB a player-hour    not compared (growth was not read, or the budget grew nothing)'
      : `        KB a player-hour    ${Math.round(v.kbBefore!)} → ${Math.round(v.kbNow!)} (${signed(v.kbPct)}) ${mark(v.kbPct)}`,
  ];
  if (v.over) lines.push(`top movers: ${v.movers.map(([k, n]) => `${k} +${fmt(n)}`).join(' · ') || 'none rose per command'}`);
  return lines.join('\n');
}
