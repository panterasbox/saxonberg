/**
 * PostmortemMixin — what a body does after it stops.
 *
 * Death is **living-stop plus postmortem-start**: the living processes end
 * (metabolism, respiration and thermoregulation all gate on
 * `isLivingBody()`), and a different clock begins. This mixin is that
 * second clock — the one a corpse runs on whether or not anybody is
 * watching, and whether or not the person who used to live in it ever
 * comes back.
 *
 * That independence is the point. Forensics only works as a discipline if
 * a body can be studied on its own schedule: the cause stamp is ground
 * truth, the readable signs rot, and the gap between them is where an
 * examiner can be wrong. A corpse that vanished when its owner re-embodied
 * would make all of that unplayable.
 *
 * **Composed on `Creature`**, the tier that already exists for this — its
 * own doc names "a corpse" as a valid bare Creature, and it already brings
 * `Container` (the loadout), `Vitals` + `BodyPlanSlots` (the wound map)
 * and `Thermal` (algor mortis, for free, as a passive drift toward
 * ambient). So this mixin adds a clock and an eviction opinion, nothing
 * else.
 *
 * Inert on a living body: every read returns the fresh/first values and
 * `canEvict` defers to `super`.
 */

import { MaterialApi } from '../../api/material';
import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Organism } from '../species/Organism';
import type { EvictionContext } from '../stuff/Stuff';
import type { VetoResult } from '../errors';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { ContainmentApi } from '../../api/containment';
import type { Container } from '../spatial/Container';
import { WorldClockApi } from '../../api/worldclock';
import { TemplatePaths } from '../paths';
import {
  DECAY_SMELLS,
  DECAY_STAGES,
  MORTALITY_DEFAULTS,
  type DecayStage,
} from './MortalArc';

export interface Postmortem {
  /** Game-time seconds the body died, or 0 while it lives. */
  diedAtGameSec: number;
  /** Stamp the moment of death. Set once, by the death transition. */
  markDeceasedAt(gameSec: number): void;
  /** How far decomposition has gone. `'fresh'` while alive. */
  getDecayStage(): DecayStage;
  /** What its decay gives a nose, per kilogram; `null` while it is fresh. */
  decayNote(): { aroma: string; ou: number } | null;
  /**
   * ⭐ Does this body float now (river D27)? A drowned body sinks — fresh
   * flesh is denser than water — and comes up when decomposition has filled
   * it with gas, and goes down again when that is spent.
   */
  buoyantNow(): boolean;
  /** How readable the forensic record still is, 1 → 0. */
  getForensicReadability(): number;
  /**
   * Elapsed game-seconds since death, or `null` while this body lives.
   *
   * ⭐ **Public because a knife must not reset a clock that has been
   * running since the animal died.** Butchering derives the cuts' initial
   * microbial state from this: a carcass left in the sun is meat that was
   * never worth cutting, and one dragged into the cellar within the hour
   * is prime. *Field dressing is time-critical* is the first thing any
   * hunter learns.
   *
   * ⚠ The two clocks stay SEPARATE. This one is forensic — it bands
   * decomposition for an examiner on its own cadence — and the spoilage
   * gauge reads it as an input. Nothing fuses them, and `Creature`
   * composes no `FreshnessMixin`.
   */
  sinceDeath(): number | null;
  /**
   * ⭐ The microbial load this body's FLESH has reached since death, on
   * the shipped spoilage law (fishing D9) — `0` while it lives. Exactly
   * the arithmetic butchering runs on a cut (`MaterialApi.advanceSpoilage` from
   * the inoculum over `sinceDeath()` at the body's temperature), now
   * answered by the carcass itself, so a shelf refusing a turned body
   * and a `look` that says it has turned read one number. Reads; never
   * writes — a corpse composes no `FreshnessMixin`, and the two clocks
   * stay separate (the forensic stage bands on its own cadence).
   */
  freshnessLoad(): number;
  /**
   * ⭐⭐ **Lay this body to rest in `grave`.** Moves it in, records a
   * chronicle deed on the deceased's identity, and stops the corpse
   * vetoing its own eviction — the grave keeps it from here.
   *
   * ⚠ It is on the BODY rather than on the grave, and rather than in a
   * funerary Api, because being interred is something that happens to a
   * corpse: it already owns the postmortem clock and the eviction
   * opinion, and burial is the act that ends both. Composed on
   * `Creature`, so "every creature can be buried" — which is honest,
   * including for a hanging carcass.
   */
  interIn(grave: Stuff & Container): boolean;
}

