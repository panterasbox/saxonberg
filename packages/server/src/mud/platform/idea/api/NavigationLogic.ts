// NavigationLogic — the hot-reloadable logic singleton behind
// NavigationApi. (Doc comment lives on the class declaration below so
// @internal lands on the reflection TypeDoc emits, not on the module.)

import type { Stuff } from '../../../lib/stuff/Stuff';
import type Structure from '../../../lib/structure/Structure';
import type { AttachmentKind, SkylineEntry, SkylineQuery } from '../../../api/navigation';
import type { GeoPosition } from '../../../lib/expanse/GeoPosition';
import type { Vantage } from '../../../lib/perception/Vantage';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { SecurityApi } from '../../../api/security';
import { MixinApi } from '../../../api/mixin';
import { Mixins } from '../../../lib/mixin';
import type LocationGraphRegistry from '../registry/LocationGraphRegistry';
import type { CopyRoom, PlaceNode } from '../../../lib/place/PlaceNode';
import type { GraphFinding } from '../../../lib/place/GraphInvariants';
import { DocumentApi } from '../../../api/document';
import { SubscriptionApi } from '../../../api/subscription';
import { StandingApi } from '../../../api/standing';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import type { MapCopySnapshot, TaggedPath, WireClaim } from '@saxonberg/types';
import { WorldClockApi } from '../../../api/worldclock';
import type {
  MapClaim,
  MapDocument,
} from '../../../lib/place/MapClaim';
import type { CardinalDirection } from '../../../api/navigation';
import { Traversal } from '../../../lib/place/Traversal';
import type { Leg } from '../../../lib/place/Traversal';
import {
  TravelProfile,
  OmnivorousTravelProfile,
  type TravelProfileSpec,
} from '../../../lib/place/TravelProfile';
import {
  KnowledgeGraph,
  type ClaimLike,
  type KnownWay,
} from '../../../lib/place/KnowledgeGraph';
import type {
  RouteAssumption,
  RouteLeg,
  RouteOutcome,
  RoutePlan,
  RouteSource,
} from '../../../lib/place/RoutePlan';
import { ScheduleApi } from '../../../api/schedule';

/** Where the graph registry stands. */
const GRAPH_REGISTRY_PATH = '/platform/idea/registry/LocationGraphRegistry';

/**
 * The registry, or null before it has warmed.
 *
 * ⚠ `null` is a real answer and every caller treats it as one: the
 * registry is booted from the platform pack's manifest, and plenty runs
 * before that — the installer's own 2,500 row writes, every unit test
 * that never boots a world. A graph read before the warm answers
 * *nothing yet*, not *no such place*, which is why the projection hook
 * checks `isGraphWarm()` first rather than relying on these to no-op.
 */
/**
 * The live Structure among `paths` that `place` is a member of, innermost
 * (longest extent) first — a wing inside a mansion answers before it.
 */
/** A thing that answers the Structure shape. */
function isStructure(s: Stuff): s is Stuff & Structure {
  const c = s as Partial<Structure>;
  return typeof c.hasMember === 'function' && typeof c.getExtent === 'function';
}

function innermostStructure(
  place: string,
  paths: readonly string[],
  live: readonly Stuff[] = [],
): Structure | null {
  let best: Structure | null = null;
  const consider = (s: Stuff | undefined): void => {
    if (!s || s.isDestroyed()) return;
    if (!isStructure(s) || !s.hasMember(place)) return;
    if (best === null || s.getExtent().length > best.getExtent().length) best = s;
  };
  // Structural: a value import of `Structure` here closes a module cycle.
  for (const p of paths) consider(StuffApi.findByTemplatePath(p) as Stuff | undefined);
  for (const s of live) consider(s);
  return best;
}

/**
 * ⭐ A keyed handle (`row#key`) is never a row: the structure a keyed room
 * belongs to is its warren's answer, asked of the room
 * (`Place.structure()`), never of a path (the handle
 * scan is gone). Said loudly: a caller that passes one asks the wrong
 * question.
 */
function refuseHandle(path: string): void {
  if (path.includes('#')) {
    throw new TypeError(
      `NavigationApi.structureAt('${path}'): a keyed room's structure is its warren's — ask the place (Place.structure())`,
    );
  }
}

function registry(): LocationGraphRegistry | null {
  return (
    StuffApi.findByTemplatePath<LocationGraphRegistry>(GRAPH_REGISTRY_PATH) ??
    null
  );
}

/**
 * Offsets keyed by long-form direction name.
 *
 * y grows north (matches "map up"); z grows up (standard).
 */
const DIRECTION_OFFSETS: Record<CardinalDirection, [number, number, number]> = {
  north: [0, 1, 0],
  south: [0, -1, 0],
  east: [1, 0, 0],
  west: [-1, 0, 0],
  northeast: [1, 1, 0],
  northwest: [-1, 1, 0],
  southeast: [1, -1, 0],
  southwest: [-1, -1, 0],
  up: [0, 0, 1],
  down: [0, 0, -1],
};

/**
 * Alias → canonical long form. Keys are lower-cased tokens the parser will
 * see (`n`, `ne`, `u`, `d`, ...).
 *
 * ⚠ **DERIVED (magic) — the table only.** MQL never rewrites a word with
 * it: an exit answers to `n` because `Exit.getKeywords()` folds its
 * direction's short forms (`shortFormsOf`) into its own keywords, and the
 * bare-verb aliases (`n` → `go n`) pass the word through untouched.
 */
const DIRECTION_ALIASES: Record<string, CardinalDirection> = {
  n: 'north',
  north: 'north',
  s: 'south',
  south: 'south',
  e: 'east',
  east: 'east',
  w: 'west',
  west: 'west',
  ne: 'northeast',
  northeast: 'northeast',
  nw: 'northwest',
  northwest: 'northwest',
  se: 'southeast',
  southeast: 'southeast',
  sw: 'southwest',
  southwest: 'southwest',
  u: 'up',
  up: 'up',
  d: 'down',
  down: 'down',
};

/** Inverses for the 10 cardinals (used for arrival messages). */
const DIRECTION_INVERSES: Record<CardinalDirection, CardinalDirection> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
  northeast: 'southwest',
  northwest: 'southeast',
  southeast: 'northwest',
  southwest: 'northeast',
  up: 'down',
  down: 'up',
};

const CARDINALS: readonly CardinalDirection[] = [
  'north',
  'south',
  'east',
  'west',
  'northeast',
  'northwest',
  'southeast',
  'southwest',
  'up',
  'down',
];

/** Module-private canonical lookup — shared by every method below. */
function normalize(input: string): CardinalDirection | undefined {
  return DIRECTION_ALIASES[input.trim().toLowerCase()];
}

const NavigationApiCallers = SecurityPolicies.FromModule('/api/navigation#NavigationApi'
);

