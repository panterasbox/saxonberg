// ScriptLogic — the hot-reloadable logic singleton behind ScriptApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { Script as VmScript, createContext } from "node:vm";
import { refusalLine } from "../../../../services/loader/import-rule";
import { ApiLogic } from "../../../lib/stuff/ApiLogic";
import { CallSecurity, Unshadowable } from "../../../lib/security/decorators";
import { SecurityPolicies } from "../../../lib/security/SecurityPolicies";
import { CommandApi } from "../../../api/command";
import { MixinApi } from "../../../api/mixin";
import { DocumentApi } from "../../../api/document";
import { MessageApi } from "../../../api/message";
import { Mml } from "../../../api/mml";
import { ScheduleApi } from "../../../api/schedule";
import { AppApi } from "../../../api/app";
import { ExecutionContextApi } from "../../../api/execution-context";
import { AppSettingKeys } from "../../../lib/config/AppSettings";
import { StuffApi } from "../../../api/stuff";
import EvalScript from "../EvalScript";
import { Interpreter } from "../../../lib/script/Interpreter";
import { AccessApi } from "../../../api/access";
import { Refusal } from "../../../lib/errors";
import type {
  ResourceLimits,
  DispatchFn,
  ScriptDef,
  DriveResult,
  RescheduleFn,
} from "../../../lib/script/Interpreter";
import type { CommandContext } from "../../../api/command";
import type { Coroutine } from "../../../lib/script/Coroutine";
import type { ScriptAbortReason } from "../../../lib/script/AbortReason";
import type { CompiledSandbox } from "../../../api/script";
import { Scope } from "../../../lib/script/Scope";
import type { Stuff } from "../../../lib/stuff/Stuff";
import type { Sensor } from "../../../lib/message/Sensor";
import type { CommandGiver } from "../../../lib/command/CommandGiver";
import type { Script, Pipeline, Command, Arg } from "../../../lib/script/ast";
import type { ParsedCommand } from "../../../api/command-line";

const ScriptApiCallers = SecurityPolicies.FromModule("/api/script#ScriptApi");

/** The eval under way or waiting on each land, by its scratch's path — the last to settle clears its entry. */
const EVAL_TURNS = new Map<string, Promise<unknown>>();

/**
 * See {@link ScriptApi.withEvalScratch}. ⭐ A land has one scratch, and its
 * evals take turns: the turn covers the run and not only the mint, because
 * the next one destroys this one's scratch. Two at once used to leave two
 * scratches at one path, and every later `eval` there failed until a reboot;
 * whatever is found at the path is cleared, however many.
 *
 * ⚠ An eval whose own code evals on the same land waits for itself, and ends
 * at its time limit.
 */
async function withEvalScratchImpl<T>(
  path: string,
  code: string | null,
  use: (scratch: EvalScript | null) => Promise<T>,
): Promise<T> {
  const turn = (EVAL_TURNS.get(path) ?? Promise.resolve()).then(async () => {
    const standing = StuffApi.findAllByTemplatePath<EvalScript>(path);
    if (code === null) return use(standing.at(-1) ?? null);
    for (const old of standing) StuffApi.destruct(old);
    return use(await mintEvalScratchImpl(path, code));
  });
  // Whoever waits next waits for this one to end, not for it to succeed.
  const ended = turn.catch(() => undefined);
  EVAL_TURNS.set(path, ended);
  void ended.then(() => {
    if (EVAL_TURNS.get(path) === ended) EVAL_TURNS.delete(path);
  });
  return turn;
}

/**
 * Mint the eval scratch singleton at `path`, which nothing stands at.
 *
 * The stamp is the reason this lives behind an Api at all:
 * `Stuff.setTemplatePath` is `ApiOnly`-gated, and `EvalController` is a
 * controller, not Api code.
 *
 * ⭐ A CLONE with a minted identity (user's call, 2026-09-25). It was
 * argued as a `create` exception on the strength of "backed by nothing,
 * gone at restart" — which is a statement about the scratch's LIFETIME,
 * and the doctrine is about whether a person could author the thing.
 * The lineage is `/platform/idea/EvalScript`; the identity is the
 * jurisdiction's. Only the code is patched on, and the code is the one
 * thing nobody authors here.
 */
