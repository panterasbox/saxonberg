/**
 * AddressApi — thin facade over the `AddressRegistry` singleton.
 *
 * The caller-facing surface for the addressing substrate: a rooted,
 * named address namespace (independent of `templatePath` and zones)
 * and the upward longest-prefix resolve-walk that finds the `Locality`
 * covering a place. Every method delegates through the hot-reloadable
 * {@link AddressLogic} singleton at `/platform/idea/api/address` to the Registry;
 * the Registry's methods are gated `FromTemplate('/platform/idea/api/address')`
 * so only the addressing subsystem can reach them.
 *
 * **The seam weather consumes.** {@link AddressApi.resolveLocalityFor}
 * returns the nearest covering Locality or `null` — and `null` is the
 * normal "global field" result for a consumer (a place outside any
 * Locality has global weather). The full walk is async (the
 * zone-fallthrough step awaits `Zone.lookupField`), but
 * {@link AddressApi.coveringLocalityOf} is a sync longest-prefix
 * fast-path: a consumer resolves the address string once (cached on
 * its own read path) then does covering lookups synchronously.
 */

import type { ApiNeed } from './security';
import { StuffApi } from './stuff';
import { TemplatePaths } from '../lib/paths';
import { HotReloadApi } from './hot-reload';
import type { Stuff } from '../lib/stuff/Stuff';
import type Locality from '../platform/idea/Locality';
import { AddressLogic } from '../platform/idea/api/AddressLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';

const LOGIC_PATH = '/platform/idea/api/address';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/AddressLogic', import.meta.url),
);

/** Resolve the HMR-able AddressLogic singleton (sync). */
function logic(): AddressLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'AddressLogic',
      ) as typeof AddressLogic | null) ?? AddressLogic)(),
  );
}

/** Which resolve step supplied the address string. */
export type AddressSource =
  | 'declared'
  | 'inherited-containment'
  | 'zone'
  | 'none';

/** The result of a scope → Locality resolution. */
export interface AddressResolution {
  /** The most-specific covering Locality, or `null` (global / no cover). */
  locality: Locality | null;
  /** The resolved address string that was matched, or `null` when none. */
  address: string | null;
  /** Which step supplied `address`; `'none'` when nothing did. */
  source: AddressSource;
}

/** Provenance bundle for `trace address`. Superset of the resolution. */
export interface AddressTrace extends AddressResolution {
  /** templatePaths walked containment-outward (innermost → outermost). */
  ancestorChain: string[];
  /** The path of the host (or zone) that supplied the address, if any. */
  sourcePath: string | null;
  /**
   * The covering Localities from most- to least-specific (the winner
   * plus its ancestors). Empty when no Locality covers; the head, when
   * present, equals `locality`.
   */
  coverageChain: { address: string; templatePath: string }[];
}

export class AddressApi {
  /**
   * ⭐ What this Api's reads stand on — stood ONCE at boot with every Api's
   * needs (`AppBootstrap`, load-on-use W10), so no caller ever readies it.
   */
  static readonly needs: readonly ApiNeed[] = [TemplatePaths.addressRegistry];

  /**
   * The load-bearing read. Returns the most-specific Locality covering
   * `scope`'s resolved address, or `null` (global). Never throws; the
   * resolve chain is containment-outward → zone fallthrough →
   * longest-prefix → null. Async because the zone step awaits
   * `Zone.lookupField`.
   */
  public static async resolveLocalityFor(
    scope: Stuff,
  ): Promise<Locality | null> {
    return logic().resolveLocalityFor(scope);
  }

  /** Full resolution bundle (locality + matched address + which step). */
  public static async resolveFor(
    scope: Stuff,
  ): Promise<AddressResolution> {
    return logic().resolveFor(scope);
  }

  /**
   * ⭐ The **own** treasury account of the locality covering `at`, or `null`
   * when it holds none (the realm's does not count). The sales-tax split asks
   * this: a locality with a treasury of its own takes a share of the tax on
   * sales within it. `at` is any located world object (the venue fixture, the
   * room the sale happened in).
   */
  public static async localityOwnTreasuryAccountId(
    at: Stuff,
    currency: string,
  ): Promise<string | null> {
    return logic().localityOwnTreasuryAccountId(at, currency);
  }

  /** The `trace address` provenance variant — full trace. */
  public static async traceResolveFor(
    scope: Stuff,
  ): Promise<AddressTrace> {
    return logic().traceResolveFor(scope);
  }

  /**
   * Sync longest-prefix match for an already-known address string — no
   * containment walk, no zone await. The fast-path a consumer uses
   * after resolving the address once. `null` when uncovered.
   */
  public static coveringLocalityOf(address: string): Locality | null {
    return logic().coveringLocalityOf(address);
  }

