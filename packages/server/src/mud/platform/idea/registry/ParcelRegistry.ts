/**
 * ParcelRegistry — singleton Idea holding the **real-property title**
 * substrate: the `PathTrie<ParcelRecord>` coverage index over parcel
 * `extents`, and the title
 * mutations (subdivide / transfer). Lives at `/platform/idea/registry/ParcelRegistry`,
 * sibling to `AccessRegistry` / `AddressRegistry` / `OfficeRegistry`.
 *
 * The thin `ParcelApi` facade (and its `ParcelLogic` singleton at
 * `/platform/idea/api/parcel`) are the only legitimate callers — every public
 * method carries `@CallSecurity(ParcelApiCallers)` so the gate denies any
 * other module. External code that grabs the Registry via
 * `StuffApi.findByTemplatePath` gets a reference but `SecurityError` on
 * any method call. The narrow-entry pattern: one state home (this Stuff),
 * one calling surface (`ParcelApi`), one structurally-enforced path.
 *
 * **The governing security invariant.** Ownership data lives only in the
 * gated `parcels` collection (and its `parcel_events` chain-of-title
 * log), never on the editable `domain` zone template — so a content edit
 * (or a future untrusted content pack) can never forge a title. The
 * `AccessRegistry` consults this registry (via `ParcelApi`) for ownership
 * resolution; access-*decision* logic stays in the access layer.
 *
 * Modeled on `AddressRegistry`'s coverage index: the trie lives on this
 * registry Stuff (not the stateless logic singleton) so it
 * survives a reload of `api/parcel.ts`; `onCreate` rebuilds it
 * idempotently from the `parcels` collection.
 */

import { Idea } from "../../../lib/stuff/Idea";
import type { ParcelSpace } from "../../../lib/parcel/ParcelRecord";
import { SecurityApi } from '../../../api/security';
import { CallSecurity } from "../../../lib/security/decorators";
import { SecurityPolicies } from "../../../lib/security/SecurityPolicies";
import { PathTrie } from "../../../lib/collections/PathTrie";
import { TrackedApi, type TrackedDeclaration } from "../../../api/tracked";
import { ExecutionContextApi } from "../../../api/execution-context";
import {
  ParcelRecord,
  type ParcelOwner,
  type TitleClaim,
  type TitleGrantOutcome,
} from "../../../lib/parcel/ParcelRecord";
import { ParcelEvent } from "../../../lib/parcel/ParcelEvent";
import type { ParcelEventKind } from "../../../lib/parcel/ParcelEvent";
import { LandUses, type LandUse } from "../../../lib/parcel/LandUse";
import type { PowerBand } from "../../../lib/parcel/PowerBand";
import type { Amenity, AmenityCitation, AmenityDeclaration } from "../../../lib/parcel/Amenity";
import type { Quantity } from "../../../lib/quantity";
import type { VetoResult } from "../../../lib/errors";
import type { Stuff } from "../../../lib/stuff/Stuff";

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import type { CoffersCitation, PowerCitation, SubdivisionRefusal } from "../../../api/parcel";
import { DiagnosticApi } from "../../../api/diagnostics";
const ParcelRegistryBase = Idea;

// Admit both the Api face module and the logic singleton's template path,
// mirroring `AccessRegistry`'s two-caller policy.
const ParcelApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule("/api/parcel#ParcelApi"),
  SecurityPolicies.FromTemplate("/platform/idea/api/parcel"),
);

/** The registry alone reads and writes its trackers (sweep-2 K14). */
const RegistryOnly = SecurityPolicies.FromModule("/platform/idea/registry/ParcelRegistry");

/**
 * The owner index's key — a STRING, because a `ParcelOwner` is a value,
 * not an identity: two rows held by one group are two objects naming one
 * holder.
 */
function ownerKeyOf(owner: ParcelOwner): string {
  switch (owner.kind) {
    case "player":
    case "organization":
      return `${owner.kind}:${owner.templatePath}`;
    case "group":
      return `group:${owner.path}`;
    case "office":
      return `office:${owner.office}`;
  }
}

/** The owner an {@link ownerKeyOf} key names. */
function ownerOfKey(key: string): ParcelOwner | null {
  const at = key.indexOf(":");
  const kind = key.slice(0, at);
  const rest = key.slice(at + 1);
  switch (kind) {
    case "player":
    case "organization":
      return { kind, templatePath: rest };
    case "group":
      return { kind, path: rest };
    case "office":
      return { kind, office: rest };
    default:
      return null;
  }
}

/**
 * Every key a parcel row's extent sits under in {@link ParcelRegistry.EXTENTS}:
 * `''` (every titled extent), its owner, each lease holder, the reach,
 * feeder and water source it cites, and each extent its coffers serve.
 */
function keysOfRecord(record: ParcelRecord): string[] {
  const keys = [""];
  const owner = record.getOwner();
  if (owner) keys.push(`owner:${ownerKeyOf(owner)}`);
  for (const grant of record.getGrants()) keys.push(`holder:${grant.holder}`);
  const reach = record.getReach();
  if (reach.length > 0) keys.push(`reach:${reach}`);
  const feeder = record.getFeeder();
  if (feeder.length > 0) keys.push(`feeder:${feeder}`);
  const water = record.getWaterSource();
  if (water.length > 0) keys.push(`water:${water}`);
  for (const served of record.getCoffersServe()) keys.push(`serves:${served}`);
  return keys;
}

/** An owner that is an INSTITUTION (a group, an office, an organization) — never a person. */
function isInstitution(owner: ParcelOwner | null): owner is ParcelOwner {
  return owner !== null && owner.kind !== "player";
}

export default class ParcelRegistry extends ParcelRegistryBase {
  /**
   * ⭐ **The titled extents, tracked by key** (sweep-2 K14) — by owner, by
   * lease holder, by the reach, feeder and water source a row cites, and by
   * each extent its coffers serve.
   * Written by the title acts that change a row (`grant`, `transfer`,
   * `subdivide`, `grantUse`, `revokeUse`, the citations, `retire`), each
   * after its row is saved; the reverse map drops an extent from every key
   * at once. Replaces the four hand maps and the `findAll` walks in
   * `heldUnitOf` / `heldUnitsOf`.
   */
  static readonly EXTENTS: TrackedDeclaration<string> = {
    name: "parcel.extents",
    storage: "index",
    feed: { kind: "written" },
    lifetime: "live",
    async rebuild() {
      return (await ParcelRecord.findAll())
        .filter((r) => r.getExtent().length > 0)
        .map((r) => ({ member: r.getExtent(), keys: keysOfRecord(r) }));
    },
    readers: RegistryOnly,
    writers: RegistryOnly,
  };

  /**
   * The INSTITUTIONS that hold title (groups, offices, organizations), by
   * owner key — the holders {@link institutionExtentsHeldBy} asks. A person's titles
   * are answered by key ({@link extentsOwnedBy}); an institution's
   * membership (staff, an appointing authority, a seat with its vacancy
   * rule) is not a key the subject carries, so each institution is asked.
   * An owner whose last extent went is dropped when next read.
   */
  static readonly INSTITUTIONS: TrackedDeclaration<string> = {
    name: "parcel.institutions",
    storage: "index",
    feed: { kind: "written" },
    lifetime: "live",
    async rebuild() {
      const keys = new Set<string>();
      for (const r of await ParcelRecord.findAll()) {
        const owner = r.getOwner();
        if (r.getExtent().length > 0 && isInstitution(owner)) keys.add(ownerKeyOf(owner));
      }
      return [...keys].map((member) => ({ member }));
    },
    readers: RegistryOnly,
    writers: RegistryOnly,
  };

