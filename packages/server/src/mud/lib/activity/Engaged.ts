/**
 * EngagedMixin — actor-side engagement slot map.
 *
 * Carries the runtime map of `EngagementSlot → Engagement`. An actor
 * composes `EngagedMixin` when they can hold engagements (Avatars,
 * creature NPCs, future vehicles that run their own walk activity, …).
 * The map is runtime-only — engagements do NOT persist, and
 * `_engagements` is intentionally absent from `persistentFields`.
 *
 * Method-only contract per the inter-stuff rule: outsiders read via
 * `getEngagement*`, never via field access. The privileged mutators
 * `_setEngagement` / `_clearEngagement` carry a **participant contract**
 * — only the `SchedulerRegistry` singleton (the machinery that owns the
 * matching timer-and-subscription registration) may invoke them — plus
 * `@Final @Unshadowable` so no subclass / shadow can replace or bypass
 * them. This preserves the invariant that every entry in the map
 * corresponds to a live registration the scheduler owns.
 *
 * Default aliases: ships `stop → cancel` so the player verb `stop`
 * resolves to the `cancel` controller. Picked up by `AliasMixin` via
 * `collectDefaultAliases`'s mixin-chain walk; harmless on actors that
 * compose `EngagedMixin` without `AliasMixin` (NPCs, vehicles).
 */

import type { Exercise } from "../advancement/Exercise";
import type { Stuff } from '../stuff/Stuff';
import type { MixinConstructor } from '../mixin';
import type { Engagement } from '../../api/scheduler';
import type { DefaultAliasEntry } from '../shell/Alias';
import type { CommandContributions } from '../../api/command';
import { CallSecurity, Final, Unshadowable } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { TemplatePaths } from '../paths';
import { SubscriptionApi } from '../../api/subscription';

/**
 * The participant contract on the engagement-slot map: the writer is the
 * `SchedulerRegistry` singleton itself — the machinery whose timer set
 * must stay in sync with this map. Identified by its stable singleton
 * template path (no class import; `obj/` stays out of `lib/`'s import
 * graph).
 */
const BySchedulerRegistry = SecurityPolicies.FromTemplate(
  TemplatePaths.schedulerRegistry,
);

/**
 * Framework-intrinsic `AbortReasonRegistry` augmentations — the seven
 * reasons the scheduler itself fires (`restart`: the world is stopping for
 * a reboot, told to a connected body's acts only; `token-stopped`: the
 * access token that began the work was revoked or has expired, and the
 * character was told the `Stopped:` line at the step — cms D9). Colocated with the activity-
 * subsystem code so the declaration merge lands whenever anything in
 * the subsystem (mixin or SchedulerApi) imports from this module.
 * Other subsystems that emit their own abort reasons (combat,
 * communication, posture, …) augment from their own modules.
 *
 * The empty `AbortReasonRegistry` interface lives in `@saxonberg/types`
 * so the wire-side `EngagementCancelledNote.reason` typechecks across
 * the package boundary.
 */
declare module '@saxonberg/types' {
  interface AbortReasonRegistry {
    cancelled: true;
    replaced: true;
    'preconditions-changed': true;
    'host-destroyed': true;
    thrown: true;
    restart: true;
    'token-stopped': true;
  }
}

export type EngagementSlot = 'body' | 'hands' | 'attention' | 'voice';

/**
 * ⭐ An engagement that IS WORK (tropes D10) — it says what it exercises
 * (`exercise`, from its definition; `null` when the definition names no
 * Discipline) and whom it is on or for (`exercisedOn`). Opt-in: a fight or
 * a conversation is simply not one. The scheduler reads it at the
 * engagement's end to record work its own actor walked away from.
 */
export interface ExerciseActivity {
  readonly exercise: Exercise | null;
  readonly exercisedOn?: Stuff | null;
}

export const ENGAGEMENT_SLOTS: readonly EngagementSlot[] = [
  'body',
  'hands',
  'attention',
  'voice',
] as const;

/**
 * Public method surface for EngagedMixin. Read methods are open; the
 * `_setEngagement` / `_clearEngagement` mutators reject every caller
 * except the `SchedulerRegistry` singleton (the participant contract).
 */
