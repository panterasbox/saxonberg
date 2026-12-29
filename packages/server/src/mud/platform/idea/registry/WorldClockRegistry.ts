/**
 * WorldClockRegistry — singleton Idea holding world-clock state and
 * scheduling. Lives at `/platform/idea/registry/WorldClockRegistry`. The thin
 * `WorldClockApi` facade at `api/worldclock.ts` is the only legitimate
 * caller — every public method on this class carries
 * `@CallSecurity(FromModule('/api/worldclock#WorldClockApi'))` so
 * the security gate denies any other module's call. External code that
 * grabs the Registry instance via `StuffApi.findByTemplatePath` gets a
 * reference but `SecurityError` is thrown on any method call.
 *
 * State held here:
 *   - Anchor pair (`anchorGameTimeS`, `anchorRealMs`) + `scale` +
 *     `paused` — the math behind `getNow()` (D1 own-thing model). The
 *     scale is never stored: a boot resumes at
 *     `WorldClockApi.DEFAULT_SCALE` (one-clock D5); only a test moves it.
 *   - Injectable real clock (`nowMs`) and test-mode flag.
 *   - `schedules` registry, kept by what is asked of it (`deadlines`: what
 *     is due and what is next; `keyed`: a host's, a tag's, a circle's), the
 *     deadline-armed `heartbeat` handle, and
 *     the periodic `snapshotBackstop` handle.
 *
 * HMR-aware: reload of `api/worldclock.ts` only drops the cached
 * pointer in the Api; this Stuff's state survives. Reload of THIS file
 * re-clones the Registry (state resets, `onCreate` re-runs
 * idempotently) per HotReloadApi's pattern.
 *
 * Field privacy uses TypeScript `private` (not `#`) — instance methods
 * dispatch through the call-security proxy, and `#`-private slots
 * aren't reachable through the proxy receiver. The lock here comes
 * from the `@CallSecurity` decorator on every public method, plus the
 * Inter-Stuff Contract (only methods are external surface).
 */

import { MixinApi } from '../../../api/mixin';
import { SecurityApi } from '../../../api/security';
import { GrammarApi } from '../../../api/grammar';
import { Idea } from '../../../lib/stuff/Idea';
import type { VetoResult } from '../../../lib/errors';
import { SecurityError } from '../../../lib/security/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { Quantity } from '../../../lib/quantity';
import type { Calendar, CalendarDate } from '../../../lib/time/Calendar';
import { DeadlineQueue } from '../../../lib/collections/DeadlineQueue';
import { TrackedIndex } from '../../../lib/collections/TrackedIndex';
import { DefaultCalendar } from '../../../lib/time/DefaultCalendar';
import { WorldClockState } from '../../../lib/time/WorldClockState';
import { ScheduleApi, type ScheduleHandle } from '../../../api/schedule';
import {
  type ContinuationClaim,
  ExecutionContextApi,
  OMNI_SCOPE,
} from '../../../api/execution-context';
import { EventApi, type Subscription } from '../../../api/event';
import { Events } from '../../../lib/events';
import type {
  ClockCallback,
  ClockHandle,
  CronPattern,
  ScheduleOpts,
  WorldClockSnapshot,
} from '../../../api/worldclock';
import { WorldClockApi } from '../../../api/worldclock';
import { AppApi } from '../../../api/app';
import { WeatherApi } from '../../../api/weather';
import { FireApi } from '../../../api/fire';
import { AddressApi } from '../../../api/address';
import { CelestialApi } from '../../../api/celestial';
import { CAMPUS_LATITUDE } from '../api/CelestialLogic';
import { EARTH_LIKE } from '../../../lib/time/CelestialProfile';
import { WEATHER_DEFAULTS } from '../../../lib/weather/WeatherType';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
/**
 * Gate every public Registry method to the Api facade, the
 * `WorldClockLogic` singleton (caller template path `/platform/idea/api/worldclock`,
 * which actually forwards every call), OR an internal `this.foo()` call
 * from within the Registry itself. The proxy intercepts ALL method
 * dispatches (including `this`-calls inside method bodies), so a method
 * like `boot()` that delegates to `this.restore(...)` would otherwise
 * be denied — caller and target are both this Registry's proxy on
 * internal calls, which `SelfOnly` permits.
 */
const WorldClockApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/worldclock#WorldClockApi'),
  SecurityPolicies.FromTemplate('/platform/idea/api/worldclock'),
  SecurityPolicies.SelfOnly,
);

const MS_PER_SECOND = 1000;

/** See `WorldClockApi`'s explanation — fractional second-drift tolerance. */
const FIRE_EPSILON_S = 1e-9;

/** Game-seconds in a game day — for the advance log line's game-day read. */
const SECONDS_PER_GAME_DAY_LOG = 86_400;


interface Schedule {
  id: string;
  /** Its place in the order of registration: two due at one second fire in it. */
  seq: number;
  /** null = cancelled / expired. ⚠ Written by `retime` alone, which keeps `deadlines`. */
  nextFireAtS: number | null;
  intervalS: number | null; // null = one-shot
  remainingRuns: number | null; // null = unbounded
  fireCount: number;
  cb: ClockCallback;
  host: Stuff | null;
  tag: string | null;
  /**
   * ⭐ Held, not fired: it came due while its host was out of the story
   * (cast-in-winter D7). Nowhere has no clock; `rebaseHost` shifts it by the
   * time away and lets it go again.
   */
  suspended?: boolean;
  hostSub: Subscription<unknown> | null;
  handle: ClockHandle;
  /**
   * Circle scope captured at registration. The heartbeat runs under an
   * omni maintenance root; a scoped schedule's callback is re-rooted
   * under its birth scope so circle-registered clock work stays
   * governed by the containment layers (the ScheduleApi precedent).
   * `null` for every field/system registration — no extra work.
   */
  birthScope: string | null;
  /** Fire once for a backlog of missed periods (`ScheduleOpts.coalesce`). */
  coalesce: boolean;
  /**
   * ⭐⭐ The act it continues (tropes D2) — who was acting when it was armed
   * (or the system it names, `ScheduleOpts.system`), that act's id and
   * cause — replanted on every fire, so a clock callback acts as its
   * starter, within the starter's act, and never as whoever moved the
   * clock.
   */
  continuation: ContinuationClaim;
  /** Told when the work's token stops it at a step (`ScheduleOpts.onStop`, cms D9). */
  onStop: (() => void) | null;
}

