/**
 * EventApi — thin facade over `EventRegistry` (event-property
 * declarations) and `EventSubscriptions` (runtime listener registry +
 * history).
 *
 * Two-layer reactivity sits alongside this bus: the **Witness pattern**
 * (object-local hooks on Mobile / Container / Containable / Exitable /
 * HasInteractive) handles "X happened to a known target." EventApi
 * handles "X happened, no specific receiver yet" — login, server-wide
 * lifecycle, audit streams.
 *
 * Storage / gate:
 *   - `EventRegistry` (existing) — event-property declarations and the
 *     per-property `checkAccess` policies; `setProp` is the emit gate.
 *   - `EventSubscriptions` (this refactor) — the runtime listener
 *     side-table and the bounded ring-buffer history. Methods carry
 *     `@CallSecurity(FromModule('/api/event#EventApi'))` so the
 *     subscription state has one calling surface — this one.
 *
 * Dispatch is non-blocking and isolated: `emit` enqueues a microtask,
 * each listener runs in a fresh `EventDispatch` frame, and a thrown
 * listener doesn't break siblings or the emitter.
 *
 * The narrow-entry pattern: `EventApi` is the only legitimate path to
 * either Stuff's state. State has one home, one calling surface, and
 * one structurally-enforced path between them.
 */

import { ExecutionContextApi, FrameKind } from './execution-context';
import { SecurityApi } from './security';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { ModuleApi } from './module';
import { MixinApi } from './mixin';
import type { Stuff } from '../lib/stuff/Stuff';
import { SecurityError } from '../lib/security/errors';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { Events, TargetedEvents, type EventName } from '../lib/events';
import type { EventAudiences } from '../lib/events/EventAudience';
import {
  Property,
  PropOperations,
  type PropAccessCheck,
  type PropValue,
} from '../lib/stuff/Propertied';
import type EventRegistry from '../platform/idea/registry/EventRegistry';
import type EventSubscriptions from '../platform/idea/EventSubscriptions';
import type { SubscriptionRecord } from '../platform/idea/EventSubscriptions';
import { FieldChangedEvent } from '../lib/events/FieldChangedEvent';

/**
 * A class reference used in emit/subscribe allowlists. Entries are
 * compared by identity against the call-stack originator, never called
 * or constructed. Matching on the `prototype` property (which every
 * class object carries) accepts any class — including the Api
 * singletons whose `private constructor` would be rejected by an
 * `abstract new (...)` construct-signature type.
 */
type OriginatorRef = { readonly prototype: unknown };

/**
 * Listener invocation context. The triggering frame is the proxy /
 * decorator frame that wrapped whichever method called `emit` —
 * useful for attribution without inheriting the originator's
 * permissions (listeners run in a fresh `EventDispatch` frame).
 */
export interface ListenerContext {
  triggeringContext: {
    caller: unknown | null;
    target: unknown | null;
    method: string;
  } | null;
}

export type Listener<T> = (
  payload: T,
  ctx: ListenerContext
) => void | Promise<void>;

export interface SubscribeOptions<T> {
  /** Pre-dispatch predicate; false skips this listener for the call. */
  filter?: (payload: T) => boolean;
  /** Post-dispatch predicate; true unsubscribes the listener. */
  until?: (payload: T) => boolean;
  /**
   * The objects (stuffIds) this listener cares about, for a kind whose
   * payload names one (`TargetedEvents`); empty = none yet, `watch` adds
   * them. ⭐ Absent, the listener hears every fire of the kind, and so
   * every setter in the game pays for a full emit while it listens.
   */
  about?: Iterable<string>;
}

export interface Subscription<T = unknown> {
  unsubscribe(): void;
  /**
   * Care about one more object (a listener opened with `about`). A fire
   * about it from earlier in this same turn is still delivered.
   */
  watch(stuffId: string): void;
  /**
   * Stop caring about an object. A fire already on its way when this is
   * called still arrives, as it does after `unsubscribe`.
   */
  unwatch(stuffId: string): void;
  readonly eventName: string;
  /** The most recent payload seen by `emit`, or `null` if none yet. */
  readonly lastPayload: T | null;
}

