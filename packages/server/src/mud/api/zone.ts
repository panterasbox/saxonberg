/**
 * ZoneApi — zone-shaped orchestration over the Template tree.
 *
 * Three concerns this module owns:
 *
 * 1. **`resolveZoneForPath`** — resolve a template path to its
 *    nearest *spatial* zone. Stuff stamping (the `Stuff.zone` field)
 *    walks ancestor paths nearest-first, picking the first ancestor
 *    whose `class:` resolves to a `SpatialZone` subclass. Non-spatial
 *    Zone subclasses (Clade, future taxonomic / permission scopes)
 *    are skipped — they're folders for the template-tree invariant,
 *    but never become a `Stuff.zone`. ⭐ At each ancestor a LIVE COPY
 *    filed at that identity (a `MintedZone` its warren stood up — a
 *    house, a ship's decks) wins over the row (zone-instancing D2).
 *
 *    **`zonePathFor`** is the same walk answering the zone's PATH: for a
 *    question about where a path lies, which must make nothing.
 *
 * 2. **`getEnclosingZone`** — nearest Zone ancestor of where a zone
 *    instance is FILED (its identity; an authored zone's is its row),
 *    so a copy inherits from where it stands. The orchestration step that
 *    `Zone.lookupAncestorField` (the polymorphic field-inheritance
 *    walk in `lib/zone/Zone.ts`) delegates to.
 *
 * 3. **`isFolderClass` / `isSpatialZoneClass`** — structural
 *    predicates that load a class by path and check
 *    `prototype instanceof Zone` (or `instanceof SpatialZone`).
 *    Content devs add folder/spatial-zone classes by extending
 *    those bases — no central allow-list to edit.
 *
 * Thin, security-gated forwarding shell: the logic (and the
 * structural-check caches) live in the hot-reloadable {@link ZoneLogic}
 * singleton at `/platform/idea/api/zone`, reached synchronously via
 * `StuffApi.singletonSync`. `dest /platform/idea/api/zone` reloads it.
 */

import { StuffApi } from './stuff';
import type { Zone } from '../lib/zone/Zone';
import type { Stuff } from '../lib/stuff/Stuff';
import type { SpatialZone } from '../lib/zone/SpatialZone';
import type { ClimateSite } from '../lib/weather/WeatherType';
import { HotReloadApi } from './hot-reload';
import { ZoneLogic } from '../platform/idea/api/ZoneLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';

const LOGIC_PATH = '/platform/idea/api/zone';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/ZoneLogic', import.meta.url)
);

/** Resolve the HMR-able ZoneLogic singleton (sync). */
function logic(): ZoneLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'ZoneLogic'
      ) as typeof ZoneLogic | null) ?? ZoneLogic)()
  );
}

export class ZoneApi {
  /**
   * Does the class at `classPath` extend `Zone`? Folder classes (the
   * folder/leaf invariant's "may have descendants" set) are exactly
   * the Zone subclasses; this predicate is what `Template.findByPath`
   * and `TemplateApi.validateFolderLeaf*` consult.
   *
   * Result is cached per classPath. Returns `false` when the class
   * fails to import or has no prototype chain (e.g. a typoed path) —
   * the caller's path validation surfaces those errors separately.
   */
  public static async isFolderClass(classPath: string): Promise<boolean> {
    return logic().isFolderClass(classPath);
  }

  /**
   * Does the class at `classPath` extend `SpatialZone`? The strict
   * subset of folder classes that stamp `Stuff.zone`. Non-spatial
   * Zones (Clade) return `false` here even though `isFolderClass`
   * returns `true` for them.
   */
  public static async isSpatialZoneClass(classPath: string): Promise<boolean> {
    return logic().isSpatialZoneClass(classPath);
  }

  /**
   * Nearest Zone ancestor of where `zone` is FILED — its identity path,
   * which for an authored zone is its row and for a copy is the identity
   * its warren minted it under (a lot's extent, `<kind row>/<serial>`) —
   * or `null` at universe-root (or when `zone` has no `templatePath`, e.g., a
   * fixture built via `makeStuff` without a path stamp). Skips
   * non-Zone path segments. Lazy-clones the ancestor via
   * `StuffApi.singleton` (cache-or-clone; subsequent calls are O(1)).
   *
   * The orchestration step `Zone.lookupAncestorField` (the
   * polymorphic field-inheritance hook in `lib/zone/Zone.ts`)
   * delegates to this helper. Lives here, not on Zone, because the
   * walk is pure plumbing — no override seam needed, no Stuff
   * subclass should reshape it.
   */
  public static async getEnclosingZone(zone: Zone): Promise<Zone | null> {
    return logic().getEnclosingZone(zone);
  }

