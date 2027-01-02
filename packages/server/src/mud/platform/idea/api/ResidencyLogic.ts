// ResidencyLogic — scheduled object self-maintenance, behind ResidencyApi.
//
// Residency hosts a family of scheduled sweeps that share one shape: the
// engine periodically visits objects and lets each decide a maintenance
// action on itself ("engine informs, object decides").
//
//   - Eviction (SHIPPED): a lazy, real-time O(n) cold-tail scan. Every
//     idle object (untouched past the threshold) is asked `canEvict`;
//     consenters are culled via the ordinary `StuffApi.destruct`
//     choreography. A garbage-culler for abandoned world state, NOT a
//     swapfile — culled objects are gone; a later reference re-clones
//     them fresh from template.
//   - Reset (SHIPPED): a game-time repop sweep over `ResettableMixin`,
//     restorative-of-self (the eviction sibling). Installs
//     `installResetSweep()` on the game-time clock (`WorldClockApi.every`
//     — it freezes with a paused world) and reads `residency.reset.*`; the
//     `runResetSweep` body mirrors the eviction body, but the predicate is
//     presence-SKIP + object-override (a shop restocks while browsed), not
//     eviction's idle + `canEvict`. Only the shop's Stock is wired today.
//
// See docs/subsystems/residency.md.

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { StuffApi } from '../../../api/stuff';
// The own-Api self-import: the clock callback below re-enters through
// the face so the sweep runs under a dispatched method frame.
import { ResidencyApi } from '../../../api/residency';
import { ProxyApi } from '../../../api/proxy';
import { SecurityApi } from '../../../api/security';
import { ScheduleApi, type ScheduleHandle } from '../../../api/schedule';
import { ZoneApi } from '../../../api/zone';
import { Census, type WorldCensus } from '../../../lib/residency/Census';
import { Template } from '../../../lib/stuff/Template';
import { Mixins } from '../../../lib/mixin';
import { SpawnTable, type SpawnCandidate } from '../../../lib/residency/SpawnTable';
import type { Circulating } from '../../../lib/residency/Circulating';
import { WorldClockApi, type ClockHandle } from '../../../api/worldclock';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { Quantity } from '../../../lib/quantity';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { ConnectionApi } from '../../../api/connection';
import { MixinApi } from '../../../api/mixin';
import type { BlessingOdds } from '../../../lib/magic/Blessing';
import { PersistableApi } from '../../../api/persistable';
import type { VisionModality } from '../modalities/VisionModality';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Container } from '../../../lib/spatial/Container';
import type { Containable } from '../../../lib/spatial/Containable';
import type { Resettable } from '../../../lib/residency/Resettable';

const ResidencyApiCallers = SecurityPolicies.FromModule(
  '/api/residency#ResidencyApi',
);

/**
 * The sweep-install seam is also callable by the self-warming
 * `ResidencyWarden` singleton (the boot()-retirement shape): the
 * handle state stays HERE (hot-reload re-assertion), the manifest home
 * arms it at onCreate.
 */
const ResidencyBootCallers = SecurityPolicies.AnyOf(
  ResidencyApiCallers,
  SecurityPolicies.FromTemplate('/platform/idea/warden/ResidencyWarden'),
);

/** Fallbacks used when AppSettings isn't warmed yet (tests / pre-boot). */
const DEFAULT_EVICTION_INTERVAL_MS = 60_000;
const DEFAULT_IDLE_MS = 1_800_000;
const DEFAULT_RESET_INTERVAL_S = 3_600; // one game-hour

/** Spawn-sweep cadence — a game-day. *Calibrate at launch.* */
const DEFAULT_SPAWN_INTERVAL_S = 24 * 3_600;
/**
 * How much a region's declared `favors` tag multiplies a candidate's
 * draw weight. The `inflow` half of `S* = inflow/d` is the stock TARGET;
 * this only shifts WHICH item fills it. *Calibrate at launch.*
 */
const DEFAULT_SPAWN_AFFINITY_BOOST = 3;
const OBSERVE_SAMPLE_CAP = 20;

function readInt(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : fallback;
  } catch {
    return fallback; // AppSettings not warmed (pre-boot / tests)
  }
}

function readEvictionMode(): 'observe' | 'enforce' {
  try {
    return AppApi.setting(AppSettingKeys.residencyEvictionMode) === 'enforce'
      ? 'enforce'
      : 'observe';
  } catch {
    return 'observe'; // fail safe: never cull when settings are unavailable
  }
}

function readResetMode(): 'observe' | 'enforce' {
  try {
    return AppApi.setting(AppSettingKeys.residencyResetMode) === 'enforce'
      ? 'enforce'
      : 'observe';
  } catch {
    return 'observe'; // fail safe: never repop when settings are unavailable
  }
}

