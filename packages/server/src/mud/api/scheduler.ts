/**
 * SchedulerApi — thin facade over the engagement-framework runtime.
 *
 * Stable caller-facing surface. The orchestration + registry resolution
 * live in the hot-reloadable {@link SchedulerLogic} singleton at
 * `/platform/idea/api/scheduler`, reached synchronously via
 * `StuffApi.singletonSync`; the Logic resolves the `SchedulerRegistry`
 * singleton (at `/platform/idea/registry/SchedulerRegistry`) where all engagement state
 * actually lives. `dest /platform/idea/api/scheduler` reloads the Logic; the
 * Registry's state is unaffected.
 *
 * The Registry's public methods carry a gate that admits this module
 * AND the logic singleton (`FromTemplate('/platform/idea/api/scheduler')`), so
 * external code that grabs the Registry Stuff via
 * `StuffApi.findByTemplatePath` still cannot call its methods. The
 * narrow-entry pattern holds: state has one home, and one
 * structurally-enforced path between callers and it.
 *
 * `SecurityApi.decorateApiClass` at the bottom stamps frame-push
 * wrappers on every static method so downstream `ApiOnly` checks find
 * `SchedulerApi` on the stack.
 */

import type {
  AbortReason,
  EngagementCancelledNote,
  EngagementCompletedNote,
  EngagementStartedNote,
} from '@saxonberg/types';
import type { Stuff } from '../lib/stuff/Stuff';
import type { Engaged, EngagementSlot } from '../lib/activity/Engaged';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { SchedulerLogic } from '../platform/idea/api/SchedulerLogic';
import { fileURLToPath } from 'url';

// DI seam: re-exported so `SchedulerRegistry` registers its class through
// this facade rather than importing the logic singleton directly (the
// no-import-from-*Logic rule). The load-time mechanism lives in
// `SchedulerLogic`; this is a pure pass-through re-export.

/* ─────────────────────────── public surface types ─────────────────────────── */

/**
 * Activity-specific cadenced side-effect descriptor.
 */
export interface ScheduledEmission {
  intervalMs: number;
  event: (ctx: {
    engagement: Engagement;
    actor: Stuff & Engaged;
    elapsed: number;
  }) => unknown;
}

/**
 * Base shape of an engagement. Both `DurativeActivity` (timed) and
 * `SustainedEngagement` (untimed) satisfy this.
 */
export interface Engagement {
  engagementId: string;
  /**
   * ⭐ How it ended (failure-model D5), stamped by the scheduler where it
   * ends: `'completed'`, or the abort reason. Absent while it runs. A
   * script awaiting the step reads it to tell a finished step from an
   * interrupted one.
   */
  endedBy?: AbortReason | 'completed';
  readonly type: string;
  readonly actor: Stuff & Engaged;
  readonly startedAt: number;
  readonly slots: ReadonlySet<EngagementSlot>;
  readonly interruptibleBy: ReadonlySet<AbortReason>;
  readonly emissions?: readonly ScheduledEmission[];
  readonly cancelable: boolean;
  /**
   * Set when ending it early has its own line (*You leave the rest of the
   * soup.*), so `cancel` does not say it over again in general words.
   */
  readonly saysItsEnd?: true;
  onStart(): void;
  onAbort(reason: AbortReason): void;
  getHost?(): Stuff | null;
}

export interface DurativeActivity extends Engagement {
  readonly duration: number;
  /**
   * The activity types that may take its slots from it, ending it `replaced`;
   * `'any'` for one that gives way to whatever the same hands start next (a
   * meal). ⚠ Asked only when a new engagement wants a slot this one holds.
   */
  readonly replaceableBy: readonly string[] | 'any';
  /**
   * ⭐ Metabolic watts this activity costs its actor for its duration.
   * Absent = not work (a search, a dressing, an offer): the registry
   * emits `actor.exert({durationS, powerW})` at completion (pro-rata at
   * a cancel) only for an activity that declares one. Exclusion by
   * construction, never by a type test.
   */
  readonly effortW?: number;
  onComplete(): void;
}

export type SustainedEngagement = Engagement;

export type StartResult =
  | {
      ok: true;
      status: 'started' | 'replaced';
      engagement: Engagement;
      note: EngagementStartedNote;
      replaced?: readonly Engagement[];
    }
  | {
      ok: true;
      status: 'completed-sync';
      engagement: Engagement;
    }
  | {
      ok: false;
      reason: 'engagement-conflict';
      conflicts: readonly Engagement[];
    }
  | {
      ok: false;
      reason: 'start-rejected';
      error: Error;
    };

/** Lifecycle-class shape held in the dispatch index (capture-at-start). */
export type ActivityClass = new (...args: never[]) => Engagement;

// Re-export the note types so consumers don't need a second import.
export type {
  EngagementStartedNote,
  EngagementCompletedNote,
  EngagementCancelledNote,
};

export { registerSchedulerRegistryClass } from '../platform/idea/api/SchedulerLogic';

/* ─────────────────────────── logic resolution ─────────────────────────── */

const LOGIC_PATH = '/platform/idea/api/scheduler';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/SchedulerLogic', import.meta.url)
);

/** Resolve the HMR-able SchedulerLogic singleton (sync). */
function logic(): SchedulerLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'SchedulerLogic'
      ) as typeof SchedulerLogic | null) ?? SchedulerLogic)()
  );
}

