/**
 * ParcelRecord — one row in the **`parcels` title registry**: an ownable,
 * titled extent over the path-addressed template tree.
 *
 * A *parcel* is the real-property primitive of the property build. It
 * pairs a backing `Zone` (a `FolderZone` for an area, a spatial zone for
 * a grid) with a **title record stored separately from the content it
 * gates** — the governing security invariant. Ownership/access data lives
 * here in the gated `parcels` collection, never on the editable `domain`
 * zone template, so a content edit (or a future untrusted content pack)
 * can never forge a title.
 *
 * Parcels form a **sparse hierarchy** over the zone tree: a zone with no
 * parcel row inherits its governing parcel from the nearest parcel-bearing
 * ancestor (longest-prefix over `extent`, the `AddressRegistry` coverage
 * pattern). `parentParcel` records that edge for O(1) transfer/subdivide
 * bookkeeping (derivable from the coverage trie, but cheap to keep).
 *
 * `owner` is a typed {@link ParcelOwner} principal — a group at a path, a
 * player, an organization or an office — so `AccessApi.can`/`canMutateZone`
 * dispatch on the owner *kind* (group → membership; player → identity
 * match; organization → its staff and head; office → its holder). The
 * `grants[]` and `allowance` fields are **inert 0a seams** (0b lease
 * mechanics + the Phase 1 compute economy); 0a populates/resolves `owner`
 * only.
 *
 * It `extends Document` only for persistence (the `StoredDocument`
 * precedent — a plain path-keyed row, not a Stuff). The append-only
 * chain-of-title trail lives in the sibling {@link ParcelEvent}
 * (`parcel_events`); these `parcels` rows are the rebuildable
 * current-state cache (the `bank_ledger`→`bank_accounts` shape).
 */

import { Document } from "../persistence/Document";
import { Collections } from "../persistence/Collections";
import { PersistApi } from "../../api/persist";
import { LandUses } from "./LandUse";
import type { LandUse } from "./LandUse";
import { POWER_BANDS } from "./PowerBand";
import type { PowerBand } from "./PowerBand";
import { Amenities } from "./Amenity";
import type { AmenityRecord } from "./Amenity";
import type { FieldMeta } from "../mixin";

/**
 * A parcel's title holder — a typed principal, resolved by the access
 * layer on the owner *kind*:
 *
 *   - `group` — the group kept at `path` (paths D5): its members hold the
 *     title; the pen at the GROUP's own path changes who they are.
 *   - `player` — an individual, keyed on the durable `templatePath`
 *     (a self-home owner, or a title transferred to a player).
 *   - `organization` — an `OrganizationMixin` host, keyed on its
 *     `templatePath` (`/compact/executive/organization/prime-minister`, `/corpo/<key>`). Held by
 *     everyone holding a **non-exited position** in the organization AND
 *     by its **appointing authority** (an office, the vacancy rule
 *     included) — the staff plus the head. The organization must be
 *     resident for the title to admit anyone; a non-resident target fails
 *     closed. The wave-3 kind that lets the executive hold the platform.
 *   - `office` — whoever holds the office `office` (paths Q3, S6), the
 *     vacancy rule included — a parcel held by a seat, not by a person, so
 *     handing the seat hands the parcel with nothing rewritten.
 */
export type ParcelOwner =
  | { kind: "group"; path: string }
  | { kind: "player"; templatePath: string }
  | { kind: "organization"; templatePath: string }
  | { kind: "office"; office: string };

/**
 * A declared **title claim** — what a content pack's `requires.title`
 * entry becomes once its holder is resolved (content-packs wave 3). The
 * installer hands it to `ParcelApi.grant`; the registry decides the
 * {@link TitleGrantOutcome}.
 */