/**
 * Presence walk (the `WeatherLogic.runBoundaryFanout` pattern). A
 * connected player *in* a room is the strongest form of touch, so before
 * each scan we refresh the recency of every room a player occupies and
 * everything nested in it (co-occupants, floor items, and — since the
 * player is himself deep-contents of his room — each player's inventory).
 * This keeps a silently-occupied room warm even when nobody's dispatching
 * methods. It is a touch *source*, not a pin: it just bumps `lastTouched`.
 *
 * ⭐ An occupied room too dark by its own light is lit through its ways, so the
 * places the light comes from are kept warm with it, their lamps too (lazy
 * places): a look stood them, and the room goes dark without them. Only what
 * already stands; nothing is stood up here.
 *
 * Returns the set of present-room `stuffId`s — the eviction sweep ignores
 * it (calls for the touch side-effect), the reset sweep reads it to skip
 * repop-ing a room a player occupies (`isInPresentRoom`).
 */
function presenceWalkImpl(): Set<string> {
  const visited = new Set<string>();
  // The sweep runs from a field root, but a player may be standing in a
  // circle. Residency spans the boundary BY DEFINITION: a room someone is in
  // must not be culled out from under them, circle or field — so the circles'
  // places are asked for too, and each is read across the boundary. Per
  // place, so the aperture stays as narrow as the reach (an uncaught deny at
  // the first circle once turned keep-alive off for the whole world).
  for (const room of ConnectionApi.occupiedPlaces({ circles: true })) {
    SecurityApi.projectAcross(room, undefined, () => {
      visited.add(room.stuffId);
      for (const place of [room, ...litFrom(room)]) {
        ProxyApi.unwrap(place).touch();
        for (const item of place.getDeepContents()) {
          ProxyApi.unwrap(item).touch();
        }
      }
    });
  }
  return visited;
}

/**
 * The places standing next door that `room`'s light comes in from: none when
 * its own light is enough to see by, which is the same question a look asks before it
 * stands them (`PerceptionApi.observe`). ⚠ Asking reads the room's walls, and
 * they read whatever stands across each way, which counts as using it: a place
 * next door to somebody is not idle, lit from or not. What is in it may be.
 */
function litFrom(room: Stuff & Container): Array<Stuff & Container> {
  if (!MixinApi.isExitable(room)) return [];
  const vision = StuffApi.findByTemplatePath<VisionModality>('/platform/idea/modalities/vision');
  if (vision === undefined || vision.lightsItself(room)) return [];
  const from: Array<Stuff & Container> = [];
  for (const exit of room.getObviousExits()) {
    if ((exit.getBoundary()?.transmissivityInto('light', exit) ?? 1) <= 0) continue;
    const place = exit.peekDestination();
    if (place !== null && MixinApi.isContainer(place)) from.push(place);
  }
  return from;
}

/**
 * Whether `raw` sits (at any depth) inside one of the present rooms.
 *
 * ⚠ This walk runs on RAW targets by design (enumeration must never
 * count as a touch), and the `ref: 'instance'` self-heal lives in the
 * proxy get trap — so it does NOT run here. `getContainer()` on a raw
 * object can therefore hand back a destroyed container, where before
 * the reference-lifetime build the getter's own hand-written heal
 * caught it on any receiver.
 *
 * The explicit `isDestroyed()` break restores that. It is the honest
 * shape: the raw-target gap is a property of reading raw, so the site
 * that chooses raw carries the guard rather than every getter carrying
 * a duplicate of the framework rule.
 */
/**
 * Is `raw` inside a room somebody is watching?
 *
 * ⚠⚠ **Walks RAW the whole way up, and both reasons matter.**
 * `getContainer()` RETURNS a proxy, so a walk that unwrapped only the
 * starting object went back through the security proxy at every hop
 * after the first:
 *
 *  - **Correctness.** The sweep unwraps precisely so that enumeration
 *    never counts as a residency touch — and then touched every
 *    container in the world anyway, one hop at a time. The cold-tail
 *    the eviction sweep exists to find could never GO cold.
 *  - **Cost.** Every proxied hop is a gated call, and a gated call
 *    captures a JS stack. This runs for EVERY object in the world, on
 *    every reset sweep. A live drive caught the server pinned at a
 *    core with five of five debugger pauses landing right here.
 *
 * ⭐ And it is player-triggered: the `presentRooms.size === 0` early
 * return means an empty world costs nothing, so the cliff appears the
 * moment somebody logs in. Which is exactly when it must not.
 */
