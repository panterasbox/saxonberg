/**
 * NotificationsSource — the two lists as the open card shows them (the inbox
 * build, D9, D26): the inbox with what waits on the person, and their phone's
 * screen. The source behind a kept `notifications` card: it reads the whole
 * answer again when it is poked and pushes it under one key, `answer`, when it
 * changed.
 *
 * ⭐ It is poked where something it shows moves: an entry filed or read, an app
 * installed or gone, a phone switched or put away; and, with nobody named, when
 * an application or a case moves, since whom that waits on is asked at the read
 * and never kept. A card nobody has open costs nothing.
 *
 * One flush per beat per holder (`ScheduleApi.schedule(0, …)`), the cause noted
 * at the poke, as `WhichSource` does. Each holder is only ever sent their own.
 */

import { Idea } from '../../../lib/stuff/Idea';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext, Stuff } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { MixinApi } from '../../../api/mixin';
import { ScheduleApi } from '../../../api/schedule';
import { DiagnosticApi } from '../../../api/diagnostics';
import { SecurityApi } from '../../../api/security';
import type { SubjectSubscriber } from '../../../lib/forum/SubjectSubscriber';
import {
  SubscriptionSourceMixin,
  type Subscription,
  type SubscriptionRefusal,
} from '../../../lib/subscription/SubscriptionSource';
import type { NotificationsAnswer, NotificationsSubscriptionParams } from '@saxonberg/types';

/** The protocol's registry is the only caller of a source's three methods. */
const SubscriptionSourceCallers = SecurityPolicies.FromModule('/platform/idea/registry/SubscriptionRegistry');

/** The one key the answer is replaced under. */
const KEY = 'answer';

/** One subscription's own state: which list it is about, and what it last sent. */
interface SentState {
  holder: Stuff;
  shows: 'inbox' | 'phone';
  json: string;
}

/**
 * Both lists of `holder`, read where they stand, as when they opened it: what is
 * filed outside pokes the card of somebody inside a circle. ⛔ A function, never a
 * method of the source, which anybody could hand a holder of their own making.
 */
function cardOf(source: Stuff, holder: Stuff & SubjectSubscriber, shows: SentState['shows']): Promise<NotificationsAnswer> {
  return SecurityApi.atReceiver(holder, () => holder.notificationsCard(shows), source);
}

export default class NotificationsSource extends SubscriptionSourceMixin(Idea) {
  /** Engine bookkeeping: the framework's own index, not world state. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** A source standing for open subscriptions is never culled. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** Runtime: each holder's open subscriptions. */
  private byHolder: Map<Stuff, Set<Subscription>> = new Map();
  /** Runtime: whose answer may have moved since the last flush. */
  private dirty: Set<Stuff> = new Set();
  private flushing = false;

  @CallSecurity(SubscriptionSourceCallers)
  public override async openSubscription(
    sub: Subscription,
    params: unknown,
  ): Promise<NotificationsAnswer | SubscriptionRefusal> {
    const holder = sub.holder();
    if (!holder || !MixinApi.isSubjectSubscriber(holder)) {
      return { refused: true, reason: 'permission', detail: 'the session drives no body with an inbox' };
    }
    const shows = (params as NotificationsSubscriptionParams | undefined)?.shows === 'phone' ? 'phone' : 'inbox';
    const state: SentState = { holder, shows, json: '' };
    sub.state = state;
    let set = this.byHolder.get(holder);
    if (!set) {
      set = new Set();
      this.byHolder.set(holder, set);
    }
    // Before the read: what moves while it reads is read again after it.
    set.add(sub);
    const answer = await cardOf(this, holder, shows);
    state.json = JSON.stringify(answer);
    if (!sub.isOpen()) return { refused: true, reason: 'closed', detail: 'unsubscribed while opening' };
    return answer;
  }

  @CallSecurity(SubscriptionSourceCallers)
  public override closeSubscription(sub: Subscription): void {
    const holder = (sub.state as SentState | undefined)?.holder;
    if (!holder) return;
    const set = this.byHolder.get(holder);
    set?.delete(sub);
    if (set && set.size === 0) {
      this.byHolder.delete(holder);
      this.dirty.delete(holder);
    }
  }

  /** Something `holder` is shown moved; `null`: something waits on somebody else now. */
  @CallSecurity(SubscriptionSourceCallers)
  public override pokeSubscriptions(holder: Stuff | null, _hint?: unknown): void {
    for (const h of holder === null ? [...this.byHolder.keys()] : [holder]) {
      const subs = this.byHolder.get(h);
      if (subs === undefined) continue;
      for (const sub of subs) sub.noteCause();
      this.dirty.add(h);
    }
    this.arm();
  }

  private arm(): void {
    if (this.flushing || this.dirty.size === 0) return;
    this.flushing = true;
    // `flush` answers for what goes wrong in it, so its promise never rejects.
    ScheduleApi.schedule(0, () => this.flush());
  }

  private async flush(): Promise<void> {
    const batch = [...this.dirty];
    this.dirty.clear();
    for (const holder of batch) {
      if (holder.isDestroyed() || !MixinApi.isSubjectSubscriber(holder)) continue;
      try {
        for (const sub of [...(this.byHolder.get(holder) ?? [])]) {
          const state = sub.state as SentState;
          const answer = await cardOf(this, holder, state.shows);
          const json = JSON.stringify(answer);
          if (!sub.isOpen() || json === state.json) continue;
          state.json = json;
          sub.push([{ op: 'replace', key: KEY, fields: answer }]);
        }
      } catch (err) {
        // The card keeps its last answer, and the next poke reads again.
        void DiagnosticApi.record({
          path: this.getTemplatePath(),
          message: `the open notifications card was not kept current: ${(err as Error).message}`,
          stack: (err as Error).stack ?? null,
        }).catch((lost: unknown) => console.warn(`NotificationsSource: an open card was not kept current (${holder.getIdentityPath()}), and that was not kept`, lost));
      }
    }
    this.flushing = false;
    this.arm();
  }
}