/** The three things a schedule is asked for by. */
const hostKey = (host: Stuff): string => `host:${host.stuffId}`;
const tagKey = (tag: string): string => `tag:${tag}`;
const scopeKey = (scope: string): string => `scope:${scope}`;

const WorldClockRegistryBase = Idea;

export default class WorldClockRegistry extends WorldClockRegistryBase {
  /**
   * engine bookkeeping that happens to be Stuff-shaped: a registry holds the framework's own index, not world state anybody stands in.
   *
   * ⭐ Declared, not enumerated. This was one of twenty-seven
   * template-path strings in `api/security.ts`, listed there
   * *"because each is a singleton rather than a class of many"* —
   * which a static on the class makes irrelevant. See
   * `lib/security/BoundaryRole.ts`.
   */
  static boundaryRole: BoundaryRole = 'infrastructure';


  /**
   * Self-warming boot (the MaturationProfileCatalogue shape; no
   * `WorldClockApi.boot()` sequencer line): restore the persisted
   * game-time anchor (or seed a zero clock on a fresh DB), start the
   * crash backstop, and register the system schedules. Runs when the
   * boot manifest clones this Registry; `this.boot()` passes the
   * gate via its `SelfOnly` arm.
   */
  public override async onCreate(_context?: unknown): Promise<void> {
    await this.boot();
  }

  /**
   * Residency veto - a load-bearing process-lifetime singleton is
   * never culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }
  /* ─── anchor state ─── */
  private anchorGameTimeS = 0;
  private anchorRealMs = 0;
  private scale = WorldClockApi.DEFAULT_SCALE;
  private paused = false;
  /** Injectable real clock — every real-clock read goes through this. */
  private nowMs: () => number = () => Date.now();
  /**
   * Where the clock was re-anchored, oldest first — a game second, the real
   * instant it fell at, and the rate from there: the start and end of each
   * run, a pause, a jump of either clock. What {@link realAt} reads.
   */
  private anchors: Array<{ gameS: number; realMs: number; scale: number }> = [];

  /**
   * ⭐ A test world's jump of the WALL clock (front-page D1/D7): added to
   * {@link wallNowMs} only, never to the game clock's anchor, and held in
   * memory only — a restart drops it, as it drops every test seam.
   */
  private wallOffsetMs = 0;
  /** Suppress live heartbeat; tests drive `onHeartbeat` manually. */
  private testMode = false;

  /* ─── scheduler state ─── */
  private schedules: Map<string, Schedule> = new Map();
  /**
   * ⭐ Every schedule that can come due, by when (sweep-2 K12): one that is
   * held ({@link Schedule.suspended}) is not in it. Kept by {@link retime}.
   */
  private deadlines = new DeadlineQueue<Schedule>();
  /** Every schedule under its host, its tag and the circle it was armed in. */
  private keyed = new TrackedIndex<Schedule>();
  private nextSeq = 0;
  private heartbeat: ScheduleHandle | null = null;
  private snapshotBackstop: ScheduleHandle | null = null;

  /* ────────────── core queries / control ────────────── */

  @CallSecurity(WorldClockApiCallers)
  public getNow(): Quantity<'s'> {
    return Quantity.of(this.currentGameSeconds(), 's');
  }

  @CallSecurity(WorldClockApiCallers)
  public getScale(): number {
    return this.scale;
  }

  @CallSecurity(WorldClockApiCallers)
  public setScale(scale: number): void {
    this.assertNotQuarantined('setScale');
    if (typeof scale !== 'number' || !Number.isFinite(scale) || scale <= 0) {
      throw new TypeError(
        `WorldClockApi.setScale: scale must be a positive finite number, got ${String(scale)}`,
      );
    }
    this.reanchor();
    this.scale = scale;
    this.noteAnchor(this.anchorGameTimeS, this.anchorRealMs);
    this.rearmHeartbeat();
  }

  @CallSecurity(WorldClockApiCallers)
  public pauseClock(): void {
    this.assertNotQuarantined('pause');
    if (this.paused) return;
    this.reanchor();
    this.paused = true;
    this.disarmHeartbeat();
  }

  @CallSecurity(WorldClockApiCallers)
  public resumeClock(): void {
    this.assertNotQuarantined('resume');
    if (!this.paused) return;
    // Resume from the frozen value exactly — re-anchor real time
    // without advancing game time (AC2).
    this.anchorRealMs = this.nowMs();
    this.noteAnchor(this.anchorGameTimeS, this.anchorRealMs);
    this.paused = false;
    this.rearmHeartbeat();
  }

  @CallSecurity(WorldClockApiCallers)
  public isPaused(): boolean {
    return this.paused;
  }

  /** The real instant now, epoch ms — the injected real clock plus a test world's wall jump. */
  @CallSecurity(WorldClockApiCallers)
  public wallNowMs(): number {
    return this.nowMs() + this.wallOffsetMs;
  }

  /**
   * Move the wall clock forward by `ms` (front-page D7). Nothing fires and
   * nothing is replayed: a wall deadline acts at the first read after it,
   * and the game clock does not move.
   */
  @CallSecurity(WorldClockApiCallers)
  public advanceWall(ms: number): void {
    SecurityApi.assertNotFromEval('advanceWall', 'testharness wall-advance <dur>');
    this.assertNotQuarantined('advanceWall');
    if (!Number.isFinite(ms) || ms < 0) {
      throw new Error(`WorldClockApi.advanceWall: real time only runs forward (got ${ms} ms)`);
    }
    this.wallOffsetMs += ms;
    this.noteAnchor(this.currentGameSeconds(), this.nowMs());
    console.info(`WorldClockApi: the wall clock jumped ${Math.round(ms / 1000)} s (offset ${Math.round(this.wallOffsetMs / 1000)} s)`);
  }

