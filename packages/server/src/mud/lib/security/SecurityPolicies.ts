/**
 * SecurityPolicies — built-in policy catalogue for the call-security framework.
 *
 * A policy answers `allows(caller, target, method)` against the current
 * execution context. The Proxy resolves the policy attached to the called
 * method (per-method, then class-level fallback, then framework Public
 * default) and runs it before invoking the body.
 *
 * v1 catalogue: Public, SystemRoot, ApiOnly (stub in Stage 1, real in
 * Stage 2), SelfOnly, Custom, FromTemplate, FromModule (Stage 2), and the
 * AllOf / AnyOf / Not combinators. Avatar-aware policies (Admin,
 * ByCommandGiver, ByActingAvatar, ByResponsibleAvatar) are deferred — no
 * v1 consumer needs them.
 *
 * The SecurityPolicy interface lives alongside the catalogue because there
 * is no other consumer worth extracting it through a separate types file.
 */

import { ExecutionContextApi, FrameKind } from '../../api/execution-context';
import { ModuleApi } from '../../api/module';
import { PathPatternApi } from '../../api/path-pattern';

/**
 * One policy. `allows()` returns `true` to permit the call, `false` to
 * deny it. `name` is used in audit logs and error messages.
 *
 * `allows` may return a `boolean` synchronously or a `Promise<boolean>`
 * for policies that need an async lookup (group membership, zone
 * inheritance walk, etc.). The security gate detects the shape and
 * only takes the async branch when a Promise is returned; existing
 * sync policies continue to run sync through the gate.
 */
export interface SecurityPolicy {
  readonly name: string;
  allows(
    caller: unknown | null,
    target: unknown | null,
    method: string,
    args?: readonly unknown[],
  ): boolean | Promise<boolean>;
}

/**
 * Public — anyone can call. Used as the framework default when no
 * decorator is present.
 */
const PublicPolicy: SecurityPolicy = {
  name: 'Public',
  allows: () => true,
};

/**
 * SystemRoot — only the synthetic root frame can call. Useful for ops
 * that should only run from `Backend → Application` boundary code.
 */
const SystemRootPolicy: SecurityPolicy = {
  name: 'SystemRoot',
  allows: (caller) => caller === null,
};

/**
 * `NobodyActing` — the engine at work for nobody: no caller, and nobody acting
 * behind it either (a boot, a bare unit test). Narrower than {@link
 * SystemRootPolicy}, which a callback somebody's code scheduled also is: that
 * callback still carries who set it going, and this refuses it.
 */
const NobodyActingPolicy: SecurityPolicy = {
  name: 'NobodyActing',
  allows: (caller) => caller === null && ExecutionContextApi.getActor() === null,
};

/**
 * SelfOnly — only the target can call itself. The frame's caller must
 * be reference-identical to the target.
 */
const SelfOnlyPolicy: SecurityPolicy = {
  name: 'SelfOnly',
  allows: (caller, target) => caller !== null && caller === target,
};

/**
 * ⭐ `TheirOwnAct` — whose thing it is asks for it: the target itself, the
 * person whose act this is (a command of theirs, whoever's code runs it), or
 * the engine for nobody. Never somebody else's act, though their code holds a
 * reference to the body: a person's own list, read and marked.
 */
const TheirOwnActPolicy: SecurityPolicy = {
  name: 'TheirOwnAct',
  allows(caller, target, method, args) {
    if (SelfOnlyPolicy.allows(caller, target, method, args)) return true;
    if (NobodyActingPolicy.allows(caller, target, method, args)) return true;
    const actor = ExecutionContextApi.getActor() as { stuffId?: string } | null;
    const own = (target as { stuffId?: string } | null)?.stuffId;
    return own !== undefined && actor?.stuffId === own;
  },
};

