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
 *
 * ⭐ And the kind's **temperament** (species D10): the leanings its members
 * start or rest at, in the shipped claim-seed shape (an axis and a signed
 * valence — the sign is the pole, the size the weight). What it MEANS is
 * decided by the other capability, never a flag: a kind without
 * `Personhood` RESTS there (each body's trait position decays back to it),
 * a people's is a light SEED written once into a new person's ledger and
 * fading like any evidence (`DispositionedMixin`). `[]` — no leaning.
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type Species from './Species';
import { MIND_FEEDS, type MindFeed } from '../mind/MindFeed';
import { Disposition } from '../trait/Disposition';
import type { ClaimSeed } from '../trait/Dispositioned';


export interface Mind {
  getMindFeeds(): readonly MindFeed[];
  setMind(value: readonly string[]): void;
  /** The kind's leanings — where its members rest, or a people's seed (D10). */
  getTemperament(): readonly ClaimSeed[];
  setTemperament(value: readonly ClaimSeed[]): void;
}

export function MindMixin<TBase extends NestingConstructor<Species>>(Base: TBase) {
  return class MindMixin extends Base implements Mind {
    static _mixinName = 'MindMixin';

    static fieldMeta: FieldMeta = {
      mind: { persistent: true, authorable: true },
      temperament: { persistent: true, authorable: true },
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

    /**
     * ⭐ **The kind's temperament** (species D10) — one leaning per axis, a
     * signed valence toward the axis's positive pole. `[]` is no leaning.
     */
    protected temperament: readonly ClaimSeed[] = [];

    /** @see temperament */
    public getTemperament(): readonly ClaimSeed[] { return this.temperament; }
    /**
     * @see temperament — a list of `{ disposition, valence }`. Throws on an
     * unknown axis, a valence that is not a nonzero number within ±100, an
     * axis stated twice, or any other key (P3: a typo is a row error, never
     * a kind that silently leans nowhere).
     */
    public setTemperament(value: readonly ClaimSeed[]): void {
      if (!Array.isArray(value)) {
        throw new Error(`Species.setTemperament: expected a list of { disposition, valence }, got ${JSON.stringify(value)}`);
      }
      const seen = new Set<string>();
      const out: ClaimSeed[] = [];
      for (const raw of value as readonly unknown[]) {
        const entry = (raw ?? {}) as Record<string, unknown>;
        const extra = Object.keys(entry).filter((k) => k !== 'disposition' && k !== 'valence');
        if (typeof raw !== 'object' || raw === null || extra.length) {
          throw new Error(`Species.setTemperament: a leaning is { disposition, valence }, got ${JSON.stringify(raw)}`);
        }
        const axis = entry.disposition;
        if (!Disposition.isAxis(axis)) {
          throw new Error(`Species.setTemperament: unknown axis '${String(axis)}' (one of ${Disposition.all().map((a) => a.key).join(', ')})`);
        }
        const valence = entry.valence;
        if (typeof valence !== 'number' || !Number.isFinite(valence) || valence === 0 || Math.abs(valence) > 100) {
          throw new Error(`Species.setTemperament: '${axis}' needs a signed nonzero valence within ±100, got ${JSON.stringify(valence)}`);
        }
        if (seen.has(axis)) throw new Error(`Species.setTemperament: '${axis}' is stated twice`);
        seen.add(axis);
        out.push({ disposition: axis, valence });
      }
      this.temperament = Object.freeze(out);
    }
  };
}
