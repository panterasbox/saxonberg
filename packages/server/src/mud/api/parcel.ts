/**
 * ParcelApi — thin facade over the `ParcelRegistry` singleton, the
 * caller-facing surface for the **real-property title** substrate.
 *
 * Every method delegates through the hot-reloadable {@link ParcelLogic}
 * singleton at `/platform/idea/api/parcel` to the Registry; the Registry's methods
 * carry `@CallSecurity(AnyOf(FromModule('/api/parcel#ParcelApi'),
 * FromTemplate('/platform/idea/api/parcel')))` so the gate denies any caller outside
 * the parcel subsystem. This Api is the only legitimate path — the
 * narrow-entry pattern (one state home, one calling surface).
 *
 * `AccessApi` consults `ownerOf`/`extentsOwnedBy` for
 * ownership resolution (access-*decision* logic stays in the access
 * layer); the `subdivide`/`transfer` verbs mint titles; `DocumentLogic`
 * consumes the pure {@link ParcelApi.selfHomeOwnerOf} (the shared
 * self-home rule).
 */

import { StuffApi } from "./stuff";
import { HotReloadApi } from "./hot-reload";
import { ParcelLogic } from "../platform/idea/api/ParcelLogic";
import {
  ParcelRecord,
  type ParcelOwner,
} from "../lib/parcel/ParcelRecord";
import { LandUses } from "../lib/parcel/LandUse";
import type { LandUse, CultivationScale } from "../lib/parcel/LandUse";
import type { PowerBand } from "../lib/parcel/PowerBand";
import type { Amenity, AmenityCitation } from "../lib/parcel/Amenity";
import { fileURLToPath } from "url";
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';

const LOGIC_PATH = "/platform/idea/api/parcel";
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL("../platform/idea/api/ParcelLogic", import.meta.url),
);

/** Resolve the HMR-able ParcelLogic singleton (sync). */
function logic(): ParcelLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        "ParcelLogic",
      ) as typeof ParcelLogic | null) ?? ParcelLogic)(),
  );
}

export type {
  ParcelOwner,
  ParcelSpace,
  TitleClaim,
  TitleGrantOutcome,
} from "../lib/parcel/ParcelRecord";
import type {
  ParcelSpace,
  TitleClaim,
  TitleGrantOutcome,
} from "../lib/parcel/ParcelRecord";
export {
  LandUses,
  LAND_USES,
  CULTIVATION_SCALES,
} from "../lib/parcel/LandUse";
export type { LandUse, CultivationScale } from "../lib/parcel/LandUse";

/** What declaring an extent published or dark answers (`ParcelApi.setPublished`). */
export type PublishAnswer =
  | { ok: true; record: ParcelRecord }
  | { ok: false; reason: "untitled" | "not-yours" | "no-change" };

/**
 * Why `subdivide` would refuse a lot (`ParcelApi.subdivisionRefusal`):
 * `over-area` — the parent's floor area is already taken; `zoning` — the
 * area is outside the land use's band. `detail` names the numbers.
 */
export type SubdivisionRefusal = {
  reason: "over-area" | "zoning";
  detail: string;
};

/**
 * ⭐ What metering the ground at a path cites (`ParcelApi.powerOf`): the
 * power band and feeder node — each the first declared up the walk — the
 * premises' own power source (a template path; alone its whole supply,
 * beside a feeder its backup — `null` for none), the covering parcel, and
 * the **premises**: the extent of the first row on the walk that
 * declares a band, a feeder or a source, which is the meter's own extent
 * (`null` where nothing declares).
 */
export interface PowerCitation {
  band: PowerBand;
  feeder: string;
  source: string | null;
  parcel: ParcelRecord | null;
  premises: string | null;
  /**
   * ⭐ Who pays the premises' power bill (alpha-places) — the identity path
   * the first row up the walk names (`powerPayer`), or `null`/absent: its
   * title holder pays.
   */
  payer?: string | null;
}

/**
 * ⭐ Whose coffers the ground at a path uses (`ParcelApi.coffersOf`): the
 * extent whose account it is, or `null` for ground with none, and the
 * covering parcel.
 */
export interface CoffersCitation {
  extent: string | null;
  parcel: ParcelRecord | null;
}

