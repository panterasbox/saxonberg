/**
 * SchedulerRegistry — singleton Idea holding engagement-framework
 * runtime state. Lives at `/platform/idea/registry/SchedulerRegistry`. The thin
 * `SchedulerApi` facade at `api/scheduler.ts` is the only legitimate
 * caller — every public method on this class carries
 * `@CallSecurity(FromModule('/api/scheduler#SchedulerApi'))` so the
 * security gate denies any other module's call. External code that
 * grabs the Registry instance via `StuffApi.findByTemplatePath` gets a
 * reference but `SecurityError` is thrown on any method call.
 *
 * State held here:
 *   - `engagementsById` — engagementId → live engagement instance.
 *   - `completionTimers` — engagementId → world-clock handle for the
 *     scheduled `onComplete`.
 *   - `emissionTimers` — engagementId → world-clock handles for the
 *     per-engagement emission cadence.
 *   - `hostSubscriptions` — engagementId → EventApi subscription
 *     watching for the host's destruction.
 *   - `activityRegistry` — type → activity class. Lifecycle dispatch
 *     consults this so HMR-reloaded activity classes apply to in-flight
 *     engagements.
 *
 * HMR-aware: reload of `api/scheduler.ts` only drops the cached
 * pointer in the Api; this Stuff's state survives. Reload of THIS file
 * re-clones the Registry (state resets, `onCreate` re-runs
 * idempotently) per HotReloadApi's pattern.
 */

import { SecurityApi } from '../../../api/security';
import type {
  ActivityUpdateEnvelope,
  AbortReason,
  EngagementCancelledNote,
  EngagementCompletedNote,
  EngagementStartedNote,
} from '@saxonberg/types';
import { Idea } from '../../../lib/stuff/Idea';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { SecurityError } from '../../../lib/security/errors';
import { Exercise } from '../../../lib/advancement/Exercise';
import type { ExerciseActivity } from '../../../lib/activity/Engaged';
import { ProxyApi } from '../../../api/proxy';
import type { Stuff } from '../../../lib/stuff/Stuff';
import {
  type Engaged,
  ENGAGEMENT_SLOTS,
} from '../../../lib/activity/Engaged';
import { EventApi, type Subscription } from '../../../api/event';
import { Events } from '../../../lib/events';
import {
  ExecutionContextApi,
  OMNI_SCOPE,
  type ContinuationClaim,
  type RunRootOpts,
} from '../../../api/execution-context';
import { HotReloadApi } from '../../../api/hot-reload';
import { MixinApi } from '../../../api/mixin';
import { ModuleApi } from '../../../api/module';
import { WorldClockApi, type ClockHandle } from '../../../api/worldclock';
import { Quantity } from '../../../lib/quantity';
import { SchedulerApi } from '../../../api/scheduler';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import type {
  ActivityClass,
  DurativeActivity,
  Engagement,
  ScheduledEmission,
  StartResult,
} from '../../../api/scheduler';

/**
 * See WorldClockRegistry — same gate shape, same rationale. Admits the
 * Api facade, the `SchedulerLogic` singleton (caller template path
 * `/platform/idea/api/scheduler`, which actually forwards every call), and
 * internal `this.foo()` self-calls.
 */
const SchedulerApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/scheduler#SchedulerApi'),
  SecurityPolicies.FromTemplate('/platform/idea/api/scheduler'),
  SecurityPolicies.SelfOnly,
);

const DURATION_FLOOR_MS = 100;
/** How close a reboot must be for a long act to be warned. */
const REBOOT_WARNING_MS = 60_000;

function isDurativeActivity(e: Engagement): e is DurativeActivity {
  return typeof (e as DurativeActivity).duration === 'number';
}

/** ⭐ Is this engagement WORK that names its exercise (tropes D10)? */
function isExerciseActivity(e: Engagement): e is Engagement & ExerciseActivity & { exercise: Exercise } {
  return (e as Partial<ExerciseActivity>).exercise instanceof Exercise;
}

/** Is this engagement WORK at all (it declares `ExerciseActivity`, even with no Discipline)? */
function isWorkEngagement(e: Engagement): e is Engagement & ExerciseActivity {
  // A declared field, read: `null` (work naming no Discipline) or an Exercise.
  return (e as Partial<ExerciseActivity>).exercise !== undefined;
}

