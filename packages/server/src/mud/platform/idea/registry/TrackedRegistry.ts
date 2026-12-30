/**
 * TrackedRegistry — ⭐ **where every tracker's storage lives** (the
 * tracked-collection layer, `docs/subsystems/tracked-collections.md`; sweep-2 N3).
 *
 * The state half of `TrackedApi` → `TrackedLogic` → `TrackedRegistry` (the
 * `AccessRegistry` shape, P19): a logic singleton is stateless by
 * construction, so `dest` reloads it and finds every tracker here intact; a
 * reload of THIS file starts empty, and each tracker rebuilds on its next read
 * (D3) — refused once a tracker has been read from the records, whose
 * synchronous readers would throw meanwhile (D107). Created lazily by `TrackedLogic` (`StuffApi.singletonSync`) — no boot
 * entry. Every method is gated to the logic singleton.
 *
 * ⭐ **A tracker belongs to the class that declares it** (sweep-2 D207): it is
 * filed under that class's module id and its name, read off the class the
 * CALLER is an instance of, never off the declaration. A declaration somebody
 * else wrote with a tracker's name opens nothing: it is another module's, and
 * only the kernel's and a shipped pack's classes may track anything.
 *
 * It holds, per tracker: the declared storage, its
 * state (`cold` until its first rebuild, or after a `rows` write or a reload;
 * `building` while an asynchronous rebuild runs; `ready`), the writes held
 * while it builds, and its read tally. Across trackers it holds the two
 * lookups that keep a funnel call proportional to its answer:
 *
 *   - mixin name → the `derived` trackers drawing from it (and, cached per
 *     class, the trackers a class's members feed — **one lookup** for a class
 *     no declaration draws from);
 *   - a path prefix → the `rows` trackers under it, and a run of segments (a
 *     branch under any root) → the `rows` trackers within it.
 *
 * None of them is ever enumerated: each is read by its key.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { SecurityError } from '../../../lib/security/errors';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext, Stuff } from '../../../lib/stuff/Stuff';
import { TrackedIndex } from '../../../lib/collections/TrackedIndex';
import { WarmedIndex } from '../../../lib/persistence/WarmedIndex';
import { TRACKED_MARK, TrackedEpoch, TrackedMark } from '../../../lib/collections/TrackedMark';
import { MixinApi } from '../../../api/mixin';
import { ModuleApi } from '../../../api/module';
import type { TrackedDeclaration } from '../../../api/tracked';

/**
 * The logic singleton, by its class first: a module-id match is one lookup,
 * where a template match asks the caller for its path through the gate — and
 * the funnels call here on every create and every move.
 */
const TrackedLogicCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/TrackedLogic#TrackedLogic'),
  SecurityPolicies.SelfOnly,
);

/** One tracker's storage and state — handed to `TrackedLogic`, which works it. */
export interface Tracker {
  /** The module that owns it, and the declaration's name (`<module id> <name>`). */
  readonly id: string;
  /**
   * The declaration as its owner last presented it (a reloaded owner presents
   * a fresh one) — a frozen copy, so what admits a read and what a rebuild runs
   * is what the owner declared, whatever is done to its object since.
   */
  decl: TrackedDeclaration;
  /**
   * Whom the declaration's own functions run as: null for a kernel class's
   * (they run as the layer, which may walk the registry), a pack's class for
   * its own — a pack gains no reach by keeping something.
   */
  runsAs: object | null;
  readonly index: TrackedIndex<unknown> | null;
  readonly values: WarmedIndex<unknown> | null;
  state: 'cold' | 'building' | 'ready';
  /** Its owner was reloaded: what it holds was keyed by the rule before, and is keyed again before anybody is answered. */
  rekey: boolean;
  /** The asynchronous rebuild in flight, while `state` is `building`. */
  building: Promise<void> | null;
  /** Changes heard while building, replayed once the rebuild lands. */
  readonly pending: Array<() => void>;
  readonly reads: { calls: number; maxReturned: number };
}

/** The kernel's own source trees, whose classes may track a collection. */
const KERNEL_ROOTS: readonly string[] = ['/platform/', '/lib/', '/api/'];

