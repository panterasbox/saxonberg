/**
 * LocationGraphRegistry — the thing that builds the world's shape and
 * keeps it current.
 *
 * ⭐ **Self-warming, like `MaterialCatalogue`**: `onCreate` → `rebuild()`,
 * booted from the platform pack's `boot:` manifest with role
 * `sync-read`. No `Api.boot()` — a roster warm is not an operator act —
 * and no `installFrameworkWiring` line either, because that is framework
 * DI and this is a content walk.
 *
 * ⭐⭐ **`rebuild()` is idempotent by GENERATION, not by truncation.** It
 * stamps every node it projects with a fresh generation and then deletes
 * the rows carrying any other. That is what *droppable and rebuildable
 * at any moment* means in code, and the reason it is not
 * drop-then-repopulate is that there would be a window in which the
 * graph is empty — and the publish gate reads the graph, so the window
 * is a window in which every door answers wrongly.
 *
 * ⚠ The projection is DERIVED and must never be a source. Nothing here
 * writes to a content row, and nothing it produces is believed over the
 * rows.
 *
 * Every public method is gated to `NavigationLogic`, the
 * `AddressRegistry` → `AddressLogic` arrangement: the thin
 * `NavigationApi` facade forwards through the logic singleton, and code
 * that grabs this Stuff by path gets a reference and a `SecurityError`
 * on any call.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { ParcelApi } from '../../../api/parcel';
import { ZoneApi } from '../../../api/zone';
import { NavigationApi } from '../../../api/navigation';
import { MixinApi } from '../../../api/mixin';
import { Mixins } from '../../../lib/mixin';
import { Template } from '../../../lib/stuff/Template';
import { KnowledgeGraph } from '../../../lib/place/KnowledgeGraph';
import { PlatPlan } from '../../../lib/place/PlatPlan';
import { CirculationWarren } from '../../../lib/place/CirculationWarren';
import Place from '../../../lib/stuff/Place';
import Exit from '../../../lib/boundary/Exit';
import { type CopyRoom, PlaceNode, type StoredEdge, type NodeTravel } from '../../../lib/place/PlaceNode';
import type { AttachmentKind, SkylineEntry, SkylineQuery } from '../../../api/navigation';
import { AddressApi } from '../../../api/address';
import { AppApi } from '../../../api/app';
import { GeoPosition, M_PER_NM, type FocusRecord, type GeoPositionRecord } from '../../../lib/expanse/GeoPosition';
import type { Vantage } from '../../../lib/perception/Vantage';
import type Structure from '../../../lib/structure/Structure';
import {
  GraphInvariants,
  type GraphFinding,
  type GraphNode,
} from '../../../lib/place/GraphInvariants';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext, Stuff } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

/** Only the logic singleton may drive the registry. */
const NavigationLogicOnly = SecurityPolicies.FromTemplate(
  '/platform/idea/api/navigation',
);

/** A structure worth seeing from afar, as plain data off its row (geography D1). */
interface SkylineMark {
  path: string;
  /** A runtime structure, held by instance; `null` for a row. */
  live: Stuff | null;
  /** Its own point, or `null` — where its Locality is, found at read. */
  at: GeoPosition | null;
  heightM: number;
  /** Its top above the sea: height + the ground's elevation. */
  topM: number;
  landmark: boolean;
  showsLight: boolean;
  /** The address it stands at (for a mark with no point of its own). */
  address: string | null;
}

/** A class-identity verdict, cached per boot — the walk is not cheap. */
type ClassKind = 'place' | 'kind' | 'warren' | 'other';

export default class LocationGraphRegistry extends Idea {
  /** The map of the real world, saved. A circle reads it through `NavigationLogic.onRecord`; what writes it stays refused there. */
  static boundaryRole: BoundaryRole = 'place';

  /** The generation the last successful rebuild stamped. */
  private generation = 0;

  /** Has a rebuild completed? The hook's skip during pack install. */
  private warm = false;

  /** The in-flight first warm, so a burst of reads builds once. */
  private warming: Promise<void> | null = null;

  /** `classPath → what kind of thing it is`, for one boot. */
  private readonly classKinds = new Map<string, ClassKind>();
  /** Exit class path → its `static conditional` (idea-rows D13), memoized. */
  private readonly conditionalClasses = new Map<string, boolean>();

  /** Residency veto — a culled registry re-warms nothing. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason: 'LocationGraphRegistry is a system singleton; never destructed',
    };
  }

  /**
   * ⭐⭐ **Warms LAZILY, on the first read — there is no `onCreate`.**
   *
   * Two reasons, and the second is the better one. `lint:on-create`
   * refuses a ninth catalogue `onCreate` (the ceiling is a ratchet that
   * may fall and never rise), which is what forced the question — and
   * the answer is that an eager warm was buying nothing: **nothing
   * reads the graph at boot.** The traversal gate's publish check goes
   * through `ParcelApi`, not through here; the invariant check, the
   * re-projection and the router's queries are all later events. So an
   * eager walk of every content row at boot would have been work for
   * no reader, which is the opposite of the reference-Ideas-inert
   * problem a warm exists to solve.
   *
   * `ReadingCatalogue` is the precedent for the lazy half and its pack
   * manifest line says so: *self-warming, and lazily on the first
   * miss*. The boot entry still clones this registry, so
   * `NavigationLogic` can find it; the first graph read builds it.
   *
   * ⚠ Idempotent and guarded, so a burst of first reads warms once.
   */
  private async ensureWarm(): Promise<void> {
    if (this.warm) return;
    if (this.warming) {
      await this.warming;
      return;
    }
    this.warming = this.rebuildImpl().then(() => undefined);
    try {
      await this.warming;
    } finally {
      this.warming = null;
    }
  }

  /**
   * Has the graph been built at least once?
   *
   * ⚠ The write chokepoint reads this to SKIP per-row projection during
   * pack install: the installer writes thousands of rows before
   * anything warms, and projecting each one would be that many wasted
   * upserts against a graph the rebuild is about to replace wholesale.
   */
  @CallSecurity(NavigationLogicOnly)
  public isWarm(): boolean {
    return this.warm;
  }

  /** Rebuild the whole graph from the content rows. */
  @CallSecurity(NavigationLogicOnly)
  public async rebuild(): Promise<number> {
    return this.rebuildImpl();
  }

