# Command Routing

The path between a parsed command and "the world has changed and the
player's client knows it." MVC: a **YAML view** declares the verb
and its argument shape, a **CommandModel** is the bound input the
controller consumes, and a **CommandController** is the body that
mutates the world.

Discovery is per-giver and contextual. Every Stuff that touches the
executor — the giver itself, things in its inventory, things in its
environment, peer CommandGivers — can contribute commands. The
contributions ride on a per-giver **recency stack** maintained by
`CommandGiverMixin`; `ContainmentApi.move` and `ShadowApi.attach` /
`detach` push and pop entries as the world changes. Dispatch walks the
stack newest-first, filters by verb, and resolves same-verb collisions
at the assemble stage (shape vs bind) — see "Dynamic contributions"
below for the runtime-decline pattern that replaces the retired
`pass: true` chain-of-responsibility.

For tokenization, parser pluggability, and the `msh` shell, see
[command-parsing.md](./command-parsing.md).

The shape lives in:

- `packages/server/src/mud/api/command.ts` — `CommandApi`,
  `CommandContext` (incl. the accumulator factory
  `createCommandContext`), `CommandModel`, the YAML view types,
  validator path resolver, recency-stack orchestration helpers,
  auto-escalation table.
- `packages/server/src/mud/lib/command/CommandGiver.ts` — the
  `CommandGiverMixin` (per-giver recency stack and `executeCommand`
  dispatch loop).
- `packages/server/src/mud/lib/command/Focused.ts` — the
  `FocusedMixin` (focus fragment, pronoun memory, `focus` self-bucket
  contribution, `$focus` synthetic var). Composed onto Avatars via
  `Shell`.
- `packages/server/src/mud/lib/command/CommandDefinition.ts` — the
  loaded YAML view, validated against `cmd/command.schema.json`.
- `packages/server/src/mud/lib/command/CommandController.ts` — the
  abstract base controllers extend.
- `packages/server/src/mud/lib/command/validators/<name>.ts` —
  per-validator modules (no registry; YAML references them by path).
- `packages/content/platform/content/platform/cmd/**/*.yaml` — command views
  (declarative; the `command-view` document kind, served store-first —
  see [command-spec.md](./command-spec.md)).
- `packages/server/src/mud/lib/command/command.schema.json` — Ajv schema the
  YAML loader validates against.
- `packages/server/src/mud/platform/idea/cmd/*Controller.ts` — controllers.

## End-to-end flow

```
[client] CommandBar onSend(text)
   │  websocketClient.send({ type: 'command',
   │                         payload: { text, fields? } })  ← fields = body side-channel
   ▼
[server] Backend → Application.processUserMessage → backend/inbound/command.ts handleCommand
   │  resolves Interactive → Avatar → Location
   ▼
avatar.executeCommand(text, { interactive })          ← CommandGiverMixin
   │  proxy intercept tags FrameKind.Command, mints commandId/executionId,
   │  builds CommandContext { commandGiver, location, interactive,
   │                          commandText, executionId, commandId,
   │                          verb: '', command: <placeholder> }
   │
   ├─ resolveActorParser(actor)            ← reads `shell.parser` setting
   │     CommandApi.resolveParser('msh') → Parser
   ├─ parser.parse(text, parserCtx)        → ParseResult
   │     (msh; LLM parsers can short-circuit with { bound })
   │     see command-parsing.md
   │
   ├─ if ParseResult.parsed AND isAlias(giver):
   │     ShellApi.expandAliases(parsed, giver) → ParsedCommand
   │     (verb-position alias substitution; sets context.aliasExpansion
   │     when an alias fires) — see shell-alias.md. Skipped on the bound
   │     branch (LLM parsers chose the verb directly).
   │
   ├─ emit input echo MessageFrame at shell.diagnostic.{info|warn}
   │     (payload kind: 'issued'; see messaging.md)
   │
   ├─ if ParseResult.parsed: _runChain
   │     this.getAffordances().filter(a => a.command.hasVerb(verb))  → Affordance[]
   │     for each match (newest first):
   │       ctx = CommandApi.createCommandContext({ ... })  ← fresh per attempt
   │       CommandApi.assemble(parsed, command)            → ModelData | error
   │       on shape error → discard ctx; continue (try next match)
   │       on bind error  → emit command-rejected note on outer ctx; stop
   │       CommandApi.resolveModel(model, ctx)             → MQL only
   │       await CommandApi.preloadValidatorDeps(cmd, ctx, ← async preload phase
   │             resolved, subcommandHint)
   │       CommandApi.runValidators(resolved, ctx)         → sync validators
   │         a FIELD validator's refusal (an argument of the wrong kind)
   │         → keep the first refusal; continue (try next match). The
   │         first refusal stands if no later view claims the line; a
   │         verb-level refusal (about the actor) still stops (potash,
   │         2026-10-21: two views of `pour` now coexist by target)
   │       _executeOne:
   │         StuffApi.clone('/platform/idea/cmd/' + cmd.controller)
   │         await controller.execute(model, ctx)          ← returns void
   │         StuffApi.destruct(controller)
   │         (controller-error caught by outer try/catch → controller-error note)
   │
   │   after _runChain: dispatcher walks accumulator notes,
   │   per framework-emitted failure note fires a scene on
   │   shell.error so a bad command surfaces WHY
   │   without client-side envelope rendering (see § Envelope
   │   vs scene split below).
   │
   ├─ if ParseResult.bound: skip parse + match,
   │     run resolveModel + preloadValidatorDeps + runValidators +
   │     _executeOne directly.
   │
   ▼
dispatcher reads accumulator on the claiming ctx
   │
   ▼
onEnvelope(actor, { type: 'dispatch-response', dispatchId,
                                  outcome: { status, notes } })
```

The MVC mapping inside that pipeline:

| MVC role | Concrete artifact | Lives in |
|---|---|---|
| **View** | YAML file declaring verbs, args, options, subcommands | the platform pack's `content/platform/cmd/**/*.yaml` (a `command-view` document at runtime) |
| **Model** | `CommandModel` — `Record<string, FieldValue \| undefined> & { subcommand? }` | runtime only |
| **Controller** | `CommandController<T>` subclass extending `Idea`; `execute()` returns `void` and emits outcome via `ctx.note(...)` | `mud/platform/idea/cmd/*Controller.ts` |

Controllers are templated `Idea` Stuff. Each controller file has a
matching template row shipped by the **platform pack** at
`packages/content/platform/content/platform/idea/cmd/<category>/<Name>Controller.yaml`
(installed at `/platform/idea/cmd/<category>/<Name>Controller` by
`PackApi.install` — there is no `mud/seeds/` tree and no
`SeederManager` since content-packs wave 3). Dispatch
clones a fresh instance per execution via `StuffApi.clone` (which
consults `HotReloadApi` automatically — see
[hot-reload.md](./hot-reload.md)) and destructs after `execute`
resolves. The clone-per-execution semantic isolates state across
commands; the destruct keeps `StuffApi`'s indexes from accumulating.

### The command body side-channel

The inbound command frame carries an optional structured companion to
the typed line:

```typescript
{ type: 'command', payload: { text: string, fields?: Record<string, unknown> } }
```

`text` is the command line, parsed and matched exactly as above; `fields`
is a **body side-channel** the client supplies out-of-band (e.g. a forum
composer's multi-line body that has no clean single-line form — see
[forums.md](./forums.md)). After a command binds its model,
`executeCommand` calls `CommandApi.overlayBodyFields(model, fields,
command)` to overlay the side-channel onto the bound model.

The overlay is **structurally narrow by design**: a `fields` entry can
only reach a `payload:`-block field (structured-only) or a *designated
body field* — a `greedy: true` `string` positional arg. Options (flags)
and `object` / MQL selectors are **unreachable** — `overlayBodyFields`
skips any key that isn't a payload field or the greedy-string body arg,
so the side-channel can never fill a selector or toggle a flag. There is
no string-less dispatch path: the verb still comes from `text`, and only
the prose body rides the side-channel. When both an inline greedy body
and a side-channel body are supplied, the side-channel wins
(`model[k]` is overwritten); values that fail coercion are left unset so
downstream validation rejects them.

## Concepts

### `CommandContext`

The **request context** threaded through the pipeline: both the
read-only data bundle controllers and validators inspect AND the
accumulator they emit signals onto. One interface; the methods are
the contract.

```ts
interface CommandContext {
  // Data (populated by the dispatcher before execute()):
  commandGiver: Stuff & CommandGiver;
  interactive?: Interactive;        // optional — cascaded/NPC commands omit
  location: Location;
  commandText: string;
  executionId: string;              // dispatch id (call-stack tracking)
  commandId: string;                // attribution id (frame metadata)
  verb: string;                     // populated by matcher
  command: CommandDefinition;       // populated by matcher
  commandSource: Stuff;             // the Stuff that afforded this command
                                    // (giver for innate, granting item
                                    // otherwise; giver fallback on the
                                    // bound/programmatic paths) — see
                                    // § Affordance attribution
  aliasExpansion?: AliasExpansionInfo;

  // Accumulator:
  note(n: Note): void;              // append a note; auto-escalates status
  setStatus(s: Status): void;       // pin status explicitly
  getNotes(): readonly Note[];      // dispatcher reads after execute()
  getStatus(): Status;              // current escalated/pinned status
}
```

Construction is via `CommandApi.createCommandContext({ ... })` — the
factory hides the accumulator state behind a private impl class so
tests and production code share one shape.

**Lifetime: per-`_executeOne` attempt.** `_runChain` mints a fresh
context for each assemble-stage match; only the claiming attempt's
context becomes the dispatch-response envelope. Shape-fall-through
attempts are discarded along with their (untouched) contexts.
Pre-match failures (unknown verb, parse error, bind error) report on
the outer ctx.

`commandGiver` is typed as `Stuff & CommandGiver` rather than
`Avatar`. Controllers narrow with `MixinApi.isX(obj)` predicates when
they need a subclass surface. The dispatch path is the same for an
NPC issuing commands programmatically or a future "disembodied
executor."

`executionId` and `commandId` are both `nanoid()`s but serve different
roles. `executionId` rides on the input echo's payload so log consumers
can correlate diagnostics back to one keystroke. `commandId` rides on
every frame composed during the synchronous span of the call AND
becomes the `dispatchId` on the response envelope; see
[call-security.md § Command Attribution](./call-security.md) and
[response-envelope.md](./response-envelope.md).

The four accumulator methods:

- `note(n: Note)` — append a typed note to the dispatch's outcome.
  Each `Note` is one of the 16 v1 kinds (see
  [response-envelope.md § Notes](./response-envelope.md)); status
  auto-escalates by the strongest-seen rank unless `setStatus` pinned
  a value.
- `setStatus(s: Status)` — pin `'ok' | 'partial' | 'declined' |
  'error'` explicitly. Subsequent notes still accumulate but won't
  override the pinned value. Rare — auto-escalation is usually right.
- `getNotes()` / `getStatus()` — accessors the dispatcher uses after
  `execute()` returns to assemble the envelope. Controllers don't
  typically read these themselves.

### `CommandModel`

The flat, controller-facing record of bound field values. The matcher
writes positional values, option values, and (when the verb is
subcommanded) the active subcommand into a single `ModelData` map:

```ts
type FieldValue = boolean | string | number | Stuff | FieldValue[];
type ModelData = Record<string, FieldValue | undefined>;

type CommandModel = ModelData & {
  subcommand?: string;
};
```

Concrete controllers narrow further by extending `CommandModel` with
their typed fields:

```ts
interface DropModel extends CommandModel {
  targets: Stuff[];
}

class DropController extends CommandController<DropModel> {
  execute(model: DropModel, ctx: CommandContext): void {
    for (const target of model.targets) { /* ... */ }
  }
}
```

The matcher guarantees that fields the YAML marks `required: true`
are present, and that `type: object` fields arrive as a
`MqlOneResult` / `MqlManyResult` wrapper (whose `.stuff` is the
bound `Stuff` or `Stuff[]`) — MQL resolution and zero-hits failure
both happen in `resolveModel` before validators run, and validators
in turn run before the controller fires.

### Pre-controller failure paths

The dispatcher emits structured notes for every failure path before
the controller's `execute()` runs. The six `command-rejected`
reasons:

| Reason                | Emitted at                                                       | ctx       |
|-----------------------|------------------------------------------------------------------|-----------|
| `parse-failed`        | `executeCommand` parse-error branch                              | outer     |
| `unknown-verb`        | `_runChain` empty match list                                     | outer     |
| `shape-fall-through`  | `_runChain` after every match's `assemble` returned a shape error | outer     |
| `bind-failed`         | `_runChain` on assemble's bind error                             | outer     |
| `unknown-subcommand`  | `_runChain` on assemble's `error: 'unknown-subcommand'` — the typed subcommand isn't declared in the YAML | outer     |
| `missing-subcommand`  | `_executeOne` when a subcommand was needed but absent            | attempt   |

The `unknown-subcommand` / `missing-subcommand` distinction is
load-bearing: the first is a player typo (`prompt foo` where the
YAML knows only `cancel`), caught at assemble before any
controller is cloned. The second is a controller-side decision
when `model.subcommand` is `undefined` (the player typed just the
verb) and the verb's per-subcommand controller resolution can't
pick a default — only the controller knows whether bare `verb`
should pick a default subcommand or fail. Controllers therefore
ship NO `default:` switch case for unknown subcommands; the
framework already handled that path.

Plus two pre-execute kinds from the resolve / validate pipeline
(`resolveModel` for MQL, `runValidators` for sync validator checks,
with `preloadValidatorDeps` awaited in between):

- `mql-error { field, stage, detail }` — wraps MQL resolve calls; on
  throw the dispatcher emits the note and short-circuits the
  dispatch. `stage` is `'desugar' | 'lex' | 'parse' | 'resolve'`.
- `validator-failed { field?, validator, detail }` — every time a
  validator returns a string. The `validator` label is the scope
  (`'verb'` / `'field'` / `'option'` / `'payload'` / `'subcommand:X'`).

Controller exceptions are caught by the dispatcher's outer try/catch
around `_executeOne` and emitted as
`controller-error { controller, detail }`. Controllers don't need
their own try/catch for this — they're free to throw on programmatic-
contract violations.

Full note shapes and the auto-escalation table live in
[response-envelope.md](./response-envelope.md).

### `CommandContributions`

The static a class declares to add commands to the recency stack:

```ts
class Rock extends Stuff /* ... */ {
  static commandContributions: CommandContributions = {
    self: [],
    inventory: [],
    environment: ['inventory/throw.yaml'], // whoever holds me, at any depth
    peers: ['inventory/throw.yaml'],       // whoever stands where I lie
  };
}
```

**Every bucket names its RECEIVER, from the declaring object's point of
view.** Read them as "who gets this verb because of where I am":

| Bucket | Receiver |
|---|---|
| `self` | me |
| `inventory` | everything nested **inside** me, at any depth *(recursive)* |
| `environment` | my container **chain**, outward, at any depth *(recursive)* |
| `peers` | my siblings — and, one **passable** exit away, an agent's only |

⚠⚠ **`self` is read off only three kinds of host**: a command giver (a
person's own verbs), a shadow (lent to the host it rides) and a hosted
update (an aether app's, granted to the implant's host). On anything else
it is **dead** — a held pick declaring `repair` in `self` affords it to
nobody. A thing you hold grants through `environment`, a thing you stand
beside through `peers`, a room through `inventory`. `lint:self-contributions`
gates it ([lint-family.md](../lint-family.md)).

⚠ `inventory` used to be named from the *receiver's* side — "commands
the host gains when this thing is in its inventory" — while the other
three were named from the contributor's. That is why a wand declaring
`inventory` was not talking about the wand's inventory, and why nobody
could state what a bucket meant without reading the dispatch. The
buckets are now uniformly directional; a verb a held item confers on
its holder is `environment` (it grants **outward**), and a verb a
grounded item confers on the room is `peers`.

**The reach is recursive because MQL targeting is.** A command can name
a rock inside a bag inside your pack, so the rock's verb has to reach
you from there; before, verb availability was direct-containment-scoped
while targeting was arbitrarily nested. It worked only by accident —
the bag was Tangible too and afforded the same verb itself — and the
accident stops covering the moment a verb comes from a rarer mixin (an
instrument in a case that affords nothing).

`peers` reaches one hop through **passable** exits only: a blocked exit
or a shut door stops it, because a verb lighting up through a closed
door would claim a reach the world does not have.

⚠ A class that builds its buckets **at runtime** rather than as a
static literal is invisible to `grep static commandContributions` —
`Behaved` and `applyShadowDeltaImpl` are the two today (the tool's
runtime bucket left with `InstanceContributor`, `85c7d47c5`). The shadow one matters most: a shadow must
distribute exactly as its host would, never with a different reach.

Mixins, concrete Stuff classes, and shadows all use the same shape.
Each filename resolves through `CommandApi.getCommand` and is loaded
once per file; the resulting `CommandDefinition` is shared across
every host that contributes it.

### ⚠⚠ There is ONE record of verb affordances, and this is it

`static commandContributions` on a class and every mixin in its chain.
Nothing else. If you want to know what verbs an object confers, you read
its ancestry; if you want to change them, you edit a static.

#### ⭐⭐⭐ And the record is GATED now — `lint:reachability`, arm A

Every command view in the game is named by a `commandContributions`
static somewhere, or carries a top-level `unreachable:` key saying why
not. A **zero invariant**, not a ceiling: a view costs its author one
static or one line, so the figure never scales with content and never
has to drift up.

The census opened at **fifteen dead views** — `walk`, `dismount`,
`fold`, `unfold`, `prompt`, `transfer`, `subdivide`, `wind`, `adjust`,
`drive`, `flourish`, `swim`, and (held, with the reason in a field)
`lock`, `unlock`, `fly`. Each shipped a view, a controller, a controller
row, and usually an arg gate. Each answered *"I don't understand"* to
every player alive. ⚠⚠ **Eleven of them had PASSING controller unit
tests**, because a controller test is handed a pre-built model and
therefore passes happily over a verb that does not exist — the point
made at *"a whole verb can be unreachable while its controller's tests
are green"* further down this file, measured.

⚠ **It is a STATIC census and it never runs the resolver.** The gate
reads class statics off disk and YAML off disk; it boots nothing,
instantiates nothing, resolves no affordance for any target, and carries
no table of which verbs suit which targets. *"Not a gate, and it must
never become one"* below is about the runtime affordance resolver, and
still holds.

The remedy this serves is the doctrine two sections down — **afford
statically, decline diegetically.** A verb that is simply absent teaches
nothing; the gate is what makes an absence cost somebody a sentence
instead of a build.

There was a second record. `commandContributions` is class-level, so it
cannot express "contribute X only when this *instance's* state holds",
and an optional `InstanceContributor` seam
(`getInstanceContributions()`) closed that gap — consulted at the
`inventory`/`environment`/`peers` containment-delta push sites and
merged with the statics. Two consumers used it: `BehavedMixin` afforded
`talk` only when the host carried a dialogue tree, and `ToolMixin` read
a tool's verbs off its authored `capabilities[].verbs`. **It is gone**,
and so is `capabilities[].verbs`.

Why it had to go:

- **Two records of one fact.** An author had two ways to hang a verb on
  an object and no rule for choosing; which one applied depended on
  whether the object happened to compose `ToolMixin`.
- **Two vocabularies.** The row-level form said `placement: reachable |
  carried` where the statics say `environment` / `peers` / `self` /
  `inventory` — a coarser rename of a subset, unable to express `self`
  or `inventory` at all.
- **It drifted, exactly as a duplicated fact does.** The shaker and the
  mixing glass each carried the identical six-verb list `pour stir
  strain garnish serve mix` — the BAR's verb set, not the shaker's —
  because those were the two rows with a `capabilities` block to hang a
  list on. The stations that host the work afforded nothing.
- **A hot-path hook, try/catch-swallowed**, so a throwing host silently
  afforded nothing rather than failing loudly.
- **The client reasons about how verbs are afforded.** A verb set that
  varies with authored data the client cannot see is one it cannot
  reason about.

**Afford statically, decline diegetically.** The conditional cases the
seam served are the controller's job, and the codebase already had the
pattern: a broken anvil keeps affording `hammer` and the controller
declines on the capability. So every Behaved host affords `talk` and
`TalkController` answers *"<npc> has nothing to say"*. Trying and being
told is discoverable; a verb that is simply absent teaches nothing.

Where per-instance variation was *real*, it was a class all along: an
instrument that performs a distinct working is a distinct kind of thing,
and a capability pack ships classes. That also fixes a cross-pack leak
for free — each pack's classes name only its own views, so the kernel
can never name a trade's verb (see [crafting.md](./crafting.md)).

## ⭐ Affordance categories — the radial's fixed geometry

Every `AffordanceEntry` carries a `category`: `perception`,
`manipulation`, `social`, `movement`. The client's radial maps them to
**fixed compass positions** — perception north, manipulation east,
social west, movement south.

⚠⚠ **The geometry must not reflow to fit the available verbs.** Muscle
memory across objects is the entire point; a menu that reflows has
none. A quadrant with nothing in it renders empty rather than being
collapsed away.

- A `disabled` verb renders dimmed with **the validator's verbatim
  reason** — *"a public noticeboard isn't alive"*, *"you can't change
  posture on a public noticeboard"*. Never a paraphrase: the reason is
  the teaching.
- A `pending-operand` verb opens the right prompt rather than guessing,
  and the entry names the field.
- The centre chip is *name · kind · N mixins*. The **kind** is the
  server's answer via `kindFor`, running the same gates
  the prose path uses, so a masked being reads `npc` in the menu and in
  the scrollback alike rather than one surface giving the other away.
  It is not derived client-side from the composition, which would be a
  second taxonomy.

⚠ Refusals are capped at three per quadrant with a derived
`+N more refused`. Found by driving: uncapped, a common object produced
a scrolling wall of ~40 verbs, which buries the afforded ones the menu
exists to show.

⚠ **Both lists are filtered, and filtering means DELETION.** A verb the
viewer is not entitled to know about is absent — never present and
flagged — because a response that admits a hidden verb exists leaks the
fact that it exists.

⚠ The radial opens from an element that carries a `stuffId`. Transcript
nouns emitted through identity-less MML tags carry none, so the radial
cannot open from those — the residue of the S2 identity-tag work, not a
property of this surface.

## Recency stack

Per-giver, chronological. Each entry is `(source, bucket,
CommandDefinition[], seq)`. `'self'` is at index 0 and never removed;
inventory / environment / peer entries push and pop as the world
changes.

⭐ **The stack is a record of what the giver bears** (aether-devices D1):
`getCommandSources(bucket)` lists the sources in one bucket — for
`environment`, every carried thing at any depth that affords a verb
outward, kept exact on every move by the containment chokepoint. The
augment conferral leg reads it to find a phone in a pocket without walking
the carried tree.

```ts
interface RecencyEntry {
  source: RecencySource;       // 'self' | Stuff
  bucket: RecencyBucket;       // 'self' | 'inventory' | 'environment' | 'peers'
  commands: CommandDefinition[];
  seq: number;                 // monotonic; debug aid + stable order tiebreaker
}
```

Idempotency is by `(source, bucket)`. A single source can land
multiple entries when its class declares contributions to several
buckets — e.g. a Visible NPC contributing both `environment` and
`peers`. Pop-by-source removes every entry sourced from that source
across all buckets in one call.

`getAvailableCommands()` walks the stack newest-first and concatenates
each entry's commands, **without dedup**. The "I just walked into the
room" override of "the throne in here" comes from the chain-of-
responsibility — both `sit` controllers run in order; either claims
or passes.

**Within a single source (most-derived first).** When a concrete
class and the mixins it composes both contribute the same verb on
the `self` bucket, `collectSelfDefs` walks the prototype chain and
pushes the concrete `commandContributions` ahead of every mixin
layer. The push order is the dispatch order, so the concrete class's
override of a mixin verb wins. This is the same composition order
`MixinApi.queryMixins` uses for predicate dispatch.

### Why there is no `static affords`, and why MML carries no verb list

(Graduated from the client slate § 4.2, 2026-09.) The client spec once
proposed a `static affords` beside `fieldMeta` on every verb-conferring
mixin. **Not built**: `static commandContributions` is already
directional and recursive (`self` · `inventory` · `environment` ·
`peers`), authored across the whole tree and introspectable, and it
carries reach semantics `affords` would not. A second taxonomy describing
what the first already knows is the exact error the spec itself rejected
in its earlier `kind` registry.

**MML must not carry the verb list**, for three reasons that each
suffice: *bloat* (twenty tagged nouns × a dozen verbs dwarfs the prose),
*staleness* (a frame sits in scrollback forever; a door tagged `unlock`
ten minutes ago is now a lie), and *viewer-dependence* (the true menu is
a function of `(id, viewer, now)`, and MML is a snapshot of *then*). The
radial therefore opens on a stable skeleton and resolves the volatile
half live — unavailable verbs dim with their reason, new ones fill in —
and the category slots never reflow (perception north, manipulation
east, social west, movement south), so muscle memory survives a menu
whose verbs you have never seen.

**The `mx` composition digest was cut for the same three reasons.**
Composition is not stable either — `getActiveMixins` unions in augments,
implants, species innates and on-shift conferral — so a digest in
scrollback goes stale exactly as a verb list would; it is redundant with
the `stuff-id` beside it; and hand-authored `<thing mx="…">` is reachable
through the `item` Liquid filter and `Mml.fromMarkup`, so it could drift
irreconcilably. A bitvector over 149 mixins was longer than the sparse
list. Composition rides the resolver, cached per `stuff-id`.

### Affordance attribution — source, not category

> **`analyze` is what you can work out. `measure` is what an instrument
> tells you.** `Avatar.commandContributions` affords `analyze` on `self`
> and not `measure`; `measure` is afforded solely by the instruments in
> `platform/thing/instrument/`. A new instrument affords `measure`;
> nothing should ever put `measure` on a body (graduated from the
> instrumentation slate, 2026-09).

Every binding records the **source Stuff** that afforded it
(`RecencyEntry.source`). When a verb can be granted by more than one
kind of source — a wielded instrument, a learned skill object, a worn
implant, or innate `'self'` — a consumer that wants to vary behaviour
(prose, precision, cost) inspects *that source object's* own state and
interface. The source's type **is** the discriminator; there is no
provisioning-category enum. A skill that grants `analyze` arrives as a
skill object on `source`; a controller asks the source how to render
through ordinary polymorphism, never a `switch (kind)`. `bucket` rides
along as a cheap "where did this flow from" hint — nothing branches on
it.

This is standing state, not per-execution metadata. "What can I do, and
what grants me each ability" is answerable with no command running — a
capability panel, a "why can I do this?" inspector, an NPC reasoning
about its own kit. Two surfaces read one record:

- **Introspection — `getAffordances(): Affordance[]`.** The
  source-preserving sibling of `getAvailableCommands()` on
  `CommandGiverMixin`: the same newest-first recency walk, but each
  command paired with the resolved affording `source` and its `bucket`:

  ```ts
  interface Affordance {
    command: CommandDefinition;
    source: Stuff;            // resolved: the giver itself when entry.source === 'self'
    bucket: RecencyBucket;
  }
  ```

  The `'self'` sentinel resolves to the giver instance, so every
  record's `source` is a concrete `Stuff` — a consumer always sees "an
  object that afforded this." `getAvailableCommands()` is the flattened
  projection (`getAffordances().map((a) => a.command)`), unchanged from
  the outside.

- **Dispatch — `CommandContext.commandSource`.** When `_runChain`
  matches the parsed verb it matches against affordances (not bare
  defs), so the claiming match arrives paired with its resolved source;
  that source is threaded onto `CommandContext.commandSource` (beside
  `command: CommandDefinition`) so the controller reads the affording
  object directly. On paths with no contextual match step — the
  LLM-parser `bound` short-circuit, programmatic/cascaded dispatch,
  pre-match failures — `commandSource` falls back to the giver (the
  `outer` context carries the giver default). It is always a concrete
  `Stuff`, never undefined.

Nothing is added to `CommandDefinition`: it is a load-once shared
flyweight (`CommandApi.#commands`, one instance per YAML), so per-source
state cannot live on it. There is no central registry of source kinds.
New kinds are pure additions — a class that contributes commands
through the existing `pushCommandSource` seam and answers whatever the
reader asks of its own object.

The live consumer is the server-only `affordances` system verb
(`platform/idea/cmd/system/AffordancesController`): it lists the actor's
available commands annotated by affording source (innate vs the
granting item, distinguished by identity-comparing `source` to the
giver — not a tag) and reads its own `ctx.commandSource` to show what
afforded the listing itself. The first consumer that varies *rendering*
by source rides the first build that adds a second non-innate source
kind (a skill, an implant); the seam is in place.

> Supersedes the former `verb-provisioning-slate`, retired 2026-06-12.
> That slate's `via.kind` taxonomy (innate / skill / instrument /
> implant / consumable / ambient) re-encoded as an enum the attribution
> the stack already holds losslessly as `source`; its five "paths" are
> just source objects of different classes.