/** The class `caller` is, or is an instance of. */
function classOf(caller: unknown): object | null {
  if (typeof caller === 'function') return caller;
  if (caller === null || typeof caller !== 'object') return null;
  return (caller as { constructor?: object }).constructor ?? null;
}

/**
 * ⭐ The class that DECLARES `decl`: the caller's own, or one it extends, that
 * carries this very object as a static. Null when none does — somebody else's
 * declaration, or one made up for the call.
 */
function declaringClass(caller: unknown, decl: TrackedDeclaration): object | null {
  for (let cls = classOf(caller); typeof cls === 'function'; cls = Object.getPrototypeOf(cls) as object | null) {
    for (const d of Object.values(Object.getOwnPropertyDescriptors(cls))) if (d.value === decl) return cls;
  }
  return null;
}

/** The answer for a class nothing draws from — shared, never mutated. */
const NONE: readonly Tracker[] = Object.freeze([]);

export default class TrackedRegistry extends Idea {
  /** Engine bookkeeping that happens to be Stuff-shaped. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** A process-lifetime singleton is never culled by the self-eviction sweep. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /**
   * ⭐ Refused once a tracker has been read from the records (sweep-2 D107).
   * Every other tracker rebuilds inside its next read; one of these would THROW
   * at each synchronous reader until its rows came back — the balance a
   * purchase is checked against, the title an access check reads.
   */
  public override canDestruct(): VetoResult {
    if (this.fromRecords === null) return super.canDestruct();
    return {
      ok: false,
      reason: `'${this.fromRecords}' is read from the records and cannot be dropped under its readers`,
    };
  }

  /** `name`'s rebuild came back from the records: this registry stays. */
  @CallSecurity(TrackedLogicCallers)
  public stoodFromRecords(name: string): void {
    this.fromRecords = name;
  }

  /* ─── state ─── */
  /** tracker id → its tracker. */
  private trackers: Map<string, Tracker> = new Map();
  /** a declaration its owner presented → its tracker (the read path's one lookup). */
  private presented: WeakMap<TrackedDeclaration, Tracker> = new WeakMap();
  /** declaration name → the ids of the trackers so named. */
  private named = new TrackedIndex<string>();
  /** The last tracker whose rebuild came back from the records, or null. */
  private fromRecords: string | null = null;
  /** mixin name → the ids of the `derived` trackers drawing from it. */
  private derivedFrom = new TrackedIndex<string>();
  /** class → the `derived` trackers its members feed; dropped whole when a declaration enrolls. */
  private draws: WeakMap<object, readonly Tracker[]> = new WeakMap();
  /** path prefix → the ids of the `rows` trackers under it. */
  private rowsUnder = new TrackedIndex<string>();
  /** a run of path segments (a branch under any root) → the `rows` trackers within it. */
  private rowsWithin = new TrackedIndex<string>();
  /** a document kind → the `rows` trackers its documents stale, wherever they lie. */
  private rowsOfKind = new TrackedIndex<string>();
  /** The `derived` trackers of a RELATION, under one key: whom the records are asked about. */
  private relations = new TrackedIndex<string>();
  /** The generation of the class marks (flipped when a derived declaration enrolls). */
  private drawEpoch = new TrackedEpoch();

  /**
   * The epoch of the registry standing now, so the next one can retire it
   * (below). The epoch only — never the registry, which would keep it alive.
   */
  private static standing: TrackedEpoch | null = null;

  /**
   * ⚠ A new registry retires the marks the one before it wrote, whether or
   * not that one was destructed: a registry dropped without its teardown (a
   * test world's `StuffApi.clearAll`) left a class marked quiet by epochs
   * nobody would ever flip, and every later registry's trackers went unfed by
   * that class's members (found by sweep-2 W3's attendant tracker).
   */
  constructor() {
    super();
    if (TrackedRegistry.standing !== null) TrackedRegistry.standing.stale = true;
    TrackedRegistry.standing = this.drawEpoch;
  }

  /**
   * A reloaded registry starts empty, so no mark it wrote may answer for the
   * next one: the epoch goes stale, and every class is worked out afresh.
   */
  public override onDestruct(): void {
    this.drawEpoch.stale = true;
    super.onDestruct();
  }

