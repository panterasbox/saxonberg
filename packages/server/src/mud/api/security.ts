/**
 * SecurityApi — single source of truth for the call-security framework's
 * decorator-driven metadata and resolver pipeline.
 *
 * The decorators in `mud/lib/security/decorators.ts` are thin wrappers
 * that stamp metadata into THIS class. The proxy and ShadowApi consult
 * the resolver methods on THIS class at dispatch time. Tests poke the
 * `_*ForTest` seams to inspect or seed entries.
 *
 * What lives here:
 *   - `@CallSecurity` per-method + class-default policies
 *   - `@Unshadowable` per-method + class-form marks
 *   - `@Final` per-method marks
 *   - `@ShadowSecurity` per-method attach/detach specs
 *   - Static-method wrapping for Api classes (`decorateApiClass` and
 *     the per-descriptor wrap that pushes a frame + runs the policy)
 *   - Resolver methods used by the proxy and ShadowApi
 *
 * What stays in `mud/lib/security/decorators.ts`:
 *   - Just the decorator functions (`@CallSecurity`, `@Unshadowable`,
 *     `@Final`, `@Shadowing`, `@ShadowSecurity`). Each is a few lines
 *     that calls into `SecurityApi._set*(...)`.
 *
 * Like `ExecutionContextApi` and `ModuleApi`, this class deliberately
 * does NOT call `decorateApiClass(...)` on itself — wrapping its own
 * resolvers in policy/frame plumbing would form a bootstrap cycle and
 * push noise frames onto every policy lookup.
 */

import { customAlphabet } from 'nanoid';
import type { SecurityPolicy } from '../lib/security/SecurityPolicies';
import {
  ExecutionContextApi,
  OMNI_SCOPE,
  type FramePush,
  type FrameToken,
} from './execution-context';
import { ModuleApi } from './module';
import { ProxyApi, type Interceptor, type InterceptionContext } from './proxy';
import { SecurityError } from '../lib/security/errors';
// Type-only: erased at compile, so it adds no runtime edge to the
// bootstrap cycle this module otherwise keeps clear of.
import type { Stuff } from '../lib/stuff/Stuff';
import {
  BOUNDARY_ROLES,
  BOUNDARY_ROLE_DEFAULT,
} from '../lib/security/BoundaryRole';

/**
 * Late-binding handle to ShadowApi. We deliberately do NOT
 * `import { ShadowApi }` at the top of this file: shadow.ts imports
 * `SecurityApi` and runs `SecurityApi.decorateApiClass(ShadowApi)` at
 * module-bottom, which would crash mid-cycle if `security.ts` were
 * ALSO depending on `shadow.ts` to load first.
 *
 * Instead, `BootstrapManager.installFrameworkWiring()` calls
 * `SecurityApi._registerShadowApi(ShadowApi)` at boot (and the vitest
 * setup file does the same before every suite). The interceptor
 * dereferences this slot at runtime only, by which point the wiring
 * pass has run.
 */
/**
 * The two ShadowApi entries the security gate calls on EVERY method
 * dispatch in the engine, as RAW functions.
 *
 * ⭐ Every static on an Api class is wrapped by `decorateApiClass` so
 * that a static call resolves a policy and pushes a frame. For these two
 * that wrapping is pure cost: both are `@internal` helpers under the
 * Public fallback policy, so the gate was resolving a policy it always
 * passes and pushing a frame nothing ever reads — twice, before it could
 * decide anything about the call it was actually gating. It was the
 * security layer paying its own toll to ask itself a question.
 *
 * So `ShadowApi` hands these over unwrapped, captured before its own
 * decoration runs. `_withDispatch` and `_invokeOnShadow` stay gated:
 * they fire only when a shadow is actually attached, which is rare, and
 * they are the ones worth a frame.
 */
interface ShadowGateEntries {
  consumeBypass(): boolean;
  shadowsFor(host: object, methodName: string): ReadonlyArray<object> | null;
}

interface ShadowApiLike {
  _consumeBypass(): boolean;
  _shadowsFor(host: object, methodName: string): ReadonlyArray<object> | null;
  /** The raw per-dispatch pair — see {@link ShadowGateEntries}. */
  _gateEntries(): ShadowGateEntries;
  _withDispatch<T>(
    host: object,
    methodName: string,
    shadows: ReadonlyArray<object>,
    args: unknown[],
    fn: () => T
  ): T;
  _invokeOnShadow(shadow: object, hostMethodName: string, args: unknown[]): unknown;
}

/**
 * Class-constructor-shaped key. Function with a `prototype`; matches both
 * concrete and abstract constructors. Authored as an interface
 * intersection so `@typescript-eslint/ban-types`' "no bare Function"
 * lint passes.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ClassKey = (abstract new (...args: any[]) => unknown) & {
  prototype: unknown;
};

/**
 * One class's resolved-policy cache entry: its generation, each method's
 * policy as first resolved, and the class chain's `@law` marks (method →
 * binding), null when it carries none (nearly every class).
 */
interface InstancePolicyEntry {
  gen: number;
  byMethod: Map<string, SecurityPolicy>;
  law: Map<string, string> | null;
}

/**
 * The body a withheld `@TestOnly` member is replaced with: a function
 * that only throws, flagged so the withhold pass and the static-wrap
 * pass both recognize their own work.
 */
type TestOnlyStub = {
  (...args: readonly unknown[]): never;
  _testOnlyWithheld: boolean;
  _callSecWrapped: boolean;
};

/**
 * Per-method `@ShadowSecurity` shape. `attach` and `detach` each
 * gate the corresponding `ShadowApi` operation on the host method.
 * Omitted ops default to Public.
 */
/**
 * One thing an Api's reads stand on (`static readonly needs`): a
 * catalogue's singleton path, or a loader for a catalogue that has no row
 * (a `singletonSync` one) — e.g. `() => BulkableApi.maturationProfiles().ensureAll()`.
 * A loader must be idempotent (a cached promise). ⭐ The boot readies every
 * Api's needs once (`AppBootstrap`), so no class ever readies one by hand.
 */
export type ApiNeed = string | (() => Promise<unknown>);

export interface ShadowSecuritySpec {
  attach?: SecurityPolicy;
  detach?: SecurityPolicy;
}

/**
 * Local fallback used when no `@CallSecurity` decorator is found
 * anywhere on the prototype chain. Same semantics as
 * `SecurityPolicies.Public` but defined here to avoid importing
 * `SecurityPolicies` and forming a load-time cycle.
 */
/** The module-id of the `eval` sandbox's container ({@link SecurityApi.assertNotFromEval}). */
const EVAL_SCRIPT_MODULE = '/platform/idea/EvalScript';

const PUBLIC_FALLBACK: SecurityPolicy = {
  name: 'Public',
  allows: () => true,
};

/**
 * ⚠⚠ Render a circle scope for a DENIAL MESSAGE, unambiguously.
 *
 * `null` is field scope — "the ordinary world" — and the old rendering
 * was `scope ?? 'field'`, so a `null` printed as the bare word `field`
 * and so did a scope literally named `field`. A governed-eval denial
 * therefore read:
 *
 *     context scope field vs receiver scope field
 *
 * which looks like a contradiction (the rule denies when the two
 * DIFFER) and is in fact `null` vs `null` being refused on the
 * jurisdiction rung, a different question entirely. ⭐ It cost real
 * diagnosis time during the location-graph drive: the message sent me
 * looking for a scope mismatch that was not there, and only the Mongo
 * receipt — which carries the receiver's path — disambiguated it.
 *
 * So `null` renders as `field(none)` and a named scope renders as
 * itself. The one job of a denial message is to name the decision that
 * was actually made.
 */
function scopeLabel(scope: string | null): string {
  return scope ?? 'field(none)';
}

export class SecurityApi {
  private constructor() {}

  /* ─────────────────────────── Identity ─────────────────────────── */

  /**
   * ⭐⭐ **Base58, and that is the whole of the fix.**
   *
   * `nanoid`'s default alphabet is `A-Za-z0-9_-`, so **one id in
   * sixty-four began with a hyphen** — measured at 1.56% — and a leading
   * `-` is a character that means something almost everywhere an id
   * travels. It reached us through MQL: the disambiguation loop stores
   * `#<stuffId>` as the player's focus, the lexer read `#-Xk3…` as a
   * bare `#`, and roughly one prompt pick in sixty-four left a focus
   * that could not be re-resolved. That was fixed in the lexer, and the
   * lexer is still tolerant — but tolerating a bad character at every
   * reader is the wrong shape when you can simply not mint it.
   *
   * So the alphabet is **base58**: the digits and letters, minus `-`,
   * `_`, and the four that a human cannot tell apart in a log or read
   * down a phone (`0`/`O`, `I`/`l`). An id is now a plain word — safe in
   * a URL, a path, a shell argument, a query, and a sentence.
   *
   * ⚠ It was ALREADY documented this way: `StuffApi.generateId` has said
   * *"uses base58-encoded nanoid"* since it was written, and it was
   * simply not true. The comment was right about the intent.
   *
   * 21 characters of base58 is ~123 bits, against the default
   * alphabet's ~126 — the same collision story by any practical measure.
   *
   * Server code calls this instead of importing `nanoid` directly, so id
   * generation routes through one Api seam (the client mints its own
   * ids browser-side, and those are React keys, never MQL seeds).
   * Despite the name it is not an RFC-4122 UUID.
   *
   * @param size optional length override (e.g. short handles).
   */
  public static uuid(size?: number): string {
    return size === undefined ? SecurityApi.#mintId() : SecurityApi.#mintId(size);
  }

