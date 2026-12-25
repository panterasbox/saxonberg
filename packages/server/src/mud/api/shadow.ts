/**
 * ShadowApi — public + framework-internal surface for the shadow
 * subsystem.
 *
 * Single class, mirroring the `StuffApi` precedent: state and
 * behaviour co-located. Public methods (`attach`, `detach`, `clear`,
 * `getShadows`, `getAllShadows`) are what callers use; the
 * framework-internal helpers (`_hostOf`, `_methodsOf`, `_dispatch`,
 * `_callDown`, `_callBypass`, `_clearAllForTesting`) are exposed with
 * an underscore prefix per existing convention so tests and the proxy
 * can reach them without an `Internal` companion class.
 *
 * Reference discipline: both directions of the host↔shadow link live
 * in `#`-private WeakMaps owned by this class. User code cannot read
 * or mutate them directly — `Shadow.host` and `Shadow.interceptedMethods`
 * are read-only getters that delegate to `_hostOf` / `_methodsOf`. The
 * framework's own `attach` / `detach` / privileged-detach paths are
 * the only mutators; they always update both maps in the same call.
 *
 * Stage 3 implements §3.3–§3.10 from the requirements doc:
 *   - inferred surface = methods explicitly defined in the shadow's
 *     own class body (own properties of `shadow.constructor.prototype`,
 *     minus `constructor`) PLUS any `@Shadowing`-decorated methods.
 *     Methods inherited from composed mixin layers are part of the
 *     shadow's *type contract* but NOT its *intercept set* — composing
 *     a mixin to satisfy a Witness interface no longer auto-enrolls
 *     every method on every layer. Only what the shadow itself
 *     declares (or remaps via `@Shadowing`) intercepts.
 *   - dispatch invokes shadows in install order (newest first),
 *     entry policy fires once at the top, per-shadow CallFrames push
 *     individually so `getCaller()` inside each shadow sees the
 *     previous shadow.
 *   - `callDown` walks down the dispatch stack via ALS state.
 *   - `callBypass` sets an ALS bypass marker the proxy honours.
 *   - lifecycle: privileged detach during `StuffApi.destruct(host)`
 *     happens AFTER `onDestruct` and BEFORE `destroy`.
 */

import type { Stuff } from '../lib/stuff/Stuff';
import type { Shadow } from '../lib/stuff/Shadow';
import {
  ShadowError,
  DestroyedObjectError,
  SecurityError,
} from '../lib/security/errors';
import { ExecutionContextApi } from './execution-context';
import { SecurityApi } from './security';
import { EventApi } from './event';
import {
  ShadowChangedEvent,
  type ShadowChangedPayload,
} from '../lib/events/ShadowChangedEvent';
import { AsyncLocalStorage } from 'node:async_hooks';

const EMPTY_METHODS: ReadonlySet<string> = new Set();

/**
 * Per-active-dispatch state. ALS-stored so reentrant calls (a method
 * dispatch nested inside a shadow body) get fresh state.
 */
interface DispatchState {
  host: Stuff;
  methodName: string;
  /** Shadows in install order; index 0 oldest, length-1 newest. */
  shadows: Shadow[];
  originalArgs: unknown[];
  /** Set when a `callBypass` is active so the proxy returns raw method. */
  bypassNext: boolean;
}

const _dispatchALS = new AsyncLocalStorage<DispatchState>();

/**
 * The command-recency-stack delta a shadow attach/detach drives.
 * Implemented by `CommandApi.applyShadowDelta`, injected via
 * {@link ShadowApi._registerCommandShadowHook} so the shadow subsystem
 * doesn't statically import `command` (a layering inversion that would
 * pull the whole command closure onto the boot path).
 */
export type CommandShadowHook = (
  host: Stuff,
  shadow: Shadow,
  op: 'attach' | 'detach'
) => void;

export class ShadowApi {
  static #hostShadows: WeakMap<Stuff, Map<string, Shadow[]>> = new WeakMap();
  static #shadowHost: WeakMap<Shadow, Stuff> = new WeakMap();
  static #shadowMethods: WeakMap<Shadow, ReadonlySet<string>> = new WeakMap();

