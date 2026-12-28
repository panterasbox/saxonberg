/**
 * EvalScript — a Stuff-wrapped sandboxed code container that powers
 * the `eval` verb.
 *
 * The eval'd code becomes a real world entity: addressable by MQL via
 * its templatePath, security-frame-able like any other Stuff,
 * destroyable through `StuffApi.destruct`. This shape sets the stage
 * for `--save` (named persistent scripts) and `--mixin` (composable
 * capability) without needing a redesign — both are additive.
 *
 * Sandbox: Node's `vm`, reached through `ScriptApi.compileSandboxed` /
 * `runSandboxed` — `vm` is a capability and lives in the Api tier (see
 * docs/architecture.md § The import boundary). What this file owns is
 * the sandbox SURFACE (`buildSandbox`): ⭐ every Api class that
 * self-decorates (`SecurityApi.decoratedApiClasses()` — the runtime's
 * roster, never a hand-kept list), each as a frozen facade of its own
 * statics, plus `console`, `self` and `target`.
 * Not the security boundary — that is `@CallSecurity` on whatever the
 * eval'd code touches, so binding an Api exposes exactly what its own
 * per-static gates allow and nothing more — but the moat that keeps
 * `process` / `require` / `globalThis` out of the code's own scope.
 *
 * ⚠⚠ **The moat is not a wall (privacy-holes D90).** Every host function
 * the sandbox binds (a facade static, a method on `self`) has this realm's
 * `Function` as its constructor, and `Function('return process')()` from
 * there reaches the host — the documented weakness of Node's `vm`. So the
 * caller-identity gates (D14, W0b) hold against eval'd code that plays by
 * the surface, and eval stays a code-trusted verb, open only to those who
 * already author the TypeScript. `isolated-vm` (below) is what closes it.
 *
 * ⛔ **`@TestOnly` statics are bound as STUBS that name their door.**
 * `WorldClockApi.advance` and every `TestHarnessApi` static throw, from
 * eval, a message pointing at the `testharness` command. History worth
 * keeping: the taps build put `WorldClockApi` on the old four-name
 * allowlist so a drive could skip a season, and it was wrong three
 * ways — the justification was fabricated, a clock jump is scaffolding
 * and not a capability (nothing in the game moves the realm's clock),
 * and it could never work, because an eval always runs inside a
 * boundary and a GLOBAL jump is what a bounded context must not do. The
 * containment is the `@TestOnly` mark and the test-world predicate, and
 * the back doors (`setWeatherPin`, the clock registry) refuse an eval
 * frame by name (`SecurityApi.assertNotFromEval`).
 *
 * ⭐ **Every promise a facade static returns is HELD.** A rejection the
 * eval'd code dropped (a `StuffApi.clone` written as a statement, denied
 * at the sandbox boundary) is recorded on the run and reported on the
 * result line — never left unhandled, because an unhandled rejection
 * ends the process (`Server.ts`), which is how a refused clone used to
 * take the world down. ⚠ A promise from a method on `self` or on a Stuff
 * the code holds is NOT netted (a wrapper would break identity); await it.
 *
 * Migration target: `isolated-vm` for real V8-isolate sandboxing — what
 * would also make host work cancellable. The public surface (`setCode`,
 * async `run`) is designed to stay stable across the swap.
 */

import { Idea } from '../../lib/stuff/Idea';
import { ScriptApi, type CompiledSandbox } from '../../api/script';
import type { Stuff } from '../../lib/stuff/Stuff';
import { SecurityApi } from '../../api/security';
import { MudlogApi } from '../../api/mudlog';
import { ProxyApi } from '../../api/proxy';
import { ExecutionContextApi } from '../../api/execution-context';
import { Mml } from '../../api/mml';
import type { FieldMeta } from '../../lib/mixin';
import { CallSecurity } from '../../lib/security/decorators';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';

/** A rejection the eval'd code did not hold, caught by the net. */
export interface EvalLateError {
  readonly api: string;
  readonly name: string;
  readonly message: string;
}

/** What one invocation produced. */
export interface EvalOutcome {
  readonly value: unknown;
  /** Rejections dropped by the code, landed before the result. */
  readonly late: readonly EvalLateError[];
}

