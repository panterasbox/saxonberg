/**
 * PersistableMixin — the persistence-spine **host** capability.
 *
 * Composing this marks a `Stuff` as a persistence *host*: a singleton keyed
 * by its `templatePath` whose runtime state (its own declared fields, its
 * directly-held content, its worn gear) is captured into a
 * {@link PersistedRecord} and faithfully restored on materialize — so
 * property, inventory, and room contents survive residency eviction,
 * logout, and reload.
 *
 * A host opts in by composing this mixin **outside every layer it shares a
 * member with** (so its `cleanupOnDestruct` fires before `Container`/`Slotted`
 * evacuate, and its `applyProps`/`applyCast` overrides wrap `Staged`) — the
 * directions `lint:mixin-order` holds (cms D18); a layer it shares nothing
 * with commutes with it. The capability is thin: the
 * capture/restore *logic* lives in the gated `PersistableApi` /
 * `PersistableLogic` pair, and per-mixin serialization is composed by the
 * framework walk (`MixinApi.getPersistenceContributors`). This mixin
 * contributes three host-side behaviors:
 *
 *   1. **Capture-on-destruct backstop** — `cleanupOnDestruct` synchronously
 *      snapshots the live content tree (before `Container` evacuates it) and
 *      fire-and-forgets the persist. Durable triggers (the residency sweep,
 *      logout, autosave, reload) `await` a full capture; this is the
 *      non-sweep-destruct safety net.
 *   2. **Declarative born-with seed** — a host declares its starting contents
 *      as data (`props:` and `cast:` in its template, the same fields a
 *      non-persistent container uses), and the establishing context lays them
 *      down EXACTLY ONCE via {@link Persistable.seedBornWith} on the no-record
 *      branch, then captures. Thereafter the record is authoritative for the
 *      props and the seed never re-runs (the cast is transient — conserved
 *      and re-seeded on every restore via {@link Persistable.reseedCast}).
 *      The `applyProps`/`applyCast` hydration hooks only *retain* the specs —
 *      a persistable host is a bare shell at hydration (its key isn't set yet,
 *      so a `hasRecord` gate can't tell seed from restore), so the keyed
 *      holder drives the seed after stamping the key. This keeps born-with
 *      content as author-editable DATA rather than imperative code.
 *   3. **Materialize-on-register** — `onCreate` loads and restores every
 *      record scoped to this host after the shell is cloned.
 *
 * See [docs/subsystems/persistence.md] and
 * [docs/requirements/persistence-spine-requirements.md].
 */

import { KeyedHosts } from './KeyedHosts';
import type { MixinConstructor } from "../mixin";
import type { Stuff, EvictionContext } from "../stuff/Stuff";
import type { VetoResult } from "../errors";
import type { CastSpec, Staged } from "../stuff/Staged";
import type { PropSpec } from "../stuff/Props";
import type { Container } from "../spatial/Container";
import type { Containable } from "../spatial/Containable";
import { Mixins } from "../mixin";
import { MixinApi, type AnyConstructor } from "../../api/mixin";
import { StuffApi } from "../../api/stuff";
import { ContainmentApi } from "../../api/containment";
import { DiagnosticApi } from "../../api/diagnostics";
import { SecurityApi } from "../../api/security";

/** Public shape provided by PersistableMixin. */
export interface Persistable {
  /**
   * True once this host has been through its first
   * materialize/seed-then-persist gate. Read by the `applyProps` /
   * `applyCast` overrides so a re-materialize never re-seeds.
   */
  isPersistenceHost(): boolean;

  /**
   * Whether this host actually persists. Default `!markForRevert()` (a host
   * marked for revert writes nothing on the way out); a host overrides to
   * opt out per-instance (an Avatar returns `!isGuest` — a guest is throwaway
   * and writes nothing). Consulted by `onCreate` / `cleanupOnDestruct`
   * here and by `PersistableLogic.capture` / `materialize`, so the opt-out
   * holds across every trigger.
   *
   * @hook Override to gate persistence per-instance.
   */
  shouldPersist(): boolean;

