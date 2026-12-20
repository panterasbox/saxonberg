// AddressLogic — the hot-reloadable logic singleton behind AddressApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { GrammarApi } from '../../../api/grammar';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { DocumentNotResidentError } from '../../../lib/errors';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { Mixins } from '../../../lib/mixin';
import { MqlApi } from '../../../api/mql';
import { TemplatePaths } from '../../../lib/paths';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Addressable } from '../../../lib/address/Addressable';
import Locality from '../Locality';
import type AddressRegistry from '../registry/AddressRegistry';
import type {
  AddressResolution,
  AddressTrace,
  AddressSource,
} from '../../../api/address';

const REGISTRY_PATH = TemplatePaths.addressRegistry;

const AddressApiCallers = SecurityPolicies.FromModule('/api/address#AddressApi',
);

const CONTAINMENT_DEPTH_CAP = 32;

/**
 * Step one container outward, mirroring `BiomeLogic.stepOutward`
 * verbatim so the addressing containment walk stays identical to the
 * biome one. Stops at the first non-Containable / uncontained host.
 */
function stepOutward(cursor: Stuff): Stuff | null {
  if (!MixinApi.isContainable(cursor)) return null;
  const next = cursor.getContainer();
  if (next === null) return null;
  if (!MixinApi.isContainer(next)) return null;
  return next;
}

/**
 * The first two steps of the resolve chain — find the address string
 * for `scope`: walk containment-outward to the nearest ancestor that
 * declares an `_address`, else fall through to the outermost
 * Location's spatial zone (`Zone.lookupField('_address')`). Returns
 * `{ address: null }` when no address is declared or inherited
 * anywhere. The one `await` in the model is the zone step.
 */
async function resolveAddressString(scope: Stuff): Promise<{
  address: string | null;
  source: AddressSource;
  sourcePath: string | null;
  ancestorChain: string[];
}> {
  const ancestorChain: string[] = [];
  let cursor: Stuff | null = scope;
  let outermost: Stuff = scope;
  let isInnermost = true;
  let depth = CONTAINMENT_DEPTH_CAP;

  // Step 1 — containment-outward to the nearest declared address.
  while (cursor !== null && depth-- > 0) {
    outermost = cursor;
    const cursorPath = (cursor as Stuff).getTemplatePath?.() ?? null;
    if (cursorPath !== null) ancestorChain.push(cursorPath);

    if (MixinApi.isAddressable(cursor)) {
      const declared = (cursor as Stuff & Addressable).getAddress();
      if (declared !== null && declared.length > 0) {
        return {
          address: declared,
          source: isInnermost ? 'declared' : 'inherited-containment',
          sourcePath: cursorPath,
          ancestorChain,
        };
      }
    }

    const next = stepOutward(cursor);
    if (next === null) break;
    cursor = next;
    isInnermost = false;
  }

  // Step 2 — spatial-zone fallthrough (the one await).
  const zone = outermost.getZone();
  if (zone !== null) {
    const zoned = await zone.lookupField<string>('_address');
    if (zoned !== null && zoned !== undefined) {
      return {
        address: zoned,
        source: 'zone',
        sourcePath: zone.getTemplatePath(),
        ancestorChain,
      };
    }
  }

  return { address: null, source: 'none', sourcePath: null, ancestorChain };
}

/**
 * Resolve the Registry without forcing a clone. Module-level cache
 * mirrors the access pattern — it survives the logic singleton's
 * `dest`/recreate and is cleared by the reload seam. `null` before the
 * index is built: only the write doors (a locality registering itself)
 * may treat that as nothing to do — the rebuild picks the locality up.
 */
let registryRef: AddressRegistry | null = null;
function lookupRegistry(): AddressRegistry | null {
  if (registryRef) return registryRef;
  const reg = StuffApi.findByTemplatePath<AddressRegistry>(REGISTRY_PATH);
  if (reg) registryRef = reg;
  return reg ?? null;
}

/**
 * ⭐ The index every READ asks (load-on-use W5): it builds on the first
 * address question — `AddressApi.needs`, awaited before every async static;
 * a sync caller's parent awaits `StuffApi.ready(AddressApi)`. Read before
 * that, it throws naming the index — never "no locality covers this".
 */
function registry(): AddressRegistry {
  const reg = lookupRegistry();
  if (!reg) throw new DocumentNotResidentError('address-index', REGISTRY_PATH);
  return reg;
}