/** One invocation's record: the net writes here. */
interface EvalRun {
  late: EvalLateError[];
  reported: boolean;
  label: string;
  /** Wall-clock ms past which every facade call refuses. */
  deadline: number;
  budget: number;
  /** The script the code runs as — a closure it hands out re-enters it. */
  host: EvalScript;
  /** Each function the code handed out → its one wrapper. */
  wrapped: WeakMap<(...a: unknown[]) => unknown, (...a: unknown[]) => unknown>;
  /** The facades this run built — passed back as themselves. */
  facades: WeakSet<object>;
}

const STATIC_SKIP = new Set(['length', 'name', 'prototype']);

/**
 * The name an Api is bound under: its class name. ⚠ With the leading
 * underscores stripped — the TS transform renames a class whose body
 * refers to its own binding (`StuffApi` runs as `_StuffApi`), and the
 * name an author types is the one in the source.
 */
function apiName(cls: object): string {
  return ((cls as { name?: string }).name ?? '').replace(/^_+/, '');
}

/**
 * ⭐⭐ **A closure the code hands to an Api still runs as the script**
 * (privacy-holes W0b, D90). An Api may call a closure later from its OWN
 * root (`ScheduleApi.schedule`, `WorldClockApi.after`, an event listener,
 * `SandboxApi.runGoverned`) or now from its own frame (`outsideCloneTree`);
 * either way the code inside would have that Api — or nobody — as its
 * caller, and pass `ApiOnly` and `PersistApi`'s policy as the Api tier. So
 * EVERY function the code can hand over is replaced by one that runs it
 * inside `host.enterSandbox`: an argument that is one, and every function
 * reachable from an argument the code built — in an array, nested at any
 * depth, under a non-enumerable or symbol key, on its prototype chain, or
 * behind a getter (read NOW, inside the script's frame). Such a value
 * reaches the Api as a fresh host copy, so nothing the code keeps a hand
 * on can swap a function in later; a thenable reaches it as a host promise
 * whose `then` runs as the script. What passes as ITSELF: a Stuff (a proxy
 * `ProxyApi` made — unforgeable), the run's own facades, and an engine
 * object (a host class instance) holding no function of the script's.
 * `Proxy` is not bound in the sandbox (`buildSandbox`), so the code cannot
 * build an object that lies about its keys or prototype.
 */
function sandboxedArg(arg: unknown, run: EvalRun, depth = 0, seen = new Map<object, unknown>()): unknown {
  if (typeof arg === 'function') return sandboxedFn(arg as (...a: unknown[]) => unknown, run);
  if (arg === null || typeof arg !== 'object') return arg;
  if (ProxyApi.identityOf(arg) !== arg || run.facades.has(arg)) return arg;
  const done = seen.get(arg);
  if (done !== undefined) return done;
  if (depth > MAX_ARG_DEPTH) {
    throw new TypeError(`eval: an argument nested deeper than ${MAX_ARG_DEPTH} levels cannot be passed to the world`);
  }
  if (typeof (arg as { then?: unknown }).then === 'function') {
    // A thenable — the code's or a host promise it gave an own `then`:
    // the Api awaits a host promise. Resolving it with the thenable queues
    // the `then` call NOW, so it runs in the script's frame.
    const held = new Promise<unknown>((resolve) => resolve(arg));
    seen.set(arg, held);
    return held;
  }
  if (isEngineObject(arg)) {
    for (const key of Reflect.ownKeys(arg)) {
      const d = Object.getOwnPropertyDescriptor(arg, key);
      if (d !== undefined && (isScriptFunction(d.get) || isScriptFunction(d.set) || isScriptFunction(d.value))) {
        throw new TypeError('eval: an engine object carrying a function of the script cannot be passed to the world');
      }
    }
    return arg;
  }
  const tag = Object.prototype.toString.call(arg);
  if (tag === '[object Date]') return new Date(Date.prototype.getTime.call(arg));
  if (tag === '[object RegExp]') return new RegExp((arg as RegExp).source, (arg as RegExp).flags);
  if (tag === '[object Map]') {
    const out = new Map<unknown, unknown>();
    seen.set(arg, out);
    Map.prototype.forEach.call(arg, (v: unknown, k: unknown) => {
      out.set(sandboxedArg(k, run, depth + 1, seen), sandboxedArg(v, run, depth + 1, seen));
    });
    return out;
  }
  if (tag === '[object Set]') {
    const out = new Set<unknown>();
    seen.set(arg, out);
    Set.prototype.forEach.call(arg, (v: unknown) => out.add(sandboxedArg(v, run, depth + 1, seen)));
    return out;
  }
  if (ArrayBuffer.isView(arg) || arg instanceof ArrayBuffer) return arg;
  const out = (Array.isArray(arg) ? [] : {}) as Record<PropertyKey, unknown>;
  seen.set(arg, out);
  // Own keys first, then each prototype the code built (never a realm's
  // `Object.prototype` / `Array.prototype`, whose members are native).
  for (let level: object | null = arg; level !== null; level = Object.getPrototypeOf(level) as object | null) {
    if (level !== arg && (Object.getPrototypeOf(level) === null || Array.isArray(level))) break;
    for (const key of Reflect.ownKeys(level)) {
      if (Object.prototype.hasOwnProperty.call(out, key)) continue;
      if (Array.isArray(out) && key === 'length') continue;
      out[key] = sandboxedArg(Reflect.get(arg, key), run, depth + 1, seen);
    }
  }
  return out;
}

