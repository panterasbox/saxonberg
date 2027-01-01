/**
 * What is actually installed in the world the suite is talking to.
 *
 * A file declares the packs its flow needs (`declareFile({ packs })`)
 * and the harness checks them before the first session opens, so a
 * flow that would have exercised NOTHING because its trade is absent
 * fails immediately and says which pack is missing — rather than
 * failing twenty commands later on "I don't understand 'ret'".
 *
 * ⚠⚠ **There is no pack-roster read an ordinary player can make**, and
 * this build does not add one. `pack status` is restricted to the
 * executive (`requiresPackInstaller`), and no HTTP route lists packs.
 * Inventing an endpoint would be the engine change the requirements
 * rule out ("nothing about the engine changes"), so the check reads the
 * best evidence available and SAYS WHICH:
 *
 *   1. `WIRE_PACKS` — an explicit list. The operator's own assertion,
 *      and what owned boot sets from the `SAXONBERG_PACKS` it used.
 *   2. `WIRE_SERVER_LOG` — the booted server's log, parsed for the
 *      installer's own `PackApi: '<id>' installed` lines. **This is a
 *      true read of the world**, and owned boot always has one.
 *   3. The workspace roster — every `@saxonberg/content-*` dependency
 *      in the root `package.json`, which is what a default boot
 *      installs. INFERRED, and any failure message says so.
 *
 * Tier 3 can be wrong in exactly one direction: it can believe a pack
 * is present when the attached server booted with a narrowed
 * `SAXONBERG_PACKS`. That misses a check; it never invents a failure.
 */

import { readFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'fs';
import { spawnSync } from 'child_process';
import {
  WIRE_ARCHIVE_DIR,
  WIRE_ARCHIVE_ENV,
  WIRE_ARCHIVE_HANDS,
  WIRE_ARCHIVE_OFFBOX,
  WIRE_ARCHIVE_ROOT,
  bootOwnedWorld,
  describeStop,
  databaseRefusal,
  listenerPid,
  killWorldNow,
  stopWorldWithin,
  WIRE_PORT,
  WIRE_LOG,
  WIRE_STOP_GRACE,
  WIRE_STATE_ROOT,
  type TimedStop,
} from '../runner/boot';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { allFiles, currentFile } from './registry';
import { SERVER_URL, noteClockJump, type Session } from './session';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..', '..', '..');

type Source = 'declared' | 'boot log' | 'workspace (inferred)';

let cached: { packs: Set<string>; source: Source } | null = null;

function fromWorkspace(): Set<string> {
  const raw = readFileSync(join(REPO_ROOT, 'package.json'), 'utf8');
  const pkg = JSON.parse(raw) as { dependencies?: Record<string, string> };
  const ids = Object.keys(pkg.dependencies ?? {})
    .filter((n) => n.startsWith('@saxonberg/content-'))
    .map((n) => n.slice('@saxonberg/content-'.length));
  return new Set(ids);
}

function fromBootLog(path: string): Set<string> | null {
  if (!existsSync(path)) return null;
  const text = readFileSync(path, 'utf8');
  const ids = [...text.matchAll(/PackApi: '([^']+)' installed/g)].map(
    (m) => m[1]!
  );
  return ids.length > 0 ? new Set(ids) : null;
}

/** The installed pack set, and where the answer came from. */
export function installedPacks(): { packs: Set<string>; source: Source } {
  if (cached) return cached;
  const declared = process.env.WIRE_PACKS;
  if (declared && declared.trim()) {
    cached = {
      packs: new Set(declared.split(',').map((s) => s.trim()).filter(Boolean)),
      source: 'declared',
    };
    return cached;
  }
  const logPath = process.env.WIRE_SERVER_LOG;
  if (logPath) {
    const fromLog = fromBootLog(resolve(REPO_ROOT, logPath));
    if (fromLog) {
      cached = { packs: fromLog, source: 'boot log' };
      return cached;
    }
  }
  cached = { packs: fromWorkspace(), source: 'workspace (inferred)' };
  return cached;
}

/**
 * Fail the running file if a pack it declared is absent. Called by
 * `Session.open`, so no file can skip it by forgetting.
 */
export async function assertPacksPresent(): Promise<void> {
  const rec = currentFile();
  if (!rec || rec.packs.length === 0) return;
  const { packs, source } = installedPacks();
  const missing = rec.packs.filter((p) => !packs.has(p));
  if (missing.length === 0) return;
  throw new Error(
    `wire: ${rec.file} needs pack(s) [${missing.join(', ')}] and the ` +
      `world does not have them (read from: ${source}). ` +
      (source === 'workspace (inferred)'
        ? `⚠ That reading is inferred from the workspace, not read off ` +
          `the world — set WIRE_PACKS to assert the truth. `
        : '') +
      `Boot with those packs, or fix the file's packs: declaration.`
  );
}

/**
 * ⭐ The booted server's log as text — what an AUTHOR reads at install (the
 * installer's refusal lines: paths drive 19). Owned and kept worlds only;
 * empty when the run attached to a world it has no log for.
 */
