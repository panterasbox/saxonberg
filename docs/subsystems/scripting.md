# Scripting (v1 engine — the command-native interpreter)

The scripting language is a **real, command-native interpreter** — not a
macro recorder and not a second runtime. Its atoms are the same verbs a
player types at the prompt (`pour`, `say`, `go`), and every command a
script runs goes over the **real command bus** (resolve → validate →
execute), gated and attributed exactly as if hand-typed. A script is just
a *program made of commands*; the engine adds control flow, variables,
values, blocks, and time (coroutines) on top of that one atom.

It shares `EvalScript`'s **philosophy of isolation, not its runtime**.
`EvalScript` (`lib/script/EvalScript.ts`) is a `vm`-sandboxed *TypeScript*
surface for trusted authors; the interpreter here is a *command* surface
for everyone, sandboxed by **resource governance** and the **call-security
gate** rather than a VM. They are distinct tenants of the same
`lib/script/` directory — the physical encoding of that relationship.

Built by `docs/plans/scripting-mvp-plan.md` (P0–P10) over
`docs/requirements/scripting-mvp-requirements.md`. The integrating demo is
cocktail-making at Dave's Bar.

## Why a designed language — the grammar is the boundary

Absorbed from `scripting-slate` § *The load-bearing decisions* (1–4);
the LLM-director and `improv` halves stay in the slate until they exist.

A designed language was chosen over the two obvious surfaces because
each fails in the opposite direction. `eval` (general TypeScript in a
sandbox) is *so* powerful it subsumes everything — which is the problem:
it reaches what nobody sanctioned. A pre-canned reaction menu caps
expression at what was anticipated. A grammar designed to reach exactly
the chosen set **bounds by construction, not by subtraction** — the
builtins are the affordances, the control flow is the expression, and
both sides of that line are authored. That is why it is a *command*
surface: the atoms are the verbs already on the bus, so it conducts the
bus rather than bypassing it (above) and the command-security model
survives unchanged. Timing is control flow for the same reason —
`wait` / `every` / `when` make one authored procedure a coroutine the
scheduler drives, so multi-stage behavior is *one script*, never a set
of triggers smeared across frames. And conditions are MQL because a
bounded, sandboxed query language already existed; reinventing one
inside the script grammar would have been a second boundary to defend.

## What the engine gives you (the surface)

```
pour gin into mixing glass; stir mixing glass      # multi-statement
set $base (spirits where category = gin | first)   # a value, MQL island
if ($base) { pour $base into glass }               # control flow as commands
def martini ($brand) { pour $brand … ; strain … }  # named, parameterized
do martini with Crowsfoot                          # run a named script
wait 5m; say "Last call."                           # coroutine — game-time
every 3m { say "Closing up." }                      # perpetual cadence
# this is a comment                                 # bash-rule line comments
```

Three syntactic facts do all the work: **statements** (separated by `;`
or newline), **blocks** (`{ … }`, a first-class value), and the
**`( )` island** (an expression evaluated by MQL + a tiny infix layer).
Everything else — `if`/`each`/`while`/`def`/`set`/`wait`/`every`/`when` —
is *spelled like a command* but evaluated by the interpreter.

## Grammar & the parser (P1)

The parser is a **pluggable `Parser`** (`lib/command/parsers/script.ts`),
selected by the `shell.parser` setting. It **wraps `msh`, it does not
replace it** — the load-bearing backward-compatibility decision:

- A bare command (no top-level separator, no standalone block) is handed
  **straight to `msh`** and returned as `{ parsed }`. This path is
  *literally msh*, so the parse is **byte-identical** to the old prompt
  (backed by a regression corpus). The default `shell.parser` flipped to
  `script` in P6 precisely because this guarantee makes the flip safe;
  `msh` stays selectable.
- Input with a top-level separator or a standalone `{ }` block (or a
  leading builtin verb) parses to a `Script` AST and returns
  `{ script }`.

The tokenizer is **recursive / delegating, never a flat re-tokenize**.
The only genuinely-new lexical work is statement separators, standalone
blocks, balanced `( )`/`{ }` slicing, `$name`, and `#` line comments.
Everything else is honored by **delegation**:

- **`|` stays reserved** — lexed into the pipe-shaped `Pipeline` AST node.
  v1 executes single-command pipelines only; the node is mandatory anyway
  (the forward-compat commitment, so the value→field binder is built
  general, not replay-specific).
