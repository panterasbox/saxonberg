/**
 * MouthfeelMixin — *it is FELT in the mouth*, apart from what it tastes of: a
 * soda's fizz, a red wine's tannin, mint's cool, a chili's heat.
 *
 * A capability of a material (material-decomposition D1), and not a field on
 * `EdibilityMixin`: hardly any food has one, and a list left empty on every
 * loaf and root would be a gap on each of them. A class that composes it
 * (`BracingDrink`, `PungentHerb`) is a thing that does this to a mouth.
 *
 * ⭐ Two are never authored here. Alcohol's burn and fat's richness are worked
 * out from the dose and the nutrients the row already states
 * (`BlendLabel.notes`).
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import type { SensationTag } from '../perception/Sensation';
import { PerceptionApi } from '../../api/perception';

export interface Mouthfeel {
  /** What it does to a mouth, g/kg of each. */
  getSensations(): readonly SensationTag[];
  setSensations(value: readonly SensationTag[]): Promise<void>;
}

export function MouthfeelMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class MouthfeelMixin extends Base implements Mouthfeel {
    static _mixinName = 'MouthfeelMixin';

    static fieldMeta: FieldMeta = {
      sensations: { persistent: true, authorable: true, spoiler: 1, spoilerName: 0 },
    };

    public sensations: SensationTag[] = [];

    public getSensations(): readonly SensationTag[] {
      return this.sensations;
    }

    /** ⛔ One with no document fails here, which is also what loads it. */
    public async setSensations(value: readonly SensationTag[]): Promise<void> {
      this.sensations = await PerceptionApi.sensations().resolveTags(value, 'Material.sensations');
    }
  };
}
