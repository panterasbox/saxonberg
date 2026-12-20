/**
 * GroupRegistry — singleton Idea holding the GroupProvider table.
 *
 * Mirrors `EventRegistry`'s shape (registries hold code, in contrast
 * to catalogues which hold data — see naming convention in the build
 * plan). Each `GroupProvider` is a code-shaped handler; the registry
 * dispatches `membersOf(ref)` etc. by stripping the `source:` prefix
 * and routing to the matching provider.
 *
 * Providers are registered at `onCreate` time — `mql` and `contacts`;
 * `party` registers itself at its boot. A ref that starts `/` is a group
 * KEPT at that path (paths D5): `GroupLogic` reads it (the kept transport
 * admits only its keeper), and this registry holds only its change
 * listeners (`ManagedGroupProvider`) — so a path ref read HERE is a defect.
 * Chat is a CONSUMER of this registry, not a provider — see
 * `ChannelCatalogue` for the bookkeeping.
 *
 * Not a persisted record. Seed YAML is `{ class: /platform/idea/registry/GroupRegistry,
 * data: {} }`.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { GroupProvider, GroupRef, GroupChangeHandle, GroupChangeListener } from '../../../lib/social/GroupProvider';
import { GroupApi } from '../../../api/group';
import { ManagedGroupProvider } from '../../../lib/social/providers/ManagedGroupProvider';
import { MqlGroupProvider } from '../../../lib/social/providers/MqlGroupProvider';
import { ContactsGroupProvider } from '../../../lib/social/providers/ContactsGroupProvider';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { GroupRole } from '../../../lib/social/GroupProvider';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
const GroupRegistryBase = Idea;

export default class GroupRegistry extends GroupRegistryBase {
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
   * Residency veto - a load-bearing process-lifetime singleton is
   * never culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }
  /** Provider source → provider instance. */
  private providers: Map<string, GroupProvider> = new Map();

  /** The listeners of the groups kept at paths — never handed out; `GroupLogic` fires through {@link fireChange}. */
  private managedRef: ManagedGroupProvider | null = null;
  /** Contacts-provider instance — exposed so the contacts controller can fire change notifications. */
  private contactsRef: ContactsGroupProvider | null = null;

  public override async onCreate(_context?: unknown): Promise<void> {
    const managed = new ManagedGroupProvider();
    const mql = new MqlGroupProvider();
    const contacts = new ContactsGroupProvider();
    this.providers.set(mql.source, mql);
    this.providers.set(contacts.source, contacts);
    this.managedRef = managed;
    this.contactsRef = contacts;
  }

  public register(provider: GroupProvider): void {
    this.providers.set(provider.source, provider);
  }

  public async membersOf(ref: GroupRef): Promise<Stuff[]> {
    this.refusePath(ref);
    const { source, id } = GroupApi.parseRef(ref);
    const provider = this.providers.get(source);
    if (!provider) {
      throw new Error(`GroupRegistry: no provider for source '${source}'`);
    }
    return provider.members(id);
  }

  public async roleOf(
    playerId: string,
    ref: GroupRef,
  ): Promise<GroupRole | null> {
    this.refusePath(ref);
    const { source, id } = GroupApi.parseRef(ref);
    const provider = this.providers.get(source);
    if (!provider) return null;
    return provider.roleOf(playerId, id);
  }

  public async isMember(
    playerId: string,
    ref: GroupRef,
  ): Promise<boolean> {
    this.refusePath(ref);
    const { source, id } = GroupApi.parseRef(ref);
    const provider = this.providers.get(source);
    if (!provider) return false;
    if (provider.isMember) return provider.isMember(playerId, id);
    return (await this.roleOf(playerId, ref)) !== null;
  }

  public onMembershipChange(
    ref: GroupRef,
    cb: GroupChangeListener,
  ): GroupChangeHandle {
    if (ref.startsWith('/')) return this.pathListeners().onChange(ref, cb);
    const { source, id } = GroupApi.parseRef(ref);
    const provider = this.providers.get(source);
    if (!provider || !provider.onChange) {
      return { cancel: () => undefined };
    }
    return provider.onChange(id, cb);
  }

  /** A group kept at a path is `GroupLogic`'s to read — never a provider's. */
  private refusePath(ref: GroupRef): void {
    if (ref.startsWith('/')) {
      throw new Error(`GroupRegistry: '${ref}' is a group kept at a path — read it through GroupApi`);
    }
  }

  /**
   * Tell the listeners of the group kept at `path` that its roster changed
   * — `GroupLogic`'s, after every write it makes, and nobody else's
   * (finalize #19: the listener hub is never handed out).
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/GroupLogic#GroupLogic'))
  public fireChange(path: string): void {
    this.pathListeners().fireChange(path);
  }

  /** The listeners of the groups kept at paths. */
  private pathListeners(): ManagedGroupProvider {
    if (!this.managedRef) {
      throw new Error('GroupRegistry: not yet initialized');
    }
    return this.managedRef;
  }

  /** Internal — contacts-provider reference for the contacts controllers' `fireChange`. */
  public contacts(): ContactsGroupProvider {
    if (!this.contactsRef) {
      throw new Error('GroupRegistry: not yet initialized');
    }
    return this.contactsRef;
  }

  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        'GroupRegistry is a system singleton and cannot be destructed; ' +
        'use forceDestruct (admin-gated) if you really mean it',
    };
  }
}