/**
 * What travels down a leg while a route is being searched: where I am,
 * where I came from, and by which way. ⭐ Carrying the predecessor
 * rather than observing it is what makes a cheapest-first search
 * record the CHEAPEST arrival — see `planOver`.
 */
/** What a reach answers: the places, the ways between them, the cost. */
export interface ReachResult {
  reached: string[];
  edges: Array<{ from: string; to: string; dir: string }>;
  expanded: number;
  /** ⚠ `true` means the set is a FLOOR — the budget ran out. */
  exhausted: boolean;
}

interface StepCarry {
  at: string;
  from: string | null;
  way: KnownWay | null;
}

/**
 * NavigationLogic — the hot-reloadable logic singleton behind
 * {@link NavigationApi}.
 *
 * Holds the canonical direction table (offsets, aliases, inverses) and
 * the lookup methods. Lives at `/platform/idea/api/navigation`; `NavigationApi`'s
 * statics forward here via `StuffApi.singletonSync`. Each public method
 * is gated `FromModule('/api/navigation#NavigationApi')` (per-method,
 * not class-level — see {@link MaterialLogic} for why).
 *
 * The direction constants and the `CardinalDirection` vocabulary are
 * *placed* here (constants are placed, not re-exported); the type is
 * re-exported type-only from the Api face. Internal lookups go through
 * the module-private `normalize` free function rather than
 * `this.normalizeDirection`, so there are no intra-singleton self-calls
 * to trip the gate.
 *
 * @internal
 */
/**
 * The write in flight per map document (`<viewer>|<locality>`), so writes to
 * one document run one after another. Runtime only; module-level so it
 * survives the logic singleton's HMR recreate.
 */
const mapWrites = new Map<string, Promise<void>>();
/** The claims gathering for each document's next save (one beat). */
const mapBatches = new Map<string, { claims: MapClaim[]; done: Promise<void> }>();

/**
 * ⭐ A map kept for the length of a visit and never written down (owner,
 * review: a guest is exactly the newcomer the navigation card is for). An
 * owner key that starts {@link SESSION_MAP_PREFIX} files here, in memory,
 * `<owner>` → `<locality>` → claims; every reader and writer of the map
 * goes through `readMapRows` / `saveMapRow`, so the copy,
 * the crumbs and `route` see one map whichever store holds it. Bounded:
 * a guest's map is dropped when the guest is (`forgetSessionMap`, from
 * `Avatar.onDestruct`), and the oldest past {@link SESSION_MAP_CAP} owners.
 */
const SESSION_MAP_PREFIX = 'session:';
const SESSION_MAP_CAP = 500;
const sessionMaps = new Map<string, Map<string, MapClaim[]>>();

@Unshadowable
export class NavigationLogic extends ApiLogic {
  /** The map rows for an owner and a locality prefix — from memory for a session map. */
  private static async readMapRows(
    viewerKey: string,
    localityPrefix: string,
  ): Promise<Array<{ path: string; data: Record<string, unknown> }>> {
    if (!viewerKey.startsWith(SESSION_MAP_PREFIX)) return DocumentApi.readMaps(viewerKey, localityPrefix);
    const docs = sessionMaps.get(viewerKey);
    if (!docs) return [];
    const rows: Array<{ path: string; data: Record<string, unknown> }> = [];
    for (const [locality, claims] of docs) {
      if (localityPrefix && locality !== localityPrefix && !locality.startsWith(`${localityPrefix}/`)) continue;
      rows.push({ path: `/session/map/${locality}`, data: { locality, claims } as unknown as Record<string, unknown> });
    }
    return rows;
  }

  /** Save one map document — in memory for a session map. */
  private static async saveMapRow(viewerKey: string, locality: string, claims: MapClaim[]): Promise<void> {
    if (!viewerKey.startsWith(SESSION_MAP_PREFIX)) {
      await DocumentApi.saveMap(viewerKey, locality, { locality, claims } as unknown as Record<string, unknown>);
      return;
    }
    let docs = sessionMaps.get(viewerKey);
    if (!docs) {
      if (sessionMaps.size >= SESSION_MAP_CAP) {
        const oldest = sessionMaps.keys().next().value;
        if (oldest !== undefined) sessionMaps.delete(oldest);
      }
      docs = new Map();
      sessionMaps.set(viewerKey, docs);
    }
    docs.set(locality, claims);
  }

  /** See {@link NavigationApi.forgetSessionMap}. */
  @CallSecurity(NavigationApiCallers)
  public forgetSessionMap(ownerKey: string): void {
    if (ownerKey.startsWith(SESSION_MAP_PREFIX)) sessionMaps.delete(ownerKey);
  }

  /** See {@link NavigationApi.normalizeDirection}. */
  @CallSecurity(NavigationApiCallers)
  public normalizeDirection(input: string): CardinalDirection | undefined {
    return normalize(input);
  }

  /** See {@link NavigationApi.invertDirection}. */
  @CallSecurity(NavigationApiCallers)
  public invertDirection(direction: string): CardinalDirection | undefined {
    const canonical = normalize(direction);
    if (!canonical) return undefined;
    return DIRECTION_INVERSES[canonical];
  }

  /** See {@link NavigationApi.shortFormsOf}. */
  @CallSecurity(NavigationApiCallers)
  public shortFormsOf(direction: string): string[] {
    const canonical = normalize(direction);
    if (!canonical) return [];
    return Object.keys(DIRECTION_ALIASES).filter(
      (k) => k !== canonical && DIRECTION_ALIASES[k] === canonical,
    );
  }

  /** See {@link NavigationApi.directionOffset}. */
  @CallSecurity(NavigationApiCallers)
  public directionOffset(
    direction: string
  ): [number, number, number] | undefined {
    const canonical = normalize(direction);
    if (!canonical) return undefined;
    return DIRECTION_OFFSETS[canonical];
  }

  /** See {@link NavigationApi.isCardinalDirection}. */
  @CallSecurity(NavigationApiCallers)
  public isCardinalDirection(direction: string): boolean {
    return normalize(direction) !== undefined;
  }

  /** See {@link NavigationApi.cardinalDirections}. */
  @CallSecurity(NavigationApiCallers)
  public cardinalDirections(): readonly CardinalDirection[] {
    return CARDINALS;
  }

  /* ── the location graph ─────────────────────────────────────────────
   *
   * ⭐ Every method here is STRING-KEYED and takes plain data. Nothing
   * takes a `Stuff`: `NavigationApi` is not on `lint:object-verbs`'s
   * exempt list, and it should not be — the graph is addressed by
   * identity, which is a string, and a method that took a live place
   * would be asking its caller to have stood one up.
   *
   * ⚠ The state and the projection live on `LocationGraphRegistry`
   * (the `AddressRegistry` → `AddressLogic` arrangement): the index
   * must survive a reload of this file, and a reload of the registry
   * re-clones it and rebuilds idempotently.
   */

