/**
 * KeptMark — ⭐ **a class's own memo of whether its members feed any kept
 * collection**: the fast path that holds the layer's funnels to one lookup
 * for a class no declaration draws from (sweep-2 risk 1; `docs/subsystems/
 * kept-collections.md` § The cost).
 *
 * The funnels run on every create, every move and every unregister. Asking
 * the layer through its gated tiers costs a static call and two proxied
 * dispatches — measured at W1 as +11 µs on a `ContainmentApi.move` (12 %) and
 * +31 µs on a sync create-and-destroy (37 %) — and for nearly every object in
 * the world the answer is "nothing to do". The answer is a pure function of
 * the CLASS (which mixins it composes) and of which declarations are
 * enrolled, so it is memoized on the class, as `MixinApi` memoizes a class's
 * composition: `KeptRegistry` writes a mark the first time it works a class
 * out, and `KeptApi` reads it before going further.
 *
 * Validity is by EPOCH, never by search: the registry holds two epochs, and
 * marks it no longer vouches for are stale the moment it flips one — the
 * draw epoch when a `derived` declaration enrolls or is replaced (a class
 * may now feed it), both when the registry itself is destructed (a reload
 * starts empty). `held` is the class's members having been held by a
 * `written` keeper; it outlives a draw-epoch flip, because a written keeper's
 * members do not depend on what derived keepers exist.
 *
 * A stale or absent mark is never a "no": it sends the report the full way,
 * where the registry writes a fresh one.
 */

/** The constructor property a mark sits under (own property only — statics inherit). */
export const KEPT_MARK: unique symbol = Symbol('kept.mark');

/** A class as the funnels read it: whatever mark it carries. */
export type KeptMarked = { [KEPT_MARK]?: KeptMark };

/** One generation of the registry's marks; stale once the registry flips it. */
export class KeptEpoch {
  public stale = false;
}

export class KeptMark {
  /** Members of this class feed at least one enrolled `derived` keeper. */
  public feeds = false;
  /** Members of this class have been held by a `written` keeper. */
  public held = false;

  constructor(
    /** The class marked — a subclass reading its parent's mark is not marked. */
    public readonly ctor: object,
    public readonly drawEpoch: KeptEpoch,
    public readonly holdEpoch: KeptEpoch,
  ) {}

  /**
   * May a report about a member of `ctor` be skipped? Only when this mark is
   * `ctor`'s own (not a parent's, read through the static chain) and its
   * registry still vouches for it. `dropping`: the report is an unload (a
   * written keeper holding the member must hear that too).
   *
   * ⭐ The funnels ask this BEFORE calling `KeptApi`, so a class nothing
   * draws from pays one property read and no gate:
   *
   * ```ts
   * const ctor = obj.constructor;
   * if (!(ctor as KeptMarked)[KEPT_MARK]?.quietFor(ctor, false)) KeptApi.touch(obj);
   * ```
   */
  public quietFor(ctor: object, dropping: boolean): boolean {
    if (this.ctor !== ctor || this.drawEpoch.stale || this.feeds) return false;
    return !dropping || !this.held || this.holdEpoch.stale;
  }
}