export interface TitleClaim {
  extent: string;
  holder: ParcelOwner;
  parentParcel?: string;
  landUse?: LandUse;
  areaM2?: number;
  /** The reach this ground fronts — see {@link ParcelRecord.reach}. */
  reach?: string;
  /** The feeder node that meters this ground — see {@link ParcelRecord.feeder}. */
  feeder?: string;
  /** The electric posture this premises declares — see {@link ParcelRecord.powerBand}. */
  powerBand?: PowerBand;
  /** Where this premises' water comes from — see {@link ParcelRecord.waterSource}. */
  waterSource?: string;
  /** Where this premises' waste goes — see {@link ParcelRecord.wasteSink}. */
  wasteSink?: string;
  /** Where a body's need is met on this premises — see {@link ParcelRecord.amenities}. */
  amenities?: AmenityRecord;
  /** …and at one place of it, by path — see {@link ParcelRecord.amenitiesAt}. */
  amenitiesAt?: Record<string, AmenityRecord>;
  /** This premises' own power source — see {@link ParcelRecord.powerSource}. */
  powerSource?: string;
  /**
   * The order this premises' meter starts with — see
   * {@link ParcelRecord.powerOrder}.
   */
  powerOrder?: string[];
  /** Whether its meter starts enrolled — see {@link ParcelRecord.demandResponse}. */
  demandResponse?: boolean;
  /** Who pays this ground's power bill — see {@link ParcelRecord.powerPayer}. */
  powerPayer?: string;
  /** Whose coffers this ground uses — see {@link ParcelRecord.coffers}. */
  coffers?: string;
  /** …and the extents that may use its own — see {@link ParcelRecord.coffersServe}. */
  coffersServe?: string[];
  /**
   * Is the content on this ground ready to be walked into? Omitted
   * means `true` — see {@link ParcelRecord.published}.
   *
   * ⭐ A claim authored `published: false` is **draft**: content that
   * has never been live, so nobody is inside it by construction and the
   * flag is a wall rather than an eviction.
   */
  published?: boolean;
}

/**
 * What `ParcelApi.grant` did with a claim: `granted` (no row existed —
 * written), `kept` (the row exists with the same holder — untouched),
 * `regranted` (the row is held by a group that only ever had it from a
 * pack — no one bought it — so it moves to the claim's holder),
 * `conflict` (the row exists under anyone else: a sale — untouched,
 * the caller records it).
 */
export type TitleGrantOutcome = "granted" | "kept" | "regranted" | "conflict";

/**
 * A **use-grant** on a parcel — the minimal property-0b lease relationship
 * (a tenant's time-bounded right to occupy + use a unit, distinct from its
 * title). `holder` is the tenant's durable player templatePath; `expiresAt`
 * is epoch-ms or `null` for an indefinite lease. Stored on `grants[]` (the
 * 0a seam, now typed); a grant-event log is a deferred seam.
 */
export interface UseGrant {
  kind: "lease";
  holder: string;
  grantedAt: number;
  expiresAt: number | null;
}

/** The durable slot `(floor, position)` a unit parcel encodes in its extent. */
export interface UnitSlot {
  floor: number;
  pos: number;
}

/**
 * A parcel's **space account** — capacity, what is spoken for, what is
 * left, and the ratio between them. Every field derives on read; none is
 * stored.
 *
 * Reads as **site coverage** on a lot (allocated = its buildings'
 * footprints, unallocated = the yard) and as **efficiency** in a building
 * (allocated = its units' floor area, unallocated = common area — the
 * corridors, cores and stairs you had to build to reach the units).
 */
export interface ParcelSpace {
  /** `area × levels` — the ceiling, and the least interesting number. */
  capacity: number;
  /** Declared by the children: footprints on a lot, floor area in a building. */
  allocated: number;
  /** `capacity − allocated` — the yard, or the common area. */
  unallocated: number;
  /** `allocated ÷ capacity`, 0..1. Coverage on a lot, efficiency in a building. */
  utilization: number;
}

