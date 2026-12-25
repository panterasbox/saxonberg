/**
 * PressFeedSource — the press ticker's live window as a subscription
 * (navigation-server D1).
 *
 * The snapshot is the window the PressBoard keeps (pins first, recency
 * ordered, retract/expiry filtered, length capped); a change is one
 * release `replace`d (upserted) or `remove`d, keyed by its `releaseId`.
 * The press's own mutators are the poke — the answer is everyone's, so
 * the poke names no holder.
 *
 * Opened by the SERVER at session entry, silently
 * (`SESSION_SUBSCRIPTIONS.pressFeed`): its snapshot rides
 * `connection-established.releaseWindow`.
 */

import { Idea } from '../../../lib/stuff/Idea';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext, Stuff } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { PressApi } from '../../../api/press';
import {
  SubscriptionSourceMixin,
  type Subscription,
} from '../../../lib/subscription/SubscriptionSource';
import type { ReleaseFeedFrame, ReleaseRow } from '@saxonberg/types';

/** A stamped body that places an embed whose answer depends on its reader (owner, after W8/W9). */
const EMBED_TAG = /<(?:law|poll|help)\b/;

/** The protocol's registry is the only caller of a source's three methods. */
const SubscriptionSourceCallers = SecurityPolicies.FromModule('/platform/idea/registry/SubscriptionRegistry');

export default class PressFeedSource extends SubscriptionSourceMixin(Idea) {
  /** Engine bookkeeping: the framework's own index, not world state. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** A process-lifetime singleton is never culled by the residency sweep. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** Runtime: every open subscription — the window is everyone's. */
  private subs: Set<Subscription> = new Set();

  /**
   * The window as this subscriber reads it: a release whose body places an
   * embed (a law, a poll — owner, after W8/W9) rendered for its holder.
   */
  @CallSecurity(SubscriptionSourceCallers)
  public override async openSubscription(sub: Subscription, _params: unknown): Promise<ReleaseRow[]> {
    this.subs.add(sub);
    const reader = sub.holder() ?? undefined;
    return Promise.all(PressApi.recent().map((b) => PressApi.rowFor(b, reader)));
  }

  @CallSecurity(SubscriptionSourceCallers)
  public override closeSubscription(sub: Subscription): void {
    this.subs.delete(sub);
  }

  /** A release was published, edited or retracted (`hint`, a feed frame). */
  @CallSecurity(SubscriptionSourceCallers)
  public override pokeSubscriptions(_holder: Stuff | null, hint?: unknown): void {
    const frame = hint as ReleaseFeedFrame | undefined;
    if (!frame || frame.kind !== 'release') return;
    if (frame.action !== 'upsert') {
      for (const sub of this.subs) sub.push([{ op: 'remove', key: frame.releaseId }]);
      return;
    }
    const release = PressApi.recent().find((r) => r.getReleaseId() === frame.row.releaseId);
    for (const sub of this.subs) {
      // ⭐ A body with an embed is rendered for each subscriber (owner, after W8/W9); any other row is everyone's.
      if (release === undefined || !EMBED_TAG.test(frame.row.body)) {
        sub.push([{ op: 'replace', key: frame.row.releaseId, fields: frame.row }]);
        continue;
      }
      // The cause is in the context only now; the push comes after the render.
      sub.noteCause();
      void PressApi.rowFor(release, sub.holder() ?? undefined).then(
        (row) => {
          if (sub.isOpen()) sub.push([{ op: 'replace', key: row.releaseId, fields: row }]);
        },
        (err: unknown) => {
          // @quiet not silent: a failed render ends that one subscriber's update with its reason; the others go on
          sub.fail('resolve', err instanceof Error ? err.message : String(err));
        },
      );
    }
  }
}
