/**
 * TrackedApi — ⭐⭐ **the tracked-collection layer**: a narrow answer about the
 * world is TRACKED as the world changes, never rebuilt by walking it when
 * somebody asks (sweep-2; `docs/subsystems/tracked-collections.md`).
 *
 * The owner, 2026-12-24: *"if there's collections of stuff or data
 * structures we iterate over … whenever they're needed, we should just be
 * tracking such collections as objects are created and destroyed or mutated
 * and everything needs to report to some caching layer that's maintaining
 * these collections."*
 *
 * ⚠ Not `DocumentApi.fileKept` / `listKept` / `findKept`: those mean *a
 * document a kind's keeper files*. A **tracker** here is a collection the
 * layer maintains, declared by the class that answers the read.
 *
 * ## The shape
 *
 * A class that answers a narrow read declares it once, as a
 * `static readonly` {@link TrackedDeclaration}, and reads it through this
 * Api. The declaration names its **storage** (`index` — members under keys;
 * `values` — one value per key), its
 * **feed** (how it hears a change) and its **lifetime**:
 *
 * - `derived` — members are live Stuff composing `from`; the layer asks
 *   `keysOf(member)` again whenever the member is created, restored, moved
 *   or reports a change of a field the rule `reads` (`touch`).
 * - `written` — the act that changes the relation writes the entry
 *   (`set` / `drop`).
 * - `rows` — derived from content under `under`; a row written there marks
 *   the tracker stale and its next read rebuilds.
 * - `live` members leave when they unload; `relation` members are identity
 *   paths, and an unload whose body is dormant (its record stands) is not a
 *   change: eviction is not death (D6).
 *
 * Every declaration carries `rebuild()` — the one sanctioned full walk, run
 * at the first read, after the registry reloads, after a `rows` write, and
 * by `auditNamed`.
 *
 * ## The tiers (the `AccessApi` shape, P19)
 *
 * `TrackedApi` (this, non-HMR) → `TrackedLogic` at `/platform/idea/api/tracked`
 * (stateless, hot-reloadable) → `TrackedRegistry` at
 * `/platform/idea/registry/TrackedRegistry` (every tracker's storage, so a logic
 * reload keeps it; a registry reload starts empty and each tracker rebuilds
 * on its next read). Enrollment is lazy, on first read: no boot entry.
 *
 * ## The funnels (the closed list of callers of `touch` / `forget` / `rowWritten`)
 *
 * The tail of every create path in `StuffApi`, `PersistableLogic` after
 * `onRestored`, `TemplateLogic.restoreFromTemplate`,
 * `ContainableMixin.setContainer`, `StuffApi.unregister`, `DomainHook`
 * (every template row write) and `DocumentLogic`'s save and delete. A
 * method that writes a field a `derived` declaration `reads` calls
 * `touch(this)` — `lint:set-scans` fails the method that does not (D5).
 *
 * ## Whose a tracker is (D207)
 *
 * A tracker belongs to the class that DECLARES it — the one that carries the
 * declaration as a static — and only that class may present it first. Who may
 * read or write is the owner's declaration as enrolled, never the object the
 * caller holds, so a made-up declaration with a tracker's name opens nothing.
 * Only the kernel's and a shipped pack's classes may track a collection, and
 * `eval` does not bind this Api at all.
 *
 * ⚠ The layer is called directly, never through `EventApi` (D4): an event
 * is delivered on a microtask and would leave a stale read in the same turn.
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { ExecutionContextApi } from './execution-context';
import { ModuleApi } from './module';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityError } from '../lib/security/errors';
import {
  SecurityPolicies,
  type SecurityPolicy,
} from '../lib/security/SecurityPolicies';
import type { Stuff } from '../lib/stuff/Stuff';
import { TrackedLogic } from '../platform/idea/api/TrackedLogic';
import { TRACKED_MARK, type TrackedMarked } from '../lib/collections/TrackedMark';
import { fileURLToPath } from 'url';

/** How a tracker hears that its answer changed. */
export type TrackedFeed =
  | {
      readonly kind: 'derived';
      /** The mixin name (`Mixins.X`) every member composes. */
      readonly from: string;
      /**
       * The `MixinClass.field` names the rule reads — each writer of one
       * calls `TrackedApi.touch(this)`, held by `lint:set-scans` (D5).
       */
      readonly reads: readonly string[];
      /**
       * The keys `member` sits under — synchronous, and reading only the
       * member's own state (or another tracker). An empty list: not a
       * member. Evaluated across the circle boundary (D7).
       */
      keysOf(member: Stuff): readonly string[];
    }
  | { readonly kind: 'written' }
  | {
      readonly kind: 'rows';
      /** Path prefixes: a TEMPLATE row written or deleted under one stales it. */
      readonly under: readonly string[];
      /**
       * A BRANCH under any root (`'/idea/grid'`): a write whose path holds
       * these segments, in a run, anywhere, stales it — how a roster found
       * by path infix (`Template.findByPathInfix`) is kept without a list
       * of roots. Template rows, as `under`.
       */
      readonly within?: readonly string[];
      /**
       * Document KINDS: a stored document of one of them written, deleted,
       * installed or wiped, at any path, stales it. ⭐ The one way a document
       * is heard (sweep-2 D215): an install knows the kind it changed and not
       * always a path, and a tracker of rows under `/` heard every map a player
       * walked.
       */
      readonly kinds?: readonly string[];
    };