  /**
   * The base58 generator. ⚠ Ambiguity-free by construction: no `0`/`O`,
   * no `I`/`l`, and — the point — no `-` or `_`.
   */
  static readonly #mintId = customAlphabet(
    '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz',
    21,
  );

  /* ─────────────────────────── Storage ─────────────────────────── */

  /** Per-method @CallSecurity. Outer key = class; inner key = method. */
  static #methodPolicies: WeakMap<ClassKey, Map<string, SecurityPolicy>> =
    new WeakMap();

  /** Class-form @CallSecurity — default for unannotated methods. */
  static #classDefaultPolicies: WeakMap<ClassKey, SecurityPolicy> =
    new WeakMap();

  /**
   * Resolved-policy cache, instance side.
   *
   * `resolveCallPolicy` walks the prototype chain TWICE — once for a
   * per-method policy, once for a class default — and a shipped class
   * is a dozen mixins deep. It does this on every method dispatch in
   * the engine, to recompute a pure function of (constructor, method).
   * A profile put it at 20% of what the gate costs.
   *
   * Weakly keyed on the constructor, so a hot-reloaded class's entry is
   * collected with the class rather than pinning it. Stamped with
   * {@link SecurityApi.#policyGeneration}, which every policy writer
   * bumps: a `@CallSecurity` registered after a class has already
   * dispatched invalidates the whole cache instead of lingering as a
   * stale allow.
   */
  static #policyCache: WeakMap<ClassKey, InstancePolicyEntry> = new WeakMap();

  /** Resolved-policy cache, static side — same contract, keyed by class. */
  static #staticPolicyCache: WeakMap<
    ClassKey,
    { gen: number; byMethod: Map<string, SecurityPolicy> }
  > = new WeakMap();

  /**
   * Bumped by every writer of a policy registry. A cache entry stamped
   * with an older generation is discarded, so registration order can
   * never leave a stale policy in front of a stricter one.
   */
  static #policyGeneration = 0;

  /**
   * ⭐ Per-method `@law` marks (standing plan D24): method name → the
   * binding it is (`<clause>#<member>`). Written once per method by
   * the `law` decorator (`lib/governance/LawBinding.ts`) and read by the
   * gate alone — folded into each class's cache entry, so a call pays one
   * null check unless its class carries a mark. Inert: a mark changes no
   * outcome; a marked call only notes, for the act's play record, that
   * the clause's code ran.
   */
  static #lawMethods: WeakMap<ClassKey, Map<string, string>> = new WeakMap();

  /**
   * The bindings already noted under each root (one note per binding per
   * act — a loop calling the method a thousand times is one execution's
   * need, labor-standing slate § Share derivation). Weakly keyed by the
   * root frame, so a finished act's entry goes with it.
   */
  static #lawNoted: WeakMap<object, Set<string>> = new WeakMap();

  /** Per-method @Unshadowable. */
  static #methodUnshadowable: WeakMap<ClassKey, Set<string>> = new WeakMap();

  /** Class-form @Unshadowable. */
  static #classUnshadowable: WeakSet<ClassKey> = new WeakSet();

  /** @Final method names per class. Read by the loader-hook validator. */
  static #finalMethods: WeakMap<ClassKey, Set<string>> = new WeakMap();

  /**
   * @TestOnly member names per class, mapped to that seam's own
   * guidance (what the caller should reach for instead), awaiting the
   * withhold pass.
   */
  /** {@link decoratedApiClasses} — every self-decorated Api, load order. */
  static #apiClasses: ClassKey[] = [];

  static #testOnlyMembers: WeakMap<ClassKey, Map<string, string>> =
    new WeakMap();

  /** Every `Class.member` actually withheld this process. Diagnostics. */
  static #withheldTestOnly: string[] = [];

  /** Per-method @ShadowSecurity. */
  static #shadowSecurity: WeakMap<ClassKey, Map<string, ShadowSecuritySpec>> =
    new WeakMap();

  /**
   * Bounded dedup set for the inert-call debug log (stuffIds whose ghost
   * has already been logged once). A destroyed Stuff's method calls are
   * inert no-ops (see the gate), but the FIRST such call per object is
   * logged at debug level so a leaked strong ref stays observable to
   * senior devs without per-call spam. Capacity-capped so it never grows
   * unbounded on a long-running server.
   */
  static #inertCallsSeen: Set<string> = new Set();
  static readonly #INERT_LOG_CAP = 4096;

  /* ─────────────────────── Decorator-side writers ─────────────────────── */

  /** Stamp a per-method @CallSecurity policy. @internal */
  public static _setMethodPolicy(
    cls: object,
    methodName: string,
    policy: SecurityPolicy
  ): void {
    const k = cls as ClassKey;
    let map = SecurityApi.#methodPolicies.get(k);
    if (!map) {
      map = new Map();
      SecurityApi.#methodPolicies.set(k, map);
    }
    map.set(methodName, policy);
    SecurityApi.#policyGeneration++;
  }

  /** Stamp a class-form @CallSecurity default policy. @internal */
  public static _setClassDefaultPolicy(
    cls: object,
    policy: SecurityPolicy
  ): void {
    SecurityApi.#classDefaultPolicies.set(cls as ClassKey, policy);
    SecurityApi.#policyGeneration++;
  }

  /** Stamp a method-form @Unshadowable. @internal */
  public static _markMethodUnshadowable(cls: object, methodName: string): void {
    const k = cls as ClassKey;
    let set = SecurityApi.#methodUnshadowable.get(k);
    if (!set) {
      set = new Set();
      SecurityApi.#methodUnshadowable.set(k, set);
    }
    set.add(methodName);
  }

  /** Stamp a class-form @Unshadowable. @internal */
  public static _markClassUnshadowable(cls: object): void {
    SecurityApi.#classUnshadowable.add(cls as ClassKey);
  }

  /** Stamp a method as @Final. @internal */
  public static _markFinalMethod(cls: object, methodName: string): void {
    const k = cls as ClassKey;
    let methods = SecurityApi.#finalMethods.get(k);
    if (!methods) {
      methods = new Set();
      SecurityApi.#finalMethods.set(k, methods);
    }
    methods.add(methodName);
  }

  /**
   * Stamp a method as a binding of a law clause (`@law`, standing plan
   * D24): `binding` is `<clause>#<member>`. Write-once — a second,
   * different mark on the same method throws (a binding is one clause).
   * Bumps the policy generation, so every cached entry re-reads its
   * marks. @internal
   */
  public static _markLawMethod(cls: object, methodName: string, binding: string): void {
    const k = cls as ClassKey;
    let map = SecurityApi.#lawMethods.get(k);
    if (!map) {
      map = new Map();
      SecurityApi.#lawMethods.set(k, map);
    }
    const had = map.get(methodName);
    if (had !== undefined && had !== binding) {
      throw new SecurityError(`@law: ${methodName} is already bound to ${had} — a method binds one clause`, {
        methodName,
        policyName: 'Law',
      });
    }
    map.set(methodName, binding);
    SecurityApi.#policyGeneration++;
  }

  /** Stamp a per-method @ShadowSecurity spec. @internal */
  public static _setShadowSecurity(
    cls: object,
    methodName: string,
    spec: ShadowSecuritySpec
  ): void {
    const k = cls as ClassKey;
    let map = SecurityApi.#shadowSecurity.get(k);
    if (!map) {
      map = new Map();
      SecurityApi.#shadowSecurity.set(k, map);
    }
    map.set(methodName, spec);
  }

  /* ─────────────────────── Read-side resolvers ─────────────────────── */

  /**
   * Resolve the entry policy for a method on `instance`. Walks the
   * prototype chain looking for the closest method-form `@CallSecurity`,
   * then falls back to class-form default along the chain, then to
   * Public.
   *
   * Resolution order:
   *   1. Method-form @CallSecurity (closest in prototype chain)
   *   2. Class-form @CallSecurity (closest in prototype chain)
   *   3. Public (framework default)
   */
  public static resolveCallPolicy(
    instance: object,
    methodName: string
  ): SecurityPolicy {
    const entry = SecurityApi.#entryOf(instance);
    if (entry === null) {
      // Null-prototype object — nothing to key on; resolve the long way.
      return SecurityApi.#resolveCallPolicyUncached(instance, methodName);
    }
    return SecurityApi.#policyIn(entry, instance, methodName);
  }

  /**
   * The instance's class's cache entry (current generation), or null for
   * a null-prototype object. A fresh entry folds in the class chain's
   * `@law` marks once — closest class wins, as a policy does.
   */
  static #entryOf(instance: object): InstancePolicyEntry | null {
    const ctor = (instance as { constructor?: ClassKey }).constructor;
    if (ctor === undefined) return null;
    let entry = SecurityApi.#policyCache.get(ctor);
    if (entry === undefined || entry.gen !== SecurityApi.#policyGeneration) {
      entry = { gen: SecurityApi.#policyGeneration, byMethod: new Map(), law: SecurityApi.#lawOfChain(instance) };
      SecurityApi.#policyCache.set(ctor, entry);
    }
    return entry;
  }

  /** `methodName`'s policy through `entry`'s memo. */
  static #policyIn(entry: InstancePolicyEntry, instance: object, methodName: string): SecurityPolicy {
    const hit = entry.byMethod.get(methodName);
    if (hit !== undefined) return hit;
    const resolved = SecurityApi.#resolveCallPolicyUncached(instance, methodName);
    entry.byMethod.set(methodName, resolved);
    return resolved;
  }

  /**
   * The `@law` marks the instance's methods carry, or null when there are
   * none. A mark holds only while the marked method is the one the
   * instance runs — an override closer in the chain (marked or not) is
   * different code, and binds nothing it does not declare itself.
   */
  static #lawOfChain(instance: object): Map<string, string> | null {
    let out: Map<string, string> | null = null;
    const closer: object[] = [];
    let proto: unknown = Object.getPrototypeOf(instance);
    while (proto && proto !== Object.prototype) {
      const marks = SecurityApi.#lawMethods.get((proto as { constructor: ClassKey }).constructor);
      if (marks) {
        for (const [name, binding] of marks) {
          if (closer.some((p) => Object.prototype.hasOwnProperty.call(p, name))) continue;
          (out ??= new Map()).set(name, binding);
        }
      }
      closer.push(proto as object);
      proto = Object.getPrototypeOf(proto);
    }
    return out;
  }

  /** A static's `@law` mark along its class chain, or null. */
  static #staticLawOf(cls: ClassKey, methodName: string): string | null {
    let current: ClassKey | null = cls;
    while (current) {
      // The class that defines the static the call runs decides (an override binds only what it declares).
      if (Object.prototype.hasOwnProperty.call(current, methodName)) {
        return SecurityApi.#lawMethods.get(current)?.get(methodName) ?? null;
      }
      current = Object.getPrototypeOf(current) as ClassKey | null;
      if (current === Function.prototype || current === null) break;
    }
    return null;
  }

  /**
   * ⭐ A marked call ran (standing plan D24): note its binding for the
   * act's play record — once per root (`node`'s; `undefined` re-reads the
   * store), counted once only when it was recorded. `notePresence` keeps it only under a genuine player command.
   */
  static #noteLaw(binding: string, node: FrameToken | null | undefined): void {
    const at = node === undefined ? ExecutionContextApi._dispatchContext() : node;
    let noted: Set<string> | undefined;
    if (at !== null) {
      const root = at.root.frame;
      noted = SecurityApi.#lawNoted.get(root);
      if (noted === undefined) SecurityApi.#lawNoted.set(root, (noted = new Set()));
      if (noted.has(binding)) return;
    }
    // Marked noted only once it is recorded: a first run inside an NPC's or
    // the system's frame, nested in a player's root, notes nothing and must
    // not hide the player's own run of the clause.
    if (ExecutionContextApi.notePresence('clause', binding)) noted?.add(binding);
  }

  /** The prototype-chain walk {@link SecurityApi.resolveCallPolicy} caches. */
  static #resolveCallPolicyUncached(
    instance: object,
    methodName: string
  ): SecurityPolicy {
    let proto: unknown = Object.getPrototypeOf(instance);
    while (proto && proto !== Object.prototype) {
      const cls = (proto as { constructor: ClassKey }).constructor;
      const map = SecurityApi.#methodPolicies.get(cls);
      if (map?.has(methodName)) {
        return map.get(methodName)!;
      }
      proto = Object.getPrototypeOf(proto);
    }
    proto = Object.getPrototypeOf(instance);
    while (proto && proto !== Object.prototype) {
      const cls = (proto as { constructor: ClassKey }).constructor;
      const policy = SecurityApi.#classDefaultPolicies.get(cls);
      if (policy) return policy;
      proto = Object.getPrototypeOf(proto);
    }
    return PUBLIC_FALLBACK;
  }

  /**
   * Resolve the entry policy for a static method on `cls`. Walks up
   * the class itself (not the prototype chain — statics aren't
   * inherited the same way). Returns Public if no policy was registered.
   */
  public static resolveStaticCallPolicy(
    cls: object,
    methodName: string
  ): SecurityPolicy {
    const k = cls as ClassKey;
    let entry = SecurityApi.#staticPolicyCache.get(k);
    if (entry === undefined || entry.gen !== SecurityApi.#policyGeneration) {
      entry = { gen: SecurityApi.#policyGeneration, byMethod: new Map() };
      SecurityApi.#staticPolicyCache.set(k, entry);
    }
    const hit = entry.byMethod.get(methodName);
    if (hit !== undefined) return hit;
    const resolved = SecurityApi.#resolveStaticCallPolicyUncached(cls, methodName);
    entry.byMethod.set(methodName, resolved);
    return resolved;
  }

  /**
   * The class-chain walk {@link SecurityApi.resolveStaticCallPolicy}
   * caches.
   */
  static #resolveStaticCallPolicyUncached(
    cls: object,
    methodName: string
  ): SecurityPolicy {
    let current: ClassKey | null = cls as ClassKey;
    while (current) {
      const map = SecurityApi.#methodPolicies.get(current);
      if (map?.has(methodName)) return map.get(methodName)!;
      current = Object.getPrototypeOf(current) as ClassKey | null;
      if (current === Function.prototype || current === null) break;
    }
    current = cls as ClassKey;
    while (current) {
      const policy = SecurityApi.#classDefaultPolicies.get(current);
      if (policy) return policy;
      current = Object.getPrototypeOf(current) as ClassKey | null;
      if (current === Function.prototype || current === null) break;
    }
    return PUBLIC_FALLBACK;
  }

  /**
   * Returns true if the method is marked unshadowable — either
   * method-form on it directly, or class-form on the host's class
   * or any ancestor. Read at attach time by `ShadowApi`.
   */
  public static isMethodUnshadowable(
    hostInstance: object,
    methodName: string
  ): boolean {
    let proto: unknown = Object.getPrototypeOf(hostInstance);
    while (proto && proto !== Object.prototype) {
      const cls = (proto as { constructor: ClassKey }).constructor;
      if (SecurityApi.#classUnshadowable.has(cls)) return true;
      const set = SecurityApi.#methodUnshadowable.get(cls);
      if (set?.has(methodName)) return true;
      proto = Object.getPrototypeOf(proto);
    }
    return false;
  }

  /**
   * Resolve `@ShadowSecurity` for `host[methodName]`. Walks the host's
   * prototype chain; closest spec wins. Returns `null` when nothing is
   * stamped — `ShadowApi` treats absent specs as Public.
   */
  public static resolveShadowSecurity(
    host: object,
    methodName: string
  ): ShadowSecuritySpec | null {
    let proto: unknown = Object.getPrototypeOf(host);
    while (proto && proto !== Object.prototype) {
      const cls = (proto as { constructor: ClassKey }).constructor;
      const map = SecurityApi.#shadowSecurity.get(cls);
      const spec = map?.get(methodName);
      if (spec) return spec;
      proto = Object.getPrototypeOf(proto);
    }
    return null;
  }

  /**
   * Returns the set of @Final method names declared on `cls` directly
   * (not inherited). Read by the loader-hook validator
   * (`ModuleApi.stamp`'s `#validateNoFinalOverrides`).
   */
  public static getFinalMethods(cls: object): ReadonlySet<string> | undefined {
    return SecurityApi.#finalMethods.get(cls as ClassKey);
  }

  /* ─────────────────────── Static-method wrapping ─────────────────────── */

  /**
   * Apply the standard Api-class decoration imperatively — used by
   * Api files that can't take a `@CallSecurity` class decorator
   * because they have `static #private` identifiers (TS18036). Stamps
   * the class-default policy as Public (only when no policy is
   * already registered, so we don't trample a per-method or class-form
   * decorator that ran first) and wraps every own static method so
   * static Api calls push frames.
   */
  public static decorateApiClass(cls: object): void {
    const k = cls as ClassKey;
    if (!SecurityApi.#apiClasses.includes(k)) SecurityApi.#apiClasses.push(k);
    if (!SecurityApi.#classDefaultPolicies.has(k)) {
      SecurityApi.#classDefaultPolicies.set(k, PUBLIC_FALLBACK);
      SecurityApi.#policyGeneration++;
    }
    SecurityApi.#wrapAllStaticMethods(k);
  }

  /**
   * Every Api class that self-decorated, in load order — the runtime's
   * own roster of the consumer-facing Api surface. ⭐ What the `eval`
   * sandbox binds (EvalScript), so the sandbox surface is a fact the
   * Apis declare by their module tail, never a hand-kept list. The four
   * bootstrap-special Apis (`ExecutionContextApi`, `ModuleApi`,
   * `SecurityApi`, `ProxyApi`) never call `decorateApiClass`, so they
   * are absent by construction (call-security.md § Why Some Api Files
   * Don't Self-Decorate).
   */
  public static decoratedApiClasses(): readonly object[] {
    return [...SecurityApi.#apiClasses];
  }

  /**
   * Refuse `op` when it is reached from inside an `eval` — any frame on
   * the stack whose target is an `EvalScript` — naming `pointer`, the
   * door that IS meant for it (a `testharness` subcommand). One line at
   * the top of a mutator that eval could reach without its Api (a
   * Locality's weather pin, the clock's jump), so the refusal says where
   * to go instead of a generic denial. Silent everywhere else.
   */
  public static assertNotFromEval(op: string, pointer: string): void {
    const stack = ExecutionContextApi.getCallStack();
    for (const frame of stack) {
      const t = frame.target;
      if (t === null || typeof t !== 'object') continue;
      const ctor = (Object.getPrototypeOf(t) as { constructor?: object } | null)
        ?.constructor;
      if (ModuleApi.lookup(ctor ?? null) !== EVAL_SCRIPT_MODULE) continue;
      const where =
        ExecutionContextApi.getJurisdictionBound() ??
        ExecutionContextApi.getCircleScope();
      throw new SecurityError(
        `\`${op}\` is not callable from eval` +
          (where ? ` (jurisdiction ${where})` : '') +
          `: use \`${pointer}\``,
        { methodName: op, policyName: 'NotFromEval' }
      );
    }
  }

  /**
   * Is this call **inside** one of `moduleIds` — some frame on the call
   * stack (any depth, across awaits) has a target whose class is stamped
   * with one of them? The question {@link assertWithin} refuses on, for a
   * caller whose answer is a policy rather than a refusal (a restore drops
   * a stale citation an authored row would throw on). Same mistake-level
   * boundary: the STACK, not the immediate caller.
   */
  public static isWithin(moduleIds: readonly string[]): boolean {
    for (const frame of ExecutionContextApi.getCallStack()) {
      const t = frame.target;
      if (t === null || t === undefined) continue;
      const cls =
        typeof t === 'function'
          ? t
          : typeof t === 'object'
            ? ((t as { constructor?: object }).constructor ?? null)
            : null;
      const id = ModuleApi.lookup(cls);
      if (id !== null && moduleIds.includes(id)) return true;
    }
    return false;
  }

  /**
   * ⭐ The positive twin of {@link assertNotFromEval}: `op` may only happen
   * **inside** one of `moduleIds` — some frame on the call stack (any
   * depth, across awaits) has a target whose class is stamped with one of
   * them (`/platform/idea/api/BankingLogic#BankingLogic`). Refuses with
   * `orElse()` when given — the refusal the caller's own surface words —
   * else a `SecurityError` naming the op and the modules.
   *
   * ⚠ It checks the STACK, not the immediate caller: that is the
   * mistake-level boundary (a row, a clone, a stray write), not a defense
   * against a hostile wizard (money-sweep D6).
   */
  public static assertWithin(
    op: string,
    moduleIds: readonly string[],
    orElse?: () => Error
  ): void {
    if (SecurityApi.isWithin(moduleIds)) return;
    if (orElse) throw orElse();
    throw new SecurityError(
      `\`${op}\` may only happen inside ${moduleIds.join(', ')}`,
      { methodName: op, policyName: 'Within' }
    );
  }

  /**
   * Wrap every own static method on `cls` without touching the
   * class-default policy. Used by `@CallSecurity` (class form) which
   * sets its own policy first via `_setClassDefaultPolicy` and then
   * calls this helper to do just the wrapping. @internal
   */
  public static _wrapStaticMethods(cls: object): void {
    SecurityApi.#wrapAllStaticMethods(cls as ClassKey);
  }

  /**
   * Wrap a single static method's descriptor in-place so each
   * invocation pushes a CallFrame and runs the resolved policy.
   * Called by both the `@CallSecurity` method-form decorator (for a
   * single static) and `decorateApiClass` (for every static on the
   * class). @internal
   */
  public static _wrapStaticDescriptor(
    cls: object,
    methodName: string,
    descriptor: PropertyDescriptor
  ): void {
    SecurityApi.#wrapStaticDescriptor(cls as ClassKey, methodName, descriptor);
  }

  /**
   * The static wrapper's denial throw, hoisted for the same reason the
   * gate's is: it was allocated on every static Api call in the engine
   * to be used on almost none of them.
   */
  static #denyStatic(
    cls: ClassKey,
    methodName: string,
    policy: SecurityPolicy
  ): never {
    throw new SecurityError(
      `Policy ${policy.name} denied ${(cls as { name?: string }).name ?? '<class>'}.${methodName}()`,
      { methodName, policyName: policy.name }
    );
  }

  static #wrapStaticDescriptor(
    cls: ClassKey,
    methodName: string,
    descriptor: PropertyDescriptor
  ): void {
    const original = descriptor.value as (...args: unknown[]) => unknown;
    if ((original as { _callSecWrapped?: boolean })._callSecWrapped) {
      return;
    }
    // ⭐ An Api's declared `needs` (the dictionaries its reads stand on):
    // the boot readies them all once (`AppBootstrap`); an ASYNC static also
    // awaits them here, which is a resolved promise after boot and the
    // load itself in a harness that never booted.
    const needs = (cls as { needs?: readonly ApiNeed[] }).needs;
    const awaitsNeeds =
      Array.isArray(needs) && needs.length > 0 && original.constructor.name === 'AsyncFunction';
    const body = awaitsNeeds
      ? function (this: unknown, ...args: unknown[]): unknown {
          const load = SecurityApi.#needsLoader;
          const loading = load ? load(needs) : null;
          return loading ? loading.then(() => original.apply(this, args)) : original.apply(this, args);
        }
      : original;
    // ⭐ The wrapper remembers its own policy: one integer compare
    // per call in place of the cache's WeakMap + Map lookups. It is the
    // same answer `resolveStaticCallPolicy` gives — re-resolved the moment
    // any policy writer bumps the generation, so a `@CallSecurity`
    // registered after this static has been called still takes effect on
    // the next call. Two bindings, not a closure: a closure on this path
    // costs a `defineProperty(fn, "name")` under the tsx runtime.
    let memoGen = -1;
    let memo: SecurityPolicy | null = null;
    // The static's `@law` binding, re-read with the policy (D24).
    let memoLaw: string | null = null;
    const wrapped = function (this: unknown, ...args: unknown[]): unknown {
      let policy = memo;
      if (policy === null || memoGen !== SecurityApi.#policyGeneration) {
        policy = memo = SecurityApi.resolveStaticCallPolicy(cls, methodName);
        memoLaw = SecurityApi.#staticLawOf(cls, methodName);
        memoGen = SecurityApi.#policyGeneration;
      }
      // One store read per static call: the caller, and the push's parent.
      const node = ExecutionContextApi._dispatchContext();
      const caller = node === null ? null : node.frame.target;
      const allowed = policy.allows(caller, cls, methodName, args);
      const law = memoLaw;
      if (allowed instanceof Promise) {
        return allowed.then((ok) => {
          if (!ok) SecurityApi.#denyStatic(cls, methodName, policy);
          if (law !== null) SecurityApi.#noteLaw(law, undefined);
          return SecurityApi.#pushFrame()(caller, cls, methodName, undefined, () =>
            body.apply(this, args)
          );
        });
      }
      if (!allowed) SecurityApi.#denyStatic(cls, methodName, policy);
      if (law !== null) SecurityApi.#noteLaw(law, node);
      return SecurityApi.#pushFrame()(
        caller,
        cls,
        methodName,
        undefined,
        () => body.apply(this, args),
        node
      );
    };
    Object.defineProperty(wrapped, 'name', {
      value: original.name,
      configurable: true,
    });
    (wrapped as { _callSecWrapped?: boolean })._callSecWrapped = true;
    descriptor.value = wrapped;
    Object.defineProperty(cls, methodName, descriptor);
  }

  static #wrapAllStaticMethods(cls: ClassKey): void {
    // ⭐ Before wrapping: withhold any `@TestOnly` static when this is
    // not a test environment. Doing it first means the live body is
    // gone before anything can close over it, and the stub marks itself
    // `_callSecWrapped` so the loop below leaves it alone — there is
    // nothing to gate on a body that only throws.
    SecurityApi.#withholdTestOnlyMembers(cls);
    for (const name of Object.getOwnPropertyNames(cls)) {
      if (name === 'length' || name === 'name' || name === 'prototype') continue;
      const descriptor = Object.getOwnPropertyDescriptor(cls, name);
      if (!descriptor) continue;
      if (typeof descriptor.value !== 'function') continue;
      if ((descriptor.value as { _callSecWrapped?: boolean })._callSecWrapped) {
        continue;
      }
      SecurityApi.#wrapStaticDescriptor(cls, name, descriptor);
    }
  }

  /* ─────────────── Test-ENVIRONMENT withholding (@TestOnly) ───────────────
   *
   * ⭐⭐ **Two different questions, and they are not interchangeable.**
   *
   *   - `assertTestOnly(op)` below asks **who is calling** — it walks
   *     the stack for a `.test.ts` / `__tests__/` frame. It is the right
   *     check for the ~40 `_*ForTesting` seams that only in-process unit
   *     tests ever reach, and it is useless across a socket: a wire
   *     drive's `eval` arrives in the server with no test frame on the
   *     stack anywhere.
   *   - `@TestOnly` asks **what process is this** — is this world a test
   *     fixture at all. When the answer is no, the member's body is
   *     replaced by one that throws `SecurityError`, naming the seam,
   *     naming the three signals that would make a process a test
   *     environment, and repeating the seam's own guidance about what
   *     to reach for instead.
   *
   * ⚠⚠ The first version DELETED the property. That is the strongest
   * guarantee and the worst diagnostic — `TypeError: X.advance is not a
   * function` says nothing about why — and it is the wrong shape for a
   * codebase whose standing rule is that **the refusal is the
   * interface**: a thing that is withheld should be able to say so. The
   * guarantee is unchanged in the only sense that matters, which is
   * that the seam cannot be USED.
   *
   * The second is what a seam needs when its legitimate caller is a
   * *test world* rather than a test stack frame. It is also the
   * stronger of the two, because nothing about the call can satisfy
   * it: a policy is a question about the caller, and this is a fact
   * about the process.
   *
   * ⚠ **The substitution cannot live in the decorator.** TypeScript's legacy
   * method-decorator emit (`__decorate`) threads one descriptor through
   * every decorator and then calls `Object.defineProperty(target, key,
   * descriptor)` itself at the end — so a `delete` performed inside a
   * decorator is undone a microsecond later by the emit. The decorator
   * therefore only RECORDS the name, and the substitution happens in
   * `#wrapAllStaticMethods`, which runs from the class's module tail
   * (`SecurityApi.decorateApiClass(FooApi)`) or from the class-form
   * `@CallSecurity` — both of which run after every method decorator.
   *
   * ⚠ Consequence worth knowing at review time: `@TestOnly` is for
   * **Api statics**, the surface where reachability is actually decided
   * (the `eval` sandbox binds Api classes and nothing else). A logic
   * singleton's or registry's matching method stays present and keeps
   * its `FromModule`/`FromTemplate` gate — with the Api surface gone
   * there is no longer a path to it.
   */

  /**
   * Is this process a test environment — i.e. may `@TestOnly` members
   * exist at all?
   *
   * Three signals, any of which is sufficient:
   *
   *   - `VITEST` — an in-process unit-test run.
   *   - `NODE_ENV=test` — the conventional marker.
   *   - `SAXONBERG_TEST_WORLD=1` — **a world the test suite booted and
   *     owns.** This one has to be explicit and deliberate: the wire
   *     runner SCRUBS `VITEST` from the server environment it spawns
   *     (an inherited copy tells `preload.js` to skip the call-security
   *     loader hook, and the boot then dies on the first `FromModule`
   *     policy), so a wire world cannot be recognized by inheritance.
   *     It is set in `packages/wire/src/runner/boot.ts`.
   *
   * ⚠ A development world (`pnpm dev:server`) carries none of these and
   * is therefore NOT a test environment — which is the point. The
   * operator's own world is a world somebody plays in.
   */
  public static isTestEnvironment(): boolean {
    return (
      SecurityApi.isTestRunner() ||
      process.env.NODE_ENV === 'test' ||
      process.env.SAXONBERG_TEST_WORLD === '1'
    );
  }

  /**
   * Is the test RUNNER executing in this process — i.e. may a test spy
   * (`vi.fn()`, `vi.spyOn`) exist here at all? `VITEST`, and nothing
   * else (call-security-performance, 2026-11-18).
   *
   * Narrower than {@link isTestEnvironment} on purpose. A world the suite
   * booted is a test environment but runs no test runner — the wire
   * harness talks to it over a socket — so no spy can exist in it. And
   * `NODE_ENV=test` does not say a runner is here: a wire world INHERITS
   * it from the vitest process that spawned it (the runner scrubs `VITEST`
   * and leaves `NODE_ENV`, and dotenv never overrides an inherited
   * value), and `bench-gate` sets it to stand the world as a unit test
   * does. The proxy's spy passthrough asks this, so both are refused it.
   */
  public static isTestRunner(): boolean {
    return Boolean(process.env.VITEST);
  }

  /**
   * Record `methodName` on `cls` as test-only. Called by the
   * `@TestOnly` decorator; the removal itself happens later, in
   * `#wrapAllStaticMethods`. @internal
   */
  public static _markTestOnly(
    cls: object,
    methodName: string,
    guidance = '',
  ): void {
    const k = cls as ClassKey;
    let map = SecurityApi.#testOnlyMembers.get(k);
    if (!map) {
      map = new Map();
      SecurityApi.#testOnlyMembers.set(k, map);
    }
    map.set(methodName, guidance);
  }

  /**
   * The `@TestOnly` member names declared on `cls` directly. Present
   * whether or not they were withheld, so a test environment — where
   * nothing is withheld — can still assert that a seam is MARKED.
   * Mirrors `getFinalMethods`.
   */
  public static getTestOnlyMembers(
    cls: object,
  ): ReadonlyMap<string, string> | undefined {
    return SecurityApi.#testOnlyMembers.get(cls as ClassKey);
  }

  /**
   * Every `Class.member` this process actually withheld, in the order
   * the classes loaded. Empty in a test environment (nothing is
   * withheld there) and empty in a build with no `@TestOnly` members.
   * Read by diagnostics and by the decorator's own tests.
   */
  public static withheldTestOnlySeams(): readonly string[] {
    return SecurityApi.#withheldTestOnly;
  }

  /**
   * Replace every recorded `@TestOnly` static on `cls` with a refusal,
   * unless this process is a test environment. Idempotent — the second
   * call recognizes its own stub and leaves it alone.
   */
  static #withholdTestOnlyMembers(cls: ClassKey): void {
    const map = SecurityApi.#testOnlyMembers.get(cls);
    if (!map || map.size === 0) return;
    if (SecurityApi.isTestEnvironment()) return;
    const label = (cls as { name?: string }).name ?? '<anonymous>';
    for (const [name, guidance] of map) {
      if (!Object.prototype.hasOwnProperty.call(cls, name)) continue;
      const existing = Object.getOwnPropertyDescriptor(cls, name);
      if ((existing?.value as TestOnlyStub | undefined)?._testOnlyWithheld) {
        continue;
      }
      Object.defineProperty(cls, name, {
        value: SecurityApi.#testOnlyStub(`${label}.${name}`, guidance),
        writable: true,
        enumerable: false,
        configurable: true,
      });
      SecurityApi.#withheldTestOnly.push(`${label}.${name}`);
    }
  }

  /**
   * The replacement body a withheld `@TestOnly` member gets.
   *
   * ⭐⭐ **It throws rather than vanishing, and the message is the
   * point.** The first version of this deleted the property outright,
   * which is the strongest possible guarantee and the worst possible
   * diagnostic: the caller got `TypeError: X.advance is not a
   * function`, which says nothing about *why* and reads like a build
   * problem. It is also the wrong shape for this codebase, where
   * **the refusal is the interface** — a thing that is withheld should
   * be able to tell you it was withheld, and under what condition it
   * would not be.
   *
   * The stub is marked `_testOnlyWithheld` so the withhold pass is
   * idempotent and so `#wrapAllStaticMethods` leaves it alone (no
   * frame-pushing shell around a method that only throws).
   */
  static #testOnlyStub(qualified: string, guidance: string): TestOnlyStub {
    const stub = function testOnlyWithheld(): never {
      throw new SecurityError(
        `${qualified} is a TEST-ONLY seam and this process is not a test ` +
          `environment, so the method is withheld.\n\n` +
          `A process is a test environment when any of these holds:\n` +
          `  VITEST                  — an in-process vitest run\n` +
          `  NODE_ENV=test           — the conventional marker\n` +
          `  SAXONBERG_TEST_WORLD=1  — a world the suite BOOTED and owns,\n` +
          `                            set only by the wire runner\n` +
          `                            (packages/wire/src/runner/boot.ts)\n\n` +
          `A development world is deliberately none of those: it is a world ` +
          `somebody plays in.` +
          (guidance ? `\n\n${guidance}` : '') +
          `\n\nSee docs/subsystems/call-security.md § @TestOnly.`,
      );
    } as unknown as TestOnlyStub;
    stub._testOnlyWithheld = true;
    // Already "wrapped" as far as the static-wrap pass is concerned —
    // there is nothing to gate on a body that only throws.
    stub._callSecWrapped = true;
    return stub;
  }

  /* ───────────────────── Test-seam enforcement ─────────────────────
   *
   * Every `_*ForTest` / `_*ForTesting` method on every Api class
   * starts with a call to `SecurityApi.assertTestOnly(op)`. The check
   * walks `Error.stack` and looks for a `.test.{ts,js}` spec frame or a
   * `__tests__/` fixture frame anywhere in the call chain. Production
   * code that accidentally (or deliberately) reaches a test seam fails
   * loudly at the call site instead of quietly bypassing framework
   * invariants.
   *
   * Cached per-URL: first call from any source file does the stack
   * walk + cache; subsequent calls from the same site are a Map
   * lookup. The cost is negligible after warmup.
   *
   * The allowlist is "any frame anywhere in the stack is in a test
   * file" — looser than `ExecutionContextApi`'s "immediate caller
   * must match," but right for test seams. Tests legitimately call
   * framework code which might call further framework code; what
   * matters is that some test is at the bottom of the chain, not
   * that every frame between is a test.
   */
  static #testCallerCache: Map<string, boolean> = new Map();

  /**
   * Throw `SecurityError` unless some frame on the current call stack
   * is test code — a `.test.{ts,js}` spec or a `__tests__/` fixture.
   * Call from the top of every `_*ForTest` / `_*ForTesting` method to
   * guarantee production code can't reach the seam.
   *
   * `op` is the seam name; included in the error message so the
   * offender sees exactly which seam was misused.
   */
  public static assertTestOnly(op: string): void {
    // The predicate IS the cache reader — `findFrameMatching` stops at
    // the first frame that returns true, so caching test-frame hits as
    // `true` short-circuits future calls from the same site.
    const matched = ModuleApi.findFrameMatching((url) => {
      const cached = SecurityApi.#testCallerCache.get(url);
      if (cached !== undefined) return cached;
      // Test code is either a `.test.{ts,js}` spec or a shared fixture
      // under a `__tests__/` directory (e.g. `__tests__/test-helpers.ts`).
      // The latter matters because a fixture calling a `*ForTest` seam
      // adds frames that can push the originating `.test.ts` past the
      // captured stack window — and a fixture under `__tests__/` is
      // itself test code, never reachable from production.
      // ⭐ And `src/test-bootstrap` — the explicit import every wired test
      // takes, whose hooks run with no spec frame on the stack (it plants
      // the test's acting claim, tropes D3); production never imports it.
      const isTest =
        /\.test\.(ts|js)(\?|$|:)/.test(url) ||
        /\/__tests__\//.test(url) ||
        /\/src\/test-bootstrap\.(ts|js)(\?|$|:)/.test(url);
      SecurityApi.#testCallerCache.set(url, isTest);
      return isTest;
    });
    if (matched === null) {
      throw new SecurityError(
        `${op}: test-only seam called from non-test code. ` +
          `Production code must not reach methods named *ForTest / *ForTesting.`
      );
    }
  }

  /* ─────────────────────────── Runtime gate ─────────────────────────── */
  /*
   * The interceptor is the security framework's plug-in into ProxyApi.
   * Installed via the static initializer below at module-load time, so
   * anyone who imports `SecurityApi` (which everyone does) automatically
   * wires up the runtime gate. `installInterceptor()` is idempotent —
   * calling it again is a no-op — so tests that reset ProxyApi can
   * re-install without duplicating.
   *
   * Runtime responsibilities (in order, per dispatch):
   *
   *   (a) Honor `ShadowApi`'s bypass marker — `Shadow.callBypass()`
   *       and `callDown()` at the bottom of the chain set it to mean
   *       "this single onward read/invocation should run raw,
   *       skipping every check below."
   *   1.  Destroyed-object guard. `isDestroyed` and `toString` exempt.
   *   2.  Resolve and run the entry policy. Caller = previous frame's
   *       target (the spec's "caller = previous target" invariant).
   *   3.  If shadows are attached for this method, dispatch through
   *       them with per-shadow CallFrames. Each shadow runs as its
   *       own target so onward calls show the shadow's identity.
   *   4.  No shadows → push the host's frame and call `next()`, which
   *       runs the raw operation (or the next interceptor when more
   *       are registered).
   */

  /** Tracks whether the interceptor has been installed yet. Set true
   *  by `installInterceptor()`; lets the call be idempotent. */
  static #interceptorInstalled = false;

  /**
   * Late-bound ShadowApi reference, installed by
   * `BootstrapManager.installFrameworkWiring()` (boot + test setup).
   * The interceptor reads this slot at runtime only, so the
   * security-shadow load cycle stays acyclic at module-eval time.
   */
  /**
   * The claimed frame-push capability — see
   * {@link ExecutionContextApi.claimFramePush}. Claimed on first use
   * (a module-scope claim would be an executable statement at module
   * scope), then reused: the caller proof is taken once for this file
   * instead of on every method dispatch in the engine.
   */
  static #framePush: FramePush | null = null;

  /** The claimed push, claiming it if this is the first dispatch. */
  static #pushFrame(): FramePush {
    return (SecurityApi.#framePush ??= ExecutionContextApi.claimFramePush());
  }

  static #shadowApi: ShadowApiLike | null = null;

  /**
   * The loader an Api's declared `needs` are awaited through (the same
   * door as `StuffApi.ready`) — late-bound for the ShadowApi reason:
   * `stuff.ts` decorates itself through this module. Only async statics
   * await it, so it never needs a synchronous fast path.
   */
  static #needsLoader: ((needs: readonly ApiNeed[]) => Promise<unknown> | null) | null = null;

  /**
   * Slot for the boot wiring to hand the needs loader to the gate
   * (`BootstrapManager.installFrameworkWiring`); idempotent.
   * @internal
   */
  public static _registerNeedsLoader(load: (needs: readonly ApiNeed[]) => Promise<unknown> | null): void {
    SecurityApi.#needsLoader = load;
  }

  /** The unwrapped per-dispatch pair — see {@link ShadowGateEntries}. */
  static #shadowGate: ShadowGateEntries | null = null;

  /**
   * Slot for the boot wiring to hand `ShadowApi` to the security gate
   * (`BootstrapManager.installFrameworkWiring`); idempotent.
   * @internal
   */
  public static _registerShadowApi(impl: ShadowApiLike): void {
    SecurityApi.#shadowApi = impl;
    SecurityApi.#shadowGate = impl._gateEntries();
  }

  /* ───────────────── Sandbox boundary check (Layer 4) ─────────────────
   *
   * Cross-scope dispatch is denied wholesale: context scope must equal
   * receiver scope, in both directions, with exactly the enumerated
   * pass-throughs below (system omni, infrastructure exemption, the
   * logged inspection aperture, the message-delivery seam, and the rare
   * jurisdiction bound). Zero circles ⇒ two loads and one compare —
   * `null === null` short-circuits before any other work.
   */

  /**
   * The Sensor delivery pipeline — the ONE allowlisted cross-boundary
   * dispatch channel (comms are seamless; Decision N). A frame is meant to
   * be words and `StuffRef` snapshots; what makes it so is {@link #plain}, which
   * hands the far side a copy in the form a client is sent, so no live reference
   * can ride the exception. A fixed method set, not a predicate authors can widen.
   */
  static readonly #MESSAGE_DELIVERY_METHODS: ReadonlySet<string> = new Set([
    'onMessage',
    'filterMessage',
    'handleMessage',
    'onEnvelope',
    'filterEnvelope',
    'handleEnvelope',
  ]);

  /**
   * ⭐ The receiver's half of a delivery: what it makes of a line, an author's
   * shadow included, and an NPC's brains. From across the boundary it runs in
   * the receiver's OWN scope ({@link atReceiver}), never the sender's and never
   * omni, on a plain copy of the frame, and what it hands back is a plain copy
   * too ({@link #received}). `onMessage` / `onEnvelope` stay the sender's hop: what follows from a
   * line being heard (renown) is an utterance's, and is counted where it was said.
   */
  static readonly #RECEIVERS_HALF: ReadonlySet<string> = new Set([
    'filterMessage',
    'handleMessage',
    'filterEnvelope',
    'handleEnvelope',
  ]);

  /**
   * Framework identity primitives exempt from the boundary compare —
   * the same reads the destroyed-object guard exempts, plus the scope
   * read itself. These answer "what is this?" (liveness, identity,
   * scope), never touch domain state, and framework plumbing (registry
   * upkeep, MQL result filtering, receipts) must be able to ask them
   * about any object. NOT a read allowlist — a fixed framework set.
   */
  static readonly #BOUNDARY_EXEMPT_METHODS: ReadonlySet<string> = new Set([
    'isDestroyed',
    'toString',
    'getTemplatePath',
    'getCircleScope',
    'getIdentityPath',
    'getPlayerId',
    'getPresentation',
    // The connection-transport seam (HasInteractive): the third
    // principal state is OUT-OF-WORLD plumbing — a socket must attach
    // to / detach from a holder on either side of the boundary (the
    // crossing itself moves Interactives between a field body and a
    // circle vessel). No domain state rides these.
    'getHolder',
    'getInteractives',
    'hasInteractive',
    'isConnected',
    'isLinkdead',
    // `isParked` rides the same seam: the delivery redirect
    // (`Avatar.forwardingTargets`) asks a recipient "are you wearing a
    // vessel right now?" before choosing which sockets to write to.
    // It is a read of transport state, not of the world — and without
    // it a channel post from inside a circle dies on its LAST hop,
    // after the message has already been composed and echoed to the
    // sender. Read-only: `setParked` is deliberately NOT here.
    'isParked',
    // The subscription read, for the same reason and one hop earlier.
    // Delivery walks every recipient and asks "does this person want
    // this message" — `{followed, mutedSurfaces}` and nothing else. A
    // speaker standing inside a circle hits the first FIELD-scoped
    // subscriber and the whole `chat` command dies with a raw
    // SecurityError.
    //
    // This is ROUTING state, not world state: it says who a message
    // goes to, exactly like `isParked` says which sockets it goes to.
    // Read-only and deliberately narrow — `setSubjectSubscription` and
    // `removeSubjectSubscription` are NOT here, so circle code can read
    // who is listening but cannot make anyone listen.
    'getSubjectSubscription',
    'hasSubjectSubscription',
    // ⭐ The naming projections (the Phase-D recognition face). Since
    // the OO sweep these live as instance methods ON the target
    // (`stuff.describeFor(viewer)`), so the crossing dispatch itself is
    // the entry point — before the face body can widen anything. The
    // methods are read-only *projections of a person* (they yield text
    // or a keyword list, never a live ref), exactly the class of read
    // `SecurityApi.projectAcross` exists for; the face wraps its
    // interior walk in that aperture, and this entry admits the OUTER
    // hop. `kindFor` deliberately rides the same set (its interior
    // never leaves the target); the belief WRITE half (`learnIdentityOf`
    // etc.) lives on the VIEWER and is deliberately NOT here.
    'describeFor',
    'describeWithStatusFor',
    // Session-liveness is the same class of projection (a display
    // string about a person, composed for far viewers); the interior
    // engagement read rides the presence logic's own aperture.
    'presenceStatus',
    'salientFeatures',
    'perceivedKeywordsFor',
    'kindFor',
  ]);

  /**
   * The transport hooks that **mutate**, exempt in ONE DIRECTION only:
   * the engine reaching *into* a circle, never circle code reaching
   * *out*.
   *
   * These are the connection lifecycle's write half — attaching and
   * detaching sockets, and the link-state hooks whose bodies do real
   * work (`Avatar.onLinkdead` emits presence, saves, and destructs a
   * guest outright). The crossing genuinely needs them across the
   * boundary: a socket closes in FIELD context while its holder is a
   * circle-resident vessel, so the engine must be able to reach in.
   *
   * The reverse is never needed and is a hole. `@hook` methods are
   * public and deliberately UNGATEABLE — a subclass's
   * `super.onLinkdead()` is author code, so no `@CallSecurity` can sit
   * on them — which means a symmetric exemption let content standing
   * inside a circle call `someFieldAvatar.onLinkdead()` and force a
   * presence event, a save, or a guest's destruction on the far side.
   * Public ungated hooks were always callable by same-scope content;
   * what a symmetric exemption added was the crossing.
   *
   * Direction is decided by the SCOPES, not by the caller: allowed when
   * the context is field (`null`) and the receiver is circle-scoped.
   * Circle → field, and circle-A → circle-B, both stay denied.
   */
  static readonly #INBOUND_TRANSPORT_METHODS: ReadonlySet<string> = new Set([
    'setHolder',
    'addInteractive',
    'removeInteractive',
    'onLinkdead',
    // The socket's close code, recorded on the holder for `onLinkdead` to
    // consume (sign-out vs drop). Without it a body that disconnected INSIDE
    // a circle threw an uncaught SecurityError out of the socket's close
    // handler and took the whole world down (test-world-lifecycle drive,
    // 2026-11-20 — the avatar-family drive's circle door, newly reachable).
    'setLeaveIntent',
  ]);

  /**
   * One HOST hop, on the RAW object — *whose place is this receiver
   * in?* — via {@link Stuff.jurisdictionHost}.
   *
   * ⭐⭐ **Containment used to be hardcoded here, and that is what made
   * an exit unreachable.** This walk asked `getContainer()` directly,
   * so a Stuff that belongs to a place *without being contained by
   * it* had no way to say so: an inline exit answers to its
   * exit-KIND path and a room holds a `direction → exit` map rather
   * than containing its exits, so a governed `eval --parcel <extent>`
   * was refused on every exit of every room in its own extent. Asking
   * the receiver instead makes containment the DEFAULT answer rather
   * than the only one, and the security layer needs to know nothing
   * about exits (`Exit.jurisdictionHost` returns its source).
   *
   * Two deliberate departures from house style, both forced by where this
   * code sits — inside the gate itself:
   *
   *   - **Duck-typed**, not `MixinApi.isContainable`: `api/mixin.ts`
   *     imports THIS module, so the boundary sits below the mixin
   *     registry and cannot ask it anything. The same reason applies to
   *     the hook: it is read off the raw object by name.
   *   - **Unwrapped**, not called through the proxy: dispatching on a
   *     proxy would re-enter the gate we are currently deciding, and
   *     the host of an out-of-extent receiver is exactly the call that
   *     would be denied. The walk has to read the world without asking
   *     permission to.
   *
   * `getContainer()` — the hook's default — may write (`R2.3` clears a
   * slot pointing at a destroyed container). That is an idempotent
   * cleanup the next ordinary read would do anyway, and it touches a
   * plain field rather than re-entering dispatch — but it is why this
   * calls the method instead of reading `environment`: the self-heal is
   * the contract.
   *
   * ⚠ A host that throws is treated as absent. The walk is one rung of
   * an authorization decision, and a hook that cannot answer must fail
   * CLOSED rather than take the gate down with it.
   */
  static #hostOf(raw: Stuff): Stuff | null {
    const hook = (raw as unknown as { jurisdictionHost?: () => unknown })
      .jurisdictionHost;
    if (typeof hook !== 'function') return null;
    let next: unknown;
    try {
      next = hook.call(raw);
    } catch {
      return null;
    }
    return next === null || next === undefined
      ? null
      : ProxyApi.unwrap(next as Stuff);
  }

  /**
   * Is this FIELD receiver inside the governed run's jurisdiction?
   *
   * A jurisdiction is a **place**, and there are three ways to be in one:
   *
   *   1. **You are content of it** — the path you ANSWER TO sits under
   *      the bound. Rooms, fixtures, the eval scratch.
   *
   *      ⚠⚠ **`getIdentityPath()`, not `getTemplatePath()`**, and the
   *      difference is the eval scratch. `ScriptApi.mintEvalScratch`
   *      clones `/platform/idea/EvalScript` with
   *      `asIdentityPath: ${parcel}/_eval` — so its LINEAGE is the
   *      kernel row and its IDENTITY is the jurisdiction it was minted
   *      into. Reading lineage, rule 1 answered *no* for the one
   *      receiver it most obviously covers, and **every governed
   *      `eval --parcel <extent>` was denied at the scratch's own
   *      `onCreate`**. Found by driving the location-graph build, which
   *      could not run a single step through `eval`.
   *
   *      ⚠ Rule 3 below used to catch this by accident and no longer
   *      can: it was written when the scratch was `create`d and stamped
   *      AFTERWARDS, so its path was null at `onCreate`. The clone
   *      channel stamps both axes BEFORE register, so the newborn
   *      escape stopped firing the day the scratch moved onto it — a
   *      silent, total loss of governed eval. `getIdentityPath()` falls
   *      back to the template path, so rooms and fixtures are
   *      unaffected.
   *   2. **Your HOST is in it** — some {@link Stuff.jurisdictionHost}
   *      up your chain is under the bound. An avatar's `templatePath`
   *      is `/platform/agent/Avatar/<id>`: its IDENTITY, which says
   *      nothing about where it is. Judging a person's whereabouts by
   *      their lineage denied a governed eval the one receiver it most
   *      obviously covers — the wizard's own body, standing in the
   *      parcel they hold title to. Same for every clone: a corpse in
   *      the lounge is lineage `/platform/thing/issued/Corpse` and location
   *      `/world/lounge`.
   *
   *      ⭐⭐ **The hook, not `getContainer()` — and that is the whole
   *      of the exit fix.** This rung hardcoded containment, so a
   *      Stuff that belongs to a place *without being contained by
   *      it* could not say so. An inline exit answers to its
   *      exit-KIND path (`/platform/idea/exits/passage` — the kernel,
   *      not the world) and a room holds a `direction → exit` map
   *      rather than containing its exits, so rule 1 said *no*, this
   *      rung had nothing to walk, and **a governed
   *      `eval --parcel <extent>` was refused on every exit of every
   *      room inside its own extent** — `getDoor()` included, so not
   *      even a read. Found by a browser drive.
   *
   *      ⭐ Asking the receiver makes containment the DEFAULT answer
   *      rather than the only one, so the exit is not a carve-out:
   *      `Exit.jurisdictionHost()` returns its source, and this layer
   *      knows nothing about exits.
   *   3. **You are nowhere yet** — unstamped AND unhosted, i.e. minted
   *      by this very run. A newborn has no prior existence for a
   *      jurisdiction to protect.
   *
   *      ⚠ This was written for the eval scratch, which used to be
   *      `create`d and stamped afterwards. It no longer covers it (the
   *      clone channel stamps before `onCreate`), and rule 1 does
   *      instead — see the note there. The rung stays for anything else
   *      genuinely minted unstamped and unplaced mid-run.
   */
  static #inJurisdiction(target: Stuff, bound: string): boolean {
    // Rungs 1–2 are the object's own answer (one implementation, two
    // askers — the MCP build, D6): `Stuff.standsWithin`, which walks raw
    // objects exactly as this gate must. Rung 3, the newborn, is the gate's.
    if (target.standsWithin(bound)) return true;
    return target.getIdentityPath() === null && SecurityApi.#hostOf(target) === null;
  }

  /**
   * The **read aperture** across the circle boundary: run `fn` under an
   * omni root when — and only when — `a` and `b` sit on opposite sides.
   *
   * The layers contain durable MUTATION. They are symmetric about
   * dispatch, though, which means a pure *projection of a person* dies
   * the moment the two people are on opposite sides: a channel post
   * from the field renders for a recipient inside a circle; `who` from
   * inside renders every field person for a viewer who isn't; the
   * delivery sense-gate asks a far recipient what it can perceive.
   * Every one of those is read-only and yields text or a display row —
   * exactly what the doctrine already lets cross ("the payload is
   * rendered MML — nothing but text crosses"). Found live: one player
   * stepping into their own circle broke `chat` for the whole channel
   * and `who` for themselves.
   *
   * Kept here, on the boundary itself, rather than copied into each
   * read facade: there is one policy — *naming, sensing and status are
   * projections, not mutations* — and it should be stated once, beside
   * the check it relaxes. Same-side calls (every look, every act line,
   * the entire hot path) take the identity branch and see no widening.
   *
   * NOT a general escape hatch: callers pass the two principals, so the
   * omni root only ever wraps a projection the boundary was already
   * about to be asked about. Anything that writes belongs on the
   * ordinary path and stays denied.
   *
   * @internal — the read-facade seam; not an author surface.
   */
  public static projectAcross<T>(
    a: { getCircleScope?: () => string | null } | null,
    b: { getCircleScope?: () => string | null } | null | undefined,
    fn: () => T,
    principal: unknown = SecurityApi
  ): T {
    const ambient = ExecutionContextApi.getCircleScope();
    // Already omni: there is nothing left to widen, and this is the
    // common case for a NESTED projection (a presentation walk that
    // reaches another body's worn gear re-enters here). Cheap exit.
    if (ambient === OMNI_SCOPE) return fn();
    const scopeA = a?.getCircleScope?.() ?? null;
    // `b === undefined` means "the ambient context" — the single-subject
    // form, for projections whose other side is simply wherever the
    // caller is standing (the delivery sense-gate, a status read).
    const scopeB =
      b === undefined ? ambient : (b?.getCircleScope?.() ?? null);
    if (scopeA === scopeB) return fn();
    // Rooted AS the calling facade, not as SecurityApi: a fresh root
    // discards the frame that identified the caller, so the logic
    // singleton's own per-facade `FromModule` gate would then
    // refuse its own facade. The caller passes itself; the aperture
    // changes the SCOPE, never the principal.
    // ⭐ …and never who is ACTING (tropes D3): the act running carries on;
    // with nobody acting, the boundary is named.
    const continuation = ExecutionContextApi.captureContinuation();
    const acting = continuation !== null
      ? { continuation }
      : { boundary: 'boundary-projection' };
    return ExecutionContextApi.runRoot(principal, 'boundary.project', fn, {
      acting,
      circleScope: OMNI_SCOPE,
    });
  }

  /**
   * The files that may ask {@link atReceiver}: whoever files, tells, or keeps
   * current what a person is sent, and the render, for an author's say in how a
   * body is named.
   */
  static readonly #TELLERS: ReadonlyArray<RegExp> = [
    /\/mud\/platform\/idea\/api\/SocialLogic\.(ts|js)$/,
    /\/mud\/platform\/idea\/source\/NotificationsSource\.(ts|js)$/,
    /\/mud\/lib\/comms\/Comms\.(ts|js)$/,
    /\/mud\/lib\/character\/Avatar\.(ts|js)$/,
    /\/mud\/api\/mml\.(ts|js)$/,
  ];

  /**
   * ⭐ **The delivery seam**: run `fn`, the receiver's part of being told
   * something, where the receiver is. {@link projectAcross}'s sibling for what
   * is not a read: a line taken in, an entry filed, whom `reply` answers. From
   * the other side of the boundary (an omni root is no side, so from there too)
   * it gets a fresh root in the receiver's OWN scope: the field's for a body
   * outside, its circle's for one inside. So it writes as that body's own act,
   * reaches nothing that body could not, and carries nothing of the sender's
   * scope. Same-side calls take the identity branch. ⭐ The scope is read off
   * `receiver`, never handed over beside it; null is the body of record's side,
   * the field. Who is ACTING carries on, as there.
   *
   * A `Sensor`'s own handling needs no call: the gate does this itself
   * ({@link #RECEIVERS_HALF}).
   *
   * ⛔ Not a way to change scope: refused from any file but the few that tell
   * ({@link #TELLERS}), whose bodies are engine code. ⛔ And never behind a
   * method that takes the function to run: a method can be called by whoever
   * holds the object, and would lend them the file's name.
   *
   * @internal
   */
  public static atReceiver<T>(
    receiver: Stuff | null,
    fn: () => T,
    principal: unknown
  ): T {
    const scope = receiver === null ? null : receiver.getCircleScope();
    if (scope === ExecutionContextApi.getCircleScope()) return fn();
    const url = ModuleApi.getImmediateCallerUrl(/\/mud\/api\/security\.(ts|js)$/);
    if (url === null || !SecurityApi.#TELLERS.some((re) => re.test(url))) {
      throw new SecurityError(`SecurityApi.atReceiver() refused from ${url ?? 'an unknown caller'}: it is the delivery path's alone`);
    }
    return SecurityApi.#rootedAt(scope, principal, fn);
  }

  /** `fn` under a fresh root in `scope`, whoever is acting still acting. */
  static #rootedAt<T>(scope: string | null, principal: unknown, fn: () => T): T {
    const continuation = ExecutionContextApi.captureContinuation();
    return ExecutionContextApi.runRoot(principal, 'boundary.deliver', fn, {
      acting: continuation !== null ? { continuation } : { boundary: 'message-delivery' },
      ...(scope !== null ? { circleScope: scope } : {}),
    });
  }

  /** Single-dispatch inspection bypass (the ShadowApi `_consumeBypass`
   *  shape). Armed only via {@link _armInspectionBypass}; every arm is
   *  the caller's (SandboxApi's) responsibility to gate and log. */
  static #inspectionBypassArmed = false;

  /**
   * Arm a one-dispatch boundary bypass — the due-process inspection
   * aperture. @internal — `SandboxApi.inspect` is the sole caller and
   * owns gating + receipt logging; this seam just arms the latch.
   */
  public static _armInspectionBypass(): void {
    SecurityApi.#inspectionBypassArmed = true;
  }

  static #consumeInspectionBypass(): boolean {
    if (!SecurityApi.#inspectionBypassArmed) return false;
    SecurityApi.#inspectionBypassArmed = false;
    return true;
  }

  /**
   * Is `target` boundary-exempt? Reads the class's **declared**
   * {@link BoundaryRole} — see `lib/security/BoundaryRole.ts` for the
   * vocabulary and for why this is declared rather than derived.
   *
   * ⭐⭐ **This used to be two hand-maintained enumerations**: twelve
   * `_registerBoundaryExemptBase` calls planted from
   * `BootstrapManager.installFrameworkWiring`, plus twenty-seven
   * template-path strings sitting in this file. Thirty-nine entries,
   * each — by its own comments — added after a verb died in
   * production. Both are gone; the classes say what they are, and
   * `lint:boundary-roles` gates that no central list comes back and
   * that the `commons` count does not drift upward unreviewed.
   *
   * ⚠ Read off the raw object **by name**, not via the mixin registry:
   * `api/mixin.ts` imports this module, so the boundary sits below the
   * registry and cannot ask it anything. The declaration is a static,
   * so it arrives down the prototype chain for free — which is what
   * made the old base-`instanceof` list work, and is why declaring on
   * `Material` covers every material and declaring on `ApiLogic`
   * covers every logic singleton.
   *
   * ⚠ Anything unmarked, or marked with a value the gate refuses,
   * resolves to `place` and is subject to the ordinary compare. A new
   * module category fails CLOSED, exactly as before.
   *
   * The verdict is cached on the raw target (a lazily-stamped slot) so
   * the steady-state cost is one property read.
   */
  static #isBoundaryExempt(target: {
    getTemplatePath(): string | null;
  }): boolean {
    const slot = target as unknown as { _boundaryExemptCache?: boolean };
    const cached = slot._boundaryExemptCache;
    if (cached !== undefined) return cached;
    const declared = (
      target as unknown as { constructor?: { boundaryRole?: unknown } }
    ).constructor?.boundaryRole;
    const exempt =
      typeof declared === 'string' &&
      declared !== BOUNDARY_ROLE_DEFAULT &&
      (BOUNDARY_ROLES as readonly string[]).includes(declared);
    slot._boundaryExemptCache = exempt;
    return exempt;
  }

  /**
   * Fire-and-forget denial receipt (channel `sandbox.boundary`):
   * caller module-id, receiver identity, method, and the scope pair.
   * Dynamic import (the `_recordGuardError` pattern) — diagnostics
   * must never break or slow the deny path.
   */
  static #emitBoundaryReceipt(
    kind: 'dispatch' | 'shadow-attach' | 'shadow-detach' | 'mutation-guard',
    receiver: { stuffId?: string; getTemplatePath?: () => string | null },
    method: string,
    ctxScope: string | null,
    rcvScope: string | null
  ): void {
    // Captured SYNCHRONOUSLY, before the async receipt body: taken
    // inside the IIFE it records only the IIFE. The `caller` line names
    // the principal, but the boundary's hard cases are the ones where
    // the principal is a framework frame (`<unresolved>`) and the only
    // useful question is which walk reached across — a residency sweep,
    // an MQL re-resolve, a per-viewer render. That's the stack.
    const denyStack = new Error('boundary-deny').stack ?? null;
    void (async () => {
      try {
        const caller = ExecutionContextApi.getCurrentTarget();
        const callerCls =
          caller && typeof caller === 'object'
            ? (caller as object).constructor
            : null;
        const callerModule = callerCls ? ModuleApi.lookup(callerCls) : null;
        const receiverPath = receiver.getTemplatePath?.() ?? null;
        const { DiagnosticApi } = await import('./diagnostics');
        await DiagnosticApi.record({
          path: receiverPath,
          channel: 'sandbox.boundary',
          severity: 'error',
          message:
            `sandbox boundary denied ${kind}: ${method}() on ` +
            `${receiver.stuffId ?? '<unknown>'} (${receiverPath ?? 'no path'}) — ` +
            `context scope ${scopeLabel(ctxScope)} vs receiver scope ` +
            `${scopeLabel(rcvScope)}; caller ${callerModule ?? '<unresolved>'}`,
          stack: denyStack,
        });
      } catch {
        // receipts are best-effort; the deny already threw
      }
    })();
  }

  /**
   * The same scope rule at the SHADOW seam — `ShadowApi.attach`/`detach`
   * call this against the host's stamped scope before any mutation.
   * Omni and the inspection bypass except; mismatch emits the receipt
   * and throws. No message-delivery or exemption pass-throughs here —
   * shadow installation is never a delivery and never infrastructure.
   * @internal
   */
  public static _assertShadowBoundary(
    host: { stuffId: string; getCircleScope(): string | null;
            getTemplatePath(): string | null },
    op: 'attach' | 'detach'
  ): void {
    const rcvScope = host.getCircleScope();
    const ctxScope = ExecutionContextApi.getCircleScope();
    if (rcvScope === ctxScope) return;
    if (ctxScope === '*') return;
    if (SecurityApi.#consumeInspectionBypass()) return;
    SecurityApi.#emitBoundaryReceipt(
      op === 'attach' ? 'shadow-attach' : 'shadow-detach',
      host,
      op,
      ctxScope,
      rcvScope
    );
    throw new SecurityError(
      `sandbox boundary denied shadow ${op} on ${host.stuffId}: ` +
        `context scope ${scopeLabel(ctxScope)} vs host scope ` +
        `${scopeLabel(rcvScope)}`,
      { stuffId: host.stuffId, methodName: op, policyName: 'SandboxBoundary' }
    );
  }

  /**
   * Per-mutator guard for the audited needs-a-guard singleton methods
   * (docs/subsystems/sandbox.md § exempt-singleton classification): a
   * flagged mutation of field-visible shared state denies under circle
   * scope, with a receipt. One line at the top of each flagged mutator.
   */
  public static assertFieldMutation(
    holder: { stuffId?: string; getTemplatePath?: () => string | null },
    method: string
  ): void {
    const ctxScope = ExecutionContextApi.getCircleScope();
    if (ctxScope === null || ctxScope === '*') return;
    SecurityApi.#emitBoundaryReceipt(
      'mutation-guard',
      holder,
      method,
      ctxScope,
      null
    );
    throw new SecurityError(
      `sandbox boundary denied ${method}: this mutation writes ` +
        `field-visible shared state and may not run from circle scope ` +
        `${ctxScope}`,
      { methodName: method, policyName: 'SandboxBoundary' }
    );
  }

  /**
   * Register the security gate as a `ProxyApi` interceptor. Called
   * automatically by the static initializer at module-load time;
   * idempotent — safe for tests that reset ProxyApi to call again.
   */
  public static installInterceptor(): void {
    if (SecurityApi.#interceptorInstalled) return;
    ProxyApi.registerInterceptor(SecurityApi.#securityGate);
    SecurityApi.#interceptorInstalled = true;
  }

  /**
   * The interceptor function itself. Defined as a static `#`-private
   * arrow-bound method so it can be passed by reference to
   * `ProxyApi.registerInterceptor` without losing the `SecurityApi`
   * binding it closes over.
   */
  static #securityGate: Interceptor = (
    ctx: InterceptionContext,
    next: () => unknown
  ): unknown => {
    const shadowGate = SecurityApi.#shadowGate;

    // (a) bypass marker — single-shot, consumed atomically. Skips the
    // check entirely if ShadowApi hasn't registered yet (only happens
    // during boot before any Stuff exists, so no shadows are possible).
    if (shadowGate?.consumeBypass()) {
      return next();
    }

    // 1. destroyed-object guard — a destroyed Stuff is INERT: any method
    // call is a no-op returning `undefined`, never a throw.
    //
    // Why no-op, not throw: a destroyed object can still be reached
    // transiently — an in-flight async that captured it before destruct,
    // a broadcast iterating a set that hasn't dropped the dead entry yet,
    // a scheduled tick that hadn't been cancelled. Throwing turned those
    // benign races into crashes / unhandled rejections that cascaded
    // (e.g. a guest's destruct racing a thermal reconcile). Making the
    // object inert keeps the whole system robust with ZERO per-call-site
    // instrumentation — content authors never have to know a removed
    // object is still callable; the worst a `value = dead.getFoo()` does
    // is return `undefined` (an ordinary null check), never explode.
    //
    // This is orthogonal to garbage collection: GC reclaims an object
    // when no STRONG ref remains, which is the job of `cleanupOnDestruct`
    // (release stored refs) — not of this gate. The inert no-op just
    // stops the crash; it neither helps nor hinders collection.
    //
    // `isDestroyed` / `toString` / `getTemplatePath` are exempt and run
    // normally: the unregister path reads `getTemplatePath` on a
    // freshly-destroyed Stuff to drop the index entry, and callers must
    // be able to *ask* whether a Stuff is destroyed.
    if (
      ctx.prop !== 'isDestroyed' &&
      ctx.prop !== 'toString' &&
      ctx.prop !== 'getTemplatePath' &&
      ctx.target.isDestroyed()
    ) {
      // First call per dead object → one debug line, so a leaked strong
      // ref stays observable without per-call spam. Bounded set.
      const id = ctx.target.stuffId;
      if (!SecurityApi.#inertCallsSeen.has(id)) {
        if (SecurityApi.#inertCallsSeen.size >= SecurityApi.#INERT_LOG_CAP) {
          SecurityApi.#inertCallsSeen.clear();
        }
        SecurityApi.#inertCallsSeen.add(id);
        console.debug(
          `[inert] ${ctx.prop}() called on destroyed Stuff ${id} ` +
            `(no-op); a strong ref to it outlived destruct.`
        );
      }
      return undefined;
    }

    // 1b. sandbox boundary (Layer 4) — AFTER the destroyed guard (dead
    // objects stay inert no-ops) and BEFORE the entry policy (denials
    // are boundary-attributed). Fast path: two loads, one compare —
    // `null === null` (with no jurisdiction bound) covers the entire
    // zero-circle world. ⭐ The dispatch reads the frame stack ONCE
    // (`_dispatchContext`): the boundary's two fields come off its root,
    // the caller off its top, and the push below links under it.
    const rcvScope = ctx.target.getCircleScope();
    const node = ExecutionContextApi._dispatchContext();
    const md = node === null ? undefined : node.root.frame.metadata;
    const ctxScope = (md?.circleScope as string | undefined) ?? null;
    const bound = (md?.jurisdictionBound as string | undefined) ?? null;
    /** The receiver's handling of a line from across: it runs where the receiver is. */
    const received = rcvScope !== ctxScope && SecurityApi.#RECEIVERS_HALF.has(ctx.prop);
    if (rcvScope !== ctxScope || bound !== null) {
      let pass =
        ctxScope === '*' ||
        SecurityApi.#BOUNDARY_EXEMPT_METHODS.has(ctx.prop) ||
        SecurityApi.#isBoundaryExempt(ctx.target) ||
        SecurityApi.#consumeInspectionBypass() ||
        SecurityApi.#MESSAGE_DELIVERY_METHODS.has(ctx.prop) ||
        // Inbound-only: the engine reaching INTO a circle. Field
        // context, circle-scoped receiver — never the reverse.
        (ctxScope === null &&
          rcvScope !== null &&
          SecurityApi.#INBOUND_TRANSPORT_METHODS.has(ctx.prop));
      if (!pass && bound !== null && rcvScope === ctxScope) {
        // Jurisdiction bound (governed eval, Decision K): a FIELD
        // receiver inside the bound's extent is in-jurisdiction —
        // writes are real inside, denied outside. Rare path (only a
        // governed root sets a bound); allowed to be O(depth).
        if (rcvScope === null) {
          pass = SecurityApi.#inJurisdiction(ctx.target, bound);
        }
      }
      if (!pass) {
        SecurityApi.#emitBoundaryReceipt(
          'dispatch',
          ctx.target,
          ctx.prop,
          ctxScope,
          rcvScope
        );
        throw new SecurityError(
          `sandbox boundary denied ${ctx.prop}() on Stuff ${ctx.target.stuffId}: ` +
            `context scope ${scopeLabel(ctxScope)} vs receiver scope ` +
            `${scopeLabel(rcvScope)}` +
            (bound !== null ? ` (jurisdiction ${bound})` : ''),
          {
            stuffId: ctx.target.stuffId,
            methodName: ctx.prop,
            policyName: 'SandboxBoundary',
          }
        );
      }
    }

    // 2. entry policy — and, off the same cache entry, the method's `@law`
    // binding (D24): one null check for every class that carries no mark.
    const entry = SecurityApi.#entryOf(ctx.target);
    const policy = entry === null
      ? SecurityApi.#resolveCallPolicyUncached(ctx.target, ctx.prop)
      : SecurityApi.#policyIn(entry, ctx.target, ctx.prop);
    const law = entry === null || entry.law === null || ctx.isGetter ? undefined : entry.law.get(ctx.prop);
    const caller = node === null ? null : node.frame.target;
    const allowedOrPromise = policy.allows(caller, ctx.proxy, ctx.prop, ctx.args);

    if (allowedOrPromise instanceof Promise) {
      // Async policy — rare (a policy that awaits a group lookup). This
      // is the one branch that still allocates a closure per dispatch,
      // and it does not run on the hot path. It hands the push NO parent:
      // the push re-reads the store in the continuation (the same context,
      // by AsyncLocalStorage's own guarantee).
      return allowedOrPromise.then((ok) => {
        if (!ok) SecurityApi.#deny(ctx, policy);
        if (law !== undefined) SecurityApi.#noteLaw(law, undefined);
        return received
          ? SecurityApi.#received(ctx, caller, shadowGate, next, rcvScope)
          : SecurityApi.#proceed(ctx, caller, shadowGate, next, undefined);
      });
    }
    if (!allowedOrPromise) SecurityApi.#deny(ctx, policy);
    if (law !== undefined) SecurityApi.#noteLaw(law, node);
    if (received) return SecurityApi.#received(ctx, caller, shadowGate, next, rcvScope);
    return SecurityApi.#proceed(ctx, caller, shadowGate, next, node);
  };

  /** {@link #proceed} for a line from across the boundary: plain data in and out, rooted in the receiver's scope. */
  static #received(
    ctx: InterceptionContext,
    caller: unknown,
    shadowGate: ShadowGateEntries | null,
    next: () => unknown,
    rcvScope: string | null
  ): unknown {
    // The one array the call is made with: read here, on its maker's side, and
    // one argument, since that is all a line is.
    const args = ctx.args as unknown[];
    args.splice(0, args.length, SecurityApi.#plain(args[0]));
    return SecurityApi.#rootedAt(rcvScope, ctx.proxy, () =>
      SecurityApi.#plain(SecurityApi.#proceed(ctx, caller, shadowGate, next, undefined))
    );
  }

  /**
   * `value` as it would reach a client: JSON, there and back. Getters and
   * `toJSON` run here, on the side that made it; a function is gone, an `Mml` is
   * its text, and nothing that comes out runs anything.
   */
  static #plain(value: unknown): unknown {
    return value === undefined || value === null ? value : JSON.parse(JSON.stringify(value));
  }

  /** The denial throw, hoisted so the gate allocates nothing to refuse. */
  static #deny(ctx: InterceptionContext, policy: SecurityPolicy): never {
    throw new SecurityError(
      `Policy ${policy.name} denied ${ctx.prop}() on Stuff ${ctx.target.stuffId}`,
      {
        stuffId: ctx.target.stuffId,
        methodName: ctx.prop,
        policyName: policy.name,
      }
    );
  }

  /**
   * The allowed path: touch, shadow dispatch, frame push.
   *
   * ⭐ A static method, not the closure it reads more naturally as.
   * `#securityGate` runs on every method call in the engine, and a
   * closure declared inside it is ALLOCATED on every one of them —
   * plus, under the `tsx`/esbuild runtime the server actually runs on,
   * an `Object.defineProperty(fn, 'name')` apiece, which a CPU profile
   * put at 27% of the gate. Hoisting `deny` + `proceed` and passing
   * `next` straight through takes the gate from five allocations per
   * dispatch to one.
   */
  static #proceed(
    ctx: InterceptionContext,
    caller: unknown,
    shadowGate: ShadowGateEntries | null,
    next: () => unknown,
    parent: FrameToken | null | undefined
  ): unknown {
    // 2a. Residency last-touch instrumentation. Fires only on a
    // successful (non-denied) dispatch — denied calls don't count as
    // touches — and only on a real method call, not a getter read
    // (`!ctx.isGetter`): a passive read shouldn't keep an object
    // resident. `ctx.target` is the raw Stuff, so `touch()` runs
    // un-proxied (no re-entry into this gate) and writes its slot
    // directly.
    if (!ctx.isGetter) {
      ctx.target.touch();
    }

    // 3. shadow dispatch. Lookup keyed by proxyRef — `ShadowApi.attach`
    // stored the proxy, so lookup must use the same identity. When
    // shadows fire, the chain is a complete replacement for the raw
    // call — we don't call next() in this branch.
    const shadows = shadowGate?.shadowsFor(ctx.proxy, ctx.prop) ?? null;
    if (shadows && shadows.length > 0) {
      // The shadow path allocates, and calls the GATED ShadowApi
      // statics: it fires only when a shadow is attached, which is rare,
      // and its choreography genuinely needs both the nesting and the
      // frames.
      const shadowApi = SecurityApi.#shadowApi!;
      return shadowApi._withDispatch(
        ctx.proxy,
        ctx.prop,
        shadows,
        ctx.args as unknown[],
        () => {
          const top = shadows[shadows.length - 1]!;
          return SecurityApi.#pushFrame()(caller, top, ctx.prop, undefined, () =>
            shadowApi!._invokeOnShadow(
              top,
              ctx.prop,
              ctx.isGetter ? [] : (ctx.args as unknown[])
            )
          );
        }
      );
    }

    // 4. no shadows — push the host's frame and continue the pipeline.
    // `next` is already the zero-arg thunk the push wants; wrapping it
    // in `() => next()` would allocate for nothing.
    // `parent` is the node the gate read in this same synchronous turn
    // (nothing between pushed a frame that is still on the stack).
    return SecurityApi.#pushFrame()(caller, ctx.proxy, ctx.prop, undefined, next, parent);
  }

  /**
   * Static initializer: registers the security gate with `ProxyApi`
   * automatically when this module evaluates. Anyone who imports
   * `SecurityApi` — `StuffApi`, `ShadowApi`, `ProxyApi` consumers,
   * the test seam — implicitly triggers this. No side-effect imports
   * required at the call sites.
   *
   * `SecurityApi` itself, and the other three bootstrap-special Apis
   * (`ModuleApi`, `ProxyApi`, `ExecutionContextApi`), are never
   * self-decorated — wrapping them recurses or pollutes the stack (see
   * call-security.md § Why Some Api Files Don't Self-Decorate). Every
   * other `*Api` facade decorates itself with a module-scope
   * `SecurityApi.decorateApiClass(FooApi)` tail.
   */
  static {
    SecurityApi.installInterceptor();
  }

  /* ─────────────────────────── Test seams ─────────────────────────── */

  /** @internal */
  public static _classDefaultPolicyForTest(
    cls: object
  ): SecurityPolicy | undefined {
    SecurityApi.assertTestOnly('_classDefaultPolicyForTest');
    return SecurityApi.#classDefaultPolicies.get(cls as ClassKey);
  }

  /** @internal */
  public static _methodPolicyForTest(
    cls: object,
    methodName: string
  ): SecurityPolicy | undefined {
    SecurityApi.assertTestOnly('_methodPolicyForTest');
    return SecurityApi.#methodPolicies.get(cls as ClassKey)?.get(methodName);
  }

  /** @internal */
  public static _hasClassUnshadowableForTest(cls: object): boolean {
    SecurityApi.assertTestOnly('_hasClassUnshadowableForTest');
    return SecurityApi.#classUnshadowable.has(cls as ClassKey);
  }

  /** @internal */
  public static _methodUnshadowableForTest(
    cls: object
  ): ReadonlySet<string> | undefined {
    SecurityApi.assertTestOnly('_methodUnshadowableForTest');
    return SecurityApi.#methodUnshadowable.get(cls as ClassKey);
  }
}

// Like ExecutionContextApi and ModuleApi, SecurityApi deliberately does
// NOT call `decorateApiClass(...)` on itself. Wrapping its own resolvers
// in policy + frame-push plumbing would form a bootstrap cycle (the
// wrapper calls SecurityApi.resolveStaticCallPolicy to decide whether
// to allow, which would re-enter the wrapper). It's the framework
// itself, not a consumer of the framework.
