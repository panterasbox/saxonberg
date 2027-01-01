/**
 * Zone — abstract scope / folder unit of the template tree.
 *
 * `Zone` is the *bare* scope abstraction: it carries a name, the
 * folder-of-templates contract, and the **field-inheritance walk**
 * that lets descendants pick up defaults from ancestor zones. Concrete
 * Zone flavors layer behavior on top:
 *
 * - `SpatialZone` (in `lib/zone/`) — abstract intermediate carrying the
 *   location-aware surface (`addLocation`, `getLocations`, `deriveExit`, …).
 *   `CartesianZone` and `SphericalZone` (in `lib/spatial/`) extend
 *   `SpatialZone`, not `Zone`.
 * - `FolderZone` (in `lib/zone/`) — generic organizational scope with no
 *   spatial topology; sits as an inheritance node only.
 * - `Clade` (in `lib/species/`) — taxonomic scope (kingdoms, sub-clades).
 *   Members are Species, not Locations; extends `Zone` directly.
 *
 * Future Zone flavors (permission-grouping zones, runtime-rule scopes) layer
 * in the same way: extend `Zone`, declare their own member type. The
 * folder/leaf invariant picks them up automatically — `ZoneApi.isFolderClass`
 * checks `prototype instanceof Zone`, so any new subclass participates
 * without editing a central allow-list.
 *
 * Zones are stored as CMS templates in the `content` collection. `Stuff.zone`
 * (on the Stuff base) holds the nearest *spatial* zone reference; non-spatial
 * Zone ancestors (Clades) do NOT stamp onto `Stuff.zone` — see
 * `ZoneApi.resolveZoneForPath` and `ZoneApi.isSpatialZoneClass`.
 */

import { Idea } from '../stuff/Idea';
import { MixinApi } from '../../api/mixin';
import { ZoneApi } from '../../api/zone';
import { StuffApi } from '../../api/stuff';
import { Template } from '../stuff/Template';
import type { FieldMeta } from '../mixin';

import type { BoundaryRole } from '../security/BoundaryRole';
// `ZoneApi` is statically imported because it owns the field-walk
// orchestration (`ZoneApi.getEnclosingZone`) that `lookupAncestorField`
// delegates to. The api side breaks its end of the would-be cycle by
// lazy-loading `SpatialZone` inside `ZoneApi.isSpatialZoneClass`,
// keeping Zone safe to static-import from the api layer. See
// `api/zone.ts`'s header comment for the load-order trace.

/**
 * Abstract base for all Zone flavors. Holds the name, the
 * folder-of-templates contract (structural — `ZoneApi.isFolderClass`
 * checks `prototype instanceof Zone`), and the field-inheritance walk
 * (`lookupField` and its overridable sub-method
 * `lookupAncestorField`).
 */
export abstract class Zone extends Idea {
  /**
   * the template tree's CLASSIFICATION of a path, not anything that happens at it — and the question *am I inside a circle?* is itself a Zone field read.
   *
   * See `lib/security/BoundaryRole.ts` — this replaces a
   * hand-maintained list in `api/security.ts` /
   * `BootstrapManager`, and `lint:boundary-roles` holds the
   * `commons` census at its measured ceiling.
   */
  static boundaryRole: BoundaryRole = 'commons';

  /**
   * The one field every Zone owns: its name. ⭐ Nothing else lives here,
   * because EVERY zone flavor inherits it — a `FolderZone` (`/wiki`), a
   * `Clade` (Animalia), a `HomeZone` — and a field on this class is
   * offered in the studio for all of them. A field belongs on the
   * narrowest zone that means it:
   *
   * - **a region in space** — geography (`elevation`, `latitude`,
   *   `continentality`, `climateOffsetK`) beside the region economy and
   *   ground (`stocks`, `address`, `deposit`, …) → `SpatialZone`;
   * - **`wire`** → `WireZone`, the sandbox's namespace roots.
   *
   * The inheritance walk ({@link lookupField}) is unaffected: it reads a
   * field by NAME on each ancestor, whatever its class, so a room under a
   * `FolderZone` under a spatial region still inherits the region's height.
   */
  static fieldMeta: FieldMeta = {
    name: { persistent: true },
  };