  /**
   * The rebuild itself, UNGATED and private.
   *
   * ⚠⚠ `onCreate` cannot call the gated `rebuild()`: inside a method
   * dispatched through the call-security proxy `this` IS the proxy, so
   * a self-call arrives at the gate as a call from the registry rather
   * than from `NavigationLogic` and is denied. `NavigationLogic`'s own
   * module-private `normalize` free function exists for exactly this
   * reason and says so. Splitting the gated face from the
   * implementation is the same move.
   */
  private async rebuildImpl(): Promise<number> {
    /*
     * ⚠⚠ MONOTONIC, not `Date.now()`.
     *
     * A wall-clock stamp collides when two rebuilds land in the same
     * millisecond — a boot that rebuilds twice, a CMS save storm, a
     * test — and a colliding generation sweeps NOTHING, because every
     * stale row's stamp equals the new one. The sweep then silently
     * keeps nodes for rows that have stopped being places, which is
     * precisely the failure the generation exists to prevent. Found by
     * a test whose two rebuilds ran inside one millisecond.
     *
     * The clock is still the base, so generations stay roughly
     * readable as times; `+ 1` is what guarantees forward motion.
     */
    const generation = Math.max(Date.now(), this.generation + 1);
    this.classKinds.clear();
    this.conditionalClasses.clear();
    let projected = 0;
    try {
      const rows = await this.locationRows();
      await this.deriveAttachments(rows.all);
      for (const row of rows.places) {
        await this.writeTemplateNode(row, generation);
        projected++;
      }
      for (const row of rows.warrens) {
        projected += await this.writePlanNodes(row, generation);
      }
      const swept = await this.sweepStaleGenerations(generation);
      this.generation = generation;
      this.warm = true;
      console.info(
        `LocationGraphRegistry: ${projected} node(s) projected, ` +
          `${swept} stale row(s) swept`,
      );
    } catch (err) {
      // ⚠ A failed rebuild leaves the PREVIOUS generation standing
      // rather than a half-built graph: the sweep is the last step, so
      // nothing has been deleted yet. The graph is stale, which is a
      // recoverable state; empty is not.
      console.warn('LocationGraphRegistry: rebuild failed', err);
    }
    return projected;
  }

  /** Re-project one content row, and remove its node if it stopped being one. */
  @CallSecurity(NavigationLogicOnly)
  public async projectRow(path: string): Promise<void> {
    this.attachmentsDirty = true;
    const row = await Template.findByPath(path);
    if (!row) {
      await this.removeRowImpl(path);
      return;
    }
    // ⭐ An abstract row is a KIND of place — a parent rows extend
    // (`/platform/place/brick-and-slate`, a building's premises) — and is
    // never a place itself: it removes any node it had (place-rows D1).
    const kind = row.isAbstract() ? 'other' : await this.kindOf(row.class);
    if (kind === 'place') {
      await this.writeTemplateNode(row, this.generation);
    } else if (kind === 'warren') {
      await this.writePlanNodes(row, this.generation);
    } else {
      // ⚠ The UNGATED impl: a self-call through the proxy arrives at the
      // gate as the registry, not NavigationLogic, and is denied — which
      // made every save of a row that is not a place (a building, a
      // business) throw here (found by the geography build; and by
      // zone-instancing A3, independently).
      await this.removeRowImpl(path);
    }
  }

  /** Drop every node this row produced. */
  @CallSecurity(NavigationLogicOnly)
  public async removeRow(path: string): Promise<void> {
    await this.removeRowImpl(path);
  }

  private async removeRowImpl(path: string): Promise<void> {
    this.attachmentsDirty = true;
    const existing = await PlaceNode.find<PlaceNode>({ template: path });
    // A copy's nodes are not this row's: they leave with their copy.
    for (const row of existing) if (row.origin !== 'copy') await row.delete();
  }

  /**
   * ⭐ Record a standing COPY's rooms (zone-instancing D7): one node per
   * room, upserted on its handle, its zone the copy's identity. Nodes this
   * copy recorded before and no longer has are dropped. Called by the
   * minting warren at every wake; a copy that sleeps keeps its nodes.
   */
  @CallSecurity(NavigationLogicOnly)
  public async recordCopy(zone: string, rooms: readonly CopyRoom[]): Promise<number> {
    const keep = new Set(rooms.map((r) => r.identity));
    for (const stale of await PlaceNode.find<PlaceNode>({ zone })) {
      if (stale.origin === 'copy' && !keep.has(stale.identity)) await stale.delete();
    }
    for (const room of rooms) {
      const node = (await this.findNode(room.identity)) ?? new PlaceNode();
      node.identity = room.identity;
      node.template = room.template;
      node.origin = 'copy';
      node.zone = zone;
      node.address = room.address;
      node.coords = room.coords;
      node.edges = await this.edgesOf({ exits: room.exits });
      node.published = this.publishedAt(zone);
      node.travel = null;
      // A way out of a copy is a way out of its zone: every edge that does
      // not lead to a sibling room of this copy crosses.
      node.crossesZone = node.edges.some((e) => {
        const to = e.to ?? e.toPath;
        return typeof to === 'string' && !keep.has(to);
      });
      node.generation = this.generation;
      await node.save();
    }
    return rooms.length;
  }

  /** The copy is gone for good: drop every node it recorded. */
  @CallSecurity(NavigationLogicOnly)
  public async retireCopy(zone: string): Promise<number> {
    const nodes = (await PlaceNode.find<PlaceNode>({ zone })).filter((n) => n.origin === 'copy');
    for (const n of nodes) await n.delete();
    return nodes.length;
  }

  /** Re-read `published` for every node under `extent`. */
  @CallSecurity(NavigationLogicOnly)
  public async reprojectExtent(extent: string): Promise<number> {
    const nodes = await this.nodesUnderExtent(extent);
    let changed = 0;
    for (const node of nodes) {
      const published = this.publishedAt(node.identity);
      if (node.published === published) continue;
      node.published = published;
      await node.save();
      changed++;
    }
    return changed;
  }

  /* ── reads ──────────────────────────────────────────────────────── */

  @CallSecurity(NavigationLogicOnly)
  public async node(identity: string): Promise<PlaceNode | null> {
    await this.ensureWarm();
    return this.findNode(identity);
  }

  @CallSecurity(NavigationLogicOnly)
  public async nodesInZone(zone: string): Promise<PlaceNode[]> {
    await this.ensureWarm();
    return PlaceNode.find<PlaceNode>({ zone });
  }

  /** Every node whose identity sits at or under `extent`. */
  @CallSecurity(NavigationLogicOnly)
  public async nodesInExtent(extent: string): Promise<PlaceNode[]> {
    await this.ensureWarm();
    return this.nodesUnderExtent(extent);
  }

  /**
   * ⭐⭐ The whole index as something walkable — the **world** knowledge
   * source for routing.
   *
   * Cached per `generation`, which costs nothing to get right: the
   * rebuild already stamps one and sweeps the rest, so a cache keyed
   * on it is dropped by every rebuild for free and can never serve a
   * stale shape. ⚠ The cache lives HERE and not on `NavigationLogic`
   * for the same reason the index does: the Logic is the hot-reload
   * boundary and a reload must not cost the realm its graph (the
   * `AddressRegistry` → `AddressLogic` arrangement).
   *
   * `extent` is a prefix over identity. ⭐ Scoping a search to an
   * extent is a thing an AUTHOR may choose — an NPC that only knows
   * its own quarter is the author saying so. The engine never assumes
   * it, because what an NPC knows is 100% the author's to declare.
   *
   * ⚠ The whole-table read is deliberate and is inside the owner,
   * which is `lint:whole-table`'s stated exemption: 128 nodes today,
   * materialized once per generation rather than once per search.
   */
  @CallSecurity(NavigationLogicOnly)
  public async graphView(extent?: string): Promise<KnowledgeGraph> {
    await this.ensureWarm();
    const key = extent ?? '';
    if (this.viewGeneration === this.generation) {
      const hit = this.views.get(key);
      if (hit) return hit;
    } else {
      this.views.clear();
      this.viewGeneration = this.generation;
    }
    const view = KnowledgeGraph.fromNodes(await this.allNodes(), extent);
    this.views.set(key, view);
    return view;
  }

