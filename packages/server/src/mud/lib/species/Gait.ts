/**
 * GaitMixin — *it moves in its own way* (species build, plan N2, D20).
 *
 * The kind's own word for a locomotion mode, read by a bystander
 * (alpha-places W9): `{ walk: slithers }` — *the adder slithers north.* A
 * mode the species does not name reads the mode's own verb (*walks*).
 * Composed by `Fauna` and `ConstructedPerson`; a spirit, a plant and a
 * fungus do not. A consumer narrows with `MixinApi.hasGait(species)`; a
 * species without it names no verb of its own, which is exactly what an
 * empty map read.
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type Species from './Species';

export interface Gait {
  movementVerbFor(mode: string): string | null;
  setMovementVerbs(value: Record<string, string> | null): void;
}

export function GaitMixin<TBase extends NestingConstructor<Species>>(Base: TBase) {
  return class GaitMixin extends Base implements Gait {
    static _mixinName = 'GaitMixin';

    static fieldMeta: FieldMeta = {
      movementVerbs: { persistent: true, authorable: true },
    };

    /** Mode short name → this kind's verb for it (*slithers*). */
    protected movementVerbs: Record<string, string> = {};

    /** This kind's own verb for `mode` (a short name), or `null` when it names none. */
    public movementVerbFor(mode: string): string | null {
      const verb = this.movementVerbs[mode];
      return typeof verb === 'string' && verb.trim() !== '' ? verb.trim() : null;
    }
    public setMovementVerbs(value: Record<string, string> | null): void {
      if (value === null || value === undefined) {
        this.movementVerbs = {};
        return;
      }
      if (typeof value !== 'object' || Array.isArray(value)) {
        throw new TypeError(`Species.setMovementVerbs: must be a map of mode → verb, got ${JSON.stringify(value)}`);
      }
      for (const [mode, verb] of Object.entries(value)) {
        if (typeof verb !== 'string' || verb.trim() === '') {
          throw new TypeError(`Species.setMovementVerbs: '${mode}' must name a verb, got ${JSON.stringify(verb)}`);
        }
      }
      this.movementVerbs = { ...value };
    }
  };
}
