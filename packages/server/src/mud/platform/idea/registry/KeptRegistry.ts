/**
 * KeptRegistry — ⭐ **where every keeper's storage lives** (the
 * kept-collection layer, `docs/subsystems/kept-collections.md`; sweep-2 N3).
 *
 * The state half of `KeptApi` → `KeptLogic` → `KeptRegistry` (the
 * `AccessRegistry` shape, P19): a logic singleton is stateless by
 * construction, so `dest` reloads it and finds every keeper here intact; a
 * reload of THIS file starts empty, and each keeper rebuilds on its next read
 * (D3) — refused once a keeper has been read from the records, whose
 * synchronous readers would throw meanwhile (D107). Created lazily by `KeptLogic` (`StuffApi.singletonSync`) — no boot
 * entry. Every method is gated to the logic singleton.
 *
 * It holds, per keeper (by declaration name): the declared storage, its
 * state (`cold` until its first rebuild, or after a `rows` write or a reload;
 * `building` while an asynchronous rebuild runs; `ready`), the writes held
 * while it builds, and its read tally. Across keepers it holds the three
 * lookups that keep a funnel call proportional to its answer:
 *
 *   - mixin name → the `derived` keepers drawing from it (and, cached per
 *     class, the keepers a class's members feed — **one lookup** for a class
 *     no declaration draws from);
 *   - a live member → the `written` keepers holding it (so its unload drops it
 *     from exactly those);
 *   - a path prefix → the `rows` keepers under it, and a run of segments (a
 *     branch under any root) → the `rows` keepers within it.
 *
 * None of them is ever enumerated: each is read by its key.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext, Stuff } from '../../../lib/stuff/Stuff';
import { KeptIndex } from '../../../lib/collections/KeptIndex';
import { WarmedIndex } from '../../../lib/persistence/WarmedIndex';
import { KEPT_MARK, KeptEpoch, KeptMark } from '../../../lib/collections/KeptMark';
import { MixinApi } from '../../../api/mixin';
import type { KeptDeclaration } from '../../../api/kept';

/**
 * The logic singleton, by its class first: a module-id match is one lookup,
 * where a template match asks the caller for its path through the gate — and
 * the funnels call here on every create and every move.
 */
const KeptLogicCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/KeptLogic#KeptLogic'),
  SecurityPolicies.SelfOnly,
);

/** One keeper's storage and state — handed to `KeptLogic`, which works it. */
export interface Keeper {
  /** The declaration as last presented (a reloaded owner presents a fresh one). */
  decl: KeptDeclaration;
  readonly index: KeptIndex<unknown> | null;
  readonly values: WarmedIndex<unknown> | null;
  state: 'cold' | 'building' | 'ready';
  /** The asynchronous rebuild in flight, while `state` is `building`. */
  building: Promise<void> | null;
  /** Changes heard while building, replayed once the rebuild lands. */
  readonly pending: Array<() => void>;
  readonly reads: { calls: number; maxReturned: number };
}

/** The answer for a class nothing draws from — shared, never mutated. */
const NONE: readonly Keeper[] = Object.freeze([]);

export default class KeptRegistry extends Idea {
  /** Engine bookkeeping that happens to be Stuff-shaped. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** A process-lifetime singleton is never culled by the self-eviction sweep. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /**
   * ⭐ Refused once a keeper has been read from the records (sweep-2 D107).
   * Every other keeper rebuilds inside its next read; one of these would THROW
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
  @CallSecurity(KeptLogicCallers)
  public stoodFromRecords(name: string): void {
    this.fromRecords = name;
  }

  /* ─── state ─── */
  /** declaration name → its keeper. */
  private keepers: Map<string, Keeper> = new Map();
  /** The last keeper whose rebuild came back from the records, or null. */
  private fromRecords: string | null = null;
  /** mixin name → the names of the `derived` keepers drawing from it. */
  private derivedFrom = new KeptIndex<string>();
  /** class → the `derived` keepers its members feed; dropped whole when a declaration enrolls. */
  private draws: WeakMap<object, readonly Keeper[]> = new WeakMap();
  /** a live member → the names of the `written` keepers holding it. */
  private heldIn: WeakMap<object, Set<string>> = new WeakMap();
  /** path prefix → the names of the `rows` keepers under it. */
  private rowsUnder = new KeptIndex<string>();
  /** a run of path segments (a branch under any root) → the `rows` keepers within it. */
  private rowsWithin = new KeptIndex<string>();
  /** a document kind → the `rows` keepers its documents stale, wherever they lie. */
  private rowsOfKind = new KeptIndex<string>();
  /** The generation of the class marks' `feeds` (flipped when a derived declaration enrolls). */
  private drawEpoch = new KeptEpoch();
  /** The generation of the class marks' `held` (flipped only when this registry goes). */
  private holdEpoch = new KeptEpoch();