  /**
   * ⭐⭐ **What is attached to a place** (the scan sweep, 2026-10-14) — the
   * houses that operate it, the structures and craft it is part of, the
   * institutions over its extent, the travel stops that stand in it.
   * Every one is DERIVED from a reference the content already authors,
   * pointing at the place (`operatingLocations`, a structure's `extent`, a
   * ship's `expanse` and `berth`, `parentExtent`, `seatIn`, an agent's `institution`),
   * so loading a place can load what belongs with it without anybody
   * writing the reverse down and without a search: a read is a map lookup
   * over the place's path and its ancestors.
   */
  @CallSecurity(NavigationLogicOnly)
  public async attachedTo(path: string, kind?: AttachmentKind): Promise<string[]> {
    await this.ensureAttachments();
    return this.attachedAt(path, kind);
  }

  /** Everything attached at or UNDER `extent` — a district's towers. */
  @CallSecurity(NavigationLogicOnly)
  public async attachedWithin(extent: string, kind?: AttachmentKind): Promise<string[]> {
    await this.ensureAttachments();
    return this.withinAt(extent, kind);
  }

  private withinAt(extent: string, kind?: AttachmentKind): string[] {
    const out = new Set<string>();
    for (const [anchor, targets] of this.attachments) {
      if (anchor !== extent && !anchor.startsWith(`${extent}/`)) continue;
      for (const [target, k] of targets) if (!kind || k === kind) out.add(target);
    }
    return [...out];
  }

  /**
   * The synchronous read, for a caller that cannot await — whatever the
   * last derivation said, `[]` before the first. A place that has loaded
   * has already warmed it (its zone asked on `addLocation`).
   */
  @CallSecurity(NavigationLogicOnly)
  public attachedNow(path: string, kind?: AttachmentKind): string[] {
    return this.attachedAt(path, kind);
  }

  private attachedAt(path: string, kind?: AttachmentKind): string[] {
    const out = new Set<string>();
    let probe = path;
    for (let depth = 0; depth < 64 && probe.length > 0; depth++) {
      for (const [target, k] of this.attachments.get(probe) ?? []) {
        if (!kind || k === kind) out.add(target);
      }
      const cut = probe.lastIndexOf('/');
      if (cut <= 0) break;
      probe = probe.slice(0, cut);
    }
    return [...out];
  }

  /**
   * ⭐ Structures attached at RUNTIME (paint build, 2026-10-31) — a minted
   * building with no row of its own (a holding's house, one per lot), keyed
   * by its extent and held by INSTANCE: its template path is shared by
   * every lot's house, so a path cannot name it. Beside the row-derived
   * attachments, never instead of them; dropped when the building is.
   */
  private readonly liveStructures = new Map<string, Stuff>();

  /** Attach a minted structure at its extent. */
  @CallSecurity(NavigationLogicOnly)
  public attachStructure(extent: string, structure: Stuff): void {
    if (extent === '') return;
    this.liveStructures.set(extent, structure);
    this.markLive(extent, structure);
  }

  /** Drop the runtime structure attached at `extent`, if it is `structure`. */
  @CallSecurity(NavigationLogicOnly)
  public detachStructure(extent: string, structure: Stuff): void {
    const held = this.liveStructures.get(extent);
    if (held !== undefined && held.stuffId === structure.stuffId) {
      this.liveStructures.delete(extent);
      this.unmarkLive(extent);
    }
  }

  /** The runtime structures attached at `path` or any ancestor of it. */
  @CallSecurity(NavigationLogicOnly)
  public liveStructuresAt(path: string): Stuff[] {
    const out: Stuff[] = [];
    let probe = path;
    for (let depth = 0; depth < 64 && probe.length > 0; depth++) {
      const s = this.liveStructures.get(probe);
      if (s !== undefined && !s.isDestroyed()) out.push(s);
      const cut = probe.lastIndexOf('/');
      if (cut <= 0) break;
      probe = probe.slice(0, cut);
    }
    return out;
  }

  /** A thing or a person → the row whose `props:`, `cast:` or `warren:` it is written in. */
  private placedIn = new Map<string, string>();
  /** What more than one row writes in: a kind, which is in no one place. */
  private severallyPlaced = new Set<string>();

  /**
   * ⭐ The outermost row `path` is written into, or `null` when none writes it
   * in. Only for the one door that then STANDS it
   * (`NavigationApi.standInPlace`): nothing in play learns of a place nobody
   * has stood, so the answer never leaves the logic that asked.
   */
  @CallSecurity(NavigationLogicOnly)
  public async writtenInto(path: string): Promise<string | null> {
    await this.ensureAttachments();
    let at = path;
    for (const seen = new Set([path]); ; seen.add(at)) {
      if (this.severallyPlaced.has(at)) {
        throw new Error(`'${path}' has no one place: more than one row writes '${at}' in`);
      }
      const holder = this.placedIn.get(at);
      if (holder === undefined || seen.has(holder)) return at === path ? null : at;
      at = holder;
    }
  }

  /** anchor (a place, or an extent) → target → why it is attached. */
  private attachments = new Map<string, Map<string, AttachmentKind>>();
  private attachmentsDirty = true;
  private attachmentsLoading: Promise<void> | null = null;

  /**
   * Derived once with the graph (`rebuildImpl` reads every row anyway) and
   * again after a content write marks it dirty — a CMS save or a pack
   * go-live, never a read.
   */
  private async ensureAttachments(): Promise<void> {
    await this.ensureWarm();
    if (!this.attachmentsDirty) return;
    if (!this.attachmentsLoading) {
      this.attachmentsLoading = this.locationRows()
        .then((rows) => this.deriveAttachments(rows.all))
        .finally(() => {
          this.attachmentsLoading = null;
        });
    }
    await this.attachmentsLoading;
  }