/**
 * The two identity-keyed policies each resolve a **different** identity
 * of the caller, and match it against a `/`-absolute glob:
 *
 *   - `FromTemplate` → the caller's clone-instance **template path**
 *     (`resolveTemplatePath`) — trust by clone lineage.
 *   - `FromModule` → the caller's class **module id**
 *     (`resolveModuleId`) — trust by code provenance.
 *
 * Both identities are absolute and slash-shaped now (a module id is
 * `/platform/idea/cmd/X`, a template path is `/platform/idea/cmd/X`), so a caller
 * that is a *cloned* Stuff carries BOTH — its clone lineage AND the
 * provenance of its class. Keeping the resolvers separate is what lets
 * the two policies mean different things (a class cloned into a foreign
 * template matches `FromModule` by its code but not `FromTemplate` by
 * its lineage) while sharing one path shape.
 */

/**
 * The caller's clone-instance template path, or `null` for a caller that
 * isn't a cloned Stuff. Read via `getTemplatePath()` since the slot is
 * hard-private (`Stuff.#templatePath`); the method unwraps RAW_TARGET
 * internally. The try/catch handles the rare reflection-test case where
 * `caller` carries Stuff's prototype but wasn't constructed via the Stuff
 * constructor (`Object.create(Sub.prototype)`) — the private slot doesn't
 * exist and a direct read throws.
 */
function resolveTemplatePath(caller: unknown | null): string | null {
  if (caller === null || typeof caller !== 'object') return null;
  const obj = caller as { getTemplatePath?: () => string | null };
  if (typeof obj.getTemplatePath === 'function') {
    try {
      const path = obj.getTemplatePath();
      if (typeof path === 'string' && path.length > 0) return path;
    } catch {
      // Not a genuinely-constructed Stuff; no template identity.
    }
  }
  return null;
}

/**
 * The caller's class module id (code provenance), or `null` if unstamped.
 * An *instance* resolves via its `constructor`; a class value resolves
 * directly. Independent of whether the caller also has a template path —
 * a cloned Stuff still answers here with the module id of its class,
 * which is what fixes the narrow-entry-controller gates (a cloned
 * controller is admitted by `FromModule` via its class, not just by
 * `FromTemplate` via its clone path).
 */
function resolveModuleId(caller: unknown | null): string | null {
  if (caller === null || caller === undefined) return null;
  if (typeof caller === 'object') {
    const ctor = (caller as { constructor?: object }).constructor;
    if (ctor) {
      const id = ModuleApi.lookup(ctor);
      if (id) return id;
    }
  }
  if (typeof caller === 'function') {
    const id = ModuleApi.lookup(caller as object);
    if (id) return id;
  }
  return null;
}

/**
 * `FromTemplate(glob)` — caller's CMS template path matches `glob`.
 *
 * Useful for "anything cloned from /world/narnia/**" rules.
 */
function FromTemplate(glob: string): SecurityPolicy {
  return {
    name: `FromTemplate(${glob})`,
    allows(caller) {
      // Clone lineage only — the caller's instance template path. A
      // caller that isn't a cloned Stuff (an Api class, a bare value
      // object) has no template identity and fails closed here.
      const path = resolveTemplatePath(caller);
      return path !== null && PathPatternApi.matches(path, glob);
    },
  };
}