  /**
   * Does this host ask to be **stood up without being asked for** — at
   * boot, and when its owner logs in — rather than the moment something
   * first needs it?
   *
   * The load half of residency (`canEvict` is the unload half). Nearly
   * everything in the game is lazy and reconciles on read, so an unloaded
   * thing still *ages*; what it cannot do is **emit** — wander, come to a
   * door, be fed by a neighbour, die in front of somebody. A host whose
   * brain must produce events while nobody is looking answers true, and
   * that is the only reason to.
   *
   * ⚠ Meaningful only on a good that is **stamped chattel with an explicit
   * persistence key** — the pin is stamped onto its `chattel` row at every
   * `place` write, and the residency pin roll reads that row, never a
   * kind scan. Default false: a chair does not pin; a named animal does.
   * Who may honour the pin (the owner's activity tier, the parcel's
   * allowance) is the eager-residency slate's; the roll admits every pin
   * today.
   *
   * @hook Override to opt a host into the residency pin roll.
   */
  pinsResidency(): boolean;

  /**
   * The explicit per-instance persistence key stashed at
   * materialize/capture. `null` for a host that has never been keyed (a
   * singleton whose owner derives from its scope). Reused by
   * capture-on-evict / autosave so a re-capture with no key writes back to
   * the same `(scope, key)` record. See {@link setPersistenceKey}.
   */
  getPersistenceKey(): string | null;

  /**
   * ⭐ **Does this host's record stand?** — the dormancy predicate (sweep-2
   * D6: eviction is not death). True when the host persists, or has been
   * keyed to a record (a host reverting to its record — a retire, an evicted
   * body — still has one). An unload of such a host is DORMANCY: its record
   * holds it and its contents, and it comes back. False for a guest or any
   * host that never established a record: its unload is its end.
   *
   * Asked by a container's teardown (do its contents go with it?) and by the
   * tracked-collection layer's unload funnel (does a relation tracker keep it?).
   */
  hasStandingRecord(): boolean;

  /**
   * Does this host want a capture as the process ends?
   *
   * ⭐ The knowledge belongs here, not to the bootstrapper. A host with
   * no persistence key says no — it never established one, so there is
   * nothing to write. Every other host says yes, a connected body
   * included: at shutdown nothing awaits a logout, so a body the sweep
   * skipped came back from its last periodic save (db-performance D9).
   *
   * A PREDICATE, not a registry. The set of hosts wanting a shutdown
   * capture is derivable from the hosts themselves, so nothing caches
   * it: `world:[mixin.PersistableMixin]` at shutdown, filtered by this.
   */
  capturesAtShutdown(): boolean;

  /**
   * Stash the explicit per-instance persistence key (the record `owner`).
   * Written by `PersistableLogic` when a keyed capture/materialize resolves
   * a key; read back on a keyless re-capture.
   *
   * `explicit` (default true) records the key's **provenance**: an
   * establishing context supplying a real per-instance key (a leased dorm
   * room's unit parcel, a cultivated plant's uuid) means "this host is one
   * of many". `PersistableLogic` passes `false` for the scope-derived
   * owner it stashes on a keyless capture — that value is a singleton's
   * self/parcel owner, not a multi-instance key. See
   * {@link isPersistenceKeyExplicit}.
   */
  setPersistenceKey(key: string, explicit?: boolean): void;

  /**
   * Whether this host's stashed key was supplied by an establishing
   * context rather than derived from its scope — i.e. whether the host is
   * **multi-instance**. Sticky once true. The nested-host capture reads it
   * to decide between a `{ref, key}` entry (clone a fresh keyed shell per
   * sibling) and a bare `{ref}` (the singleton dedup), so a singleton's
   * derived owner never turns its ref into a keyed one.
   */
  isPersistenceKeyExplicit(): boolean;

  /**
   * Mark this live host for revert on its next destruct — its
   * `shouldPersist()` goes false, so no capture writes its record again.
   * Used by an end-lease path to tear down a live instance without
   * re-writing the record it is about to delete, by a death, and by
   * `PersistableApi.retire` once its snapshot is taken. A general spine seam
   * (not dorm code).
   */
  markForRevert(): void;