function isInPresentRoom(raw: Stuff, presentRooms: Set<string>): boolean {
  if (presentRooms.size === 0) return false;
  const up = (s: Stuff): Stuff | null => {
    if (!MixinApi.isContainable(s)) return null;
    const next = (s as Stuff & Containable).getContainer();
    return next ? ProxyApi.unwrap(next) : null;
  };
  let node: Stuff | null = up(raw);
  const seen = new Set<string>();
  while (node !== null && !node.isDestroyed() && !seen.has(node.stuffId)) {
    if (presentRooms.has(node.stuffId)) return true;
    seen.add(node.stuffId);
    node = up(node);
  }
  return false;
}

/**
 * The reset sweep — the game-time repop scan, the eviction sibling. Visits
 * every `ResettableMixin` object and lets it restore itself (`reset`). The
 * predicate is presence-SKIP + object-override: an object in a room a
 * player occupies is skipped *unless* it opts in via `resetsWhilePresent()`
 * (a shop restocks while browsed). Runs on the game clock, so it freezes
 * with a paused world; mode (`residency.reset.mode`) is re-read each sweep.
 */
/** What one spawn sweep did — the `observe`-mode surface. */
export interface SpawnSweepReport {
  /** Regions considered. */
  regions: number;
  /** Draws the table DECLINED because the region was at target. */
  declined: number;
  /** Items actually placed (0 in `observe` mode). */
  placed: number;
}

/** What one pin roll did — boot-log legibility and the test seam. */
export interface PinRollReport {
  /** Pinned rows the index returned. */
  pinned: number;
  /** Goods now standing (resolved or minted). */
  stoodUp: number;
  /** Pins whose place could not resolve; logged, never fatal. */
  failed: number;
}

/**
 * **The spawn sweep** — the random injection channel (D31).
 *
 * The census is taken **once** and shared across every decision in the
 * sweep, never re-taken per candidate: that is the difference between
 * one query per sweep and one per spawn, and it is the cost note the
 * plan's risk register flagged.
 *
 * Ships `observe`-first like its two siblings, so the algorithm can be
 * watched in production before it places anything. Weights, rates and
 * targets are *calibrate at launch* (D21) — this delivers the algorithm
 * and honest defaults, not balanced numbers.
 *
 * ⚠ It touches **nothing** about `ParcelRecord.allowance`. That field
 * exists already and is the inert Phase-1 compute-economy seam; it is
 * not a spawn budget and must not become one.
 */
async function runSpawnSweep(): Promise<SpawnSweepReport> {
  const taken = await Census.takeCensus();
  const mode = readSpawnMode();
  const perRegionCap = readPerRegionCap();
  const report: SpawnSweepReport = {
    regions: 0,
    declined: 0,
    placed: 0,
  };

  // The candidate set: every template row that declares a census key —
  // a row saying it appears from nothing. The AUTHORED half of D31 (a declared par on a
  // resettable holder) rides the reset sweep and is untouched here —
  // `props:` likewise stays a clone-time cascade for set dressing,
  // never the injection path for economy-bearing items.
  const candidates = await collectSpawnCandidates();
  if (candidates.length === 0) return report;

  // A sweep's own running count: the census is taken ONCE, then kept
  // honest locally as the sweep places — one query per sweep, and a
  // draw-until-decline loop that sees its own placements.
  const census = new Map<string, Map<string, number>>();
  for (const [region, bucket] of taken) census.set(region, new Map(bucket));
  // ⚠ A row draws only in the region its mint will count in. The sweep places
  // nothing, so a mint counts by its own template path; drawn for any other
  // region, the census there never sees it, the region never reaches target, and
  // every sweep mints the lot again for every zone with stock in it (measured
  // 2026-11-07: thousands of unreachable scrolls and wands in an afternoon, with a
  // regionTarget of 4).
  const homes = new Map<string, string>();
  for (const c of candidates) homes.set(c.templatePath, await Census.regionOfPath(c.templatePath));
  const regions = new Set<string>(homes.values());
  report.regions = regions.size;

  for (const region of regions) {
    const { stocks, affinity, blessingOdds } = await regionStockFor(region);
    // A zone's declared count wins over the item's baseline.
    const scoped = candidates
      .filter((c) => homes.get(c.templatePath) === region)
      .map((c) => {
        const declared = stocks[c.censusKey];
        return typeof declared === 'number'
          ? { ...c, regionTarget: declared }
          : c;
      });
    let placedHere = 0;
    for (;;) {
      const pick = SpawnTable.draw(scoped, census, region, { affinity });
      if (!pick) {
        // The region is at target for everything the table could place.
        // This is authored placement suppressing random spawning without
        // either channel knowing about the other — and it is REGIONAL,
        // never global (AC 34).
        report.declined++;
        break;
      }
      if (mode !== 'enforce') {
        // Observe mode: the table's first answer is the whole report.
        break;
      }
      if (placedHere >= perRegionCap) break;
      try {
        const minted = await StuffApi.clone(pick.templatePath);
        // **The BUC roll happens HERE and nowhere else** — at the random
        // mint, not inside `clone`.
        //
        // That line is the whole design: a *randomly generated* item
        // rolls, a *deliberately made* one inherits intent. An author
        // cloning a wand, a crafter finishing one, a shop restocking a
        // consignment — none of them get a surprise curse, because none
        // of them come through here. Putting the roll in `clone` would
        // have every test, every `props:` cascade and every crafted
        // output rolling dice.
        rollBlessing(minted, blessingOdds);
        report.placed++;
        placedHere++;
        let bucket = census.get(region);
        if (!bucket) {
          bucket = new Map<string, number>();
          census.set(region, bucket);
        }
        bucket.set(pick.censusKey, (bucket.get(pick.censusKey) ?? 0) + 1);
      } catch (err) {
        console.warn('[residency] spawn clone failed', pick.templatePath, err);
        break;
      }
    }
  }
  return report;
}