async function mintEvalScratchImpl(
  path: string,
  code: string,
): Promise<EvalScript> {
  const scratch = await StuffApi.clone<EvalScript>(
    '/platform/idea/EvalScript',
    undefined,
    // identity-keyed-by: lookup — `withEvalScratchImpl` reads the previous
    // scratch back by it. The path is `${parcel}/_eval`, re-derivable from
    // the jurisdiction.
    { asIdentityPath: path },
  );
  scratch.setCode(code);
  return scratch;
}

/* ─────────────────────────── impl ─────────────────────────── */
//
// All logic lives in module-private functions (the `CraftingLogic` /
// `RegardLogic` precedent), so there are no intra-singleton `this.x()`
// calls to trip the gate.

/**
 * The actor a script runs as — derived from the ambient command frame's
 * giver (never a parameter; memory: gated-api-actor-from-context). Null
 * outside a command's synchronous span (a programmatic run with no
 * frame).
 */
function currentActor(): (Stuff & CommandGiver) | null {
  return ExecutionContextApi.getCurrentCommandContext()?.commandGiver ?? null;
}

/**
 * The acting author — transport-agnostic (in-world command-frame giver OR
 * a REST `tagActingAuthor` stamp), the anti-spoof source for the store
 * ops (`saveScript` / `invokeByPath`), which are reached over the CMS
 * REST path where no command frame exists. `runAst`/`invoke` instead use
 * the command-frame giver ({@link currentActor}), which tolerates forced
 * NPC dispatch the author resolver fails closed on.
 */
function currentAuthor(): (Stuff & CommandGiver) | null {
  return (
    (ExecutionContextApi.getActingAuthor() as (Stuff & CommandGiver) | null) ??
    null
  );
}