### Ownership: ContainmentApi orchestrates, mixin holds state

The mutation surface (`pushCommandSource`, `popCommandSource`,
`resetCommandSources`) is `@Final @Unshadowable`. Buffs, polymorph
effects, and hood/disguise shadows can't corrupt the stack by
intercepting these methods.

The orchestration sits in `CommandApi.applyContainmentDelta` and
`CommandApi.applyShadowDelta`, called from `ContainmentApi.move` and
`ShadowApi.attach` / `detach` after the underlying state change
succeeds. Splitting state from triggering keeps `CommandGiverMixin`'s
lifecycle hooks (`onContainableAdded` etc.) free of bookkeeping
responsibility — those hooks are subclass extension points, not
`@Final`, so a shadow could intercept them. The seal lives where it
needs to: on the surface the orchestration calls.

The on-attach delta from `ContainmentApi.move`:

- If `dest` is a `CommandGiver`, push `item.commandContributions.inventory`.
- If `dest` is a Location, walk each `CommandGiver` in
  `dest.getContents()` and push `item.commandContributions.{environment,peers}`
  on each (peers only when `item` is itself a `CommandGiver`).
- If `item` is itself a `CommandGiver` and entered a new container,
  call `item.resetCommandSources('self-moved')` to drop the prior
  env+peers slice, then push contributions from each new neighbor.

The detach delta is the symmetric pop: a single `popCommandSource(item)`
on the source-side giver and on each sibling sweeps every bucket
that source contributed to.

### ⭐ `which` — the stack, read back to the player (the which build)

The recency stack is what the line accepts; `which` is that list shown to the
person who types. `CommandApi.which(viewer, { thing?, verb?, clashes? })` reads
`viewer.getAffordances()` — the dispatcher's own list, not a description of it
— behind the radial's two gates (the source is the viewer's own, carried, or
perceived; an Identifiable thing must be identified for its own verbs to show).
It groups by source, each source worded by the thing itself
(`Containable.whereFor(viewer)` — *in your right hand*, *you're carrying*, *on
the shelf*, *here*, *nearby*; `AetherHosted.whereFor`; `Slotted.slotWord`),
merges sources giving the same verbs from the same place into one group (*the
shoes, the trousers and the shirt you're wearing*), and orders by the rarest
verb. Each verb also carries where it came from — `from`, the class or mixin
whose OWN `commandContributions` lists it (a walk up the source's prototype
chain, own property only), `reach` (held · beside · yours) and its `view` —
which the card's tooltip shows.
The body's own verbs (the `'self'` entry) are the *usual* line; what the `Good`
rung itself contributes is the *anything you're carrying* line. Each verb's
state is `evaluateAffordance`'s, the same validator words the radial shows.
Each kind of question is its own typed slot (owner, review — a string slot
that resolves things is an antipattern, antipatterns.md § A string slot that
names things): `which <thing>` is an `object` arg the binder names (within
`~reachable`; a name that binds nothing is `not-in-reach`, never read as bare
`which`, and the card names a next-door source without a link to ask it), and
`which --verb <verb>` a string option — who gives it, each meaning and its
`thing::verb` when one word is two commands (two different VIEWS; the same
view from many things is one command), or `nothing-gives-verb` (never what
WOULD give it), or `no-such-verb`. Nothing else is volunteered:
`which --clashes` answers ONLY the words that are two commands here (usually
none). ⛔ *What can I do with this* was built as `--to` and pulled — a verb's
objects play roles no answer can guess (command-line-reflection-slate).
`CommandApi.whichRelations` lists the `~` words (`lib/relation/BuiltinRelations.ts`
+ `relationsFor`). It is a read, never a gate: every verb it lists is one the
line accepts (`command-which.test.ts`, *listed ⇒ accepted*).

⭐ **The stack pokes `WhichSource`.** The three sealed mutators each
`SubscriptionApi.poke(SUBSCRIPTION_SOURCES.which, giver)`; a source nobody
subscribed to is not standing, so the poke costs nothing. The `shell.control`
schema push (`emitSchemaDelta`, `getCommandSchemaPayload`) is **retired**: its
one `schema:reset` on first connection went to a client whose handler keeps
only `control:clear`.

### ⭐ The affordance audit (the which build, 2026-11-23)

`which` was the first thing to show a player every verb and where it comes
from, so the build took a census of every `commandContributions` (243 files).
Only two wide-rung mixins put verbs outside `self`, both in `peers`:
`TangibleMixin` (`throw`, on every `Thing` and `Agent`) made every body and
every bolted-down fixture in a room throwable, and `IntegrityMixin` (`ring`, on
every `Good`/`Vessel`) made every rope and loaf ring. Both lost `peers`: you
throw, or tap, what you hold. A bell is struck where it hangs —
`RingableMixin` carries the `peers` `ring`. The rule the audit leaves: **a thing
in your hand gives you the verbs for handling it; a thing in the room gives
only what it does where it stands.**

⭐ **Next door, only someone you can address** (found by the which drive):
`peerScopesOf` counts the rooms one passable exit away so you can see who is
next door well enough to address them — and the plaza was offering the shop
counter's `buy` and the hearth's `stoke` from the next room. Across an exit
only an **agent** contributes `peers`, either way round (the containment and
the shadow paths alike); in your own room everything does. And a `self` entry
that is not an app — a caster's `cast`, pushed with the spell catalogue as its
source — is the body's own, so `which` puts it on the usual line.

⭐ **A seller's stock gives nothing** (found live in review): the `peers` walk
goes one level into open things in the room, and the shop counter's goods
for sale offered `tie`, `coil`, `read` to everyone. It no longer reaches into
a `ForSale` holder (in either direction): goods on a counter are the house's
until bought.

## Stage 1 — Ingress

The client sends `{ type: 'command', payload: { text } }` via
WebSocket. `Backend` plants a Root frame via
`runRoot(Backend, 'processUserMessage', ...)`. `processUserMessage`
resolves the `Interactive` and dispatches on `message.type` through
the `inboundHandlers` table (`backend/inbound/index.ts`); the
command channel lands in `handleCommand` (`backend/inbound/command.ts`),
which:

1. Looks up the `Interactive` for this socket; rejects with `error`
   payload if there's no active character.
2. Trims the inbound text. An empty command line short-circuits to a
   `prompt-refresh` envelope (no parser, no controller) rather than
   running input — see `backend/inbound/command.ts:29-41`.
3. Resolves `interactive.holder` to an `Avatar`, reads its current
   environment as `Location`, and calls
   `avatar.executeCommand(text, { interactive })`.

`executeCommand`'s body does the rest: the proxy gate has already
pushed a frame, the body tags it `FrameKind.Command`, mints
`commandId` and `executionId`, builds the `CommandContext`, and
plants `commandContext` + `causingCommandId` on the live frame's
metadata so downstream Scene / Mudlog calls auto-attribute.

A structured ingress path also exists at the Api layer:
`CommandApi.assembleFromStructured` (`api/command.ts:1586`) takes
`{ verb, subcommand?, fields, raw? }`, skips the parser, and feeds
the same resolve / preload / validate / controller stack downstream
— intended for widget input where the client has already chosen the
verb. The `raw` string is an opaque audit hint; the server logs it
but does not parse or trust it. **Substrate exists, not yet wired to
an inbound message type** — `backend/inbound/command.ts` handles only
the free-text `{ text }` shape today; no inbound handler reaches
`assembleFromStructured`.

### ⭐ Stage 1½ — the compulsion gate

Before `executeCommand` tags its frame, it asks whether this command is the
giver's own act (its player's line, its brain, a continuation it started,
the system, or the giver's own code below its `forceCommand`). If it is
not — another body's code is asking — the gate parses the line itself
(the body's parser, then the body's aliases), requires every view that
claims it to say `compellable: consent` with a controller class that
agrees, asks the body's own Interactive, and only then lets the ordinary
pipeline run. Every refusal (`not-compellable`, `cannot-consent`,
`compel-declined`) is thrown to the compelling code; no validator, binder
or controller has run. See [call-security.md § Compulsion](./call-security.md).

### ⭐ Stage 1¾ — refusing agents (the MCP build, 2026-12)

Once the dispatcher has resolved the view and the shape that claims the
line, and **before validators, binding and the controller**, it asks
`CommandDefinition.agentRefusal(sub)` whenever
`ExecutionContextApi.getActingAgent()` is set: the view's (or the
subcommand's) `agents: refused` refuses `agent-refused` (`{ verb }`). It
reads the **mark on the root**, not the connection, so the bound and script
paths (`_dispatchBound`) ask it too, and the `;word` catalog-emote branch
(`_runCatalogEmote`, taken before any verb is matched) asks the `emote`
view's answer (it names the emote's own word); a `:text` line IS `emote`. See [access-tokens.md](./access-tokens.md) and
[command-spec.md § `agents:`](./command-spec.md).

