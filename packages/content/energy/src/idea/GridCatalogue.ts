/**
 * GridCatalogue — ⭐⭐ **the feeders compiled to a reachability set, and the
 * one piece of state the grid holds: the cuts.**
 *
 * The electric twin of `WatercourseCatalogue`. It loads every `Feeder` row
 * once, compiles the directed line graph (source → nodes → spurs), and answers
 * the two questions the grid is asked on hot paths in integer time: *is this
 * node energized right now?* and *what does a cut here darken?*. A cut at a node
 * darkens it and its whole compiled downstream set; everything else — energized,
 * supply state, the trace — derives on read.
 *
 * ## The one law
 *
 * A node is energized iff **its trunk's sources are supplying watts** and **no
 * cut lies on the path from the trunk to it**. Cuts propagate downstream.
 *
 * ## The grid reads watts (power-utility D7)
 *
 * A trunk names its `sources` — anything composing the kernel's
 * `PowerSourceMixin`, stood up by path and narrowed with
 * `MixinApi.isPowerSource`. The catalogue CACHES each source's `outputW`
 * (and its rate and payee — what dispatch plans over), because the hot reads
 * are synchronous and a river's flow is not. The cache is refreshed on a
 * **game-hour tick** (river flow, wind and sun move with no event to hang a
 * recompute on; a clock jump fires it once per skipped hour) and whenever a
 * source's own setter changes what it can supply.
 *
 * ## Load, dispatch and the rate (power-utility D7, D9)
 *
 * Appliances post their draws to the `PowerLedger` (one book per premises);
 * whenever a load changes (a post, a cut, a splice) or a source does (the
 * hour tick, a source's setter), the catalogue re-plans each trunk with a
 * {@link Dispatch} — cheapest source first, the next taking up what the
 * cheaper cannot make — and the trunk's **utility** (a `Utility` row naming
 * the trunk among its `feeders`, found by branch under any root like a
 * feeder, and stood up as the grid compiles) prices it from the marginal
 * source's rate. Every book on the trunk accrues at what held, then takes
 * the new rate. A trunk no utility serves dispatches unserved: nobody
 * prices its power, and the compile says so.
 *
 * ## Shedding (power-utility D10)
 *
 * When a trunk's sources cannot carry what is asked, the plan sheds —
 * enrolled premises' posted loads first, then whole premises in the
 * utility's order — and the catalogue keeps what it shed as the GATE an
 * appliance reads (`isShedSync`): a shed lamp's own switch is untouched,
 * and it returns to whatever it was when the next plan restores it. Each
 * book is told what is shed of it (the ledger tells the people inside).
 *
 * ## A premises on its own source (power-utility D7, S11)
 *
 * A premises whose claim names a `powerSource` is a SUPPLY of its own: that
 * source, that premises, no utility. Alone, it is always so; beside a feeder
 * it is a **backup** — the trunk carries the premises while its line is
 * live and the utility has not shed it whole, and its own source carries it
 * otherwise. Either way it is planned by the same {@link Dispatch}: the
 * premises sheds its own posted order (no enrollment asks it to — the
 * source is its own), then goes dark whole. Loads the utility shed singly
 * from an enrolled premises stay shed: the premises sold them. Its source
 * is stood up on use — when its first appliance posts, or `power` is read
 * — and re-read on the hour like any other. What it draws there is
 * counted on its book and never priced.
 *
 * ## A line may not leave the road
 *
 * Each consecutive node pair is verified against the exit graph at compile: if
 * no exit joins their streets, the edge is dropped (the downstream subtree goes
 * unreachable) and the pair is recorded as a compile problem — never a throw, so
 * one bad feeder degrades to a dark stretch rather than a dead boot.
 *
 * ## ⚠ The cuts are IN-MEMORY (transient), by build decision
 *
 * A reboot re-energizes the whole grid — which is honest: a server restart is a
 * grid operator re-energizing after a blackout. Durable cuts matter only to the
 * lineman work-order economy, which is Tier-deferred (`power-utility-slate`). So
 * `cuts` lives for the process lifetime; `sever`/`splice` mutate it; HMR keeps
 * it (only the compiled graph is dropped). Persisting it is a clean refinement
 * when the outage market lands.
 *
 * See [docs/subsystems/energy.md].
 */

import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { Piecewise, type Stretch } from '@saxonberg/server/mud/lib/Trajectory';
import { Traversal } from '@saxonberg/server/mud/lib/place/Traversal';
import { Template } from '@saxonberg/server/mud/lib/stuff/Template';
import { KeptApi, type KeptDeclaration } from '@saxonberg/server/mud/api/kept';
import { SecurityPolicies } from '@saxonberg/server/mud/lib/security/SecurityPolicies';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import type { ClockHandle } from '@saxonberg/server/mud/api/worldclock';
import type {
  PowerPayee,
  PowerSource,
} from '@saxonberg/server/mud/lib/supply/PowerSource';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { EvictionContext } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { VetoResult } from '@saxonberg/server/mud/lib/errors';
import type {
  StreetLightingSupply,
  SupplyReport,
  SupplyReporting,
  SupplyState,
} from '@saxonberg/server/mud/lib/supply/SupplyState';
import {
  FEEDER_CLASS,
  type FeederDescriptor,
  type FeederNode,
} from './Feeder';
import Utility, { UTILITY_CLASS } from './Utility';
import PowerLedger, { POWER_LEDGER_PATH, STREET_LINE } from './PowerLedger';
import { CelestialApi } from '@saxonberg/server/mud/api/celestial';
import { DiagnosticApi } from '@saxonberg/server/mud/api/diagnostics';
import { Dispatch, type DispatchPremises } from '../lib/Dispatch';
import SunSource from '../thing/SunSource';
import type { BoundaryRole } from '@saxonberg/server/mud/lib/security/BoundaryRole';

/** The catalogue singleton's own template path — its row ships with the pack. */
export const GRID_CATALOGUE_PATH = '/system/energy/idea/GridCatalogue';

/** How many resolved outages to keep per catalogue (a bounded ring). */
const OUTAGE_HISTORY_CAP = 64;

/** The tag the sunrise drop of the street lights is scheduled under (S14). */
const DAWN_TAG = 'energy:streets-dawn';

/**
 * ⭐ The branch the grid's own rows run through, under any root — its
 * feeders and the utilities that serve them (`/world/terminus/idea/grid/…`).
 * The compile reads it ONCE and keeps each row by its class (D17).
 */
const GRID_INFIX = '/idea/grid/';

/** How often every source's output is re-read (game time) — D7's tick. */
const SOURCE_REFRESH_INTERVAL = '1 hour';

/** Game-seconds now, or 0 before the clock is up. */
function gridNowSeconds(): number {
  try {
    return WorldClockApi.getNow().rawValue();
  } catch {
    return 0;
  }
}

/** A node ref — `<feederKey>:<nodeName>`. */
export type NodeRef = string;

/**
 * One source's last-read state — what a trunk's supply sums, and what
 * dispatch plans over (per-source output and rate).
 */
export interface SourceReading {
  /** The source row's template path. */
  path: string;
  /** Watts it was delivering at the last read; `0` when it stood up as nothing. */
  outputW: number;
  /** Zorkmids a kWh. */
  rate: number;
  /** Who is paid for it. */
  payee: PowerPayee;
  /** The most it can make, W, or `null` when it cannot say. */
  capacityW: number | null;
  /** What it is called (`the aqueduct house`). */
  label: string;
  /** Its short definite name (`the intertie`) — for *while X is supplying*. */
  handle: string;
  /** A bank of several (*the panels* — *they can*), not one thing (*it can*). */
  plural?: boolean;
}

/**
 * Why a premises with a backup is on it (S11): its line is cut, its trunk
 * supplies nothing, or its utility shed it whole.
 */