/**
 * ⭐⭐ `FromTemplateMethod(templateGlob, methodName, opts?)` — **trust by
 * the calling FUNCTION, not merely by the calling object.**
 *
 * `FromTemplate` answers *what was this caller cloned from?* and
 * `FromModule` answers *what source module is its class?*. Neither can
 * say *"…and it is asking from THIS method"*, which is the basis this
 * project actually wants for a privileged operation: a singleton has
 * dozens of methods, and admitting all of them because one of them needs
 * the reach is the same shape as admitting a whole module.
 *
 * ```ts
 * // only EmploymentLogic.employeesOf, and nothing else on it
 * FromTemplateMethod('/platform/idea/api/employment', 'employeesOf')
 * // a base-class method inherited across a family of templates
 * FromTemplateMethod('/platform/idea/cmd/**', 'resolveScreen')
 * // …disambiguated by code provenance when the name is ambiguous
 * FromTemplateMethod('/trade/*\/idea/*Catalogue', 'worldScan',
 *                    { module: '/system/water/**' })
 * ```
 *
 * ## How the calling function is known
 *
 * The gate runs **before** the callee's frame is pushed (verified in
 * `api/security.ts`: `#wrapStaticDescriptor` reads the caller, evaluates
 * the policy, and only then calls `#pushFrame`; the instance gate is the
 * same order). So at decision time the TOP frame is the caller's own —
 * `getCallStack()[n-1].target` is `caller` by construction, and
 * `[n-1].method` is the function the caller is currently executing.
 *
 * ⚠ **Consequence, and it is doctrine rather than a wrinkle: an
 * un-dispatched caller inherits the nearest dispatched frame.** A
 * module-private free function called from a permitted method IS
 * admitted, because it is running as that method — which is how a logic
 * singleton's `fooImpl` qualifies. By the same rule an NPC brain's
 * `act()` is attributed to the behaviour tick that called it and can
 * never qualify, and a timer callback sits on a synthetic root frame and
 * never qualifies either. If you need a frame, re-enter through your own
 * Api static: the static's frame names the Api class, and the logic
 * method it forwards to then runs under its own name.
 *
 * ## Fails closed, on five conditions
 *
 * A non-Stuff caller · a template path that does not match · a top frame
 * that is not the caller's (impossible through either dispatch site, kept
 * as a documented guard) · a synthetic root frame, whose `method` is a
 * label rather than a function · a method name that does not match. Plus
 * the optional module term, which is a **disambiguator only** — omit it
 * unless the function name alone is ambiguous.
 */
function FromTemplateMethod(
  templateGlob: string,
  methodName: string,
  opts?: { module?: string },
): SecurityPolicy {
  const label = opts?.module
    ? `FromTemplateMethod(${templateGlob}#${methodName} in ${opts.module})`
    : `FromTemplateMethod(${templateGlob}#${methodName})`;
  return {
    name: label,
    allows(caller) {
      const path = resolveTemplatePath(caller);
      if (path === null) return false;
      if (!PathPatternApi.matches(path, templateGlob)) return false;
      const stack = ExecutionContextApi.getCallStack();
      const top = stack[stack.length - 1];
      if (!top) return false;
      // Attribution guard: the top frame must BE the caller's. Both
      // dispatch sites read `caller` from this frame, so a mismatch
      // cannot happen today — it is here so that a future dispatch path
      // that breaks the assumption fails closed instead of open.
      if (top.target !== caller) return false;
      // A root frame's `method` is a synthetic label ("ws-message"), not
      // a function anyone declared. Nothing may qualify through one.
      if (top.kind === FrameKind.Root) return false;
      if (top.method !== methodName) return false;
      if (opts?.module) {
        const moduleId = resolveModuleId(caller);
        if (moduleId === null) return false;
        if (!PathPatternApi.matches(moduleId, opts.module)) return false;
      }
      return true;
    },
  };
}

/**
 * `FromModule(glob, opts)` — the caller's class **module id** matches
 * `glob`. This is trust by *code provenance*: it answers "what source
 * module is this caller's class from?", independent of whether the
 * caller is also a cloned Stuff (a cloned controller is admitted here by
 * its class, which is what makes it the right gate for the narrow-entry
 * controllers — no `FromTemplate` arm needed).
 *
 * Module IDs are `/`-absolute, `mud`-rooted, `<path>#<exportName>` (or
 * bare `<path>` for a default export) — the same shape as the template
 * path they parallel. Examples:
 *   - `/api/stuff#StuffApi`
 *   - `/lib/spatial/Door#Door`
 *
 * Glob examples:
 *   - `'/api/**'` matches every Api export under `api/` (src/mud/api/).
 *   - `'/lib/spatial/Door#Door'` matches exactly Door.
 *   - `'/world/narnia/**'` matches every export under that subtree —
 *     the "developers don't trust each other" story where a subsystem
 *     owner gates onward calls into their module's privileged surface.
 *
 * A glob may also be written **relative** (`'./Sibling'`, `'../peer/**'`)
 * — resolved to the absolute form at load time by the loader transform
 * (`resolveRelativeModuleGates`), relative to the *declaring file's*
 * module directory. Useful for intra-subsystem "only my siblings/subtree
 * may call this" gates that survive a directory move. Only `FromModule`
 * takes relative globs (`FromTemplate` is clone lineage, not
 * file-relative); by the time a glob reaches this policy it is always
 * absolute.
 *
 * `opts.includeSubclasses` (default: `false`) walks the caller's class
 * prototype chain looking for ANY ancestor whose module ID matches.
 * Set this for "this class and any subclass" rules.
 */