export function serverLog(): string {
  const path = process.env.WIRE_SERVER_LOG ? resolve(REPO_ROOT, process.env.WIRE_SERVER_LOG) : WIRE_LOG;
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

/** Every pack any declared file asked for — used by the run report. */
export function declaredPacks(): string[] {
  const all = new Set<string>();
  for (const f of allFiles()) for (const p of f.packs) all.add(p);
  return [...all].sort();
}

/**
 * ⭐ Did the suite BOOT this world, or merely attach to one?
 *
 * Only a world the suite booted is a test fixture
 * (`SAXONBERG_TEST_WORLD` — see `runner/boot.ts`), and only in such a
 * world do `@TestOnly` Api statics exist. The one that matters today is
 * `WorldClockApi.advance`: in an attached world — somebody's dev server
 * — the static is deleted from the class, and a checkpoint that jumps
 * the clock must skip rather than fail. It would otherwise age every
 * reconcile-on-read system in a world the operator is playing in.
 *
 * Set by `globalSetup` before the workers spawn. A file gates a
 * clock-dependent checkpoint with `it.skipIf(!isOwnedTestWorld())`.
 */
export function isOwnedTestWorld(): boolean {
  return process.env.WIRE_TEST_WORLD === '1';
}

/* ──────────────────────── the clock ──────────────────────── */

/**
 * POST to a test-only route, retried ONCE on a connection reset: a kept-alive
 * socket the server had already closed is reset before the request is read
 * (run 31: `fetch failed` / ECONNRESET on a clock read, the server healthy).
 */
async function postTestRoute(path: string, body: unknown): Promise<Response> {
  const send = (): Promise<Response> =>
    fetch(`${SERVER_URL()}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  try {
    return await send();
  } catch (err) {
    const code = (err as { cause?: { code?: string } }).cause?.code;
    if (code !== 'ECONNRESET' && code !== 'UND_ERR_SOCKET') throw err;
    return send();
  }
}

/**
 * ⭐⭐ **Move world-time, from OUTSIDE the fiction.**
 *
 * A game day takes real hours (`WorldClockApi.DEFAULT_SCALE`), so nothing
 * a seasonal system does is observable to a test that finishes. This posts to
 * `/auth/test-clock`, a route mounted only when `AUTH_MODE === 'test'`
 * and backed by `TestHooks.advanceClock`.
 *
 * ⛔ **Not an `eval`, and that is the whole point.** The taps build
 * first reached for `WorldClockApi` on the sandbox allowlist, which was
 * a category error twice over: it dressed scaffolding as an in-world
 * authoring act, and it could not work anyway — an `eval` always runs
 * inside a sandbox boundary (a quarantined circle, or a parcel-bound
 * jurisdiction), and a GLOBAL clock jump is the one thing a bounded
 * context must not do. It failed for three review rounds while the
 * drive reported 15/15, because the throw landed as neither a note nor
 * matching prose.
 *
 * ⭐ Returns the game-seconds either side of the jump, so a caller
 * asserts the clock MOVED rather than trusting a 200.
 *
 * @throws if the world refuses — the server's own message, not a bare
 *   status, because that message is the diagnosis.
 */
export async function advanceWorldClock(
  duration: string
): Promise<{ before: number; after: number }> {
  // ⭐ (#137) A soak jump goes a step at a time. The world
  // drains every schedule in the skipped interval synchronously, so one
  // 30–60 day jump held the event loop until the client's header timeout
  // ended it as `fetch failed`, and every later step ran on a half-advanced
  // world. A step per request settles (`whenQuiet`) between steps; the
  // schedules fire in the same order either way.
  // ⭐ (sweep-1) …and a LIVED jump goes a quarter-day at a time: a full
  // water bar empties in about eleven game hours, so no top-up before a
  // day-long jump keeps a body through it (field-population: the hand died
  // of thirst three days after its last drink, at 10 % floors).
  const total = durationSecondsOf(duration);
  const soak = process.env.WIRE_SOAK === '1';
  if (total !== null && total > LIVED_STEP_S && soak) {
    let first: number | null = null;
    let last = { before: 0, after: 0 };
    for (let left = total; left > 0; left -= LIVED_STEP_S) {
      last = await livedJump(Math.min(left, LIVED_STEP_S));
      first ??= last.before;
    }
    return { before: first ?? last.before, after: last.after };
  }
  if (!soak) return advanceWorldClockOnce(duration);
  return total === null ? livedJump(duration) : livedJump(total);
}

/**
 * ⭐⭐ **A soak jump is LIVED by whoever the drive has open (#296).** A soak
 * drive stands its player through days of jumped clock, and a body that
 * never drinks dies of thirst at 61 game hours: the shade cluster —
 * field-population, dairy, sugar, paint, potash, tropes — passed its first
 * step and ran every later one as a shade (`Your hand passes through it.`),
 * with nothing anywhere saying why.
 *
 * So, around every soak jump, for every session in the world:
 *  - **before**, a reserve that would not last the jump is topped up
 *    (`/auth/test-nourish` with a per-reserve `floor`, {@link keepAliveFloors})
 *    — the meals a person living through those hours would have taken,
 *    and no more: a reserve the drive keeps low on purpose above the floor
 *    (the mind soak's field rations) is left as it is. Never warmth,
 *    drying or tending: those stay {@link nourish}'s, asked for by name;
 *  - **after**, a body that lived into the jump and came out dead FAILS
 *    the jump, by name and cause, instead of every later step failing as a
 *    mystery. The after-read is a reconcile, and a body can die IN it — the
 *    server answers that read dead (sweep-1). The server's own log carries
 *    the same line (`[death] …`), and a cause the read cannot give is
 *    taken from it.
 *
 * Soak mode only: a blocking drive jumps a day at most per step, and the
 * drives that test thirst and hunger themselves are blocking ones.
 */
async function livedJump(duration: number | string): Promise<{ before: number; after: number }> {
  const { Session: SessionClass } = await import('./session');
  const floor = keepAliveFloors(typeof duration === 'number' ? duration : null);
  const asked = typeof duration === 'number' ? `${duration} seconds` : duration;
  const living = new Map<string, boolean>();
  for (const s of SessionClass.inWorldSessions()) {
    if (s.handle === 'guest' || living.has(s.handle)) continue;
    const r = await keepAlive(s.handle, floor);
    if (r) living.set(s.handle, r.alive);
  }
  const moved = await advanceWorldClockOnce(asked);
  for (const [handle, wasAlive] of living) {
    if (!wasAlive) continue;
    const r = await keepAlive(handle, floor);
    if (r && !r.alive) {
      const said = `wire: '${handle}' died during the jump of ${asked} (game ${moved.before} → ${moved.after}) — ${r.cause ?? deathLineFor(handle) ?? 'cause not recorded'}`;
      // eslint-disable-next-line no-console -- the death line, said where the run's log reads it
      console.error(said);
      throw new Error(said);
    }
  }
  return moved;
}

/** The longest LIVED soak jump (sweep-1): a quarter of a game day. */
const LIVED_STEP_S = 6 * 3_600;

/**
 * What an idle body draws from each reserve in a game hour, in % of the
 * bar, and the margin the keep-alive allows on it. ⚠ Mirrors the kernel's
 * basal rates (`METABOLIC_DEFAULTS.BASAL_*_PER_MIN` in `Metabolic.ts`:
 * 0.15 %/min water, 0.055 %/min food); a heavy or feverish body draws more
 * (mass × Q10), which is what the water margin is for — water is the one
 * that kills inside a jump. Food takes no margin, so the mind soak's
 * field rations (15 % satiation, three-hour jumps) stay rations.
 */
const DRAW_PCT_PER_HOUR = { hydration: 9 * 1.5, satiation: 3.3 } as const;

/** The share of a reserve under which a soak jump always tops it up (#296). */
const KEEP_ALIVE_FLOOR_PCT = 10;

/**
 * Per-reserve floors for a jump of `seconds`: a reserve tops up when it
 * would not last the jump, and never under {@link KEEP_ALIVE_FLOOR_PCT}.
 * A jump of unknown length gets the plain floor.
 */
function keepAliveFloors(seconds: number | null): Record<'satiation' | 'hydration' | 'vitamin-c', number> {
  const hours = (seconds ?? 0) / 3_600;
  const at = (perHour: number): number => Math.min(100, Math.max(KEEP_ALIVE_FLOOR_PCT, perHour * hours));
  return {
    hydration: at(DRAW_PCT_PER_HOUR.hydration),
    satiation: at(DRAW_PCT_PER_HOUR.satiation),
    'vitamin-c': KEEP_ALIVE_FLOOR_PCT,
  };
}

/**
 * The server log's own `[death]` line for `handle`, if the world it
 * booted kept one — the cause a shade can no longer give (its arc lives on
 * the record, not the shade). The LAST such line: a character may die twice.
 */
function deathLineFor(handle: string): string | null {
  const escaped = handle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const lines = serverLog().match(new RegExp(`^\\[death\\] ${escaped} \\(.*$`, 'gm'));
  const last = lines?.[lines.length - 1];
  return last ? `the server log: ${last}` : null;
}

/**
 * One keep-alive read: top up what is under its floor, and say if the body
 * lives. `null` when the world answers to nobody of that name — a session
 * whose character is not resident is not this helper's to stand up.
 */
async function keepAlive(
  handle: string,
  floor: Record<string, number>,
): Promise<{ alive: boolean; cause: string | null } | null> {
  const res = await postTestRoute('/auth/test-nourish', { handle, floor }).catch(() => null);
  if (!res) return null;
  const body = (await res.json().catch(() => ({}))) as { alive?: boolean; cause?: string | null };
  if (!res.ok || typeof body.alive !== 'boolean') return null;
  return { alive: body.alive, cause: body.cause ?? null };
}

/** `'<n> <unit>'` in game seconds, or null for a form only the server reads. */
function durationSecondsOf(duration: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(second|minute|hour|day|week)s?\s*$/i.exec(duration);
  if (!m) return null;
  const per: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86_400, week: 604_800 };
  return Number(m[1]) * per[m[2]!.toLowerCase()]!;
}

async function advanceWorldClockOnce(
  duration: string
): Promise<{ before: number; after: number }> {
  // ⛔ Soak mode is the one thing that lets a jump past a game day
  // through: the server refuses a longer one as a SPAN step in a blocking
  // drive. Only `pnpm wire:soak` sets it.
  const payload = {
    advance: duration,
    ...(process.env.WIRE_SOAK === '1' ? { soak: true } : {}),
  };
  // ⚠ The world holds its clock while a jump settles (river D46): a jump
  // asked for while another is still settling — a drive stopped mid-jump,
  // the next file starting at once (run 35) — finds it paused. Wait it out.
  // ⚠ A jump that settles past undici's five-minute header timeout is
  // still served (the organism-sleep drive's run 2, a store that lost its
  // primary mid-settle): never ask twice — that would jump twice — but read
  // the clock until the jump shows, and let the next request wait out the
  // settle as a paused clock.
  const total = durationSecondsOf(duration);
  const was = total === null ? null : await worldClockNow();
  let res: Response;
  try {
    res = await postTestRoute('/auth/test-clock', payload);
  } catch (err) {
    const code = (err as { cause?: { code?: string } }).cause?.code;
    if (code !== 'UND_ERR_HEADERS_TIMEOUT' || was === null || total === null) throw err;
    for (let i = 0; i < 60; i++) {
      const now = await worldClockNow().catch(() => null);
      if (now !== null && now >= was + total) return { before: was, after: now };
      await new Promise((r) => setTimeout(r, 10_000));
    }
    throw err;
  }
  let body = (await res.json()) as {
    before?: number;
    after?: number;
    error?: string;
  };
  for (let wait = 0; wait < 60 && !res.ok && /clock is paused/i.test(body.error ?? ''); wait++) {
    await new Promise((r) => setTimeout(r, 5_000));
    res = await postTestRoute('/auth/test-clock', payload);
    body = (await res.json()) as typeof body;
  }
  if (!res.ok || typeof body.after !== 'number') {
    throw new Error(
      `advanceWorldClock('${duration}') failed (${res.status}): ` +
        `${body.error ?? JSON.stringify(body)}`
    );
  }
  noteClockJump();
  return { before: body.before as number, after: body.after };
}

/**
 * ⭐ **Move the WALL clock** (front-page D7) — what a real deadline reads
 * (the floor's windows, its votes). Posts `{ wall: <seconds> }` to
 * `/auth/test-clock`. Nothing fires and nothing is replayed, and the game
 * clock does not move, so there is no cap and no soak line: `'7 days'` is
 * a blocking step. The first read after it acts. Memory only — a restart
 * drops the jump.
 *
 * @returns the real instant either side, epoch ms.
 */
export async function advanceWallClock(
  duration: string
): Promise<{ before: number; after: number }> {
  const seconds = durationSecondsOf(duration);
  if (seconds === null || seconds <= 0) {
    throw new Error(`advanceWallClock('${duration}'): '<n> <second|minute|hour|day|week>s'`);
  }
  const res = await postTestRoute('/auth/test-clock', { wall: seconds });
  const body = (await res.json()) as { before?: number; after?: number; error?: string };
  if (!res.ok || typeof body.after !== 'number' || typeof body.before !== 'number') {
    throw new Error(
      `advanceWallClock('${duration}') failed (${res.status}): ${body.error ?? JSON.stringify(body)}`
    );
  }
  return { before: body.before, after: body.after };
}

/** One tracker of the tracked layer, recounted against its source (`TrackedApi.audit`). */
export interface TrackerRecount {
  name: string;
  tracked: number;
  recounted: number;
  missing: string[];
  extra: number;
  reads: { calls: number; maxReturned: number };
}

/**
 * ⭐ Recount the trackers of the tracked layer called `names`, and count what a
 * leak would show in (`POST /auth/test-recount`, sweep-2 PG4). A read:
 * nothing is mended. ⚠ `extra` is not a fault by itself in a tracker of a
 * RELATION: it holds what a dormant body's record still says (sweep-2 D97).
 */
export async function recount(names: readonly string[]): Promise<{
  trackers: TrackerRecount[];
  /** Asked for, and read by nobody since the boot: they keep nothing yet. */
  unread: string[];
  standing: { schedules: number; feeds: number; subscriptions: number; objects: number };
}> {
  const res = await postTestRoute('/auth/test-recount', { trackers: names });
  const body = (await res.json()) as { trackers?: TrackerRecount[]; standing?: Record<string, number>; error?: string };
  if (!res.ok || !Array.isArray(body.trackers) || body.standing === undefined) {
    throw new Error(`recount() failed (${res.status}): ${body.error ?? JSON.stringify(body).slice(0, 400)}`);
  }
  return body as Awaited<ReturnType<typeof recount>>;
}

/** The world's real instant now, epoch ms — `Date.now()` plus its wall jumps. */
export async function wallClockNow(): Promise<number> {
  const res = await postTestRoute('/auth/test-clock', {});
  const body = (await res.json()) as { wallNow?: number; error?: string };
  if (!res.ok || typeof body.wallNow !== 'number') {
    throw new Error(`wallClockNow() failed (${res.status}): ${body.error ?? JSON.stringify(body)}`);
  }
  return body.wallNow;
}

/** Game-seconds now, read through the same test-only route. */
export async function worldClockNow(): Promise<number> {
  const res = await postTestRoute('/auth/test-clock', {});
  const body = (await res.json()) as { now?: number; error?: string };
  if (!res.ok || typeof body.now !== 'number') {
    throw new Error(
      `worldClockNow() failed (${res.status}): ` +
        `${body.error ?? JSON.stringify(body)}`
    );
  }
  return body.now;
}

/**
 * ⭐ **The real milliseconds a game span takes** at the world's own scale,
 * read through the same test-only route. A drive that must WAIT for game
 * time to pass in real time (a fishing tick, a watch, an idle body) asks
 * here instead of dividing by a scale it assumed — the scale is the
 * world's, and moves. Prefer {@link advanceWorldClock} wherever the drive
 * may jump; this is for the waits that must be walked.
 */
export async function realMsFor(gameSeconds: number): Promise<number> {
  const res = await postTestRoute('/auth/test-clock', {});
  const body = (await res.json()) as { scale?: number; error?: string };
  if (!res.ok || typeof body.scale !== 'number' || !(body.scale > 0)) {
    throw new Error(
      `realMsFor(${gameSeconds}) failed (${res.status}): ` +
        `${body.error ?? JSON.stringify(body)}`
    );
  }
  return (gameSeconds / body.scale) * 1000;
}

/**
 * ⭐ **Advance to an hour of the day** (organism-sleep D19): read the
 * world's clock and jump forward to the next `hour` (0–23) — a day at
 * most; already inside that hour, nothing moves. The hour is the calendar's
 * (`game seconds mod a day`), the read the body's rhythm makes.
 */
export async function advanceToHour(hour: number): Promise<{ before: number; after: number }> {
  if (!(Number.isInteger(hour) && hour >= 0 && hour < 24)) {
    throw new Error(`advanceToHour(${hour}): an hour is 0–23`);
  }
  const now = await worldClockNow();
  const into = ((now % 86_400) + 86_400) % 86_400;
  // ⚠ Already inside the hour, nothing moves (found by the organism-sleep
  // drive): the clock runs while a step works, so "exactly on it" never
  // happens, and the next 12:00 was a whole day's jump each time — a
  // drive of eighteen steps jumped eighteen days and timed out settling.
  // Inside the last ten minutes of the hour it is too late to stay.
  if (into >= hour * 3600 && into < hour * 3600 + 3000) return { before: now, after: now };
  const s = (hour * 3600 - into + 86_400) % 86_400;
  if (s === 0) return { before: now, after: now };
  return advanceWorldClock(`${s} seconds`);
}

/**
 * ⭐ **Tire a body** (organism-sleep D19): set its `sleep` level to `pct`,
 * brought current at once — a body whose rule is now due settles — and a
 * beat asked, so a staged sleep step is `short`. `body` is a handle as
 * `testharness body` takes it: `#<stuffId>`, a template path, or a
 * resident character's name.
 *
 * @throws if the world refuses — a body that does not resolve.
 */
export async function tire(
  body: string,
  pct: number
): Promise<{ body: string; sleepPct: number; asleep: boolean }> {
  const res = await postTestRoute('/auth/test-tire', { body, pct });
  const out = (await res.json()) as { body?: string; sleepPct?: number; asleep?: boolean; error?: string };
  if (!res.ok || typeof out.sleepPct !== 'number') {
    throw new Error(`tire(${body}, ${pct}) failed (${res.status}): ${out.error ?? JSON.stringify(out)}`);
  }
  return { body: out.body ?? body, sleepPct: out.sleepPct, asleep: out.asleep === true };
}

/**
 * ⭐ **Meals between a drive's checkpoints.** A clock jump integrates a
 * body's whole gap at once, and a body integrates honestly: hydration
 * runs out in about two game days (dehydration kills in eight hours
 * more), satiation in about three and a half. A drive that jumps a week
 * while a brick dries is a person who ate and drank through that week,
 * and the ceramics drives found what happens when nobody says so — the
 * potter died of starvation and the brickmaker of hyperthermia (no water,
 * no sweat). Setup, not the act under test: `POST /auth/test-nourish`
 * tops `satiation`, `hydration` and `vitamin-c` up to capacity (fed bread
 * and water through a game year, run 20's people died of scurvy).
 *
 * ⛔ Not an `eval`, for the clock's reason: topping a reserve up
 * reconciles the body, the reconcile reads the biome, and a parcel-bound
 * eval may not (`getDefaultHumidity()` denied, run 18).
 *
 * @throws if the world refuses — a silent miss is a body that dies later.
 */
export async function nourish(s: Session): Promise<void> {
  await nourishHandle(s.handle);
}

/**
 * {@link nourish} for an NPC the drive watches, by its template path (the
 * organism-sleep drive): a fortnight of jumped clock outruns the cast's own
 * meals as it outruns a player's.
 */
export async function nourishCast(path: string): Promise<void> {
  await nourishHandle(path);
}

/** {@link nourish} by handle — for a character the drive holds no session for. */
async function nourishHandle(handle: string): Promise<void> {
  const res = await postTestRoute('/auth/test-nourish', { handle });
  const body = (await res.json()) as { satiation?: number; error?: string };
  if (!res.ok || typeof body.satiation !== 'number') {
    throw new Error(`nourish(${handle}) failed (${res.status}): ${body.error ?? JSON.stringify(body)}`);
  }
}

/**
 * ⭐ **Arrive as a newcomer does** — the Arrival Note issued, its principal
 * as coin in hand (`POST /auth/test-arrive`; `embody confirm` does this for
 * a real player, and a test-login character skips char-gen). The honest way
 * to give a drive character CASH: `reserve override` is ledger money with no
 * coin behind it, which a branch's till is designed to refuse (AC#13).
 *
 * @throws if the world refuses (already issued, treasury short).
 */
export async function arrive(s: Session): Promise<void> {
  const res = await postTestRoute('/auth/test-arrive', { handle: s.handle });
  const body = (await res.json()) as { ok?: boolean; reason?: string; error?: string };
  if (!res.ok || body.ok !== true) {
    throw new Error(`arrive(${s.handle}) failed (${res.status}): ${body.error ?? body.reason ?? JSON.stringify(body)}`);
  }
}

/** How long a signed-out body may take to leave before the drive is told it has not. */
const LEAVE_TIMEOUT_MS = 60_000;

/**
 * Wait until the body worn under `identity` is out of the world
 * (`POST /auth/test-left`) — the half of {@link Session.signOut} after the
 * close. A body something is holding (a fight, the water, another window) does
 * not leave, and that is thrown, by name, rather than waited out in silence.
 */
export async function awaitLeft(identity: string, who: string): Promise<void> {
  const deadline = Date.now() + LEAVE_TIMEOUT_MS;
  for (;;) {
    const res = await postTestRoute('/auth/test-left', { identity });
    const body = (await res.json().catch(() => ({}))) as { left?: boolean; error?: string };
    if (!res.ok) throw new Error(`signOut(${who}) failed (${res.status}): ${body.error ?? JSON.stringify(body)}`);
    if (body.left === true) return;
    if (Date.now() > deadline) {
      throw new Error(`signOut(${who}): the body is still in the world ${LEAVE_TIMEOUT_MS / 1000} s after its close — something is holding it`);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** The commons' warmest honest garment — the coat the dorm footlocker offers. */
export const WINTER_COAT = '/goods/clothing/thing/greatcoat';

/**
 * ⭐ Dress a drive character for the season: the garment is handed over
 * ({@link hand}) and the character WEARS it (its own act, so the
 * slot rules decide). A drive that stands its people outdoors through a
 * year must: the realm's winter dawn is 268 K, a body in its default
 * loadout is on the hypothermia line at 8 °C, and run 26 lost the
 * brickmaker and the founder to one night at the brickfield. Setup, like
 * {@link nourish}: a new player finds this coat in the dorm footlocker,
 * which a test-login character never visits. Handed by {@link hand}.
 *
 * @throws if the world refuses or the garment will not go on.
 */
export async function dress(s: Session, template: string = WINTER_COAT): Promise<void> {
  const id = await hand(s, template);
  const worn = await s.cmd(`wear #${id}`);
  await worn.said();
  if (worn.status !== 'ok') throw new Error(`dress(${s.handle}): 'wear #${id}' was ${worn.status}`);
  // ⭐ Putting a coat on takes the hands for a while: wait it out, or the
  // drive's next act meets "your hands are on something else" (the
  // cordage drive's `turn jack`, straight after dressing).
  const started = worn.notes.find((n) => n.kind === 'engagement-started') as { engagementId?: string } | undefined;
  if (started?.engagementId) await s.awaitActivity(started.engagementId);
}

/** {@link dress} for the founder, wherever it is resident — every drive's setup opens it. */
export async function dressFounder(template: string = WINTER_COAT): Promise<void> {
  const { Session: SessionClass } = await import('./session');
  const gov = await SessionClass.open('founder', { wizard: true });
  try {
    // Once: every drive's setup asks, and a founder with four coats is
    // carrying fourteen kilograms of them.
    const keyword = template.split('/').pop() ?? template;
    const has = await gov.query(`me:i:${keyword}`, { fields: ['displayName'] }).catch(() => []);
    // ⚠ Best effort: a founder an earlier file left dead (a shade wears
    // nothing) must not take the next file's setup down with it (run 27's
    // drive B skipped all six checkpoints on it).
    if (has.length === 0) {
      await dress(gov, template).catch((err: unknown) => {
        // eslint-disable-next-line no-console -- a setup warning, not a failure
        console.warn(`wire: the founder could not be dressed — ${err instanceof Error ? err.message : String(err)}`);
      });
    }
  } finally {
    gov.close();
  }
}

/**
 * ⭐ Hand a drive character a thing of `template`'s kind (setup, by name):
 * `POST /auth/test-hand` clones it into the character's hands and returns
 * its id; `data` is a per-instance overlay on the clone (a lump of ore
 * handed with the grade its face would stamp at `hew`). ⚠ Not the founder's clone-and-drop: a founder resident elsewhere
 * is not moved by a session's start location, so what it dropped landed
 * wherever it was (drive B's ore, run 26).
 *
 * @throws if the world refuses.
 */
export async function hand(
  s: Session,
  template: string,
  data?: Record<string, unknown>
): Promise<string> {
  return handHandle(s.handle, template, data);
}

async function handHandle(
  handle: string,
  template: string,
  data?: Record<string, unknown>
): Promise<string> {
  const res = await postTestRoute('/auth/test-hand', data ? { handle, template, data } : { handle, template });
  const body = (await res.json()) as { id?: string; error?: string };
  if (!res.ok || typeof body.id !== 'string') {
    throw new Error(`hand(${handle}, ${template}) failed (${res.status}): ${body.error ?? JSON.stringify(body)}`);
  }
  return body.id;
}

/**
 * ⭐ Advance the world clock by `duration` as LIVED time: in jumps of at
 * most four game hours (the heat regulation's gap window), the `living`
 * sessions fed and watered — and brought current — before each
 * ({@link nourish}). A duration the parser does not recognize is one jump.
 * Returns the game-seconds either side of the whole advance.
 */
export async function advanceLiving(
  duration: string,
  living: readonly (Session | undefined)[],
): Promise<{ before: number; after: number }> {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(second|minute|hour|day|week)s?\s*$/i.exec(duration);
  const per: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86_400, week: 604_800 };
  const total = m ? Number(m[1]) * per[m[2]!.toLowerCase()]! : null;
  const feed = async (): Promise<void> => {
    // A drive may advance before its first session opens (B's `[k]`).
    for (const s of living) if (s?.isOpen()) await nourish(s);
    // ⭐ And the founder: every drive's settle probe and setup opens it
    // where the drive works, and through a game year it bled to death of
    // scurvy at the weathering ground (run 20). Not resident is fine.
    await nourishHandle('founder').catch(() => undefined);
  };
  if (total === null) {
    await feed();
    return advanceWorldClock(duration);
  }
  // ⛔ The span rule is per STEP, not per call (soak-harness D1): this
  // helper walks a long move in jumps of a day or less, which the server's
  // per-call refusal can never see — so it refuses here, in the same
  // words, outside soak mode. A season walked in day-steps is a span.
  if (total > 86_400 && process.env.WIRE_SOAK !== '1') {
    throw new Error(
      `advanceLiving('${duration}'): ${(total / 86_400).toFixed(1)} game days is a SPAN step ` +
        'and cannot run in a blocking drive, even walked a day at a time — the line ' +
        'is one game day (docs/workflow.md § No merge waits on the clock). Move the ' +
        'step to a .soak. file (<feature>.soak.wire.test.ts, run by `pnpm wire:soak`), ' +
        'or stage its outcome.',
    );
  }
  let before: number | null = null;
  let after = 0;
  for (let left = total; left > 0; ) {
    // ≤ 4 h: a body's heat regulation treats a longer gap as absence and
    // sheds nothing over it, while a condition it carried runs on. With no
    // drive body open (a season reached in setup, before anyone is made),
    // a day a jump: only the founder is fed, and the world settles a day
    // as cheaply as four hours (ceramics run 34 — 4 h steps crossed two
    // game days a minute, and 5b's move to winter outran its timeout).
    const anyoneLiving = living.some((s) => s?.isOpen());
    const step = Math.min(left, (anyoneLiving ? 4 : 24) * 3600);
    await feed();
    const jump = await advanceWorldClock(`${step} seconds`);
    before ??= jump.before;
    after = jump.after;
    left -= step;
  }
  return { before: before ?? after, after };
}

/**
 * ⭐ Bring the world to its working season — late spring through summer
 * (day 60–170 of the 360-day year; day 0 is the northern vernal equinox)
 * — as LIVED time ({@link advanceLiving}), or do nothing if it is there.
 * A drive that makes wet ware must: an unheated shop holds the winter's
 * air, and green ware left wet across a frost bursts (the ceramics
 * drives' B and C began wherever in the year A left the clock, and run 31
 * froze their firebricks and jugs on the shop floor). A potter's year has
 * a season for making for the same reason.
 */
export async function toWarmSeason(living: readonly (Session | undefined)[] = []): Promise<void> {
  await toSeasonDay(60, 170, living);
}

/**
 * Bring the world (as LIVED time, {@link advanceLiving}) to the next day
 * of the 360-day year in `[from, to)` — day 0 is the northern vernal
 * equinox, so winter is 270–360 — or do nothing if it is already there.
 */
export async function toSeasonDay(
  from: number,
  to: number,
  living: readonly (Session | undefined)[] = []
): Promise<void> {
  const DAY = 86_400;
  const YEAR = 360;
  const now = await worldClockNow();
  const dayOfYear = ((Math.floor(now / DAY) % YEAR) + YEAR) % YEAR;
  if (dayOfYear >= from && dayOfYear < to) return;
  const toDay = (from - dayOfYear + YEAR) % YEAR;
  await advanceLiving(`${toDay} days`, living);
}

/** What the weather pin route reports. */
export interface WeatherPinResult {
  /** The Locality the pin landed on — the one covering the scope. */
  locality: string;
  pin: { type: string; mode: 'frozen' | 'alive' } | null;
}

async function postWeather(
  what: string,
  body: Record<string, unknown>
): Promise<WeatherPinResult> {
  const res = await postTestRoute('/auth/test-weather', body);
  const out = (await res.json()) as Partial<WeatherPinResult> & { error?: string };
  if (!res.ok || typeof out.locality !== 'string') {
    throw new Error(`${what} failed (${res.status}): ${out.error ?? JSON.stringify(out)}`);
  }
  return out as WeatherPinResult;
}

/**
 * ⭐ Hold the weather — the staged twin of searching the sky for it.
 *
 * Pins `type` on the Locality covering `scope` (a place's or a
 * Locality's template path) and applies it AT ONCE, as a segment
 * boundary would: rooms restamp, puddles accrue, rain wets whoever is
 * out in it. Only in a world this run owns (the route is test-only).
 *
 * ⚠ The pin persists on the Locality: a drive that pins, unpins.
 */
export async function pinWeather(
  type: string,
  scope: string,
  mode: 'frozen' | 'alive' = 'frozen'
): Promise<WeatherPinResult> {
  return postWeather(`pinWeather('${type}', '${scope}')`, { scope, type, mode });
}

/** Release a pin {@link pinWeather} set; the procedural weather returns. */
export async function unpinWeather(scope: string): Promise<WeatherPinResult> {
  return postWeather(`unpinWeather('${scope}')`, { scope, type: null });
}

/**
 * ⭐ Stage a state a drive cannot reach by playing — an aquifer drawn low,
 * an outfall loaded, a ditch lined: one authored mutator (`set*`, `add*`,
 * `pond`, `invalidateCache`, a Durable's `wear` — an assembly wears in its worn part) on the Stuff at `path`, outside the eval
 * sandbox (a parcel-bound `eval` may not reach a realm-level Idea).
 * An argument `{ $stuff: '<id>' }` is the live object of that id (a setter
 * that takes a person — `setRegard(subject, n)`); `{ $character: '<name>' }`
 * a resident character by name. A house's `appoint` is stageable too (a seat
 * no player path reaches). Returns the method's
 * result. Only in a world this run owns.
 */
export async function stage(path: string, method: string, ...args: unknown[]): Promise<unknown> {
  const res = await postTestRoute('/auth/test-stage', { path, method, args });
  const out = (await res.json()) as { result?: unknown; error?: string };
  if (!res.ok) {
    throw new Error(`stage('${path}', '${method}') failed (${res.status}): ${out.error ?? JSON.stringify(out)}`);
  }
  return out.result ?? null;
}

/**
 * ⭐ Stage an outage (failure-model D8): the next `calls` record reads or
 * writes fail as a lost connection would. Only in a world this run owns.
 */
export async function failDatastore(calls = 1): Promise<void> {
  const res = await postTestRoute('/auth/test-datastore-fail', { calls });
  if (!res.ok) throw new Error(`failDatastore(${calls}) failed (${res.status}): ${await res.text()}`);
}

/**
 * ⭐ Refuse every save of `name`'s record (`on`), or stop refusing
 * (persistence-model D10) — the staged twin of a refused save.
 */
export async function failSavesOf(name: string, on = true): Promise<void> {
  const res = await postTestRoute('/auth/test-save-fail', { name, on });
  if (!res.ok) throw new Error(`failSavesOf('${name}') failed (${res.status}): ${await res.text()}`);
}

/**
 * ⭐ Save characters' records as ONE batch, as the shutdown sweep does
 * (persistence-model D10). Returns what was saved and which scopes refused.
 */
export async function saveBatch(names: string[]): Promise<{ captured: number; failed: number; refused: string[] }> {
  const res = await postTestRoute('/auth/test-save', { names });
  if (!res.ok) throw new Error(`saveBatch(${names.join(', ')}) failed (${res.status}): ${await res.text()}`);
  return (await res.json()) as { captured: number; failed: number; refused: string[] };
}

/**
 * ⭐ Write a document past its validator (failure-model D6) — a bad row
 * forced through, the staged twin a content error needs.
 */
export async function forceDocument(path: string, kind: string, data: Record<string, unknown>): Promise<void> {
  const res = await postTestRoute('/auth/test-force-document', { path, kind, data });
  if (!res.ok) throw new Error(`forceDocument('${path}') failed (${res.status}): ${await res.text()}`);
}

/**
 * ⭐ Open a poll in a named secrecy mode, asked by `handle` (its opener, so
 * that character's `poll end` closes it) — the staging of the modes no
 * command offers yet (privacy-holes). Its number.
 */
export async function askVoteForTest(
  handle: string,
  question: string,
  answers: string[],
  secrecy: 'public' | 'secret-final' | 'secret-changeable',
): Promise<number> {
  const res = await postTestRoute('/auth/test-vote', { handle, question, answers, secrecy });
  if (!res.ok) throw new Error(`askVoteForTest(${secrecy}) failed (${res.status}): ${await res.text()}`);
  return ((await res.json()) as { vote: number }).vote;
}

/** The show's subject — where the test world's staged polls are asked (paths D8), so `poll vote <#>` names them bare. */
const SHOW_POLLS = '/compact/executive/show/polls';

/**
 * ⭐ **Stage a character's standing** (floor D31) in one stock — `consumer`,
 * `capital` or `producer` — at `scalar`, or clear it with `null`: what every
 * standing read answers for that character until cleared. Capital has no
 * faucet on this branch and labor none at go-live, so a drive that needs a
 * house weighted stages it here (`POST /auth/test-standing`). Memory only:
 * a `restartWorld` drops it, and the drive restages.
 *
 * @throws if the world refuses — no resident character by that handle.
 */
export async function stageStanding(
  handle: string,
  stock: 'consumer' | 'capital' | 'labor',
  scalar: number | null,
): Promise<void> {
  const res = await postTestRoute('/auth/test-standing', { handle, stock, scalar });
  if (!res.ok) throw new Error(`stageStanding(${handle}, ${stock}, ${scalar}) failed (${res.status}): ${await res.text()}`);
}

/**
 * ⭐ Every row the ballot store holds for `vote`, exactly as stored
 * (privacy-holes) — a vote's path, or the number of a poll staged under the
 * show ({@link askVoteForTest}).
 */
export async function storedBallotsForTest(vote: number | string): Promise<Record<string, unknown>[]> {
  const path = typeof vote === 'number' ? `${SHOW_POLLS}/${vote}` : vote;
  const res = await postTestRoute('/auth/test-ballots', { vote: path });
  if (!res.ok) throw new Error(`storedBallotsForTest(${vote}) failed (${res.status}): ${await res.text()}`);
  return ((await res.json()) as { rows: Record<string, unknown>[] }).rows;
}

/* ──────────────────────── a ship ──────────────────────── */

/** Where a staged ship is put: a sea's node by path, or a citation on a frame. */
export type ShipStagePlace = { node: string } | { frame: string; cite: string };

/** How a ship is staged. */
export interface ShipStageSpec {
  /** Where she lies — a sea's node or a citation on a frame. */
  at?: ShipStagePlace;
  /** The band her hull reads once staged: sound, weathered, worn, shabby, dilapidated. */
  hull?: string;
  /** Liters in her bilge, as staged (before `sleptDays` fills it further). */
  bilgeL?: number;
  /** Game-days she has lain unattended: her bilge fills over every band her hull passed through. */
  sleptDays?: number;
  /** ⭐ Her bilge to her deck and her settling window opened (with nobody aboard she goes at once). */
  settling?: boolean;
}

/** What the ship route reports. */
export interface ShipStageResult {
  ship: string;
  frame: string;
  at: unknown;
  /** Her deck's zone identity (an empty stage only): her copy of her kind's zone. */
  zone?: string | null;
}

/**
 * ⭐ Stage a ship — the staged twin of sailing her there.
 *
 * Posts to `/auth/test-ship`: the ship named by her row path (or a ship of
 * a kind by her handle) is put lying at `spec.at` (a sea's node, or a
 * citation on a frame), cast off from any berth and with no course; and/or
 * her hull put in a band (`hull`), her bilge at `bilgeL` liters, and her
 * left `sleptDays` unattended. Her rooms and everyone in them go with
 * her.
 * Only in a world this run owns (the route is test-only).
 *
 * ⛔ A blocking drive stages what a soak drive sails (the voyage is a span
 * step): never use it to skip the act under test.
 *
 * @throws if the world refuses — the server's own message.
 */
export async function stageShip(handle: string, spec: ShipStageSpec): Promise<ShipStageResult> {
  const res = await postTestRoute('/auth/test-ship', { ship: handle, ...spec });
  const out = (await res.json()) as Partial<ShipStageResult> & { error?: string };
  if (!res.ok || typeof out.ship !== 'string') {
    throw new Error(`stageShip('${handle}') failed (${res.status}): ${out.error ?? JSON.stringify(out)}`);
  }
  return out as ShipStageResult;
}

/* ──────────────────────── the purge ──────────────────────── */

/** What a purge removed — the server's `PurgeReport`. */
export interface PurgeReport {
  characters: number;
  things: number;
  seats: number;
  offices: number;
  appointments: number;
  accounts: number;
  sunkMinor: number;
  titles: number;
  documents: number;
  skipped: string[];
}

/**
 * ⭐ Purge what wire runs left in the world (test-world-lifecycle D4): every
 * `wire-` test character, what it held, the seats and offices it was given,
 * the money it was minted (retired to the reserve on the record), and the
 * strays in the scaffold. The runner calls it when a run starts (a crashed
 * run's leftovers) and before it stops the world. Returns the report, or
 * `null` (said) when the world is not a test world — attach mode against a
 * dev server, where the route does not exist — or when `WIRE_KEEP_LITTER=1`.
 *
 * @throws when the database is the live one (never posts), or the world
 *   refuses — the server's own message.
 */
export async function purgeLitter(): Promise<PurgeReport | null> {
  if (process.env.WIRE_KEEP_LITTER === '1') {
    console.log('wire: purge skipped — WIRE_KEEP_LITTER=1 keeps what runs left');
    return null;
  }
  if (!isOwnedTestWorld()) {
    console.log(`wire: purge skipped — ${SERVER_URL()} is not a test world this run owns`);
    return null;
  }
  const refusal = databaseRefusal();
  if (refusal) throw new Error(refusal);
  const res = await postTestRoute('/auth/test-purge', {});
  const out = (await res.json()) as Partial<PurgeReport> & { error?: string };
  if (!res.ok || typeof out.characters !== 'number') {
    throw new Error(`purgeLitter failed (${res.status}): ${out.error ?? JSON.stringify(out)}`);
  }
  return out as PurgeReport;
}

/**
 * ⭐ Force the nightly reset now, enforced (capital-faucet W5): the staged
 * twin of the night. Every collection the reset policy marks is wiped and
 * the world re-provisioned, as the reset warden runs it. Refused unless the
 * world is a test world this run owns (it destroys every account).
 */
export async function forceReset(): Promise<Record<string, unknown>> {
  if (!isOwnedTestWorld()) throw new Error(`forceReset: ${SERVER_URL()} is not a test world this run owns`);
  const refusal = databaseRefusal();
  if (refusal) throw new Error(refusal);
  const res = await postTestRoute('/auth/test-force-reset', {});
  const out = (await res.json()) as Record<string, unknown> & { error?: string };
  if (!res.ok) throw new Error(`forceReset failed (${res.status}): ${out.error ?? JSON.stringify(out)}`);
  return out;
}

/** The line a purge prints. */
export function describePurge(r: PurgeReport): string {
  return (
    `wire: purged ${r.characters} test character(s), ${r.things} thing(s), ${r.seats} seat(s), ` +
    `${r.offices} office(s), ${r.appointments} appointment(s); retired ${r.sunkMinor} from ` +
    `${r.accounts} account(s); ${r.titles} title(s) returned; ${r.documents} row(s) deleted` +
    (r.skipped.length > 0 ? `\n  left: ${r.skipped.join('; ')}` : '') +
    `\n  (not reached: money paid to non-test parties and clones outside the scaffold — unmigrated drives, build 2)`
  );
}

/* ──────────────────────── stop and restart ──────────────────────── */

export { stopWorldWithin, lastShutdownReport, WIRE_STOP_GRACE, listenerPid as listenerPidOf } from '../runner/boot';
export type { ShutdownReport, TimedStop } from '../runner/boot';

/**
 * ⭐ Stop the world on the wire port as an operator would: SIGTERM, wait up to
 * the grace (`WIRE_STOP_GRACE`, default 240 s) for its shutdown save, and kill
 * only when that runs out — then print how it went. Returns the stop, or
 * `null` (said) when nothing was listening.
 */
export async function stopWorld(opts: { graceMs?: number } = {}): Promise<TimedStop | null> {
  if (listenerPid() === null) {
    console.log(`wire: stopWorld — nothing listens on ${WIRE_PORT}`);
    return null;
  }
  const stop = await stopWorldWithin(opts.graceMs ?? WIRE_STOP_GRACE);
  console.log(describeStop(stop));
  return stop;
}

/**
 * ⭐⭐ The one restart: {@link stopWorld} (when something listens), then boot a
 * world again on the wire port and point the harness at it. Every persisted
 * thing must be read back afterwards (review question R4). Returns the stop,
 * so a drive can assert the save was not cut short (`killed === false`).
 *
 * ⛔ A drive never carries its own copy — `lint:wire-content` refuses a test
 * file that imports the runner's boot or stop, or names the preflight.
 */
export async function restartWorld(opts: { graceMs?: number; armed?: boolean } = {}): Promise<TimedStop | null> {
  // ⭐ Real time does not run backwards across a restart (front-page D7): a
  // world's staged wall jump is memory only, so the restart carries it over —
  // read before the stop, jumped again after the boot. A world that answers
  // no wall read (nothing listening) carries nothing.
  const wallBefore = listenerPid() === null ? null : await wallClockNow().catch(() => null);
  const stop = await stopWorld(opts);
  process.env.WIRE_SERVER_URL = await bootOwnedWorld({ armed: opts.armed === true });
  if (wallBefore !== null) {
    const gapS = Math.ceil((wallBefore - (await wallClockNow())) / 1000);
    if (gapS > 0) await advanceWallClock(`${gapS} seconds`);
  }
  return stop;
}

/* ──────────────────────── a stop from the box (live-ops) ──────────────────────── */

/**
 * ⭐ Write the deploy's stop request (`<root>/var/stop-request.json`), as
 * `deploy/dev/update.sh --in <duration>` does: the next SIGTERM to an ARMED
 * world counts down `inMs` (never under a minute) and says `reason`.
 */
export function requestStop(req: { inMs: number; reason?: string }): void {
  writeFileSync(join(WIRE_STATE_ROOT, 'var', 'stop-request.json'), JSON.stringify(req));
}

/** Signal the world on the wire port as the box would (`systemctl stop`): SIGTERM, by default. */
export function signalWorld(signal: NodeJS.Signals = 'SIGTERM'): void {
  const pid = listenerPid();
  if (pid === null) throw new Error(`signalWorld: nothing listens on ${WIRE_PORT}`);
  process.kill(pid, signal);
}

/** What {@link deployIntoBrokenBoot} saw: `update.sh`'s exit, how long it took, and what it printed. */
export interface DeployRun {
  code: number | null;
  ms: number;
  stdout: string;
  stderr: string;
}

/**
 * ⭐ The box's deploy, run against a world that cannot boot (live-ops drive
 * 15): `deploy/dev/update.sh` itself, with its three box commands pointed at
 * the wire port — the restart starts a server on that port with a POISONED
 * `MONGODB_URI` (logging to its own file), the tail is that file's last
 * lines, the health probe is this port's `/healthz` — and its wait bounded
 * at `waitS`. Stop the world first; whatever the poisoned start left on the
 * port is killed before this returns, so `restartWorld()` boots cleanly.
 */
export async function deployIntoBrokenBoot(opts: { waitS: number }): Promise<DeployRun> {
  if (listenerPid() !== null) throw new Error(`deployIntoBrokenBoot: something listens on ${WIRE_PORT} — stopWorld() first`);
  const log = join(WIRE_STATE_ROOT, 'broken-boot.log');
  mkdirSync(WIRE_STATE_ROOT, { recursive: true });
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key === 'VITEST' || key.startsWith('VITEST_')) delete env[key];
  }
  delete env.NODE_OPTIONS;
  const restart =
    `cd ${JSON.stringify(SERVER_PACKAGE)} && ` +
    `PORT=${WIRE_PORT} AUTH_MODE=test SAXONBERG_TEST_WORLD=1 SAXONBERG_ROOT=${JSON.stringify(WIRE_STATE_ROOT)} ` +
    `MONGODB_URI=not-a-mongodb-uri setsid node --import tsx src/preload.js > ${JSON.stringify(log)} 2>&1 < /dev/null &`;
  const t0 = Date.now();
  const run = spawnSync('bash', [join(REPO_ROOT, 'deploy', 'dev', 'update.sh')], {
    env: {
      ...env,
      SAXONBERG_ROOT: WIRE_STATE_ROOT,
      SAXONBERG_UPDATE_RESTART: restart,
      SAXONBERG_UPDATE_LOGS: `tail -n 80 ${JSON.stringify(log)}`,
      SAXONBERG_HEALTH_URL: `http://localhost:${WIRE_PORT}/healthz`,
      SAXONBERG_UPDATE_WAIT_S: String(opts.waitS),
    },
    encoding: 'utf8',
    timeout: (opts.waitS + 120) * 1000,
  });
  const ms = Date.now() - t0;
  const pid = listenerPid();
  if (pid !== null) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // gone between the read and the kill: nothing to reap
    }
  }
  return { code: run.status, ms, stdout: run.stdout ?? '', stderr: run.stderr ?? '' };
}

/**
 * Wait for the world on the wire port to go — a reboot's zero ends the
 * process by itself. Resolves with how long it took; throws past `timeoutMs`.
 */
export async function worldGone(timeoutMs: number): Promise<number> {
  const t0 = Date.now();
  while (listenerPid() !== null) {
    if (Date.now() - t0 > timeoutMs) throw new Error(`worldGone: the world on ${WIRE_PORT} still listens after ${timeoutMs} ms`);
    await new Promise((r) => setTimeout(r, 250));
  }
  return Date.now() - t0;
}

/**
 * ⭐ Kill the owned world with NO shutdown save (money-sweep D9) — a crash,
 * the staged twin of a power cut: SIGKILL, never a SIGTERM first
 * (`restartWorld({ graceMs: 0 })` sends a SIGTERM an instant ahead of its
 * kill, which lets the shutdown sweep start). The world is left stopped;
 * {@link restartWorld} boots it again. Refused unless the world is a test
 * world this run owns.
 */
export async function killWorld(): Promise<TimedStop> {
  if (!isOwnedTestWorld()) throw new Error(`killWorld: ${SERVER_URL()} is not a test world this run owns`);
  const stop = await killWorldNow();
  console.log(describeStop(stop));
  return stop;
}

/**
 * ⭐ Write a `holder_snapshots` record as given (money-sweep D9): a real
 * record's state under a second, non-resident `owner` (the doubled snapshot
 * — the boot audit must alarm), or a malformed `state` (the unreadable read —
 * it must post nothing). Only in a world this run owns.
 */
export async function forceSnapshot(scope: string, owner: string, state: unknown): Promise<void> {
  const res = await postTestRoute('/auth/test-force-snapshot', { scope, owner, state });
  if (!res.ok) throw new Error(`forceSnapshot('${scope}', '${owner}') failed (${res.status}): ${await res.text()}`);
}

/**
 * ⭐ Stand a wage the house OWES `worker` on its book, `units` whole zorkmids
 * (money-sweep Q3): `house payroll` pays only someone on the roster and only
 * up to the arrears standing for them, so a drive that pays a wage by hand
 * stands the debt first — as a shift the house could not pay would have.
 * `house` is a path or `#<id>` (a minted house has only an id). The arrear
 * is keyed by the worker's identity, `/platform/agent/Avatar/<playerId>`.
 */
export async function owe(house: string, worker: Session, units: number): Promise<void> {
  // A character made through char-gen (`Session.embody`) never played by id:
  // its roster names it (a second socket parked at the roster, closed again).
  let playerId = worker.playerId;
  if (!playerId) {
    const { Session: SessionClass } = await import('./session');
    const parked = await SessionClass.openAtRoster(worker.handle);
    parked.session.close();
    playerId = parked.playerId;
  }
  const at = await worldClockNow();
  await stage(house, 'addPayrollArrear', {
    workerKey: `/platform/agent/Avatar/${playerId}`,
    amountMinor: Math.round(units * 100),
    at,
  });
}

/* ──────────────────────── a long-lived world ──────────────────────── */

/**
 * ⭐ Stage `count` past players — nobody's body — with a week of
 * participation, renown and producer history (`testharness
 * standing-history`, as `founder`, who must be a test-world session).
 * Idempotent. Returns how many subjects the world reports.
 */
export async function stageStandingHistory(founder: Session, count: number): Promise<number> {
  const r = await founder.cmd(`testharness standing-history ${count}`);
  const said = await r.said();
  const m = /(\d+) past players have standing history/.exec(said);
  if (!m) throw new Error(`stageStandingHistory: ${JSON.stringify(said.slice(0, 400))}`);
  return Number(m[1]);
}

/* ──────────────────────── the archive (the archive build) ──────────────────────── */

const SERVER_PACKAGE = join(REPO_ROOT, 'packages', 'server');

/**
 * The server's own `.env`, parsed — never printed. The box tool needs its
 * database, but runs in the archive's "hands" directory so its share files
 * and env line never land beside the server's.
 */
function serverDotenv(): Record<string, string> {
  try {
    const out: Record<string, string> = {};
    for (const line of readFileSync(join(SERVER_PACKAGE, '.env'), 'utf8').split('\n')) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*["']?([^"'#\n]*?)["']?\s*$/.exec(line);
      if (m) out[m[1]!] = m[2]!;
    }
    return out;
  } catch {
    return {}; // CI: the environment names the database
  }
}

/**
 * ⭐ A fresh archive fixture: the box, the off-box stand-in and the hands
 * emptied (a drive's first step; the key from a previous run must not be
 * the world's). Refuses while a world listens — it would be holding the old key.
 */
export function resetArchiveFixture(): void {
  if (listenerPid() !== null) throw new Error(`resetArchiveFixture: something listens on ${WIRE_PORT} — stopWorld() first`);
  rmSync(WIRE_ARCHIVE_ROOT, { recursive: true, force: true });
  for (const d of [WIRE_ARCHIVE_DIR, WIRE_ARCHIVE_OFFBOX, WIRE_ARCHIVE_HANDS]) mkdirSync(d, { recursive: true });
}

/** What the box tool printed, and how it exited. */
export interface ArchiveToolRun {
  status: number;
  out: string;
}

/**
 * Run the archive's box tool (`scripts/archive.ts`) as the holders would on
 * the box: in the hands directory (share files and the env line land there),
 * against the worktree's own database and the fixture's box and stand-in.
 */
export function runArchiveTool(args: readonly string[]): ArchiveToolRun {
  const tsx = join(SERVER_PACKAGE, 'node_modules', '.bin', 'tsx');
  const run = spawnSync(tsx, [join(SERVER_PACKAGE, 'scripts', 'archive.ts'), ...args], {
    cwd: WIRE_ARCHIVE_HANDS,
    encoding: 'utf-8',
    env: {
      ...serverDotenv(),
      ...process.env,
      ARCHIVE_DIR: WIRE_ARCHIVE_DIR,
      ARCHIVE_OFFBOX_URL: `file://${WIRE_ARCHIVE_OFFBOX}`,
      PORT: String(WIRE_PORT),
      DEPLOY_ENV: 'wire',
      NODE_OPTIONS: '',
    },
  });
  const out = `${run.stdout ?? ''}${run.stderr ?? ''}`.trim();
  console.log(`wire: archive ${args[0] ?? ''} → ${run.status}: ${out}`);
  return { status: run.status ?? -1, out };
}

/** Move the current share files aside (a re-key refuses to replace them: older copies still need them). */
export function setSharesAside(tag: string): void {
  for (const f of ['pm.share', 'archivist.share']) {
    const from = join(WIRE_ARCHIVE_HANDS, f);
    if (existsSync(from)) renameSync(from, join(WIRE_ARCHIVE_HANDS, `${tag}-${f}`));
  }
}

/** The copies on the box and in the stand-in, by name. */
export function archiveCopies(): { box: string[]; offBox: string[] } {
  const list = (d: string) => (existsSync(d) ? readdirSync(d).filter((n) => n.endsWith('.age')).sort() : []);
  return { box: list(join(WIRE_ARCHIVE_DIR, 'copies')), offBox: list(WIRE_ARCHIVE_OFFBOX) };
}

/** A copy's file name for `at` (the server's `ArchiveStore.nameFor`: to the second, `-hand` by hand). */
function copyName(at: number, byHand: boolean): string {
  const iso = new Date(at).toISOString();
  const hms = `${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}`;
  return `archive-${iso.slice(0, 10)}T${hms}Z${byHand ? '-hand' : ''}.age`;
}

/**
 * Pre-place every name the next copy could take in the off-box stand-in —
 * each second of the next twenty, nightly and by hand — so its off-box
 * landing is refused: off-box storage refusing a copy, staged. ⚠ Twenty
 * seconds, not minutes: a late copy a restart later must land.
 */
export function refuseTonight(): void {
  const now = Date.now();
  for (let s = 0; s < 20; s++) {
    for (const byHand of [false, true]) {
      const f = join(WIRE_ARCHIVE_OFFBOX, copyName(now + s * 1000, byHand));
      if (!existsSync(f)) writeFileSync(f, 'already here');
    }
  }
}

/** The stand-in path of a copy (to try an overwrite or a delete against it). */
export function offBoxPath(name: string): string {
  return join(WIRE_ARCHIVE_OFFBOX, name);
}

/**
 * Run one database snippet against the worktree's own database, with the
 * world DOWN (staged loss, a backdated row). Refuses the live database and
 * a listening world. `body` sees `db`; whatever it returns is printed as JSON.
 */
function withWorldDatabase(what: string, body: string): unknown {
  const refusal = databaseRefusal();
  if (refusal) throw new Error(refusal);
  if (listenerPid() !== null) throw new Error(`${what}: something listens on ${WIRE_PORT} — stopWorld() first`);
  const run = spawnSync(
    'node',
    [
      '-e',
      "const { MongoClient } = require('mongodb'); const c = new MongoClient(process.env.MONGODB_URI); " +
        "c.connect().then(async () => { const db = c.db(process.env.MONGODB_DATABASE || 'saxonberg'); " +
        `const out = await (async () => { ${body} })(); console.log(JSON.stringify(out ?? null)); })` +
        '.then(() => c.close()).catch((e) => { console.error(e.message); process.exit(1); });',
    ],
    { cwd: SERVER_PACKAGE, encoding: 'utf-8', env: { ...serverDotenv(), ...process.env, NODE_OPTIONS: '' } },
  );
  if (run.status !== 0) throw new Error(`${what} failed: ${run.stderr.trim()}`);
  return JSON.parse(run.stdout.trim() || 'null') as unknown;
}

/**
 * ⭐ Stage the world's DATE (culture-language drive step 12): with the world
 * down, rewrite the clock's one row (`world_state.elapsedGameTimeS`) so the
 * next boot resumes at `gameSeconds`. A holiday months off (1 Ingot) is a
 * staged date, never a walked span — nothing in the skipped interval fires,
 * which is exactly what a blocking drive may not wait for and the soak
 * drive walks instead. Time only runs forward: an earlier instant refuses.
 * Pair it with {@link stopWorld} before and {@link restartWorld} after.
 */
export function stageClockAt(gameSeconds: number): number {
  return withWorldDatabase(
    'stageClockAt',
    `const rows = await db.collection('world_state').find({}).toArray();
     if (rows.length !== 1) throw new Error('stageClockAt: world_state holds ' + rows.length + ' rows, not one');
     if (rows[0].elapsedGameTimeS > ${gameSeconds}) throw new Error('stageClockAt: the clock is at ' + rows[0].elapsedGameTimeS + ' s, past ${gameSeconds} s — time only runs forward');
     await db.collection('world_state').updateOne({ _id: rows[0]._id }, { $set: { elapsedGameTimeS: ${gameSeconds} } });
     return rows[0].elapsedGameTimeS;`,
  ) as number;
}

/**
 * ⭐ **Start a season drive near its date** (soak, 2026-12-28). Brings the
 * world to the next `hour` of day `from` of the 360-day year by STAGING the
 * date — the world stopped, {@link stageClockAt}, the world booted again —
 * instead of climbing to it: a soak jump goes six game hours at a time, so
 * sixty days were 240 settles, and river-a, river-d and field-population
 * spent their whole step limit on the way. Already inside `[from, to)`,
 * nothing moves.
 *
 * Setup only, and only for days no checkpoint reads: nothing fires in the
 * skipped interval. The span under test is still walked. It runs before any
 * drive body is made — a body would come out of the gap starved — so an open
 * session refuses. The default hour is before the day shifts start, so a
 * drive that wants somebody at their post walks the last hours to them.
 *
 * ⚠ Give the hook that calls it room for a stop and a boot
 * ({@link SEASON_STAGE_TIMEOUT_MS}).
 */
export async function stageSeason(from: number, to: number, hour = 5): Promise<void> {
  if (!isOwnedTestWorld()) throw new Error('stageSeason: only in a world this run owns');
  const { Session: SessionClass } = await import('./session');
  const inWorld = SessionClass.inWorldSessions().map((s) => s.handle);
  if (inWorld.length > 0) {
    throw new Error(`stageSeason: close every session first (open: ${inWorld.join(', ')})`);
  }
  const DAY = 86_400;
  const YEAR = 360 * DAY;
  const now = await worldClockNow();
  const day = Math.floor((now % YEAR) / DAY);
  if (day >= from && day < to) return;
  let target = Math.floor(now / YEAR) * YEAR + from * DAY + hour * 3600;
  if (target <= now) target += YEAR;
  // A stop takes real time, and the clock runs until it: close enough to
  // the date that the stop could pass it, the last of it is walked.
  if (target - now < 6 * 3600) {
    await advanceWorldClock(`${Math.ceil(target - now)} seconds`);
    return;
  }
  await stopWorld();
  const was = stageClockAt(target);
  // eslint-disable-next-line no-console -- the staged date, said where the run's log reads it
  console.log(`wire: the date staged — the clock was at ${Math.round(was)} s, now ${target} s (day ${from}, ${hour}:00)`);
  await restartWorld();
}

/** What a hook that calls {@link stageSeason} allows: a full stop grace, and the half hour the soak lane gives a boot. */
export const SEASON_STAGE_TIMEOUT_MS = 2_400_000;

/** ⚠ Staged loss: delete the rows of `collection` matching `filter` (world down). How many went. */
export function stageLoss(collection: string, filter: Record<string, unknown>): number {
  const n = withWorldDatabase(
    'stageLoss',
    `return (await db.collection(${JSON.stringify(collection)}).deleteMany(${JSON.stringify(filter)})).deletedCount;`,
  ) as number;
  console.log(`wire: staged loss — ${n} row(s) of ${collection}`);
  return n;
}

/**
 * ⭐ Add an index by hand to the worktree's own database, as a stale one
 * would stand on a long-lived world (#281) — an index no
 * schema doc declares. Refuses the live database; a world may be up (the
 * boot that follows is what drops it).
 */
export function stageIndex(
  collection: string,
  keys: Record<string, 1 | -1>,
  options: { name: string; unique?: boolean; partialFilterExpression?: Record<string, unknown> },
): string {
  const refusal = databaseRefusal();
  if (refusal) throw new Error(refusal);
  const run = spawnSync(
    'node',
    [
      '-e',
      "const { MongoClient } = require('mongodb'); const c = new MongoClient(process.env.MONGODB_URI); " +
        "c.connect().then(async () => { const db = c.db(process.env.MONGODB_DATABASE || 'saxonberg'); " +
        `console.log(JSON.stringify(await db.collection(${JSON.stringify(collection)}).createIndex(${JSON.stringify(keys)}, ${JSON.stringify(options)}))); })` +
        '.then(() => c.close()).catch((e) => { console.error(e.message); process.exit(1); });',
    ],
    { cwd: SERVER_PACKAGE, encoding: 'utf-8', env: { ...serverDotenv(), ...process.env, NODE_OPTIONS: '' } },
  );
  if (run.status !== 0) throw new Error(`stageIndex failed: ${run.stderr.trim()}`);
  console.log(`wire: staged index ${collection}.${options.name}`);
  return JSON.parse(run.stdout.trim()) as string;
}

/** The names of every index on `collection` in the worktree's own database (read-only). */
export function indexNames(collection: string): string[] {
  const run = spawnSync(
    'node',
    [
      '-e',
      "const { MongoClient } = require('mongodb'); const c = new MongoClient(process.env.MONGODB_URI); " +
        "c.connect().then(async () => { const db = c.db(process.env.MONGODB_DATABASE || 'saxonberg'); " +
        `console.log(JSON.stringify((await db.collection(${JSON.stringify(collection)}).indexes()).map((i) => i.name))); })` +
        '.then(() => c.close()).catch((e) => { console.error(e.message); process.exit(1); });',
    ],
    { cwd: SERVER_PACKAGE, encoding: 'utf-8', env: { ...serverDotenv(), ...process.env, NODE_OPTIONS: '' } },
  );
  if (run.status !== 0) throw new Error(`indexNames failed: ${run.stderr.trim()}`);
  return JSON.parse(run.stdout.trim()) as string[];
}

/**
 * Move every archive copy `byMs` into the past (world down) — a night the
 * server missed, staged: no copy is newer than the last copy hour.
 */
export function backdateCopies(byMs: number): void {
  withWorldDatabase(
    'backdateCopies',
    `return (await db.collection('archive_events').updateMany({ kind: 'copy' }, { $inc: { at: -${byMs} } })).modifiedCount;`,
  );
}

/**
 * ⭐ Every collection's size, data plus indexes, in bytes (data-capacity D1):
 * what the bench's growth is read from, before the first arrival and after the
 * last act. Read-only, so it runs against a listening world and against
 * whatever database the environment names, the live one included. ⛔ Never a
 * `/stats` field: `/stats` is public, and this is a command per collection.
 * Falls back to the database's total when the tier refuses per-collection stats.
 */
export function storageSnapshot(): Record<string, number> {
  const run = spawnSync(
    'node',
    [
      '-e',
      "const { MongoClient } = require('mongodb'); const c = new MongoClient(process.env.MONGODB_URI); " +
        "c.connect().then(async () => { const db = c.db(process.env.MONGODB_DATABASE || 'saxonberg'); const out = {}; " +
        "try { for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) { " +
        "const [s] = await db.collection(name).aggregate([{ $collStats: { storageStats: {} } }]).toArray(); " +
        "out[name] = (s?.storageStats?.size ?? 0) + (s?.storageStats?.totalIndexSize ?? 0); } } " +
        "catch (e) { const s = await db.stats(); for (const k of Object.keys(out)) delete out[k]; out['(all: ' + e.codeName + ')'] = s.dataSize + s.indexSize; } " +
        "console.log(JSON.stringify(out)); }).then(() => c.close()).catch((e) => { console.error(e.message); process.exit(1); });",
    ],
    { cwd: SERVER_PACKAGE, encoding: 'utf-8', env: { ...serverDotenv(), ...process.env, NODE_OPTIONS: '' } },
  );
  if (run.status !== 0) throw new Error(`storageSnapshot failed: ${run.stderr.trim()}`);
  return JSON.parse(run.stdout.trim()) as Record<string, number>;
}

/** One collection's storage, with its indexes by name (what {@link storageSnapshot} sums away). */
export interface CollectionStats {
  count: number;
  /** Uncompressed data bytes. */
  size: number;
  avgObjSize: number;
  totalIndexSize: number;
  indexSizes: Record<string, number>;
}

/**
 * ⭐ One collection's `$collStats`, index by index — the drive's read of what a
 * build removed (audience-writes D11: the frame store's text index is ~40 % of
 * its footprint, and a sum cannot show it gone). A collection that does not
 * exist yet reads as empty.
 */
export function collectionStats(name: string): CollectionStats {
  const run = spawnSync(
    'node',
    [
      '-e',
      "const { MongoClient } = require('mongodb'); const c = new MongoClient(process.env.MONGODB_URI); " +
        "c.connect().then(async () => { const db = c.db(process.env.MONGODB_DATABASE || 'saxonberg'); " +
        "const [s] = await db.collection(process.argv[1]).aggregate([{ $collStats: { storageStats: {} } }]).toArray().catch(() => []); " +
        "const t = s?.storageStats ?? {}; " +
        "console.log(JSON.stringify({ count: t.count ?? 0, size: t.size ?? 0, avgObjSize: t.avgObjSize ?? 0, totalIndexSize: t.totalIndexSize ?? 0, indexSizes: t.indexSizes ?? {} })); })" +
        ".then(() => c.close()).catch((e) => { console.error(e.message); process.exit(1); });",
      name,
    ],
    { cwd: SERVER_PACKAGE, encoding: 'utf-8', env: { ...serverDotenv(), ...process.env, NODE_OPTIONS: '' } },
  );
  if (run.status !== 0) throw new Error(`collectionStats(${name}) failed: ${run.stderr.trim()}`);
  return JSON.parse(run.stdout.trim()) as CollectionStats;
}

/**
 * ⭐ Read rows of one collection straight from this world's database — a
 * STAGED read for what no player surface shows (audience-writes: renown
 * rows by scope, who heard whom). Read-only; `filter` is a Mongo filter.
 */
export function storedRows(name: string, filter: Record<string, unknown> = {}): Array<Record<string, unknown>> {
  const run = spawnSync(
    'node',
    [
      '-e',
      "const { MongoClient } = require('mongodb'); const c = new MongoClient(process.env.MONGODB_URI); " +
        "c.connect().then(async () => { const db = c.db(process.env.MONGODB_DATABASE || 'saxonberg'); " +
        "const rows = await db.collection(process.argv[1]).find(JSON.parse(process.argv[2])).toArray(); " +
        "console.log(JSON.stringify(rows)); }).then(() => c.close()).catch((e) => { console.error(e.message); process.exit(1); });",
      name,
      JSON.stringify(filter),
    ],
    { cwd: SERVER_PACKAGE, encoding: 'utf-8', env: { ...serverDotenv(), ...process.env, NODE_OPTIONS: '' }, maxBuffer: 64 * 1024 * 1024 },
  );
  if (run.status !== 0) throw new Error(`storedRows(${name}) failed: ${run.stderr.trim()}`);
  return JSON.parse(run.stdout.trim()) as Array<Record<string, unknown>>;
}

export { WIRE_ARCHIVE_DIR, WIRE_ARCHIVE_OFFBOX, WIRE_ARCHIVE_HANDS, WIRE_ARCHIVE_ENV };