export type BackupBecause = 'cut' | 'dark' | 'shed';

/** ⭐ A premises its own source is carrying now — alone, or as a backup (S11). */
export interface OwnSupply {
  extent: string;
  /** The source's template path. */
  source: string;
  /** The source, as last read. */
  reading: SourceReading;
  /** The premises' plan on it — its own posted order shed first, then the premises whole. */
  dispatch: Dispatch;
  /** `null` for a premises on its own source alone; why the feeder is not carrying a backed one. */
  backupBecause: BackupBecause | null;
}

/** A trunk's plan and the rate it set — what the readings word. */
export interface TrunkDispatch {
  trunk: string;
  dispatch: Dispatch;
  /** The utility serving the trunk, or `null` (it dispatches unserved). */
  utility: Utility | null;
  /** The rate now, zorkmids a kWh, or `null` (unserved, or nothing to follow). */
  rate: number | null;
  /** Each source on the trunk, as last read. */
  readings: ReadonlyMap<string, SourceReading>;
}

interface CompiledNode {
  ref: NodeRef;
  feederKey: string;
  feederName: string;
  nodeName: string;
  streetPath: string;
  buried: boolean;
  /** The key of the trunk whose sources this node draws on, or `null` if unreachable. */
  trunk: string | null;
  index: number;
}

interface CompiledGrid {
  nodes: Map<NodeRef, CompiledNode>;
  /** For each node, every node downstream of it (the cut's blast radius). */
  downstream: Map<NodeRef, Set<NodeRef>>;
  /** For each node, the ancestor chain to the source, source-first (the trace). */
  traceUp: Map<NodeRef, NodeRef[]>;
  /** Which node stands on a street (last-declared wins). */
  nodeAt: Map<string, NodeRef>;
  /** Each trunk's source paths, by trunk key. */
  trunks: Map<string, string[]>;
  /** Resolved source instances, by path (`null` = stood up as no power source). */
  sources: Map<string, (Stuff & PowerSource) | null>;
  /** Each source's cached output — refreshed by {@link GridCatalogue.refreshSources}. */
  readings: Map<string, SourceReading>;
  /** Each trunk's utility, by trunk key (`null` = its row did not stand up as one). */
  utilities: Map<string, Utility | null>;
  /** Compile problems — recorded, never thrown. */
  problems: string[];
  /** A street room was unresolvable during the compile (the boot-settle race). */
  premature: boolean;
}