function FromModule(
  glob: string,
  opts: { includeSubclasses?: boolean } = {}
): SecurityPolicy {
  return {
    name: `FromModule(${glob})`,
    allows(caller) {
      if (caller === null || caller === undefined) return false;
      // Direct match against the caller's own class module id.
      const id = resolveModuleId(caller);
      if (id !== null && PathPatternApi.matches(id, glob)) return true;
      if (!opts.includeSubclasses) return false;
      // Walk the prototype chain: each ancestor class might be the
      // one that lives at the matched module.
      let proto: unknown =
        typeof caller === 'function'
          ? Object.getPrototypeOf(caller)
          : Object.getPrototypeOf(
              (caller as { constructor?: unknown }).constructor ?? caller
            );
      while (proto && proto !== Function.prototype && proto !== Object.prototype) {
        const pid = ModuleApi.lookup(proto as object);
        if (pid && PathPatternApi.matches(pid, glob)) return true;
        proto = Object.getPrototypeOf(proto);
      }
      return false;
    },
  };
}

/**
 * The **participant policies** — `FromClass` / `FromMixin` — express a
 * contract in terms of *which Stuff is on the other end of this call*,
 * not which source module the code came from. They are the preferred
 * gate for object-owned surfaces (a member's party pointer is set by
 * *the Party admitting it*; an employment record is written by *the
 * Business employing you*): the identity half answers "what kind of
 * Stuff is calling", and the optional `where` half answers "is that
 * instance actually in the right relationship to me, for these
 * arguments". A future trust-layer expansion (ownership / authorship /
 * group membership via async lookups) slots in as sibling policies with
 * the same shape — `allows` is already async-capable.
 */

/**
 * Relational predicate for participant policies. Receives the same
 * caller/target/method as `allows`, plus the **call arguments** — so a
 * contract can validate not just who is calling but what they're asking
 * for ("a Party may only set my pointer *to itself*"). `args` is empty
 * for getter reads.
 */
export type ParticipantWhere = (
  caller: unknown,
  target: unknown | null,
  method: string,
  args: readonly unknown[],
) => boolean | Promise<boolean>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ParticipantClass = abstract new (...args: any[]) => unknown;

/**
 * `FromClass(() => Party, opts?)` — the caller is an **instance of the
 * given class** (subclasses included, ordinary `instanceof` semantics).
 *
 * The class is supplied as a thunk so a mixin/value module can gate
 * against a class it has an import cycle with — the thunk resolves at
 * call time, fail-closed if it throws (TDZ during module evaluation).
 *
 * HMR note: after a hot reload the *new* class object is a different
 * identity, so `instanceof` against the captured binding would deny
 * fresh instances. The policy therefore falls back to comparing
 * **module ids** along the caller's class chain against the thunked
 * class's module id — the same stable identity `FromModule` trusts.
 *
 * `opts.where` adds the relational half of the contract (see
 * {@link ParticipantWhere}).
 */