export class ParcelRecord extends Document {
  static collectionName = Collections.Parcels;
  static fieldMeta: FieldMeta = {
    extent: { persistent: true },
    zonePath: { persistent: true },
    area: { persistent: true },
    levels: { persistent: true },
    owner: { persistent: true },
    parentParcel: { persistent: true },
    grants: { persistent: true },
    allowance: { persistent: true },
    keyway: { persistent: true },
    landUse: { persistent: true },
    reach: { persistent: true },
    feeder: { persistent: true },
    powerBand: { persistent: true },
    waterSource: { persistent: true },
    wasteSink: { persistent: true },
    amenities: { persistent: true },
    amenitiesAt: { persistent: true },
    powerSource: { persistent: true },
    powerOrder: { persistent: true },
    demandResponse: { persistent: true },
    powerPayer: { persistent: true },
    coffers: { persistent: true },
    coffersServe: { persistent: true },
    published: { persistent: true },
  };

  /** The path this parcel claims — the coverage-index key (longest-prefix). */
  extent: string = "";

  /**
   * ⭐ Is the content on this ground **ready to be walked into**?
   *
   * One boolean, defaulting to `true`, on the record that already
   * carries title, chain-of-title and the path gate — because readiness
   * is a declaration *about content on ground*, and this is the register
   * of who may declare things about ground. An author holds title to
   * their extent, so they already hold the authority this flag needs; a
   * separate register would mean a second thing to get the permissions
   * of right.
   *
   * ⭐⭐ **One field, two lives.** *Draft* is content that has never been
   * live: nobody is inside it by construction, so the flag is a WALL —
   * every exit into it refuses with a reason. *Offline* is live content
   * being taken down, which is a CAMERA: the people inside are moved
   * out first. Both are `published: false`; what differs is whether
   * anybody was there, and that is a fact rather than a second field.
   *
   * ⚠ Denormalized onto each `PlaceNode` so `Exit.canTraverse` can read
   * it synchronously without resolving a destination (the rule the lock
   * gate already follows). **This record stays the source of truth** and
   * a flip re-projects the extent.
   */
  published: boolean = true;

  /** The backing Zone's templatePath (== `extent` in 0a). */
  zonePath: string = "";

  /** The typed title holder (see {@link ParcelOwner}). */
  owner: ParcelOwner | null = null;

  /**
   * The parcel's **gross ground area**, m². Declared at provision, **never
   * derived** — deriving it from room geometry would make placeholder rooms
   * load-bearing and promote a lighting constant into a land-tenure fact
   * (`getSizeScale()` is `cellSize²` with exactly one consumer, the vision
   * walk dividing flux into lux). 0 means "not declared", which is every
   * parcel that predates this field.
   *
   * ⚠ Build-2 (Hinkley Hills) declares this same field; the declarations
   * are deliberately identical so the merge is trivial.
   */
  area: number = 0;

  /**
   * How many **levels** stand on this parcel. Default 1, which is every
   * ground parcel and is behavior-identical to not having the field.
   *
   * The multi-story correction (D17). Two different quantities get called
   * "area": **ground** area is conserved (children ≤ parent), **floor**
   * area is not — it is multiplied by levels. A 300 m² footprint at four
   * levels offers ~1200 m² of interior to subdivide into units, so a
   * conservation rule written against `area` alone would refuse apartments
   * at `subdivide` on the second floor. The ceiling is `area × levels`.
   *
   * `levels` rather than a `grossFloorArea` field because **the row
   * already encodes floors**: `slotOfExtent` parses a trailing
   * `f<floor>-r<pos>` ("the extent IS the slot"), built for the dorm. The
   * vertical dimension was already in the extent grammar with no area
   * semantics attached; this gives it some. Unequal floor plates are the
   * LOD ladder's problem, not v1's.
   */
  levels: number = 1;

  /** The parent parcel's `extent` (the sparse-hierarchy edge), or null. */
  parentParcel: string | null = null;

  /** Use-grants (leases) on this parcel — the 0b lease relationship. */
  grants: UseGrant[] = [];

  /** INERT 0a seam — the Phase 1 compute-allowance economy. */
  allowance: unknown | null = null;

  /** The lock keyway a door on this parcel is keyed to (the lock's identity;
   *  re-minted each provision so old keys stop matching). Empty = unlocked/none. */
  keyway: string = "";