/** How deep an argument the code built may nest before it is refused. */
const MAX_ARG_DEPTH = 8;

/**
 * An object the ENGINE made — a host class instance (a record, a value
 * object, a host promise or collection): its chain ends at this realm's
 * `Object.prototype` and it is not a plain object or array.
 */
function isEngineObject(o: object): boolean {
  const proto = Object.getPrototypeOf(o) as object | null;
  if (proto === null || proto === Object.prototype || proto === Array.prototype) return false;
  let end: object = proto;
  for (let next = Object.getPrototypeOf(end) as object | null; next !== null; next = Object.getPrototypeOf(end) as object | null) {
    end = next;
  }
  return end === Object.prototype;
}

/** A function compiled inside the sandbox — its realm's `Function.prototype` is not this one's. */
function isScriptFunction(v: unknown): boolean {
  return typeof v === 'function' && !(v instanceof Function);
}

/**
 * `fn`, run inside the script's frame whenever and by whomever it is
 * called. One wrapper per function per run, so a listener handed to `on`
 * is the same one handed to `off`.
 */
function sandboxedFn(
  fn: (...a: unknown[]) => unknown,
  run: EvalRun,
): (...a: unknown[]) => unknown {
  const known = run.wrapped.get(fn);
  if (known !== undefined) return known;
  const host = run.host;
  const self = ProxyApi.identityOf(host);
  const wrapper = function (this: unknown, ...a: unknown[]): unknown {
    // Already the script's own frame (the code called a wrapper it was
    // handed back): run it as is — the script may not enter itself.
    if (ProxyApi.identityOf(ExecutionContextApi.getCurrentTarget()) === self) return fn.apply(this, a);
    return host.enterSandbox(() => fn.apply(this, a));
  };
  run.wrapped.set(fn, wrapper);
  return wrapper;
}

/**
 * Wrap a facade function so a promise it returns is HELD: the original
 * promise goes back to the caller unchanged (an awaiting caller still
 * sees the rejection), and a rejection nobody awaited lands on `run`
 * instead of on the process.
 */
function observed(
  fn: (...args: unknown[]) => unknown,
  api: string,
  name: string,
  run: EvalRun,
): (...args: unknown[]) => unknown {
  return (...args: unknown[]) => {
    // ⭐ Past the budget, the world refuses the eval: an awaited tail
    // runs on the host's queue where V8's `timeout` cannot reach, so a
    // runaway that keeps calling Apis is stopped HERE.
    if (Date.now() > run.deadline) {
      throw new Error(
        `eval: timed out after ${run.budget} ms (eval.timeoutMs) — ` +
          `${api}.${name} refused past the deadline`,
      );
    }
    const out = fn(...args.map((a) => sandboxedArg(a, run)));
    const then = (out as { then?: unknown } | null)?.then;
    if (out !== null && typeof then === 'function') {
      (out as Promise<unknown>).then(undefined, (err: unknown) => {
        const message = (err as Error | null)?.message ?? String(err);
        if (!run.reported) {
          run.late.push({ api, name, message });
          return;
        }
        // Landed after the result was reported: never silent, never fatal
        // — and this handler must not throw, or ITS promise is the next
        // unhandled rejection.
        const line = `${run.label}: ${api}.${name} — ${message}`;
        try {
          MudlogApi.warn('sandbox.eval.late', Mml.text(line));
        } catch {
          console.warn(`[sandbox.eval.late] ${line}`);
        }
      });
    }
    return out;
  };
}

