/**
 * WasteMixin — *the kind's bodies produce waste* (sanitation N2, D4).
 *
 * ⭐ A MARKER, as `Sentience` is: composing it is the fact. A species with it
 * fills a bladder and a bowel from what it takes in, feels it in words, and
 * relieves itself into whatever sink is in reach; a species without it — a
 * constructed person, a shade, a plant, an insect — never does, and
 * `relieve` says so. How much a body holds is its mass's, not its kind's
 * (D1), so the capability carries no field; a kind whose habit differs
 * attaches fields here when it is designed.
 *
 * Composed by `Animal` (so every `Person`, `Domesticate` and
 * `AquaticAnimal`), not `Fauna`: an insect does not. A consumer narrows with
 * `MixinApi.hasWaste(species)`; the body asks
 * `Elimination.producesWaste()`.
 */

import type { NestingConstructor } from '../mixin';
import type Species from './Species';

/** The capability's surface: none — composing it is the fact. */
export type Waste = object;

export function WasteMixin<TBase extends NestingConstructor<Species>>(Base: TBase) {
  return class WasteMixin extends Base {
    static _mixinName = 'WasteMixin';
  };
}