export class ParcelApi {
  /**
   * The total three-rung title chain — explicit parcel title → self-home
   * identity → `null` (untitled: every `can` there fails closed — content-packs wave 3).
   * Total (resolves for any path). Byte-identical to today's core walk for
   * untitled content (no author rung — authoring confers credit, not
   * title).
   */
  public static async ownerOf(path: string): Promise<ParcelOwner | null> {
    return logic().ownerOf(path);
  }

  /**
   * The most-specific parcel whose `extent` covers `path` (nearest
   * parcel-bearing ancestor, longest-prefix), or null when none covers.
   */
  public static async coveringParcelOf(
    path: string,
  ): Promise<ParcelRecord | null> {
    return logic().coveringParcelOf(path);
  }

  /**
   * {@link ParcelApi.coveringParcelOf}, synchronously. The registry is an
   * in-memory longest-prefix index warmed at boot, so the lookup never
   * needed to await anything; the `async` twin above predates any sync
   * caller and keeps its signature because all of its callers await it.
   *
   * ⭐ Exists for the MQL `:mine` predicate, which runs inside a filter
   * and therefore cannot await. ⚠ Returns `null` before the registry
   * warms, exactly as `landUseOf` does.
   */
  public static coveringParcelOfSync(path: string): ParcelRecord | null {
    return logic().coveringParcelOf(path);
  }

  /**
   * ⭐ Every extent `owner` holds title to — one tracked bucket, whatever
   * else exists (sweep-2 K14). A person's titles: `{ kind: 'player',
   * templatePath: <identity path> }`. The title register is public record.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static async extentsOwnedBy(owner: ParcelOwner): Promise<string[]> {
    return logic().extentsOwnedBy(owner);
  }

  /**
   * Every extent an INSTITUTION holds — a group, an office or an
   * organization — whose holder passes the caller's `admits` test (the
   * holder dispatch `can` uses). Each institution is asked once and its
   * extents unioned. A person's own titles are not here: ask
   * {@link extentsOwnedBy}. The access layer's question
   * (`AccessApi.heldExtents`), and only its.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/registry/AccessRegistry'))
  public static async institutionExtentsHeldBy(
    admits: (owner: ParcelOwner) => Promise<boolean>,
  ): Promise<string[]> {
    return logic().institutionExtentsHeldBy(admits);
  }

  /**
   * Every parcel row citing `reachRef` — the bank-holders of a reach.
   * There is no riparian record; the right is derived from who owns the
   * ground fronting the water.
   */
  public static async parcelsOnReach(reachRef: string): Promise<ParcelRecord[]> {
    return logic().parcelsOnReach(reachRef);
  }

  /**
   * ⭐ **The meter read**: the power band and feeder node metering the ground
   * at `path` (longest-prefix, then the inherit walk). `off-grid` / `''` when
   * nothing reaches or declares. A consuming thing resolves this once and asks
   * the energy pack whether the feeder is live. See {@link ParcelApi.landUseOf}.
   * `premises` is the extent of the first row on the walk that declares a
   * band, a feeder or a source — the meter's own extent (power-utility).
   */
  public static powerOf(path: string): PowerCitation {
    return logic().powerOf(path);
  }

  /**
   * ⭐⭐ **The water read**: where the premises at `path` takes its water —
   * a supply's template path, `'none'` (declared dry), or `''` (nothing up
   * the chain says). The twin of {@link powerOf}; a tap resolves it lazily
   * and loads the supply on use.
   */
  public static waterOf(path: string): { source: string; parcel: ParcelRecord | null } {
    return logic().waterOf(path);
  }