export default class GridCatalogue
  extends Idea
  implements StreetLightingSupply, SupplyReporting
{
  /** The live grid: cuts, sheds and dispatch are the world's own, kept in memory and booked from it. */
  static boundaryRole: BoundaryRole = 'place';

  /**
   * ⭐ **The rows the grid is compiled from — kept** (sweep-2, the five
   * caches): every row under a `/idea/grid/` branch, any root (a city's
   * feeders and its utility). A row written or deleted there marks it cold,
   * and the next compile reads the rows again — the compiled grid used to
   * stand for the process, whatever an author changed. The value is the
   * rows as last read; a fresh read is a fresh array, which is how
   * {@link index} knows to recompile.
   */
  static readonly ROWS: KeptDeclaration<never, readonly Template[]> = {
    name: 'energy.gridRows',
    storage: 'values',
    feed: { kind: 'rows', under: [], within: [GRID_INFIX] },
    lifetime: 'live',
    async rebuild() {
      return [{ key: '', value: await Template.findByPathInfix(GRID_INFIX) }];
    },
    readers: SecurityPolicies.FromClass(() => GridCatalogue),
  };

  /** `null` until the first read; the load promise once one is running. */
  private loading: Promise<CompiledGrid> | null = null;
  /** The kept rows the running (or last) compile read — a new array is a change. */
  private compiledFrom: readonly Template[] | null = null;

  /** ⚠ In-memory, transient — see the class docstring. Node refs cut open. */
  private cuts = new Set<NodeRef>();
  /** Game-second each CURRENT cut began — for `poweredTrajectory`. */
  private cutSince = new Map<NodeRef, number>();
  /** Resolved (spliced) outages: a node was cut over `[fromS, toS]`. Bounded. */
  private outages: Array<{ node: NodeRef; fromS: number; toS: number }> = [];
  /** The game-hour source refresh, armed on the first compile. */
  private refreshHandle: ClockHandle | null = null;
  /** Each trunk's last plan and rate, by trunk key. */
  private dispatches = new Map<string, TrunkDispatch>();
  /** The dispatch in flight, and whether another was asked for behind it. */
  private dispatching: Promise<void> | null = null;
  private dispatchAgain = false;
  /** Places whose appliances asked to be re-read, and the flush taking them. */
  private pendingPlaces = new Set<string>();
  private posting: Promise<void> | null = null;
  /** The ledger did not stand up — said once, not every post. */
  private ledgerMissingSaid = false;
  /** The ledger once found — what the sync shed reads consult. */
  private ledgerRef: PowerLedger | null = null;
  /** What the last plan shed, by premises extent — the gate's sync read. */
  private shedNow = new Map<string, { whole: boolean; lines: ReadonlySet<string> }>();
  /** Premises' own sources, stood up on use (S11) — by path; `null` stood up as none. */
  private ownSources = new Map<string, (Stuff & PowerSource) | null>();
  /** Each own source as last read. */
  private ownReadings = new Map<string, SourceReading>();
  /** The premises their own source is carrying now, by extent — the gate's sync read. */
  private ownSupplies = new Map<string, OwnSupply>();

  /** A system singleton is never culled by the self-eviction sweep. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** Singleton refusal — the `WatercourseCatalogue` shape. */
  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        'GridCatalogue is a system singleton and cannot be destructed; use ' +
        'forceDestruct (admin-gated) if you really mean it',
    };
  }

  /**
   * Drop the compiled grid; the next read compiles it again (re-reading
   * every source). Fired by HMR and a test world's staging; a ROW change
   * needs no call — the kept `ROWS` hear it. Cuts survive.
   *
   * ⭐ The plans go with it: they were made on the dropped grid's readings,
   * and a read that found one still cached served the old rate and carrying
   * line until the hour's re-read (a staged dry week read *0.15, the dam
   * carrying it*, and a starved converter its old watts — the power-utility
   * drive). Re-planned at once.
   */
  public invalidateCache(): void {
    this.loading = null;
    LOADED.delete(this);
    this.dispatches = new Map();
    // A premises' own sources were read with it: stood up and read again.
    this.ownSources.clear();
    this.ownReadings.clear();
    this.redispatch().catch((err: unknown) => {
      GridCatalogue.reportProblems([`the grid could not re-plan its trunks: ${String(err)}`]);
    });
  }

  /**
   * The compiled grid, compiled again when the kept rows have changed since
   * the last compile. Until a new compile lands, the sync reads keep serving
   * the grid they had (never a dark window for a row write).
   */
  private async index(): Promise<CompiledGrid> {
    await KeptApi.ready(GridCatalogue.ROWS);
    const rows = KeptApi.value(GridCatalogue.ROWS, '') ?? [];
    const inFlight = this.loading;
    if (inFlight !== null && rows === this.compiledFrom) return inFlight;
    this.compiledFrom = rows;
    const started = GridCatalogue.loadGrid(rows).then((grid) => {
      if (this.loading === started) LOADED.set(this, grid);
      this.armSourceRefresh();
      return grid;
    });
    this.loading = started;
    void started.catch(() => {
      if (this.loading === started) this.loading = null;
    });
    return started;
  }

  /**
   * Arm the game-hour tick that re-reads every source's output (D7). Armed
   * from the first compile — module scope declares, lifecycles initialize —
   * and once only; HMR's `invalidateCache` keeps it.
   */
  private armSourceRefresh(): void {
    if (this.refreshHandle !== null) return;
    this.refreshHandle = WorldClockApi.every(
      SOURCE_REFRESH_INTERVAL,
      // ⭐ Through a method of the grid's own: a scheduled callback has no
      // caller of its own, and the ledger admits only the grid and itself.
      () => this.tickSoon(),
      { host: this as unknown as Stuff },
    );
  }

  /** Runtime: the hour's re-read in flight, and whether another hour fired meanwhile. */
  private ticking: Promise<void> | null = null;
  private tickAgain = false;

  /**
   * ⭐ The hour, single-flight (the /finalize audit, finding 8): a clock jump
   * fires once per skipped hour, and each used to start a full re-read on
   * top of the last. Hours that fire while one runs coalesce into ONE more.
   */
  private tickSoon(): void {
    if (this.ticking !== null) {
      this.tickAgain = true;
      return;
    }
    const run = (async () => {
      try {
        do {
          this.tickAgain = false;
          await this.hourTick();
        } while (this.tickAgain);
      } finally {
        this.ticking = null;
      }
    })();
    this.ticking = run;
    void run.catch((err: unknown) => {
      GridCatalogue.reportProblems([`the hour's re-read failed: ${String(err)}`]);
    });
  }

  /**
   * ⭐ Re-read every source's output into the cache — the hour tick, and a
   * source whose own setter changed what it can supply (an intertie's
   * contract). Before the first compile there is nothing to refresh: the
   * compile reads every source itself.
   */
  public async refreshSources(): Promise<void> {
    const grid = LOADED.get(this);
    if (grid === undefined) return;
    const nowS = gridNowSeconds();
    const problems: string[] = [];
    for (const [path, source] of grid.sources) {
      grid.readings.set(path, await GridCatalogue.readSource(path, source, nowS, problems));
    }
    for (const [path, source] of this.ownSources) {
      this.ownReadings.set(path, await GridCatalogue.readSource(path, source, nowS, problems));
    }
    GridCatalogue.reportProblems(problems);
    await this.redispatch();
  }

  /**
   * The hour: re-read every source, have each loaded place with posted
   * draws re-read its appliances (a thermostat's duty and a battery
   * filling move with no event), re-plan, and file the books (D8).
   */
  private async hourTick(): Promise<void> {
    const ledger = await this.ledger();
    if (ledger !== null) {
      const nowS = gridNowSeconds();
      for (const place of ledger.postedPlaces()) await ledger.postPlace(place, nowS);
    }
    await this.refreshSources();
    ledger?.fileAll();
  }

  // ---------- load and dispatch ----------

  /**
   * ⭐ An appliance in the place at `placePath` changed what it draws (D9):
   * the ledger re-reads that place, then every trunk is re-planned. Posts
   * arriving together are taken in one flush.
   */
  public postPlace(placePath: string): void {
    this.pendingPlaces.add(placePath);
    if (this.posting !== null) return;
    const run = (async () => {
      try {
        // Let the act that posted finish before its place is read.
        await Promise.resolve();
        while (this.pendingPlaces.size > 0) {
          const places = [...this.pendingPlaces];
          this.pendingPlaces.clear();
          const ledger = await this.ledger();
          if (ledger === null) return;
          const nowS = gridNowSeconds();
          for (const place of places) await ledger.postPlace(place, nowS);
          await this.redispatch();
        }
      } finally {
        this.posting = null;
      }
    })();
    this.posting = run;
    void run.catch((err: unknown) => {
      GridCatalogue.reportProblems([`a posted draw could not be metered: ${String(err)}`]);
    });
  }

  /**
   * ⭐ Re-plan every trunk (D7): its sources' cached output against what its
   * premises ask, cheapest first; the utility's rate from the marginal
   * source; every book on it accruing at what held, then taking what holds
   * now. Single-flight: a call while one runs asks for exactly one more.
   */
  public redispatch(): Promise<void> {
    if (this.dispatching !== null) {
      this.dispatchAgain = true;
      return this.dispatching;
    }
    const run = (async () => {
      try {
        do {
          this.dispatchAgain = false;
          await this.dispatchOnce();
        } while (this.dispatchAgain);
      } finally {
        this.dispatching = null;
      }
    })();
    this.dispatching = run;
    return run;
  }

  /**
   * Re-plan after a load event that does not wait on it (a cut, a splice).
   * A grid that has not compiled has nothing planned to change; a failed
   * plan is a compile problem, never an unhandled rejection.
   */
  private redispatchSoon(): void {
    if (LOADED.get(this) === undefined) return;
    this.redispatch().catch((err: unknown) => {
      GridCatalogue.reportProblems([`the grid could not re-plan its trunks: ${String(err)}`]);
    });
  }

  private async dispatchOnce(): Promise<void> {
    const grid = await this.index();
    const ledger = await this.ledger();
    const nowS = gridNowSeconds();
    // D18: an order and enrollment posted for a holder who no longer holds
    // the premises clear before they shed anything.
    await ledger?.checkHolders();
    const loads = ledger?.premisesLoads() ?? [];
    // ⭐ S11: a premises' own source is stood up on use, once, and read.
    const problems: string[] = [];
    for (const load of loads) {
      const path = load.source ?? '';
      if (path === '' || this.ownSources.has(path)) continue;
      const source = await resolveSource(path, problems);
      this.ownSources.set(path, source);
      this.ownReadings.set(path, await GridCatalogue.readSource(path, source, nowS, problems));
    }
    GridCatalogue.reportProblems(problems);
    const byTrunk = new Map<string, DispatchPremises[]>();
    const liveOf = new Map<string, string | null>(); // extent → trunk it draws on, if live
    for (const load of loads) {
      const node = grid.nodes.get(load.feeder);
      // A premises below a cut draws nothing: it is not on the trunk now.
      const trunk =
        node !== undefined && node.trunk !== null && !this.isCutAt(grid, load.feeder)
          ? node.trunk
          : null;
      liveOf.set(load.extent, trunk);
      if (trunk === null) continue;
      const list = byTrunk.get(trunk) ?? [];
      list.push(load);
      byTrunk.set(trunk, list);
    }
    const next = new Map<string, TrunkDispatch>();
    for (const [trunk, paths] of grid.trunks) {
      const readings = new Map<string, SourceReading>();
      for (const path of paths) {
        const r = grid.readings.get(path);
        if (r !== undefined) readings.set(path, r);
      }
      const utility = grid.utilities.get(trunk) ?? null;
      const dispatch = new Dispatch(
        [...readings.values()].map((r) => ({ path: r.path, outputW: r.outputW, rate: r.rate })),
        byTrunk.get(trunk) ?? [],
        utility?.shedOrder() ?? [],
      );
      const rate = utility === null ? null : utility.rateFor(dispatch.marginalRate);
      next.set(trunk, { trunk, dispatch, utility, rate, readings });
      ledger?.accrueSupply(trunk, dispatch.supplied, nowS);
    }
    this.dispatches = next;
    // ⭐ S11: the premises their own source carries — alone, or a backup
    // whose feeder is cut, dark, or shed it whole — each planned alone.
    const own = new Map<string, OwnSupply>();
    for (const load of loads) {
      const path = load.source ?? '';
      if (path === '') continue;
      let because: BackupBecause | null = null;
      if (load.feeder !== '') {
        const trunk = liveOf.get(load.extent) ?? null;
        const plan = trunk === null ? undefined : next.get(trunk);
        const carried = plan !== undefined && plan.dispatch.supplyW > 0;
        if (carried && !plan.dispatch.isShedWhole(load.extent)) continue; // the feeder carries it
        because = this.isCutAt(grid, load.feeder) ? 'cut' : carried ? 'shed' : 'dark';
      }
      const reading = this.ownReadings.get(path) ?? (await GridCatalogue.readSource(path, null, nowS, []));
      // Its own posted order sheds first, with no enrollment: the source is its own.
      const dispatch = new Dispatch(
        [{ path, outputW: reading.outputW, rate: 0 }],
        [{ ...load, enrolled: true }],
        [],
      );
      own.set(load.extent, { extent: load.extent, source: path, reading, dispatch, backupBecause: because });
    }
    this.ownSupplies = own;
    const feederOf = new Map(loads.map((l) => [l.extent, l.feeder]));
    // ⭐ The gate's sync read (D10): what is shed, by premises.
    const shedNow = new Map<string, { whole: boolean; lines: ReadonlySet<string> }>();
    for (const plan of next.values()) {
      for (const extent of plan.dispatch.shedPremises) {
        shedNow.set(extent, { whole: true, lines: new Set() });
      }
      for (const { extent, line } of plan.dispatch.shedLines) {
        const lines = new Set(shedNow.get(extent)?.lines ?? []);
        lines.add(line);
        shedNow.set(extent, { whole: false, lines });
      }
    }
    for (const supply of own.values()) {
      shedNow.set(supply.extent, {
        whole: supply.dispatch.isShedWhole(supply.extent),
        lines: new Set(supply.dispatch.shedLinesOf(supply.extent)),
      });
    }
    this.shedNow = shedNow;
    if (ledger === null) return;
    for (const [extent, trunk] of liveOf) {
      const mine = own.get(extent);
      if (mine !== undefined) {
        // On its own source: live while it makes anything, priced by nobody.
        // A backed premises is still its utility's (its feeder's kWh bill).
        const node = grid.nodes.get(feederOf.get(extent) ?? '');
        const utility =
          mine.backupBecause === null || node === undefined || node.trunk === null
            ? ''
            : (grid.utilities.get(node.trunk)?.getTemplatePath() ?? '');
        ledger.price(extent, mine.dispatch.supplyW > 0, null, nowS);
        ledger.serve(
          extent,
          {
            utility,
            shedLines: mine.dispatch.shedLinesOf(extent),
            whole: mine.dispatch.isShedWhole(extent),
          },
          nowS,
        );
        continue;
      }
      const plan = trunk === null ? undefined : next.get(trunk);
      const live = plan !== undefined && plan.dispatch.supplyW > 0;
      // ⭐ Below a cut it draws on no trunk, but it is still its feeder's
      // utility's customer — its meter keeps its utility (a cut line read
      // *power here is free* until the power-utility drive).
      const node = grid.nodes.get(feederOf.get(extent) ?? '');
      const servedBy =
        node === undefined || node.trunk === null
          ? ''
          : (grid.utilities.get(node.trunk)?.getIdentityPath() ?? '');
      ledger.price(extent, live, live ? plan.rate : null, nowS);
      ledger.serve(
        extent,
        {
          utility: plan?.utility?.getTemplatePath() ?? servedBy,
          shedLines: plan?.dispatch.shedLinesOf(extent) ?? [],
          whole: plan?.dispatch.isShedWhole(extent) ?? false,
        },
        nowS,
      );
    }
  }

  /**
   * ⭐ Is the line `line` of premises `extent` shed right now — the line
   * itself, or the premises whole? Sync — the appliance's gate (D10).
   */
  public isShedSync(extent: string, line: string): boolean {
    const shed = this.shedNow.get(extent);
    return shed !== undefined && (shed.whole || shed.lines.has(line));
  }

  /** ⭐ Is premises `extent` carried by its own source right now (S11)? Sync — the gate. */
  public isOnOwnSupplySync(extent: string): boolean {
    return this.ownSupplies.has(extent);
  }

  /** Is the own source carrying premises `extent` making anything? Sync — the gate. */
  public ownSupplyLiveSync(extent: string): boolean {
    return (this.ownSupplies.get(extent)?.dispatch.supplyW ?? 0) > 0;
  }

  /**
   * ⭐ Is a live supply reaching line `line` of the premises a power
   * citation names, right now? Sync — the one gate an appliance's
   * `isPowered` and a place's own lights both read (W10). Off the grid →
   * no. A premises on its own source (S11) — alone, or a backup carrying it
   * through a cut or a whole-premises shed — while that source makes
   * anything and has not shed the line; otherwise its feeder node is
   * energized and the utility has not shed the line or the premises (D10).
   */
  public lineLiveSync(
    power: { band: string; feeder: string; premises: string | null },
    line: string,
  ): boolean {
    if (power.band === 'off-grid') return false;
    const premises = power.premises;
    if (premises !== null && this.isOnOwnSupplySync(premises)) {
      return this.ownSupplyLiveSync(premises) && !this.isShedSync(premises, line);
    }
    if (power.feeder === '') return false;
    if (!this.energizedAtSync(power.feeder)) return false;
    return premises === null || !this.isShedSync(premises, line);
  }

  /** ⭐ The own supply carrying premises `extent` now, or `null` — what its meter words. */
  public ownSupplyOf(extent: string): OwnSupply | null {
    return this.ownSupplies.get(extent) ?? null;
  }

  /** Is `nodeRef` at or below a cut? */
  private isCutAt(grid: CompiledGrid, nodeRef: NodeRef): boolean {
    for (const cut of this.cuts) {
      if (cut === nodeRef || grid.downstream.get(cut)?.has(nodeRef) === true) return true;
    }
    return false;
  }

  /** The power ledger, stood up on use; `null` (said once) where none stands. */
  private async ledger(): Promise<PowerLedger | null> {
    let found: Stuff | null = null;
    try {
      found = await StuffApi.singleton<Stuff>(POWER_LEDGER_PATH);
    } catch (err) {
      // @quiet not silent — said once, as a compile problem (reportProblems).
      if (!this.ledgerMissingSaid) {
        this.ledgerMissingSaid = true;
        GridCatalogue.reportProblems([`the power ledger did not stand up: ${String(err)}`]);
      }
      return null;
    }
    if (found instanceof PowerLedger) {
      if (this.ledgerRef !== found) {
        this.ledgerRef = found;
        found.attachGrid(this);
      }
      return found;
    }
    if (!this.ledgerMissingSaid) {
      this.ledgerMissingSaid = true;
      GridCatalogue.reportProblems([`'${POWER_LEDGER_PATH}' is not the power ledger — nothing is metered`]);
    }
    return null;
  }

  /**
   * ⭐ The plan and rate for the trunk the node `nodeRef` draws on, or
   * `null` where no trunk reaches it. Plans first if nothing has yet.
   */
  public async dispatchAt(nodeRef: NodeRef): Promise<TrunkDispatch | null> {
    const grid = await this.index();
    const trunk = grid.nodes.get(nodeRef)?.trunk ?? null;
    if (trunk === null) return null;
    if (!this.dispatches.has(trunk)) await this.redispatch();
    return this.dispatches.get(trunk) ?? null;
  }

  /** ⭐ The last plan for trunk `trunk` — its utility and each source as read — or `null` (the settle's read). */
  public planOfTrunk(trunk: string): TrunkDispatch | null {
    return this.dispatches.get(trunk) ?? null;
  }

  /** Watts the source at `path` is carrying now, across every trunk naming it. */
  public async carryingW(path: string): Promise<number> {
    await this.index();
    if (this.dispatches.size === 0) await this.redispatch();
    let w = 0;
    for (const plan of this.dispatches.values()) w += plan.dispatch.carrying(path);
    return w;
  }

  /** Real-ms before which a reachability recompile is throttled. */
  private recompileThrottledUntil = 0;
  /** How many reachability recompiles have been spent (a safety bound). */
  private recompiles = 0;

  /** The compiled grid if it is already loaded, else `null` (kicks a load). */
  private loadedGrid(): CompiledGrid | null {
    if (this.loading === null) {
      // Kick it; this read answers false until it lands. A kick nobody awaits
      // reports its own failure, and the next read kicks again.
      this.index().catch((err: unknown) => {
        GridCatalogue.reportProblems([`the grid could not be read: ${String(err)}`]);
      });
      return null;
    }
    const grid = LOADED.get(this) ?? null;
    if (grid !== null) this.maybeRecompileUnreachable(grid);
    return grid;
  }

  /**
   * ⭐ **Recover from a premature boot-settle compile.** The grid compiles
   * lazily on first read — but the street-lighting settle fires that first
   * read DURING boot, before the street rooms are instantiable, so
   * `exitJoins` (which needs `StuffApi.singleton(street)`) finds nothing and
   * drops every node below the first unreachable edge. That broken grid then
   * caches for the process, and everything metered below it reads dark
   * forever (the blood fridge, the walk-in cold room). This is the exact
   * "boot settle races the install" wall the energy drive documented for
   * streetlights, surfaced here by the first appliance on the main feeder.
   *
   * The fix: if the cached grid still has a reachability problem, recompile
   * — throttled (so the boot-settle reads do not thrash) and bounded (so a
   * genuinely mis-authored feeder gives up rather than looping). The first
   * read after boot, with the rooms now present, rebuilds it clean and the
   * problems clear, which stops the retries.
   */
  private maybeRecompileUnreachable(grid: CompiledGrid): void {
    // Only a PREMATURE compile (a street room was unresolvable — the boot
    // race) is worth retrying. A grid whose streets resolved but genuinely
    // do not join is correctly unreachable, and retrying it would loop.
    if (!grid.premature) return;
    const now = Date.now();
    if (now < this.recompileThrottledUntil || this.recompiles >= 20) return;
    this.recompileThrottledUntil = now + 2_000;
    this.recompiles += 1;
    // ⚠ Recompile IN PLACE — swap the cache only when a clean grid lands,
    // and keep serving the current (premature/dark) one meanwhile. Clearing
    // the cache first (as `invalidateCache` would) leaves a window where a
    // SYNC read — the appliance's own `energizedAtSync` — finds no grid and
    // reads dark, so the fridge would flicker back to "silent" right after
    // the feeder read live. This way, once a clean grid caches, sync reads
    // are stably live and this never fires again (a clean grid is not
    // premature).
    const started = GridCatalogue.loadGrid(this.compiledFrom ?? []).then((next) => {
      if (!next.premature) LOADED.set(this, next);
      return next;
    });
    this.loading = started;
    void started.catch(() => {
      if (this.loading === started) this.loading = null;
    });
  }

  // ---------- reads ----------

  /**
   * ⭐ Is `nodeRef` energized RIGHT NOW? Sync — the vision walk and
   * `isServingNow` ask. Answers `false` before the grid has compiled (and
   * kicks the compile); a node whose trunk supplies no watts, or that no line
   * reaches, or that sits at or below a cut, is dark.
   */
  public energizedAtSync(nodeRef: NodeRef): boolean {
    const grid = this.loadedGrid();
    if (grid === null) return false;
    const node = grid.nodes.get(nodeRef);
    if (!node || node.trunk === null) return false;
    if (!(GridCatalogue.trunkSupplyW(grid, node.trunk) > 0)) return false;
    for (const cut of this.cuts) {
      if (cut === nodeRef) return false;
      if (grid.downstream.get(cut)?.has(nodeRef) === true) return false;
    }
    return true;
  }

  /** Is the street at `streetPath` served by a live feeder node? Sync. */
  public isStreetEnergizedSync(streetPath: string): boolean {
    const grid = this.loadedGrid();
    const ref = grid?.nodeAt.get(streetPath);
    return ref !== undefined && this.energizedAtSync(ref);
  }

  /** Force the compile (so later sync reads answer live). Idempotent. */
  public async ensureCompiled(): Promise<void> {
    await this.index();
  }

  /** Async: energization of the node standing on `streetPath` (compiles first). */
  public async energizedAt(streetPath: string): Promise<boolean> {
    const grid = await this.index();
    const ref = grid.nodeAt.get(streetPath);
    return ref !== undefined && this.energizedAtSync(ref);
  }

  /** The node standing on `streetPath`, or `null`. */
  public async nodeForStreet(streetPath: string): Promise<NodeRef | null> {
    const grid = await this.index();
    return grid.nodeAt.get(streetPath) ?? null;
  }

  /**
   * Why `nodeRef` is not delivering, in the kernel's six-word vocabulary, or
   * `null` when it is live. `cut` when a cut lies on its path; `dry` when its
   * trunk's sources supply nothing; `overdrawn` when the premises `premises`
   * (if named) is shed whole for want of supply (D7); `null` otherwise.
   */
  public async supplyStateAt(
    nodeRef: NodeRef,
    premises?: string,
  ): Promise<SupplyState | null> {
    const grid = await this.index();
    const node = grid.nodes.get(nodeRef);
    if (!node || node.trunk === null) return 'cut'; // no line reaches it
    for (const cut of this.cuts) {
      if (cut === nodeRef || grid.downstream.get(cut)?.has(nodeRef) === true) {
        return 'cut';
      }
    }
    if (!(GridCatalogue.trunkSupplyW(grid, node.trunk) > 0)) return 'dry';
    if (premises !== undefined && this.shedNow.get(premises)?.whole === true) return 'overdrawn';
    return null;
  }

  /**
   * ⭐ The trace from `nodeRef` back up to the trunk's sources, naming the
   * first cut on the way. A dark stretch traced to its break — what
   * `analyze grid` reports on a pole. Source-first; the returned `firstCut`
   * is the node whose severing darkened this one, or `null` (live, or dark
   * for want of a source). `sources` is empty where no trunk reaches.
   */
  public async traceFrom(
    nodeRef: NodeRef,
  ): Promise<{ chain: NodeRef[]; firstCut: NodeRef | null; sources: string[] }> {
    const grid = await this.index();
    const node = grid.nodes.get(nodeRef);
    if (!node) return { chain: [], firstCut: null, sources: [] };
    const chain = [...(grid.traceUp.get(nodeRef) ?? []), nodeRef];
    // The first cut walking DOWN from the source — the break nearest the top.
    const firstCut = chain.find((r) => this.cuts.has(r)) ?? null;
    const sources =
      node.trunk === null ? [] : [...(grid.trunks.get(node.trunk) ?? [])];
    return { chain, firstCut, sources };
  }

  // ---------- writes ----------

  /**
   * ⭐ Cut the line at `nodeRef` — the storm's fault and the lineman's
   * `sever`. Idempotent. The node and its downstream set go dark the same
   * second (`isServingNow` is live). Ungated on the catalogue (the water
   * `Conduit.setCut` posture); the legitimate caller is `LineAccess`.
   */
  public sever(nodeRef: NodeRef): void {
    if (!this.cuts.has(nodeRef)) {
      this.cuts.add(nodeRef);
      this.cutSince.set(nodeRef, gridNowSeconds());
      // A cut is a load event: what lies below it stops drawing (D7).
      this.redispatchSoon();
    }
  }

  /** Splice the line at `nodeRef` back together — the lineman's `splice`. */
  public splice(nodeRef: NodeRef): void {
    if (this.cuts.delete(nodeRef)) {
      const from = this.cutSince.get(nodeRef);
      this.cutSince.delete(nodeRef);
      if (from !== undefined) {
        this.outages.push({ node: nodeRef, fromS: from, toS: gridNowSeconds() });
        // Bound the history the way a TrajectoryLog ring is bounded.
        if (this.outages.length > OUTAGE_HISTORY_CAP) this.outages.shift();
      }
      this.redispatchSoon();
    }
  }

  /**
   * ⭐ The supply at `nodeRef` over `[fromS, toS]` as a 0/1 {@link Piecewise}
   * (1 = powered) — the complement of every cut that affected this node
   * (itself or any node upstream of it) during the window. The {@link Powered}
   * contract the parcel meter publishes so the envelope can integrate a cut
   * that happened mid-gap. ⚠ Source output is read as-now (a source that
   * stopped is not in this history — documented; the cut is the state that
   * matters to a fridge).
   *
   * ⭐ Given the premises and the appliance's line, the stretches it was
   * SHED (D10) are dark too — the line's own and the premises' whole, from
   * its book's ring — so a fridge warms across a shed it never observed.
   *
   * ⭐ A premises `backed` by its own source (S11) is carried through a cut
   * by that source, so only its sheds darken it — its own source's shed
   * included, which the same ring records.
   */
  public poweredTrajectory(
    nodeRef: NodeRef,
    fromS: number,
    toS: number,
    premises?: string,
    line?: string,
    backed = false,
  ): Piecewise {
    const end = toS > fromS ? toS : fromS;
    const grid = this.loadedGrid();
    const affects = (cut: NodeRef): boolean =>
      cut === nodeRef || grid?.downstream.get(cut)?.has(nodeRef) === true;
    const now = gridNowSeconds();
    // Collect the unpowered intervals affecting this node, clamped to [from,end].
    const dark: Array<[number, number]> = [];
    const add = (a: number, b: number): void => {
      const lo = Math.max(a, fromS);
      const hi = Math.min(b, end);
      if (hi > lo) dark.push([lo, hi]);
    };
    if (!backed) {
      for (const o of this.outages) if (affects(o.node)) add(o.fromS, o.toS);
      for (const cut of this.cuts) {
        if (affects(cut)) add(this.cutSince.get(cut) ?? fromS, now);
      }
    }
    if (premises !== undefined && line !== undefined) {
      for (const [a, b] of this.ledgerRef?.shedStretchesOf(premises, line, fromS, end, now) ?? []) add(a, b);
    }
    if (dark.length === 0) {
      return new Piecewise([
        { fromS, toS: end, startValue: 1, target: 1, tau: 0 },
      ]);
    }
    // Merge overlapping dark intervals, then stitch 1/0 stretches across the
    // window.
    dark.sort((p, q) => p[0] - q[0]);
    const merged: Array<[number, number]> = [];
    for (const iv of dark) {
      const last = merged[merged.length - 1];
      if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
      else merged.push([iv[0], iv[1]]);
    }
    const stretches: Stretch[] = [];
    let cursor = fromS;
    const flat = (a: number, b: number, v: number): void => {
      if (b > a) stretches.push({ fromS: a, toS: b, startValue: v, target: v, tau: 0 });
    };
    for (const [a, b] of merged) {
      flat(cursor, a, 1); // powered up to the cut
      flat(a, b, 0); // dark through the outage
      cursor = b;
    }
    flat(cursor, end, 1); // powered after the last splice
    return new Piecewise(stretches);
  }

  /** Whether `nodeRef` is currently cut. */
  public isCut(nodeRef: NodeRef): boolean {
    return this.cuts.has(nodeRef);
  }

  // ---------- StreetLightingSupply (Terminus's streetlights, migrated) ----------

  /**
   * Light the streets the grid can reach right now — the energized subset, in
   * the order handed in. Seniority is irrelevant to a wire: a cut, not a
   * budget, is what darkens an electric street, so nothing is consumed here.
   */
  public async lightStreets(
    paths: readonly string[],
    nowS: number,
  ): Promise<readonly string[]> {
    const grid = await this.index();
    // ⭐ S14: a lit street is a LOAD. Each one on a feeder that states a
    // draw posts as a book of its own — the `streets` class, the junior
    // street first — and the posts are dropped at sunrise. Shedding a
    // street is the live gate (`isServingNow`), so a street the feeder
    // cannot carry goes dark at dusk and comes back when it can.
    const ledger = await this.ledger();
    if (ledger !== null) {
      const posts: Array<{ path: string; feeder: string; drawW: number; seniority: number; locality: string }> = [];
      for (const path of paths) {
        const feeder = grid.nodeAt.get(path);
        const street = StuffApi.findByTemplatePath(path);
        if (feeder === undefined || street === null || street === undefined) continue;
        if (!MixinApi.isPublicLighting(street)) continue;
        const spec = street.getLighting();
        if (spec === null || !(typeof spec.drawW === 'number' && spec.drawW > 0)) continue;
        posts.push({
          path,
          feeder,
          drawW: spec.drawW,
          seniority: street.getLightingSeniority(),
          locality: street.getLightingLocalityPath() ?? '',
        });
      }
      if (posts.length > 0) {
        await ledger.postStreets(posts, nowS);
        await this.redispatch();
        const first = StuffApi.findByTemplatePath(posts[0]!.path);
        if (first !== null && first !== undefined) await this.armDawn(first);
      }
    }
    return paths.filter((p) => this.isStreetEnergizedSync(p));
  }

  /** Sunrise: the streets' lighting comes off the books, and the trunks re-plan. */
  private async dawn(): Promise<void> {
    const ledger = await this.ledger();
    if (ledger === null) return;
    await ledger.dropStreets(gridNowSeconds());
    await this.redispatch();
  }

  /**
   * At the next sunrise, drop every street's posted lighting and re-plan
   * (S14). One schedule a night: a later dusk call replaces it.
   */
  private async armDawn(street: Stuff): Promise<void> {
    WorldClockApi.cancelByTag(DAWN_TAG, this as unknown as Stuff);
    await CelestialApi.atNextSunrise(
      street,
      () => {
        void this.dawn().catch((err: unknown) => {
          GridCatalogue.reportProblems([`the street lights could not be taken off the feeder at sunrise: ${String(err)}`]);
        });
      },
      { host: this as unknown as Stuff, tag: DAWN_TAG },
    );
  }

  /**
   * Live: is this street's feeder node still energized, and its lighting
   * not shed? Sync — a cut or a shed is felt at once.
   */
  public isServingNow(path: string): boolean {
    return this.isStreetEnergizedSync(path) && !this.isShedSync(path, STREET_LINE);
  }

  public lightingSourceLabel(): string {
    return 'drawn from the grid';
  }

  // ---------- SupplyReporting ----------

  public async supplyReport(_nowS: number): Promise<SupplyReport> {
    const grid = await this.index();
    const total = grid.nodes.size;
    let live = 0;
    for (const ref of grid.nodes.keys()) if (this.energizedAtSync(ref)) live++;
    const state: SupplyState | null = live === 0 && total > 0 ? 'dry' : null;
    return {
      label: 'the grid',
      state,
      lines: [
        `${live} of ${total} feeder node(s) energized`,
        this.cuts.size > 0
          ? `${this.cuts.size} line(s) cut`
          : 'no lines cut',
      ],
    };
  }

  // ---------- private helpers (folded in from module scope) ----------

  /**
   * ⭐ Each trunk's utility: every `Utility` row of the grid's (`rows`, read
   * with its feeders under the grid's branch), keyed by the trunks it names
   * in `feeders`, and stood up now — so a trunk's utility stands before its
   * first dispatch (D13). A row that names no trunk, two rows claiming one
   * trunk, or a trunk nobody serves is a compile problem, never a throw.
   */
  private static async loadUtilities(
    rows: ReadonlyArray<{ path: string; data?: unknown }>,
    trunks: ReadonlyMap<string, string[]>,
    problems: string[],
  ): Promise<Map<string, Utility | null>> {
    const out = new Map<string, Utility | null>();
    for (const tpl of rows) {
      const feeders = (tpl.data as Record<string, unknown> | undefined)?.feeders;
      if (!Array.isArray(feeders) || feeders.some((f) => typeof f !== 'string')) {
        problems.push(`utility row '${tpl.path}' names no list of feeders`);
        continue;
      }
      let utility: Utility | null = null;
      try {
        const inst = await StuffApi.singleton<Stuff>(tpl.path);
        if (inst instanceof Utility) utility = inst;
        else problems.push(`utility row '${tpl.path}' did not stand up as a utility`);
      } catch (err) {
        // @quiet not silent — a compile problem, printed by reportProblems.
        problems.push(`utility '${tpl.path}' did not stand up: ${String(err)}`);
      }
      for (const key of feeders as string[]) {
        if (!trunks.has(key)) {
          problems.push(`utility '${tpl.path}' serves '${key}', which is no trunk`);
        } else if (out.has(key)) {
          problems.push(`two utilities serve the trunk '${key}'`);
        } else {
          out.set(key, utility);
        }
      }
    }
    for (const key of trunks.keys()) {
      if (!out.has(key)) {
        problems.push(`no utility serves the trunk '${key}' — it dispatches unserved, and nothing prices its power`);
      }
    }
    // ⭐ D13: a trunk whose utility is not standing dispatches unserved — and
    // that is RECORDED where its author sees it, never a silent bill to
    // nobody.
    for (const key of trunks.keys()) {
      if ((out.get(key) ?? null) !== null) continue;
      await DiagnosticApi.record({
        path: GridCatalogue.rowOfUtilityFor(rows, key),
        severity: 'warning',
        channel: 'content-error',
        message: `the utility for the trunk '${key}' is not standing — the trunk dispatches unserved, and nothing is billed`,
      });
    }
    return out;
  }

  /** Read one source's output, rate and payee; a failed read is a problem and 0 W. */
  private static async readSource(
    path: string,
    source: (Stuff & PowerSource) | null,
    nowS: number,
    problems: string[],
  ): Promise<SourceReading> {
    if (source === null) {
      return {
        path,
        outputW: 0,
        rate: 0,
        payee: { kind: 'pen' },
        capacityW: null,
        label: path,
        handle: path,
      };
    }
    let outputW = 0;
    let capacityW: number | null = null;
    try {
      const w = await source.outputW(nowS);
      outputW = Number.isFinite(w) && w > 0 ? w : 0;
      const c = await source.capacityW(nowS);
      capacityW = c !== null && Number.isFinite(c) && c >= 0 ? c : null;
    } catch (err) {
      // @quiet not silent — a compile problem, printed by reportProblems.
      problems.push(`source '${path}' could not say what it supplies: ${String(err)}`);
    }
    return {
      path,
      outputW,
      rate: source.getRate(),
      payee: source.powerPayee(),
      capacityW,
      label: source.getPresentation(),
      handle: source.handlePhrase().definite(),
      // A row of panels is a bank of them — *the panels … they can*.
      plural: source instanceof SunSource,
    };
  }

  /** The compile's own record — every problem printed, never thrown. */
  private static reportProblems(problems: readonly string[]): void {
    if (problems.length === 0) return;
    // eslint-disable-next-line no-console -- the compile's own record (never a throw)
    console.warn(`GridCatalogue: ${problems.length} feeder problem(s):\n  - ${problems.join('\n  - ')}`);
  }

  /** The utility row that names `trunk`, for a diagnostic's path. */
  private static rowOfUtilityFor(
    rows: ReadonlyArray<{ path: string; data?: unknown }>,
    trunk: string,
  ): string | null {
    for (const row of rows) {
      const feeders = (row.data as Record<string, unknown> | undefined)?.feeders;
      if (Array.isArray(feeders) && feeders.includes(trunk)) return row.path;
    }
    return null;
  }

  /** The watts a trunk's sources are supplying, from the cache. */
  private static trunkSupplyW(grid: CompiledGrid, trunk: string): number {
    let w = 0;
    for (const path of grid.trunks.get(trunk) ?? []) {
      w += grid.readings.get(path)?.outputW ?? 0;
    }
    return w;
  }

  private static async loadGrid(templates: readonly Template[]): Promise<CompiledGrid> {
    // ⭐ By branch, under any root (D17): a city's feeders and its utility are
    // its own rows — read by the kept `ROWS`, and sorted here by class.
    const feeders = new Map<string, FeederDescriptor>();
    const problems: string[] = [];
    // ⭐ Set when an adjacency check failed because a street room was not yet
    // resolvable (the boot-settle race), as against resolving with no matching
    // exit — only the former warrants a recompile.
    let premature = false;
    for (const tpl of templates) {
      if (tpl.abstract === true || tpl.class !== FEEDER_CLASS) continue; // a kind (idea-rows D2.1)
      const d = descriptorOf(tpl.data as Record<string, unknown>);
      if (d === null) {
        problems.push(`feeder row '${tpl.path}' is malformed (a key, nodes and a list of sources)`);
        continue;
      }
      if (feeders.has(d.key)) {
        problems.push(`two feeders claim the key '${d.key}'`);
        continue;
      }
      feeders.set(d.key, d);
    }

    const nodes = new Map<NodeRef, CompiledNode>();
    const nodeAt = new Map<string, NodeRef>();
    const succ = new Map<NodeRef, NodeRef[]>();
    const pred = new Map<NodeRef, NodeRef[]>();

    // Nodes + intra-feeder edges (exit-verified).
    for (const feeder of feeders.values()) {
      let prev: NodeRef | null = null;
      let prevStreet: string | null = null;
      for (let i = 0; i < feeder.nodes.length; i++) {
        const n = feeder.nodes[i]!;
        const ref = `${feeder.key}:${n.name}`;
        if (nodes.has(ref)) {
          problems.push(`feeder '${feeder.key}' has two nodes named '${n.name}'`);
          continue;
        }
        nodes.set(ref, {
          ref,
          feederKey: feeder.key,
          feederName: feeder.name,
          nodeName: n.name,
          streetPath: n.at,
          buried: n.buried === true,
          trunk: null, // filled below
          index: i,
        });
        nodeAt.set(n.at, ref);
        if (prev !== null && prevStreet !== null) {
          const { joined, readable } = await exitJoins(prevStreet, n.at);
          if (joined) {
            addEdge(succ, pred, prev, ref);
          } else {
            if (!readable) premature = true;
            problems.push(
              `feeder '${feeder.key}': no exit joins '${prevStreet}' and ` +
                `'${n.at}' — a line may not leave the road; '${n.name}' and all ` +
                `below it are unreachable`,
            );
          }
        }
        prev = ref;
        prevStreet = n.at;
      }
    }

    // Cross-feeder edges: a spur branches from a node of another feeder.
    for (const feeder of feeders.values()) {
      if (feeder.branchesFrom === null || feeder.nodes.length === 0) continue;
      const parent = feeder.branchesFrom;
      const child = `${feeder.key}:${feeder.nodes[0]!.name}`;
      if (!nodes.has(parent)) {
        problems.push(
          `feeder '${feeder.key}' branches from '${parent}', which no feeder declares`,
        );
        continue;
      }
      addEdge(succ, pred, parent, child);
    }

    // downstream (BFS through successors) + traceUp (ancestor chain via preds).
    const downstream = new Map<NodeRef, Set<NodeRef>>();
    for (const ref of nodes.keys()) downstream.set(ref, bfs(ref, succ));
    const traceUp = new Map<NodeRef, NodeRef[]>();
    for (const ref of nodes.keys()) traceUp.set(ref, ancestorChain(ref, pred));

    // trunk: propagate each trunk's key down its verified subtree, and stand up
    // and read every source it names.
    const trunks = new Map<string, string[]>();
    const sources = new Map<string, (Stuff & PowerSource) | null>();
    const readings = new Map<string, SourceReading>();
    const nowS = gridNowSeconds();
    for (const feeder of feeders.values()) {
      if (feeder.sources.length === 0 || feeder.nodes.length === 0) continue;
      if (feeder.branchesFrom !== null) {
        problems.push(
          `feeder '${feeder.key}' both names sources and branches from ` +
            `'${feeder.branchesFrom}' — a spur draws on its trunk; its sources are ignored`,
        );
        continue;
      }
      trunks.set(feeder.key, [...feeder.sources]);
      const root = `${feeder.key}:${feeder.nodes[0]!.name}`;
      const reached = new Set<NodeRef>([root, ...(downstream.get(root) ?? [])]);
      for (const ref of reached) {
        const node = nodes.get(ref);
        if (node) node.trunk = feeder.key;
      }
      for (const path of feeder.sources) {
        if (sources.has(path)) continue;
        const source = await resolveSource(path, problems);
        sources.set(path, source);
        readings.set(path, await GridCatalogue.readSource(path, source, nowS, problems));
      }
    }

    const utilities = await GridCatalogue.loadUtilities(
      templates.filter((tpl) => tpl.class === UTILITY_CLASS),
      trunks,
      problems,
    );

    GridCatalogue.reportProblems(problems);
    return {
      nodes,
      downstream,
      traceUp,
      nodeAt,
      trunks,
      sources,
      readings,
      utilities,
      problems,
      premature,
    };
  }
}