  /**
   * engine bookkeeping that happens to be Stuff-shaped: a registry holds the framework's own index, not world state anybody stands in.
   *
   * ⭐ Declared, not enumerated. This was one of twenty-seven
   * template-path strings in `api/security.ts`, listed there
   * *"because each is a singleton rather than a class of many"* —
   * which a static on the class makes irrelevant. See
   * `lib/security/BoundaryRole.ts`.
   */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /**
   * Coverage index: parcel `extent` → its `ParcelRecord`. A PathTrie
   * because extents are path-shaped and longest-prefix is exactly the
   * nearest-parcel-bearing-ancestor query the hierarchy walk needs.
   */
  private coverage = new PathTrie<ParcelRecord>();

  /** The extents written since the re-read under way began, or null: none is ({@link rebuildIndex}). */
  private since: Set<string> | null = null;
  /** How many re-reads are under way: they share {@link since}. */
  private rereads = 0;
  /** The coffers citations already reported as not honored, `<citer> <cited>`: once each. */
  private readonly reportedCoffers = new Set<string>();

  public override async onCreate(_context?: unknown): Promise<void> {
    await this.rebuildIndex();
  }

  /** A load-bearing process-lifetime singleton is never culled. */
  public canEvict(): VetoResult {
    return { ok: false, reason: "system singleton; never culled" };
  }

  // ── Reads (gated) ──

  /**
   * The most-specific parcel whose `extent` is an ancestor (or equal) of
   * `path`, or null when none covers — the nearest-parcel-bearing-ancestor
   * lookup (the sparse-hierarchy resolution). Sync trie walk.
   */
  @CallSecurity(ParcelApiCallers)
  public coveringParcelOf(path: string): ParcelRecord | null {
    return this.coveringImpl(path);
  }

  /**
   * What may be done on the ground at `path` — the longest-prefix land-use
   * read. Resolve the covering parcel, then walk `parentParcel` upward for
   * the first row that declares a use; ground nothing claims answers
   * `wild`.
   *
   * `wild` admits nothing, which makes the default **fail-closed**: most
   * parcel rows are path-branch titles over the template tree (`/studio`,
   * `/home`), not ground, and none of them should read as cultivable
   * merely because nobody thought to zone them.
   *
   * A read — no `assertFieldMutation`. The five mutators below carry it.
   */
  @CallSecurity(ParcelApiCallers)
  public landUseOf(path: string): LandUse {
    return this.landUseOfImpl(path);
  }

  /** Ungated internal — `subdivide` resolves the parent's use with it. */
  private landUseOfImpl(path: string): LandUse {
    let record = this.coveringImpl(path);
    // Bounded by construction: `parentParcel` edges point strictly upward
    // through the sparse hierarchy. The seen-set is belt-and-braces
    // against a hand-edited cycle in the collection.
    const seen = new Set<string>();
    while (record) {
      const use = record.getLandUse();
      if (use !== null) return use;
      const parent = record.getParentParcel();
      if (parent === null || seen.has(parent)) break;
      seen.add(parent);
      record = this.coverage.exact(parent)[0] ?? null;
    }
    return "wild";
  }

  /**
   * ⭐ **The meter read**: the power band and feeder node metering the ground
   * at `path` — the longest-prefix resolve, then the `parentParcel` walk
   * upward for the first row that declares each (a band and a feeder may
   * inherit from different levels — a district declares the feeder, a lot the
   * band). Ground nothing claims, or claims without a band, reads `off-grid`;
   * without a feeder, `''` (no line). Both fail-closed, exactly as `landUseOf`
   * answers `wild`.
   *
   * A consuming thing (a lamp, later a fridge) resolves this ONCE at its
   * `onCreate` and asks the energy pack's catalogue whether the feeder
   * node is energized — it never walks the interior. A read; no mutation.
   */
  @CallSecurity(ParcelApiCallers)
  public powerOf(path: string): PowerCitation {
    const parcel = this.coveringImpl(path);
    let band: PowerBand | null = null;
    let feeder = "";
    let source = "";
    let payer = "";
    let premises: string | null = null;
    let record: ParcelRecord | null = parcel;
    const seen = new Set<string>();
    while (record) {
      const ownBand = record.getPowerBand();
      const ownFeeder = record.getFeeder();
      const ownSource = record.getPowerSource();
      // ⭐ The premises is the first row on the walk that declares any
      // utility citation (power-utility S11) — the extent its meter is.
      if (premises === null && (ownBand !== null || ownFeeder !== "" || ownSource !== "")) {
        premises = record.getExtent();
      }
      if (band === null) band = ownBand;
      if (feeder === "") feeder = ownFeeder;
      if (source === "") source = ownSource;
      if (payer === "") payer = record.getPowerPayer();
      if (band !== null && feeder !== "" && source !== "" && payer !== "") break;
      const parent = record.getParentParcel();
      if (parent === null || seen.has(parent)) break;
      seen.add(parent);
      record = this.coverage.exact(parent)[0] ?? null;
    }
    // ⭐ `source` is the premises' own power source (S11): alone, its whole
    // supply; beside a feeder, its backup.
    // ⭐ `payer` is who the premises' bill goes to (alpha-places): the first
    // declared up the walk, or `null` — its title holder pays.
    return {
      band: band ?? "off-grid",
      feeder,
      source: source === "" ? null : source,
      parcel,
      premises,
      payer: payer === "" ? null : payer,
    };
  }

  /**
   * ⭐⭐ **The water read**: where the premises at `path` takes its water —
   * the longest-prefix resolve, then the `parentParcel` walk upward for the
   * first row that cites (`''` inherits). The twin of {@link powerOf}.
   * Returns the cited supply's template path, `'none'` for a declared dry
   * premises, or `''` when nothing up the chain says — which a tap reads as
   * `unplumbed`, exactly as an unclaimed meter reads `off-grid`.
   */
  @CallSecurity(ParcelApiCallers)
  public waterOf(path: string): { source: string; parcel: ParcelRecord | null } {
    const parcel = this.coveringImpl(path);
    let record: ParcelRecord | null = parcel;
    const seen = new Set<string>();
    while (record) {
      const source = record.getWaterSource();
      if (source !== "") return { source, parcel };
      const parent = record.getParentParcel();
      if (parent === null || seen.has(parent)) break;
      seen.add(parent);
      record = this.coverage.exact(parent)[0] ?? null;
    }
    return { source: "", parcel };
  }

  /**
   * ⭐⭐ **The drain read** (sanitation D9): where the premises at `path`
   * sends its waste — {@link waterOf} reversed, the same walk over
   * `wasteSink`. The cited sink's template path, `'none'` for a premises
   * declared to drain nowhere, or `''` when nothing up the chain says.
   */
  @CallSecurity(ParcelApiCallers)
  public wasteOf(path: string): { sink: string; parcel: ParcelRecord | null } {
    const parcel = this.coveringImpl(path);
    let record: ParcelRecord | null = parcel;
    const seen = new Set<string>();
    while (record) {
      const sink = record.getWasteSink();
      if (sink !== "") return { sink, parcel };
      const parent = record.getParentParcel();
      if (parent === null || seen.has(parent)) break;
      seen.add(parent);
      record = this.coverage.exact(parent)[0] ?? null;
    }
    return { sink: "", parcel };
  }