/**
 * **What a region stocks, and what it favors.**
 *
 * Both read off the Zone through the ordinary `lookupField` walk (the
 * `suppressesMagic` / `celestialProfile` precedent), so a parent zone's
 * declaration covers its descendants and a child can narrow it —
 * regional stock inherits exactly like every other zone field.
 *
 * - `stocks` — `{ censusKey: count }`. Overrides the item's baseline.
 * - `favors` — material tags this region prefers, which is what finally
 *   gives `Circulating.materialTags` something to multiply against. A
 *   mine stocks metal; a grove stocks wood.
 *
 * A zone that declares neither leaves every item on its own baseline and
 * a neutral affinity, so distribution works in un-authored regions
 * rather than silently placing nothing.
 */
async function regionStockFor(region: string): Promise<{
  stocks: Record<string, number>;
  affinity: Map<string, number>;
  blessingOdds: BlessingOdds | null;
}> {
  const empty = {
    stocks: {},
    affinity: new Map<string, number>(),
    blessingOdds: null,
  };
  if (!region) return empty;
  try {
    const zone = await ZoneApi.resolveZoneForPath(region);
    if (!zone) return empty;
    const stocks =
      (await zone.lookupField<Record<string, number>>('stocks')) ?? {};
    const favors = (await zone.lookupField<string[]>('favors')) ?? [];
    const affinity = new Map<string, number>();
    const boost = readInt(
      AppSettingKeys.residencySpawnAffinityBoost,
      DEFAULT_SPAWN_AFFINITY_BOOST,
    );
    for (const tag of favors) {
      if (typeof tag === 'string') affinity.set(tag, boost);
    }
    // Zone-wide, and it wins over the item's own baseline: "this PLACE
    // is like that" is the fiction that earns the override, and it
    // inherits down the zone walk like every other zone field.
    const blessingOdds =
      (await zone.lookupField<BlessingOdds>('blessingOdds')) ?? null;
    return { stocks, affinity, blessingOdds };
  } catch {
    return empty;
  }
}

/**
 * **Stamp a freshly-spawned item's BUC band.**
 *
 * Precedence is the `regionTarget` ← `zone.stocks` shape exactly: a
 * Zone's declaration wins over the item's own baseline, and an item with
 * neither is left alone at its authored band (which is `uncursed`
 * unless a template said otherwise — a deliberately cursed exemplar
 * stays cursed rather than being re-rolled to ordinary).
 *
 * Silent no-op for anything not `Blessable`, which is most of the world.
 */
function rollBlessing(
  minted: Stuff | null | undefined,
  regionOdds: BlessingOdds | null,
): void {
  if (!minted || !MixinApi.isBlessable(minted)) return;
  minted.applyMintOdds(regionOdds);
}

/**
 * The templates the spawn table may draw from — every CONCRETE template
 * row whose effective data (its `extends:` chain folded in, as
 * `Template.findWhereDataHas` returns it) carries a `regionTarget` beside
 * its `censusKey`: a row saying *I appear from nothing, this many to a
 * region*. A kind that states both (the wand kind) is reached through its
 * children and never drawn itself. (`censusKey` alone is the good's
 * kind bucket — a consign ask reads it — and spawns nothing.)
 *
 * ⚠ Two sources retired in the scan sweep's review (2026-10-15):
 *  - **a home `container:`** — a producer's goods are its stock's LINES
 *    now (`Stock.reset` makes them up to par), and the good says nothing
 *    about where it is made;
 *  - **every live circulating thing's own template** (the v1 set) — it
 *    made any good it saw respawn from nothing at the default target, a
 *    spawn nobody authored. What becomes of unstaged content generally
 *    (foraging, hunting) is deferred design.
 *
 * ⚠ The sweep places nothing: a mint stays in the null environment.
 */