  // ⚠ Region/spawn fields (`stocks` / `favors` / `blessingOdds`) are NOT
  // here — they live on `SpatialZone`. They arrived on this base in the
  // libations build and were moved down on review: a `FolderZone` is a
  // namespace root (`/wiki`, `/home`, `/studio`) and "how many bottles of
  // vodka stand in the wiki namespace" is not a question, but an
  // `authorable` field on this class offers it in the studio for every
  // zone in the game. Only a region IN SPACE can stock goods. The
  // inheritance walk is unaffected: `lookupField` consults ancestors, so a
  // FolderZone that does not declare them simply walks on.
  //
  // Ownership/access fields (`ownerGroup` / `accessGroups` /
  // `ownerGroupName`) were REMOVED in property phase 0a. Title now lives in
  // the gated `parcels` collection (`ParcelRegistry` / `ParcelApi`), never
  // on this editable `domain` zone template — the governing security
  // invariant. `AccessApi.can`/`canMutateZone` resolve ownership via
  // `ParcelApi.ownerOf`; the zone carries no access controls of its own.
  // `persistentFields` is intentionally empty (the inheritance walk below
  // reads dynamic fields via `lookupField`, not `persistentFields`).

  /**
   * Human-readable zone name ("Narnia Castle", "The Caves", "Animalia", …).
   */
  protected name: string = '';

  public getName(): string { return this.name; }
  public setName(value: string): void { this.name = value; }

  /**
   * Effective value of `fieldName` for this zone. Reads own value
   * first; if absent, delegates to `lookupAncestorField` (which by
   * default consults the nearest enclosing Zone, which then performs
   * its own `lookupField` — the recursion handles the deep walk).
   *
   * Returns the nearest non-null/non-undefined value, or `null` when
   * nothing in the chain defines the field. Callers compose a
   * settings-style fallback on top:
   *
   * ```ts
   * const profile =
   *   (await zone.lookupField<CelestialProfile>('celestialProfile'))
   *   ?? ShellApi.resolveSetting(host, 'world.zone.celestialProfile.default');
   * ```
   *
   * Field-read mechanism: prefer `get<PascalCase>()` (the inter-Stuff
   * contract surface), fall back to direct property access. A
   * non-existent property reads as `undefined` and is treated as
   * "not defined here, walk further."
   *
   * Per zone-architecture-slate § Inheritance walk for zone-carried
   * fields.
   */
  /**
   * ⭐ A use-grant on a parcel inside this zone was REVOKED by the estate
   * (economic bootstrap D17): the holder's tenancy ended without their
   * `unprovision` — an escheat took it. A landlord zone overrides this to
   * do what its own end-of-lease verb does (evict the furnishings, free
   * the slot); the base does nothing, because a zone with no tenancy
   * model has nothing to tidy.
   *
   * @hook Invoked by the estate's escheat after `ParcelApi.revokeUse`,
   *   once per revoked grant. Override and chain `super` if your zone
   *   composes another zone's tenancy.
   */
  public async onUseGrantRevoked(extent: string, holder: string): Promise<void> {
    void extent;
    void holder;
  }

  /** When this zone's making began, and how long it took; see {@link getStoodMs}. */
  private readonly madeAt: number = performance.now();
  private stoodMs: number | null = null;

  /** Where the zone this one is filed under is filed; `null` at the root; unset until asked. */
  private above: string | null | undefined = undefined;

  /**
   * ⭐⭐ **Every zone above this one, standing** — its parent, and so on up to
   * the root (the owner, 2026-12-31: a place's zone loads eagerly, and its
   * zone's parent zone). Waited for before anything made in this zone is:
   * `StuffApi.singleton` waits as the zone is stood, and
   * `ZoneApi.resolveZoneForPath` as it is found, for a copy a warren minted
   * and for a zone whose parent has been let go since.
   *
   * It waits for zones found by where they are filed and for nothing else,
   * and no zone's making waits for what it stages, so every wait ends.
   * ⚠ A zone written in between two that stand is found the next time the
   * one below asks above itself for a field.
   */
  public async standChain(): Promise<void> {
    this.stoodMs ??= performance.now() - this.madeAt;
    if (this.above === null) return;
    const standing = this.above === undefined ? undefined : StuffApi.findByIdentityPath<Zone>(this.above)[0];
    await (standing ?? (await this.standAbove()))?.standChain();
  }