  /**
   * What may be done on this ground — the capability half of a zoning act.
   * `null` = **inherit** from the covering parcel (`ParcelApi.landUseOf`
   * walks upward); ground nothing claims answers `wild`, which admits
   * nothing. Declared here in the gated `parcels` collection and never on
   * an editable zone template — it gates behavior, so it is access-check
   * data. See `LandUse.ts`.
   */
  landUse: LandUse | null = null;

  /**
   * **The reach this ground fronts** — a citation like
   * `kestrel:confluence`, or `''` for land that is not on the water.
   *
   * ⭐ The parcel's own reach citation is what makes a **riparian**
   * right derivable *with no record at all*: the bank-holders of a
   * reach are the owners of the parcels that cite it, and their share
   * is equal by construction. Prior appropriation records a right
   * explicitly, dated and transferable; riparian does not, and this one
   * field is the whole difference.
   *
   * It lives here rather than being derived from the address tree
   * because the two do **not** correspond: a room's content path and
   * its `_address` are independent by design (the market square sits at
   * `/world/terminus/city/market/square` and is addressed
   * `terminus/city/counting-houses/market-square`). A citation on the
   * land is the only honest link between a title and a river.
   *
   * See [docs/subsystems/watershed.md].
   */
  reach: string = "";

  /**
   * ⭐ **The feeder node that meters this ground** — a citation like
   * `terminus-main:avenue`, or `''` for ground no line reaches.
   *
   * The electric twin of {@link reach}: a citation on the land, the only
   * honest link between a title and the grid. A consuming thing on this parcel
   * (a lamp, later a fridge) asks whether *this node* is energized — it never
   * walks the interior. Interpreting the citation is the energy pack's job
   * (`GridCatalogue`); the kernel just carries the string, so the kernel never
   * imports the pack. `''` inherits the covering parcel's, exactly as `reach`
   * and `landUse` do.
   *
   * See [docs/subsystems/energy.md].
   */
  feeder: string = "";

  /**
   * ⭐ **The electric posture this premises declares** — a {@link PowerBand}
   * (`domestic` / `commercial` / `industrial`), `off-grid` for a declared
   * unconnected place, or `null` to **inherit** the covering parcel's (the
   * `landUse` shape). The kernel says what a premises declares; the energy
   * pack prices each band in watts.
   */
  powerBand: PowerBand | null = null;

  /**
   * ⭐⭐ **Where this premises' water comes from** — the water twin of
   * {@link feeder}: the template path of a thing that answers the kernel
   * `WaterSupply` shape (a main, a tank, a cistern, a well), the literal
   * `none` for a declared dry premises (the `off-grid` analogue), or `''`
   * to **inherit** the covering parcel's.
   *
   * The kernel carries the string and never interprets it beyond that: a
   * tap resolves its premises, asks the registry, and loads the supply on
   * use. A plumber's completed service run writes it at runtime
   * (`ParcelRegistry.citeWaterSource`).
   *
   * See [docs/subsystems/water-supply.md].
   */
  waterSource: string = "";

  /**
   * ⭐⭐ **Where this premises' waste goes** (sanitation D9) — the
   * {@link waterSource} reversed: the template path of a thing that answers
   * the kernel `WasteSink` protocol (a sewer's disposal conduit, a
   * reclaimer, a midden), the literal `none` for a premises declared to
   * drain nowhere, or `''` to **inherit** the covering parcel's. A toilet
   * resolves its premises, asks the registry, and loads the sink on use.
   *
   * See [docs/subsystems/water-supply.md].
   */
  wasteSink: string = "";

  /**
   * ⭐⭐ **Where a body's need is met on this premises** (sanitation D14;
   * review R1d, D148) — `{ restroom: none | { elsewhere, at? } }`, said
   * for every place under the extent that does not say for itself
   * ({@link amenitiesAt}), and named by the `none`s below it as their
   * nearest. `null` walks on to the parent parcel. A premises has no ways,
   * so it names no door.
   *
   * See [docs/subsystems/sanitation.md].
   */
  amenities: AmenityRecord | null = null;

