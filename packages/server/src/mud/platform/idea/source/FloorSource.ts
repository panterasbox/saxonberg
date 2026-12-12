/**
 * ⭐ FloorSource — the legislature as the Govern screen shows it (floor S16).
 *
 * One subscription keeps one SCOPE current: the docket, one bill by its
 * number, the houses (one by its word, or all three), or the elections
 * (one house's, or every seat's). Each answer is `FloorApi`'s own public
 * read — the client derives no count of its own — pushed whole under one
 * key, the scope's word, when it changed, and never on a beat where it did
 * not.
 *
 * ⭐ P17: it is told by a METHOD CALL, never an event — `FloorLogic` pokes
 * it (`SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null)`) after every
 * write it files and every position cast or dropped, which covers each
 * reconcile that appended (an append is a filing). The answer is
 * everyone's (every read is public), so the poke names no holder.
 *
 * One flush per beat (`ScheduleApi.schedule(0, …)`, `WhichSource`'s shape),
 * and one read per distinct scope in a flush however many screens hold it.
 *
 * ⭐⭐ **`mine` is the one scope that is not everyone's** (D114, owner
 * 2026-12-11): the viewer's own positions, ballots and seats, read by the
 * subscription's OWN body as itself (`Citizen.ownFloor`) and pushed to that
 * subscription alone — never shared between subscriptions, never read for a
 * holder the session does not drive. A floor poke (`null`) re-reads it with
 * every scope; a ballot pokes its voter's body, which re-reads only that
 * body's `mine`.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { Refusal, type VetoResult } from '../../../lib/errors';
import type { EvictionContext, Stuff } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { ScheduleApi } from '../../../api/schedule';
import { FloorApi } from '../../../api/floor';
import { MixinApi } from '../../../api/mixin';
import {
  SubscriptionSourceMixin,
  type Subscription,
  type SubscriptionRefusal,
} from '../../../lib/subscription/SubscriptionSource';
import type { FloorSnapshot, FloorSubscriptionParams } from '@saxonberg/types';

/** The protocol's registry is the only caller of a source's methods. */
const SubscriptionSourceCallers = SecurityPolicies.FromModule('/platform/idea/registry/SubscriptionRegistry');

/** One subscription's own state: what it asked, and the JSON it last sent. */
interface SentState {
  params: FloorSubscriptionParams;
  json: string;
}

export default class FloorSource extends SubscriptionSourceMixin(Idea) {
  /** Engine bookkeeping: the framework's own index, not world state. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** A source standing for open subscriptions is never culled. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /** Runtime: every open subscription — the answers are everyone's. */
  private subs: Set<Subscription> = new Set();
  /** Every scope wants re-reading (a floor poke). */
  private dirty = false;
  /** Only these `mine` subscriptions do (their body's ballot). */
  private dirtyMine: Set<Subscription> = new Set();
  private flushing = false;

  @CallSecurity(SubscriptionSourceCallers)
  public override async openSubscription(
    sub: Subscription,
    params: unknown,
  ): Promise<FloorSnapshot | SubscriptionRefusal> {
    const p = this.paramsOf(params);
    if (p === null) return { refused: true, reason: 'resolve', detail: 'a floor scope is docket, bill, chamber or election' };
    const answer = p.scope === 'mine' ? await this.readMine(sub) : await this.read(p);
    if (answer instanceof Refusal) return { refused: true, reason: 'resolve', detail: answer.reason };
    if (!sub.isOpen()) return { refused: true, reason: 'closed', detail: 'unsubscribed while opening' };
    const state: SentState = { params: p, json: JSON.stringify(answer) };
    sub.state = state;
    this.subs.add(sub);
    return answer;
  }

  @CallSecurity(SubscriptionSourceCallers)
  public override closeSubscription(sub: Subscription): void {
    this.subs.delete(sub);
    this.dirtyMine.delete(sub);
  }

  /**
   * The floor may have changed (`FloorLogic`, after a write: `null`) — every
   * scope re-reads at the next beat; or one body's own part did (its ballot)
   * — only that body's `mine` subscriptions re-read.
   */
  @CallSecurity(SubscriptionSourceCallers)
  public override pokeSubscriptions(holder: Stuff | null, _hint?: unknown): void {
    if (this.subs.size === 0) return;
    if (holder === null) {
      for (const sub of this.subs) sub.noteCause();
      this.dirty = true;
    } else {
      for (const sub of this.subs) {
        if ((sub.state as SentState).params.scope !== 'mine' || sub.holder() !== holder) continue;
        sub.noteCause();
        this.dirtyMine.add(sub);
      }
      if (this.dirtyMine.size === 0) return;
    }
    this.arm();
  }