  /**
   * ⭐⭐ **The drain read** (sanitation D9): where the premises at `path`
   * sends its waste — a sink's template path (a sewer, a reclaimer, a
   * midden), `'none'` (declared to drain nowhere), or `''` (nothing up the
   * chain says). {@link waterOf} reversed; a toilet resolves it at the flush
   * and loads the sink on use.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static wasteOf(path: string): { sink: string; parcel: ParcelRecord | null } {
    return logic().wasteOf(path);
  }

  /**
   * ⭐⭐ **The coffers read** (alpha-money): whose coffers the ground at
   * `path` uses — the extent that has them. Ground given to a holder has its
   * own; a part of it under the same holder uses those around it unless it
   * says `own`; ground may use another's only while that ground says so back.
   * `null` where nobody holds title. {@link wasteOf}'s twin: it says whose,
   * never how much.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static coffersOf(path: string): CoffersCitation {
    return logic().coffersOf(path);
  }

  /**
   * ⭐⭐ **The amenity read** (sanitation D14; review R1d): where a body's
   * `need` is met at `place` on the premises at `premises` — the way's name
   * the place's entry gives (`via`, or `null`), and what stands without it:
   * the place's own `none` or elsewhere, else the premises', else each
   * parent parcel's above; a `none` names the first elsewhere above it as
   * its nearest; nothing anywhere is `unanswered`. {@link wasteOf}'s twin:
   * paths in, never a world object — the reader that holds the place
   * resolves the way.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static amenityOf(premises: string, need: Amenity, place?: string): AmenityCitation {
    return logic().amenityOf(premises, need, place);
  }

  /** Every parcel row citing water source `sourcePath` — the twin of {@link parcelsOnFeeder}. */
  public static async parcelsOnWaterSource(sourcePath: string): Promise<ParcelRecord[]> {
    return logic().parcelsOnWaterSource(sourcePath);
  }

  /**
   * ⭐ Would {@link ParcelApi.subdivide} refuse this lot? Its two checks —
   * the parent's floor-area ledger and the zoning band — asked without
   * writing, so an act with a money leg refuses before it takes the money.
   * Null = it would be accepted.
   */
  public static async subdivisionRefusal(
    childPath: string,
    parentExtent: string,
    area = 0,
    landUse: LandUse | null = null,
  ): Promise<SubdivisionRefusal | null> {
    return logic().subdivisionRefusal(childPath, parentExtent, area, landUse);
  }

  /** Every parcel row citing feeder node `feederRef` — the meter's twin of {@link parcelsOnReach}. */
  public static async parcelsOnFeeder(feederRef: string): Promise<ParcelRecord[]> {
    return logic().parcelsOnFeeder(feederRef);
  }


  /**
   * Write a genesis child-parcel row (owner inherited, `parentParcel` set)
   * + a `subdivide` chain-of-title event; warm the trie. The child zone is
   * minted by the caller first. Actor for the event is derived from
   * execution context, never a parameter.
   */
  public static async subdivide(
    childPath: string,
    parentExtent: string,
    owner: ParcelOwner,
    area = 0,
    levels = 1,
    landUse: LandUse | null = null,
  ): Promise<ParcelRecord | null> {
    return logic().subdivide(
      childPath,
      parentExtent,
      owner,
      area,
      levels,
      landUse,
    );
  }

  /**
   * What may be done on the ground at `path` — the longest-prefix land-use
   * read (explicit row → its `parentParcel` chain → `wild`). Total: every
   * path answers.
   *
   * `wild` admits **nothing**, so the default is fail-closed. Most parcel
   * rows are path-branch titles over the template tree (`/studio`,
   * `/stuff/idea/lounge`) rather than ground, and none of them should read as
   * cultivable merely because nobody zoned them.
   */
  public static landUseOf(path: string): LandUse {
    return logic().landUseOf(path);
  }

  /**
   * How much cultivation the ground at `path` admits — `none` · `bed` ·
   * `field`. The one question farming asks of zoning; sugar over
   * {@link ParcelApi.landUseOf} so a caller need not import the vocabulary
   * to ask it.
   */
  public static cultivationScaleAt(path: string): CultivationScale {
    return LandUses.admitsCultivation(logic().landUseOf(path));
  }

  /**
   * A parcel's **space account** — capacity, what is spoken for, what is
   * left, and the ratio. All derived on read; nothing stored.
   *
   * A ceiling on its own is useless — nobody plans against a maximum. These
   * are the numbers that answer real questions, and they read differently
   * by tier because `area` means ground for a child of a lot and floor for
   * a child of a building:
   *
   * - on a **lot** — `allocated` is its buildings' footprints,
   *   `unallocated` is the **yard**, `utilization` is **site coverage**;
   * - in a **building** — `allocated` is its units' floor area,
   *   `unallocated` is the **common area** (corridors, cores, stairs),
   *   `utilization` is **efficiency**.
   *
   * A building that has let 100% of its gross floor reports zero common
   * area, which is visibly absurd — this does not forbid it, it shows it.
   */
  public static async spaceOf(extent: string): Promise<ParcelSpace> {
    return logic().spaceOf(extent);
  }