  /**
   * ⭐ **…and at one place of it** — place template path → its own record
   * (a `{ via: <its way's name> }` door, `none`, or an elsewhere), each
   * key {@link extent} or under it. `null` when no place of the premises says.
   */
  amenitiesAt: Record<string, AmenityRecord> | null = null;

  /**
   * ⭐⭐ **This premises' own power source** (power-utility S11) — the
   * `waterSource` twin: the template path of a thing that answers the kernel
   * `PowerSource` protocol (a windmill, a mana converter), or `''` for none.
   * Alone it IS the premises' supply: no feeder, no utility, its own posted
   * order shed first when it runs short. Beside a {@link feeder} it is a
   * **backup**: the feeder carries the premises while its line is live and
   * the utility has not shed it whole, and the source carries it otherwise.
   * The kernel carries the string; the energy pack's grid stands the source
   * up on use. `''` inherits the covering parcel's.
   */
  powerSource: string = "";

  /**
   * ⭐ **Seeds for this premises' power meter** (power-utility S11, D18):
   * the order its holder's posted loads start in — the appliance lines'
   * template paths, first to go first — and whether it starts enrolled in
   * its utility's demand response. Read ONCE, into a new meter; the live
   * order and enrollment are the meter's, and clear when the title changes
   * hands. Empty and `false` unless an author says otherwise — nothing
   * enrolls by default.
   */
  powerOrder: string[] = [];
  demandResponse: boolean = false;

  /**
   * ⭐ **Who pays this ground's power bill** (alpha-places, the owner
   * 2026-12-12: *"treasury pays"*) — the identity path of the account owner
   * the utility bills for a premises on this ground (`/compact/executive/organization/treasury`
   * for the Treasury, a house's path for a house), or `''` to **inherit**
   * the covering parcel's; nothing up the walk means the title holder pays,
   * as before. Declared once on a city's parcel, it covers every premises
   * under it — Saxonberg's is the Treasury's. The kernel carries the
   * string; the energy pack's midnight settle resolves it to an account.
   */
  powerPayer: string = "";

  /**
   * ⭐⭐ **Whose coffers this ground uses** (alpha-money D3) — the one account
   * every house on it is paid into and pays out of. `''` is the ordinary
   * case: ground given to a holder has coffers of its own, and a part of it
   * under the same holder uses those around it. `own` gives a part its own.
   * An extent names **another ground's**, and is honored only while that
   * ground's {@link coffersServe} names this one back: a row can claim
   * anybody's money, and gets none by claiming it.
   *
   * See [docs/subsystems/parcel.md].
   */
  coffers: string = "";

  /** …and the other half: the extents this ground lets use its own coffers. */
  coffersServe: string[] = [];

  getExtent(): string {
    return this.extent;
  }

  /** The reach this ground fronts, or `''`. */
  getReach(): string {
    return this.reach;
  }

  /** Cite a reach for this ground; `''` takes it off the water. */
  setReach(value: string): void {
    this.reach = typeof value === "string" ? value.trim() : "";
  }

  /** This parcel's OWN declared use, or null when it inherits. */
  getLandUse(): LandUse | null {
    return this.landUse;
  }

  /**
   * Declare this parcel's use. Validates against the closed vocabulary —
   * an unknown use throws naming the offending value. `null` restores
   * inheritance.
   */
  setLandUse(use: LandUse | string | null): void {
    this.landUse = use === null ? null : LandUses.parse(use);
  }

  /** The feeder node that meters this ground, or `''`. */
  getFeeder(): string {
    return this.feeder;
  }

  /** Cite a feeder node for this ground; `''` takes it off the grid. */
  setFeeder(value: string): void {
    this.feeder = typeof value === "string" ? value.trim() : "";
  }

  /** This parcel's OWN declared power band, or null when it inherits. */
  getPowerBand(): PowerBand | null {
    return this.powerBand;
  }

  /**
   * Declare this parcel's power band. Validates against the closed vocabulary
   * — an unknown band throws naming the offending value. `null` restores
   * inheritance.
   */
  setPowerBand(band: PowerBand | string | null): void {
    if (band === null) {
      this.powerBand = null;
      return;
    }
    if (!(POWER_BANDS as readonly string[]).includes(band)) {
      throw new RangeError(
        `ParcelRecord.setPowerBand: unknown power band '${band}' ` +
          `(expected one of ${POWER_BANDS.join(", ")})`,
      );
    }
    this.powerBand = band as PowerBand;
  }

