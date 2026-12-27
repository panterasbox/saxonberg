/**
 * WorldClockApi — thin facade over the world-clock substrate.
 *
 * Stable caller-facing surface. The orchestration + registry resolution
 * live in the hot-reloadable {@link WorldClockLogic} singleton at
 * `/platform/idea/api/worldclock`, reached synchronously via
 * `StuffApi.singletonSync`; the Logic resolves the
 * `WorldClockRegistry` singleton (at `/platform/idea/registry/WorldClockRegistry`) where
 * all clock state actually lives. `dest /platform/idea/api/worldclock` reloads
 * the Logic; the Registry's state is unaffected.
 *
 * The Registry's public methods carry a gate that admits this module
 * AND the logic singleton (`FromTemplate('/platform/idea/api/worldclock')`), so
 * external code that grabs the Registry Stuff via
 * `StuffApi.findByTemplatePath` still cannot call its methods. The
 * narrow-entry pattern holds: state has one home, and one
 * structurally-enforced path between callers and it.
 *
 * `shutdown()` keeps its `SystemRoot` gate on this
 * forwarder so the null-caller process-boundary requirement is
 * unchanged.
 */

import type { Stuff } from '../lib/stuff/Stuff';
import { Quantity } from '../lib/quantity';
import type { Calendar, CalendarDate } from '../lib/time/Calendar';
import { SecurityApi } from './security';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { CallSecurity, TestOnly } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { ExecutionContextApi } from './execution-context';
import { SecurityError } from '../lib/security/errors';
import { WorldClockLogic } from '../platform/idea/api/WorldClockLogic';
import { fileURLToPath } from 'url';

// DI seam: re-exported so `WorldClockRegistry` registers its class through
// this facade rather than importing the logic singleton directly (the
// no-import-from-*Logic rule). The load-time mechanism lives in
// `WorldClockLogic`; this is a pure pass-through re-export.
export { registerWorldClockRegistryClass } from '../platform/idea/api/WorldClockLogic';

/* ─────────────────────────── public surface types ─────────────────────────── */

export type ClockCallback = (handle: ClockHandle) => void;

export interface ScheduleOpts {
  /** When set, the schedule auto-cancels if this Stuff destructs. */
  host?: Stuff;
  /**
   * ⭐ Fire as the named SYSTEM (call-security pass D3) — see
   * `ScheduleApi`'s option of the same name. Honored only from the Api tier
   * or a kernel singleton; anyone else naming it throws.
   */
  system?: string;
  /** Free-form label for bulk cancel via `cancelByTag`. */
  tag?: string;
  /**
   * ⭐ An `every` whose work is a function of NOW, not of how many periods
   * passed (a roster pass, a repop sweep): when the clock is behind by
   * several periods it fires ONCE, at the latest, rather than once per
   * missed period. Without it a forty-day `advance` queued ~960 async
   * passes per hourly schedule and the world answered nothing for minutes
   * (the assembly drive). Leave it off for anything that ACCUMULATES per
   * period.
   */
  coalesce?: boolean;
  /**
   * ⭐ Called once when work an access token began is stopped at this
   * schedule's step (cms D9): the token was revoked or has expired, the
   * character was told the `Stopped:` line, and the schedule is cancelled.
   * Whatever waited on the step ends here — a script's resume ends the
   * script (`token-stopped`) rather than waiting forever.
   */
  onStop?: () => void;
}

/**
 * Live handle onto a registered schedule. `nextFireAt` and
 * `fireCount` read through to the underlying record, so they stay
 * accurate as the schedule fires / advances; `nextFireAt` is `null`
 * once the schedule is cancelled or expired.
 */
export interface ClockHandle {
  readonly id: string;
  readonly nextFireAt: Quantity<'s'> | null;
  readonly fireCount: number;
  cancel(): void;
}

export interface WorldClockSnapshot {
  elapsedGameTimeS: number;
  lastShutdownRealMs: number;
}

/**
 * Partial calendar pattern for `cron` (Wave 3). Declared now,
 * consumed once the calendar lands.
 */
export interface CronPattern {
  weekday?: number | string;
  monthday?: number;
  month?: number | string;
  hour?: number;
  minute?: number;
}