/**
 * AddressLogic — the hot-reloadable logic singleton behind
 * {@link AddressApi}.
 *
 * Lives at `/platform/idea/api/address`. Holds the resolve-chain orchestration
 * (the containment-outward + zone-fallthrough walk in
 * `resolveAddressString`, then the longest-prefix call into the
 * Registry). The durable coverage index lives on the pinned
 * `/platform/idea/registry/AddressRegistry`, whose methods admit this logic singleton
 * (`FromTemplate('/platform/idea/api/address')`). Each method here is gated
 * `FromModule('/api/address#AddressApi')`; shared logic is in
 * module-private free functions, so there are no intra-singleton
 * self-calls.
 *
 * @internal
 */
@Unshadowable
export class AddressLogic extends ApiLogic {
  /** See {@link AddressApi.resolveLocalityFor}. */
  @CallSecurity(AddressApiCallers)
  public async resolveLocalityFor(
    scope: Stuff,
  ): Promise<Locality | null> {
    const r = await resolveAddressString(scope);
    if (r.address === null) return null;
    return registry().coveringLocalityOf(r.address);
  }

  /** See {@link AddressApi.resolveFor}. */
  @CallSecurity(AddressApiCallers)
  public async resolveFor(scope: Stuff): Promise<AddressResolution> {
    const r = await resolveAddressString(scope);
    if (r.address === null) {
      return { locality: null, address: null, source: 'none' };
    }
    const locality = registry().coveringLocalityOf(r.address);
    return { locality, address: r.address, source: r.source };
  }

  /** See {@link AddressApi.traceResolveFor}. */
  @CallSecurity(AddressApiCallers)
  public async traceResolveFor(
    scope: Stuff,
  ): Promise<AddressTrace> {
    const r = await resolveAddressString(scope);
    if (r.address === null) {
      return {
        locality: null,
        address: null,
        source: 'none',
        ancestorChain: r.ancestorChain,
        sourcePath: null,
        coverageChain: [],
      };
    }
    const chain = registry().coverageChainOf(r.address);
    return {
      locality: chain[0] ?? null,
      address: r.address,
      source: r.source,
      ancestorChain: r.ancestorChain,
      sourcePath: r.sourcePath,
      coverageChain: chain.map((l) => ({
        address: l.getAddress(),
        templatePath: l.getTemplatePath() ?? '',
      })),
    };
  }

  /** See {@link AddressApi.coveringLocalityOf}. Sync fast-path. */
  @CallSecurity(AddressApiCallers)
  public coveringLocalityOf(address: string): Locality | null {
    return registry().coveringLocalityOf(address);
  }

  /** See {@link AddressApi.coverageChainOf}. Sync fast-path. */
  @CallSecurity(AddressApiCallers)
  public coverageChainOf(address: string): Locality[] {
    return registry().coverageChainOf(address);
  }

  /** See {@link AddressApi.positionedLocalityOf}. Sync. */
  @CallSecurity(AddressApiCallers)
  public positionedLocalityOf(address: string | null): Locality | null {
    if (!address) return null;
    for (const l of registry().coverageChainOf(address)) {
      if (l.getPosition() !== null) return l;
    }
    return null;
  }

  /** See {@link AddressApi.findByAddress}. Exact-match. */
  @CallSecurity(AddressApiCallers)
  public findByAddress(address: string): Locality | null {
    return registry().findByExactAddress(address);
  }

  /** See {@link AddressApi.resolvePlace}. */
  @CallSecurity(AddressApiCallers)
  public resolvePlace(raw: string, giver: Stuff, herePath: string): string {
    const trimmed = raw.trim();
    if (trimmed.length === 0) return '';
    // 1. `here` — where the asker is standing.
    if (GrammarApi.nameAmong(trimmed, [{ value: 'here', keywords: ['here'], title: 'here' }]).kind === 'one' && trimmed.split(/\s+/).length === 1) return herePath;
    // 2. A place by its address in the locality tree (`terminus/rejection`,
    // `saxonberg/b-street`) — asked BEFORE the pointing walk: a nested
    // address is not MQL, and the walk refuses it as a parse error (paths W11).
    const addressed = registry().findByExactAddress(trimmed);
    if (addressed) return addressed.getTemplatePath() ?? '';
    // 3. Something they can point at (a shed behind the desk).
    const hit = MixinApi.isCommandGiver(giver)
      ? MqlApi.resolveMany(trimmed, {
          commandGiver: giver,
          scope: '~reachable',
        }).stuff[0]
      : undefined;
    const reachable = hit?.getTemplatePath() ?? '';
    if (reachable.length > 0) return reachable;
    // 4. A place by the name it is known by — the ordinary remote case.
    const named = registry().findByName(trimmed);
    if (named) return named.getTemplatePath() ?? '';
    // 5. A durable path, for anything the four above cannot name.
    return trimmed.startsWith('/') ? trimmed : '';
  }