  /** The zone this one is filed under, stood and noted. A walk of the rows above, so it is always the one there now. */
  private async standAbove(): Promise<Zone | null> {
    const parent = await ZoneApi.getEnclosingZone(this);
    this.above = parent === null ? null : (parent.getIdentityPath() ?? parent.getTemplatePath());
    return parent;
  }

  /** How long this zone took to make, in milliseconds, the zones above it not counted; `null` while it is made. */
  public getStoodMs(): number | null {
    return this.stoodMs;
  }

  public async lookupField<T>(fieldName: string): Promise<T | null> {
    const own = readField<T>(this, fieldName);
    if (own != null) return own;
    return this.lookupAncestorField<T>(fieldName);
  }

  /**
   * Override point for ancestor-walking behavior. Default: delegate
   * to the nearest enclosing Zone's `lookupField`, letting the
   * recursion carry the walk upward.
   *
   * **Subclasses can intercept here** to alter or root the walk:
   *
   * ```ts
   * class RootedZone extends Zone {
   *   // Inheritance barrier: this zone's own defaults are
   *   // authoritative; ancestor values do not flow through.
   *   override async lookupAncestorField<T>(_field: string): Promise<T | null> {
   *     return null;
   *   }
   * }
   * ```
   *
   * Or to consult a custom ancestor (e.g., a zone that inherits from
   * a sibling template rather than its template parent).
   *
   * The default impl delegates to `ZoneApi.getEnclosingZone(this)` —
   * that's the orchestration step (template-path walk, folder-class
   * predicate, singleton resolution) and it lives in api. The
   * polymorphic decision (what counts as "ancestor" for *this* zone)
   * lives here.
   */
  public async lookupAncestorField<T>(fieldName: string): Promise<T | null> {
    const parent = await this.standAbove();
    return parent ? parent.lookupField<T>(fieldName) : null;
  }

  /**
   * ⭐ The SYNCHRONOUS sibling of {@link lookupField} — the same walk over
   * the zones that are RESIDENT, for a reader that cannot wait (the
   * horizon the MQL seed resolves). A zone holding rooms that are resident
   * is itself resident, and so are the zones above it that anything has
   * read; an ancestor nobody has stood up answers nothing here.
   *
   * @hook Override {@link peekAncestorField} alongside
   *   {@link lookupAncestorField} if this zone bars or redirects the walk.
   */
  public peekField<T>(fieldName: string): T | null {
    const own = readField<T>(this, fieldName);
    if (own != null) return own;
    return this.peekAncestorField<T>(fieldName);
  }

  /** The sync ancestor step: the nearest RESIDENT enclosing zone's {@link peekField}. */
  public peekAncestorField<T>(fieldName: string): T | null {
    // Where the zone is FILED (zone-instancing D2): a copy's identity, an
    // authored zone's row — the live index is keyed the same way.
    const ownPath = this.getIdentityPath() ?? this.getTemplatePath();
    if (!ownPath) return null;
    for (const ancestor of Template.ancestorPaths(ownPath)) {
      const z = StuffApi.findByTemplatePath<Zone>(ancestor);
      if (z instanceof Zone) return z.peekField<T>(fieldName);
    }
    return null;
  }
}

/**
 * Read `fieldName` on a zone instance. Prefers the inter-Stuff
 * contract surface (`get<PascalCase>()`); falls back to direct
 * property access. Returns `null` for missing / null / undefined
 * values; non-null returns are passed through unchanged.
 */
function readField<T>(zone: Zone, fieldName: string): T | null {
  if (fieldName.length === 0) return null;
  const getterName = 'get' + MixinApi.pascalCase(fieldName);
  const indexable = zone as unknown as Record<string, unknown>;
  const getter = indexable[getterName];
  if (typeof getter === 'function') {
    const value = (getter as () => unknown).call(zone);
    return value == null ? null : (value as T);
  }
  const value = indexable[fieldName];
  return value == null ? null : (value as T);
}