  /**
   * Late-bound command-delta hook. `command.ts` calls
   * `ShadowApi._registerCommandShadowHook(CommandApi.applyShadowDelta)`
   * at its module-bottom; `attach`/`detach` invoke it **synchronously**
   * so a command issued right after an attach sees the updated
   * affordances. The slot is read at call-time only, so the
   * shadow↔command edge stays acyclic at module-eval time. A no-op
   * default lets shadows that carry no command contributions work even
   * before `command` has loaded (e.g. narrow unit tests).
   */
  static #commandShadowHook: CommandShadowHook | null = null;

  /**
   * Slot for `CommandApi` to register its `applyShadowDelta` with the
   * shadow subsystem. Called once at `command.ts`'s module-bottom;
   * idempotent. @internal
   */
  public static _registerCommandShadowHook(fn: CommandShadowHook): void {
    ShadowApi.#commandShadowHook = fn;
  }

  /* ─────────────────────────── Public API ─────────────────────────── */

  /**
   * Attach `shadow` to `host`. Computes the inferred surface from the
   * shadow's class composition (every method on every layer marked
   * with `_mixinName`) plus any `@Shadowing`-decorated methods. Runs
   * `@Unshadowable` and `@ShadowSecurity({ attach })` validation.
   * Atomic: nothing mutates if any check fails.
   */
  public static attach(host: Stuff, shadow: Shadow): void {
    if (host.isDestroyed()) {
      throw new DestroyedObjectError(host.stuffId, 'attach');
    }
    if (shadow.isDestroyed()) {
      throw new DestroyedObjectError(shadow.stuffId, 'attach');
    }
    if (this.#shadowHost.has(shadow)) {
      throw new ShadowError('shadow already attached; detach first', {
        shadowId: shadow.stuffId,
      });
    }

    const intercept = ShadowApi.#computeInterceptSet(shadow);
    if (intercept.size === 0) {
      throw new ShadowError(
        'shadow class has no surface — compose a mixin or mark methods with @Shadowing',
        { shadowId: shadow.stuffId }
      );
    }

    // Sandbox boundary (Layer 4 at the shadow seam): circle context
    // shadows only circle-resident hosts, and vice versa — checked
    // centrally here, BEFORE any mutation, with the same receipt shape
    // as the dispatch check. Circle-installed shadows need no special
    // reap path — they die with the reaped vessel/zone via the
    // ordinary shadow-host lifecycle.
    SecurityApi._assertShadowBoundary(host, 'attach');

    // Validate @Unshadowable + @ShadowSecurity(attach) BEFORE any mutation.
    for (const m of intercept) {
      if (SecurityApi.isMethodUnshadowable(host, m)) {
        throw new ShadowError(
          `host method ${m} is marked @Unshadowable`,
          { shadowId: shadow.stuffId, hostId: host.stuffId, methodName: m }
        );
      }
      const secs = SecurityApi.resolveShadowSecurity(host, m);
      if (secs?.attach) {
        const caller = ExecutionContextApi.getCurrentTarget();
        if (!secs.attach.allows(caller, host, m)) {
          throw new SecurityError(
            `@ShadowSecurity({ attach }) denied attach of ${m} on ${host.stuffId}`,
            { stuffId: host.stuffId, methodName: m, policyName: secs.attach.name }
          );
        }
      }
    }

    // Atomic install. All mutation inside this method, both maps
    // updated in the same call — no externally-reachable
    // intermediate state.
    let methodMap = this.#hostShadows.get(host);
    if (!methodMap) {
      methodMap = new Map();
      this.#hostShadows.set(host, methodMap);
    }
    for (const m of intercept) {
      let arr = methodMap.get(m);
      if (!arr) {
        arr = [];
        methodMap.set(m, arr);
      }
      arr.push(shadow);
    }
    this.#shadowHost.set(shadow, host);
    this.#shadowMethods.set(shadow, Object.freeze(new Set(intercept)));

    // Recency-stack delta: if the shadow's class declares command
    // contributions, push them onto the host's stack (and reachable
    // peer/holder stacks). Schema-delivery emits piggy-back on the
    // sealed push surface, so attach surfaces as `commands.added`.
    ShadowApi.#commandShadowHook?.(host, shadow, 'attach');
    ShadowApi.#announce(host, shadow, 'attach');
  }