/** Reasons a worker can end their own work with (D10); the rest are fortune. */
const OWN_ENDINGS: ReadonlySet<AbortReason> = new Set<AbortReason>([
  'cancelled',
  'replaced',
  'preconditions-changed',
]);

function buildEngagementStartedNote(e: Engagement): EngagementStartedNote {
  const note: EngagementStartedNote = {
    kind: 'engagement-started',
    engagementId: e.engagementId,
    engagementType: e.type,
    startedAt: e.startedAt,
    cancelable: e.cancelable,
  };
  if (isDurativeActivity(e)) {
    note.duration = e.duration;
  }
  return note;
}

function buildActivityUpdate(
  engagementId: string,
  note: EngagementCompletedNote | EngagementCancelledNote,
): Omit<ActivityUpdateEnvelope, 'frameId'> {
  return {
    type: 'activity-update',
    engagementId,
    outcome: { notes: [note] },
  };
}

export default class SchedulerRegistry extends Idea {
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
   * Residency veto - a load-bearing process-lifetime singleton is
   * never culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }
  private engagementsById: Map<string, Engagement> = new Map();
/** Long acts begun rattled, by engagement id: how many times longer they take (mind review 16). */
  private stretches = new Map<string, number>();
  private completionTimers: Map<string, ClockHandle> = new Map();
  private emissionTimers: Map<string, ClockHandle[]> = new Map();
  /**
   * ⭐⭐ The act each engagement continues (tropes D2) — captured at start
   * and planted on its completion and emission roots, so a durative act's
   * finish hours later is the end of the act begun at the choice: the same
   * actor (an NPC's engagement completes as the NPC), the same `actId`, its
   * cause, and the labor-plane author.
   */
  private continuations: Map<string, ContinuationClaim> = new Map();
  private hostSubscriptions: Map<string, Subscription<unknown>> = new Map();
  private activityRegistry: Map<string, ActivityClass> = new Map();

  /* ─────────────── activity-class dispatch index ───────────────
   *
   * type → class, populated by **capture-at-start** (see `start`) —
   * there is NO registration step. The index exists so lifecycle
   * dispatch (`dispatchOnComplete`/`dispatchOnAbort`/`dispatchGetHost`)
   * calls the freshest class's prototype methods on in-flight
   * engagement instances — the HMR re-point seam.
   */

  @CallSecurity(SchedulerApiCallers)
  public getActivityClass(type: string): ActivityClass | undefined {
    return this.activityRegistry.get(type);
  }

  @CallSecurity(SchedulerApiCallers)
  public async reloadActivity(type: string): Promise<void> {
    const cls = this.activityRegistry.get(type);
    if (!cls) {
      throw new Error(
        `SchedulerApi.reloadActivity: activity type '${type}' has not been ` +
          `started this session (capture-at-start), so there is nothing ` +
          `to re-point — the next start picks up the fresh class anyway`,
      );
    }
    const moduleId = ModuleApi.lookup(cls);
    if (!moduleId) {
      throw new Error(
        `SchedulerApi.reloadActivity: activity class for '${type}' has no module record`,
      );
    }
    const [path, exportName] = moduleId.includes('#')
      ? (moduleId.split('#') as [string, string])
      : [moduleId, cls.name];
    await HotReloadApi.reload(path);
    // Re-point the dispatch index explicitly — module re-eval no longer
    // self-registers (capture-at-start replaced module-scope
    // registration), so in-flight engagements of this type only see the
    // fresh class if we swap it in here.
    const next = HotReloadApi.getCurrentExport(path, exportName);
    if (next) this.activityRegistry.set(type, next as ActivityClass);
  }

  /* ──────────────────── lifecycle: start ──────────────────── */

  @CallSecurity(SchedulerApiCallers)
  public start(engagement: Engagement): StartResult {
    if (!engagement) {
      throw new Error('SchedulerApi.start: engagement is null');
    }
    if (!engagement.actor) {
      throw new Error('SchedulerApi.start: engagement has no actor');
    }
    if (!engagement.slots || engagement.slots.size === 0) {
      throw new Error(
        'SchedulerApi.start: engagement declares an empty slots set',
      );
    }

    // Capture-at-start: the instance carries its class, so starting IS
    // what populates the type→class dispatch index. Latest start wins —
    // after a hot reload, the next start of a type re-points dispatch
    // for every in-flight engagement of that type.
    //
    // Sandbox needs-a-guard: the index is a free-string global — a
    // circle start must not RE-POINT dispatch for in-flight field
    // engagements of the same type. A circle-novel type still registers
    // (its own dispatch needs the entry; the class is wizard code).
    const startScope = ExecutionContextApi.getCircleScope();
    const scopedStart = startScope !== null && startScope !== OMNI_SCOPE;
    if (!scopedStart || !this.activityRegistry.has(engagement.type)) {
      this.activityRegistry.set(
        engagement.type,
        engagement.constructor as ActivityClass,
      );
    }

    const actor = engagement.actor;
    const conflicts: Engagement[] = [];
    const seenIds = new Set<string>();
    for (const slot of engagement.slots) {
      const occupant = actor.getEngagementBySlot(slot);
      if (occupant && !seenIds.has(occupant.engagementId)) {
        conflicts.push(occupant);
        seenIds.add(occupant.engagementId);
      }
    }

    if (conflicts.length > 0) {
      const allReplaceable = conflicts.every(
        (c) =>
          isDurativeActivity(c) &&
          (c.replaceableBy === 'any' || c.replaceableBy.includes(engagement.type)),
      );
      if (!allReplaceable) {
        return {
          ok: false,
          reason: 'engagement-conflict',
          conflicts,
        };
      }
      for (const c of conflicts) {
        this.terminate(c, 'replaced');
      }
    }

    if (!engagement.engagementId) {
      engagement.engagementId = SecurityApi.uuid();
    }
    if (this.engagementsById.has(engagement.engagementId)) {
      throw new Error(
        `SchedulerApi.start: engagementId '${engagement.engagementId}' already in use`,
      );
    }

    // ⭐ In a reboot's last minute, a long act is told it will stop
    // — and still starts.
    this.warnOfReboot(engagement);

    try {
      engagement.onStart();
    } catch (err) {
      return {
        ok: false,
        reason: 'start-rejected',
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }

    if (
      isDurativeActivity(engagement) &&
      engagement.duration < DURATION_FLOOR_MS
    ) {
      this.runOnCompleteInPlace(engagement);
      return {
        ok: true,
        status: 'completed-sync',
        engagement,
      };
    }

    this.register(engagement);

    const note = buildEngagementStartedNote(engagement);
    // The client's progress reads the stretched length (mind review 16).
    const stretch = this.stretches.get(engagement.engagementId);
    if (stretch !== undefined && note.duration !== undefined) note.duration *= stretch;
    if (conflicts.length > 0) {
      return {
        ok: true,
        status: 'replaced',
        engagement,
        note,
        replaced: conflicts,
      };
    }
    return {
      ok: true,
      status: 'started',
      engagement,
      note,
    };
  }

  /* ──────────────────── lifecycle: cancel family ──────────────────── */

  @CallSecurity(SchedulerApiCallers)
  public cancel(engagement: Engagement, reason: AbortReason): void {
    if (!engagement || !engagement.engagementId) return;
    if (!this.engagementsById.has(engagement.engagementId)) return;
    this.terminate(engagement, reason);
  }

  /**
   * End a **sustained** engagement on its own terms — the work is done
   * rather than interrupted.
   *
   * ⭐ Before this, `cancel` was the only exit a `SustainedEngagement`
   * had, so *arriving* and *being stopped* were the same event in the
   * envelope. A journey's arrival is a completion (logistics D4), and an
   * engagement that can only ever abort cannot say so.
   *
   * A durative activity's own timer path is untouched: this is for the
   * untimed case, where nothing but the engagement itself knows it has
   * finished. `onComplete` is dispatched when the class defines one
   * (with the same throw→abort safety net the timer path uses); a class
   * without one simply gets the completed envelope.
   */
  @CallSecurity(SchedulerApiCallers)
  public complete(engagement: Engagement): void {
    if (!engagement || !engagement.engagementId) return;
    if (!this.engagementsById.has(engagement.engagementId)) return;
    this.clearTimersAndSubs(engagement.engagementId);
    this.deregister(engagement);
    engagement.endedBy = 'completed';
    const cls = this.activityRegistry.get(engagement.type);
    const hasComplete =
      typeof (cls?.prototype as Partial<DurativeActivity> | undefined)
        ?.onComplete === 'function';
    if (hasComplete) {
      this.safeInvokeComplete(engagement as DurativeActivity);
      return;
    }
    this.sendCompletedEnvelope(engagement);
  }

  @CallSecurity(SchedulerApiCallers)
  public cancelAll(actor: Stuff & Engaged): void {
    for (const e of actor.getEngagements()) {
      this.terminate(e, 'cancelled');
    }
  }

  /**
   * ⭐ The world is stopping: end every engagement whose
   * actor has a live connection with `restart`, and nothing else. See
   * {@link SchedulerApi.cancelForRestart}.
   */
  @CallSecurity(SchedulerApiCallers)
  public cancelForRestart(): number {
    let ended = 0;
    for (const e of [...this.engagementsById.values()]) {
      const actor = e.actor as unknown as Stuff;
      if (!MixinApi.isHasInteractive(actor) || !actor.isConnected()) continue;
      this.terminate(e, 'restart');
      ended++;
    }
    return ended;
  }

  @CallSecurity(SchedulerApiCallers)
  public cancelByType(actor: Stuff & Engaged, type: string): void {
    for (const e of actor.getEngagements()) {
      if (e.type === type) {
        this.terminate(e, 'cancelled');
      }
    }
  }

  @CallSecurity(SchedulerApiCallers)
  public cancelByPredicate(
    actor: Stuff & Engaged,
    pred: (e: Engagement) => boolean,
    reason: AbortReason = 'cancelled',
  ): void {
    const snapshot = actor.getEngagements();
    for (const e of snapshot) {
      if (pred(e)) this.terminate(e, reason);
    }
  }

  /* ──────────────────── introspection ──────────────────── */

  @CallSecurity(SchedulerApiCallers)
  public getEngagementById(id: string): Engagement | undefined {
    return this.engagementsById.get(id);
  }

  /* ──────────────────── test seams ──────────────────── */

  @CallSecurity(SchedulerApiCallers)
  public _clearAllForTesting(): void {
    for (const h of this.completionTimers.values()) {
      h.cancel();
    }
    this.completionTimers.clear();
    for (const handles of this.emissionTimers.values()) {
      for (const h of handles) h.cancel();
    }
    this.emissionTimers.clear();
    this.continuations.clear();
    for (const sub of this.hostSubscriptions.values()) {
      try {
        sub.unsubscribe();
      } catch {
        // ignore — test seam
      }
    }
    this.hostSubscriptions.clear();
    this.engagementsById.clear();
    this.activityRegistry.clear();
  }

  @CallSecurity(SchedulerApiCallers)
  public _unregisterActivityForTesting(type: string): void {
    this.activityRegistry.delete(type);
  }

  /* ──────────────────── internal helpers ──────────────────── */

  /**
   * The last-minute warning: with a reboot under a minute
   * away and not yet at zero, an act that cannot finish before it — a
   * sustained one, or a durative one with more (real) time to run than is
   * left — tells its actor, as the act's own lines do. The act starts.
   */
  private warnOfReboot(e: Engagement): void {
    const reboot = AppApi.scheduledReboot();
    if (reboot === null || reboot.zero !== null) return;
    const leftMs = reboot.at - Date.now();
    if (leftMs <= 0 || leftMs > REBOOT_WARNING_MS) return;
    if (isDurativeActivity(e)) {
      const runsMs = WorldClockApi.toRealSeconds((e.duration * this.stretchFor(e)) / 1000) * 1000;
      if (runsMs <= leftMs) return;
    }
    const actor = e.actor as unknown as Stuff;
    if (!MixinApi.isSensor(actor)) return;
    const seconds = Math.max(1, Math.round(leftMs / 1000));
    // The line is a row's (`reboot-act-stops`); the act starts meanwhile.
    void this.tellOfReboot(actor, `${seconds} second${seconds === 1 ? '' : 's'}`).catch((err: unknown) => {
      console.error('SchedulerRegistry: the reboot warning could not be worded:', err);
    });
  }

  /** The last-minute warning's line, worded by its row, to the actor. */
  private async tellOfReboot(actor: Stuff, left: string): Promise<void> {
    // Lazy: the command layer loads after the scheduler (a static import is a cycle).
    const { CommandApi } = await import('../../../api/command');
    const worded = await CommandApi.wordReason('reboot-act-stops', { left });
    if (worded === null) return;
    MessageApi.scene(actor).topic(worded.topic).toSelf(worded.line).send();
  }

  private register(e: Engagement): void {
    const actor = e.actor;
    // ⭐ No work starts with nobody acting (tropes D3): an engagement is
    // begun by somebody's act (a command, a brain's turn) or a named system.
    const continuation = ExecutionContextApi.captureContinuation();
    if (continuation === null) {
      throw new SecurityError(
        `SchedulerApi: '${e.type}' started with no one acting — begin it inside an act`,
      );
    }
    this.continuations.set(e.engagementId, continuation);
    // Direct participant call: `_setEngagement` is gated on THIS
    // registry (`FromTemplate('/platform/idea/registry/SchedulerRegistry')`), so the
    // registry calls as itself — no synthetic SchedulerApi root needed.
    for (const slot of e.slots) {
      actor._setEngagement(slot, e);
    }
    this.engagementsById.set(e.engagementId, e);

    const host = this.dispatchGetHost(e);
    if (host) {
      const hostId = host.stuffId;
      const id = e.engagementId;
      const sub = EventApi.on<{ stuffId: string }>(
        Events.StuffDestructed,
        (payload) => {
          if (payload.stuffId !== hostId) return;
          ExecutionContextApi.runRoot(
            SchedulerApi,
            'hostDestroyed',
            () => {
              const live = this.engagementsById.get(id);
              if (!live) return;
              this.terminate(live, 'host-destroyed');
            },
            { acting: { system: 'scheduler' }, circleScope: OMNI_SCOPE },
          );
        },
      );
      this.hostSubscriptions.set(
        e.engagementId,
        sub as unknown as Subscription<unknown>,
      );
    }

    if (e.emissions && e.emissions.length > 0) {
      const handles: ClockHandle[] = [];
      for (const em of e.emissions) {
        const h = WorldClockApi.every(
          Quantity.of(em.intervalMs / 1000, 's'),
          () => {
            // Guarded('swallow'): a throwing emission handler is recorded
            // as a runtime diagnostic and swallowed — a clock tick has no
            // caller to rethrow to, and swallowing keeps the cadence alive.
            // The engagement's continuation runs under its actor's
            // stamped scope — a circle actor's engagement stays
            // circle-governed across every async tick.
            const actorScope = e.actor.getCircleScope();
            void ExecutionContextApi.runRootGuarded(
              SchedulerApi,
              'emission',
              () => this.stepThen(e.engagementId, () => this.fireEmission(e, em)),
              'swallow',
              this.continuationOpts(e.engagementId, actorScope),
            );
          },
          // ⭐ The scheduler's own timer (cms D9): the step re-admits a
          // token's work against the ENGAGEMENT's claim (`stepThen`) and
          // ends the engagement when refused — the clock must not drop the
          // tick first and leave the engagement running with no ticks.
          { system: 'scheduler' },
        );
        handles.push(h);
      }
      this.emissionTimers.set(e.engagementId, handles);
    }

    if (isDurativeActivity(e)) {
      const id = e.engagementId;
      // ⭐ Begun rattled, a long act takes longer (mind review 16).
      const stretch = this.stretchFor(e);
      if (stretch > 1) {
        this.stretches.set(id, stretch);
        if (MixinApi.isSensor(e.actor)) {
          MessageApi.scene(e.actor).topic('self.body').toSelf(Mml.compose`You can't settle to it; this will take longer.`).send();
        }
      }
      const h = WorldClockApi.after(
        Quantity.of((e.duration * stretch) / 1000, 's'),
        () => {
          const actorScope = e.actor.getCircleScope();
          const complete = (): void => {
            const live = this.engagementsById.get(id);
            if (!live || !isDurativeActivity(live)) return;
            this.completeFromTimer(live);
          };
          // ⭐ A token's work re-admits before it completes (cms D9); a
          // hand's completes synchronously, as it always has.
          if (this.continuations.get(id)?.agent != null) {
            void ExecutionContextApi.runRootGuarded(
              SchedulerApi,
              'completion',
              () => this.stepThen(id, complete),
              'swallow',
              this.continuationOpts(id, actorScope),
            );
            return;
          }
          ExecutionContextApi.runRoot(
            SchedulerApi,
            'completion',
            complete,
            this.continuationOpts(id, actorScope),
          );
        },
        { system: 'scheduler' },
      );
      this.completionTimers.set(e.engagementId, h);
    }

  }

  /**
   * ⭐ How much longer this engagement takes, begun now (mind review 16): a
   * long act of WORK (an `ExerciseActivity`, durative and longer than
   * `mind.longActSec`) started frayed or ragged runs its actor's stretch —
   * set at the start, deterministic, never a refusal. `1` for anything else.
   */
  private stretchFor(e: Engagement): number {
    if (!isWorkEngagement(e) || !isDurativeActivity(e)) return 1;
    const actor = e.actor as unknown as Stuff;
    if (!MixinApi.isEquanimity(actor)) return 1;
    let longS = 300;
    try {
      const raw = Number.parseFloat(AppApi.setting(AppSettingKeys.mindLongActSec) ?? '');
      if (Number.isFinite(raw)) longS = raw;
    } catch {
      // @quiet a world with no AppSettings singleton (a bare test) reads the seed.
    }
    if (e.duration / 1000 <= longS) return 1;
    const stretch = actor.longActStretch();
    return Number.isFinite(stretch) && stretch > 1 ? stretch : 1;
  }

  /**
   * ⭐ The exertion emit — the one place every durative activity's work
   * reaches the body. An activity that declares `effortW` cost its actor
   * that power for its duration; at completion the whole of it, at a
   * cancel the fraction that elapsed. Narrowed on `isExerting` exactly as
   * the envelopes narrow on `isSensor`. Runs BEFORE the completion
   * closure so a too-tired state is visible to whatever the step does.
   *
   * ⚠ The pro-rata fraction uses wall elapsed × the clock scale against
   * a game-ms duration; a paused world clock over-credits a cancelled
   * step slightly. Acceptable — a cancel is the rare path.
   */
  private emitExertion(e: DurativeActivity, fraction: number): void {
    if (!e.effortW || e.effortW <= 0 || e.duration <= 0) return;
    if (!MixinApi.isExerting(e.actor)) return;
    const f = Math.max(0, Math.min(1, fraction));
    if (f <= 0) return;
    try {
      e.actor.exert({ durationS: (e.duration / 1000) * f, powerW: e.effortW });
    } catch (err) {
      console.error(
        `SchedulerApi: exert threw for engagement '${e.engagementId}' ` +
          `(type '${e.type}')`,
        err,
      );
    }
  }

  private elapsedFraction(e: DurativeActivity): number {
    if (e.duration <= 0 || !e.startedAt) return 0;
    const gameMs =
      WorldClockApi.toGameSeconds((Date.now() - e.startedAt) / 1000) * 1000;
    return gameMs / (e.duration * (this.stretches.get(e.engagementId) ?? 1));
  }

  private runOnCompleteInPlace(e: DurativeActivity): void {
    this.emitExertion(e, 1);
    e.endedBy = 'completed';
    try {
      this.dispatchOnComplete(e);
    } catch (err) {
      e.endedBy = 'thrown';
      console.error(
        `SchedulerApi: onComplete threw for sub-100ms engagement ` +
          `'${e.engagementId}' (type '${e.type}'); aborting with 'thrown'`,
        err,
      );
      try {
        this.dispatchOnAbort(e, 'thrown');
      } catch (abortErr) {
        console.error(
          `SchedulerApi: onAbort('thrown') threw for sub-100ms ` +
            `engagement '${e.engagementId}' (type '${e.type}')`,
          abortErr,
        );
      }
    }
  }

  private completeFromTimer(e: DurativeActivity): void {
    this.clearTimersAndSubs(e.engagementId);
    this.deregister(e);
    this.emitExertion(e, 1);
    this.safeInvokeComplete(e);
  }

  private terminate(e: Engagement, reason: AbortReason): void {
    if (!this.engagementsById.has(e.engagementId)) return;
    const continuation = this.continuations.get(e.engagementId) ?? null;
    this.recordAbandonment(e, reason, continuation);
    this.clearTimersAndSubs(e.engagementId);
    this.deregister(e);
    e.endedBy = reason;
    // A step you were barged out of still cost you the part you did.
    if (
      isDurativeActivity(e) &&
      (reason === 'cancelled' ||
        reason === 'replaced' ||
        reason === 'preconditions-changed' ||
        reason === 'token-stopped')
    ) {
      this.emitExertion(e, this.elapsedFraction(e));
    }
    try {
      this.dispatchOnAbort(e, reason);
    } catch (err) {
      console.error(
        `SchedulerApi.terminate: onAbort('${reason}') threw for ` +
          `engagement '${e.engagementId}' (type '${e.type}')`,
        err,
      );
    }
    this.sendCancelledEnvelope(e, reason);
  }

  /**
   * ⭐ Work its own actor walked away from (tropes D10) — one `abandoned`
   * transcript row, recorded (never credited), carrying the act the work
   * began as and, as its cause, the act that ended it. Only when the one
   * acting as it ends IS the engagement's actor (their cancel, a replacing
   * act, walking off); someone else ending it, or a system, is fortune.
   */
  private recordAbandonment(
    e: Engagement,
    reason: AbortReason,
    continuation: ContinuationClaim | null,
  ): void {
    if (!OWN_ENDINGS.has(reason) || !isExerciseActivity(e)) return;
    const acting = ExecutionContextApi.getActor();
    if (acting == null || ProxyApi.identityOf(acting) !== ProxyApi.identityOf(e.actor)) return;
    const worker = e.actor as unknown as Stuff;
    if (!MixinApi.isAdvancing(worker)) return;
    const ender = ExecutionContextApi.getCurrentAct();
    void worker
      .recordExercise(e.exercise, {
        outcome: 'failure',
        ending: 'abandoned',
        counterparty: e.exercisedOn ?? null,
        act: { actId: continuation?.actId ?? ender?.actId ?? '', causeId: ender?.actId ?? null },
      })
      .catch(() => {
        /* the record is best-effort; it never blocks the stop */
      });
  }

  private safeInvokeComplete(e: DurativeActivity): void {
    e.endedBy = 'completed';
    try {
      this.dispatchOnComplete(e);
    } catch (err) {
      e.endedBy = 'thrown';
      console.error(
        `SchedulerApi: onComplete threw for engagement ` +
          `'${e.engagementId}' (type '${e.type}'); aborting with 'thrown'`,
        err,
      );
      try {
        this.dispatchOnAbort(e, 'thrown');
      } catch (abortErr) {
        console.error(
          `SchedulerApi: onAbort('thrown') threw for engagement ` +
            `'${e.engagementId}' (type '${e.type}')`,
          abortErr,
        );
      }
      this.sendCancelledEnvelope(e, 'thrown');
      return;
    }
    this.sendCompletedEnvelope(e);
  }

  private dispatchOnComplete(e: DurativeActivity): void {
    const cls = this.activityRegistry.get(e.type);
    if (!cls) {
      console.warn(
        `SchedulerApi: activity class for type '${e.type}' is not ` +
          `registered at completion; aborting engagement ` +
          `'${e.engagementId}' with 'thrown'.`,
      );
      this.dispatchOnAbort(e, 'thrown');
      return;
    }
    const out: unknown = (cls.prototype as DurativeActivity).onComplete.call(e);
    // ⭐ A completion that returns a promise has no root to catch its
    // rejection (the silent-write census's B103): it is reported here,
    // never left unhandled (failure-model D9).
    if (out instanceof Promise) {
      out.then(undefined, (err: unknown) => {
        void import('../../../api/command')
          .then(({ CommandApi }) => CommandApi.reportFailure(err, null, `engagement ${e.type}`))
          .catch((reportErr: unknown) => console.error('SchedulerApi: could not report a failed completion', reportErr));
      });
    }
  }

  private dispatchOnAbort(e: Engagement, reason: AbortReason): void {
    const cls = this.activityRegistry.get(e.type);
    if (!cls) {
      console.warn(
        `SchedulerApi: activity class for type '${e.type}' is not ` +
          `registered; skipping onAbort('${reason}') for ` +
          `engagement '${e.engagementId}'.`,
      );
      return;
    }
    (cls.prototype as Engagement).onAbort.call(e, reason);
  }

  private dispatchGetHost(e: Engagement): Stuff | null {
    const cls = this.activityRegistry.get(e.type);
    if (!cls) return null;
    const proto = cls.prototype as Engagement;
    if (typeof proto.getHost !== 'function') return null;
    return proto.getHost.call(e) ?? null;
  }

  private fireEmission(e: Engagement, em: ScheduledEmission): void {
    if (!this.engagementsById.has(e.engagementId)) return;
    const elapsed = WorldClockApi.getNow().rawValue() * 1000 - e.startedAt;
    try {
      em.event({ engagement: e, actor: e.actor, elapsed });
    } catch (err) {
      console.error(
        `SchedulerApi: emission threw for engagement ` +
          `'${e.engagementId}' (type '${e.type}'); aborting with 'thrown'`,
        err,
      );
      this.terminate(e, 'thrown');
    }
  }

  /**
   * ⭐ Run an engagement's next step (cms D9): at once for a hand's work;
   * for work an access token began, only after the token is admitted again
   * (`AccessTokenApi.continues` — the character told why when it is not),
   * and a refused step ends the engagement `token-stopped`, so it neither
   * runs nor ticks again.
   */
  private stepThen(id: string, step: () => void): void | Promise<void> {
    const continuation = this.continuations.get(id);
    if (continuation == null || continuation.agent === null) {
      step();
      return;
    }
    return (async () => {
      // Lazy: the token logic sits far above the scheduler.
      const { AccessTokenApi } = await import('../../../api/access-token');
      if (await AccessTokenApi.continues(continuation)) {
        step();
        return;
      }
      const live = this.engagementsById.get(id);
      // ⭐ `token-stopped` (cms D9): the character was told the `Stopped:`
      // line; it is not their own walking away (no abandonment recorded).
      if (live) this.terminate(live, 'token-stopped');
    })();
  }

  /**
   * The root an engagement's continuation runs on: the act it continues
   * (tropes D2), under its actor's stamped scope. An engagement already
   * ended (its claim cleared) fires as the scheduler, and the callback
   * finds nothing live.
   */
  private continuationOpts(id: string, circleScope: string | null): RunRootOpts {
    const continuation = this.continuations.get(id);
    return {
      acting: continuation ? { continuation } : { system: 'scheduler' },
      ...(circleScope !== null ? { circleScope } : {}),
    };
  }

  private clearTimersAndSubs(id: string): void {
    this.continuations.delete(id);
    this.stretches.delete(id);
    const timer = this.completionTimers.get(id);
    if (timer) {
      timer.cancel();
      this.completionTimers.delete(id);
    }
    const emTimers = this.emissionTimers.get(id);
    if (emTimers) {
      for (const h of emTimers) h.cancel();
      this.emissionTimers.delete(id);
    }
    const sub = this.hostSubscriptions.get(id);
    if (sub) {
      try {
        sub.unsubscribe();
      } catch (err) {
        console.error(
          `SchedulerApi: host-destruction unsubscribe threw for ` +
            `engagement '${id}'`,
          err,
        );
      }
      this.hostSubscriptions.delete(id);
    }
  }

  private deregister(e: Engagement): void {
    const actor = e.actor;
    // Direct participant call — see `register` for the gating note.
    for (const slot of ENGAGEMENT_SLOTS) {
      const occupant = actor.getEngagementBySlot(slot);
      if (occupant && occupant.engagementId === e.engagementId) {
        actor._clearEngagement(slot);
      }
    }
    this.engagementsById.delete(e.engagementId);
  }

  private sendCompletedEnvelope(e: Engagement): void {
    if (!MixinApi.isSensor(e.actor)) return;
    const note: EngagementCompletedNote = {
      kind: 'engagement-completed',
      engagementId: e.engagementId,
    };
    e.actor.onEnvelope(buildActivityUpdate(e.engagementId, note));
  }

  private sendCancelledEnvelope(e: Engagement, reason: AbortReason): void {
    if (!MixinApi.isSensor(e.actor)) return;
    const note: EngagementCancelledNote = {
      kind: 'engagement-cancelled',
      engagementId: e.engagementId,
      reason,
    };
    e.actor.onEnvelope(buildActivityUpdate(e.engagementId, note));
  }
}

