/**
 * HazardMixin — a self-resolving trap/hazard capability (the flagship of
 * the concealment-detection consumer layer).
 *
 * A hazard is **self-contained**: it holds its own state (`armed → sprung`
 * / `disarmed`), its trigger + delivery + movement-consequence descriptors,
 * and — crucially — **its own resolution**. There is NO `HazardApi` /
 * `HazardLogic` (see docs/plans/concealment-detection-plan.md D7): the
 * powerful steps a spring orchestrates (`ConditionApi.inflict`,
 * `PerceptionApi.perceives`, the metabolism / locomotion / posture Apis)
 * are each **already gated**, so wrapping them in one more gate buys
 * nothing. This generalized the lounge's `GlassAlley.onEntered` exactly (that
 * one-off room class is since retired, its loop proven by
 * `injury.wire.test.ts`) — a plain Stuff
 * method calling the gated `inflict` seam, now made reusable content.
 *
 * The taxonomy (pit / spiked-pit / dart / scythe / deadfall / snare /
 * tripwire / trapped-chest / electrified-floor) lands as **descriptor
 * fields + one {@link HazardDelivery} value-object** — no per-kind
 * subclass; a "kind" is just a field combination on the authored
 * `Hazard` (`platform/thing/Hazard`, or a `Location` / `Exit` /
 * `Container` composing this).
 *
 * The concealment axis (how hard the trap is to notice, gated per-viewer
 * by `PerceptionApi`) rides `ConcealableMixin` (a `Hazard` composes both).
 *
 * See docs/subsystems/concealment.md.
 */

import type { AbortReason } from '@saxonberg/types';
import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import { HazardDelivery, type HazardDeliveryOptions } from './HazardDelivery';
import {
  HazardActivity,
  HAZARD_PIN_TYPE,
} from './HazardActivity';
import { MixinApi } from '../../api/mixin';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import { ConditionApi } from '../../api/condition';
import { AccountabilityApi } from '../../api/accountability';
import AccountabilityEvent from '../accountability/AccountabilityEvent';
import { SpeciesApi } from '../../api/species';
import { PerceptionApi } from '../../api/perception';
import { LocomotionApi } from '../../api/locomotion';
import { Move, type MoveWords } from '../locomotion/Move';
import { ContainmentApi } from '../../api/containment';
import { SchedulerApi } from '../../api/scheduler';
import { StuffApi } from '../../api/stuff';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { Postures } from '../slot/Postured';

/** The state axis — one-shot in v1 (`disarmed` is a third terminal state). */
export type HazardState = 'armed' | 'sprung' | 'disarmed';
export const HAZARD_STATES: readonly HazardState[] = [
  'armed',
  'sprung',
  'disarmed',
];

/**
 * The trigger axis. v1 handles `'traversal'` (fired at the move) and
 * `'interact'` (fired by open/pull/grab). `'proximity'` / `'timer'` /
 * `'remote'` are **reserved** descriptor values — authored-representable
 * but unhandled (no code fires them yet).
 */
export type HazardTrigger =
  | 'traversal'
  | 'interact'
  | 'proximity'
  | 'timer'
  | 'remote';

/** The movement veto/redirect a sprung traversal-hazard applies. */
export type TraverseConsequence = 'none' | 'pin' | 'trip' | 'drop';

/** Game-second fallbacks — read when AppSettings isn't warmed (tests). */
const PIN_SECONDS_FALLBACK = 6;
const DROP_FALL_ENERGY_FALLBACK = 4;

/** A hazard's outward method surface (the inter-Stuff contract). */
/** `hazard.disarmSeconds` fallback (game-seconds). */
const DEFAULT_DISARM_SECONDS = 5;