/**
 * One entry a `rebuild` answers. `index`: a member and its keys (a
 * `derived` tracker answers the member alone; the layer asks `keysOf`).
 * `values`: a key and its value.
 */
export type TrackedEntry<M = unknown, V = unknown> =
  | { readonly member: M; readonly keys?: readonly string[] }
  | { readonly key: string; readonly value: V };

/** What a `rebuild` answers: every entry the tracker should hold. */
export type TrackedEntries<M = unknown, V = unknown> = Iterable<TrackedEntry<M, V>>;

/**
 * ⭐ A tracked collection, declared by the class that answers the read — a
 * `static readonly` on it (`static fieldMeta`'s precedent: a declared
 * static the framework reads).
 */
export interface TrackedDeclaration<M = unknown, V = unknown> {
  /** Unique across the layer, dotted by owner: `'player.online'`. */
  readonly name: string;
  readonly storage: 'index' | 'values';
  readonly feed: TrackedFeed;
  readonly lifetime: 'live' | 'relation';
  /** The one sanctioned full walk — every entry, from the source of truth. */
  rebuild(): TrackedEntries<M, V> | Promise<TrackedEntries<M, V>>;
  /**
   * Who may read it — a synchronous policy about WHO is calling (`FromModule`,
   * `FromClass`), asked by the layer of the declaration as its owner enrolled it.
   */
  readonly readers: SecurityPolicy;
  /** Who may `set` / `drop` (a `written` tracker; absent → nobody). */
  readonly writers?: SecurityPolicy;
}

/** A recount of one tracker against its source (`auditNamed`). */
export interface TrackedAudit {
  readonly name: string;
  /** Entries the tracker holds. */
  readonly tracked: number;
  /** Entries a fresh rebuild finds. */
  readonly recounted: number;
  /** Up to twenty entries the rebuild finds that the tracker lacks or holds differently. */
  readonly missing: readonly string[];
  /**
   * How many entries the tracker holds that the rebuild does not find —
   * a count, not a list: naming them would enumerate the tracker.
   */
  readonly extra: number;
  /** Reads answered since the tracker was enrolled, and the largest answer. */
  readonly reads: { readonly calls: number; readonly maxReturned: number };
}

const LOGIC_PATH = '/platform/idea/api/tracked';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/TrackedLogic', import.meta.url)
);

/** Resolve the HMR-able TrackedLogic singleton (sync). */
function logic(): TrackedLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'TrackedLogic') as typeof TrackedLogic | null) ??
        TrackedLogic)()
  );
}

/**
 * ⭐ The funnels' fast path: may this report be skipped? Only when the
 * member's class carries a mark the registry still vouches for, saying it
 * feeds nothing (`TrackedMark`). One property read on the class.
 */