interface InternalSubscription<T> extends Subscription<T> {
  __invoke(payload: T, ctx: ListenerContext): Promise<void> | void;
  __filter?: (payload: T) => boolean;
  __until?: (payload: T) => boolean;
  __lastPayload: T | null;
}

function findClassFrame(
  stack: ReadonlyArray<{ target: unknown }>,
  cls: unknown
): number {
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i]!.target === cls) return i;
  }
  return -1;
}

function originatorMatches(
  originator: unknown,
  allowed: OriginatorRef[]
): boolean {
  if (originator == null) return false;
  // Static-decorator frames: target IS the class.
  if (typeof originator === 'function') {
    return allowed.some(
      (c) =>
        originator === c ||
        (originator as { prototype?: unknown }).prototype instanceof
          (c as new (...a: unknown[]) => object)
    );
  }
  // Instance-method frames: target is an instance.
  return allowed.some(
    (c) => originator instanceof (c as new (...a: unknown[]) => object)
  );
}

/**
 * Structural shape for an event that rides the EventApi bus. Any
 * object with a `kind` discriminator and a `payload` qualifies.
 */
export interface BusEvent<P = unknown> {
  readonly kind: string;
  readonly payload: P;
}

/**
 * Constructor shape for class-based `EventApi.fire` / `on` overloads.
 */
export interface EventClassCtor<E extends BusEvent<unknown>> {
  readonly KIND: string;
  new (...args: never[]): E;
}

/** Extract the payload type from an event class. */
type PayloadOf<E> = E extends BusEvent<infer P> ? P : never;

/* ─────────────────────────── EventApi ─────────────────────────── */

