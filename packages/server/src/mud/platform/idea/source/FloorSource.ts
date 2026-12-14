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
 * it (`SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null, { body, isDefault })`)
 * after every write it files and every position cast or dropped, which
 * covers each reconcile that appended (an append is a filing). The poke
 * names no holder; it names the body written.
 *
 * One flush per beat (`ScheduleApi.schedule(0, …)`, `WhichSource`'s shape),
 * and one read per distinct scope in a flush however many screens hold it.
 *
 * ⭐⭐ **`mine` is a scope that is not everyone's** (D114, owner
 * 2026-12-11): the viewer's own positions, ballots and seats, read by the
 * subscription's OWN body as itself (`Citizen.ownFloor`) and pushed to that
 * subscription alone — never shared between subscriptions, never read for a
 * holder the session does not drive. A floor poke (`null`) re-reads it with
 * every scope; a ballot pokes its voter's body, which re-reads only that
 * body's `mine`.
 *
 * ⭐ **`bodies` is the viewer's too** (D157): the bodies whose roll admits
 * them, for the rail — read as itself, pushed to that subscription alone,
 * re-read at any body's write and when the viewer's own body is poked.
 * ⚠ A membership change does not poke: the list is current at the next
 * floor write or a re-opened page (D114's caveat).
 *
 * ⭐⭐ **A scope that names a body (`in`, bodies D141) is not everyone's
 * either** (D178): a body's books may be private to its members, and a
 * flush has no viewer — so every scope with `in` is read by its
 * subscription's own body as itself, with that body's own right to read
 * (`Citizen.ownFloor`), and never shared: a reader and a non-reader of a
 * private body subscribed to the same scope in one flush each get their
 * own answer (the books, or the store's refusal). The default body's
 * scopes (no `in` — the Compact's, public) are read once for everyone.
 * A floor poke names the body written (`FloorPoke`): the default body's
 * scopes re-read for the default body, a named scope for a body its word
 * names.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { Refusal, type VetoResult } from '../../../lib/errors';
import type { EvictionContext, Stuff } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { ScheduleApi } from '../../../api/schedule';
import { FloorApi, type FloorPoke } from '../../../api/floor';
import { GrammarApi } from '../../../api/grammar';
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
  /** The subscriptions a poke since the last flush reaches — they re-read at the next beat. */
  private due: Set<Subscription> = new Set();
  private flushing = false;

  @CallSecurity(SubscriptionSourceCallers)
  public override async openSubscription(
    sub: Subscription,
    params: unknown,
  ): Promise<FloorSnapshot | SubscriptionRefusal> {
    const p = this.paramsOf(params);
    if (p === null) return { refused: true, reason: 'resolve', detail: 'a floor scope is docket, bill, chamber, election, mine or bodies' };
    const answer = await this.readFor(sub, p);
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
    this.due.delete(sub);
  }

  /**
   * The floor may have changed (`FloorLogic`, after a write: `null`) — every
   * scope re-reads at the next beat; or one body's own part did (its ballot)
   * — only that body's `mine` subscriptions re-read.
   */
  @CallSecurity(SubscriptionSourceCallers)
  public override pokeSubscriptions(holder: Stuff | null, hint?: unknown): void {
    if (this.subs.size === 0) return;
    if (holder === null) {
      const poke = (hint ?? null) as FloorPoke | null;
      for (const sub of this.subs) {
        if (poke !== null && !this.reads(sub, poke)) continue;
        sub.noteCause();
        this.due.add(sub);
      }
      if (this.due.size === 0) return;
    } else {
      for (const sub of this.subs) {
        const scope = (sub.state as SentState).params.scope;
        if ((scope !== 'mine' && scope !== 'bodies') || sub.holder() !== holder) continue;
        sub.noteCause();
        this.due.add(sub);
      }
      if (this.due.size === 0) return;
    }
    this.arm();
  }

  /**
   * Does a write to the poke's body reach this subscription? A scope of the
   * default body for the default body's writes; a scope naming a body for
   * a body its word names (`GrammarApi.pathAmong`, the one naming rule).
   * `mine` reads its body's part, as any scope does.
   */
  private reads(sub: Subscription, poke: FloorPoke): boolean {
    // D157: the bodies a viewer is on the roll of re-read at any body's write.
    if ((sub.state as SentState).params.scope === 'bodies') return true;
    const named = (sub.state as SentState).params.in;
    if (named === undefined) return poke.isDefault;
    return GrammarApi.pathAmong(named, [poke.body]).kind === 'one';
  }

  /** A scope as the client asked it, or null for one this source does not answer. */
  private paramsOf(params: unknown): FloorSubscriptionParams | null {
    const p = (params ?? {}) as Partial<Record<string, unknown>>;
    const house = typeof p['house'] === 'string' ? { house: p['house'] } : {};
    // D141: the body, as `--in` names it; absent (or blank), the default body.
    const named = typeof p['in'] === 'string' && p['in'].trim() !== '' ? { in: p['in'].trim() } : {};
    switch (p['scope']) {
      case 'docket':
        return { scope: 'docket', ...named };
      case 'bill':
        return typeof p['bill'] === 'number' && Number.isInteger(p['bill']) ? { scope: 'bill', bill: p['bill'], ...named } : null;
      case 'chamber':
        return { scope: 'chamber', ...house, ...named };
      case 'election':
        return { scope: 'election', ...house, ...named };
      case 'mine':
        return { scope: 'mine', ...named };
      case 'bodies':
        // The bodies the viewer is on the roll of name no body of their own.
        return { scope: 'bodies' };
      default:
        return null;
    }
  }

  /** Is this subscription read for its own viewer alone — `mine`, `bodies`, or any scope naming a body (D114, D157, D178)? */
  private isOwn(p: FloorSubscriptionParams): boolean {
    return p.scope === 'mine' || p.scope === 'bodies' || p.in !== undefined;
  }

  /**
   * ⭐ One subscription's answer: a shared scope read for everyone, or — for
   * `mine` and a scope naming a body — read by the subscription's own body
   * as itself (`Citizen.ownFloor`). A session driving no citizen holds no
   * part of its own, and reads a named body's scope with nobody's right to
   * read it (a private body's then refuses).
   */
  private async readFor(sub: Subscription, p: FloorSubscriptionParams): Promise<FloorSnapshot | Refusal> {
    const holder = sub.holder();
    const citizen = holder !== null && MixinApi.isCitizen(holder) ? holder : null;
    if (p.scope === 'mine') {
      if (citizen === null) return { scope: 'mine', mine: { positions: [], ballots: [], seats: [], executive: false } };
      const inBody = p.in;
      const mine = await citizen.ownFloor(() => FloorApi.mine(inBody));
      return mine instanceof Refusal ? mine : { scope: 'mine', mine };
    }
    if (p.scope === 'bodies') {
      // D157: a session driving no citizen is on no body's roll.
      if (citizen === null) return { scope: 'bodies', bodies: [] };
      return { scope: 'bodies', bodies: await citizen.ownFloor(() => FloorApi.myBodies()) };
    }
    if (p.in === undefined || citizen === null) return this.read(p);
    return citizen.ownFloor(() => this.read(p));
  }

  /**
   * The scope's answer, from `FloorApi`'s own read — or that read's refusal
   * (no such bill, no such house, no such body, a private body's books).
   * ⚠ A non-reader's `chamber` read answers counts alone (R2) — the
   * terminal's line, not the screen's: the screen serves the body's readers
   * (D152), so it is the store's refusal here.
   */
  private async read(p: Exclude<FloorSubscriptionParams, { scope: 'mine' } | { scope: 'bodies' }>): Promise<FloorSnapshot | Refusal> {
    try {
      switch (p.scope) {
        case 'docket': {
          const docket = await FloorApi.docket(p.in);
          return docket instanceof Refusal ? docket : { scope: 'docket', docket };
        }
        case 'bill': {
          const bill = await FloorApi.bill(String(p.bill), p.in);
          return bill instanceof Refusal ? bill : { scope: 'bill', bill };
        }
        case 'chamber': {
          if (p.house === undefined) {
            const chambers = await FloorApi.chambers(p.in);
            if (chambers instanceof Refusal) return chambers;
            if (!Array.isArray(chambers)) return new Refusal('document-read-denied', { path: String(p.in ?? '') });
            return { scope: 'chamber', chambers };
          }
          const one = await FloorApi.chamber(p.house, p.in);
          return one instanceof Refusal ? one : { scope: 'chamber', chambers: [one] };
        }
        case 'election': {
          if (p.house === undefined) {
            const elections = await FloorApi.elections(p.in);
            return elections instanceof Refusal ? elections : { scope: 'election', elections };
          }
          const one = await FloorApi.election(p.house, p.in);
          return one instanceof Refusal ? one : { scope: 'election', elections: [one] };
        }
      }
    } catch (err) {
      // A body named that is no body (or two) is the read's refusal, thrown
      // by its naming (D122) — the subscription's answer, not a failure.
      if (err instanceof Refusal) return err;
      throw err;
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
      const only = this.due;
      this.due = new Set();
      // One read per distinct public scope, however many screens hold it —
      // all asked at once, so they share the floor's one reconcile. Each
      // `mine` is read for its own subscription alone (D114).
      const subs = [...this.subs].filter((sub) => sub.isOpen() && only.has(sub));
      const reads = new Map<string, Promise<FloorSnapshot | Refusal>>();
      // ⭐ D178: `mine` and every scope naming a body are read per viewer.
      const ownSubs = subs.filter((sub) => this.isOwn((sub.state as SentState).params));
      for (const sub of subs) {
        const params = (sub.state as SentState).params;
        if (this.isOwn(params)) continue;
        const key = JSON.stringify(params);
        if (!reads.has(key)) reads.set(key, this.readFor(sub, params));
      }
      const [ownRead] = await Promise.all([
        Promise.allSettled(ownSubs.map((sub) => this.readFor(sub, (sub.state as SentState).params))),
        Promise.allSettled(reads.values()),
      ]);
      const mine = new Map(ownSubs.map((sub, i) => [sub, ownRead[i]!]));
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
      if (this.due.size > 0) this.arm();
    }
  }
}
