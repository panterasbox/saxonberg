/**
 * Brushable — ⭐ **a thing you take a brush to** (decomposition W4, D9;
 * controller-liquidity D13 rung 1): the protocol behind `brush`.
 *
 * `brush` reached two records on two host sets — a thing's loose DIRT
 * (`SoilableMixin`: a coat, a cushion, a rug) and its DECAY (`DurableMixin`:
 * rust on a bar, mold on a haft — and a tool or a weapon is not Soilable).
 * They are one act: a brush goes over the thing, and whatever a brush of
 * that kind takes off comes off — the dust, the mold, and under a wire
 * brush the scale. So the act is the thing's, and the controller asks ONE
 * protocol rather than choosing between primitives by the target's kind
 * (`lint:multi-act`).
 *
 * **Implementers:** `SoilableMixin` and `DurableMixin` both compose it, and
 * neither overrides: the one default below asks the facets the thing HAS.
 * A thing that is both (a chair, a lamp, a garment) composes it twice and
 * answers the same either way.
 *
 * IS: the brushing of a thing, dirt and decay together, by what the brush
 * offers (`BrushOffer`). IS NOT: a floor (swept, not brushed — `sweep`),
 * washing (a film or a stain wants water), mending (the pits and the lost
 * metal stay).
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { BrushOffer } from '../material/DecayMark';
import type { ScourChange } from '../material/Durable';
import { MixinApi } from '../../api/mixin';

/** ⭐ Every reason a brushing is refused before it starts. */
export type BrushRefusal =
  /** A floor is swept, not brushed. */
  | { ok: false; reason: 'sweep-it'; facts: Record<string, unknown> }
  /** Scale stands and nothing in hand scours. */
  | { ok: false; reason: 'needs-wire-brush'; facts: Record<string, unknown> }
  /** Nothing on it a brush would take. */
  | { ok: false; reason: 'nothing-to-brush'; facts: Record<string, unknown> };

/** What one brushing took off, and what it left. */
export interface BrushResult {
  /** Loose dirt that came out, by kind (`Soilable.brushOff`). */
  dirt: Record<string, number>;
  /** Decay marks that came off. */
  cleared: ScourChange[];
  /** Pitting brushed out, its pits left. */
  scoured: ScourChange[];
  /** Scale still stands that only a wire brush would take. */
  wantsWireBrush: boolean;
}

/** A thing you take a brush to. */
export interface Brushable {
  /**
   * Why a brushing by `offer` would come to nothing, said before the work
   * starts — or `null` when it may go ahead. A thing with loose dirt to
   * give up is never refused here: what a brush lifts is only known by
   * brushing it.
   *
   * @nothing `null` is no refusal at all: nothing stands in the way.
   */
  brushRefusal(offer: BrushOffer): BrushRefusal | null;
  /** Brush it by `offer` at `effort`: what came off, and what stays. */
  brushDown(offer: BrushOffer, effort: number): BrushResult;
}

export function BrushableMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class BrushableMixin extends Base implements Brushable {
    static _mixinName = 'BrushableMixin';
    static _mixinKind = 'protocol';

    /** @nothing `null` is no refusal at all: nothing stands in the way. */
    public brushRefusal(offer: BrushOffer): BrushRefusal | null {
      const self = this as unknown as Stuff;
      if (MixinApi.isFloor(self)) return { ok: false, reason: 'sweep-it', facts: {} };
      if (MixinApi.isSoilable(self)) return null;
      if (!MixinApi.isDurable(self)) return { ok: false, reason: 'nothing-to-brush', facts: {} };
      const preview = self.scourDecay(offer, { commit: false });
      return preview.ok ? null : { ok: false, reason: preview.reason, facts: {} };
    }

    public brushDown(offer: BrushOffer, effort: number): BrushResult {
      const self = this as unknown as Stuff;
      const out: BrushResult = { dirt: {}, cleared: [], scoured: [], wantsWireBrush: false };
      if (MixinApi.isSoilable(self) && !MixinApi.isFloor(self)) out.dirt = self.brushOff(effort);
      if (MixinApi.isDurable(self)) {
        const scour = self.scourDecay(offer);
        if (scour.ok) {
          out.cleared = scour.cleared;
          out.scoured = scour.scoured;
          out.wantsWireBrush = scour.wantsWireBrush;
        } else {
          out.wantsWireBrush = scour.reason === 'needs-wire-brush';
        }
      }
      return out;
    }
  };
}