/** The pointer stub for a `@TestOnly` static: eval does not bind seams. */
function testSeamStub(api: string, name: string, guidance: string): () => never {
  return () => {
    throw new Error(
      `${api}.${name} is a test seam (@TestOnly) and eval does not bind it. ` +
        guidance,
    );
  };
}

/** A frozen facade of `cls`'s own statics, bound to `cls`, netted. */
function facadeOf(cls: object, run: EvalRun): Readonly<Record<string, unknown>> {
  const api = apiName(cls) || '?';
  const seams = SecurityApi.getTestOnlyMembers(cls);
  const out: Record<string, unknown> = {};
  for (const name of Object.getOwnPropertyNames(cls)) {
    if (STATIC_SKIP.has(name)) continue;
    const d = Object.getOwnPropertyDescriptor(cls, name);
    if (!d || !('value' in d)) continue; // accessors are not surface
    const guidance = seams?.get(name);
    if (guidance !== undefined) {
      out[name] = testSeamStub(api, name, guidance);
    } else if (typeof d.value === 'function') {
      // `bind(cls)` keeps `this === cls` through the security wrapper, so
      // an Api's `#`-static fields keep working.
      out[name] = observed(
        (d.value as (...a: unknown[]) => unknown).bind(cls),
        api,
        name,
        run,
      );
    } else {
      out[name] = d.value;
    }
  }
  const facade = Object.freeze(out);
  run.facades.add(facade);
  return facade;
}

/**
 * Bind the sandbox names to actual values for one execution. Returns a
 * plain object; turning it into a real context is `ScriptApi`'s job (the
 * `vm` capability lives in the Api tier). Deciding *what goes in it* is
 * this file's job, and stays here. Built per invocation, because the net
 * writes to THIS run's record.
 */
function buildSandbox(receiver: Stuff, run: EvalRun): Record<string, unknown> {
  const sandbox: Record<string, unknown> = {};
  for (const cls of SecurityApi.decoratedApiClasses()) {
    const name = apiName(cls);
    if (name) sandbox[name] = facadeOf(cls, run);
  }
  sandbox.console = console;
  // ⭐ No `Proxy` (D90): an object that lies about its keys or prototype
  // could hand the world a function `sandboxedArg` never saw.
  sandbox.Proxy = undefined;
  // The eval'd script's `this` binding — the `--on` target (or the
  // avatar by default). Exposed both as a bare `this` (via the outer
  // wrapper's `.call`) and as a named binding.
  sandbox.self = receiver;
  sandbox.target = receiver;
  return sandbox;
}

export default class EvalScript extends Idea {
  /** `eval.timeoutMs`'s default: the wall-clock budget of one invocation. */
  public static readonly DEFAULT_TIMEOUT_MS = 5_000;

  /** The last turn taken on each land, by its scratch's path; gone when it ends. */
  static #turns = new Map<string, Promise<unknown>>();

