/**
 * PersistableApi — the capture / materialize surface for the **persistence
 * spine**: the universal substrate by which any persistence *host* (an
 * avatar, an authored room, a unique host chest) serializes its own runtime
 * state so that property, inventory, and room contents survive residency
 * eviction, logout, and reload.
 *
 * Thin, security-gated forwarding shell: the real capture/restore logic
 * lives in the hot-reloadable {@link PersistableLogic} singleton at
 * `/platform/idea/api/persistable`, reached synchronously via `StuffApi.singletonSync`.
 *
 * The governing constraint is security: hydration bypasses the `setFoo()`
 * call-security gates, so persistence routes capture/restore **through** the
 * gated setter surface and reconstitutes items **through** the gated
 * `StuffApi.clone` path (never raw field injection), executed **as the
 * owning principal** — see [docs/subsystems/persistence.md] and
 * [docs/subsystems/call-security.md]. The record store (`holder_snapshots`)
 * has **no player-facing write path**: it is written only by
 * `PersistableLogic`, reachable only through these gated methods.
 *
 * Distinct from `PersistApi` (`api/persist.ts`, the raw `PersistenceManager`
 * chokepoint) — this Api is the self-serialization substrate, not the
 * low-level data layer.
 */

import type { Stuff } from "../lib/stuff/Stuff";
import { StuffApi } from "./stuff";
import { HotReloadApi } from "./hot-reload";
import {
  PersistableLogic,
  type ShutdownCaptureReport,
  type RetireOptions,
  type SnapshotCensus,
  type CensusRecord,
} from "../platform/idea/api/PersistableLogic";
import { fileURLToPath } from "url";
import { SecurityApi } from './security';
import { ExecutionContextApi } from './execution-context';
import { CallSecurity, TestOnly } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { Mixins } from '../lib/mixin';
import { MixinApi } from './mixin';
import type { MixinSlice, HostPlacement } from "../lib/persistence/PersistenceSlice";

/** {@link PersistableApi.storedViewOf}'s answer: the asked fields, in order, and the captured place. */
export interface StoredView {
  fields: unknown[];
  place: HostPlacement | null;
}

const LOGIC_PATH = "/platform/idea/api/persistable";
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL("../platform/idea/api/PersistableLogic", import.meta.url),
);

export type { ShutdownCaptureReport, RetireOptions, SnapshotCensus, CensusRecord };

/** Resolve the HMR-able PersistableLogic singleton (sync). */
function logic(): PersistableLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        "PersistableLogic",
      ) as typeof PersistableLogic | null) ?? PersistableLogic)(),
  );
}

/**
 * Who takes a kept host out of the world on its record — the ways a kept
 * host leaves, and nothing else: a body signing out, a warren taking a
 * member or a holding down (its own teardown, a reap, a sleep — a pack's
 * warren included), the residency sweep culling the cold tail.
 */
const RetireCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/lib/character/Avatar', { includeSubclasses: true }),
  SecurityPolicies.FromModule('/lib/place/Warren#Warren', { includeSubclasses: true }),
  SecurityPolicies.FromModule('/platform/idea/api/ResidencyLogic#ResidencyLogic'),
);

export class PersistableApi {
  /**
   * Capture `host`'s current runtime state into its {@link
   * PersistedRecord}. Synchronous read of the live tree before the first
   * `await` (the snapshot-before-yield invariant), then an upsert keyed on
   * `(scope = host.templatePath, owner)`. Idempotent — a later capture
   * overwrites the record with the newer full snapshot.
   *
   * `key` is the explicit **record owner** (the multi-instance key — a leased
   * dorm room's unit parcel). Supplied by the establishing context; when
   * omitted the owner falls back to the host's stashed key, then to the
   * scope-derived owner (the singleton / self-owned Avatar path — unchanged).
   * A resolved key is stashed on the host so a later keyless re-capture (the
   * residency sweep / autosave) writes back to the same `(scope, key)` record.
   */
  static capture(host: Stuff, key?: string): Promise<void> {
    ExecutionContextApi.wouldWrite(`capture ${host.stuffId}`);
    return logic().capture(host, key);
  }

