/**
 * AccessRegistry — singleton Idea holding the access-substrate state
 * and behavior. Lives at `/platform/idea/registry/AccessRegistry`, sibling to
 * `GroupRegistry`, `SoulCatalogue`, and the other singleton catalogues
 * under `obj/`. The thin `AccessApi` facade at `api/access.ts` is the
 * only legitimate caller — every public method on this class carries
 * `@CallSecurity(FromModule('/api/access#AccessApi'))` so the
 * security gate denies any other module's call. External code that
 * grabs the Registry instance via `StuffApi.findByTemplatePath` gets a
 * reference but `SecurityError` thrown on any method call.
 *
 * The narrow-entry pattern is applied here too: state has one home
 * (this Stuff), one calling surface (`AccessApi`), and one
 * structurally-enforced path between them.
 *
 * `onCreate` runs idempotent bootstrap seeding: mint the two
 * axis groups (`'wizards'`, `'archwizards'`) if absent. (The streamer axis
 * retired with stream arrival D15; a `streamers` group left in a store is
 * read by nothing.)
 * There is no `core` group (content-packs wave 3): title is the packs'
 * `requires`, and an untitled path is nobody's. Caches
 * (cached GroupRefs, the axis playerId Sets) warm
 * lazily on first read and live as instance fields — reload of
 * `api/access.ts` doesn't affect them; reload of this file re-clones
 * the Registry per HotReloadApi's pattern (state resets and
 * `onCreate` re-runs idempotently).
 */

import { Idea } from '../../../lib/stuff/Idea';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { GroupApi } from '../../../api/group';
import { ZoneApi } from '../../../api/zone';
import { StuffApi } from '../../../api/stuff';
import { ParcelApi } from '../../../api/parcel';
import type { TreeAction } from '../../../api/access';
import { CompactApi } from '../../../api/compact';
import { EmploymentApi } from '../../../api/employment';
import { MixinApi } from '../../../api/mixin';
import { DiagnosticApi } from '../../../api/diagnostics';
import { Collections } from '../../../lib/persistence/Collections';
import { Template } from '../../../lib/stuff/Template';
import type { ParcelOwner } from '../../../lib/parcel/ParcelRecord';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { Zone } from '../../../lib/zone/Zone';
import FolderZone from '../zone/FolderZone';
import Avatar from '../../../lib/character/Avatar';
import { PlayerApi } from '../../../api/player';
import { DocumentApi } from '../../../api/document';
import { TrackedIndex } from '../../../lib/collections/TrackedIndex';
import { PathTrie } from '../../../lib/collections/PathTrie';
import { ExecutionContextApi } from '../../../api/execution-context';
import { EventApi } from '../../../api/event';
import { Events } from '../../../lib/events';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
/**
 * The one office that carries code trust. Named here rather than
 * imported from the governance vocabulary so this module keeps its
 * existing import surface; the key is asserted against the office rows (`CompactApi.office`)
 * by the test beside it, so a rename cannot leave this pointing at
 * nothing.
 */
const PRIME_MINISTER = 'prime-minister';

/**
 * ⭐ The two axis groups (paths D5, P29): documents at paths like any
 * group, but who is on them confers code trust — so only this registry
 * writes them (`wizard grant|revoke`, the deploy seed), and `GroupLogic`
 * refuses the `group` verb on these two paths whoever holds the pen.
 */
const WIZARDS_GROUP = '/platform/groups/wizards';
const ARCHWIZARDS_GROUP = '/platform/groups/archwizards';

const AccessRegistryBase = Idea;

/** Where the readers settings are filed — outside every branch they govern. */
const READERS_BRANCH = '/platform/readers';

/**
 * ⭐ One folder's own readers setting (privacy-holes D2), as the trie holds
 * it: the folder, its mode, who it allows beside the holder, and who held it
 * when it was set. Read-only once built — a change replaces the object.
 */
export interface ReadersSetting {
  readonly path: string;
  readonly mode: 'private' | 'public';
  readonly allow: readonly string[];
  readonly holder: ParcelOwner | null;
}

/** A stored `readers` document's data, read as a setting — or null when it is not one. */
function settingOf(path: string, data: Record<string, unknown>): ReadersSetting | null {
  const mode = data.mode;
  if (mode !== 'private' && mode !== 'public') return null;
  const allow = Array.isArray(data.allow)
    ? data.allow.filter((a): a is string => typeof a === 'string' && a !== '')
    : [];
  const h = data.holder as ParcelOwner | undefined;
  const holder = h && typeof h === 'object' && typeof h.kind === 'string' ? h : null;
  return Object.freeze({ path, mode, allow: Object.freeze(allow), holder });
}

// AccessApi's logic now lives in the /platform/idea/api/access logic singleton
// (the Api face is a thin forwarding shell). Admit both the face module
// and the logic singleton's template path so the Registry's methods stay
// callable only through the access subsystem.
const AccessApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/access#AccessApi'),
  SecurityPolicies.FromTemplate('/platform/idea/api/access'),
);


