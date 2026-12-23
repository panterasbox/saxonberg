/**
 * ExecutionContextApi — async-safe call stack.
 *
 * Pillar 1 of the call-security framework. Carries a stack of `CallFrame`s
 * through `await`, `setTimeout`, and `Promise.then` boundaries via
 * AsyncLocalStorage, so any guarded method body can ask "who called me?"
 * without threading a context parameter through every signature.
 *
 * Frames are pushed by the Proxy on entry to a guarded method and popped
 * on exit. The framework recognises a small vocabulary of *frame kinds*
 * — `Root`, `Constructor`, `Command` and so on — that mark the meaning
 * of specific frames so stack walkers can find them without
 * string-matching method names. Most frames carry no kind; only the
 * ones that participate in a known cross-frame contract do.
 *
 * Tagging a frame as a particular kind happens one of two ways:
 *
 *   1. Synthetic frames the framework itself plants (`runRoot`,
 *      `StuffApi.#registerAndInit`'s constructor wrap) get their kind
 *      set at push time via the `kind` option to `run` / `runRoot`.
 *   2. Frames the proxy already pushed for a real method invocation
 *      can be tagged after the fact via `tagCurrentFrame(kind)` from
 *      inside that method's body. This is what
 *      `CommandGiverMixin.executeCommand` does — the proxy already
 *      pushed an `executeCommand` frame, the body just labels it.
 *
 * `findFrame(kind)` is the generic walk that all kind-specific
 * helpers (`getCurrentCommandGiver`, etc.) wrap — keep them thin so
 * adding a new kind is a one-line helper plus a `FrameKind` entry.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { SecurityError, WalkWriteError } from '../lib/security/errors';
import { SecurityApi } from './security';
import { ModuleApi } from './module';
import type { CommandContext } from './command';
import type { AgentMark } from '../lib/identity/AccessToken';

// NOTE: ExecutionContextApi deliberately does NOT call
// `SecurityApi.decorateApiClass(...)` at module load — unlike StuffApi, MqlApi,
// and the other Apis. Two reasons:
//
//   1. Circularity. `decorators.ts` imports ExecutionContextApi for
//      its static-method wrapper (the wrapper pushes a frame via
//      `ExecutionContextApi.run`). If we then asked decorators to
//      wrap THIS class's methods, the wrapping itself would call
//      `ExecutionContextApi.run` to push a frame for the wrapper —
//      a bootstrap loop, and at module-load time the import binding
//      for `decorateApiClass` is still undefined.
//
//   2. Semantics. The framework's own primitives shouldn't show up
//      in the call stack as separate frames; `ExecutionContextApi.run`
//      itself is the frame-pusher. Wrapping it would mean every
//      `run()` call pushes a frame for `run()` before the body
//      pushes the frame the caller actually asked for. Noise.
//
// The same reasoning applies to `ModuleApi`.

/**
 * Recognised frame-kind labels. Each value tags a frame whose role
 * is known to a stack walker somewhere in the framework. New kinds:
 * add a const entry, write the helper that walks for it, and update
 * the doc comment.
 */
export const FrameKind = {
  /** Synthetic frame planted by `runRoot` at a network → Application boundary. caller = null. */
  Root: 'root',
  /** Synthetic frame planted by `StuffApi.create` / `clone` around hydrate + onCreate. */
  Constructor: 'constructor',
  /** Tagged by `CommandGiverMixin.executeCommand` so `getCurrentCommandGiver` can find it. */
  Command: 'command',
  /** Synthetic frame planted by `EventApi` around each listener invocation. */
  EventDispatch: 'eventDispatch',
} as const;
export type FrameKind = (typeof FrameKind)[keyof typeof FrameKind];

/**
 * One frame on the call stack.
 *
 * `caller`/`target` are `unknown` rather than `Stuff` to avoid an import
 * cycle; the framework treats them as opaque object identities for stack
 * walking. Consumers that need the real type cast at the boundary.
 *
 * `kind` is set either at push time (synthetic frames) or after the
 * fact via `tagCurrentFrame` (proxy-pushed frames whose method bodies
 * declare their role). Most frames have no kind.
 *
 * `metadata` is the open bag for any one-off attached data (e.g. a
 * future `transaction` frame might carry a transaction id). Don't
 * reach into `metadata` for kind detection — that's what `kind` is
 * for.
 */
export interface CallFrame {
  caller: unknown | null;
  target: unknown | null;
  method: string;
  kind?: FrameKind;
  metadata?: Record<string, unknown>;
}

/**
 * The call stack — an ordered list of frames, frame-0 = root.
 */
export type CallStack = readonly CallFrame[];

/**
 * Opts for `run()`. Both fields optional. Separated from positional
 * arguments so the call site reads naturally and adding more options
 * later is non-breaking.
 */
export interface RunFrameOpts {
  kind?: FrameKind;
  metadata?: Record<string, unknown>;
}

/**
 * The omni scope sentinel — system roots (boot, seeding, maintenance,
 * relay ingest) plant this so framework work passes the sandbox
 * boundary check everywhere. Distinct from `null` (field scope): omni
 * means "trusted system context," null means "the ordinary world."
 */
export const OMNI_SCOPE = '*';

/**
 * Optional scope opts for `runRoot` / `runRootGuarded`. The sandbox
 * containment build's taint carrier: a root planted with `circleScope`
 * runs its whole async tree as circle-context work; one planted with
 * `jurisdictionBound` runs as governed-eval work bounded to a parcel
 * extent. Both are read via `getCircleScope()` /
 * `getJurisdictionBound()` — never passed as parameters to downstream
 * APIs.
 */
export interface RunRootOpts {
  /**
   * ⭐⭐ **Who this root's work is for — required** (tropes D3: *no work
   * starts with nobody acting*). A person or object (`{ actor }`), a named
   * system (`{ system }` — engine work nobody in the world asked for, which
   * is admitted at protective checks, so name one only where that is
   * true), or the continuation of an act already begun
   * (`{ continuation }`, from {@link ExecutionContextApi.captureContinuation}).
   * An empty claim throws.
   */
  acting: Acting;
  circleScope?: string;
  jurisdictionBound?: string;
}

/**
 * Who a root's work is for — see {@link RunRootOpts.acting}. ⭐ `boundary`
 * names something OUTSIDE the fiction acting for no in-world person (an
 * anonymous web request, a unit test): it is somebody, so the work is not
 * anonymous, but it is neither an actor ({@link ExecutionContextApi.getActor}
 * answers `null`) nor a system (no protective check admits it).
 */
export type Acting =
  // ⭐ `agent` (the MCP build, D4): the act arrived through an access token —
  // planted only by `backend/` from a credential the server resolved.
  | { actor: unknown; agent?: AgentMark }
  | { system: string }
  | { boundary: string }
  // A `null` continuation (nobody was acting to continue) throws at the root.
  | { continuation: ContinuationClaim | null };

/**
 * Who is acting, as a continuation carries it: a person or object, the
 * named system, or a boundary outside the fiction — at most one is set.
 */
export interface ActorClaim {
  actor: unknown | null;
  system: string | null;
  boundary?: string | null;
}

/**
 * ⭐⭐ What a deferred continuation carries from the act that began it
 * (tropes D2) — the ONE capture: who was acting, the act it continues
 * (`actId` — a continuation is the same act, never a new one), that act's
 * cause, the causing command a client correlates output to, and the
 * labor-plane author. Built only by
 * {@link ExecutionContextApi.captureContinuation}; replanted by
 * {@link ExecutionContextApi.runAsContinuation} or a root's
 * `{ acting: { continuation } }`.
 */
export interface ContinuationClaim {
  readonly actor: ActorClaim;
  readonly actId: string | null;
  readonly causeId: string | null;
  readonly commandId: string | null;
  readonly author: unknown | null;
  /** The token the act arrived through, or null (the MCP build, D4). */
  readonly agent: AgentMark | null;
  /**
   * ⭐ The player whose play this act is (standing plan D6), when it is a
   * genuine player command's — its continuation is still their play, and
   * notes what it touches into the same act. Absent for system work.
   */
  readonly played?: unknown;
}

/**
 * What a play note is about (standing plan D7): the place an act ran in, a
 * thing it bound, a text it read, a bound clause it ran.
 */
export type PresenceKind = 'place' | 'thing' | 'text' | 'clause';

/** Note one path (or clause) the running act touched — the act's own record, handed out by the sink. */
export type PresenceNote = (kind: PresenceKind, key: string) => void;

/**
 * Who is playing and which act, as the root sink is told on an act's first
 * note — never an argument a caller can supply: the framework reads both
 * off the frames it stamped.
 */