  /**
   * ⭐⭐ **Take a host out of the world on its record** (money-sweep D8) —
   * the one way a kept host leaves: sign-out, the residency sweep.
   *
   * Warms the marshallers (the only await), then in ONE synchronous block
   * snapshots the host and every record it owns and destructs it; then
   * awaits the writes. Nothing can move between the snapshot and the
   * destruct, so the record holds exactly what left. `opts.key` is the
   * record's key, as {@link capture} takes it; `opts.unless` is asked
   * inside the block and stands the retirement down when it answers true
   * (a login claimed the body meanwhile). Resolves `false` when nothing was
   * done. A write the store refuses is reported where it is written and
   * rethrown; the host is gone, its last good record stands.
   *
   * Any OTHER destruct of a host that still persists writes a diagnostic
   * naming its caller — there is no capture-on-destruct backstop.
   */
  @CallSecurity(RetireCallers)
  static retire(host: Stuff, opts?: RetireOptions): Promise<boolean> {
    ExecutionContextApi.wouldWrite(`retire ${host.stuffId}`);
    return logic().retire(host, opts);
  }

  /**
   * ⭐ Coin moved between `from` and `to` (the containers it left and
   * entered): queue the captures of the hosts that keep each end — the
   * giving host's first, the receiving host's after it, coalesced per host
   * (money-sweep D8). A crash between them loses the coin, never doubles
   * it. Asked by the movement primitive alone.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/ContainmentLogic#ContainmentLogic'))
  static captureValueMove(from: Stuff, to: Stuff): void {
    logic().captureValueMove(from, to);
  }

  /**
   * Capture every live host that wants a shutdown capture, each asked for
   * itself — prepared a few at a time and written in batches as they are
   * ready, so a stop killed at its grace has kept every batch already
   * written. Returns what was saved, what failed (logged and skipped,
   * never fatal at process exit) and how long it took.
   *
   * ⭐ Asked, not remembered: who wants one is `PersistableMixin`'s
   * knowledge.
   */
  static captureAtShutdown(): Promise<ShutdownCaptureReport> {
    return logic().captureAtShutdown();
  }

  /**
   * ⭐⭐ Every record, read so that the reader can PROVE it read them all
   * (money-sweep D9, the boot audit): the scan beside the collection's own
   * count, residency by `(scope, owner)` asked in the reader's own tick,
   * and whether any restore, snapshot or delete moved under the read. The
   * audit's one caller.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/BankingLogic#BankingLogic'))
  static snapshotCensus(): Promise<SnapshotCensus> {
    return logic().snapshotCensus();
  }

  /**
   * ⭐ Every pinned record — `(scope, key)` of each host the residency pin
   * roll stands up at boot (persistence-model N8: a kept animal). Reads the
   * partial index, sized by the number of pins and nothing else.
   */
  static pinned(): Promise<Array<{ scope: string; key: string }>> {
    return logic().pinned();
  }

  /**
   * ⭐ Let `rider` ride `host`'s record under `name` (persistence-model D4):
   * a thing with no record of its own — a holding's building, a building
   * on its first kept room — whose state nests in the kept host's record.
   * If the host's record already restored a state for `name`, the rider
   * takes it now. A capture of the rider's host (or `captureHostOf(rider)`)
   * writes it. The host must keep a record.
   */
  static adoptRider(host: Stuff, name: string, rider: Stuff): Promise<void> {
    return logic().adoptRider(host, name, rider);
  }

  /**
   * ⭐ Refuse every write of the records scoped `scope` (`on`), or stop
   * refusing — the staged twin of a save the database turned down
   * (persistence-model D10).
   */
  @TestOnly('Nothing in the game makes the records refuse a save.')
  static refuseSavesOf(scope: string, on: boolean): void {
    logic().refuseSavesOf(scope, on);
  }

  /**
   * ⭐ Capture `hosts` and write them as ONE batch, as the shutdown sweep
   * does — so a drive sees a refused record fail alone in its batch.
   */
  @TestOnly('The shutdown sweep batches its writes; nothing else asks for a batch.')
  static captureBatch(hosts: readonly Stuff[]): Promise<ShutdownCaptureReport & { refused: string[] }> {
    return logic().captureBatch(hosts);
  }