export default class AccessRegistry extends AccessRegistryBase {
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

  /** Set of member keys (identity paths) on the wizards group — warmed lazily, invalidated
   *  by its change listener. */
  private cachedWizardPlayerIds: ReadonlySet<string> | null = null;
  /** Cancellation handle for the wizard onChange subscription. */
  private wizardCacheCancel: (() => void) | null = null;
  /** Set of member keys (identity paths) on the archwizards group — the wizard-conferral axis.
   *  Archwizards run `wizard grant/revoke`. Warmed lazily, invalidated
   *  via the managed provider's onChange callback. Mirrors the wizard
   *  cache exactly. */
  private cachedArchwizardPlayerIds: ReadonlySet<string> | null = null;
  /** Cancellation handle for the archwizard onChange subscription. */
  private archwizardCacheCancel: (() => void) | null = null;
  /** Organization paths already diagnosed as unresolved — once-per-path. */
  private readonly reportedUnresolvedOrganizations = new Set<string>();
  /**
   * ⭐ The readers settings (privacy-holes D2), folder → its setting — the
   * `ParcelRegistry` coverage shape. Loaded whole on first use (a small
   * kind) and kept current by this registry's own writes, the only writes
   * the `readers` kind has.
   */
  private readonly readers = new PathTrie<ReadersSetting>();
  /** The settings that lie in somebody's home, under that home. */
  private readonly inHomes = new TrackedIndex<string>();
  /** The homes {@link inHomes} holds something of. */
  private readonly sharedHomes = new Set<string>();
  /** The one load of {@link readers}, in flight or done; null until asked. */
  private readersLoad: Promise<void> | null = null;

  public override async onCreate(_context?: unknown): Promise<void> {
    // Zone-ownership (lounge / Terminus) is NOT resolved here anymore.
    // Ownership moved out of the editable `domain` zone template into the
    // gated `parcels` collection (the governing security invariant); the
    // `ParcelRegistry` owns the title store + the mint-or-find group-ref
    // resolution, and `can`/`canMutateZone` consult it via `ParcelApi`.
    // This registry only seeds the tag-like groups below.
    await this.seedWizardsGroup();
    await this.seedArchwizardsGroup();
  }

  /**
   * Resource-targeted ownership check. Returns true iff `subject` holds
   * (or is a member of the group holding) the title governing the
   * resource's zone.
   *
   * Title now lives in the `parcels` registry, not the zone tree: resolve
   * the resource's zone templatePath, then `ParcelApi.ownerOf(path)` (the
   * title → self-home chain, longest-prefix over parcel extents; untitled
   * → null → nobody). Dispatch on the owner kind — a **group** owner
   * resolves to a ref and checks `GroupApi.isMember`; an **organization**
   * owner is staff-or-head; a **player** owner is an identity match.
   *
   * Action is a free string — this build does not filter ownership by
   * action. Role differentiation lives in `canMutateZone()`.
   */
  @CallSecurity(AccessApiCallers)
  public async can(
    subject: Stuff | null,
    _action: string,
    resource: Stuff | null,
  ): Promise<boolean> {
    if (subject === null) return false;
    const memberKey = this.memberKeyOf(subject);
    if (memberKey === null) return false;
    const path = this.zoneOf(resource)?.getTemplatePath() ?? '';
    if (this.outsideAgentExtent(path)) return false;
    const owner = await ParcelApi.ownerOf(path);
    // Untitled → nobody (content-packs wave 3: no state default).
    if (owner === null) return false;
    return this.subjectIsOwnerMember(subject, memberKey, owner);
  }

  /**
   * Path-targeted title check (the document store's gate, D11): the
   * covering owner via `ParcelApi.ownerOf(path)` — rung 1 a parcel, rung
   * 2 the self-home, else untitled (nobody) — then the `can()` dispatch
   * of that owner, verbatim. No zone step.
   */
  @CallSecurity(AccessApiCallers)
  public async canAtPath(
    subject: Stuff | null,
    _action: TreeAction,
    path: string,
  ): Promise<boolean> {
    if (subject === null) return false;
    if (this.outsideAgentExtent(path)) return false;
    const memberKey = this.memberKeyOf(subject);
    if (memberKey === null) return false;
    // ⭐ The self-home ROOT (controller-liquidity D9, lifted from `eval`):
    // `ParcelRecord.selfHomeOwnerOf` matches only `/home/<key>/…` —
    // something INSIDE your home — but a circle's parcel path IS
    // `/home/<key>` exactly, so without this nobody holds their own circle.
    if (path === ParcelApi.homePathFor(memberKey)) return true;
    const owner = await ParcelApi.ownerOf(path);
    if (
      owner !== null &&
      (await this.subjectIsOwnerMember(subject, memberKey, owner))
    ) {
      return true;
    }
    // A narrow, ADDITIVE carve-out: a venue's Business staff may write the
    // venue's OWN records subtree without holding the parcel title. See
    // `canWriteVenueRecord`.
    return this.canWriteVenueRecord(subject, path);
  }

