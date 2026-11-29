/**
 * ContainableMixin — anything that lives inside a Container.
 *
 * State-mutation chokepoint: `setContainer(container)` is the only
 * place the container's `contents` and the item's `environment`
 * fields are updated atomically.
 * `ContainmentApi.move` is the policy / hook layer above; it calls
 * `setContainer` once, which orchestrates the cross-object
 * mutation:
 *
 *   1. `oldContainer.removeContainable(this)` if there was a previous
 *      environment.
 *   2. `newContainer.addContainable(this)` if there is a new one.
 *   3. `this.environment = newContainer`.
 *
 * Lockdown contract (Phase 5):
 *   - `setContainer` is `@Final` (no subclass override —
 *     out-of-sync state is catastrophic), `@Unshadowable`, and
 *     `@CallSecurity`-gated to ContainmentApi callers only. Detach
 *     is `ContainmentApi.move(item, null)`; a direct
 *     `setContainer(null)` is rejected by policy.
 *
 * Witness hooks (optional methods on the interface):
 *   - `canMove(to)` — pre-move veto on the moving item.
 *   - `onMoved(from, to)` — post-move notification. Either argument
 *     may be `null` for first-placement / final-detach edges.
 *
 * ⚠⚠ **`canMove` is for a CLASS INVARIANT, never for "a person can't
 * take that."** It fires inside `ContainmentApi.move`, which is the
 * chokepoint *everything* goes through — a remodel, a `place`, a room
 * being rebuilt, an author moving scenery. A veto there says the move is
 * **impossible**, not that the actor lacks the standing to make it, and
 * there is no actor in its arguments to reason about anyway.
 *
 * The thing you almost always mean is much narrower: *this cannot be
 * picked up or carried off by an agent* — which is `fixedInPlace`, a
 * STATE the row authors and the taking verb reads. A wall-mounted screen
 * is not immovable; it is not pocketable. Those are different facts, and
 * only the second one belongs to `get`.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff, EvictionContext } from '../stuff/Stuff';
import type { Container } from './Container';
import type { BulkSlot, Bulkable } from '../bulk/Bulkable';
import type { Placing } from './Placing';
import type { VetoResult } from '../errors';
import type { ActRefusal } from '../craft/ActPlan';
import { CallSecurity, Final, Unshadowable } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { MixinApi } from '../../api/mixin';
import { Mixins } from '../mixin';
import { ContainmentApi } from '../../api/containment';
import { StuffApi } from '../../api/stuff';
import {
  SubscriptionApi,
  type SubscribableFieldDescriptor,
} from '../../api/subscription';
import { Placement } from './Placement';

declare module '@saxonberg/types' {
  interface AbortReasonRegistry {
    /** ⭐ The actor left the story — off shift to nowhere (cast-in-winter D7). */
    'left-story': true;
  }
}
import { Placements } from './Placement';

/**
 * Public shape provided by ContainableMixin.
 *
 * The optional Witness methods fire from `ContainmentApi.move`.
 * Implement only the ones you care about.
 */
/** It is packed in `by` — the pack on a back, take it off first (size and carrying D15). */
export type PackedRefusal = ActRefusal<'packed', { by: Stuff }>;

export interface Containable {
  setContainer(container: (Stuff & Container) | null): void;
  getContainer(): (Stuff & Container) | null;
  /**
   * Walk the container chain to the topmost non-null environment.
   * Returns `null` when this Stuff is already at the root (its own
   * `getContainer()` is null) — the caller decides whether "I am
   * the root" should be treated as the result or as no-op.
   *
   * Counterpart to `ContainerMixin.getDeepContents()` — both side
   * helpers for "walk all the way" navigation. Used by MQL's `:E`
   * transform; equally available to controllers that want to find
   * the world / zone / outermost room without rolling their own
   * loop.
   */
  getRootContainer(): (Stuff & Container) | null;

