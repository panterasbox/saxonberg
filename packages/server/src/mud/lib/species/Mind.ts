/**
 * MindMixin — *the kind has a mind* (species build, plan N2; mind D2).
 *
 * ⭐ Composing it IS "it has a mind": the `mind: none` sentinel and the
 * `null` test are retired. With it, what feeds the mind — the body states
 * that slow its equanimity's recovery (`MIND_FEEDS`). Read by
 * `EquanimityMixin`; the person half (the felt word, the break) is gated
 * separately on Personhood (`isPersonMind`, plan D9). Composed by `Animal`,
 * `ConstructedPerson` and `Spirit`; a plant, a fungus and an insect have
 * none. A consumer narrows with `MixinApi.hasMind(species)`.
 *
 * ⭐ The default is `[]` — a mind with no body to feed it (a construct, a
 * shade); the `Animal` class states the six every animal's mind is fed by,
 * and a people's kind row adds filth.
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type Species from './Species';
import { MIND_FEEDS, type MindFeed } from '../mind/MindFeed';


export interface Mind {
  getMindFeeds(): readonly MindFeed[];
  setMind(value: readonly string[]): void;
}

export function MindMixin<TBase extends NestingConstructor<Species>>(Base: TBase) {
  return class MindMixin extends Base implements Mind {
    static _mixinName = 'MindMixin';

    static fieldMeta: FieldMeta = {
      mind: { persistent: true, authorable: true },
    };

    /**
     * ⭐ **What feeds this kind's mind** (mind D2) — the body states that
     * slow its equanimity's recovery while they last (`MIND_FEEDS`). `[]`
     * is a mind with no body to feed it.
     */
    protected mind: readonly MindFeed[] = [];

    /** @see mind — the body states that feed it. */
    public getMindFeeds(): readonly MindFeed[] { return this.mind; }
    /**
     * @see mind — a list of feed words, or `[]`. Throws on an unknown word
     * (P3: a typo is a row error, never a silently unfed mind).
     */
    public setMind(value: readonly string[]): void {
      if (!Array.isArray(value)) {
        throw new Error(`Species.setMind: expected a list of feeds or [], got ${JSON.stringify(value)}`);
      }
      for (const w of value) {
        if (!(MIND_FEEDS as readonly string[]).includes(w)) {
          throw new Error(`Species.setMind: unknown feed '${String(w)}' (one of ${MIND_FEEDS.join(', ')})`);
        }
      }
      this.mind = Object.freeze([...value]) as readonly MindFeed[];
    }
  };
}