  /**
   * ⭐ What the graph has on record about a place, read from wherever the
   * reader stands. A `look` asks what is attached to the room and what is on
   * its horizon, and the registry stands in the field, so without this every
   * look inside a circle was refused (#378). Reads of the record only: what
   * writes the graph goes to the registry directly and stays denied there.
   */
  private onRecord<T>(ask: (graph: LocationGraphRegistry) => T, none: T): T {
    const reg = registry();
    return reg === null ? none : SecurityApi.projectAcross(reg, undefined, () => ask(reg), this);
  }

  /** See {@link NavigationApi.isGraphWarm}. */
  @CallSecurity(NavigationApiCallers)
  public isGraphWarm(): boolean {
    return registry()?.isWarm() ?? false;
  }

  /** See {@link NavigationApi.rebuildGraph}. */
  @CallSecurity(NavigationApiCallers)
  public async rebuildGraph(): Promise<number> {
    return (await registry()?.rebuild()) ?? 0;
  }

  /** See {@link NavigationApi.projectRow}. */
  @CallSecurity(NavigationApiCallers)
  public async projectRow(path: string): Promise<void> {
    await registry()?.projectRow(path);
  }

  /** See {@link NavigationApi.removeRow}. */
  @CallSecurity(NavigationApiCallers)
  public async removeRow(path: string): Promise<void> {
    await registry()?.removeRow(path);
  }

  /** See {@link NavigationApi.reprojectExtent}. */
  @CallSecurity(NavigationApiCallers)
  public async reprojectExtent(extent: string): Promise<number> {
    return (await registry()?.reprojectExtent(extent)) ?? 0;
  }

  /** See {@link NavigationApi.node}. */
  @CallSecurity(NavigationApiCallers)
  public async node(identity: string): Promise<PlaceNode | null> {
    return (await registry()?.node(identity)) ?? null;
  }

  /** See {@link NavigationApi.attachedTo}. */
  @CallSecurity(NavigationApiCallers)
  public async attachedTo(path: string, kind?: AttachmentKind): Promise<string[]> {
    return this.onRecord(async (g) => g.attachedTo(path, kind), Promise.resolve([]));
  }

  /** See {@link NavigationApi.standInPlace}. */
  @CallSecurity(NavigationApiCallers)
  public async standInPlace(path: string): Promise<Stuff | null> {
    const stands = (): boolean => StuffApi.findByTemplatePath(path) !== undefined;
    const held = stands() ? null : ((await registry()?.writtenInto(path)) ?? null);
    if (held !== null) {
      // Loaded here and not at the top: both import what imports this.
      const { default: Place } = await import('../../../lib/stuff/Place');
      const { ContainmentApi } = await import('../../../api/containment');
      const room = await StuffApi.classForRef(held);
      if (!(room.prototype instanceof Place)) {
        throw new Error(`'${path}' has no place: '${held}', which writes it in, is not one`);
      }
      // A room an elastic warren mints is asked of the warren, never made by its row.
      await (MixinApi.hasMixin(room, Mixins.Lounge) ? ContainmentApi.resolveLanding(held) : StuffApi.singleton<Stuff>(held));
      // Laid out by its room, or not there any more: never made by this.
      if (!stands()) return null;
    }
    // The singleton door, for what stands too: it waits for one still being laid down.
    return StuffApi.singleton<Stuff>(path);
  }

  /** See {@link NavigationApi.attachedWithin}. */
  @CallSecurity(NavigationApiCallers)
  public async attachedWithin(extent: string, kind?: AttachmentKind): Promise<string[]> {
    return (await registry()?.attachedWithin(extent, kind)) ?? [];
  }

  /** See {@link NavigationApi.structureAt}. */
  @CallSecurity(NavigationApiCallers)
  public async structureAt(path: string): Promise<Structure | null> {
    refuseHandle(path);
    const paths = await this.onRecord(async (g) => g.attachedTo(path, 'structure'), Promise.resolve([]));
    await Promise.all(paths.map((p) => StuffApi.singleton(p).catch(() => null)));
    return innermostStructure(path, paths, this.onRecord((g) => g.liveStructuresAt(path), []));
  }

  /** See {@link NavigationApi.structureAtNow}. */
  @CallSecurity(NavigationApiCallers)
  public structureAtNow(path: string): Structure | null {
    refuseHandle(path);
    return this.innermostNow(path);
  }

  private innermostNow(path: string): Structure | null {
    return innermostStructure(
      path,
      this.onRecord((g) => g.attachedNow(path, 'structure'), []),
      this.onRecord((g) => g.liveStructuresAt(path), []),
    );
  }

  /** See {@link NavigationApi.attachStructure}. */
  @CallSecurity(NavigationApiCallers)
  public attachStructure(extent: string, structure: Structure): void {
    registry()?.attachStructure(extent, structure);
  }

  /** See {@link NavigationApi.recordCopy}. */
  @CallSecurity(NavigationApiCallers)
  public async recordCopy(zone: string, rooms: readonly CopyRoom[]): Promise<number> {
    return (await registry()?.recordCopy(zone, rooms)) ?? 0;
  }

  /** See {@link NavigationApi.retireCopy}. */
  @CallSecurity(NavigationApiCallers)
  public async retireCopy(zone: string): Promise<number> {
    return (await registry()?.retireCopy(zone)) ?? 0;
  }

  /** See {@link NavigationApi.detachStructure}. */
  @CallSecurity(NavigationApiCallers)
  public detachStructure(extent: string, structure: Structure): void {
    registry()?.detachStructure(extent, structure);
  }

  /** See {@link NavigationApi.skylineNow}. */
  @CallSecurity(NavigationApiCallers)
  public skylineNow(vantage: Vantage, query: SkylineQuery): SkylineEntry[] {
    return this.onRecord((g) => g.skylineNow(vantage, query), []);
  }

  /** See {@link NavigationApi.skylineReady}. */
  @CallSecurity(NavigationApiCallers)
  public async skylineReady(): Promise<void> {
    await this.onRecord(async (g) => g.skylineReady(), Promise.resolve());
  }

  /** See {@link NavigationApi.markPointNow}. */
  @CallSecurity(NavigationApiCallers)
  public markPointNow(structurePath: string): GeoPosition | null {
    refuseHandle(structurePath);
    return this.onRecord((g) => g.markPointNow(structurePath), null);
  }

  /** See {@link NavigationApi.attachedNow}. */
  @CallSecurity(NavigationApiCallers)
  public attachedNow(path: string, kind?: AttachmentKind): string[] {
    return this.onRecord((g) => g.attachedNow(path, kind), []);
  }

  /** See {@link NavigationApi.nodesInZone}. */
  @CallSecurity(NavigationApiCallers)
  public async nodesInZone(zonePath: string): Promise<PlaceNode[]> {
    return (await registry()?.nodesInZone(zonePath)) ?? [];
  }