  /**
   * The tracker of `decl`, presented by `caller` — found by the object itself
   * once its owner has presented it, else enrolled (P7: lazy, no boot entry),
   * or re-pointed at the fresh declaration a reloaded owner presents (D3), its
   * storage kept — and, for a `derived` one, marked to be keyed again: its new
   * rule reached nobody already filed until they next reported (D239).
   *
   * ⭐ Only the class that declares it may present one first (D207): whose it is
   * comes from the caller's class, so a name is nobody's to take, and two
   * modules with one name keep two collections.
   */
  @CallSecurity(TrackedLogicCallers)
  public tracker(decl: TrackedDeclaration, caller: unknown): Tracker {
    const known = this.presented.get(decl);
    if (known !== undefined) return known;
    const { module, runsAs } = this.ownerOf(decl, caller);
    if (decl.feed.kind === 'derived' && decl.storage !== 'index') {
      throw new Error(`TrackedRegistry: '${decl.name}' is derived, so its storage is an index`);
    }
    const own: TrackedDeclaration = Object.freeze({ ...decl, feed: Object.freeze({ ...decl.feed }) });
    const id = `${module} ${decl.name}`;
    const was = this.trackers.get(id);
    if (was !== undefined) {
      const shape = (d: TrackedDeclaration): string => `${d.storage}, ${d.feed.kind}, ${d.lifetime}`;
      if (shape(was.decl) !== shape(own)) {
        throw new Error(
          `TrackedRegistry: '${decl.name}' was declared '${shape(was.decl)}' and is now ` +
            `'${shape(own)}' — a tracker's storage, feed and lifetime are fixed for the process`,
        );
      }
      this.unfile(was);
      was.decl = own;
      was.runsAs = runsAs;
      was.rekey = own.feed.kind === 'derived';
      this.file(was);
      this.presented.set(decl, was);
      return was;
    }
    const tracker: Tracker = {
      id,
      decl: own,
      runsAs,
      index: decl.storage === 'index' ? new TrackedIndex<unknown>() : null,
      values: decl.storage === 'values' ? new WarmedIndex<unknown>() : null,
      state: 'cold',
      rekey: false,
      building: null,
      pending: [],
      reads: { calls: 0, maxReturned: 0 },
    };
    this.trackers.set(id, tracker);
    this.named.set(id, [decl.name]);
    this.file(tracker);
    this.presented.set(decl, tracker);
    return tracker;
  }

  /**
   * Whose `decl` is: the module of the class that declares it, and whom its
   * functions run as. Refused for a declaration the caller's class does not
   * carry, and for a class that is neither the kernel's nor a shipped pack's —
   * a derived tracker hears of every member in the world, and that is not an
   * author's to take by declaring one.
   */
  private ownerOf(decl: TrackedDeclaration, caller: unknown): { module: string; runsAs: object | null } {
    const cls = declaringClass(caller, decl);
    const module = ModuleApi.lookup(cls);
    if (cls !== null && module !== null) {
      if (KERNEL_ROOTS.some((root) => module.startsWith(root))) return { module, runsAs: null };
      if (ModuleApi.packSources().some(({ root }) => module.startsWith(`${root}/`))) return { module, runsAs: cls };
    }
    throw new SecurityError(
      `TrackedApi: '${String(decl.name)}' is not tracked for this caller — a tracked collection is presented ` +
        `first by the class that declares it, of the kernel or of a shipped pack`,
      { policyName: 'TrackedDeclaration.owner' },
    );
  }

  /** The enrolled tracker named `name`, or null. Two of one name is a mistake said out loud. */
  @CallSecurity(TrackedLogicCallers)
  public trackerNamed(name: string): Tracker | null {
    const ids = [...this.named.members(name)];
    if (ids.length > 1) throw new Error(`TrackedRegistry: '${name}' is tracked twice — ${ids.join('; ')}`);
    return ids.length === 0 ? null : (this.trackers.get(ids[0]!) ?? null);
  }