  /**
   * Detach `shadow` from its current host. No-op if unattached.
   * Runs `@ShadowSecurity({ detach })` for each intercepted method
   * before any mutation. Atomic: a deny on any method aborts the
   * whole detach.
   */
  public static detach(shadow: Shadow): void {
    const host = this.#shadowHost.get(shadow);
    if (!host) return;
    // Sandbox boundary: same scope rule as attach, both directions.
    SecurityApi._assertShadowBoundary(host, 'detach');
    const methods = this.#shadowMethods.get(shadow) ?? EMPTY_METHODS;

    for (const m of methods) {
      const secs = SecurityApi.resolveShadowSecurity(host, m);
      if (secs?.detach) {
        const caller = ExecutionContextApi.getCurrentTarget();
        if (!secs.detach.allows(caller, host, m)) {
          throw new SecurityError(
            `@ShadowSecurity({ detach }) denied detach of ${m} on ${host.stuffId}`,
            { stuffId: host.stuffId, methodName: m, policyName: secs.detach.name }
          );
        }
      }
    }

    // Recency-stack delta: pop the shadow from every giver it
    // contributed to. Order matters — pop BEFORE the shadow
    // detaches from the host, so containment lookups (which use
    // `host.getContainer()`) still see the right neighborhood.
    ShadowApi.#commandShadowHook?.(host, shadow, 'detach');

    ShadowApi.#removeAtomic(shadow, host, methods);
    ShadowApi.#announce(host, shadow, 'detach');
  }

  /** Read-only snapshot of shadows attached to `host` for `methodName`. */
  public static getShadows(host: Stuff, methodName: string): readonly Shadow[] {
    const arr = this.#hostShadows.get(host)?.get(methodName);
    return arr ? [...arr] : [];
  }

  /** Read-only snapshot of every shadow attached to `host`, by method. */
  public static getAllShadows(host: Stuff): ReadonlyMap<string, readonly Shadow[]> {
    const methodMap = this.#hostShadows.get(host);
    if (!methodMap) return new Map();
    const out = new Map<string, Shadow[]>();
    for (const [k, v] of methodMap) out.set(k, [...v]);
    return out;
  }

  /* ─────────────────── Framework-internal API ─────────────────── */

  /** Backs `Shadow.host`. @internal */
  public static _hostOf(shadow: Shadow): Stuff | null {
    return this.#shadowHost.get(shadow) ?? null;
  }

  /** Backs `Shadow.interceptedMethods`. @internal */
  public static _methodsOf(shadow: Shadow): ReadonlySet<string> {
    return this.#shadowMethods.get(shadow) ?? EMPTY_METHODS;
  }

  /**
   * Look up shadows for the given host+method. Returns null when
   * no shadows are attached to that method on that host so the
   * proxy can short-circuit. @internal
   */
  public static _shadowsFor(
    host: Stuff,
    methodName: string
  ): readonly Shadow[] | null {
    const arr = this.#hostShadows.get(host)?.get(methodName);
    if (!arr || arr.length === 0) return null;
    return arr;
  }

  /**
   * Initialise dispatch state and run `fn` inside it. The proxy calls
   * this once when it's about to dispatch a method that has shadows.
   * @internal
   */
  public static _withDispatch<T>(
    host: Stuff,
    methodName: string,
    shadows: readonly Shadow[],
    args: unknown[],
    fn: () => T
  ): T {
    const state: DispatchState = {
      host,
      methodName,
      shadows: [...shadows],
      originalArgs: args,
      bypassNext: false,
    };
    return _dispatchALS.run(state, fn);
  }