- **`;` / newline separate statements.** A `;` inside `"…"` stays literal
  (the bash rule): `say "a; b"` is one command, `say a; b` is two.
- **`( )` delegates to MQL + infix.** A boundary `(` slices the balanced
  region and stores its **raw inner text** as an `Expr` node — *not*
  re-tokenized at the script level. The interpreter hands it to MQL / the
  infix evaluator at eval time.
- **`{ }` disambiguates by attachment.** A `{` at a token boundary is a
  standalone block; a `{` *glued* after a token (MQL's `coin:{5}`,
  `water:{2 cups}`) is consumed verbatim into the word. Disambiguation is
  strictly by the preceding character, **never by content-guessing**.
- **`$name` / `${name}`** become `VarRef` nodes (frame-first resolution,
  shell-fallback — below). `$` *extends* the shell variable namespace, it
  does not fork it.
- **`#` at a token boundary is a line comment** (the bash rule), skipped
  to end-of-line so authored scripts can be annotated. A glued `#`
  mid-word stays literal; comments never reach the AST, so `format()`
  drops them.

A block's inner text is **parsed once** into a `Script` fragment — the
anti-Tcl keystone: a block is never a re-scanned string.

### AST (`lib/script/ast.ts`)

`Script` → `Pipeline[]` → `Command[]` → `Arg[]`, where `Arg` is
`Literal | VarRef | Expr | Block`. The `Pipeline` node sits between script
and command even in v1 (single-stage), so piping is a later *execution*
feature, not an AST migration.

## The interpreter & execution model (P2 — the keystone)

The interpreter (`lib/script/Interpreter.ts`) is a **synchronous,
effect-yielding generator** — explicitly **not** a recursive `await`
tree-walk. This is the single highest-leverage decision in the build:
suspension (P5 coroutines) and preemption (resource governance) both
reduce to *"stop advancing the generator, persist the position"*.
Retrofitting suspension onto a recursive interpreter would be a rewrite,
so the generator shape is committed in P2, not deferred.

`eval*` methods are generators that `yield` an **`Effect`**:

- `dispatch` — run a bound command `{ command, model, prep }` over the
  bus. The interpreter renders the command line, asks `CommandApi` to
  assemble it to a `{ command, model }`, and yields it; the pump calls
  `CommandGiver._dispatchBound` (the bound tail: resolve → validate →
  execute). The interpreter **conducts the bus, it never bypasses it**.
- `slice` — the preemption yield (below).
- `suspend` — a coroutine `wait` / `every` / `when` (P5).

A **pump** (`drive` / the `Coroutine`) advances the generator, handling
each effect, and is the only async layer. The eval core stays sync, which
is exactly what makes it suspendable.

### Scope, frames & `$` (P2)

`Scope` (`lib/script/Scope.ts`) is the lexical environment: a frame chain
with `define` / `get` / `has` / `assignExisting`, `child()` for nested
blocks. `$x` resolves **frame-first, shell-fallback**: the script frame
first, then a miss delegates to `ShellApi.expandVariables` (so synthetic
shell vars like `$focus` still resolve). `set $x …` writes the frame.

### The block keystone & `( )` island

A **`Block`** (`lib/script/Block.ts`) is a first-class value-object: a
parsed `Script` body + a captured `Scope` (a closure). It is inert — it
carries no execution logic; the interpreter invokes it (`invokeBlock`).
`if`/`each`/`while`/`def`/`every`/`when` all take block args **lazily**
(unevaluated), which is why builtins are interpreter-intrinsic rather than
bus verbs (a bus verb would eagerly evaluate its arguments).

The **`( )` island** is the expression sublanguage. The raw inner text
routes to **MQL** (`MqlApi.resolveOne/Many`) for set-queries, wrapped by a
**deliberately minimal infix layer** (`Expression.ts`): comparison
(`== != < > <= >=`), `and`/`or`/`not`, and emptiness. No precedence
parser, no operator zoo — set-queries pass through to MQL unchanged. The
one **uniform value model** (`Value.ts`: `string | number | boolean |
Stuff | StuffList | Block | void`) is shared by `set` / `$` / `( )` /
block-yield, with **MQL-set-emptiness-as-falsiness** centralized in
`isTruthy` — the commitment that makes piping values into fields uniform.

### Control flow as commands (P3)

