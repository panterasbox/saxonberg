# Antipatterns — Layer: commands

Read when writing a controller, a command view (`*.yaml`), its args or its binder. Highest priority first. Each entry's fields and the organizing principle: [antipatterns.md](../antipatterns.md).

## Custody bookkeeping by hand after a move
> **ap** · reach `layer:controller` · guard `judgment` · caught `after-merge` · live
> **Rule:** Don't stamp, follow custody or capture by hand after a move — ContainmentApi.move derives custody/title; mint with madeFrom.

**ANTIPATTERN**: a verb moves a good and then does the bookkeeping a
move implies — stamps it to the actor, records where it is, captures the
room — itself.

```ts
// BAD — the shape `fell`, `buy`, `get` and 33 trade verbs each grew
ContainmentApi.move(bole, room);
await bole.stampChattel(giver);
await bole.followCustody();
await PersistableApi.captureHostOf(room);
```

Every verb that forgot a line lost goods at the next restart (28 trade
verbs had, by the assembly build's census), and the fix grew a second
"land" primitive, a ratchet, and a rule nobody could state — *which*
call does a content developer make?

**INSTEAD**, one call; the rest is derived in the primitive
(assembly build, MR !361 — see
[spatial.md § Two layers of movement](../subsystems/spatial.md)):

```ts
// GOOD
ContainmentApi.move(bole, room);   // custody recorded; a fresh good titled by derivation
```

⭐ And whose it is follows from what it was made FROM — mint it with
`StuffApi.clone(row, undefined, { madeFrom: input })` (the board from the
log, the paper from the customer's sample) and the title is the input's
owner's, whoever is acting and whenever it lands. ⚠ The one hand-stamp
left is a rule of a trade, not of inheritance — ore hewn on shift is the
house's (work for hire) — and it stamps BEFORE the ore arrives (a titled
good is not fresh). Selling and naming are title acts, not custody, and
stamp as before.

---

## Typing a Bound Object Field as `Stuff`
> **ap** · reach `layer:controller` · guard `judgment` · caught `drive` · live
> **Rule:** Don't type a bound object field as Stuff — it is an MqlOneResult; read model.x?.stuff and build fixtures the binder's way.

**ANTIPATTERN**: a controller model that declares a `type: object` arg
as the thing itself.

```typescript
// BAD — and eighteen controllers shipped this way
interface MillModel extends CommandModel {
  mill?: Stuff;
}
const mill = model.mill ?? null;          // an MqlOneResult, not a Stuff
if (!MixinApi.isComminuting(mill)) …      // always false
```

The binder stores an **`MqlOneResult`** — `{ stuff, raw, prep }` — for
every `type: object` field, and an `MqlManyResult` for `type: objects`
(`CommandLogic.ts`, the resolve step). A field typed `Stuff` compiles,
reads the result object, fails every narrowing, and the verb declines
in its own honest words ("there is no mill here") to a player standing
at one. ⚠⚠ **A controller test cannot see it**: the test builds the
model by hand and hands the `Stuff` straight in, so the suite is green
on a shape the binder never produces. Eighteen verbs (`mill`, `bake`,
`char`, `stake`, `smelt`, the five farming acts, four `measure`
channels, `sharpen`, `maintain`, two `analyze` channels) shipped this
way and two review rounds sat on green tests; the metallurgy wire flow
caught `stake` and `smelt` on merge, and a drive that asserted `expectOk`
instead of "the status is defined" caught `mill`.

```typescript
// GOOD
interface MillModel extends CommandModel {
  mill?: MqlOneResult;
}
const mill = model.mill?.stuff ?? null;
```

And the fixture follows the binder: `{ mill: { stuff: stones, raw: 'mill' } }`
(the `ref()` / `many()` helpers in `crafting/__tests__/branch-fixtures.ts`).

## Activity-completion closures that call controller instance methods
> **ap** · reach `layer:controller` · guard `judgment` · caught `drive` · live
> **Rule:** Don't call this.<method> from an activity onComplete — the controller is destroyed; use a module-private function over plain values.

**Don't:**

```typescript
// in a CommandController.execute
const activity = new CastActivity({
  onComplete: () => void this.resolveAndRender(actor, spellId), // [inert]!
});
SchedulerApi.start(activity);
```

**Do:**

```typescript
// module-private free function in the controller file — no `this`
const activity = new CastActivity({
  onComplete: () => void resolveAndRender(actor, spellId),
});
```

A command controller instance is a **per-dispatch clone destructed when
`execute` returns** — but a durative activity completes *later*. An
`onComplete`/`onAbort` closure that calls `this.<method>()` dispatches
through the proxy of a destroyed Stuff and silently no-ops as
`[inert] <method>() called on destroyed Stuff` in the log; the player
sees the begin-line and then nothing, and every unit test passes
(tests hold the controller alive). Completion bodies must be
**module-private free functions** (fine inside the controller module —
module-private, not exported) closing over plain values, never over the
controller. Found live by the magic build's browser drive
(`CastController`, fixed); `SearchController`'s completion has the
same latent shape.

## An edit prompt that opens EMPTY
> **ap** · reach `layer:controller` · guard `judgment` · caught `drive` · live
> **Rule:** Don't open an edit prompt without `initial` — open on the current text, and check the write permission before composing.

`PromptApi.compose` (and `text`) without an `initial` turns *edit* into
*retype*: the box opens blank, and whatever is posted **replaces the
whole body**. Nobody notices, because the flow works — it just quietly
requires the author to retype what was already there, and destroys it
if they type anything shorter.

⚠ Tests do not catch this. Every controller test submits the value
through a `--body`-style option, which **skips the prompt path
entirely**, so the suite is green while the interactive path — the one
every real player uses — is wrong. `wiki edit` shipped this way and a
live drive found it.

### BAD

```ts
// "Edit the article:" — over an empty box.
const body = await PromptApi.compose(ctx.interactive, 'Edit the article:', {
  placeholder: 'Markdown — ⌘/Ctrl+Enter to submit',
});
await registry.editPage(page, body);   // replaces everything
```

### GOOD

```ts
// The editor opens on what is THERE. A section edit sends that
// section; a full edit sends the article; a CREATE sends nothing,
// because there is nothing to open on.
const current = section
  ? (Sections.extract(page.getBody(), section) ?? '')
  : page.getBody();
const body = await PromptApi.compose(ctx.interactive, label, {
  placeholder: 'Markdown — ⌘/Ctrl+Enter to submit',
  ...(current !== '' ? { initial: current } : {}),
});
```

The same shape has a second half worth doing at the same time: **ask
whether the write is permitted BEFORE opening the composer.** The
mutator refuses on its own either way, so this is not about whether the
edit lands — it is about when somebody finds out. A refusal that
arrives after an article has been typed is the same decision delivered
at the worst possible moment. Compute the permission and its *reason*
in one call (`refusalToEdit` / `refusalToCreate`) so the message a verb
prints and the message a mutator throws cannot drift.

## A completion that calls back into its controller
> **ap** · reach `layer:controller` · guard `judgment` · caught `drive` · live
> **Rule:** Don't call this.<method> or settle money in an engaged-act completion — use a module function, guard isDestroyed, bill in the command.

A controller is **one ephemeral clone per execution**, destructed the
moment `execute` returns. An engaged act completes long after that, so a
scheduled callback that reaches `this.<method>` runs on a destroyed
Stuff — and the proxy answers with a **silent no-op**.

### BAD

```ts
this.engageAct(context, {
  onComplete: () => { void this.win(context, working, face); },
});
```

The swing lands, the prose prints, and no ore ever appears. The only
trace is a debug line nobody is reading: `[inert] win() called on
destroyed Stuff`.

### GOOD (a module function, closed over what it needs)

```ts
this.engageAct(context, {
  onComplete: () => { void winOre(context, working, room, face, oreRow, grade); },
});

async function winOre(/* … */): Promise<void> { /* … */ }
```

⚠ And the completion is the one place in a controller where **the actor
is not guaranteed**: a player can log out mid-act, and `Mml.actor()` on a
departed avatar renders `undefined`, which throws an unhandled rejection
that takes the process down. Guard with `isDestroyed()` — and note the
right answer differs by act. An interrupted cut leaves the rock standing,
so `hew` returns; but a charcoal clamp still OPENS and a furnace is still
TAPPED, because the fire did not need watching to finish. **Only the
telling needs a listener.**

### ⚠⚠ And never SETTLE MONEY in a completion

The completion runs from the scheduler, OUTSIDE the command frame — so
there is no command on the stack and `BankingApi.settle`'s acting payer
is null. `settle` throws, a `try`-fallback (`PricedOffer.collect`
swallows both) reports *not paid*, and the service is rendered **free**,
silently. Found by the cleanliness browser walk (2026-10-19): every
`order bath` was free, though the wire drive passed — a drive asserts the
prose, and the prose was fine.

```ts
// BAD — the fee is taken where there is nobody to take it from
this.runDurativeService(context, ms, lines, async () => {
  giver.bathe(spec, 120);
  const collected = await tariff.collect(key, 'a bath'); // paid: false, always
});

// GOOD — paid at the desk, in the command; refused if it does not go through
const collected = await tariff.collect(key, 'a bath');
if (price > 0 && !collected.paid) return serviceFail(context, …, 'cannot-pay');
this.runDurativeService(context, ms, lines, async () => { giver.bathe(spec, 120); });
```

A service that must bill only on success (the transfusion: *"honest, and
unbilled"*) has to carry the payer in explicitly — never lean on the
acting principal from a completion.

Found by driving (metal chain, 2026-09-01). `lint:does-nothing` cannot
see it — the method exists and the call is well-typed.

---

## A view's `requires:` naming a mixin the verb's targets don't compose
> **ap** · reach `layer:controller` · guard `judgment` · caught `drive` · live
> **Rule:** Don't gate a view arg on a mixin its intended targets don't compose — require what marks the target; test YAML against classes.

**ANTIPATTERN**: gating a command arg on a mixin that reads plausibly
but that the things the verb is *for* do not actually carry.

```yaml
# BAD — hammer.yaml, shipped this way
args:
  - name: target
    scope: "reachable"
    requires: DurableMixin     # Ingot, Bloom, Casting: none of them
```

Raw stock has no wear axis — stock does not wear out, made things do — so
`Ingot`, `Bloom` and `Casting` are all `AlloyedMixin(…Thermal(Good))` and
none composes `DurableMixin`. Every explicit `hammer <target>` in the game
was refused at the **binder** with *"{} doesn't wear out"*, including
`hammer ingot`, the worked example in that file's own help. Only bare
`hammer` worked, because it resolves through `findBuildVessel` and never
meets the gate.

⚠⚠ **34 green tests could not see it.** A controller test calls
`execute()` directly, which is *downstream* of the binder. The arg gate
is the **fifth reachability link** — beside verb · affordance · data ·
boot — and it fails just as closed and just as silently.

**INSTEAD**, gate on the mixin that names *what the verb acts on*:

```yaml
# GOOD — what you hammer is METAL STOCK, and that is what the mixin marks
    requires: AlloyedMixin
```

…and give the refusal table a phrase that says the material fact
(`"{} isn't metal stock you can work"`), so a wrong target still gets a
sentence somebody can act on.

⭐ **The test that catches this checks the YAML against the CLASSES and
never touches a controller** — `trade-smithing/source/__tests__/verb-gates.test.ts`
is the shape: read the view, resolve `requires`, assert every class the
verb is for composes it. A `lint:` gate for *"a `requires:` no
instanceable class composes"* would hold the whole family; it is
proposed, not built.

---

## A required arg with no default — the refusal the controller already wrote, unreachable
> **ap** · reach `layer:controller` · guard `judgment` · caught `drive` · live
> **Rule:** Don't declare a required arg with no default when the controller words the empty case — make it optional with the help's default.

**The shape.** A view declares an arg `required: true` and gives it no
`default:`. The bare verb can then never bind, so a player who types it
gets the **binder's** sentence about the word rather than the
**controller's** sentence about the world.

`assay` shipped this way. A prospector standing at the bench, holding
ore, typed `assay` and was told:

> That doesn't match any known command shape: assay.

The parser, about the word, for a verb the room affords. And the
controller's own refusal —

> Assay what? A sample is a piece you took and noted — `sample` first.

— was **unreachable from the moment it was written**, because the binder
refuses one step above it. Every controller test passed; they call the
controller.

**The fix.** Make it optional and give it the default the help already
recommends:

```yaml
- name: samples
  type: objects
  required: false
  default: "reachable:[mixin.SampledMixin]"
```

⭐ **The rule:** if a controller has written a refusal for an empty
binding, the binder must be able to REACH it. A `required: true` arg is a
promise that the verb is meaningless without it — and a verb whose own
help says *"bring several"* is not meaningless bare, it is a whole batch.

⚠ The tell is a refusal string in a controller that no test and no drive
has ever printed. Grep your controller for its empty-case sentence and
ask what the binder does with the bare verb.

## Controllers — don't gate cross-cutting preconditions inline
> **ap** · reach `layer:controller` · guard `judgment` · caught `review` · live
> **Rule:** Don't open execute() with an inline mixin/authority gate — declare a verb- or subcommand-level validator in the YAML.

A controller's `execute()` should NOT begin with a `MixinApi.isX`
check or an `instanceof` test on the giver. Those gates belong in
a verb-level validator (`validators:` at the top of the YAML);
the dispatcher's resolution + validation pipeline runs them
before the controller is ever cloned.

```ts
// NOT ALLOWED — inline mixin gate
execute(model, ctx) {
  if (!MixinApi.isEnvironment(ctx.commandGiver)) {
    ctx.note({ kind: 'mixin-missing', mixin: 'EnvironmentMixin' });
    return;
  }
  // …
}

// CORRECT — validator in the YAML
// var.yaml
verbs: [var]
controller: /platform/idea/cmd/shell/var/VarListController
validators:
  - /lib/command/validators/requiresEnvironment
subcommands: …   # each names its own controller

// VarListController.ts
execute(model, ctx) {
  const avatar = ctx.commandGiver as EnvHost;  // validator guarantees this
  // …
}
```

Existing verb-level validators in `lib/command/validators/`:
`requiresAnimate`, `requiresAvatar`, `requiresEnvironment`,
`requiresAlias`, `requiresHasInteractive`, `requiresPosed`,
`requiresSlottable`, `requiresMounted`, `requiresSlotted`.
Compose more — they're tiny files that take a `CommandValidator`
function and return a string-on-fail / undefined-on-pass.

**Per-subcommand authority — declare a subcommand validator, don't
hand-roll it in the controller.** When only *some* subcommands of a
verb are privileged (a public roster + a founder-gated `assign`), a
verb-level validator would gate them all. Put the gate on the
subcommand: a `validators:` list under `subcommands.<name>:` fires
only when that subcommand is invoked, after the verb-level
validators and before field validators (see
[command-spec.md](../subsystems/command-spec.md)). The `office` verb
is the exemplar — `assign`/`vacate` carry
`requiresFoundingAuthority`, the bare `office` roster stays public.

```yaml
subcommands:
  assign:
    validators: [/lib/command/validators/requiresFoundingAuthority]
    args: [ … ]
  list:                      # public — no validator
    description: …
```

If you find yourself starting `executeAssign` with a
`CompactApi.isFounder(ctx.commandGiver)` check, that's the smell —
the gate is a subcommand validator, and the controller re-derives
no authority.

## A controller rebuilding the binder's pool
> **ap** · reach `layer:controller` · guard `judgment` · caught `review` · live
> **Rule:** Don't re-enumerate the surroundings in a controller to validate bound args — check each bound object's state (canReach).

**Don't** have a controller re-enumerate what is around the actor in
order to decide whether its bound arguments are valid. **Do** check
**state** on each bound object.

```ts
// WRONG — rebuilds the pool the binder already walked, and encodes a
// second copy of "what is reachable" that can drift from the first.
const here: Stuff[] = [];
for (const item of context.location.getContents()) {
  here.push(item);
  if (isOpenContainer(item)) here.push(...item.getContents());
}
const candidates = stuff.filter((s) => here.some((i) => i.stuffId === s.stuffId));

// RIGHT — the scope already resolved WHICH objects the words name; all
// that is left is whether each one is valid for this operation.
const candidates = stuff.filter((s) => PerceptionApi.canReach(giver, s));
```

MQL targets at any depth the scope offers, and the controller asks one
question with one owner. `GetController` carried the wrong version until
the libations review: it meant the rule for reaching into an open
container lived in four places, and the one called `canReach` was not one
of them. See [perception.md](../subsystems/perception.md) § *`canReach`*.

## A verb for something that is not an act
> **ap** · reach `layer:controller` · guard `judgment` · caught `review` · live
> **Rule:** Don't mint a verb that only asserts a state the engine trusts — observe the fact (where, hands free) and let the sim price it.

⭐⭐⭐ **The test: does typing the word make the thing true?** If the
answer is *"no — the word only announces an intention the engine then
trusts"*, the verb is a lie and the state it sets is unearned.

The consequence build shipped `watch` for standing a guard's post. The
clause was *"be at place P for N hours"*. Typing `watch` did not put you
anywhere; it started an engagement that **asserted** you were on duty,
and the contract believed it.

```ts
// WRONG — a verb whose whole job is to assert a fact the engine
// could have observed. The player says "I am keeping watch"; the
// engine has no way to disagree.
class WatchController {
  execute(model, context) {
    const engagement = new WatchEngagement(giver, gig.contractId, post);
    SchedulerApi.start(engagement);   // …and time now accrues
  }
}

// RIGHT — the engine LOOKS. Where somebody is standing, and whether
// their hands are free, are facts it already holds.
function standingThePost(record, condition): boolean {
  const worker = claimantStuff(record);
  return (
    !!worker &&
    worker.getContainer()?.getTemplatePath() === condition.destinationPath &&
    worker.getEngagements().length === 0
  );
}
```

**The tell is a verb with no object and no effect** — one that changes
nothing in the world except a flag meaning *"I am now doing this."*
Compare `strike`, `shove`, `pour`: each moves something. `watch` moved
nothing.

⭐ **The shipped precedent that settles it.** `AttendanceEngagement` — a
shopkeeper attending a customer — has **no verb**. It starts because a
customer arrived and the roster says who is on shift. Standing a post is
the same shape, and so is fleeing: `disengageImpl` is not a `flee` verb,
it is what happens when you try to walk out of a room while engaged. **You
do the ordinary thing and the sim prices it.**

⚠ Three costs, all of which the guard verb paid:

1. **It cannot be honest.** A verb-set flag survives you wandering off;
   an observation does not.
2. **It needs a rule where the world already had one.** The engagement
   claimed `body`/`hands`/`attention` so the game *refused* to let a
   guard craft. Observing instead needs no refusal — craft if you like,
   those minutes do not count. **Measure presence, not virtue.**
3. **It spends a verb**, and verbs are a scarce global namespace. This
   one shadowed the livestream `watch` for every character alive
   (`lint:verb-collisions`).

⚠⚠ **The adjacent trap: one verb per job type.** A clause vocabulary is
an extension seam — *"each a new `holdsFor` predicate, never a new engine
seam"* (`lib/employment/Condition.ts`). Templates surface as **arguments
to `job post`**, never as verbs, and the doing side should follow: where
a job genuinely needs a discrete act (a courier's handover) it is a
subcommand of the general palette, not a new top-level verb.

See [contract.md § No verb for standing a post](../subsystems/contract.md).

## A string slot that names things
> **ap** · reach `layer:controller` · guard `judgment` · caught `review` · live
> **Rule:** Don't take a string arg the controller resolves via MQL — use an object slot for things and a typed option/enum per other kind.

```yaml
# NOT ALLOWED — one string slot the controller turns into a thing (or a
# verb, or a place) by trying MQL on it and seeing what comes back
args:
  - name: what
    type: string        # `which counter`? `which fish`? the model guesses

# CORRECT — each kind of question is its own typed slot
args:
  - name: thing
    type: object        # the binder names it: reach, perception, the tie prompt
    scope: ["~reachable"]
options:
  verb:
    type: string        # `which --verb fish` — a word, and only a word
```

A slot's type is the player's contract: `help` prints it, the binder
enforces it, and an `object` slot brings everything a player has learned
about naming things — the perception gate, *which one?* on a tie,
`2.notebook`, the binder's own refusal. A `string` slot that the
controller (or its Api) quietly runs through `MqlApi.resolve*` takes all
of that away and hides it: the player cannot know the word is a query,
cannot know which kinds it accepts, and gets the guess's answer rather
than the language's (owner, which review, 2026-11-24: *"there's a reason
we have a type system and going around it only confuses players. a string
arg that takes MQL? how would I know that"*). When the guess decides
between KINDS — a thing or a verb, a thing or a place, a good or a parcel
— a thing in reach also silently hides the other reading (`which fire`
with a fire in the room could never ask about the verb).

⭐ The fix is the type system, not a cleverer guess: an `object` slot for
the thing, and a separate typed slot (an option, a subcommand, an `enum`)
for each other kind. Naming a thing that is NOT runtime Stuff — a contact
list, a position, a field, a prescription — is `GrammarApi.nameAmong` over
that vocabulary, which is the sanctioned rule and not this antipattern.

**Census (2026-11-24, every command view's string args and options whose
controller resolves them into Stuff):**

| verb | slot | what the controller does | status |
|---|---|---|---|
| `which` | `what` | thing in reach, else a verb | **fixed** in the which build: `thing` (object) + `--verb` |
| `job post` | the item / subject words | `MqlApi.resolveMany` in reach, else read as a kind | open |
| `journey` | `destination` | a reachable thing's path, else a stop or a literal path | open |
| `title transfer` | `parcel` | a carried good by `MqlApi.resolveOne` in `~inventory`, else a parcel | open |
| `call` | `animalName` | matches bonded animals that HEAR it, out of reach by design | judgment: the binder cannot scope by hearing |

The rest of the census — `contacts remove`, `job apply`, `move`
(ranching), `prescribe`, `route`, `wallet beneficiary`, `wallet use` —
names non-Stuff vocabularies with `nameAmong`, correctly. No gate yet;
the census is the meter, and a ratchet is the next step (lint-family.md
§ census, then ratchet).

## `values:` on a slot that is not `type: enum`
> **ap** · reach `layer:controller` · guard `judgment` · caught `suite` · live
> **Rule:** Don't put values: on a non-enum arg — a closed word list is type: enum; the schema refuses values elsewhere.

```yaml
# NOT ALLOWED — a closed word list wearing a string's type
- name: setting
  type: string
  values: [wide, open, half, low, banked]

# CORRECT — a closed word list is its own type
- name: setting
  type: enum
  values: [wide, open, half, low, banked]
```

A closed list is a different type from a name: the binder refuses a word
outside it with the list, `help` prints it, and the quote hint never joins
words into it (`takesAName` is plain `type === 'string'`). The schema
requires `values:` on `enum` and refuses it everywhere else; a structured
client is held to the same list (controller-liquidity W22).

## Wording a Refusal in the Controller — or Throwing a Bespoke Refusal Class
> **ap** · reach `layer:controller` · guard `lint:reason-rows` · caught `commit` · live
> **Rule:** Don't word a refusal in the controller or throw a bespoke class — return {ok:false,reason} or throw Refusal; a reason row words it.

The object decides a refusal and its facts; the reason's ROW words it; the
controller does neither (failure-model, 2026-11 —
[response-envelope.md § `refused`](../subsystems/response-envelope.md)).

### BAD

```typescript
const answer = door.unlock(giver);
if (!answer.ok) {
  const line = answer.reason === 'no-key'
    ? Mml.compose`You have no key that fits ${Mml.thing(door)}.`
    : Mml.compose`It is already unlocked.`;
  MessageApi.scene(giver).topic('act.deed').toSelf(line).send();
  context.note({ kind: 'controller-rejected', reason: answer.reason });
  return;
}
// …or, deep in a subsystem:
class SettleRefused extends Error { constructor(public reason: string, msg: string) { … } }
```

The sentence lives in one controller (a second verb, a script, an NPC
re-words it or says nothing); a script cannot handle it by name; a bespoke
thrown class is caught by exactly one controller and shown as an
exception everywhere else.

### GOOD

```typescript
// the object answers { ok: false, reason: 'no-key', facts: { target: this } }
if (!answer.ok) return this.refuse(context, answer);
// …and deep in a subsystem, the one thrown family:
throw new Refusal('insufficient-coin', { amount: charge.amount.render() });
```

with the words in `<pack root>/reasons/no-key.yaml` (`facts:` + a Liquid
`says:`). A thrown `Refusal` and a returned one read the same to the
player, a script (`try … on no-key`) and the client. `lint:reason-rows`
counts the legacy wordings down and refuses a literal code with no row.

## Hunting for an Instrument Instead of Declaring It
> **ap** · reach `layer:controller` · guard `lint:controller-resolution` · caught `commit` · live
> **Rule:** Don't walk the room for the verb's instrument — declare an object(s) arg with an MQL default on the capability/mixin.

**ANTIPATTERN**: A controller resolving the thing its verb acts *with* by
walking the actor's surroundings and narrowing by type.

```typescript
// BAD — the controller re-deriving what the binder already resolves
const mill = room.getContents().find((c) => c instanceof GristMill);
const oven = room.getContents().find((c) => MixinApi.isBurner(c));
```

**INSTEAD** — declare it on the view and read it off the model:

```yaml
- name: mill
  type: object
  required: false
  prepositions: [at, with]
  default: "reachable:[mixin.ComminutingMixin]"
  scope: ["reachable"]
  requires: [ComminutingMixin]
```

```typescript
const mill = model.mill ?? null;
if (mill === null || !MixinApi.isComminuting(mill)) { /* decline */ }
```

⭐ **Two costs.** The instrument becomes **unaddressable** — a room with
two sets of stones hands you whichever the walk hits first, and nothing a
player can type changes it. And ⚠⚠ the walk almost always narrows on a
**class**, which silently refuses every other implementation of the
capability: `instanceof GristMill` cannot see the metal chain's stamp
mill, which is the entire reason `ComminutingMixin` is kernel substrate.

⚠ **The query is the MIXIN, never the class** — `buy.yaml` says the same
thing about `[mixin.ConsignmentShelfMixin]` over `[class.Stock]`.

⭐⭐ **And for a TOOL it is the capability, not the mixin.**
`[mixin.ToolMixin]` binds any tool at all and then fails the verb's own
check; `[capability.digging]` binds the one that can do the job. That
atom exists for exactly this — see
[mql-grammar.md](../mql-grammar.md) § Filter expressions.

```yaml
- name: tool
  default: "reachable:[capability.digging]"
  requires: [ToolMixin]
```

⚠ It is fine for the controller to narrow further on **state** the
predicate cannot express: `bake` resolves on `BurnerMixin` and then
checks *lit, fueled, and a chamber*, because no mixin means "lit".

⭐⭐ **And when one arg cannot carry it, reach for a PLURAL — not a
walk.** `scry` needs *the instrument that can reach this target*, which
is a question about the pair; a singular bind would pick one and lose the
trying. `type: objects` with the same MQL default hands the controller
every candidate, and it asks each:

```yaml
- name: with
  type: objects
  default: "reachable:[mixin.ScryableMixin]"
```

⚠ A controller may still narrow on **state** after the binder resolves
**identity** — `bake` checks lit + fueled, `sharpen` checks unbroken,
`scry` checks reach. No predicate expresses those.

Asking an object you already hold for its own contents is a different
thing and is always fine (`pit.getContents()` for the charge in the
clamp). Enforced by `pnpm lint:controller-resolution` (which absorbed
`lint:instrument-args` in controllers-are-io W0), ceiling **4** — the
widened census that reaches the domain-local controllers and the
`*Controller.ts` bases found three hunts the old reader never saw.

⚠⚠ **Nor through a helper.** The widest instance of this was not in any
controller's `execute` — it was `findCapability(giver, kind)` on the
shared `ManualBuildController` base, and 24 controllers across seven
packs called it. The base class now offers `bestInstrument(bound, kind)`,
which takes the **bound** plural and ranks it; the view says
`default: "reachable:[capability.weaving]"` and the walk is gone. A
hoisted walk is still a walk, and the gate reads the accumulator shape
(`push(...giver.getContents())`) as one.

⭐ **A capability kind is minted by a CONSUMER, never by a row.** The
vocabulary is open (no kernel list), but a kind exists because a recipe
slot, a view's `[capability.X]` arg, or a controller read asks for it.
`pnpm lint:capabilities` holds both directions — a required kind
nothing offers is a dead dish (ceiling 0); an offered kind nothing wants
is ratcheted. `--list` is the derived catalogue.

## Rebuilding the two-leg reach by hand
> **ap** · reach `layer:controller` · guard `lint:controller-resolution` · caught `commit` · live
> **Rule:** Don't hand-roll carried+co-located walks — declare instruments on the view, else reachableMarks / reachableFrom / reachable:[...].

**ANTIPATTERN**: walking *what the actor carries, plus what shares their
environment* inline, because the predicate you want is local.

```typescript
// BAD — and there were ELEVEN of these
const candidates: Stuff[] = [];
if (MixinApi.isContainer(giver)) candidates.push(...giver.getContents());
if (MixinApi.isContainable(giver)) {
  const loc = giver.getContainer();
  if (loc && MixinApi.isContainer(loc)) candidates.push(...loc.getContents());
}
for (const c of candidates) { /* …the predicate… */ }
```

**INSTEAD**, by where you are standing — and ⭐⭐ **by what the walk is
FOR**, which comes first:

| you are | use |
|---|---|
| a **controller** resolving what the verb acts WITH or ON — an instrument, a vessel, a bath, a book | ⭐ **not a walk at all**: declare it on the VIEW (`default: "reachable:[capability.X]"`, plural when the controller must pick) and narrow the BOUND set — [§ Hunting for an Instrument Instead of Declaring It](../antipatterns.md#hunting-for-an-instrument-instead-of-declaring-it), `lint:controller-resolution` |
| a **controller** building a PROMPT POOL, or reading the surroundings to EXPLAIN a refusal (`forge`'s cast pig) | `this.reachableMarks(giver)` — inherited from `CommandController` |
| anything else (a brain, a logic singleton) | `ContainmentApi.reachableFrom(actor)` + narrow, or a `reachable:[…]` query when a VIEWER is involved |

⚠⚠ The first row is the one that matters, and it postdates the sweep
below: seven of the eleven copies that sweep collapsed into
`reachableMarks` (`findCapability`, `findBuildVessel`, `findBath`,
`findWater`, `findBook`, `reachOf`, `claimUtensil`) were **instrument
resolutions**, and collapsing a walk into a shared helper leaves it a
walk — unaddressable by the player, and hiding the view (`hammer ingot`
had never worked). Those seven are args now. `reachableMarks` keeps the
callers whose question is genuinely "everything here": the prompt pool
(`read`, `zap`) and a diagnostic read (`forge`).

⚠ **A query applies perception; `reachableFrom` does not.** A *player*
asking "what can I reach" must not be told about what they cannot see, so
anything viewer-facing takes the query. `reachableFrom` is engine
bookkeeping and takes the same license `system mode` does.

⚠⚠ **`reachableMarks` and `reachableFrom` are two questions, not one.**
`reachableFrom` is *what you can act on*, so it adds **slot occupants** —
what you wear and what you wield — because `sharpen my sword` is
legitimate and the sword is in a slot, not in your pack. `reachableMarks`
is *what you could aim something at*, and a controller's targeting pool
stops at what you carry. **Both exclude the actor**; a query that must
include self (`look me`) is the `reachable:[…]` seed, which is the only
one of the three that does. Do not merge them.

| | slot occupants | carried | co-located | adjacent rooms | the actor | perception |
|---|---|---|---|---|---|---|
| `reachableMarks(giver)` | — | ✅ | ✅ | — | — | — |
| `ContainmentApi.reachableFrom(actor)` | ✅ | ✅ | ✅ | — | — | — |
| `reachable:[…]` (MQL, viewer-gated) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

⚠ The seed also carries the place's surface (its ways, their doors, open
ground seen across a way — `PerceptionApi.reach`'s `here` pool) and
hosted updates; the two code-side pools stop at the room. So
the query is not merely the same set with fog applied — it is a wider
question, and that is another reason not to treat any of the three as a
drop-in for another.

```typescript
// GOOD — the reach is inherited; only the predicate is yours
return this.reachableMarks(giver).find(
  (c) => MixinApi.isTangible(c) && (c.getMaterial()?.getTags() ?? []).includes('brittle'),
) ?? null;
```

⭐ **The ordering is the reason it must not be rebuilt.** The reach is
**on-person before floor**, so a first-match consumer prefers your own
gear over whatever is lying about — the same on-person-first contract
MQL's `reachable` seed keeps (`api/mql/scope-walk.ts`, which absorbed
the deleted `ContainmentApi.findReachable`). A hand-rolled copy gets
that right by accident or not at all, and nothing tells you which.

⚠ It also **excludes the actor**. Several hand-rolled copies did not,
which let an actor match their own predicate — a Bulkable creature
reading as *"water to wash with"*.

### ⚠⚠ Why eleven copies existed, because it was not carelessness

`reachableMarks` took a **`CommandContext`** and every would-be caller
had a **`Stuff`**. So the cheapest correct thing any author could do was
write the seven lines again — and eleven did, often under a name that
described the *predicate* rather than the reach (`reachOf`, `findBath`,
`findWater`, `findBook`, `castInReach`), which is what kept the
duplication invisible to everyone including the people writing it.

⚠ **And for a non-controller there was no sanctioned option at all.**
`ContainmentApi.findReachable` had been deleted into `mql/scope-walk.ts`
— a sealed subdir only `api/mql.ts` may import from — so a brain or a
logic singleton that needed the pool could not reach it by any legal
route, and wrote the two hops by hand because that was the only thing
available. `ContainmentApi.reachableFrom` is the missing door — put back
where the finder used to live, which is also the only Api tier
`lint:object-verbs` lets a subject-first containment verb sit in.

⭐ **A helper with three callers sitting beside ten re-implementations
is a seam that is wrong, not ten careless authors.** The fix was to
widen the parameter to the thing callers actually hold; the sweep then
fell out. When you find yourself rebuilding something the base class
offers, check the signature before you blame the author — and one more
module function is one more caller that *cannot* reach an inherited
method, which is why `MeasureFigureController.findBook` had to become a
method before it could collapse.

---

## ⛔ A controller's late continuation calling `this`
> **ap** · reach `layer:controller` · guard `lint:completion-this` · caught `commit` · live
> **Rule:** Don't call this from a controller's late continuation — capture giver/values first and tell from a fresh scheduler root.

**Don't:** keep working on a command after it has answered by reaching
back into the controller:
`void SomeApi.slowThing().then((r) => this.tell(context, this.format(r)))`.

**Do:** capture what the continuation needs (the giver, the plain
values) before `execute` returns. Do the work in `protected static`
methods reached through `this.constructor` (never module functions —
`lint:controller-functions`), and tell the result from a fresh scheduler root:
`ScheduleApi.schedule(0, () => tellGiver(giver, text), { propagateAttribution: false })`.

**Why.** A controller instance is destroyed when its command returns, so
every later method call on it is a silent no-op. The only trace is a
console line: `[inert] verdict() called on destroyed Stuff …`. A frame
sent from the finished command's context is also stamped with a closed
command id.

The per-reload type-check (2026-10-21) shipped this way first. Its
background verdict never arrived, a controller test could not see it,
and the live drive did. See `ReloadController`'s `verdictOf`/`tellGiver`.

## Two words for one view
> **ap** · reach `layer:controller` · guard `lint:one-word` · caught `commit` · live
> **Rule:** Don't list synonym verbs on a view — one word per view; shortcuts are removable defaultAliases.

```yaml
# NOT ALLOWED — a synonym is a second verb nobody can find in help
verbs: [look, examine, exa]

# CORRECT — one word; a MUD-standard shortcut is a removable player alias
verbs: [look]
defaultAliases: [l]
```

A view names exactly one verb. The only other words are **default player
aliases** — one- or two-character shortcuts for a verb typed many times
a session (`l`, `i`, `h`, `?`, `'`) — declared on the view, owned by the
player, removable with `alias unset`. A synonym is not a shortcut: the
verb is the word `help` teaches. Where two acts genuinely share a word,
the views must have **provably disjoint shapes** (`throw X to Y` ·
`throw X` · `throw X at Y`). Enforced by `lint:one-word` and
`lint:verb-collisions` (controllers-are-io D16/D17).

## A flat verb for an institution transaction
> **ap** · reach `layer:controller` · guard `lint:institution-verbs` · caught `commit` · live
> **Rule:** Don't make an institution's book-writing act a flat verb — make it a subcommand of the book's noun (house appoint, job apply).

```yaml
# NOT ALLOWED — the book is implicit and the verb floats free
verbs: [appoint]   # whose roster?

# CORRECT — the transaction is a subcommand of the noun whose book it writes
verbs: [house]
subcommands:
  appoint: { controller: /platform/idea/cmd/banking/house/HouseAppointController, … }
```

An act that writes an institution's book (a roster, an operating account,
a shelf's consignment list, a parcel registry) is a subcommand of that
book's noun: `house appoint|dismiss|draw`, `job apply|quit|fulfill`,
`shelf consign|reclaim`, `rack check|reclaim`, `bank …`, `title
transfer|subdivide`. An act on a good or a person whose bookkeeping
merely follows stays bare (`buy`, `sell`, `pay`, `tip`). Enforced by
`lint:institution-verbs` (controllers-are-io D9).

## A permission decided in a controller
> **ap** · reach `layer:controller` · guard `lint:controller-gates` · caught `commit` · live
> **Rule:** Don't decide a permission in the controller — the model method that writes takes `by` and refuses itself.

```ts
// NOT ALLOWED — the gate protects one door
if (!(await AccessApi.can(giver, 'let', room))) return this.fail(context, …);
await warren.let(unit, giver);

// CORRECT — the method that writes asks who, with the actor as an argument
const answer = await warren.let(unit, giver);   // refuses `not-yours` itself
if (!answer.ok) return this.refuse(context, words(answer.reason), answer.reason);
```

A gate in a controller protects that controller. Every other caller of the
same model method — a worded replacement controller, a brain, a script, the
next verb — walks past it. The permission lives on the method that does the
read or write, taking `by`, and the controller's copy is deleted
(controller-liquidity D9; call-security.md § *the method asks who*).
`lint:controller-gates` counts what is left; each remaining site is a verb's
door onto a primitive the world itself must call ungated, named in the gate's
header.

## `greedy: true` on an object arg
> **ap** · reach `layer:controller` · guard `lint:greedy-object` · caught `commit` · live
> **Rule:** Don't set greedy: true on an object/objects arg — one word binds bare, multi-word names are quoted; greedy is for prose only.

```yaml
# NOT ALLOWED — the slot swallows every word after it
- name: thing
  type: object
  greedy: true

# CORRECT — one word binds bare; a name with a space in it is quoted
- name: thing
  type: object        # `buy apple`, `buy the apple`, `buy "dog loaf"`
```

A greedy object slot made every later word part of the name, so a
preposition or a second arg after it could never bind, and `the` became a
thing you could look at. The binder folds a leading article into the next
token, and words left over refuse with the quote hint (*too many words —
quote a name with a space in it*). The schema refuses `greedy` on
`object`/`objects`; greedy stays for PROSE (`say`, `dm`, a forum body).
`lint:greedy-object` is a hard 0 (controller-liquidity D3, W5).

## A nested subcommand
> **ap** · reach `layer:controller` · guard `lint:command-views` · caught `commit` · live
> **Rule:** Don't nest a subcommand inside a subcommand — depth is one; promote it to its own verb (hyphen-compound if non-diegetic).

```yaml
# NOT ALLOWED — a subcommand of a subcommand
verbs: [cockpit]
subcommands:
  layout:
    subcommands:
      save: { controller: … }

# CORRECT — a command is `verb target` or `verb subcommand target`
verbs: [client-layout]       # non-diegetic: a hyphenated compound name
subcommands:
  save: { controller: ../shell/ClientLayoutSaveController }
```

Depth is one. A second level is a noun that wants to be its own verb: a
diegetic one takes a plain word (`equip set save` → `outfit save`), an
interface or tooling one a compound name (`cockpit layout` →
`client-layout`, `stream rotation` → `stream-rotation`). The schema and
`CommandDefinition.validate()` refuse a nested stanza, and the depth half
of `lint:command-views` is a structural zero (controller-liquidity W16,
reversing W1's D2). See [command-spec.md § Depth](../subsystems/command-spec.md).

## A controller that decides between acts
> **ap** · reach `layer:controller` · guard `lint:multi-act` · caught `commit` · live
> **Rule:** Don't fork a controller between acts by target kind — walk the ladder: protocol mixin, option, subcommands, disjoint shapes.

```ts
// NOT ALLOWED — one word, several acts, picked by what the target is
if (MixinApi.isManualBuild(t)) return this.latchHeat(t);
if (isTool(t)) return this.sterilize(t);
return ContainmentApi.move(t, hearth, 'on');   // a third act: setting it on

// CORRECT — one act; each host answers it (a protocol mixin), and the
// act that was never this word goes to the verb that already does it
const plan = t.heatPlanFor(actor);   // HeatedMixin: a plan or a refusal; its
                                     // completion is the host's `takeHeat`
// `put <pot> on <hearth>` sets a vessel on the fire
```

A word names one act. When a controller forks on the target's kind, a
typed word (`switch (model.x)`), or `model.subcommand`, walk the remedy
ladder: (1) one act over several hosts — a protocol mixin or one planner,
retiring a stray head into the verb that already does it; (2) a manner —
an option; (3) subcommands of a noun the player groups the acts under,
each its own view entry and controller; (4) disjoint shapes of one word,
each its own controller (`dry <thing> with <cloth>` vs `dry <thing> on
<rack>`); (5) only then a new word (`spud`, `paste`). The protocol answers
facts and a reason; the controller words them. `lint:multi-act` counts what
is left (controller-liquidity D13; [command-spec.md](../subsystems/command-spec.md)).