/* ───────────────────────── module-private ───────────────────────── */

/**
 * The compiled grid, keyed by the catalogue instance. A module `WeakMap` rather
 * than an instance field so the sync `loadedGrid()` read can hand back the
 * settled value the moment the async load resolves, without an extra field the
 * hydrator would touch.
 */
const LOADED = new WeakMap<GridCatalogue, CompiledGrid>();

/** Parse a feeder row's `data` into a descriptor, or `null` if malformed. */
function descriptorOf(data: Record<string, unknown> | undefined): FeederDescriptor | null {
  if (!data) return null;
  const key = data.key;
  const nodes = data.nodes;
  if (typeof key !== 'string' || key === '' || !Array.isArray(nodes)) return null;
  const sources = data.sources ?? [];
  if (
    !Array.isArray(sources) ||
    sources.some((p) => typeof p !== 'string' || p === '')
  ) {
    return null;
  }
  return {
    key,
    name: typeof data.name === 'string' ? data.name : key,
    sources: sources as string[],
    nodes: nodes as FeederNode[],
    branchesFrom:
      typeof data.branchesFrom === 'string' && data.branchesFrom !== ''
        ? data.branchesFrom
        : null,
  };
}

/** Add a directed edge `from → to` to the successor/predecessor maps. */
function addEdge(
  succ: Map<NodeRef, NodeRef[]>,
  pred: Map<NodeRef, NodeRef[]>,
  from: NodeRef,
  to: NodeRef,
): void {
  (succ.get(from) ?? succ.set(from, []).get(from)!).push(to);
  (pred.get(to) ?? pred.set(to, []).get(to)!).push(from);
}