`if`/`each`/`while`/`def`/`set` are **interpreter-intrinsic**: spelled
like commands, branched inside `evalCommand` *before* `bindCommand`, taking
raw block/condition args. `each` binds `$it` per item. `def name ($p) {…}`
uses **simple named positional params** (no implicit `it`, no rest /
defaults) and registers a `ScriptDef` (params + body + captured scope).

### Growing the language

The builtin set (`lib/script/builtins.ts`'s `SCRIPT_BUILTINS`) is
deliberately fixed and small — it's the interpreter-intrinsic vocabulary
that needs raw, unevaluated block/condition args (control flow, `def`,
the temporal ops). **Growing the language means adding affordance verbs
over the bus** (an ordinary YAML command, dispatched and gated like any
other), not growing this set. A new intrinsic builtin is rare and
authored out-of-band, only when a form genuinely needs lazy args the bus
dispatch path can't give it.

## Coroutines: scripting in game-time (P5)

A script that says `wait` must not block the prompt. The **`Coroutine`**
(`lib/script/Coroutine.ts`) pumps the generator across **game-clock**
frames and **detaches** on suspend — the prompt returns immediately, the
run resumes later. Four shapes:

- **`wait <dur>`** — one-shot: resume after the duration (`5m`/`30s`/`2h`/
  `1d`/bare-seconds), scheduled on `WorldClockApi.after` (**game-time, never
  a bare `setTimeout`**).
- **await-engaged** — *not* a yielded effect: the pump detects, after a
  dispatch, that the command started a **timed `EngagedMixin` activity**
  and waits for that activity to complete before advancing. This is the
  pacing rule that makes a hand build trickle out step-by-step (the P4
  crafting verbs are the signal — no new events).
- **`every <dur> { block }`** — perpetual cadence; the main run does not
  resume past it.
- **`when (cond) { block }`** — poll the condition; run the block once it's
  truthy, then resume.

> **Game-clock scheduling exists.** `WorldClockApi.after/every/at` return
> cancellable handles riding game-time (`SchedulerApi`'s "layer on top"
> note is stale). The coroutine substrate uses it directly — no adapter.

**Cancellation** (`ScriptAbortReason`): a detached run is registered
per-actor in `ScriptLogic`; `stop`/`cancel` (the barge-in) reaches it via
`ScriptApi.cancelAll`, which aborts an in-flight engaged step so its effect
**never lands** (partial matter stands; no rollback). `every`/`when`
sub-coroutines cancel with the parent.

## Resource governance (the sandbox)

Isolation is **hard**, and every limit is an `AppSettings` key
(`script.*`), tiered by **authorship**:

- a **universal preemption slice** — every `sliceSteps` steps the
  interpreter yields a `slice` effect (`ScheduleApi.schedule(0, …)`), so no
  script monopolizes the event loop;
- a **total ceiling** — `maxSteps` / `maxDispatch` / `maxDepth`, exceeding
  which raises a `ResourceLimitError`.

`ScriptLogic.resolveLimits(authorPath?)` picks the tier: **player-home /
inline** scripts get the tight budget; **released platform content**
(`/platform/… + /stuff/`, `/world/`) the large one. Authorship, not the caller, sets the
ceiling.

### ⚠⚠ Known gap — a coroutine outlives its author's presence

`RUNNING` (the per-actor coroutine registry) is keyed on `stuffId` and
`cancelAll` resolves `currentActor()`, so the only thing that stops a
detached background script is **the player typing `stop`**. Nothing cancels
or suspends on linkdead — `PlayerMixin.onLinkdead` does not reach the registry —
and a coroutine rides `WorldClockApi.after`, which is server-side game time.

> **So a player can `clock on`, start an `every 5m` script, disconnect, and
> the script keeps acting through their body — earning wages.** The AFK gate
> [employment.md](./employment.md) cites as the reason `clock on` is
> voluntary is on **rostering**; nothing gates **acting**.

⭐ **Decided, not yet built:** a player's coroutines **suspend on presence
drop** and resume on reconnect, cancelling at the short clock that already
vacates seats — *a script is a tool you operate, not a deputy that replaces
you*. The same script installed as a cast member's brain is unaffected,
because the NPC is its own principal. See
[agent-coordination-slate](../slates/engine/agent-coordination-slate.md)
§ *Brains and scripts*.

## The two player surfaces (P6)

1. **The prompt is the interpreter.** `shell.parser` defaults to `script`;
   a bare command is still msh (byte-identical), but a multi-statement or
   block line runs as a script. This is how a player gets loops and
   variables with zero ceremony.
2. **Named scripts.** A session `def` persists per-actor (`SESSION_DEFS` in
   `ScriptLogic`, the interpreter's `defs` map) — a `def` typed at one
   prompt is invocable at the next via `do <name> [with <arg>]`
   (`DoController` → `ScriptApi.invoke`, binding the first param from
   `with`). Authored scripts persist in the store (below).

## The store: scripts as a document `kind` (P7)

Scripts are **source text**, not Stuff templates (a template hydrates a
Stuff; a script hydrates nothing) and not git-deployed code. They persist
as **one `kind` of stored document** in the generic, owner-claimed
**document store** — the third path-addressed tree (source / template /
**document**), its own subsystem ([document-store.md](./document-store.md)).
A script is a `StoredDocument` with `kind: 'script'`, `data: { source }`,
keyed on the path (scope encoded):

```
/home/<player>/scripts/<name>     personal (recorded or written)
/world/<world>/scripts/<name>    managed world content
```

The stored `data.source` is the canonical text (what the CMS shows),
**re-parsed on resolution** — no compilation, which is why scripts reach
the runtime-writable tree first. The **split of concerns** is the point:

- **`DocumentApi`** owns *storage* — `read` / `list` / `save` (find-or-
  create), the owner-access gate (an owner owns their own `/home/<self>/`
  branch, else zone / slice-walk), the owner stamp from execution context
  (`getActingAuthor`, never a parameter), and `recordAuthoring` keyed on
  the path (`DocumentLogic` is a named authoring transport in the
  broadened gate). It is **kind-agnostic** — never inspects `data`.
- **`ScriptLogic`** owns the script *semantics* — `saveScript` (→
  `DocumentApi.save(path, 'script', { source })` + invalidate the AST
  cache), `resolveScript` (→ `DocumentApi.read` → parse `data.source` →
  the per-path AST cache the generic store deliberately doesn't keep),
  `invokeByPath`, and `goLive` (the script-specific cache invalidation).

### The CMS third tree

`CmsBackend` is `content | source | document`; `CmsLogic` dispatches the
unified tree / read / stat / write per backend. The document backend is
generic — the record's **`kind`** drives the editor treatment: a `script`
kind is a plain-text code leaf whose write funnels through
`ScriptApi.saveScript` (the script chokepoint: gate + provenance + AST
go-live), and any other kind is its `data` as JSON. So authored scripts
edit-and-go-live in the same explorer as templates and source — and the
tree is ready for the next owned-JSON kind (dorm customization) without a
new backend.

## Demonstration capture and the knowledge ladder — retired (controllers-are-io, D18)

⚠⚠ Both lived here and both are gone from scripting. A hand build used to
**silently** become a script: the build vessel recorded each step's typed
command and the terminal `strain`/`quench`/`plate` ran a `Transcriber` that
wrapped them in `def <recipe> ($brand) { … }` and banked it — in the same
call that minted the crafting **can-make deed**, and with the runner
(`make`) gated on that deed. It was magic the player had no view of, and it
did not even work: the transcript was written under the shared lineage
`templatePath` while the runner read the identity path.

- **The knowledge ladder is crafting's** — every craft mints the deed
  (`RecipeKnowledge` is in `lib/craft/`); see
  [crafting.md § The knowledge ladder](./crafting.md).
- **Nothing is transcribed behind the player's back.** A script is
  something you write (a `def`, or a file in your home `scripts/`). An
  explicit *macro recorder* — record what I do, then *"save this as a
  script?"* — is the replacement, unbuilt:
  [script-runner-decouple-findings-slate](../slates/tech-debt/script-runner-decouple-findings-slate.md).
- **The runner is `do <name> [with <arg>]`**, the shell's named twin of
  `script <body>`, and it is **ungated**: a script is commands, and each
  command meets its own gates exactly as if typed.

## Authored demo content (P10)

The **`panterasbox-lounge` content pack** (`packages/content/panterasbox-lounge/
documents/msh/`) holds the authored exemplars — all **content** over general
substrate, **no bar-specific engine class**:

- `martini.msh.yaml` / `daiquiri.msh.yaml` — parameterized recipe-scripts
  (`def <name> ($brand) { … }`), the authored-as-content twin of what the
  Transcriber emits;
- `last-call.msh.yaml` — the closing-time coroutine (the shift-change
  exemplar): `say` → `wait 5m` → `say` → a perpetual `every` reminder.

The installer's **`msh` document kind** (`kind: 'msh'`, `data: { source }`,
the file's `source:` text) lands each at `/world/lounge/msh/<name>` (the pack's `root:`)
and reconciles it three-way at boot — the live wire (the former
`ScriptSeeder` and the `.script` extension are gone; a one-time boot
migration renamed `kind: 'script'` → `'msh'` and moved the rows). These world scripts are the **`invokeByPath`**
targets (an operator beat or an NPC bartender's brain); they are
deliberately **not** wired into a player's `do` (that resolves the
player's own session `def` or a script saved in their home `scripts/`).

## Relationship to the command pipeline & EvalScript

- **The command pipeline** is the substrate, not a peer. A script is a
  program whose instructions are commands; `dispatch` is `_dispatchBound`,
  the same bound tail a parsed prompt command takes. There is no second
  execution path, no second security model — **gated, attributed,
  re-resolved**, every statement.
- **`EvalScript`** is the contrasting surface: trusted TypeScript in a
  `vm` sandbox for authors who need to reach the raw object model. The
  command interpreter is the everyone-surface: untrusted, command-only,
  sandboxed by resource governance + the call-security gate. Same
  *philosophy of isolation*, different *runtime* — and the reason both
  live in `lib/script/`.

## ⭐⭐ Scripts fail CLOSED (controllers-are-io D23)

A script has nobody to answer a question. Every seam that would prompt
— the cardinality policy (`onExcess: prompt`), `promptForObject`, a
controller's confirm / compose / choice — asks one guard,
`CommandContext.requireInteractive(what)`, which returns the Interactive
or notes `command-rejected { reason: 'needs-input', detail: '<verb>
needs <what> when run from a script' }` and returns `null`. The command
stops; it never waits, and it never gets a silent default (`order`'s
paid mend no longer answers *no*, `wiki purge` no longer proceeds
unconfirmed). ⚠ A prompt reads the COMMAND's Interactive
(`context.interactive`), never one the giver happens to hold — a script
run by a connected player has none. An NPC's `needs-input` also goes
to `DiagnosticApi` (the author's to fix).

⚠ **Why not a script-side prompt queue** (suspend the coroutine, ask the
owner when next online, resume on the answer — the script-interaction
slate's third way out, declined): the coroutine substrate could carry
it, but a script that pauses for a human is no longer a script — it is
a workflow, with a lifetime, an owner who may never return and a resume
path that must survive a reboot. The honest shape is refusal plus the
script passing up front what a prompt would have asked (`--body`, a
`yes`), which also makes a script reproducible. Reopen only on a real
content need.

### ⭐⭐ A script stops at a refusal — and `try … on` handles one (failure-model, 2026-11)

After every dispatched line the coroutine reads the line's status: `ok` and
`partial` go on; **`declined` is a refusal** — the context's own
(`getRefusal()`) when a migrated controller handed one over, else one made
from the first declining note — and **`error` is a defect** (a bug, a
content error). A line the binder refuses (`parse-failed`, `unknown-verb`,
`bind-failed`, `needs-input`, `shape-fall-through`) is a refusal by the same
rule. The refusal is thrown back into the generator at that line's yield,
so the script stops there — unless a `try` handles it:

```
try { open north } on locked { unlock $why.target; open north }
try { fell oak } on locked, /trade/forestry/reasons/wrong-tool { say no } on * { say hm }
```

- The first clause naming the reason runs; `on *` names any refusal. The
  handler's value is the `try`'s; a refusal inside a handler propagates.
- Inside a handler `$why` is the `Refusal` (a `ScriptValue`, truthy):
  `$why.reason` is its canonical code, `$why.<fact>` each fact — the one
  dotted read `Scope.get` knows. No general member access.
- A single thing renders into a command argument as `#<stuffId>`, so
  `unlock $why.target` binds THAT door through the ordinary binder (its
  perception gate and the verb's gates still apply).
- ⛔ **Never catchable**, not even by `on *`: a defect (`ScriptHalted`), a
  resource limit, an engaged step that ended `thrown`, and the two defect
  rows (`went-wrong`, `content-error` — `catchable: false`).
- **At parse**, the script parser walks every `try` and refuses a malformed
  one, an `on` naming a reason no row ships (with the line corrected to the
  nearest code in that directory as a `suggestion` to tap), and a defect's
  reason. A stored script that does not parse is refused with its error,
  never silently *not found*.
- **An engaged step** (`fell`) is awaited; the scheduler stamps how it ended
  (`Engagement.endedBy`). An abort other than `thrown` wakes the script with
  `interrupted` (`$why.abort` is the abort reason); a refusal the step's
  completion returned is thrown the same way — and said only by the stop
  line: a command a script dispatched carries `CommandContext.scriptLine`, and
  the late path words a refusal at once only for a typed command. A script the player `stop`s is
  cancelled — no handler runs. ⚠ The wake fires at the step's EXPECTED end
  (and re-checks), not at the interruption — a deferred seam.
- **The stop is said once** (`ScriptLogic.reportStop`): a refusal with a row
  becomes one `refused` note with `at`, worded through the `script-stopped`
  row (*"The script stopped at `open north`: The lock holds — …"*); a refusal
  with no row (an unmigrated controller, which spoke its own line) or a
  defect keeps its notes and adds one bare `script-stopped` line. A handled
  refusal is not noted and not said.

`try` is the eighth intrinsic builtin: both blocks must stay unevaluated
until the body refuses, which the bus cannot give a verb.

The script binder shares the dispatcher's matcher
(`CommandGiver.matchAffordances`), so `verb@source` binds in a script
exactly as typed: one source → that source's views; a plural scope →
one dispatch per source; a NAME matching several → `needs-input`.

⭐ **A leading `--async` on a multi-statement line** (`--async wait 5;
say done`) detaches the run the way `_executeOne` detaches a controller
body: the input chain frees at once and the detached run fires the one
late envelope when the script settles. `--sync` is accepted and strips.

## File map

| Concern | File |
|---|---|
| Value model + truthiness | `lib/script/Value.ts` |
| AST node types | `lib/script/ast.ts` |
| Block keystone (closure) | `lib/script/Block.ts` |
| Lexical scope / frames | `lib/script/Scope.ts` |
| `( )` infix evaluator | `lib/script/Expression.ts` |
| The generator interpreter | `lib/script/Interpreter.ts` |
| Builtin verb set | `lib/script/builtins.ts` |
| Coroutine pump + cancellation | `lib/script/Coroutine.ts` |
| Abort reasons | `lib/script/AbortReason.ts` |
| The wrapping parser | `lib/command/parsers/script.ts` |
| Document store (scripts ride it) | `lib/document/StoredDocument.ts` + `api/document.ts` + `platform/idea/api/DocumentLogic.ts` ([document-store.md](./document-store.md)) |
| Recipe knowledge ladder (crafting's) | `lib/craft/RecipeKnowledge.ts` — [crafting.md](./crafting.md) |
| Api façade | `api/script.ts` |
| Logic singleton (`/platform/idea/api/script`) | `platform/idea/api/ScriptLogic.ts` |
| `do` verb | `platform/idea/cmd/shell/DoController.ts` + `cmd/shell/do.yaml` |
| Authored demo scripts | `packages/content/panterasbox-lounge/documents/msh/*.msh.yaml` (the `msh` document kind, [content-packs.md](./content-packs.md)) |

## `ScriptApi.mintEvalScratch`

The `eval` verb's scratch singleton (`<jurisdiction>/_eval`) is minted
here rather than in the controller. The mint stamps an identity path so
MQL's path atom can address the scratch and a later bare `eval` can
re-run it — and `Stuff.setTemplatePath` is `ApiOnly`-gated, so a
controller doing it itself dies on the gate. It did: **every**
`eval <code>` was failing on that gate, in the field as well as inside
a circle, until the sandbox build's live pass caught it. See
[sandbox.md](./sandbox.md) for the jurisdiction half.

## The eval sandbox and the import boundary

`EvalScript` (`lib/script/EvalScript.ts`) is the wizard-gated eval
container. Node's `vm` is a capability, so under [the import
boundary](../architecture.md) it may not be imported from the mudlib —
the three vm calls (`new Script`, `createContext`, `runInContext`) live
in `ScriptLogic`, behind `ScriptApi.compileSandboxed` /
`ScriptApi.runSandboxed` and an opaque `CompiledSandbox` handle.

What did **not** move is the part that matters for review: the
`SANDBOX_NAMES` allowlist and the `self`/`target` receiver bindings stay
in `EvalScript`. Deciding what an eval'd script can see is mudlib policy;
assembling that plain object needs no privilege. A reader auditing the
sandbox surface still reads one file, and the planned `isolated-vm`
migration still replaces one function plus its Api counterpart.