  /** See {@link NavigationApi.nodesInExtent}. */
  @CallSecurity(NavigationApiCallers)
  public async nodesInExtent(extent: string): Promise<PlaceNode[]> {
    return (await registry()?.nodesInExtent(extent)) ?? [];
  }

  /** See {@link NavigationApi.pointingAt}. */
  @CallSecurity(NavigationApiCallers)
  public async pointingAt(identity: string): Promise<PlaceNode[]> {
    return (await registry()?.pointingAt(identity)) ?? [];
  }

  /** See {@link NavigationApi.interzoneSkeleton}. */
  @CallSecurity(NavigationApiCallers)
  public async interzoneSkeleton(): Promise<PlaceNode[]> {
    return (await registry()?.interzoneSkeleton()) ?? [];
  }

  /** See {@link NavigationApi.checkGraph}. */
  @CallSecurity(NavigationApiCallers)
  public async checkGraph(scope?: string): Promise<GraphFinding[]> {
    return (await registry()?.checkGraph(scope)) ?? [];
  }


  /* ── routing ─────────────────────────────────────────────────────────
   *
   * ⭐⭐⭐ **A plan is a hypothesis, and the knowledge source is the
   * whole design.** `routeBetween` plans over the WORLD index — an
   * omniscient view, legitimate for a brain whose author declared what
   * it knows and for a compile. `routeOnMap` plans over ONE PERSON'S
   * CLAIMS, and ⛔ cannot reach the index at all: the four core
   * modules it calls through may not import it, and
   * `lint:graph-walks`' second check holds that with no ceiling.
   *
   * ⚠ Every search spends a CALLER-DECLARED BUDGET with no default.
   * Performance is the caller's to bound, because the alternative is
   * the engine deciding how much of the world an NPC may think about —
   * and how much an NPC knows is 100% the author's. Exhaustion is a
   * STATED refusal (`'budget'`), never silently *no way*.
   */

  /** See {@link NavigationApi.routeBetween}. */
  @CallSecurity(NavigationApiCallers)
  public async routeBetween(
    from: string,
    to: string,
    profile: TravelProfileSpec,
    knowledge: { extent?: string },
    budget: number,
  ): Promise<RouteOutcome> {
    const reg = registry();
    // ⚠ A real answer, not a throw: plenty runs before the registry is
    // cloned from the pack manifest. A brain skips the beat; a compile
    // records a problem.
    if (!reg) return { ok: false, reason: 'graph-cold', expanded: 0 };
    const graph = await reg.graphView(knowledge.extent);
    return this.planOver(graph, from, to, profile, 'world', budget);
  }

  /** See {@link NavigationApi.routeOnMap}. */
  @CallSecurity(NavigationApiCallers)
  public async routeOnMap(
    viewerKey: string,
    localityPrefix: string,
    from: string,
    to: string,
    profile: TravelProfileSpec,
    budget: number,
  ): Promise<RouteOutcome> {
    // ⛔⛔ The ONLY read on this path is the person's own claims.
    // There is no registry call here and there must never be one.
    //
    // ⚠ Read through `DocumentApi` directly rather than through
    // `this.readMap(...)`: an intra-singleton self-call goes back out
    // through the security proxy and the per-method
    // `FromModule('/api/navigation#NavigationApi')` gate DENIES it —
    // this file's own header warns about exactly that, which is why
    // the direction lookups use a module-private free function.
    const rows = await NavigationLogic.readMapRows(viewerKey, localityPrefix);
    const maps: MapDocument[] = rows.map((r) => {
      const data = r.data as unknown as MapDocument;
      return {
        locality: typeof data?.locality === 'string' ? data.locality : '',
        claims: Array.isArray(data?.claims) ? data.claims : [],
      };
    });
    const claims: ClaimLike[] = [];
    for (const map of maps) {
      for (const claim of map.claims) {
        // A band is water, not a way, and a Locality is a region, not a
        // place: neither enters a route plan.
        if (claim.kind === 'band' || claim.kind === 'locality') continue;
        claims.push({
          kind: claim.kind,
          place: claim.place,
          ...(claim.dir !== undefined ? { dir: claim.dir } : {}),
          to: claim.to ?? null,
          toLabel: claim.toLabel ?? null,
          channel: claim.channel,
          lastSeen: claim.lastSeen,
          ...(claim.conditional === true ? { conditional: true } : {}),
        });
      }
    }
    const graph = KnowledgeGraph.fromClaims(claims);
    return this.planOver(graph, from, to, profile, 'map', budget);
  }

  /** See {@link NavigationApi.routeOverEdges}. */
  @CallSecurity(NavigationApiCallers)
  public routeOverEdges(
    edges: readonly { from: string; to: string; dir?: string; minutes?: number | null }[],
    from: string,
    to: string,
    budget: number,
  ): RouteOutcome {
    const graph = KnowledgeGraph.fromEdges(edges);
    // ⚠ The OMNIVOROUS profile, by design: an authored edge is the
    // author saying *this way is for this lane*, so there is nothing
    // left to admit. See `KnowledgeGraph.fromEdges`.
    const any = new OmnivorousTravelProfile();
    return this.planOver(graph, from, to, any.toSpec(), 'world', budget, true);
  }

  /** See {@link NavigationApi.reachFrom}. */
  @CallSecurity(NavigationApiCallers)
  public async reachFrom(
    starts: readonly string[],
    profile: TravelProfileSpec,
    knowledge: { extent?: string },
    budget: number,
  ): Promise<ReachResult> {
    const reg = registry();
    if (!reg) {
      return { reached: [], edges: [], expanded: 0, exhausted: false };
    }
    const graph = await reg.graphView(knowledge.extent);
    const traveler = new TravelProfile(profile);
    const seeds = starts.filter((s) => graph.has(s));
    if (seeds.length === 0) {
      return { reached: [], edges: [], expanded: 0, exhausted: false };
    }
    const reached: string[] = [];
    // ⭐ The EDGES the reach used, not only the places it touched. A
    // lane is an adjacency map, not a node set, and rebuilding one
    // from the reached set would mean re-reading every node — so the
    // walk reports what it walked.
    const edges: Array<{ from: string; to: string; dir: string }> = [];
    const walk = new Traversal<string, string[], void>({
      order: 'breadth-first',
      keyOf: (id) => id,
      neighbors: (id) => {
        const legs = this.legsOf(graph, id, traveler);
        for (const leg of legs) {
          edges.push({ from: id, to: leg.node, dir: leg.dir ?? '' });
        }
        return legs;
      },
      bound: { nodes: budget },
      fold: (id) => {
        reached.push(id);
        return reached;
      },
    });
    const out = walk.walkFrom(seeds, { carry: undefined });
    // ⚠ Only edges between places the reach actually ENTERED. A leg
    // out of the last node before the budget ran out points at a place
    // the lane does not contain, and an adjacency entry for it would
    // let a plan step off the end of the lane.
    const inReach = new Set(reached);
    return {
      reached,
      edges: edges.filter((e) => inReach.has(e.from) && inReach.has(e.to)),
      expanded: out.expanded,
      exhausted: out.exhausted === 'nodes',
    };
  }

