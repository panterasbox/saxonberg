/**
 * NaturalWeaponsMixin — *it fights with its body* (species build, plan N2).
 *
 * The kind's natural attacks (bite, claw, the mass-scaled fist) and the
 * gambits its body affords without a weapon. Composed by `Fauna`. A consumer
 * narrows with `MixinApi.hasNaturalWeapons(species)`; a species without it
 * fights as the engine's legacy single attack, which is what an empty list
 * read.
 *
 * ⭐ **The combat profile is level 1** — collapsed, not forbidden: what it
 * *hits you with* is learned by meeting it (`spoilerName: 0` — that a
 * species HAS natural attacks is not the secret).
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type Species from './Species';
import type { NaturalAttackSpec } from '../combat/NaturalAttack';
import { NaturalAttack } from '../combat/NaturalAttack';


export interface NaturalWeapons {
  getNaturalAttacks(): readonly NaturalAttackSpec[];
  setNaturalAttacks(value: NaturalAttackSpec[]): void;
  getAffordedGambits(): readonly string[];
  setAffordedGambits(value: string[]): void;
}

export function NaturalWeaponsMixin<TBase extends NestingConstructor<Species>>(Base: TBase) {
  return class NaturalWeaponsMixin extends Base implements NaturalWeapons {
    static _mixinName = 'NaturalWeaponsMixin';

    static fieldMeta: FieldMeta = {
      naturalAttacks: { persistent: true, authorable: true, spoiler: 1, spoilerName: 0 },
      affordedGambits: { persistent: true, authorable: true, spoiler: 1, spoilerName: 0 },
    };

    /**
     * The species' **natural attacks** — its innate combat vocabulary
     * (bite / claw / tail…), each a `NaturalAttackSpec`
     * `{key, channel, reach?, massKg?, lengthM?}`. Multiple attacks rotate
     * deterministically by session beat in the combat engine; optional
     * hints ride the weapon-profile curves, hint-less attacks derive their
     * strike profile from `BodyPlan.baseMass` (neutral below
     * `combat.natural.largeBodyMassKg`, ogre-reach at/above — see
     * {@link NaturalAttack.deriveProfile}). Empty = the engine falls back
     * to the legacy single-attack `CombatantMixin.naturalAttackChannel`.
     * See docs/subsystems/combat-hooks.md § the species vocabulary and
     * docs/subsystems/race.md.
     */
    protected naturalAttacks: NaturalAttackSpec[] = [];

    /**
     * Gambit keys this species affords **bodily** (existing gambit kinds
     * only — a tailed species affords `sweep` without a hafted weapon).
     * Read by combat's eligibility gate, where a listed key short-circuits
     * only the two *equipment* gates (`affordedByForm` /
     * `affordedByShield`); the instrument gate still stands (satisfied by
     * a natural attack), and unknown keys are inert. See
     * docs/subsystems/combat-hooks.md § the species vocabulary.
     */
    protected affordedGambits: string[] = [];

    public getNaturalAttacks(): readonly NaturalAttackSpec[] {
      return this.naturalAttacks;
    }
    public setNaturalAttacks(value: NaturalAttackSpec[]): void {
      // Per-field invariant: NaturalAttack.validateSpecs throws on a
      // malformed list (the Faculty.validateProfile precedent).
      this.naturalAttacks = NaturalAttack.validateSpecs(value);
    }

    public getAffordedGambits(): readonly string[] {
      return this.affordedGambits;
    }
    public setAffordedGambits(value: string[]): void {
      if (!Array.isArray(value)) {
        throw new TypeError('Species.setAffordedGambits: must be a string array');
      }
      // Per-field invariant: dedup + drop empties (unknown keys are inert
      // by design — no gambit-roster coupling here).
      const cleaned = value
        .map((s) => (typeof s === 'string' ? s.trim() : ''))
        .filter((s) => s.length > 0);
      this.affordedGambits = [...new Set(cleaned)];
    }
  };
}