  /**
   * ⭐⭐ **The coffers read** (alpha-money D3): the extent whose coffers the
   * ground at `path` uses. Ground given to a holder has its own, and a part
   * of it uses those around it — a part held by SOMEBODY ELSE was given to
   * them, so its money is never the neighbor's. A citation of another
   * ground's is honored when that ground serves it ({@link servesCoffers});
   * one that is not falls back to the default and its holder is told.
   * `null` where nobody holds title — no coffers, and nothing is paid there.
   */
  @CallSecurity(ParcelApiCallers)
  public coffersOf(path: string): CoffersCitation {
    const parcel = this.coveringImpl(path);
    const home = ParcelRecord.selfHomeOwnerOf(`${path}/`);
    // A person's home with no row of its own lies under the platform's title
    // to `/home`, and is not the platform's: it has no coffers.
    if (home?.kind === "player" && parcel && !parcel.getExtent().startsWith(home.templatePath)) {
      return { extent: null, parcel };
    }
    let record: ParcelRecord | null = parcel;
    const seen = new Set<string>();
    while (record && !seen.has(record.getExtent())) {
      seen.add(record.getExtent());
      const stated = record.getCoffers();
      if (stated !== "" && stated !== "own") {
        if (this.servesCoffers(stated, record.getExtent())) return { extent: stated, parcel };
        this.reportCoffers(record.getExtent(), stated);
      }
      const around = stated === "own" ? null : this.groundAround(record);
      if (around === null) return { extent: record.getExtent(), parcel };
      record = around;
    }
    return { extent: null, parcel };
  }

  /** The parcel `record` is a PART of: its parent, under the same holder — else null, it was given. */
  private groundAround(record: ParcelRecord): ParcelRecord | null {
    const parent = record.getParentParcel();
    const around = parent === null ? null : (this.coverage.exact(parent)[0] ?? null);
    const holder = record.getOwner();
    const other = around?.getOwner() ?? null;
    return holder && other && ownerKeyOf(holder) === ownerKeyOf(other) ? around : null;
  }

  /** Does `cited` have coffers of its OWN (one hop: it cites nobody), and say `citer` may use them? */
  private servesCoffers(cited: string, citer: string): boolean {
    const record = this.coverage.exact(cited)[0] ?? null;
    if (!record || !record.getCoffersServe().includes(citer)) return false;
    return record.getCoffers() === "own" || (record.getCoffers() === "" && this.groundAround(record) === null);
  }

  /** Tell the citing ground's holder, once, that its citation is not honored. */
  private reportCoffers(citer: string, cited: string): void {
    const key = `${citer} ${cited}`;
    if (this.reportedCoffers.has(key)) return;
    this.reportedCoffers.add(key);
    void DiagnosticApi.record({
      path: citer,
      channel: "content-error",
      severity: "warning",
      message:
        `'${citer}' says it uses the coffers of '${cited}', which does not ` +
        `say so back (or has none of its own) — it uses its default instead.`,
    }).catch((err: unknown) => console.warn(`ParcelRegistry: no diagnostic for ${citer}'s coffers:`, err));
  }

  /**
   * `extent` changes hands or is gone: no ground serves it any more. The
   * consent was to its holder, and the next one could cite it back.
   */
  private async withdrawCoffersFrom(extent: string): Promise<void> {
    for (const record of await this.recordsUnder(`serves:${extent}`)) {
      record.setCoffersServe(record.getCoffersServe().filter((served) => served !== extent));
      await record.save();
      this.reindex(record.getExtent(), record);
    }
  }

  /**
   * ⭐⭐ **The amenity read** (sanitation D14; review R1d, D149): where a
   * body's `need` is met at `place` on the premises at `premises` — the
   * twin of {@link wasteOf}, the same longest-prefix resolve and
   * `parentParcel` walk. The first row up the walk with an `amenitiesAt`
   * entry for `place` gives its `via` (the way's name) and, when it says
   * `none` or an elsewhere, the answer; else the first row whose own
   * `amenities` says answers. A `none` keeps walking for the first
   * elsewhere above it as its `nearest`; nothing anywhere is `unanswered`.
   */
  @CallSecurity(ParcelApiCallers)
  public amenityOf(premises: string, need: Amenity, place?: string): AmenityCitation {
    const rows: ParcelRecord[] = [];
    const seen = new Set<string>();
    for (let record = this.coveringImpl(premises); record; ) {
      rows.push(record);
      const parent = record.getParentParcel();
      if (parent === null || seen.has(parent)) break;
      seen.add(parent);
      record = this.coverage.exact(parent)[0] ?? null;
    }
    let via: string | null = null;
    let found: AmenityDeclaration | null = null;
    // Where the walk for a `none`'s nearest starts: the place entry's own
    // row (its premises is above the place), else the row after the
    // premises that said `none`.
    let above = 0;
    if (place !== undefined) {
      const i = rows.findIndex((r) => r.getAmenitiesAt(place) !== null);
      if (i >= 0) {
        const own = rows[i]!.getAmenitiesAt(place)!;
        via = own.wayFor(need);
        found = own.declarationFor(need);
        above = i;
      }
    }
    // Up the walk: the first premises that says answers, and a `none`
    // keeps walking for the elsewhere it names as the nearest.
    for (let i = 0; found === null && i < rows.length; i++) {
      found = rows[i]!.getAmenities()?.declarationFor(need) ?? null;
      above = i + 1;
    }
    if (found === null) return { via, answer: { kind: "unanswered" } };
    if (found !== "none") return { via, answer: { kind: "elsewhere", words: found.elsewhere, at: found.at ?? null } };
    for (let i = above; i < rows.length; i++) {
      const decl = rows[i]!.getAmenities()?.declarationFor(need) ?? null;
      if (decl !== null && decl !== "none") return { via, answer: { kind: "none", nearest: decl.elsewhere } };
    }
    return { via, answer: { kind: "none", nearest: null } };
  }

  /**
   * Every parcel row citing water source `sourcePath` — the twin of
   * {@link parcelsOnFeeder}. A keyed read.
   */
  @CallSecurity(ParcelApiCallers)
  public async parcelsOnWaterSource(sourcePath: string): Promise<ParcelRecord[]> {
    if (!sourcePath) return [];
    return this.recordsUnder(`water:${sourcePath}`);
  }

  /**
   * Every parcel row citing feeder node `feederRef` — the meter's twin of
   * {@link parcelsOnReach}. A keyed read; the feeder index is maintained
   * beside the coverage trie.
   */
  @CallSecurity(ParcelApiCallers)
  public async parcelsOnFeeder(feederRef: string): Promise<ParcelRecord[]> {
    if (!feederRef) return [];
    return this.recordsUnder(`feeder:${feederRef}`);
  }