/**
 * Every node reachable downstream of `ref` (exclusive of `ref`).
 *
 * ⭐ One traversal, or none (`docs/lint-family.md`
 * § `lint:graph-walks`): the frontier, the visited set and the order
 * are the kernel skeleton's, and what is left here is the only part
 * that was ever grid-specific — the successor map, and the fact that
 * `ref` itself is not downstream of itself.
 */
function bfs(ref: NodeRef, succ: Map<NodeRef, NodeRef[]>): Set<NodeRef> {
  const out = new Set<NodeRef>();
  const starts = succ.get(ref) ?? [];
  if (starts.length === 0) return out;
  const walk = new Traversal<NodeRef, Set<NodeRef>, void>({
    order: 'breadth-first',
    keyOf: (n) => n,
    neighbours: (n) => (succ.get(n) ?? []).map((node) => ({ node })),
    // The whole compiled graph is the bound: a feeder tree cannot be
    // larger than the node roster it was compiled from.
    bound: { nodes: succ.size + 1 },
    fold: (n) => {
      out.add(n);
      return out;
    },
  });
  walk.walkFrom(starts, { carry: undefined });
  return out;
}

/** The ancestor chain from the source down to (but not including) `ref`. */
function ancestorChain(ref: NodeRef, pred: Map<NodeRef, NodeRef[]>): NodeRef[] {
  const chain: NodeRef[] = [];
  const seen = new Set<NodeRef>();
  let cur: NodeRef | undefined = pred.get(ref)?.[0];
  while (cur !== undefined && !seen.has(cur)) {
    seen.add(cur);
    chain.unshift(cur);
    cur = pred.get(cur)?.[0];
  }
  return chain;
}