  private async deriveAttachments(all: Template[]): Promise<void> {
    const rows = new Map<string, Record<string, unknown>>();
    /** A thing → the place that holds it: `props:`, `cast:`, a room's `warren:`. */
    const placedIn = new Map<string, string>();
    const severally = new Set<string>();
    const place = (what: string, where: string): void => {
      if ((placedIn.get(what) ?? where) !== where) severally.add(what);
      placedIn.set(what, where);
    };
    for (const row of all) {
      const data = (row.data ?? {}) as Record<string, unknown>;
      rows.set(row.path, data);
      for (const key of ['props', 'cast'] as const) {
        const list = data[key];
        if (!Array.isArray(list)) continue;
        // ⭐ A zone holds nothing: what it stages stands in a place of its
        // own. Read as *in the zone*, a bar its zone keeps would be placed at
        // the zone, and its house attached to every room there.
        if (await ZoneApi.isFolderClass(row.class)) continue;
        for (const entry of list) {
          const p =
            typeof entry === 'string'
              ? entry
              : typeof (entry as { template?: unknown })?.template === 'string'
                ? (entry as { template: string }).template
                : '';
          if (p) place(p, row.path);
        }
      }
      if (typeof data.warren === 'string') placedIn.set(data.warren, row.path);
    }
    // A warren of several kinds of room is where its main room is, the first of them.
    for (const [path, data] of rows) {
      const first: unknown = Array.isArray(data.roomKinds) ? data.roomKinds[0] : undefined;
      if (typeof first === 'string') placedIn.set(path, first);
    }
    // Where a referenced thing actually IS: follow its placement to a place.
    const placeOf = (start: string): string => {
      let p = start;
      for (let hop = 0; hop < 8; hop++) {
        const d = rows.get(p);
        const next =
          placedIn.get(p) ??
          (typeof d?.seatIn === 'string' ? d.seatIn : undefined);
        if (!next || next === p) return p;
        p = next;
      }
      return p;
    };
    // ⭐ A PLAN is never served: its rows
    // are the kind its copies are minted from, so nothing that names one
    // attaches there — a copy's room must not stand it up or claim it as
    // its structure, and nothing loads it. Two owners name a plan: a ship
    // KIND (a Structure row whose rooms its `warren:` mints — her
    // `extent` is the plan, not her rooms) and a holding's programme,
    // whose `buildings:` are the kind each copy's building is minted
    // from, their extents plan rooms. (A programme row is a warren, not a
    // structure, so its own `extent` attaches nothing anyway.)
    const plans = new Set<string>();
    for (const row of all) {
      const data = (row.data ?? {}) as Record<string, unknown>;
      if (typeof data.warren === 'string' && data.warren !== '' && typeof data.extent === 'string') {
        plans.add(row.path);
      }
      if (!Array.isArray(data.buildings)) continue;
      for (const b of data.buildings) if (typeof b === 'string' && b !== '') plans.add(b);
    }
    const next = new Map<string, Map<string, AttachmentKind>>();
    const add = (anchor: string, target: string, kind: AttachmentKind): void => {
      if (!anchor || !target) return;
      let bucket = next.get(anchor);
      if (!bucket) next.set(anchor, (bucket = new Map()));
      bucket.set(target, kind);
    };
    for (const row of all) {
      const data = (row.data ?? {}) as Record<string, unknown>;
      if (Array.isArray(data.operatingLocations)) {
        for (const op of data.operatingLocations) {
          if (typeof op === 'string') add(placeOf(op), row.path, 'house');
        }
      }
      // ⭐ A round that trades on other houses' premises names no operating
      // location of its own, so nothing stood it up and its hand never left
      // home (found by the potash drive: the ash-man's round never ticked).
      // It is attached where its roster's ASSIGNEE is cast, and at every
      // STATION it calls at — refs the content already authors, pointing
      // at the places: whichever of them somebody stands up, the round
      // stands up with it. (Attached is not operating: the stop's own house
      // still operates its room.)
      if (Array.isArray(data.rosterSlots)) {
        for (const slot of data.rosterSlots) {
          const { assignee: who, station } = (slot ?? {}) as { assignee?: unknown; station?: unknown };
          if (typeof who === 'string' && placedIn.has(who)) add(placeOf(who), row.path, 'house');
          if (typeof station === 'string') add(placeOf(station), row.path, 'house');
        }
      }
      if (typeof data.parentExtent === 'string') add(data.parentExtent, row.path, 'institution');
      if (typeof data.seatIn === 'string') add(placeOf(data.seatIn), row.path, 'stop');
      if (typeof data.institution === 'string' && placedIn.has(row.path)) {
        add(placeOf(row.path), data.institution, 'institution');
      }
      if ((typeof data.extent === 'string' || typeof data.expanse === 'string' || typeof data.line === 'string' ||
           typeof data.berth === 'string') &&
          row.class && (await this.isStructureClass(row.class))) {
        // A plan's extent is the kind its copies are made from: it attaches
        // nothing. ⭐ Her sea, her line and her berth attach her whatever
        // her rooms are — an authored ship is a copy of her plan too
        // (zone-instancing D12), and a kind row authors none of them, so a
        // KIND still attaches to no sea.
        if (typeof data.extent === 'string' && !plans.has(row.path)) add(data.extent, row.path, 'structure');
        if (typeof data.expanse === 'string') add(data.expanse, row.path, 'craft');
        // ⭐ A ship on a river attaches to its LINE as the sea's do to
        // theirs (river D2): the river loads what is attached to it.
        if (typeof data.line === 'string') add(data.line, row.path, 'craft');
        // ⭐ A ship authored made fast at a landing loads with
        // it, and puts her way aboard on it as she does.
        if (typeof data.berth === 'string') add(data.berth, row.path, 'craft');
      }
    }
    this.attachments = next;
    this.placedIn = placedIn;
    this.severallyPlaced = severally;
    this.attachmentsDirty = false;
    await this.deriveMarks(all, rows, plans);
  }

  /* ── geography: what stands tall where, and the kept skylines ─────────
   *
   * ⭐⭐ (geography D1/D2) The attachment derivation already holds every
   * row's data and already knows which rows are structures, so it records
   * — in the same pass, with no new scan — a MARK for each structure worth
   * seeing from afar: plain data off the row (its point, its top above the
   * sea, its height, the landmark flag, whether it shows a light by night,
   * the address it stands at). Nothing is loaded to decide what is seen;
   * a skyline is arithmetic over the marks, kept per vantage and dropped
   * whenever the marks change. Nothing here is ever persisted.
   *
   * ⚠ Owned by the geography build; zone-instancing shares this file —
   * the three calls into it are the end of `deriveAttachments` and the
   * two lines in `attachStructure` / `detachStructure`.
   */

  /** Structure row → its mark, for those worth seeing. */
  private marks = new Map<string, SkylineMark>();
  /** Structure row → its own point (authored, or its sea node) — every structure, tall or not. */
  private structurePoints = new Map<string, GeoPosition>();
  /** Runtime structures (a holding's house), by extent. */
  private liveMarks = new Map<string, SkylineMark>();
  /** The last derivation's row data, for addressing a runtime structure. */
  private rowData = new Map<string, Record<string, unknown>>();
  /** The kept skylines, keyed by point owner `|` eye meters. */
  private skylines = new Map<string, SkylineEntry[]>();
  /** Bumped whenever the marks change; the kept skylines go with it. */
  private skylineGeneration = 0;