  /**
   * The two-rung title chain (content-packs wave 3: there is no state
   * default any more — an untitled path is UNTITLED, and every `can`
   * there fails closed):
   *   1. explicit parcel title (longest-prefix over extents),
   *   2. self-home identity (`/home/<key>/…`, no row),
   *   — else `null`.
   */
  @CallSecurity(ParcelApiCallers)
  public async ownerOf(path: string): Promise<ParcelOwner | null> {
    const covering = this.coveringImpl(path);
    const owner = covering?.getOwner() ?? null;
    if (owner) return owner;
    return ParcelRecord.selfHomeOwnerOf(path);
  }

  /** ⭐ Every extent `owner` holds title to — one bucket (sweep-2 K14). */
  @CallSecurity(ParcelApiCallers)
  public async extentsOwnedBy(owner: ParcelOwner): Promise<string[]> {
    await TrackedApi.ready(ParcelRegistry.EXTENTS);
    return [...TrackedApi.members(ParcelRegistry.EXTENTS, `owner:${ownerKeyOf(owner)}`)];
  }

  /**
   * Every extent an INSTITUTION holds (a group, an office, an
   * organization) whose holder `admits` — the holder test `can`
   * dispatches on. Each institution is asked once and its extents
   * unioned. A person's own titles are not here: they are a key
   * ({@link extentsOwnedBy}).
   */
  @CallSecurity(ParcelApiCallers)
  public async institutionExtentsHeldBy(
    admits: (owner: ParcelOwner) => Promise<boolean>,
  ): Promise<string[]> {
    await TrackedApi.ready(ParcelRegistry.EXTENTS);
    await TrackedApi.ready(ParcelRegistry.INSTITUTIONS);
    const out = new Set<string>();
    const gone: string[] = [];
    for (const key of TrackedApi.members(ParcelRegistry.INSTITUTIONS)) {
      const extents = TrackedApi.members(ParcelRegistry.EXTENTS, `owner:${key}`);
      const owner = ownerOfKey(key);
      if (extents.size === 0 || owner === null) {
        gone.push(key);
        continue;
      }
      if (!(await admits(owner))) continue;
      for (const extent of extents) out.add(extent);
    }
    // ⚠ Asked again: each `admits` above is awaited, and one granted land
    // meanwhile was put back on the list by that act — dropped here, its people
    // lost the land from their extents until its next title act or a restart.
    for (const key of gone) {
      if (TrackedApi.countOf(ParcelRegistry.EXTENTS, `owner:${key}`) === 0) TrackedApi.drop(ParcelRegistry.INSTITUTIONS, key);
    }
    return [...out];
  }

  /**
   * Every parcel row citing `reachRef` — the bank-holders of a reach,
   * which is how riparian rights are derived (there is no record). A
   * keyed read; the reach index is maintained beside the coverage trie.
   */
  @CallSecurity(ParcelApiCallers)
  public async parcelsOnReach(reachRef: string): Promise<ParcelRecord[]> {
    if (!reachRef) return [];
    return this.recordsUnder(`reach:${reachRef}`);
  }

  // ── Title mutations (gated) ──