  /** See {@link AddressApi.findLocalityByName}. */
  @CallSecurity(AddressApiCallers)
  public findLocalityByName(name: string): Locality | null {
    return registry().findByName(name);
  }

  /** See {@link AddressApi.findByPath}. */
  @CallSecurity(AddressApiCallers)
  public findByPath(path: string): Locality | null {
    return StuffApi.findByTemplatePath<Locality>(path) ?? null;
  }

  /** See {@link AddressApi.registerLocality}. */
  @CallSecurity(AddressApiCallers)
  public registerLocality(locality: Locality): void {
    lookupRegistry()?.registerLocality(locality);
  }

  /** See {@link AddressApi.deregisterLocality}. */
  @CallSecurity(AddressApiCallers)
  public deregisterLocality(locality: Locality): void {
    lookupRegistry()?.deregisterLocality(locality);
  }

  /** See {@link AddressApi.rebuildCoverageIndex}. */
  @CallSecurity(AddressApiCallers)
  public async rebuildCoverageIndex(): Promise<void> {
    await lookupRegistry()?.rebuildCoverageIndex();
  }

  /** See {@link AddressApi.isStreetLitTonight}. */
  @CallSecurity(AddressApiCallers)
  public isStreetLitTonight(
    localityPath: string | null,
    streetPath: string
  ): boolean {
    if (localityPath === null) return false;
    const locality = StuffApi.findByTemplatePath<Locality>(localityPath);
    return locality?.isStreetLitTonight(streetPath) ?? false;
  }

  /**
   * See {@link AddressApi.settleStreetLighting}.
   *
   * ⭐ ONE registry walk for the whole realm, once per game night: every
   * scope that declares the public-lighting service, bucketed by the
   * covering locality each resolved at its own `onCreate`, and
   * sorted by the seniority its row records. Each extent is then handed
   * its own queue and makes its own decision.
   *
   * That split is the design rather than plumbing. *What does this
   * extent cover* is the address subsystem's question, and it needs a
   * registry-wide read — which is gated by name, because being handed a
   * slice of the world has to be asked for. *Which of them can I afford
   * tonight, and who gets paid* is the extent's, and needs nothing but
   * its own fields.
   */
  @CallSecurity(AddressApiCallers)
  public async settleStreetLighting(nowS: number): Promise<void> {
    const byLocality = new Map<string, Array<{ path: string; seniority: number }>>();
    for (const stuff of StuffApi.findByMixin(Mixins.PublicLighting)) {
      if (!MixinApi.isPublicLighting(stuff)) continue;
      const spec = stuff.getLighting();
      if (spec === null) continue;
      const path = stuff.getTemplatePath();
      const localityPath = stuff.getLightingLocalityPath();
      if (path === null || localityPath === null) continue;
      const bucket = byLocality.get(localityPath) ?? [];
      bucket.push({ path, seniority: stuff.getLightingSeniority() });
      byLocality.set(localityPath, bucket);
    }

    for (const [localityPath, streets] of byLocality) {
      const locality = StuffApi.findByTemplatePath<Locality>(localityPath);
      if (!locality) continue;
      if (locality.getPublicLightingFunding() === null) continue;
      streets.sort(
        (a, b) => a.seniority - b.seniority || a.path.localeCompare(b.path),
      );
      try {
        await locality.settleStreetLighting(
          nowS,
          streets.map((r) => r.path),
        );
      } catch {
        // One extent's books must never take the whole realm's evening
        // down: a locality whose supplier row is broken goes dark and
        // its streets say so.
      }
    }
  }

  /** See {@link AddressApi.localityOwnTreasuryAccountId}. */
  @CallSecurity(AddressApiCallers)
  public async localityOwnTreasuryAccountId(
    at: Stuff,
    currency: string,
  ): Promise<string | null> {
    const locality = await this.resolveLocalityFor(at);
    if (locality === null) return null;
    return locality.ownTreasuryAccountId(currency);
  }

  /** See {@link AddressApi._resetRegistryRefForReload}. */
  @CallSecurity(AddressApiCallers)
  public _resetRegistryRefForReload(): void {
    registryRef = null;
  }
}