function FromClass(
  clsThunk: () => ParticipantClass,
  opts: { where?: ParticipantWhere } = {}
): SecurityPolicy {
  return {
    get name() {
      try {
        return `FromClass(${clsThunk().name || '<class>'})`;
      } catch {
        return 'FromClass(<unresolved>)';
      }
    },
    allows(caller, target, method, args) {
      if (caller === null || typeof caller !== 'object') return false;
      let cls: ParticipantClass;
      try {
        cls = clsThunk();
      } catch {
        return false; // thunk unresolvable (import cycle mid-eval) — fail closed
      }
      let match = caller instanceof cls;
      if (!match) {
        // Cross-reload fallback: match by the stable module-id identity.
        const clsId = ModuleApi.lookup(cls);
        if (clsId !== null) {
          let walker: unknown = (caller as { constructor?: unknown })
            .constructor;
          while (
            typeof walker === 'function' &&
            walker !== Function.prototype
          ) {
            if (ModuleApi.lookup(walker as object) === clsId) {
              match = true;
              break;
            }
            walker = Object.getPrototypeOf(walker);
          }
        }
      }
      if (!match) return false;
      if (!opts.where) return true;
      return opts.where(caller, target, method, args ?? []);
    },
  };
}

/**
 * `FromMixin(Mixins.Business, opts?)` — the caller **composes the named
 * mixin**. Checked by walking the caller's class chain for the
 * `_mixinName` static marker, so it is a pure string identity —
 * inherently HMR-stable and import-cycle-free (no class value needed).
 *
 * The check is class composition only — mixins granted through an
 * attached Shadow do not confer *caller* privilege (a runtime buff
 * should not widen what its host may call).
 *
 * `opts.where` adds the relational half of the contract (see
 * {@link ParticipantWhere}).
 */
function FromMixin(
  mixinName: string,
  opts: { where?: ParticipantWhere } = {}
): SecurityPolicy {
  return {
    name: `FromMixin(${mixinName})`,
    allows(caller, target, method, args) {
      if (caller === null || typeof caller !== 'object') return false;
      let walker: unknown = (caller as { constructor?: unknown }).constructor;
      let match = false;
      while (typeof walker === 'function' && walker !== Function.prototype) {
        if (
          Object.hasOwn(walker, '_mixinName') &&
          (walker as { _mixinName?: string })._mixinName === mixinName
        ) {
          match = true;
          break;
        }
        walker = Object.getPrototypeOf(walker);
      }
      if (!match) return false;
      if (!opts.where) return true;
      return opts.where(caller, target, method, args ?? []);
    },
  };
}

/**
 * `SelfSubject(argIndex)` — the caller IS the call's subject: the object at
 * `args[argIndex]` (controllers-are-io D25). The relational half of every
 * object face that forwards ITSELF to its logic singleton —
 * `advance(self)`, `deposit(bank, …)`, `cast(caster, …)` — hoisted out of
 * the thirty hand-copied `where` clauses it used to be, and combined with
 * the identity half: `AllOf(FromMixin(…) | FromModule(…), SelfSubject(0))`.
 *
 * ⭐ It is what BOUNDS a marker-only gate: a class that merely declares a
 * `_mixinName` can then do, as itself, only what that face lets a host do
 * to itself — never to another object.
 *
 * Compares by `stuffId`: the caller may surface as the raw target while
 * the argument is the proxy (or the other way round). A caller with no
 * `stuffId` is never the subject.
 */
/**
 * ⭐ `CommandGiverOf(ctxIndex)` — the caller IS the command giver the call's
 * `CommandContext` names (the object at `args[ctxIndex].commandGiver`), the
 * same object. The gate on `CommandController.execute` (call-security pass):
 * a controller runs only for the giver whose own dispatch called it, so code
 * cannot build a context naming another body and run its controller — the
 * side door around the compulsion gate.
 */
function CommandGiverOf(ctxIndex = 1): SecurityPolicy {
  return {
    name: `CommandGiverOf(${ctxIndex})`,
    allows(caller, _target, _method, args) {
      if (caller === null || typeof caller !== 'object') return false;
      const ctx = (args ?? [])[ctxIndex] as { commandGiver?: unknown } | undefined;
      return ctx?.commandGiver === caller;
    },
  };
}