  /**
   * Genesis: write the child parcel row (owner inherited from the parent,
   * `parentParcel` set, `extent == zonePath == childPath`), append a
   * `subdivide` event to the chain-of-title log, and warm the trie. The
   * child zone itself is minted by the caller (the controller) before this
   * — storage-only here. Idempotent-ish: a duplicate extent overwrites the
   * row but still logs the event (genesis is expected once).
   *
   * `area`/`levels` declare the child's extent (0 = unmeasured, the
   * pre-field default) and `landUse` its zoning (null = inherit). **This
   * is where zoning constrains a lot** — an area outside the effective
   * use's permissible band is refused, naming both. One check at mint
   * time, not a simulation.
   */
  @CallSecurity(ParcelApiCallers)
  public async subdivide(
    childPath: string,
    parentExtent: string,
    owner: ParcelOwner,
    area = 0,
    levels = 1,
    landUse: LandUse | null = null,
  ): Promise<ParcelRecord> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'subdivide');
    // ── the ground/floor ledger (D17) ────────────────────────────────
    // A child conserves against its parent's FLOOR area (`area × levels`),
    // not its ground area. Every ground parcel is `levels: 1`, so this is
    // the plain conservation rule there and unchanged for them; a building
    // at four stories may let four times its footprint, which is the case a
    // rule written against `area` alone would refuse on the second floor.
    //
    // Unmeasured land (`area: 0`) is not policed — every parcel that
    // predates the field keeps behaving exactly as it did.
    const refusal = await this.refusalToSubdivide(
      childPath,
      parentExtent,
      area,
      landUse,
    );
    if (refusal) {
      const message = `ParcelRegistry.subdivide: ${refusal.detail}`;
      throw refusal.reason === "zoning"
        ? new RangeError(message)
        : new Error(message);
    }

    // Reuse the live trie handle if one already claims this extent (the
    // trie keys on object identity — a fresh DB load would leave a stale
    // duplicate); else a fresh row.
    const record =
      this.coverage.exact(childPath)[0] ??
      (await ParcelRecord.findByExtent(childPath)) ??
      new ParcelRecord();
    const before = record.getOwner();
    if (before === null) record.owner = owner;
    else if (ownerKeyOf(before) !== ownerKeyOf(owner)) {
      await this.withdrawCoffersFrom(childPath);
      record.passTo(owner);
    }
    record.extent = childPath;
    record.zonePath = childPath;
    record.parentParcel = parentExtent.length > 0 ? parentExtent : null;
    record.area = area;
    record.levels = levels;
    record.setLandUse(landUse);
    await record.save();
    await this.appendEvent("subdivide", childPath, null, owner);
    this.reindex(childPath, record);
    return record;
  }

  /**
   * ⭐ Would {@link subdivide} refuse this lot? The two checks it makes
   * BEFORE anything is written — the floor-area ledger and the zoning band —
   * answered without writing, so a caller with a money leg can ask first and
   * take the money only for a lot the registry will accept
   * (controller-liquidity C1: the land sale used to settle, then throw).
   * `subdivide` itself asks this, so the two can never disagree.
   */
  @CallSecurity(ParcelApiCallers)
  public async subdivisionRefusal(
    childPath: string,
    parentExtent: string,
    area = 0,
    landUse: LandUse | null = null,
  ): Promise<SubdivisionRefusal | null> {
    return this.refusalToSubdivide(childPath, parentExtent, area, landUse);
  }

  /** The body of {@link subdivisionRefusal}, shared with {@link subdivide}. */
  private async refusalToSubdivide(
    childPath: string,
    parentExtent: string,
    area: number,
    landUse: LandUse | null,
  ): Promise<SubdivisionRefusal | null> {
    if (area > 0 && parentExtent.length > 0) {
      const parent = await ParcelRecord.findByExtent(parentExtent);
      const ceiling = parent?.getGrossFloorArea() ?? 0;
      if (ceiling > 0) {
        const taken = (await this.childAreaTotal(parentExtent, childPath)) + area;
        if (taken > ceiling) {
          return {
            reason: "over-area",
            detail:
              `${childPath} would take ${taken} m² of ` +
              `${parentExtent}'s ${ceiling} m² (area ${parent?.getArea() ?? 0} × ` +
              `${parent?.getLevels() ?? 1} levels)`,
          };
        }
      }
    }
    // ── zoning: the USE half of the same act (living-world phase 2) ──
    // The conservation check above asks "does it fit"; this asks "is a
    // lot this size sane for what it is FOR". The effective use is the
    // declared one, else whatever the parent's chain already says, and
    // it is checked BEFORE anything is touched so a refusal leaves
    // neither a row nor a mutated live record behind.
    //
    // ⚠ Measured against `area`, NOT `area × levels`: the band is a
    // GROUND-area band, and a four-story building stands on the same
    // dirt as a one-story one. Multiplying would refuse a modest tower
    // for being a large lot.
    const effectiveUse =
      landUse ??
      (parentExtent.length > 0 ? this.landUseOfImpl(parentExtent) : "wild");
    if (!LandUses.admitsArea(effectiveUse, area)) {
      const band = LandUses.areaBandOf(effectiveUse);
      return {
        reason: "zoning",
        detail:
          `${area} m² is outside the permissible ` +
          `area for ${effectiveUse} ground (${band.min}–${band.max} m²)`,
      };
    }
    return null;
  }

  /**
   * Handoff: append a `transfer` event (from = current owner, to =
   * newOwner) to the append-only log, then update the current-state row's
   * `owner` and re-warm the trie — **never a destructive overwrite**
   * (the prior owner stays recoverable from `parcel_events`). Returns the
   * updated record, or null when no parcel claims `extent`.
   */
  @CallSecurity(ParcelApiCallers)
  public async transfer(
    extent: string,
    newOwner: ParcelOwner,
  ): Promise<ParcelRecord | null> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'transfer');
    // Mutate the live trie handle in place (identity-keyed). Fall back to a
    // DB load only when the extent isn't indexed yet.
    let record = this.coverage.exact(extent)[0] ?? null;
    if (!record) {
      record = await ParcelRecord.findByExtent(extent);
      if (!record) return null;
      this.reindex(extent, record);
    }
    const prior = record.getOwner();
    const handed = prior === null || ownerKeyOf(prior) !== ownerKeyOf(newOwner);
    if (handed) await this.withdrawCoffersFrom(extent);
    await this.appendEvent("transfer", extent, prior, newOwner);
    if (handed) record.passTo(newOwner);
    await record.save();
    // ⚠ The tracked owner moves with the owner (found by the scan sweep: a
    // bought lot stayed indexed under the subdivision's holder, so
    // `AccessApi.heldExtents` never saw it) — after the save, so a tracker
    // rebuilding meanwhile reads the row it is told about.
    this.reindex(extent, record);
    return record;
  }

  /**
   * ⭐ The installer's title seam (content-packs wave 3): apply a pack's
   * declared claim. Absent → write the row + a `grant` event → `granted`.
   * Present under the **same holder** → `kept` (no write, no event).
   * Present under a **different holder**, the chain of title decides
   * (#46):
   *   - held by a **group** whose last owner-changing event is a `grant`
   *     (or that has no event at all) → the title only ever came from a
   *     pack and nobody bought it: it moves to the claim's holder, with a
   *     `grant` event `from` the old holder → `regranted`;
   *   - anything else — a player, an organization, or a group that
   *     received it by `transfer` or `subdivide` — is a **sale** →
   *     `conflict` (no write; the caller records it).
   */
  @CallSecurity(ParcelApiCallers)
  public async grant(
    claim: TitleClaim,
  ): Promise<{ outcome: TitleGrantOutcome; holder: ParcelOwner }> {
    SecurityApi.assertFieldMutation(this, "grant");
    ParcelRegistry.validateClaim(claim);
    const existing = await this.recordFor(claim.extent);
    if (existing) {
      this.reindex(claim.extent, existing);
      const current = existing.getOwner();
      let outcome: "kept" | "regranted" = "kept";
      if (current && !(await this.sameHolder(current, claim.holder))) {
        if (!(await this.cameFromAPack(claim.extent, current))) {
          return { outcome: "conflict", holder: current };
        }
        // ⭐ Title drift: a pack's holder changed, nobody bought the
        // ground — the record follows the claim, and the chain says so.
        await this.withdrawCoffersFrom(claim.extent);
        await existing.writeOwner(claim.holder);
        await this.appendEvent("grant", claim.extent, current, claim.holder);
        this.reindex(claim.extent, existing);
        outcome = "regranted";
      }
      if (current) {
        // ⭐ A claim's water citation fills a record that has none — the
        // pack reconciles its authored content onto a row granted before
        // the citation existed. A row already citing (authored, or written
        // by a plumber's service run) is never overwritten.
        const water = claim.waterSource ?? "";
        if (water !== "" && existing.getWaterSource() === "") {
          existing.setWaterSource(water);
          await existing.save();
          this.reindex(claim.extent, existing);
        }
        // The same for its own power source (the water twin, S11), and
        // the claim's two seeds — an authored order and a starting
        // enrollment — on a record that states neither.
        let changed = false;
        // …and its drain (sanitation D9), on a record that cites none.
        const drain = claim.wasteSink ?? "";
        if (drain !== "" && existing.getWasteSink() === "") {
          existing.setWasteSink(drain);
          changed = true;
        }
        // …and where a body's need is met (sanitation R1d), on a record
        // that says nothing of it, premises-wide or at any place.
        if (
          (claim.amenities !== undefined || claim.amenitiesAt !== undefined) &&
          existing.amenities === null &&
          existing.amenitiesAt === null
        ) {
          existing.setAmenities(claim.amenities ?? null);
          existing.setAmenitiesAt(claim.amenitiesAt ?? null);
          changed = true;
        }
        const power = claim.powerSource ?? "";
        if (power !== "" && existing.getPowerSource() === "") {
          existing.setPowerSource(power);
          changed = true;
        }
        const order = claim.powerOrder ?? [];
        if (order.length > 0 && existing.getPowerOrder().length === 0) {
          existing.setPowerOrder(order);
          changed = true;
        }
        if (claim.demandResponse === true && !existing.getDemandResponse()) {
          existing.setDemandResponse(true);
          changed = true;
        }
        const payer = claim.powerPayer ?? "";
        if (payer !== "" && existing.getPowerPayer() === "") {
          existing.setPowerPayer(payer);
          changed = true;
        }
        // …and each half of whose coffers it uses (alpha-money D3).
        const coffers = claim.coffers ?? "";
        if (coffers !== "" && existing.getCoffers() === "") {
          existing.setCoffers(coffers);
          changed = true;
        }
        const serve = claim.coffersServe ?? [];
        if (serve.length > 0 && existing.getCoffersServe().length === 0) {
          existing.setCoffersServe(serve);
          changed = true;
        }
        if (changed) {
          await existing.save();
          // The extents its coffers serve are a key it is found by.
          this.reindex(claim.extent, existing);
        }
        return { outcome, holder: existing.getOwner() ?? claim.holder };
      }
      return { outcome: "conflict", holder: claim.holder };
    }
    const record = new ParcelRecord();
    record.extent = claim.extent;
    record.zonePath = claim.extent;
    record.owner = claim.holder;
    record.parentParcel = claim.parentParcel ?? null;
    record.setLandUse(claim.landUse ?? null);
    record.setReach(claim.reach ?? "");
    record.setFeeder(claim.feeder ?? "");
    record.setPowerBand(claim.powerBand ?? null);
    record.setWaterSource(claim.waterSource ?? "");
    record.setWasteSink(claim.wasteSink ?? "");
    record.setAmenities(claim.amenities ?? null);
    record.setAmenitiesAt(claim.amenitiesAt ?? null);
    record.setPowerSource(claim.powerSource ?? "");
    record.setPowerOrder(claim.powerOrder ?? []);
    record.setDemandResponse(claim.demandResponse ?? false);
    record.setPowerPayer(claim.powerPayer ?? "");
    record.setCoffers(claim.coffers ?? "");
    record.setCoffersServe(claim.coffersServe ?? []);
    // ⭐ A claim that says nothing about publication is LIVE content.
    // Authoring `published: false` is the draft wall.
    record.setPublished(claim.published ?? true);
    record.area = typeof claim.areaM2 === "number" ? claim.areaM2 : 0;
    await record.save();
    await this.appendEvent("grant", claim.extent, null, claim.holder);
    this.reindex(claim.extent, record);
    return { outcome: "granted", holder: claim.holder };
  }

  /**
   * ⭐⭐ Declare the content on `extent` live, or take it down.
   *
   * Writes the record AND appends a `publish` / `offline` event, so the
   * chain of title carries the flip: taking content down is one of the
   * louder things a holder can do to ground, and a register that
   * recorded a transfer but not that would be telling half the story.
   *
   * ⭐ **One field, two lives**, and the difference is a FACT rather
   * than a second field: *draft* has never been live, so nobody is
   * inside it and the flag is only a wall; *offline* is live content
   * coming down, so the people inside are moved out first. This method
   * does the eviction when the record was live and is going dark —
   * which is exactly the case where somebody might be standing there.
   *
   * Returns the updated record, or null when no parcel claims `extent`.
   */
  @CallSecurity(ParcelApiCallers)
  public async setPublished(
    extent: string,
    value: boolean,
  ): Promise<ParcelRecord | null> {
    // Field-visible shared state; denied under circle scope with a
    // receipt, exactly as `transfer` is.
    SecurityApi.assertFieldMutation(this, 'setPublished');
    const record = await this.recordFor(extent);
    if (!record) return null;
    const wasLive = record.isPublished();
    if (wasLive === value) return record;
    record.setPublished(value);
    await record.save();
    const holder = record.getOwner();
    await this.appendEvent(
      value ? 'publish' : 'offline',
      extent,
      holder,
      holder ?? { kind: 'group', path: '' },
    );
    this.reindex(extent, record);
    return record;
  }

  /** See {@link ParcelApi.citeReach}. */
  @CallSecurity(ParcelApiCallers)
  public async citeReach(
    extent: string,
    reach: string,
  ): Promise<ParcelRecord | null> {
    SecurityApi.assertFieldMutation(this, 'citeReach');
    let record = this.coverage.exact(extent)[0] ?? null;
    if (!record) {
      record = await ParcelRecord.findByExtent(extent);
      if (!record) return null;
      this.reindex(extent, record);
    }
    record.setReach(reach);
    await record.save();
    // Keep AFTER the write, so a re-cite of an already-covered row moves
    // its reach key too (it went stale here before sweep-2 K14).
    this.reindex(extent, record);
    return record;
  }

  /** See {@link ParcelApi.citeFeeder}. The meter's twin of {@link citeReach}. */
  @CallSecurity(ParcelApiCallers)
  public async citeFeeder(
    extent: string,
    feeder: string,
  ): Promise<ParcelRecord | null> {
    SecurityApi.assertFieldMutation(this, 'citeFeeder');
    let record = this.coverage.exact(extent)[0] ?? null;
    if (!record) {
      record = await ParcelRecord.findByExtent(extent);
      if (!record) return null;
    }
    record.setFeeder(feeder);
    await record.save();
    // Reindex AFTER the write so the tracked feeder key reflects the new
    // citation — the read is a keyed index, not a scan.
    this.reindex(extent, record);
    return record;
  }

  /**
   * See {@link ParcelApi.citeWaterSource}. The water twin of
   * {@link citeFeeder}: a plumber's completed service run writes the
   * premises' citation here.
   */
  @CallSecurity(ParcelApiCallers)
  public async citeWaterSource(
    extent: string,
    source: string,
  ): Promise<ParcelRecord | null> {
    SecurityApi.assertFieldMutation(this, 'citeWaterSource');
    let record = this.coverage.exact(extent)[0] ?? null;
    if (!record) {
      record = await ParcelRecord.findByExtent(extent);
      if (!record) return null;
    }
    record.setWaterSource(source);
    await record.save();
    this.reindex(extent, record);
    return record;
  }

  /** See {@link ParcelApi.citeCoffers}. */
  @CallSecurity(ParcelApiCallers)
  public async citeCoffers(
    extent: string,
    value: string,
    serve?: readonly string[],
  ): Promise<ParcelRecord | null> {
    SecurityApi.assertFieldMutation(this, 'citeCoffers');
    const record = await this.recordFor(extent);
    if (!record) return null;
    record.setCoffers(value);
    if (serve !== undefined) record.setCoffersServe(serve);
    await record.save();
    this.reindex(extent, record);
    // Said anew, so a citation that is still not honored is reported anew.
    this.reportedCoffers.delete(`${extent} ${record.getCoffers()}`);
    return record;
  }

  /** The shape checks `ParcelSeeder` used to run, now at the seam. */
  private static validateClaim(claim: TitleClaim): void {
    if (typeof claim.extent !== "string" || !claim.extent.startsWith("/")) {
      throw new Error(`ParcelRegistry.grant: malformed extent '${claim.extent}'`);
    }
    const holder = claim.holder;
    if (!holder || typeof holder.kind !== "string") {
      throw new Error(`ParcelRegistry.grant: '${claim.extent}' needs a typed holder`);
    }
    if (holder.kind === "group" && !holder.path.startsWith("/")) {
      throw new Error(
        `ParcelRegistry.grant: group holder of '${claim.extent}' needs the group's path`,
      );
    }
    if (holder.kind === "office" && !holder.office) {
      throw new Error(
        `ParcelRegistry.grant: office holder of '${claim.extent}' needs the office`,
      );
    }
    if ((holder.kind === "player" || holder.kind === "organization") && !holder.templatePath) {
      throw new Error(
        `ParcelRegistry.grant: ${holder.kind} holder of '${claim.extent}' needs a templatePath`,
      );
    }
    // Fail rather than silently seeding an unknown use: a typo reads as
    // `wild` through the inheritance walk, indistinguishable from
    // "deliberately unzoned".
    if (claim.landUse !== undefined && !LandUses.isLandUse(claim.landUse)) {
      throw new Error(
        `ParcelRegistry.grant: '${claim.extent}' declares unknown landUse ` +
          `'${String(claim.landUse)}' (expected one of ${LandUses.ALL.join(", ")})`,
      );
    }
    if (claim.areaM2 !== undefined && !(claim.areaM2 > 0)) {
      throw new Error(
        `ParcelRegistry.grant: '${claim.extent}' declares a non-positive areaM2 (${claim.areaM2})`,
      );
    }
  }

  /**
   * Did `current` hold `extent` only by a pack's grant? A **group** holder
   * (never a player or an organization — either of those is somebody who
   * can buy) whose last owner-changing event (`grant` · `transfer` ·
   * `subdivide`; a `publish`/`offline` changes nobody) is a `grant`, or
   * that has no event at all (a title written before the chain was kept).
   */
  private async cameFromAPack(extent: string, current: ParcelOwner): Promise<boolean> {
    if (current.kind !== "group") return false;
    const owning = (await ParcelEvent.findByExtent(extent)).filter(
      (e) => e.event === "grant" || e.event === "transfer" || e.event === "subdivide",
    );
    const last = owning.at(-1);
    return last === undefined || last.event === "grant";
  }

  /** Same principal? Kind + key. */
  private async sameHolder(a: ParcelOwner, b: ParcelOwner): Promise<boolean> {
    return ownerKeyOf(a) === ownerKeyOf(b);
  }

  private static describeHolder(owner: ParcelOwner): string {
    if (owner.kind === "group") return `group '${owner.path}'`;
    if (owner.kind === "office") return `office '${owner.office}'`;
    return `${owner.kind} '${owner.templatePath}'`;
  }

  // ── Lease (use-grant) + unit enumeration (gated) ──

  /**
   * Grant a lease on `extent` to `holder` (the tenant's durable player
   * path), replacing any prior grant for that holder. `expiresAt` is
   * epoch-ms or null (indefinite). Mutates the live trie handle in place
   * (identity-keyed, so `hasUseGrant` reads the same object) and persists.
   * Returns false when no parcel claims `extent`.
   */
  @CallSecurity(ParcelApiCallers)
  public async grantUse(
    extent: string,
    holder: string,
    expiresAt: number | null,
  ): Promise<boolean> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'grantUse');
    const record = await this.recordFor(extent);
    if (!record) return false;
    record.grants = record.grants.filter((g) => g.holder !== holder);
    record.grants.push({
      kind: "lease",
      holder,
      grantedAt: Date.now(),
      expiresAt,
    });
    await record.save();
    this.reindex(extent, record);
    return true;
  }

  /** Revoke `holder`'s lease on `extent`; true when a grant was removed. */
  @CallSecurity(ParcelApiCallers)
  public async revokeUse(extent: string, holder: string): Promise<boolean> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'revokeUse');
    const record = await this.recordFor(extent);
    if (!record) return false;
    const before = record.grants.length;
    record.grants = record.grants.filter((g) => g.holder !== holder);
    if (record.grants.length === before) return false;
    await record.save();
    this.reindex(extent, record);
    await this.leaveCircleAt(extent, holder);
    return true;
  }

  /**
   * Set (re-key) the lock keyway on `extent` — the door's lock identity, minted
   * fresh at each provision so old keys stop matching. Mutates the live trie
   * handle in place (so a sync door read via the DormWarren cache stays
   * consistent) and persists. False when no parcel claims `extent`.
   */
  @CallSecurity(ParcelApiCallers)
  public async setKeyway(extent: string, keyway: string): Promise<boolean> {
    const record = await this.recordFor(extent);
    if (!record) return false;
    record.keyway = keyway;
    await record.save();
    this.reindex(extent, record);
    return true;
  }

  /** Whether `holder` holds an active (unexpired) lease on `extent`. */
  @CallSecurity(ParcelApiCallers)
  public async hasUseGrant(extent: string, holder: string): Promise<boolean> {
    const record = await this.recordFor(extent);
    return record
      ? ParcelRecord.hasActiveGrant(record, holder, Date.now())
      : false;
  }

  /**
   * The unit parcel `holder` currently leases, or null — read from the
   * extents `holder` has a grant on (tracked by key, sweep-2 K14).
   * `underExtent` scopes the answer to one institution's wing (the
   * dorm's already-housed check scopes to its dorms extent — residences
   * D16: the multi-residence ladder means a holder may hold one of
   * each rung).
   */
  @CallSecurity(ParcelApiCallers)
  public async heldUnitOf(
    holder: string,
    underExtent?: string,
  ): Promise<ParcelRecord | null> {
    const now = Date.now();
    for (const record of await this.recordsUnder(`holder:${holder}`)) {
      if (!ParcelRecord.hasActiveGrant(record, holder, now)) continue;
      if (underExtent && !record.getExtent().startsWith(underExtent + '/')) {
        continue;
      }
      return record;
    }
    return null;
  }

  /**
   * EVERY unit parcel `holder` holds an active use-grant on — the
   * plural the residence ladder's ascent gate reads (a dorm lease + an
   * apartment lease + a title are three rungs of one ladder;
   * residences P10).
   */
  @CallSecurity(ParcelApiCallers)
  public async heldUnitsOf(holder: string): Promise<ParcelRecord[]> {
    const now = Date.now();
    return (await this.recordsUnder(`holder:${holder}`)).filter((record) =>
      ParcelRecord.hasActiveGrant(record, holder, now),
    );
  }

  /**
   * Every child parcel of `parentExtent` (the provisioned units under a
   * dorms parcel) — the reconstitution + lowest-free-slot input.
   */
  @CallSecurity(ParcelApiCallers)
  public async childParcelsOf(parentExtent: string): Promise<ParcelRecord[]> {
    return ParcelRecord.findChildren(parentExtent);
  }

  /**
   * Retire the unit row claiming `extent` (frees its slot for gap reuse) and
   * drop it from the coverage trie. Grants + the row vanish; the D1
   * persistence record is cleared separately by the caller.
   */
  @CallSecurity(ParcelApiCallers)
  public async retire(extent: string): Promise<void> {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'retire');
    const holders = (await this.recordFor(extent))?.getGrants().map((g) => g.holder) ?? [];
    await this.withdrawCoffersFrom(extent);
    await ParcelRecord.deleteByExtent(extent);
    for (const stale of this.coverage.exact(extent)) {
      this.coverage.remove(extent, stale);
    }
    TrackedApi.drop(ParcelRegistry.EXTENTS, extent);
    this.written(extent);
    // Its leases ended with it.
    for (const holder of holders) await this.leaveCircleAt(extent, holder);
  }

  /** Drop + rebuild the coverage index from the `parcels` collection. */
  @CallSecurity(ParcelApiCallers)
  public async rebuildCoverageIndex(): Promise<void> {
    await this.rebuildIndex();
  }

  // ── Private helpers (ungated — internal callers route here, never the
  // gated public methods, since an intra-singleton self-call resolves the
  // caller to this Registry, outside the ParcelApi allowlist) ──

  /**
   * Sandbox witness (a direct call, no new global event): somebody whose lease
   * of `extent` ended while they were INSIDE its circle is reaped — their wire
   * body exits, re-attaching at their parked avatar (the non-event eviction the
   * wire-body model makes free). Dynamic import: the sandbox facade sits above
   * this registry in the module graph.
   */
  private async leaveCircleAt(extent: string, holder: string): Promise<void> {
    try {
      const { SandboxApi } = await import('../../../api/sandbox');
      const session = SandboxApi.sessionForScope(extent);
      if (session) {
        const key = holder.split('/').filter(Boolean).pop() ?? holder;
        const wireBody = SandboxApi.activeBodyFor(key);
        if (
          wireBody &&
          SandboxApi.liveSessionForPlayer(key)?.scope === extent
        ) {
          await SandboxApi.exit(wireBody);
        }
      }
    } catch (err) {
      console.warn('[sandbox] revoke-while-inside reap failed:', err);
    }
  }

  private coveringImpl(path: string): ParcelRecord | null {
    return this.coverage.longestPrefix(path)[0] ?? null;
  }

  /** The record claiming exactly `extent` — the live trie handle first (so
   *  in-memory grant mutations stay consistent with reads), else a DB load. */
  private async recordFor(extent: string): Promise<ParcelRecord | null> {
    return this.coverage.exact(extent)[0] ?? ParcelRecord.findByExtent(extent);
  }

  /** `extent` was just written: what a re-read under way brings back for it is older. */
  private written(extent: string): void {
    this.since?.add(extent);
  }

  /** Ensure `extent` maps to exactly `record` in the trie (identity-keyed:
   *  drop any stale handle at that extent first) — after each write, since a
   *  re-read may have put another handle there while it was saved. */
  private reindex(extent: string, record: ParcelRecord): void {
    for (const stale of this.coverage.exact(extent)) {
      this.coverage.remove(extent, stale);
    }
    this.coverage.insert(extent, record);
    // The tracked extents move with the trie, always: they are written by the
    // same acts, so there is no second lifecycle.
    this.keep(extent, record);
    this.written(extent);
  }

  /** Write `extent`'s keys from its row (the act already saved it). */
  private keep(extent: string, record: ParcelRecord): void {
    if (extent.length === 0) return;
    TrackedApi.set(ParcelRegistry.EXTENTS, extent, keysOfRecord(record));
    const owner = record.getOwner();
    if (isInstitution(owner)) TrackedApi.set(ParcelRegistry.INSTITUTIONS, ownerKeyOf(owner), [""]);
  }

  /**
   * The rows of the extents under `key` — the live trie handle first (so
   * in-memory grant mutations read consistently), else a DB load.
   */
  private async recordsUnder(key: string): Promise<ParcelRecord[]> {
    await TrackedApi.ready(ParcelRegistry.EXTENTS);
    const out: ParcelRecord[] = [];
    for (const extent of TrackedApi.members(ParcelRegistry.EXTENTS, key)) {
      const record = await this.recordFor(extent);
      if (record) out.push(record);
    }
    return out;
  }

  /**
   * The area already taken by `parentExtent`'s children, excluding
   * `exceptExtent` (so re-subdividing an existing child is not counted
   * twice).
   */
  private async childAreaTotal(
    parentExtent: string,
    exceptExtent: string,
  ): Promise<number> {
    const kids = await ParcelRecord.find<ParcelRecord>({
      parentParcel: parentExtent,
    });
    return kids
      .filter((k) => k.getExtent() !== exceptExtent)
      .reduce((sum, k) => sum + k.getArea(), 0);
  }

  /**
   * **Workable area** — `area − Σ children.area`, derived on read and never
   * stored (D17). A stored copy would need reconciling every time a
   * structure was added, which is the duplication argument the chattel
   * index already had.
   *
   * Any child consumes ground whether it is a building or a sub-lot, so
   * there is no structure/non-structure distinction to maintain — and a
   * building's **footprint** needs no field of its own, because it simply
   * IS that building parcel's `area`.
   */
  @CallSecurity(ParcelApiCallers)
  public async workableAreaOf(extent: string): Promise<number> {
    return (await this.spaceOf(extent)).unallocated;
  }

  /**
   * The parcel's **space account** — the numbers anybody actually cares
   * about, all derived on read and none of them stored.
   *
   * `capacity` is a ceiling (`area × levels`) and a ceiling on its own is
   * useless — nobody plans against a maximum. What matters is how much of
   * it is **spoken for** and how much is **left**, which is measurable the
   * moment children exist, because every child declares its area at
   * `subdivide`.
   *
   * The same three numbers read differently by tier, because `area` means
   * ground for a child of a lot and floor for a child of a building:
   *
   * | tier | `allocated` | `unallocated` | `utilization` |
   * |---|---|---|---|
   * | a **lot** | its buildings' footprints | the yard | **site coverage** |
   * | a **building** | its units' floor area | **common area** — corridors, cores, stairs | **efficiency** |
   *
   * So a building that has let 100% of its gross floor reports
   * `utilization: 1` and zero common area, which is visibly absurd — the
   * number does not forbid it, it *shows* it. Real buildings land around
   * 0.75–0.85; the gap is the circulation you had to build to reach the
   * units.
   *
   * `utilization` is 0 for unmeasured land rather than a divide-by-zero:
   * a parcel that declares no area makes no claim about how full it is.
   */
  @CallSecurity(ParcelApiCallers)
  public async spaceOf(extent: string): Promise<ParcelSpace> {
    const parcel = await ParcelRecord.findByExtent(extent);
    if (!parcel) {
      return { capacity: 0, allocated: 0, unallocated: 0, utilization: 0 };
    }
    const capacity = parcel.getGrossFloorArea();
    const allocated = await this.childAreaTotal(extent, "");
    return {
      capacity,
      allocated,
      unallocated: Math.max(0, capacity - allocated),
      utilization: capacity > 0 ? allocated / capacity : 0,
    };
  }

  private async appendEvent(
    kind: ParcelEventKind,
    extent: string,
    from: ParcelOwner | null,
    to: ParcelOwner,
  ): Promise<void> {
    const event = new ParcelEvent();
    event.extent = extent;
    event.event = kind;
    event.from = from;
    event.to = to;
    event.actor = this.actingAuthorPath();
    event.at = Date.now();
    await event.save();
  }

  /** The acting principal's durable path (from context, never a param). */
  private actingAuthorPath(): string {
    const actor = ExecutionContextApi.getActingAuthor() as Stuff | null;
    return actor?.getTemplatePath() ?? "";
  }

  /**
   * Reload the coverage trie from the rows, and bring the tracked extents to
   * the same rows: every row's keys written, every extent the rows no
   * longer hold dropped (a reset store, a test's fresh rows).
   */
  private async rebuildIndex(): Promise<void> {
    // Read first: with the trie emptied before it, every path was nobody's while
    // the rows came back. ⭐ And what was written meanwhile stands (sweep-2 D235):
    // the rows read may not have it, and its ground would be nobody's until a
    // restart.
    const since = (this.since ??= new Set<string>());
    this.rereads += 1;
    try {
      const rows = await ParcelRecord.findAll();
      const written = [...since].map((extent) => [extent, this.coverage.exact(extent)[0]] as const);
      this.coverage.clear();
      const seen = new Set<string>();
      for (const record of rows) {
        const extent = record.getExtent();
        if (extent.length === 0 || since.has(extent)) continue;
        this.coverage.insert(extent, record);
        this.keep(extent, record);
        seen.add(extent);
      }
      for (const [extent, record] of written) if (record !== undefined) this.coverage.insert(extent, record);
      await TrackedApi.ready(ParcelRegistry.EXTENTS);
      const vanished = [...TrackedApi.members(ParcelRegistry.EXTENTS)].filter((e) => !seen.has(e) && !since.has(e));
      for (const extent of vanished) TrackedApi.drop(ParcelRegistry.EXTENTS, extent);
    } finally {
      this.rereads -= 1;
      if (this.rereads === 0) this.since = null;
    }
  }
}