export interface Hazard {
  isArmed(): boolean;
  getHazardState(): HazardState;
  /** The durable id of the player who placed this hazard (`''` = authored). */
  getPlacedBy(): string;
  /** Stamp the placer's durable id (set by `arm` at deploy). */
  setPlacedBy(placer: string): void;
  getDelivery(): HazardDelivery;
  setDelivery(value: HazardDelivery | HazardDeliveryOptions): void;
  getTrigger(): HazardTrigger;
  getTraverseConsequence(): TraverseConsequence;
  isGroundTriggered(): boolean;
  getDropDestination(): string | undefined;
  /** Defuse the hazard (armed → disarmed); a no-op once sprung. */
  disarm(): void;
  /**
   * Defuse this hazard on behalf of `actor` — flip state + narrate the
   * outcome (the disarm interaction lives here, not in the command
   * controller). A no-op once sprung/disarmed.
   */
  disarmBy(actor: Stuff): void;
  /**
   * ⭐ How long defusing this hazard holds the hands, game-ms — the
   * `hazard.disarmSeconds` dial, read by the hazard itself
   * (controller-liquidity W8). A non-positive or unread dial is 5 s.
   */
  getDisarmDurationMs(): number;
  /**
   * A mover has entered this hazard's locus. Springs it unless the mover
   * *avoids* it (already-discovered, actively-perceived, or clearing a
   * ground hazard by flying/swimming). `mode` is the locomotion mode name
   * (kept in the signature for the Phase-5 care↔speed attention modifier).
   */
  resolveTraversal(mover: Stuff, mode: string): void;
  /** An interact-touch (open / pull / grab) on an armed interact-hazard. */
  resolveInteract(actor: Stuff): void;
}