function quiet(member: Stuff): boolean {
  const ctor = (member as object).constructor;
  return (ctor as TrackedMarked)[TRACKED_MARK]?.quietFor(ctor) === true;
}

/** Is `member` not (yet) in the registry? Its create reports it once it is. */
function isUnregistered(member: unknown): boolean {
  const id = (member as { stuffId?: unknown } | undefined)?.stuffId;
  return typeof id === 'string' && StuffApi.findById(id) === undefined;
}

/**
 * Some object is calling. ⚠ WHICH is the layer's question, not this gate's: it
 * takes the caller here and asks the `readers` or `writers` of the declaration
 * as its owner enrolled it ({@link TrackedDeclaration}, D207) — asking them of the
 * declaration in the caller's hand admitted whoever wrote one.
 */
const SomebodyCalling = SecurityPolicies.Custom((caller) => caller !== null, 'TrackedDeclaration.caller');

/**
 * `touch` is a member reporting itself (the move funnel, a declared field's
 * writer, the restore — which reports the host as itself), or a lifecycle
 * funnel reporting it: the create tails (`StuffApi`) and the go-live re-apply
 * (`TemplateLogic`).
 */
const TouchCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.Custom((caller, _t, _m, args) => caller !== null && caller === (args ?? [])[0], 'Self'),
  SecurityPolicies.SelfSubject(0),
  SecurityPolicies.FromModule('/api/stuff#StuffApi'),
  SecurityPolicies.FromTemplate('/platform/idea/api/template'),
  // A thing still being made (a constructor, or a factory setting its fields)
  // is not in the world yet: nobody's member, and `touch` answers nothing.
  SecurityPolicies.Custom((_c, _t, _m, args) => isUnregistered((args ?? [])[0]), 'Newborn'),
);

/**
 * Whoever changes stored documents: their store, and the nightly wipe and an
 * install, which change them past it. The test harness files a document the
 * same way (`forceDocument`), so what is tracked hears of that one too (#465).
 */
const DocumentWriters = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/DocumentLogic#DocumentLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/RecordLogic#RecordLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/PackLogic#PackLogic'),
);

export class TrackedApi {
  /**
   * The members under `key` (default `''`, the whole set) — a live,
   * read-only view. A tracker read before its first rebuild rebuilds; one
   * whose rebuild is asynchronous throws until `ready` has settled it.
   */
  @CallSecurity(SomebodyCalling)
  public static members<M>(decl: TrackedDeclaration<M>, key = ''): ReadonlySet<M> {
    return logic().members(ExecutionContextApi.getCaller(), decl, key) as ReadonlySet<M>;
  }

  /** How many members sit under `key` (default `''`). */
  @CallSecurity(SomebodyCalling)
  public static countOf(decl: TrackedDeclaration, key = ''): number {
    return logic().countOf(ExecutionContextApi.getCaller(), decl, key);
  }

  /** Is `member` under `key`? (A `relation` tracker's member is an identity path.) */
  @CallSecurity(SomebodyCalling)
  public static has<M>(decl: TrackedDeclaration<M>, key: string, member: M): boolean {
    return logic().has(ExecutionContextApi.getCaller(), decl, key, member);
  }

  /** A `values` tracker's value for `key`, or `undefined`. */
  @CallSecurity(SomebodyCalling)
  public static value<V>(decl: TrackedDeclaration<unknown, V>, key: string): V | undefined {
    return logic().value(ExecutionContextApi.getCaller(), decl, key) as V | undefined;
  }

  /**
   * Settle a tracker whose rebuild is asynchronous, so its synchronous reads
   * answer. Resolves at once when it already stands.
   */
  @CallSecurity(SomebodyCalling)
  public static ready(decl: TrackedDeclaration): Promise<void> {
    return logic().ready(ExecutionContextApi.getCaller(), decl);
  }

