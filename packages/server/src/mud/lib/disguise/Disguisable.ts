/**
 * DisguisableMixin — the wearer-side resolver: a Creature whose
 * presented identity can be masked by a covering.
 *
 * `getDisguise()` is a **viewer-blind** resolver over two sources:
 *   (a) worn `DisguiseBearing` garments (scanned live from the slot
 *       substrate — no stored copy, so removing the hood un-masks for
 *       free on the next render), and
 *   (b) one transient *imposed* disguise (`setDisguise`/`clearDisguise`)
 *       for non-worn effects (a spell, a polymorph) — active-effect
 *       state, deliberately NOT persisted.
 *
 * The merged result feeds two consumers:
 *   - `Stuff.getPresentation()` defers to it, so the masked `appearsAs`
 *     ("a hooded figure") becomes the identity base at the viewer-blind
 *     layer — masking is one place, not a shadow on every synthesizer.
 *   - `RecognitionApi.describe` reads `masksIdentity` to withhold a
 *     *known* name from viewers who would otherwise recognize the
 *     wearer. That viewer-relativity stays in `describe`; this resolver
 *     is objective.
 *
 * Composed on `Creature` (a body concern). NOT on items — item-identity
 * illusion is the type axis (identification), not creature disguise.
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import { MixinApi } from '../../api/mixin';
import { EventApi } from '../../api/event';
import { ShadowChangedEvent } from '../events/ShadowChangedEvent';
import type { Disguise } from './DisguiseBearing';

/** Wearer-side surface. */
export interface Disguisable {
  /** Effective merged disguise (worn + imposed), or `null` if unmasked. */
  getDisguise(): Disguise | null;
  /** Impose a transient disguise (active-effect; not persisted). */
  setDisguise(disguise: Disguise | null): void;
  /** Drop the imposed disguise. Worn coverings are unaffected. */
  clearDisguise(): void;
  /**
   * ⭐ This body stood on somebody's list under its disguise (`who`, the
   * roster): kept for its life, because such a row is keyed to nobody and only a
   * list sent afresh can take it off again (sweep-2 D211).
   */
  noteListedVeiled(): void;
  /** Is this body, or was it once listed as, somebody a disguise hides? */
  wasEverVeiled(): boolean;
}

export function DisguisableMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class DisguisableMixin extends Base implements Disguisable {
    static _mixinName = 'DisguisableMixin';

    // Transient imposed disguise — active-effect state, NOT a
    // persistentField (a worn hood persists as the garment; an imposed
    // spell-disguise is re-applied by its effect on reload).
    private _imposedDisguise: Disguise | null = null;

    getDisguise(): Disguise | null {
      const sources: Disguise[] = [];
      if (this._imposedDisguise) sources.push(this._imposedDisguise);
      // Live worn-scan: any DisguiseBearing garment occupying a slot.
      const self = this as unknown as Stuff;
      if (MixinApi.isSlotted(self)) {
        for (const occupants of self.getAllOccupants().values()) {
          for (const occupant of occupants) {
            if (MixinApi.isDisguiseBearing(occupant)) {
              const d = occupant.getDisguise();
              if (d) sources.push(d);
            }
          }
        }
      }
      return mergeDisguises(sources);
    }

    /**
     * ⭐ A change of the imposed disguise is announced, keyed to this body
     * (`ShadowChangedEvent`, cause `mutate`): whoever is watching it — a
     * card, a live description — re-reads who it appears to be. A held
     * veil re-imposes the same disguise at every reconcile, and that says
     * nothing.
     */
    setDisguise(disguise: Disguise | null): void {
      if (sameDisguise(this._imposedDisguise, disguise)) return;
      this._imposedDisguise = disguise;
      EventApi.fire(
        new ShadowChangedEvent({
          target: (this as unknown as Stuff).stuffId,
          shadow: 'disguise',
          cause: 'mutate',
        }),
      );
    }

    clearDisguise(): void {
      this.setDisguise(null);
    }

    /** Transient, as every list it answers for is. */
    private _listedVeiled = false;

    noteListedVeiled(): void {
      this._listedVeiled = true;
    }

    wasEverVeiled(): boolean {
      return this._listedVeiled || this.getDisguise()?.masksIdentity === true;
    }
  };
}

/** Do two imposed disguises present the same? (Module-private — `setDisguise` asks.) */
function sameDisguise(a: Disguise | null, b: Disguise | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.appearsAs === b.appearsAs &&
    a.masksIdentity === b.masksIdentity &&
    a.covers.length === b.covers.length &&
    a.covers.every((c, i) => b.covers[i] === c)
  );
}

/**
 * Merge several disguises into one effective covering: union the
 * `covers`, take `appearsAs` from the broadest (most-covering) source,
 * mask identity if any source does. v1 ships one hood, so this is
 * usually the identity; the merge exists so layered coverings (mask +
 * cloak) compose without rework. Module-private — the resolver above is
 * its only caller.
 */
function mergeDisguises(disguises: readonly Disguise[]): Disguise | null {
  if (disguises.length === 0) return null;
  let broadest = disguises[0]!;
  const covers = new Set<string>();
  let masksIdentity = false;
  for (const d of disguises) {
    for (const c of d.covers) covers.add(c);
    if (d.masksIdentity) masksIdentity = true;
    if (d.covers.length > broadest.covers.length) broadest = d;
  }
  return { appearsAs: broadest.appearsAs, covers: [...covers], masksIdentity };
}