/**
 * Stand up a source by its path and narrow it to the kernel protocol. A row
 * that does not stand, or stands as something that is not a power source, is
 * a compile problem and supplies nothing.
 */
async function resolveSource(
  path: string,
  problems: string[],
): Promise<(Stuff & PowerSource) | null> {
  let inst: Stuff | null;
  try {
    inst = await StuffApi.singleton<Stuff>(path);
  } catch (err) {
    // @quiet not silent — a compile problem, printed by reportProblems.
    problems.push(`source '${path}' did not stand up: ${String(err)}`);
    return null;
  }
  if (inst === null) {
    problems.push(`source '${path}' names no row`);
    return null;
  }
  if (!MixinApi.isPowerSource(inst)) {
    problems.push(`source '${path}' is not a power source`);
    return null;
  }
  return inst;
}

/**
 * Whether an exit joins two streets in either direction — the exit-graph
 * verification. Uses `StuffApi.singleton(streetPath)` + `getExits()` directly
 * (no transport-pack dependency), the way the plan's D3 says.
 *
 * ⭐ Also reports whether both streets were **readable** — a street whose
 * room does not resolve (the boot-settle race, before the rooms are
 * instantiable) is a different failure from one that resolves with no
 * matching exit, and only the first warrants a recompile. See
 * `GridCatalogue.maybeRecompileUnreachable`.
 */