  /* ─── persistence (own-thing model) ─── */

  @CallSecurity(WorldClockApiCallers)
  public snapshot(): WorldClockSnapshot {
    return {
      elapsedGameTimeS: this.currentGameSeconds(),
      lastShutdownRealMs: this.nowMs(),
    };
  }

  @CallSecurity(WorldClockApiCallers)
  public restore(snap: WorldClockSnapshot): void {
    this.assertNotQuarantined('restore');
    this.anchorGameTimeS = snap.elapsedGameTimeS;
    this.anchorRealMs = this.nowMs();
    // The rate is the law's, not the row's (one-clock D5): a restore
    // resumes the elapsed time at the code constant.
    this.scale = WorldClockApi.DEFAULT_SCALE;
    this.paused = false;
    // Where the run before ended, and where this one starts.
    this.anchors = [];
    if (snap.lastShutdownRealMs > 0) this.noteAnchor(snap.elapsedGameTimeS, snap.lastShutdownRealMs);
    this.noteAnchor(this.anchorGameTimeS, this.anchorRealMs);
    // Schedules are never persisted; they start empty on a fresh boot.
  }

  /**
   * Boot the clock: restore the persisted anchor (or seed a zero clock
   * on fresh DB), start the crash backstop, register system schedules.
   */
  @CallSecurity(WorldClockApiCallers)
  public async boot(): Promise<void> {
    const state = await WorldClockState.loadOrSeed();
    this.restore({
      elapsedGameTimeS: state.elapsedGameTimeS,
      lastShutdownRealMs: state.lastShutdownRealMs,
    });
    // ⭐ The clock stands still while the world is down (one clock;
    // the reboot): a server booting a closed world holds it at the
    // restored instant until the world opens (`AppBootstrap` resumes it
    // beside `AppApi.openWorld`). A boot is minutes on the box, and hours
    // of game time under load (the drive measured 4,143 game s).
    if (!AppApi.isWorldOpen()) this.pauseClock();
    this.startSnapshotBackstop();
    this.registerSystemSchedules();
    console.info(
      `WorldClockApi: restored at ${state.elapsedGameTimeS}s ` +
        `(scale ${this.scale}x)${this.paused ? ', held until the world opens' : ''}`,
    );
  }

  @CallSecurity(WorldClockApiCallers)
  public async shutdown(): Promise<void> {
    this.pauseClock();
    await this.persist();
  }

  /* ─── scheduling primitives ─── */

  @CallSecurity(WorldClockApiCallers)
  public after(
    delay: Quantity<'s'> | string,
    cb: ClockCallback,
    opts?: ScheduleOpts,
  ): ClockHandle {
    const delayS = this.durationSeconds(delay);
    return this.makeSchedule({
      nextFireAtS: this.currentGameSeconds() + delayS,
      intervalS: null,
      remainingRuns: null,
      cb,
      opts,
    });
  }

  @CallSecurity(WorldClockApiCallers)
  public at(
    deadline: Quantity<'s'>,
    cb: ClockCallback,
    opts?: ScheduleOpts,
  ): ClockHandle {
    return this.makeSchedule({
      nextFireAtS: deadline.rawValue(),
      intervalS: null,
      remainingRuns: null,
      cb,
      opts,
    });
  }

  @CallSecurity(WorldClockApiCallers)
  public every(
    interval: Quantity<'s'> | string,
    cb: ClockCallback,
    opts?: ScheduleOpts & { startAt?: Quantity<'s'>; runs?: number },
  ): ClockHandle {
    const intervalS = this.durationSeconds(interval);
    if (intervalS <= 0) {
      throw new RangeError(
        `WorldClockApi.every: interval must be a positive game-time, got ${intervalS}s`,
      );
    }
    const startAtS =
      opts?.startAt?.rawValue() ?? this.currentGameSeconds() + intervalS;
    return this.makeSchedule({
      nextFireAtS: startAtS,
      intervalS,
      remainingRuns: opts?.runs ?? null,
      cb,
      opts,
    });
  }

  @CallSecurity(WorldClockApiCallers)
  public cancelByTag(tag: string, host?: Stuff): number {
    // One host holds a few; one tag may be on every body in the world.
    const held = this.keyed.members(host ? hostKey(host) : tagKey(tag));
    return this.cancelEach([...held].filter((s) => s.tag === tag));
  }

  @CallSecurity(WorldClockApiCallers)
  public cancelByHost(host: Stuff): number {
    return this.cancelEach([...this.keyed.members(hostKey(host))]);
  }

  private cancelEach(doomed: readonly Schedule[]): number {
    for (const s of doomed) this.cancelInternal(s);
    return doomed.length;
  }

  /**
   * ⭐ A host is back in the story after `deltaS` away (cast-in-winter D7):
   * every schedule it holds moves `deltaS` later — the ones held while it
   * was out, and the ones not yet due — and the held ones go again.
   */
  @CallSecurity(WorldClockApiCallers)
  public rebaseHost(host: Stuff, deltaS: number): number {
    let count = 0;
    for (const s of this.keyed.members(hostKey(host))) {
      if (s.nextFireAtS === null) continue;
      s.suspended = false;
      this.retime(s, deltaS > 0 ? s.nextFireAtS + deltaS : s.nextFireAtS);
      count++;
    }
    if (count > 0) this.rearmHeartbeat();
    return count;
  }

  /* ─── calendar-aware scheduling ─── */

  @CallSecurity(WorldClockApiCallers)
  public onDate(
    date: CalendarDate | string,
    cb: ClockCallback,
    opts?: ScheduleOpts & { calendar?: Calendar },
  ): ClockHandle {
    const calendar = opts?.calendar ?? DefaultCalendar.singleton();
    const deadline =
      typeof date === 'string'
        ? calendar.parseDate(date)
        : calendar.compose(date);
    return this.at(deadline, cb, opts);
  }