async function collectSpawnCandidates(): Promise<SpawnCandidate[]> {
  const out: SpawnCandidate[] = [];
  const rows = await Template.findWhereDataHas('censusKey');
  const circulatingClass = new Map<string, boolean>();
  for (const tpl of rows) {
    // A kind is inherited, never cloned (`StuffApi.clone` refuses
    // `abstract-row`): the query returns it beside the children that
    // inherit its `censusKey`, and drawing it would stop the region's loop.
    if (tpl.isAbstract()) continue;
    const data = tpl.data;
    const censusKey = typeof data.censusKey === 'string' ? data.censusKey : '';
    if (censusKey.length === 0 || !tpl.class) continue;
    if (!circulatingClass.has(tpl.class)) {
      circulatingClass.set(tpl.class, await isCirculatingClass(tpl.class));
    }
    if (!circulatingClass.get(tpl.class)) continue;
    if (typeof data.regionTarget !== 'number') continue;
    const materialTags = Array.isArray(data.materialTags)
      ? data.materialTags.filter((t): t is string => typeof t === 'string')
      : [];
    out.push({
      templatePath: tpl.path,
      censusKey,
      effectTags: [],
      materialTags,
      regionTarget: data.regionTarget,
    });
  }
  return out;
}

/** Does `classPath` compose `CirculatingMixin`? (The `MaterialLogic.isMaterialClass` precedent.) */
async function isCirculatingClass(classPath: string): Promise<boolean> {
  try {
    const ctor = await StuffApi.loadClassByPath(classPath);
    return MixinApi.hasMixin(ctor as never, Mixins.Circulating);
  } catch {
    return false;
  }
}

/** The per-region placement cap (`residency.spawn.perRegionCap`, default 64). */
function readPerRegionCap(): number {
  try {
    const raw = AppApi.setting(AppSettingKeys.residencySpawnPerRegionCap);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 64;
  } catch {
    return 64;
  }
}

/** `observe` (default) | `enforce` — the sibling of the two shipped modes. */
function readSpawnMode(): string {
  try {
    const raw = AppApi.setting(AppSettingKeys.residencySpawnMode);
    return raw === 'enforce' ? 'enforce' : 'observe';
  } catch {
    return 'observe';
  }
}

async function runResetSweep(): Promise<void> {
  let presentRooms: Set<string>;
  try {
    presentRooms = presenceWalkImpl();
  } catch (err) {
    console.warn('[residency] presence walk failed; resetting anyway', err);
    presentRooms = new Set();
  }

  const mode = readResetMode();
  let candidates = 0;
  let reset = 0;
  const sample: string[] = [];

  // Deliberately NOT an MQL query (the antipattern-sweep exemption):
  // the sweep works on RAW unwrapped targets so enumeration never
  // counts as a residency touch, which fights MQL's proxy-mediated,
  // recognition-relative candidate emission. Engine self-maintenance
  // over raw proxies stays a hand walk; everything else uses MQL.
  for (const obj of StuffApi.getAllObjects()) {
    const raw = ProxyApi.unwrap(obj);
    if (!MixinApi.isResettable(raw)) continue;
    // Ask/act on the proxy so `this`-relative framework state resolves.
    const r = obj as Stuff & Resettable;
    // Presence skip (respect a watched room) unless the object opts in.
    if (isInPresentRoom(raw, presentRooms) && !r.resetsWhilePresent()) {
      continue;
    }
    candidates++;
    if (mode === 'enforce') {
      try {
        await r.reset();
        reset++;
      } catch (err) {
        console.warn(`[residency] reset failed for ${raw.stuffId}`, err);
      }
    } else if (sample.length < OBSERVE_SAMPLE_CAP) {
      sample.push(raw.getTemplatePath() || raw.stuffId);
    }
  }

  if (mode === 'observe') {
    if (candidates > 0) {
      console.info(
        `[residency] reset observe: ${candidates} resettable candidate(s); ` +
          `sample: ${sample.join(', ')}`,
      );
    }
  } else if (candidates > 0) {
    console.info(
      `[residency] reset enforce: reset ${reset}/${candidates} candidate(s)`,
    );
  }
}

/**
 * What an eviction did. `held` is asked only of a place let go by name: what
 * would not go, and its own reason; `null` when nothing held it.
 */
export interface EvictionReport {
  culled: number;
  held: string | null;
}