export interface PlayClaim {
  readonly actor: unknown;
  readonly act: string | null;
}

/** The root sink: given who is playing, the act's note — or null, nothing is recorded. */
export type RootSink = (play: PlayClaim) => PresenceNote | null;

/**
 * The act the current work belongs to (tropes D1): `actId` is the choice's
 * id (a typed command's id, a brain turn's minted id, or the act a
 * continuation carries on); `causeId` the act it follows from, or `null`.
 */
export interface CurrentAct {
  readonly actId: string;
  readonly causeId: string | null;
}

/**
 * One link of the call stack.
 *
 * ⭐ A linked list, not an array, and that is the whole point: a push is
 * one allocation regardless of how deep the stack already is. The array
 * form copied its parent on every push (`[...parent, frame]`), which is
 * O(depth) work on the hottest path in the engine — and play runs deep.
 * Measured on `bench-gate`'s depth sweep: a dispatch cost 3.96 us at the
 * top of an empty stack and 8.2 us two hundred frames down, and the
 * difference was the copy.
 *
 * `root` is carried on every node rather than walked to, because the
 * sandbox boundary reads frame-0's metadata on every single dispatch and
 * that read must stay O(1).
 */
export interface FrameToken {
  readonly frame: CallFrame;
  readonly parent: FrameToken | null;
  /** Frame 0. Self on a root node. */
  readonly root: FrameToken;
}

/** The node's name inside this file; {@link FrameToken} outside it. */
type FrameNode = FrameToken;

/** ALS-backed storage — the innermost frame; walk `parent` for the rest. */
const _als = new AsyncLocalStorage<FrameNode>();

/**
 * Link `frame` beneath the current node (or start a fresh stack).
 *
 * A class rather than an object literal for one reason: `root` on a root
 * node is the node ITSELF, and a literal cannot name itself while it is
 * being built — expressing it that way needed a
 * `null as unknown as FrameNode` placeholder to satisfy the field's type
 * and then overwrite it. A constructor has `this`.
 */
class LinkedFrame implements FrameNode {
  readonly root: FrameNode;
  constructor(
    readonly frame: CallFrame,
    readonly parent: FrameNode | null
  ) {
    this.root = parent !== null ? parent.root : this;
  }
}

function _linkFrame(frame: CallFrame, parent: FrameNode | null): FrameNode {
  return new LinkedFrame(frame, parent);
}

/**
 * The frames outermost-first, as an array. Only the three readers that
 * genuinely need the whole stack pay for it (`getCallStack`,
 * `getCommandStack`, `dumpCallStack`) — none of them is on a hot path.
 */
function _materialise(node: FrameNode | undefined): CallFrame[] {
  if (!node) return [];
  const out: CallFrame[] = [];
  for (let n: FrameNode | null = node; n !== null; n = n.parent) {
    out.push(n.frame);
  }
  out.reverse();
  return out;
}

/**
 * The capability handed back by {@link ExecutionContextApi.claimFramePush}
 * — the body of `run` with the per-call caller proof already taken.
 */
export type FramePush = <T>(
  caller: unknown | null,
  target: unknown | null,
  method: string,
  opts: RunFrameOpts | undefined,
  fn: () => T,
  /**
   * The node the holder read with {@link ExecutionContextApi._dispatchContext}
   * in the same synchronous turn (`null`: no stack), so the push does not
   * read the store a second time. Omitted: the push reads it — which is
   * what an async continuation must do.
   */
  parent?: FrameToken | null
) => T;

/**
 * Push a frame and run `fn` beneath it. The shared body of `run` (which
 * proves its caller every call) and of the claimed {@link FramePush}
 * capability (whose holder proved it once). Module-private: the only way
 * out of this file is `claimFramePush`, which is itself proof-gated.
 */
function _pushFrame<T>(
  caller: unknown | null,
  target: unknown | null,
  method: string,
  opts: RunFrameOpts | undefined,
  fn: () => T,
  parent?: FrameNode | null
): T {
  const frame: CallFrame = {
    caller,
    target,
    method,
    kind: opts?.kind,
    metadata: opts?.metadata,
  };
  const under = parent === undefined ? (_als.getStore() ?? null) : parent;
  return _als.run(_linkFrame(frame, under), fn);
}

/* ────────────────── Caller authorisation ──────────────────
 *
 * `run`, `runRoot`, and `tagCurrentFrame` mutate the call stack — the
 * core trust surface every policy keys off. Forging a frame is the
 * same threat model as forging a module-id (see `ModuleApi`): an
 * attacker who can plant a frame whose `target` is an admin Avatar,
 * or whose `kind` is `Root`, sidesteps every policy.
 *
 * Defence: stack-walk the immediate caller's file URL on entry,
 * reject if the URL doesn't match the framework allowlist below.
 * Same mechanism `ModuleApi.stamp` uses, same trust boundary.
 *
 * Per-URL cached so the cost is one stack walk per file ever; after
 * warmup it's a Map lookup. New framework files that legitimately
 * need to push frames must be added here with a one-line note in
 * code review — keep the list narrow.
 */

/**
 * File-URL patterns whose code may push, root, or tag frames.
 * Order doesn't matter — any match passes.
 */
const _frameMutatorAllowlist: ReadonlyArray<RegExp> = [
  /\/mud\/lib\/security\//,                      // the framework itself
  /\/mud\/api\//,                                // every Api class (proxy / shadow / stuff push frames)
  /\/backend\//,                                 // Backend's runRoot at the network → Application boundary
  /\/mud\/lib\/command\/CommandGiver\.(ts|js)$/, // CommandGiverMixin tags the command frame
  // Singleton Stuff registries that hold Api state and need to plant
  // synthetic root frames for ApiOnly-gated downstream calls (timer
  // callbacks, event-listener dispatch). Each lives at `/platform/idea/<X>` (or its role folder) and
  // is the storage backend for a thin Api facade. The Api gates who
  // can call the Registry via `@CallSecurity`; this allowlist entry is
  // the orthogonal trust that the Registry's body is engine code, not
  // content. Keep narrow — add the bare name, not a wildcard.
  /\/mud\/platform\/idea\/(EventSubscriptions|registry\/(MqlSubscriptionRegistry|SchedulerRegistry|WorldClockRegistry))\.(ts|js)$/,
  // The persistence-spine logic singleton plants a principal frame around
  // restore (`run` + `tagActingAuthor`) so capture/restore executes AS the
  // owning principal — the single reviewed frame-mutator touchpoint of the
  // persistence build. Lives at `/platform/idea/api/persistable`; `PersistableApi`
  // gates who may call it. Same narrow trust as the registries above: this
  // entry asserts the singleton's BODY is engine code, not content.
  /\/mud\/platform\/idea\/api\/PersistableLogic\.(ts|js)$/,
  // The sandbox logic singleton plants circle-scoped roots for the
  // crossing choreography (mint/park/reap under the circle's scope) and
  // the eval scope root — the sanctioned root-level scope assignment.
  // Same narrow trust as PersistableLogic: this entry asserts the
  // singleton's BODY is engine code, not content.
  /\/mud\/platform\/idea\/api\/SandboxLogic\.(ts|js)$/,
  /\.test\.(ts|js)$/,                            // tests need the seam — they can't fake production identity
  // The clause-test helper (standing W8): runs a clause test's acts as a
  // player's command would. A test file, never shipped.
  /\/mud\/lib\/governance\/__tests__\/law-test\.(ts|js)$/,
];

const _allowlistCache: Map<string, boolean> = new Map();

/**
 * Self-skip pattern for `ModuleApi.getImmediateCallerUrl`. Frames
 * inside `execution-context.ts` (the frame-mutator helpers, this
 * function's own caller, etc.) are dropped so the first reported
 * frame is the actual caller of the public API.
 *
 * Skipped by URL match (e.g. `/execution-context.ts:42:5` or
 * `/execution-context.js:42:5`), NOT by substring on the full
 * line — that would also skip frames from
 * `execution-context.test.ts` and any other file whose name
 * happens to contain the module name.
 */
const _SELF_URL = /\/execution-context\.(ts|js)(\?|$|:)/;

/**
 * Throw `SecurityError` if the immediate caller isn't in the
 * framework allowlist. Result cached per file URL so the second
 * call from the same site is a Map lookup.
 *
 * `op` is the frame-mutator name (`'run'`, `'runRoot'`,
 * `'tagCurrentFrame'`) used in the error message so the offender
 * sees exactly which API was misused.
 */