  @CallSecurity(WorldClockApiCallers)
  public cron(
    pattern: CronPattern,
    cb: ClockCallback,
    opts?: ScheduleOpts & { calendar?: Calendar },
  ): ClockHandle {
    const calendar = opts?.calendar ?? DefaultCalendar.singleton();
    let cancelled = false;
    let inner: ClockHandle | null = null;
    let fireCount = 0;

    const wrapper: ClockHandle = {
      id: SecurityApi.uuid(),
      get nextFireAt(): Quantity<'s'> | null {
        return inner ? inner.nextFireAt : null;
      },
      get fireCount(): number {
        return fireCount;
      },
      cancel(): void {
        cancelled = true;
        if (inner) inner.cancel();
        inner = null;
      },
    };

    const arm = (fromT: number): void => {
      if (cancelled) return;
      const nextT = this.nextCronMatch(pattern, fromT, calendar);
      if (nextT === null) return;
      inner = this.at(
        Quantity.of(nextT, 's'),
        () => {
          fireCount++;
          cb(wrapper);
          if (!cancelled) arm(nextT);
        },
        opts,
      );
    };

    arm(this.currentGameSeconds());
    return wrapper;
  }

  /* ─── test seams ─── */

  @CallSecurity(WorldClockApiCallers)
  public _setNowProvider(fn: () => number): void {
    this.testMode = true;
    this.disarmHeartbeat();
    this.nowMs = fn;
  }

  @CallSecurity(WorldClockApiCallers)
  public _resetForTesting(): void {
    for (const s of [...this.schedules.values()]) {
      if (s.hostSub) {
        try {
          s.hostSub.unsubscribe();
        } catch {
          // ignore — test seam
        }
      }
    }
    this.schedules.clear();
    this.deadlines.clear();
    this.keyed.clear();
    this.disarmHeartbeat();
    if (this.snapshotBackstop) {
      ScheduleApi.cancel(this.snapshotBackstop);
      this.snapshotBackstop = null;
    }
    this.testMode = true;
    this.nowMs = () => 0;
    this.anchors = [];
    this.wallOffsetMs = 0;
    this.anchorGameTimeS = 0;
    this.anchorRealMs = 0;
    this.scale = WorldClockApi.DEFAULT_SCALE;
    this.paused = false;
  }

  @CallSecurity(WorldClockApiCallers)
  public _advanceForTesting(realMs: number): void {
    const target = this.nowMs() + realMs;
    this.nowMs = () => target;
    this.drainDue('_advanceForTesting');
  }

  /**
   * Move world-time forward by `by` game-seconds, firing every schedule
   * the skipped interval contains.
   *
   * See {@link WorldClockApi.advance} for the contract. ⛔ **A TEST
   * SEAM**: the Api static that forwards here carries `@TestOnly`, so
   * in a normal runtime it is deleted from the class and there is no
   * path to this method at all. The difference from the other seam is
   * which clock moves — `_advanceForTesting` moves the injected real
   * clock (and so needs a now-provider, i.e. an in-process test), while
   * this moves the game-time anchor and leaves the real clock alone,
   * which is what a drive speaking over a socket needs.
   */
  @CallSecurity(WorldClockApiCallers)
  public advance(by: Quantity<'s'> | string): void {
    SecurityApi.assertNotFromEval('advance', 'testharness clock-advance <dur>');
    this.assertNotQuarantined('advance');
    const gameS = this.durationSeconds(by);
    if (gameS < 0) {
      throw new Error(
        `WorldClockApi.advance: time only runs forward (got ${gameS}s)`,
      );
    }
    if (gameS === 0) return;
    // ⚠ A paused clock cannot DRAIN — `onHeartbeat` returns immediately
    // while paused — so a jump taken here would bank the game-time and
    // strand every schedule in the skipped interval, which is exactly
    // the silent skip the drain exists to prevent. Refuse instead:
    // `resume()` then `advance()` is the honest sequence.
    if (this.paused) {
      throw new Error(
        'WorldClockApi.advance: the clock is paused — nothing in the ' +
          'skipped interval could fire. Resume first.',
      );
    }
    // Re-anchor first so the elapsed real interval is banked at the old
    // scale, then jump the anchor. `anchorRealMs` is untouched by the
    // jump, so live time keeps running from the new game-time.
    // ⭐ **A jump of world time leaves a trace even in a test world.**
    // It is irreversible by construction (time only runs forward) and
    // it ages every reconcile-on-read system in the realm at once, so a
    // silent one is the hardest thing here to diagnose after the fact —
    // and a drive that jumps twenty days wants that line in the log
    // beside whatever it then found. The production case is handled a
    // rung up instead of here: `@TestOnly` removes the Api static, so
    // outside a test world nothing reaches this at all.
    // ⚠ The SERVER log, not `MudlogApi` — mudlog is a player-facing
    // channel and needs a recipient (*"no recipient — pass opts.to, or
    // call inside a command execution"*), and `advance` can be reached
    // from boot or a test where there is nobody to tell. This is the
    // same `console.info` the restore line above uses, for the same
    // reason: it always lands.
    //
    // ⭐ The eval route is receipted SEPARATELY and better — the
    // governed path already writes provenance plus a
    // `sandbox.eval.governed` mudlog line naming who ran what against
    // which extent. This line is the one that is true whoever called.
    console.info(
      `WorldClockApi: ADVANCED by ${Math.round(gameS)}s ` +
        `(${(gameS / SECONDS_PER_GAME_DAY_LOG).toFixed(2)} game-days) ` +
        `— every schedule in the interval drains`,
    );
    this.reanchor();
    this.anchorGameTimeS += gameS;
    this.noteAnchor(this.anchorGameTimeS, this.anchorRealMs);
    this.drainDue('advance');
    this.rearmHeartbeat();
  }