## Stage 2 — Parsing

Delegated. The dispatcher resolves the actor's parser (`shell.parser`
setting, default `'msh'`), calls `parser.parse(text, parserCtx)`,
and dispatches on the `ParseResult`:

- `{ parsed }` → run match → assemble → resolve → execute.
- `{ bound }` → skip match + assemble; run resolve → execute.
- `{ error }` → fail the command with the parser's summary.

For tokenization rules, `RawToken` shape, escape handling, the
single-quote-as-literal convention, and `format()` round-trip, see
[command-parsing.md](./command-parsing.md).

## Stage 3 — Matching

### ⭐⭐ `source::verb` — the scope filter, first (controllers-are-io D2)

`_runChain` runs in three parts, in order: ① the scope filter, ② the
chain (below), ③ the other offer. ① and the verb filter live in
`CommandGiver.matchAffordances(parsed)`, which the script binder
(`Interpreter.bindCommand`) shares, so a typed line and a scripted one
are read one way.

- **Unscoped** (no `@` on the verb token): `matches` is today's verb
  filter, byte-identical.
- **Scoped**: the scope resolves as MQL with the binder's own context
  (`scope: 'reachable'` — `me`, `here`, `#id` anchor; a bare name
  searches what the giver can reach). An affordance is FROM a source
  `s` when `a.source === s`, or `s` is the giver and `a.bucket ===
  'self'` (`me::cast`). Nothing resolved → `command-rejected:
  source-not-found`; resolved, none affording the verb →
  `source-affords-nothing`; both prosed by the dispatcher.
- **Several affording sources**: a set or a count named on purpose
  (`@inventory`, `@"all watches"`, `@"2 watches"`) is a **batch** —
  `_runChain` once per source, each its own attempt ctx, every note
  folded onto the outer ctx (one envelope; an `--async` attempt fires
  its own late one). A NAME matching several goes through
  `applyCardinalityPolicy({type: 'object', onExcess: 'prompt'})`: the
  player is asked; a script or NPC is refused `needs-input` and never
  waits.
- ⭐ **The source fills the slot it fits** (`assemble(…, {scopeSource})`):
  the first positional object slot whose `requires:` the source
  satisfies — nothing typed there → the source is bound (`#<id>`); a
  typed word that matches the source → the source wins the slot; a
  typed word that does not → the typed words win. A view with no such
  slot (`me::say hello`) binds as unscoped.

### ⭐ ③ The other offer (D3)