/* ─────────────────────────── logic resolution ─────────────────────────── */

const LOGIC_PATH = '/platform/idea/api/worldclock';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/WorldClockLogic', import.meta.url)
);

/** Resolve the HMR-able WorldClockLogic singleton (sync). */
function logic(): WorldClockLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'WorldClockLogic'
      ) as typeof WorldClockLogic | null) ?? WorldClockLogic)()
  );
}

/* ─────────────────────────── WorldClockApi ─────────────────────────── */

export class WorldClockApi {
  private constructor() {}

  /**
   * The time scale (game-seconds per real-second): 4.25, the Compact's
   * *The World Clock* provision 1.2 — a game day is about five hours and
   * forty minutes. A code constant, never stored: a boot resumes the
   * elapsed time at this rate, so changing the scale is this line and
   * the law, nothing else (one-clock D5).
   */
  static readonly DEFAULT_SCALE = 4.25;

  /** Crash-backstop snapshot cadence (module constant, not a setting). */
  static readonly SNAPSHOT_INTERVAL_MS = 5 * 60 * 1000;

  /* ──────────────────── core queries / control ──────────────────── */

  public static getNow(): Quantity<'s'> {
    return logic().getNow();
  }

  public static getScale(): number {
    return logic().getScale();
  }

  /**
   * Move the clock's rate. ⛔ Test code only (one-clock D18): the scale is a
   * constant ({@link WorldClockApi.DEFAULT_SCALE}) and nothing in the game
   * changes it — a test sets one for its own arithmetic (`lint:clock-scale`
   * counts them). Refuses a scale that is not a positive finite number.
   */
  public static setScale(scale: number): void {
    SecurityApi.assertTestOnly('setScale');
    logic().setScale(scale);
  }

  /**
   * Convert a span of game seconds to the real seconds it takes at the
   * clock's current scale (`gameS / scale`). The one conversion off the
   * world clock: a duration that must run on real seconds (a breath, a
   * scheduler timer, a crossing's wall-clock wait) reads it here rather
   * than dividing by {@link WorldClockApi.getScale} inline. A pure read of
   * the scale — no guard, because {@link WorldClockApi.setScale} refuses a
   * scale that is not a positive finite number.
   */
  public static toRealSeconds(gameS: number): number {
    return logic().toRealSeconds(gameS);
  }

  /**
   * Convert a span of real seconds to the game seconds the world clock
   * advances in it at the current scale (`realS * scale`). The inverse of
   * {@link WorldClockApi.toRealSeconds}, for the sites that scale a real
   * duration up to game time.
   */
  public static toGameSeconds(realS: number): number {
    return logic().toGameSeconds(realS);
  }

  /**
   * ⭐ The real instant (epoch ms) game second `gameS` fell at — over a
   * pause, a jump and a restart, which a span ({@link toRealSeconds}) cannot
   * say: while the world is down the game clock stands still. Known back to
   * the end of the run before this one; before that, reckoned at that run's
   * rate. For a record kept in game time asked against one kept in real time
   * (a seat's dates against a vote's close). On the clock {@link wallNowMs} reads.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static realAt(gameS: number): number {
    return logic().realAt(gameS);
  }

  public static pause(): void {
    logic().pause();
  }

  public static resume(): void {
    logic().resume();
  }

  public static isPaused(): boolean {
    return logic().isPaused();
  }

  /**
   * ⭐ **The real instant now, in epoch milliseconds** — the one wall-clock
   * read for anything that keeps a REAL deadline (front-page D1: the
   * floor's windows, its votes). `Date.now()` plus a test world's wall
   * jump ({@link WorldClockApi.advanceWall}); the game clock
   * ({@link WorldClockApi.getNow}) is a different clock and never moves
   * with it.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static wallNowMs(): number {
    return logic().wallNowMs();
  }

  /**
   * Move the WALL clock forward by `ms`, in a test world only (front-page
   * D7). Nothing fires and nothing is replayed — a real deadline acts at
   * the first read at or after its instant — so there is no cap. The game
   * clock does not move. Memory only: a restart drops the jump.
   *
   * @internal A test seam: not callable outside a test world, so not visible.
   */
  @TestOnly(
    'In a test world, move the wall clock with `testharness wall-advance ' +
      '<dur>` (or the wire harness\u2019s advanceWallClock). Nothing in the ' +
      'game moves real time.',
  )
  public static advanceWall(ms: number): void {
    logic().advanceWall(ms);
  }