/** Read a numeric AppSettings value, falling back when unseeded (tests). */
function settingNum(key: string, fallback: number): number {
  try {
    const n = Number(AppApi.setting(key));
    return Number.isFinite(n) && n > 0 ? n : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Resolve the resource ceiling for a run. Tiered by **authorship** —
 * player-home / inline scripts get the tight budget, released platform
 * content (`/platform/`, `/stuff/`, `/world/`, `/trade/`) the large one. v1 only has inline
 * prompt scripts (the path-addressed store is P7), so `authorPath` is
 * absent and the tight tier applies; the platform tier lights up when a
 * stored recipe-script invokes with its `/stuff/…` path.
 */
function resolveLimits(authorPath?: string): ResourceLimits {
  const platform =
    authorPath !== undefined &&
    (authorPath.startsWith("/platform/") || authorPath.startsWith("/stuff/") || authorPath.startsWith("/world/") || authorPath.startsWith("/trade/"));
  return {
    sliceSteps: settingNum(AppSettingKeys.scriptSliceSteps, 1000),
    maxSteps: platform
      ? settingNum(AppSettingKeys.scriptMaxStepsPlatform, 1_000_000)
      : settingNum(AppSettingKeys.scriptMaxStepsPlayer, 10_000),
    maxDispatch: platform
      ? settingNum(AppSettingKeys.scriptMaxDispatchPlatform, 50_000)
      : settingNum(AppSettingKeys.scriptMaxDispatchPlayer, 500),
    maxDepth: platform
      ? settingNum(AppSettingKeys.scriptMaxDepthPlatform, 256)
      : settingNum(AppSettingKeys.scriptMaxDepthPlayer, 64),
  };
}

/**
 * Per-actor registry of running (typically suspended) coroutines —
 * in-memory, keyed on the actor's `stuffId`. Lets `cancelAll` (the
 * `stop`/`cancel` barge-in) reach a detached background script. Module
 * state on the logic singleton; coroutines are transient anyway (they
 * die on restart), so a HMR reload losing the map is harmless.
 */
const RUNNING = new Map<string, Set<Coroutine>>();

function registerCoroutine(actor: Stuff, co: Coroutine): void {
  let set = RUNNING.get(actor.stuffId);
  if (!set) {
    set = new Set();
    RUNNING.set(actor.stuffId, set);
  }
  set.add(co);
}

function deregisterCoroutine(actor: Stuff, co: Coroutine): void {
  const set = RUNNING.get(actor.stuffId);
  if (!set) return;
  set.delete(co);
  if (set.size === 0) RUNNING.delete(actor.stuffId);
}

function cancelAllImpl(reason: ScriptAbortReason): void {
  const actor = currentActor();
  if (actor === null) return;
  const set = RUNNING.get(actor.stuffId);
  if (!set) return;
  for (const co of [...set]) co.cancel(reason); // whenSettled handler deregisters
}

/**
 * Per-actor session `def`'d-command store — in-memory, keyed on
 * `stuffId`. A `def` typed at one prompt lands here and is invocable at
 * the next (via `do <name>`, or directly within a later script). The
 * interpreter writes/reads this map directly (passed as its `defs`), so a
 * `def` persists for the session. Transient (dies on restart), like the
 * coroutine registry.
 */
const SESSION_DEFS = new Map<string, Map<string, ScriptDef>>();

function sessionDefsFor(actor: Stuff): Map<string, ScriptDef> {
  let map = SESSION_DEFS.get(actor.stuffId);
  if (!map) {
    map = new Map();
    SESSION_DEFS.set(actor.stuffId, map);
  }
  return map;
}

/**
 * ⭐ Every `import(…)` in eval'd code, rewritten to a call that rejects
 * with the import guard's line, `eval` in the file's place (cms D24,
 * ruling 17): *"eval may not import mongodb: …"*, the import named as the
 * code passed it.
 *
 * Why a rewrite and not `vm`'s `importModuleDynamically`: a callback there
 * is only invoked under `--experimental-vm-modules`, which the server does
 * not run with; the main context's loader instead would let the import
 * through wherever the loader guard is not registered. This fails closed
 * either way — an `import(` the scan misses (one inside a regex literal)
 * still meets Node's own refusal, because the script is given no import
 * callback at all.
 *
 * The scan skips comments, strings and template text (a `${…}` inside a
 * template is code, and is scanned); `x.import(`, `import.meta` and a
 * method named `import` are not imports.
 */
function refuseImports(code: string): string {
  const MARK = "\u0000";
  const [head, tail] = refusalLine("eval", MARK).split(MARK);
  const refuse =
    `(function (s) { return Promise.reject(new Error(${JSON.stringify(head)} + String(s) + ${JSON.stringify(tail)})); })`;
  let out = "";
  let i = 0;
  /** Open `${` depths of the template literals the scan is inside. */
  const templates: number[] = [];
  let depth = 0;
  const n = code.length;
  while (i < n) {
    const c = code[i]!;
    const next = code[i + 1];
    if (c === "/" && next === "/") {
      const end = code.indexOf("\n", i);
      const stop = end === -1 ? n : end;
      out += code.slice(i, stop);
      i = stop;
    } else if (c === "/" && next === "*") {
      const end = code.indexOf("*/", i + 2);
      const stop = end === -1 ? n : end + 2;
      out += code.slice(i, stop);
      i = stop;
    } else if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && code[j] !== c) j += code[j] === "\\" ? 2 : 1;
      out += code.slice(i, j + 1);
      i = j + 1;
    } else if (c === "`" || (c === "}" && templates.length > 0 && templates[templates.length - 1] === depth)) {
      // Template text, up to its end or the next `${`.
      if (c === "}") templates.pop();
      let j = i + 1;
      while (j < n && code[j] !== "`" && !(code[j] === "$" && code[j + 1] === "{")) j += code[j] === "\\" ? 2 : 1;
      if (j < n && code[j] === "$") {
        templates.push(depth);
        out += code.slice(i, j + 2);
        i = j + 2;
      } else {
        out += code.slice(i, j + 1);
        i = j + 1;
      }
    } else if (
      c === "i" &&
      code.startsWith("import", i) &&
      !/[\w$.]/.test(code[i - 1] ?? "") &&
      /^import\s*\(/.test(code.slice(i, i + 64)) &&
      !isMethodNamedImport(code, i)
    ) {
      out += refuse;
      i += "import".length;
    } else {
      if (c === "{") depth++;
      else if (c === "}") depth--;
      out += c;
      i++;
    }
  }
  return out;
}

/**
 * Is the `import(` at `at` a method's definition (`{ import(q) { … } }`)
 * rather than an import: its parentheses close onto a `{`.
 */
function isMethodNamedImport(code: string, at: number): boolean {
  let i = code.indexOf("(", at);
  let parens = 0;
  for (; i < code.length; i++) {
    if (code[i] === "(") parens++;
    else if (code[i] === ")" && --parens === 0) break;
  }
  return /^\)\s*\{/.test(code.slice(i, i + 64));
}

/** `eval.timeoutMs`'s default when the caller names none. */
const DEFAULT_EVAL_TIMEOUT_MS = 5_000;

/** V8's own execution-timeout error, rewritten in the setting's words. */
function timedOut(err: unknown, budget: number): Error | null {
  if ((err as { code?: string } | null)?.code !== 'ERR_SCRIPT_EXECUTION_TIMEOUT') {
    return null;
  }
  return new Error(`eval: timed out after ${budget} ms (eval.timeoutMs)`);
}

function isThenable(v: unknown): v is PromiseLike<unknown> {
  return (
    v !== null &&
    (typeof v === 'object' || typeof v === 'function') &&
    typeof (v as { then?: unknown }).then === 'function'
  );
}

/**
 * The preemption-slice reschedule — one macrotask via ScheduleApi. A slice
 * the run's access token stops (cms D9) tells the run, then resolves so the
 * pump sees it was ended.
 */
function makeReschedule(): RescheduleFn {
  return (onStop) =>
    new Promise<void>((resolve) => {
      ScheduleApi.schedule(0, () => resolve(), {
        onStop: () => {
          onStop();
          resolve();
        },
      });
    });
}

/** The bound-tail dispatch primitive for `actor` (re-resolved each run). */
function dispatchFor(actor: Stuff & CommandGiver): DispatchFn {
  return (command, model, prep, source, line) => actor._dispatchBound(command, model, prep, source, line);
}

/** The actor's home script path: `<home>/scripts/<name>`. */
function homeScriptPath(actor: Stuff, name: string): string | null {
  const home = MixinApi.isWorkspace(actor) ? actor.getHomePath() : null;
  return home !== null ? `${home}/scripts/${name}` : null;
}

/**
 * Load a named script the actor saved in their home store
 * (`/home/<identity>/scripts/<name>`), running its source to register the
 * `def`, then returning it. Re-resolved per call (cached until `goLive`) —
 * so an edit to the saved script reaches the next `do`. The stored source
 * is a `def …` (no dispatch), so the loader run completes synchronously.
 *
 * ⚠ Only what the PLAYER saved: nothing writes here on their behalf (the
 * manual build used to transcribe a recipe-script here; see crafting.md
 * § The knowledge ladder).
 */
async function loadHomeScript(
  actor: Stuff & CommandGiver,
  name: string,
  defs: Map<string, ScriptDef>,
): Promise<ScriptDef | undefined> {
  const path = homeScriptPath(actor, name);
  if (path === null) return undefined;
  const ast = await resolveScriptImpl(path, actor);
  if (ast === null) return undefined;
  const loader = new Interpreter(actor, resolveLimits(path), defs);
  await loader.drive(ast, new Scope(), dispatchFor(actor), makeReschedule());
  return defs.get(name);
}

/**
 * Start a coroutine over `ast` in `scope`, register it for cancellation,
 * wire settle handling (deregister + abort scene), and **detach** —
 * returning once the run first suspends or completes (so a `wait`-bearing
 * script doesn't block the prompt). Pre-detach notes ride the ambient
 * command envelope. Shared by `runAst` and `invoke`.
 */
async function startAndDetach(
  actor: Stuff & CommandGiver,
  interpreter: Interpreter,
  ast: Script,
  scope: Scope,
  context?: CommandContext,
): Promise<void> {
  const co = interpreter.startCoroutine(
    ast,
    scope,
    dispatchFor(actor),
    makeReschedule(),
  );
  registerCoroutine(actor, co);

  await co.whenFirstYield();
  // ⭐ The verb that started the script hands over ITS context (`do`,
  // `script`): the frame carries the dispatcher's outer context, and a
  // stop noted there would ride no envelope at all.
  const ctx = context ?? ExecutionContextApi.getCurrentCommandContext();
  for (const note of interpreter.getNotes()) ctx?.note(note);
  // ⭐ Settled before it ever detached: the stop is reported on this
  // command's envelope. Otherwise it is reported late, when it settles.
  const state = co.getState();
  if (state === "done" || state === "cancelled") {
    const result = await co.whenSettled();
    deregisterCoroutine(actor, co);
    await reportStop(actor, result, ctx ?? null);
    return;
  }
  void co.whenSettled().then(async (result) => {
    deregisterCoroutine(actor, co);
    await reportStop(actor, result, null);
  });
}

/**
 * ⭐⭐ **Say once where a script stopped and why** (failure-model D5).
 *
 *  - A refusal whose reason has a row: nothing else has spoken, so the
 *    command notes ONE `refused` — the refusal's own code and facts, with
 *    `at` — and the emit sweep words it through `script-stopped`. Late (the
 *    script had detached), the same line goes to the player at once.
 *  - A refusal with no row (an unmigrated controller, which already said
 *    its own line), or a defect: its notes ride as before, and one bare
 *    `script-stopped` line is added.
 *  - Any other abort (a resource limit, a cancel): said as before.
 */
async function reportStop(
  actor: Stuff & CommandGiver,
  result: DriveResult,
  ctx: CommandContext | null,
): Promise<void> {
  if (result.aborted === undefined) return;
  // ⭐ Its access token stopped it (cms D9): the `Stopped:` line was told at
  // the step, and nothing more is said.
  if (result.aborted === "token-stopped") return;
  const stopped = result.stopped;
  if (stopped === undefined) {
    if (!MixinApi.isSensor(actor)) return;
    MessageApi.scene(actor as Stuff & Sensor)
      .topic("shell.error")
      .toSelf(
        Mml.compose`The script stopped (${result.aborted}${
          result.detail ? `: ${result.detail}` : ""
        }).`,
      )
      .send();
    return;
  }
  const refusal = stopped.refusal;
  if (refusal !== null && (await CommandApi.reasons().find(refusal.reason)) !== null) {
    if (ctx !== null) ctx.refuse(refusal);
    else await CommandApi.reportFailure(refusal);
    return;
  }
  // In the frame: the stop rides AFTER the line's own notes (a defect's
  // sentence first, then where the script stopped), worded at emit.
  if (ctx !== null) {
    for (const note of stopped.notes) ctx.note(note);
    ctx.refuse({ reason: "script-stopped", facts: { line: stopped.line } });
    return;
  }
  if (!MixinApi.isSensor(actor)) return;
  const worded = await CommandApi.wordReason("script-stopped", { line: stopped.line }).catch(() => null);
  const topic = worded?.topic ?? "shell.error";
  MessageApi.scene(actor as Stuff & Sensor)
    .topic(topic)
    .toSelf(worded?.line ?? Mml.compose`The script stopped at ${stopped.line}.`)
    .send();
}

async function runAstImpl(ast: Script, authorPath?: string, context?: CommandContext): Promise<void> {
  const actor = currentActor();
  if (actor === null) return; // no actor in context — nothing to run as
  const interpreter = new Interpreter(
    actor,
    resolveLimits(authorPath),
    sessionDefsFor(actor),
  );
  await startAndDetach(actor, interpreter, ast, new Scope(), context);
}

/**
 * Invoke a named session script with positional args (the `do
 * <name>` path). Looks up the `def`'d script on the acting actor, binds
 * its params in a child of the def's captured scope (the closure), and
 * runs the body — paced by the same coroutine as any script. Returns
 * `false` when no such script is defined (the caller declines).
 */
async function invokeImpl(name: string, args: string[], context?: CommandContext): Promise<boolean> {
  // The acting author (transport-agnostic), so a script loaded by path
  // (`invokeByPath`, also author-keyed) and the session-`def` it
  // registered resolve under the same actor — the same giver in a
  // non-forced command frame as `currentActor`.
  const actor = currentAuthor();
  if (actor === null) return false;
  const defs = sessionDefsFor(actor);
  // A session `def` wins; otherwise load a script the actor saved in
  // their home store.
  const def = defs.get(name) ?? (await loadHomeScript(actor, name, defs));
  if (!def) return false;
  const interpreter = new Interpreter(actor, resolveLimits(), defs);
  const callScope = def.scope.child();
  def.params.forEach((param, i) => callScope.define(param, args[i]));
  await startAndDetach(actor, interpreter, def.body, callScope, context);
  return true;
}

/* ─────────────── scripts over the document store (P7) ─────────── */
//
// Scripts are one **kind** of stored document (`kind: 'msh'`,
// `data: { source }`) in the generic path-addressed `DocumentApi` store.
// ScriptLogic owns the script *semantics* — parse source → AST, the AST
// cache, and the script-specific go-live — while `DocumentApi` owns the
// storage, the owner-access gate, and provenance.

/** The document-store `kind` scripts are persisted under (`msh`). */
/** The document kind a script is stored as (declared at `/platform/kinds/shell/msh`). */
const SCRIPT_KIND = 'msh';

/**
 * Parsed-AST cache keyed on path — the resolve-by-path hot path (the one
 * cache the generic store deliberately doesn't keep, since an AST is
 * script-specific). `goLive(path)` invalidates an entry (the
 * `HotReloadApi.reload` analog), so a CMS edit or a re-record reaches the
 * next invocation without a restart. In-memory; rebuilt lazily.
 */
const RESOLVE_CACHE = new Map<string, Script>();

/** Convert a single bare `ParsedCommand` into a one-statement `Script`. */
function parsedToScript(parsed: ParsedCommand): Script {
  const args: Arg[] = parsed.rawTokens
    .slice(1)
    .map((token) => ({ kind: "literal", value: token.raw }));
  const command: Command = { kind: "command", word: parsed.verb, args };
  return { kind: "script", statements: [{ kind: "pipeline", commands: [command] }] };
}

/** Parse stored source text into a `Script` AST; a parse error throws a `parse-failed` refusal. */
async function parseSourceToScript(
  source: string,
  actor: Stuff & CommandGiver,
): Promise<Script | null> {
  const parser = await CommandApi.resolveParser("script");
  const location = MixinApi.isContainable(actor) ? actor.getContainer() : null;
  const result = await parser.parse(source, {
    commandGiver: actor,
    location,
    available: actor.getAvailableCommands(),
  });
  if (result.script !== undefined) return result.script.ast;
  if (result.parsed !== undefined) return parsedToScript(result.parsed);
  // ⭐ A stored script that does not parse is REFUSED with its error, never
  // silently "not found" (failure-model D5).
  throw new Refusal("parse-failed", { detail: result.error ?? "the script does not parse" });
}

/** The source text of the script stored at `path`, or null. */
async function readScriptSource(path: string): Promise<string | null> {
  const doc = await DocumentApi.read(path);
  if (!doc || doc.getKind() !== SCRIPT_KIND) return null;
  const source = doc.getData().source;
  return typeof source === "string" ? source : null;
}

/** Resolve a stored script at `path` to its parsed AST (cached). */
async function resolveScriptImpl(
  path: string,
  actor: Stuff & CommandGiver,
): Promise<Script | null> {
  // ⭐ The cache is shared across readers, so the read rule is asked BEFORE
  // it (privacy-holes D3): a script somebody else cached is still theirs.
  if (!(await AccessApi.mayRead(path))) throw new Refusal('document-read-denied', { path });
  const cached = RESOLVE_CACHE.get(path);
  if (cached) return cached;
  const source = await readScriptSource(path);
  if (source === null) return null;
  const ast = await parseSourceToScript(source, actor);
  if (ast === null) return null;
  RESOLVE_CACHE.set(path, ast);
  return ast;
}

/**
 * Persist a script's source to the document store as `kind: 'msh'`,
 * `data: { source }`. The owner-access gate, owner stamp, and provenance
 * all live in `DocumentApi.save` (the store chokepoint); ScriptLogic adds
 * only the script-specific go-live — invalidate the AST cache so the next
 * invocation re-parses.
 */
async function saveScriptImpl(path: string, source: string, expected?: string): Promise<string> {
  const version = await DocumentApi.save(path, SCRIPT_KIND, { source }, expected);
  RESOLVE_CACHE.delete(path);
  return version;
}

async function invokeByPathImpl(path: string): Promise<boolean> {
  const actor = currentAuthor();
  if (actor === null) return false;
  const ast = await resolveScriptImpl(path, actor);
  if (ast === null) return false;
  const interpreter = new Interpreter(
    actor,
    resolveLimits(path),
    sessionDefsFor(actor),
  );
  await startAndDetach(actor, interpreter, ast, new Scope());
  return true;
}

async function runImpl(text: string, context?: CommandContext): Promise<void> {
  const actor = currentActor();
  if (actor === null) return;
  const parser = await CommandApi.resolveParser("script");
  const location = MixinApi.isContainable(actor) ? actor.getContainer() : null;
  const result = await parser.parse(text, {
    commandGiver: actor,
    location,
    available: actor.getAvailableCommands(),
  });
  if (result.script !== undefined) {
    await runAstImpl(result.script.ast, undefined, context);
    return;
  }
  if (result.error !== undefined) throw new Error(result.error);
  // A bare command / bound result: run it through the normal pipeline.
  await actor.executeCommand(text);
}

/* ──────────────────────── format (AST → source) ──────────────── */
//
// The inverse of the script parser: walk the AST and emit canonical
// language source. Statements join with `; `, pipeline stages with
// ` | `; a block renders `{ … }` recursively. Literals carry their
// verbatim source slice (quotes intact), so the round-trip is exact.

function formatScript(ast: Script): string {
  return ast.statements.map(formatPipeline).join("; ");
}

function formatPipeline(pipeline: Pipeline): string {
  return pipeline.commands.map(formatCommand).join(" | ");
}

function formatCommand(command: Command): string {
  const parts = [command.word, ...command.args.map(formatArg)];
  return parts.join(" ");
}

function formatArg(arg: Arg): string {
  switch (arg.kind) {
    case "literal":
      return arg.value;
    case "var":
      return `$${arg.name}`;
    case "expr":
      return `(${arg.source})`;
    case "block":
      return `{ ${formatScript(arg.body)} }`;
  }
}

/**
 * ScriptLogic — the hot-reloadable logic singleton behind
 * {@link ScriptApi}.
 *
 * Lives at `/platform/idea/api/script` (a stateless `Stuff` singleton, no backing
 * `Template`); `ScriptApi`'s statics forward here via
 * `StuffApi.singletonSync`. All run/define/cancel logic lives in
 * module-private functions, so there are no intra-singleton `this.x()`
 * calls to trip the gate. Each public method carries the `FromModule`
 * gate.
 *
 * @internal
 */
@Unshadowable
export class ScriptLogic extends ApiLogic {
  /** See {@link ScriptApi.runAst}. */
  @CallSecurity(ScriptApiCallers)
  public async runAst(ast: Script): Promise<void> {
    return runAstImpl(ast);
  }

  /** See {@link ScriptApi.run}. */
  @CallSecurity(ScriptApiCallers)
  public async run(text: string, context?: CommandContext): Promise<void> {
    return runImpl(text, context);
  }

  /** See {@link ScriptApi.cancelAll}. */
  @CallSecurity(ScriptApiCallers)
  public cancelAll(reason: ScriptAbortReason): void {
    cancelAllImpl(reason);
  }

  /** See {@link ScriptApi.invoke}. */
  @CallSecurity(ScriptApiCallers)
  public async invoke(name: string, args: string[], context?: CommandContext): Promise<boolean> {
    return invokeImpl(name, args, context);
  }

  /** See {@link ScriptApi.saveScript}. */
  @CallSecurity(ScriptApiCallers)
  public async saveScript(path: string, source: string, expected?: string): Promise<string> {
    return saveScriptImpl(path, source, expected);
  }

  /** See {@link ScriptApi.goLive}. */
  @CallSecurity(ScriptApiCallers)
  public goLive(path: string): void {
    RESOLVE_CACHE.delete(path);
  }

  /** See {@link ScriptApi.invokeByPath}. */
  @CallSecurity(ScriptApiCallers)
  public async invokeByPath(path: string): Promise<boolean> {
    return invokeByPathImpl(path);
  }

  /** See {@link ScriptApi.format}. */
  @CallSecurity(ScriptApiCallers)
  public format(ast: Script): string {
    return formatScript(ast);
  }

  /** See {@link ScriptApi.compileSandboxed}. */
  @CallSecurity(ScriptApiCallers)
  public compileSandboxed(code: string): CompiledSandbox {
    // Box into the opaque handle. Safe by construction: `CompiledSandbox`
    // has no structure, so the only value that can reach `runSandboxed`
    // is one this line produced.
    // ⭐ eval'd code imports nothing at all (cms D24): it is handed the Api
    // facades. An `import()` in it is refused with the import guard's own
    // line, `eval` in the file's place (ruling 17) — see `refuseImports`.
    return new VmScript(refuseImports(code)) as unknown as CompiledSandbox;
  }

  /** See {@link ScriptApi.runSandboxed}. */
  @CallSecurity(ScriptApiCallers)
  public async runSandboxed(
    host: EvalScript,
    compiled: CompiledSandbox,
    sandbox: Record<string, unknown>,
    opts?: { timeoutMs?: number },
  ): Promise<unknown> {
    // ⭐ Through an access token (the MCP build, D5): eval is authoring
    // TypeScript, so it asks `write:source`, held to the token's extent by
    // the jurisdiction it runs in. Every eval passes here — `eval`'s
    // controller asks the same before it mints anything, so a refused
    // line is told plainly; this is the guarantee behind it.
    const jurisdiction = ExecutionContextApi.getJurisdictionBound() ?? ExecutionContextApi.getCircleScope() ?? '/';
    const agentRefused = AccessApi.agentRefusal('write:source', jurisdiction);
    if (agentRefused !== null) throw agentRefused;
    const budget = opts?.timeoutMs ?? DEFAULT_EVAL_TIMEOUT_MS;
    const started = Date.now();
    // ⛔ NOT `microtaskMode: 'afterEvaluate'`, though it would let V8
    // stop a microtask loop: on Node 22, terminating execution inside
    // that queue's drain while async hooks are on (and AsyncLocalStorage
    // — every call frame here — turns them on) ABORTS THE PROCESS
    // (`Assertion failed: (env_->execution_async_id()) == (0)`, found by
    // this build's tests, 2026-10-30). A runaway eval must never cost the
    // world more than the eval.
    let result: unknown;
    try {
      // Unbox — see `compileSandboxed`; nothing else mints a CompiledSandbox.
      // ⭐ Inside the script's own frame (privacy-holes D14): every call
      // the code makes — and every continuation it awaits — has the
      // EvalScript as its caller, never this singleton.
      result = host.enterSandbox(() =>
        (compiled as unknown as VmScript).runInContext(
          createContext(sandbox),
          { timeout: budget },
        ),
      );
    } catch (err) {
      throw timedOut(err, budget) ?? err;
    }
    if (!isThenable(result)) return result;
    // The awaited tail runs on the host's own queue, past V8's `timeout`:
    // it is raced against what is left of the budget. (The sandbox also
    // refuses every Api call past the deadline — EvalScript's facade —
    // so a runaway that keeps calling into the world stops there.)
    const left = Math.max(0, budget - (Date.now() - started));
    let handle: ReturnType<typeof ScheduleApi.schedule> | null = null;
    const deadline = new Promise<never>((_, reject) => {
      handle = ScheduleApi.schedule(left, () =>
        reject(
          new Error(
            `eval: timed out after ${budget} ms (eval.timeoutMs) — the ` +
              'body was abandoned; host work it had already started (a ' +
              'clone, a save) may still finish',
          ),
        ),
      );
    });
    try {
      return await Promise.race([Promise.resolve(result), deadline]);
    } finally {
      if (handle !== null) ScheduleApi.cancel(handle);
    }
  }

  /** See {@link ScriptApi.withEvalScratch}. */
  @CallSecurity(ScriptApiCallers)
  public async withEvalScratch<T>(
    path: string,
    code: string | null,
    use: (scratch: EvalScript | null) => Promise<T>,
  ): Promise<T> {
    return withEvalScratchImpl(path, code, use);
  }
}