  /**
   * ⭐ The restore latch (money-sweep D8): called as a record is restored
   * onto this instance, or its born-with contents seeded. Throws when it has
   * been called before — a second restore onto a live instance clones the
   * record's contents on top of what it holds, coin included. Nothing clears
   * it: a host that sleeps is a new instance when it wakes.
   */
  latchRestore(): void;

  /**
   * Lay down the host's declared born-with contents (its template's
   * `props:`/`cast:` specs, retained at hydration) — cloning each into this
   * host exactly once. The establishing context calls this on the **no-record
   * branch only** (a fresh instance with no saved state), then captures the
   * first record; on the has-record branch it restores instead and never
   * calls this. A no-op when the host declares neither (e.g. an
   * Avatar, whose loadout is seeded imperatively). Replaces per-host bespoke
   * seed methods with author-editable data.
   */
  seedBornWith(): Promise<void>;

  /**
   * Re-seed this host's transient CAST. Capture skips `Behaved` occupants
   * (`ContainerMixin.captureSlice`'s third skip): cast commutes between
   * persistable rooms, so two rooms' records could each carry the same
   * NPC and the next boot would restore it twice — `expected singleton,
   * found 2`. A restored room therefore comes back troupe-less, and this
   * is the establishing half that puts the cast back: for each retained
   * `cast:` entry with **no live instance anywhere**, mint one and move
   * it in. Live cast is conserved — an instance standing in any room
   * (this one, the counter it commutes to) suppresses the re-mint.
   * Called by the materialize path after a successful restore; a no-op
   * when no `cast:` was declared.
   */
  reseedCast(): Promise<void>;

  /**
   * A keyed host's durable handle: `` `<row>#<key>` `` once an
   * establishing context has supplied a real per-instance key, and
   * otherwise whatever the rung below answers.
   *
   * See {@link Stuff.getDurableHandle} for the contract and why the two
   * durabilities are read by two different predicates.
   */
  getDurableHandle(): string | null;

  /**
   * The host's record has just been restored onto it — every persistent
   * field is back. Re-arm whatever ran on those fields before the process
   * ended (a craft under way re-starts its voyage).
   *
   * @hook Invoked by `PersistableLogic` after a record restore, once,
   *   after the fields, contents and placement are back. Not invoked on
   *   the no-record (seed) branch — there was nothing running. Chain
   *   `super.onRestored()`.
   */
  onRestored(): Promise<void>;

  /**
   * The keyed records this host OWNS — records that live and die with it
   * (a tract's marked fields, tracts build D26). A capture of the host
   * captures each after it; `markForRevert` marks each; an end-of-tenure
   * revert deletes each by its own key.
   *
   * @hook Default `[]`. A host that mints persistable fixtures of its own
   *   answers them, so nothing that walks holdings needs to know what
   *   they are.
   */
  dependentPersistables(): (Stuff & Persistable)[];

  /**
   * May this host be stood up ON ITS OWN by its `(row, key)` — by
   * `PersistableApi.standUpKeyed`? A room a warren
   * owns may not: minted alone it would stand outside its warren, and the
   * warren's next wake would mint a second copy under the same key.
   *
   * @hook Default `true`. A room only its warren stands up (a ship's hold,
   *   a holding's furnished room) answers `false`, and is refused there.
   */
  standsUpAlone(): boolean;

  /**
   * ⭐ The `cast:` line this body was minted for — `<host handle>/<part>`,
   * the keyed prop's own key shape — stamped by the staging walk on a
   * persistable cast clone. Transient: an unkept body is re-minted by its
   * line at every boot. A body that comes to keep itself (a stray that
   * becomes a kept animal) mints its key under it (`cast:<line>#<uuid>`),
   * so the pinned record says which line it stands in for, and that line
   * mints no second body beside it (organism-sleep finalize).
   */
  setCastLine(line: string): void;
  /** See {@link setCastLine}; `null` when it was minted by no cast line. */
  getCastLine(): string | null;
}

