/**
 * AddressRegistry — singleton Idea holding the addressing coverage
 * index. Lives at `/platform/idea/registry/AddressRegistry`, sibling to `AccessRegistry`
 * and the other singleton registries under `obj/`.
 *
 * The durable state is a `PathTrie<Locality>` keyed by each Locality's
 * claimed address prefix — its path below `/address` (paths W11, D15: the
 * locality tree is the template tree's `/address` root, so a locality is
 * indexed BY ITS PATH). A PLACE's address is still its own string, so the
 * trie is the way to answer "which Locality covers this address?" by
 * longest-prefix match without walking the tree per read. The index lives on
 * this registry Stuff (not the stateless logic
 * singleton) so it survives a reload of `api/address.ts`; a reload of
 * this file re-clones the Registry and `onCreate` rebuilds the
 * index idempotently.
 *
 * Every public method is gated `FromTemplate('/platform/idea/api/address')` — the
 * `AddressLogic` singleton is the only legitimate caller. The thin
 * `AddressApi` facade forwards through `AddressLogic`; external code
 * that grabs this Stuff via `StuffApi.findByTemplatePath` gets a
 * reference but `SecurityError` on any method call.
 *
 * **Eager roster clone.** Leaf Ideas are cloned lazily, so a Locality's
 * self-registration hook only fires once something clones it.
 * `onCreate` therefore eagerly clones every Locality template under
 * `/address` (`TemplatePathPrefixes.address`) to populate the index even for never-accessed
 * Localities — a v1 simplification (trivial for the demonstrative
 * roster; a future delivery build with hundreds of Localities may want
 * an incremental scheme). `PathTrie.insert` is idempotent, so the
 * eager insert and a Locality's own self-registration converge.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { SecurityApi } from '../../../api/security';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { NameIndex } from '../../../lib/collections/NameIndex';
import { PathTrie } from '../../../lib/collections/PathTrie';
import { StuffApi } from '../../../api/stuff';
import { Template } from '../../../lib/stuff/Template';
import { TemplatePathPrefixes } from '../../../lib/paths';
import type Locality from '../Locality';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
const AddressRegistryBase = Idea;

/** Only the AddressLogic singleton at `/platform/idea/api/address` may call in. */
const AddressLogicCaller = SecurityPolicies.FromTemplate('/platform/idea/api/address');

/** The locality tree's root; every Locality row lives beneath it, at its address. */
const ADDRESS_ROOT = TemplatePathPrefixes.address;
/**
 * The Locality class MODULE path — the filter for the roster walk.
 *
 * Stated outright rather than derived from `ADDRESS_PREFIX`. The two
 * coincided while the class and its template family shared a directory
 * (`/lib/address/Locality` was both), so `${prefix}Locality` read as
 * clever rather than as a bug. After the lib/obj taxonomy move the
 * class is flat at `/platform/idea/Locality` while the family root is
 * the roster prefix, and the derivation silently produced
 * `…/Locality/Locality` — a class nothing has, so the roster walk
 * matched nothing and every address resolved to its fallback.
 */
const LOCALITY_CLASS = '/platform/idea/Locality';

export default class AddressRegistry extends AddressRegistryBase {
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
   * Coverage index: claimed-address-prefix → Locality. A PathTrie
   * because addresses are path-shaped and longest-prefix is exactly
   * the nearest-ancestor query the resolve-walk needs.
   */
  private coverage = new PathTrie<Locality>();

  /**
   * ⭐ Name → Locality, lowercased. The coverage trie answers *"who
   * covers this address"*; this answers *"which place is called
   * Rejection"*, which is the question a PLAYER asks — and the only one
   * that lets a verb take a place by the name it is known by rather
   * than by a path nobody says out loud.
   *
   * ⚠⚠ **Names collide and the tie is broken deliberately.** Two shipped
   * Localities are called *Terminus* — the municipality (`terminus`) and
   * the city proper (`terminus/city`) — so a plain `Map` would let
   * whichever indexed last win, silently and differently on every boot.
   * The BROADER place wins (shortest claimed address), because somebody
   * naming a place they are not standing in means the big one: a bill
   * consigned "to Terminus" means the town, not one district of it.
   */
  private named = new NameIndex<Locality>(
    (a, b) => a.getAddress().length - b.getAddress().length || a.getAddress().localeCompare(b.getAddress()),
  );

