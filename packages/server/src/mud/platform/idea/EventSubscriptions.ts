/**
 * EventSubscriptions — singleton Idea holding the EventApi side-table:
 * the per-event listener registry and the bounded history ring buffer.
 *
 * Distinct from `EventRegistry`: that one holds event-property
 * *declarations* (and per-property `checkAccess` policies). This one
 * holds runtime *subscriptions* (who's listening) and the bounded
 * recent-payload history. Two singletons, two responsibilities.
 *
 * Lives at `/platform/idea/EventSubscriptions`. The thin `EventApi` facade at
 * `api/event.ts` is the only legitimate caller — every public method
 * here carries `@CallSecurity(FromModule('/api/event#EventApi'))`
 * so external code that grabs the Stuff via `StuffApi.findByTemplatePath`
 * gets a reference but `SecurityError` is thrown on any method call.
 *
 * HMR-aware: reload of `api/event.ts` invalidates only the cached
 * pointer in the Api; subscriber state survives. Reload of THIS file
 * re-clones the Stuff per HotReloadApi's pattern, which resets the
 * subscriber table — listeners must re-register after such a reload.
 */

import { Idea } from '../../lib/stuff/Idea';
import type { VetoResult } from '../../lib/errors';
import type { EvictionContext } from '../../lib/stuff/Stuff';
import { CallSecurity } from '../../lib/security/decorators';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';
import { EventApi } from '../../api/event';
import { TargetedEvents } from '../../lib/events';
import { EventAudiences } from '../../lib/events/EventAudience';

import type { BoundaryRole } from '../../lib/security/BoundaryRole';
/** See WorldClockRegistry — same gate shape, same rationale. */
const EventApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/event#EventApi'),
  SecurityPolicies.SelfOnly,
);

const HISTORY_LIMIT = 100;

/**
 * Structural shape that callers register. The Api creates these in
 * its `on()` body; we hold them in a Set keyed by event name.
 */
export interface SubscriptionRecord {
  __invoke(payload: unknown, ctx: unknown): Promise<void> | void;
  __filter?: (payload: unknown) => boolean;
  __until?: (payload: unknown) => boolean;
  __lastPayload: unknown;
  unsubscribe(): void;
  readonly eventName: string;
  readonly lastPayload: unknown;
}

/**
 * ⚠ What an emit leaves behind for a hundred emits more, so it names nobody:
 * the frame that emitted it holds the acting body, and a ring of those keeps
 * every signed-out character alive in memory after destruct. The live listener
 * gets the frame (`ListenerContext`); the record does not.
 */
export interface HistoryRecord {
  payload: unknown;
  timestamp: number;
}

export default class EventSubscriptions extends Idea {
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
  private subs: Map<string, Set<SubscriptionRecord>> = new Map();
  private history: Map<string, HistoryRecord[]> = new Map();
  /** Who hears which object, for the kinds that name one (`EventAudience`). */
  private audiences = new EventAudiences<SubscriptionRecord>(TargetedEvents);

  /** `EventApi` keeps this pointer; one that is gone must not answer for the next. */
  public override onDestruct(): void {
    this.audiences.retired = true;
    super.onDestruct();
  }

  @CallSecurity(EventApiCallers)
  public getAudiences(): EventAudiences<SubscriptionRecord> {
    return this.audiences;
  }

  /* ─── subscription registration ─── */

  @CallSecurity(EventApiCallers)
  public addSubscription(name: string, sub: SubscriptionRecord, about?: Iterable<string>): void {
    let set = this.subs.get(name);
    if (!set) {
      set = new Set();
      this.subs.set(name, set);
    }
    set.add(sub);
    this.audiences.of(name)?.join(sub, about);
  }

  @CallSecurity(EventApiCallers)
  public removeSubscription(name: string, sub: SubscriptionRecord): void {
    const set = this.subs.get(name);
    if (!set) return;
    set.delete(sub);
    this.audiences.of(name)?.leave(sub);
    if (set.size === 0) this.subs.delete(name);
  }

  /**
   * Snapshot the live subscriber set for `name` so listeners that
   * mutate the set during dispatch (e.g. `until`-driven unsubscribe)
   * don't trip "modified during iteration" surprises. Returns `null`
   * when no subscribers are registered — the caller can short-circuit
   * the fan-out. For a kind that names one object, only those who hear
   * about the `target` of this payload.
   */
  @CallSecurity(EventApiCallers)
  public snapshotSubscribers(name: string, payload: unknown): SubscriptionRecord[] | null {
    const audience = this.audiences.of(name);
    if (audience !== undefined) {
      return audience.hearing((payload as { target?: unknown } | null | undefined)?.target);
    }
    const set = this.subs.get(name);
    if (!set || set.size === 0) return null;
    return [...set];
  }

  /* ─── history (bounded ring buffer) ─── */

  @CallSecurity(EventApiCallers)
  public recordHistory(name: string, entry: HistoryRecord): void {
    let hist = this.history.get(name);
    if (!hist) {
      hist = [];
      this.history.set(name, hist);
    }
    hist.push(entry);
    if (hist.length > HISTORY_LIMIT) {
      hist.splice(0, hist.length - HISTORY_LIMIT);
    }
  }

  @CallSecurity(EventApiCallers)
  public getHistory(name: string, limit?: number): HistoryRecord[] {
    const hist = this.history.get(name) ?? [];
    if (typeof limit === 'number') {
      return hist.slice(Math.max(0, hist.length - limit));
    }
    return [...hist];
  }

  /** How many subscriptions stand, on every event — the soak's growth read (sweep-2 PG4). */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/TestHarnessLogic#TestHarnessLogic'))
  public subscriptionCount(): number {
    let n = 0;
    for (const set of this.subs.values()) n += set.size;
    return n;
  }

  /* ─── test seam ─── */

  @CallSecurity(EventApiCallers)
  public _clearAll(): void {
    this.subs.clear();
    this.audiences.clear();
    this.history.clear();
  }
}