function _assertFrameMutatorAllowed(op: string): void {
  const url = ModuleApi.getImmediateCallerUrl(_SELF_URL);
  if (url === null) {
    // Couldn't extract a caller URL. Fail closed — better to break
    // the call than silently allow a forge.
    throw new SecurityError(
      `ExecutionContext.${op}() refused: caller URL could not be determined`
    );
  }
  const cached = _allowlistCache.get(url);
  if (cached === true) return;
  if (cached === false) {
    throw new SecurityError(
      `ExecutionContext.${op}() refused from ${url}: ` +
        `only framework files (mud/lib/security/**, mud/api/**, ` +
        `backend/**, mud/lib/command/CommandGiver, *.test.ts) ` +
        `may push or tag call frames`
    );
  }
  const allowed = _frameMutatorAllowlist.some((re) => re.test(url));
  _allowlistCache.set(url, allowed);
  if (!allowed) {
    throw new SecurityError(
      `ExecutionContext.${op}() refused from ${url}: ` +
        `only framework files (mud/lib/security/**, mud/api/**, ` +
        `backend/**, mud/lib/command/CommandGiver, *.test.ts) ` +
        `may push or tag call frames`
    );
  }
}

/**
 * Build root-frame metadata from scope opts, or `undefined` when no
 * scope rides this root (the common case — zero allocation).
 */
function _rootMetadata(
  opts: RunRootOpts,
  method: string
): Record<string, unknown> {
  // ⭐ No work starts with nobody acting (tropes D3). The type requires the
  // claim; this is the backstop for a JS-level bypass or an empty claim.
  const acting = (opts as Partial<RunRootOpts> | undefined)?.acting;
  if (acting == null) {
    throw new SecurityError(`runRoot('${method}'): no one is acting — name an actor, a system or a continuation`);
  }
  const md: Record<string, unknown> = _actingMetadata(acting, method);
  if (opts.circleScope != null) md.circleScope = opts.circleScope;
  if (opts.jurisdictionBound != null) {
    md.jurisdictionBound = opts.jurisdictionBound;
  }
  return md;
}

/** The frame metadata an {@link Acting} claim plants; throws on an empty one. */
function _actingMetadata(acting: Acting, method: string): Record<string, unknown> {
  // Read the claim's fields by value (the union's arms share no key).
  const claim = acting as {
    actor?: unknown;
    agent?: AgentMark;
    system?: unknown;
    boundary?: unknown;
    continuation?: ContinuationClaim | null;
  };
  if (claim.continuation !== undefined) {
    const c = claim.continuation;
    if (c == null || !_claimsSomeone(c.actor)) {
      throw new SecurityError(`runRoot('${method}'): the continuation carries no one acting`);
    }
    return _continuationMetadata(c);
  }
  if (claim.system !== undefined) {
    if (typeof claim.system !== 'string' || claim.system === '') {
      throw new SecurityError(`runRoot('${method}'): the system must be named`);
    }
    return { actingSystem: claim.system };
  }
  if (claim.boundary !== undefined) {
    if (typeof claim.boundary !== 'string' || claim.boundary === '') {
      throw new SecurityError(`runRoot('${method}'): the boundary must be named`);
    }
    return { actingBoundary: claim.boundary };
  }
  if (claim.actor == null) {
    throw new SecurityError(`runRoot('${method}'): the actor is null`);
  }
  return claim.agent != null
    ? { actor: claim.actor, actingAgent: claim.agent }
    : { actor: claim.actor };
}

/** Does the claim name anybody — an actor, a system or a boundary? */
function _claimsSomeone(claim: ActorClaim): boolean {
  return claim.actor != null || claim.system != null || claim.boundary != null;
}

/** The metadata a continuation replants — see {@link ContinuationClaim}. */
function _continuationMetadata(c: ContinuationClaim): Record<string, unknown> {
  const md: Record<string, unknown> = {};
  if (c.actor.system != null) md.actingSystem = c.actor.system;
  else if (c.actor.actor != null) md.actor = c.actor.actor;
  else if (c.actor.boundary != null) md.actingBoundary = c.actor.boundary;
  if (c.commandId != null) md.causingCommandId = c.commandId;
  if (c.actId != null) md.actId = c.actId;
  if (c.causeId != null) md.causeId = c.causeId;
  if (c.author != null) md.causingAuthor = c.author;
  // The mark rides with the person it was planted beside, never a system.
  if (c.agent != null && c.actor.actor != null) md.actingAgent = c.agent;
  // Play rides with the player it marks, and only while they are the one acting.
  if (c.played != null && c.played === c.actor.actor) md.played = c.played;
  return md;
}

/* ────────────────── Presence: what a player's act touched (standing plan D6/D7) ──────────────────
 *
 * ⭐ A genuine player command marks its root (`markRootPlayed`, from the one
 * site that knows the command is genuine); a continuation of it carries the
 * mark. What the act touches is noted (`notePresence`) into a record the
 * installed sink hands out on the act's FIRST note — once per marked frame,
 * cached here — so a note costs a frame walk and a set insert, and a root
 * nobody marked (an NPC's turn, a system's work) costs only the walk.
 */

/** The installed sink and the class it runs as (its gate's caller). */
let _rootSink: { owner: unknown; sink: RootSink } | null = null;

/** Each marked frame's record, or null when the sink declined it. Module-private: the record is a capability. */
const _notes = new WeakMap<CallFrame, PresenceNote | null>();

/** Who may note presence: the noting sites the plan names (D7), and tests. */
const _presenceNoterAllowlist: ReadonlyArray<RegExp> = [
  /\/mud\/lib\/command\/CommandGiver\.(ts|js)$/,
  /\/mud\/api\/security\.(ts|js)$/,
  /\/mud\/platform\/idea\/cmd\/perception\/ReadController\.(ts|js)$/,
  /\/mud\/platform\/idea\/cmd\/system\/wiki\/WikiReadController\.(ts|js)$/,
  // ⭐ `help mixin.<Name>` reads the mixin's wiki page (cms D13) — the same read.
  /\/mud\/platform\/idea\/cmd\/system\/help\/HelpControllerBase\.(ts|js)$/,
  /\.test\.(ts|js)$/,
];

/** Who may install the root sink: the standing ledger's Api (its declared need), tests and the clause-test helper. */
const _rootSinkInstallerAllowlist: ReadonlyArray<RegExp> = [
  /\/mud\/api\/standing\.(ts|js)$/,
  /\.test\.(ts|js)$/,
  // The clause-test helper (standing W8) keeps the bindings a clause test ran.
  /\/mud\/lib\/governance\/__tests__\/law-test\.(ts|js)$/,
];

const _presenceCache: Map<string, boolean> = new Map();

/** Throw unless the immediate caller's file is on `list` (cached per URL, as the frame mutators are). */
function _assertCallerIn(list: ReadonlyArray<RegExp>, op: string): void {
  const url = ModuleApi.getImmediateCallerUrl(_SELF_URL);
  if (url === null) throw new SecurityError(`ExecutionContext.${op}() refused: caller URL could not be determined`);
  const key = `${op}|${url}`;
  let allowed = _presenceCache.get(key);
  if (allowed === undefined) {
    allowed = list.some((re) => re.test(url));
    _presenceCache.set(key, allowed);
  }
  if (!allowed) throw new SecurityError(`ExecutionContext.${op}() refused from ${url}`);
}

/** The giver a Command frame names (its context's, else its target). */
function _commandGiverOf(f: CallFrame): unknown {
  const ctx = f.metadata?.commandContext as { commandGiver?: unknown } | undefined;
  return ctx?.commandGiver ?? f.target;
}

/**
 * The marked frame the running work plays under, and whose play it is — or
 * null: nothing is marked, or somebody else is acting inside the mark (an
 * NPC's forced command or turn, a system's work).
 */
function _playFrame(): { frame: CallFrame; actor: unknown } | null {
  let acting: unknown = undefined;
  for (let n = _als.getStore() ?? null; n !== null; n = n.parent) {
    const f = n.frame;
    const md = f.metadata;
    if (md?.played != null) {
      return acting === undefined || acting === md.played ? { frame: f, actor: md.played } : null;
    }
    if (f.kind === FrameKind.Command) {
      if (acting === undefined) acting = _commandGiverOf(f);
      continue;
    }
    if (md === undefined) continue;
    if (md.actor != null || md.actingAuthor != null || typeof md.actingSystem === 'string' || typeof md.actingBoundary === 'string') {
      return null;
    }
  }
  return null;
}