  /**
   * See {@link NavigationApi.costMatrix}.
   *
   * ⭐⭐ **The all-pairs matrix, and nothing more.** This is the input
   * a tour optimizer needs, and shipping the matrix WITHOUT an
   * optimizer is the decision, not an omission: deciding the order of
   * the stops is the activity. The engine computes what the roads
   * cost; the player decides where to go first.
   */
  @CallSecurity(NavigationApiCallers)
  public async costMatrix(
    places: readonly string[],
    profile: TravelProfileSpec,
    knowledge: { extent?: string },
    budget: number,
  ): Promise<{
    pairs: Array<{ from: string; to: string; minutes: number | null; legs: number | null }>;
    expanded: number;
  }> {
    const reg = registry();
    if (!reg) return { pairs: [], expanded: 0 };
    const graph = await reg.graphView(knowledge.extent);
    const pairs: Array<{
      from: string;
      to: string;
      minutes: number | null;
      legs: number | null;
    }> = [];
    let expanded = 0;
    // Sorted, so the matrix is the same on every run.
    const sorted = [...places].sort();
    for (const from of sorted) {
      for (const to of sorted) {
        if (from === to) continue;
        const out = this.planOver(graph, from, to, profile, 'world', budget);
        expanded += out.expanded;
        const best = out.ok ? out.plans[0] : null;
        pairs.push({
          from,
          to,
          minutes: best ? best.cost.minutes : null,
          legs: best ? best.cost.legs : null,
        });
      }
    }
    return { pairs, expanded };
  }

  /* ── the engine ───────────────────────────────────────────────────── */

  /**
   * The legs out of one place that this traveler may take.
   *
   * ⚠ Three refusals, and they are three DIFFERENT kinds of fact:
   * `admits` is physics (a wagon on water), `published` is knowledge
   * (a draft zone the realm does not have yet), and an edge whose far
   * side is not in this graph at all is the limit of what the knower
   * knows. None of them is `blocked` — a blocked way is not in the
   * index at all (W5).
   */
  private legsOf(
    graph: KnowledgeGraph,
    identity: string,
    traveler: TravelProfile,
  ): Array<Leg<string>> {
    const place = graph.at(identity);
    if (!place) return [];
    const out: Array<Leg<string>> = [];
    for (const way of place.edges) {
      if (way.to === null) continue;
      const far = graph.at(way.to);
      if (!far || !far.published) continue;
      if (!traveler.admits(way)) continue;
      out.push({
        node: way.to,
        dir: way.dir,
        minutes: way.minutes ?? null,
        edge: way,
      });
    }
    return out;
  }

  /**
   * Plan from `from` to `to` over one knowledge graph.
   *
   * ⭐⭐ **One cheapest-first walk per AXIS, and the non-dominated
   * plans come back.** Three axes — minutes, legs, and `conditional`
   * (⭐ a RISK axis: the short way over the ford against the long sure
   * one). Where they agree there is one plan; where they disagree the
   * caller gets both and ⛔ the engine does NOT pick, because that
   * choice is the activity.
   *
   * ⚠ This is a SUBSET of the Pareto front, stated plainly rather than
   * dressed up: one optimum per axis, de-duplicated. A full
   * multi-objective search is not bought for a realm with three
   * corridors, and the shape is here if a later one needs it.
   */
  private planOver(
    graph: KnowledgeGraph,
    from: string,
    to: string,
    profile: TravelProfileSpec,
    source: RouteSource,
    budget: number,
    omnivorous = false,
  ): RouteOutcome {
    if (!graph.has(from)) {
      return { ok: false, reason: 'unknown-origin', expanded: 0 };
    }
    if (!graph.has(to)) {
      return { ok: false, reason: 'unknown-destination', expanded: 0 };
    }
    // ⚠ `admits` is re-derived from the SPEC here, so an omnivorous
    // caller must be re-made as one rather than round-tripped through
    // `toSpec()` — a spec has no way to say *everything*.
    const traveler = omnivorous
      ? new OmnivorousTravelProfile()
      : new TravelProfile(profile);

    if (from === to) {
      return {
        ok: true,
        expanded: 0,
        plans: [
          {
            source,
            profile,
            nodes: [from],
            legs: [],
            cost: { minutes: 0, legs: 0, conditional: 0, unmeasured: 0 },
            assumptions: [],
            leastCertain: -1,
          },
        ],
      };
    }

    const AXES: Array<(way: KnownWay) => number> = [
      // minutes — ⚠ an unmeasured leg costs ZERO on this axis, which is
      // why `cost.unmeasured` is reported beside `cost.minutes`: a
      // route of eleven unmeasured legs is not a route of zero minutes,
      // and the renderer must be able to say so.
      (way) => way.minutes ?? 0,
      // legs — the walker's currency (D4a).
      () => 1,
      // risk — count the ways that close.
      (way) => (way.conditional === true ? 1 : 0),
    ];

    let expanded = 0;
    let exhausted = false;
    const plans: RoutePlan[] = [];
    const seen = new Set<string>();

    for (const cost of AXES) {
      const prev = new Map<string, { from: string; way: KnownWay }>();
      // ⚠⚠ **The predecessor is recorded ON DEQUEUE, carried down the
      // leg — not on first sight.** A queued walk has no tree, so the
      // skeleton cannot hand back a path, and the obvious shortcut
      // (note the predecessor in `neighbors`, where the legs are) is
      // WRONG for a cheapest-first walk: `neighbors(start)` sees
      // every leg out of the start at once, so the destination's
      // predecessor would be whichever edge was authored first rather
      // than the cheapest arrival. The diamond fixture caught it —
      // all three axes answered the same path.
      //
      // So the carry holds *where I came from and by what*, and `fold`
      // — which the skeleton calls exactly once per node, at the
      // moment it is dequeued as cheapest — writes it down.
      const walk = new Traversal<string, void, StepCarry>({
        order: 'cheapest-first',
        keyOf: (id) => id,
        neighbors: (id) => this.legsOf(graph, id, traveler),
        bound: { nodes: budget },
        cost: (leg) => cost(leg.edge as KnownWay),
        descend: (carry, leg) => ({
          at: leg.node,
          from: carry.at,
          way: leg.edge as KnownWay,
        }),
        fold: (id, _d, carry) => {
          if (carry.from !== null && carry.way !== null && id !== from) {
            prev.set(id, { from: carry.from, way: carry.way });
          }
        },
      });
      const out = walk.walk(from, {
        carry: { at: from, from: null, way: null },
      });
      expanded += out.expanded;
      if (out.exhausted === 'nodes') exhausted = true;
      const plan = this.rebuildPlan(from, to, prev, profile, source, graph);
      if (!plan) continue;
      const key = plan.nodes.join('>');
      if (seen.has(key)) continue;
      seen.add(key);
      plans.push(plan);
    }

    if (plans.length > 0) return { ok: true, plans, expanded };
    if (exhausted) return { ok: false, reason: 'budget', expanded };
    return this.modeBreak(graph, from, to, traveler, budget, expanded);
  }