  /**
   * Fire every schedule whose deadline now sits in the past, in order,
   * until nothing is due. `onHeartbeat` itself catches an interval
   * schedule up one missed period at a time, so this loop only has to
   * re-ask after each pass.
   */
  private drainDue(who: string): void {
    let guard = 0;
    for (;;) {
      if (this.paused) break;
      const deadline = this.currentGameSeconds() + FIRE_EPSILON_S;
      // ⚠ A schedule HELD because its host is out of the story (cast-in-winter
      // D7) is not in `deadlines`: counting it as due spun this loop until the
      // guard tripped (the drive's "heartbeat did not settle").
      const next = this.earliestDeadline();
      if (next === null || next > deadline) break;
      // ⚠⚠ **Re-rooted under OMNI scope, and a live drive is what proved
      // it necessary.** A drained schedule belongs to the WORLD, not to
      // whoever happened to move the clock — but a bare
      // `this.onHeartbeat()` inherits the caller's execution context, so
      // an `advance` run from inside the `eval` sandbox fired the
      // street-lighting tick *in the eval's circle scope*. It hit the
      // sandbox boundary (`getPublicLighting`, now `getPublicLightingFunding` — context scope
      // `/home/<player>` vs receiver scope `field`), threw an unhandled
      // rejection, and **took the server process down.**
      //
      // ⭐ The live heartbeat already does exactly this in
      // `rearmHeartbeat`; the drain simply has to agree with it. (And
      // `_advanceForTesting` shares this loop, so it is fixed too — it
      // never showed the bug only because a test has no circle scope to
      // leak.)
      ExecutionContextApi.runRoot(
        WorldClockApi,
        who,
        () => {
          this.onHeartbeat();
        },
        { acting: { system: 'world-clock' }, circleScope: OMNI_SCOPE },
      );
      if (++guard > 1_000_000) {
        throw new Error(
          `WorldClockApi.${who}: heartbeat did not settle ` +
            '(runaway schedule?)',
        );
      }
    }
  }

  /**
   * ⛔⛔⛔ **No QUARANTINED context may mutate world time.**
   *
   * The sandbox's promise is that a circle's code has real effects which
   * stay inside the circle. ⚠⚠ **There is no per-circle clock** — world
   * time is global and shared by every player — so a clock mutation from
   * inside a quarantine is a containment breach by construction, however
   * well-intentioned the caller.
   *
   * ⭐ This is `shutdown`'s own argument, applied to its inverse.
   * `shutdown` is `SystemRoot`-gated because *nothing in-world may
   * FREEZE world-time*; by exactly the same reasoning nothing
   * quarantined may SKIP it, slow it, pause it or re-anchor it. The taps
   * build added `advance` next to that comment and ungated it, which was
   * wrong, and the blanket `WorldClockApi` sandbox binding it also added
   * exposed `pause`/`setScale`/`restore` along with it. Raised in
   * review.
   *
   * ⭐ `getCircleScope()` is the containment build's single scope oracle
   * (`runScoped` plants `circleScope`; `runGoverned` plants
   * `jurisdictionBound` and no circle scope), so a GOVERNED eval — whose
   * writes are real, bounded to an extent, and already receipted with
   * provenance plus a mudlog line — passes, and a wire circle does not.
   */
  private assertNotQuarantined(op: string): void {
    const scope = ExecutionContextApi.getCircleScope();
    if (scope === null) return;
    throw new Error(
      `WorldClockApi.${op}: world time is GLOBAL and this caller is ` +
        `quarantined in circle '${scope}'. A circle may not move the ` +
        `realm's clock — there is no per-circle clock to move. Run it ` +
        `in a governed jurisdiction, where the act is receipted.`,
    );
  }

  /* ────────────── internal helpers ────────────── */

  private currentGameSeconds(): number {
    if (this.paused) return this.anchorGameTimeS;
    // ⚠ Never before the anchor: the host's wall clock can step BACK (a
    // VM's time sync), and on a fresh world (anchor 0) that read a NEGATIVE
    // game time — stamped into a kept good's thermal clock at boot, it was
    // refused at the next restore and the world could not boot (the paths
    // drive's restart; species saw it first).
    const realDeltaMs = Math.max(0, this.nowMs() - this.anchorRealMs);
    return (
      this.anchorGameTimeS + (realDeltaMs / MS_PER_SECOND) * this.scale
    );
  }

  private reanchor(): void {
    this.anchorGameTimeS = this.currentGameSeconds();
    this.anchorRealMs = this.nowMs();
    this.noteAnchor(this.anchorGameTimeS, this.anchorRealMs);
  }

  /**
   * Remember an anchor for {@link realAt} (the oldest forgotten past 256: a
   * test world's jumps) — its instant on the wall clock ({@link wallNowMs}),
   * so a seat dated in game time is asked against a vote closed on it.
   */
  private noteAnchor(gameS: number, realMs: number): void {
    this.anchors.push({ gameS, realMs: realMs + this.wallOffsetMs, scale: this.scale });
    if (this.anchors.length > 256) this.anchors.shift();
  }

  /** See {@link WorldClockApi.realAt}. */
  @CallSecurity(WorldClockApiCallers)
  public realAt(gameS: number): number {
    // The last anchor at or before the instant; time ran on from it at its
    // rate, and never past the next one (a jump passes many game seconds at
    // one real instant; a stopped world passes none).
    let i = this.anchors.length - 1;
    while (i > 0 && this.anchors[i]!.gameS > gameS) i--;
    const from = this.anchors[i] ?? { gameS: this.anchorGameTimeS, realMs: this.anchorRealMs, scale: this.scale };
    const at = from.realMs + ((gameS - from.gameS) / from.scale) * MS_PER_SECOND;
    const next = this.anchors[i + 1];
    return next === undefined ? at : Math.min(at, next.realMs);
  }

  private async persist(): Promise<void> {
    const snap = this.snapshot();
    const state = await WorldClockState.loadOrSeed();
    state.elapsedGameTimeS = snap.elapsedGameTimeS;
    state.lastShutdownRealMs = snap.lastShutdownRealMs;
    await state.save();
  }

  private startSnapshotBackstop(): void {
    if (this.snapshotBackstop) return;
    this.snapshotBackstop = ScheduleApi.recurring(
      WorldClockApi.SNAPSHOT_INTERVAL_MS,
      () => {
        void this.persist().catch((err) => {
          console.error('WorldClockApi: backstop snapshot failed:', err);
        });
      },
      { propagateAttribution: false, mode: 'fixed-delay', system: 'clock' },
    );
  }