  /**
   * ⛔ **A TEST SEAM. In a normal runtime this method does not exist.**
   *
   * Move world-time forward by `by`, firing every schedule the skipped
   * interval contains — one-shots once, an `every` once per missed
   * period, in deadline order.
   *
   * It exists because a game day is about five real hours and forty
   * minutes, so a *test* cannot observe anything a slow system does over a season. The slow
   * systems themselves need nothing from it: a sap run, a lactation
   * curve and a fleece's year are all reconcile-on-read, and the realm
   * reaches them by living. Only a scheduled act needs the interval
   * actually walked, which is what the drain does.
   *
   * ⚠⚠ **It is NOT an in-world capability, and the earlier version of
   * this comment claiming it was is the mistake the `@TestOnly` marker
   * exists to make unrepeatable.** Nothing a player does moves the
   * realm's clock; there is one clock, it is global, and a jump ages
   * every reconcile-on-read system in the world at once. An
   * immersion-breaking act is not made acceptable by being receipted.
   *
   * The two clock seams are different instruments:
   *
   *   - `_advanceForTesting(realMs)` moves the **injected real clock**,
   *     and only works where a now-provider was injected — so,
   *     in-process unit tests. 44 unit cases walk real game years that
   *     way.
   *   - `advance(by)` moves the **game-time anchor** on a live running
   *     world, and is what a wire drive has to use: it speaks to the
   *     server over a socket and cannot inject anything.
   *
   * ⚠ A jump of years is a loop of thousands of fires. Jump a season at
   * a time. ⚠ And it **throws while the clock is paused** — a paused
   * clock cannot fire, so a jump there would strand every schedule in
   * the interval.
   *
   * @param by game-time to skip, as a `Quantity<'s'>` or a duration
   *   string in the same format `after()` accepts (`'3 days'`,
   *   `'5 minutes'`).
   *
   * @internal ⭐ Not author surface, and the `callable == visible ==
   *   cared-about` invariant makes that mandatory rather than tidy: in
   *   any world an author is working in, this is not callable, so it
   *   must not be visible in the generated docs either.
   */
  @TestOnly(
    'In a test world, move the clock with `testharness clock-advance ' +
      '<dur>` (a day at most; a span step belongs in a .soak. file). ' +
      'Nothing in the game moves the realm\u2019s clock: there is one ' +
      'clock, it is global, and a jump ages every reconcile-on-read ' +
      'system in the world at once. A slow system reaches its own state ' +
      'by being read, so it needs nothing from here \u2014 pin the ' +
      'arithmetic in a unit test instead (Producing.test.ts and ' +
      'SapStandard.test.ts walk real game years that way). A wire drive ' +
      'that genuinely needs the skipped interval WALKED must own the ' +
      'world it is driving: run it with WIRE_BOOT=1.',
  )
  public static advance(by: Quantity<'s'> | string): void {
    logic().advance(by);
  }

  /**
   * A duration, as game-seconds, in exactly the grammar `after()`,
   * `every()` and `advance()` take (`'90 minutes'`, `'1.5 days'`). A
   * pure parse: the clock does not move and nothing is scheduled.
   *
   * @throws the clock's own message for a duration it cannot parse.
   */
  public static durationSeconds(d: Quantity<'s'> | string): number {
    return logic().durationSeconds(d);
  }

  /* ──────────────────── persistence (own-thing model) ──────────────────── */

  public static snapshot(): WorldClockSnapshot {
    return logic().snapshot();
  }

  public static restore(snap: WorldClockSnapshot): void {
    logic().restore(snap);
  }

  /**
   * Shut the clock down gracefully: pause game-time and persist the
   * elapsed-game-time anchor so the next boot resumes continuously.
   *
   * `SystemRoot`-gated: only the empty-stack process-boundary caller
   * (the `AppBootstrap.shutdown` sequence) has a `null` caller. Every
   * game, eval, scheduled-callback, and network context runs under a
   * frame (non-null caller) and is denied — nothing in-world can
   * freeze world-time. (The boot itself is the Registry's own
   * `onCreate` — self-warming via the boot manifest.)
   */
  @CallSecurity(SecurityPolicies.SystemRoot)
  public static async shutdown(): Promise<void> {
    await logic().shutdown();
  }