// mixin-order: outside StagedMixin -- applyProps, applyCast: this layer's answer stands over the inner one's
// mixin-order: outside HasInteractiveMixin -- canEvict: this layer wraps the inner one's
// mixin-order: outside EquanimityMixin, VoyagingMixin -- onRestored: this layer wraps the inner one's
// mixin-order: outside BehavedMixin, BondedMixin -- canEvict, onCreate: this layer wraps the inner one's
// mixin-order: outside ContainerMixin, WarrenMemberMixin -- cleanupOnDestruct: the framework walks this layer first; canEvict: this layer wraps the inner one's
// mixin-order: outside SingletonMixin -- getDurableHandle: this layer wraps the inner one's
// mixin-order: outside SlottedMixin -- cleanupOnDestruct: the framework walks this layer first
// mixin-order: outside ImprovableMixin -- _reverting: this layer's answer stands over the inner one's
// mixin-order: outside WorkingMixin -- onCreate: this layer wraps the inner one's
export function PersistableMixin<
  TBase extends MixinConstructor<Stuff & Partial<Staged>>,
>(Base: TBase) {
  return class PersistableMixin extends Base implements Persistable {
    static _mixinName = "PersistableMixin";

    /** Stashed explicit persistence key; null until first keyed op. */
    protected _persistenceKey: string | null = null;

    /** True once an establishing context supplied a real per-instance key
     * (never for a scope-derived owner). Transient — sticky within a life. */
    protected _persistenceKeyExplicit = false;

    /** Set true by `markForRevert()` — folds into `shouldPersist()`. */
    protected _reverting = false;

    /** Transient — set by {@link latchRestore}; this instance has been restored or seeded. */
    protected _restored = false;

    /**
     * Born-with specs retained from the `props`/`cast` hydration hooks
     * (transient — NOT persisted; re-populated on every clone/restore).
     * Props are laid down once by {@link seedBornWith} on the no-record
     * branch; cast is re-seeded on every restore by {@link reseedCast}.
     * Empty for a host that declares neither.
     */
    protected _bornWithProps: PropSpec[] = [];
    protected _bornWithCast: CastSpec[] = [];

    isPersistenceHost(): boolean {
      return true;
    }

    shouldPersist(): boolean {
      return !this._reverting;
    }

    getPersistenceKey(): string | null {
      return this._persistenceKey;
    }

    hasStandingRecord(): boolean {
      return this.shouldPersist() || this._persistenceKey !== null;
    }

    setPersistenceKey(key: string, explicit = true): void {
      this._persistenceKey = key;
      if (explicit) this._persistenceKeyExplicit = true;
      // ⭐ Filed under the pair, so "is it standing?" is a lookup, never a
      // scan of the row's instances.
      KeyedHosts.note(this as unknown as Stuff & Persistable, key);
    }

    capturesAtShutdown(): boolean {
      // Every established host — a connected body included
      // (db-performance D9). The exclusion this replaced said an Avatar
      // "captures at logout, on its own seam", but at shutdown nothing
      // awaits a logout: the sockets close and the process exits, so a
      // connected player came back from their last periodic save —
      // elsewhere, without what they had been handed since (the W0 drive:
      // thirty of thirty). A logout capture beside the sweep's is ordered
      // by the per-record write queue; each writes a whole snapshot.
      return this._persistenceKey !== null;
    }

    isPersistenceKeyExplicit(): boolean {
      return this._persistenceKeyExplicit;
    }

    /**
     * The keyed rung of the durable-handle contract
     * ({@link Stuff.getDurableHandle}): **row plus decoration**, joined
     * with `#`.
     *
     * ⭐ The row is the SUBSTANCE of a keyed instance's identity — it is
     * how you find the hydration content, the backing class and
     * everything else that matters about the thing; what the manager
     * contributes is decoration. So the join must keep them separable,
     * and a `/` join would not: it pretends the decoration is a path
     * segment and loses the row. (`smallholding.md`'s synthesized
     * `<lotExtent>/<leaf>` channel shipped that way and was deleted.)
     *
     * ⚠ Gated on `isPersistenceKeyExplicit()`, not on the key being
     * non-null. A keyless host gets a *scope-derived* owner stashed on
     * its first capture, so folding that in would give one room two
     * different handles either side of a capture it never asked for —
     * the same provenance distinction `placeIdOf` has always made.
     */
    getDurableHandle(): string | null {
      const self = this as unknown as Stuff;
      if (this.isPersistenceKeyExplicit()) {
        const row = self.getTemplatePath();
        const key = this.getPersistenceKey();
        if (row && key) return `${row}#${key}`;
      }
      return super.getDurableHandle();
    }

    pinsResidency(): boolean {
      return false;
    }

    /** See {@link Persistable.latchRestore}. Only inside the spine's restore. */
    latchRestore(): void {
      SecurityApi.assertWithin('latchRestore', ['/platform/idea/api/PersistableLogic#PersistableLogic']);
      if (this._restored) {
        const self = this as unknown as Stuff;
        throw new Error(
          `PersistableMixin: '${self.getDurableHandle() ?? self.getIdentityPath() ?? self.stuffId}' ` +
            `has already been restored — a second restore onto one instance would clone its ` +
            `record's contents on top of what it holds. Restore a fresh instance.`,
        );
      }
      this._restored = true;
    }

    markForRevert(): void {
      this._reverting = true;
      for (const dependent of this.dependentPersistables()) {
        dependent.markForRevert();
      }
    }

    /** See {@link Persistable.dependentPersistables}. Default: none. */
    dependentPersistables(): (Stuff & Persistable)[] {
      return [];
    }

    /** See {@link Persistable.standsUpAlone}. Default: yes. */
    standsUpAlone(): boolean {
      return true;
    }

    /** Transient — the cast line this body was minted for (see {@link Persistable.setCastLine}). */
    protected _castLine: string | null = null;

    /** See {@link Persistable.setCastLine}. */
    setCastLine(line: string): void {
      this._castLine = line;
    }

    /** See {@link Persistable.getCastLine}. */
    getCastLine(): string | null {
      return this._castLine;
    }

    /**
     * Residency veto — the persistable-host divergence. A plain
     * `Container` vetoes eviction while it holds contents (they'd be
     * lost); a persistable host does not, because its contents are
     * captured as it goes (the residency sweep culls it through
     * `PersistableApi.retire`, which snapshots and destructs in one tick). So this override simply falls through to `super` —
     * letting the *other* composed vetoes still apply (a live Avatar's
     * `HasInteractive`, a `WarrenMember`) — WITHOUT re-imposing the
     * contents-count veto. `ContainerMixin.canEvict` skips its own
     * contents veto for a persistable host (see Container.ts), so the
     * super-chain here reaches those other layers cleanly.
     */
    public canEvict(context: EvictionContext): VetoResult {
      return super.canEvict(context);
    }

    /**
     * A persistable host does not seed at *hydration* — it is a bare shell
     * here (its per-instance key isn't set yet, so a `hasRecord` gate can't
     * tell a first seed from a restore, and seeding now would double-seed on
     * every wake). So these overrides do NOT delegate to `StagedMixin`;
     * instead they **retain** the declared specs so the establishing context
     * can lay them down exactly once, keyed, via {@link seedBornWith} on the
     * no-record branch. The `props:`/`cast:` fields stay author-editable
     * DATA; only *when* they run moves to the keyed holder.
     */
    async applyProps(specs: PropSpec[]): Promise<void> {
      this._bornWithProps = Array.isArray(specs) ? specs.slice() : [];
    }

    /** See {@link applyProps} — the cast half of the same retention. */
    async applyCast(specs: CastSpec[]): Promise<void> {
      this._bornWithCast = Array.isArray(specs) ? specs.slice() : [];
    }

    /**
     * Lay down the retained born-with specs — cloning each into this host —
     * by delegating to the inner `StagedMixin` appliers (`super`). Called
     * by the establishing context on the no-record branch only. A no-op when
     * neither `props:` nor `cast:` was declared (empty specs → nothing to
     * seed, and no `StagedMixin` need be composed).
     */
    async seedBornWith(): Promise<void> {
      // Present at runtime whenever specs were retained (specs only arrive
      // via the applier when `props`/`cast` are instruction fields, i.e.
      // the host composes StagedMixin below). The `?.` guards the
      // vacuous case.
      if (this._bornWithProps.length > 0) {
        await super.applyProps?.(this._bornWithProps);
      }
      if (this._bornWithCast.length > 0) {
        await super.applyCast?.(this._bornWithCast);
      }
    }

    /**
     * See {@link Persistable.reseedCast}. The designation is declared
     * (`cast:`), so there is nothing to resolve — walk the retained cast
     * list, skip anything with a live instance anywhere (conserved), mint
     * the rest.
     */
    async reseedCast(): Promise<void> {
      if (this._bornWithCast.length === 0) return;
      const self = this as unknown as Stuff;
      if (!MixinApi.isContainer(self)) return;
      for (const path of this._bornWithCast) {
        if (typeof path !== 'string' || path.length === 0) continue;
        try {
          // Live cast is conserved: an instance anywhere suppresses the
          // re-mint — a hand captured mid-commute at the counter is still
          // the one hand.
          if (StuffApi.findAllByTemplatePath(path).length > 0) continue;
          const npc = await StuffApi.clone<Stuff & Containable>(path);
          ContainmentApi.move(npc, self as unknown as Stuff & Container);
        } catch (err) {
          console.warn(
            `Persistable.reseedCast: could not re-seed '${path}':`,
            err,
          );
        }
      }
    }

    /** See {@link Persistable.onRestored}; chains to a composed layer's own. */
    async onRestored(): Promise<void> {
      const inner = (super.onRestored as unknown as (() => Promise<void>) | undefined);
      if (typeof inner === 'function') await inner.call(this);
    }

    /**
     * `onCreate` **no longer auto-drives persistence** (D1). The mixin
     * provides capture/restore; the **establishing context decides when and
     * with what key** — Avatar drives an explicit keyed materialize/capture
     * at login (`obj/Avatar.ts`), and `DormWarren.admit` drives a keyed
     * restore-or-seed per unit. So this override only preserves the chain.
     *
     * `super.onCreate` is a plain chain — the hook bottoms out on a
     * terminal no-op on `Stuff`, so every host has one.
     */
    async onCreate(context?: unknown): Promise<void> {
      await super.onCreate(context);
    }

    /**
     * ⭐ There is no capture-on-destruct backstop (money-sweep D8). A
     * fire-and-forget capture from here could never write: it awaits before
     * its snapshot, and by then the host is destroyed. A host leaves on its
     * record through `PersistableApi.retire`, which snapshots and destructs
     * in one tick. A host that still PERSISTS (it has a record and is not
     * reverting) and is destructed any other way has left whatever changed
     * since its last capture behind — that is a bug, so it is said loudly,
     * naming the caller.
     */
    static cleanupOnDestruct(stuff: Stuff): void {
      if (!MixinApi.isPersistable(stuff)) return;
      if (!stuff.shouldPersist() || stuff.getPersistenceKey() === null) return;
      const where = stuff.getDurableHandle() ?? stuff.getIdentityPath() ?? stuff.stuffId;
      const caller = callerOfDestruct();
      const message =
        `a kept host '${where}' was destructed without being retired (caller: ${caller}) — ` +
        `what changed since its last capture is lost; take it out with PersistableApi.retire`;
      console.error(`PersistableMixin: ${message}`);
      void DiagnosticApi.record({ path: where, severity: 'error', channel: 'persistence', message })
        .catch((err: unknown) => console.error('PersistableMixin: recording the diagnostic failed:', err));
    }

  };
}

/**
 * The first frame of the current stack outside the destruct machinery —
 * who destructed a kept host without retiring it.
 */
function callerOfDestruct(): string {
  const frames = (new Error().stack ?? '').split('\n').slice(1).map((l) => l.trim());
  const machinery = /(api[\\/]stuff|api[\\/]execution-context|lib[\\/]stuff[\\/]Stuff\.ts|lib[\\/]mixin\.ts|Persistable\.ts|lib[\\/]security|api[\\/]security|api[\\/]proxy|node:internal|node_modules)/;
  return frames.find((f) => !machinery.test(f))?.replace(/^at /, '') ?? 'unknown';
}