/**
 * Cull one consenting object. Persistence spine: a persistable host leaves on
 * its record — rooms/chests have no autosave, so a dropped eviction write is
 * silent data loss. `retire` snapshots and destructs in ONE tick (money-sweep
 * D8), so nothing moves between the record and the cull. A failure readying
 * the capture aborts THIS cull (the host stays resident), and so does a record
 * too large to keep; a write the store refuses is reported where it is
 * written, and the host is gone on its last good record. `canEvict` and
 * `canDestruct` are independent gates: an object that permits eviction may
 * still veto destruct, which is logged. Answers whether it is gone.
 */
async function cull(obj: Stuff): Promise<boolean> {
  const raw = ProxyApi.unwrap(obj);
  try {
    if (MixinApi.isPersistable(raw)) return await PersistableApi.retire(obj);
    StuffApi.destruct(obj);
    return true;
  } catch (err) {
    console.warn(
      raw.isDestroyed()
        ? `[residency] ${raw.stuffId} culled; its record's write was refused`
        : `[residency] destruct refused for ${raw.stuffId}; skipping`,
      err,
    );
    return raw.isDestroyed();
  }
}

/**
 * Let one thing go, as the sweeps that follow one another would: what is in it
 * first, then itself, each asked its own `canEvict`. A kept host goes with its
 * contents on its record, so only its own answer is asked. Stops at the first
 * thing that will not go.
 */
async function letGo(obj: Stuff): Promise<EvictionReport> {
  let culled = 0;
  if (MixinApi.isContainer(obj) && !MixinApi.isPersistable(obj)) {
    for (const item of [...obj.getContents()]) {
      const inner = await letGo(item);
      culled += inner.culled;
      if (inner.held !== null) return { culled, held: inner.held };
    }
  }
  const name = obj.getIdentityPath() ?? obj.stuffId;
  const idleMs = Date.now() - ProxyApi.unwrap(obj).getLastTouched();
  const answer = obj.canEvict({ idleMs, reason: 'idle' });
  if (!answer.ok) return { culled, held: `${name}: ${answer.reason}` };
  if (await cull(obj)) return { culled: culled + 1, held: null };
  return { culled, held: `${name}: it would not be destructed` };
}

/**
 * The eviction sweep — the lazy O(n) cold-tail scan. `getAllObjects()`
 * returns proxies. Recency is read on the **raw** target
 * (`getLastTouched`) so the idle check never counts as a touch — that's
 * what keeps idle detection honest. `canEvict`, by contrast, is asked on
 * the **proxy**, because a veto's self-knowledge may be `this`-relative
 * through the framework (a shadow's host lives in a proxy-keyed WeakMap,
 * so `this.host` only resolves when `this` is the proxy). The touch that
 * proxy-dispatch incurs is harmless here: only cold-tail candidates
 * (already past the idle threshold) are asked, and the ask happens
 * *after* the idle decision — a culled candidate is moot, a vetoing one
 * is merely refreshed (it would veto again anyway). In enforce mode,
 * consenters are culled through `StuffApi.destruct` (the full
 * choreography). Mode is re-read each sweep, so flipping
 * `residency.eviction.mode` needs no restart.
 */
async function runEvictionSweep(): Promise<EvictionReport> {
  // Refresh presence first, so a silently-occupied room and its contents
  // read as warm when the scan below evaluates them. Best-effort: a
  // connection-layer hiccup must never crash the sweep.
  try {
    presenceWalkImpl();
  } catch (err) {
    console.warn('[residency] presence walk failed; scanning anyway', err);
  }

  const mode = readEvictionMode();
  const idleThreshold = readInt(
    AppSettingKeys.residencyEvictionIdleThresholdMs,
    DEFAULT_IDLE_MS,
  );
  const now = Date.now();
  let candidates = 0;
  let culled = 0;
  const sample: string[] = [];

  // Raw hand walk, not MQL — same exemption as the reset sweep above
  // (enumeration over unwrapped targets must never count as a touch).
  for (const obj of StuffApi.getAllObjects()) {
    const raw = ProxyApi.unwrap(obj);
    const idleMs = now - raw.getLastTouched(); // raw: idle check must not touch
    if (idleMs < idleThreshold) continue;
    // Ask on the proxy so `this`-relative vetoes resolve (e.g. a shadow's
    // proxy-keyed host); harmless post-decision touch of a cold candidate.
    if (!obj.canEvict({ idleMs, reason: 'idle' }).ok) continue;
    candidates++;

    if (mode === 'enforce') {
      if (await cull(obj)) culled++;
    } else if (sample.length < OBSERVE_SAMPLE_CAP) {
      sample.push(raw.getTemplatePath() || raw.stuffId);
    }
  }

  if (mode === 'observe') {
    if (candidates > 0) {
      console.info(
        `[residency] eviction observe: ${candidates} cull candidate(s) ` +
          `idle >= ${idleThreshold}ms; sample: ${sample.join(', ')}`,
      );
    }
  } else if (candidates > 0) {
    console.info(
      `[residency] eviction enforce: culled ${culled}/${candidates} candidate(s)`,
    );
  }
  return { culled, held: null };
}