  private registerSystemSchedules(): void {
    // Weather segment-boundary coupling (D4). At each segment boundary
    // weather fires a presence-gated restamp fan-out over occupied
    // SkyExposed rooms so thermal's cached ambient picks up the new
    // weather (cache invalidation, not a simulation tick — no weather
    // state is stored or advanced). The scheduler owns the handle;
    // weather holds nothing. Computing the first boundary forces the
    // WeatherLogic singleton into existence (the "weather configured"
    // signal), and the callback targets the stable WeatherApi.onBoundary
    // facade so it survives WeatherLogic HMR. `every` re-arms against
    // pause/scale internally; the boundary is recomputed from game-time
    // on every boot, never persisted.
    const nextBoundary = WeatherApi.nextBoundaryAfter(this.getNow());
    this.every(
      Quantity.of(WEATHER_DEFAULTS.SEGMENT_LENGTH_S, 's'),
      () => void WeatherApi.onBoundary(),
      { startAt: nextBoundary, tag: 'weather:boundary', system: 'weather' },
    );

    // Storm lightning strikes (Wave 2). A sub-segment recurring tick fires
    // the presence-gated strike fan-out: occupied SkyExposed `storm` scopes
    // roll `storm.strikeRate` and, on a hit, take an ambient strike routed
    // through ElectricityApi.conduct. Scheduler owns the handle; weather
    // holds nothing (no stored strike state) — the callback recomputes from
    // game-time. The interval is the `storm.strikeIntervalS` dial.
    const strikeInterval = WeatherApi.strikeIntervalSeconds();
    this.every(
      Quantity.of(strikeInterval, 's'),
      // `void` at the CALL site: a tick fires and forgets, but the
      // method still hands back its promise so a caller that needs to
      // await the fan-out can.
      () => void WeatherApi.onStormTick(),
      {
        startAt: Quantity.of(this.getNow().rawValue() + strikeInterval, 's'),
        tag: 'weather:strike',
        system: 'weather',
      },
    );

    // Fire spread (the combustion driver). A presence-gated recurring tick
    // fires the fan-out over occupied scopes: each burning object drains its
    // fuel + radiates heat to co-located combustibles and through OPEN
    // boundaries (a closed door is a firebreak), igniting any that cross their
    // ignition point. An unwatched fire freezes (zero work in empty rooms).
    // Scheduler owns the handle; fire holds nothing (Burning state lives on
    // the objects). The interval is the `fire.tickIntervalSeconds` dial.
    const fireInterval = FireApi.fireTickIntervalSeconds();
    this.every(Quantity.of(fireInterval, 's'), () => FireApi.onFireTick(), {
      startAt: Quantity.of(this.getNow().rawValue() + fireInterval, 's'),
      tag: 'fire:tick',
      system: 'fire',
    });

    // ⭐⭐ Civic street lighting (the envelope build). At each sunset the
    // extents settle: each works out how many of its streets the
    // treasury can cover, posts ONE appropriation for the fuel, and
    // records which streets its money is lighting tonight. Nothing is
    // minted and no lamp exists — the street is a property and the
    // record is the extent's.
    //
    // ⚠ Armed by DAY rather than by a recomputed sunset, and that is
    // the honest simplification: sunset drifts through the year, but a
    // settle is idempotent per night (`_lightingNight`, noon to noon, guards it), so
    // firing at a fixed daily cadence from the first sunset lands
    // inside the right night everywhere. The BOOT settle below is what
    // makes a restart at midnight not un-light the town.
    const nextSunset =
      CelestialApi.nextSolarEvent(
        EARTH_LIKE,
        CAMPUS_LATITUDE,
        this.getNow().rawValue(),
        'sunset',
      ) ?? this.getNow().rawValue();
    this.every(
      Quantity.of(EARTH_LIKE.dayLengthSeconds, 's'),
      () => void AddressApi.settleStreetLighting(this.getNow().rawValue()),
      { startAt: Quantity.of(nextSunset, 's'), tag: 'civic:lighting', system: 'lighting' },
    );
    // ⭐ And settle shortly AFTER boot if it is already dark: a reboot in
    // the evening must not leave the town unlit until tomorrow's sunset.
    //
    // ⚠⚠ **A short delay, not an immediate call.** `registerSystemSchedules`
    // runs during the clock's own restore, which is BEFORE the packs
    // install — so an immediate settle walks a world with no localities
    // and no streets in it, lights nothing, and stamps tonight as
    // already-settled. The town then stays dark until the next sunset,
    // which is hours away. Found by the drive: every funded
    // street read *"the lamps stand cold"* on a fresh world.
    //
    // A minute of game time is about fourteen real seconds at 4.25× —
    // comfortably after boot, and still the same night.
    if (CelestialApi.skyFactorNow() < CelestialApi.lampDuskFactor()) {
      this.after(
        Quantity.of(60, 's'),
        () => void AddressApi.settleStreetLighting(this.getNow().rawValue()),
        { tag: 'civic:lighting:boot', system: 'lighting' },
      );
    }
    // ⭐ The archive's nightly copy (archive plan D12): armed here, on the
    // WALL clock, with no boot entry of its own — and the late copy for a
    // night the server missed, on the same short delay as the lighting's
    // boot settle (the packs are not installed yet). Neither reads the
    // nightly wipe's dials. Loaded on use, so the clock does not import the
    // archive's backend at module load.
    import('../../../api/archive')
      .then(({ ArchiveApi }) => ArchiveApi.armNightly())
      .catch((err: unknown) => console.error('[archive] could not arm the nightly copy', err));
    this.after(
      Quantity.of(60, 's'),
      () => {
        import('../../../api/archive')
          .then(({ ArchiveApi }) => ArchiveApi.copyIfMissed())
          .catch((err: unknown) => console.error('[archive] the late copy failed', err));
      },
      { tag: 'archive:late-copy', system: 'archive' },
    );
    // ⭐ The standing week's close (standing plan D10): on the WALL clock,
    // Saturday 10:00 Pacific by the Standing Act — after the packs install
    // (the week is the law's), so on the same short delay: a missed week
    // closes first, then the next close is armed; each close arms the next.
    this.after(
      Quantity.of(60, 's'),
      () => {
        import('../../../api/standing')
          .then(({ StandingApi }) => StandingApi.armWeekly())
          .catch((err: unknown) => console.error('[standing] the week\'s close could not be armed', err));
      },
      { tag: 'standing:week-close', system: 'standing' },
    );
  }