export class EventApi {
  static #registryRef: EventRegistry | null = null;
  /**
   * The subscriber store and, taken from it once, its table of who hears
   * which object: a fire asks that table before any gate (`EventAudience`).
   */
  static #standing: {
    subs: EventSubscriptions;
    audiences: EventAudiences<SubscriptionRecord>;
  } | null = null;
  static #subsClass: (new () => EventSubscriptions) | null = null;

  /**
   * Subscribe-ownership ledger for `restrictSubscribe`: event name → the
   * set of owner class *names* that have claimed its receive side. Keyed by
   * name (not class identity) so a hot-reload — which mints a fresh class
   * object of the same name — re-asserts its own claim, while a different
   * class (an author trying to hijack a sensitive tap) is refused.
   */
  static #subscribeOwners = new Map<string, Set<string>>();

  /** @internal — called from `obj/EventSubscriptions.ts` module body. */
  public static _registerSubsClass(cls: new () => EventSubscriptions): void {
    EventApi.#subsClass = cls;
  }

  /**
   * Resolve the singleton EventRegistry via the `byTemplatePath`
   * index. Cached after the first lookup. Returns `null` if the
   * registry hasn't been bootstrapped yet — `emit` skips silently
   * in that case so very-early-boot emit sites don't crash.
   */
  static #registry(): EventRegistry | null {
    if (this.#registryRef) return this.#registryRef;
    const reg = StuffApi.findByTemplatePath<EventRegistry>(
      '/platform/idea/registry/EventRegistry'
    );
    if (!reg) return null;
    this.#registryRef = reg;
    return reg;
  }

  /**
   * Resolve the singleton EventSubscriptions, lazy-creating a transient
   * in-memory instance if `BootstrapManager.run()` hasn't seeded one
   * yet. Returns `null` when neither the bootstrap nor the class
   * registration has happened (early-boot emits short-circuit on
   * this).
   */
  static #subs(): EventSubscriptions | null {
    if (this.#standing && !this.#standing.audiences.retired) return this.#standing.subs;
    const existing = StuffApi.findByTemplatePath<EventSubscriptions>(
      '/platform/idea/EventSubscriptions'
    );
    if (existing) return this.#stand(existing);
    this.#standing = null;
    if (!EventApi.#subsClass) return null;
    const sub = StuffApi.createSync<EventSubscriptions>(
      () => new EventApi.#subsClass!(),
    );
    sub.setTemplatePath('/platform/idea/EventSubscriptions');
    return this.#stand(sub);
  }

  static #stand(subs: EventSubscriptions): EventSubscriptions {
    this.#standing = { subs, audiences: subs.getAudiences() };
    return subs;
  }

  /**
   * ⭐ May this fire stop here? Only for a kind that names one object, and
   * only when every listener names its objects and none named this one.
   * With no store standing yet the answer is no: the emit goes the full way.
   */
  static #nobodyHears(name: string, payload: unknown): boolean {
    const audiences = this.#standing?.audiences;
    if (audiences === undefined || audiences.retired) return false;
    return audiences.of(name)?.passesOver(payload) ?? false;
  }

  /**
   * Build an access-check function for an event property. Two checks:
   *
   *   1. Defense — `setProp`/`getProp` on the registry must have come
   *      via EventApi. Even if a caller gets the registry instance and
   *      tries to call `setProp` directly, this rejects the bypass.
   *   2. Allowlist — for `Set` (emit), the originating caller's class
   *      must be in `allowed`. `Get` (subscribe) is open by default
   *      because a subscriber has no privilege to leak; tighten with
   *      `EventApi.eventPolicy({ emit, subscribe })` if a specific
   *      event needs it.
   *
   * Stack-walks so intervening frames (e.g. PropertiedMixin's own
   * `checkAccess` proxy mediation) don't break the check.
   */
  public static emittableBy(
    ...allowed: OriginatorRef[]
  ): PropAccessCheck<PropValue> {
    return (_prop, op) => {
      const stack = ExecutionContextApi.getCallStack();

      // Defense: somewhere on the stack, EventApi (the API class
      // itself, target on a static-decorator frame) must be present.
      const eventApiIdx = findClassFrame(stack, EventApi);
      if (eventApiIdx < 0) return false;

      if (op === PropOperations.Get) {
        // Subscribe: only the EventApi-mediated path is permitted; the
        // originator class isn't gated by default.
        return true;
      }
      if (op === PropOperations.Configure) {
        // Reconfigure an event's own access policy — allowed iff
        // EventApi-mediated (the defense above already requires the
        // EventApi frame). The only mediated caller is
        // `restrictSubscribe`, which always tightens; no general
        // "configure" surface is exposed. Lets a consumer re-assert its
        // subscribe restriction after a hot-reload changes its class.
        return true;
      }
      if (op !== PropOperations.Set) {
        return false;
      }
      if (allowed.length === 0) {
        // No allowlist supplied: open emit.
        return true;
      }

      // The originator is the frame just BELOW the EventApi frame.
      const originator = stack[eventApiIdx - 1]?.target;
      return originatorMatches(originator, allowed);
    };
  }

  /**
   * `emittableBy` for an emitter this module cannot import without a load
   * cycle: the originator (the frame just below EventApi's) must be an
   * instance — or the class — whose module id is `moduleId`.
   */
  static #emittableByModule(moduleId: string): PropAccessCheck<PropValue> {
    const base = EventApi.emittableBy();
    return (prop, op, special) => {
      if (!base(prop, op, special)) return false;
      if (op !== PropOperations.Set) return true;
      const stack = ExecutionContextApi.getCallStack();
      const originator = stack[findClassFrame(stack, EventApi) - 1]?.target;
      if (originator == null) return false;
      // A static frame's target is the class; an instance frame's, the instance.
      const id = ModuleApi.lookup(originator as object) ?? ModuleApi.lookup((originator as { constructor: object }).constructor);
      return id === moduleId;
    };
  }

  /**
   * `emittableBy` for a show change (broadcast D61): the originator (the
   * frame just below EventApi's) composes `BroadcastMixin` and the
   * payload's `playerId` is its own streamer's.
   */
  static #emittableByOwnShow(): PropAccessCheck<PropValue> {
    const base = EventApi.emittableBy();
    return (prop, op, special) => {
      if (!base(prop, op, special)) return false;
      if (op !== PropOperations.Set) return true;
      const stack = ExecutionContextApi.getCallStack();
      const originator = stack[findClassFrame(stack, EventApi) - 1]?.target;
      if (originator == null || typeof originator !== 'object') return false;
      const host = originator as Stuff;
      if (!MixinApi.isBroadcastHost(host)) return false;
      const playerId = (special as { playerId?: unknown } | null)?.playerId;
      return typeof playerId === 'string' && playerId === host.getStreamerId();
    };
  }

  /**
   * Companion to `emittableBy` for events that want to gate subscribe
   * (Get) too. Composes both checks; pass `null` for either side to
   * leave it open.
   */
  public static eventPolicy(opts: {
    emit: OriginatorRef[];
    subscribe?: OriginatorRef[] | null;
  }): PropAccessCheck<PropValue> {
    const emitGate = EventApi.emittableBy(...opts.emit);
    return (prop, op, special) => {
      if (
        op === PropOperations.Get &&
        opts.subscribe &&
        opts.subscribe.length > 0
      ) {
        const stack = ExecutionContextApi.getCallStack();
        const eventApiIdx = findClassFrame(stack, EventApi);
        if (eventApiIdx < 0) return false;
        const originator = stack[eventApiIdx - 1]?.target;
        return originatorMatches(originator, opts.subscribe);
      }
      return emitGate(prop, op, special);
    };
  }

  /**
   * Restrict the **receive** (subscribe) side of an event to an allowlist
   * of consumer classes — the first use of the EventRegistry prop-access
   * apparatus's `Get` half. Emit stays open (`emit: []`); only the listed
   * classes may `EventApi.on(name, …)`. Everyone else's subscribe throws.
   *
   * For **sensitive activity taps** whose payload carries a per-actor id
   * (`comm.received`, `reaction.fired`, `command.dispatched`): broadcasting
   * those on the open-subscribe bus would let any mudlib subscriber snoop a
   * player's command/utterance cadence. Locking subscribe to the single
   * blessed consumer closes that side-channel while keeping the bus's
   * producer-ignorant decoupling.
   *
   * Call from the consumer's tap-install (with the consumer's own class) so
   * the policy is in place before the first subscribe, and re-asserts after
   * a hot-reload (the reloaded install passes the reloaded class). Ownership
   * is tracked by class *name*: a same-named reload re-asserts; a different
   * class is refused (no hijacking another consumer's tap).
   */
  public static restrictSubscribe(
    name: string,
    ...consumers: OriginatorRef[]
  ): void {
    const reg = this.#registry();
    if (!reg) return; // pre-bootstrap; the event isn't declared yet
    const names = consumers.map(
      (c) => (c as { name?: string }).name ?? ''
    );
    const owners = EventApi.#subscribeOwners.get(name);
    if (owners && !names.some((n) => owners.has(n))) {
      console.warn(
        `EventApi.restrictSubscribe('${name}'): refused — already owned ` +
          `by {${[...owners].join(', ')}}, not {${names.join(', ')}}`
      );
      return;
    }
    const prop = Property.of<PropValue>(name);
    const policy = EventApi.eventPolicy({ emit: [], subscribe: consumers });
    if (!reg.initProp(prop, { transient: true, checkAccess: policy })) {
      // Already declared (open default, or a prior same-named owner) —
      // reconfigure to the (possibly reloaded) consumer class.
      reg.configureProp(prop, { checkAccess: policy });
    }
    EventApi.#subscribeOwners.set(
      name,
      new Set([...(owners ?? []), ...names])
    );
  }

  /**
   * Resolve the default policy for an event name. Falls back to a
   * permissive (no-allowlist) `emittableBy()` for unknown names so a
   * custom event registered ad-hoc still gets the EventApi-mediated
   * defense without requiring the well-known map to be edited.
   *
   * The policy table is lazily initialised on first call so we don't
   * run `emittableBy(...)` at module-top: `api/event` participates in
   * a cycle with `lib/events` (the event vocabulary) and `api/stuff`
   * (the StuffApi binding the policy references). Deferring the table
   * construction to first-call avoids resolving partial modules.
   */
  public static defaultPolicyFor(
    eventName: string,
  ): PropAccessCheck<PropValue> {
    const policy = EventApi.#policies()[eventName as EventName];
    return policy ?? EventApi.emittableBy();
  }

  static #defaultPolicies: Record<
    EventName,
    PropAccessCheck<PropValue>
  > | null = null;

  static #policies(): Record<EventName, PropAccessCheck<PropValue>> {
    if (EventApi.#defaultPolicies) return EventApi.#defaultPolicies;
    EventApi.#defaultPolicies = {
      [Events.StuffCreated]: EventApi.emittableBy(StuffApi),
      [Events.StuffDestructed]: EventApi.emittableBy(StuffApi),
      [Events.StuffFieldChanged]: EventApi.emittableBy(),
      [Events.StuffPropertyChanged]: EventApi.emittableBy(),
      [Events.StuffShadowChanged]: EventApi.emittableBy(),
      [Events.ConnectionAttached]: EventApi.emittableBy(),
      [Events.PlayerLoggedIn]: EventApi.emittableBy(),
      [Events.PlayerLoggedOut]: EventApi.emittableBy(),
      [Events.PlayerReconnected]: EventApi.emittableBy(),
      [Events.PlayerDisconnected]: EventApi.emittableBy(),
      [Events.ModuleReloaded]: EventApi.emittableBy(HotReloadApi),
      [Events.ModuleRolledBack]: EventApi.emittableBy(HotReloadApi),
      [Events.ModuleUnloaded]: EventApi.emittableBy(HotReloadApi),
      [Events.ModuleReloadFailed]: EventApi.emittableBy(HotReloadApi),
      // Every `BroadcastMixin` (one per installed Rodney) is an emitter,
      // and only of its OWN person's show (broadcast D61): the feed routes
      // by the payload's `playerId`, so a forged one would land on another
      // streamer's overlay.
      [Events.StreamShowChanged]: EventApi.#emittableByOwnShow(),
      // An alert is worded and released only by the stream's own logic
      // (broadcast D9, P17) — never forged onto a streamer's overlay. By
      // module id: importing the logic here would close a load cycle.
      [Events.StreamAlert]: EventApi.#emittableByModule('/platform/idea/api/StreamLogic#StreamLogic'),
      // Open emit — `StreamRelay.deliver` emits one per relayed line; the
      // backend BroadcastFeed filters to the OVERLAY_* channels.
      [Events.RelayMessage]: EventApi.emittableBy(),
      // Open emit — `DiagnosticApi.record`/`recordDiagnostics` are the v1
      // emitters; importing DiagnosticApi here would form a load cycle
      // (event → diagnostics → DiagnosticLogic → event), so we keep the
      // open policy (the RelayMessage precedent). The logic gate on
      // DiagnosticLogic is the real write restriction.
      [Events.Diagnostic]: EventApi.emittableBy(),
      // `StreamRelay.retractRelayed` is the one emitter (moderation-go-live
      // D25): an overlay told a line was removed by a moderator must have
      // been told it by the relay. Named by MODULE id, not class — importing
      // the relay here would close a load cycle (event → StreamRelay → Idea
      // → event). The backend BroadcastFeed scopes it to the owning
      // channel's overlays.
      [Events.RelayRetracted]: EventApi.#emittableByModule('/platform/idea/StreamRelay'),
      // The court's one event is its own logic's (court P17): a verdict on
      // the ticker comes only from `CourtLogic`. (Court Day and the polls are
      // told locally — the host's body re-publishes its show.) Named by
      // module id (a named export: `<module>#<Class>`) — importing the logic
      // here would close a load cycle, as the relay's would.
      [Events.CourtVerdict]: EventApi.#emittableByModule('/platform/idea/api/CourtLogic#CourtLogic'),
      // An office changing hands is the Compact's own announcement
      // (archive D6, P17): only `CompactLogic`'s appointment act emits it.
      // Named by module id, as the court's is, to keep the load order clear.
      [Events.OfficeChanged]: EventApi.#emittableByModule('/platform/idea/api/CompactLogic#CompactLogic'),
      // Open emit (the forums /finalize audit): `AccessRegistry`'s readers
      // write and `SubjectCatalogue.forget` are the emitters, and an emit
      // from anyone else only makes a live record be built again — it
      // grants and tells nothing.
      [Events.ReadersChanged]: EventApi.emittableBy(),
      [Events.SubjectChanged]: EventApi.emittableBy(),
      // Open emit — `ContractLogic`'s settle path is the only emitter,
      // and naming it here would import the logic singleton into this
      // module and form a load cycle (event → contract → ContractLogic →
      // event), exactly as the `Diagnostic` entry above describes. The
      // gate on `ContractLogic.complete` is the real restriction: the
      // event is announced only after money has actually moved.
    };
    return EventApi.#defaultPolicies;
  }

  /**
   * Emit `payload` for `name`. Permission gate fires synchronously
   * (a denied caller throws `SecurityError` immediately). Listeners
   * fire on the next microtask in a fresh `EventDispatch` frame
   * each. Pre-bootstrap emits are silently dropped.
   *
   * ⭐ A kind that names one object (`TargetedEvents`) stops here when
   * nobody named that object and nobody listens to everything: nothing is
   * delivered, recorded or kept as the last payload.
   */
  public static emit<T = unknown>(name: string, payload: T): void {
    if (this.#nobodyHears(name, payload)) return;
    const reg = this.#registry();
    if (!reg) return;
    this.#ensureRegistered(reg, name);
    const ok = reg.setProp(Property.of<PropValue>(name), payload as PropValue);
    if (!ok) {
      throw new SecurityError(`EventApi.emit('${name}'): not allowed`);
    }

    const subs = this.#subs();
    if (!subs) return;

    const triggeringContext = this.#snapshotTriggeringContext();
    subs.recordHistory(name, { payload, timestamp: Date.now() });

    const snapshot = subs.snapshotSubscribers(name, payload);
    if (snapshot === null) return;

    this.#deliver(name, payload, snapshot as InternalSubscription<unknown>[], triggeringContext);
  }

  /** On the next microtask, run each listener in a frame of its own. */
  static #deliver(
    name: string,
    payload: unknown,
    listeners: readonly InternalSubscription<unknown>[],
    triggeringContext: ListenerContext['triggeringContext'],
  ): void {
    queueMicrotask(() => {
      for (const sub of listeners) {
        sub.__lastPayload = payload;
        if (sub.__filter && !sub.__filter(payload)) continue;
        const ctx: ListenerContext = { triggeringContext };
        try {
          const result = ExecutionContextApi.run(
            EventApi,
            sub,
            'eventListener',
            { kind: FrameKind.EventDispatch },
            () => sub.__invoke(payload, ctx)
          );
          if (result && typeof (result as Promise<void>).catch === 'function') {
            (result as Promise<void>).catch((err) =>
              this.#logListenerError(name, err)
            );
          }
        } catch (err) {
          this.#logListenerError(name, err);
        }
        if (sub.__until && sub.__until(payload)) {
          sub.unsubscribe();
        }
      }
    });
  }

  /**
   * Class-based fire — sugar over `emit(event.kind, event.payload)`.
   */
  public static fire<E extends BusEvent<unknown>>(event: E): void {
    if (event.kind === FieldChangedEvent.KIND) {
      ExecutionContextApi.wouldWrite(`a field change fired (${event.kind})`);
    }
    // Asked here too: `emit` is a gated call, and most fires end at this line.
    if (this.#nobodyHears(event.kind, event.payload)) return;
    this.emit(event.kind, event.payload);
  }

  /**
   * A stamp that moves on every fire of a kind that names one object,
   * whether or not anybody heard it. A read shared "until something fires"
   * keeps the stamp it was made at. Null when it cannot be told: share
   * nothing.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/registry/MqlSubscriptionRegistry'))
  public static firesOf(kind: string): number | null {
    return (this.#subs() ? this.#standing?.audiences.of(kind)?.stamp : null) ?? null;
  }

  /**
   * Register a listener for `name`. Returns a `Subscription` whose
   * `unsubscribe()` removes it from the side-table.
   */
  public static on<E extends BusEvent<unknown>>(
    EventClass: EventClassCtor<E>,
    listener: (
      event: BusEvent<PayloadOf<E>>,
      ctx: ListenerContext,
    ) => void | Promise<void>,
    opts?: SubscribeOptions<BusEvent<PayloadOf<E>>>,
  ): Subscription<BusEvent<PayloadOf<E>>>;
  public static on<T = unknown>(
    name: string,
    listener: Listener<T>,
    opts?: SubscribeOptions<T>
  ): Subscription<T>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public static on(
    nameOrClass: string | EventClassCtor<BusEvent<unknown>>,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    listener: (payload: any, ctx: ListenerContext) => void | Promise<void>,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    opts?: SubscribeOptions<any>,
  ): Subscription<unknown> {
    if (typeof nameOrClass !== 'string') {
      const kind = nameOrClass.KIND;
      const adaptedListener: Listener<unknown> = (payload, ctx) =>
        listener({ kind, payload } as BusEvent<unknown>, ctx);
      let adaptedFilter: ((payload: unknown) => boolean) | undefined;
      if (opts?.filter) {
        const f = opts.filter;
        adaptedFilter = (payload) =>
          f({ kind, payload } as BusEvent<unknown>);
      }
      let adaptedUntil: ((payload: unknown) => boolean) | undefined;
      if (opts?.until) {
        const u = opts.until;
        adaptedUntil = (payload) =>
          u({ kind, payload } as BusEvent<unknown>);
      }
      return this.#onByName(kind, adaptedListener, {
        filter: adaptedFilter,
        until: adaptedUntil,
        about: opts?.about,
      });
    }
    return this.#onByName(nameOrClass, listener, opts);
  }

  static #onByName<T = unknown>(
    name: string,
    listener: Listener<T>,
    opts?: SubscribeOptions<T>
  ): Subscription<T> {
    const reg = this.#registry();
    if (!reg) {
      throw new Error(
        'EventApi.on: EventRegistry not bootstrapped. Did BootstrapManager.run() complete?'
      );
    }
    const subs = this.#subs();
    if (!subs) {
      throw new Error(
        'EventApi.on: EventSubscriptions not bootstrapped. Did BootstrapManager.run() complete?'
      );
    }
    if (opts?.about !== undefined && !TargetedEvents.has(name)) {
      throw new Error(`EventApi.on('${name}'): its payload names no one object to listen about`);
    }
    this.#ensureRegistered(reg, name);
    const propOpts = reg.checkProp(Property.of<PropValue>(name));
    if (!propOpts) {
      throw new SecurityError(`EventApi.on('${name}'): not allowed`);
    }

    const lastPayload = reg.getProp(Property.of<PropValue>(name)) as
      | T
      | null;

    const naming = opts?.about === undefined ? undefined : this.#standing?.audiences.of(name);
    const audience = (): NonNullable<typeof naming> => {
      if (naming === undefined) throw new Error(`EventApi.on('${name}'): this listener hears everything; open it with \`about\``);
      return naming;
    };
    const sub: InternalSubscription<T> = {
      eventName: name,
      watch: (stuffId) => {
        const owed = audience().watch(sub as unknown as SubscriptionRecord, stuffId);
        for (const payload of owed ?? []) {
          EventApi.#deliver(name, payload, [sub as InternalSubscription<unknown>], null);
        }
      },
      unwatch: (stuffId) => audience().unwatch(sub as unknown as SubscriptionRecord, stuffId),
      get lastPayload(): T | null {
        return sub.__lastPayload;
      },
      __invoke: listener,
      __filter: opts?.filter,
      __until: opts?.until,
      __lastPayload: lastPayload,
      unsubscribe: () => {
        EventApi._removeSubscriptionForListener(
          name,
          sub as InternalSubscription<unknown>,
        );
      },
    };

    subs.addSubscription(name, sub as unknown as SubscriptionRecord, opts?.about);
    return sub;
  }

  /**
   * Internal seam called by every `Subscription.unsubscribe()` closure
   * so the Registry call is mediated by this Api class — keeping
   * `@CallSecurity(FromModule(EventApi))` satisfied even when the
   * caller of `unsubscribe()` is whatever code held the handle.
   * @internal
   */
  public static _removeSubscriptionForListener(
    name: string,
    sub: InternalSubscription<unknown>,
  ): void {
    const subs = this.#subs();
    if (!subs) return;
    subs.removeSubscription(name, sub as unknown as SubscriptionRecord);
  }

  /**
   * Sugar for "fire once, then auto-unsubscribe."
   */
  public static once<T = unknown>(
    name: string,
    listener: Listener<T>
  ): Subscription<T> {
    return this.on<T>(name, listener, { until: () => true });
  }

  /**
   * Recent emitted payloads for `name`, newest last. Bounded ring
   * buffer; older entries roll off after `HISTORY_LIMIT` emits.
   */
  public static history<T = unknown>(
    name: string,
    limit?: number
  ): ReadonlyArray<{ payload: T; timestamp: number }> {
    const subs = this.#subs();
    if (!subs) return [];
    return subs.getHistory(name, limit) as unknown as ReadonlyArray<{
      payload: T;
      timestamp: number;
    }>;
  }

  /* ─── test seams ─── */

  /**
   * Test seam — wipe subscribers and history. Reset cached
   * pointers so a fresh lookup runs on the next emit. @internal
   */
  public static _clearAllForTesting(): void {
    SecurityApi.assertTestOnly('_clearAllForTesting');
    const subs = this.#subs();
    if (subs) subs._clearAll();
    this.#registryRef = null;
    this.#standing = null;
    this.#subscribeOwners = new Map();
  }

  /**
   * Test seam — install an EventRegistry without going through the
   * bootstrap manifest. @internal
   */
  public static _setRegistryForTesting(reg: EventRegistry | null): void {
    SecurityApi.assertTestOnly('_setRegistryForTesting');
    this.#registryRef = reg;
  }

  /**
   * Test seam — install an EventSubscriptions without bootstrap. @internal
   */
  public static _setSubsRegistryForTesting(
    subs: EventSubscriptions | null,
  ): void {
    SecurityApi.assertTestOnly('_setSubsRegistryForTesting');
    this.#standing = null;
    if (subs) this.#stand(subs);
  }

  /**
   * HMR seam: drop cached Registry pointers so the next call
   * re-resolves. Called when `api/event.ts` is reloaded. Registry
   * state itself is unaffected.
   * @internal
   */
  public static _resetRegistryRefForReload(): void {
    this.#registryRef = null;
    this.#standing = null;
  }

  /* ─── internals ─── */

  /**
   * Ensure `name` is declared on the registry with at least the
   * default open-public policy. Idempotent.
   */
  static #ensureRegistered(reg: EventRegistry, name: string): void {
    reg.initProp(Property.of<PropValue>(name), {
      transient: true,
      checkAccess: EventApi.emittableBy(),
    });
  }

  static #snapshotTriggeringContext(): ListenerContext['triggeringContext'] {
    const stack = ExecutionContextApi.getCallStack();
    // Walk down from the top until we exit EventApi frames; the
    // first non-EventApi frame is the originator.
    for (let i = stack.length - 1; i >= 0; i--) {
      const frame = stack[i]!;
      if (frame.target === EventApi) continue;
      return {
        caller: frame.caller,
        target: frame.target,
        method: frame.method,
      };
    }
    return null;
  }

  static #logListenerError(eventName: string, err: unknown): void {
    const message =
      err instanceof Error ? err.stack ?? err.message : String(err);
    console.error(
      `EventApi: listener error on '${eventName}':\n${message}`
    );
  }
}

// Re-export the types module for convenience.
export { Events } from '../lib/events';
export type { EventName, EventPayloads } from '../lib/events';
export type { HistoryRecord } from '../platform/idea/EventSubscriptions';

SecurityApi.decorateApiClass(EventApi);