  /**
   * Read the bypass marker if currently set, then clear it. Returns
   * true exactly once per `callBypass` to tell the proxy to return
   * the raw method without further mediation. @internal
   */
  /**
   * The two entries the security gate calls on every method dispatch in
   * the engine, unwrapped.
   *
   * ⭐ `decorateApiClass` wraps every static so a static Api call
   * resolves a policy and pushes a frame. For these two that is pure
   * cost — both are `@internal` helpers under the Public fallback, so
   * the gate was resolving a policy it always passes and pushing a frame
   * nothing reads, TWICE, before it could decide anything about the call
   * it was actually there to gate. `GATE_ENTRIES` captures them before
   * this class's own decoration runs; `SecurityApi._registerShadowApi`
   * takes them once at boot.
   *
   * Only these two. `_withDispatch` and `_invokeOnShadow` stay wrapped:
   * they fire only when a shadow is attached, and they are the ones a
   * frame is worth having for.
   *
   * @internal
   */
  public static _gateEntries(): typeof GATE_ENTRIES {
    return GATE_ENTRIES;
  }

  public static _consumeBypass(): boolean {
    const state = _dispatchALS.getStore();
    if (!state) return false;
    if (state.bypassNext) {
      state.bypassNext = false;
      return true;
    }
    return false;
  }

  /**
   * Backs `Shadow.callDown`. Walks the shadow array to find the
   * caller, dispatches to the next layer down. At the bottom, sets
   * the bypass marker and invokes through the proxy so we re-enter
   * via the host's normal dispatch path with shadows skipped.
   * @internal
   */
  public static _callDown(callingShadow: Shadow, args: unknown[]): unknown {
    const state = _dispatchALS.getStore();
    if (!state) {
      throw new ShadowError('callDown called outside of dispatch', {
        shadowId: callingShadow.stuffId,
      });
    }
    const idx = state.shadows.indexOf(callingShadow);
    if (idx < 0) {
      throw new ShadowError(
        'callDown: calling shadow not part of current dispatch',
        { shadowId: callingShadow.stuffId }
      );
    }
    if (idx > 0) {
      // Next shadow down.
      const next = state.shadows[idx - 1]!;
      return ExecutionContextApi.run(
        callingShadow,
        next,
        state.methodName,
        undefined,
        () => ShadowApi.#invokeOn(next, state.methodName, args)
      );
    }
    // Bottom of chain — invoke host's original via bypass marker.
    // The shadow chain only dispatches methods (accessors are
    // filtered at attach time), so the host method must be a
    // function; reading it through the proxy returns the wrapper,
    // and applying with args runs the raw method via the bypass.
    state.bypassNext = true;
    return ExecutionContextApi.run(
      callingShadow,
      state.host,
      state.methodName,
      undefined,
      () => {
        const fn = (state.host as unknown as Record<string, unknown>)[
          state.methodName
        ];
        if (typeof fn !== 'function') {
          throw new ShadowError(
            `host has no method ${state.methodName}`,
            { hostId: state.host.stuffId, methodName: state.methodName }
          );
        }
        return (fn as (...a: unknown[]) => unknown).apply(state.host, args);
      }
    );
  }

  /**
   * Backs `Shadow.callBypass`. Sets bypass marker, invokes the named
   * method on the host through the proxy. The proxy honours the
   * marker and returns the raw method bypassing both entry policy
   * and shadow chain. @internal
   */
  public static _callBypass(
    shadow: Shadow,
    method: string,
    args: unknown[]
  ): unknown {
    const host = this.#shadowHost.get(shadow);
    if (!host) {
      throw new ShadowError('callBypass: shadow has no host', {
        shadowId: shadow.stuffId,
      });
    }
    if (typeof method !== 'string') {
      throw new ShadowError('callBypass: method must be a string', {
        shadowId: shadow.stuffId,
      });
    }
    // We may or may not be inside an existing dispatch. Either way,
    // start a fresh dispatch context with bypassNext set so the
    // single next call through the host's proxy returns the raw
    // method. After the call, the dispatch state goes out of scope
    // and the marker dies with it.
    return _dispatchALS.run(
      {
        host,
        methodName: method,
        shadows: [],
        originalArgs: args,
        bypassNext: true,
      },
      () =>
        ExecutionContextApi.run(shadow, host, method, undefined, () => {
          const fn = (host as unknown as Record<string, unknown>)[method];
          if (typeof fn !== 'function') {
            throw new ShadowError(`host has no method ${method}`, {
              hostId: host.stuffId,
              methodName: method,
            });
          }
          return (fn as (...a: unknown[]) => unknown).apply(host, args);
        })
    );
  }

