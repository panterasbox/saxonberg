/**
 * PortrayedMixin — *an individual with a portrait of its own* (images plan,
 * host placement F1; requirements § Who carries it).
 *
 * Composed by `Cast` and `KeptAnimal` — the classes for named individuals:
 * Dave, Pilot, the bartenders. Every other body is a member of its kind and
 * shows its kind's plate (`Creature` answers a role has no portrait); a
 * player's own portrait is char-gen's.
 *
 * It holds the individual's **marks** — the words a portrait of it states
 * beyond its kind: a notched ear, a scar, how it wears its hat. ⚠ Not
 * `marks`: a species composes `Visible` and `FieldMarked`, whose `marks` are
 * what a sense reads of a node of the tree (`FieldMark`), a different shape.
 * The two are a look-alike the recognition slate will fold (plan C4).
 *
 * Its {@link illustrationSubject} answers what the portrait is drawn from:
 * its own description, its marks, and its species as the kind — the plate
 * it is drawn FROM (D11). While it has no proper name it is not yet
 * somebody a picture would be recognized as, and answers as its kind does.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { AnyActRefusal } from '../craft/ActPlan';
import type { IllustrationSubject } from './Illustration';
import { MixinApi } from '../../api/mixin';

export interface Portrayed {
  /** The individual's own marks, as words a portrait states. */
  getIllustrationMarks(): readonly string[];
  setIllustrationMarks(value: readonly string[] | null): void;
}

/** The surface `PortrayedMixin` overrides — `VisibleMixin`'s hook. */
interface PortrayedHost {
  illustrationSubject(): IllustrationSubject | AnyActRefusal;
}

export function PortrayedMixin<TBase extends MixinConstructor<PortrayedHost>>(Base: TBase) {
  return class PortrayedMixin extends Base implements Portrayed {
    static _mixinName = 'PortrayedMixin';

    static fieldMeta: FieldMeta = {
      illustrationMarks: { persistent: true, authorable: true },
    };

    /** @see Portrayed.getIllustrationMarks */
    protected illustrationMarks: readonly string[] = [];

    public getIllustrationMarks(): readonly string[] {
      return this.illustrationMarks;
    }

    /** ⚠ Throws on anything but a list of words (P3: an authored typo is a row error). */
    public setIllustrationMarks(value: readonly string[] | null): void {
      if (value !== null && (!Array.isArray(value) || value.some((m) => typeof m !== 'string' || m.trim() === ''))) {
        throw new Error(`PortrayedMixin.setIllustrationMarks: marks are a list of words, got ${JSON.stringify(value)}`);
      }
      this.illustrationMarks = Object.freeze((value ?? []).map((m) => m.trim()));
    }

    /**
     * @hook ⭐ A named individual is drawn from its own description and
     * marks, its species the kind its portrait is drawn from; without a
     * proper name it answers as any body does.
     */
    public illustrationSubject(): IllustrationSubject | AnyActRefusal {
      const self = this as unknown as Stuff;
      const phrase = self.presentationPhrase();
      if (phrase.register !== 'proper') return super.illustrationSubject();
      const facts: Record<string, string> = {};
      if (MixinApi.isVisible(self)) {
        const description = self.getLongDescription();
        if (description) facts.description = description;
      }
      const place = MixinApi.isContainable(self) ? self.getEnclosingPlace() : null;
      if (place && (place as Stuff) !== self) facts.place = place.getPresentation();
      return {
        ok: true,
        title: phrase.bare(),
        facts,
        marks: this.illustrationMarks,
        kind: MixinApi.isOrganism(self) ? self.getSpeciesPath() : null,
        own: MixinApi.isVisible(self) ? self.getIllustration() : null,
      };
    }
  };
}