  /**
   * ⭐ {@link canAtPath} for MANY paths at once (forums W12c): the same
   * legs per path — the agent's extent, the self-home root, the covering
   * owner, the venue-records carve-out — but each DISTINCT owner is asked
   * once, as `ParcelRegistry.institutionExtentsHeldBy` asks it. Chat's and Post's
   * subject list asked the owner question per subject; most subjects share
   * a handful of owners, and an organization's or an office's answer is a
   * read, so 29 subjects cost ~1.7 s warm (4.7 s at load 9). The distinct
   * owners are asked concurrently. Returns the paths the subject holds the
   * pen at.
   */
  @CallSecurity(AccessApiCallers)
  public async canAtPaths(
    subject: Stuff | null,
    _action: TreeAction,
    paths: readonly string[],
  ): Promise<Set<string>> {
    const out = new Set<string>();
    if (subject === null) return out;
    const memberKey = this.memberKeyOf(subject);
    if (memberKey === null) return out;
    const home = ParcelApi.homePathFor(memberKey);
    // Each path's covering owner (an in-memory read), then every DISTINCT
    // owner asked once — and at once: the questions are independent reads
    // (a group's roll, an office's holder, an organization's chart).
    const asked: Array<{ path: string; key: string | null }> = [];
    const owners = new Map<string, ParcelOwner>();
    for (const path of paths) {
      if (this.outsideAgentExtent(path)) continue;
      if (path === home) {
        out.add(path);
        continue;
      }
      const owner = await ParcelApi.ownerOf(path);
      const key = owner === null ? null : JSON.stringify(owner);
      if (owner !== null && key !== null) owners.set(key, owner);
      asked.push({ path, key });
    }
    const holds = new Map<string, boolean>();
    await Promise.all(
      [...owners].map(async ([key, owner]) => holds.set(key, await this.subjectIsOwnerMember(subject, memberKey, owner))),
    );
    for (const { path, key } of asked) {
      if (key !== null && holds.get(key) === true) out.add(path);
      else if (await this.canWriteVenueRecord(subject, path)) out.add(path);
    }
    return out;
  }

  /**
   * ⭐ The readers setting that governs `path` — the nearest folder at or
   * above it that has its own (privacy-holes D2), or null when none does
   * and the default applies. Loads the settings on first use.
   */
  @CallSecurity(AccessApiCallers)
  public async readersSettingFor(path: string): Promise<ReadersSetting | null> {
    await this.ensureReaders();
    return this.readers.longestPrefix(path)[0] ?? null;
  }

  /**
   * File `path`'s own setting (replacing any) and make it live — or, with
   * `null`, clear it so the folder follows its parent again. The one writer
   * of the `readers` kind (`DocumentApi.saveReaders`/`deleteReaders` admit
   * this registry alone); the decision of who may set is the logic's.
   */
  @CallSecurity(AccessApiCallers)
  public async storeReadersSetting(
    path: string,
    setting: Omit<ReadersSetting, 'path'> | null,
  ): Promise<void> {
    await this.ensureReaders();
    if (setting === null) {
      await DocumentApi.deleteReaders(path);
    } else {
      await DocumentApi.saveReaders(path, {
        mode: setting.mode,
        allow: [...setting.allow],
        ...(setting.holder !== null ? { holder: { ...setting.holder } } : {}),
      });
    }
    for (const old of this.readers.exact(path)) this.readers.remove(path, old);
    this.dropFromHome(path);
    if (setting !== null) this.keepReaders(path, Object.freeze({ path, ...setting, allow: Object.freeze([...setting.allow]) }));
    // ⭐ Live records of who reads under `path` are stale now (P35).
    EventApi.emit(Events.ReadersChanged, { path });
  }

  /**
   * Load every readers setting, once. ⚠ The settings' own branch is always
   * public (`mayRead` answers it before asking here), so reading the kind
   * cannot recurse into this load.
   */
  private ensureReaders(): Promise<void> {
    if (this.readersLoad === null) {
      // A failed load is not a loaded one: the next read asks again, and
      // this one's caller hears why.
      this.readersLoad = this.loadReaders().catch((err: unknown) => {
        this.readersLoad = null;
        throw err;
      });
    }
    return this.readersLoad;
  }