  /**
   * The covering Localities for `address` from most- to least-specific
   * (the winner plus its ancestors) — the sync sibling of
   * {@link AddressApi.coveringLocalityOf}, exposing the full chain the
   * trace already computed internally. `[]` when uncovered. First
   * consumer: the civics jurisdiction chain.
   */
  public static coverageChainOf(address: string): Locality[] {
    return logic().coverageChainOf(address);
  }

  /**
   * ⭐ The most specific covering Locality that has a point on the chart
   * (geography build) — where a room with no point of its own stands.
   * Walks {@link AddressApi.coverageChainOf} from the finest outward; `null`
   * when nothing over `address` is on the chart (a test world). Sync.
   */
  public static positionedLocalityOf(address: string | null): Locality | null {
    return logic().positionedLocalityOf(address);
  }

  /** The Locality claiming exactly `address`, or `null`. Exact-match. */
  public static findByAddress(address: string): Locality | null {
    return logic().findByAddress(address);
  }

  /**
   * ⭐⭐ **The one way a player names a place**, as a durable path:
   * `here` → a Locality by ADDRESS → something reachable → a Locality by
   * NAME → a literal path. `''` when nothing answers. (The address is asked
   * before the pointing walk since paths W11: a nested address —
   * `saxonberg/b-street` — is not MQL, and the walk refused it as a parse
   * error.)
   *
   * ⚠⚠ It lives here because it was living in two places and they had
   * already drifted. `job post` resolved `here`-or-reachable-or-path;
   * `ship` resolved reachable-or-path — and since a shipment's
   * destination is BY DEFINITION out of reach, that left a template
   * path as the only working form and made both of `ship`'s own help
   * examples lies. Two implementations of one question, one of them
   * quietly wrong, is the same shape as the bug that had a keeper
   * reading a bottle's vessel kind as its par category.
   *
   * ⭐ A Locality is the right unit for somewhere you cannot see: every
   * Locality is resident (the registry eagerly clones the roster at
   * boot), while an arbitrary ROOM may not be — and a bill of lading
   * names a consignee place, not a room, anyway.
   */
  public static async resolvePlace(
    raw: string,
    giver: Stuff,
    herePath = '',
  ): Promise<string> {
    // Async so the gate awaits `needs` — a place by its name or address is
    // found in the index, which builds on its first question (load-on-use W5).
    return logic().resolvePlace(raw, giver, herePath);
  }

  /**
   * The Locality known by `name`, case-insensitively — *"which place is
   * called Rejection"*.
   *
   * ⭐ The player-facing sibling of {@link AddressApi.findByAddress}: an
   * address is how the engine files a place, a NAME is how somebody
   * asks for one. A verb that takes a destination out of earshot (a
   * bill of lading's consignee, a carriage order) has no other honest
   * way to let a player say where — MQL only reaches what is reachable,
   * and a template path is not something anybody says out loud.
   */
  public static findLocalityByName(name: string): Locality | null {
    return logic().findLocalityByName(name);
  }

  /** Resolve a Locality singleton by its templatePath (HMR-safe). */
  public static findByPath(path: string): Locality | null {
    return logic().findByPath(path);
  }

  /** Index a Locality's claimed prefix (Locality self-registration). */
  public static registerLocality(locality: Locality): void {
    logic().registerLocality(locality);
  }

  /** Remove a Locality from the index (onDestruct / HMR). */
  public static deregisterLocality(locality: Locality): void {
    logic().deregisterLocality(locality);
  }

  /** Drop + rebuild the coverage index from the Locality roster. */
  public static async rebuildCoverageIndex(): Promise<void> {
    return logic().rebuildCoverageIndex();
  }

  /**
   * HMR seam: drop the cached Registry pointer so the next call
   * re-resolves. Registry state itself is unaffected.
   * @internal
   */
  /**
   * ⭐ Is `streetPath` being lit by `localityPath`'s money tonight?
   *
   * Sync, because the light walk is: a street's contribution to a room's
   * flux is read on every `look`, and it cannot afford an address walk.
   * The street resolved its covering locality ONCE at `onCreate`
   * and carries the path.
   */
  public static isStreetLitTonight(
    localityPath: string | null,
    streetPath: string
  ): boolean {
    return logic().isStreetLitTonight(localityPath, streetPath);
  }

  /**
   * ⭐⭐ **Settle every extent's street lighting for tonight** — the
   * `civic:lighting` schedule's callback, armed at sunset.
   *
   * Iteration only: the DECISION and the money are each extent's own
   * (`Locality.settleStreetLighting`), which is the verbs-on-objects
   * line. This walks the localities and nothing more.
   */
  public static async settleStreetLighting(nowS: number): Promise<void> {
    return logic().settleStreetLighting(nowS);
  }

  public static _resetRegistryRefForReload(): void {
    logic()._resetRegistryRefForReload();
  }
}

SecurityApi.decorateApiClass(AddressApi);