  /**
   * The epochs of the registry standing now, so the next one can retire them
   * (below). Epochs only — never the registry, which would keep it alive.
   */
  private static standing: { draw: KeptEpoch; readonly hold: KeptEpoch } | null = null;

  /**
   * ⚠ A new registry retires the marks the one before it wrote, whether or
   * not that one was destructed: a registry dropped without its teardown (a
   * test world's `StuffApi.clearAll`) left a class marked quiet by epochs
   * nobody would ever flip, and every later registry's keepers went unfed by
   * that class's members (found by sweep-2 W3's attendant keeper).
   */
  constructor() {
    super();
    const was = KeptRegistry.standing;
    if (was !== null) {
      was.draw.stale = true;
      was.hold.stale = true;
    }
    KeptRegistry.standing = { draw: this.drawEpoch, hold: this.holdEpoch };
  }

  /**
   * A reloaded registry starts empty, so no mark it wrote may answer for the
   * next one: both epochs go stale, and every class is worked out afresh.
   */
  public override onDestruct(): void {
    this.drawEpoch.stale = true;
    this.holdEpoch.stale = true;
    super.onDestruct();
  }

  /**
   * The keeper `decl` names — enrolled on first presentation (P7: lazy, no
   * boot entry), and re-pointed at a fresh declaration when its owner
   * reloads (D3), its storage kept.
   */
  @CallSecurity(KeptLogicCallers)
  public keeper(decl: KeptDeclaration): Keeper {
    const known = this.keepers.get(decl.name);
    if (known !== undefined) {
      if (known.decl !== decl) {
        if (known.decl.storage !== decl.storage) {
          throw new Error(
            `KeptRegistry: '${decl.name}' was declared '${known.decl.storage}' and is now ` +
              `'${decl.storage}' — a keeper's storage is fixed for the process`,
          );
        }
        this.unfile(known.decl);
        known.decl = decl;
        this.file(decl);
      }
      return known;
    }
    if (decl.feed.kind === 'derived' && decl.storage !== 'index') {
      throw new Error(`KeptRegistry: '${decl.name}' is derived, so its storage is an index`);
    }
    const keeper: Keeper = {
      decl,
      index: decl.storage === 'index' ? new KeptIndex<unknown>() : null,
      values: decl.storage === 'values' ? new WarmedIndex<unknown>() : null,
      state: 'cold',
      building: null,
      pending: [],
      reads: { calls: 0, maxReturned: 0 },
    };
    this.keepers.set(decl.name, keeper);
    this.file(decl);
    return keeper;
  }

  /** The enrolled keeper named `name`, or null. */
  @CallSecurity(KeptLogicCallers)
  public keeperNamed(name: string): Keeper | null {
    return this.keepers.get(name) ?? null;
  }

  /**
   * ⭐ The `derived` keepers `member`'s class feeds — the funnel's one lookup.
   * Worked out once per class (its composed mixins against `derivedFrom`).
   */
  @CallSecurity(KeptLogicCallers)
  public drawsOn(member: Stuff): readonly Keeper[] {
    const ctor = (member as object).constructor;
    const cached = this.draws.get(ctor);
    if (cached !== undefined) return cached;
    let found: Keeper[] | null = null;
    for (const mixin of MixinApi.queryMixins(ctor as Parameters<typeof MixinApi.queryMixins>[0])) {
      if (mixin._mixinName === undefined) continue;
      const names = this.derivedFrom.members(mixin._mixinName);
      for (const name of names) {
        const k = this.keepers.get(name);
        if (k === undefined) continue;
        if (found === null) found = [];
        if (!found.includes(k)) found.push(k);
      }
    }
    const answer = found ?? NONE;
    this.draws.set(ctor, answer);
    this.markOf(ctor).feeds = answer.length > 0;
    return answer;
  }

  /** The `written` keepers holding `member` (live lifetime), by name. */
  @CallSecurity(KeptLogicCallers)
  public heldBy(member: Stuff): ReadonlySet<string> | null {
    return this.heldIn.get(member) ?? null;
  }