/**
 * @internal — the logic singleton behind `ResidencyApi`. Registers at
 * `/platform/idea/api/residency`; methods admit only the `ResidencyApi` face.
 * Extends `ApiLogic`, so it is itself residency-exempt. Owns one retained
 * handle per scheduled sweep (the eviction sweep today; the reset sweep
 * gets a sibling handle + `installResetSweep()` when built).
 */
export class ResidencyLogic extends ApiLogic {
  /** The recurring eviction-sweep handle — retained so re-install is a no-op. */
  private evictionHandle: ScheduleHandle | null = null;

  /** Install the real-time cold-tail eviction sweep (idempotent). */
  @CallSecurity(ResidencyBootCallers)
  public installEvictionSweep(): void {
    if (this.evictionHandle) return;
    this.evictionHandle = ScheduleApi.recurring(
      readInt(
        AppSettingKeys.residencyEvictionIntervalMs,
        DEFAULT_EVICTION_INTERVAL_MS,
      ),
      // Fire-and-forget the async sweep; a persistable host's capture is
      // awaited INSIDE the sweep before its cull, so durability holds even
      // though the recurring callback doesn't await the sweep itself.
      // Through the Api, as the spawn sweep's firing is: the schedule calls
      // from no logic's frame, and who may ask which places are occupied is
      // this logic alone.
      () => {
        void ResidencyApi.evictNow().catch((err) =>
          console.warn('[residency] eviction sweep failed', err),
        );
      },
      { system: 'residency' },
    );
  }

  /** See {@link ResidencyApi.evictNow}. */
  @CallSecurity(ResidencyApiCallers)
  public async evictNow(path?: string): Promise<EvictionReport> {
    if (path === undefined) return runEvictionSweep();
    const thing = StuffApi.findByIdentityPath<Stuff>(path)[0];
    if (thing === undefined) throw new Error(`residency: nothing stands at '${path}'`);
    if (presenceWalkImpl().has(thing.stuffId)) return { culled: 0, held: `${path}: somebody is in it` };
    return letGo(thing);
  }

  /** The recurring reset-sweep handle (game-time) — retained so re-install no-ops. */
  private resetHandle: ClockHandle | null = null;
  /** A reset sweep is under way. */
  private resetRunning = false;
  /**
   * A firing landed while one ran — run ONE more when it finishes. ⚠ A
   * firing must never be dropped: the running sweep may already have
   * passed the shelf that now needs it (a yard topped up, then bought
   * out, then forty days skipped — bare until the next game hour; found
   * when master's scan sweep retired the spawn path that had hidden it).
   */
  private resetPending = false;

  /** Install the game-time reset (repop) sweep (idempotent). */
  @CallSecurity(ResidencyBootCallers)
  public installResetSweep(): void {
    if (this.resetHandle) return;
    this.resetHandle = WorldClockApi.every(
      Quantity.of(
        readInt(
          AppSettingKeys.residencyResetIntervalS,
          DEFAULT_RESET_INTERVAL_S,
        ),
        's',
      ),
      () => {
        // ⭐ Single-flight. A sweep tops every shelf back to par, so a
        // firing that lands while one is still running adds nothing — and
        // a clock that catches up a backlog fires one per missed period
        // synchronously: a forty-day jump queued ~960 overlapping sweeps
        // and the server answered nothing for minutes (the assembly
        // drive). The backlog collapses to the one already under way.
        this.startResetSweep();
      },
      { coalesce: true, system: 'residency' },
    );
  }

  /**
   * Single-flight with a TRAILING run: a firing during a sweep collapses
   * to one more sweep after it — never several, never none.
   */
  private startResetSweep(): void {
    if (this.resetRunning) {
      this.resetPending = true;
      return;
    }
    this.resetRunning = true;
    this.resetPending = false;
    void runResetSweep()
      .catch((err) => console.warn('[residency] reset sweep failed', err))
      .finally(() => {
        this.resetRunning = false;
        if (this.resetPending) this.startResetSweep();
      });
  }

  /** Run one reset sweep (test / manual seam). */
  @CallSecurity(ResidencyApiCallers)
  public async resetNow(): Promise<void> {
    await runResetSweep();
  }

  /** The recurring spawn-sweep handle (game-time) — retained so re-install no-ops. */
  private spawnHandle: ClockHandle | null = null;
  /** A spawn sweep is under way — a firing meanwhile is a no-op. */
  private spawnRunning = false;
  /** A firing landed while one ran — one more after it (see `resetPending`). */
  private spawnPending = false;