// mixin-order: outside ContainableMixin, ContainerMixin -- canEvict: this layer wraps the inner one's
// mixin-order: outside VitalsMixin -- getPostmortemProgressions: this layer's answer stands over the inner one's
export function PostmortemMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  class PostmortemMixin extends Base implements Postmortem {
    static _mixinName = 'PostmortemMixin';

    static fieldMeta: FieldMeta = {
      diedAtGameSec: { persistent: true, runtimeState: true },
      interred: { persistent: true, runtimeState: true },
    };

    /** Whether this body has been laid to rest (see {@link interIn}). */
    public interred: boolean = false;

    public diedAtGameSec = 0;

    public markDeceasedAt(gameSec: number): void {
      if (this.diedAtGameSec === 0) this.diedAtGameSec = gameSec;
    }

    /**
     * Elapsed game-seconds since death, or `null` when this body has not
     * died or no world clock is running.
     *
     * **Deliberately unguarded**, unlike every living-body clock in the
     * engine. Those freeze while a player is linkdead and drop far-past
     * gaps, because absence should never cost a living player anything. A
     * corpse has no player to protect: it is not linkdead, it is dead, and
     * a body left for a week SHOULD be a week gone when someone finds it.
     * The same reasoning as the dying clock, one step further on.
     */
    public sinceDeath(): number | null {
      if (this.diedAtGameSec === 0) return null;
      if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
        return null;
      }
      const now = WorldClockApi.getNow().rawValue();
      return Math.max(0, now - this.diedAtGameSec);
    }

    public freshnessLoad(): number {
      const self = this as unknown as Stuff;
      const elapsed = this.sinceDeath();
      if (elapsed === null) return 0;
      const material = MixinApi.isTangible(self) ? self.getMaterial() : null;
      return MaterialApi.advanceSpoilage(
        MaterialApi.spoilageInoculum(),
        elapsed,
        material,
        MaterialApi.hostTemperatureK(self),
      );
    }

    public getDecayStage(): DecayStage {
      const elapsed = this.sinceDeath();
      if (elapsed === null) return 'fresh';
      const index = Math.min(
        DECAY_STAGES.length - 1,
        Math.floor(elapsed / MORTALITY_DEFAULTS.DECAY_STAGE_SEC),
      );
      return DECAY_STAGES[index]!;
    }

    public decayNote(): { aroma: string; ou: number } | null {
      return DECAY_SMELLS[this.getDecayStage()];
    }

    public buoyantNow(): boolean {
      if (this.diedAtGameSec === 0) return false;
      return this.getDecayStage() === 'decomposed';
    }

    public getForensicReadability(): number {
      return MORTALITY_DEFAULTS.FORENSIC_READABILITY[this.getDecayStage()];
    }

    /**
     * The postmortem-progression seam `vitals.md` reserved, now filled:
     * the stages this body has actually reached.
     */
    public getPostmortemProgressions(): readonly string[] {
      if (this.diedAtGameSec === 0) return [];
      const reached = DECAY_STAGES.indexOf(this.getDecayStage());
      return DECAY_STAGES.slice(0, reached + 1);
    }

    /**
     * A body still lies here — don't collect it yet.
     *
     * The decay terminus is expressed as *withdrawing an objection*, not as
     * a destruct: at `'spent'` the corpse simply stops vetoing and the
     * ordinary residency sweep may reclaim it. No new lifecycle, no special
     * cleanup path, and the goods on it evacuate through the shipped
     * container behaviour rather than being destroyed with it.
     */
    public canEvict(context: EvictionContext): VetoResult {
      const self = this as unknown as Stuff;
      const dead =
        MixinApi.isOrganism(self) && (self as unknown as Organism).isDead();
      // ⭐ An interred body stops objecting: the grave keeps it, so the
      // ordinary sweep may reclaim it whenever it likes.
      if (dead && !this.interred && this.getDecayStage() !== 'spent') {
        return { ok: false, reason: 'a body still lies here' };
      }
      return super.canEvict(context);
    }

    /**
     * ⭐⭐ See {@link Postmortem.interIn} — laid to rest.
     *
     * Three things, and each is the end of something: the body goes into
     * the grave, a deed goes on the **deceased's own** chronicle (not the
     * undertaker's — being buried is a fact about you), and the corpse
     * withdraws its objection to eviction, because a grave is exactly the
     * place a body is supposed to stop being the world's problem.
     */
    public interIn(grave: Stuff & Container): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isContainable(self)) return false;
      if (!MixinApi.isOrganism(self)) return false;
      if (!(self as unknown as Organism).isDead()) return false;
      try {
        ContainmentApi.move(self as never, grave as never);
      } catch {
        return false;
      }
      this.interred = true;
      if (MixinApi.isPersona(self)) {
        void self
          .recordDeed({
            text: `Laid to rest in ${grave.getPresentation()}.`,
            tags: ['mortality', 'burial'],
          })
          .catch(() => {});
      }
      return true;
    }

    // NO `mergeSlice_` of any kind lives here. See MATERIAL_FORK_SLICES in
    // lib/vitals/Vitals.ts — the absence is the guarantee.
  }
  return PostmortemMixin;
}