  /** Read every `readers` document into the trie. */
  private async loadReaders(): Promise<void> {
    const docs = await DocumentApi.listOfKind('readers');
    for (const doc of docs) {
      const docPath = doc.getPath();
      if (!docPath.startsWith(`${READERS_BRANCH}/`)) continue;
      const path = docPath.slice(READERS_BRANCH.length);
      const setting = settingOf(path, doc.getData());
      if (setting === null) {
        await DiagnosticApi.record({
          path: docPath,
          channel: 'access.readers',
          severity: 'warning',
          message: `A readers setting at '${docPath}' has no mode the rule reads — it is not applied.`,
        });
        continue;
      }
      this.keepReaders(path, setting);
    }
  }

  /** Hold one setting: by its path, and under the home it lies in. */
  private keepReaders(path: string, setting: ReadersSetting): void {
    this.readers.insert(path, setting);
    const home = ParcelApi.selfHomeOwnerOf(`${path}/`);
    if (home?.kind !== 'player') return;
    this.inHomes.set(path, [home.templatePath]);
    this.sharedHomes.add(home.templatePath);
  }

  /** The setting at `path` is cleared or replaced: its home has one fewer. */
  private dropFromHome(path: string): void {
    const [home] = this.inHomes.keysOf(path);
    if (home === undefined) return;
    this.inHomes.drop(path);
    if (this.inHomes.countOf(home) === 0) this.sharedHomes.delete(home);
  }

  /**
   * ⭐ Every home with a readers setting filed in it (sweep-2 K18) — the only
   * homes anyone but their member may read anything of. Loads the settings on
   * first use, as {@link readersSettingFor} does.
   */
  @CallSecurity(AccessApiCallers)
  public async homesWithReaders(): Promise<string[]> {
    await this.ensureReaders();
    return [...this.sharedHomes];
  }

  /**
   * The venue-records carve-out (bar-fight P9): a venue's Business
   * proprietor or an on-roster position-holder may write documents under
   * the venue's own `records/` subtree — `<operatingLocation>/records/…`
   * — and **nothing else**. Deliberately narrow: it scopes to the
   * `records/` namespace of a location the Business actually operates, so
   * a bar can keep its house book (the 86 list) but cannot touch the rest
   * of the parcel. Purely additive — the parcel's title-holder (the
   * wizard-managed group over the whole lounge) keeps full authority; this
   * only widens for the venue's own institutional records.
   */
  private async canWriteVenueRecord(
    subject: Stuff,
    path: string,
  ): Promise<boolean> {
    const marker = '/records/';
    const idx = path.indexOf(marker);
    if (idx <= 0) return false;
    const operatingLocation = path.slice(0, idx);
    const business = EmploymentApi.businessAt(operatingLocation);
    if (!business || !MixinApi.isOrganization(business)) return false;
    if (business.employs(subject)) return true;
    return business.hasProprietor(subject);
  }

  /**
   * Role-gated check used when the target IS a Zone Template (transfer
   * ownership, destruct the slice). For a **group** owner requires the
   * `'owner'` role in the parcel's governing group (`'admin'`/`'member'`
   * are not authorized for zone-mutation ops); for a **player** owner an
   * identity match. Resolves title via `ParcelApi.ownerOf(zone-path)` —
   * the covering parcel's owner is the nearest-ancestor owner the former
   * upward walk found; untitled → nobody.
   */
  @CallSecurity(AccessApiCallers)
  public async canMutateZone(
    subject: Stuff | null,
    zone: Stuff,
  ): Promise<boolean> {
    if (subject === null) return false;
    if (!(zone instanceof Zone)) return false;
    const memberKey = this.memberKeyOf(subject);
    if (memberKey === null) return false;
    if (this.outsideAgentExtent(zone.getTemplatePath() ?? '')) return false;
    const owner = await ParcelApi.ownerOf(zone.getTemplatePath() ?? '');
    if (owner === null) return false;
    return this.subjectHasOwnerRole(subject, memberKey, owner);
  }

  /**
   * Every extent `subject` holds (see {@link AccessApi.heldExtents}):
   * each `parcels` row whose holder admits the subject through the same
   * dispatch `can` uses, plus the subject's own self-home root.
   */
  @CallSecurity(AccessApiCallers)
  public async heldExtents(subject: Stuff | null): Promise<string[]> {
    if (subject === null) return [];
    const memberKey = this.memberKeyOf(subject);
    if (memberKey === null) return [];
    // ⭐ A person's own titles are a KEY — the identity, or its self-home
    // form (`subjectOwnsAsPlayer`'s two stored forms) — one bucket each
    // (sweep-2 K14). An institution's membership (staff, an appointing
    // authority, a seat with its vacancy rule) is not a key the subject
    // carries, so each institution holding title is asked once.
    const out = new Set<string>();
    const identity = subject.getIdentityPath();
    if (identity) {
      for (const templatePath of [identity, ParcelApi.homePathFor(identity)]) {
        if (!templatePath) continue;
        for (const extent of await ParcelApi.extentsOwnedBy({ kind: 'player', templatePath })) out.add(extent);
      }
    }
    for (const extent of await ParcelApi.institutionExtentsHeldBy((owner) =>
      this.subjectIsOwnerMember(subject, memberKey, owner),
    )) {
      out.add(extent);
    }
    const home = ParcelApi.homePathFor(memberKey);
    if (home !== null && PlayerApi.isAvatarStuff(subject)) out.add(home);
    return this.withinAgentExtent([...out]).sort();
  }