  /* ──────────────────── scheduling primitives ──────────────────── */

  /** `system:` is the Api tier's and the kernel singletons' alone (D3). */
  static #assertSystemNamer(opts: ScheduleOpts | undefined): void {
    if (opts?.system === undefined) return;
    if (SecurityPolicies.SystemNamer.allows(ExecutionContextApi.getCaller(), WorldClockApi, 'every')) return;
    throw new SecurityError(
      `WorldClockApi: only the Api tier or a kernel singleton may run work as the system ('${opts.system}')`,
    );
  }

  public static after(
    delay: Quantity<'s'> | string,
    cb: ClockCallback,
    opts?: ScheduleOpts
  ): ClockHandle {
    WorldClockApi.#assertSystemNamer(opts);
    return logic().after(delay, cb, opts);
  }

  public static at(
    deadline: Quantity<'s'>,
    cb: ClockCallback,
    opts?: ScheduleOpts
  ): ClockHandle {
    WorldClockApi.#assertSystemNamer(opts);
    return logic().at(deadline, cb, opts);
  }

  public static every(
    interval: Quantity<'s'> | string,
    cb: ClockCallback,
    opts?: ScheduleOpts & { startAt?: Quantity<'s'>; runs?: number }
  ): ClockHandle {
    WorldClockApi.#assertSystemNamer(opts);
    return logic().every(interval, cb, opts);
  }

  /** Cancel every schedule with `tag`; if `host` given, AND on host identity. */
  public static cancelByTag(tag: string, host?: Stuff): number {
    return logic().cancelByTag(tag, host);
  }

  public static cancelByHost(host: Stuff): number {
    return logic().cancelByHost(host);
  }

  /**
   * ⭐ A host came back into the story after `deltaS` game seconds away
   * (cast-in-winter D7): shift every schedule it holds by the absence and
   * release the ones held while it was out. Called by `ContainmentApi.move`.
   * @internal
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/ContainmentLogic#ContainmentLogic'))
  public static rebaseHost(host: Stuff, deltaS: number): number {
    return logic().rebaseHost(host, deltaS);
  }

  /**
   * Cancel every schedule registered from `scope`'s circle context — the
   * sandbox reap seam (continuations die with their circle). @internal
   */
  public static cancelAllForScope(scope: string): number {
    return logic().cancelAllForScope(scope);
  }

  /* ──────────────────── calendar-aware scheduling ──────────────────── */

  /**
   * Fire once at an absolute calendar date. A `CalendarDate` is
   * composed to a deadline; a string is parsed via the calendar's
   * `parseDate`. Defaults to `DefaultCalendar`.
   */
  public static onDate(
    date: CalendarDate | string,
    cb: ClockCallback,
    opts?: ScheduleOpts & { calendar?: Calendar }
  ): ClockHandle {
    return logic().onDate(date, cb, opts);
  }

  /**
   * Fire on every calendar date matching a partial pattern. Self-
   * rescheduling: each fire recomputes the next matching deadline.
   */
  public static cron(
    pattern: CronPattern,
    cb: ClockCallback,
    opts?: ScheduleOpts & { calendar?: Calendar }
  ): ClockHandle {
    return logic().cron(pattern, cb, opts);
  }

  /* ──────────────────── test seams ──────────────────── */

  static _setNowProviderForTesting(fn: () => number): void {
    SecurityApi.assertTestOnly('_setNowProviderForTesting');
    logic()._setNowProvider(fn);
  }

  static _resetForTesting(): void {
    SecurityApi.assertTestOnly('_resetForTesting');
    // Force the lazy-create when no Registry exists yet, so callers
    // get a freshly-reset clock instead of one that the next access
    // would mint with `Date.now()` already baked into the anchor.
    logic()._resetForTesting();
  }

  static _advanceForTesting(realMs: number): void {
    SecurityApi.assertTestOnly('_advanceForTesting');
    logic()._advanceForTesting(realMs);
  }
}

SecurityApi.decorateApiClass(WorldClockApi);