  /**
   * Run `turn` when every earlier one at `path` has ended: a land has one
   * scratch, so its evals go one at a time ({@link ScriptApi.withEvalScratch}).
   * Whoever waits, waits for the one before to END, not to succeed.
   */
  public static inTurn<T>(path: string, turn: () => Promise<T>): Promise<T> {
    const run = (EvalScript.#turns.get(path) ?? Promise.resolve()).then(turn);
    const ended = run.catch(() => undefined);
    EvalScript.#turns.set(path, ended);
    void ended.then(() => {
      if (EvalScript.#turns.get(path) === ended) EvalScript.#turns.delete(path);
    });
    return run;
  }

  /**
   * The current code body. Set via `setCode`; read indirectly via
   * `run`. Public so the applier (if `--save` lands later) can
   * reflect into it; reads from outside this class go through
   * `run()`.
   */
  public code: string = '';

  /**
   * Compiled script handle, opaque by design (see
   * {@link CompiledSandbox}). Implementation-private; rebuilt when
   * `code` changes (`setCode` clears it). Cleared eagerly so the
   * `isolated-vm` migration can swap to a different compiled form
   * without touching callers.
   */
  private _compiled: CompiledSandbox | null = null;

  static fieldMeta: FieldMeta = {
    code: { persistent: true },
  };

  public setCode(code: string): void {
    this.code = code;
    this._compiled = null;
  }

  public getCode(): string {
    return this.code;
  }

  /**
   * ⭐⭐ **The eval'd code runs as THIS script** (privacy-holes D14). The
   * sandbox runner calls this around the vm run, so every call the code
   * makes — an Api static, a method on a Stuff it holds, a record's own
   * `find` — arrives with this `EvalScript` as its caller. Without it the
   * caller was the runner, `ScriptLogic`, a logic singleton, and every
   * `ApiOnly` gate (and `SecurityPolicies.ApiOnly`'s `asWorld`) admitted
   * eval'd code as if it were the Api tier. It only ever DEMOTES: the
   * script's own identity is the least the engine knows.
   *
   * ⭐ Callable by whatever runs the code or one of its closures — the
   * runner, and any Api, registry or root that later calls a closure the
   * code handed out (W0b; see `sandboxedArg`) — so it refuses only the
   * script itself (eval'd code gains nothing by calling it). What the
   * script's identity admits is `ScriptApi.compileSandboxed` /
   * `runSandboxed`, whose code arrives as the script in turn.
   */
  @CallSecurity(SecurityPolicies.Not(SecurityPolicies.FromModule('/platform/idea/EvalScript')))
  public enterSandbox<T>(run: () => T): T {
    return run();
  }

  /**
   * Run the eval'd code with `this` bound to `receiver`; the value.
   * See {@link runReporting}.
   */
  public async run(
    receiver: Stuff,
    opts?: { timeoutMs?: number },
  ): Promise<unknown> {
    return (await this.runReporting(receiver, opts)).value;
  }

  /**
   * Run the eval'd code with `this` bound to `receiver`, and report the
   * value with any rejection the code dropped.
   *
   * ⭐ The body is an ASYNC function, so `await` is legal in an eval;
   * and a body that is one EXPRESSION returns it (`eval 1 + 1` → 2) —
   * a body of statements returns what it `return`s. `opts.timeoutMs`
   * bounds the whole invocation, the awaited tail included.
   */
  public async runReporting(
    receiver: Stuff,
    opts?: { timeoutMs?: number },
  ): Promise<EvalOutcome> {
    if (this.code.length === 0) {
      throw new Error('EvalScript.run(): no code to evaluate');
    }
    if (this._compiled === null) {
      // An expression returns itself; anything that does not parse as
      // one is a body of statements. The `.call(self)` is the minimal
      // binding glue that `isolated-vm` will replace.
      try {
        this._compiled = ScriptApi.compileSandboxed(
          `(async function(){ return (\n${this.code.replace(/;\s*$/, '')}\n); }).call(self)`,
        );
      } catch {
        this._compiled = ScriptApi.compileSandboxed(
          `(async function(){ ${this.code}\n }).call(self)`,
        );
      }
    }
    const budget = opts?.timeoutMs ?? EvalScript.DEFAULT_TIMEOUT_MS;
    const run: EvalRun = {
      late: [],
      reported: false,
      label: `eval at ${this.getTemplatePath() ?? '?'}`,
      deadline: Date.now() + budget,
      budget,
      host: this,
      wrapped: new WeakMap(),
      facades: new WeakSet(),
    };
    try {
      const value = await ScriptApi.runSandboxed(
        this,
        this._compiled,
        buildSandbox(receiver, run),
        { timeoutMs: budget },
      );
      return { value, late: [...run.late] };
    } finally {
      run.reported = true;
    }
  }
}