export function HazardMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class HazardMixin extends Base implements Hazard {
    static _mixinName = 'HazardMixin';
    /**
     * ⚠ **A trap's mechanism is the canonical spoiler**, and the reveal
     * model's `spoiler` property is declared here rather than in any
     * renderer for exactly that reason: the same fact is a spoiler
     * *wherever* it surfaces — a wiki panel, the Studio, a future
     * codex — so the field says so once and every surface obeys.
     *
     * `trigger` / `delivery` / `groundTriggered` / `dropDestination`
     * are **what the trap does and how to avoid it**. A player reading
     * an encyclopedia article about a delve should be able to learn
     * that it is trapped without being handed the answer key; that is
     * the whole distinction the reveal model draws. Level 2 (the
     * namespace-moderator tier), not 3: this is content authors and
     * moderators legitimately work with, not engine-internal truth.
     *
     * `hazardState`, `springMessage` and `placedBy` are deliberately
     * NOT tagged. Whether a trap is already sprung is observable in
     * the world; the spring message is prose the victim reads; who
     * placed it is an accountability fact the ledger already carries.
     * Tagging those would be tagging reflexively, which is the failure
     * mode the fail-open default exists to avoid.
     */
    static fieldMeta: FieldMeta = {
      hazardState: { persistent: true, authorable: true },
      trigger: { persistent: true, authorable: true, spoiler: 2 },
      delivery: { persistent: true, authorable: true, spoiler: 2 },
      traverseConsequence: { persistent: true, authorable: true, spoiler: 2 },
      groundTriggered: { persistent: true, authorable: true, spoiler: 2 },
      dropDestination: { persistent: true, authorable: true, spoiler: 2 },
      springMessage: { persistent: true, authorable: true },
      placedBy: { persistent: true, authorable: true },
    };

    /**
     * The state axis — `'armed'` fires, `'sprung'` is spent (one-shot v1),
     * `'disarmed'` is defused.
     */
    public hazardState: HazardState = 'armed';

    /** The trigger axis. */
    public trigger: HazardTrigger = 'traversal';

    /**
     * The delivery — what/how-hard/where the spring inflicts. Constructed
     * from the authored seed value by {@link setDelivery}. Defaults to a
     * benign no-site zero-energy delivery so an un-authored hazard is
     * inert.
     */
    public delivery: HazardDelivery = new HazardDelivery({
      channel: 'blunt',
      energy: 0,
      siteSelector: [],
    });

    /** The movement veto/redirect on a traversal spring. */
    public traverseConsequence: TraverseConsequence = 'none';

    /**
     * A ground-laid contact hazard (the default) is **cleared** when the
     * mover crosses in an `air` / `water` medium (flying / swimming over
     * it). Author `false` for a hazard that catches every medium (a
     * ceiling deadfall).
     */
    public groundTriggered = true;

    /**
     * The `drop` consequence's authored "below" destination — a template
     * path to the location the mover falls into. NOT computed geometry: a
     * designer names where down is. Left unset, a `drop` inflicts the fall
     * blunt but relocates no one.
     */
    public dropDestination?: string;

    /**
     * Optional authored line the victim sees when this hazard springs (a
     * flavor override, e.g. "A poisoned needle drives up through the slab!").
     * Left blank, a generic spring line is used. Witnesses always get a
     * generic "…springs a hidden trap."
     */
    public springMessage = '';

    /**
     * The durable id (`templatePath`) of the actor who **placed** this
     * hazard, when a player deployed it via `arm`. Empty (`''`) for an
     * authored/environmental hazard (a dungeon pit — no culpable placer).
     * When set, a spring appends an `AccountabilityApi` `harm` row against
     * this placer, from which `crime` derives (harm to a non-consenting
     * sentient). Stamped at deploy; survives the placed clone's persistence
     * so the absent placer is still on the hook when the victim springs it.
     */
    public placedBy = '';

    // ---------------------------------------------------------------
    // Accessors + state
    // ---------------------------------------------------------------

    public isArmed(): boolean {
      return this.hazardState === 'armed';
    }

    public getHazardState(): HazardState {
      return this.hazardState;
    }

    public getPlacedBy(): string {
      return this.placedBy;
    }

    public setPlacedBy(placer: string): void {
      this.placedBy = placer;
    }

    public setHazardState(value: HazardState): void {
      if (!HAZARD_STATES.includes(value)) {
        throw new RangeError(
          `HazardMixin.setHazardState: unknown state '${String(value)}'`,
        );
      }
      this.hazardState = value;
    }

    public getDelivery(): HazardDelivery {
      return this.delivery;
    }

    /** Normalize a raw authored value (plain object or instance). */
    public setDelivery(value: HazardDelivery | HazardDeliveryOptions): void {
      this.delivery = HazardDelivery.from(value);
    }

    public getTrigger(): HazardTrigger {
      return this.trigger;
    }

    public setTrigger(value: HazardTrigger): void {
      this.trigger = value;
    }

    public getTraverseConsequence(): TraverseConsequence {
      return this.traverseConsequence;
    }

    public setTraverseConsequence(value: TraverseConsequence): void {
      this.traverseConsequence = value;
    }

    public isGroundTriggered(): boolean {
      return this.groundTriggered;
    }

    public setGroundTriggered(value: boolean): void {
      this.groundTriggered = value;
    }

    public getDropDestination(): string | undefined {
      return this.dropDestination;
    }

    public setDropDestination(value: string | undefined): void {
      this.dropDestination = value;
    }

    public disarm(): void {
      if (this.hazardState === 'sprung') return; // spent — nothing to defuse
      this.hazardState = 'disarmed';
    }

    /**
     * Mark the hazard spent. Called at the head of a spring so a `drop`
     * consequence's forced relocation can never re-enter and re-trigger
     * this same hazard (the drop-reentrancy guard).
     */
    protected spring(): void {
      this.hazardState = 'sprung';
    }

    // ---------------------------------------------------------------
    // Resolution
    // ---------------------------------------------------------------

    public resolveTraversal(mover: Stuff, mode: string): void {
      if (!this.isArmed() || this.trigger !== 'traversal') return;
      // A RANGED delivery already found its victim when it resolved.
      // Walking through where it landed is not what springs it, so the
      // traversal trigger stays a contact-hazard affair.
      if (this.delivery.isRanged()) return;
      if (this.moverAvoids(mover, mode)) return;
      const known = this.hazardKnownTo(mover);
      // Spend it FIRST — the drop-reentrancy guard.
      this.spring();
      this.narrateSpring(mover);
      this.hazardFrighten(mover, known);
      this.deliverHarm(mover);
      this.applyTraverseConsequence(mover);
    }

    /**
     * ⭐ A mover has come within this hazard's reach (river D12) — the
     * reserved `proximity` trigger, handled. The HOST that moves things
     * decides when a mover is near (a river's drift passing the hazard on
     * its side); the hazard decides what happens.
     * @hook Override for a hazard whose outcome depends on HOW it is met
     *   (`context.approach`) — a river's strainer. Default: the traversal
     *   resolution without the medium's clearance (a swim does not clear a
     *   water hazard).
     */
    public resolveProximity(
      mover: Stuff,
      context: { approach: 'head-first' | 'feet-first' | 'passive' },
    ): void {
      void context;
      if (!this.isArmed() || this.trigger !== 'proximity') return;
      if (this.delivery.isRanged()) return;
      const known = this.hazardKnownTo(mover);
      this.spring();
      this.narrateSpring(mover);
      this.hazardFrighten(mover, known);
      this.deliverHarm(mover);
      this.applyTraverseConsequence(mover);
    }

    public resolveInteract(actor: Stuff): void {
      if (!this.isArmed() || this.trigger !== 'interact') return;
      const known = this.hazardKnownTo(actor);
      this.spring();
      this.narrateSpring(actor);
      this.hazardFrighten(actor, known);
      this.deliverHarm(actor);
      // Interact hazards deliver harm only — no traverse veto/redirect
      // (you weren't moving; you touched it).
    }

    /**
     * Announce the spring to the victim + any witnesses. `ConditionApi.inflict`
     * is silent (it only mutates the body state), so without this a player
     * walks into a trap, takes the wound, and sees nothing — the feedback
     * beat a trap needs. The victim gets the authored `springMessage` if set,
     * else a generic line; witnesses always get a generic one.
     */
    protected narrateSpring(victim: Stuff): void {
      const authored = this.springMessage.trim();
      MessageApi.scene(victim)
        .topic('act.deed')
        .toSelf(
          authored
            ? Mml.fromMarkup(authored)
            : Mml.compose`Something gives way beneath you — a hidden trap springs!`
        )
        .toPeers(Mml.compose`${Mml.actor(victim)} springs a hidden trap.`)
        .send();
    }

    /**
     * Did `victim` know this trap was here as it sprang — found it (it
     * perceives it, concealment and discovery included) or set it? Read
     * BEFORE the spring, which reveals it to everyone (mind review 2).
     */
    private hazardKnownTo(victim: Stuff): boolean {
      const self = this as unknown as Stuff;
      if (this.placedBy !== '' && this.placedBy === victim.getIdentityPath()) return true;
      return PerceptionApi.perceives(victim, self);
    }

    /**
     * ⭐ A trap springing on you frightens (mind D9) — by its own row's
     * `frightens:`, a fright when it says nothing; one size smaller if you
     * knew it was there (mind review 2).
     */
    private hazardFrighten(victim: Stuff, known: boolean): void {
      if (!MixinApi.isEquanimity(victim)) return;
      const self = this as unknown as Stuff;
      const authored = (MixinApi.isVisible(self) ? self.getFrightens() : null) ?? 'fright';
      const size = known ? (authored === 'shock' ? 'fright' : authored === 'fright' ? 'start' : null) : authored;
      if (size) victim.joltSoon(size, 'trap');
    }

    /**
     * Defuse this hazard on behalf of `actor`: flip it to `disarmed` and
     * narrate the outcome. The disarm *interaction* is a side effect of the
     * hazard's own identity, so it lives here on the interface (symmetric
     * with {@link narrateSpring}) rather than in the command controller,
     * which owns only the command machinery (target resolution, the
     * found/armed gates, the costed activity, the actor's advancement deed).
     * No-op if already sprung/disarmed.
     */
    public getDisarmDurationMs(): number {
      const s = readDial(AppSettingKeys.hazardDisarmSeconds, DEFAULT_DISARM_SECONDS);
      return (s > 0 ? s : DEFAULT_DISARM_SECONDS) * 1000;
    }

    public disarmBy(actor: Stuff): void {
      if (!this.isArmed()) return;
      this.disarm();
      const self = this as unknown as Stuff;
      MessageApi.scene(actor)
        .topic('act.deed')
        .toSelf(Mml.compose`You defuse ${Mml.thing(self)}.`)
        .toPeers(Mml.compose`${Mml.actor(actor)} defuses ${Mml.thing(self)}.`)
        .send();
    }

    /**
     * Does the mover step *around* this hazard? True iff they've already
     * discovered it, actively perceive it now, or a ground hazard is
     * cleared by their air/water medium (fly/swim over it).
     */
    private moverAvoids(mover: Stuff, mode: string): boolean {
      const self = this as unknown as Stuff;
      if (PerceptionApi.hasDiscovered(mover, self)) return true;
      // The care↔speed axis (D8): the mode's attention modifier folds into
      // the perceive check — sneaking raises traverse-time perception (avoids
      // a trap a walk would spring), running lowers it (springs one a walk
      // avoids). `walk` and every other mode contribute the passive baseline.
      if (PerceptionApi.perceives(mover, self, PerceptionApi.modeAttention(mode)))
        return true;
      if (this.groundTriggered && this.clearedByMedium(mode)) return true;
      return false;
    }

    /** A ground hazard is cleared when the mode's medium is air or water. */
    private clearedByMedium(mode: string): boolean {
      const medium = LocomotionApi.modeOf(mode)?.getMedium();
      return medium === 'air' || medium === 'water';
    }

    /**
     * Inflict the delivery's wound (armor mitigates free) + inject toxin.
     *
     * ⭐⭐ **The venom rides the WOUND.** The dose is gated on
     * `InflictOutcome.afflicted`, which is true iff the target was a
     * wound-able body and the trauma actually landed — so a covering the
     * channel cannot breach, a body with no resolvable site, and a
     * conferred immunity that refuses the wound each refuse the dose as
     * well. The shipped step-dart's own text already said *"a boot
     * mitigates"*; until 2026-09-30 the toxin landed unconditionally,
     * even when there was no `spec` at all.
     */
    private deliverHarm(mover: Stuff): void {
      const spec = this.delivery.toInflictSpec(mover);
      const outcome = spec ? ConditionApi.inflict(mover, spec) : null;
      if (
        outcome?.afflicted &&
        this.delivery.hasToxin() &&
        MixinApi.isMetabolic(mover)
      ) {
        const toxin = this.delivery.getToxin();
        if (toxin) mover.introduceToxin(toxin.type, toxin.amount);
      }
      this.noteHarmAccountability(mover);
    }

    /**
     * A **player-placed** trap that harms a mover appends one `harm` row to
     * the unified accountability ledger — co-located with the `inflict`
     * chokepoint (the producer that knows the consent: a snare is never
     * consented to). `crime` derives from it iff the victim was a
     * non-consenting sentient. An authored/environmental hazard (`placedBy
     * === ''`) has no culpable placer and appends nothing — an unlucky
     * dungeon pit is not a crime.
     */
    private noteHarmAccountability(mover: Stuff): void {
      const placer = this.placedBy;
      if (!placer) return;
      // The IDENTITY, not the template path — a sandbox vessel has no
      // template row at all, and a trap sprung in a circle must file
      // under the real person (the row carries the circle mark, and
      // `deriveBlame` is what refuses to convict on it).
      const victimId = AccountabilityEvent.partyIdOf(mover);
      if (!victimId) return;
      const self = this as unknown as Stuff;
      let sentient = false;
      try {
        sentient = SpeciesApi.isSentient(mover);
      } catch {
        sentient = false;
      }
      AccountabilityApi.record({
        kind: 'harm',
        sessionId: `trap:${self.stuffId}`,
        initiator: placer,
        opponent: victimId,
        victim: victimId,
        killer: placer,
        // The placer is a durable id string, not a live Stuff — a trap
        // outlives whoever set it, which is the whole point of a trap.
        // So only the victim's party resolves here.
        victimFor: AccountabilityEvent.partyForOf(mover),
        consented: false,
        sentient,
      });
    }

    private applyTraverseConsequence(mover: Stuff): void {
      switch (this.traverseConsequence) {
        case 'pin':
          this.applyPin(mover);
          break;
        case 'trip':
          this.applyTrip(mover);
          break;
        case 'drop':
          this.applyDrop(mover);
          break;
        case 'none':
        default:
          break;
      }
    }

    /**
     * Snare — hold the mover's `body` slot for `hazard.pinSeconds` × `factor`
     * (a river's strainer holds longer than a snare). `onFree` runs when the
     * pin ends on its own.
     */
    protected applyPin(mover: Stuff, factor = 1, onFree?: () => void): void {
      if (!MixinApi.isEngaged(mover)) return;
      const activity = new HazardActivity({
        actor: mover,
        type: HAZARD_PIN_TYPE,
        durationMs: this.pinSeconds() * Math.max(0.1, factor) * 1000,
        slots: ['body'],
        onComplete: (): void => {
          onFree?.();
        },
        onAbort: (_reason: AbortReason): void => {},
      });
      SchedulerApi.start(activity);
    }

    /** Trip — knock the mover prone (the `lie` posture). */
    private applyTrip(mover: Stuff): void {
      if (MixinApi.isPosed(mover)) mover.setPosture(Postures.Lie);
    }

    /**
     * Drop — fall into the authored "below" location, then take the fall
     * blunt on landing. `sprung` is already set (the reentrancy guard), so
     * even were the below-room itself trapped this hazard can't re-fire.
     * A fall is a vertical relocation, not a door-traverse — modeled as a
     * containment move to the authored below-location (no geometry), so it
     * never re-enters `Mobile.traverse` at all.
     */
    private applyDrop(mover: Stuff): void {
      const belowPath = this.dropDestination;
      if (belowPath && MixinApi.isContainable(mover)) {
        const below = StuffApi.findByTemplatePath(belowPath);
        if (below && MixinApi.isContainer(below)) {
          // ⭐ The fall is the CAUSE and words its own move (W9): both rooms
          // see it. The faller reads the harm and the room below, never a
          // line saying they moved.
          const move = new Move({ mover, from: mover.getContainer(), to: below, cause: FALL_WORDS });
          LocomotionApi.announceDeparture(move);
          ContainmentApi.move(mover, below);
          LocomotionApi.announceArrival(move);
        }
      }
      // The impact on landing — a blunt fall, dial-tuned.
      const site = this.delivery.resolveSite(mover);
      const energy = this.dropFallEnergy();
      if (site && energy > 0) {
        ConditionApi.inflict(mover, { mechanism: 'blunt', site, energy });
      }
    }

    private pinSeconds(): number {
      return readDial(AppSettingKeys.hazardPinSeconds, PIN_SECONDS_FALLBACK);
    }

    private dropFallEnergy(): number {
      return readDial(
        AppSettingKeys.hazardDropFallEnergy,
        DROP_FALL_ENERGY_FALLBACK,
      );
    }
  };
}

/** What both rooms read of a body that drops through a trap. */
const FALL_WORDS: MoveWords = { out: '{{ mover }} falls.', in: '{{ mover }} falls in from above.' };

/** Read a numeric AppSettings dial with a seeded-literal fallback. */
function readDial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}
