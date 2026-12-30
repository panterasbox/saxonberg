/**
 * TrackedMark — ⭐ **a class's own memo of whether its members feed any tracked
 * collection**: the fast path that holds the layer's funnels to one lookup
 * for a class no declaration draws from (sweep-2 risk 1; `docs/subsystems/
 * tracked-collections.md` § The cost).
 *
 * The funnels run on every create, every move and every unregister. Asking
 * the layer through its gated tiers costs a static call and two proxied
 * dispatches — measured at W1 as +11 µs on a `ContainmentApi.move` (12 %) and
 * +31 µs on a sync create-and-destroy (37 %) — and for nearly every object in
 * the world the answer is "nothing to do". The answer is a pure function of
 * the CLASS (which mixins it composes) and of which declarations are
 * enrolled, so it is memoized on the class, as `MixinApi` memoizes a class's
 * composition: `TrackedRegistry` writes a mark the first time it works a class
 * out, and `TrackedApi` reads it before going further.
 *
 * Validity is by EPOCH, never by search: marks the registry no longer
 * vouches for are stale the moment it flips its epoch — when a `derived`
 * declaration enrolls or is replaced (a class may now feed it), and when the
 * registry itself is destructed (a reload starts empty).
 *
 * A stale or absent mark is never a "no": it sends the report the full way,
 * where the registry writes a fresh one.
 */

/** The constructor property a mark sits under (own property only — statics inherit). */
export const TRACKED_MARK: unique symbol = Symbol('tracked.mark');

/** A class as the funnels read it: whatever mark it carries. */
export type TrackedMarked = { [TRACKED_MARK]?: TrackedMark };

/** One generation of the registry's marks; stale once the registry flips it. */
export class TrackedEpoch {
  public stale = false;
}

export class TrackedMark {
  constructor(
    /** The class marked — a subclass reading its parent's mark is not marked. */
    public readonly ctor: object,
    public readonly epoch: TrackedEpoch,
    /** Members of this class feed at least one enrolled `derived` tracker. */
    public readonly feeds: boolean,
  ) {}

  /**
   * May a report about a member of `ctor` be skipped? Only when this mark is
   * `ctor`'s own (not a parent's, read through the static chain), its registry
   * still vouches for it, and it feeds nothing.
   *
   * ⭐ The funnels ask this BEFORE calling `TrackedApi`, so a class nothing
   * draws from pays one property read and no gate:
   *
   * ```ts
   * const ctor = obj.constructor;
   * if (!(ctor as TrackedMarked)[TRACKED_MARK]?.quietFor(ctor)) TrackedApi.touch(obj);
   * ```
   */
  public quietFor(ctor: object): boolean {
    return this.ctor === ctor && !this.epoch.stale && !this.feeds;
  }
}
