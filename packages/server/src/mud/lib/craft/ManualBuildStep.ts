/**
 * ManualBuildStep — a generic timed `DurativeActivity` for one
 * manual-build verb (pour / add / stir / shake / strain / garnish).
 *
 * Each manual-build verb is an **engaged activity**: it occupies the
 * actor's `hands` slot for a game-time duration and applies its effect
 * **at completion**, not at dispatch — so a barge-in mid-step aborts the
 * activity and the step's effect never lands (partial matter standing,
 * no rollback). This is the first real consumer of the
 * engagement/`EngagedMixin` substrate; it goes through `SchedulerApi`
 * (which owns the slot map + the game-clock timer) rather than a
 * parallel timer.
 *
 * The per-step effect is a closure the controller builds with the
 * resolved live refs (the bottle slot, the shaker, the glass). The sync
 * effects (debit + bank a contribution, record the method) run inline;
 * `strain`'s async mint kicks off inside the completion's `runRoot`
 * frame. (Closures pinned at construction — the HMR caveat is moot for a
 * step that completes in seconds.)
 */

import type { AbortReason } from "@saxonberg/types";
import type { Stuff } from "../stuff/Stuff";
import type { EngagementSlot, Engaged, ExerciseActivity } from "../activity/Engaged";
import type { Exercise } from "../advancement/Exercise";
import type { Tooled } from "./Tool";
import type { DurativeActivity } from "../../api/scheduler";
import { MixinApi } from "../../api/mixin";

export const MANUAL_BUILD_STEP_TYPE = "manual-build-step" as const;

/** Construction options for a {@link ManualBuildStep}. */
export interface ManualBuildStepOptions {
  actor: Stuff & Engaged;
  slots: readonly EngagementSlot[];
  durationMs: number;
  /** Applied when the step completes (matter move / buffer bank / mint). */
  onComplete: () => void;
  /** Applied if the step aborts; default no-op (nothing was mutated yet). */
  onAbort?: (reason: AbortReason) => void;
  /** Eager host-destruction hook target; defaults to the actor. */
  host?: Stuff | null;
  /** Metabolic watts the step costs its actor (see `DurativeActivity.effortW`). */
  effortW?: number;
  /** ⭐ What the step exercises, from its definition (tropes D10). */
  exercise?: Exercise | null;
  /** Whom the work is on or for. */
  exercisedOn?: Stuff | null;
  /**
   * ⭐ The tool the step is worked with, if one: at completion it takes its
   * own act of the use (`Tooled.afterUse` — a kitchen tool is dirtied) and
   * its wear, as the craft's tools do. An aborted step used nothing.
   */
  instrument?: (Stuff & Tooled) | null;
}

export class ManualBuildStep implements DurativeActivity, ExerciseActivity {
  engagementId = "";
  readonly type = MANUAL_BUILD_STEP_TYPE;
  readonly actor: Stuff & Engaged;
  startedAt = 0;
  readonly slots: ReadonlySet<EngagementSlot>;
  readonly interruptibleBy: ReadonlySet<AbortReason> = new Set<AbortReason>();
  readonly cancelable = true;
  readonly duration: number;
  readonly replaceableBy: readonly string[] = [];
  readonly effortW?: number;
  readonly exercise: Exercise | null;
  readonly exercisedOn: Stuff | null;

  private readonly _onComplete: () => void;
  private readonly _onAbort: (reason: AbortReason) => void;
  private readonly _host: Stuff | null;
  private readonly _instrument: (Stuff & Tooled) | null;

  constructor(opts: ManualBuildStepOptions) {
    this.actor = opts.actor;
    this.slots = new Set(opts.slots);
    this.duration = opts.durationMs;
    this.effortW = opts.effortW;
    this.exercise = opts.exercise ?? null;
    this.exercisedOn = opts.exercisedOn ?? null;
    this._onComplete = opts.onComplete;
    this._onAbort = opts.onAbort ?? ((): void => {});
    this._host = opts.host ?? opts.actor;
    this._instrument = opts.instrument ?? null;
  }

  onStart(): void {
    this.startedAt = Date.now();
  }

  onComplete(): void {
    this._onComplete();
    const tool = this._instrument;
    if (tool === null) return;
    // The use, as a craft's used tools take it: the tool's own act (a
    // kitchen tool is dirtied), then its wear (every Tool is Durable).
    tool.afterUse();
    if (MixinApi.isDurable(tool)) tool.wear();
  }

  onAbort(reason: AbortReason): void {
    this._onAbort(reason);
  }

  getHost(): Stuff | null {
    return this._host;
  }
}