  /** Where this premises' water comes from: a supply path, `none`, or `''` (inherit). */
  getWaterSource(): string {
    return this.waterSource;
  }

  /**
   * Cite this premises' water. `none` declares it dry; `''` restores
   * inheritance; anything else must be an absolute template path — a
   * relative or blank-padded citation throws naming the value.
   */
  setWaterSource(value: string): void {
    const v = typeof value === "string" ? value.trim() : "";
    if (v !== "" && v !== "none" && !v.startsWith("/")) {
      throw new RangeError(
        `ParcelRecord.setWaterSource: '${value}' is neither 'none', '' nor an absolute template path`,
      );
    }
    this.waterSource = v;
  }

  /** Where this premises' waste goes: a sink path, `none`, or `''` (inherit). */
  getWasteSink(): string {
    return this.wasteSink;
  }

  /**
   * Cite this premises' drain. `none` declares it drains nowhere; `''`
   * restores inheritance; anything else must be an absolute template path.
   */
  setWasteSink(value: string): void {
    const v = typeof value === "string" ? value.trim() : "";
    if (v !== "" && v !== "none" && !v.startsWith("/")) {
      throw new RangeError(
        `ParcelRecord.setWasteSink: '${value}' is neither 'none', '' nor an absolute template path`,
      );
    }
    this.wasteSink = v;
  }

  /** The premises' own amenity record, or `null` when it says nothing. */
  getAmenities(): Amenities | null {
    return this.amenities === null ? null : new Amenities(this.amenities, "premises");
  }

  /** Throws on an unknown need, a malformed declaration, or a `via:`. */
  setAmenities(value: unknown): void {
    this.amenities =
      value === null || value === undefined ? null : new Amenities(value, "premises").toJSON();
  }

  /** One place's own amenity record, or `null` when its entry says nothing. */
  getAmenitiesAt(place: string): Amenities | null {
    const entry = this.amenitiesAt?.[place];
    return entry === undefined ? null : new Amenities(entry);
  }

  /**
   * Set the places' records — each key this row's extent or a path under
   * it, each value checked as a place's. Throws naming the key.
   */
  setAmenitiesAt(value: unknown): void {
    if (value === null || value === undefined) {
      this.amenitiesAt = null;
      return;
    }
    if (typeof value !== "object" || Array.isArray(value)) {
      throw new TypeError(`ParcelRecord.setAmenitiesAt: expected a record of place paths, got ${JSON.stringify(value)}`);
    }
    const out: Record<string, AmenityRecord> = {};
    for (const [place, raw] of Object.entries(value as Record<string, unknown>)) {
      if (place !== this.extent && !place.startsWith(this.extent + "/")) {
        throw new RangeError(`ParcelRecord.setAmenitiesAt: '${place}' is not a place under '${this.extent}'`);
      }
      out[place] = new Amenities(raw).toJSON();
    }
    this.amenitiesAt = Object.keys(out).length === 0 ? null : out;
  }

  /** This premises' own power source (a template path), or `''`. */
  getPowerSource(): string {
    return this.powerSource;
  }

  /**
   * Cite this premises' own power source: an absolute template path, or
   * `''` for none — anything else throws naming the value.
   */
  setPowerSource(value: string): void {
    const v = typeof value === "string" ? value.trim() : "";
    if (v !== "" && !v.startsWith("/")) {
      throw new RangeError(
        `ParcelRecord.setPowerSource: '${value}' is neither '' nor an absolute template path`,
      );
    }
    this.powerSource = v;
  }

  /** The order this premises' meter starts with (line template paths). */
  getPowerOrder(): readonly string[] {
    return [...this.powerOrder];
  }