  /** Keep `locality` to be named (naming overhaul D-C5: by the one rule). */
  private indexName(locality: Locality): void {
    const name = locality.getName();
    if (name.trim().length > 0) this.named.set({ value: locality, keywords: [name.toLowerCase()], title: name });
    else this.named.drop(locality);
  }

  public override async onCreate(_context?: unknown): Promise<void> {
    await this.rebuildIndex();
  }

  /**
   * Insert a Locality's claimed prefix into the index, and its name. Called
   * when a Locality clones (self-registration) and when a standing one is
   * renamed: it answers to the new name and no longer to the old.
   */
  @CallSecurity(AddressLogicCaller)
  public registerLocality(locality: Locality): void {
    // Sandbox needs-a-guard (docs/subsystems/sandbox.md): field-visible
    // shared state; denied under circle scope with a receipt.
    SecurityApi.assertFieldMutation(this, 'registerLocality');
    const addr = locality.getAddress();
    if (addr.length > 0) this.coverage.insert(addr, locality);
    this.indexName(locality);
  }

  /** Remove a Locality from the index (onDestruct / HMR re-clone). */
  @CallSecurity(AddressLogicCaller)
  public deregisterLocality(locality: Locality): void {
    const addr = locality.getAddress();
    if (addr.length > 0) this.coverage.remove(addr, locality);
    this.named.drop(locality);
  }

  /** Drop + rebuild the index from the cloned Locality roster. */
  @CallSecurity(AddressLogicCaller)
  public async rebuildCoverageIndex(): Promise<void> {
    await this.rebuildIndex();
  }

  /**
   * The most-specific Locality whose claimed prefix is an ancestor (or
   * equal) of `address`, or `null` when none covers. Sync — a pure
   * trie walk. One Locality per prefix in v1 (a duplicate claim is an
   * authoring error; the first wins).
   */
  @CallSecurity(AddressLogicCaller)
  public coveringLocalityOf(address: string): Locality | null {
    return this.coverage.longestPrefix(address)[0] ?? null;
  }

  /**
   * The full most-→least-specific chain of covering Localities (the
   * winner plus its ancestors), for `trace address` provenance.
   * Empty when no Locality covers.
   */
  @CallSecurity(AddressLogicCaller)
  public coverageChainOf(address: string): Locality[] {
    const chain: Locality[] = [];
    let probe: string | null = address;
    while (probe !== null && probe.length > 0) {
      const matched = this.coverage.longestPrefixPath(probe);
      if (matched === null) break;
      const hit = this.coverage.longestPrefix(probe)[0];
      if (hit) chain.push(hit);
      const cut = matched.lastIndexOf('/');
      probe = cut > 0 ? matched.slice(0, cut) : null;
    }
    return chain;
  }

  /** The Locality claiming exactly `address`, or `null`. Exact-match,
   *  not nearest-ancestor. */
  @CallSecurity(AddressLogicCaller)
  public findByExactAddress(address: string): Locality | null {
    return this.coverage.exact(address)[0] ?? null;
  }

  /**
   * The Locality a name names, by the one rule (naming overhaul D-C5), or
   * `null`. A shared name is a tie broken toward the BROADER place
   * (shortest claimed address — see above), then the address.
   */
  @CallSecurity(AddressLogicCaller)
  public findByName(name: string): Locality | null {
    const answer = this.named.named(name);
    return answer.kind === 'one' ? answer.one : answer.kind === 'tie' ? answer.tie[0]! : null;
  }

  /**
   * Eagerly clone every Locality template under `/address` and index its
   * claimed prefix (its path below the root). Ungated private — `onCreate` and the
   * gated `rebuildCoverageIndex` both route here.
   */
  private async rebuildIndex(): Promise<void> {
    this.coverage.clear();
    this.named.replaceWith([]);
    const templates = await Template.findDescendants(ADDRESS_ROOT);
    for (const t of templates) {
      if (t.abstract === true || t.class !== LOCALITY_CLASS) continue; // a kind is never stood up (idea-rows D2.1)
      const loc = await StuffApi.singleton<Locality>(t.path);
      const addr = loc.getAddress();
      if (addr.length > 0) this.coverage.insert(addr, loc);
      this.indexName(loc);
    }
  }
}