  /**
   * ⭐⭐ **The mode break.** When the mode-admitted search finds no
   * way, run it again admitting every medium. If THAT finds a way, the
   * first leg this traveler does not admit is the answer — *the way
   * stops at the quay; north needs water* — and one of those two
   * sentences tells you to buy a boat. Otherwise there genuinely is no
   * way.
   *
   * ⚠ The second pass spends from the same budget's worth of nodes,
   * and the plan it builds is thrown away: only the refused leg
   * survives. A plan built with the omnivorous profile would send a
   * wagon into a river.
   */
  private modeBreak(
    graph: KnowledgeGraph,
    from: string,
    to: string,
    traveler: TravelProfile,
    budget: number,
    spent: number,
  ): RouteOutcome {
    const any = new OmnivorousTravelProfile();
    const prev = new Map<string, { from: string; way: KnownWay }>();
    const walk = new Traversal<string, void, StepCarry>({
      order: 'breadth-first',
      keyOf: (id) => id,
      neighbors: (id) => this.legsOf(graph, id, any),
      bound: { nodes: budget },
      descend: (carry, leg) => ({
        at: leg.node,
        from: carry.at,
        way: leg.edge as KnownWay,
      }),
      fold: (id, _d, carry) => {
        if (carry.from !== null && carry.way !== null && id !== from) {
          prev.set(id, { from: carry.from, way: carry.way });
        }
      },
    });
    const out = walk.walk(from, { carry: { at: from, from: null, way: null } });
    const expanded = spent + out.expanded;
    if (!prev.has(to)) {
      return out.exhausted === 'nodes'
        ? { ok: false, reason: 'budget', expanded }
        : { ok: false, reason: 'no-way', expanded };
    }
    // Walk the chain back and name the FIRST leg the traveler refuses.
    const chain: Array<{ from: string; way: KnownWay }> = [];
    let cursor = to;
    const guard = new Set<string>();
    while (cursor !== from) {
      const step = prev.get(cursor);
      if (!step || guard.has(cursor)) break;
      guard.add(cursor);
      chain.unshift(step);
      cursor = step.from;
    }
    for (const step of chain) {
      if (traveler.admits(step.way)) continue;
      return {
        ok: false,
        reason: 'no-way',
        expanded,
        breakAt: {
          node: step.from,
          dir: step.way.dir,
          needs: step.way.media ?? ['ground'],
        },
      };
    }
    return { ok: false, reason: 'no-way', expanded };
  }

  /**
   * Walk a predecessor chain back into a plan, deriving the cost on
   * every axis and the assumptions that believing it requires.
   *
   * ⛔⛔ For a MAP source every assumption is built from the planner's
   * OWN evidence — the channel they saw it on and when. Nothing here
   * reads the index, and the unit test asserts it with the registry
   * absent and its prototype spied.
   */
  private rebuildPlan(
    from: string,
    to: string,
    prev: ReadonlyMap<string, { from: string; way: KnownWay }>,
    profile: TravelProfileSpec,
    source: RouteSource,
    graph: KnowledgeGraph,
  ): RoutePlan | null {
    if (!prev.has(to)) return null;
    const legs: RouteLeg[] = [];
    const nodes: string[] = [to];
    let cursor = to;
    const guard = new Set<string>([to]);
    while (cursor !== from) {
      const step = prev.get(cursor);
      if (!step) return null;
      legs.unshift({
        from: step.from,
        to: cursor,
        dir: step.way.dir,
        minutes: step.way.minutes ?? null,
        conditional: step.way.conditional === true,
      });
      nodes.unshift(step.from);
      cursor = step.from;
      if (guard.has(cursor)) return null;
      guard.add(cursor);
    }

    const cost = {
      minutes: legs.reduce((n, l) => n + (l.minutes ?? 0), 0),
      legs: legs.length,
      conditional: legs.filter((l) => l.conditional).length,
      unmeasured: legs.filter((l) => l.minutes === null).length,
    };

    const assumptions: RouteAssumption[] = [];
    legs.forEach((leg, i) => {
      if (leg.conditional) {
        assumptions.push({
          kind: 'conditional',
          leg: i,
          // ⚠ One claim, not two. "is open — it is not always
          // passable" said the same thing twice; what the reader
          // needs is the uncertainty, named once.
          text: `the way ${leg.dir} out of ${leg.from} is not always passable`,
        });
      }
      const way = graph
        .at(leg.from)
        ?.edges.find((e) => e.dir === leg.dir && e.to === leg.to);
      const evidence = way?.evidence;
      if (source === 'map' && evidence) {
        assumptions.push({
          kind: 'stale',
          leg: i,
          text:
            `assumes the way ${leg.dir} out of ${leg.from} is still ` +
            `there — you ${evidence.channel} it`,
          claim: { channel: evidence.channel, lastSeen: evidence.lastSeen },
        });
      }
      // ⚠ Where two claims disagree about one (place, dir), BOTH edges
      // are in the graph and the plan NAMES the disagreement rather
      // than the engine picking a winner.
      const rivals = (graph.at(leg.from)?.edges ?? []).filter(
        (e) => e.dir === leg.dir,
      );
      if (rivals.length > 1) {
        assumptions.push({
          kind: 'disputed',
          leg: i,
          text:
            `you have recorded ${rivals.length} different places ` +
            `${leg.dir} of ${leg.from}; this plan takes one of them`,
        });
      }
    });
    if (cost.unmeasured > 0) {
      assumptions.push({
        kind: 'unmeasured',
        leg: -1,
        text:
          `${cost.unmeasured} of ${cost.legs} legs declare no duration, so ` +
          `any time given is a floor`,
      });
    }

    // ⭐ The least certain step (navigation-server D5): a way that closes,
    // then one disputed, then a stale one, then one unmeasured.
    const rank = { conditional: 0, disputed: 1, stale: 2, unmeasured: 3 } as const;
    const worst = assumptions
      .filter((a) => a.leg >= 0)
      .sort((a, b) => rank[a.kind] - rank[b.kind])[0];
    return { source, profile, nodes, legs, cost, assumptions, leastCertain: worst ? worst.leg : -1 };
  }