  /** Seed the meter's order: absolute template paths, or the call throws naming the value. */
  setPowerOrder(value: readonly string[]): void {
    if (!Array.isArray(value) || value.some((v) => typeof v !== "string" || !v.startsWith("/"))) {
      throw new RangeError(
        `ParcelRecord.setPowerOrder: ${JSON.stringify(value)} is not a list of absolute template paths`,
      );
    }
    this.powerOrder = [...value];
  }

  /** Whether this premises' meter starts enrolled. */
  getDemandResponse(): boolean {
    return this.demandResponse;
  }

  setDemandResponse(value: boolean): void {
    this.demandResponse = value === true;
  }

  /** Who pays this ground's power bill — an identity path, or `''` to inherit. */
  getPowerPayer(): string {
    return this.powerPayer;
  }

  /**
   * Name who pays this ground's power bill: an absolute identity path, or
   * `''` to inherit — anything else throws naming the value.
   */
  setPowerPayer(value: string): void {
    const v = typeof value === "string" ? value.trim() : "";
    if (v !== "" && !v.startsWith("/")) {
      throw new RangeError(
        `ParcelRecord.setPowerPayer: '${value}' is neither '' nor an absolute identity path`,
      );
    }
    this.powerPayer = v;
  }

  /** Whose coffers this ground states it uses: an extent, `own`, or `''` (the default). */
  getCoffers(): string {
    return this.coffers;
  }

  /**
   * State whose coffers this ground uses. `own` and `''` stand alone;
   * anything else must be another ground's absolute extent, or the call
   * throws naming the value.
   */
  setCoffers(value: string): void {
    const v = typeof value === "string" ? value.trim() : "";
    if (v !== "" && v !== "own" && (!v.startsWith("/") || v === this.extent)) {
      throw new RangeError(
        `ParcelRecord.setCoffers: '${value}' is neither 'own', '' nor another ground's absolute extent`,
      );
    }
    this.coffers = v;
  }

  /** The extents that may use this ground's coffers. */
  getCoffersServe(): readonly string[] {
    return [...this.coffersServe];
  }

  /** Say which extents may use this ground's coffers: absolute extents, or the call throws. */
  setCoffersServe(value: readonly string[]): void {
    if (!Array.isArray(value) || value.some((v) => typeof v !== "string" || !v.startsWith("/"))) {
      throw new RangeError(
        `ParcelRecord.setCoffersServe: ${JSON.stringify(value)} is not a list of absolute extents`,
      );
    }
    this.coffersServe = [...new Set(value)];
  }

  getKeyway(): string {
    return this.keyway;
  }

  getZonePath(): string {
    return this.zonePath;
  }

  getOwner(): ParcelOwner | null {
    return this.owner;
  }

  getParentParcel(): string | null {
    return this.parentParcel;
  }

  getGrants(): UseGrant[] {
    return this.grants;
  }

  /**
   * The active lease held by `holder` at `now` (epoch-ms), or null. A grant
   * is active when its `holder` matches and it has not expired
   * (`expiresAt === null` = indefinite). Pure — no I/O.
   */
  private static activeGrantFor(
    record: ParcelRecord,
    holder: string,
    now: number,
  ): UseGrant | null {
    for (const grant of record.grants) {
      if (grant.holder !== holder) continue;
      if (grant.expiresAt !== null && grant.expiresAt <= now) continue;
      return grant;
    }
    return null;
  }

  /** Whether `holder` holds an active lease on `record` at `now`. */
  static hasActiveGrant(
    record: ParcelRecord,
    holder: string,
    now: number,
  ): boolean {
    return ParcelRecord.activeGrantFor(record, holder, now) !== null;
  }

  /**
   * The holder of the first active (unexpired) lease on `record` at `now`, or
   * null — the "who leases this unit" reverse of `activeGrantFor` (v1: one
   * holder per unit). Pure. Lets a door know its tenant synchronously.
   */
  private static activeHolderOf(record: ParcelRecord, now: number): string | null {
    for (const grant of record.grants) {
      if (grant.expiresAt === null || grant.expiresAt > now) return grant.holder;
    }
    return null;
  }

