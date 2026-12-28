/**
 * InboxSource — your inbox's counts as a subscription (forums W3, N8).
 *
 * How many entries are unread in the inbox and how many of those name you,
 * how many wait on the phone's list, and how many security alerts are
 * unread. The entries themselves are documents under your home, read with
 * `inbox` and `notifications`; this pushes only the counts, so a badge
 * updates the moment one is filed or read without a listing crossing the
 * wire.
 *
 * Opened by the SERVER at session entry, silently
 * (`SESSION_SUBSCRIPTIONS.inbox`): its snapshot rides
 * `connection-established.inbox`. `SocialLogic` pokes it with the new
 * state after every filing and every read — the poke's hint IS the state,
 * so nothing is read again for it. One holder's subscriptions only: a
 * notice goes to ONE person (P17).
 */

import { Idea } from '../../../lib/stuff/Idea';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext, Stuff } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { MixinApi } from '../../../api/mixin';
import {
  SubscriptionSourceMixin,
  type Subscription,
  type SubscriptionRefusal,
} from '../../../lib/subscription/SubscriptionSource';
import type { InboxState } from '@saxonberg/types';

/** The protocol's registry is the only caller of a source's three methods. */
const SubscriptionSourceCallers = SecurityPolicies.FromModule('/platform/idea/registry/SubscriptionRegistry');

/** The one key the counts are replaced under. */
const KEY = 'inbox';

export default class InboxSource extends SubscriptionSourceMixin(Idea) {
  /** Engine bookkeeping: the framework's own index, not world state. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** A process-lifetime singleton is never culled by the residency sweep. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** Runtime: each holder's open subscriptions. */
  private byHolder: Map<Stuff, Set<Subscription>> = new Map();

  @CallSecurity(SubscriptionSourceCallers)
  public override async openSubscription(
    sub: Subscription,
    _params: unknown,
  ): Promise<InboxState | SubscriptionRefusal> {
    const holder = sub.holder();
    if (!holder || !MixinApi.isSubjectSubscriber(holder)) {
      return { refused: true, reason: 'permission', detail: 'the session drives no body with an inbox' };
    }
    let set = this.byHolder.get(holder);
    if (!set) {
      set = new Set();
      this.byHolder.set(holder, set);
    }
    set.add(sub);
    sub.state = holder;
    return holder.inboxState();
  }

  @CallSecurity(SubscriptionSourceCallers)
  public override closeSubscription(sub: Subscription): void {
    const holder = sub.state as Stuff | undefined;
    if (!holder) return;
    const set = this.byHolder.get(holder);
    set?.delete(sub);
    if (set && set.size === 0) this.byHolder.delete(holder);
  }

  /** A notice was filed or read: the holder's subscriptions get the new counts (the hint). */
  @CallSecurity(SubscriptionSourceCallers)
  public override pokeSubscriptions(holder: Stuff | null, hint?: unknown): void {
    const state = hint as InboxState | undefined;
    if (!holder || !state || typeof state.unread !== 'number') return;
    for (const sub of this.byHolder.get(holder) ?? []) {
      sub.push([{ op: 'replace', key: KEY, fields: state }]);
    }
  }
}