function SelfSubject(argIndex = 0): SecurityPolicy {
  return {
    name: `SelfSubject(${argIndex})`,
    allows(caller, _target, _method, args) {
      if (caller === null || typeof caller !== 'object') return false;
      const id = (caller as { stuffId?: string }).stuffId;
      if (id === undefined) return false;
      const subject = (args ?? [])[argIndex] as { stuffId?: string } | undefined;
      return subject?.stuffId === id;
    },
  };
}

/**
 * ⭐ `ActorSubject(argIndex)` — the object at `args[argIndex]` is the one
 * ACTING ({@link ExecutionContextApi.getActor}): a call may name as its
 * subject only the person whose authority runs, whoever the code in between
 * is (a controller completing their pour, a fixture taking their use). The
 * relational half for a write that names WHO DID IT (sanitation, finalize
 * audit — the dirt's `by`): nobody may be named the doer of somebody
 * else's act. Compares by `stuffId`, as {@link SelfSubject} does.
 */
function ActorSubject(argIndex = 0): SecurityPolicy {
  return {
    name: `ActorSubject(${argIndex})`,
    allows(_caller, _target, _method, args) {
      const actor = ExecutionContextApi.getActor() as { stuffId?: string } | null;
      if (actor === null || typeof actor !== 'object' || actor.stuffId === undefined) return false;
      const subject = (args ?? [])[argIndex] as { stuffId?: string } | null | undefined;
      return subject?.stuffId === actor.stuffId;
    },
  };
}

/**
 * `ApiOnly` — the Api tier: callers under `api/**` plus the Api's
 * hot-reloadable logic singletons under `obj/api/**`.
 *
 * Stage 1 shipped a forgeable constructor-name stub; Stage 2 replaced
 * it with the real loader-stamped module-id matcher. The
 * surface-architecture refactor moved each Api's *guts* into a stateless
 * `Stuff` logic singleton at `obj/api/<Foo>Logic` (the `FooApi`
 * statics forward to it). Those singletons ARE the Api implementation,
 * so they must retain Api-tier calling privileges — e.g. `split` calls
 * the `ApiOnly`-gated `ContainmentApi.placeDirect`. `obj/api/`
 * contains nothing BUT those logic singletons, so admitting it widens
 * the gate to exactly the Api tier and never to content. This only
 * *adds* admitted callers, so every prior allow/deny decision for
 * non-logic callers is unchanged.
 *
 * The logic singletons are registered `Stuff` at `/platform/idea/api/<feature>`,
 * so a caller frame resolves to that *template path* (not the module
 * id) — hence the `/platform/idea/api/**` arm uses `FromTemplate`, not
 * `FromModule`.
 */
const ApiOnlyPolicy: SecurityPolicy = (() => {
  const fm = FromModule('/api/**', { includeSubclasses: true });
  const fmLogic = FromTemplate('/platform/idea/api/**');
  return {
    name: 'ApiOnly',
    allows: (caller, target, method) =>
      fm.allows(caller, target, method) ||
      fmLogic.allows(caller, target, method),
  };
})();

/**
 * `FromController(...controllers)` — sugar over `FromModule` keyed by
 * the controller class's stamped module id. Implements the
 * **narrow-entry pattern**: a privileged Api method gets restricted
 * to one (or a few) verb controllers, and the verb controller does
 * the resource-targeted access check before invoking. Combined, the
 * mutation has exactly one legitimate entry path AND that path
 * enforces who is authorized.
 *
 * `FromController(C)` resolves `C`'s module id eagerly when possible
 * and falls back to a lazy lookup if `C` hasn't been stamped yet at
 * decorator-evaluation time — `ModuleApi.lookup(C)` is consulted at
 * call time, fail-closed if still unstamped.
 *
 * For multiple controllers, returns an `AnyOf(...)` union.
 *
 * Sample usage:
 *   `@CallSecurity(FromController(DestructController))`
 *   `@CallSecurity(FromController(TeleportController, GotoController))`
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ControllerClass = abstract new (...args: any[]) => unknown;

function FromController(...controllers: ControllerClass[]): SecurityPolicy {
  if (controllers.length === 0) {
    throw new Error('FromController: at least one controller required');
  }
  if (controllers.length === 1) {
    return lazyFromModulePolicy(controllers[0]!);
  }
  return AnyOf(...controllers.map((c) => lazyFromModulePolicy(c)));
}

/**
 * Build a FromModule policy that resolves the controller class's
 * module id at call time. This handles the cyclic-import edge case
 * where the controller class isn't stamped yet at decorator-
 * evaluation time — the module-id lookup deferred until the gate
 * actually fires gives the rest of module evaluation a chance to
 * complete.
 */
