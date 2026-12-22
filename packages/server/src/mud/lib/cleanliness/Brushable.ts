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
 * **Implementers:** `SoilableMixin` (the loose dirt) and `DurableMixin` (the
 * rust and the mold) each OVERRIDE both methods, take their own record, and
 * pass on to `super` — so a thing that is both (a chair, a lamp, a
 * garment) is brushed of both by composition, and neither host asks what
 * kind of thing it is. The default answers *nothing to brush*.
 *
 * ⚠ A thing that is both composes this mixin TWICE (once under each host).
 * The default therefore hands on to the layer beneath it when its base
 * already composes Brushable — read once from the mixin registry, never by
 * probing for a method — so the chain reaches every host's override in
 * either composition order.
 *
 * IS: the brushing of a thing, dirt and decay together, by what the brush
 * offers (`BrushOffer`). IS NOT: a floor (swept, not brushed — `sweep`),
 * washing (a film or a stain wants water), mending (the pits and the lost
 * metal stay).
 */

import type { MixinConstructor } from '../mixin';
import { Mixins } from '../mixin';
import type { BrushOffer } from '../material/DecayMark';
import type { ScourChange } from '../material/DecayMark';
import { MixinApi } from '../../api/mixin';

/** ⭐ Every reason a brushing is refused before it starts. */
export type BrushRefusal =
  /** A floor is swept, not brushed. */
  | { ok: false; reason: 'sweep-it'; facts: Record<string, unknown> }
  /** Scale stands and nothing in hand scours. */
  | { ok: false; reason: 'needs-wire-brush'; facts: Record<string, unknown> }
  /** Nothing on it a brush would take. */
  | { ok: false; reason: 'nothing-to-brush'; facts: Record<string, unknown> };

/** Which refusal wins when the hosts of one thing disagree: the most telling. */
const REFUSAL_RANK: Readonly<Record<BrushRefusal['reason'], number>> = {
  'sweep-it': 3,
  'needs-wire-brush': 2,
  'nothing-to-brush': 1,
};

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
   * @hook Why a brushing by `offer` would come to nothing, said before the
   * work starts — or `null` when it may go ahead. A host that can give
   * something up answers `null`; one that cannot returns its refusal, and
   * the most telling refusal of the thing's hosts wins
   * ({@link Brushable.strongerRefusal}). Overrides pass on to `super`.
   *
   * @nothing `null` is no refusal at all: nothing stands in the way.
   */
  brushRefusal(offer: BrushOffer): BrushRefusal | null;
  /**
   * @hook Brush it by `offer` at `effort`: what came off, and what stays.
   * Each host adds what its own record gave up to `super`'s result.
   */
  brushDown(offer: BrushOffer, effort: number): BrushResult;
  /** The refusal a thing gives when its hosts disagree: none, if any host allows it. */
  strongerRefusal(a: BrushRefusal | null, b: BrushRefusal | null): BrushRefusal | null;
}

// mixin-order: outside DurableMixin -- brushDown, brushRefusal: this layer's answer stands over the inner one's
export function BrushableMixin<TBase extends MixinConstructor>(Base: TBase) {
  // ⭐ Read once, at first use: does the base already compose Brushable?
  // Then this layer hands on to it, and the chain reaches every override.
  let inner: boolean | null = null;
  const below = (): Brushable | null => {
    inner ??= MixinApi.hasMixin(Base, Mixins.Brushable);
    return inner ? (Base.prototype as unknown as Brushable) : null;
  };

  return class BrushableMixin extends Base implements Brushable {
    static _mixinName = 'BrushableMixin';
    static _mixinKind = 'protocol';

    /** @nothing `null` is no refusal at all: nothing stands in the way. */
    public brushRefusal(offer: BrushOffer): BrushRefusal | null {
      const b = below();
      return b ? b.brushRefusal.call(this, offer) : { ok: false, reason: 'nothing-to-brush', facts: {} };
    }

    public brushDown(offer: BrushOffer, effort: number): BrushResult {
      const b = below();
      return b
        ? b.brushDown.call(this, offer, effort)
        : { dirt: {}, cleared: [], scoured: [], wantsWireBrush: false };
    }

    /** @nothing `null` when either host allows the brushing. */
    public strongerRefusal(a: BrushRefusal | null, b: BrushRefusal | null): BrushRefusal | null {
      if (a === null || b === null) return null;
      return REFUSAL_RANK[a.reason] >= REFUSAL_RANK[b.reason] ? a : b;
    }
  };
}
