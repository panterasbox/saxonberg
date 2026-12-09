/**
 * GroupRegistry — singleton Idea holding the GroupProvider table.
 *
 * Mirrors `EventRegistry`'s shape (registries hold code, in contrast
 * to catalogues which hold data — see naming convention in the build
 * plan). Each `GroupProvider` is a code-shaped handler; the registry
 * dispatches `membersOf(ref)` etc. by stripping the `source:` prefix
 * and routing to the matching provider.
 *
 * Providers are registered at `onCreate` time — the three v1
 * shapes (managed, mql, contacts) instantiate together. New providers
 * (future) register through `register(provider)`. Chat is a CONSUMER
 * of this registry (channel.groupRef points at a managed Group),
 * not a provider — see `ChannelCatalogue` for the bookkeeping.
 *
 * Not a persisted record. Seed YAML is `{ class: /platform/idea/registry/GroupRegistry,
 * data: {} }`.
 */

import { Idea } from '../../../lib/stuff/Idea';
import type { GroupProvider, GroupRef, GroupChangeHandle, GroupChangeListener } from '../../../lib/social/GroupProvider';
import { GroupApi } from '../../../api/group';
import { CompactApi } from '../../../api/compact';
import { Group } from '../../../lib/social/Group';
import { ManagedGroupProvider } from '../../../lib/social/providers/ManagedGroupProvider';
import { MqlGroupProvider } from '../../../lib/social/providers/MqlGroupProvider';
import { ContactsGroupProvider } from '../../../lib/social/providers/ContactsGroupProvider';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { GroupRole } from '../../../lib/social/Group';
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

  /** Managed-provider instance — public for the controller-side surfaces that need to write through it. */
  private managedRef: ManagedGroupProvider | null = null;
  /** Contacts-provider instance — exposed so the contacts controller can fire change notifications. */
  private contactsRef: ContactsGroupProvider | null = null;

  public override async onCreate(_context?: unknown): Promise<void> {
    const managed = new ManagedGroupProvider();
    const mql = new MqlGroupProvider();
    const contacts = new ContactsGroupProvider();
    this.providers.set(managed.source, managed);
    this.providers.set(mql.source, mql);
    this.providers.set(contacts.source, contacts);
    this.managedRef = managed;
    this.contactsRef = contacts;
  }

  public register(provider: GroupProvider): void {
    this.providers.set(provider.source, provider);
  }

  public async membersOf(ref: GroupRef): Promise<Stuff[]> {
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
    const { source, id } = GroupApi.parseRef(ref);
    const provider = this.providers.get(source);
    if (!provider) return null;
    return provider.roleOf(playerId, id);
  }

  public async isMember(
    playerId: string,
    ref: GroupRef,
  ): Promise<boolean> {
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
    const { source, id } = GroupApi.parseRef(ref);
    const provider = this.providers.get(source);
    if (!provider || !provider.onChange) {
      return { cancel: () => undefined };
    }
    return provider.onChange(id, cb);
  }

  /**
   * Does `actor` own `group`? The ONE ownership resolution, by the
   * owner's kind:
   *  - `system` — nobody;
   *  - `player` — the actor's templatePath;
   *  - `office` — `CompactApi.holdsOffice`, which already encodes the
   *    vacancy rule (a vacant appointed seat's duties rest with the office
   *    named by its `appointedBy`) and fails closed with no registry. Never a stamped
   *    player id.
   * Roster roles are untouched — ownership is a resolution, not a row.
   */
  public async ownsGroup(actor: Stuff, group: Group): Promise<boolean> {
    const owner = Group.ownerFromStored(group.owner);
    switch (owner.kind) {
      case 'system':
        return false;
      case 'player': {
        const path = actor.getIdentityPath();
        return !!path && owner.templatePath === path;
      }
      case 'office':
        return owner.office.length > 0 && CompactApi.holdsOffice(actor, owner.office);
    }
  }

  /** Internal — managed-provider reference for the controller-side write surface. */
  public managed(): ManagedGroupProvider {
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