  /**
   * Restore `host` from its {@link PersistedRecord}(s) — reconstituting the
   * captured content tree and worn gear onto the already-cloned shell, each
   * record restored **as its owner** (the principal). Atomic per record.
   *
   * With `key` (a multi-instance host) restores the single `(scope, key)`
   * record (a clean no-op if none — the first-provision seed drives instead)
   * and stashes the key. Without `key` (a singleton / Avatar) restores every
   * record scoped to the host — the legacy path.
   */
  static materialize(host: Stuff, key?: string): Promise<void> {
    return logic().materialize(host, key);
  }

  /**
   * Capture the persistence host **responsible for** `stuff`, after a
   * mutating act on it: `stuff` itself when it is a host (a watered
   * plant), else the nearest persistable containment ancestor (the dorm
   * room a chest sits in), captured under its own stashed key. A clean
   * no-op when no host is found — the thing lives in transient space —
   * and hop-capped against a containment cycle. The event-driven capture
   * every husbandry-family phase reuses; see
   * [docs/subsystems/persistence.md].
   */
  static captureHostOf(stuff: Stuff): Promise<void> {
    return logic().captureHostOf(stuff);
  }

  /**
   * **The keyed-holder ground pattern.** Key `host` to `key`, then either
   * restore its `(scope, key)` record or lay down its born-with fixtures
   * and capture them. The scope is the host's own `templatePath`, derived
   * exactly as {@link PersistableApi.capture} derives it.
   *
   * This is the decision every multi-instance holder makes — a
   * `DormWarren` per leased unit, a smallholding per titled lot. It lives
   * here because the alternative is each holder hand-rolling the same six
   * lines and getting the branch subtly wrong: capturing on the restore
   * path, re-seeding a room that already had contents, or forgetting to
   * stash the key so the next keyless re-capture writes a second record.
   *
   * Returns `true` when an existing record was restored, `false` when the
   * host was seeded fresh — so a caller can tell a first provision from a
   * re-entry and wire exits, announce, or bill accordingly.
   *
   * ⭐ The caller PLACES the host: the place its record remembers is not
   * asked (`materialize` asks it, for somebody coming back by themselves).
   *
   * Throws when `host` does not compose `PersistableMixin`: that is a
   * programming error at the call site, not a user-reachable path.
   */
  static restoreOrSeed(host: Stuff, key: string): Promise<boolean> {
    return logic().restoreOrSeed(host, key);
  }

  /**
   * ⭐⭐ **Resolve-or-mint the host keyed `(scope, key)`.**
   *
   * Returns the instance already standing if there is one, and otherwise
   * clones a fresh shell and materializes its record — which restores its
   * own placement, so it comes back **where it was**, not where the
   * caller is.
   *
   * ⚠ Resolve-FIRST is the load-bearing half. A keyed host's identity is
   * the pair, so minting unconditionally would put two identical animals
   * in the world sharing one record and clobbering each other. Every
   * route that stands a keyed host up — an owner logging in, a room
   * materializing, a boot roll — has to ask this one question.
   *
   * `opts.zoneFrom` — the path a minted shell resolves its zone from, when
   * its row's own zone is not where it stands: a place a warren copies a
   * zone for (zone-instancing) joins that copy, never the row.
   */
  static standUpKeyed(
    scope: string,
    key: string,
    opts?: { zoneFrom?: string },
  ): Promise<Stuff | null> {
    return logic().standUpKeyed(scope, key, opts);
  }



  /**
   * The **room identity** an owned good's `place` names — a host's
   * persistence scope, plus its per-instance key when it has one. Many
   * leased units share one room template, so the scope alone would collapse
   * them into one place.
   */
  static placeIdOf(host: Stuff): string {
    return logic().placeIdOf(host);
  }



  /**
   * One field of one mixin as it stands on `scope`'s record, with nothing loaded;
   * `undefined` when no record carries it. The record is opaque to everybody but
   * this Api, so a question about someone who is not here is asked through it.
   */
  static storedField(scope: string, mixin: string, field: string): Promise<unknown> {
    return logic().storedField(scope, mixin, field);
  }