  /**
   * The duration grammar `after()`, `every()` and `advance()` take,
   * as game-seconds — the ONE parser (see {@link WorldClockApi.durationSeconds}).
   */
  @CallSecurity(WorldClockApiCallers)
  public durationSeconds(d: Quantity<'s'> | string): number {
    if (typeof d !== 'string') return d.rawValue();
    // ⭐ The one duration grammar (naming overhaul D-C6).
    const seconds = GrammarApi.parseDuration(d);
    if (seconds === null) {
      throw new Error(
        `WorldClockApi: cannot parse duration '${d}' ` +
          `(expected e.g. '5 minutes', '3 days', '2h')`,
      );
    }
    return seconds;
  }

  /**
   * ⭐ The one writer of a schedule's deadline: {@link deadlines} is right
   * because nothing else moves one. A held schedule keeps its deadline and
   * is not due by it.
   */
  private retime(s: Schedule, atS: number | null): void {
    s.nextFireAtS = atS;
    if (atS === null || Number.isNaN(atS) || s.suspended) this.deadlines.drop(s);
    else this.deadlines.set(s, atS);
  }

  private makeSchedule(spec: {
    nextFireAtS: number;
    intervalS: number | null;
    remainingRuns: number | null;
    cb: ClockCallback;
    opts?: ScheduleOpts;
  }): ClockHandle {
    const id = SecurityApi.uuid();
    const registrantScope = ExecutionContextApi.getCircleScope();
    const s: Schedule = {
      id,
      seq: this.nextSeq++,
      nextFireAtS: null,
      intervalS: spec.intervalS,
      remainingRuns: spec.remainingRuns,
      fireCount: 0,
      cb: spec.cb,
      host: spec.opts?.host ?? null,
      tag: spec.opts?.tag ?? null,
      hostSub: null,
      handle: null as unknown as ClockHandle,
      birthScope:
        registrantScope === OMNI_SCOPE ? null : registrantScope,
      coalesce: spec.opts?.coalesce === true,
      continuation: this.armingContinuation(spec.opts?.system),
      onStop: spec.opts?.onStop ?? null,
    };
    s.handle = {
      id,
      get nextFireAt(): Quantity<'s'> | null {
        return s.nextFireAtS === null ? null : Quantity.of(s.nextFireAtS, 's');
      },
      get fireCount(): number {
        return s.fireCount;
      },
      cancel: (): void => {
        this.cancelInternal(s);
      },
    };

    if (s.host) {
      const hostId = s.host.stuffId;
      s.hostSub = EventApi.on<{ stuffId: string }>(
        Events.StuffDestructed,
        (payload) => {
          if (payload.stuffId !== hostId) return;
          ExecutionContextApi.runRoot(
            WorldClockApi,
            'hostDestroyed',
            () => {
              this.cancelInternal(s);
            },
            { acting: { system: 'world-clock' }, circleScope: OMNI_SCOPE },
          );
        },
      ) as unknown as Subscription<unknown>;
    }

    this.schedules.set(id, s);
    this.keyed.set(s, [
      ...(s.host !== null ? [hostKey(s.host)] : []),
      ...(s.tag !== null ? [tagKey(s.tag)] : []),
      ...(s.birthScope !== null ? [scopeKey(s.birthScope)] : []),
    ]);
    this.retime(s, spec.nextFireAtS);
    this.rearmHeartbeat();
    return s.handle;
  }

  private cancelInternal(s: Schedule): void {
    if (!this.schedules.has(s.id)) return;
    this.retime(s, null);
    if (s.hostSub) {
      try {
        s.hostSub.unsubscribe();
      } catch (err) {
        console.error(
          `WorldClockApi: host-destruction unsubscribe threw for schedule '${s.id}'`,
          err,
        );
      }
      s.hostSub = null;
    }
    this.schedules.delete(s.id);
    this.keyed.drop(s);
    this.rearmHeartbeat();
  }

  private earliestDeadline(): number | null {
    return this.deadlines.earliest()?.atS ?? null;
  }

  private disarmHeartbeat(): void {
    if (this.heartbeat) {
      ScheduleApi.cancel(this.heartbeat);
      this.heartbeat = null;
    }
  }

  private rearmHeartbeat(): void {
    this.disarmHeartbeat();
    if (this.paused) return;
    if (this.testMode) return;
    const earliest = this.earliestDeadline();
    if (earliest === null) return;
    const gameDeltaS = earliest - this.currentGameSeconds();
    const realMs = Math.max(0, (gameDeltaS / this.scale) * MS_PER_SECOND);
    this.heartbeat = ScheduleApi.schedule(
      realMs,
      () => {
        ExecutionContextApi.runRoot(
          WorldClockApi,
          'heartbeat',
          () => {
            this.onHeartbeat();
          },
          { acting: { system: 'world-clock' }, circleScope: OMNI_SCOPE },
        );
      },
      { propagateAttribution: false, system: 'world-clock' },
    );
  }

  /**
   * The act a clock schedule continues (tropes D2): the one running as it
   * is armed, or the system it names. ⭐ No work starts with nobody acting
   * (D3): arming with nobody acting and no system named throws here, at
   * the site that started the work.
   */
  private armingContinuation(system: string | undefined): ContinuationClaim {
    const carried = ExecutionContextApi.captureContinuation();
    if (system !== undefined) {
      return Object.freeze({
        actId: carried?.actId ?? null,
        causeId: carried?.causeId ?? null,
        commandId: carried?.commandId ?? null,
        author: carried?.author ?? null,
        // Engine work the system names is nobody's agent's act.
        agent: null,
        actor: { actor: null, system },
      });
    }
    if (carried === null) {
      throw new SecurityError(
        'WorldClockApi: no one is acting — arm a schedule inside an act, or name the system',
      );
    }
    return carried;
  }