  /**
   * ⭐ **Where inside its container this thing sits** — the placement
   * host and the name of the relation (`on` a desk, `in` a compartment,
   * `from` a hook), or `null` when the thing is merely loose.
   *
   * Orthogonal to `getContainer()` — the apple is in the room AND on
   * the desk; both relationships are real, and reading the room's
   * contents still finds the apple.
   *
   * **The host is an instance (live) ref**, so the R2.3 self-heal runs
   * in the proxy get trap: a host destructed since the last set reads
   * as no placement at all. An identity ref by templatePath only
   * resolves unambiguously for singleton hosts, which would constrain
   * the natural case of several identical tables in one hall.
   *
   * ⚠ The PAIR is persisted, by the container's slice — see
   * `ContentPlacement` in `lib/persistence/PersistenceSlice.ts`, which
   * records the host's index within the same contents list and the
   * member name, and `PersistableLogic`'s placement pass, which
   * re-places on restore. (This docstring used to say the relationship
   * reset on restart; that stopped being true when the slice learned to
   * record it.)
   */
  getPlacement(): { host: Stuff & Placing; name: string } | null;

  /**
   * ⭐ Where this is, in `viewer`'s words (the `which` build): *in your
   * right hand*, *you're wearing*, *you're carrying*, *on the shelf*,
   * *here*, *in the crate*, *nearby* — or `''` when it is nowhere. Reads
   * only containment, placement and the viewer's own slots.
   */
  whereFor(viewer: Stuff): string;

  /**
   * Where this rests, as a record can keep it — the surface's row and the
   * placement member — or `null` when it rests on nothing. An owner's
   * estate carries it so the room overlay lays a good back on the rack it
   * was left on, not on the floor beside it.
   */
  getRestingPlace(): { on: string; placement: string } | null;


  /**
   * Privileged setter — only `ContainmentApi.move` may call. Runtime-rejected by the
   * call-security gate otherwise. Authors don't touch this directly;
   * the Api maintains the invariant that a placement is only set when
   * the item's container matches the host's container.
   *
   * Pass `null` to clear (apple lifted off the desk).
   */
  _setPlacement(host: (Stuff & Placing) | null, name?: string): void;
  /** When this thing left the story, game seconds, or 0 (cast-in-winter D7). */
  getOutOfStorySinceS(): number;
  /** Stamp when this thing left the story — `ContainmentApi.move`'s alone (D7). */
  _setOutOfStorySinceS(value: number): void;
  /** ⭐ Is this thing out of the story — its chain ends in nothing, not a place (D7)? */
  isOutOfStory(): boolean;
  /** ⭐ Since when it (or what it is in) left the story, game seconds, or 0 (D7). */
  awayFromStorySinceS(): number;
  /** ⭐ Is a body with a live session in this thing's place (D9)? */
  isWatched(): boolean;
  /** Simulated even unwatched — an NPC made `live` (D9/D10)? */
  isAlwaysSimulated(): boolean;
  /** ⭐ Somebody arrived where this thing is: bring it current (D9). */
  comeIntoView(): void;

  /**
   * @hook ⭐ The placement pair just changed from `was` to `now` (member
   * names; `''` = placed on nothing). Called by `ContainmentApi.move` at
   * every site that stamps the pair (crowded-rooms N4): announces it — every
   * card showing this thing wakes — and re-reads the ambient for a Thermal
   * thing, since a member that encloses changes its scope. A host whose own
   * state the move changes (a mould standing on a press) extends it.
   */
  placementChanged(was: string, now: string): void;

  /**
   * ⭐ **What stands between me and my container, for air, sight and
   * reach.** The placement host when this thing is placed under a
   * member whose `encloses` is true (a compartment with its own air);
   * otherwise the container itself.
   *
   * A mug on a desk reads the room's air; a steak in a cold
   * compartment reads the compartment's. Read by `Thermal`'s ambient
   * resolution and by `PerceptionLogic.canReach` (a shut enclosing
   * host is not reached into).
   *
   * ⭐ Stepping further outward — through a non-atmospheric container
   * until a scope with air answers — is NOT this. That walk lives in
   * `lib/thermal/Thermal.ts` as `airScopeOf`, and **this method is its
   * step**. The two questions are *what holds me* (here) and *what air
   * reaches me* (there); they were the same call until the base-class
   * narrowing build, when `AtmosphericMixin` left `Vessel` and a bag
   * stopped pretending to be weather.
   */
  getEnclosingScope(): Stuff | null;