  /**
   * ⭐ The `derived` trackers `member`'s class feeds — the funnel's one lookup.
   * Worked out once per class (its composed mixins against `derivedFrom`).
   */
  @CallSecurity(TrackedLogicCallers)
  public drawsOn(member: Stuff): readonly Tracker[] {
    const ctor = (member as object).constructor;
    const cached = this.draws.get(ctor);
    if (cached !== undefined) return cached;
    let found: Tracker[] | null = null;
    for (const mixin of MixinApi.queryMixins(ctor as Parameters<typeof MixinApi.queryMixins>[0])) {
      if (mixin._mixinName === undefined) continue;
      for (const id of this.derivedFrom.members(mixin._mixinName)) {
        const k = this.trackers.get(id);
        if (k === undefined) continue;
        if (found === null) found = [];
        if (!found.includes(k)) found.push(k);
      }
    }
    const answer = found ?? NONE;
    this.draws.set(ctor, answer);
    // ⭐ Written here and nowhere else: a mark says what this worked out.
    Object.defineProperty(ctor, TRACKED_MARK, {
      value: new TrackedMark(ctor, this.drawEpoch, answer.length > 0),
      configurable: true,
      writable: true,
      enumerable: false,
    });
    return answer;
  }

  /**
   * A row at `path` was written: every `rows` tracker under one of its
   * ancestors (itself included) goes cold, and rebuilds on its next read.
   */
  @CallSecurity(TrackedLogicCallers)
  public staleAt(path: string): void {
    const parts = path.split('/').filter(Boolean);
    for (let n = parts.length; n >= 0; n--) {
      this.chill(this.rowsUnder.members('/' + parts.slice(0, n).join('/')));
    }
    // ⭐ And every run of its segments, for a tracker filed by branch: still
    // one keyed read each, and a path is a handful of segments.
    for (let from = 0; from < parts.length; from++) {
      for (let to = from + 1; to <= parts.length; to++) {
        this.chill(this.rowsWithin.members('/' + parts.slice(from, to).join('/')));
      }
    }
  }

  /** A document of `kind` was written: every `rows` tracker resting on the kind goes cold. */
  @CallSecurity(TrackedLogicCallers)
  public staleOfKind(kind: string): void {
    this.chill(this.rowsOfKind.members(kind));
  }

  /**
   * ⭐ The bodies' records were taken together (the nightly wipe): a relation
   * keeps somebody unloaded because their record stands (D6), and none does now.
   * Each such tracker goes cold and is worked out from whoever is in the world.
   */
  @CallSecurity(TrackedLogicCallers)
  public staleRelations(): void {
    this.chill(this.relations.members(''));
  }

  /** These trackers go cold: each rebuilds on its next read. */
  private chill(ids: Iterable<string>): void {
    for (const id of ids) {
      const k = this.trackers.get(id);
      if (k === undefined) continue;
      if (k.state === 'ready') k.state = 'cold';
      // ⭐ Written while its rebuild reads: that read may have gone past the row,
      // so what it brings back is stale the moment it lands.
      else if (k.state === 'building') k.pending.push(() => { k.state = 'cold'; });
    }
  }

  /** What derived trackers a class feeds may have changed: forget every class's answer. */
  private redraw(): void {
    this.draws = new WeakMap();
    this.drawEpoch.stale = true;
    this.drawEpoch = new TrackedEpoch();
    TrackedRegistry.standing = this.drawEpoch;
  }

  /** File a tracker's feed in the lookup it is found by. */
  private file({ id, decl: { feed, lifetime } }: Tracker): void {
    if (feed.kind === 'derived') {
      this.derivedFrom.set(id, [feed.from]);
      if (lifetime === 'relation') this.relations.set(id, ['']);
      this.redraw();
    } else if (feed.kind === 'rows') {
      this.rowsUnder.set(id, feed.under.map(normalPrefix));
      this.rowsWithin.set(id, (feed.within ?? []).map(normalPrefix));
      this.rowsOfKind.set(id, feed.kinds ?? []);
    }
  }

  /** Take a tracker out of the lookups (its declaration is being replaced). */
  private unfile({ id, decl }: Tracker): void {
    this.derivedFrom.drop(id);
    this.relations.drop(id);
    this.rowsUnder.drop(id);
    this.rowsWithin.drop(id);
    this.rowsOfKind.drop(id);
    if (decl.feed.kind === 'derived') this.redraw();
  }
}

/** `/a/b/` and `/a/b` are one prefix; the root is `/`. */
function normalPrefix(p: string): string {
  const parts = p.split('/').filter(Boolean);
  return '/' + parts.join('/');
}