  /**
   * **Meters above sea level at a place** — the watershed's one input,
   * resolved through the zone chain with an authored value anywhere in
   * the chain winning over anything above it. `null` when nothing in the
   * chain declares one.
   *
   * Walks OUT to the outermost container before reading a zone: the zone
   * stamped on an object comes from its own *template* path (a garden
   * bed's names the farming trade's zone), and only the enclosing
   * place's zone knows where the thing is standing.
   *
   * ⚠ **`coords.z` does not contribute.** `z` is which floor of a
   * building you are on, measured in zone cells; hydrology reads the
   * zone, so a third-floor flat and the lobby are the same point on the
   * watershed. A stairwell is not a waterfall. Terrain variation inside
   * a district comes from zoning finer.
   *
   * Async (the ancestor walk), and deliberately never on a hot path —
   * every runtime consumer compiles it into an ordinal or a fixed Δh in
   * a context that is already asynchronous (plan § P0).
   *
   * See [docs/subsystems/watershed.md].
   */
  public static async elevationFor(
    scope: Stuff,
  ): Promise<number | null> {
    return logic().elevationFor(scope);
  }

  /**
   * **Where a place is on the world, as the climate reads it** — its
   * latitude, elevation, continentality and climate offset, each resolved
   * through the zone chain exactly as {@link elevationFor} resolves
   * elevation (an authored value anywhere wins over anything above it),
   * with the realm default (`DEFAULT_CLIMATE_SITE`) for any lever nothing
   * declares. Never `null`: a place with no zone is at the default site.
   *
   * Async (the ancestor walk). The sync readers hold it in a per-place
   * memo (`AtmosphericMixin.climateSite()`).
   *
   * See [docs/subsystems/weather.md].
   */
  public static async climateSiteFor(
    scope: Stuff,
  ): Promise<ClimateSite> {
    return logic().climateSiteFor(scope);
  }

  /**
   * Test seam: clear the structural-check caches. Production code
   * never invalidates — the prototype chain of a class is stable —
   * but tests that mock dynamic imports want fresh lookups per case.
   * @internal
   */
  public static _clearClassCaches(): void {
    logic()._clearClassCaches();
  }

  /**
   * Resolve the nearest *spatial* zone for a template path.
   *
   * Walks ancestor paths from nearest to root; returns the live copy
   * filed at the first ancestor that has one (a `MintedZone` its warren
   * stood up), else the singleton SpatialZone at the first ancestor
   * whose template's class extends `SpatialZone`. Non-spatial zone ancestors (Clades, future
   * permission/rule scopes) are skipped — they're folders for the
   * template-tree invariant, but not the spatial zone for the
   * descendant.
   *
   * Returns `null` when:
   *   - The template at `templatePath` is itself a spatial Zone, or a
   *     live copy is filed there (a zone isn't inside itself).
   *   - No ancestor resolves to a spatial Zone template.
   *
   * Calls `StuffApi.singleton(ancestor)` so the second resolution for
   * the same zone path is an O(1) cache hit; first resolution clones.
   * ⭐ Every zone above the answer stands too, up to the root, by the time it
   * is given (`Zone.standChain`): a place stands with its whole chain.
   *
   * @param templatePath - e.g. `/narnia/castle/foyer`
   */
  public static async resolveZoneForPath(
    templatePath: string
  ): Promise<SpatialZone | null> {
    return logic().resolveZoneForPath(templatePath);
  }

  /**
   * ⭐ The PATH of the nearest spatial zone over `path` — {@link
   * resolveZoneForPath}'s walk and its answers (a live copy's is the
   * identity it is filed under), with no zone made. For a reader that asks
   * where a path lies: which zone a way leads into, which zone a row's
   * place is drawn in. Derived per call from the ancestor rows. Anyone's
   * to ask: it is the path tree's own shape, and it answers no instance.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static async zonePathFor(path: string): Promise<string | null> {
    return logic().zonePathFor(path);
  }

  /**
   * Resolve the nearest *enclosing* zone for a template path —
   * **any** Zone subclass, spatial or not.
   *
   * The sister of {@link resolveZoneForPath}: same nearest-first
   * ancestor walk, but keyed on `isFolderClass` rather than
   * `isSpatialZoneClass`, and it returns the path's OWN zone when the
   * path is itself a zone (a namespace root does classify itself).
   *
   * Reach for this when the question is about an inherited
   * *classification* field rather than about spatial geometry — the
   * motivating reader is wire-ness (`zone.lookupField('wire')`), which
   * is rooted at `/home` and `/studio`. Both are non-spatial
   * `HomeZone`/`StudioZone`, so `resolveZoneForPath` skips them and
   * answers `null` — which silently reads as "not wire" and sends
   * quarantined code down the governed path.
   */
  public static async resolveEnclosingZoneForPath(
    templatePath: string
  ): Promise<Zone | null> {
    return logic().resolveEnclosingZoneForPath(templatePath);
  }
}

SecurityApi.decorateApiClass(ZoneApi);