export interface Engaged {
  /** Snapshot of distinct engagements occupying any slot on this actor. */
  getEngagements(): readonly Engagement[];
  /** Engagement currently occupying `slot`, or undefined. */
  getEngagementBySlot(slot: EngagementSlot): Engagement | undefined;
  /** First engagement whose `.type` matches, or undefined. */
  getEngagementByType(type: string): Engagement | undefined;
  /** True iff `slot` has an engagement. */
  hasEngagement(slot: EngagementSlot): boolean;

  /**
   * Privileged mutator — participant-gated: only the `SchedulerRegistry`
   * singleton may call; runtime-rejected for every other caller.
   */
  _setEngagement(slot: EngagementSlot, engagement: Engagement): void;
  /** Privileged mutator — same gating as `_setEngagement`. */
  _clearEngagement(slot: EngagementSlot): void;
}

export function EngagedMixin<TBase extends MixinConstructor>(Base: TBase) {
  class EngagedMixin extends Base {
    static _mixinName = 'EngagedMixin';

    /**
     * Actor-side `cancel` verb — every Engaged thing can cancel its
     * own in-flight activities. Wave 1 ships the verb against an
     * empty engagement map (no v1 producers register engagements
     * yet); the verb stays useful and accurate ("nothing to cancel")
     * until Wave 2+ content earns it.
     */
    static commandContributions: CommandContributions = {
      self: ['platform/cmd/system/cancel.yaml'],
      peers: [],
      environment: [],
    };

    /**
     * Default aliases contributed when the host also composes
     * `AliasMixin` — collected via `MixinApi.queryMixins` at alias-
     * resolution time. `stop` is the slate-mandated synonym; add more
     * synonyms here as content earns them.
     */
    static defaultAliases: DefaultAliasEntry[] = [
      {
        name: 'stop',
        body: 'cancel',
        description: 'cancel in-flight activities',
      },
    ];

    /**
     * Runtime-only map. Deliberately NOT in `persistentFields`: a
     * reloaded actor wakes up with no live engagements (no timers to
     * recover, no subscriptions to re-stitch). Mirrors
     * `Mobile._engagedModePath`'s runtime-only treatment today.
     */
    private _engagements: Map<EngagementSlot, Engagement> = new Map();

    public getEngagements(): readonly Engagement[] {
      // Distinct instances — a multi-slot engagement appears once.
      return Array.from(new Set(this._engagements.values()));
    }

    public getEngagementBySlot(
      slot: EngagementSlot,
    ): Engagement | undefined {
      return this._engagements.get(slot);
    }

    public getEngagementByType(type: string): Engagement | undefined {
      for (const e of new Set(this._engagements.values())) {
        if (e.type === type) return e;
      }
      return undefined;
    }

    public hasEngagement(slot: EngagementSlot): boolean {
      return this._engagements.has(slot);
    }

    /**
     * Set the engagement for `slot`. Participant-gated — only the
     * `SchedulerRegistry` singleton (the machinery owning the matching
     * timer registration) may invoke. `@Final
     * @Unshadowable` because the engagement map is a framework
     * invariant — a subclass override or shadow that lied about the
     * write would leave the scheduler's timer set out of sync with the
     * map.
     */
    @CallSecurity(BySchedulerRegistry)
    @Final
    @Unshadowable
    public _setEngagement(
      slot: EngagementSlot,
      engagement: Engagement,
    ): void {
      const was = this._engagements.get(slot);
      this._engagements.set(slot, engagement);
      // ⭐ An act or a fight began: what you can do and where you can go
      // may differ (the ways refuse a body still in a fight).
      SubscriptionApi.fireFieldChange(this, 'engagements', was ?? null, engagement);
    }

    /**
     * Clear `slot`'s engagement. Same lockdown as `_setEngagement`.
     * Idempotent on absent slots.
     */
    @CallSecurity(BySchedulerRegistry)
    @Final
    @Unshadowable
    public _clearEngagement(slot: EngagementSlot): void {
      const was = this._engagements.get(slot);
      this._engagements.delete(slot);
      SubscriptionApi.fireFieldChange(this, 'engagements', was ?? null, null);
    }
  }

  return EngagedMixin;
}