  /**
   * ⭐ **The place I am in** — the first container up my chain that is a
   * Place, walking past a boat, a cart, a bed or a bag (at most eight
   * hops); my immediate container when no Place is found; `null` when I
   * am in nothing. `here` in MQL is this, and so are the room a sound is
   * heard in and the room a horizon is seen from. What IMMEDIATELY holds
   * me is still `getContainer()` (`me:e`). Controller-liquidity D7.
   */
  getEnclosingPlace(): (Stuff & Container) | null;

  /**
   * ⭐⭐ **What is under me, for what drips off me** (matter-model-overlaps
   * D10) — positional and pure, in order: the interior of the vessel I am
   * IN (a filter in a crock's mouth, ash in its hopper), then of the vessel
   * I stand ON (a cone on its curing pot, a hoop on its pail), then the
   * surface of the floor of the place I am in. A vessel counts when it
   * holds liquid in an interior; one whose foot is open
   * (`passesDripsThrough` — a mould) hands on to what IT drips to. `[]`
   * when nothing is under me at all.
   *
   * Only WHERE. What lands, and what to skip (a vessel already holding
   * something else), is `BulkableApi.drip`'s — the one drip.
   */
  dripSlots(): BulkSlot[];

  /**
   * ⭐ **The chain above me, innermost first** — the one walk up
   * containment, owned here (size and carrying finalize A4: nine readers
   * each rolled their own). By default each link is the container
   * (`getContainer`), to the root. `scopes: true` steps by what stands
   * between instead ({@link getEnclosingScope} — an enclosing chamber's
   * host before its container) and stops AT the first Place (included).
   * `shortOf: actor` stops before the first link that is the actor or holds
   * it — what holds the actor is the actor's side of every lid. Bounded and
   * cycle-safe; a link that is not Containable ends the chain after itself.
   */
  getContainerChain(opts?: { scopes?: boolean; shortOf?: Stuff }): Stuff[];

  /**
   * ⭐ **Why `actor` cannot lay hands on me, if a holder is why** — read
   * upward through `getEnclosingScope()`, innermost first:
   *
   *   - `packed` — I am inside a pack the actor wears on the `back` slot
   *     (size-and-carrying D15/D17): *take it off first*. Checked before
   *     the lid at the same holder, because opening it would not help.
   *   - `enclosed-shut` — a shut thing between me and the actor or the
   *     place (a steak in a shut cold compartment is enclosed by the
   *     compartment though its container is the room): *the box is shut*.
   *
   * `null` when nothing stands in the way. It never judges another
   * person's pockets (perception's gate, not a lid). MQL names a thing in
   * a shut box; the binder binds it; the verb's `canReach` asks this and
   * says why (D17 — the refusal fires after binding).
   */
  reachRefusal(actor: Stuff): ActRefusal<'enclosed-shut', { by: Stuff; region?: string }> | PackedRefusal | null;

  /**
   * ⭐ **Bolted down: no agent picks this up or carries it off.** The
   * wall TV, the terminal's brass pillar, a bench cemented to the
   * pavement. Read by the verbs that model *a person taking a thing*
   * (`get`), never by `ContainmentApi.move` — a remodel, a `place`, an
   * author rearranging scenery all still move it, because they are not
   * agents pocketing it.
   *
   * It is a per-INSTANCE, authorable fact, which is the other half of
   * why it is not a `canMove` override: whether a given screen is bolted
   * to the wall or standing on a counter is the ROW's business, and a
   * class-level veto could never say.
   */
  isFixedInPlace(): boolean;
  setFixedInPlace(fixed: boolean): void;

  /**
   * Optional pre-move veto on the moving item itself. ⚠ A CLASS
   * INVARIANT only — see the note at the top of this file. For "an agent
   * cannot take this", use `fixedInPlace`.
   */
  canMove?(to: (Stuff & Container) | null): VetoResult;

  /**
   * Fired after the item has moved. Either `from` or `to` may be
   * `null` for first-placement / final-detach edges. Single hook
   * covers every transition — no separate "placed" / "removed"
   * methods on the item side.
   */
  onMoved?(
    from: (Stuff & Container) | null,
    to: (Stuff & Container) | null
  ): void;
}

