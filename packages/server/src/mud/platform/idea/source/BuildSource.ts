/**
 * BuildSource — the running build and the scheduled reboot as a
 * subscription (live-ops S5): the same for every session, like the press
 * ticker's window (`PressFeedSource`, the precedent).
 *
 * The answer is one {@link BuildState}: the build (*2026.51 · alpha*, its
 * sha and date), the scheduled reboot (when, why) and — from the reboot's
 * zero — that the world is rebooting, since when, and the measured
 * estimate; and the client bundle the box serves (D15), which the follower
 * re-reads after it swaps one in. A change replaces key `build` whole. The reboot's own changes
 * are the poke (`AppLogic`: scheduled, moved, called off, zero), and the
 * answer is everyone's, so the poke names no holder. The countdown itself
 * is the client's arithmetic on `reboot.at`; nothing pokes per second.
 *
 * Opened by the SERVER at session entry, silently
 * (`SESSION_SUBSCRIPTIONS.build`): its snapshot rides
 * `connection-established.build`.
 */

import { Idea } from '../../../lib/stuff/Idea';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext, Stuff } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { AppApi } from '../../../api/app';
import {
  SubscriptionSourceMixin,
  type Subscription,
} from '../../../lib/subscription/SubscriptionSource';
import type { BuildState } from '@saxonberg/types';

/** The protocol's registry is the only caller of a source's three methods. */
const SubscriptionSourceCallers = SecurityPolicies.FromModule('/platform/idea/registry/SubscriptionRegistry');

/** The one key the answer is replaced under. */
const KEY = 'build';

export default class BuildSource extends SubscriptionSourceMixin(Idea) {
  /** Engine bookkeeping: the framework's own index, not world state. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** A process-lifetime singleton is never culled by the residency sweep. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** Runtime: every open subscription — the answer is everyone's. */
  private subs: Set<Subscription> = new Set();

  @CallSecurity(SubscriptionSourceCallers)
  public override openSubscription(sub: Subscription, _params: unknown): BuildState {
    this.subs.add(sub);
    return this.read();
  }

  @CallSecurity(SubscriptionSourceCallers)
  public override closeSubscription(sub: Subscription): void {
    this.subs.delete(sub);
  }

  /** The build or the reboot changed: everyone gets the whole answer again. */
  @CallSecurity(SubscriptionSourceCallers)
  public override pokeSubscriptions(_holder: Stuff | null, _hint?: unknown): void {
    const state = this.read();
    for (const sub of this.subs) sub.push([{ op: 'replace', key: KEY, fields: state }]);
  }

  /** The answer, read now. */
  private read(): BuildState {
    const v = AppApi.version();
    const reboot = AppApi.scheduledReboot();
    return {
      build: v.isKnown() ? { sha: v.sha, at: v.at, version: v.short() } : null,
      reboot: reboot === null ? null : { at: reboot.at, reason: reboot.reason },
      rebooting: reboot?.zero ? { since: reboot.zero.since, estimateMs: reboot.zero.estimateMs } : null,
      // The client bundle the box serves (D15) — a connected client older
      // than it offers a refresh once; absent when nothing stamped is served.
      ...(v.client ? { client: v.client } : {}),
    };
  }
}