  /** See {@link NavigationApi.skylineNow}. */
  @CallSecurity(NavigationLogicOnly)
  public skylineNow(vantage: Vantage, query: SkylineQuery): SkylineEntry[] {
    // A content write since the last derivation: start the next one and
    // answer with what we have, unkept (the this-once skip).
    const stale = this.attachmentsDirty;
    if (stale) void this.ensureAttachments().catch(() => undefined);
    const key = !stale && query.keepAs ? query.keepAs : null;
    if (key !== null) {
      const hit = this.skylines.get(key);
      if (hit) return hit;
    }
    const minHeightM = LocationGraphRegistry.dial('perception.skyline.minHeightM', 12);
    const size = LocationGraphRegistry.dial('perception.skyline.size', 7);
    const nearM = query.nearM ?? 0;
    const out: SkylineEntry[] = [];
    for (const mark of [...this.marks.values(), ...this.liveMarks.values()]) {
      if (!mark.landmark && mark.heightM < minHeightM) continue;
      if (query.own && (mark.path === query.own || mark.live?.stuffId === query.own)) continue;
      const at = mark.at ?? AddressApi.positionedLocalityOf(mark.address)?.getPosition() ?? null;
      if (at === null) continue;
      const line = vantage.lineTo(at, mark.topM);
      const near = nearM > 0 && line.rangeNm * M_PER_NM <= nearM;
      if (!near && line.rangeNm > line.clearNm) continue;
      out.push({
        path: mark.path,
        live: mark.live,
        at,
        bearingDeg: line.bearingDeg,
        rangeNm: line.rangeNm,
        clearNm: line.clearNm,
        near,
        heightM: mark.heightM,
        landmark: mark.landmark,
        showsLight: mark.showsLight,
      });
    }
    // ⭐ Prominence is derived (D8): the flag first, then how tall a thing
    // stands in the eye; the rest are cut to a handful.
    const tallness = (e: SkylineEntry): number => e.heightM / Math.max(e.rangeNm, 0.01);
    out.sort((a, b) => Number(b.landmark) - Number(a.landmark) || tallness(b) - tallness(a));
    let others = 0;
    const kept = out.filter((e) => e.landmark || others++ < size);
    if (key !== null) this.skylines.set(key, kept);
    return kept;
  }

  /** See {@link NavigationApi.skylineReady}. */
  @CallSecurity(NavigationLogicOnly)
  public async skylineReady(): Promise<void> {
    await this.ensureAttachments();
  }

  /** See {@link NavigationApi.markPointNow}. */
  @CallSecurity(NavigationLogicOnly)
  public markPointNow(structurePath: string): GeoPosition | null {
    return this.structurePoints.get(structurePath) ?? null;
  }

  /** How many times the marks have changed — a test's observation seam. */
  @CallSecurity(NavigationLogicOnly)
  public getSkylineGeneration(): number {
    return this.skylineGeneration;
  }

  private bumpSkylines(): void {
    this.skylineGeneration++;
    this.skylines.clear();
  }

  /**
   * The marks, from the rows `deriveAttachments` already holds (D1). A
   * structure's point: its authored `position`, else the chart position of
   * the sea node whose landing lies in its extent (the node's `focus`
   * through its expanse's `origin` — the bridge the live node uses), else
   * none of its own (it stands where its Locality is, found at read).
   * A craft (a row naming an expanse, a line or a berth) or a ship KIND is
   * a moving thing — read at the act, never a mark.
   */
  private async deriveMarks(
    all: Template[],
    rows: Map<string, Record<string, unknown>>,
    plans: Set<string>,
  ): Promise<void> {
    // The sea nodes that land somewhere: where each lies on the chart.
    const landings: { destination: string; at: GeoPosition }[] = [];
    for (const [path, data] of rows) {
      const focus = data.focus as FocusRecord | undefined;
      if (typeof data.destination !== 'string' || !focus || typeof focus !== 'object') continue;
      const cut = path.lastIndexOf('/');
      const origin = cut > 0 ? (rows.get(path.slice(0, cut))?.origin as GeoPositionRecord | undefined) : undefined;
      if (!origin || typeof origin !== 'object') continue;
      try {
        landings.push({ destination: data.destination, at: new GeoPosition(origin).atFocus(focus) });
      } catch {
        // A malformed node is the expanse's lint, not a skyline's.
      }
    }
    const marks = new Map<string, SkylineMark>();
    const points = new Map<string, GeoPosition>();
    for (const row of all) {
      const data = (row.data ?? {}) as Record<string, unknown>;
      if (typeof data.extent !== 'string' || data.extent === '' || !row.class) continue;
      if (plans.has(row.path)) continue;
      if (!(await this.isStructureClass(row.class))) continue;
      const moving = typeof data.expanse === 'string' || typeof data.line === 'string' || typeof data.berth === 'string';
      if (moving) continue;
      const extent = data.extent.replace(/\/+$/, '');
      let at: GeoPosition | null = null;
      const pos = data.position as GeoPositionRecord | undefined;
      if (pos && typeof pos === 'object') {
        try { at = new GeoPosition(pos); } catch { at = null; }
      }
      if (at === null) {
        at = landings.find((l) => l.destination === extent || l.destination.startsWith(`${extent}/`))?.at ?? null;
      }
      if (at !== null) points.set(row.path, at);
      const heightM = Number(data.heightM) || 0;
      const from = typeof data.entrance === 'string' && data.entrance !== '' ? data.entrance : extent;
      marks.set(row.path, {
        path: row.path,
        live: null,
        at,
        heightM,
        topM: heightM + LocationGraphRegistry.elevationOver(from, rows),
        landmark: data.landmark === true,
        showsLight: data.showsLight === true,
        address: LocationGraphRegistry.addressOver(from, rows),
      });
    }
    this.marks = marks;
    this.structurePoints = points;
    this.rowData = rows;
    // A runtime structure's address may have moved with the rows.
    for (const [extent, mark] of this.liveMarks) {
      if (mark.live) this.markLive(extent, mark.live, false);
    }
    this.bumpSkylines();
  }

