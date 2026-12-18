/**
 * SentienceMixin — *one of these can suffer* (species build, plan N2, D4).
 *
 * ⭐ A MARKER: composing it is the fact, and it has no field (`Edibility`'s
 * precedent — composing that is "edible"). Every reader of the retired
 * `sentient` flag meant PERSONHOOD (`PersonhoodMixin`), not this; what reads
 * Sentience this build is the species page (*can suffer*). What a
 * constructed person suffers is undesigned (species-slate § *A constructed
 * person suffers*) and attaches here as fields when it is.
 *
 * Composed by `Animal`, `ConstructedPerson` and `Spirit`; an insect, a plant
 * and a fungus do not. A consumer narrows with
 * `MixinApi.hasSentience(species)`.
 */

import type { NestingConstructor } from '../mixin';
import type Species from './Species';

/** The capability's surface: none — composing it is the fact. */
export type Sentience = object;

export function SentienceMixin<TBase extends NestingConstructor<Species>>(Base: TBase) {
  return class SentienceMixin extends Base {
    static _mixinName = 'SentienceMixin';
  };
}