  /** A scope as the client asked it, or null for one this source does not answer. */
  private paramsOf(params: unknown): FloorSubscriptionParams | null {
    const p = (params ?? {}) as Partial<Record<string, unknown>>;
    const house = typeof p['house'] === 'string' ? { house: p['house'] } : {};
    switch (p['scope']) {
      case 'docket':
        return { scope: 'docket' };
      case 'bill':
        return typeof p['bill'] === 'number' && Number.isInteger(p['bill']) ? { scope: 'bill', bill: p['bill'] } : null;
      case 'chamber':
        return { scope: 'chamber', ...house };
      case 'election':
        return { scope: 'election', ...house };
      case 'mine':
        return { scope: 'mine' };
      default:
        return null;
    }
  }

  /**
   * ⭐ The subscription's own body's part (D114), read by that body as
   * itself. A session driving no citizen (no player body) holds nothing.
   */
  private async readMine(sub: Subscription): Promise<FloorSnapshot | Refusal> {
    const holder = sub.holder();
    if (holder === null || !MixinApi.isCitizen(holder)) {
      return { scope: 'mine', mine: { positions: [], ballots: [], seats: [], executive: false } };
    }
    const mine = await holder.ownFloor();
    return mine instanceof Refusal ? mine : { scope: 'mine', mine };
  }

  /** The scope's answer, from `FloorApi`'s own read — or that read's refusal (no such bill, no such house). */
  private async read(p: Exclude<FloorSubscriptionParams, { scope: 'mine' }>): Promise<FloorSnapshot | Refusal> {
    switch (p.scope) {
      case 'docket': {
        const docket = await FloorApi.docket();
        return docket instanceof Refusal ? docket : { scope: 'docket', docket };
      }
      case 'bill': {
        const bill = await FloorApi.bill(String(p.bill));
        return bill instanceof Refusal ? bill : { scope: 'bill', bill };
      }
      case 'chamber': {
        if (p.house === undefined) {
          const chambers = await FloorApi.chambers();
          return chambers instanceof Refusal ? chambers : { scope: 'chamber', chambers };
        }
        const one = await FloorApi.chamber(p.house);
        return one instanceof Refusal ? one : { scope: 'chamber', chambers: [one] };
      }
      case 'election': {
        if (p.house === undefined) {
          const elections = await FloorApi.elections();
          return elections instanceof Refusal ? elections : { scope: 'election', elections };
        }
        const one = await FloorApi.election(p.house);
        return one instanceof Refusal ? one : { scope: 'election', elections: [one] };
      }
    }
  }

  private arm(): void {
    if (this.flushing) return;
    this.flushing = true;
    // `flush` catches everything it does, so the promise it returns never rejects.
    ScheduleApi.schedule(0, () => this.flush());
  }

  private async flush(): Promise<void> {
    try {
      const all = this.dirty;
      this.dirty = false;
      const only = this.dirtyMine;
      this.dirtyMine = new Set();
      // One read per distinct public scope, however many screens hold it —
      // all asked at once, so they share the floor's one reconcile. Each
      // `mine` is read for its own subscription alone (D114).
      const subs = [...this.subs].filter((sub) => sub.isOpen() && (all || only.has(sub)));
      const reads = new Map<string, Promise<FloorSnapshot | Refusal>>();
      const mineSubs = subs.filter((sub) => (sub.state as SentState).params.scope === 'mine');
      for (const sub of subs) {
        const params = (sub.state as SentState).params;
        if (params.scope === 'mine') continue;
        const key = JSON.stringify(params);
        if (!reads.has(key)) reads.set(key, this.read(params));
      }
      const [mineRead] = await Promise.all([
        Promise.allSettled(mineSubs.map((sub) => this.readMine(sub))),
        Promise.allSettled(reads.values()),
      ]);
      const mine = new Map(mineSubs.map((sub, i) => [sub, mineRead[i]!]));
      for (const sub of subs) {
        if (!sub.isOpen()) continue;
        const state = sub.state as SentState;
        let answer: FloorSnapshot | Refusal;
        const own = mine.get(sub);
        if (own !== undefined) {
          if (own.status === 'rejected') {
            // One viewer's read failing ends THEIR subscription, in a word; the others still push.
            this.subs.delete(sub);
            sub.fail('resolve', own.reason instanceof Error ? own.reason.message : String(own.reason));
            continue;
          }
          answer = own.value;
        } else {
          answer = await reads.get(JSON.stringify(state.params))!;
        }
        if (answer instanceof Refusal) {
          // The bill is gone (the nightly wipe): the subscription ends, said in a word.
          this.subs.delete(sub);
          sub.fail('resolve', answer.reason);
          continue;
        }
        const json = JSON.stringify(answer);
        if (json === state.json) continue;
        state.json = json;
        sub.push([{ op: 'replace', key: answer.scope, fields: answer }]);
      }
    } catch (err) {
      // @quiet a background push has no caller to refuse to: the warning is
      // the record, the screen keeps its last answer, and the next poke re-reads.
      console.warn(`FloorSource: a flush failed: ${(err as Error).message}`);
    } finally {
      this.flushing = false;
      if (this.dirty || this.dirtyMine.size > 0) this.arm();
    }
  }
}