  /** A runtime structure's mark, read off the instance's own getters. */
  private markLive(extent: string, structure: Stuff, bump = true): void {
    const s = structure as unknown as Structure;
    const bare = extent.replace(/#.*$/, '');
    const heightM = s.getHeightM();
    this.liveMarks.set(extent, {
      path: structure.getTemplatePath() ?? extent,
      live: structure,
      at: s.chartPoint(),
      heightM,
      topM: heightM + LocationGraphRegistry.elevationOver(bare, this.rowData),
      landmark: s.isLandmark(),
      showsLight: s.getShowsLight(),
      address: LocationGraphRegistry.addressOver(bare, this.rowData),
    });
    if (bump) this.bumpSkylines();
  }

  private unmarkLive(extent: string): void {
    if (this.liveMarks.delete(extent)) this.bumpSkylines();
  }

  /** The nearest row at or above `path` that declares an address (`_address`, a place's or a zone's). */
  private static addressOver(path: string, rows: Map<string, Record<string, unknown>>): string | null {
    for (const data of LocationGraphRegistry.upward(path, rows)) {
      if (typeof data._address === 'string' && data._address !== '') return data._address;
    }
    return null;
  }

  /** The nearest `elevation` declared at or above `path` (a zone's), else 0. */
  private static elevationOver(path: string, rows: Map<string, Record<string, unknown>>): number {
    for (const data of LocationGraphRegistry.upward(path, rows)) {
      const e = data.elevation;
      if (typeof e === 'number' && Number.isFinite(e)) return e;
    }
    return 0;
  }

  /** The rows at `path` and each ancestor path, innermost first. */
  private static *upward(path: string, rows: Map<string, Record<string, unknown>>): Generator<Record<string, unknown>> {
    let probe = path;
    for (let depth = 0; depth < 64 && probe.length > 0; depth++) {
      const d = rows.get(probe);
      if (d) yield d;
      const cut = probe.lastIndexOf('/');
      if (cut <= 0) return;
      probe = probe.slice(0, cut);
    }
  }

  /** A positive numeric dial, or the fallback. */
  private static dial(key: string, fallback: number): number {
    try {
      const n = Number.parseFloat(AppApi.setting(key) ?? '');
      return Number.isFinite(n) && n >= 0 ? n : fallback;
    } catch {
      return fallback;
    }
  }

  private readonly structureClasses = new Map<string, boolean>();

  private async isStructureClass(classPath: string): Promise<boolean> {
    const cached = this.structureClasses.get(classPath);
    if (cached !== undefined) return cached;
    let verdict = false;
    try {
      // Lazily: a static import of `Structure` here closes a module cycle.
      // ⚠ The BASE, never the platform twin: a building row names
      // `platform/idea/Building`, which is a structure and not that twin
      // (paint review — every building fell off the graph until this read
      // the base).
      const { default: Structure } = await import('../../../lib/structure/Structure');
      const cls = (await StuffApi.loadClassByPath(classPath)) as { prototype?: unknown };
      verdict =
        typeof cls === 'function' &&
        ((cls as unknown) === Structure || cls.prototype instanceof Structure);
    } catch {
      verdict = false;
    }
    this.structureClasses.set(classPath, verdict);
    return verdict;
  }

  @CallSecurity(NavigationLogicOnly)
  public async pointingAt(identity: string): Promise<PlaceNode[]> {
    await this.ensureWarm();
    return PlaceNode.find<PlaceNode>({ 'edges.to': identity });
  }

  @CallSecurity(NavigationLogicOnly)
  public async interzoneSkeleton(): Promise<PlaceNode[]> {
    await this.ensureWarm();
    return PlaceNode.find<PlaceNode>({ crossesZone: true });
  }

  /** Run the shared invariants over the projected nodes. */
  @CallSecurity(NavigationLogicOnly)
  public async checkGraph(scope?: string): Promise<GraphFinding[]> {
    await this.ensureWarm();
    // ⭐ The invariants judge AUTHORED content; a copy's soundness is its
    // plan's, checked from the rows by `lint:locations` (D7).
    // ⭐ A scoped check (every content row save) reads the row's
    // NEIGHBORHOOD — its own nodes and the nodes its edges name — which is
    // everything a scoped finding consults (reachability, the one rule
    // that needs the whole graph, runs only unscoped). sweep-2 Q1.
    const source = scope ? await this.neighborhoodOf(scope) : await this.allNodes();
    const all = source.filter((n) => n.origin !== 'copy');
    const nodes: GraphNode[] = all.map((n) => n.toGraphNode());
    this.markEntrances(nodes);
    return new GraphInvariants(nodes).findings(scope);
  }

  /* ── the projection ─────────────────────────────────────────────── */

  /**
   * Every location row, split by what it is.
   *
   * ⚠⚠ Enumerated **by CLASS**, never by path infix. Place rows are not
   * all under a `/place/` segment — several predate the
   * `<root>/<branch>/` pattern — so an infix filter would skip them
   * silently, which is how a gate becomes a gate-shaped comment. The
   * class verdict is computed once per class and cached.
   */
  private async locationRows(): Promise<{
    all: Template[];
    places: Template[];
    warrens: Template[];
  }> {
    // Every row: every template path starts with `/`.
    const all = await Template.findByPathInfix('/');
    const places: Template[] = [];
    const warrens: Template[] = [];
    for (const row of all) {
      if (!row.class) continue;
      // ⭐ A kind (`abstract: true`) is never a place: one row is one
      // place, and a parent row is no row of anywhere (place-rows D1).
      if (row.isAbstract()) continue;
      const kind = await this.kindOf(row.class);
      if (kind === 'place') places.push(row);
      else if (kind === 'warren') warrens.push(row);
    }
    return { all, places, warrens };
  }

  /**
   * Is this class a place, a kind of place, a warren, or none of those?
   *
   * ⭐ A **place** is a Place that composes `SingletonMixin` — *one
   * row IS one place*. Everything else that is a Place is a KIND,
   * minted many times through a warren or a programme, and is not a
   * node: the elastic half of the world is perceived live and never
   * stored.
   */
  private async kindOf(classPath: string): Promise<ClassKind> {
    const cached = this.classKinds.get(classPath);
    if (cached !== undefined) return cached;
    let verdict: ClassKind = 'other';
    try {
      const cls = (await StuffApi.loadClassByPath(classPath)) as {
        prototype?: unknown;
      };
      if (typeof cls === 'function') {
        if (cls.prototype instanceof CirculationWarren) verdict = 'warren';
        else if (cls.prototype instanceof Place) {
          verdict = MixinApi.hasMixin(
            cls as never,
            Mixins.Singleton,
          )
            ? 'place'
            : 'kind';
        }
      }
    } catch {
      verdict = 'other';
    }
    this.classKinds.set(classPath, verdict);
    return verdict;
  }

  /** Upsert the node for a place row. */
  /* ── the record's queries, private to their one consumer ──────────
   *
   * ⭐ They were statics on `PlaceNode` first (the `ParcelRecord`
   * shape). `lint:lib-statics` refused seven new statics on a non-Api
   * class, and asking its question — *does this answer something about
   * the TYPE or about the WORLD?* — gave the better placement: this
   * registry is the record's only consumer, so a public finder surface
   * was offering reads nobody outside performs.
   */

  /** The one node with this identity, or null. */
  private async findNode(identity: string): Promise<PlaceNode | null> {
    const rows = await PlaceNode.find<PlaceNode>({ identity });
    return rows[0] ?? null;
  }

  /** Every node — the rebuild's and the full check's input. */
  /** Materialized views, keyed by extent, valid for one generation. */
  private views = new Map<string, KnowledgeGraph>();
  private viewGeneration = -1;

  private async allNodes(): Promise<PlaceNode[]> {
    return PlaceNode.find<PlaceNode>({});
  }

  /**
   * Every node whose identity sits at or under `extent` — a range on the
   * indexed `identity` (`'0'` is the character after `/`), never the whole
   * table.
   */
  private async nodesUnderExtent(extent: string): Promise<PlaceNode[]> {
    return PlaceNode.find<PlaceNode>({
      $or: [
        { identity: extent },
        { identity: { $gte: `${extent}/`, $lt: `${extent}0` } },
      ],
    });
  }

  /**
   * The nodes a scoped check of `scope` consults: the nodes it is (by
   * identity or by row) and the nodes their edges name. Two indexed reads.
   */
  private async neighborhoodOf(scope: string): Promise<PlaceNode[]> {
    const subject = await PlaceNode.find<PlaceNode>({
      $or: [{ identity: scope }, { template: scope }],
    });
    const have = new Set(subject.map((n) => n.identity));
    const named = new Set<string>();
    for (const node of subject) {
      for (const edge of node.edges) {
        if (edge.slot) continue;
        const target = edge.to || edge.toPath || null;
        if (target && !have.has(target)) named.add(target);
      }
    }
    if (named.size === 0) return subject;
    const far = await PlaceNode.find<PlaceNode>({ identity: { $in: [...named] } });
    return [...subject, ...far];
  }

  /** Drop every node NOT stamped with `generation` — the rebuild sweep. */
  private async sweepStaleGenerations(generation: number): Promise<number> {
    // ⭐ A copy's node is not derivable from the rows, so no rebuild can
    // sweep it: it leaves only by `retireCopy` (zone-instancing D7).
    const stale = (await this.allNodes()).filter(
      (n) => n.origin !== 'copy' && n.generation !== generation,
    );
    for (const row of stale) await row.delete();
    return stale.length;
  }

  private async writeTemplateNode(row: Template, generation: number): Promise<void> {
    const data = (row.data ?? {}) as Record<string, unknown>;
    const node =
      (await this.findNode(row.path)) ?? new PlaceNode();
    node.identity = row.path;
    node.template = row.path;
    node.origin = 'template';
    node.zone = (await ZoneApi.zonePathFor(row.path)) ?? '';
    node.address = typeof data._address === 'string' ? data._address : '';
    node.coords = this.coordsOf(data);
    node.edges = await this.edgesOf(data);
    node.published = this.publishedAt(row.path);
    node.travel = this.travelOf(data);
    node.crossesZone = await this.crossesZone(node);
    node.generation = generation;
    await node.save();
  }

  /**
   * Upsert the nodes a warren's PLAN declares — its circulation.
   *
   * ⭐ Each node's `template` is **the warren's row**, not the
   * circulation class: the `plan:` is authored on the warren, so the
   * warren's row is what an author would go and edit, which is the one
   * thing `template` is for. The circulation class is code.
   *
   * ⚠⚠ **No slot stubs**, and this departs from the plan's D4
   * deliberately. D4 projects one `{to: null, slot}` stub per frontage
   * so the graph knows there are gates on a node. But every invariant
   * skips a stub by definition, the router cannot route over an edge
   * with no destination, and a player's map of lot-7 is carried by the
   * HANDLE (B3), not by a stub here — so a stub has no reader. Shipping
   * declared data with no consumer is the dead-capability failure this
   * repo keeps paying for; when the router wants frontages it can add
   * them together with the thing that reads them.
   */
  private async writePlanNodes(row: Template, generation: number): Promise<number> {
    const data = (row.data ?? {}) as Record<string, unknown>;
    const parentExtent =
      typeof data.parentExtent === 'string' ? data.parentExtent : '';
    if (!parentExtent) return 0;
    let plan: PlatPlan;
    try {
      plan = PlatPlan.parse(
        (data.plan ?? null) as Record<string, unknown> | null,
      );
    } catch {
      return 0;
    }
    // ⚠ A linear plan's `nodesInOrder` is UNBOUNDED — it enumerates to
    // `maxNodes`. The cap is the authored capacity, so a dorm projects
    // the floors it can actually let rather than a hundred.
    const capacity =
      typeof data.defaultCapacity === 'number' ? data.defaultCapacity : 0;
    const cap = plan.shape === 'linear' ? Math.max(1, Math.ceil(capacity / 12)) : 100;
    const nodeIds = plan.nodesInOrder(cap);
    let written = 0;
    for (const nodeId of nodeIds) {
      const authored = plan.authoredPathOf(nodeId);
      // An AUTHORED circulation node IS a content row, so it is already
      // projected as a template node; the plan only contributes its
      // spine edges, which that row's own `exits:` declare.
      if (authored) continue;
      const identity = plan.nodeIdentityOf(nodeId, parentExtent);
      const node =
        (await this.findNode(identity)) ?? new PlaceNode();
      node.identity = identity;
      node.template = row.path;
      node.origin = 'plan';
      node.zone = (await ZoneApi.zonePathFor(parentExtent)) ?? '';
      node.address = '';
      node.coords = null;
      node.edges = this.planEdges(plan, nodeId, parentExtent);
      node.published = this.publishedAt(parentExtent);
      node.travel = null;
      node.crossesZone = false;
      node.generation = generation;
      await node.save();
      written++;
    }
    return written;
  }

  /** The spine: back to the predecessor, and onward to the successor. */
  private planEdges(
    plan: PlatPlan,
    nodeId: string,
    parentExtent: string,
  ): StoredEdge[] {
    const out: StoredEdge[] = [];
    const predecessor = plan.predecessorOf(nodeId);
    if (predecessor) {
      // The direction FROM the predecessor onward is the plan's; the
      // way back from here is its cardinal inverse.
      const onward = plan.onwardDirectionOf(predecessor);
      const back = NavigationApi.invertDirection(onward);
      out.push({
        dir: back ?? onward,
        to: plan.nodeIdentityOf(predecessor, parentExtent),
        bidirectional: true,
      });
    }
    return out;
  }

  private coordsOf(data: Record<string, unknown>): [number, number, number] | null {
    const raw = data.coords;
    if (!raw || typeof raw !== 'object') return null;
    const c = raw as Record<string, unknown>;
    const n = (v: unknown): number => (typeof v === 'number' ? v : 0);
    if (c.x === undefined && c.y === undefined && c.z === undefined) return null;
    return [n(c.x), n(c.y), n(c.z)];
  }

  /**
   * Project a row's authored `exits:` map.
   *
   * ⭐⭐ **Three fields were added here, and they are what makes a lane
   * DERIVABLE from the index.** Before them the projection could cost
   * a wagon's route but not say whether a wagon may take it, so the
   * only way to compile a lane was to walk live exits one at a time —
   * which is exactly what `LaneCatalogue.induce` did, and why.
   *
   * - `media` + `wheelPassable` come off the edge spec **or the kind
   *   row**, because a stair declares `media: ['ground'],
   *   wheelPassable: false` once on the kind and every stair installed
   *   from it inherits that. Reading only the edge spec would have
   *   projected an empty media list for every kinded exit in the
   *   realm, which reads as *admits everything*.
   * - `conditional` is the kind's alone (⭐ a ford is a ford wherever
   *   it is laid), and it is the honest middle between pretending the
   *   index knows the river's level and saying nothing about the ford
   *   at all.
   *
   * ⛔ **A `blocked: true` spec projects NO EDGE.** An authored block
   * is a way that is not there — not a way the search has to refuse —
   * and leaving it in the index would make every consumer re-derive
   * the same exclusion. ⚠ Measured: there are ZERO authored
   * `blocked: true` specs in all of content, so this rule ships
   * exercised only by its own test.
   *
   * Async now, for one `Template.findByPath` per KINDED edge. Kinds
   * are few and the read is cached by the template layer; the
   * alternative was resolving class files from the projection, which
   * is a boundary this must not cross.
   */
  private async edgesOf(data: Record<string, unknown>): Promise<StoredEdge[]> {
    const raw = data.exits;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
    const out: StoredEdge[] = [];
    for (const [dir, spec] of Object.entries(raw as Record<string, unknown>)) {
      if (!spec || typeof spec !== 'object') continue;
      const s = spec as Record<string, unknown>;
      if (s.blocked === true) continue;
      const dest = typeof s.destination === 'string' ? s.destination : null;
      const kind = typeof s.kind === 'string' ? s.kind : null;
      const kindRow = kind ? await this.kindRowOf(kind) : null;
      const kindData = kindRow?.data ?? null;
      const media = Array.isArray(s.media)
        ? (s.media as unknown[]).filter((m): m is string => typeof m === 'string')
        : Array.isArray(kindData?.media)
          ? (kindData.media as unknown[]).filter(
              (m): m is string => typeof m === 'string',
            )
          : null;
      const wheels =
        typeof s.wheelPassable === 'boolean'
          ? s.wheelPassable
          : typeof kindData?.wheelPassable === 'boolean'
            ? (kindData.wheelPassable as boolean)
            : null;
      const conditional =
        s.conditional === true ||
        kindData?.conditional === true ||
        (kindRow !== null && (await this.conditionalClass(kindRow.class)));
      out.push({
        dir,
        to: dest,
        toPath: dest,
        ...(s.bidirectional === undefined ? {} : { bidirectional: s.bidirectional === true }),
        ...(s.oneWay === true ? { oneWay: true } : {}),
        ...(typeof s.door === 'string' ? { door: s.door } : {}),
        ...(typeof s.edgeMinutes === 'number' ? { minutes: s.edgeMinutes } : {}),
        ...(kind !== null ? { kind } : {}),
        ...(media !== null && media.length > 0 ? { media } : {}),
        ...(wheels === false ? { wheelPassable: false } : {}),
        ...(conditional ? { conditional: true } : {}),
      });
    }
    return out;
  }

  /**
   * An exit-KIND row's `data:` and `class:`, or null. ⚠ Reads the row as
   * DATA — the projection's standing rule (it is a projection of authored
   * content, not of live objects); the class path is read only for the
   * class's own static fact (`conditionalClass`), never instanced.
   */
  private async kindRowOf(
    kind: string,
  ): Promise<{ data: Record<string, unknown> | null; class: string | null } | null> {
    const row = await Template.findByPath(kind);
    if (!row) return null;
    const data = row.data;
    return {
      data:
        data && typeof data === 'object' && !Array.isArray(data)
          ? (data as Record<string, unknown>)
          : null,
      class: typeof row.class === 'string' && row.class !== '' ? row.class : null,
    };
  }

  /**
   * ⭐ Whether an exit class is the kind of way that sometimes is not
   * there — its `static conditional` (idea-rows D13: a ford is a ford
   * because of what it is, so its kind row states nothing). Loaded
   * through the class loader, as `kindOf` does; a class that is not an
   * `Exit`, or does not load, is not conditional.
   */
  private async conditionalClass(classPath: string | null): Promise<boolean> {
    if (classPath === null) return false;
    const cached = this.conditionalClasses.get(classPath);
    if (cached !== undefined) return cached;
    let verdict = false;
    try {
      const cls = await StuffApi.loadClassByPath(classPath);
      verdict =
        typeof cls === 'function' &&
        (cls === Exit || cls.prototype instanceof Exit) &&
        (cls as typeof Exit).conditional;
    } catch {
      // @quiet a kind row whose class does not load is lint:instanceable's
      // finding at build time; the projection carries no caveat for it.
      verdict = false;
    }
    this.conditionalClasses.set(classPath, verdict);
    return verdict;
  }

  /**
   * What a travel network advertises here — read as DATA, by field name
   * (`seatIn` + `routes`), because the kernel names no pack class.
   *
   * ⚠ This couples the projection to the tpa pack's field names without
   * importing it. Recorded as a lean rather than hidden: the
   * alternative is a kernel `TravelNode` ROW shape, which is the
   * router build's to design.
   */
  private travelOf(data: Record<string, unknown>): NodeTravel | null {
    if (typeof data.seatIn !== 'string' || !Array.isArray(data.routes)) {
      return null;
    }
    const routes = data.routes
      .map((r) => {
        if (!r || typeof r !== 'object') return null;
        const o = r as Record<string, unknown>;
        if (typeof o.to !== 'string') return null;
        return {
          to: o.to,
          fee: typeof o.fee === 'number' ? o.fee : 0,
          departures: typeof o.departures === 'string' ? o.departures : null,
        };
      })
      .filter((r): r is NodeTravel['routes'][number] => r !== null);
    return {
      role: typeof data.directionality === 'string' ? data.directionality : 'both',
      boardLabel: typeof data.boardLabel === 'string' ? data.boardLabel : null,
      routes,
    };
  }

  /** Is the covering parcel published? Absent claim means live content. */
  private publishedAt(path: string): boolean {
    const parcel = ParcelApi.coveringParcelOfSync(path);
    return parcel?.isPublished() ?? true;
  }

  /** Does any edge leave this node's zone? */
  private async crossesZone(node: PlaceNode): Promise<boolean> {
    if (node.zone === '') return false;
    for (const edge of node.edges) {
      const target = edge.to ?? edge.toPath;
      if (!target) continue;
      const farZone = await ZoneApi.zonePathFor(target);
      if (farZone !== null && farZone !== node.zone) return true;
    }
    return false;
  }

  /**
   * A zone's entrances, derived: a node with an inbound cross-zone
   * edge, plus every travel stop, plus the default start location.
   */
  private markEntrances(nodes: GraphNode[]): void {
    const byIdentity = new Map(nodes.map((n) => [n.identity, n]));
    for (const node of nodes) {
      for (const edge of node.edges) {
        const far = edge.to ? byIdentity.get(edge.to) : undefined;
        if (!far || !far.zone || far.zone === node.zone) continue;
        far.entrance = true;
      }
    }
  }
}