  /**
   * Parse a unit extent's encoded slot — the trailing `…/f<floor>-r<pos>`
   * segment (DECISION J: the extent *is* the slot). Returns null when the
   * extent's last segment isn't a slot token. Pure.
   */
  static slotOfExtent(extent: string): UnitSlot | null {
    const leaf = extent.slice(extent.lastIndexOf("/") + 1);
    const match = /^f(\d+)-r(\d+)$/.exec(leaf);
    if (!match) return null;
    return { floor: Number(match[1]), pos: Number(match[2]) };
  }

  /** Format a unit extent from its parent (dorms) extent + a `(floor, pos)`. */
  static extentForSlot(
    parentExtent: string,
    floor: number,
    pos: number,
  ): string {
    return `${parentExtent}/f${floor}-r${pos}`;
  }

  /**
   * The pure self-home ownership rule (rung 2 of the resolution chain):
   * a path strictly under `/home/<key>/` is owned by that player, keyed on
   * the durable `/home/<key>` branch — **no `parcels` row**. Returns null
   * for any other path. This is the single canonical implementation the
   * `ownerOf` chain and `DocumentLogic.isOwnHomePath` both consume
   * (generalize-not-fork the shipped self-home base case). Lives here (not
   * on the Api) so `ParcelRegistry` can call it without a value-level
   * import cycle through `ParcelApi`.
   */
  static selfHomeOwnerOf(path: string): ParcelOwner | null {
    const match = /^\/home\/([^/]+)\//.exec(path);
    if (!match) return null;
    return { kind: "player", templatePath: `/home/${match[1]}` };
  }

  getArea(): number {
    return this.area;
  }

  getLevels(): number {
    return this.levels > 0 ? this.levels : 1;
  }

  /**
   * The **floor** area available to subdivide out of this parcel:
   * `area × levels`. For every ground parcel (`levels: 1`) this is just
   * its area, so nothing changes; for a building it is what lets four
   * levels let four times the footprint.
   */
  getGrossFloorArea(): number {
    return this.getArea() * this.getLevels();
  }

  /** Is the content on this ground ready to be walked into? */
  isPublished(): boolean {
    return this.published;
  }

  /** Declare this ground's content live, or take it down. */
  setPublished(value: boolean): void {
    this.published = value;
  }

  /**
   * The title passes to `owner`, and what the last holder said about coffers
   * goes with them ({@link passTo}): write those fields — the row found by its
   * extent, never inserted, nothing else on it touched. (A whole-record save
   * would put back whatever else this copy holds.)
   */
  async writeOwner(owner: ParcelOwner): Promise<void> {
    this.passTo(owner);
    const write = await this.toBatchWrite({ key: ["extent"], fields: ["owner", "coffers", "coffersServe"], insert: false });
    await PersistApi.saveMany(Collections.Parcels, [write]);
  }

  /**
   * Set the holder. Sharing coffers is the HOLDER's word, so neither a
   * citation of another ground's nor the list of who may use these outlives
   * them; `own` is the ground's and stays.
   */
  passTo(owner: ParcelOwner): void {
    this.owner = owner;
    if (this.coffers !== "own") this.coffers = "";
    this.coffersServe = [];
  }

  /** The one parcel claiming exactly `extent`, or null. */
  static async findByExtent(extent: string): Promise<ParcelRecord | null> {
    const rows = await ParcelRecord.find<ParcelRecord>({ extent });
    return rows[0] ?? null;
  }

  /** Every parcel row (the coverage-index rebuild input). */
  static async findAll(): Promise<ParcelRecord[]> {
    return ParcelRecord.find<ParcelRecord>({});
  }

  /** Every parcel whose `parentParcel` is `parentExtent` (child units). */
  static async findChildren(parentExtent: string): Promise<ParcelRecord[]> {
    return ParcelRecord.find<ParcelRecord>({ parentParcel: parentExtent });
  }

  /** Delete the row claiming exactly `extent` (frees its slot). */
  static async deleteByExtent(extent: string): Promise<void> {
    const row = await ParcelRecord.findByExtent(extent);
    if (row) await row.delete();
  }
}