  /* ── a player's map ──────────────────────────────────────────────────
   *
   * ⭐⭐ **This half never touches `location_graph`**, and that is the
   * evidence firewall made structural rather than policed. A map is
   * written from what the player PERCEIVED — the live room they are
   * standing in, whose exits `obviousExitsFor(viewer)` has already
   * filtered through the perception gate — so there is no read here
   * that could hand somebody the shape of a place they have not
   * earned.
   *
   * ⚠ And the live room is the right source for a second reason: it
   * carries the ELASTIC nodes the graph deliberately does not store
   * (a holding's rooms, a corridor minted on approach). A map built
   * from the graph could not record a dorm room at all.
   */

  /** See {@link NavigationApi.recordPlace}. */
  @CallSecurity(NavigationApiCallers)
  public async recordPlace(
    viewerKey: string,
    locality: string,
    claims: readonly MapClaim[],
  ): Promise<void> {
    if (!viewerKey || !locality || claims.length === 0) return;
    // ⭐⭐ ONE write at a time per map document, and ONE save per beat. A
    // walk writes three times — the arrival look's claims, the walked edge,
    // the walked place — and each was a read → grow → save of the WHOLE
    // document: three round-trips, and before they were serialized the last
    // save overwrote the others' claims (the drive found it at a restart).
    // Claims for a document now gather for one beat and are saved once,
    // after any save already in flight.
    const key = `${viewerKey}|${locality}`;
    const gathering = mapBatches.get(key);
    if (gathering) {
      gathering.claims.push(...claims);
      return gathering.done;
    }
    const batch = { claims: [...claims], done: Promise.resolve() };
    mapBatches.set(key, batch);
    const prior = mapWrites.get(key) ?? Promise.resolve();
    batch.done = prior
      .catch(() => undefined)
      .then(() => new Promise<void>((resolve) => void ScheduleApi.schedule(0, () => resolve())))
      .then(() => {
        // From here, a new claim starts the NEXT batch, queued behind this save.
        if (mapBatches.get(key) === batch) mapBatches.delete(key);
        return this.growAndSave(viewerKey, locality, batch.claims);
      });
    mapWrites.set(key, batch.done);
    try {
      await batch.done;
    } finally {
      if (mapWrites.get(key) === batch.done) mapWrites.delete(key);
    }
  }