function lazyFromModulePolicy(cls: ControllerClass): SecurityPolicy {
  return {
    name: `FromController(${(cls as { name?: string }).name ?? '<class>'})`,
    allows(caller, target, method) {
      const id = ModuleApi.lookup(cls as object);
      if (!id) return false;
      return FromModule(id).allows(caller, target, method);
    },
  };
}

/**
 * Combinators — compose policies into richer rules.
 */

function AllOf(...policies: SecurityPolicy[]): SecurityPolicy {
  const policyNames = policies.map((p) => p.name).join(' & ');
  return {
    name: `AllOf(${policyNames})`,
    // ⭐ SHORT-CIRCUITS, in order: a relational policy sits behind an
    // identity one (`AllOf(FromMixin(…), Custom(…))`), so it may assume the
    // caller is what the identity half just proved — the same promise
    // `FromMixin`'s `where` makes. Evaluating it for a caller the first
    // half refused would throw instead of denying.
    allows(caller, target, method, args) {
      for (let i = 0; i < policies.length; i++) {
        const r = policies[i]!.allows(caller, target, method, args);
        if (r instanceof Promise) {
          return (async () => {
            if (!(await r)) return false;
            for (const p of policies.slice(i + 1)) {
              if (!(await p.allows(caller, target, method, args))) return false;
            }
            return true;
          })();
        }
        if (!r) return false;
      }
      return true;
    },
  };
}

function AnyOf(...policies: SecurityPolicy[]): SecurityPolicy {
  const policyNames = policies.map((p) => p.name).join(' | ');
  return {
    name: `AnyOf(${policyNames})`,
    allows(caller, target, method, args) {
      const results = policies.map((p) =>
        p.allows(caller, target, method, args)
      );
      if (results.some((r) => r instanceof Promise)) {
        return (async () => {
          for (const r of results) {
            if (await r) return true;
          }
          return false;
        })();
      }
      return (results as boolean[]).some(Boolean);
    },
  };
}

function Not(policy: SecurityPolicy): SecurityPolicy {
  return {
    name: `Not(${policy.name})`,
    allows(caller, target, method, args) {
      const r = policy.allows(caller, target, method, args);
      if (r instanceof Promise) return r.then((v) => !v);
      return !r;
    },
  };
}

/**
 * Custom — wrap an arbitrary predicate. Predicates may consult the
 * current `ExecutionContext` directly via the imported singleton.
 */
function Custom(
  pred: (
    caller: unknown | null,
    target: unknown | null,
    method: string,
    args?: readonly unknown[],
  ) => boolean | Promise<boolean>,
  name = 'Custom'
): SecurityPolicy {
  return {
    name,
    allows: pred,
  };
}

/**
 * ⭐ `SystemNamer` — who may run scheduled work AS THE SYSTEM
 * (`ScheduleApi`/`WorldClockApi`'s `system:` option; call-security pass
 * D3): the Api tier and the kernel's own singletons (`/platform/idea/<X>` or
 * `/platform/idea/<role>/<X>` — never a controller under `/platform/idea/cmd/`). A pack has
 * neither, so a pack can never name the system.
 */