  /**
   * The unallocated half of {@link ParcelApi.spaceOf} on its own — the
   * yard on a lot, the common area in a building.
   */
  public static async workableAreaOf(extent: string): Promise<number> {
    return (await logic().spaceOf(extent)).unallocated;
  }



  /**
   * Cite the reach this ground fronts (or `''` to take it off the
   * water). Returns the updated row, or `null` when no parcel claims
   * `extent`.
   *
   * ⭐ The citation is what makes a **riparian** right derivable with no
   * record at all: the bank-holders of a reach are the owners of the
   * parcels that cite it. It lives on the parcel rather than being
   * derived from the address tree because the two do not correspond —
   * a room's content path and its `_address` are independent by design.
   */
  public static async citeReach(
    extent: string,
    reach: string,
  ): Promise<ParcelRecord | null> {
    return logic().citeReach(extent, reach);
  }

  /**
   * ⭐ Is the content at `path` **published** — ready to be walked into?
   *
   * Reads the covering parcel's flag by longest prefix, **synchronously
   * and without resolving anything at `path`**. That is the whole
   * requirement: `Exit.canTraverse` is sync and must be able to refuse a
   * far side it has not loaded, which is the rule the lock gate already
   * follows.
   *
   * ⚠ An **untitled** path reads as published, deliberately. There is no
   * parcel there to be a wall, and `lint:untitled` already forbids
   * shipping an untitled path — so the honest default for *nobody has
   * said* is *not a wall*, rather than silently sealing ground whose
   * title somebody forgot to declare.
   */
  public static isPathPublished(path: string): boolean {
    return logic().isPathPublished(path);
  }

  /**
   * ⭐⭐ Declare the content on `extent` live, or take it down.
   *
   * Writes the flag AND appends a `publish` / `offline` title event, so
   * the chain of title carries it. When live content goes dark the
   * people inside are moved out first — *draft is a wall, offline is a
   * camera*, and which one this is is a fact about whether anybody was
   * there rather than a second field.
   *
   * ⭐ Asked AS the acting principal (controller-liquidity W8 — the gate
   * moved off `title publish`/`title offline` onto the write it protects):
   * every refusal is a reason, before any write — `untitled` (no parcel
   * claims exactly `extent`), `not-yours` (the actor holds no title there;
   * an unattributable chain is nobody's), `no-change` (already so).
   */
  public static async setPublished(
    extent: string,
    value: boolean,
  ): Promise<PublishAnswer> {
    return logic().setPublished(extent, value);
  }

  /** Cite a feeder node for `extent` (the meter). The twin of {@link citeReach}. */
  public static async citeFeeder(
    extent: string,
    feeder: string,
  ): Promise<ParcelRecord | null> {
    return logic().citeFeeder(extent, feeder);
  }

  /**
   * Cite where `extent` takes its water — a supply path, `'none'`, or `''`
   * (inherit). The twin of {@link citeFeeder}; a plumber's completed service
   * run is the act that writes it.
   */
  public static async citeWaterSource(
    extent: string,
    source: string,
  ): Promise<ParcelRecord | null> {
    return logic().citeWaterSource(extent, source);
  }

  /**
   * State whose coffers `extent` uses — another ground's extent, `own`, or
   * `''` (the default) — and, with `serve`, replace the list of extents that
   * may use its own. Each end is its own holder's to say, so the acting
   * principal must hold `extent`; anybody else is a `SecurityError`. Null
   * when no parcel claims it. Both halves are cleared when the title changes
   * hands.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static async citeCoffers(
    extent: string,
    value: string,
    serve?: readonly string[],
  ): Promise<ParcelRecord | null> {
    return logic().citeCoffers(extent, value, serve);
  }

  /**
   * ⭐ Apply a declared title claim — the content installer's seam
   * (content-packs wave 3; `PackLogic.applyRequires` is the one caller).
   * Absent → `granted` (row + `grant` event); same holder → `kept`;
   * different holder → `conflict` (untouched — the caller records it).
   * As exposed as `transfer`: authority is the caller's business.
   */
  public static async grant(
    claim: TitleClaim,
  ): Promise<{ outcome: TitleGrantOutcome; holder: ParcelOwner }> {
    return logic().grant(claim);
  }