  /**
   * Privileged detach used by `StuffApi.destruct(host)`. Skips
   * `@ShadowSecurity({ detach })` because host destruction is
   * unconditional. @internal
   */
  public static _detachAllForHost(host: Stuff): void {
    const methodMap = this.#hostShadows.get(host);
    if (!methodMap) return;
    const all: Set<Shadow> = new Set();
    for (const arr of methodMap.values()) {
      for (const s of arr) all.add(s);
    }
    for (const shadow of all) {
      const methods = this.#shadowMethods.get(shadow) ?? EMPTY_METHODS;
      ShadowApi.#removeAtomic(shadow, host, methods);
      ShadowApi.#announce(host, shadow, 'detach');
    }
  }

  /**
   * Public adapter for the proxy's dispatch path: invoke the
   * `hostMethodName` on `shadow` with descriptor-aware dispatch
   * (value methods, getters, setters). @internal
   */
  public static _invokeOnShadow(
    shadow: Shadow,
    hostMethodName: string,
    args: unknown[]
  ): unknown {
    return ShadowApi.#invokeOn(shadow, hostMethodName, args);
  }

  /** Test seam — wipe all shadow state. @internal */
  public static _clearAllForTesting(): void {
    SecurityApi.assertTestOnly('_clearAllForTesting');
    this.#hostShadows = new WeakMap();
    this.#shadowHost = new WeakMap();
    this.#shadowMethods = new WeakMap();
  }

  /* ─────────────────────────── Internals ─────────────────────────── */