const SystemNamerPolicy: SecurityPolicy = (() => {
  // A singleton sits at `/platform/idea/<X>`, or in its role's folder
  // (`/platform/idea/registry/<X>`, the folder pass).
  const singletons = ['*', 'registry/*', 'catalogue/*', 'source/*', 'warden/*', 'standings/*'].map((p) =>
    FromTemplate(`/platform/idea/${p}`),
  );
  return {
    name: 'SystemNamer',
    allows: (caller, target, method) =>
      ApiOnlyPolicy.allows(caller, target, method) ||
      singletons.some((s) => s.allows(caller, target, method)),
  };
})();

/**
 * ⭐ `NetworkBoundary` — the call is made by the boundary code ITSELF
 * (moderation-go-live W5; tightened D25; promoted here by broadcast D61):
 * no frame at all (the process edge), or exactly one frame below it, a
 * ROOT frame whose target is a class the mud loader never stamped — a
 * `backend/` class (`Backend` at the network → Application edge, a REST
 * route's own root). ⛔ A null-target root is not admitted (the relay
 * readers', a fork's collect — work that may run world code), nor any
 * frame pushed above a root: a Stuff, a controller, a script or an eval
 * always has its own frame on top. Only the framework, the Api tier and
 * `backend/` may plant a root at all (the frame-mutator allowlist).
 */
const NetworkBoundaryPolicy: SecurityPolicy = {
  name: 'NetworkBoundary',
  allows: () => {
    const stack = ExecutionContextApi.getCallStack();
    if (stack.length === 0) return true;
    if (stack.length !== 1) return false;
    const { kind, target } = stack[0]!;
    return kind === FrameKind.Root && typeof target === 'function' && ModuleApi.lookup(target) === null;
  },
};

/**
 * ⭐ `SystemRootOf(...systems)` — the call is made directly under a root
 * that NAMES one of `systems` as acting (`runRoot(null, …, { acting: {
 * system } })`), with nothing pushed above it (broadcast D61: the relay
 * readers' intake). A root can only be planted by the frame-mutator
 * allowlist (the framework, the Api tier, `backend/`), and a scheduled
 * root names a system only through `SystemNamer` — so world code can
 * neither plant nor borrow one.
 */
function SystemRootOf(...systems: string[]): SecurityPolicy {
  const named = new Set(systems);
  return {
    name: `SystemRootOf(${systems.join(', ')})`,
    allows: () => {
      const stack = ExecutionContextApi.getCallStack();
      if (stack.length !== 1) return false;
      const root = stack[0]!;
      const system = root.metadata?.actingSystem;
      return root.kind === FrameKind.Root && root.target === null && typeof system === 'string' && named.has(system);
    },
  };
}

/**
 * Static-class style namespace (matches the codebase's preference for
 * static utility classes — see StuffApi, MixinApi, etc.).
 *
 * Some entries are bare singletons (Public, SystemRoot, SelfOnly,
 * ApiOnly), others are constructor functions (Custom, AllOf, AnyOf,
 * Not, FromTemplate, FromModule). The `allows()` shape is uniform so
 * they're interchangeable from the policy resolver's perspective.
 */
export const SecurityPolicies = {
  Public: PublicPolicy,
  SystemRoot: SystemRootPolicy,
  NobodyActing: NobodyActingPolicy,
  SelfOnly: SelfOnlyPolicy,
  TheirOwnAct: TheirOwnActPolicy,
  ApiOnly: ApiOnlyPolicy,
  SystemNamer: SystemNamerPolicy,
  NetworkBoundary: NetworkBoundaryPolicy,
  SystemRootOf,
  Custom,
  AllOf,
  AnyOf,
  Not,
  FromTemplate,
  FromTemplateMethod,
  FromModule,
  FromClass,
  FromMixin,
  FromController,
  SelfSubject,
  ActorSubject,
  CommandGiverOf,
} as const;

export { FromController };

// Re-export ExecutionContext so consumers that pull SecurityPolicies in
// can also reach `ExecutionContextApi.getCallStack()` from the same import.
export { ExecutionContextApi };
