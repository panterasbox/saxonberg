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
 *
 * ⭐ It also carries one line that is not a release (archive D7, D27): an
 * office changing hands (`Events.OfficeChanged`) is pushed to every open
 * subscription as a passing row — labeled as the Compact's, never stored,
 * never in the PressBoard's window, so a session that opens later does
 * not see it and nothing else (the front page, `press`, the overlays)
 * ever carries it.
 */

import { Idea } from '../../lib/stuff/Idea';
import type { VetoResult } from '../../lib/errors';
import type { EvictionContext, Stuff } from '../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../lib/security/BoundaryRole';
import { CallSecurity } from '../../lib/security/decorators';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';
import { PressApi } from '../../api/press';
import {
  SubscriptionSourceMixin,
  type Subscription,
} from '../../lib/subscription/SubscriptionSource';
import type { ReleaseFeedFrame, ReleaseRow } from '@saxonberg/types';
import { EventApi, type Subscription as BusSubscription } from '../../api/event';
import { Events, type OfficeChangedEvent } from '../../lib/events';
import { DefaultCalendar } from '../../lib/time/DefaultCalendar';
import { Quantity } from '../../lib/quantity';

/** The publisher an office's line is labeled with: the Compact's press. */
const COMPACT_PRESS = '/compact/press';

/** The protocol's registry is the only caller of a source's three methods. */
const SubscriptionSourceCallers = SecurityPolicies.FromModule('/platform/idea/SubscriptionRegistry');

export default class PressFeedSource extends SubscriptionSourceMixin(Idea) {
  /** Engine bookkeeping: the framework's own index, not world state. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** A process-lifetime singleton is never culled by the residency sweep. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** Runtime: every open subscription — the window is everyone's. */
  private subs: Set<Subscription> = new Set();
  /** Runtime: the bus listener for an office changing hands (D7). */
  private officeChanged: BusSubscription<unknown> | null = null;

  public override async onCreate(context?: unknown): Promise<void> {
    await super.onCreate(context);
    this.officeChanged?.unsubscribe();
    this.officeChanged = EventApi.on(Events.OfficeChanged, (payload: unknown) => {
      this.passOfficeLine(payload as OfficeChangedEvent);
    });
  }

  public override onDestruct(): void {
    this.officeChanged?.unsubscribe();
    this.officeChanged = null;
    super.onDestruct();
  }

  /**
   * Push an office's line to every open subscription as one passing row
   * (D7, D27): the Compact's notice, not a release — nothing stores it.
   */
  private passOfficeLine(event: OfficeChangedEvent): void {
    const row: ReleaseRow = {
      releaseId: `office:${event.at}:${event.officeKey}`,
      publisher: COMPACT_PRESS,
      realm: 'ooc',
      kind: 'notice',
      headline: event.line,
      body: '',
      publishedAt: event.at,
      publishedOn: DefaultCalendar.singleton().formatDate(Quantity.of(event.at, 's')),
      pinned: false,
    };
    for (const sub of this.subs) sub.push([{ op: 'replace', key: row.releaseId, fields: row }]);
  }

  @CallSecurity(SubscriptionSourceCallers)
  public override openSubscription(sub: Subscription, _params: unknown): ReleaseRow[] {
    this.subs.add(sub);
    return PressApi.recent().map((b) => PressApi.toRow(b));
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
    const change =
      frame.action === 'upsert'
        ? { op: 'replace' as const, key: frame.row.releaseId, fields: frame.row }
        : { op: 'remove' as const, key: frame.releaseId };
    for (const sub of this.subs) sub.push([change]);
  }
}
