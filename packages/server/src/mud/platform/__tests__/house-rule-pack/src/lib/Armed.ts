/**
 * ArmedMixin — a stand-in capability pack's mixin (`LawCatalogue.subjects`):
 * it judges what a body carries at a door, so it declares the house-rule
 * subject that speaks of it. ⚠ Nothing may import it statically: the suite
 * proves a law finds a subject whose module nobody has loaded.
 */
import type { MixinConstructor } from '../../../../../lib/mixin';
import { NormSubject } from '../../../../../lib/governance/NormSubject';

export interface WeaponsRule {
  /** Must they be left at the door? */
  readonly checked: boolean;
  readonly longestM: number;
}

/** What a house rule says of weapons: `checked`, or the longest a guest may keep, in meters. */
export const WEAPONS = new NormSubject<WeaponsRule>('weapons', {
  unstated: { checked: false, longestM: Infinity },
  legal: "is 'checked' or a length in meters",
  read: async (stated) => {
    if (stated === 'checked') return { checked: true, longestM: 0 };
    return typeof stated === 'number' && stated >= 0 ? { checked: false, longestM: stated } : undefined;
  },
});

export function ArmedMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class ArmedMixin extends Base {
    static _mixinName = 'TestArmedMixin';

    /** May this blade come in under the rule? */
    public mayBring(lengthM: number, rule: WeaponsRule): boolean {
      return lengthM <= rule.longestM;
    }
  };
}