  /**
   * Install the game-time **spawn sweep** (idempotent) — the third
   * member of the self-maintenance family, alongside eviction and
   * reset (magic-items D30/D31).
   *
   * Same shape, same clock, same `observe`/`enforce` discipline, and the
   * same file on purpose: it is the one home already allowlisted for raw
   * enumeration, so if the census ever needs to become sweep-cached the
   * move is local rather than an allowlist edit.
   */
  @CallSecurity(ResidencyBootCallers)
  public installSpawnSweep(): void {
    if (this.spawnHandle) return;
    this.spawnHandle = WorldClockApi.every(
      Quantity.of(
        readInt(
          AppSettingKeys.residencySpawnIntervalS,
          DEFAULT_SPAWN_INTERVAL_S,
        ),
        's',
      ),
      () => {
        // ⚠ Through the FACE, not the free function. The sweep takes a
        // census, and a census reads the whole registry — a read gated on
        // the calling function. A clock callback runs on a synthetic root
        // frame with no method identity, so calling `runSpawnSweep()`
        // directly would be denied and the sweep would stop silently.
        // Single-flight with a trailing run, for the reset sweep's reason.
        this.startSpawnSweep();
      },
      { coalesce: true, system: 'residency' },
    );
  }

  private startSpawnSweep(): void {
    if (this.spawnRunning) {
      this.spawnPending = true;
      return;
    }
    this.spawnRunning = true;
    this.spawnPending = false;
    void ResidencyApi.spawnNow()
      .catch((err) => console.warn('[residency] spawn sweep failed', err))
      .finally(() => {
        this.spawnRunning = false;
        if (this.spawnPending) this.startSpawnSweep();
      });
  }

  /** Run one spawn sweep (test / manual seam). */
  @CallSecurity(ResidencyApiCallers)
  public async spawnNow(): Promise<SpawnSweepReport> {
    return runSpawnSweep();
  }

  /**
   * ⭐⭐ **The pin roll — the load half of residency.**
   *
   * Nearly everything in the game is stood up by somebody asking for it:
   * an avatar when its player logs in, a room when someone walks into it,
   * a shelf when its shop materializes — and everything else reconciles
   * on read, so being unloaded costs nothing but the ability to *emit*.
   * A named animal has nobody to ask and has to emit — wander, come to a
   * door, be fed by a neighbor — so its class **pins** (`pinsResidency`),
   * the pin is stamped on its `chattel` row, and this roll stands every
   * pinned good back up once at boot, wherever it was standing.
   *
   * ⚠ What this is and is not. It is **pinning**: page-in at boot and at
   * login (a process start or a human act), page-out only through the
   * ordinary cold-tail sweep once the pin lapses, and **no fault** — nothing
   * in the game can trigger a load by touching a good, and no room asks
   * for what is recorded as standing in it. The day a fault is wanted,
   * that is a pager, and the room scan wearing another face. See the
   * eager-residency slate for who may honor a pin (the owner's activity
   * tier, the parcel's allowance); the roll admits every pin today.
   *
   * `standUpKeyed` is resolve-or-mint, so the roll is safe to run when
   * some pinned goods are already standing — an owner who logged in
   * before the roll finished does not get a second cat. A pin whose
   * place no longer resolves (a deleted lot) logs and skips: the record
   * survives and the animal reads as *lost*, which is a thing that can
   * happen to an animal, rather than a boot failure.
   */
  @CallSecurity(ResidencyBootCallers)
  public async pinNow(): Promise<PinRollReport> {
    const report: PinRollReport = { pinned: 0, stoodUp: 0, failed: 0 };
    let pins: Array<{ scope: string; key: string }>;
    try {
      // ⭐ The pin rides the record (persistence-model N8).
      pins = await PersistableApi.pinned();
    } catch (err) {
      console.warn('[residency] pin roll could not read the pinned records', err);
      return report;
    }
    report.pinned = pins.length;
    for (const pin of pins) {
      try {
        const live = await PersistableApi.standUpKeyed(pin.scope, pin.key);
        if (live) report.stoodUp += 1;
      } catch (err) {
        report.failed += 1;
        console.warn(
          `[residency] pin '${pin.scope}' keyed '${pin.key}' could not stand up:`,
          err,
        );
      }
    }
    if (report.pinned > 0) {
      console.info(
        `[residency] pin roll: ${report.stoodUp}/${report.pinned} stood up` +
          (report.failed ? `, ${report.failed} failed` : ''),
      );
    }
    return report;
  }

  /** See {@link ResidencyApi.takeCensus}. */
  @CallSecurity(ResidencyApiCallers)
  public takeCensus(): Promise<WorldCensus> {
    return Census.takeCensus();
  }
}