When the chain settles on a refusal — a field's `validator-failed` or
a `controller-rejected` on the claiming attempt — `_otherOffer` probes
every remaining same-verb affordance from a DIFFERENT source (not the
giver's own `self` verbs) with the binder alone: `assemble` with that
source as `scopeSource`, `resolveModel(…, {speculative: true})` (no
focus, no pronoun memory) on a ctx with **no Interactive** (nothing
prompts), preloads, validators. **The controller is never run.** The
first that passes becomes an `other-offer {verb, source, scopedForm}`
note, prosed: *"The ripe wheat also answers `harvest` —
`here:i:wheat:[2]::harvest`."* The scoped form is derived by one rule —
`me` · `me:i:<handle>` · `here` · `here:i:<handle>` · `<handle>`, with
MQL's `:[n]` index when ambiguous — and **proved by resolving it once**
(`#<id>` when nothing worded proves out). ⚠ MQL's contents operator is
`:i`, and the natural ordinal (`2nd wheat`) only desugars at a query's
head, so the index is the formal `:[n]`.

### The chain

`_runChain` filters the giver's affordances (`getAffordances()`) to
those whose command verb (case-insensitive) matches the parsed verb —
keeping each match paired with its affording `source` for
`CommandContext.commandSource` (see § Affordance attribution). The
dispatcher walks each match in order (newest first) calling
`CommandApi.assemble`:

```ts
type AssembleResult =
  | { model: CommandModel }
  | { error: 'shape'; summary }                 // fall through to next match
  | { error: 'bind'; summary }                  // stop the chain
  | { error: 'unknown-subcommand';              // stop the chain
      subcommand: string; available: string[] };
```

`assemble` binds the parsed tokens to the YAML's args and options:

1. Verb-scoped options before any subcommand or positional.
2. Subcommand selection (if the YAML declares `subcommands:`).
3. Subcommand-scoped options + remaining positionals.
4. Positional binding against the active `args:` array.

**Shape vs bind vs unknown-subcommand is the chain-of-responsibility
hinge.** The assemble stage is now the *only* chain-of-responsibility
tier — the execute-stage `pass: true` retired with the
response-envelope landing.

- `shape` error → "this YAML's grammar didn't fit" (pattern
  mismatch, missing required positional, leftover positionals) —
  the dispatcher falls through to the next match.
- ⭐ a **field-validator refusal** (`validator-failed`, `validator:
  'field'` — an argument's own gate, `requires:` included) → "this view
  fits the line but not these objects": when another view of the verb
  remains, the dispatcher tries it, and reports the FIRST such refusal
  only if no later view takes the line (ceramics, 2026-10-22). Two views
  can share a shape and differ only in what their arguments must be —
  crafting's `pour <spirit> into <vessel>` (a vessel you build in) and
  bulk's `pour <source> into <target>` — and an ingot in hand affords the
  first, so `pour ladle into pit` stopped at its gate.
- `bind` error → "user typed something that fits the shape but
  not the spec" (unknown option at scope, malformed option value,
  repeated non-multi option, boolean given a value) — the chain
  stops with `command-rejected { reason: 'bind-failed' }`.
- `unknown-subcommand` error → "the YAML declares subcommands and
  this name isn't one of them" — the chain stops with
  `command-rejected { reason: 'unknown-subcommand', detail:
  "unknown subcommand 'X'; valid: a, b, c" }`. Carries the typed
  name and the available list on the result so the dispatcher can
  format the prose. This is dispatcher-side: by the time a
  controller runs, `model.subcommand` is guaranteed to be either
  `undefined` (player typed bare verb) or a declared name.

The split is what lets a room override a verb without breaking the
original: if the user's input doesn't fit the override's shape, the
chain naturally finds the original; if it fits the override's shape
but the override has a real binding problem, the user gets a real
error rather than silently re-binding against something else.
Unknown-subcommand is treated like bind (chain-stopping rather than
fall-through) because a verb that DOES declare subcommands has
already claimed the namespace — falling through to a flat-args verb
would mask the typo, not recover from it. Runtime-decline cases (the
Throne example) ride on **dynamic contributions** instead — see
Stage 5.

The `args:` array is ordered: index 0 is positional slot 0, index 1
is slot 1, etc. Each arg carries its own `name`, so YAML-formatter
key sort doesn't matter. Three load-time invariants enforced by
`CommandDefinition.validate`:

1. **Field-name uniqueness** across positionals and options at every
   reachable scope — except mutually-exclusive syntax variants /
   subcommands, which can reuse names.
2. **Greedy must be last.** A `greedy: true` arg is the final entry
   in its `args:` array. Greedy consumes the remainder of the input
   verbatim — whitespace preserved, escapes processed, quotes literal.
3. **No required after optional.** A `required: true` arg cannot
   follow a `required: false` arg in the same array. Greedy is
   `required: true` by definition unless explicitly `required: false`.

When the matcher stamps a subcommand, it lands on the model under the
reserved key `subcommand` (the constant `SUBCOMMAND_FIELD` in
`api/command.ts`). YAMLs with `subcommands:` cannot declare a field
or option named `subcommand` — caught at load time.

### Phase 3a — opt-in subcommand → flat-args fallthrough

Most subcommanded verbs (`measure`, `alias`, `prompt`, `analyze`,
`settings`, `cockpit`, `var`) want unknown first tokens to surface
as `unknown-subcommand`. A small minority — `chat` is the
canonical example — want unknown first tokens to fall through
into a bare-form positional bind: `chat <channel> <msg>` is a
post; `chat list` is a subcommand; both grammars coexist on the
same verb.

A YAML opts in via the verb-level `fallthrough: true` flag,
which the schema enforces alongside both `args:` and
`subcommands:`. The flag relaxes the load-time invariant that
makes the two fields mutually exclusive. Without the flag,
unknown-subcommand is still the default.

At match time, when Phase 2 (subcommand resolution) sees a word
token that isn't a known subcommand and the verb has
`fallthrough: true`, the matcher does NOT consume the token —
it falls through to Phase 4 (positional bind) against the
top-level `args:` array. If the bind fails, the matcher surfaces
the original `unknown-subcommand` error pointing at the
candidate token (not the bind error) — the chat case wants
"this isn't a subcommand AND can't make a bare post" to read
as "unknown subcommand."

The `model.subcommand` field is absent when fallthrough fires;
the controller decides which case it's in. Pre-existing
subcommanded verbs are unaffected: the flag is opt-in, not
default. See [chat.md](./chat.md) for the worked end-to-end
example.

Optional fields and options short-circuit their validator
chains when the value is absent. So a `mustBeAgent` validator
on an optional `--to` doesn't have to teach itself to tolerate
null; the framework skips the chain when nothing was provided.
The skip applies to optional positionals (`required: false`)
and to options that aren't explicitly `required: true`.

### Two-tier option scope

Options have lexical scope (where they appear in the input) but the
model is flat (one `fields` map for the whole command). Options
typed before the subcommand are verb-scoped — bound against the
verb's top-level `options:` block. Options typed after the
subcommand are subcommand-scoped — bound against the active
subcommand's `options:` block. An option name not declared at the
scope where it appears is a `bind` error (`unknown option --xyz at
verb-level`). Both layers contribute to the same flat `model` map,
keyed by each option's `field` (defaults to the option name). The
lexical-scope rule is what makes `--oneline` valid under `git log`
but rejected under `git pull` without each subcommand needing to
know about every verb-level option.

## Stage 4 — Resolution + validation

Resolution and validation are split across two `CommandApi` entry
points with an async preload phase between them. The dispatcher's
call sequence is:

```
resolved = await CommandApi.resolveModel(model, ctx)        // async; MQL + cardinality
await CommandApi.preloadValidatorDeps(cmd, ctx, resolved,   // async validator preloads
                                       subcommandHint)
ok       = CommandApi.runValidators(resolved.resolved, ctx) // sync validators
```

`resolveModel` and the helper `resolveAndValidate` are async
because cardinality dispatch (next) can push a `PromptApi`
prompt and await the player's selection mid-resolve.
`runValidators` itself is sync; the async-permitted side of
validation is the preload phase, not the gate.

`resolveModel` walks every `type: object` / `type: objects` field:

```
for each type:object field present:
  // def.scope is normalised to string[] | undefined at construction.
  // Default ['$focus'] when YAML omits scope: entirely.
  tries = (def.scope ?? ['$focus'])
            .map(s => ShellApi.expandVariables(s, giver))
  for each scope in tries:
    if multiple:  MqlApi.resolveMany(query, { commandGiver, scope })
    else:         MqlApi.resolveOne (query, { commandGiver, scope })
    stop on first non-empty result
  // Cardinality matrix — see below.
  stuff = await CommandApi.applyCardinalityPolicy(def, stuff, fname, ctx)
  bind the wrapper (MqlOne / MqlMany) onto the model
```

### ⭐⭐ The `world` arm — catch, ask the executive, retry

Each of those two resolve calls is wrapped. `world:` is refused inside
the resolver, so the binder never inspects the query: it catches the
`MqlPermissionError`, and if the operator was `world` it asks
`CompactApi.readWorldAs(giver, …)`, which decides whether the person at
the helm may read the whole realm and — only on a yes — re-runs **the
same `resolveMany`** inside an execution environment carrying the
grant. A denial rethrows, and the ordinary `mql-error` note reports the
refusal text.

Three properties this shape buys, each deliberate:

- **The binder knows no grammar.** The refusal is thrown from wherever
  `world` actually appears — a chain head, a mid-chain intersect, a
  scope keyword — so a new place it can appear is covered the day it
  exists.
- **An ordinary command pays nothing.** The authority is asked only
  after a query has actually been refused.
- **The permission is a fact about the person, not the call.** There is
  no second resolve method and no gate on who called; see
  [mql.md § The registry-read grant](./mql.md).

When the retry succeeds the result carries a `RegistryScan`, which the
binder turns into a `registry-scan` note — what the read cost, beside
the answer. See
[response-envelope.md § Notes](./response-envelope.md).

### Cardinality policy

After MQL produces a candidate list per field, `resolveModel`
calls `CommandApi.applyCardinalityPolicy(spec, stuff, fname,
ctx)` to apply the YAML's `cardinality` / `onExcess` / `onShortage`
knobs. Decision matrix:

| Field type | Got | Policy | Outcome |
|---|---|---|---|
| `object`  | 0 | n/a | pass through (stuff=null) |
| `object`  | 1 | n/a | pass through |
| `object`  | >1 | `top` (default) | first match wins |
| `object`  | >1 | `error` | `validator-failed` `cardinality:ambiguous`, null |
| `object`  | >1 | `prompt` | await `PromptApi.mqlObject`; player picks |
| `objects` | <min | `error` (only v1 value) | `controller-rejected:insufficient`, null |
| `objects` | >max | `truncate` | cut to max |
| `objects` | >max | `error` | `controller-rejected:too-many`, null |
| `objects` | >max | `prompt` | await `PromptApi.mqlMany` with bounds |
| `objects` | in-range | n/a | pass through |

The `prompt` paths require an Interactive on the context.
⭐ NPC / scripted dispatch (no Interactive) **fails closed**:
`CommandContext.requireInteractive(what)` notes `command-rejected
{reason: 'needs-input', detail: '<verb> needs a choice of <field>
(…) when run from a script'}` and the resolve fails (D23) — never a
silent pick. Player cancellation
propagates as `PromptCancelledError` from
`applyCardinalityPolicy`; the dispatcher (`_runChain`)
catches it and emits
`controller-rejected { reason: 'cancelled' | 'host-disconnected' }`
distinguished by the error's `reason` slot.

`runValidators` then runs everything:

```
run verb-level validators (CommandValidator[])
run field validators (positional + sub-positional)
run verb-scoped option validators
run subcommand-scoped option validators (if active)
```

First failure short-circuits with a structured `validator-failed`
note on the context.

### Validator preload phase

Validator sync bodies often need singleton-backed reads — e.g.
`requiresAnimate` calls `SpeciesApi.isAnimate` which walks the
giver's species clade ancestor chain via `findByTemplatePath`. The
clades must already be live for the sync lookup to succeed.

Rather than bootstrap every clade up front (or make every
validator async), `FieldValidator` and `CommandValidator` carry an
optional `preload?: (... args ...) => Promise<void>` hook. The
dispatcher's `preloadValidatorDeps` walks every validator attached
to the matched command (verb-level + field + verb-option + payload
+ per-subcommand) and `Promise.all`s their preloads. Each preload
calls `StuffApi.singleton(path)` to ensure its deps, idempotently.

Signatures mirror the sync bodies — verb-level preloads take
`(context)`, field-level preloads take `(value, field, context)` —
so a field validator that needs per-bound-target deps can inspect
the resolved `value` (e.g. `requiresAnimateTarget` would read the
bound target's `_speciesPath`). Validators without a `preload` are
skipped. Today the only preload consumer is `requiresAnimate`; the
pattern stands ready for materials / biomes / etc. as they grow
validator coverage.

The split between MQL resolution and validator execution is what
makes this work: field-level preloads need the resolved value to
compute their deps, so MQL has to run first; validator sync bodies
need the singleton cache populated, so preloads have to run before
`runValidators`. The dispatcher interleaves the three.

### YAML scope[] is the explicit fallback chain

`FieldDefinition.scope` accepts `string | string[]` in the YAML /
spec record. `CommandDefinition.normaliseShape` coerces the bare-
string form to a singleton array, so the runtime value downstream
code sees is always `string[] | undefined` — no `Array.isArray`
checks at the call sites.

Each entry runs through `ShellApi.expandVariables` (synthetic vars
like `$focus` and stored vars expand at bind time) and is tried
in order; first non-empty result wins — **and with a `requires:` on the
slot, first scope holding an *admissible* match wins**, not first
non-empty: `talk dave` with `$focus` on the room *Dave's Bar* would
otherwise bind the room, fail the validator, and never reach the barkeep
(graduated from the explicit-targeting slate, 2026-09). The array form is the
explicit fallback chain — a verb that wants drill-first-then-broad
semantics declares `scope: ['$focus', 'reachable']` so a drilled
player searches the focus first, with the room as fallback. Verbs
that should ignore drill entirely declare a non-`$focus` fragment
(e.g. `scope: 'inventory'` for `drop`, `scope: 'peers'` for `get`).

When a YAML omits `scope:` entirely, the dispatcher defaults to
`['$focus']` — the drill chain IS the scope. The resolver's
empty-scope fallback to `reachable` stays as the safety net for
when the focus chain stops resolving (typically after the player
walks into a different room and the old chain doesn't make sense
in the new context). Inspection-shaped YAMLs continue to declare
`scope: ['$focus', 'reachable']` explicitly when they want the
drill-first-then-broad pattern; the omit-default is the same shape
with a single `$focus` entry.

There's no implicit "player focus tries first" rule. The YAML is
authoritative — the help system can read `scope` to tell players
which commands respect drill and which don't.

Pronoun memory updates and the `updates_focus` post-resolve hook
both gate on `MixinApi.isFocused(giver)`. NPCs without
`FocusedMixin` resolve through MQL but don't carry focus state or
a pronoun stash.

### Phase effects — option-declared lifecycle hooks

Some flags don't change *what* the controller does — they change
the dispatcher's *lifecycle around the controller*. `--peek`
suppresses the focus-update step; a future `--async` would defer
controller execution to a background queue; `--dry-run` would
intercept and dump the resolution plan; `--force` would skip a
confirmation prompt; `--quiet` would suppress emit. Each is a
*content-declared opt with a framework-side side-effect*.

The dispatcher exposes a small **phase vocabulary** in
`api/command.ts` that options can attach effects to:

```ts
export const COMMAND_PHASES = [
  'focus-update',   // per-arg focus chain push/replace
  'validate',       // YAML validator pass
  'confirm-prompt', // framework-level confirmation gate
  'dispatch',       // controller execution
  'emit-scene',     // flush Scene + notes + status
] as const;

export const REPLACE_HANDLERS = [
  'deferred-dispatch',
  'explain-plan',
] as const;

export type PhaseEffect =
  | { phase: CommandPhase; action: 'skip' }
  | { phase: CommandPhase; action: 'replace'; with: ReplaceHandler };
```

Options declare effects on their YAML entry; the dispatcher
walks the option set at each gated point via `collectPhaseEffects`
and applies matching effects:

```yaml
options:
  peek:
    type: boolean
    effects:
      - { phase: focus-update, action: skip }
```

**Implementation status** is explicit. `HOOKABLE_PHASES` is the
set of phases whose dispatcher code path actually consults
effects; `IMPLEMENTED_REPLACE_HANDLERS` is the set of replace
handlers with a real runtime. Today only `focus-update / skip`
is wired through; the other phases and handlers are documented
placeholders the YAML schema accepts. `consumePhaseEffects`
throws at runtime when an effect targets a non-hookable phase or
an unimplemented replacement — half-built features can't sneak
through.

**Load-time validation.** `validateCommandEffects` runs during
`CommandApi.preloadAll` and rejects malformed entries with a
single clear message (bad phase name, missing `with` on
`replace`, unknown replace handler, etc.). Authors learn at boot
time, not at first dispatch.

**Substrate location.** The vocabulary, types, validator, and
collector all live in `api/command.ts` alongside the dispatcher
that consumes them — no separate registry, no new Api class. The
phase-effects substrate is dispatcher internals, exposed as
content-facing YAML keywords.

### Default args

`FieldDefinition.default?: string` lets a field declare fill-in
text for missing input. The matcher's boundary-lookahead extends
to non-greedy fields: when binding a positional and the next
available token belongs to a *later* field's `prepositions:`
list, the current field defaults rather than consuming. The
default runs through the same `ShellApi.expandVariables` as
player-typed text — `default: "$focus"` expands at bind time.

`required: true` + `default:` is allowed; the default replaces
the missing input. The "missing required arg" error only fires
when the field is required AND has no default AND the player
supplied nothing. See [shell-environment.md § Variable
interpolation](./shell-environment.md#variable-interpolation) for
the expansion machinery.

The substitution happens at the parse-to-bind transition, before
field validators run. After substitution the default string flows
through the field's normal validator / MQL pipeline as if the
player had typed it, so the controller sees a uniform call
surface. Embodiment verbs use this for the no-arg posture forms
(`sit` becomes `sit ground`); see [posture.md](./posture.md).

The first validator to return a non-undefined string fails the command
and emits a `validator-failed { field?, validator, detail }` note on
the outer ctx (the `validator` label is the scope — `'verb'` /
`'field'` / `'option'` / `'payload'` / `'subcommand:X'`). On success,
the dispatcher hands the resolved model to `_executeOne`.

Validators MAY also call `ctx.note(...)` with richer kinds
(`controller-rejected { reason: 'cant-afford' }`,
`controller-rejected { reason: 'on-cooldown' }`, etc.) *in addition*
to returning a string — the dispatcher's `validator-failed` rides
alongside as the framework-tier fallback. Generic framework
validators (`mustBeContainable`, `canReach`, `mustBeNumber`,
`notEmpty`, `requiresAnimate`) stay note-silent; specialized
domain validators (`canAfford`, `notOnCooldown`, etc.) opt into
the richer signal. Validators may also emit informational notes
without returning a string. See
[response-envelope.md § Pre-controller failure paths](./response-envelope.md).

Validators are file-based modules that default-export a
`FieldValidator` function. YAML references them by path:

```yaml
validators:
  - /lib/command/validators/mustBeContainable   # mud-rooted absolute
  - ./extra/myValidator                          # relative to YAML
```

`/X` resolves to `<src>/mud/X.ts`; `./` and `../` resolve relative to
the YAML file's directory. Bare names and package specifiers are
rejected — the path tells you exactly where the validator lives, no
implicit search paths, no registry. The JS module cache handles
repeat loads. Built-ins live under `mud/lib/command/validators/`:
`mustBeContainable`, `canReach`, `mustBeNumber`, `notEmpty`,
`requiresAnimate` (the canonical example of the async `preload`
hook — its preload ensures the giver's species clade and every
ancestor clade are live before the sync `isAnimate` body runs).

`mustBeVisible` was removed from the look/inspection verbs: the
gate rejected non-`Visible` hosts uniformly, which made `look`
against the void (a non-`Visible` Location used as the bootstrap-
starting room) fail at the validator layer. Inspection verbs now do
the Visible/non-Visible discrimination inside the controller (see
`LookController.lookAtTarget` for the polite-refusal path), where
the controller can tell "tried to look at a thing" from "tried
to look at the room I'm in" and degrade appropriately. The
validator itself is still live and used by the containment/posture
verbs (`get`, `put`, `give`, `sit`, `stand`, `kneel`, `lie`,
`mount`).

Validators are resolved at boot by `CommandApi.preloadAll()` —
called from `index.ts` after seeders/hooks run, before traffic
accepts. Each YAML's validator string list lands on
`FieldDefinition._resolvedValidators` as live functions; the matcher
reads only the resolved form.

## Stage 5 — Controller execution

`_executeOne` resolves the controller **by path**, clones it, runs it,
destructs it:

```ts
// The subcommand's own `controller:` wins, else the view's top-level one;
// no subcommand → the view's top-level `controller:` (the bare form).
// ⛔ One level only — a command is `verb subcommand target`, never deeper.
const sub = model.subcommand;                        // 'recall'
const controllerPath = sub
  ? command.controllerForSubcommand(sub)
  : command.resolvedController;
if (!controllerPath) { /* command-rejected: missing-subcommand */ }
const controller = await StuffApi.clone<CommandController>(controllerPath);
try { return await controller.execute(model, ctx); }
finally { StuffApi.destruct(controller); }
```

A `controller:` value is a **template path** — absolute
(`/platform/idea/cmd/<cat>/<Name>Controller`) or relative to the view —
resolved once at load (`resolveController`; `lint:controller-rows` holds
every one to a row). `model.subcommand` is the one subcommand word; a
stanza never nests ([command-spec.md § Depth](./command-spec.md) — the
nested stanzas of controller-liquidity D2 were reversed in W16). One controller
per subcommand is the rule — a controller reading `model.subcommand` to pick
an act is what `lint:multi-act` counts (its `subcommand` arm is a hard 0).

The controller is a fresh `Idea` per execution — no state across
invocations. State lives on the world (the giver, the location, props
on a Stuff). `StuffApi.clone` consults `HotReloadApi` so editing a
controller and reloading picks up on the next dispatch.

Controllers do three things:

1. **Narrow `commandGiver`** when they need a subclass surface.
   `GoController` narrows with `MixinApi.isMobile(mover) &&
   MixinApi.isContainable(mover)`.
2. **Fire prose** via `MessageApi.scene(actor).topic(…)
   .to{Self,Peers,Witnesses,Target}(body).send()`. See
   [messaging.md](./messaging.md) for the Scene composer.
3. **Emit notes via `ctx.note(...)`** for structured outcome signal
   on the dispatch-response envelope.
4. **Ask the object and engage its plan** — never decide a rule, a
   permission or a duration themselves; the object does, so the controller
   can be replaced in other words with nothing in the world changing
   ([command-spec.md § The liquidity contract](./command-spec.md)).

`execute()` returns `void`. There is no `CommandResult`, no
`success: boolean`, no `summary` — those retired. The dispatcher
reads `ctx.getNotes()` / `ctx.getStatus()` after the call returns
and assembles the envelope. The canonical failure pattern is
**Scene.send + ctx.note** at every failure site — prose for the
player to read, note for the structured channel.

```ts
interface DropModel extends CommandModel { targets: Stuff[] }

class DropController extends CommandController<DropModel> {
  execute(model: DropModel, ctx: CommandContext): void {
    for (const target of model.targets) { this.dropOne(target, ctx); }
    // No return value. Failure prose + ctx.note(...) ride through
    // the Scene channel and the envelope channel respectively.
  }
}
```

Throws bubble out and are caught at `_executeOne`'s outer try/catch,
which emits a uniform `controller-error { controller, detail }` note.
Controllers don't need to wrap throwing primitives (e.g.
`occupyAll`) themselves — throwing is the right shape for
programmatic-contract violations.

### Async dispatch — detaching the controller body

By default `_executeOne` **awaits** the controller, so the giver's
`executeCommand` promise resolves only when the body finishes. Since
`Backend.processUserMessage` chains each socket's messages behind that
socket's previous one (the ordered lane, keyed by socket —
`ConnectionApi.sequenceInbound`; prompt replies ride a second lane, see
[connection.md](./connection.md)), a long controller
blocks *that connection's* next command until it completes — but never
another player's, nor another tab's: the chain is per-socket, and Node's event loop
interleaves everyone else the moment the body `await`s. **Sync is
per-giver, never global.**

A command may opt into **async** dispatch, which moves the detach point
to *accept-time*. When the effective mode is async, `_executeOne` spawns
the controller body detached — under `runDetachedBody` (a fresh
`ExecutionContextApi.runRoot` frame tagged `Command`, carrying the
dispatch's `CommandContext` + `causingCommandId`) — and **returns
without awaiting it**, so the giver's chain link frees immediately. The
detached run owns firing the single (late) dispatch-response envelope in
its `finally` (`emitDispatchResponse`); a late throw still surfaces a
user-visible `controller-error` envelope, never a silent log.
`executeCommand` skips its own finish tail for a detached ctx (a
module-private `detachedContexts` WeakSet marks it).

Everything accept-time and order-sensitive stays synchronous and in
arrival order regardless of async: parse, alias, `_emitInputEcho`
(+ `CommandDispatchedEvent`), MQL resolve, validator preload, validators,
and any confirm-prompt all run *before* `_executeOne`. A rejected
validator or declined prompt returns before `_executeOne` — so it never
detaches, and no phantom envelope fires. Only the controller body and
its outcome envelope defer.

The effective mode is **the per-invocation reserved flag over the verb's
spec default**: a verb's `async: true` (see
[command-spec.md](./command-spec.md)) sets the default; the reserved
framework flags `--async` / `--sync` (stripped during assemble, ahead of
per-command option binding — the `--` stop-options precedent, so they
work on any verb) override it. Because the detach is a pure
dispatch-boundary property, an async command needs **no controller
change** — its `execute()` is unaware it ran detached.

Two consequences an author must respect: an async command's Scene output
lands *after* the prompt is back (out of order), so async is only for
commands where that's acceptable — never `look`; and this is a *sibling*
of the engagement/activity framework, not a replacement (engaged
durative actions already return immediately via `SchedulerApi.start`, so
`async` is a no-op for them — a command needing exclusive actor access
or cancel/abort uses engagement, not `async`). The reserved
`deferred-dispatch` phase-effect handler remains a documented
placeholder; v1 threads the async decision directly, not through a phase
effect.

**The concurrency guardrail is the author's, not the framework's.**
Detaching means two commands from the same actor can be in flight at
once — a slow async one plus a fast one typed right after — which
crosses the implicit "one command at a time" assumption a lot of
controller code leans on (the focus stack, engagement slots, actor-state
mutation). This is not a new hazard: a detached script coroutine already
dispatches commands "as" the actor while the player keeps typing, so
async extends an already-tolerated interleave to the front of the
command rather than inventing one. `async: true` is the author's claim
that the command is interleave-safe (read-mostly, or self-contained side
effects); a command needing exclusive actor access uses engagement
(slots), not async.

The **`script` verb** is an ordinary command that runs its greedy `body`
via `ScriptApi.run` through `_executeOne`, so it inherits `--async` /
`--sync` with no special-casing. Its sibling, the bare typed-script line
(a multi-statement line with no `script` prefix, handled inline in
`executeCommand` at the `parseResult.script` branch), honors a LEADING
`--async` / `--sync` on its first command word since controllers-are-io
D23 — the run detaches the way `_executeOne` detaches a controller body
and fires its one late envelope when the script settles
([scripting.md § Scripts fail CLOSED](./scripting.md)). Note the tokenizer splits a top-level `;`
into separate statements *before* the verb binds, so the `script` verb's
typed body is a single statement (or a `{ }` block); a full
multi-statement body reaches it only via the client `fields.body`
side-channel.

### Dynamic contributions (the retired `pass: true` replacement)

The execute-stage chain-of-responsibility (`pass: true`) is gone.
Same-verb collisions now resolve at the **assemble stage** (shape vs
bind — see Stage 3) or via **dynamic contributions** on the recency
stack: contributors push/pop their YAML based on world state so that
the stack at dispatch time already reflects who's eligible.

The Throne illustrates the pattern:

- **Old (retired)**: Throne always contributed `sit.yaml` on its
  `environment` bucket. When occupied, `ThroneSitController` returned
  `pass: true`; the dispatcher walked to the avatar's intrinsic `sit`
  next.
- **New**: Throne pushes its `sit.yaml` contribution onto its
  environment-bucket recency entry *only when unoccupied*; pops the
  contribution when occupied. With the throne occupied, the recency
  stack contains only the avatar's intrinsic `sit`, which runs
  directly. State transitions push/pop the contribution via
  `CommandApi.applyContainmentDelta` / `applyShadowDelta`.

Dispatchability is decided at the discovery layer rather than
after-the-fact at the controller. Each controller is unconditionally
responsible for its match; `help` output and the verb actually
dispatched stay in lockstep.

## YAML view shape

Each file under the platform pack's `content/platform/cmd/` declares one
`CommandView`. The schema lives at `mud/lib/command/command.schema.json`
and is enforced by Ajv on load — schema failures throw with the full
error trail at boot, not at first verb invocation — and again at the
document-store chokepoint on a CMS save.

**Flat verb (no subcommands):**

```yaml
verbs: [look]
defaultAliases: [{name: l}]   # a removable default player alias, not a second word
category: perception
controller: LookController
description: "Examine your surroundings or an object"
args:
  - name: target
    type: object
    required: false
options:
  long:
    short: l
    type: boolean
    description: "Verbose output"
```

**Subcommanded verb:**

```yaml
verbs: [player]
category: author
description: "Manage your player character settings"
subcommands:                 # ⭐ one controller per subcommand (D9; controller-liquidity W7a)
  name:
    controller: /platform/idea/cmd/author/player/PlayerNameController
    description: "Set your character name"
    args:
      - name: name
        type: string
        required: true
      - name: surname
        type: string
        required: false
  pronouns:
    controller: /platform/idea/cmd/author/player/PlayerPronounsController
    description: "Set your pronouns"
    args:
      - name: pronouns
        type: string
        required: true
  show:
    controller: /platform/idea/cmd/author/player/PlayerShowController
    description: "Show your current player settings"
```

Top-level `args:` and `subcommands:` are mutually exclusive. Either
may be absent (a verb with neither — e.g. `ping` — is fine).

An optional top-level **`async: true`** sets the verb's default dispatch
mode to async (see [§ Async dispatch](#async-dispatch--detaching-the-controller-body)
above and [command-spec.md](./command-spec.md)); it defaults to `false`.
The names `async` / `sync` are reserved (they collide with the
`--async` / `--sync` framework flags) and rejected at load if used as an
option or arg name.

## Adding a new command

1. **Define the YAML** in the platform pack's
   `content/platform/cmd/<category>/<verb>.yaml` (one of the
   command categories — see [command-spec.md](./command-spec.md)).
   Pick `args:` *or* `subcommands:` (never both). Lowercase filename.
   The schema check surfaces typos / missing fields at boot.
2. **Implement the controller** in
   `mud/platform/idea/cmd/<category>/<Name>Controller.ts` extending
   `CommandController<TModel>`. The YAML's `controller` field carries
   the category prefix (`<category>/<Name>Controller`). Define a model
   interface that declares the typed fields the matcher will hand you.
3. **Add the template row** at the platform pack's
   `content/platform/idea/cmd/<category>/<Name>Controller.yaml` with the
   correct `class:` path. `PackApi.install` writes it into `content` at
   boot; `StuffApi.clone` picks it up on dispatch.
4. **Wire discovery.** Decide which class or mixin should expose the
   verb in its `commandContributions`. A spatial command goes on a
   spatial mixin; a description command on `VisibleMixin`; a
   player-only admin verb on `Avatar`'s static `commandContributions`.
   Pick the buckets: `self` / `environment` / `inventory` / `peers`.
5. **Validators (optional)** — if existing validators don't cover the
   field, add a new module under `mud/lib/command/validators/<Name>.ts`
   default-exporting a `FieldValidator` and reference it by path
   from the YAML.
6. **Tests** — colocate under `__tests__/`. Vitest. Drive controllers
   directly with a synthetic `CommandContext` for unit coverage; the
   full pipeline can be exercised via `giver.executeCommand(text)`.

### ⚠ A controller test does not test the verb's *shape*

A controller test is handed a **pre-built model**, so it never runs
the binder — parse → assemble → resolve → validate. Everything the
YAML actually declares (arg order, `prepositions`, `scope`,
`validators`) is therefore untested by construction, and a whole verb
can be unreachable while its controller's tests are green. Two defects
in `throw.yaml` alone reached a live client that way: a `$focus` entry
beside a `prepositions:` arg (which never matches any shape, so
`throw X at Y` fell through to "no known command shape"), and an
`inventory` scope on an argument the design wanted resolved off the
ground.

**The exemplar is
`api/__tests__/command-binder-throw.test.ts`** — it reads the shipped
YAML off disk and walks the real chain, so editing the file wrongly
fails a test rather than a player. Worth doing for any verb whose YAML
carries a preposition, a non-default `scope`, or validators that are
meant to *teach* rather than merely reject.

> ⚠ `CommandDefinition.fromYaml` leaves `_resolvedValidators` empty —
> only `CommandApi.preloadAll()` populates it. A harness that builds a
> definition directly and skips that step **silently skips every
> validator** and reports a clean pass on input the real dispatcher
> refuses.

## Cache invalidation (dev)

YAML CommandDefinitions don't auto-reload — `CommandApi.getCommand`
caches by filename for the process lifetime. The intentional escape
hatch for dev edits:

```ts
CommandApi.invalidate('perception/look.yaml'); // drop one entry
CommandApi.invalidate('author/player.yaml');
// next CommandApi.getCommand(...) re-reads the YAML from disk
```

Live recency-stack entries that already hold a reference to the old
`CommandDefinition` keep using it until they pop. The next
`applyContainmentDelta` / `applyShadowDelta` push will pick up the
reloaded definition. For most dev workflows, "edit YAML →
invalidate → move yourself in/out of the affected container" is a
two-line console sequence. Wiring full HMR for command YAMLs (file-
watcher → invalidate → re-poke the stack) is a future task.

## Frame attribution

Every frame composed during a command's synchronous execution carries
the originating `commandId`. The chain:

1. `handleCommand` (`backend/inbound/command.ts`) calls
   `avatar.executeCommand(text, { interactive })`.
2. The proxy intercepts and pushes a `CallFrame` with `target:
   avatar`, `method: 'executeCommand'`.
3. `executeCommand`'s body:
   - `tagCurrentFrame(FrameKind.Command)` re-tags the frame so stack
     walkers can find it without method-name matching.
   - `commandId = nanoid()`; stored on `context.commandId`.
   - `updateCurrentFrameMetadata({ commandContext, causingCommandId })`
     stores the live context object on the frame.
4. Anything composed downstream — `Scene.send()`,
   `MudlogApi.{info,warn,...}`, scheduled callbacks via
   `ScheduleApi` — reads
   `ExecutionContextApi.getCurrentCommandContext()` to find the
   command frame, pulls `commandId` and `causingCommandId` off, and
   stamps the outgoing frame.

For delayed/asynchronous aftermath (banana peel dropped now → NPC
slips next tick), `ScheduleApi` re-plants `causingCommandId` onto the
fresh Root frame, so `getCurrentCausingCommandId()` keeps surfacing
the originating command's id even when the synchronous chain is
gone. See [call-security.md § Command
Attribution](./call-security.md).

## Design rationale

### Why YAML for views

The view is declarative — verbs, args, options, subcommands,
validators. None of it needs runtime control flow. YAML keeps it data:

- A non-programmer can add a verb or alias without TypeScript.
- The same view file drives parsing AND help text — no duplication.
- Schema enforcement via Ajv catches authoring mistakes at boot.
- Future migration to MongoDB-stored views (the `domain` collection,
  same as Avatar templates) is mechanical: read a string field,
  parse, cache.

### Why outcome flows through the ctx accumulator (and not a return value)

Earlier sketches had a `CommandResult` return value carrying
`success` / `summary` / `pass`. The shipped position separates the
two channels entirely:

- **Prose** is a Scene, fired inside the controller via `MessageApi`.
  Scenes know how to address self / peers / witnesses / target; one
  `Scene.send()` produces the right per-audience frames.
- **Structured outcome** lives on the `CommandContext` accumulator
  (`ctx.note(...)`, `ctx.getStatus()`) and is assembled by the
  dispatcher into the `dispatch-response` envelope after `execute()`
  returns.

Two separate channels, neither overloaded. `execute()` returns
`void` because there is no single right return shape — the wire
already has dedicated places for prose and for outcome. See
[response-envelope.md](./response-envelope.md) for the envelope
shape and note kinds.

### Why discovery is a per-giver recency stack

Discovery answers "which verbs are legitimate for this giver right
now?" The recency stack is a per-giver answer that updates as the
world changes — entering a room with a Throne pushes `sit`; leaving
pops it. Dispatch and listing share one source of truth, so the
player's `help` output and the set of dispatchable verbs cannot drift.

This does not replace controller-level gating — `GoController` still
narrows with `MixinApi.isMobile(mover)`, `GetController` still
validates reachability via `canReach`. Discovery answers the *verb*
question; controllers answer the *operands and context* question.
The two layers stack: discovery filters out verbs the giver has no
business issuing; controllers handle situation-specific "can't right
now" cases.

Same-verb collisions resolve at the **assemble stage** (shape vs
bind — see Stage 3) or via **dynamic contributions** that push/pop a
contribution based on world state. The execute-stage `pass: true`
chain-of-responsibility retired with the response-envelope landing;
see Stage 5 § Dynamic contributions.

### Why validators are file-based, not registered

A registry is a layer of indirection that doesn't pay off when YAML
already names the validator by path. File-based discovery means the
YAML reference IS the source location — no central import list to
keep in sync, no boot-time registration choreography, no name
collisions, no "did I register this?" debugging. The JS module cache
handles caching for free. The cost is one rule: validators must live
under `mud/` and be referenced by absolute (`/X`) or relative
(`./X` / `../X`) path; bare names and package specifiers are rejected.

### Why controllers are clone-per-execution Stuff

Two requirements drove this:

1. **HMR awareness.** Controllers should pick up edits without a
   restart. The same `StuffApi.clone` that wires HMR for game objects
   wires it here too — no separate machinery.
2. **State hygiene.** A fresh instance per execution means controllers
   can hold per-execution state (a partial result, an enumeration
   index) without worrying about leaks.

Destructing in `finally` keeps `StuffApi`'s template/instance indexes
from accumulating ephemeral entries.

## Affordance resolution — the read side of dispatch

`CommandApi.resolveAffordances(target, viewer)` answers **"what can
this viewer do with this object, right now?"** — the server-side half
of the client's radial menu. Inbound op `affordance-resolve`, outbound
`affordance-result` / `affordance-error`, one-shot request/response
(`backend/inbound/affordance.ts`).

It reuses the pipeline rather than paralleling it. Candidates come from
`viewer.getAffordances()` — already attributed and already scoped to
what the viewer can reach — filtered two ways: an affordance whose
`source` **is** the target belongs in its menu, and one of the viewer's
own verbs belongs only if it declares an object-shaped field the target
could fill. Each survivor gets a `CommandContext`, an async
`preloadValidatorDeps` pass, and `runValidators` — **no dispatch**.

### The three states

| State | When |
|---|---|
| `enabled` | Every evaluable validator passed |
| `disabled` | One failed — carries its reason **verbatim**, the `validator` that refused, and `missing` — the `requires:` mixin the target was found without, when that is why |
| `pending-operand` | Passed, but a second object field is unbound |

Reasons are the validator's own return value, unmodified. A validator's
return is already what the player would have been shown had they typed
the verb, so rewording here would create a second, driftable copy of
every refusal in the game.

> ⭐ **`pending-operand` is what keeps a radial honest.** `put <item> in
> <target>` binds the item from the menu's subject but the container is
> an operand no menu can know. Reporting it `enabled` promises a click
> that then stalls on a prompt.
>
> ⚠⚠ It is also a **correctness** state, not a cosmetic one. The
> unbound field carries its own validators (`mustBeVisible`,
> `mustBePutTarget`), which run against `undefined` and fail — so
> without this, `put` reports flatly unavailable on every object in the
> game. A refusal aimed at a field nobody has chosen yet is not a
> refusal.

### Two gates, and both DELETE

Nothing is returned present-and-flagged. A response that admits a
hidden verb exists leaks the fact that it exists (the honest-fog rule —
see [concealment.md](./concealment.md)).

1. **Perception.** `PerceptionApi.perceives` fails → `affordance-error`
   with the single reason code `unresolvable`. ⚠ One code deliberately:
   distinguishing "no such object" from "not for you" would answer the
   question the gate exists to refuse, turning a probe for unknown ids
   into a map of what is hidden nearby.
2. **Identification.** An `Identifiable` target the viewer has not
   identified reports an **empty** composition — not a redacted one —
   and none of the verbs *it* contributes, because a contributed verb
   is a statement about what the thing is. An unidentified wand must
   not advertise `recharge`. The viewer's own verbs survive: `look` is
   a fact about the viewer.

### The candidate set is no longer purely syntactic — `requires:`

⚠ **This section previously recorded the gap as open. It is closed.**

The resolver's mechanism is still syntactic: it offers any verb
declaring an object-shaped positional and lets the validator chain
decide. What changed is the **specs** — every object-typed slot now
states what it accepts, so the chain has something semantic to say.

> **Every `type: object` / `type: objects` field declares
> `requires:`.** One field, one rule. Enforced by
> `pnpm lint:arg-kinds --lint` in CI.

`attack`, `drink` and `talk` on a room are closed. (`cast` is not, and
deliberately — see below.)

#### ⭐ A slot states what it accepts; it does not import a function that says no

```yaml
- name: target
  type: object
  requires: SealableMixin                     # must compose it
- name: target
  requires: [VisibleMixin, ContainableMixin]  # a list is AND
- name: fuel
  requires: CombustibleMixin|BurnerMixin     # `|` inside an entry is OR
- name: target
  requires: any                               # deliberately unconstrained
```

The framework synthesises the check at spec-load
(`CommandApi.resolveRequirement`) and **prepends** it to the slot's
validator chain, so dispatch and the affordance resolver see an
ordinary validator and know nothing about the declaration.

**What this replaced, and why.** The predecessor was ~34 near-identical
validator files — each one `MixinApi.isX` plus one sentence — alongside
a bare `targetKind: any` marker. Neither said what the slot *accepted*:
`'any'` was an author's unverifiable promise (review found **three of
its fifty declarations were wrong**, and nothing could have caught
them), and a rejective validator can never describe what *would*
satisfy it. A mixin name resolves against the `Mixins` registry or the
spec does not load — that is the whole difference.

Three consequences worth naming:

- **The door rule is the framework's now.** MQL lands on a door two ways
  — by keyword (`open oak`) or by direction (`open north`), where the
  matched Stuff is the EXIT (a candidate in its own right since harbors
  review 3) and the door hangs in it. Every `requires:` check — and the
  scope walk's admissibility test — resolves through
  `MqlApi.effectiveTarget`, so every slot gets the bound-thing /
  door-on-a-bound-way rule. It used to be
  copy-pasted into the six validators whose authors remembered it.
- **The refusal sentence lives on the mixin** (`MixinRefusals` in
  `lib/mixin.ts`), with `{}` standing for the target's presentation.
  The phrase is a property of the capability, not the verb —
  `SealableMixin` means the same to `open`, `close` and `knock`, and
  `VisibleMixin` is declared at 34 sites.
- **The lint script lost its private opinion.** It used to hold a
  hand-maintained list of six validator names classifying kind from
  relation. It reads one field now, and reports **two tiers** (see
  below).

#### ⚠⚠ Kind only — the three axes

`requires:` is the **kind** axis: what the thing *is*, by composition.
Two axes stay hand-written validators, because they are not properties
of the target:

- **relation** — `canReach`, `mustBeInInventory`, `mustBeHeld`: needs
  the viewer, and is recomputed every resolve.
- **state** — already open, currently lit, out of charge: changes
  between one moment and the next, and a menu must not freeze it into a
  greyed-out row.

A slot may declare `requires:` **and** carry validators; that is the
normal shape for anything with a condition beyond composition. `eat`
declares `VisibleMixin` and keeps `mustBeEdible`, which asks a question
composition cannot answer — the target's bulk **Material** must declare
`edibility`. `drink` is the same shape with `mustHaveBulkSlot`: a thing
can compose `BulkableMixin` and still expose no slot, so the refusal is
`BulkableApi.slotFor(x) === null`, not the mixin.

⚠ Composition, not **activation**. The check is `MixinApi.hasMixin`. A
capability that must be *active* (augment-conferred — `isCaster` and
friends) is a state question and keeps its validator.

#### ⚠ The `class:` escape is closed

One entry: `class:Agent`, the "is this a person" gate behind `whisper`,
`dm`, `give`, `introduce` and sixteen more. It exists because the
top-level Stuff types are the hierarchy itself rather than a capability
bolted onto it, and `instanceof` is the sanctioned check for them.

A second entry is a design conversation, not a map edit. The pull
toward "just add the class" is the pull that made `plant` refuse with
`instanceof Seed` — and the answer there was to extract
`PlantableMixin`, because a cutting, a tuber and a bulb should not have
to inherit from `Seed` to be plantable.

#### ⚠ A wrong declaration is worse than a missing one

Over-reporting offers a verb that then declines with a reason.
**Under-reporting hides a verb that would have worked**, and the player
has no way to discover it. So the sweep is conservative in one
direction: where a controller's refusal cannot be expressed as a
property of the target *alone*, the slot declares `any` and **says so**.

`cast` is the standing example. `CastController` refuses on the
**spell's** own target rule, which is not a property of the arg — so
`cast`'s target declares `requires: any` and the spell keeps its
refusal. Inventing a kind constraint to make the count look complete is
precisely the failure this rule names.

⚠ Never declare `any` on a field whose controller **does** refuse by
kind. That is not an exemption; it is a lie in the one place a reviewer
would go looking for the truth.

#### The gate reports two tiers

`pnpm lint:arg-kinds` separates two claims that used to hide in one
number:

| Tier | Scope | What a miss means |
|---|---|---|
| **menu** | verb-level object *positionals* (117) | a false figure on a player's screen |
| **all** | every object-typed field (157) | dispatch hygiene — real, but nobody sees it |

Options are excluded from the menu tier deliberately (`cd --mql` would
otherwise put every shell verb in every object's menu) and subcommand
args structurally (`CommandDefinition.args` is empty for a subcommanded
verb). Both tiers gate; they are reported apart so a regression says
which one it broke.

⚠ Do **not** close any remaining gap by teaching the resolver a table of
which verbs suit which targets. That is a second taxonomy describing
what the specs already know, and it would drift the moment a verb
changed. This project has refused that shape twice.

### What it is not

⚠ **Not a gate, and it must never become one.** A verb reported
`enabled` still faces the full chain when it is actually run; anything
that trusted this answer instead of re-checking would be trusting a
snapshot of a world that has moved.

⚠ **Validators must be side-effect free**, and this caller is what
makes that a requirement rather than an assumption — an open radial
resolves repeatedly, so a validator that wrote anything would turn
hovering into an action. A test resolves 25 times and asserts the
answer is byte-identical.

The `commandId` stamped on a probe context is the fixed sentinel
`affordance-probe`, so nothing correlating by command id (attribution,
the accountability ledger, `causingCommandId`) can mistake a menu
opening for a command.

## Cross-references

- [command-parsing.md](./command-parsing.md) — tokenization, parser
  pluggability, `RawToken`, `format()` round-trip, the `msh` shell.
- [response-envelope.md](./response-envelope.md) — dispatch-response
  envelope shape, note kinds, auto-escalation table, the
  `CommandContext` accumulator surface from the consumer side.
- [call-security.md § Command Attribution](./call-security.md) —
  `FrameKind.Command`, `commandId`, `causingCommandId`,
  `getCurrentCommandGiver`, `getCurrentCommandContext`,
  `tagCurrentFrame`, `updateCurrentFrameMetadata`.
- [messaging.md](./messaging.md) — Scene composer, MML body format,
  sensor routing, `MudlogApi` topics, the Application → Backend →
  WebSocket delivery path.
- [hot-reload.md](./hot-reload.md) — `StuffApi.clone` + `HotReloadApi`
  integration; controller HMR rides on this.
- [shell-environment.md](./shell-environment.md) — the `shell.parser`
  setting and how `EnvironmentMixin` + `resolveSetting` route per-
  actor settings.
- [architecture.md](../architecture.md) — Manager vs Api layering,
  mixin organization, file structure for `cmd/` and `platform/idea/cmd/`.
- [antipatterns.md](../antipatterns.md) — `ContainmentApi.move` /
  `LocomotionApi.go(body, exit)` / `mover.traverse(exit)` patterns command controllers prefer over
  raw containment juggling.

## `peers` affordances reach one level into an open container (fishing B7, 2026-09)

`CommandLogic.applyContainmentDeltaImpl` walks one level into an open
container standing in the room, both ways — as the MQL `peers` scope
already did (`scope-walk.ts`). Before this a carp in a bowl on the floor
could be *named* by the MQL walk and afforded nothing to name it with.
It is a dispatch change every verb sees; `look` and `put` were the drive's
witnesses. Detail: [fishing.md](./fishing.md).

## History — controllers-are-io (MR !527, 2026-11)

The dispatcher became what a controller is fed by, not a place a
controller reaches back into. Load-bearing shifts:

- **`source::verb`** split in the tokenizer (`ParsedCommand.scope`), the
  source filter + slot fill in `CommandGiver.matchAffordances`, and the
  other-offer probe (W1, `5ea55fd79^..0c65a4403`). The plan promised a
  plain-English scoped form; what ships is MQL's own grammar
  (`me:i:watch::wind`, `here:i:wheat:[2]::harvest`).
- **Where a verb looks first** (`scope: [here, peers, person]` on world
  acts) and **names are keywords** — the 100/60/50/40 name tiers and
  `bareName` collapsed into keyword tiers on `NamedMixin.getKeywords()`
  (W2, `90e690d88^..d31aa5b51`).
- **One view, one word**, `defaultAliases:`, `category:` on every view and
  `help` by category (W6, `831bff42b^..3f6a71578`); the switch controllers
  split per subcommand (W7–W8, `848adc897^..76e2d22b6`).

## Controllers in verb folders (row-folders, 2026-12)

A controller's path is still its view's `controller:` value, resolved by the one rule; only the folders changed —
a verb with three or more controllers has its own folder, and the large categories have sub-areas on both the
view and the controller side ([command-spec.md § Verb folders and sub-areas](command-spec.md)). Dispatch,
affordance keys and `category:` are unchanged.
