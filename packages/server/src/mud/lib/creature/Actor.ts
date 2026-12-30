/**
 * Actor — **a body that acts**: the rung between the body and the
 * person.
 *
 * Composition: `Dispositioned(Combatant(Perception(Mobile(Engaged(Sensor(Creature))))))`.
 *
 * ⭐⭐ **The Agent branch has TWO lines in it, not one.** The taxonomy
 * read `Creature` (a body) → `Character` (a person), so every mixin
 * true of *anything that moves and fights* had to be composed on
 * `Character` — which is how a pit pony came to carry `CasterMixin`,
 * `EmployedMixin` and `PersonaMixin`. The readers were already asking
 * the narrower question:
 *
 * - `AttackController.ts:57` refuses a target that is not
 *   `Vitals && Engaged` — **not** `Combatant`. What you can attack is a
 *   body that can be engaged.
 * - `Combatant.ts:40` returns silently for a non-`Combatant` host, so
 *   the fighting half is a capability, not a gate.
 * - `PerceptionLogic.ts:437,901,940` require a VIEWER to be
 *   `Sensor && Perception`.
 *
 * None of the three asks *is this a person*.
 *
 * ```
 *   Creature   a body, alive or dead   — a corpse, a head of stock
 *   Actor      a body that ACTS        — a wolf, a horse, and every person
 *   Character  a body that is SOMEBODY — a name, a job, a faculty, a voice
 * ```
 *
 * ⭐ **The name is the codebase's own.** `actor: Stuff` appears in 318
 * signatures, always meaning *the one performing the act* — and this is
 * the class of things that can. It was `Animate` for one build, which
 * had the same defect `Movable` did: every `-able`/`-ate`-shaped name
 * in the kernel is a mixin or an interface, and a class wearing one
 * reads as a category error. The eventual win is that `actor: Stuff`
 * can tighten to `actor: Actor`.
 *
 * ⚠⚠ **`Corpse` is the proof of the line, not an exception to it.** It
 * composes the whole of `Creature` — vitals, respiration, postmortem,
 * because it is a forensic body — and none of these six. A corpse does
 * not move, cannot be engaged, receives no scenes, perceives nothing,
 * does not fight and forms no character. The six mixins this rung adds
 * are exactly the six that are false of a corpse, which is a stronger test of where
 * the line falls than any authoring count could be.
 *
 * ⭐ `Dispositioned` (species F1, D10) — every acting body has a character
 * derived from evidence, resting at its kind's temperament: a wolf reads a
 * trait position as a person does. It moved down from `Character`; it adds
 * no verbs and no fields (the ledger is owner-keyed). Outermost: nothing
 * below reads it.
 *
 * ## ⚠ What this rung must NEVER compose
 *
 * `CommandGiverMixin`. It carries **fifteen** affordance statics — it is
 * the verb surface of *being a thing that types commands* — and every
 * mixin moved down here contributes its `commandContributions` to the
 * `self` bucket only, which is inert on a non-giver. That is the one
 * invariant keeping this move from failing OPEN (conferring verbs on a
 * horse rather than withholding them from a person), and
 * `Actor.test.ts` asserts it.
 *
 * ## Order
 *
 * The canonical mixin order (cms D18): no two of these layers define one
 * member, so where each sits is the order's. `Perception` and `Combatant`
 * read through `Sensor`, and `Perceiver` (which stays on `Character`)
 * requires it in its base, which this rung supplies. `Engaged` inner of
 * `Mobile`, so the body-slot engagement that is the source of truth for
 * `Mobile.getEngagedMode` can be read without a forward reference.
 * `Combatant` sits outside `Mobile` (its generic bound): its flee is the
 * `beforeTraverse` that wins, chaining `Mobile`'s default first.
 * `Combatant`'s `onExchangeResolved` terminal sits above the body, and
 * `Character`'s override still wins by being on the class.
 *
 * **No concrete twin, deliberately.** A bare acting body with no brain
 * is exactly what the `cast:` designation refuses, so nothing should
 * clone one; `ExitableVessel`'s deferral is the precedent. The concrete
 * word is `platform/agent/Beast`, and a class called `Beast` would be
 * the wrong thing for `Character` to extend.
 */

import { Creature } from './Creature';
import { SensorMixin } from '../message/Sensor';
import { EngagedMixin } from '../activity/Engaged';
import { MobileMixin } from '../spatial/Mobile';
import { PerceptionMixin, type SenseAnswer, type VerbSense } from '../perception/Perception';
import type { TouchAcuity } from '../species/Senses';
import { CombatantMixin } from '../combat/Combatant';
import { DispositionedMixin } from '../trait/Dispositioned';
import { LIGHT_BANDS, type LightBand, type VisibilityDetail } from '../perception/Light';
import { MixinApi } from '../../api/mixin';
import { SchedulerApi } from '../../api/scheduler';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from '../spatial/Container';
import type { VisionProfile } from '../perception/Light';
import type { FunctionBand } from '../vitals/BodyCapacity';

