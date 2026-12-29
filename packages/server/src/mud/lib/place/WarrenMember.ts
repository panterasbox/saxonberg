/**
 * WarrenMemberMixin — the optional member-side back-ref carrier for the
 * Warren elastic-graph substrate.
 *
 * A `Warren` (see `Warren.ts`) coordinates a set of live `Location`
 * instances. Membership truth lives in the Warren's own set; a Location
 * is a member by virtue of being in that set, NOT by composing this
 * mixin. Compose `WarrenMemberMixin` only when the location-side needs a
 * back-ref to its Warren — for the single-warren guard, for "which
 * Warren am I in" reads, and for the durable-recall capture hook (the
 * persistence spine's `PersistableLogic.capturePlacement` consults
 * `getWarren()`).
 *
 * What this mixin is NOT for: it is not a "this is a lounge room" marker
 * (that is `LoungeMixin`), it does not make the host a container of or
 * contained-by the Warren (the Warren is a coordinator, not a containment
 * tier — member Locations stay roots), and it does not own the
 * relationship. The Warren owns it: `Warren.addMember` / `removeMember`
 * are the SOLE writers of the back-ref. `setWarren` is public only so the
 * Warren-side helpers can reach it; normal callers never invoke it.
 *
 * Reference shape: an instance (live) ref, declared `{ ref: 'instance' }`
 * so the R2.3 self-heal is framework-run (a destructed
 * Warren reads back as `null`) and R2.4 cleanup (`cleanupOnDestruct`
 * unhooks from the Warren's set via `removeMember`). Models the
 * Spawner/Spawned precedent (`lib/stuff/Spawned.ts`). NOT persisted — the
 * graph reconstitutes lazily; durable recall rides the save-delegation
 * hook, not a persisted instance ref.
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff, EvictionContext } from '../stuff/Stuff';
import type { VetoResult } from '../errors';
import type { Container } from '../spatial/Container';
import type { Warren } from './Warren';
import type { FieldMeta } from '../mixin';
import type { MarkupAugmenter } from '../../api/mml';
import { MixinApi } from '../../api/mixin';
import { PerceptionApi } from '../../api/perception';

/**
 * Public shape provided by WarrenMemberMixin.
 */
export interface WarrenMember {
  /**
   * The Warren that owns this member, or `null` when unaffiliated OR
   * when the previous Warren has destructed (R2.3 self-heal). Reads
   * always go through here — never a declared seed path.
   */
  getWarren(): (Stuff & Warren) | null;

  /**
   * Back-ref setter. Normal callers don't invoke this directly — it is
   * wired by `Warren.addMember` / `removeMember` (the relationship's
   * sole owners). Public so the symmetric Warren-side helpers can reach
   * it.
   */
  setWarren(value: (Stuff & Warren) | null): void;
  /**
   * @hook Called by the warren after it has stood this member up and
   * restored it — the moment a member can finish itself against its
   * warren (a farm's tract sizes itself from the holding's open ground,
   * tracts build D28). Default: nothing.
   */
  onWarrenWake(): Promise<void>;
}

/**
 * ⭐ What stands here and nowhere else in the warren says so itself
 * (`Fixture.placeLine`): the row every copy of this room is minted from cannot.
 */
const fixtureLinesAugmenter: MarkupAugmenter = (text, host, viewer, opts) => {
  if (opts?.filter && !opts.filter.includes('vision')) return text;
  if (!MixinApi.isContainer(host)) return text;
  const lines = host.getContents().flatMap((thing) => {
    const line = MixinApi.isFixture(thing) ? thing.getPlaceLine() : null;
    return line !== null && PerceptionApi.perceives(viewer, thing) ? [line] : [];
  });
  if (lines.length === 0) return text;
  // A row's block of prose ends in a line break of its own.
  return `${text}${text === '' ? '' : text.endsWith('\n') ? '\n' : '\n\n'}${lines.join(' ')}`;
};

// mixin-order: outside ContainerMixin -- cleanupOnDestruct: the framework walks this layer first; canEvict: this layer wraps the inner one's
export function WarrenMemberMixin<TBase extends MixinConstructor<Stuff & Container>>(
  Base: TBase,
) {
  return class WarrenMemberMixin extends Base {
    static _mixinName = 'WarrenMemberMixin';

    static fieldMeta: FieldMeta = {
      // Back-ref to the owning Warren. Self-heals on read; the
      // destruct-side unhook is R2.4 (`cleanupOnDestruct` below).
      _warren: { ref: 'instance', lifetime: 'weak' },
    };

    static markupAugmenters: MarkupAugmenter[] = [fixtureLinesAugmenter];

    /**
     * Residency veto: a live Warren member stays resident — culling a
     * satellite out from under the elastic graph (host designation, hub
     * exits, migration) is the Warren's call, not residency's. An
     * unaffiliated / detached member (`getWarren()` null, incl. the R2.3
     * self-heal of a destructed Warren) falls through to `super` and
     * culls like any other room.
     */
    public canEvict(context: EvictionContext): VetoResult {
      if (this.getWarren() !== null) {
        return { ok: false, reason: 'active warren member' };
      }
      return super.canEvict(context);
    }

    /**
     * R2.4 framework cleanup. Unhook from the owning Warren's set on
     * destruct via the canonical `removeMember` chokepoint (which
     * clears this back-ref too and, when this member was the host,
     * triggers host migration). We read `getWarren()` before the call
     * so the lookup doesn't depend on the back-ref staying intact.
     *
     * Single-op handler: no internal try/catch. The dispatcher's outer
     * per-handler try/catch in `StuffApi.#destructCore` logs-and-
     * continues if `removeMember` throws. Same shape as
     * `Spawned.cleanupOnDestruct`.
     */
    static cleanupOnDestruct(stuff: Stuff): void {
      const self = stuff as Stuff & WarrenMember;
      const warren = self.getWarren();
      if (warren) {
        warren.removeMember(self as unknown as Stuff & Container);
      }
    }

    /**
     * Live ref back-pointer. Transient — never persisted.
     * TypeScript `private` (not `#`) per the domain-code default — the
     * mixin proxy receiver can't reach `#`-private slots.
     */
    private _warren: (Stuff & Warren) | null = null;

    public getWarren(): (Stuff & Warren) | null {
      return this._warren;
    }

    public setWarren(value: (Stuff & Warren) | null): void {
      this._warren = value;
    }

    /** See {@link WarrenMember.onWarrenWake}. Default: nothing. */
    public async onWarrenWake(): Promise<void> {
      /* host hook */
    }
  };
}