  /**
   * Orthogonal wizard axis — **authoring TypeScript**, and nothing else:
   * writing a code file into the source tree, typing code into `eval`.
   * Doesn't matter what slices they own; it confers no title.
   *
   * ⭐ **PM ⇒ archwizard ⇒ wizard, derived** (wizard-axis D17): a member of
   * `'wizards'`, OR an archwizard — a member of `'archwizards'` or the
   * Prime Minister. An archwizard who could confer the axis but not hold
   * it was a contradiction. (Composed from the caches directly: a
   * gated self-call through the proxy would be refused.)
   */
  @CallSecurity(AccessApiCallers)
  public async isWizard(subject: Stuff | null): Promise<boolean> {
    if (subject === null) return false;
    const memberKey = this.memberKeyOf(subject);
    if (memberKey === null) return false;
    if ((await this.ensureWizardCache()).has(memberKey)) return true;
    if ((await this.ensureArchwizardCache()).has(memberKey)) return true;
    return this.holdsPrimeMinister(subject);
  }

  /**
   * Orthogonal archwizard axis — is the actor in `'archwizards'`?
   * Archwizards confer/revoke wizard status (the `wizard grant/revoke`
   * verb, authorized by the `requiresArchwizard` validator), and every
   * archwizard is a wizard (see above). The Prime Minister is one by
   * office (`holdsPrimeMinister`), derived, never stored.
   */
  @CallSecurity(AccessApiCallers)
  public async isArchwizard(subject: Stuff | null): Promise<boolean> {
    if (subject === null) return false;
    const memberKey = this.memberKeyOf(subject);
    if (memberKey === null) return false;
    const cache = await this.ensureArchwizardCache();
    if (cache.has(memberKey)) return true;
    return this.holdsPrimeMinister(subject);
  }

  /**
   * ⭐⭐ **The backstop: whoever holds the Prime Minister's office is a
   * wizard and an archwizard, derived — never stored.**
   *
   * The world ships with NO wizards and no seeded operator identities.
   * There is exactly one credential anywhere in the system — the deploy
   * credential read by `OfficeRegistry` — and it does one thing: it seats
   * the Prime Minister until an election certifies a holder. Everything
   * downstream of that is playerIds.
   *
   * ⚠⚠ **Derived is the whole point.** A stored grant survives the
   * handoff that was supposed to end it: hand the office on and the old
   * holder keeps code trust, silently, because a group row outlives the
   * seat. Asking the office each time means authority follows the seat
   * in both directions, which is the codebase's own rule — *check
   * offices, never a person.*
   *
   * ⚠ It is a floor, not a ceiling: an explicit `wizards` membership
   * still stands on its own, and the group cache is consulted FIRST so
   * an ordinary wizard costs no office read. The cost of this path is
   * one indexed lookup on the refusal branch, which is what
   * `OfficeRegistry` already does per check by design.
   */
  private async holdsPrimeMinister(subject: Stuff): Promise<boolean> {
    try {
      return await CompactApi.holdsOffice(subject, PRIME_MINISTER);
    } catch {
      // ⚠ Fail CLOSED and stay quiet. This is a backstop on top of the
      // ordinary group answer, so a governance substrate that is not up
      // yet must not turn a plain "no" into a throw at a security gate.
      return false;
    }
  }

  /**
   * Narrow-entry mutation: add or remove `playerId` from the `'wizards'`
   * group. Reachable only through `AccessApi.setWizardMembership`, which
   * carries the `FromModule(WizardGrantController | WizardRevokeController)` policy — the archwizard
   * authorization itself is enforced by the verb's `requiresArchwizard`
   * validator, not here. The group's change listener and the dropped
   * cache invalidate the lazy wizard cache. Returns true iff membership changed.
   */
  @CallSecurity(AccessApiCallers)
  public async setWizardMembership(
    playerId: string,
    makeWizard: boolean,
  ): Promise<boolean> {
    const id = (playerId ?? '').trim();
    if (id.length === 0) return false;
    // The member key is the identity path (`/platform/agent/Avatar/<playerId>`)
    // — the `wizard grant <playerId>` verb and the env seed speak account ids.
    const memberKey = Avatar.getTemplatePath(id);
    await GroupApi.ensureGroup(WIZARDS_GROUP, { title: 'the wizards', purpose: 'who may author TypeScript' });
    const changed = makeWizard
      ? await GroupApi.ensureMember(WIZARDS_GROUP, memberKey, 'member')
      : await GroupApi.dropMember(WIZARDS_GROUP, memberKey);
    if (changed) this.cachedWizardPlayerIds = null;
    return changed;
  }