/** What a wounded pair of eyes costs the perceived band (D11). */
const EYE_BAND_COST: Partial<Record<FunctionBand, number>> = { impaired: 1, failing: 2 };

/** The reason row a body whose kind lacks a sense is refused by (species D8). */
const NO_SENSE_REASON: Record<VerbSense, Extract<SenseAnswer, { ok: false }>['reason']> = {
  hearing: 'no-hearing',
  smell: 'no-smell',
  touch: 'no-touch',
  taste: 'no-taste',
};

const ActorBase = SensorMixin(
  PerceptionMixin(
    CombatantMixin(
      MobileMixin(
        EngagedMixin(
          DispositionedMixin(Creature),
        ),
      ),
    ),
  ),
);

export abstract class Actor extends ActorBase {
  /** ⭐ An act that needed the body as it was (a meal, sitting) ends with it. */
  protected override endWhatNeededThePosture(): void {
    if (!this.getEngagements().some((e) => e.interruptibleBy.has('posture-changed'))) return;
    SchedulerApi.cancelByPredicate(this, (e) => e.interruptibleBy.has('posture-changed'), 'posture-changed');
  }

  /**
   * ⭐ Lye in the eyes (cleanliness D23) — the perception seam's first
   * implementer: a caustic still working on the HEAD drops what this body
   * can make out by two rungs, and it cannot read detail at all, until it
   * is rinsed (`rinse` clears the agent; the burn then mends like any
   * other). No eye part, no vision capacity — the head site is the eyes'.
   */
  public override perceivedBandModifier(raw: LightBand, loc: Stuff & Container): LightBand {
    const band = super.perceivedBandModifier(raw, loc);
    // ⭐ A wound costs the sense (organism-biology D11): the eyes' capacity,
    // as the body stands — impaired one band, failing two.
    const eyes = EYE_BAND_COST[this.capacityAsStands('vision')] ?? 0;
    const cost = eyes + (this.hasCausticAtHead() ? 2 : 0);
    if (cost === 0) return band;
    const at = LIGHT_BANDS.indexOf(band);
    return LIGHT_BANDS[Math.max(0, at - cost)] ?? band;
  }

  /**
   * ⭐⭐ The species' vision reaches perception (organism-biology D11): the
   * light range and band shift its row declares (retinal chemistry is
   * declared, not derived). No species, no profile — the human default.
   */
  public override getVisionProfile(): VisionProfile | null {
    const species = this.getSpecies();
    return MixinApi.hasSenses(species) ? species.senseProfile('vision') : null;
  }

  /**
   * ⭐ The quietest arrival this body hears — its kind's hearing profile
   * (species D8): an elf hears what a human cannot. No species, or a kind
   * that states no threshold, hears as a human does.
   */
  public override hearingThresholdDb(): number {
    const species = this.getSpecies();
    const own = MixinApi.hasSenses(species) ? species.senseProfile('hearing')?.thresholdDb : undefined;
    return own ?? super.hearingThresholdDb();
  }

  /** How fine this body's hand resolves — its kind's touch profile (species D8). */
  public override touchAcuity(): TouchAcuity {
    const species = this.getSpecies();
    const own = MixinApi.hasSenses(species) ? species.senseProfile('touch')?.acuity : undefined;
    return own ?? super.touchAcuity();
  }

  /**
   * ⭐ A body whose KIND lacks a channel is refused that sense (species D8):
   * a construct has no sense of taste. No species, or one with no `Senses`
   * capability, perceives as a human does — every channel.
   */
  public override senseAnswer(sense: VerbSense): SenseAnswer {
    const species = this.getSpecies();
    if (!MixinApi.hasSenses(species) || species.hasSense(sense)) return { ok: true };
    return { ok: false, reason: NO_SENSE_REASON[sense], facts: {} };
  }

  public override canSeeOverride(
    target: Stuff,
    detail: VisibilityDetail,
    raw: boolean,
  ): boolean {
    const base = super.canSeeOverride(target, detail, raw);
    // ⭐ Eyes lost: blind (D11).
    if (base && this.capacityAsStands('vision') === 'lost') return false;
    if (base && (detail === 'detail' || detail === 'fine') && this.hasCausticAtHead()) return false;
    return base;
  }

  /** Is a caustic still working on the head — the eyes? */
  public hasCausticAtHead(): boolean {
    // ⭐ The conditions AS THEY STAND (crowded-rooms D14): `agentActive`
    // flips only at the splash and the rinse, never with time, so the stored
    // collection gives the same answer without integrating the VIEWER's body
    // under every sight gate — every `describeFor` of every Scene frame.
    return this.conditions.some(
      (c) =>
        c.kind === 'trauma' &&
        c.type === 'caustic' &&
        c.agentActive === true &&
        typeof c.site === 'string' &&
        (c.site === 'head' || c.site.startsWith('body.head')),
    );
  }
}

export default Actor;