  /** Note that the `written` keeper `name` holds `member`. */
  @CallSecurity(KeptLogicCallers)
  public hold(member: Stuff, name: string): void {
    let names = this.heldIn.get(member);
    if (names === undefined) {
      names = new Set();
      this.heldIn.set(member, names);
    }
    names.add(name);
    this.markOf((member as object).constructor).held = true;
  }

  /** Note that the `written` keeper `name` no longer holds `member`. */
  @CallSecurity(KeptLogicCallers)
  public release(member: Stuff, name: string): void {
    const names = this.heldIn.get(member);
    if (names === undefined) return;
    names.delete(name);
    if (names.size === 0) this.heldIn.delete(member);
  }

  /**
   * A row at `path` was written: every `rows` keeper under one of its
   * ancestors (itself included) goes cold, and rebuilds on its next read.
   */
  @CallSecurity(KeptLogicCallers)
  public staleAt(path: string): void {
    const parts = path.split('/').filter(Boolean);
    for (let n = parts.length; n >= 0; n--) {
      this.chill(this.rowsUnder.members('/' + parts.slice(0, n).join('/')));
    }
    // ⭐ And every run of its segments, for a keeper filed by branch: still
    // one keyed read each, and a path is a handful of segments.
    for (let from = 0; from < parts.length; from++) {
      for (let to = from + 1; to <= parts.length; to++) {
        this.chill(this.rowsWithin.members('/' + parts.slice(from, to).join('/')));
      }
    }
  }

  /** A document of `kind` was written: every `rows` keeper resting on the kind goes cold. */
  @CallSecurity(KeptLogicCallers)
  public staleOfKind(kind: string): void {
    this.chill(this.rowsOfKind.members(kind));
  }

  /** The named `rows` keepers go cold: each rebuilds on its next read. */
  private chill(names: Iterable<string>): void {
    for (const name of names) {
      const k = this.keepers.get(name);
      if (k === undefined) continue;
      if (k.state === 'ready') k.state = 'cold';
      // ⭐ Written while its rebuild reads: that read may have gone past the row,
      // so what it brings back is stale the moment it lands.
      else if (k.state === 'building') k.pending.push(() => { k.state = 'cold'; });
    }
  }

  /**
   * The class's mark in the current epochs — written on the class itself
   * (`KeptMark`), kept when it is still this registry's, carrying `held`
   * over a draw-epoch flip.
   */
  private markOf(ctor: object): KeptMark {
    const was = (ctor as { [KEPT_MARK]?: KeptMark })[KEPT_MARK];
    const own = was !== undefined && was.ctor === ctor ? was : null;
    if (own !== null && own.drawEpoch === this.drawEpoch && own.holdEpoch === this.holdEpoch) return own;
    const mark = new KeptMark(ctor, this.drawEpoch, this.holdEpoch);
    if (own !== null && own.holdEpoch === this.holdEpoch) mark.held = own.held;
    Object.defineProperty(ctor, KEPT_MARK, { value: mark, configurable: true, writable: true, enumerable: false });
    return mark;
  }

  /** What derived keepers a class feeds may have changed: forget every class's answer. */
  private redraw(): void {
    this.draws = new WeakMap();
    this.drawEpoch.stale = true;
    this.drawEpoch = new KeptEpoch();
    // The hold epoch names this registry for its life: keep `standing` on the new draw epoch.
    const standing = KeptRegistry.standing;
    if (standing !== null && standing.hold === this.holdEpoch) standing.draw = this.drawEpoch;
  }

  /** File a declaration's feed in the lookup it is found by. */
  private file(decl: KeptDeclaration): void {
    const feed = decl.feed;
    if (feed.kind === 'derived') {
      this.derivedFrom.set(decl.name, [feed.from]);
      this.redraw();
    } else if (feed.kind === 'rows') {
      this.rowsUnder.set(decl.name, feed.under.map(normalPrefix));
      this.rowsWithin.set(decl.name, (feed.within ?? []).map(normalPrefix));
      this.rowsOfKind.set(decl.name, feed.kinds ?? []);
    }
  }

  /** Take a declaration out of the lookups (it is being replaced). */
  private unfile(decl: KeptDeclaration): void {
    this.derivedFrom.drop(decl.name);
    this.rowsUnder.drop(decl.name);
    this.rowsWithin.drop(decl.name);
    this.rowsOfKind.drop(decl.name);
    if (decl.feed.kind === 'derived') this.redraw();
  }
}

/** `/a/b/` and `/a/b` are one prefix; the root is `/`. */
function normalPrefix(p: string): string {
  const parts = p.split('/').filter(Boolean);
  return '/' + parts.join('/');
}