  /**
   * Walk a source-tree path against the template tree
   * most-specific-first, returning the closest extant FolderZone
   * instance. Used by workspace controllers in source/mirror mode to
   * compute the resource zone before calling `can()`.
   *
   * `lib/lounge/foo.ts` → tries `/lib/lounge/foo` (no match) → walks
   * up to `/stuff/idea/lounge` (match, extant FolderZone) → returns it.
   * `lib/security/SecurityPolicies.ts` → walks up → no FolderZone
   * match → returns `null` (the caller's title check then fails closed).
   */
  @CallSecurity(AccessApiCallers)
  public async resolveSourceFolderZone(
    sourcePath: string,
  ): Promise<Stuff | null> {
    let candidate = sourcePath.replace(/^\.\//, '').replace(/\/+$/, '');
    if (!candidate.startsWith('/')) candidate = '/' + candidate;
    while (candidate.length > 0 && candidate !== '/') {
      const tpl = await Template.findByPath(candidate);
      if (tpl && (await ZoneApi.isFolderClass(tpl.class))) {
        try {
          const cloned = await StuffApi.singleton<Stuff>(candidate);
          if (cloned instanceof FolderZone) return cloned;
        } catch {
          // Singleton resolution failure (template missing, class
          // import broken, etc.) treats this candidate as not
          // matching. Walk further up.
        }
      }
      const lastSlash = candidate.lastIndexOf('/');
      if (lastSlash <= 0) break;
      candidate = candidate.slice(0, lastSlash);
    }
    return null;
  }

  // ── Private helpers ──

  /**
   * ⭐ Is `path` outside the extent of the access token acting? (the MCP
   * build, D5.) The title predicates answer no there: a title act reached
   * through a token's `run` — an appointment at a business elsewhere — is
   * held to the token's extent. False when no token is acting.
   */
  private outsideAgentExtent(path: string): boolean {
    const agent = ExecutionContextApi.getActingAgent();
    return agent !== null && !agent.covers(path);
  }

  /**
   * The extents held, narrowed to the acting token's: one inside the
   * token's extent stays, one that contains it becomes the token's extent,
   * any other goes. Unchanged when no token (or one with no extent) acts.
   */
  private withinAgentExtent(extents: string[]): string[] {
    const agent = ExecutionContextApi.getActingAgent();
    const bound = agent?.extent ?? null;
    if (agent === null || bound === null) return extents;
    const out = new Set<string>();
    for (const e of extents) {
      if (agent.covers(e)) out.add(e);
      else if (bound.startsWith(`${e}/`) || e === '/') out.add(bound);
    }
    return [...out];
  }

  /**
   * The uniform group-membership key for any subject — its **identity**
   * path (a player as `/platform/agent/Avatar/<id>`, an NPC as its own path). Null
   * for an unregistered subject (no path). Authority groups (wizards /
   * archwizards / author scopes) hold player keys only, so
   * an NPC's path simply isn't in them — no player-vs-NPC branch is
   * needed anywhere.
   *
   * `getIdentityPath()` rather than `getTemplatePath()` because
   * authority belongs to the PERSON, not the body they are currently
   * wearing: a projection (the sandbox wire body) reports the real
   * `/platform/agent/Avatar/<id>` it acts as, so a wizard is still a wizard inside
   * their own circle — which is the whole point of having one. Every
   * ordinary object returns its templatePath here, unchanged.
   */
  private memberKeyOf(subject: Stuff): string | null {
    const path = subject.getIdentityPath();
    return path && path.length > 0 ? path : null;
  }

  private zoneOf(resource: Stuff | null): Zone | null {
    if (resource === null) return null;
    if (resource instanceof Zone) return resource;
    return resource.getZone();
  }

  /**
   * Does `subject` hold (or belong to the group holding) `owner`? A
   * `player` owner is an identity match; a `group` owner is the group at
   * its path (paths D5) and asks membership; an `office` owner its holder
   * (paths Q3), the vacancy rule included. The `can()` (content-access)
   * dispatch.
   */
  private async subjectIsOwnerMember(
    subject: Stuff,
    playerId: string,
    owner: ParcelOwner,
  ): Promise<boolean> {
    if (owner.kind === 'player') return this.subjectOwnsAsPlayer(subject, owner);
    if (owner.kind === 'organization') {
      return this.subjectHoldsOrganization(subject, owner);
    }
    if (owner.kind === 'office') return this.subjectHoldsOffice(subject, owner.office);
    return GroupApi.isMember(playerId, owner.path);
  }

  /**
   * Does `subject` hold `owner` with mutation authority? A `player` owner
   * is an identity match; an organization its staff and head; an office its
   * holder. A `group` owner's authority is the PEN AT THE GROUP'S OWN PATH
   * (paths D5 — the owner role is retired): whoever holds that path, asked
   * one level deep — a group path held by ANOTHER group is that group's
   * members' pen, and a roll never holds its own. The `canMutateZone()` dispatch.
   */
  private async subjectHasOwnerRole(
    subject: Stuff,
    playerId: string,
    owner: ParcelOwner,
  ): Promise<boolean> {
    if (owner.kind === 'player') return this.subjectOwnsAsPlayer(subject, owner);
    // An organization's staff and head all count as `'owner'` — the
    // chart, not a group role, is the authority structure.
    if (owner.kind === 'organization') {
      return this.subjectHoldsOrganization(subject, owner);
    }
    if (owner.kind === 'office') return this.subjectHoldsOffice(subject, owner.office);
    const pen = await ParcelApi.ownerOf(owner.path);
    if (pen === null) return false;
    // One level deep: a group path held by a group is that group's members'
    // pen (the maintainers group's), and never its own roll's.
    if (pen.kind === 'group') return pen.path !== owner.path && GroupApi.isMember(playerId, pen.path);
    return this.subjectHasOwnerRole(subject, playerId, pen);
  }

  /** Does `subject` hold the office `office` (the vacancy rule included)? Fails CLOSED. */
  private async subjectHoldsOffice(subject: Stuff, office: string): Promise<boolean> {
    try {
      return await CompactApi.holdsOffice(subject, office);
    } catch {
      // A governance substrate that is not up must not turn a plain "no"
      // into a throw at a security gate.
      return false;
    }
  }

  /**
   * The `organization`-kind dispatch (wave 3, D2): the title is held by
   * everyone holding a non-exited position in the organization that is not
   * a membership seat (`Organization.employsAsStaff`, bodies D149) and by
   * its appointing authority
   * (`EmploymentApi.holdsAuthority` — for an office that is
   * `CompactApi.holdsOffice`, the vacancy rule included). The organization
   * is stood up here if it is not resident — a relation resolved at the
   * act, never booted; a path that does not stand up, or is not an
   * organization, fails CLOSED with one diagnostic per path.
   */
  private async subjectHoldsOrganization(
    subject: Stuff,
    owner: ParcelOwner & { kind: 'organization' },
  ): Promise<boolean> {
    // ⭐ A relation resolved AT THE ACT (the scan sweep): the title names
    // its organization, and asking whether somebody holds it stands it up.
    // Nothing is booted for this any more.
    const org: Stuff | null = await StuffApi.singleton(owner.templatePath).catch(
      () => null,
    );
    if (!org || !MixinApi.isOrganization(org)) {
      this.reportUnresolvedOrganization(owner.templatePath);
      return false;
    }
    // ⭐ D149 (R1, *a membership seat reads but does not write*): the
    // organization's STAFF write what it holds — a member of a guild is a
    // member, not an employee, and reads its books by the read rule alone.
    if (org.employsAsStaff(subject)) return true;
    const authority = org.getAppointingAuthority();
    // ⚠ An organization whose appointing authority is the committee over
    // an extent IT holds would recurse (committee → organization → head →
    // committee); the head question has no answer there, so only the
    // staff count.
    if (authority?.kind === 'committee') {
      const held = await ParcelApi.ownerOf(authority.parcel);
      if (held?.kind === 'organization' && held.templatePath === owner.templatePath) return false;
    }
    try {
      return await EmploymentApi.holdsAuthority(subject, authority);
    } catch {
      // Fail closed: a governance substrate that is not up must not turn
      // a plain "no" into a throw at a security gate.
      return false;
    }
  }

  /** Once per path: an organization-held title whose organization is not
   *  resident admits nobody, and that is worth one line, not a flood. */
  private reportUnresolvedOrganization(templatePath: string): void {
    if (this.reportedUnresolvedOrganizations.has(templatePath)) return;
    this.reportedUnresolvedOrganizations.add(templatePath);
    void DiagnosticApi.record({
      path: templatePath,
      channel: 'access.organization-owner',
      severity: 'warning',
      message:
        `A title is held by organization '${templatePath}', whose row did ` +
        `not stand up (or is not an OrganizationMixin host) — the title ` +
        `admits nobody until it does.`,
    });
  }

  /**
   * Identity match for a `player`-kind owner: true iff `subject` is that
   * individual. Handles both stored forms — a title held directly at the
   * Avatar's own `templatePath` (`/platform/agent/Avatar/<key>`, a transferred title)
   * and the self-home form (`/home/<key>`, resolution rung 2).
   */
  private subjectOwnsAsPlayer(
    subject: Stuff,
    owner: ParcelOwner & { kind: 'player' },
  ): boolean {
    // Identity, not body — a player inside their circle still holds
    // their own titles (see `memberKeyOf`).
    const subjectPath = subject.getIdentityPath();
    if (!subjectPath) return false;
    if (owner.templatePath === subjectPath) return true;
    return owner.templatePath === ParcelApi.homePathFor(subjectPath);
  }

  private async ensureWizardCache(): Promise<ReadonlySet<string>> {
    if (this.cachedWizardPlayerIds) return this.cachedWizardPlayerIds;
    const cache: ReadonlySet<string> = new Set(await GroupApi.rollOf(WIZARDS_GROUP));
    this.cachedWizardPlayerIds = cache;
    this.wizardCacheCancel?.();
    const handle = await GroupApi.onMembershipChange(WIZARDS_GROUP, () => {
      this.cachedWizardPlayerIds = null;
    });
    this.wizardCacheCancel = handle.cancel;
    return cache;
  }

  private async ensureArchwizardCache(): Promise<ReadonlySet<string>> {
    if (this.cachedArchwizardPlayerIds) return this.cachedArchwizardPlayerIds;
    const cache: ReadonlySet<string> = new Set(await GroupApi.rollOf(ARCHWIZARDS_GROUP));
    this.cachedArchwizardPlayerIds = cache;
    this.archwizardCacheCancel?.();
    const handle = await GroupApi.onMembershipChange(ARCHWIZARDS_GROUP, () => {
      this.cachedArchwizardPlayerIds = null;
    });
    this.archwizardCacheCancel = handle.cancel;
    return cache;
  }

  /**
   * ⭐⭐ **Re-establish the system groups after they have been deleted.**
   *
   * The nightly reset wipes `groups`, and the axis groups (`wizards`,
   * `archwizards`) live there beside the player ones. They are minted in CODE rather than by a seed file — and the
   * seeder is insert-only and runs at boot — so without this the world
   * would come back every morning with no axis groups at all. (The
   * titles and pack groups the reset also wipes are re-granted by
   * `PackApi.reprovision`, which `RecordApi.wipe` runs right after this.)
   *
   * ⚠ The cached rolls are dropped FIRST: they hold the members of
   * documents the wipe just deleted.
   *
   * ⚠ This restores the GROUPS, not anyone's membership of them.
   * `WIZARD_PLAYER_IDS` names character ids, and a wipe takes the
   * characters — see `AccessApi.reseedSystemGroups` for the honest
   * limit and what actually closes it.
   */
  @CallSecurity(AccessApiCallers)
  public async reseedSystemGroups(): Promise<void> {
    this.cachedWizardPlayerIds = null;
    this.cachedArchwizardPlayerIds = null;
    await this.onCreate();
  }

  // ── Seeding (idempotent; called from onCreate) ──

  private async seedWizardsGroup(): Promise<void> {
    await GroupApi.ensureGroup(WIZARDS_GROUP, { title: 'the wizards', purpose: 'who may author TypeScript' });
    // Seed membership from WIZARD_PLAYER_IDS (comma-separated Avatar
    // playerIds) — deploy-time config, read
    // straight from the env so there's no boot-ordering dependency on
    // AppSettings. Additive + idempotent (never removes), matching the
    // merge-missing philosophy of the lounge/core seeding; drop a
    // member via `wizard revoke`. Runs before any `isWizard` read, so the
    // lazy member cache picks the seeded ids up on first use.
    // host-escape: the deploy's wizard seed (WIZARD_PLAYER_IDS), read once at the registry's boot
    if (await this.seedMembers(WIZARDS_GROUP, process.env.WIZARD_PLAYER_IDS)) {
      this.cachedWizardPlayerIds = null;
    }
  }

  private async seedArchwizardsGroup(): Promise<void> {
    await GroupApi.ensureGroup(ARCHWIZARDS_GROUP, { title: 'the archwizards', purpose: 'who confers the wizard axis' });
    // Seed membership from ARCHWIZARD_PLAYER_IDS (comma-separated Avatar
    // playerIds) — the operator/root floor that owns wizard conferral.
    // Additive + idempotent (never removes), mirroring the wizard
    // env seed. Runs before any `isArchwizard` read.
    // host-escape: the deploy's archwizard seed (ARCHWIZARD_PLAYER_IDS), read once at the registry's boot
    if (await this.seedMembers(ARCHWIZARDS_GROUP, process.env.ARCHWIZARD_PLAYER_IDS)) {
      this.cachedArchwizardPlayerIds = null;
    }
  }

  /** Put each comma-separated playerId of `ids` on the group at `path`; true when any was added. */
  private async seedMembers(path: string, ids: string | undefined): Promise<boolean> {
    let changed = false;
    for (const id of (ids ?? '').split(',').map((s) => s.trim()).filter((s) => s.length > 0)) {
      if (await GroupApi.ensureMember(path, Avatar.getTemplatePath(id), 'member')) changed = true;
    }
    return changed;
  }

  public override onDestruct(): void {
    this.wizardCacheCancel?.();
    this.wizardCacheCancel = null;
    this.archwizardCacheCancel?.();
    this.archwizardCacheCancel = null;
    super.onDestruct();
  }
}