  /**
   * Compute the inferred intercept set for a shadow class. Two
   * sources, unioned:
   *
   * 1. Own properties of `shadow.constructor.prototype` (minus
   *    `constructor`) whose descriptor is a value method — accessor
   *    pairs (`get foo()` / `set foo()`) are deliberately excluded.
   *    Accessors are host-implementation tools (invariant maintenance,
   *    sync/async splits) and are not part of the inter-stuff
   *    contract; shadows extend behavior, which lives on methods.
   *    Methods inherited from composed mixin layers also do NOT enrol
   *    — only what the shadow's own class body declares.
   * 2. `@Shadowing(hostName)` decorations on the shadow's own class —
   *    declare an interception even when the local method name
   *    differs from the host's, or for shadows that don't compose a
   *    matching mixin at all. The decorator is method-only at use; if
   *    a shadow author tags a getter/setter with `@Shadowing` the
   *    `_invokeOn` lookup will fail at dispatch.
   */
  static #computeInterceptSet(shadow: Shadow): Set<string> {
    const out = new Set<string>();
    const ownProto = shadow.constructor.prototype as object | null;
    if (ownProto) {
      for (const name of Object.getOwnPropertyNames(ownProto)) {
        if (name === 'constructor') continue;
        const d = Object.getOwnPropertyDescriptor(ownProto, name);
        if (!d) continue;
        // Skip accessors — they're host-internal, not contract surface.
        if (d.get || d.set) continue;
        if (typeof d.value !== 'function') continue;
        out.add(name);
      }
    }
    const ctor = shadow.constructor as object;
    const shadowingMap = (ctor as { _callSecShadowing?: Map<string, string> })
      ._callSecShadowing;
    if (shadowingMap) {
      for (const hostName of shadowingMap.keys()) out.add(hostName);
    }
    return out;
  }

  /**
   * Resolve which local method a shadow should run when intercepting
   * `hostMethodName`. For mixin-derived intercepts the local name
   * equals the host name (identity). For `@Shadowing('hostMethod')
   * localMethod() {}` patterns the map remaps `hostMethod` →
   * `localMethod`.
   */
  static #resolveLocalMethodName(shadow: Shadow, hostMethodName: string): string {
    const ctor = shadow.constructor as object;
    const map = (ctor as { _callSecShadowing?: Map<string, string> })
      ._callSecShadowing;
    return map?.get(hostMethodName) ?? hostMethodName;
  }

  /**
   * Invoke a method on a shadow. Methods are the only shape the
   * shadow chain dispatches — accessors are filtered out at attach
   * time by `#computeInterceptSet`. For mixin-derived intercepts
   * and bare `@Shadowing`s, the local name equals the host method
   * name; for `@Shadowing('hostName')` patterns it's remapped.
   */
  static #invokeOn(shadow: Shadow, hostMethodName: string, args: unknown[]): unknown {
    const localName = ShadowApi.#resolveLocalMethodName(shadow, hostMethodName);
    // Walk the prototype chain — value methods live on a prototype,
    // not on the instance.
    let proto: unknown = Object.getPrototypeOf(shadow);
    let descriptor: PropertyDescriptor | undefined;
    while (proto && proto !== Object.prototype) {
      const d = Object.getOwnPropertyDescriptor(proto, localName);
      if (d) {
        descriptor = d;
        break;
      }
      proto = Object.getPrototypeOf(proto);
    }
    if (!descriptor || typeof descriptor.value !== 'function') {
      throw new ShadowError(
        `shadow has no method ${localName} for host method ${hostMethodName}`,
        { shadowId: shadow.stuffId, methodName: hostMethodName }
      );
    }
    return (descriptor.value as (...a: unknown[]) => unknown).apply(
      shadow,
      args
    );
  }

  /**
   * Mutate both maps to remove `shadow` from `host`. Caller has
   * already validated security. Invariant: both directions of the
   * link clear in the same synchronous call — no externally-
   * reachable intermediate state.
   */
  /**
   * ⭐ **A shadow changed what `host` presents — say so, keyed to the host**
   * (sweep-2, the five caches). The name, look and detail descriptors
   * declare `ShadowChangedEvent` by `target`, so a card or a live
   * description reading this host re-resolves; nobody else hears it (P17).
   * Fired after the change, so the re-read sees it.
   */
  static #announce(
    host: Stuff,
    shadow: Shadow,
    cause: ShadowChangedPayload['cause']
  ): void {
    EventApi.fire(
      new ShadowChangedEvent({
        target: host.stuffId,
        shadow: (shadow as object).constructor.name,
        cause,
      })
    );
  }

  static #removeAtomic(
    shadow: Shadow,
    host: Stuff,
    methods: ReadonlySet<string>
  ): void {
    const methodMap = this.#hostShadows.get(host);
    if (methodMap) {
      for (const m of methods) {
        const arr = methodMap.get(m);
        if (!arr) continue;
        const idx = arr.indexOf(shadow);
        if (idx >= 0) arr.splice(idx, 1);
        if (arr.length === 0) methodMap.delete(m);
      }
      if (methodMap.size === 0) this.#hostShadows.delete(host);
    }
    this.#shadowHost.delete(shadow);
    this.#shadowMethods.delete(shadow);
  }
}

/**
 * The raw per-dispatch pair — see {@link ShadowApi._gateEntries}.
 * Declared HERE, between the class and its decoration, because that is
 * the only window in which `ShadowApi._shadowsFor` is still the
 * function and not the wrapper.
 */
const GATE_ENTRIES = {
  consumeBypass: ShadowApi._consumeBypass.bind(ShadowApi),
  shadowsFor: ShadowApi._shadowsFor.bind(ShadowApi),
};

SecurityApi.decorateApiClass(ShadowApi);