  /**
   * ⭐ Several fields of `scope`'s record and its captured place, in ONE read,
   * with nothing loaded (#303): the character-select roster describes a body
   * it has not stood up. Each ask is `[mixin, field]`; the answers come back
   * in the same order, `undefined` where no record carries one. `null` when
   * the scope has no record at all. Gated to the player logic's roster read,
   * its one caller.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/PlayerLogic#PlayerLogic'))
  static storedViewOf(
    scope: string,
    asks: ReadonlyArray<readonly [mixin: string, field: string]>,
  ): Promise<StoredView | null> {
    return logic().storedViewOf(scope, asks);
  }

  /**
   * ⭐ The one write with nothing loaded (mind D4): set the CURRENT level of
   * one reserve on the record of the caller's own person. A shade persists
   * nothing and stands for a person whose body is not loaded while they are
   * dead, so the meter it carried goes home this way. Only that entry's
   * level changes, read-modify-write inside the record's write queue, so a
   * capture landing at the same moment is never overwritten with stale
   * reserves. Gated to a bodiless mind writing its own person's equanimity.
   */
  @CallSecurity(SecurityPolicies.FromMixin(Mixins.Equanimity, {
    where: (caller, _target, _method, args) => {
      const c = caller as Stuff | null;
      if (!c || !MixinApi.isIncorporeal(c) || !MixinApi.isCitizen(c)) return false;
      return args[0] === `/platform/agent/Avatar/${c.getPlayerId()}` && args[1] === 'equanimity';
    },
  }))
  static storeReserveLevel(scope: string, key: string, current: number): Promise<void> {
    return logic().storeReserveLevel(scope, key, current);
  }

  /**
   * ⭐ How many instances of each of `templatePaths` the records of hosts
   * that are NOT loaded keep: a record scoped to the row
   * itself (a kept host of that row), and every captured good of the row
   * anywhere in a record's contents. A loaded host's record is skipped — its
   * contents are live, and asked live. One pass over `holder_snapshots`, in
   * pages, run only when a pack deletes rows. Paths no record keeps are
   * absent from the answer. Gated to the pack installer, its one caller:
   * only the spine reads a record's `state`.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/PackLogic#PackLogic'))
  static recordsCiting(templatePaths: readonly string[]): Promise<Map<string, number>> {
    return logic().recordsCiting(templatePaths);
  }

  /**
   * True when a record exists for `scope`. With `key`, tests the single
   * `(scope, key)` record (a multi-instance host); without, whether any
   * record is scoped to `scope` (the host's path).
   */
  static hasRecord(scope: string, key?: string): Promise<boolean> {
    return logic().hasRecord(scope, key);
  }

  /**
   * Account-deletion cascade — remove every record a principal owns
   * (`owner = <principal templatePath>`). Returns the count removed. The
   * containment tree reconstructs by following host references, so a
   * keyed delete over `owner` is the whole cascade.
   */
  static deleteAllFor(owner: string): Promise<number> {
    return logic().deleteAllFor(owner);
  }

  /* ── the fork/merge substrate (ForkableMixin — the spine's runtime
   *    sibling; no new facade per the one-Api-per-subsystem rule) ── */

  /**
   * Carry `source`'s offered runtime slices onto `fork` (permissive —
   * a slice travels if its layer offers one and the fork's layer
   * accepts it). Also runs the shadow follow pass: each shadow on
   * `source` whose `describeFork()` returns a factory is re-created by
   * the framework IN THE CALLER'S CONTEXT and attached to the fork,
   * and only to the fork. Runtime state only — never a persistence
   * route.
   */
  static async forkRuntimeState(
    source: Stuff,
    fork: Stuff
  ): Promise<void> {
    return logic().forkRuntimeState(source, fork);
  }

  /**
   * Merge a fork's offered slices back onto `source`, restricted to
   * `allowlist` (the consumer's policy — for the sandbox, epistemic
   * only). Slices outside the list are dropped; material state has no
   * merge path back.
   */
  static mergeRuntimeState(
    source: Stuff,
    fork: Stuff,
    allowlist: readonly string[]
  ): void {
    return logic().mergeRuntimeState(source, fork, allowlist);
  }
}

SecurityApi.decorateApiClass(PersistableApi);