  /** One serialized read → grow → save of a map document (see {@link recordPlace}). */
  private async growAndSave(
    viewerKey: string,
    locality: string,
    claims: readonly MapClaim[],
  ): Promise<void> {
    const existing = await this.loadMap(viewerKey, locality);
    const grown = NavigationLogic.growMap(existing, claims);
    if (!grown) return; // nothing new and nothing to bump
    await NavigationLogic.saveMapRow(viewerKey, locality, grown.claims);
    // ⭐ A first walk is a fact the law pays for (standing D12, B.2): a NEW
    // `walked` place claim — never a bump — names the place the walker has
    // first walked into. The law matches it to a milestone by path prefix;
    // an NPC's map, or a place no milestone names, pays nothing.
    for (const claim of grown.added) {
      if (claim.kind !== 'place' || claim.channel !== 'walked' || !claim.label) continue;
      await StandingApi.fact({ kind: 'first-walk', subject: viewerKey, place: claim.label }).catch((err: unknown) =>
        console.warn(`[navigation] a first walk into ${claim.label} was not reported to the standing ledger:`, err),
      );
    }
    // ⭐ The copy follows the map (navigation-server D1): every session
    // holding a copy of THIS owner's map is sent the claims that changed.
    // By owner key, not by body — a shade files under the person it is
    // worn by, and nobody resident or subscribed costs nothing.
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mapCopy, null, {
      ownerKey: viewerKey,
      locality,
      claims: grown.changed.map((c) => NavigationLogic.wireClaim(c)),
    });
  }

  /** See {@link NavigationApi.readMapCopy}. */
  @CallSecurity(NavigationApiCallers)
  public async readMapCopy(viewerKey: string, localityPrefix: string): Promise<MapCopySnapshot> {
    const docs = await NavigationLogic.readMapDocs(viewerKey, localityPrefix);
    return {
      documents: docs.map((d) => ({
        locality: d.locality,
        claims: d.claims.map((c) => NavigationLogic.wireClaim(c)),
      })),
    };
  }

  /**
   * A claim as the client holds it: its key, and every path tagged
   * (navigation-server D6). A Locality claim's `place` is an address.
   */
  private static wireClaim(claim: MapClaim): WireClaim {
    const tag = (path: string): TaggedPath => ({ path, spoiler: 2 });
    const c = claim;
    const at = c.at;
    return {
      key: NavigationLogic.keyOf(claim),
      kind: claim.kind,
      // ⭐ A Locality claim's `place` is an ADDRESS, not a path.
      place: claim.kind === 'locality' ? claim.place : tag(claim.place),
      ...(claim.label ? { label: tag(claim.label) } : {}),
      ...(claim.name !== undefined ? { name: claim.name } : {}),
      ...(claim.keywords ? { keywords: claim.keywords } : {}),
      ...(claim.group !== undefined ? { group: claim.group } : {}),
      ...(claim.dir !== undefined ? { dir: claim.dir } : {}),
      ...(claim.to !== undefined ? { to: claim.to === null ? null : tag(claim.to) } : {}),
      ...(claim.toLabel !== undefined ? { toLabel: claim.toLabel === null ? null : tag(claim.toLabel) } : {}),
      channel: claim.channel,
      ...(claim.conditional !== undefined ? { conditional: claim.conditional } : {}),
      ...(claim.where !== undefined ? { where: claim.where } : {}),
      ...(claim.toldBy ? { toldBy: tag(claim.toldBy) } : {}),
      ...(c.via ? { via: tag(c.via) } : {}),
      ...(c.viaName !== undefined ? { viaName: c.viaName } : {}),
      ...(at
        ? {
            at: {
              ...(at.zone ? { zone: tag(at.zone) } : {}),
              ...(at.x !== undefined ? { x: at.x } : {}),
              ...(at.y !== undefined ? { y: at.y } : {}),
              ...(at.z !== undefined ? { z: at.z } : {}),
              ...(at.level !== undefined ? { level: at.level } : {}),
              ...(at.line ? { line: { course: tag(at.line.course), km: at.line.km } } : {}),
              ...(at.geo ? { geo: at.geo } : {}),
              ...(at.reckoned ? { reckoned: true as const } : {}),
              ...(at.errorNm !== undefined ? { errorNm: at.errorNm } : {}),
              ...(at.bracket !== undefined ? { bracket: at.bracket } : {}),
            },
          }
        : {}),
      ...(c.state !== undefined ? { state: c.state } : {}),
      ...(c.government ? { government: c.government } : {}),
      ...(c.localityKind ? { localityKind: c.localityKind } : {}),
      firstSeen: claim.firstSeen,
      lastSeen: claim.lastSeen,
    };
  }

  /** See {@link NavigationApi.readMap}. */
  @CallSecurity(NavigationApiCallers)
  public async readMap(
    viewerKey: string,
    localityPrefix: string,
  ): Promise<MapDocument[]> {
    return NavigationLogic.readMapDocs(viewerKey, localityPrefix);
  }

  /**
   * The map documents themselves — the one read behind `readMap` and
   * `readMapCopy` (a gated method calling another on itself is refused by
   * its own gate; the navigation-server drive found it).
   */
  private static async readMapDocs(viewerKey: string, localityPrefix: string): Promise<MapDocument[]> {
    const rows = await NavigationLogic.readMapRows(viewerKey, localityPrefix);
    return rows.map((r) => {
      const data = r.data as unknown as MapDocument;
      return {
        locality: typeof data?.locality === 'string' ? data.locality : '',
        claims: Array.isArray(data?.claims) ? data.claims : [],
      };
    });
  }

  /** See {@link NavigationApi.mapNow}. */
  @CallSecurity(NavigationApiCallers)
  public mapNow(): number {
    try {
      return Math.floor(WorldClockApi.getNow().value);
    } catch {
      // No clock in a bare test harness; a claim with a 0 timestamp is
      // still a claim, and the alternative is refusing to record one.
      return 0;
    }
  }

  /** This player's map of one locality, or an empty one. */
  private async loadMap(
    viewerKey: string,
    locality: string,
  ): Promise<MapClaim[]> {
    const rows = await NavigationLogic.readMapRows(viewerKey, locality);
    const exact = rows.find((r) => r.path.endsWith(`/map/${locality}`));
    const data = exact?.data as unknown as MapDocument | undefined;
    return Array.isArray(data?.claims) ? [...data.claims] : [];
  }

  /**
   * ⭐⭐ **The growth rule, and it is the whole knowledge model.**
   *
   * A new observation identical in `(kind, place, dir, toLabel,
   * channel)` to the **latest** claim for that key bumps its
   * `lastSeen`. A differing one is **appended**. ⚠ **Nothing is ever removed, and nothing is
   * ever corrected.**
   *
   * That is what makes a map able to be WRONG. Wall up an exit somebody
   * has walked and their map still shows it; when they next look, the
   * new observation lands beside the old one and both render — *you
   * recorded an exit east on <date>; on <later> you saw none*. A merge
   * would pick a winner and hide that it did, which turns a knowledge
   * model back into a truth model.
   *
   * ⭐ `channel` is part of the key on purpose: *you saw an exit east*
   * and *somebody told you there is one* are two different claims about
   * the world, and collapsing them would lose exactly the provenance
   * the channel exists to carry.
   *
   * Returns `null` when nothing changed at all, so a repeated `look`
   * writes no document — `look` is cheap and frequent, and the dedupe
   * is what bounds a map's growth to the number of DISTINCT
   * observations.
   */
  private static growMap(
    existing: MapClaim[],
    incoming: readonly MapClaim[],
  ): { claims: MapClaim[]; changed: MapClaim[]; added: MapClaim[] } | null {
    // ⭐⭐ The far side is keyed by `toLabel` and NOT by `to`.
    //
    // `toLabel` is the destination's template path: always present,
    // authored, and the same string whether or not the far room is in
    // memory. `to` is its durable HANDLE *if it happened to be
    // resident when the observation was taken* — which is a fact about
    // residency, not a claim about the world.
    //
    // ⚠⚠ With `to` in the key, the same edge observed twice produced
    // TWO claims whenever the far room's residency flipped between
    // them: perceive the gate cold (`to: null`), then walk north
    // (`to: <handle>`), and the map rendered
    // `north → crossing` **twice**, both "recorded just now". Found by
    // a browser drive, which is the only instrument that walks a cold
    // world. It is unbounded, too — residency evicts the cold tail, so
    // a corridor walked across a long session appends a claim per flip.
    //
    // ⭐ Dropping `to` keeps the case that put `toLabel` here in the
    // first place: east→yard and east→cellar still differ by label, so
    // a far side that genuinely CHANGED still appends and still
    // renders its disagreement. What stops appending is the same claim
    // told twice.
    //
    // ⚠ Residual, accepted: two instances of ONE row as the far side
    // share a label and now bump rather than append. That is the
    // honest reading — *north leads to a dorm room* did not change —
    // and `to` could not have distinguished them reliably anyway,
    // since whether it is populated at all depends on residency.
    // ⭐ `where` and `toldBy` are in the key too: two charts drawing one
    // band in two places are two claims (a wrong chart APPENDS beside a
    // right one, it never overwrites it), and two pilots telling the same
    // thing are two sources.
    const keyOf = NavigationLogic.keyOf;
    // The LATEST claim per key — a later differing observation appends,
    // so a key can hold several and only the newest is bumpable.
    const latest = new Map<string, MapClaim>();
    for (const claim of existing) {
      const key = keyOf(claim);
      const held = latest.get(key);
      if (!held || claim.lastSeen >= held.lastSeen) latest.set(key, claim);
    }
    // ⭐ What changed is returned too — the copy a client holds is sent
    // exactly these (navigation-server D1).
    const changed = new Set<MapClaim>();
    const added: MapClaim[] = [];
    const out = [...existing];
    for (const claim of incoming) {
      const held = latest.get(keyOf(claim));
      if (held) {
        if (claim.lastSeen > held.lastSeen) {
          held.lastSeen = claim.lastSeen;
          changed.add(held);
        }
        // ⭐ `at` is NOT in the key: a bump that brings a position to a held
        // claim with none fills it; a held position is never rewritten
        // (navigation-server D2 — written at perception, never afterwards).
        if (claim.at && !held.at) {
          held.at = { ...claim.at };
          changed.add(held);
        }
        continue;
      }
      const fresh = { ...claim };
      out.push(fresh);
      latest.set(keyOf(claim), fresh);
      changed.add(fresh);
      added.push(fresh);
    }
    return changed.size > 0 ? { claims: out, changed: [...changed], added } : null;
  }

  /**
   * A claim's identity within its Locality document — the growth key
   * (see {@link growMap}); the copy a client holds replaces by it.
   */
  private static keyOf(c: MapClaim): string {
    // ⭐ `state` (a way seen shut, then locked), `via` (two charts) and
    // `reckoned` (the helm's reckoning beside a passenger's sea) are in the
    // key: each is a different claim, never a bump (navigation-server D2, D4).
    return [
      c.kind,
      c.place,
      c.dir ?? '',
      c.toLabel ?? '',
      c.channel,
      c.where ?? '',
      c.toldBy ?? '',
      c.state ?? '',
      c.via ?? '',
      c.at?.reckoned ? 'reckoned' : '',
    ].join('|');
  }
}