/** Best-effort offending-content path for a guarded root's `target`. */
function _guardPath(target: unknown): string | null {
  const t = target as { getTemplatePath?: () => string | null } | null;
  if (t && typeof t.getTemplatePath === 'function') {
    try {
      return t.getTemplatePath() ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * ⭐ Report a caught guard error through `CommandApi.reportFailure`
 * (failure-model D9) — a refusal worded to the causing author, a defect
 * worded `went-wrong` and recorded. A dynamic import, for the load cycle
 * {@link _recordGuardError} names; if the report itself fails, the error is
 * still recorded.
 */
async function _reportGuardFailure(target: unknown, method: string, err: unknown): Promise<void> {
  try {
    const { CommandApi } = await import('./command');
    await CommandApi.reportFailure(err, null, _guardPath(target) ?? method);
  } catch {
    // @quiet the report itself failed — the error is still recorded.
    await _recordGuardError(target, method, err);
  }
}

/**
 * Record a caught guard error as a runtime diagnostic. Uses a **dynamic**
 * import of `DiagnosticApi` — a static import would form a load cycle
 * (`execution-context` is bootstrap-special and `DiagnosticApi` pulls the
 * logic graph back through it). Diagnostics must never break the guard, so
 * every failure here is swallowed.
 */
async function _recordGuardError(
  target: unknown,
  method: string,
  err: unknown
): Promise<void> {
  try {
    const { DiagnosticApi } = await import('./diagnostics');
    const message = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? (err.stack ?? null) : null;
    await DiagnosticApi.record({
      path: _guardPath(target),
      message: `${method}: ${message}`,
      stack,
    });
  } catch {
    // never let diagnostics capture propagate out of the guard
  }
}

/**
 * Static-class style API. All methods are static so callers don't need to
 * instantiate or import a singleton.
 */
export class ExecutionContextApi {
  private constructor() {}

  /* ───────────── the room's reading holds the world still ─────────────
   * (crowded-rooms D9, D15.) What the room reads for everyone — the light
   * walk, the sound gather, the smell fold, a live card's projection — may
   * never change the world, or the world comes to depend on who looked. A
   * hold is a property of the SYNCHRONOUS FRAME, like the call stack, so it
   * lives here: the write chokepoints (`StuffApi`, `EventApi`) sit below
   * every subsystem Api in the import graph and already import this one,
   * and this class is undecorated, so a hot getter's stand-off reads the
   * flag with no security frame.
   */

  /** The walks holding the world still, innermost last. */
  static #stillWalks: string[] = [];
  /** Writes made inside a hold outside a test world (the `/stats` count). */
  static #walkWrites = 0;
  /** One warning per distinct walk × write, per process. */
  static #walkWritesSaid = new Set<string>();

  /**
   * ⭐⭐ Hold the world still for a walk's own synchronous duration. Inside
   * the hold a reconcile-on-read getter a walk reaches answers AS BANKED
   * (its reconciler stands off on {@link worldHeldStill}), and every write
   * chokepoint calls {@link wouldWrite}. A deliberate act (`look` at a thing,
   * `get … from`) is NOT inside a hold. Returns the release; call it in a
   * `finally`.
   */
  public static holdWorldStill(walk: string): () => void {
    ExecutionContextApi.#stillWalks.push(walk);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const at = ExecutionContextApi.#stillWalks.lastIndexOf(walk);
      if (at >= 0) ExecutionContextApi.#stillWalks.splice(at, 1);
    };
  }

  /** True while a walk holds the world still ({@link holdWorldStill}). */
  public static get worldHeldStill(): boolean {
    return ExecutionContextApi.#stillWalks.length > 0;
  }

  /**
   * The tripwire, called by every write chokepoint (a field fire, a clone or
   * create, a destruct, a move, a capture) with what it is about to do. A
   * no-op outside a hold. Inside one: a test world throws `WalkWriteError`;
   * any other warns once per walk × write, counts it, and lets the write
   * proceed — a player's `say` is not broken by a pack's defect.
   */
  public static wouldWrite(write: string): void {
    const walk = ExecutionContextApi.#stillWalks[ExecutionContextApi.#stillWalks.length - 1];
    if (walk === undefined) return;
    if (SecurityApi.isTestEnvironment()) throw new WalkWriteError(walk, write);
    ExecutionContextApi.#walkWrites += 1;
    const key = `${walk}|${write}`;
    if (ExecutionContextApi.#walkWritesSaid.has(key)) return;
    ExecutionContextApi.#walkWritesSaid.add(key);
    console.warn(`the ${walk} wrote while the world was held still: ${write}`);
  }

  /** Writes made inside a hold this process (outside a test world). */
  public static walkWriteCount(): number {
    return ExecutionContextApi.#walkWrites;
  }

  /**
   * Look up the immediate caller — the `caller` of the frame at the top
   * of the stack. Returns `null` if there's no stack (called outside a
   * `run`/`runRoot` wrapper) or if the top frame has a null caller.
   */
  public static getCaller(): unknown | null {
    const node = _als.getStore();
    return node ? node.frame.caller : null;
  }

  /**
   * Look up the current target — the `target` of the frame at the top
   * of the stack. Useful inside guarded method bodies to confirm
   * `this` matches the framework's view.
   */
  public static getCurrentTarget(): unknown | null {
    const node = _als.getStore();
    return node ? node.frame.target : null;
  }

  /**
   * Read the entire call stack as a frozen, read-only snapshot.
   * Always returns an array (empty if no context).
   */
  public static getCallStack(): CallStack {
    return _materialise(_als.getStore());
  }

  /**
   * Walk the stack top-to-bottom looking for the most recent frame
   * tagged with `kind`. Returns `null` when no such frame exists.
   *
   * Generic primitive that all kind-specific helpers wrap; reach for
   * this directly when you want a custom walk (e.g., "find the
   * topmost Command frame whose target is admin-flagged").
   */
  public static findFrame(kind: FrameKind): CallFrame | null {
    for (let n = _als.getStore() ?? null; n !== null; n = n.parent) {
      if (n.frame.kind === kind) return n.frame;
    }
    return null;
  }

  /**
   * Stamp the top-of-stack frame with `kind`. Used by method bodies
   * that want to declare "this frame, the one the proxy already
   * pushed for me, has a recognised role." Throws `SecurityError`
   * when called outside any frame context — tagging nothing is
   * almost certainly a bug, fail loud.
   *
   * Idempotent for the same kind. Re-tagging with a different kind
   * overwrites; the framework doesn't enforce single-tag uniqueness
   * because we don't yet have a use case for one frame carrying
   * multiple roles.
   */
  public static tagCurrentFrame(kind: FrameKind): void {
    _assertFrameMutatorAllowed('tagCurrentFrame');
    const node = _als.getStore();
    if (!node) {
      throw new SecurityError(
        `tagCurrentFrame(${kind}): no frame on the stack to tag`
      );
    }
    node.frame.kind = kind;
  }

  /**
   * The most recent CommandGiver on the stack — the actor whose
   * `executeCommand` body is currently running. Returns `null`
   * outside any command pipeline.
   *
   * Cross-pause caveat: command frames live inside the synchronous
   * call chain. After a prompt resume / scheduled tick / cross-actor
   * message, the chain rebuilds fresh and this returns null.
   */
  public static getCurrentCommandGiver(): unknown | null {
    return ExecutionContextApi.findFrame(FrameKind.Command)?.target ?? null;
  }

  /**
   * The active CommandContext stamped onto the current Command frame's
   * metadata, or `null` outside a command's synchronous span.
   * Read by `Scene.send()` / `MudlogApi` to stamp `meta.commandId` and
   * default the recipient to the command giver.
   */
  public static getCurrentCommandContext(): CommandContext | null {
    const frame = ExecutionContextApi.findFrame(FrameKind.Command);
    const ctx = frame?.metadata?.commandContext;
    return (ctx as CommandContext | undefined) ?? null;
  }

  /**
   * The principal on whose behalf the current work runs — the **acting
   * author** — resolved **transport-agnostically** for authorship
   * attribution, NEVER taken from a caller-supplied value (the only inputs
   * are frames the framework itself stamps):
   *
   *   - **in-game (command) path** — the command-frame stack's giver, but
   *     only when the chain is *non-forced* and a *single, consistent*
   *     giver. A forced dispatch (`forceCommand` (the giver's own method since the OO sweep)) or a
   *     cross-actor cascade (A's command triggering B) fails closed →
   *     `null`. This is "look at the giver AND the stack around it": the
   *     bare top giver is not trusted on its own.
   *   - **REST / CMS path** — no Command frame, so the dispatched principal
   *     is whatever a transport boundary stamped via {@link tagActingAuthor}
   *     (the Avatar a session ran the op as). The stamp rides frame
   *     *metadata*, decoupled from the frame's security `target`, so a REST
   *     boundary can name its author without disturbing what downstream
   *     `@CallSecurity` gates resolve as the caller.
   *
   * Returns the principal object (a `Stuff`) or `null`. The caller validates
   * it is a real authoring identity (a durable `templatePath`). The
   * deliberate centralization the provenance write relies on: one resolver,
   * both transports, no trust in a passed argument.
   */
  public static getActingAuthor(): unknown | null {
    const commands = ExecutionContextApi.getCommandStack();
    if (commands.length > 0) {
      // Any forced frame in the chain → unattributable.
      if (commands.some((c) => c.forced)) return null;
      // A single, consistent giver across the chain, or unattributable.
      const givers = new Set(commands.map((c) => c.context.commandGiver));
      if (givers.size !== 1) return null;
      return commands[0]!.context.commandGiver;
    }
    // No command frame — a REST/`runRoot` dispatch. Read the nearest
    // `tagActingAuthor` stamp (the boundary names its Avatar in metadata).
    for (let n = _als.getStore() ?? null; n !== null; n = n.parent) {
      const author = n.frame.metadata?.actingAuthor;
      if (author != null) return author;
    }
    return null;
  }

  /**
   * ⭐ **Whose act this is** — the acting author while a command runs, and
   * after it the author the act's CONTINUATION was planted with: a
   * scheduled callback or an engagement's completion carries the person
   * who started it (`causingAuthor` on its root), as it already carries
   * the `causingCommandId`. The question a deferred mint asks — a firing
   * completing an hour after `fire kiln` returned is still the firer's.
   *
   * Distinct from {@link getActingAuthor}, which a REST boundary tags and
   * provenance reads: this one adds the continuation leg and changes
   * nothing that reads the other. Null for a forced chain (a brain's act
   * has no author) and for work nobody set going.
   */
  public static getCausingAuthor(): unknown | null {
    if (ExecutionContextApi.getCommandStack().length > 0) {
      return ExecutionContextApi.getActingAuthor();
    }
    for (let n = _als.getStore() ?? null; n !== null; n = n.parent) {
      const author = n.frame.metadata?.causingAuthor;
      if (author != null) return author;
    }
    return null;
  }

  /**
   * Stamp the **acting author** — the principal (an Avatar) on whose behalf
   * a non-command transport boundary is running — onto the current frame's
   * metadata, where {@link getActingAuthor} reads it for the REST/CMS path.
   *
   * The seam a REST boundary calls right after planting its `runRoot` frame
   * (e.g. the CMS `run-as-session-player` bridge): it dispatches the
   * execution context *as a specific Avatar* for authorship, WITHOUT making
   * that Avatar the frame's security `target` (so downstream `@CallSecurity`
   * gates are unaffected). Gated by the same frame-mutator allowlist as
   * {@link updateCurrentFrameMetadata} — only framework / `backend/` code may
   * stamp. Throws when called outside any frame.
   */
  public static tagActingAuthor(principal: unknown): void {
    _assertFrameMutatorAllowed('tagActingAuthor');
    const node = _als.getStore();
    if (!node) {
      throw new SecurityError(
        'tagActingAuthor: no frame on the stack to tag'
      );
    }
    const top = node.frame;
    if (!top.metadata) top.metadata = {};
    top.metadata.actingAuthor = principal;
  }

  /* ───────────── who is ACTING (call-security pass, D1–D7) ─────────────
   *
   * ⭐⭐ Two questions, two reads. The AUTHOR ({@link getActingAuthor}) is
   * whose WORK this is — a maker's mark, blame, provenance — and is null
   * for a forced chain, because a brain's act has no author. The ACTOR is
   * whose AUTHORITY is being exercised, and a forced NPC is acting as
   * itself. A protective method that takes "who is doing this" as a
   * parameter checks the parameter against {@link getActor}
   * (`AccessApi.requireActor`) and never trusts the argument alone.
   *
   * The actor is read from frames the framework stamps and nothing else:
   * the nearest frame that BEARS one, from the top —
   *   - a Command frame → its giver (forced or not: the compulsion gate in
   *     `CommandGiverMixin.executeCommand` already admitted the frame);
   *   - `metadata.actingSystem` → the named system ({@link runAsSystem});
   *   - `metadata.actor` → a continuation's starter, or an object acting
   *     as itself ({@link runAsSelf});
   *   - `metadata.actingAuthor` → a REST/CMS boundary's principal.
   */

  /** The nearest actor-bearing frame, or null when nobody is acting. */
  static #actorBearer(): ActorClaim | null {
    for (let n = _als.getStore() ?? null; n !== null; n = n.parent) {
      const f = n.frame;
      if (f.kind === FrameKind.Command) {
        const ctx = f.metadata?.commandContext as { commandGiver?: unknown } | undefined;
        return { actor: ctx?.commandGiver ?? f.target, system: null };
      }
      const md = f.metadata;
      if (md === undefined) continue;
      // ⚠ Within ONE frame a person outranks a system: a boundary root names
      // its system and then tags the principal it runs for
      // (`tagActingAuthor`); the tag is who is acting (tropes D3).
      if (md.actor != null) return { actor: md.actor, system: null };
      if (md.actingAuthor != null) return { actor: md.actingAuthor, system: null };
      if (typeof md.actingSystem === 'string') return { actor: null, system: md.actingSystem };
      if (typeof md.actingBoundary === 'string') {
        return { actor: null, system: null, boundary: md.actingBoundary };
      }
    }
    return null;
  }

  /**
   * ⭐⭐ **Who is acting** — the person (or object acting as itself) whose
   * authority the current work exercises, or `null` when nobody is (no
   * actor was ever named, or the {@link actingSystem system} is acting).
   * Unlike {@link getActingAuthor} it is NOT null for a forced chain: an
   * NPC's forced command is the NPC acting.
   */
  public static getActor(): unknown | null {
    return ExecutionContextApi.#actorBearer()?.actor ?? null;
  }

  /**
   * The name of the system acting (`'boot'`, `'residency'`, …) when the
   * nearest actor-bearing frame is engine work run as the system, else
   * `null`. When this answers, {@link getActor} is `null`.
   */
  public static actingSystem(): string | null {
    return ExecutionContextApi.#actorBearer()?.system ?? null;
  }

  /**
   * ⭐⭐ Capture the act now running, for a continuation to carry (tropes D2)
   * — who is acting, the act's id and cause, the causing command and the
   * labor-plane author. The ONE capture: a scheduled callback, an
   * engagement's completion and a world-clock firing all carry this, so a
   * finish hours later is the end of the act begun at the choice.
   * `null` when nobody is acting — there is no act to continue (D3).
   */
  public static captureContinuation(): ContinuationClaim | null {
    const actor = ExecutionContextApi.#actorBearer();
    if (actor === null) return null;
    const act = ExecutionContextApi.getCurrentAct();
    return Object.freeze({
      actor,
      actId: act?.actId ?? null,
      causeId: act?.causeId ?? null,
      commandId: ExecutionContextApi.getCurrentCausingCommandId(),
      author: ExecutionContextApi.getCausingAuthor(),
      agent: ExecutionContextApi.getActingAgent(),
      played: _playFrame()?.actor ?? null,
    });
  }

  /**
   * ⭐ Mark the running root as a genuine player command's (standing plan
   * D6): what its acts touch is the giver's play, noted into their bucket.
   * Called by the one site that knows — `CommandGiverMixin`, where the
   * command is recognized and came from a real player's connection (the
   * condition `CommandDispatchedEvent` fires on). A continuation carries
   * the mark. An act that arrived through an access token (an agent's —
   * {@link getActingAgent}) is never marked. Framework only — the
   * frame-mutator allowlist.
   */
  public static markRootPlayed(): void {
    _assertFrameMutatorAllowed('markRootPlayed');
    const node = _als.getStore();
    if (!node) return;
    // ⭐ Players stay players (standing plan, the finalize audit): an act that
    // arrived through an access token is an agent's, never play — it notes
    // no presence and no law clause.
    if (ExecutionContextApi.getActingAgent() !== null) return;
    const actor = ExecutionContextApi.#actorBearer()?.actor ?? null;
    if (actor === null) return;
    const root = node.root.frame;
    if (!root.metadata) root.metadata = {};
    root.metadata.played = actor;
  }

  /**
   * ⭐ Note that the running act touched `key` — a place's, a thing's or a
   * text's path, or a bound clause (standing plan D7). Recorded only under
   * a genuine player command (or its continuation) and only while that
   * player is the one acting; anywhere else it does nothing. The noting
   * sites only (D7) — gated by file, as the frame mutators are. Answers
   * whether the note was recorded.
   */
  public static notePresence(kind: PresenceKind, key: string): boolean {
    const sink = _rootSink;
    if (sink === null || !key) return false;
    const play = _playFrame();
    if (play === null) return false;
    _assertCallerIn(_presenceNoterAllowlist, 'notePresence');
    let note = _notes.get(play.frame);
    if (note === undefined) {
      const claim: PlayClaim = Object.freeze({ actor: play.actor, act: ExecutionContextApi.getCurrentAct()?.actId ?? null });
      const node = _als.getStore() ?? null;
      // The sink runs as its installer, so the gate behind it sees that caller.
      note = _pushFrame(node?.frame.target ?? null, sink.owner, 'played', undefined, () => sink.sink(claim), node) ?? null;
      _notes.set(play.frame, note);
    }
    if (note === null) return false;
    note(kind, key);
    return true;
  }

  /**
   * Install the root sink (standing plan D6): the one place a player's
   * noted play goes — `owner` is the class the sink runs as. Installing
   * again replaces it. The standing ledger's Api alone, from its declared
   * need.
   */
  public static installRootSink(owner: unknown, sink: RootSink): void {
    _assertCallerIn(_rootSinkInstallerAllowlist, 'installRootSink');
    _rootSink = { owner, sink };
  }

  /**
   * ⭐ **How the act arrived** (the MCP build, D4): the access token's mark
   * when the work running came in through a token — a REST call on the
   * CMS bridge, a command on a token's game connection, or a continuation
   * of either — else `null` (typed by a hand, or nobody's act).
   *
   * The nearest mark, from the top. A frame that names somebody else
   * acting without a mark (an object acting as itself, a system, a
   * boundary) ends the walk: an NPC's turn or a sweep run inside a marked
   * act is not the agent's. Command frames do not end it — a forced chain
   * under a marked root is still bounded by the token. Planted only by
   * `backend/` (the frame-mutator allowlist), never an argument.
   */
  public static getActingAgent(): AgentMark | null {
    for (let n = _als.getStore() ?? null; n !== null; n = n.parent) {
      const md = n.frame.metadata;
      if (md === undefined) continue;
      if (md.actingAgent != null) return md.actingAgent as AgentMark;
      if (md.actor != null || md.actingAuthor != null) return null;
      if (typeof md.actingSystem === 'string' || typeof md.actingBoundary === 'string') return null;
    }
    return null;
  }

  /**
   * Run `fn` as the continuation of the act a {@link captureContinuation}
   * captured: a frame pushed over the current one, keeping its target (so
   * no `@CallSecurity` gate sees a different caller), carrying the
   * claim's actor, act and author. A claim with nobody acting runs `fn` as
   * is. Framework only — the frame-mutator allowlist.
   */
  public static runAsContinuation<T>(claim: ContinuationClaim, fn: () => T): T {
    _assertFrameMutatorAllowed('runAsContinuation');
    if (!_claimsSomeone(claim.actor)) return fn();
    return ExecutionContextApi.#pushActor(_continuationMetadata(claim), 'runAsContinuation', fn);
  }

  /**
   * ⭐⭐ **Which choice this is, and what caused it** (tropes D1). `actId` is
   * the nearest frame's act (`metadata.actId`, else its
   * `causingCommandId` — a typed command's id); `causeId` is the next
   * DIFFERENT act further up the stack (the script, alias or forced chain
   * a nested command runs inside), else the cause a continuation
   * replanted, else `null`. `null` when no act is running (system work).
   *
   * Distinct from {@link getCurrentCausingCommandId}, which answers *which
   * typed command should a client match this output to* (commands only);
   * a brain's turn is an act with no command.
   */
  public static getCurrentAct(): CurrentAct | null {
    let actId: string | null = null;
    let replantedCause: string | null = null;
    for (let n = _als.getStore() ?? null; n !== null; n = n.parent) {
      const md = n.frame.metadata;
      if (md === undefined) continue;
      const id =
        typeof md.actId === 'string' ? md.actId
        : typeof md.causingCommandId === 'string' ? md.causingCommandId
        : null;
      if (id === null) continue;
      if (actId === null) actId = id;
      else if (id !== actId) return { actId, causeId: id };
      if (replantedCause === null && typeof md.causeId === 'string') replantedCause = md.causeId;
    }
    return actId === null ? null : { actId, causeId: replantedCause };
  }

  /**
   * ⭐ Run `fn` as the named SYSTEM — engine work nobody in the world asked
   * for (boot, a residency sweep, a maintenance tick). At a protective
   * check the system is admitted for any claim, and the frame says so. With
   * no stack at all (boot) it plants a root carrying NO circle scope — what
   * boot read before it had a root; `ScheduleApi` gives the work the system
   * arms its omni registration scope itself. Framework only — the
   * frame-mutator allowlist.
   */
  public static runAsSystem<T>(name: string, fn: () => T): T {
    _assertFrameMutatorAllowed('runAsSystem');
    if (!name) throw new SecurityError('runAsSystem: the system must be named');
    if (_als.getStore() == null) {
      const root: CallFrame = {
        caller: null,
        target: null,
        method: `system:${name}`,
        kind: FrameKind.Root,
        // ⚠ No circleScope: boot read none before it had a root, and an
        // omni-scoped root reads as QUARANTINED to the world clock's restore
        // (the drive found boot dying on it). ScheduleApi gives the work the
        // system arms its omni registration scope itself.
        metadata: { actingSystem: name },
      };
      return _als.run(_linkFrame(root, null), fn);
    }
    return ExecutionContextApi.#pushActor({ actingSystem: name }, `system:${name}`, fn);
  }

  /**
   * ⭐ Run `fn` as the object whose method is running — an NPC's brain, a
   * hitch unhitching itself in its own upkeep. Takes no principal: the
   * self is the current frame's target (the proxy pushes one per method
   * call), so an object can only ever become ITSELF. Throws outside any
   * frame (no self to be).
   */
  public static runAsSelf<T>(fn: () => T, opts?: { act?: boolean }): T {
    const self = ExecutionContextApi.getCurrentTarget();
    if (self == null || typeof self !== 'object') {
      throw new SecurityError('runAsSelf: no object is running to act as itself');
    }
    // ⭐ `act: true` — this is a CHOICE (a brain's turn), so it is an act of
    // its own with a fresh id (tropes D1/D25), its cause whatever act it
    // runs inside. A separate key from `causingCommandId`: no command was
    // issued, and no client output should claim one.
    const md: Record<string, unknown> = { actor: self };
    if (opts?.act === true) md.actId = SecurityApi.uuid();
    return ExecutionContextApi.#pushActor(md, 'runAsSelf', fn);
  }

  /** Push an actor-bearing frame that keeps the current frame's target. */
  static #pushActor<T>(metadata: Record<string, unknown>, method: string, fn: () => T): T {
    const node = _als.getStore() ?? null;
    const target = node?.frame.target ?? null;
    return _pushFrame(target, target, method, { metadata }, fn, node);
  }

  /**
   * ⭐ **Whose code is running** — the content path a refusal of a lying
   * claim is reported against (the `call-security` diagnostic, routed to
   * the path's title holder). The innermost controller on the stack (a
   * replaced controller is its own row); else an object acting as itself (a
   * brain's NPC); else the innermost content path outside the engine's Api
   * tier. `null` when nothing on the stack names a path.
   */
  public static getActingCodePath(): string | null {
    // 1. A controller on the stack — the innermost one — is the code that
    //    made the claim (a replaced controller is its own row). Read off the
    //    frame's target: a command frame's context names only the verb's
    //    placeholder until the claiming attempt binds.
    for (let n = _als.getStore() ?? null; n !== null; n = n.parent) {
      const path = _guardPath(n.frame.target);
      if (path && path.includes('/idea/cmd/')) return path;
    }
    // 2. An object acting as itself (a brain's NPC, an object's own upkeep).
    for (let n = _als.getStore() ?? null; n !== null; n = n.parent) {
      const md = n.frame.metadata;
      if (md?.actor != null && n.frame.method === 'runAsSelf') {
        const path = _guardPath(md.actor);
        if (path) return path;
      }
    }
    // 3. The innermost content path that is not the engine's own Api tier
    //    (⚠ the check itself runs in a logic singleton — the drive found the
    //    diagnostic naming `/platform/idea/api/access` as the liar).
    for (let n = _als.getStore() ?? null; n !== null; n = n.parent) {
      const path = _guardPath(n.frame.target);
      if (path && !path.startsWith('/platform/idea/api/')) return path;
    }
    return null;
  }

  /**
   * Walk the call stack outermost-to-innermost and return every
   * Command frame's contextual data. The returned tuples carry the
   * frame's `CommandContext` (already includes `commandId` and
   * `executionId`) plus the `forced` flag — `true` for system-fired
   * commands invoked through `forceCommand` (the giver's own method since the OO sweep), `false` (or
   * absent) for player-typed input.
   *
   * Use this for "is the current command nested inside a forced
   * command?" patterns: walk the result, check the `forced` flag,
   * decide whether to short-circuit (e.g., a cinematic-locked NPC
   * blocking auto-look). For the common "what fired me" question the
   * sugar helper {@link getParentCommandContext} skips the boilerplate.
   *
   * `causingCommandId` is deliberately NOT in the per-frame return —
   * every Command frame's `causingCommandId` equals its own
   * `commandId` by construction, so including it would mislead
   * callers into using it as a parent-pointer (which it isn't). The
   * async-boundary "originating command id" use case is served by
   * the existing {@link getCurrentCausingCommandId}.
   */
  public static getCommandStack(): ReadonlyArray<{
    context: CommandContext;
    forced: boolean;
  }> {
    const stack = _materialise(_als.getStore());
    const out: { context: CommandContext; forced: boolean }[] = [];
    for (const frame of stack) {
      if (frame.kind !== FrameKind.Command) continue;
      const ctx = frame.metadata?.commandContext as CommandContext | undefined;
      if (!ctx) continue;
      const forced = frame.metadata?.forced === true;
      out.push({ context: ctx, forced });
    }
    return out;
  }

  /**
   * Synchronous-stack relationship: the {@link CommandContext} of the
   * command that *fired* the currently running command, or `null`
   * when the current command is the outermost.
   *
   * Distinct from `causingCommandId`. `causingCommandId` is the
   * originating-command-id snapshot designed to propagate across
   * async boundaries (ScheduleApi replants it on a fresh Root frame
   * when a deferred callback fires). The parent context, by
   * contrast, only exists while both commands share a synchronous
   * span — once the outer command's `executeCommand` returns, no
   * parent is reachable.
   */
  public static getParentCommandContext(): CommandContext | null {
    const stack = ExecutionContextApi.getCommandStack();
    return stack.length >= 2 ? stack[stack.length - 2]!.context : null;
  }

  /**
   * The ambient circle scope for the current execution tree, or `null`
   * for ordinary field work. Read from the **frame-0 root's** metadata —
   * one ALS load plus a constant index, no walk (frame 0 is the root by
   * construction; scope is minted only at execution roots and never
   * moves). Returns `OMNI_SCOPE` (`'*'`) for system roots that planted
   * it, a parcel path (`/home/<playerId>` / `/studio/<groupId>`) for
   * circle roots, and `null` when no root planted a scope (including
   * `run()` without any enclosing context — correct: no root, no scope).
   *
   * This is the sandbox containment build's single scope oracle: no API
   * accepts scope as a parameter; everything derives it from here.
   */
  public static getCircleScope(): string | null {
    const node = _als.getStore();
    if (!node) return null;
    return (node.root.frame.metadata?.circleScope as string | undefined) ?? null;
  }

  /**
   * The governed-eval jurisdiction bound (a parcel extent) for the
   * current execution tree, or `null`. Same frame-0 slot discipline as
   * {@link getCircleScope}; planted only by the governed-eval root, so
   * this is null on every ordinary path.
   */
  public static getJurisdictionBound(): string | null {
    const node = _als.getStore();
    if (!node) return null;
    return (
      (node.root.frame.metadata?.jurisdictionBound as string | undefined) ?? null
    );
  }

  /**
   * The current frame node, or `null` with no stack — the ONE store read a
   * dispatch makes (call-security-performance, 2026-11). The security gate
   * reads the caller (`frame.target`) and the sandbox boundary's two
   * fields (`root.frame.metadata.circleScope` / `.jurisdictionBound`, an
   * O(1) read since `root` rides every node) off it, and hands it back to
   * the claimed push as `parent`, so a dispatch reads the
   * AsyncLocalStorage once instead of three times. The static Api wrapper
   * does the same.
   *
   * It confers nothing `getCallStack()` does not already show: the token
   * is the node that call materializes frames from. @internal
   */
  public static _dispatchContext(): FrameToken | null {
    return _als.getStore() ?? null;
  }


  /**
   * Establish the circle scope on the **current root frame** — the
   * command-boundary seam, where the root is planted before the giver
   * (and therefore the giver's stamped scope) is known. Set-once:
   * establishing over an already-present scope throws (a circle frame
   * under a field root — or a re-scoped root — is a contradiction, and
   * silently overwriting would be a taint-laundering primitive).
   *
   * Gated by the same frame-mutator allowlist as {@link tagCurrentFrame};
   * throws when called outside any frame context.
   */
  public static establishCircleScope(scope: string): void {
    _assertFrameMutatorAllowed('establishCircleScope');
    const node = _als.getStore();
    if (!node) {
      throw new SecurityError(
        'establishCircleScope: no frame on the stack to establish scope on'
      );
    }
    const root = node.root.frame;
    const existing = root.metadata?.circleScope;
    if (existing != null) {
      throw new SecurityError(
        `establishCircleScope: scope already established (${String(
          existing
        )}); re-establishing (${scope}) is a contradiction`
      );
    }
    if (!root.metadata) root.metadata = {};
    root.metadata.circleScope = scope;
  }

  /**
   * ⭐⭐ **Who is at the helm, as far as reading the whole world goes.**
   *
   * The grant riding the current execution tree — a short string naming
   * the authority that conferred it (`'office:prime-minister'` today) —
   * or `null`, which is what every ordinary execution reads.
   *
   * This is the *only* thing the MQL resolver consults when it meets a
   * `world` seed. It is deliberately an **ambient environment fact**,
   * not a parameter and not a caller identity:
   *
   *  - a permission passed in an argument is one the caller handed
   *    itself, and
   *  - a permission inferred from *which function called* is a calling
   *    convention, which says nothing about the person acting.
   *
   * The grant is planted by {@link CompactApi.readWorldAs} and only
   * after the executive has been asked about the acting principal, so a
   * non-null answer here means a real authority said yes about a real
   * person. Walks up parents (the grant frame sits above the command
   * root and below the query), same discipline as
   * {@link getCurrentCausingCommandId}.
   */
  public static getWorldReadGrant(): string | null {
    for (let n = _als.getStore() ?? null; n !== null; n = n.parent) {
      const g = n.frame.metadata?.worldRead;
      if (typeof g === 'string') return g;
    }
    return null;
  }

  /**
   * Walk the call stack top-down and return the first
   * `metadata.causingCommandId` we hit. Set on the Command frame by
   * `CommandGiverMixin.executeCommand`, and re-planted on a fresh
   * Root frame by `ScheduleApi` when a propagating callback fires —
   * either way, the live "originating command id" surfaces here.
   */
  public static getCurrentCausingCommandId(): string | null {
    for (let n = _als.getStore() ?? null; n !== null; n = n.parent) {
      const id = n.frame.metadata?.causingCommandId;
      if (typeof id === 'string') return id;
    }
    return null;
  }

  /**
   * Merge `patch` into the top-of-stack frame's `metadata`. Allocates
   * a `metadata` object if one isn't already present. Used by the
   * command lifecycle in `CommandGiverMixin` to stamp commandContext
   * and causingCommandId onto its own (proxy-pushed) frame, and by
   * `ScheduleApi` to plant attribution onto the Root frame it just
   * created.
   *
   * Gated by the same allowlist as `tagCurrentFrame` — only framework
   * files may mutate frame metadata. Throws when called outside any
   * frame context (mutating "no frame" is almost certainly a bug).
   */
  public static updateCurrentFrameMetadata(
    patch: Record<string, unknown>
  ): void {
    _assertFrameMutatorAllowed('updateCurrentFrameMetadata');
    const node = _als.getStore();
    if (!node) {
      throw new SecurityError(
        'updateCurrentFrameMetadata: no frame on the stack to update'
      );
    }
    const top = node.frame;
    if (!top.metadata) top.metadata = {};
    Object.assign(top.metadata, patch);
  }

  /**
   * Pretty-print the call stack for debugging. Intentionally
   * human-formatted; do not parse this output.
   */
  public static dumpCallStack(): string {
    const stack = _materialise(_als.getStore());
    if (stack.length === 0) return '<empty call stack>';
    return stack
      .map((f, i) => {
        const callerName = ExecutionContextApi.#nameOf(f.caller);
        const targetName = ExecutionContextApi.#nameOf(f.target);
        const kindTag = f.kind ? ` [${f.kind}]` : '';
        return `  #${i}${kindTag} ${callerName} → ${targetName}.${f.method}`;
      })
      .join('\n');
  }

  /**
   * Defensive check for the immediate caller's class. Throws
   * `SecurityError` on mismatch. Useful as belt-and-braces inside
   * sensitive method bodies that already carry `@CallSecurity`.
   */
  public static assertCaller(
    expected: (abstract new (...args: never[]) => unknown) & { name: string }
  ): void {
    const caller = ExecutionContextApi.getCaller();
    if (
      caller === null ||
      typeof caller !== 'object' ||
      !(caller instanceof (expected as new (...a: unknown[]) => object))
    ) {
      const callerName = ExecutionContextApi.#nameOf(caller);
      throw new SecurityError(
        `Expected caller to be ${expected.name}, got ${callerName}`
      );
    }
  }

  /**
   * Push a frame and run `fn` with that frame on top of the stack.
   *
   * If there's no enclosing context, this also creates a fresh stack;
   * call sites that always need a root should use `runRoot` instead so
   * the intent is explicit.
   *
   * Used by:
   *   - the Proxy, when intercepting a method call (no opts);
   *   - `StuffApi.#registerAndInit` for the synthetic constructor
   *     frame (`{ kind: FrameKind.Constructor }`).
   *
   * Body-side tagging (e.g., `CommandGiver.executeCommand` declaring
   * "this frame is a command frame") goes through
   * `tagCurrentFrame(FrameKind.Command)` instead — it mutates the
   * proxy-pushed frame in place rather than stacking a redundant
   * second frame.
   */
  public static run<T>(
    caller: unknown | null,
    target: unknown | null,
    method: string,
    opts: RunFrameOpts | undefined,
    fn: () => T
  ): T {
    _assertFrameMutatorAllowed('run');
    return _pushFrame(caller, target, method, opts, fn);
  }

  /**
   * Take the frame-push proof ONCE and hand back the capability.
   *
   * `run` proves from the call stack, on every single call, that its
   * caller is framework code. That proof costs a stack capture, and the
   * proxy gate pays it three times per method dispatch in the entire
   * engine — to re-derive a fact that is fixed at the call site and
   * cannot change between calls. Measured: 88% of the gate's cost, and
   * the gate is 2000x a raw call.
   *
   * So the hot paths take the proof once, at first use, and keep what
   * it yields: the raw push function, a closure over module-private
   * state that nothing outside this file can otherwise name or reach.
   *
   * This is not a weaker check, it is the same check taken at the right
   * frequency. The stack walk still gates the *claim*, so an unallowlisted
   * file gets a `SecurityError` here exactly as it would from `run`; the
   * three public frame mutators (`tagCurrentFrame`, `tagActingAuthor`,
   * `establishCircleScope`) keep their per-call walk, since they are
   * rare and they are what a forge would actually target. The handle
   * itself is an opaque capability of the kind the mudlib already uses
   * for sealed operations (`ScriptApi.compileSandboxed`,
   * `PersistApi.sealString`) — holding one is a code-review fact, not a
   * runtime one.
   *
   * Claim it lazily at first use and cache it in a private static; a
   * module-scope claim would be an executable statement at module scope.
   *
   * @internal — framework only. Two holders today: the proxy security
   * gate and the static-method wrapper, both in `api/security.ts`.
   */
  public static claimFramePush(): FramePush {
    _assertFrameMutatorAllowed('claimFramePush');
    return _pushFrame;
  }

  /**
   * Plant a synthetic root frame whose `caller` is `null` and run `fn`
   * inside it. Used by Backend at the network → Application boundary
   * so that Application's own entry-method frames appear above a
   * well-defined root. Inside `runRoot`, `getCaller()` at the root
   * level returns `null`.
   *
   * Distinct from `run()` so the call-site intent is unambiguous: this
   * is "I am the boundary, plant a root here," not "I'm pushing a
   * frame on whatever happens to be on the stack."
   */
  public static runRoot<T>(
    target: unknown | null,
    method: string,
    fn: () => T,
    opts: RunRootOpts
  ): T {
    _assertFrameMutatorAllowed('runRoot');
    const root: CallFrame = {
      caller: null,
      target,
      method,
      kind: FrameKind.Root,
      metadata: _rootMetadata(opts, method),
    };
    return _als.run(_linkFrame(root, null), fn);
  }

  /**
   * Like {@link runRoot}, but catches any throw / rejection from `fn`,
   * records it as a runtime diagnostic (channel + author derived from the
   * `target`'s content path via `DiagnosticApi.record`), and then applies
   * `policy`:
   *
   *   - `'absorb'`  — swallow and return `undefined` (the command inbound
   *     path: the giver already saw the real error via the
   *     `controller-error` note; no generic socket frame is wanted).
   *   - `'rethrow'` — record and re-throw (the REST bridge: `sendCmsError`
   *     still maps the error to an HTTP status).
   *   - `'swallow'` — record and return `undefined` without re-throwing
   *     (scheduled / background work: a timer callback has no caller to
   *     rethrow to, and swallowing keeps a recurring schedule alive).
   *
   * This is a **sibling** of `runRoot`, deliberately not a change to it:
   * `runRoot` stays a hot no-catch primitive so framework-internal roots
   * pay nothing, and only the boundaries that opt in (command / schedule /
   * REST) take the capture + control-flow change.
   */
  public static async runRootGuarded<T>(
    target: unknown | null,
    method: string,
    fn: () => T | Promise<T>,
    policy: 'absorb' | 'rethrow' | 'swallow',
    opts: RunRootOpts
  ): Promise<T | undefined> {
    _assertFrameMutatorAllowed('runRootGuarded');
    const root: CallFrame = {
      caller: null,
      target,
      method,
      kind: FrameKind.Root,
      metadata: _rootMetadata(opts, method),
    };
    try {
      return await _als.run(
        _linkFrame(root, null),
        () => Promise.resolve(fn()) as Promise<T>
      );
    } catch (err) {
      // `rethrow` (REST) maps its own status: it only records.
      if (policy === 'rethrow') {
        await _recordGuardError(target, method, err);
        throw err;
      }
      // ⭐ Otherwise the work's failure is OWNED (failure-model D9): the one
      // routine classifies it and tells whoever caused the work — inside
      // this root again, so the line keeps its causing command and author.
      await _als.run(_linkFrame(root, null), () => _reportGuardFailure(target, method, err));
      return undefined;
    }
  }

  /**
   * Test-only seam: clear any in-flight ALS context. Intended only for
   * Vitest cleanup; production code is gated by `SecurityApi.assertTestOnly`.
   * @internal
   */
  public static _clearForTesting(): void {
    SecurityApi.assertTestOnly('_clearForTesting');
    _als.enterWith(undefined as unknown as FrameNode);
  }

  /**
   * ⭐ Test-only seam (tropes D3): a unit test that drives model code with
   * no root of its own runs AS THE TEST — the boundary `'test'`, neither an
   * actor nor a system, so `getActor()` answers `null` as it did and a
   * protective check still refuses a claim made for somebody else. `test-bootstrap` calls it before each test, so work a
   * test starts is never anonymous; a test that asserts a root's own claim
   * plants one. Replaces any in-flight context. @internal
   */
  public static _actAsTestForTesting(): void {
    SecurityApi.assertTestOnly('_actAsTestForTesting');
    const root: CallFrame = {
      caller: null,
      target: null,
      method: 'test',
      kind: FrameKind.Root,
      metadata: { actingBoundary: 'test' },
    };
    _als.enterWith(_linkFrame(root, null));
  }

  /**
   * Test seam — invoke the allowlist gate against a *specific*
   * source URL, bypassing the real Error.stack walk. Lets tests
   * cover both the allow and deny code paths without staging real
   * source files outside the test allowlist. @internal
   */
  public static _checkAllowlistForTest(op: string, url: string): void {
    SecurityApi.assertTestOnly('_checkAllowlistForTest');
    const cached = _allowlistCache.get(url);
    if (cached === true) return;
    if (cached === false) {
      throw new SecurityError(
        `ExecutionContext.${op}() refused from ${url}: ` +
          `only framework files (mud/lib/security/**, mud/api/**, ` +
          `backend/**, mud/lib/command/CommandGiver, *.test.ts) ` +
          `may push or tag call frames`
      );
    }
    const allowed = _frameMutatorAllowlist.some((re) => re.test(url));
    _allowlistCache.set(url, allowed);
    if (!allowed) {
      throw new SecurityError(
        `ExecutionContext.${op}() refused from ${url}: ` +
          `only framework files (mud/lib/security/**, mud/api/**, ` +
          `backend/**, mud/lib/command/CommandGiver, *.test.ts) ` +
          `may push or tag call frames`
      );
    }
  }

  static #nameOf(obj: unknown): string {
    if (obj === null) return 'null';
    if (obj === undefined) return 'undefined';
    if (typeof obj === 'function') return obj.name || '<anonymous>';
    if (typeof obj === 'object') {
      const ctor = (obj as { constructor?: { name?: string } }).constructor;
      return ctor?.name ?? 'object';
    }
    return String(obj);
  }
}