  private onHeartbeat(): void {
    if (this.paused) return;
    const now = this.currentGameSeconds();
    const deadline = now + FIRE_EPSILON_S;
    // ⭐ Earliest first, and at one second in the order they were registered.
    const due = this.deadlines
      .due(deadline)
      .sort((a, b) => (a.nextFireAtS as number) - (b.nextFireAtS as number) || a.seq - b.seq);

    for (const s of due) {
      if (this.schedules.get(s.id) !== s || s.nextFireAtS === null) {
        continue;
      }
      // ⭐ Out of the story is out of time (D7): a wake whose host is
      // nowhere is held until it comes back, then shifted by the absence.
      if (s.host && MixinApi.isContainable(s.host) && s.host.awayFromStorySinceS() > 0) {
        s.suspended = true;
        this.retime(s, s.nextFireAtS);
        continue;
      }
      if (s.intervalS === null) {
        s.fireCount++;
        this.invoke(s);
        if (this.schedules.get(s.id) === s) {
          this.cancelInternal(s);
        }
      } else {
        // A coalescing schedule skips to its LATEST missed period, then
        // fires once (bounded runs keep their per-period count).
        if (s.coalesce && s.remainingRuns === null) {
          const behind = Math.floor(
            (deadline - (s.nextFireAtS as number)) / s.intervalS,
          );
          if (behind > 0) {
            this.retime(s, (s.nextFireAtS as number) + behind * s.intervalS);
          }
        }
        do {
          s.fireCount++;
          this.invoke(s);
          if (this.schedules.get(s.id) !== s) break;
          if (s.remainingRuns !== null) {
            s.remainingRuns--;
            if (s.remainingRuns <= 0) {
              this.cancelInternal(s);
              break;
            }
          }
          this.retime(s, (s.nextFireAtS as number) + s.intervalS);
        } while (
          s.nextFireAtS !== null &&
          s.nextFireAtS <= deadline &&
          this.schedules.get(s.id) === s
        );
      }
    }

    this.rearmHeartbeat();
  }

  private invoke(s: Schedule): void {
    // ⭐ Work an access token began re-admits at each step (cms D9): the
    // token is read afresh before the callback runs — a coroutine's or a
    // `do` script's resume among them — and a step it refuses does not
    // run and cancels its own schedule, so a recurring one does not ask
    // again every tick. A hand's continuation takes the synchronous path
    // below, unchanged.
    if (s.continuation.agent !== null) {
      void ExecutionContextApi.runRootGuarded(
        WorldClockApi,
        'fire',
        async () => {
          const { AccessTokenApi } = await import('../../../api/access-token');
          if (!(await AccessTokenApi.continues(s.continuation))) {
            this.cancelInternal(s);
            // What waited on the step ends with it (a script's resume) —
            // once, though two fires in flight may both be refused.
            const onStop = s.onStop;
            s.onStop = null;
            if (onStop !== null) onStop();
            return;
          }
          s.cb(s.handle);
        },
        'swallow',
        { acting: { continuation: s.continuation }, circleScope: s.birthScope ?? OMNI_SCOPE },
      );
      return;
    }
    try {
      if (s.birthScope !== null) {
        // Circle-registered schedule: re-root the callback under its
        // birth scope so the heartbeat's omni root never launders a
        // circle continuation into system context.
        ExecutionContextApi.runRoot(
          WorldClockApi,
          'fire',
          () => s.cb(s.handle),
          { acting: { continuation: s.continuation }, circleScope: s.birthScope },
        );
        return;
      }
      ExecutionContextApi.runAsContinuation(s.continuation, () => s.cb(s.handle));
    } catch (err) {
      console.error(
        `WorldClockApi: schedule '${s.id}' callback threw (continuing)`,
        err,
      );
    }
  }

  /**
   * Cancel every schedule registered from `scope`'s circle context —
   * the reap seam for circle sessions. Returns the cancel count.
   */
  public cancelAllForScope(scope: string): number {
    return this.cancelEach([...this.keyed.members(scopeKey(scope))]);
  }

  private nextCronMatch(
    pattern: CronPattern,
    fromT: number,
    calendar: Calendar,
  ): number | null {
    const weekday = this.resolveName(pattern.weekday, calendar.weekdayNames);
    const month = this.resolveName(pattern.month, calendar.monthNames, 1);
    const secondsPerDay = calendar.hoursPerDay * 3600;

    let t = Math.floor(fromT / 60) * 60 + 60;
    const limit = 2 * 366 * 24 * 60;
    for (let i = 0; i < limit; i++) {
      const d = calendar.decompose(Quantity.of(t, 's'));
      const dayStart = t - (d.hour * 3600 + d.minute * 60 + d.second);
      if (month !== undefined && d.month !== month) {
        const daysThisMonth = calendar.daysPerMonth[d.month - 1] ?? 30;
        const monthStart = dayStart - (d.day - 1) * secondsPerDay;
        t = monthStart + daysThisMonth * secondsPerDay;
        continue;
      }
      if (pattern.monthday !== undefined && d.day !== pattern.monthday) {
        t = dayStart + secondsPerDay;
        continue;
      }
      if (weekday !== undefined && d.weekday !== weekday) {
        t = dayStart + secondsPerDay;
        continue;
      }
      if (pattern.hour !== undefined && d.hour !== pattern.hour) {
        t = dayStart + (d.hour + 1) * 3600;
        continue;
      }
      if (pattern.minute !== undefined && d.minute !== pattern.minute) {
        t += 60;
        continue;
      }
      return t;
    }
    return null;
  }

  /** How many schedules stand — the soak's growth read (sweep-2 PG4). */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'))
  public scheduleCount(): number {
    return this.schedules.size;
  }

  private resolveName(
    value: number | string | undefined,
    names: string[],
    base = 0,
  ): number | undefined {
    if (value === undefined) return undefined;
    if (typeof value === 'number') return value;
    const idx = names.findIndex(
      (n) => n.toLowerCase() === value.toLowerCase(),
    );
    if (idx < 0) {
      throw new Error(`WorldClockApi.cron: unknown name '${value}'`);
    }
    return idx + base;
  }
}