  /**
   * Move a parcel title — append a `transfer` event (never a destructive
   * overwrite; the prior owner stays recoverable from the log), then
   * update the current-state row. Null when no parcel claims `extent`.
   */
  public static async transfer(
    extent: string,
    newOwner: ParcelOwner,
  ): Promise<ParcelRecord | null> {
    return logic().transfer(extent, newOwner);
  }

  /**
   * Grant a lease (use-grant) on `extent` to `holder` (a durable player
   * path), replacing any prior grant for that holder; `expiresAt` is
   * epoch-ms or null (indefinite). False when no parcel claims `extent`.
   */
  public static async grantUse(
    extent: string,
    holder: string,
    expiresAt: number | null,
  ): Promise<boolean> {
    return logic().grantUse(extent, holder, expiresAt);
  }

  /** Revoke `holder`'s lease on `extent`; true when a grant was removed. */
  public static async revokeUse(
    extent: string,
    holder: string,
  ): Promise<boolean> {
    return logic().revokeUse(extent, holder);
  }

  /** Whether `holder` holds an active (unexpired) lease on `extent`. */
  public static async hasUseGrant(
    extent: string,
    holder: string,
  ): Promise<boolean> {
    return logic().hasUseGrant(extent, holder);
  }

  /** Set (re-key) the lock keyway on `extent`; false when no parcel claims it. */
  public static async setKeyway(
    extent: string,
    keyway: string,
  ): Promise<boolean> {
    return logic().setKeyway(extent, keyway);
  }

  /** The unit parcel `holder` currently leases, or null (a linear
   *  scan). `underExtent` scopes to one institution's wing. */
  public static async heldUnitOf(
    holder: string,
    underExtent?: string,
  ): Promise<ParcelRecord | null> {
    return logic().heldUnitOf(holder, underExtent);
  }

  /** Every unit parcel `holder` holds an active use-grant on — the
   *  residence ladder's plural (the ascent gate's read). */
  public static async heldUnitsOf(holder: string): Promise<ParcelRecord[]> {
    return logic().heldUnitsOf(holder);
  }

  /** Every child parcel of `parentExtent` (the provisioned units). */
  public static async childParcelsOf(
    parentExtent: string,
  ): Promise<ParcelRecord[]> {
    return logic().childParcelsOf(parentExtent);
  }

  /** Retire (delete) the unit row claiming `extent`; frees its slot. */
  public static async retire(extent: string): Promise<void> {
    return logic().retire(extent);
  }

  /** Drop + rebuild the coverage index from the `parcels` collection. */
  public static async rebuildCoverageIndex(): Promise<void> {
    return logic().rebuildCoverageIndex();
  }

  /**
   * The pure self-home ownership rule (resolution rung 2): a path strictly
   * under `/home/<key>/` → that player, keyed on the durable `/home/<key>`
   * branch (no `parcels` row), else null. The single shared implementation
   * `DocumentLogic.isOwnHomePath` and `ownerOf` both consume. Pure — no
   * registry, directly callable.
   */
  public static selfHomeOwnerOf(path: string): ParcelOwner | null {
    return ParcelRecord.selfHomeOwnerOf(path);
  }

  /**
   * ⭐ The home a person's identity owns — the inverse of
   * {@link ParcelApi.selfHomeOwnerOf}, and the ONE place a home path is
   * built: `/home/<leaf>` for an identity under the player family's
   * namespace (`/platform/agent/Avatar/<playerId>`), else null. Homes are
   * players' only, so an NPC, a guest (a `guest-` key,
   * `TemplatePathPrefixes.guestAvatar` — owner, paths review: no pen under
   * `/home/guest-*`) or a thing has none. A body reads its
   * own through `WorkspaceMixin.getHomePath()`.
   */
  public static homePathFor(identityPath: string | null | undefined): string | null {
    return logic().homePathFor(identityPath);
  }

  /**
   * HMR seam: drop the cached Registry pointer so the next call
   * re-resolves. Registry state itself is unaffected.
   * @internal
   */
  public static _resetRegistryRefForReload(): void {
    logic()._resetRegistryRefForReload();
  }
}

SecurityApi.decorateApiClass(ParcelApi);