async function exitJoins(
  fromStreet: string,
  toStreet: string,
): Promise<{ joined: boolean; readable: boolean }> {
  const from = await exitsOf(fromStreet);
  const to = await exitsOf(toStreet);
  // ⚠ "Readable" means the exit graph is HYDRATED, not merely that the room
  // resolved: at the boot-settle every street room exists but NONE of their
  // exits have resolved destinations yet, so `exitsOf` returns empty for ALL
  // of them. The signal that distinguishes that race from a genuine miss is
  // whether EITHER endpoint has any hydrated exits — at the settle neither
  // does; a genuine dead-end (an island with no exits) still has a reachable
  // upstream street that does. So premature iff BOTH are empty.
  const ready = (d: string[] | null): boolean => d !== null && d.length > 0;
  const readable = ready(from) || ready(to);
  const joined =
    (from?.includes(toStreet) ?? false) || (to?.includes(fromStreet) ?? false);
  return { joined, readable };
}

/** The destination paths a street's exits lead to, or `null` if unresolvable. */
async function exitsOf(street: string): Promise<string[] | null> {
  try {
    const room = (await StuffApi.singleton(street)) as unknown as
      | (Stuff & {
          getExits?: () => ReadonlyMap<
            string,
            { getDestinationTemplatePath?: () => string | null }
          >;
        })
      | null;
    if (!room || typeof room.getExits !== 'function') return null;
    const dests: string[] = [];
    for (const exit of room.getExits().values()) {
      const d = exit.getDestinationTemplatePath?.();
      if (typeof d === 'string') dests.push(d);
    }
    return dests;
  } catch {
    return null;
  }
}