  /**
   * ⭐ A `values` tracker's value for `key` once the tracker stands, or
   * `undefined` — `ready` and `value` as one read. A `rows` tracker can go
   * cold again between the two, and a reader that must never act on a stale
   * or a refused answer (who holds a seat) asks this.
   */
  @CallSecurity(SomebodyCalling)
  public static settled<V>(decl: TrackedDeclaration<unknown, V>, key: string): Promise<V | undefined> {
    return logic().settled(ExecutionContextApi.getCaller(), decl, key) as Promise<V | undefined>;
  }

  /**
   * A `written` tracker's entry, written by the act that changed it: an
   * `index` member's keys (an empty list drops it), or a `values` key's
   * value. ⚠ The act changes its source of
   * truth FIRST: a tracker not yet built ignores the write, because its
   * first read rebuilds from that source.
   */
  @CallSecurity(SomebodyCalling)
  public static set<M, V>(
    decl: TrackedDeclaration<M, V>,
    member: M,
    to: readonly string[] | V
  ): void {
    logic().set(ExecutionContextApi.getCaller(), decl, member, to);
  }

  /** Take `member` (a `values` tracker: the key) out of a `written` tracker. */
  @CallSecurity(SomebodyCalling)
  public static drop<M>(decl: TrackedDeclaration<M>, member: M): void {
    logic().drop(ExecutionContextApi.getCaller(), decl, member);
  }

  /**
   * ⭐ **`touch(this)`: something about me that a tracked answer depends on just changed;
   * work out again where I belong.** Call it after the write; it changes nothing else.
   *
   * Called by the lifecycle funnels too, with the member itself. A class no
   * declaration draws from costs one lookup.
   */
  @CallSecurity(TouchCallers)
  public static touch(member: Stuff): void {
    if (quiet(member) || isUnregistered(member)) return;
    logic().report(member);
  }

  /**
   * ⭐ **This member unregistered.** `dormant`: it was persistable with a
   * record that stands, so a `relation` tracker keeps its identity (D6).
   */
  @CallSecurity(SecurityPolicies.FromModule('/api/stuff#StuffApi'))
  public static forget(member: Stuff, dormant: boolean): void {
    if (quiet(member)) return;
    logic().forget(member, dormant);
  }

  /** A template row at `path` was written or deleted. */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/hooks/DomainHook'))
  public static rowWritten(path: string): void {
    logic().rowWritten(path);
  }

  /** A stored document of `kind` was written, deleted, installed or wiped, wherever it lies. */
  @CallSecurity(DocumentWriters)
  public static kindWritten(kind: string): void {
    logic().kindWritten(kind);
  }

  /**
   * The nightly wipe took the bodies' records: nobody unloaded has one that
   * stands, so a tracker of relations forgets them (sweep-2 D213).
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/RecordLogic#RecordLogic'))
  public static recordsTaken(): void {
    logic().recordsTaken();
  }

  /**
   * Run one of a pack's own declared functions as the class that declared it —
   * the layer's one use of a frame of its own (D207), taken here because only
   * the Api tier may push one. ⭐ A shipped pack's class and nothing else: the
   * frame says who is calling, so anything it took it would speak for.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/TrackedLogic#TrackedLogic'))
  public static asDeclarer<T>(declarer: object, fn: 'rebuild' | 'keysOf', run: () => T): T {
    const module = ModuleApi.lookup(declarer);
    if (module === null || !ModuleApi.packSources().some(({ root }) => module.startsWith(`${root}/`))) {
      throw new SecurityError(`TrackedApi.asDeclarer: only a shipped pack's class declares, not ${module ?? 'this object'}`, {
        methodName: 'asDeclarer',
        policyName: 'TrackedDeclaration.owner',
      });
    }
    return ExecutionContextApi.run(TrackedApi, declarer, fn, undefined, run);
  }

  /**
   * Recount the tracker called `name` against a fresh rebuild — the soak's
   * end-of-week check that every tracker is fed (sweep-2 PG4), which names each shipped tracker itself: nothing lists them (D21).
   * `null` when nobody has read it since the boot, so it keeps nothing yet.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'))
  public static auditNamed(name: string): Promise<TrackedAudit | null> {
    return logic().auditNamed(name);
  }
}

SecurityApi.decorateApiClass(TrackedApi);