// ContainmentApi's logic now lives in the /platform/idea/api/containment logic
// singleton (the Api face is a thin forwarding shell). Admit both the
// face module and the logic singleton's template path so the
// `setContainer` / `_setRestingOn` chokepoints stay reachable only
// through the containment subsystem.
const FromContainmentApi = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/containment#ContainmentApi', {
    includeSubclasses: false,
  }),
  SecurityPolicies.FromTemplate('/platform/idea/api/containment'),
);

export function ContainableMixin<TBase extends MixinConstructor>(Base: TBase) {
  class ContainableMixin extends Base {
    // Mixin marker for detection by MixinApi
    static _mixinName = 'ContainableMixin';

    /**
     * Residency veto: anything anywhere inside an interactive holder
     * (Avatar / Login) stays resident — player-held stuff is precious,
     * and this protects a disconnected-but-in-memory avatar's inventory
     * that presence-touch doesn't reach. Self-knowable walk up the
     * container chain; falls through to `super` otherwise.
     */
    public canEvict(context: EvictionContext): VetoResult {
      let cur: (Stuff & Container) | null = this.getContainer();
      while (cur !== null) {
        if (MixinApi.isHasInteractive(cur)) {
          return { ok: false, reason: 'inside an interactive holder' };
        }
        cur = MixinApi.isContainable(cur) ? cur.getContainer() : null;
      }
      return super.canEvict(context);
    }

    /**
     * ⚠ No `container` field (retired in the scan sweep's review,
     * 2026-10-15): where a thing IS is runtime state, set by whoever
     * placed it — its creator, a place's `props:` / `cast:`, a seat — and
     * persisted by the container's slice. A row does not author it.
     */
    static fieldMeta: FieldMeta = {
      fixedInPlace: { persistent: true, authorable: true },
      // Both reference fields are instance refs, so both self-heal on
      // read. Neither is persistent — see the field docs below.
      environment: { ref: 'instance', lifetime: 'weak' },
      _placementHost: { ref: 'instance', lifetime: 'weak' },
      // ⭐ When this thing left the story (cast-in-winter D7) — game
      // seconds, 0 while in it. Not a `clock` field: it is the measure of
      // the shift, never shifted itself. Persisted, so a restart while out
      // of the story still knows how long it has been away.
      outOfStorySinceS: { persistent: true, runtimeState: true, clock: false },
    };

    /** Game seconds this thing left the story at, or 0 (D7). */
    public outOfStorySinceS = 0;

    /** When this thing left the story, game seconds, or 0 while it is in it (D7). */
    public getOutOfStorySinceS(): number {
      return this.outOfStorySinceS;
    }

    /** Stamp (or clear, `0`) when this thing left the story — the move's alone (D7). */
    @CallSecurity(FromContainmentApi)
    @Final
    @Unshadowable
    _setOutOfStorySinceS(value: number): void {
      this.outOfStorySinceS = Number.isFinite(value) && value > 0 ? value : 0;
    }

    /**
     * ⭐ **Is this thing out of the story?** (cast-in-winter D7) — its
     * container chain ends in nothing rather than in a place: an off-shift
     * hand gone home to nowhere, the milk in its pail. A room nobody is in
     * is IN the story. A body somebody plays never is out of it (a player
     * is destructed at sign-out, never put in null).
     */
    /**
     * ⭐ Since when this thing — or what it is in — has been away from the
     * story, game seconds, or 0 (D7): the nearest stamp up its chain, never
     * past a place. A thing that never entered the story (a fresh clone not
     * yet placed) has no stamp, and its clock runs as it always did.
     */
    public awayFromStorySinceS(): number {
      let node = this as unknown as Stuff;
      for (let i = 0; i < 64; i++) {
        if (node.isPlace() || !MixinApi.isContainable(node)) return 0;
        const since = node.getOutOfStorySinceS();
        if (since > 0) return since;
        const up = node.getContainer();
        if (up === null) return 0;
        node = up as unknown as Stuff;
      }
      return 0;
    }

    /**
     * ⭐⭐ **Is somebody watching?** (cast-in-winter D9) — a body with a live
     * session stands in this thing's place (a player is watched by
     * itself). The ONE answer to "simulate it now, or reconcile it when
     * someone looks": a body nobody watches holds no wake and no beat and
     * is brought current, honestly, the moment somebody arrives.
     */
    public isWatched(): boolean {
      const self = this as unknown as Stuff;
      if (MixinApi.isHasInteractive(self) && self.hasLiveSession()) return true;
      const place = (this as unknown as Containable).getEnclosingPlace();
      if (!place) return false;
      return place.getContents().some(
        (c) =>
          c.stuffId !== self.stuffId &&
          MixinApi.isSensor(c) &&
          !MixinApi.hasMixin(c, Mixins.Behaved) &&
          MixinApi.isHasInteractive(c) &&
          c.hasLiveSession(),
      );
    }

    /**
     * Is this thing simulated even unwatched — its wakes and beats kept
     * running (D9/D10)? `false` for everything but an NPC an author made
     * `live`.
     *
     * @hook Override to answer `true` for a host that must keep time with
     *   nobody there; chain `super` where a layer below might.
     */
    public isAlwaysSimulated(): boolean {
      const sup = (Base.prototype as { isAlwaysSimulated?: () => boolean }).isAlwaysSimulated;
      return typeof sup === 'function' ? sup.call(this) : false;
    }

    /**
     * ⭐ Somebody has just arrived where this thing is (D9): bring it
     * current and start whatever it runs while watched.
     *
     * @hook Each layer that simulates something while watched (the body's
     *   heat, its beat) overrides and **chains `super.comeIntoView()`**.
     */
    public comeIntoView(): void {
      const sup = (Base.prototype as { comeIntoView?: () => void }).comeIntoView;
      if (typeof sup === 'function') sup.call(this);
    }

    public isOutOfStory(): boolean {
      let node = this as unknown as Stuff;
      for (let i = 0; i < 64; i++) {
        if (node.isPlace()) return false;
        const up = MixinApi.isContainable(node) ? node.getContainer() : null;
        if (up === null) return !MixinApi.isHasInteractive(node);
        node = up as unknown as Stuff;
      }
      return false;
    }

    /**
     * ⭐ Rung 1 of the containment read: a ref record carries HOW this
     * thing sits in its host — the placement member name (`on` / `in` /
     * `from`), or omitted when the thing is merely loose. Name-keyed on
     * the bus and woken by the `placement` fire in `ContainmentLogic.place`
     * (and the clear on move), which also wakes the host container's
     * `contents` projection (it `dependsOnFields: ['contents','placement']`).
     */
    static subscribableFields: SubscribableFieldDescriptor[] = [
      {
        name: 'placement',
        read: (stuff) => {
          const p = (stuff as Stuff & Containable).getPlacement();
          // The wire is shown the placement's own word (its path's leaf).
          return p ? p.name.slice(p.name.lastIndexOf('/') + 1) : undefined;
        },
      },
    ];

    /**
     * Framework cleanup (R2.4 collection-symmetric). When a
     * Containable destructs, unhook it from its container's
     * `contents` set via the canonical chokepoint so `onMoved` /
     * `onContainableRemoved` witnesses fire. Discovered by the
     * dispatcher in `StuffApi.#destructCore` via the
     * `MixinApi.queryMixins` walk + own-static filter.
     *
     * The Container-side cleanup (most-derived) for a
     * Container+Containable composition fires BEFORE this — it
     * evacuates contents while `_container` is still set, then
     * this hook completes the unhook for the destructing item's
     * own membership in its outer container.
     */
    static cleanupOnDestruct(stuff: Stuff): void {
      const self = stuff as Stuff & Containable;
      const env = self.getContainer();
      if (env) {
        ContainmentApi.move(self, null);
      }
    }

    /**
     * Live reference to the container. NOT a persistent field —
     * cross-Stuff references would round-trip badly through the
     * applier's reflection. The container relationship is set by
     * whoever places the thing (`ContainmentApi.move` / `place`) and
     * rebuilt on restore from the container's persisted slice.
     *
     * The auxiliary `_placementHost` pointer below is the SAME shape,
     * not a different one — both reference fields here are instance
     * refs. The placement PAIR is persisted by the container's slice
     * (`ContentPlacement`), not by this mixin; see `_placementHost`'s
     * own note for why templatePath stamping was rejected for it.
     */
    protected environment: (Stuff & Container) | null = null;

    /**
     * Auxiliary placement host — an instance (live) ref. Holds a direct
     * reference to the `Placing` host this thing sits on or in (null
     * when loose). ⭐ For `on` and `from` the host is a SIBLING in the same
     * container (a mug on a desk); for an enclosing member it is the
     * container ITSELF (a key in a coat's pocket — the coat's contents,
     * size and carrying W9). Declared `{ ref: 'instance' }`, so the R2.3
     * self-heal clears the slot when the host is destructed.
     *
     * An instance ref was chosen over identity templatePath stamping
     * because non-singleton hosts (several identical tables in a
     * dining hall) can't be addressed unambiguously by templatePath.
     * The pair survives a restart through the container's slice, which
     * records the host's INDEX in the same contents list — or, for a
     * region of the container itself, the region's name alone (W9).
     */
    protected _placementHost: (Stuff & Placing) | null = null;

    /**
     * The member name this thing is placed under (`on`, `in`, `from`).
     * `''` when there is no placement. Paired with `_placementHost`;
     * `getPlacement()` normalises the two, so a host healed to null
     * reads as no placement whatever this says.
     */
    protected _placementName: string = '';

    /**
     * Bolted down — see `isFixedInPlace` on the interface. Authorable
     * per row, because whether a thing is mounted is a fact about THIS
     * one, not about its class.
     */
    fixedInPlace = false;

    isFixedInPlace(): boolean {
      return this.fixedInPlace;
    }
    setFixedInPlace(fixed: boolean): void {
      this.fixedInPlace = fixed;
    }

    /**
     * State-mutation chokepoint. Reachable only from
     * `ContainmentApi.move`; cross-Container `contents` mutation must
     * not be subclass-extensible (`@Final`) or shadow-bypassable
     * (`@Unshadowable`).
     *
     * Atomic across three updates: detach from the old container,
     * attach to the new, update the field. `null` argument is the
     * detach case; the policy rejects calls from anywhere other than
     * `ContainmentApi`, so `setContainer(null)` outside the Api
     * throws — the legitimate detach is `ContainmentApi.move(item,
     * null)`.
     */
    @CallSecurity(FromContainmentApi)
    @Final
    @Unshadowable
    setContainer(container: (Stuff & Container) | null): void {
      const old = this.environment;
      if (old === container) return;
      if (old) {
        old.removeContainable(this as unknown as Stuff & Containable);
      }
      if (container) {
        container.addContainable(this as unknown as Stuff & Containable);
      }
      this.environment = container;
      // Fire a `FieldChangedEvent { field: 'container' }` so MQL
      // subscriptions wake on movement (the holder entry, crowded-rooms D1)
      // (the inspection card's breadcrumb-root subscription is the
      // current consumer). Containability change is the load-bearing
      // signal for "the player walked to a new room" / "this item
      // entered/left an inventory" — same shape `addContainable` /
      // `removeContainable` use on the container side for the
      // `contents` projection.
      SubscriptionApi.fireFieldChange(
        this,
        'container',
        old,
        container,
      );
    }

    /**
     * Get the current container.
     *
     * R2.3 self-heal is DECLARED, not written here: `environment` is
     * `{ ref: 'instance' }` in `fieldMeta`, so the proxy get trap nulls
     * the slot and yields `null` when the container has been destroyed
     * (a path that bypassed the eager evacuation in
     * `Container.cleanupOnDestruct`). This body is a plain read.
     *
     * Caveat worth knowing: the heal lives in the proxy, so a read on
     * the RAW target does not get it. `ResidencyLogic` walks raw by
     * design and carries its own `isDestroyed()` guard for that.
     */
    getContainer(): (Stuff & Container) | null {
      return this.environment;
    }

    /** See the interface docstring (size and carrying finalize A4). */
    getContainerChain(opts: { scopes?: boolean; shortOf?: Stuff } = {}): Stuff[] {
      const around = new Set<string>();
      const actor = opts.shortOf;
      if (actor !== undefined) {
        around.add(actor.stuffId);
        if (MixinApi.isContainable(actor)) for (const c of actor.getContainerChain()) around.add(c.stuffId);
      }
      const out: Stuff[] = [];
      const seen = new Set<string>([(this as unknown as Stuff).stuffId]);
      // Each link is the one this link's own read names: its container, or
      // what stands between (its enclosing scope).
      let up: Stuff | null = opts.scopes === true ? this.getEnclosingScope() : this.getContainer();
      for (let i = 0; i < 32 && up !== null; i++) {
        if (seen.has(up.stuffId) || around.has(up.stuffId)) break;
        seen.add(up.stuffId);
        out.push(up);
        if (opts.scopes === true && up.isPlace()) break;
        up = !MixinApi.isContainable(up) ? null : opts.scopes === true ? up.getEnclosingScope() : up.getContainer();
      }
      return out;
    }

    /**
     * Walk the container chain to the topmost non-null environment.
     * Returns `null` when already at the root.
     *
     * Containment is acyclic by construction (a Container can't
     * contain its own ancestor — `setContainer`'s atomic update is
     * the chokepoint), so the loop is bounded by the depth of the
     * world's nesting.
     */
    getRootContainer(): (Stuff & Container) | null {
      let current: Stuff = this as unknown as Stuff;
      let topmost: (Stuff & Container) | null = null;
      while (MixinApi.isContainable(current)) {
        const env = current.getContainer();
        if (!env) break;
        topmost = env;
        current = env as Stuff;
      }
      return topmost;
    }

    /**
     * Resolve the placement pair. The host is an instance (live) ref
     * declared `{ ref: 'instance' }` in `fieldMeta`, so the R2.3
     * self-heal runs in the proxy get trap: a host destructed since the
     * last set reads as `null` and the slot is cleared — and then this
     * reads as no placement at all, whatever the name says.
     *
     * Returns `null` when unplaced OR the host has been destructed. The
     * caller can't tell the two apart; that's deliberate.
     */
    getPlacement(): { host: Stuff & Placing; name: string } | null {
      const host = this._placementHost;
      if (!host) return null;
      return { host, name: this._placementName || Placements.ON };
    }

    /** See the interface docstring. */
    whereFor(viewer: Stuff): string {
      const self = this as unknown as Stuff;
      const container = this.getContainer();
      if (container === null) return '';
      // On the viewer, at any depth: `top` is what sits on the body itself.
      let top: Stuff = self;
      let up: Stuff | null = container;
      for (let i = 0; up !== null && i < 32; i++) {
        if (up.stuffId === viewer.stuffId) break;
        top = up;
        up = MixinApi.isContainable(up) ? up.getContainer() : null;
      }
      if (up !== null && up.stuffId === viewer.stuffId) {
        if (top === self && MixinApi.isSlotted(viewer)) {
          for (const [slot, occupants] of viewer.getAllOccupants()) {
            if (![...occupants].some((o) => o.stuffId === self.stuffId)) continue;
            const accepts = viewer.getSlotSpec(slot)?.accepts;
            if (accepts === 'WieldableMixin') return `in your ${viewer.slotWord(slot)}`;
            if (accepts === 'WearableMixin') return "you're wearing";
          }
        }
        return "you're carrying";
      }
      const placed = this.getPlacement();
      if (placed !== null) {
        const word = placed.name.slice(placed.name.lastIndexOf('/') + 1);
        return `${word} ${placed.host.handlePhrase().definite()}`;
      }
      const here = MixinApi.isContainable(viewer) ? viewer.getContainer() : null;
      if (here === null) return 'nearby';
      if (container.stuffId === here.stuffId) return 'here';
      const holder = MixinApi.isContainable(container) ? container.getContainer() : null;
      if (holder !== null && holder.stuffId === here.stuffId) {
        return `in ${container.handlePhrase().definite()}`;
      }
      return 'nearby';
    }

    /** See the interface docstring. */
    getRestingPlace(): { on: string; placement: string } | null {
      const placed = this.getPlacement();
      const on = placed?.host.getTemplatePath() ?? null;
      return placed && on ? { on, placement: placed.name } : null;
    }


    /**
     * See the interface docstring. Whether a member encloses is the
     * member's own claim, carried on its `Placement` row — so a pack
     * that ships an enclosing member gets this read for free. The
     * placement is resident whenever the placed thing is (D7).
     */
    getEnclosingScope(): Stuff | null {
      const placement = this.getPlacement();
      if (placement !== null) {
        // Resident with the host and with the restored thing (documents D7).
        if (placement.host.placementOf(placement.name).getEncloses()) {
          return placement.host as unknown as Stuff;
        }
      }
      return this.getContainer();
    }

    /** See the interface docstring (spatial.md § What is under it — the drip). */
    dripSlots(): BulkSlot[] {
      const self = this as unknown as Stuff;
      const out: BulkSlot[] = [];
      const catches = (s: Stuff | null): s is Stuff & Bulkable =>
        s !== null && s !== self && MixinApi.isBulkable(s) && s.hasInteriorBulk();
      const inside = this.getContainer() as unknown as Stuff | null;
      if (catches(inside)) {
        // ⭐ An open foot: what drips off me runs on to what the vessel drips to.
        if (inside.passesDripsThrough() && MixinApi.isContainable(inside)) return inside.dripSlots();
        out.push(inside.getBulk('interior'));
      }
      const on = (this.getPlacement()?.host ?? null) as unknown as Stuff | null;
      if (catches(on)) out.push(on.getBulk('interior'));
      // The floor of the place I am in — at a carrier's feet when I am carried
      // (the one walk up containment, A4).
      for (const cur of this.getContainerChain()) {
        if (!MixinApi.isAdornable(cur)) continue;
        const floor = cur.getFloor();
        if (floor && floor.hasSurfaceBulk()) {
          out.push(floor.getBulk('surface'));
          break;
        }
      }
      return out;
    }

    getEnclosingPlace(): (Stuff & Container) | null {
      const first = this.getContainer();
      let cur: Stuff | null = first;
      for (let i = 0; cur !== null && i < 8; i++) {
        if (cur.isPlace() && MixinApi.isContainer(cur)) return cur;
        cur = MixinApi.isContainable(cur) ? cur.getContainer() : null;
      }
      return first;
    }

    /** See the interface docstring (controller-liquidity D6; size-and-carrying D17). */
    reachRefusal(
      actor: Stuff,
    ): ActRefusal<'enclosed-shut', { by: Stuff; region?: string }> | PackedRefusal | null {
      // What holds the actor holds the actor's side of the lid too: in a
      // shut wardrobe, the coat beside you is not behind its door.
      let cur: Stuff = this as unknown as Stuff;
      for (const scope of this.getContainerChain({ scopes: true, shortOf: actor })) {
        if (scope.isPlace()) return null;
        // ⭐ In the pack on the actor's back: *take it off first* (D17).
        if (
          MixinApi.isSlotted(actor) &&
          actor.getSlotNames().includes('back') &&
          [...actor.getOccupants('back')].some((o) => o.stuffId === scope.stuffId)
        ) {
          return { ok: false, reason: 'packed', facts: { by: scope } };
        }
        // ⭐ In a chamber that closes, shut now (D-W10-12): shut means shut.
        const pair = MixinApi.isContainable(cur) ? cur.getPlacement() : null;
        if (pair !== null && pair.host.stuffId === scope.stuffId && MixinApi.isPlacing(scope) && !scope.isRegionOpen(pair.name)) {
          return { ok: false, reason: 'enclosed-shut', facts: { by: scope, region: pair.name } };
        }
        if (MixinApi.isSealable(scope) && !scope.isOpen()) {
          return { ok: false, reason: 'enclosed-shut', facts: { by: scope } };
        }
        // Another body's insides are perception's question, not a lid's.
        if (scope.isAgent()) return null;
        cur = scope;
      }
      return null;
    }

    /**
     * Privileged setter for the placement pair. Reachable only from
     * `ContainmentApi.move`. Pass `null` to clear.
     *
     * Stores the host ref directly (instance ref); the pair is
     * persisted by the container's slice, not here.
     */
    @CallSecurity(FromContainmentApi)
    @Final
    @Unshadowable
    _setPlacement(host: (Stuff & Placing) | null, name?: string): void {
      this._placementHost = host;
      this._placementName = host ? (name ?? Placements.ON) : '';
    }

    public placementChanged(was: string, now: string): void {
      const sup = (Base.prototype as { placementChanged?: (w: string, n: string) => void }).placementChanged;
      if (typeof sup === 'function') sup.call(this, was, now);
      SubscriptionApi.fireFieldChange(this as unknown as Stuff, 'placement', was, now);
      const self = this as unknown as Stuff;
      if (MixinApi.isThermal(self)) void self.restamp();
    }
  }
  return ContainableMixin;
}