/* ─────────────────────────── SchedulerApi ─────────────────────────── */

export class SchedulerApi {
  private constructor() {}

  /* ─────────────── activity-class dispatch index ───────────────
   * There is no registration surface: `start(engagement)` captures the
   * instance's own class into the type→class dispatch index
   * (capture-at-start). `getActivityClass` reads it; `reloadActivity`
   * re-points it for in-flight engagements after a hot reload. */

  public static getActivityClass(type: string): ActivityClass | undefined {
    return logic().getActivityClass(type);
  }

  public static async reloadActivity(type: string): Promise<void> {
    await logic().reloadActivity(type);
  }

  /* ──────────────────── lifecycle: start ──────────────────── */

  public static start(engagement: Engagement): StartResult {
    return logic().start(engagement);
  }

  /* ──────────────────── lifecycle: cancel family ──────────────────── */

  public static cancel(engagement: Engagement, reason: AbortReason): void {
    logic().cancel(engagement, reason);
  }

  /**
   * End a **sustained** engagement on its own terms — the work is done
   * rather than interrupted.
   *
   * ⭐ `cancel` used to be the only exit an untimed engagement had, so
   * *arriving* and *being stopped* were the same event in the envelope.
   * A journey's arrival is a completion (logistics D4), and an
   * engagement that can only ever abort cannot say so. Timed activities
   * are unaffected — their own timer already completes them.
   *
   * ## ⚠ Why this is `SchedulerApi.complete(e)` and not `e.complete()`
   *
   * The OO sweep moved every `FooApi.bar(foo)` onto its object and
   * `lint:object-verbs` holds that census at zero, so the shape is worth
   * a sentence — this one is exempt on the gate's own terms, not by
   * oversight.
   *
   * 1. **An `Engagement` is not a world object.** It is a plain
   *    interface — no `templatePath`, no proxy, not in the registry —
   *    so a method here would not be "a verb on a Stuff" in the sense
   *    the sweep was about.
   * 2. ⭐ **This changes the SCHEDULER's state, not the engagement's.**
   *    It clears the registry's timers, deregisters, frees the actor's
   *    slots, then dispatches. Almost nothing it touches belongs to the
   *    engagement. That is the `StuffApi.destruct(obj)` shape exactly —
   *    the canonical transition that must *not* be `obj.destroy()`,
   *    because the state being changed is the framework's.
   * 3. It is the sibling of {@link SchedulerApi.cancel}: same subject,
   *    same registry work, opposite outcome. Splitting one transition
   *    pair across two homes would be the worse read.
   *
   * ⚠ The confusable part is that `Engagement` carries `onStart`,
   * `onAbort` and (durative) `onComplete`, so it looks behaviour-bearing.
   * **Those are hooks the scheduler CALLS; this is the scheduler being
   * TOLD to run the transition.** Different direction, different owner.
   */
  public static complete(engagement: Engagement): void {
    logic().complete(engagement);
  }

  public static cancelAll(actor: Stuff & Engaged): void {
    logic().cancelAll(actor);
  }

  public static cancelByType(actor: Stuff & Engaged, type: string): void {
    logic().cancelByType(actor, type);
  }

  /**
   * ⭐ **The world is stopping for a reboot**: end, with
   * the reason `restart`, every engagement whose actor has a live
   * connection — each says its own abort line, so a person mid-act hears it
   * stop before their connection closes. Every other engagement is left
   * exactly as a stop leaves it: a craft's `Voyage`, an NPC's beat, a
   * thing's re-armed act re-establish themselves at boot, and an abort
   * would clear what they re-arm from. Returns how many were ended.
   *
   * Only the reboot's zero calls it (`AppLogic`).
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/AppLogic#AppLogic'))
  public static cancelForRestart(): number {
    return logic().cancelForRestart();
  }

  /**
   * Cancel every engagement of `actor` the predicate selects, telling
   * each one `reason`.
   *
   * ⚠ The reason used to be hardcoded `'cancelled'`, which was invisible
   * while nothing selected on a reason at all. The deliberation beat
   * selects on `interruptibleBy`, so an `onAbort` told `'cancelled'`
   * when it was in fact `'called'` would be the same class of dishonesty
   * as a field nothing reads.
   */
  public static cancelByPredicate(
    actor: Stuff & Engaged,
    pred: (e: Engagement) => boolean,
    reason?: AbortReason
  ): void {
    logic().cancelByPredicate(actor, pred, reason);
  }

  /* ─────────────────── introspection ───────────────────
   * (Per-actor engagement reads live on the actor itself —
   * `Engaged.getEngagements()` / `getEngagementBySlot()`; the Api keeps
   * only the registry-keyed lookup below.) */

  public static getEngagementById(id: string): Engagement | undefined {
    return logic().getEngagementById(id);
  }

  /* ──────────────────── test seams ──────────────────── */

  public static _clearAllForTesting(): void {
    SecurityApi.assertTestOnly('_clearAllForTesting');
    logic()._clearAllForTesting();
  }

  public static _unregisterActivityForTesting(type: string): void {
    SecurityApi.assertTestOnly('_unregisterActivityForTesting');
    logic()._unregisterActivityForTesting(type);
  }
}

SecurityApi.decorateApiClass(SchedulerApi);
