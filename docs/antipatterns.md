# Antipatterns to Avoid

This document lists coding patterns that should be avoided in the Saxonberg
codebase, with the correct alternative for each.

## A Wire Drive That Stands in Placeholder Content (or Carries Its Own Restart)

A drive proves a SYSTEM whatever the world holds; the localities are
placeholder and will be replaced (owner, 2026-11-20).

| Don't | Do |
|---|---|
| `Session.open(h, { startLocation: '/world/terminus/…' })`, bank at Terminus's counter, eat a shop's only stock | `standIn(PLAZA, …)` in the test-only scaffold (`/world/testbed`); stage what you consume — `hand`, `fundedAccount`, `standInNpc`, `stage` |
| Assume how the last drive left a door, a trap, a seat | `stage(CELLAR_DOOR, 'setLocked', true)` before relying on it |
| Name a fixture by word where several match (`get notebook`) | name your OWN thing by the id `hand` returned — but never across a re-login (a returning body re-mints what it carries) |
| `spawnSync('…dev-preflight.mjs')` + `bootOwnedWorld()` in a test file | `restartWorld()` — it waits for the shutdown save and returns the `TimedStop` |

Enforced by `lint:wire-content` (a census that only falls; a restart copy is
at zero). See [testing.md § The scaffold](./testing.md).

## Thin Api Wrappers over Object Methods

**ANTIPATTERN**: An Api method whose whole job is
`if (MixinApi.isX(stuff)) return stuff.foo()` — a forwarder that adds no
orchestration, no cross-object logic, and no security value.

### BAD (Api hop for a single object read)

```typescript
// An Api method that just relays the object's own answer
public static conditionsOf(target: Stuff): readonly ActiveCondition[] {
  if (!MixinApi.isVitals(target)) return [];
  return target.getConditions();
}
// ...and every caller paying the hop:
const conditions = ConditionApi.conditionsOf(victim);
```

### GOOD (call the object; narrow locally)

```typescript
if (MixinApi.isVitals(victim)) {
  const conditions = victim.getConditions();
}
```

It's an OO world: methods are the contract between Stuff objects, and the
caller's own `MixinApi.isX` narrowing is the type check — localized where
the composition assumption actually lives. An Api method earns its
existence by *orchestrating* (e.g. `ContainmentApi.move`,
`ConditionApi.inflict`) — never by relaying one object's answer. The
2026-07 sweep removed this family (`getContainer`/`getContents`/
`materialOf`/`conditionsOf`/`afflict`/`relieve`/lifecycle predicates/…);
don't reintroduce it. Enforced by `pnpm lint:thin-forwarder` (CI-gating).

### ⚠⚠ The FAT variant — a new Api whose methods take the host first

**The thin-forwarder lint does not catch this, and the section title
undersells it.** `check-thin-forwarder` only flags a body that is *purely*
`return param.method(...)`. An Api method that does real work — a walk, a
sort, an aggregation — passes that lint while committing the same sin, if
its **subject is a world object it takes as a parameter**.

```typescript
// BAD — every method's subject is the wearer, so this is XApi.verb(host, …)
CoveringApi.stackAt(wearer, partKey)
CoveringApi.bodyInsulation(wearer)
CoveringApi.wouldViolateLadder(wearer, candidate)
```
```typescript
// GOOD — the wearer answers about its own slots
wearer.coveringAt(partKey)
wearer.bodyInsulation()
wearer.wouldLayerViolate(candidate)
```

⚠ **"But it deduplicates three callers" is not a reason to mint an Api.**
It is a reason to put the method on the object all three callers already
hold — which drops a parameter instead of adding a hop.

**The test, before you write a new `*Api`:** does it fall under one of the
**four mandates** enumerated in `scripts/check-object-verbs.ts`?

1. a **subjectless service**,
2. **framework lifecycle** around a least-trusted host,
3. the **import / exterior boundary**,
4. **subjectless cross-cutting dispatch**.

If the answer is "none of those, but it's convenient" — it is an
antipattern, and `pnpm lint:object-verbs` will fail the build. That lint
counts every public static on an exported `*Api` under `src/mud/api/`
whose **first parameter is typed as a world object**, and has been
**CI-gating with a required census of zero** since the Api OO sweep's exit
(Phase G). The sweep took ~100 such methods across ~20 Apis to zero;
adding one back is a regression, not a new feature.

⭐ Note the split that survives all of this: the **`XApi` ↔ `XLogic`
tier** is mandatory *for an Api that should exist* (§ Collapsing the Api ↔
Logic Split). This section is about whether it should exist at all.

## Wording a Refusal in the Controller — or Throwing a Bespoke Refusal Class

The object decides a refusal and its facts; the reason's ROW words it; the
controller does neither (failure-model, 2026-11 —
[response-envelope.md § `refused`](./subsystems/response-envelope.md)).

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

## `ApiOnly` as a Substitute for a Real Security Contract

**ANTIPATTERN**: Gating a privileged object mutator `ApiOnly` (any
`api/**` / `platform/idea/api/**` caller) and adding an Api method purely so
*something in the Api tier* is the caller. The gate then says nothing
about *who* legitimately performs the mutation.

### BAD

```typescript
@CallSecurity(SecurityPolicies.ApiOnly) // "someone in the Api tier"
public _setActivePartyPath(path: string): void { ... }
```

### GOOD (participant contract)

```typescript
// The Party acting on this member is the legitimate writer — and only
// to itself, and only if it actually rosters me.
const ByRosteringParty = SecurityPolicies.FromClass(() => Party, {
  where: (caller, target, _m, args) =>
    args[0] === '' ||
    (args[0] === (caller as Party).getTemplatePath() &&
      (caller as Party).isMember((target as PartyMember).partyMemberId())),
});

@CallSecurity(ByRosteringParty)
public _setActivePartyPath(path: string): void { ... }
```

Express the contract in terms of **which Stuff is participating in the
call** (`FromClass` / `FromMixin` + a relational `where` over the call
args), or name the one privileged caller by its stable identity
(`FromTemplate('/platform/idea/api/<feature>')` for an owning logic singleton).
See [subsystems/call-security.md § Participant contracts](./subsystems/call-security.md).

## Collapsing the Api ↔ Logic Split

**ANTIPATTERN**: Deleting a `platform/idea/api/<X>Logic.ts` singleton and having
the `XApi` facade (or a state registry) hold the resolution logic
directly, on the theory that "the logic tier only forwarded, so it
earned nothing."

The split is **not** an optimization to be collapsed — it is the
**hot-reload boundary**. The `XApi` facade is imported directly all over
the codebase, so it is *not* HMR-able; anything living on it is frozen
until a full restart. The `XLogic` singleton lives at `/platform/idea/api/<x>` and
is resolved fresh per call (`StuffApi.singletonSync` +
`HotReloadApi.getCurrentExport`), so editing it hot-reloads into every
caller. A logic tier that "only forwards to a registry" still owns
registry resolution, caching, and the fail-open/fail-closed policy — and
even if it were a pure forward, the tier must stay so that logic *added
later* lands in the HMR-able unit, not on the frozen facade.

**INSTEAD**: Every substrate Api keeps its `XApi` (thin interface,
non-HMR) → `XLogic` (`/platform/idea/api/<x>`, HMR-able) pair. The facade forwards
`return logic().m(...)`; the logic holds the behavior. State registries
(`AccessRegistry`, `OfficeRegistry`) hold durable *state*, gated to admit
the logic singleton (`FromTemplate('/platform/idea/api/<x>')`) — they are not a
substitute for the logic tier. (The 2026-07 sweep briefly collapsed
`access`/`office` this way and it was reverted — the split is
mandatory.) See [subsystems/call-security.md § The Api ↔ logic-singleton split is the hot-reload boundary](./subsystems/call-security.md).

The genuinely-empty thing worth deleting is a *public method on the Api
surface* that only relays a Stuff parameter's own answer — see
[§ Thin Api Wrappers over Object Methods](#thin-api-wrappers-over-object-methods)
above. That is a method-level cut (→ a Stuff-to-Stuff contract), never a
tier-level one.

## Free-Standing Module-Scope Statements

**ANTIPATTERN**: Executable statements at module scope — registration
calls, hook installs, state mutation — running as an import side
effect.

```typescript
// BAD — import-time registration
SchedulerApi.registerActivity(SEARCH_ACTIVITY_TYPE, SearchActivity);
SecurityApi.decorateApiClass(FooApi);
DialogueEffectRegistry.register('bank-circle', BANK_CIRCLE_EFFECT);
```

**INSTEAD**: module scope *declares*; initialization happens through a
runtime lifecycle — capture-at-use (the scheduler dispatch index),
`onCreate` (instance lifecycle),
`BootstrapManager.installFrameworkWiring()` (the boot seam), or a lazy
first-use initializer.

**The two sanctioned module-scope exceptions** (both in the lint's
allowlist): the five branch files' `Stuff._registerTopLevelBranch(...)`
self-registration (a load-order-coupled root invariant), and an `*Api`
facade's trailing `SecurityApi.decorateApiClass(FooApi)`. An Api class is
a thin, caller-facing *interface* — imported directly, never hot-reloaded
— so there is no lifecycle for it to join the world through; the module
tail IS its registration. (The 2026-07 sweep briefly routed Api
decoration through `ModuleApi.stamp` to avoid the module-scope call; that
was reverted — the self-decorate tail is the pattern.) Full pattern
table:
[architecture.md § Module scope declares; lifecycles initialize](./architecture.md).
Enforced by `pnpm lint:module-scope` (CI-gating).

## Bespoke Object-Search Algorithms

**ANTIPATTERN**: Reading the whole object registry — by a hand-rolled
`getAllObjects()` loop, **or by a `world:` query**, which is the same
scan behind nicer syntax.

```typescript
// BAD — a private world scan
for (const obj of StuffApi.getAllObjects()) {
  if (MixinApi.isAttendant(obj)) out.push(obj);
}
// BAD — and this is the SAME defect, which this document used to
// recommend as the fix:
const points = MqlApi.resolveMany('world:[mixin.AttendantMixin]', {
  commandGiver: null,
  scope: 'world',
});
// BAD — a bespoke reachability walk (the deleted findReachable)
```

⚠⚠ **This entry taught the defect for a year.** It showed a hand-rolled
loop as the wrong way and a `world:` query as the right way — using, as
its worked example, a call site that later turned out to be one of
seventeen doing the same thing. So the pattern was never drift: it was
the documented house style, and `lint:world-scan` enforced the teaching.
The cost does not scale with the answer, it scales with **how much world
exists** (1,785 objects with nobody logged in, and it never shrinks)
multiplied by how often the question is asked — and one of the
seventeen, asked once per creature per tick, pinned a CPU core in a live
drive.

⭐ **The rule now: you may not be handed the world; you may ask it a
question.**

**INSTEAD** — in this order:

**1. Ask the owner.** *Which business operates here*, *who works at this
organization*, *which host holds this item*, *what lanes touch this
place*. Every one of those has an owner, and the answer belongs on it as
a named, keyed method — which is also the seam an index can go behind
later without a caller moving.

```typescript
EmploymentApi.businessAt(locationPath);   // not: every business, .find
EmploymentApi.employeesOf(orgPath);       // not: every Employed, filter
item.getOccupiedHost();                   // not: every Slotted, look in
catalogue.lanesAt(path);                  // not: every lane, .filter
```

**2. Anchor the search.** `reachable` for what an actor can act on,
`person` for bearer semantics (a key on the floor is never "presented"),
`here` / `inventory` / `online`, or a `/path` glob when the population is
declared under one branch. A path glob is answered by the registry's
existing trie and is very often the cheapest honest rung —
`LocomotionLogic.allModes` is eleven rows under one branch and needs no
index at all.

**3. Only then, the index.** When the population genuinely is global AND
selective — every `PersistableMixin`, every `BankMixin` — ask the
REGISTRY, not the query language:

```typescript
// The ONLY sanctioned registry-wide read, and only from a method the
// pair list names.
const hosts = StuffApi.findByMixin('PersistableMixin');
```

⭐ **Note what it is NOT: a query.** Every one of the engine's eleven
wide reads asked for exactly `world:[mixin.X]` — no chaining, no
scoring, no viewer, no other filter. None of them wanted a query
language; they wanted *every object composing X*, which is what this is.

`findByMixin` is gated to a list of `(template, method)` pairs declared
beside it in `api/stuff.ts` — an object is trusted for ONE function. And
the parameter type is the second half of the guarantee: you name a
**mixin**, so an unindexed read of the whole world is not expressible
here at all. That used to be a runtime check inside the resolver; a
signature is better.

⚠ **A null giver is not a grant.** System mode says *nobody is looking*;
it never said *and therefore you may read everything*. The two happened
to coincide, and separating them is what closed this door.

**A person typing `world:` is refused**, on every surface, with one
exception: somebody the **executive** says may read the world — today
the holder of the Prime Minister's seat — whose query resolves and who
is **told what it cost** (a `registry-scan` note). There are no standing
`world:` subscriptions for anybody, seat included — a subscription
re-runs on every change and there is nobody to tell.

⛔ **And the exemption is not a second door.** `MqlApi` is
`resolveOne`/`resolveMany`, differing only by cardinality; the entitled
query and the refused one go through the same one. A permission is a
fact about *the person at the helm*, so it lives in the execution
environment (`ExecutionContextApi.getWorldReadGrant()`, planted only by
`CompactApi.readWorldAs`), never in a parameter the caller supplies and
never in a specially-gated entry point. **A gate that admits one calling
function is a calling convention standing in for an authority** — it
says which code ran, which is exactly what you did not want to know.

Enforced by `pnpm lint:world-scan` (CI-gating), which now watches both
patterns: the raw enumeration (three sanctioned homes) and the `world:`
query (the owners on the pair list). Every pair is resolved by
`lint:gates` — including that the class really declares a method of that
name, because a mistyped method denies forever while looking correct.

## Searching (or Booting) for What a Reference Should Name

⭐⭐ The house rule (the scan sweep, 2026-10-14): **content loads when a
player's act forces it, by following AUTHORED references from what is
already loaded — never by searching the template table, and never at boot
unless the reason is written down.** A search or a boot entry is what a
reference pointing the WRONG WAY forces.

| Don't | Do |
|---|---|
| `Template.findDescendants('/')` → "which business operates this room?" | the house's own `operatingLocations`, read REVERSED by the location graph: `NavigationApi.attachedTo(room, 'house')`; `ensureOperatorAt` follows the place |
| a `boot:` entry so a sync read can find a house, an org, a book | let the place load it — the location graph attaches it from the reference the house/book already authors ([location-graph.md § Attachments](./subsystems/location-graph.md)); an organization is a **relation** — `await StuffApi.singleton(path)` at the act |
| a hand-authored reverse list on the place (`stands:`, `structures:`) so loading it loads its dependents | nothing — the forward reference already exists; derive the reverse in the location graph's record (retired in review, 2026-10-14: a second copy of one fact, on every location, for a handful of rows) |
| a `boot:` entry so a species / material / biome is resident | declare the citing field `ref: 'identity:constituent'` — the applier loads it with its holder |
| `Template.findByClass(Species)` to find "what lives in this reach" | the reach names its species (`stocks:`), each loaded at the read |
| a pack catalogue that scans `findWhereDataHas('parentExtent')` | `NavigationApi.attachedTo(key, 'institution')` — the graph's record anchors each `parentExtent` at its extent and reads the key's ancestry |
| a pack `boot:` entry for a dictionary read by a typed word | `await StuffApi.singleton(CATALOGUE_PATH)` at the verb; its creation warms it — or, when an Api's reads stand on it, the Api's `static needs` (next row) |
| a class readying its Api's data (`StuffApi.ready(FooApi)`, a setter returning a dictionary load, an `onCreate` that warms a catalogue) | declare it in the Api's `static needs`; the boot stands it (`AppBootstrap`, load-on-use W10 — [call-security.md](./subsystems/call-security.md)) |

⚠ **What legitimately stays booted:** the engine's wardens and
registries; every Api's declared `needs`; a catalogue read SYNCHRONOUSLY with no act-shaped async seam
before the read (the *reader rule* — say so in the entry's reason); and
the houses whose NPCs act while nobody is present
(→ `unobserved-economy-slate`). `lint:boot-entries` and
`lint:template-scans` hold the rest at zero growth.

## Hunting for an Instrument Instead of Declaring It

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
[mql-grammar.md](./mql-grammar.md) § Filter expressions.

```yaml
- name: tool
  default: "reachable:[capability.digging]"
  requires: [ToolMixin]
```

⚠ It is fine for the controller to narrow further on **state** the
predicate cannot express: `bake` resolves on `BurnerMixin` and then
checks *lit, fuelled, and a chamber*, because no mixin means "lit".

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
**identity** — `bake` checks lit + fuelled, `sharpen` checks unbroken,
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

## Typing a Bound Object Field as `Stuff`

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

## A Row Key the Hydrator Never Writes

**ANTIPATTERN**: authoring a `data:` key that names no persistent field
of the row's class — `material:` where the field is `_materialPath`.

The Hydrator iterates the class's `fieldMeta` and reads `data[field]`
for each; a key it does not iterate is not an error, not a warning, and
not a field. **49 rows across eight packs** authored `material:` and had
no material: the barn's wheat was "not grain" at the mill, a loaf had
nothing to eat, a plant was made of nothing, and `lint:perishable` —
which reads `_materialPath` — had 28 fewer rows to look at than the
world contained. Found the day a drive typed `mill wheat` at a sack.

⚠ There is no gate for this yet — a key is only wrong relative to a
class's composed `fieldMeta`, which is a runtime fact the textual gates
cannot see. The install step could validate `data:` keys against
`describeClass`; until it does, **`_materialPath`** is the field, and a
row test that pins `.material` is pinning a dead key.

## An Api May Not Hand Back Its Table

**ANTIPATTERN**: A public read that returns a whole collection, which
the caller then narrows.

```typescript
// BAD — three ways of saying "I wanted one thing and asked for all of them"
(await ParcelApi.allRecords()).find((r) => r.getExtent() === extent);
(await catalogue.allLanes()).filter((l) => l.nodes.includes(here));
PlayerApi.getAllAvatars()[0];
```

The scan is the same as the world-scan above; only the table differs.
And the surface is worse than the call site, because it invites the next
caller to do it too.

**INSTEAD**: name the question and answer it inside the owner.
`registry.recordFor(extent)`, `catalogue.lanesAt(here)`,
`PlayerApi.findAvatarByUserId(id)`. If the owner has no such read, **add
one** — that is the fix, and it is where an index can later go.

⭐ **Three tests decide whether a whole-table read is a defect:**

1. **Does it grow with the world, or with something bounded?** The
   avatar roster grows with *concurrency* and a channel broadcast
   genuinely wants all of it, so `PlayerApi.getAllAvatars()` stays. The
   parcel table grows with how much land has ever been titled.
2. **Is it keyed without taking a key?** `BankingApi.accountsOf()` and
   `ContractApi.activeClaims()` look unkeyed and are not — both derive
   the subject from the execution context. A signature-only reading
   calls those defects; they are not.
3. **Is the narrowing at the CALL site?** An owner narrowing its own
   table (`this.allModes().filter(…)`) is the fix, not the defect.

Test 3 is mechanical, so it is a gate: `pnpm lint:whole-table`, a
ratchet at zero, with an exemption list that ships empty. Tests 1 and 2
stay a review judgment, because no regex can make them.

## `StuffApi.create()` Instead of a Template

**ANTIPATTERN**: Building a statically-describable object with
`StuffApi.create(() => new X())` instead of authoring a template and
`StuffApi.clone(path)`-ing it. Templates are the content system —
CMS-editable, pack-shippable, hot-rehydratable; a raw `create` opts
the object out of all of that.

⭐⭐ **The rule, in the user's words: *the template is the base, the
factory is the patch.*** A factory that builds from RUNTIME state is a
real pattern — but it should still CLONE a row and patch what the row
cannot know, doing as much as possible in the template. A code-minted
object can say nothing an author wrote: no prose, no keywords, no
detail. The coat-check ticket carried a comment reading *"a
runtime-minted thing has no row to author them in"*, and that comment
was the finding, not the justification.

⚠ **Three of the four categories this section used to list are
retired** (template inheritance, 2026-09-25), because each was an
argument about an object's LIFETIME rather than about whether a person
could author it:

- ~~Live-ref relational~~ — an `Exit` is a clone of a kind row and the
  live refs arrive through `bind`; a `BoundaryAnchor` was a clone its
  boundary minted at `onCreate` (the anchors retired with the boundary
  build, 2026-11).
- ~~Dynamically-minted uniques~~ — that is the `asIdentityPath`
  channel, not a reason to skip the row: `Party` clones
  `/platform/idea/Party` with `/platform/idea/party/<uuid>` as its
  identity, exactly as an Avatar does. So does the eval scratch.
- ~~Transient single-use vessels~~ — *"a template would be a seed row
  nothing ever edits"* was the strike's defence. A row nobody edits is
  still a row somebody CAN.

**What survives, enumerated and gated** (`pnpm lint:create-sites`,
ceiling 5):

- **The connection layer** — per-socket objects with no world identity
  (`Interactive`, `Login`).
- **A framework seam that takes a FACTORY from its caller** —
  `PersistableLogic`'s shadow follower. There is no path to look up,
  because the caller supplies the class. (`BoundaryApi.create` was the
  other until the boundary build, 2026-11, retired it: `BoundaryApi`
  only attaches now, and every boundary is a cloned row.)
- **Introspection of a CLASS** — `StudioLogic.readClassDefault`
  constructs an instance to ask the class what its defaults are, so a
  row would be answering a question about itself.

Anything else — a fixture, an item, an NPC, a room — gets a template
and a clone. When in doubt, it's a template.

**Not an exception: an object derived from another object.** "This
instance's state comes from a live source, not from authored data" is not
a reason to skip the template — it is the `StackableApi.split` shape.
Clone at a template, then copy the derived fields in. The corpse a death
leaves behind does exactly this: what a corpse *is* is authored
(`/stuff/thing/Corpse`), whose it *was* is poured in through a gated
applier. `byTemplatePath` is a multi-bucket, so many instances sharing one
path is ordinary — only `StuffApi.singleton()` objects to it.

## Duck Typing with Mixins

**ANTIPATTERN**: Checking for method existence using `typeof` instead of
using proper API layers.

For the full mixin framework — authoring conventions, the `Mixins`
registry, `MixinApi` predicates, composition order, and how mixins
integrate with persistence/commands/security — see
[subsystems/mixins.md](./subsystems/mixins.md).

### BAD (duck typing)

```typescript
// Checking if method exists
if (typeof obj.addContainable === 'function') {
  obj.addContainable(item);
}

// Checking if property exists
if (obj.environment) {
  const env = obj.environment;
}

// Multiple checks for mixin methods
if (typeof container.removeContainable === 'function') {
  container.removeContainable(item);
}
if (typeof target.setContainer === 'function') {
  target.setContainer(newContainer);
}
```

### GOOD (proper API layers)

```typescript
// PREFERRED: type-predicate narrowing when you need to call interface methods
if (MixinApi.isContainer(obj)) {
  obj.addContainable(item); // obj is narrowed to Stuff & Container
}

// Use MixinApi.hasMixin() for dynamic introspection (no narrowing needed)
if (MixinApi.hasMixin(obj.constructor, Mixins.Container)) {
  // e.g., iterating capabilities, reporting — not calling interface methods
}

// Use ContainmentApi for movement operations
ContainmentApi.move(sword, avatar);    // pick up (source inferred)
ContainmentApi.move(sword, location);  // drop (source inferred)

// Read contents directly off the narrowed container
const items = container.getContents();
```

### Narrowing predicates vs. `hasMixin()`

`MixinApi` exposes an `isX()` predicate for every registered mixin
(`isContainer`, `isContainable`, `isSensor`, `isVocal`, `isNamed`,
`isGendered`, `isVisible`, `isPerceptible`, `isDetailed`, `isPropertied`,
`isCommandGiver`, …). Each returns `obj is Stuff & <Interface>` and threads
the mixin's public interface into TypeScript's control-flow narrowing.

- **Use `MixinApi.isX(obj)`** when you want to check presence *and* call
  interface methods on the narrowed object. This is the dominant case.
- **Use `MixinApi.hasMixin(obj.constructor, Mixins.X)`** only when you're
  introspecting dynamically (e.g., walking a constructor's mixin chain,
  collecting persistent fields) and don't need to narrow `obj`.

### Why duck typing is bad

1. **Type safety**: no compile-time checking — typos and wrong method names
   fail at runtime.
2. **Unclear intent**: doesn't communicate WHICH mixin provides the
   functionality.
3. **Maintenance**: hard to track which mixins are actually required.
4. **Debugging**: failures are silent — `typeof` returns false instead of
   throwing.
5. **Testing**: hard to mock — tests must implement exact method signatures.
6. **Refactoring**: renaming mixin methods breaks code silently.

### Proper API benefits

1. **Explicit mixin checks**: `MixinApi.hasMixin(obj.constructor, Mixins.Container)`
   makes requirements clear.
2. **Centralized logic**: movement operations go through `ContainmentApi`.
3. **Consistent patterns**: same API across the entire codebase.
4. **Type safety**: API methods provide better type hints.
5. **Hook execution**: `ContainmentApi` ensures hooks run correctly.
6. **Testability**: easy to mock APIs for unit tests.

## Free-Floating Exported Helper Functions — Fold Into a Class/Api

Modules export **classes and types only**. A loose `export function`
that's just a helper is the antipattern — it's invisible to the
`callable == visible` surface, doesn't plug into the doc/help system,
and is exactly the drift the normalized surface architecture closes off.

### BAD (a stray exported helper)

```typescript
// api/foo.ts
export function normalizeFooKey(raw: string): string { … }  // ESLint error
```

### GOOD (fold it into the owning Api / class / value-object)

```typescript
// api/foo.ts
export class FooApi {
  static normalizeKey(raw: string): string { … }  // a real, gated, visible method
}
```

The only exported functions that are *not* this antipattern are the
three recognized categories — **mixin factories** (`export function
FooMixin`), **decorators** (`lib/security/decorators.ts` +
`RequiresActive.ts`), and **sealed-subdir pipeline internals**
(`api/mql/**`, `api/mml/**`) — plus a small, registered set of ad-hoc
exceptions (test-only white-box exports; backend→mudlib DI seams), each
marked at its site with `eslint-disable-next-line no-restricted-syntax`
+ a reason. Both ESLint rules (`api/*.ts`, `lib/**/*.ts`) enforce this.

**Adding a new exception requires the user's explicit sign-off first** —
see [architecture.md § Export discipline & the sanctioned-exception
registry](./architecture.md) for the rule, the live catalog, and the
ask-first protocol.

## Movement Hierarchy

Four levels of movement abstraction, listed from highest to lowest.
NEVER skip levels.

### Level 0: `LocomotionApi.traverseWithDefault(actor, exit)` — default mode

`actor.traverse(exit, LocomotionApi.defaultModeFor(actor))` and nothing
more: the default-mode chain (explicit `movement.defaultMode` setting →
bodyplan `defaultLocomotionMode` → `'walk'`). Use from NPC brains and
any caller with no mode of its own.

### Level 1: `Mobile.traverse(exit, mode, opts?)` — ⭐ the one crossing

**The authoritative move.** Every self-powered crossing goes through it
— a player's `go`, an NPC brain, a `Journey` leg — and it owns the whole
sequence: the gate cascade (`LocomotionApi.canTraverseExit`, whose
exit step — the async `Exit.canTraverse` — reads whatever moves) → the mover's `beforeTraverse` (combat's
flee) → passthrough to the conveyance host → engagement + exertion
(`engageAround`, called from inside) → apply (`Exit.applyTraversal`) → the
places' `canExit`/`canEnter` → the move. It **returns** a
`TraversalGuard`; a refusal is an answer, never a throw.

```typescript
const guard = await actor.traverse(exit, mode.getName());
if (!guard.ok) { /* render guard.reason, or hold position */ }
```

⛔ **Don't** gate before it (`canTraverseExit` then `traverse` is the
double-gate this hierarchy removed), **don't** wrap it in `engageAround`
(it engages itself; wrapping would make a rider exert), and **don't**
resolve the conveyance host yourself. A controller picks the exit and
the mode and renders the guard — nothing else.

`opts.carriedBy` is the conveyance ripple's alone: a rider moved by its
mount skips the cascade, the flee and the exertion.

### Level 2: `LocomotionApi.engageAround(...)` — internal to Level 1

Sets `engagedMode`, runs the crossing, exerts the body only when the
guard is `ok`, and clears a transient mode. `Mobile.traverse` calls it;
nothing else should.

### Level 3: `ContainmentApi.move()` — mid level (the correct layer)

For ANY containable object movement with hooks:

```typescript
// Pick up item (automatically removes from current location)
ContainmentApi.move(sword, avatar);

// Drop item (automatically removes from avatar's inventory)
ContainmentApi.move(sword, location);

// Move player to new room
ContainmentApi.move(avatar, newRoom);
```

**When to use**: inventory commands (get, drop), object manipulation,
teleportation.

`move()` automatically determines the current container from
`item.getContainer()`, so you only need to specify the destination.

**Contract**:
- Parameters are typed `Stuff & Containable` (item) and `Stuff & Container`
  (to). Callers must narrow first — typically with
  `MixinApi.isContainable(x)` / `MixinApi.isContainer(y)`.
- Returns `void`. Programmatic contract violations (e.g., passing an item
  that isn't containable at runtime) throw; there are no boolean "success"
  flags.
- **User-input validation is separate**: YAML command definitions declare
  validators like `mustBeContainable` that run before the controller. The
  runtime narrowing inside a controller is a contract assertion for
  programmatic-bypass callers, not a user-facing check — they are NOT
  redundant.

### Level 4: `setContainer()` / `addContainable()` — low level (NEVER call directly)

Only called by `ContainmentApi.move()`:

```typescript
// NEVER do this
const currentContainer = item.getContainer();
if (currentContainer) {
  currentContainer.removeContainable(item);
}
newContainer.addContainable(item);
item.setContainer(newContainer);

// ALWAYS use this instead
ContainmentApi.move(item, newContainer);
```

**When to use**: never. Only `ContainmentApi` should call these methods.

## Available API Methods

### MixinApi (mixin-agnostic utilities)

```typescript
// Type-predicate narrowing — preferred when calling interface methods
if (MixinApi.isContainer(obj)) { /* obj: Stuff & Container */ }

// Dynamic introspection (no narrowing)
if (MixinApi.hasMixin(obj.constructor, Mixins.Container)) { … }

// Persistent field aggregation (walks the prototype chain)
const fields = MixinApi.getAllPersistentFields(obj.constructor);

// Instruction-field aggregation — the sibling shape for
// declarations applied via `applyX` (e.g., `exits` on Exitable).
const instructions = MixinApi.getAllInstructionFields(obj.constructor);

// Convert a lowerCamel field name to PascalCase — used to derive
// method names from field names (e.g., `set` + pascalCase('coords')
// → `setCoords`). Same convention the Hydrator's two-phase dispatch
// and `Zone.lookupField` use.
const suffix = MixinApi.pascalCase('coords'); // → 'Coords'
```

### ContainmentApi (movement & containment)

```typescript
// Move object to a container (the correct way)
// Automatically removes from current location.
ContainmentApi.move(item, toContainer);

// Check if item is in container
const isInside = ContainmentApi.isContainedIn(item, container);

// Get the container holding an item (direct object read; narrow the
// receiver with MixinApi.isContainable first when needed)
const container = item.getContainer();

// Get contents from a container (direct object read; narrow with
// MixinApi.isContainer first when needed)
const contents = container.getContents();
```

### Stuff template-path read / stamp

```typescript
// Read the templatePath stamp on a runtime instance (the "I was
// cloned from /platform/agent/Avatar/foo" identity). Returns null when the
// Stuff was created via StuffApi.create with no template.
const tp = stuff.getTemplatePath();

// Stamp templatePath on a non-clone Stuff (e.g. EvalScript
// singletons) and re-key the byTemplatePath index. ApiOnly-gated;
// only call from Api code. Don't write the field directly.
stuff.setTemplatePath('/home/<id>/_eval');
```

**Don't conflate** `runtime.getTemplatePath()` with `template.path`.
A runtime Stuff's `templatePath` is the **stamp** linking it to its
template source. A `Template`'s `path` is the template's **own**
location in the content hierarchy. Code that took an arbitrary
Stuff from MQL (which can resolve to either a clone or a Template
doc) and wants the canonical content-tree string handles both
explicitly:

```typescript
const path = stuff instanceof Template
  ? stuff.path                  // template's hierarchy location
  : stuff.getTemplatePath();    // clone's source-template stamp
```

## Migration Pattern

When you encounter duck typing in existing code:

```typescript
// OLD CODE (duck typing)
const currentContainer = item.getContainer();
if (typeof currentContainer?.removeContainable === 'function') {
  currentContainer.removeContainable(item);
}
if (typeof newContainer.addContainable === 'function') {
  newContainer.addContainable(item);
}
if (typeof item.setContainer === 'function') {
  item.setContainer(newContainer);
}

// NEW CODE (proper API layer)
ContainmentApi.move(item, newContainer);
```

For mixin checks:

```typescript
// OLD CODE (duck typing)
if (typeof obj.getContents === 'function') {
  const items = obj.getContents();
}

// NEW CODE (narrow + call)
if (MixinApi.isContainer(obj)) {
  const items = obj.getContents();
}
```

## Display Names — Use `Stuff.getPresentation()`

Ad-hoc `getObjectName()` helpers that duck-type through `fullName` /
`name` / `shortDescription` are **not allowed**. Self-presentation is
a method every `Stuff` answers:

```typescript
// CORRECT — single source of truth for human-readable names
const name = obj.getPresentation();

// NOT ALLOWED — ad-hoc fallback chains in controllers/API code
function getObjectName(obj: any): string {
  if (typeof obj.fullName === 'string') return obj.fullName;
  if (typeof obj.name === 'string') return obj.name;
  if (typeof obj.shortDescription === 'string') return obj.shortDescription;
  return 'something';
}
```

`Stuff.getPresentation()` uses `MixinApi.isNamed()` / `isVisible()`
internally (not duck typing) and falls back in this order:

1. `NamedMixin.name`
2. `VisibleMixin.shortDescription`
3. Baked-in `'something'` default

For a `Stackable` stack the count folds in as an affix (`"30 coins"`).
The method ALWAYS returns a string; there is no caller-supplied
fallback. It is **viewer-blind** — the shared baseline. The
viewer-aware naming step (recognition / identification) composes on
top of it; see `docs/subsystems/belief.md`.
`getPresentation()` is left **shadowable** (not `@Final`) so masking /
disguise effects can override the rendered identity via a method
shadow.

**To *decorate* a name as MML (color it, mark it), do NOT put markup in
`getShortDescription()` / `getPresentation()`.** Those return a plain
string consumed in ~100 non-prose places (logs, `context.note`, escaping
`Mml.compose` interpolations, MQL scalars) — MML there renders as literal
or double-escaped tags. The name's markup home is the `Mml`-fragment
sibling **`Stuff.getPresentationMml(label)`**: `Mml.ref` composes it for
every identity tag; the default returns `null` (the plain escaped
fragment), and an override returns a richer fragment (e.g.
`Mml.color(statusColor, label)`). See
[messaging.md](./subsystems/messaging.md) and the `TpaTerminal`
status-light tint.

### Rule of thumb

- **Movement operations** (pick up, drop, teleport): use `ContainmentApi.move()`
- **Locomotion** (walk, climb, swim, fly, ride, drive): call
  `actor.traverse(exit, mode)` when the mode is known, or
  `LocomotionApi.traverseWithDefault(actor, exit)` for the default; read
  the returned guard. Don't pre-gate it, wrap it in `engageAround`, or
  `setEngagedMode` around it — the crossing does all three.
- **Container access** (get contents): narrow with
  `MixinApi.isContainer(obj)` and call `obj.getContents()` directly
- **Narrow and call**: use `MixinApi.isX(obj)` type predicates
- **Introspection only**: use `MixinApi.hasMixin(ctor, Mixins.X)`
- **Display text** (names/descriptions): use `Stuff.getPresentation()`

## Persistent Fields Default to Scalars; Marshallers Are the Escape Hatch

**THE RULE**: persistent fields default to scalars and arrays of
scalars (numbers, strings, booleans, null, primitive tuples,
templatePath strings for Stuff cross-references, keyword lists).
Mixins that carry richer runtime types decompose them into named
scalar fields and reconstruct on read. The hydrator's bracket-assign
stays dumb; setters validate one primitive shape each.

For the rare case where a field genuinely doesn't decompose
(variable-key maps, structured composites whose internal
substructure is the data), authors write a `Marshaller` (an Idea-
shaped Stuff at `lib/persistence/Marshaller.ts`) that owns the
runtime↔stored conversion. The mixin declares
a `marshaller` entry in `fieldMeta` (`fieldName: { marshaller:
marshallerTemplatePath }`) and the persistence framework applies it
transparently around the bracket-assign.

### BAD (object-shaped storage with a union setter)

```typescript
class AmbientLitMixin {
  static fieldMeta: FieldMeta = {
    ambientLight: { persistent: true },
  };
  // The setter accepts BOTH a runtime Light AND the raw doc shape
  // because the hydrator's bracket-assign drops a plain object in.
  setAmbientLight(value: Light | LightDataShape): void {
    this._ambientLight = Light.from(value);   // does double duty:
                                              // validation + coercion
  }
}
```

Two complaints. Setter is doing two jobs. Runtime callers can pass
nonsense (a raw object) and the setter swallows it. Storage is an
opaque blob in MongoDB.

### GOOD (scalar-flat persistence, strict setter)

```typescript
class AmbientLitMixin {
  static fieldMeta: FieldMeta = {
    ambientIntensity: { persistent: true },
    ambientColorTemperature: { persistent: true },
  };

  protected _ambientIntensity = 0;
  protected _ambientColorTemperature: number | null = null;

  // Each scalar accessor pair validates ONE shape:
  protected set ambientIntensity(v: number) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
      throw new TypeError('ambientIntensity must be a non-negative finite number');
    }
    this._ambientIntensity = v;
  }
  protected set ambientColorTemperature(v: number | string | null) {
    /* normalize to numeric Kelvin or null */
  }

  // Runtime API surfaces typed Quantity values, reconstructed
  // from the stored scalars on read. Strict on the value class:
  getAmbientFlux(): Quantity<'lumen'> {
    return Quantity.of(this._ambientIntensity, 'lumen');
  }
  setAmbientFlux(value: Quantity<'lumen'> | number | string): void { ... }

  getAmbientColorTemperature(): Quantity<'K'> | null { ... }
  setAmbientColorTemperature(value: Quantity<'K'> | string | null): void { ... }
}
```

Storage is two scalars. Each setter validates one primitive shape.
The runtime API is strict on the value class. (For Quantity-valued
fields this is one of two valid patterns — see also the
QuantityMarshaller route in `persistence.md` and `quantities.md`.)

### GOOD (escape hatch — Marshaller for genuinely composite fields)

When the storage shape genuinely doesn't decompose — variable-key
maps, structured composites — a Marshaller takes over the
runtime↔stored conversion:

```typescript
class MoneyBagMarshaller extends Marshaller<MoneyBag, Record<string, number>> {
  public static readonly templatePath = '/lib/persistence/MoneyBagMarshaller';
  fromStored(raw: Record<string, number>): MoneyBag { return MoneyBag.of(raw); }
  toStored(mb: MoneyBag): Record<string, number> { return mb.toRecord(); }
}

class WalletMixin {
  static fieldMeta: FieldMeta = {
    wallet: {
      persistent: true,
      marshaller: MoneyBagMarshaller.templatePath,
    },
  };

  // Setter is STRICT — the marshaller has already produced a MoneyBag
  // by the time the bracket-assign hits this setter on hydrate.
  setWallet(value: MoneyBag): void {
    if (!(value instanceof MoneyBag)) throw new TypeError('expected MoneyBag');
    this._wallet = value;
  }
}
```

`TemplateApplier.apply` and `Document.toDocument` /
`fromDocument` look up the marshaller via
`MixinApi.getAllFieldMarshallers(constructor)` and apply
`fromStored` / `toStored` around the bracket-assign / bracket-read.
(NB: `Document` is the persistence base class — distinct from the
self-persistence-spine `PersistableMixin`, which they share no code
with beyond this marshaller lookup.)

### Don't reach for a marshaller as a first move

Most fields decompose. A `{ aToB?, bToA? }` overrides object becomes
two scalar fields named `aToBOverride: number | null` and
`bToAOverride: number | null`; the runtime API can still expose
`getDirectionalOverrides()` returning the structured shape, but
storage is two named scalars. Marshallers exist for the cases where
the structured shape IS the data — variable keys, dynamic
composition — and decomposition would lose information.

## Per-Field Invariants Belong on Setters, Not in `normalize()` Hooks

**ANTIPATTERN**: A `#normalize()` private method called after hydration to
fix up shapes — coerce a boolean, lowercase a string, dedupe a list — is
re-implementing what setters already do, except in a place where the
language can't enforce it. Templates can be loaded by paths the original
author never anticipated; `Hydrator` subclasses can change; tests can
construct objects in ways that skip the hook. Setters can't be skipped.

### BAD (post-hydrate fixup)

```typescript
export class Door extends DoorBase {
  constructor(data?: Record<string, unknown>) {
    super();
    if (data) {
      // Manual hydration in the constructor.
      const fields = MixinApi.getAllPersistentFields(this.constructor);
      const target = this as unknown as Record<string, unknown>;
      for (const field of fields) {
        if (field in data) target[field] = data[field];
      }
      this.#normalize();
    }
  }

  public async initialize(): Promise<void> {
    // …and again here, after the clone-time hydrator runs.
    this.#normalize();
  }

  #normalize(): void {
    // Lowercase / trim / dedupe keywords, coerce open to boolean.
    const kw = super.getKeywords();
    if (kw.length > 0) {
      this.setKeywords([]);
      for (const k of kw) this.addKeyword(k);
    }
    this._open = this._open === true;
  }
}
```

The mixin's bulk `setKeywords()` ran a different code path than the
incremental `addKeyword()`. Mixed templates (some pre-normalized, some
not) silently diverge. The `_open === true` coercion silently absorbs
malformed templates instead of failing loudly.

### GOOD (setter-enforced invariant)

```typescript
// SealableMixin — public method does validation; the Hydrator's
// Phase 1 dispatch finds `setOpen` and routes through it.
public setOpen(value: boolean): void {
  if (typeof value !== 'boolean') {
    throw new TypeError(`Sealable.open must be a boolean, got ${typeof value}`);
  }
  this._open = value;
}

// PerceptibleMixin — accessor pair fires on bracket-assign when no
// public `setKeywords` exists (the fallback path for Phase 1).
get keywords(): string[] { return this._keywords; }
set keywords(value: string[]) {
  if (!Array.isArray(value)) throw new TypeError('keywords must be string[]');
  this._keywords = [];
  for (const k of value) this.addKeyword(k);
}
addKeyword(k: string): void {
  const norm = k.trim().toLowerCase();
  if (norm && !this._keywords.includes(norm)) this._keywords.push(norm);
}
```

`TemplateApplier`'s **three-phase dispatch** (see
[templates.md § The Hydrator Contract](./subsystems/templates.md#the-hydrator-contract))
goes through these write paths. Phase 1 prefers a `set<Field>` method
when present (calling `setOpen` here) and falls back to bracket-assign
when no setter method exists (firing the accessor pair on the
`keywords` example). Either way, one normalization path, exercised
both by templates and by incremental callers (`door.addKeyword('oak')`).
A malformed template (`open: 1`) fails loudly at hydrate time. The
class's `#normalize()` and constructor data blob both go away.

### When a `Hydrator` subclass IS the right answer

Setter-on-field handles per-field shape invariants. Cross-field rules
("if `isLocked` is true, `lockKey` must reference a real key") cannot
live on a single setter — that's the real use case for a `Hydrator`
subclass with overridden `hydrate()`.

## Use props, not direct field assignment

**ANTIPATTERN**: Stuffing dynamic, instance-specific state onto a
`Stuff` via direct property assignment.

### BAD (direct assignment)

```typescript
avatar.questStarted = true;
avatar.activeBuffs = [...];
location.occupancy = location.occupancy + 1;
```

The new "fields" exist as untyped, runtime-only public properties.
They are invisible to access control, mask transformation, the
persistence pipeline, and `getAllPropNames()` enumeration. Any code
holding a reference can read or overwrite them; nothing audits the
mutations; saving/loading doesn't round-trip them. A `for…in` over a
Stuff sees them, but only by luck of being enumerable.

### GOOD (PropertiedMixin API)

```typescript
avatar.setProp(Property.of<boolean>('quest_started'), true);
```

It round-trips through the persistence pipeline (saved because
`savedProps` is on `PropertiedMixin.persistentFields`); writes go
through `checkAccess`; it is enumerable via `getAllPropNames` and
introspectable via `checkProp`.

### ⚠ What a prop is FOR — the key you cannot know in advance

There are exactly **two** production prop call sites, and they are the
same shape:

| Site | Key |
|---|---|
| `api/event.ts` — the EventRegistry | `Property.of(eventName)` — one slot per authored event |
| `platform/idea/api/BankingLogic.ts` — corpo circle membership | `circleProp(corpoKey)` — one flag per corpo |

Neither key exists at authoring time, which is the whole point:

> **A mixin field needs a statically known name. A prop is for a slot
> whose key is computed at runtime.**

That is a sharper test than "is it dynamic", and it explains why the
count is two rather than two hundred. This codebase is *designed* —
one mind, everything named up front — so the organic, unforeseen state
props exist to absorb mostly has not arisen. **That is the expected
state, not an under-use to correct.** Reach for a prop when something
genuinely unplanned shows up (a player script's scratch space, a
per-corpo flag), not to avoid declaring a field.

### ⚠⚠ Money is NOT a prop — nor a field

This section used to demonstrate props with `avatar.gold = 100`. That
example predates the banking build and is now **exactly the breach the
money system exists to prevent**.

Money lives in `bank_ledger`, written only by the sealed
`postTransaction` chokepoint, which enforces
`supply == Σ account balances + Σ circulating coins`. A number on an
avatar — prop or field — mints currency from nowhere and bypasses
conservation entirely. See [banking.md](./subsystems/banking.md).

### When a class field IS the right answer

Structural state — what a `Door` *is* — stays a class field
(`open`, `lockKey`, `keywords`). Persistent fields a class needs at
all times, with shape that's part of the type, are still declared as
fields and listed in a `persistent` entry in `fieldMeta`.

Two mechanical tests settle nearly every case, and **either one alone
is decisive for a field**:

1. **Can a content author write it in YAML?** The Hydrator reflects
   into **fields**, never props, and `fieldMeta.authorable` is what
   puts a key in a template's `data:` block and in the Studio
   `@authorable` schema. **Props are unreachable from content.**
2. **Does anything narrow on it?** `MixinApi.isX(obj)` threads a
   mixin's interface into TypeScript's control flow. `getProp` returns
   `T | undefined` on *every* Stuff, so there is no compile-time
   notion of "a thing that has this".

A third, narrower: **glob identity**. `stackIdentity` is declared in
`fieldMeta`; props have no equivalent, so anything stack-merge
identity keys on must be a field.

The upshot: a "data-only" mixin is usually still a mixin.
`LabelledMixin` is three accessors and no logic, yet it carries a
setter invariant the Hydrator routes through, contributes the `label`
verb, is narrowed on by the recognition face, vetoes stack merges, and is
authorable. **A mixin is a TYPE; a prop is a VALUE.**

Props handle the dynamic, per-instance, possibly-protected,
possibly-transient state on top of that — quest flags, capabilities,
counters, configuration overrides, anonymous buff slots.

Full subsystem doc: [subsystems/properties.md](./subsystems/properties.md).

## Reaching Into Another Stuff's Fields or Accessors

**ANTIPATTERN**: Reading or writing a field or accessor pair on
another `Stuff` from outside its owning class.

### BAD (direct field/accessor access)

```typescript
// `direction` is a public field on Exit.
const dir = exit.direction;
exit.direction = 'north';

// `_boundary` is the exit's private slot (the side of its way).
const door = exit._boundary;

// `name` is a field on something composing NamedMixin.
if (avatar.name === 'Alice') { ... }
```

The fields/accessors exist — they'll work — but they bypass the
inter-stuff contract layer. Specifically:

- **Shadows can't intercept them.** The shadow framework dispatches
  on methods only; field reads are never mediated, accessor reads
  are filtered out of the intercept set, and there is no `set`-trap
  on the proxy at all. Buffs, polymorph effects, hood/disguise
  shadows, etc. silently miss any read or write that goes through a
  field or accessor.
- **They couple call sites to the host's storage shape.** Renaming
  the field, splitting it into multiple, lazifying it behind a
  promise, or threading an invariant through a setter all become
  changes to every caller.

### GOOD (methods are the contract surface)

```typescript
const dir = exit.getDirection();
exit.setDirection('north');

const door = exit.getBoundary();

if (avatar.getName() === 'Alice') { ... }
```

Methods are what shadows hook, what call-security policies gate, and
what the host gets to refactor freely behind. Fields and accessor
pairs stay host-internal — accessors are still the right tool for
invariant maintenance (e.g., `Location.setCoords` registering the
room on its zone's grid), but the public method delegates to them
rather than exposing them to other Stuff.

The Hydrator is a deliberate framework carve-out: it reflects
directly into persistent fields so it can populate them from
storage, including firing accessor setters when an invariant lives
there. Anything else outside the host's own class body should go
through methods.

See [subsystems/call-security.md § Authoring shape](./subsystems/call-security.md#authoring-shape--explicit-declaration-declares-the-surface)
for why shadows only see methods.

## Cloning Singletons — use `StuffApi.singleton(path)`

**ANTIPATTERN**: Calling `StuffApi.clone(path)` or
`StuffApi.findByTemplatePath(path)` on a class that should be a
singleton-by-path.

### BAD

```typescript
// Risk: a second clone() throws if the class composes
// SingletonMixin, or silently produces a duplicate if it doesn't.
const narnia = await StuffApi.clone<CartesianZone>('/narnia');

// Risk: pre-empts the cache-or-clone semantics, fails when the
// instance hasn't been cloned yet.
const narnia = StuffApi.findByTemplatePath<CartesianZone>('/narnia');
```

### GOOD

```typescript
// Get-or-create against the singleton index. Works whether the
// instance is loaded yet or not.
const narnia = await StuffApi.singleton<CartesianZone>('/narnia');
```

`SingletonMixin` is the enforcement layer that makes bare `clone()`
on a singleton class throw. `singleton()` is the convenient surface
that respects the contract automatically.

## Keywords Where You Mean *Identity* — Match Materials, Never Words

⚠ **Recorded 2026-08-30 (founder), and it is a hard rule:**

> **Keywords are human-usable tokens meant for a command-line
> interpreter. They have no bearing on identity.**

A keyword exists so a player can type `get coupe` and the binder can find
the coupe. That is its whole job. The moment engine logic asks *"is this
water?"* by looking at a keyword — or at a display name, or a substring
of one — it has stopped modelling the world and started parsing English.

**Identity for matter lives on the `Material`:** its **tags** (the
semantic vocabulary recipes already match on — a `kind: item` slot with
`category: gin` matches the tag `gin`) and, where the *substance* rather
than the kind is the question, its **`composition`**. Never keywords,
never `getName()`, and never a substring of either.

| Don't | Do |
|---|---|
| `m.getKeywords().includes('water')` | `m.hasTag('water')` |
| `m.getName().toLowerCase() === 'water'` | `m.hasTag('water')` |
| `m.getName().toLowerCase().includes(brand)` | resolve the `Brand` row / `_brandKey` |
| `category: material.getName().toLowerCase()` | an authored tag on the material |

### Why the fallback chain is the tell

The shape that hides this is the permissive OR:

```ts
// ⚠ WashController, as first shipped
m.hasTag('water') || m.getKeywords().includes('water') || m.getName().toLowerCase() === 'water'
```

It reads as defensive breadth. It is the opposite: **the water material
carried tags `[liquid, beverage, drinkable]` and no `water` tag at all**,
so the identity branch never fired and the meaningless one was
load-bearing. A fallback chain lets a missing model hide behind a string
match — and it fails in both directions: a "waterfall" prop or a
"watering can" matches, while a real water source whose author never
typed the word does not.

**If several materials legitimately answer to one idea** (fresh water,
rain water, brine), that is a modelling question — a shared tag, or a
`composition` that names the base — **not** a wider net of words.

### The one legitimate use

Matching a keyword against a **player-typed token** at the command
boundary: the binder's scope walk, a destination name in `teleport`.
That is what keywords are. Anywhere the player did not type it, do not
match on it.

## Object Identity Where You Mean *Person* Identity

**ANTIPATTERN**: comparing two `Stuff` with `===` (or by `stuffId`) to
ask "is this the same **person**?"

A playerId no longer implies a unique body. A sandbox wire body reports
the REAL playerId and identity path — that is the identity thread
working as designed, so authority and the epistemic ledgers key on the
person rather than the vessel — while the field avatar stays parked.
Two live `Stuff`, one human being.

### BAD

```typescript
// The channel fan-out, excluding the speaker from their own post.
for (const a of audience) {
  if (a === speaker) continue;   // audience holds FIELD avatars;
  ...                            // speaker may be a VESSEL
}

// The registry, releasing a slot.
this.avatarsByPlayerId.delete(avatar.getPlayerId());
```

Both shipped, and both were wrong the moment a vessel existed: a player
posting from inside their own circle received their own message twice
(once as "You", once as a stranger), and every vessel reaped evicted
its player's real body from the registry — after which the next
connection materialized a *second* body and collided on the persistence
spine.

### GOOD

```typescript
// Compare the IDENTITY, which is what "the same person" means.
const speakerIdentity = speaker.getIdentityPath();
for (const a of audience) {
  if (a === speaker) continue;
  if (speakerIdentity !== null &&
      a.getIdentityPath() === speakerIdentity) continue;
  ...
}

// Release the slot only if THIS object is the one holding it.
const held = this.avatarsByPlayerId.get(playerId);
if (held && held.stuffId !== avatar.stuffId) return;
this.avatarsByPlayerId.delete(playerId);
```

The rule: `===` answers "the same object". `getIdentityPath()` answers
"the same person". Reach for object identity only when you genuinely
mean this exact body — a registry slot release, a self-exclusion that
should NOT follow the person across a projection.

## Hardcoded Platform Template Paths — Use the `TemplatePaths` Index

A platform template path (`/lib/…`, `/platform/… + /stuff/…`) is **data** — a string key
into the one shared `domain` collection. So the TypeScript-side index of
those keys lives in one place: `lib/paths.ts` (`TemplatePaths` for exact
paths, `TemplatePathPrefixes` for trailing-slash families), a sibling of
`events.ts` / `mixin.ts`.

### BAD

```typescript
const REGISTRY_PATH = '/platform/idea/AccessRegistry';          // duplicated per file
static readonly templatePath = '/platform/idea/TemplateApplier';
```

### GOOD

```typescript
import { TemplatePaths } from '../lib/paths';
const REGISTRY_PATH = TemplatePaths.accessRegistry;
static readonly templatePath = TemplatePaths.persistentHydrator;
```

Platform paths only. Authored `/world/` content references its own paths
in seeds (and, for spawn/evacuation, app config) — that's content, not
platform, and stays out of the index.

## Collection Names as String Literals — Use `Collections.X`

**ANTIPATTERN**: `static collectionName = 'users'`.

A collection name is not a string, it is a member of a closed
vocabulary — and that vocabulary is the key everything else about the
collection hangs off. A literal names a collection the vocabulary cannot
see, so that collection gets **no schema doc, no index, no sandbox
policy row, no reset disposition and no help topic**, and nothing
complains. Eleven production classes did this until the schema-docs
build; CLAUDE.md had called `Collections.ts` the single source of truth
the whole time, and nothing enforced it.

### BAD

```typescript
class User extends Document {
  static collectionName = 'users';
}

// And the same failure one indirection out:
export const PARTIES_COLLECTION = 'parties';
class PartyRecord extends Document {
  static collectionName = PARTIES_COLLECTION;   // still not the enum
}
```

### GOOD

```typescript
import { Collections } from '../persistence/Collections';

class User extends Document {
  static collectionName = Collections.Users;
}
```

Enforced by `pnpm lint:schema` (AST-based, file-scoped), which also
checks that the collection's schema doc names this class back. Test
fixtures under `__tests__` are the one exemption: they name collections
that are deliberately outside the vocabulary and must stay literals.

⚠ The same rule kills the *indirection* variant. A module-level constant
holding the literal is a third way of saying the name, and it defeats
the gate for the same reason the literal does.

## Reaching Into Raw Alias Storage

**ANTIPATTERN**: Mutating `aliases` / `aliasesSession` directly,
manually writing tombstone nulls, or calling `ShellApi.expandAliases`
from a controller.

The `setAlias` / `removeAlias` mutators on `AliasMixin` are
`@Unshadowable`, validate body shape and name shape at set-time, and
correctly handle tombstones for default-suppression. Bracket access
on the raw stores bypasses every guarantee.

### BAD

```typescript
// Manual store mutation — skips validation, skips shadow-resistance,
// skips the tombstone semantics removeAlias provides.
avatar.aliases['l'] = 'look';
delete avatar.aliasesSession['foo'];
avatar.aliases['s'] = null; // hand-rolled tombstone
```

### GOOD

```typescript
avatar.setAlias('l', 'look', { actor: avatar });
avatar.setAlias('foo', 'bar', { lifetime: 'session', actor: avatar });
avatar.removeAlias('s', avatar); // tombstones a default automatically
```

`ShellApi.expandAliases` is a substrate-pipeline helper invoked by
`CommandGiverMixin.executeCommand`. Controllers should not call it —
they receive the post-expansion `CommandContext.aliasExpansion`
record when they need to know an alias fired.

See [subsystems/shell-alias.md](./subsystems/shell-alias.md) for
the full design.

## Pre-Asserted Casts Around Type Predicates

When a runtime predicate (`MixinApi.isX(...)`) is about to verify a
shape, **don't pre-assert that shape with `as unknown as Stuff & X`
before the check** — the cast tells the type system the answer
that the predicate is supposed to provide, which (a) lies if the
predicate fails and (b) makes the predicate's narrowing redundant.
The right shape is: cast to plain `Stuff` once (sound — `this`
inside a mixin's method IS `Stuff` via the mixin chain), then let
the predicate narrow.

### BAD (pre-asserted then verified)

```ts
// Asserts `Stuff & Containable` / `Stuff & Container` BEFORE the
// predicate runs. If the predicate returns false the cast is a lie;
// if it returns true the cast is redundant. Either way the
// predicate's narrowing flows nowhere.
const item = this as unknown as Stuff & Containable;
const box = other as unknown as Stuff & Container;
if (
  MixinApi.isContainable(item as unknown as Stuff) &&
  MixinApi.isContainer(box as unknown as Stuff)
) {
  ContainmentApi.move(item, box);
}
```

### GOOD (cast to plain Stuff, predicate narrows)

```ts
const thisStuff = this as unknown as Stuff;
const otherStuff = other as unknown as Stuff;
if (MixinApi.isContainable(thisStuff) && MixinApi.isContainer(otherStuff)) {
  // After the predicate, each is narrowed to its mixin's interface.
  ContainmentApi.move(thisStuff, otherStuff);
}
```

### Why

`MixinApi.isX(obj): obj is Stuff & X` is a TypeScript type
predicate — it carries narrowing semantics. After the check,
TypeScript treats the variable as `Stuff & X` *without any cast
on your part*. If you've already cast the variable to `Stuff & X`
ahead of the check, the narrowing has nowhere to go and the cast
is acting as a hand-asserted truth claim instead of a verified
one. If something later changes (a renamed mixin, a refactored
predicate) the cast persists and silently lies.

The minimum cast is the one that gets you to a type the predicate
accepts (`Stuff`), and then the predicate does the rest.

## Redundant Casts After a Predicate Already Narrowed

Sister antipattern. After a `MixinApi.isX(obj)` predicate fires
and the type system has narrowed `obj` to `Stuff & X`, **don't
re-cast** to access the X surface. The narrowed type is the
narrowed type; further casts add noise and re-introduce the
pattern above.

### BAD (cast after narrowing)

```ts
if (!MixinApi.isContainable(target)) return;
// `target` is already `Stuff & Containable` here — the cast is
// redundant noise.
const env = (target as unknown as Stuff & Containable).getContainer();
```

### GOOD (use the narrowed type)

```ts
if (!MixinApi.isContainable(target)) return;
const env = target.getContainer();
```

### Use the predicate-shaped check, not `hasMixin(constructor, name)`

`MixinApi.hasMixin(obj.constructor, Mixins.X)` is the right primitive
for *constructor-level introspection* (iterating mixins, dynamic
checks at template-load time). It is NOT a type predicate — it
doesn't narrow. Reach for `MixinApi.isX(obj)` whenever you want a
narrowed instance after the check, e.g. to access `X`'s methods on
the narrowed value without further casts.

## `instanceof`, virtual methods, and cast-by-invariant — pick the honest one

These three answer different questions, and the smell happens when
you reach for the wrong one:

- **Mixin predicate (`MixinApi.isX(obj)`)** — for "is this Stuff
  capable of X?" Use whenever a mixin defines the capability and
  the caller wants the narrowed surface.
- **Virtual method on the base class** — for *behavioural*
  questions that genuinely make sense across every subclass. Good:
  `Stuff.canEvict(): boolean` (every Stuff can answer "may I be
  culled from residency?"). Bad:
  `Zone.getCellSize(): number | null` returning `null` on
  non-Cartesian zones — `cellSize` doesn't conceptually exist on
  a SphericalZone, so lifting it to the base pollutes the
  abstraction with a value-shaped null that's "weird, not just
  absent."
- **`instanceof Class`** — for "what TYPE are you?" Genuinely
  useful when the *only* honest answer requires the subclass's
  specific surface and there's no behavioural reframing that's
  natural. Rare in this codebase, but real.
- **Cast-by-invariant** — when an external invariant guarantees
  the relationship (e.g. `CartesianZone.addLocation` rejects
  non-Cartesian locations, so a `Location`'s zone is
  always a `CartesianZone`). Document the invariant; use a
  type-only cast `getZone() as CartesianZone | null`; let the
  optional-call short-circuit handle transient state.

The wrong move is to lift a subclass-specific *value* onto the
base just to avoid `instanceof`. If the base method's docstring
needs to say "returns null on most subclasses," the abstraction is
wrong. Either it's a behavioural question (then the method
returns `false`/`null` for "I don't do that," which is fine), or
it's a value extraction (then leave it on the subclass and reach
through the invariant from the caller).

For "is this Stuff capable of X?" use `MixinApi.isX(obj)`.
For behavioural polymorphism, use a virtual method whose default
answer is meaningful on every subclass.
For cartesian-only-on-the-cartesian-side cases, lean on the
invariant and cast — don't pollute the base.

## Cast-Chain to `super` for an Optional Inherited Method

When a mixin or subclass overrides a hook that the parent type
doesn't statically declare, calling `super.hook()` is a TypeScript
error — even though it'd be safe at runtime if the prototype
chain happens to have it. The instinctive workaround is the
cast-and-optional-call dance:

### BAD (cast through `(...) | undefined`)

```typescript
public override onDestruct(): void {
  doMyCleanup();
  // The cast lies about the static surface, then `?.call(this)`
  // re-introduces the runtime guard that the cast just suppressed.
  (super.onDestruct as (() => void) | undefined)?.call(this);
}
```

Two things are wrong: the cast hides the missing declaration
instead of fixing it, and reaching for `.call(this)` instead of
`super.onDestruct()` is a tell that the static type was the
problem all along.

### GOOD (declare a no-op terminal on the root)

Put a no-op implementation on the root class so the chain has a
guaranteed terminal callee. Now every layer can `super.X()`
without ceremony:

```typescript
// Stuff.ts
public onDestruct(): void {}
```

```typescript
// Subclass / mixin
public override onDestruct(): void {
  doMyCleanup();
  super.onDestruct();
}
```

The runtime call-shape doesn't change (any layer that wants to
participate still defines the method); the static surface now
matches what the cast was lying about.

### When this fits

The pattern works for hooks that are **universal to the root
class's purpose** — every Stuff *can* be destructed, so an empty
terminal `onDestruct` belongs on Stuff. It does NOT mean every
hook should land on the root: a hook that only makes sense for a
narrow capability belongs on the mixin's interface, and consumers
narrow with `MixinApi.isX(obj)` before calling. The question is
whether the root class is the natural terminal point for the
chain — destruction is, "can-this-fly" isn't.

Optional-method dispatchers in API code (the
`typeof fn === 'function'` pattern in `StuffApi.destruct`,
`ContainmentApi`, etc.) keep working — they were always defending
against shadows / dynamic composition, not against missing
prototype links.

### ⭐⭐ The precedent: `onCreate`, and what the cast was HIDING

2026-10-01: `onCreate` retired and `onCreate` became a
terminal `onCreate` on `Stuff`, by exactly the test above — every Stuff
is registered, more universally than it is destructed, so the root is the
natural terminal. Seven sites lost the dance.

⚠⚠ **But the cast was not merely ugly; it was concealing a live
defect.** `NPC.onCreate` was declared `(): Promise<void>` with the body
`await (super.onCreate as () => Promise<void>).call(this)` — and the
clone `context` was **dropped on the floor**. Every layer below `NPC`
that reads the caller-supplied context got `undefined`, on every NPC in
the game, silently. It only became visible as a type error the moment a
subclass's 1-arg override was deleted and real callers started chaining
through that 0-arg signature.

⭐ **The lesson for the pattern, and the reason to prefer the terminal
even when the dance "works":** a cast to a hand-written call signature
is a second, unchecked declaration of the hook. It can disagree with the
real one about parameters, and nothing will say so.

### ⭐ A terminal also removes an ORDERING hazard

`onCreate`'s default was a *non-chaining* no-op, so
composing the marker anywhere but innermost **swallowed every layer
inside it**. `KeptAnimal` shipped that way and `Bonded.onCreate`
never ran on a live animal — no home seeded, no species warmed — with no
error and no warning. A terminal on the root has no layer to shadow, so
the failure class is structurally gone: the only way left to shadow a
layer is to forget `super` in your own override.

### ⭐⭐ And a framework whose rules are mostly carve-outs for its first
### member is the wrong shape

Recorded from the same build, because it is the more general finding.
The first cut of the hydration plan defined one `HydrationLayer` family
with six members — and four of its own numbered decisions existed only to
hold the FIRST member apart from the other five (the default layer is
unnameable; the gate strings do not change because only one layer writes
a gated field; only one layer runs at go-live; a layer is never a
persistence contributor). ⭐ **When a family needs four rules to exempt
one member, the family is not a family.** The real axis there was
*authored* versus *remembered*, and it split three ways; the rewrite
shipped two mechanisms and no abstraction over them.


- Use the correct abstraction level: `LocomotionApi.traverseWithDefault` /
  `engageAround` for locomotion (creatures, vehicles), `ContainmentApi.move()`
  for all other object movement, low-level containment methods only from
  inside `ContainmentApi`.
- Never duck-type mixins, even for display. Display-name lookup lives in
  `Stuff.getPresentation()`; mixin presence checks use
  `MixinApi.isX()` predicates (preferred) or `MixinApi.hasMixin()`
  (introspection only).
- Per-field invariants go on setters. Cross-field invariants go in the
  host's own `set<Field>` / `apply<Field>` — ⚠ NOT in an applier
  subclass: a row cannot name one and the engine resolves exactly one
  (`TemplateApplier`, 2026-10-01).
- Dynamic, per-instance state goes through `PropertiedMixin`'s
  `setProp` / `getProp` / `initProp`, never via direct field
  assignment.
- Singleton-by-path templates resolve via `StuffApi.singleton(path)`,
  not `clone()` or `findByTemplatePath()`.
- Alias state goes through `setAlias` / `removeAlias`, never via
  bracket access on `aliases` / `aliasesSession`. `ShellApi.expandAliases`
  is a pipeline helper, not a controller-facing API.
- Don't pre-assert a mixin shape with `as unknown as Stuff & X`
  before a `MixinApi.isX(...)` predicate verifies it. Cast to plain
  `Stuff` once, let the predicate narrow. Don't re-cast to access
  `X`'s surface after narrowing — the narrowed type IS the type.
- Match the question to the tool: mixin predicates for "capable of
  X?", virtual methods for behavioural polymorphism whose default
  answer is meaningful on every subclass, cast-by-invariant for
  subclass-specific values whose existence is guaranteed by an
  external relationship, `instanceof` only as a last resort. Don't
  lift a subclass-only *value* onto the base just to avoid
  `instanceof` — that's pollution-by-null.
- Persistent fields default to scalars and arrays of scalars.
  Decompose value-object runtime types into named scalar fields;
  the getter reconstructs. For the rare field that genuinely
  doesn't decompose (variable-key maps, structured composites),
  declare a `Marshaller` and register it in a `marshaller` entry in `fieldMeta`
  on the mixin. Strict setters always.
- Don't cast `super.hook` to `(... | undefined)?.call(this)` to
  chain an optionally-inherited method. Declare a no-op terminal
  on the root class (the way `Stuff.onDestruct` does for the
  destruction chain) so `super.hook()` type-checks at every
  layer. Pattern only fits hooks universal to the root's purpose.

## Engagement Lifecycle — Go Through SchedulerApi

**ANTIPATTERN**: starting, mutating, or terminating an `Engagement`
without going through `SchedulerApi`. The framework owns the active
set, the timers, the host-destruction subscription, and the wire
envelope; anything that bypasses it leaks timers, leaves the slot
map out of sync, or skips the call-security gate on
`EngagedMixin._setEngagement` / `_clearEngagement`.

### BAD (direct lifecycle calls)

```typescript
// Construct and "start" by hand:
const e = new MountActivity(actor, horse);
actor._setEngagement('body', e);   // SecurityError: ApiOnly
e.onComplete();                    // bypasses watchdog, no envelope

// "Cancel" by directly invoking onAbort:
engagement.onAbort('cancelled');   // bypasses timer cleanup,
                                   // host-subscription teardown,
                                   // and the wire envelope

// Static `import` an activity class instead of resolving through
// the registry:
import { MountActivity } from '.../MountActivity';
new MountActivity(actor, horse);   // pins to the old class on HMR
```

### GOOD (Api-mediated)

```typescript
// Construction goes through the activity-class registry so HMR
// rotates the binding under callers:
const cls = SchedulerApi.getActivityClass('mount');
const e = new cls(actor, horse);

// Start through SchedulerApi — handles slot-conflict resolution,
// onStart try/catch, timer scheduling, wire envelope, host-
// destruction subscription:
const result = SchedulerApi.start(e);
ctx.note(result.note);             // on { ok:true, status:'started' }

// Cancel through SchedulerApi — fires onAbort, clears timers,
// unsubscribes from host destruction, ships the cancelled envelope:
SchedulerApi.cancel(e, 'cancelled');

// Or by type:
SchedulerApi.cancelByType(actor, 'walk');

// All-at-once (panic button):
SchedulerApi.cancelAll(actor);
```

### Lookup table

| Don't | Do |
|---|---|
| `actor._setEngagement(slot, e)` from non-Api code | `SchedulerApi.start(e)` — registers atomically through the privileged gate |
| `actor._clearEngagement(slot)` from non-Api code | `SchedulerApi.cancel(e, reason)` (or `cancelAll` / `cancelByType` / `cancelByPredicate`) |
| `e.onComplete()` directly | Let the scheduler's timer (or sub-100ms in-place path) fire it — only `SchedulerApi` runs lifecycle hooks |
| `e.onAbort(reason)` directly | `SchedulerApi.cancel(e, reason)` — pairs the call with timer cleanup and the wire envelope |
| `import { MountActivity }; new MountActivity(...)` | `SchedulerApi.getActivityClass('mount')` then `new` — rotates with HMR reloads |
| `engagement.actor.engagements` field access | `SchedulerApi.getEngagements(actor)` / `actor.getEngagements()` |

See [subsystems/activity.md](./subsystems/activity.md) for the full
producer-side framework, including the five `StartResult` outcomes
controllers must switch on.

## Node Timers — Go Through `ScheduleApi`

Domain code, mixin code, and Api classes must NOT call `setInterval`
or `setTimeout` directly. Use `ScheduleApi` (`packages/server/src/mud/api/schedule.ts`):

- `ScheduleApi.schedule(delayMs, fn, opts?)` — one-shot, returns a `ScheduleHandle`.
- `ScheduleApi.recurring(intervalMs, fn, opts?)` — recurring, returns a `ScheduleHandle`. Supports `mode: 'fixed-delay' | 'fixed-rate'` and `initialDelayMs`.
- `ScheduleApi.cancel(handle)` — idempotent.

`opts.propagateAttribution` (default `true`) captures the current
`causingCommandId` at schedule time and re-plants it onto the
callback's Root frame, so frames composed inside the callback can
correlate to the originating command. Pass `false` to deliberately
sever the chain (e.g., periodic backstops that aren't semantically
caused by any user command).

### BAD (raw Node timer)

```ts
class Avatar extends Shell {
  private _periodicSaveHandle: ReturnType<typeof setInterval> | null = null;

  startAutoSave(): void {
    this._periodicSaveHandle = setInterval(() => {
      this.save().catch((err) => console.error(err));
    }, 5 * 60 * 1000);
  }

  stopAutoSave(): void {
    if (this._periodicSaveHandle) {
      clearInterval(this._periodicSaveHandle);
      this._periodicSaveHandle = null;
    }
  }
}
```

The callback fires with no `ExecutionContext` Root, so any frames
composed inside (audit logs, scene sends, errors) have no
`causingCommandId` and no well-defined call-stack root. Raw timer
handles also bypass the central scheduling registry, so they don't
show up in any introspection / debug surface that wraps
`ScheduleApi`.

### GOOD (Api-mediated)

```ts
import { ScheduleApi, type ScheduleHandle } from '../api/schedule';

class Avatar extends Shell {
  private _periodicSaveHandle: ScheduleHandle | null = null;

  startAutoSave(): void {
    this._periodicSaveHandle = ScheduleApi.recurring(
      5 * 60 * 1000,
      () => {
        this.save().catch((err) => console.error(err));
      },
      { propagateAttribution: false, mode: 'fixed-delay' }
    );
  }

  stopAutoSave(): void {
    if (this._periodicSaveHandle) {
      ScheduleApi.cancel(this._periodicSaveHandle);
      this._periodicSaveHandle = null;
    }
  }
}
```

### Why

- **Execution-context propagation.** Callbacks run inside
  `ExecutionContextApi.runRoot` so frames carry a proper Root and
  (when `propagateAttribution: true`) the originating command's
  `causingCommandId` — preserving the audit chain across the async
  boundary.
- **Single cancellation surface.** Raw timer handles are
  type-incompatible across Node versions and test environments
  (`ReturnType<typeof setInterval>` is `number` in browsers, `Timeout`
  in Node). The `ScheduleHandle` shape is stable.
- **Testability.** Tests mock `ScheduleApi.recurring`/`cancel`
  uniformly; no `vi.useFakeTimers` ceremony per test file.

### Not to be confused with `SchedulerApi`

`SchedulerApi` (`api/scheduler.ts`) is a *different* Api — the
engagement-lifecycle scheduler for activities (see
[subsystems/activity.md](./subsystems/activity.md)). It's not a
generic timer wrapper. If you need "fire this callback after N ms"
or "fire this callback every N ms," `ScheduleApi` is the answer,
not `SchedulerApi`.

### Permitted exceptions

- **Inside `ScheduleApi` itself** — it's the wrapper, so it
  necessarily calls `setInterval` / `setTimeout` internally.
- **Test infrastructure** that's explicitly exercising raw-timer
  semantics (rare).
- **Backend / connection-handshake layers** outside the mudlib
  (e.g., WebSocket keepalive at the transport layer) — these
  predate and live below the `ExecutionContext` substrate. New
  mudlib code shouldn't acquire the same exception.

## Importing Outside `src/mud/` From the Mudlib

Mudlib code — `lib/`, `obj/` outside `platform/idea/api/`, `cmd/`, `domain/` —
must NOT import anything from outside `src/mud/`. That includes Node
built-ins (`fs`, `path`, `url`, `crypto`, `vm`, `child_process`), npm
packages, and `../backend/`. Only the Api tier (`mud/api/**` and
`mud/platform/idea/api/**`) may import outward, and its job is to wrap what it
imports.

The point is capability, not tidiness: mudlib code that cannot import
`fs` cannot read a file the Apis didn't agree to read. See
[architecture.md § The import boundary](./architecture.md). Enforced by
`pnpm lint:imports`, CI-gating.

`import type` is exempt everywhere (erased at compile, no runtime
capability), as is `@saxonberg/types`.

### BAD (mudlib reaching for the filesystem)

```ts
// lib/whatever/Themes.ts
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
const parsed = YAML.parse(readFileSync(join(here, 'themes.yaml'), 'utf-8'));
```

### GOOD (name the file; let the Api read it)

```ts
// lib/whatever/Themes.ts
import { SourceTreeApi } from '../../api/source-tree';

const parsed = SourceTreeApi.readYamlResource<ThemeFile>(
  import.meta.url,
  'themes.yaml'
);
```

`import.meta.url` is a language construct, not an import — a mudlib
module may name its own location freely. The read happens in the Api
tier, sandbox-checked. Siblings: `readResource`, `readJsonResource`,
`parseYaml` (for text already in hand, e.g. a command argument), and the
pure path arithmetic `toMudPath` / `resolveFrom`.

### Other common shapes

| Don't | Do |
|---|---|
| `import { Collections } from '../../../backend/PersistenceManager'` | `import { Collections } from '../persistence/Collections'` — it's mudlib vocabulary |
| `Application.get().sendMessageToInteractive(i, frame)` | `ConnectionApi.sendMessage(i, frame)` |
| `CommandDefinition.fromFile(path)` (a value object holding a read) | the Api-tier caller reads; the value object parses what it's handed |
| a test seam that points a `static path` at a temp file | inject the *source text* instead — no temp file, and the real read stays in the tree |

### Permitted exceptions

**None.** The exception registry in `check-mud-imports.ts` is empty.

Every module that looked like an irreducible exception split instead —
the capability moved to an Api, the *policy* stayed in the mudlib.
`EvalScript` still decides what goes in its sandbox and only asks
`ScriptApi` to run it; `Prose` still owns the value object while
`ProseLogic` owns the Liquid engine; `EncryptedStringMarshaller` still
validates the envelope while `PersistApi` holds the cipher;
`CommandDefinition` still enforces every structural invariant while
`CommandApi` compiles the schema. The recurring trick is an **opaque
handle** — the Api hands back a branded type with no structure, and the
mudlib holds it only to hand it back.

**Ask before adding the first one.**

## Atmospheric Reads — Go Through `BiomeApi.resolveXFor`

When you need a Location's or Vessel's temperature / pressure /
humidity / gravity / atmosphere, route the read through
`BiomeApi.resolveXFor` (or the host's convenience `getX()` method,
which delegates to the same Api). Do NOT inline a chain walk —
you'll re-derive the spec, miss the prefix walk, skip pure-
container ancestors incorrectly, and fail to consult the root
universe biome.

### BAD (inline walk)

```ts
let cursor = scope;
while (cursor) {
  if (MixinApi.isAtmospheric(cursor)) {
    const t = cursor._temperature;
    if (t) return t;
    const biome = cursor.getBiome();
    if (biome) return biome.getDefaultTemperature() ?? defaultT;
  }
  cursor = cursor.getContainer();
}
return defaultT;  // ⟵ ad-hoc fallback, no biome ancestry walk, no zone step
```

### GOOD (Api-mediated)

```ts
// At a verb / Api consumer:
const t = await BiomeApi.resolveTemperatureFor(scope, detailKey);

// On the host class itself:
const t = await this.getTemperature(detailKey);   // delegates to BiomeApi
```

### Why

- **Detail-key prefix walk.** `detail.subkey` checks `detail.subkey`
  then `detail` then falls through. Inline walks usually miss this.
- **Pure-container transparency.** Pure `Container` ancestors
  (Box / Backpack / treasure chest) must be skipped — they don't
  compose `AtmosphericMixin`. The Api handles this; inline walks
  often stop at the wrong ancestor.
- **Biome-ancestry walk** (chain step 4). A biome leaf inherits
  un-set defaults by following its row's `extends:` links up to the
  root. Inline walks usually consult only the leaf.
- **Spatial-zone fallback** (chain step 5). `Zone.lookupField` is
  async and reads via `atmosphere.<field>`; inline walks routinely
  skip the step.
- **Root universe biome** (chain step 6). The terminal step reads
  from `/stuff/idea/biome/universe`. Inline walks use hardcoded constants
  that drift out of sync with the seeded universe biome.

See [biome.md](./subsystems/biome.md) for the full chain.

## Choosing Where a Drip or a Vapor Goes — the Source Decides

A liquid leaving a vessel (a weep, a leak, a mould's drainings, a heap's
run-off) and a vapor leaving a liquid or a solid each have ONE route, and
the caller never picks the receiver (matter-model-overlaps D10, D16). Five
drip sites and six vapor sites each used to walk their own chain, and they
disagreed: one fell back to the floor, one to nothing, one to the vessel's
own outside.

| Don't | Do |
|---|---|
| walk `getPlacement()` / `getContainer()` for "what is under me" and `transfer` into what you find, or fall back to `null` | `BulkableApi.drip({ from, litres, via? })` (or `{ off, material, litres, payload }` from a solid) — it asks the source's `dripSlots()` (in → on → the floor), skips a vessel holding another liquid, and reports what soaked away or was `lost` |
| hand a vapor to a Burner, or `addAtmosphereContent` on the room, by hand | `BiomeApi.vent({ from, material, litres })` — head → chamber → room; a scope open to the sky takes none |

A holder that passes a drip on (a mould's open foot) answers the hook
`Bulkable.passesDripsThrough()`; nothing narrows on what it is. See
[spatial.md](./subsystems/spatial.md) § What is under it — the drip and
[biome.md](./subsystems/biome.md) § The one vapor route.

## Events — `EventApi.fire(event)`, don't construct events without firing

The class-per-event vocabulary (`FieldChangedEvent`,
`PropertyChangedEvent`, `ShadowChangedEvent`, `GenericEvent<P>`) is
**sugar at the call site for `EventApi.emit`**. Constructing an event
instance without firing it has no effect — the event class doesn't
auto-emit, and the meta-bus dependency index won't see it.

```ts
// CORRECT — fire through EventApi so the bus sees it
EventApi.fire(
  new FieldChangedEvent({ target: this.stuffId, field, oldValue, newValue }),
);

// NOT ALLOWED — silently does nothing
new FieldChangedEvent({ target: this.stuffId, field, oldValue, newValue });
```

For setter sites that follow the "noop-check + capture + assign + fire"
pattern, use the `SubscriptionApi.fireFieldChange` helper instead
of the long form:

```ts
// CORRECT — one-line setter
setName(value: string): void {
  this.name = SubscriptionApi.fireFieldChange(
    this, 'name', this.name, value,
  );
}

// AVOID — verbose, easy to miss the noop-skip
setName(value: string): void {
  const old = this.name;
  this.name = value;
  if (!Object.is(old, value)) {
    EventApi.fire(new FieldChangedEvent({
      target: this.stuffId, field: 'name', oldValue: old, newValue: value,
    }));
  }
}
```

Inline the fire (skip the helper) only when the setter has side
effects beyond the assign — Map mutations, multi-field changes,
marshaller boundary handling. See
[mql-subscription.md](./subsystems/mql-subscription.md) §
"`fireFieldChange` helper" for the canonical pattern and the
exceptions that already exist in the codebase.

### Symmetric warning: subscribing without going through `EventApi`

Don't reach into `EventRegistry.checkProp` / `getProp` directly to
spy on events. The Get-side access check denies non-`EventApi`
callers — your "subscription" returns `null` and you'll spend an
hour debugging it. The legitimate read path is
`EventApi.on(name, listener)` (string-keyed) or
`EventApi.on(EventClass, listener)` (class-based). Both route through
the same gate and receive the same dispatch.

### Sensitive activity events MUST receive-gate their subscribe side

`EventApi` subscribe (`Get`) is **open by default** and `EventApi.on`
is author-reachable. So an event whose payload carries a **per-actor
activity signal** — who issued a command, who heard what, who reacted to
whom — is a **snooping side-channel** if left open: any mudlib code can
subscribe and watch every player's cadence, including acts that aren't
in-world-observable.

When you fire such an event for a single internal consumer (an ingestion
tap), lock its receive side at the consumer's tap-install:

```ts
// CORRECT — only ConsumerLogic may subscribe; emit stays open
EventApi.restrictSubscribe(CommandDispatchedEvent.KIND, ConsumerLogic);
this.dispatchSub = EventApi.on(CommandDispatchedEvent.KIND, (p) => …);

// WRONG — fires a per-subject signal on the open-subscribe bus
EventApi.fire(new CommandDispatchedEvent({ subjectId, … }));
// …with no restrictSubscribe anywhere → any author can snoop it
```

Pass the consumer's **own in-module class** (so a hot-reload re-asserts
the claim); ownership is tracked by class name, so a different class
can't hijack the tap. Exemplars: `ConsumerLogic` (`command.dispatched`),
`RenownLogic` (`reaction.fired`, `comm.received`). The general bus stays
the right tool — `restrictSubscribe` keeps its producer-ignorant
decoupling while closing the leak. See
[participation.md](./subsystems/participation.md).

## Prompts — `PromptApi`, not bespoke prompt-shaped flows

Server callers needing player input go through `PromptApi`. Don't
construct ad-hoc prompt flows by emitting MessageFrames and waiting
on socket-side state. The substrate already handles:

- promptId generation + per-Interactive registry
- typed wire envelopes (PromptEnvelope + Note kinds in
  `@saxonberg/types`)
- async-permitted validators with `prompt-validation-failed` retry
- cancellation (per-prompt + wholesale + disconnect cleanup)
- typed error (`PromptCancelledError` with `reason`)
- body MessageFrame correlation by `promptId`

```ts
// CORRECT
try {
  const sword = await PromptApi.mqlObject(iact, 'Which sword?', matches);
  if (sword === null) return abortWithMessage(actor, 'unknown sword');
  await pickUp(actor, sword);
} catch (err) {
  if (err instanceof PromptCancelledError) return abortCommand();
  throw err;
}

// NOT ALLOWED — bespoke flow that re-derives the substrate
const id = nanoid();
const resolvers = activeResolvers; // some local map
MessageApi.scene(actor).topic('world.prompt').toSelf(question).send();
const reply = await waitForInboundMessage(id);  // ???
```

If the prompt needs context prose ("There are several swords here..."),
emit it as a separate `MessageApi.scene(...).toSelf(...).send()`
BEFORE the `PromptApi` call, or pass `body` in opts. Either way
the substrate owns the prompt lifecycle.

Validator semantics diverge from command validators (async
permitted on prompts; sync-by-design on commands). The reason: the
prompt's lifecycle is already async; the dispatcher's validator
pass is sync. See `docs/subsystems/prompt.md` for the full
discussion.

## Controllers — don't gate cross-cutting preconditions inline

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
controller: /platform/idea/cmd/shell/VarListController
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
[command-spec.md](./subsystems/command-spec.md)). The `office` verb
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

## Controllers — don't switch-default on unknown subcommand

⭐ **Since controllers-are-io (2026-11) a subcommand names its OWN
controller** (`controller:` on the subcommand in the view, over a shared
`<Noun>ControllerBase`) — `house appoint` → `HouseAppointController`,
`wiki edit` → `WikiEditController`. A new subcommanded verb does not
switch on `model.subcommand` at all — and since controller-liquidity
W7 none does: `lint:multi-act`'s `subcommand` arm is a hard 0. The rule
below is kept for the history of why.

A subcommanded controller's `execute()` should NOT have a
`default:` case in its subcommand `switch` that emits
`controller-rejected { reason: 'unknown-subcommand' }`. The
dispatcher already handles this path: `CommandApi.assemble`
returns `error: 'unknown-subcommand'` when the player typed a
subcommand the YAML doesn't declare, and `CommandGiver._runChain`
emits `command-rejected { reason: 'unknown-subcommand' }` with a
"valid: …" detail BEFORE the controller is cloned.

```ts
// NOT ALLOWED — dead defensive branch
switch (model.subcommand) {
  case 'list': return this.list(…);
  case 'set':  return this.set(…);
  default:
    return this.fail(ctx, `unknown subcommand: ${model.subcommand}`,
                     'unknown-subcommand');
}

// CORRECT — only declared subcommands need branches
switch (model.subcommand) {
  case 'list': return this.list(…);
  case 'set':  return this.set(…);
}
```

The bare-verb case (`model.subcommand === undefined` when the
player typed just the verb) is a different signal: the
controller chooses whether to pick a default ("settings list" as
the default for bare `settings`) or fail. That decision is
content; only the controller knows. The `default:` branch above
is for *typos*, and the framework owns that.


## A refresh nobody can name — the hand-placed poke

A screen that keeps itself current must answer two questions a player can
check: **what makes it change** and **what changed it this time.** A
hand-placed poke answers neither. *"Refresh the panes"* written after every
command, after a move, in a door's setter and in a ship's voyage is a list
that exists nowhere, so nobody can say why a pane changed (or did not), and
"after every command" recomputes for `say`.

**The rule.** A live surface wakes from the FIELDS its reads showed, fired
at their setters (`SubscriptionApi.fireFieldChange`) — the same event a live
card wakes on — through ONE declared table of whose field wakes what and
why (`WHEREABOUTS_WAKES`). Only what no field and no command carries (the
clock, a place moving under you) is an explicit poke, and the table names
those too. **And every push names its cause** (`causes`: the command ids
the transcript's lines carry), so the client ties a change to a line.

**The tell:** a `refresh…()` call placed after an action rather than a
fire inside the state change. The navigation-server build found one such
poke hiding a bug: `Boundary.setOpen` told the ways, but `open door` never
calls `setOpen` — only the after-every-command poke made it look right.

## An Api per implementer of a protocol

When several things implement one protocol — six subscription sources,
seven modalities, the locomotion modes — there is **one Api for the
protocol**, and each implementer is a singleton behind it. A facade per
implementer (`MqlSubscriptionApi` beside `SubscriptionApi`, `SmellApi`
beside `PerceptionApi`) makes a second way in for the same act, and its
bespoke verbs are the protocol's verb wearing a disguise:
`MqlSubscriptionApi.notifyDurableSubject(s)`, `notifyBelief(viewer,
subject)` and `refreshForInteractive(i)` were all *"your answer may have
changed"*, which is `poke(source,
holder, hint)` with a hint in the source's own words.

**The test:** take the implementer-specific verb and ask what it means
in the protocol's vocabulary. If it means an existing verb with a
different argument, it is that verb, and the hint carries the
difference. What is genuinely one implementer's own (the MQL source's
one-shot `query`) can ride the protocol's Api as one more static, or be
the singleton's own method — never a second facade.

```ts
// WRONG — a second Api for one source
MqlSubscriptionApi.notifyDurableSubject(subject);
// RIGHT — the protocol's verb, the source's own words in the hint
SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: subject });
```

Found at review of the navigation-server build (MR !595), which built
the one protocol and left the MQL source's facade standing beside it — and
a sibling build, meanwhile, added a third bespoke poke to that facade
(`notifyBelief`), which is how a second Api grows: it is where the next
person looks.

## Don't add a per-sense Api — modalities are singletons

*(The sensory case of [An Api per implementer of a
protocol](#an-api-per-implementer-of-a-protocol).)*

Adding `SmellApi`, `SoundApi`, or any per-modality static class is
the wrong shape. Modalities are templated `Idea` singletons
extending the `Modality` base class — the
[`LocomotionMode`](./subsystems/locomotion.md) pattern. A new
modality is a new subclass + seed YAML, not a new Api class.

```ts
// WRONG
class SmellApi {
  static signalAt(loc) { ... }
}

// RIGHT
class SmellModality extends Modality {
  signalAt(loc) { ... }
}
// signalAt is one modality's own contract — callers reach it directly
// on the singleton:
smellModality.signalAt(loc);
```

The single `PerceptionApi` is the modality-agnostic dispatch
surface (`perceiveAt`, `sensorium`, `canPerceive`, `perceives`). The
per-modality *walk* (`signalAt`) is the modality's own method, called on
its singleton — the thin `PerceptionApi.signalAt` forwarder was removed
in the 2026-07 antipattern sweep. Per-modality state and walks live on
the modality singleton; per-modality value types live in
`lib/perception/`. See
[senses.md § Modality singletons + PerceptionApi](./subsystems/senses.md).

## Don't model augments by listing grants directly

An augment names mixins it confers; the mixin declares its own
grants. Decentralized declarations beat coupled lists.

```ts
// WRONG — augment owns the modality list directly
class AetherImplant extends AugmentMixin(...) {
  contributedModalities = ['verbal-esp', 'emotive-esp'];
}

// RIGHT — augment names mixins; the mixin owns its grants
class AetherImplant extends AugmentMixin(...) {
  override confers() { return ['AetherMixin']; }
}
// AetherMixin declares its own:
class AetherMixin {
  static _grantsModalities = ['verbal-esp', 'emotive-esp'];
}
```

Each grant kind (`_grantsModalities`, future `_grantsLanguages` /
`_grantsAttributeMasks` / `_grantsVitalFunctions` / `_grantsSlots`)
is one field on the mixin; each consumer subsystem walks the
active mixin set for its kind. New augments need no framework
change — just a new Stuff template with a `confers` list. See
[augmentation.md](./subsystems/augmentation.md).

## Augment-gated mixins MUST decorate their methods with @RequiresActive

A mixin with `_augmentGated: true` activates only when an augment
confers it. The verb-level validator (`requiresVerbalESP` etc.) is
the polite early-catch for command dispatch; the
`@RequiresActive('<MixinName>')` decorator is the runtime backstop
for any direct caller. Skipping the decorator leaves a gap any
non-verb consumer hits.

```ts
// WRONG — gated mixin with unguarded method
class AetherMixin extends ... {
  static _augmentGated = true;
  static _grantsModalities = ['verbal-esp', 'emotive-esp'];

  tell(target, text) { ... }   // direct caller bypasses validator!
}

// RIGHT — decorator (or inlined equivalent for class-factory
// mixins where TS1206 blocks the decorator)
class AetherMixin extends ... {
  static _augmentGated = true;
  static _grantsModalities = ['verbal-esp', 'emotive-esp'];

  tell(target, text) {
    // Inlined @RequiresActive('AetherMixin') for class-factory mixins
    if (!MixinApi.isActive(this, 'AetherMixin')) {
      throw new InactiveCapabilityError('AetherMixin', 'tell');
    }
    ...
  }
}
```

## No `types.ts` / `constants.ts` / barrels on the consumed surface

**ANTIPATTERN**: parking an orphan type or constant in a neutral
`types.ts`, `constants.ts`, or barrel `index.ts` because "no module
fits." A module exists to define exactly one **named concept**; the
filename is that concept's name; every other export is a supporting
member of that concept. A type/constant is never itself the reason a
module exists — unless the concept genuinely *is* a value object /
vocabulary / registry, in which case the module is named for it
(`Light.ts`, `quantity.ts`, `reserve/Reserved.ts`, `paths.ts`,
`lib/mixin.ts`'s `Mixins`), the fourth `lib/` category in
[architecture.md](./architecture.md).

### BAD

```typescript
// lib/foo/types.ts — a dumping ground; nothing OWNS these.
export interface FooOptions { ... }
export type BarResult = ...;

// api/foo/index.ts — a barrel re-flattening the subdir.
export * from "./resolver";
export * from "./types";
```

### GOOD

```typescript
// The option/result type rides the method that speaks it (its author).
// In api/foo.ts:
export class FooApi {
  static doThing(opts: FooThingOptions): FooThingResult { ... }
}
export type { FooThingOptions, FooThingResult };
```

**Carve-out:** a `types.ts` that *only the parent of a sealed subdir
imports* (`api/mql/types.ts`) is internal scaffolding, not a
discoverability problem — the rule governs the navigable/consumed
surface, which the parent re-exports. `@saxonberg/types` is exempt for a
different reason: it's a separate *package* (cross-process wire
contracts), not an in-package `types.ts`.

## Generic exported type names — use `<Concept><Role>`

**ANTIPATTERN**: an exported author-surface type named `Options`,
`Result`, `Spec`, `Config`, `Data`, `Entry`. A bare name tells a reader
nothing about which face to import it from. A well-named type encodes its
concept, and the concept tells you its face.

### BAD

```typescript
export interface Options { ... }       // options for WHAT?
export type Result = ...;              // result of WHAT?
```

### GOOD

```typescript
export interface TeleportOptions { ... }
export type ScheduleHandle = ...;
export interface MessageBroadcastOptions { ... }
```

The rule applies to the **author surface** (types in a public Api/mixin
signature). Internal `lib`-to-`lib` types are looser, but the habit is
cheap and worth keeping everywhere.

## Protect the call, not the import

**ANTIPATTERN**: trying to hide internal logic by *preventing imports* —
sealing a function away so "nobody can reach it." Import-hiding is
brittle (a re-export, a deep path, a test can defeat it) and it's the
wrong layer. Call-security gates at **call time** on the caller's
execution-context frame, regardless of who imported the symbol.

The rule:

> **Export freely. Anyone may import. Only the owning Api can
> successfully *call*; everyone else throws `SecurityError`.**

This is *stronger* than import-hiding — runtime, unbypassable,
`@Final @Unshadowable`, and it survives HMR because the gate matches the
stamped module URL, not the class object. The catch (and the reason the
surface-architecture refactor exists): call-security gates **only**
`Stuff` instance methods and Api statics. A plain exported `lib`
function — or a static on a plain `lib` class — **can't be gated at
all**. So protection-needing internal logic must be **`Stuff`-shaped**:
that's exactly the `/platform/idea/api/<feature>` logic singleton, gated
`@CallSecurity(FromModule('/api/<feature>#<Feature>Api'))`. See
[call-security.md § The api↔logic-singleton recipe](./subsystems/call-security.md#the-apilogic-singleton-recipe).

Where a plain function genuinely must be shared between `lib` modules
(undefendable at runtime), complement with the sealed-subdir import lint
— compile-time, not runtime, but it stops the leak at review.

## Types ride their face; constants are placed

**ANTIPATTERN**: chasing the one "canonical" module a shared type should
live in (it bottoms out in taste), or — the inverse — re-exporting a
*constant* the way you'd re-export a type.

A type re-export is **weightless**: erased at compile time, zero runtime
edge, can't cycle even though `lib` imports Apis at runtime. So an
author-facing type is re-exported (`export type { ... }`) from **every**
face that speaks it — you dissolve the need for a unique home rather than
out-guessing it. The *definition* can sit on a cycle-breaking dependency
leaf (a `lib/` value-object); the *import site* is still the face.

**One leaf is off-limits: the `platform/idea/api/*Logic` singleton.** Nothing
imports from a logic module except its own facade (the
`no-restricted-imports` rule — see
[architecture.md](./architecture.md#export-discipline--the-sanctioned-exception-registry)),
so a logic method's **call-shape type is *defined on the facade*** (`api/*.ts`),
not in the logic singleton and re-exported. The logic module imports it
back **type-only** from its facade (weightless, no cycle even though the
facade value-imports the logic class for resolution). Exemplars:
`RecordOptions`/`ClaimSeed` on `api/trait.ts`, `CardinalDirection` on
`api/navigation.ts`.

A constant re-export is a **runtime value** — a real `api → definition`
edge that can cycle. So **constants are placed** (defined at the entry
point or a dependency leaf), **not re-exported**.

```typescript
// GOOD — type re-exported from every face that uses it (weightless)
// api/locomotion.ts
export type { TraversalGuard, NoiseLevel };   // defined in lib/, re-exported here

// GOOD — constant placed in the logic/concept file, NOT re-exported
// platform/idea/api/NavigationLogic.ts
const DIRECTION_OFFSETS = { ... } as const;   // stays put
```

## Don't mint a parallel `isFooActive` predicate

`MixinApi.isFoo` uniformly answers the runtime active question for
every mixin (un-gated and gated alike) — the predicate generator
routes through `isActive` post-augmentation-Wave-1. Don't add a
sibling `isAetherActive` alongside `isAether`; callers shouldn't
have to know which one to use.

```ts
// WRONG
if (MixinApi.isAetherActive(avatar)) { ... }

// RIGHT
if (MixinApi.isAether(avatar)) { ... }  // active state, uniformly
```

Build-time-only composition checks (rare; usually content-content
introspection during seeding) use the low-level
`MixinApi.hasMixin(stuff.constructor, name)` directly.

## Emotes Stay Side-Effect-Free; Functional Interactions Are Afforded Verbs

An **affordance is a promise**: "this is a real functional command you can
hook into right now." The affordance list (surfaced contextually, previewed
on hover in the client) is the player's discoverability contract and the
answer to "how do they learn the verbs without memorizing a palette." That
contract only holds if **emotes never silently *do* things** — the moment
some emotes are load-bearing and others are pure expression, the player has
to memorize which is which, and the affordance list stops being trustworthy.

So the two namespaces stay disjoint:

- **Functional object interactions are real, afforded verbs**, localized to
  the thing (or actor capability) that affords them. More real verbs is not
  the smell — an unafforded, must-memorize palette is. The affordance system
  *is* the answer to verb-proliferation worry.
- **Emotes are expression only** — no functional world-effects. They ride the
  Soul/`EmoteGrammar` surface, always available, and produce messages, never
  consequences.
- **`use` / a generic `Usable` responder is the fallback** for interactions
  not worth minting a named verb — the catch-all *beneath* afforded verbs,
  not a replacement for them.

### BAD (function smuggled into the emote namespace, or a gesture-verb command squatting it)

```typescript
// A 'blow' command wired so objects respond to the blow EMOTE — now the
// player must learn which emotes are load-bearing. OR a global 'blow'
// gesture command that collides with the expressive `blow <kiss>` emote.
// Either way the affordance contract is muddied and the namespaces fight.
```

### GOOD (real afforded verb for the function; emote stays dumb)

```yaml
# The whistle affords its own functional verb; the affordance surfaces it
# only when a whistle is in hand. `blow <kiss>` stays a pure emote.
# Whistle.ts:
#   static commandContributions = { inventory: ['device/blow.yaml'] };
```

**A functional verb that collides with a natural emote word is itself a
smell.** `wind` / `switch` / `fold` / `open` / `lock` are nobody's emote and
never collide; only gesture-shaped words (`blow`, `poke`, `push`, `kick`,
`knock`) do. A collision means *either* the interaction is really expressive
(make it an emote, no function) *or* pick a non-gesture verb / route it
through `use`. The whistle's `blow` is the deliberate exception — a genuinely
functional act that happens to wear an emote's word, kept local to the
whistle so the affordance context (whistle in hand) carries it. Don't distort
the whole design around one overloaded English word, and don't generalize a
`Blowable`-style per-gesture capability: "anything can be blown, only some
respond" is a *responder*, not an object type — and the responder, if you
ever need it, hangs off `use`, not a new gesture-verb layer.

## Custody Is a Relationship, Never a Default

Every bank account names a real custodian **institution** — and *which*
institution derives from who the account is FOR, never from a call-site
constant.

```typescript
// WRONG — a call-site default silently makes one bank the custodian of
// the whole economy (and hides an authoring decision inside code):
const account = await BankingApi.ensureVenueAccount(
  business.getAccountPath(),
  BankingApi.defaultCustodianBank(),   // ← not yours to decide here
  "",
);

// RIGHT — the business's authored custody term, through the one seam:
const account = await EmploymentApi.operatingAccountOf(business);
// (banksAt on the Business seed; missing = refused loudly)
```

The relationship table:

| Account | Custodian derives from |
|---|---|
| A business's operating account | its authored `banksAt` (a term on the Business seed) |
| An NPC worker/payee with no account | the **payer's** bank (employer's `banksAt`; a contract payout, the escrow's custodian) |
| A **player** with no account | nobody — refuse; players open their own accounts (never silently signed up) |
| Contract escrow | the **issuer's** funding account's bank |
| The `treasury` (the one state account) | the CB (`Account.CENTRAL_BANK_INSTITUTION`) |

`banking.defaultCustodianBank` exists for exactly one consumer: the boot
restamp's last resort over legacy rows where no relationship is
derivable. It is an AppSetting with **no code fallback** — unwarmed
means *no default custodian*, and consumers refuse rather than invent a
bank. See [banking.md](./subsystems/banking.md) § Every account names a
real custodian.

## Raw keyed reserve reads outside the owning substrate

**Don't:**

```typescript
// another subsystem / authored content reading a body's pool
const pool = target.getReserve('mana');       // stale — skips the recovery reconcile
const tired = actor.getReserve('endurance');  // key + unit are tribal knowledge
```

**Do:**

```typescript
const pool = target.getMana();          // CasterMixin — reconciled, key-free, null for a non-caster
const tired = actor.getEndurance();     // Creature — the biological trio (satiation/hydration too)
const fuel = log.getFuelRemaining();    // Combustible — the original exemplar
```

The keyed `Reserved` surface (`getReserve`/`adjustReserve`) is each
owning substrate's **internal plumbing** — some owners hook it with
their reconcile (metabolism), some don't (magic), so an outside caller
can't know whether a raw read is fresh. The **contract surface** is the
owner's domain reader, which bundles whatever reconcile-on-read the
owner needs and is what the author-facing docs surface
(`callable == visible`). The full instance → owner → reader index lives
in the reserve landscape table at the top of `lib/reserve/Reserved.ts`; a new
authored reserve ("charge", "essence") installs in its owning mixin,
fronts itself with a reader, and adds a row there. Same-host sibling
drains (Vitals' limp cost, LoadBearing's traversal drain spending
`endurance`) are the body's own internal economy and stay keyed.

## Activity-completion closures that call controller instance methods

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

## Per-dynamic branches in the combat engine

**Don't:**

```typescript
// inside CombatLogic's exchange resolution
if (weapon && MixinApi.isEnergized(weapon)) {
  ElectricityApi.shockContact(weapon, target); // the engine knows this dynamic
}
```

**Do:**

```typescript
// on the dynamic's own class — EnergizedMixin composes CombatReactiveMixin
public override augmentInflict(spec: InflictSpec, ctx: CombatHookContext) {
  ctx.deliverShock(this);
  return super.augmentInflict(spec, ctx);
}
```

The combat engine branches on **physics** (`isSlotted`, `isConstructed`,
`isVitals`, …), never on **dynamics**. A special weapon, reactive armor,
species quirk, or venue response implements the `CombatReactiveMixin` /
`CombatantMixin` / `CombatVenue` hook for its seam and queues
consequences through the `CombatHookContext` — the engine's dispatch
choreography never grows a new `MixinApi.isX` branch. Enforced by
`pnpm -C packages/server lint:combat-dynamics` (a 21-predicate physics
allowlist; when the lint fires, the answer is "implement a hook," not
"grow the allowlist"). The deleted `isEnergized` branch above was the
first barnacle and the migration is the worked example. See
[combat-hooks.md](./subsystems/combat-hooks.md).

## Working verbs conferred by a venue or commerce object

```typescript
// WRONG — the kitchen menu lights up the cooking verbs
export default class KitchenMenu extends CommerceMenu {
  static commandContributions = {
    environment: ['crafting/cook.yaml', 'crafting/stir.yaml', …],
  };
}
```

A menu (or any commerce/offer object) affords only its **commerce**
verbs — `menu`/`order` on the `CommerceMenu` base. The *working* verbs
ride the **instrument** that does the work: the pot confers
`pour`/`stir`/`heat`/`plate`/`cook`, the anvil
`hammer`/`quench`/`forge`/`repair`/`salvage`, the whetstone `sharpen`,
the furnace `heat`/`light`/`douse`/`pump`. The surface then follows
capital wherever it physically sits (reachable heat + a pot IS a
kitchen — no venue flag, no menu required), and a verb with no
instrument at all (`do`, the script runner) is innate on `Avatar`. Patient-side marker
interfaces (`Cookable`, `Forgeable`) are the same mistake from the other
side: eligibility is matter (Material tags + edibility) + instrument
capabilities, and interfaces exist only for real state or behavior.
⚠ An earlier fix went one step too far: it let **the row name its
verbs** (`CapabilitySpec.verbs` + `ToolMixin`'s `InstanceContributor`),
so a tool variant was pure data with no class. That removed the kernel
table and then re-created the problem one level down — see *Two records
of one fact* below. Verbs are now declared once, on the class of the
thing that performs the act. See
[command-spec.md § who affords a verb](./subsystems/command-spec.md) and
[crafting.md § The offer](./subsystems/crafting.md).

## A snapshot that aliases live state

**ANTIPATTERN**: taking a "snapshot" of an object-valued field by assigning
the reference. Any mutation before the snapshot is consumed rewrites the
snapshot too — so a value that was supposed to be frozen silently moves, and
the bug surfaces as *state that quietly reverted* rather than as a crash.

This bit the persistence spine for real. `captureFields` copied every declared
`fieldMeta`'s persistent entries value into the record, and for a scalar that is a copy —
but a `reserves` record, a `details` map, a `keywords` array is a **reference
to the host's own live object**. Capture is documented as *the last
synchronous block before the save* precisely so concurrent triggers each write
a valid full snapshot, and aliasing defeated that guarantee: watering a plant
in the same turn as its capture rewrote the "checkpoint" it was supposed to
have been taken before.

### BAD (the snapshot is a view of the thing it is snapshotting)

```typescript
for (const field of fields) {
  out[field] = self[field];   // an object here is SHARED, not copied
}
// ...caller mutates `host.reserves` before the save lands → `out` changes too
```

### GOOD (detach anything object-shaped)

```typescript
function detachValue(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value; // not plain data — leave it rather than mangle it
  }
}
```

The JSON round-trip is faithful *here* because a persistent field is about to
be BSON-serialized, so it holds plain data by construction. Anything that
would not round-trip is left alone rather than silently mangled — the save
path already fails loudly on those.

**The general rule: if you call it a snapshot, copy it.** The same trap waits
in any `captureSlice` hook, any undo buffer, any "remember the previous value
so I can compare" setter, and any before/after diff over a collection.

## A `mergeSlice_` for a material fork slice

**Don't.** Never add `mergeSlice_Vitals`, `mergeSlice_Trauma`,
`mergeSlice_CauseOfDeath` or `mergeSlice_Anatomy` — nor a `mergeSlice_` for
anything added to `MATERIAL_FORK_SLICES` — to any host.

**Why.** `ForkableMixin.applyForkedState` applies a slice by calling
`mergeSlice_<Name>` **on the target**. Material body-state travelling that
route would need such a method on every `VitalsMixin` host, corpse and
living body alike — and that method is the "trusted mixin escape" the fork
protocol explicitly forbids. One call and a corpse walks again.

Today the guarantee is structural rather than procedural:
`forkRuntimeState(corpse, freshBody)` is a **no-op because there is no
applier to find**. Nobody has to remember a rule; there is nothing to call.
Adding one `mergeSlice_` silently converts a protocol guarantee into a
policy someone has to enforce.

**Instead.** Material state reaches a body through
`Vitals.adoptMaterialState(slices)`, which is gated
(`FromTemplate('/platform/idea/api/condition')`) so only the death choreography can
call it, and deliberately **not** named `mergeSlice_` so it stays off the
protocol.

Pinned by `lib/persistence/__tests__/material-slices.no-merge.test.ts`,
which walks the prototype chains and fails on any addition. See
[mortality.md](./subsystems/mortality.md).

## `!isDead()` or `isAlive()` where you mean "is this a living body?"

**Don't.** Both spellings are wrong for a survival driver, and each has
already caused a real defect.

```ts
if (host.getLifecycleState() === 'dead') return;   // misses `undead`
if (!host.isAlive()) return;                       // catches unhydrated ''
```

**Why.** `undead` is animate *without* being alive — it is the shade's
state — so `!isDead()` lets a bodiless self starve, suffocate, freeze and
die a second time. And `lifecycleState` defaults to the **empty string**,
so `isAlive()` reads `false` for any body whose state was never hydrated:
switching metabolism off for fixtures and partially-constructed clones
alike (this regressed 34 tests when tried).

**Instead.** `Organism.isLivingBody()` — everything runs living processes
except the two states that explicitly mean it does not.

```ts
if (!host.isLivingBody()) return;
```

The reading predicates (`getConditionBand`, `getConsciousness`) are the
exception: they legitimately ask "is this a corpse", and `=== 'dead'` is
correct there. See [mortality.md](./subsystems/mortality.md) § *Reading
lifecycle state*.

## Persisting death as a dead lifecycle on a player body

**Don't.** Never let `lifecycleState: 'dead'` round-trip through
`holder_snapshots` for a body a player re-enters.

**Why.** `lifecycleState` is a declared persistent field on
`OrganismMixin`, so it captures and materializes like any other. A restored
dead body cannot act — `requiresAnimate` refuses every verb — and the dead
state is itself what gets restored, so the next login restores it again,
forever. This was a live defect: a player who died was permanently bricked.

**Instead.** Record the death on the **identity**, as `Avatar.mortalArc`.
The two look alike and behave oppositely: arc position always has
re-embodiment as an exit; a dead lifecycle on a body is a dead end. It must
still be durable — without it, logging out would mint a fresh body and
death would cost nothing.

Non-player organisms are unaffected: a dead plant or beast legitimately
persists as dead, because nothing is waiting to re-enter it.

## Testing the layer you wrote instead of the layer a player reaches

A test that calls the Api directly proves the Api works. It proves nothing
about whether anyone can *get* to it — and the gap between those two is
where features die silently.

The furnishing build produced four real defects and **all four lived in
this gap**, none of them visible to a green suite:

| What was tested | What was broken |
|---|---|
| `PersistentLocation`'s fields round-trip | the class composed no `StagedMixin`, so every seed's `props:` was inert and **no fixture ever landed** |
| the bed seed's YAML says `restQuality` | `SeederManager` is insert-only, so the live row **never updated** |
| `SlotApi.occupyAll` puts a body in a bed | nothing contributed `posture/lie.yaml`, so **no player could issue `lie`** |
| ...the same test | no actor composed `SlottableMixin`, so the verb **rejected everyone** |

Each test was correct. Each passed. The feature did not work.

### BAD (proves the mechanism, asserts the feature)

```typescript
SlotApi.occupyAll(bed, body, ['lie:1']);
expect(body.getOccupiedHost()).toBe(bed);   // true, and irrelevant
```

### GOOD (assert the reachable surface too)

```typescript
// The verb exists for the actor that must issue it...
expect(PosedMixin(Good).commandContributions.self)
  .toContain('posture/lie.yaml');
// ...and the actor satisfies the validator that gates it.
expect(MixinApi.hasMixin(Creature, Mixins.Slottable)).toBe(true);
```

**Three reachability questions to ask of any new feature**, because each has
its own silent failure:

1. **Is the class composed?** A mixin that is never applied is not a
   capability. `hasMixin` in a test is cheap; the omission is invisible.
2. **Is the verb contributed?** A `cmd/**.yaml` with no
   `commandContributions` entry is dead YAML — verbs reach a giver only
   through that seam.
3. **Is the content in the world?** A seed file is not a database row.
   `SeederManager` is insert-only, so an *edited* seed never reaches an
   already-seeded world.

**The general rule: a seed file is not the world, and an Api call is not a
verb.** When a build's value is player-facing, drive it — boot the server,
query the collection, type the command. Every defect above cost minutes to
find that way and was invisible to 7,300 passing tests.

## A test-only capability added to the BACKEND

When an e2e needs a capability the game gates — money, an item, a clock
position — the tempting fix is a new backend method plus a route behind
`AUTH_MODE=test`. It is gated, it is honest about being test-only, and it
is **still wrong**, because of what it does to the two things around it.

It corrupts the test: a character handed 20,000 credits against char-gen's
20-credit stipend is no longer exercising the economy, it is skipping it.
And it corrupts the backend: one seam invites the next
(`test-give-item`, `test-set-time`), and the layer that is supposed to do
I/O grows a cheat console one justified addition at a time.

The Hinkley build shipped exactly this — 126 lines across `Application`,
`Backend` and `TestAuthRoutes` so an e2e could buy a 4000-credit lot — and
then removed it.

### BAD (a channel that exists nowhere in the game)

```typescript
// Application.ts — public, test-gated, and reachable by no player
public async fundTestCharacter(userId: string, fundsMinor: number) { … }
// Backend.ts — a pass-through
public async handleTestFunding(userId: string, fundsMinor: number) { … }
// TestAuthRoutes.ts — POST /auth/test-fund
```

### GOOD (arrange the WORLD so the capability is not needed)

```yaml
# config/parcels.yaml — one lot ships already sold.
# The gate is ungated and the cultivation gate reads ZONING, not title,
# so a walk-in-and-plant test needs a lot that IS sold, not one it bought.
- extent: /world/terminus/hinkley-hills/lots/lot-1
  parentParcel: /world/terminus/hinkley-hills
  owner: { kind: group, name: hinkley-hills }
```

**The ladder, in order — take the first rung that works:**

1. **Does the test actually need the capability?** Split it. The half a
   browser uniquely proves (is it *reachable*) is rarely the half that
   needs the gated thing; the other half usually has unit coverage already.
2. **Can the seeded world provide it?** A fixture in content costs nothing
   at runtime and is often better content besides.
3. **Can the test EARN it** through a shipped player path? Slowest, best,
   and the right shape for an integration spec.
4. **Only then** a harness seam — and put it in the harness, not in three
   layers of production code.

**Not a way out:** widening the `eval` sandbox. Its allowlist is five
names, and anything added to reach around a gate in a test is added for
every wizard **in production**.

## A static exit whose destination is a SHARED room template

An `exits:` entry names a template path, and the engine resolves it with
`StuffApi.singleton` — which **creates the template as a live place** if
nothing is there. That is correct for a singleton room and quietly wrong
for a template that exists to be cloned per instance.

Hinkley Lane authored `north -> /world/…/hinkley-hills/yard`, the shared
template every sold lot's yard is minted from. Walking north stood the
*template* up as an unowned yard on nobody's lot, that any player could
enter and cultivate — and it then collided with the minted per-lot
identities at the singleton guard. No unit test could see it: the exit
map was correct, the destination resolved, the room described itself.

It was also never expressible. A subdivision has N lots and N rooms, and
no one static exit can mean "yours".

### BAD (one authored edge, N possible destinations)

```yaml
# lane.yaml — names the template every lot clones from
exits:
  north:
    destination: /world/terminus/hinkley-hills/yard
```

### GOOD (the provisioner installs one deferred edge per instance)

```typescript
// PlatWarren.ensureGate — hung as lots sell, re-hung at boot from the
// title registry, directioned by the lot's own leaf.
const gate = StuffApi.createSync(
  () => new LotGateExit(street, this, lotExtent, direction),
);
await street.addExit(gate);
```

`DeferredDestinationExit` is the base — the destination faults in on
traversal, so a street with a dozen sold lots materializes no rooms until
someone walks through a gate. `DormDoor` is the shipped precedent.

**The tell:** if a room's template is cloned more than once, nothing may
author a static exit *to* it. Ask "how many live rooms could this edge
mean?" — if the answer is not exactly one, the edge belongs to whatever
mints the instances.

## A minted room that keeps a persistence record without a scope of its own

A room minted per instance (`StuffApi.clone(path, { asIdentityPath })`)
composed with `PersistableMixin` and nothing to key it.

`PersistableMixin.cleanupOnDestruct` fires with
`scope = getTemplatePath()`. So N instances from one row share **one**
scope: every reap writes a `holder_snapshots` row, they all collide, and
nothing ever reads them back. Write-only records, on a path that reaps
constantly by design.

It is easy to fall into because for a long time `PersistentLocation` was the
only multi-instance location that existed, so anything minted
many-times-from-one-row had nowhere else to go — and picked up a
persistence record on the way. Thirteen trade floors and three pieces of
minted scaffolding got one that way.

⚠ **Two identical compositions are not the same class.** The rule is
about what a class INHERITS, and re-listing a mixin stack instead of
extending the class that owns the behaviour produces something that
type-checks, passes every test, and has quietly dropped an override.
`platform/place/Location` shipped re-composed for one commit
and had lost `Location.addExit` — the cardinal-only-intra-zone
rule — so minted road reaches accepted non-cardinal exits while the
authored lane beside them still refused one.

### BAD

```typescript
// one row, N minted instances, all sharing scope = the row's path
export default class TitledRoom extends PersistableMixin(Location) {}
```

### GOOD

```typescript
// Singleton: one row IS one place, so the scope is unambiguous.
class: /platform/place/Locale

// …or KEYED: a WarrenMember whose provisioner supplies the key, which
// is what makes N instances from one row addressable.
class: /platform/place/PersistentLocation
```

Enforced by `platform/place/__tests__/PersistableLocations.test.ts`,
which **walks the directory** rather than naming classes — the classes it
most needs to cover are the ones that do not exist yet.

### The related question: does it belong on the grid at all?

Separately from persistence, a minted room usually should not be a
`Location` at all, because `getSizeScale()` is the zone's
`cellSize²` and it is a **photometric denominator**. A yard in a
`cellSize: 6` zone divided its 600-flux open sky by 36 m² and read
**16.7 lux** — under the light floor its own crop needed. Plain
`Location`'s flat 1.0 was the right answer. That regressed a second time
when the location-class taxonomy briefly put `PersistentLocation` on the
cartesian base, which is why `PersistentLocation` is plain `Location` today
and a test pins `getSizeScale() === 1.0`.

Not one shipped furnished row authors `coords`. A floorplan looks like a
small grid and is not one.

## An optional witness implemented by more than one composed layer

Mixin statics and methods **do not merge**. When two layers of one
composition implement the same optional witness, the **outermost wins** and
the inner one is silently replaced — no error, no warning, no failing test.

`onSlotReleased` is implemented by `MobileMixin` (clearing `engagedMode` for
passthrough conveyances) and by `PosedMixin` (forgetting which host's
posture slot a body was resting in). `Mobile` is composed in `Character`,
`Posed` in `Creature`, so Mobile is outside and Posed's witness never fired:
standing up left a sleeper recorded as still occupying the bed, and they
would have gone on earning that bed's `restQuality` across the offline gap
from a bed they were not in.

### BAD (replaces whatever the inner layers wanted)

```typescript
public onSlotReleased(host: Stuff & Slotted, slotName: string): void {
  const mode = this.getEngagedMode();
  if (mode?.getPassthrough()) this.setEngagedMode(null);
}
```

### GOOD (do your job, but let the chain run first)

```typescript
public onSlotReleased(host: Stuff & Slotted, slotName: string): void {
  const parent = (Base.prototype as { onSlotReleased?: (h: Stuff & Slotted, s: string) => void })
    .onSlotReleased;
  if (typeof parent === 'function') parent.call(this, host, slotName);
  // ...then this layer's own concern
}
```

**How to spot it before it ships:** grep the witness name across `lib/`
before implementing one. More than one hit in a single composition is the
bug. The framework's own override hooks already carry this contract — a
subclass `onDestruct` calls `super.onDestruct()` — and the optional-witness
seams deserve the same reflex even though nothing enforces it.

The general rule: **an optional witness is a shared channel, not a slot you
own.** Write to it as though somebody else already has.

## Deriving a CLASS path by concatenating a TEMPLATE prefix

**Don't:**

```ts
const ADDRESS_PREFIX = TemplatePathPrefixes.address; // '<root>/idea/Locality/'
const LOCALITY_CLASS = `${ADDRESS_PREFIX}Locality`;  // ✗
// …and its cousin, filtering rows on the class's DIRECTORY:
if (!tpl.class.startsWith('/stuff/idea/material/')) continue; // ✗
```

**Do:** name the class outright.

```ts
const LOCALITY_CLASS = '/platform/idea/Locality';
```

A template path and a module path are different namespaces that
happen to look alike. They coincide only while a class and its
template family share a directory — and when that stops being true,
the derivation keeps producing a *plausible* string that names
nothing.

**It fails silently, which is what makes it worth a rule.** Both live
instances behaved this way: `AddressRegistry` computed
`…/Locality/Locality`, no template carried that class, the coverage
trie stayed empty, and every address quietly resolved to its fallback
("a Teleport Authority terminal" instead of "Terminus").
`MaterialLogic.boot` filtered on the class's directory, so flattening
those classes dropped every material at boot. Neither threw. Neither
was caught by 7,600 unit tests; both were found by driving the game.

The lint can't see this one — `lint:gates` checks gate strings and
`lint:instanceable` checks what templates *declare*, but a
concatenated constant is neither. Grep for `TemplatePathPrefixes.`
concatenation and for `class.startsWith(` when you move classes.

Corollary: when code genuinely *needs* a set of classes to share a
directory (as `MaterialLogic` does), that directory is **load-bearing**
and belongs in the placement rule, not in a reviewer's memory. See
`obj/material/` in CLAUDE.md § Instanceable Lives in `obj/`.

---

## An edit prompt that opens EMPTY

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

## Naming a referent's KIND at an emitter that cannot know it

`<player>` asserts a real human is behind a figure; `<npc>` asserts
none is; `<thing>` asserts it is not a person at all. All three are
identity claims the composer makes **on the server's authority** — and
an ordinary emitter holds a `giver` or a `target` and has no way to
answer.

Worse, the answer is **not constant per object**. A disguised player is
a player to one viewer and a hooded stranger to another, and
player-ness is the single fact a disguise exists to hide.

`Mml.actor` is the face for this: the emitter says *a person acting*
and stops; `target.kindFor(viewer)` resolves
`player | npc | thing` at `toString(viewer)`, beside the naming step,
because it is the same question asked about kind instead of name.

⚠ **Any list of "what is here" is included**, and this is the half that
gets missed: room contents hold people. `look` splits organisms out to
the occupant formatter and so is already right; the **sense** verbs do
not. Surface-resting lists (someone sits on a stool) and search results
(what a search turns up is very often a hiding person) are the same.
Only a definitionally-object list — inventory — stays `Mml.thing`.

### BAD

```ts
// The emitter guessing. Wrong for every NPC that runs a command,
// and it OUTS a disguised player to the room.
MessageApi.scene(giver).toPeers(
  Mml.compose`${Mml.player(giver)} takes ${Mml.thing(item)}.`
).send();

// A contents run that renders Dave `<thing>`.
const list = Mml.list(topLevel.map((item) => Mml.thing(item)));
```

### GOOD

```ts
MessageApi.scene(giver).toPeers(
  Mml.compose`${Mml.actor(giver)} takes ${Mml.thing(item)}.`
).send();

// Resolves per item: people get player/npc, objects still get thing.
const list = Mml.list(topLevel.map((item) => Mml.actor(item)));
```

Reach for `Mml.player` / `npc` / `thing` **only where the emitter knows
something the world does not** — the puppeteer behind a possessed
corpse, an illusion that should read as a person. Those are the cases
the framework must not guess at, and they stay explicit.

⚠ The same shape had been wrong for years and was invisible: it was
`<item>` vs `<name>`, two tags that asserted nothing, so two emitters
could disagree about the same object in the same room and nobody could
tell. **Giving a tag meaning is what makes its misuse findable** — the
divergence surfaced within minutes of a live drive once the tags said
something.

---

## A display surface reading a ledger's neutral-zero accessor

**Don't** render a figure from a read that collapses *measured and found
neutral* into *never measured*. A `?? 0` at the bottom of a cached read
is right for the caller about to do arithmetic and a fabricated answer
for the caller about to show the number.

### BAD

```ts
// Avatar's `renown` subscribable field.
read: (stuff, viewer) => {
  const key = standingSubject(stuff, viewer);
  if (!key) return undefined;
  // `renownOf` ends in `cached().get(key) ?? 0`, so a character whose
  // standing was NEVER COMPUTED is indistinguishable on the wire from
  // one measured at exactly zero. The client shows a confident `0`
  // for a figure nobody ever derived.
  return { value: RenownApi.renownOf(key) };
},
```

### GOOD

```ts
read: (stuff, viewer) => {
  const key = standingSubject(stuff, viewer);
  if (!key) return undefined;
  const value = RenownApi.measuredRenownOf(key);
  // `undefined` -> `projectFields` omits the key entirely, and the
  // client renders the honest not-measured state with a reason. A
  // `{value: 0}` that DOES arrive now genuinely means zero.
  if (value === undefined) return undefined;
  return { value };
},
```

**The rule: the scoring read and the display read are two methods.**
`renownOf` for arithmetic (a missing scope contributing nothing really
is zero); `measuredRenownOf` for anything a player will look at.

⭐ **Add the absence-preserving companion; do not change the existing
accessor.** All five of `renownOf`'s callers genuinely want a number
(`Band.fromScalar`, a `Math.max(0, …)` clamp, a report), so pushing the
`undefined` outward would only reproduce the same `?? 0` collapse in
each of them, further from the data. The companion is additive and the
existing contract is untouched.

⚠ The tell that this is worth fixing at the source rather than at the
consumer: **the information already exists and is being discarded one
line before it leaves.** `DerivedStandingCache.get()` returns
`undefined` on a miss and every other folded figure honours that —
`projectFields` omits an `undefined` field precisely so a client shows
*no value* rather than a zero. A consumer-side policy ("render 0 as
empty") would have been picking which of two meanings to be wrong
about, and would have made a genuinely-zero standing unrenderable
forever.

Generalizes past renown: any `cached().get(k) ?? <neutral>` accessor
with a display consumer wants the same split. See
[renown.md](./subsystems/renown.md) and
[mql-subscription.md](./subsystems/mql-subscription.md) § Ledger-derived
fields.

## An optional figure interpolated into player-visible prose

**Don't** widen a display field to optional and leave a template
literal reading it. `${undefined}` is the string `"undefined"`, and
TypeScript raises nothing — interpolation accepts every type by design.
The absence you were careful to preserve at the source becomes a word
in the player's output, at the exact seam that was supposed to protect
them from it.

### BAD

```ts
// `ProfileDigest.influence.make` had just been widened to `make?`,
// because Make is account-level and an unresolvable account yields no
// figure. Every read site was checked. This one type-checks anyway.
lines.push(
  Mml.escape(
    `Play: ${d.influence.play} · Make: ${d.influence.make} · Renown: ${
      d.renown ?? 'dormant'
    }`
  )
);
// Player sees: "Play: rising · Make: undefined · Renown: dormant"
```

### GOOD

```ts
// Build the segments, drop the absent one, then join. An absent figure
// omits its whole segment — it never becomes a word.
const parts = [
  `Play: ${d.influence.play}`,
  ...(d.influence.make ? [`Make: ${d.influence.make}`] : []),
  `Renown: ${d.renown ?? 'dormant'}`,
];
lines.push(Mml.escape(parts.join(' · ')));
```

**The rule: an optional in prose is a segment, not a slot.** A
`?? 'unknown'` default is the *other* wrong answer for a figure — it
states a measurement that was never taken. Either omit the segment, or
say in words why it is absent (`StandingController` does the latter,
because a verb the player explicitly asked for should not silently
answer less than it was asked).

⚠ **The tell that this class of bug is coming: you widened a type and
the compiler said nothing.** Narrowing a type surfaces every consumer;
widening one to optional surfaces only the consumers that *destructure
or compare*. String interpolation, `String()`, logging and JSX children
all accept `undefined` silently. After widening a display field, grep
its name for `${` rather than trusting the build.

⭐ Found by **driving the client**, not by the suite: eleven green
tests covered the roll-up and none of them read the rendered line. See
[influence.md](./subsystems/influence.md) § `standingForHost`.

## One fact rendered twice, described twice

**Don't** build a second copy of a string another function already
computes for the same fact. Two renderings of one thing drift, and the
copy is where the drift lands — usually with a state name hardcoded
into it, because the second author knew which case they were looking at.

### BAD

```tsx
// `ariaLabelFor` switches correctly over all three figure states.
const ariaLabel = ariaLabelFor(label, figure);

// ...and then the tooltip is built again, from scratch, for a chip.
// `not wired` is hardcoded, so an `empty` figure — one the server DID
// answer, with nothing — tells every pointer user it has no endpoint.
// `empty` and `unwired` are the two states the unbuilt-state
// convention says must look nothing alike.
const titled =
  variant === 'chip' && figure.state !== 'live'
    ? { title: `${label}: not wired — ${figure.reason}` }
    : {};
```

### GOOD

```tsx
const ariaLabel = ariaLabelFor(label, figure);
// One builder, two sinks. The words may change; the two can no longer
// disagree about which state they are describing.
const titled =
  variant === 'chip' && figure.state !== 'live' ? { title: ariaLabel } : {};
```

**The rule: render once, feed both sinks.** A tooltip, an accessible
name, a log line and a notification body describing the same fact are
one computation with several consumers — never several computations
that currently agree.

⚠ **And test the EQUALITY, not the words.** A test per state on the
first rendering passes while the second one lies, which is exactly what
happened here: `Figure`'s three `aria-label` tests were correct and
nothing read the other attribute. `expect(title).toBe(aria)` is the
assertion that cannot drift; re-asserting the sentence in both places
just adds a third copy to maintain.

⭐ The tell is a **state name inside a template literal** — `not wired`,
`pending`, `failed` — sitting near a function whose whole job is to
name the state. Nobody writes a test for the attribute they forgot
existed, so this class is found by *looking at the rendered surface*,
not by coverage.

Same family as
[§ An optional figure interpolated into player-visible prose](#an-optional-figure-interpolated-into-player-visible-prose):
a value crossing into a string is where the type system stops looking.

## A RELATIVE query backing a subscription about a THING

**Don't** back a long-lived, wake-driven view of a *particular subject*
with a query that re-answers against the asker:

```ts
// WRONG — a card about the room you are in
{ query: 'here', cardinality: 'one', locationDependent: true }
```

**Do** anchor it to the subject's id and re-gate perception on every
re-resolve:

```ts
{ query: '$subject', cardinality: 'one', needsSubject: true }
// → resolveSubjectBound(subjectId, viewer):
//     found = StuffApi.findById(subjectId)
//     return PerceptionApi.perceives(viewer, found) ? [found] : []
```

`here`, `$focus`, `person` and friends are **relative**: they name a
relationship to whoever is asking, not a thing. That is exactly right
for a one-shot read and exactly wrong for anything that re-resolves,
because every wake re-points the answer at the asker's *current*
situation.

⚠⚠ **The failure looks like the feature working.** The card-surface
build shipped a room card on `here`. Walking out of the lounge changed
the lounge's own contents (you left), which woke the card, which
re-answered `here` — the bar. The lounge card silently *became* the bar
card: same instance, same header position, new content, no error and no
envelope out of place. And dropping the `locationDependent` wake did not
fix it, because the subject's own contents were enough to trigger a
re-resolve.

⭐ The tell is a **subscription whose query contains a pronoun**. If the
view is titled after a thing, its query may not be phrased from the
viewer.

⚠ The same trap has a second head one layer up: a **refresh command**
is a relative reference too. A card about Dave's Bar whose refresh
re-issues bare `look` refreshes to wherever you are now. Anything that
re-derives a subject's content must be anchored to that subject — the
query *and* the command.

⚠ And do not reach for an `#<stuffId>` MQL seed to fix it. That seed is
authoring-tier and **ungated**, so the view would answer for anything
whose id the viewer had ever seen on a frame. The id must be resolved
behind the perception gate, every time — a `stuffId` is not a
capability.

See [card-surface.md § Subject-bound subscriptions](./subsystems/card-surface.md)
and [mql-subscription.md](./subsystems/mql-subscription.md).

## A sentinel packed into an existing field

Encoding a new *kind* of value inside a field that already exists —
`Group.owner = 'office:prime-minister'` on a field that had only ever
held a player path or `system` — to avoid touching the collection.

### BAD

```ts
owner: string;                                   // '', a templatePath, 'system', or 'office:<key>'
if (owner.startsWith('office:')) { … }           // every reader re-parses the prefix
```

The Document shape is "unchanged", and that is the whole problem: the
field's meaning now depends on a prefix convention that lives in
readers' heads, the type system says nothing, and the next kind adds a
second prefix. The pack-installer review caught exactly this.

### GOOD

```ts
export type GroupOwner =
  | { kind: 'system' }
  | { kind: 'player'; templatePath: string }
  | { kind: 'office'; office: string };
owner: GroupOwner;
switch (owner.kind) { … }                        // the compiler checks the cases
```

plus a **one-time boot migration** for the rows already stored
(`PersistenceManager.#migrateGroupOwners`, the `domain → content`
idiom) and a `fromStored` upgrade the readers also pass through, so no
row is ever read in the old shape. The precedent is `ParcelOwner`; the
rule is that nothing pre-launch is legacy — model the thing and migrate
the rows. See [grouping.md § The owner](./subsystems/grouping.md#the-owner--a-typed-principal).

## Querying a row by `_id` through `find`

Looking a row up by its id with the generic query surface —
`PersistApi.find(col, { _id: ref })` — instead of `PersistApi.findById`.

### BAD

```ts
const rows = await PersistApi.find(Collections.Channels, { _id: ref });
const channel = rows[0];                         // undefined against real Mongo
```

A stored `_id` is an `ObjectId`; the `ref` a row carries is its string.
A `{ _id: '…' }` equality query matches **nothing** in Mongo, while every
in-memory test harness that compares `r._id === v` matches happily — so
the suite is green and the live server mints a duplicate (the wave-2
drive: a second `Chat` channel, `E11000`, the platform pack failed).

### GOOD

```ts
const channel = await PersistApi.findById(Collections.Channels, ref);
```

`findById` is the one path that converts the id. The rule generalizes:
a harness that fakes the driver proves the *logic*, never the *driver*
— a query shape only Mongo can refuse is a query shape the drive has to
exercise. See [content-packs.md](./subsystems/content-packs.md) (the
subject kind) and the memory note on the pack harness.

## A controller rebuilding the binder's pool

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
of them. See [perception.md](./subsystems/perception.md) § *`canReach`*.

## A movement veto where you mean "a person can't pick that up"

**Don't** stop an object being carried off by overriding `canMove` —
the pre-move veto that fires inside `ContainmentApi.move`. **Do** mark
it `fixedInPlace` and let the verb that models *a person taking a thing*
refuse.

```ts
// WRONG — the lowest-level veto in the system, standing in for a
// capability test. It fires inside the chokepoint that a remodel, a
// `place`, a room rebuild and an author rearranging scenery all use, so
// it says the move is IMPOSSIBLE rather than that this actor may not
// make it. It also takes no actor, so it could not tell the difference
// even if it wanted to. And it is class-level: a screen standing on a
// counter is the same class, and this can never say so.
canMove(to: (Stuff & Container) | null): VetoResult {
  if (to === null || to instanceof Location) return { ok: true };
  return { ok: false, reason: 'mounted' };
}

// RIGHT — a persistent, authorable fact about THIS object, read by the
// verb that models taking. `get` refuses; everything else still moves it.
this.fixedInPlace = true;   // or the row authors it
```

The general shape: **a veto at a chokepoint answers "can this happen at
all"; a capability test on a verb answers "may this actor do it".**
Reaching for the first when you mean the second is easy, because the
chokepoint is the one place you are certain every path goes through —
which is exactly why a policy planted there catches every path that
isn't a player.

Mounted is not immovable. The tell is a veto whose reason is a *fact
about the object* (`'mounted'`, `'bolted down'`, `'too heavy'`) rather
than about the operation: a fact about the object is state, and state
belongs in a field the row can author. A retired wall-screen class's `canMove` was the tree's
only production override, found in the libations review; `canMove` now
has no production users and stays for genuine class invariants. See
[spatial.md](./subsystems/spatial.md) § *`canMove` is a class invariant*.

Structural invariants are the case that *does* belong at the chokepoint
— an attached `Adornment` throws rather than sliding into a container's
`getContents()`, because it lives in the host's `getFixtures()` tier and
the move would corrupt two-tier bookkeeping. That is the data model
refusing to be made inconsistent, not a policy about who may act.

## Two records of one fact — a second place to declare verb affordances

**Don't** add a second mechanism for something the class ancestry
already records, however convenient the new one is at the call site.
**Do** put the fact in one place and pay whatever that costs.

```yaml
// WRONG — a row naming verbs, because `commandContributions` is a class
// static and this was the only way a ROW could hang a verb on an object.
capabilities:
  - kind: shaker
    verbs: [pour, stir, strain, garnish, serve, mix]
    placement: reachable
```

```ts
// RIGHT — one record: the class of the thing that performs the act.
export default class Strainer extends Tool {
  static commandContributions: CommandContributions = {
    environment: [STRAIN], peers: [STRAIN],
  };
}
```

Four things go wrong, and they generalize past verbs:

1. **No rule for choosing.** An author had two ways to hang a verb and
   the applicable one depended on whether the object happened to compose
   `ToolMixin`.
2. **A second vocabulary for a subset.** `placement: reachable | carried`
   renamed a slice of `environment` / `peers` / `self` / `inventory`, and
   could not express the last two at all. A shorthand that cannot say
   everything the thing it abbreviates can say is a fork.
3. **It drifted, the way duplicated facts do.** The shaker and the mixing
   glass carried the *identical* six-verb list — the bar's verb set, not
   the shaker's, with `garnish` and `serve` on a shaking vessel — because
   they were the two rows with a `capabilities` block to hang a list on.
   The stations that host the work afforded nothing.
4. **Consumers reason about the single record.** The client makes
   assumptions about how verbs are afforded; a verb set varying with
   authored data it cannot see is one it cannot reason about.

⭐ The tell that the grouping was never real: `capabilities[].verbs` was
**read in exactly one place**, where it was translated into
`CommandContributions`. Nothing ever asked which verbs the *shaker*
capability conferred. A field whose only consumer is its own translation
layer is a second representation, not a feature.

**Afford statically, decline diegetically.** The conditional cases a
dynamic seam serves are the controller's job: a broken anvil keeps
affording `hammer` and declines on the capability; every Behaved NPC
affords `talk` and `TalkController` says *"has nothing to say"*. Trying
and being told is discoverable; an absent verb teaches nothing.

**The price is a class per instrument, and it is the right price** — an
instrument that performs a distinct working is a distinct kind of thing,
and a capability pack ships classes anyway. Rows keep what genuinely
varies per instance (rate, control, technique, material, mass); the
sewing kit and the sewing machine differ in `rate`/`control` and afford
identically, which is exactly the line. It also closes a cross-pack leak
for free: a pack's classes name only that pack's views, so the kernel
can never name a trade's verb. See
[command-routing.md](./subsystems/command-routing.md) § *There is ONE
record of verb affordances*.

## A room fixture contributing in the `environment` bucket

**Don't** put a fixture's verb in `environment` and assume people in the
room get it. **Do** use `peers` for sideways, `environment` for outward.

```ts
// WRONG — a wash basin. `environment` grants OUTWARD, to the containers
// ABOVE this thing: the rule that makes a rock in a bag in your pack
// still hand you `throw`. A basin stands in the room as the player's
// SIBLING, and nobody carries a basin — so this reaches NOBODY.
static commandContributions = {
  environment: ['platform/cmd/crafting/wash.yaml'],
};

// RIGHT — sideways, to everyone sharing the room with it.
static commandContributions = { peers: ['platform/cmd/crafting/wash.yaml'] };
```

The buckets are directional and the names do not say so loudly enough:

| bucket | direction | typical host |
|---|---|---|
| `self` | to the holder itself | a mixin on the actor |
| `inventory` | INWARD, to everything the host contains | a pack affording `rummage` |
| `environment` | OUTWARD, to every container above | a **carried** thing |
| `peers` | SIDEWAYS, across the room | a **fixture** |

⚠ `environment` on a fixture is silently dead: no error, no warning, the
verb simply never appears. `wash` shipped that way at the bar basin, the
water tap, the dorm tap and the standpipe, and **every controller test
passed the whole time** — they call the controller directly. *Affordance
is wiring; a controller test proves the controller.* Assert that a
person standing where the thing is can actually see the verb.

The tell, if you are auditing: an `environment`-only contributor that is
not a carried thing. In this tree the other four (`Wieldable`,
`PaymentCard`, `WateringCan`, the Whistle) are all carried, which is
what the bucket is for.

## A registry caching a fact its members already hold

**Don't** stand up a registry so a rare consumer can avoid deriving a
set. **Do** ask the objects, and use MQL when the question is "which
things in the world".

```ts
// WRONG — hosts enroll on one setter, withdraw on destruct, forever.
PersistableRegistry.enroll(this);
…
for (const stuff of PersistableRegistry.hosts()) {
  if (!MixinApi.isPersistable(stuff)) continue;      // re-derived
  if (stuff.getPersistenceKey() === null) continue;  // re-derived
  …                                                  // (hosts() also filters isDestroyed)
}

// RIGHT — a predicate on the thing, and the sanctioned world search.
const hosts = MqlApi.resolveMany('world:[mixin.PersistableMixin]', {
  commandGiver: null, scope: 'world',
}).stuff;
for (const stuff of hosts) if (stuff.capturesAtShutdown()) …
```

⭐ **The tell: the reader revalidates everything the cache caches.** If
every membership fact has to be re-checked on read, the registry stored
nothing — and it still costs a write on every mutation that could change
membership, plus an explicit withdrawal a future caller can forget, plus
staleness on hot reload.

Weigh maintenance against reads. This one was maintained on every
`setPersistenceKey` and every destruct, for the whole life of the
process, so that **one sweep at process exit** could skip a walk. That is
the wrong side of the trade even before the correctness costs.

The legitimate cases are the opposite shape: `byId` and `byTemplatePath`
answer questions asked constantly and answer them O(1), and neither is
derivable from an object by asking it. **Membership that IS derivable
from the members should be derived.** Where the subscriber is not an
object at all — a subsystem contributing a closure — there is nobody to
ask and enrollment is the only shape; that is the distinction, not
convenience. See
[persistence.md](./subsystems/persistence.md) § *`captureHostOf`* and
the lifecycle-signals slate.

## Unwrapping the first hop of a proxy walk and not the rest

**Don't** unwrap the object you start from and then walk on through
whatever its getters hand back. **Do** unwrap at every hop.

```ts
// WRONG — `getContainer()` RETURNS a proxy, so only hop one is raw.
let node = MixinApi.isContainable(raw) ? raw.getContainer() : null;
while (node) { …; node = node.getContainer(); }   // gated, and it TOUCHES

// RIGHT
const up = (s) => {
  if (!MixinApi.isContainable(s)) return null;
  const next = s.getContainer();
  return next ? ProxyApi.unwrap(next) : null;
};
```

Both halves of the reason matter, and the correctness one is easy to
miss because nothing breaks loudly:

- **It defeats what the unwrap was for.** The residency sweeps unwrap
  precisely so enumeration never counts as a touch. A walk that
  re-proxies at hop two touches every ancestor in the world, so the
  cold tail the eviction sweep looks for can never go cold.
- **It is expensive.** Every proxied call runs the security gate, and
  the gate captures a JS stack.

⭐ The live evidence: `ResidencyLogic.isInPresentRoom` ran this walk for
every object in the world on every reset sweep, and **five of five
`Debugger.pause` samples** landed in it while the server sat pinned at a
core. It was player-triggered — the function early-returns on an empty
`presentRooms`, so the cliff arrives with the first login.

⚠ Two lessons about MEASURING, not just fixing:

1. **A sampling profile named the wrong function.** Its inclusive-time
   attribution pointed at a verb controller that happened to be running
   in the window. Repeated `Debugger.pause` on the live process named
   the real steady state, unanimously. When a profile and a pause
   disagree, the pause is the one holding the actual stack.
2. **The site that chooses raw owns the framework's guards.** Reading
   raw skips the proxy's `ref: 'instance'` self-heal, so the walk needs
   its own `isDestroyed()` break — and a `seen` set, because nothing
   else is left to stop a corrupted cycle.

See [residency.md](./subsystems/residency.md) § *Walk RAW all the way
up*.

## Proving per call what is fixed per call site

`ExecutionContextApi.run` proved, by walking the stack, that its caller
was framework code — on every call. The fact cannot change between
calls: the call site is in a file, and the file is either allowlisted or
it is not. Measured at **88% of the call-security gate**, and the gate
was 2000x a raw method call.

The shape to reach for is a **capability taken once**: the same proof
gates the claim, and what it yields is the raw operation, held by the
one call site that proved it.

### BAD

```ts
// Every dispatch in the engine: new Error(), CallSite capture, regex.
public static run<T>(caller, target, method, opts, fn): T {
  _assertFrameMutatorAllowed('run');   // ← the stack walk
  …
}
```

### GOOD

```ts
// execution-context.ts — the proof still gates the claim.
public static claimFramePush(): FramePush {
  _assertFrameMutatorAllowed('claimFramePush');
  return _pushFrame;                    // module-private closure
}

// security.ts — claimed lazily at first use, then kept.
static #framePush: FramePush | null = null;
static #pushFrame(): FramePush {
  return (SecurityApi.#framePush ??= ExecutionContextApi.claimFramePush());
}
```

Applies to any per-call proof of a per-site fact: caller identity,
module provenance, "am I inside a test". It does **not** apply to proofs
of things that genuinely vary per call — who the *actor* is, what the
receiver holds, whether a scope is in effect.

## A gate that gates its own collaborators

The security gate's first act was `ShadowApi._consumeBypass()` and its
last `_shadowsFor()`. Both are statics on a decorated Api class, so each
resolved a policy, read the current target and pushed a call frame —
**twice, before the gate could decide anything about the call it was
there to gate.** Neither buys anything: both are `@internal` helpers
under the Public fallback, and nothing anywhere reads a
`ShadowApi._shadowsFor` frame.

The framework paying its own toll is not defence in depth; it is the
toll booth queueing for itself.

### BAD

```ts
static #securityGate = (ctx, next) => {
  if (SecurityApi.#shadowApi?._consumeBypass()) return next();  // gated static
  …
  const shadows = shadowApi?._shadowsFor(ctx.proxy, ctx.prop);  // gated static
```

### GOOD

```ts
// shadow.ts — captured in the one window where these are still the
// functions and not the wrappers.
const GATE_ENTRIES = {
  consumeBypass: ShadowApi._consumeBypass.bind(ShadowApi),
  shadowsFor: ShadowApi._shadowsFor.bind(ShadowApi),
};
SecurityApi.decorateApiClass(ShadowApi);
```

⚠ Narrow it to the methods the gate calls **per dispatch**. The rare
collaborators (`_withDispatch`, `_invokeOnShadow` — only when a shadow
is actually attached) stay gated: they are the ones a frame is worth
having. And never expose the unwrapped original *on the wrapper* — that
would un-gate every Api in the engine, not just these two.

## A closure declared inside a function that runs millions of times

```ts
const deny = (): never => { throw new SecurityError(…); };
```

reads better than a hoisted method, and on a hot path it is an
allocation per call for something used on almost none of them. Under the
`tsx`/esbuild runtime the server actually runs on it is worse than an
allocation: `keepNames` wraps every function expression in
`__name(fn, "…")`, which is an `Object.defineProperty`. A profile put
`__name` plus its native setter at **27% of the security gate**.

Hoist the closure to a static method taking what it closed over. And
look for the degenerate case: `run(…, () => next())` allocates a
function whose whole body is to call the function it was handed — pass
`next`.

### GOOD

```ts
if (!allowed) SecurityApi.#deny(ctx, policy);
return SecurityApi.#pushFrame()(caller, ctx.proxy, ctx.prop, undefined, next);
```

## A benchmark run from the top of an empty stack

`ExecutionContextApi.run` pushed a frame with `[...parent, frame]` — an
O(depth) copy. The microbenchmark could not see it, because a
microbenchmark calls from depth 0 and play runs dozens of frames down.
The cost **doubled** between depth 0 and depth 200, and the fix (a
linked list — one allocation per push whatever the depth) made it flat.

Any bench of a call that nests must sweep the nesting. `bench-gate` does.

Its two siblings, both of which cost real time here:

- **A busy machine invents wins and regressions.** A change measured
  8.7 µs against a 4.5 µs baseline — a 2x regression — because a vitest
  run had the other seven cores. `bench-suite` and `bench-gate` both
  refuse to report on a loaded box.
- **An attached debugger changes what you are measuring.** VS Code's
  auto-attach rides in `NODE_OPTIONS`, and an attached inspector makes
  stack capture ~1.6x dearer. Run benches with
  `env -u NODE_OPTIONS -u VSCODE_INSPECTOR_OPTIONS`.

## Reading a template row from the database per clone

`StuffApi.clone` → `Template.findByPath` → `PersistApi.find` goes to
Mongo **every time**, and the hydration cascade recurses through `clone`
for `hydratorClass` and `props:`. Against Atlas at a measured 33 ms
round trip (⚠ `hydratorClass` retired 2026-10-01 — the cascade recurses
for the `TemplateApplier` and `props:` now; the shape of the cost is
unchanged), one shipped item costs about **13 serialized trips —
448 ms** — and the boot spawn sweep clones 341 of them, one after
another, for **152 seconds of a 5.7-minute boot**. A CPU profile of that
boot is **76% idle**: it is not computing, it is waiting.

✅ **Fixed 2026-08-31** — and the reasoning that had filed it was the
antipattern. It was filed as *"a real design conversation: the
invalidation points (CMS save, pack install, go-live,
`restoreFromTemplate`, hot reload) all exist as chokepoints, but
enumerating them all is the work."*

⭐ **You never enumerate them. Put the cache where the writes already
funnel, not where the reads are.** Every write to every collection
lands in `persistSave` / `persistDelete` / `deleteMany` on
`PersistenceManager`, so a cache living *on that object* updates at the
same chokepoint that writes: no list to keep in sync, and a new writer
cannot forget. Caching in `Template` — next to the hot read, which is
where the instinct points — is what would have required naming all five.

The second half was a number nobody had checked. The collection those
~7 500 reads were hammering is **991 rows and 579 KB**, so it is held
*whole* — which makes a **miss an answer**: `resolveZoneForPath` walks
every ancestor of a template path and most of those rows do not exist,
so each was a round trip to learn nothing. See
[persistence.md § The resident `content` cache](./subsystems/persistence.md).

Warm boot 270 s → 35 s; fresh boot 5.7 min → 109 s.

**The general form:** before optimising a slow phase, check whether it
is *busy* or *waiting*. An idle-dominated profile means round trips, and
no amount of per-call work removes a round trip.

**And a profiler is the wrong instrument for a waiting process** — it
reports where CPU went, and there is a query trace at the persistence
chokepoint (`SAXONBERG_QUERY_TRACE=1`) for where the wall clock went.

## Two things in one room answering to one word

`look rail` at Dave's Bar returned the bar STOOLS. `look tap` returned
the neon signs. In both cases the room card's own button — labelled "the
back-bar", labelled "a beer tap" — sent the command that produced
something else.

⭐ **Keywords are human-usable tokens for a command-line interpreter, and
a word three fixtures claim is not a token — it is a prompt generator.**
Five fixtures in one small room were fighting over `bar`, `rail`,
`shelf`, `taps` and `handle`, which are exactly the words a drinker
types. Measured before the cut:

```
look tap   -> 3 matches: a beer tap, a water tap, the bar
look rail  -> 3 matches: the back-bar, the well, the bar
```

### The rule: one word, one owner — and the owner is what the build calls it

`rail` is the back-bar because that is what `house stock` reports, what
the restocks beat shelves onto, and what the room's own prose means by
"the rail is stocked by BUYING". Pick the owner from the language the
rest of the system already uses, not from what reads nicely on the row.

### The corollary: the object owns DOING, the detail owns LOOKING

A room detail and a real object often describe the same thing — the bar
counter is an object AND a `slab` detail; the teller counter is an object
AND part of the `vault` detail. Both claimed `counter` / `till` /
`grille`.

Split them by what the word is *for*: the object keeps the words you act
with (`bar`, `counter`, `till`), the detail keeps the words you look
closely with (`slab`, `woodwork`, `scars`, `sunrise`).

### ⚠⚠ Matching is SUBSTRING containment, so a keyword claims every word inside it

`scope-walk.ts` scores with `keywords.some(kw => kw.includes(query))`.
Not equality, not prefix. So:

- `speed-rail` answers to `rail` — and so does `speedrail`. Removing the
  hyphen fixes nothing; the string has to stop containing the word.
- `back-bar` answers to `bar`. `ice-bin` answers to `ice` and `bin`.
  `wash-basin` answers to `wash`.
- ⚠ And the nonsense case, found in the shipped bar: **`look ice` matches
  the JUICER**, because "ju-*ice*-r" contains it. So does
  `juice-bottle`. No content edit can fix that one — it is the matcher's
  rule, and it is worth revisiting (a prefix match would keep `juic` →
  juicer while dropping `ice` → juicer).

### What to leave alone

Multiplicity is not collision. Twelve coupes all answering `coupe` is the
glass pool working, and the disambiguation prompt is the correct answer
to "which one". Likewise a station hall with a departures board and a job
board: two real boards, one honest question.

### Finding them

A sweep over every room's `details` keywords against the keywords of the
rows its `props`/`adornments` name, comparing by substring, found
every instance in the shipped world in one pass. ⚠ It only sees the YAML
half — a class that sets its keywords in a constructor (`Tap.ts`) is
invisible to it, which is an argument for a real lint rather than a
one-off script.

## `Api.boot()` — an Operator Act on the Consumer Surface

Apis are the surface content developers consume (`callable == visible
== cared-about`); `boot()` is a run-once operator act. Homing a roster
warm on an Api pollutes the author docs and grows a hand-ordered
`await XApi.boot()` sequencer in AppBootstrap. The root cause is that
the template-less `*Logic` tier cannot self-warm — so home the warm on
something TEMPLATE-BACKED instead.

### BAD (the warm on the consumer surface + a sequencer line)

```ts
// api/ferment.ts
public static boot(): Promise<number> { return logic().boot(); }
// backend/AppBootstrap.ts
await FermentApi.boot();
```

### GOOD (a self-warming catalogue, eager via the boot manifest)

```ts
// platform/idea/MaturationProfileCatalogue.ts
public override async onCreate(): Promise<void> { await this.warm(); }
```

```yaml
# packages/content/platform/pack.yaml
- { template: /platform/idea/MaturationProfileCatalogue, role: sync-read, reason: "…" }
```

Decided 2026-09-01 (the fermentation MR review). The surviving
`Api.boot()` family (Material, Condition, WorldClock, Renown, Record)
is slated for the same conversion:
[api-boot-retirement-slate](./slates/builds/api-boot-retirement-slate.md).
Never add a new one.

### ⚠⚠ And the sibling failure: a roster warmed by an ENUMERATED boot list

A catalogue is the good shape. Naming **one row** of a roster in a
`boot:` manifest and calling it done is the bad one, and it is the same
*reference-Ideas-inert-at-boot* failure wearing a fix.

`base-library/pack.yaml` boots `/stuff/idea/biome/universe` alone, with
the note that it *"was never cloned by anything … so `analyze power
<thing>` threw 'root universe biome is not loaded' in every fresh
world."* That fixed the ROOT biome and left **every other biome cold** —
so `Atmospheric.getBiome()` (a registry read) answered `null` for every
room in the game, `isSkyExposed` returned its documented
false-when-nothing-resolves, and the ground build's drive read *"It is
oak, laid as boards"* in a wood, a concrete apron and a mine adit.
⭐ Found 2026-09-24, by driving; `BiomeCatalogue` was the conversion,
and load-on-use round two (2026-11-11) went further — the catalogue is
deleted and a biome loads as its place's constituent.

**The rule:** if a roster is read by path at runtime, make every row
reachable — load it with whatever cites it (a constituent field) or, for
a read that asks for every row, derive the roster by class over a path
infix, never a list somebody has to remember to extend. The material
roster (async `MaterialApi.all()` / `findByTag()`) is the exemplar: it
selects every root's subtree and filters on the class, so a pack shipping
its own row is found with nothing to edit.

---

## A self-referential DETAIL that shadows its own object

A `Detailed` host authoring a detail whose id is the host's own name —
`floor` on a Floor, `door` on a Door — makes the detail win the MQL
resolve, and **a detail's description renders without the host's
`markupAugmenters`**. Everything the host derives about itself
disappears at exactly the spot a player looks for it.

### BAD

```yaml
class: /platform/thing/Floor
data:
  keywords: [floor, ground]
  details:
    floor:                       # ⚠ the host is already called `floor`
      description: A featureless plain floor.
```

`look floor` binds the DETAIL. The floor's own derived sentence — *"It
is granite, set as paving."* — is never rendered.

### GOOD

```yaml
data:
  keywords: [floor, ground]      # the OBJECT answers to its own name
  details:
    track:                       # a real sub-feature, which is what details are FOR
      description: A pale diagonal worn across the flags.
```

⭐ The self-detail was a workaround from when a floor was not addressable
by its own name; the class-level keyword union retired the need for it
and left it actively harmful. Found 2026-09-24 by the ground build's
drive, and gated by `lint:ground` clause (f).

---

## A completion that calls back into its controller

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

## Moving a whole VERB to a pack when only the network is the pack's

The pack cut asks *what is content?* — and a verb that only a pack's
content can service looks like an easy answer. It usually is. The trap is
a verb with **several forks, only some of which the pack services**.

### BAD

```
packages/content/tpa/src/idea/cmd/movement/TeleportController.ts
packages/content/tpa/content/system/tpa/cmd/movement/teleport.yaml
```

`teleport` had four forks. Two were the *network's* (the departures
board, the fare-and-clearance ride). Two were the **kernel's**: free
movement inside an extent you hold authorial title over, and the anchored
spell any caster can pay for. Moving the file moved all four — so on a
platform-only boot nobody could teleport at all, including the people
whose entitlement had nothing to do with the Teleport Authority. *You
must not need the TPA to teleport.*

⭐ **The tell is a kernel file naming a pack path.** `AuthorMixin` was
left contributing `system/tpa/cmd/movement/teleport.yaml` — a kernel
mixin pointing at a view that does not exist unless a pack is installed.
`lint:gates` does not catch it (a view path is not a gate string) and
nothing else did either; the shipped kernel simply lost a capability. If
the kernel has to name your pack to keep working, the cut is wrong.

### GOOD (the verb stays; the pack answers a declared shape)

```ts
// lib/travel/TravelNode.ts — the kernel declares what it will talk to
export interface TravelNode {
  renderDepartures(viewer: Stuff & Sensor): Promise<string>;
  ride(traveller: Stuff, spec: TravelRideSpec): Promise<TravelRideOutcome>;
}
```

The verb keeps the forks that are the kernel's and delegates the two that
are the network's to whatever answers `TravelNode` — found structurally
by the verb itself, so neither side imports the other. A refusal of
`route-not-found` **falls through** to the spell: a terminal is a
convenience, not a permission.

⭐⭐ **The test: delete the pack and the verb must still do something
CORRECT**, not merely fail politely. If it must, the *capability* is the
kernel's and only an *implementation* is the pack's. When the capability
itself is the pack's — `hew`, `smelt`, `garnish` — the verb goes with it,
and that remains the ordinary case.

Decided 2026-09-03 (the TPA reform sweep), after the build shipped the
wrong cut and it was caught in review. See
[content-packs.md](./subsystems/content-packs.md) § How a kernel VERB
reaches pack behaviour.

---

## A pack subclass for a field the kernel already models

A pack **cannot add a field to a kernel class**, and the failure is
silent: `fieldMeta` is what the Hydrator reflects through, so an
undeclared key in `data:` is discarded and the object comes up as though
the author had written nothing. The reflex is to ship a subclass.

### BAD

```ts
// trade-mining/src/idea/MineZone.ts — a CartesianZone that carries `deposit`
export default class MineZone extends CartesianZone { /* one field */ }
```

That works, and then the zone covering a whole TOWN has to be classed
`MineZone` — asserting *this town is a mine*, when Rejection is the town,
the Ferrow is the orebody and the diggings are the workings on it.

### GOOD (a kernel field holding an opaque citation)

```ts
// lib/zone/SpatialZone.ts
static fieldMeta = { /* … */ deposit: { persistent: true, authorable: true } };
```

⭐ **Ask what the field is a fact ABOUT.** A deposit is a property of the
ground, exactly as `elevation` is; the kernel carries the citation string
and never interprets it, so it never imports the pack — the same contract
`Locality._reach` uses for a watercourse. Ship the subclass only when the
CLASS is genuinely yours.

Decided 2026-09-02 (the metal chain sweep), after `build/water` settled
the same shape twice.

---

## A cartesian location that authors no `coords`

`Location.setCoords` is the **only** path by which an authored
row joins a zone. A cartesian row with no `coords:` is therefore not
sitting at the origin — **it is in no grid at all**, and it silently
inherits nothing a zone carries: no `address` and so no Locality, no
`atmosphere.*` override, no celestial profile, no `stocks`, no `deposit`.

Nothing throws. Nothing logs. Sixteen rooms shipped that way — every
trade floor in the repo — and all of them read as fine, because nothing
they had lost had been asked for yet.

> **Every location plots on some coordinate system.** The only exemption
> is a position a warren or floorplan assigns at runtime.

⚠ And the fix is a zone, never fewer coords. An earlier revision of
`lint:locations`' own failure message advised *"delete the coords rather
than inventing a zone for one room"*; that advice was taken and it was
backwards — deleting them does not unbreak the room, it un-houses it.

Enforced by `pnpm lint:locations` (`unplottedLocations`), whose exemption
list is the two rosters a reviewer already reads.

## A subject-first Api static for a verb the object could carry

The Api OO sweep's doctrine: **a verb whose first parameter is the one
Stuff it acts on belongs ON that Stuff** — `item.stampChattel(owner)`,
`combatant.queueGambit(key)`, `viewer.composeRosterRow(target)` — with
the implementation forwarding into the subsystem's logic singleton (the
host object is a *face*, exactly as the Api facade is). The Api keeps
only the four mandates: **key/string-keyed resolvers**, **lifecycle**
(create/destroy/mint), **wire/boundary plumbing**, and **cross-object
orchestration** (two-subject transfers, nullable-principal checks,
subject-neutral geometry).

### BAD

```ts
FooApi.frobnicate(host, arg);   // subject-first static
```

### GOOD

```ts
host.frobnicate(arg);           // the verb rides the object;
                                // the mixin forwards into FooLogic,
                                // whose gate admits the acting instance
```

**The three-way gate rule** for the moved method's protection, in
preference order:

1. **A participant contract** (`FromClass`/`FromMixin` + relational
   `where`) when a specific in-world relationship names the caller.
2. **`FromMixin(<host>, { where: caller === args[subject] })` on the
   logic singleton** — the host's own forward is the only admitted
   instance path (compare by `stuffId`; proxy vs raw identity differs).
3. **Ungated + sealed** (`@Final @Unshadowable`) when the legitimate
   writers span pack controllers no kernel `FromX` list can enumerate —
   the seal keeps the invariant body unoverridable, and the veto seams
   (`canX` hooks) stay the extension points.

Enforced by `pnpm lint:object-verbs` (CI-gating since the sweep): a new
subject-first static on a non-exempt Api fails the build; the
`EXEMPT_APIS` table carries a one-line mandate reason per surviving
Api, and widening it is a deliberate, reviewable diff.

## An optional call through a structural cast

⚠⚠ **The most dangerous line in the codebase is `(x as unknown as { f?():
void }).f?.()`.** It type-checks against anything, and when the method is
not there it does nothing and says nothing.

```typescript
// NOT ALLOWED — compiles against any object; silently no-ops when wrong
const asPieces = pieces as unknown as { setSeamAllowance?(n: number): void };
asPieces.setSeamAllowance?.(allowance);

// CORRECT — narrow on the mixin (or `instanceof` for a concrete class)
if (MixinApi.isWearable(pieces)) pieces.setSeamAllowance(allowance);
```

**What it cost.** The textiles build wrote exactly this in `sew`, to copy
the seam allowance from the `CutPieces` onto the finished `Garment`.
`seamAllowance` lived on the pack's `CutPieces` alone and `Garment` is a
kernel class, so the setter was never there: the cloth folded in at `cut`
vanished on every sew, `alter`'s read answered `0` forever, and **letting
out a garment refused every garment in the game** with *"was cut close.
There is nothing folded in the seams"* — a sentence that was never true
of any of them. A hard call would have been a `TypeError` on the first
`sew`. The `?.` is what bought the silence.

⭐ **The unit test passed throughout**, because it exercised `CutPieces`
in isolation and the break was in the *chain*. A component test proves
the component; when a value has to survive a hand-off, the assertion
worth writing is that **both ends carry the field** — which in this case
was only true once it moved to the shared `WearableMixin`, beside its
twin `cutTo`.

**The tell**, and it is visible without knowing any of the above: the
optional-call line sits *directly beside* lines doing the same job
properly (`if (MixinApi.isWearable(pieces)) pieces.setCutTo(...)`). When
one field in a cluster is reached differently from its neighbours, the
odd one out is usually the one whose home is wrong.

⚠ Optional chaining on a *value* (`getConstruction()?.getFabric()`) is
ordinary and fine. This is about optional chaining on a **method the
type system was told to stop checking for**.


## Rebuilding the two-leg reach by hand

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
| a **controller** resolving what the verb acts WITH or ON — an instrument, a vessel, a bath, a book | ⭐ **not a walk at all**: declare it on the VIEW (`default: "reachable:[capability.X]"`, plural when the controller must pick) and narrow the BOUND set — [§ Hunting for an Instrument Instead of Declaring It](#hunting-for-an-instrument-instead-of-declaring-it), `lint:controller-resolution` |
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

## A view's `requires:` naming a mixin the verb's targets don't compose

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
never touches a controller** — `trade-smithing/src/__tests__/verb-gates.test.ts`
is the shape: read the view, resolve `requires`, assert every class the
verb is for composes it. A `lint:` gate for *"a `requires:` no
instanceable class composes"* would hold the whole family; it is
proposed, not built.

---

## A crop propped on the floor

**ANTIPATTERN**: placing a `Plant` in a room's `props:` and expecting it
to be a crop.

```yaml
# BAD — the fuel yard, as first shipped
props:
  - /trade/forestry/thing/hazel-stool     # a Plant with harvestTemplatePath
```

`harvest` is contributed by **`CultivableMixin`**, not by `Plant`. A
stool standing on the ground affords nothing, so the coppice that the
whole fuel trade rests on answered *"I don't understand 'harvest'."* to
every player and every brain — and cordwood, *"the ONE supply two trades
compete for,"* was unreachable by any route. Four authored charcoal
baskets were the realm's entire fuel economy as a result.

**INSTEAD**, put the crop in GROUND — a `Cultivable` host whose own
`props:` seat the plants into its slots (`CultivableMixin.applyProps`,
the starter pot's shipped shape):

```yaml
# GOOD — /world/terminus/rejection/thing/fuel-yard-panel, a forestry Panel with eight slots
props:
  - /trade/forestry/thing/hazel-stool
  - /trade/forestry/thing/hazel-stool
  …
```

and prop the *panel* in the room. The growth model only reaches a plant
through ground; a plant on the floor is scenery that lies.

⚠ And the ground must SHIP FULL: a bed row that authors
`interiorCapacity` and no `interiorAmount` refuses `plant` with *"has no
soil in it. Pour some in first."* — the coppice panel shipped that way
and nothing could reach it until an acorn existed (forestry, found by
planting one live). The two things the first version left open — a
**grown** plant is authored by hydrating `growthStage` and the ripe
cycle fields (persistent, and the hydrator applies every persistent
field a row carries), and the rotation is `fruitFillDays: 360` — are
settled in [forestry.md](./subsystems/forestry.md).

---

## Water as a thing in a room

**ANTIPATTERN**: propping a water object into a place so the place can be
swum, fished or drawn from.

```yaml
# BAD — the estuary strand and pool, as maritime D27 shipped them
props:
  - /world/terminus/estuary/thing/still-water   # a SwimmableMixin(Good)
```

It was a static second copy of a water the world already models: fixed
prose (*"cold to the touch"*), a hard-coded material, swum whether the
water was frozen or not, nothing could draw from it, and it answered to
`water` ahead of the place's own feature. ⚠ The shape came back THREE
times — the reachability sweep's `OpenWater`, the water pack's `Shore`
prop, D27's `StillWater` — because the ladder precedent looks like it
applies. It does not: a ladder is an INSTRUMENT (bring it, take it away,
knock it down), so *"no ladder, no climb"* is true of the world. Water is
not something you set down.

**INSTEAD**, water is a fact about the PLACE: the place IS a small water
(`platform/place/Pool` — swimmable, and it cites the water it is) or
the place is BESIDE one (`platform/place/Shore` / `Quay`, citing it
under one of the place's own features). Both read the water through the
water seam, so frozen, fouled, salt and fresh are derived. To swim INTO
a pool from its shore, the locomotion gate reads the exit's far side —
never the shore. See [location.md](./subsystems/location.md) and
[locomotion.md](./subsystems/locomotion.md).

---

## Custody bookkeeping by hand after a move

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
[spatial.md § Two layers of movement](./subsystems/spatial.md)):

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

## A resident pre-check in front of `StuffApi.singleton()`

⭐ **`StuffApi.singleton(path)` IS the get-or-create.** Its first act is
an index read on `byTemplatePath`: if an instance for the path is
resident it returns that instance, and it clones only on a miss. So a
`findByTemplatePath` guard in front of it, on the same path, is the
identical lookup written twice.

```ts
// WRONG — the pre-check is `singleton`'s own first line, inlined
const cat = StuffApi.findByTemplatePath<C>(CATALOGUE_PATH);
if (cat) return cat;
return StuffApi.singleton<C>(CATALOGUE_PATH);

// RIGHT
return StuffApi.singleton<C>(CATALOGUE_PATH);
```

### ⚠⚠ It is not merely redundant

Both helpers **throw** when the bucket holds more than one instance. In
the wrong form above, wrapped in the `try` it usually comes with, the
pre-check's throw escapes while the `try` catches only the second call —
so the duplicate-row fault, the one a reader most needs to see, takes
the path that is *not* handled, and the tolerable case takes the one
that is. Exactly backwards.

And the catch that usually accompanies it is the real hazard:

```ts
try {
  return await StuffApi.singleton<D>(path);
} catch {
  return null;          // ⚠ a row that will not resolve now looks
}                       //   identical to "there is nothing here"
```

⭐ **Tolerate, but never silently.** Returning `null` is often the right
*behaviour* — a zone with no deposit really does read barren. What is
never right is making an authoring fault indistinguishable from the
ordinary empty answer, because then the symptom is a plausible sentence
and the cause is unfindable. Log it, or decline with a reason of its
own:

```ts
} catch (err) {
  console.error(`Working: deposit '${path}' did not resolve`, err);
  return null;
}
```

### How it spread, because the spread is the lesson

One site wrote it believing the sync lookup was an optimisation
`singleton` did not do — *"the cheap synchronous hit covers every read
after the first"* (`Working.resolveDeposit`). It was then copied into
**twelve more** across the kernel and five packs, several citing the
previous site as precedent in their own comments. Nothing was wrong
enough to fail a test, so nothing stopped it.

⚠ **A mistaken comment is the most portable thing in a codebase.** It
travels further than the code it explains, because the next author reads
the *reason* and trusts it.

`pnpm -C packages/server lint:get-or-create` holds the shape at zero
(`scripts/check-get-or-create.ts`, a ratchet — all thirteen were swept
in the commit that added it).

### ⚠⚠ It came back in a different coat (2026-10-15)

The gate first matched only `if (x) return x;` and exempted a
**memoized** ref (`if (found) { ref = found; return found; }`) as doing
"cache-invalidation work". It does none `singleton` does not —
`singleton` reads the same live index, so an HMR-replaced or test-reset
instance supersedes a cached handle either way. With the narrow match in
place, the scan sweep grew **fifteen** sites of the `??` form, each
citing the last:

```ts
// WRONG — every one of these is the same lookup twice
StuffApi.findByTemplatePath(p) ?? (await StuffApi.singleton(p).catch(() => null));
let x = StuffApi.findByTemplatePath(p) ?? null; if (!x) { try { x = await StuffApi.singleton(p); } catch {} }
StuffApi.findByTemplatePath(p) ?? (await StuffApi.singletonOrClone(p));   // together they ARE singleton

// RIGHT
await StuffApi.singleton(p).catch(() => null);
```

All 26 in the tree were collapsed in review and `lint:get-or-create`
now matches any same-path pre-check inside one scope.

### ⚠ What is NOT this antipattern

A **synchronous** accessor beside an async ensure: `findByTemplatePath`
is sync and `singleton` is not, so a class that needs a sync read (a
render path, a `describeFor`) legitimately keeps both — in two
functions. Two call shapes is not one lookup written twice.

---

## Declaring a `fieldMeta` field on a mixin that has a `captureSlice`

⚠⚠ **`captureState` runs a layer's `captureSlice` OR its declared
fields — never both.** So a `fieldMeta` entry on a mixin that also
defines `captureSlice` is **silently never persisted**:

```ts
// WRONG — visible everywhere, written nowhere
class EstateMixin {
  static fieldMeta = { beneficiary: { persistent: true } };
  static captureSlice(host, ctx) { return { entries: [...] }; }
}
```

The field passes `MixinApi.getAllPersistentFields`, every getter and
setter works, and nothing errors. It simply never reaches
`holder_snapshots`, and you find out when a value does not survive a
logout.

```ts
// RIGHT — the slice IS the layer's durable form, so put it there
static captureSlice(host, ctx) {
  return { entries: [...], beneficiary: self.getBeneficiary() };
}
```

⭐ **Only a capture → store → materialize test catches this.** A getter
assertion passes against the broken version; so does a round trip that
never leaves memory. `Estate.succession-state.test.ts` asserts the
counter-intuitive thing head-on — that the fields must NOT appear in
`getAllPersistentFields` — so a future "fix" that re-declares them
fails loudly instead of un-persisting them.

⚠ Found 2026-10-01 moving the estate's succession state onto
`EstateMixin`. Today only `Container`, `Slotted` and `Estate` define
slices and neither of the other two declares fields, so nothing else
is broken — but **the next author to declare a field beside a slice
gets no warning at all.** A census-then-ratchet candidate for
[lint-family.md](./lint-family.md).

## Keying a PERSON on `getTemplatePath()`

**Every player Avatar shares one `templatePath`.** Since D17 split
identity from lineage, an Avatar is cloned from
`PrimaryAvatar.ROW_TEMPLATE_PATH` with its per-player path supplied as
`asIdentityPath`, and `StuffApi.clone` stamps the two **separately**
(`_stampTemplatePath` then `_stampIdentityPath`). So the template path
is the LINEAGE — the same string for every player alive — and only
`getIdentityPath()` tells one person from another.

```ts
// WRONG — every player collapses to the same key
const key = actor.getTemplatePath() ?? "";
if (key === record.issuer.templatePath) { /* "your own gig" */ }

// RIGHT — the minted identity, falling back to lineage for anything
// that has none (an NPC, a business, a fixture)
const key = actor.getIdentityPath() ?? "";
```

`getIdentityPath()` returns the stamped instance identity when one was
minted and `getTemplatePath()` otherwise, so switching is
**behaviour-preserving for everything that is not a player** — which is
why it is the right default for any durable person key: bank account
owners, contract parties, chattel stamps, grants, group memberships,
chronicle subjects.

### ⭐⭐ The second shape: a PREFIX TEST on the lineage (2026-10-01)

The same mistake wearing a different costume, and it survived the
2026-09-08 sweep because it does not read as a key:

```ts
// WRONG — "is this a person?" answered by a lineage STRING
return path !== undefined && path.startsWith(Avatar.TEMPLATE_PATH_PREFIX);

// RIGHT — a question about TYPE, answered by type
return stuff instanceof Avatar;   // the abstract family root
```

`PlayerApi.isAvatarStuff` did this, with **~90 call sites** behind it
including `AccessApi.isWizard`. It was wrong in both directions:

- **A dead player was not a person.** A `ShadeAvatar`'s row is
  `/platform/agent/ShadeAvatar`, which does not start with
  `/platform/agent/Avatar/`. `wallet`, `chat`, `forum`, `office` and
  `contacts` carry no `requiresEmbodied` gate, so this predicate was
  the only thing deciding — and it silently refused every shade.
  ⚠ That contradicts `requiresEmbodied`'s own doctrine, written down
  one file away: death *"costs embodied agency and the price of coming
  back; it never costs a seat as a person."*
- **A vessel had to FAKE its lineage to pass.** `SandboxApi.enter`
  restamped the circle body's `templatePath` to
  `/platform/agent/Avatar/<pid>/wire` — a path backed by no row —
  purely to satisfy the string, after players were found losing their
  own powers inside their own circles. A predicate that forces a
  caller to forge its input is telling you the predicate is wrong.

⭐ **The tell, and it generalizes:** three test suites were *exploiting*
it — lightweight `Creature`/`TestGiver` stand-ins parked at
`/platform/agent/Avatar/<name>` and read as players for free. When a
string is the criterion, a fixture can simply assert it; when the type
is the criterion, it has to BE one.

⚠ A prefix test on the identity namespace is still correct when the
thing being tested really is an identity key (`DocumentLogic`,
`ContractLogic` read `partyKey.startsWith(...)`). The error is using
lineage to answer *what KIND of thing is this*.

### What keying on lineage actually cost (2026-09-08)

Both found by driving the world; neither was visible to the suite.

- **Every player shared ONE BANK ACCOUNT.** Two characters minted
  seconds apart both read a balance of 2,480 zorkmids — a new account
  opens at zero. (`BankingLogic.actingActorKey()`.)
- **Nobody could claim anybody's gig.** `job claim <any real id>`
  answered *"you can't claim your own gig"* to every claimant including
  the founder, because the self-claim guard compared two identical seed
  paths. (`ContractLogic`, five sites.) `job claim <garbage>` correctly
  answered "no such gig", so resolution was fine — the guard was
  matching everyone.

⭐⭐ **`contract-lifecycle.test.ts` covers the self-claim path and
PASSES**, because its fixtures set real, distinct template paths. A
green suite means self-consistent, not working.

⚠ `Stuff.getPlayerId()`'s docblock *said* `getTemplatePath()` until this
was found, and that is what every call site followed. When a convention
turns out wrong, fix the doc that taught it — not only the callers.

### The third site, and the gate (2026-09-15)

The metallurgy build's grounding found a fourth cost in a pack the
kernel sweep never reached: **every mining claim in the game was owned
by every player.** `StakeController` passed
`{ kind: 'player', templatePath: giver.getTemplatePath() }` into
`ParcelApi.subdivide`, while every kernel site writing that same
`ParcelOwner.templatePath` field — `TitleBuyController`,
`TitleTransferController`, `ChattelLogic`, `EmploymentLogic` — passes an
identity path. The field's meaning was never in doubt; one pack simply
had not been swept. Invisible to the suite for the usual reason: the
stake fixtures author distinct owner paths per avatar.

⭐ **`pnpm -C packages/server lint:person-keys` now holds the written
shape at zero** across the kernel and every pack `src/`
(`scripts/check-person-keys.ts`, a ratchet not a census — the one
offender was fixed in the commit that added it). It matches one
literal, deliberately: a gate that tried to decide in general whether a
given `getTemplatePath()` names a person would be wrong in both
directions.

⚠ **Still open, and outside the gate's literal:** the maker's-mark
fallback `makerPath` in `QuenchController`, `PlateController`,
`StrainController`, `RepairController` and `SewController` is a
`getTemplatePath()`. It is dead today — `CraftingLogic` prefers the
live actor's identity path — but `CraftedMixin.resolveMakerName`
resolves a mark with `findByTemplatePath`, which resolves the bucket an
object is FILED under — so an identity path resolves and a lineage path
shared by many avatars throws *expected singleton*. A follow-up sweep
owns both halves.

---

## Asking the registry for an IDENTITY when you mean every instance of a ROW

⭐ `byTemplatePath` is keyed on **`identity ?? templatePath`**, so one
index holds two different kinds of key. A read that does not say which
one it is asking for will be wrong for the other, silently.

```ts
// WRONG — reads as "every instance of this row" and is not.
// An identity-stamped clone is filed under its IDENTITY, so the row's
// bucket holds only its unstamped siblings.
for (const other of StuffApi.findAllByTemplatePath(host.getIdentityPath())) …

// RIGHT — say which question you are asking.
StuffApi.findAllByTemplatePath(row);      // every instance cloned from `row`
StuffApi.findByIdentityPath(path);        // everything filed at exactly `path`
StuffApi.findByTemplatePath(path);        // the one there, or throw
```

**What it cost.** `PersistableLogic.assertUniqueKey` — the spine's one
invariant, *no two live instances share a `(scope, key)`* — scanned the
host's own identity. For a stamped keyed host that bucket holds exactly
one object, the host, which the loop then skips. So the assertion was
**vacuous for every stamped keyed host**: the market stall counter was
never once covered by it, and a second instance standing up on an
occupied key wrote into the first keeper's record with no error
anywhere. `liveKeyed` had the same shape and would have minted
duplicates; it escaped only because all of its callers happen to pass a
stored row.

⭐⭐ **The tell is the one worth carrying away: a VACUOUS assertion looks
exactly like a passing one.** The invariant had tests, and they passed,
because the fixtures were unstamped — which is the case the needle got
right.

⚠ And the two reads are two names on purpose, rather than one tolerant
function: **the row filter is correct for a row and wrong for an
identity.** The row read is `exact(row) ∪ glob(row + '/**')` narrowed to
objects whose lineage is `row`, and that narrowing must not touch the
exact half — a minted instance's `getTemplatePath()` is its row, never
the identity it is filed under, so filtering the whole union would drop
an identity's own hit. The corpse's ordinal probe is the case that found
it: it asks *is this identity free*, and a dropped hit reports an
occupied identity as free and collides two deaths in one game-second.

⭐⭐ **A continuity family is out of the row read's reach both ways, and
that is not a gap to work around.** Individuation nests identities under
the row, so a prefix read finds them. Continuity points the other way:
several lineages (`PrimaryAvatar`, `ShadeAvatar`, the sandbox wire body)
wear ONE identity under a family namespace that is none of their rows.
`PlayerApi`'s roster answers *every avatar*; the index does not and
should not.

---

## A verb for something that is not an act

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

See [contract.md § No verb for standing a post](./subsystems/contract.md).

## A public `static` on a `lib/` value class

⭐⭐⭐ **It is callable by anyone and visible to nobody.**

`scripts/project-author-surface.ts` admits exactly two things into the
**consumer** tier:

```ts
const isStaticApi   =  apiClass && member.flags?.isStatic === true;
const isStuffMethod = !apiClass && member.flags?.isStatic !== true;
if (!isStaticApi && !isStuffMethod) continue;   // ← dropped
```

A static on a non-`Api` class satisfies **neither branch**, so it never
reaches the generated docs. Its *instance* methods survive; only the
statics vanish — which is exactly what somebody goes looking for. That
is a direct breach of the governing invariant in `CLAUDE.md`:
**`callable == visible == cared-about`**.

```ts
// WRONG — a factory nobody can find.
export class NounPhrase {
  private constructor(/* … */) {}
  static of(stem: string, register: Register): NounPhrase { /* … */ }
  static proper(stem: string): NounPhrase { /* … */ }
}
Stuff.presentationPhrase() { return NounPhrase.proper(this.getName()); }
```

```ts
// RIGHT — construction is an Api concern, and the value class is a
// TYPE WITH INSTANCE METHODS.
export class NounPhrase {
  constructor(/* … */) {}          // public: the Api calls it
  render(): string { /* … */ }
  possessive(): string { /* … */ }
}
class GrammarApi {
  static phrase(stem: string, register: Register = 'indefinite') {
    return new NounPhrase(stem.trim(), register);
  }
  static properPhrase(stem: string) { return new NounPhrase(stem.trim(), 'proper'); }
}
```

⭐ **The codebase already holds this rule one layer up.** `new
SomeStuff()` goes through `StuffApi.create`. **Construction is an Api
concern**; a value class with public static factories is the same rule
broken in `lib/`. The public constructor is not a loophole — it is the
`new Thing()` precedent, where "authors don't call it" is a convention
rather than a visibility trick.

⚠ **It is not only factories.** The census
(`scripts/check-lib-statics.ts`) opened at **563 statics across 159
classes** and the 2026-09 sweep drove it to **337**. ⭐ What it found on
the way is the part worth carrying: of 40 rows filed *"inline and
delete"* from their caller counts, **5 actually were**. The bodies
overruled the dispositions almost every time, and the remainder resolved
into categories rather than into one rule — record finders on `Document`
subclasses, pure value arithmetic, type predicates over a closed
same-file string union, and factories. The ladder (graduated from the
value-object-statics slate, 2026-09):

### The ladder, first match wins

| # | test | disposition | count |
|---|---|---|---|
| 0 | **Reached reflectively by the framework?** | stays; not surface, not movable — the mixin-side `@hook` | 1 counted (fixed) |
| 1 | **Type-level?** — construction, a guard over its own closed vocabulary, a lookup of it | **stays on the value class**, visible as `value-static` | ~165 |
| 2 | world-level, **0 callers at all** | `private static` | **27** ✅ |
| 2b | world-level, **test-only callers** | `@internal` — *only where that claim is true* | **4** ✅ |
| 3/4 | has a production caller | move onto it, or to the owning system's Api | **464** |

⚠⚠ **Those counts are the CORRECTED ones. The first pass said 153 / 285 /
126 and every figure was wrong in the unsafe direction**, for one reason:

> ⭐⭐⭐ **Statics are INHERITED, so call sites use the SUBCLASS name.**
> `Document.findById` is called as `User.findById(…)` — a grep for
> `Document.findById(` finds nothing and concludes it is dead. `tsc`
> caught it after 60 statics had already been privatised.

Recount by matching `.<method>(` on **any** receiver — which over-counts
callers, and therefore errs toward leaving things public.

⚠ **Rung 0 is not optional and nearly bit.** `Warren.cleanupOnDestruct`
looked like a dead static with no callers. It is found by `StuffApi` with
`hasOwnProperty.call(mixinCtor, 'cleanupOnDestruct')` — making it private
would have silently broken destruct cleanup. **Before anything is made
private, grep for its name as a string.** The full reflective set is
`fieldMeta · subscribableFields · markupAugmenters · cleanupOnDestruct ·
captureSlice · restoreSlice · settings`.

### ⚠ What the ladder actually yielded

> ⭐⭐ **"Only tests call it" is not "internal".** Most of the 61 test-only
> statics are constructors and vocabulary guards — `Quantity.fromTag`,
> `Blessing.uncursed`, `Resists.isAxis`. `@internal` is a **claim that
> nobody should call this**; making it about a type's own constructor
> because today's callers happen to be tests asserts something false and
> hides real surface behind a tag nobody will re-question. Zero production
> callers is a fact about today, not about what the type offers.

And ⭐ **an unused factory is not an unwanted one** — six statics were
privatised and then reverted because rung 1 (is it type-level?) was
applied *after* rung 2 instead of before. Run the ladder in order.

### ⭐⭐⭐ Therefore: not one of the 18 "homeless" subsystems needs an Api

⭐ *A doc naming an Api is not evidence the Api is needed* — four of those
five would have been minted on that evidence alone.

*Held, and executed — no new Api was minted by the sweep; `trait.md` no longer names a `TraitApi` (the Api OO sweep retired it, `trait.md:12`). The one exception it predicted (`Lock` → `BoundaryApi`) shipped as `BoundaryApi.mintKeyway`.*

# ⭐⭐⭐ Rung 4, and what the sweep turned out to be measuring

Rung 4 was sized at 136 statics needing an Api. **It is 79.** Getting
there found three shapes that **cannot** move, and each was found by
almost breaking something.

### The three irreducible shapes

| shape | why it cannot move | found by |
|---|---|---|
| **type-predicate narrowing** — `MixinApi.isX(o): o is Stuff & X` | a TS type predicate must NAME its type, so the narrowing that makes it worth having is exactly what forbids a generic. 156 of them. | reading `MixinApi`'s 175 |
| **framework-reflective contract** — `cleanupOnDestruct`, `fieldMeta`, `captureSlice` | reached by `hasOwnProperty`, never imported. Looks dead to every grep. | `Warren.cleanupOnDestruct` nearly made `private` |
| ⭐ **polymorphic `this`** — `Document.find<T>(this: DocumentConstructor & {new(): T})` | `User.find()` returns `User[]` because `this` carries the subclass. An Api static cannot know the subclass without being handed the constructor — which `this` is already doing. | `tsc`, after 60 statics were wrongly privatised |

### ⭐⭐ And a fourth: a record class's finders belong to the record class

**71 of the remaining 464 statics are ActiveRecord finders on `Document`
subclasses** — `Template`, `StoredDocument`, `ChattelRecord`,
`ParcelRecord`, `AccountBalance`, `SupplyAggregate`, `RenownStanding`,
`DescriptorBank` — covering **523 caller files**.

They are not the antipattern. `TemplateApi`'s own docstring already
records the split as deliberate: *"Templates themselves are modelled as
`Template extends Document` — the standard CRUD surface lives there,
alongside the `findByPath` and `findDescendants` helpers. This Api class
layers on…"*. And `Template.findByPath` exists **precisely because**
`Document.find`'s polymorphic `this` cannot serve an abstract base — it is
the documented workaround for the irreducible shape above.

⭐ Under the governing test — *would a reader look for it here?* — you look
for **how do I find a Template** on `Template`. Moving these would scatter
record materialization away from the record, contradict a documented
decision, and rewrite ~500 call sites for nothing an author can see.

⭐ **`Mml`'s 41 statics were invisible** because `isApiClass` keyed on the
class *name* ending in `Api`; `Mml` is decorated like every other face and
is among the most-called author surface in the tree, but is not spelled
`MmlApi`. The rule is now *where the class is declared* (a top-level
`api/<feature>.ts`), with the sealed subdirs excluded. *A convention
enforced by spelling is a convention with a hole in it.*

⭐ **The three rules that emerged, and they are not optional:** (1)
`private` requires ZERO callers outside the declaring file — one external
caller means `@internal`; (2) a "0-caller" row is a `private`/`@internal`
decision, never a deletion; (3) inlining that *exports* a private helper
fails the rule — it trades one static for a wider surface. **The pattern
that resolved most bodies: the Api gets the DOOR, the body stays with its
privates** — the `lib/` static becomes `@internal` *because* there is now
somewhere visible to call. And not every invisible callable wants a door:
`Construction.registerFabric` stayed `@internal` with none, because its two
callers were the textile subsystem populating its own vocabulary at boot,
and a door would have advertised a boot seam as author surface (it is
gone since load-on-use round two: fabrics are documents read through
`MaterialApi.fabrics()`).

⚠ Two traps when fixing one:

- **Don't let the value class reach back for the Api.** That makes a
  module cycle. Keep the shared rule a **module-private function**
  (`NounPhrase.ts`'s vowel check) and let the Api be its only public
  surface — `api/grammar.ts` → `lib/description/NounPhrase.ts`, never
  back.
- ⚠⚠ **And the cycle is not only the value class's OWN Api.** Moving
  `BlendIdentity.nameOf` onto `CraftingApi` meant `api/mql/scope-walk.ts`
  had to import `CraftingApi` — which drags `CraftingLogic`'s entire
  import graph in behind it and closes a load-time loop back onto the
  mixin factories. The symptom is **`TypeError: ContainableMixin is not a
  function`, thrown at import**, in suites that have nothing to do with
  crafting; it took a bisection of a 45-file changeset to find, because
  nothing in the error names the edge that caused it.
  > ⭐ **The test before adding `import { XApi }` to a low-level file:
  > does anything BELOW you import you?** `api/mql/**`, `lib/stuff/**`
  > and `lib/description/**` are imported by nearly everything, so for
  > them the answer is always yes — they keep calling the `@internal`
  > static, and the Api door exists for everybody else.
- **`lint:family` will not catch the related export smell.** Free
  exported functions in `lib/` are an **ESLint** rule
  (`no-restricted-syntax`), not a `lint:*` gate. ⭐ *A rule that is not
  in the family you run is a rule you are not running* — run
  `pnpm lint` too.

Sweep tracked at
[value-object-statics-slate.md](./slates/tech-debt/value-object-statics-slate.md);
worked example in [presentation.md](./subsystems/presentation.md).

## ⛔ RETIRED 2026-10-01 — `onCreate` composed OUTSIDE a layer with its own hook

**This antipattern is now UNWRITEABLE, and the entry stays because the
failure it describes is the best argument in the repo for a terminal on
the root class.**

The mixin's `onCreate` was a terminal no-op that **never called
`super`**, so everything composed inside it was silently dead. The marker
existed only to mark a class as supporting the hook
(`MixinApi.isPostRegistration`); every real layer chained
`Base.prototype.postRegister`, so the chain ran outer → inner and stopped
at the first override that did not chain. Put the marker in the middle of
a stack and it was that override.

```ts
// WRONG — Bonded.postRegister never ran on a live animal
PersistableMixin(BehavedMixin(PostRegistrationMixin(BondedMixin(Status(...)))))
```

**What it cost (pets build, 2026-09-17).** `KeptAnimal` shipped with the
marker between `Behaved` and `Bonded`. `Bonded.postRegister` seeds the
animal's home and warms its species; **neither ever happened on a live
animal** — the `homes` brain had nowhere to go and every species dial
read as absent. Nothing could see it: every unit test called
`Bonded.onCreate` on a fixture that composed no marker above it, and
every live assertion was refusal-shaped, so `no-hand-rung` was what a
correct refusal looked like too. Found by DRIVING — `offer` to a cat
whose species declares `hand`.

⭐⭐ **How it was fixed, and why that is the general lesson.** Not by a
lint, not by a composition rule, and not by the census of eleven other
stacks this entry used to recommend: **by putting the hook on the root as
a terminal no-op and making the pipeline's dispatch unconditional.**
`Stuff.onCreate` has no layer to shadow and no marker to misplace, so
there is nothing left to get wrong except forgetting `super` in your own
override. See § *Cast-Chain to `super` for an Optional Inherited Method*.

⚠ A rule that tells authors to compose carefully is weaker than a shape
in which careless composition cannot fail. The eleven-stack census was
the right next step under the old shape and became unnecessary under the
new one — which is usually the sign that the shape was the problem.

## A bare COUNT as a permanent gate — a refusal nothing can lift

⭐⭐ **Counting *events* and gating on the count turns the harshest rule
in the system into an accident: whatever the count measures becomes
permanent, and nobody chose it.**

A gate wants to know *are you in trouble right now*. The easy write is a
count of the trouble ever recorded — and because the record is
append-only (correctly), the count never falls. What shipped as "you
cannot borrow while you are in default" silently became **"one default
and you may never borrow again, ever, with no way to pay your way
back."**

```ts
// WRONG — the row is `breached` for good, so this bars forever
async function defaultedLoansOf(key: string): Promise<number> {
  const rows = await ContractRecord.findByKind("loan", "breached");
  return rows.filter((r) => r.issuer.templatePath === key).length;
}

// RIGHT — the record is permanent; the EXCLUSION is derived from the
// live condition, so something can lift it
async function defaultedLoansOf(key: string): Promise<number> {
  return (await breachedLoansOf(key)).filter((r) => r.owedMinor > 0).length;
}
```

**The test, and it is one question: *what lifts this?*** If the honest
answer is *nothing*, the gate is measuring history where it meant to
measure state. Both facts usually already exist on the row — *it
happened*, and *whether it is still true* — and the second is the gate's
business. Keeping them separate is also what a later rating or reputation
read needs, because "defaulted once, cleared" and "defaulted once, still
owing" are different facts about a person.

⚠ **Lifting the bar is not enough on its own — the cure has to be
reachable.** The economic bootstrap also had to stop interest accruing at
the breach and let the creditor keep taking its share of inflows
*after* default: without the first the debt outruns the borrower, and
without the second there is no mechanism to pay it down at all. A cure
that cannot be performed is the same refusal wearing a better comment.

**What it cost (economic bootstrap, 2026-09-23).** Caught at MR review by
the user asking how credit risk was being reasoned about — not by any
test, because every test asserted the *bar*, which worked. See
[credit.md § The record is permanent; the exclusion is not](./subsystems/credit.md).

**Related:** *a refusal is only honest if something lifts it* (pets
build); [chronicle.md](./subsystems/chronicle.md) — the deed is
append-only, which is exactly why the gate must not be.

## A capability gated on a mixin only NPCs compose — a grant no player can hold

⭐⭐ **If the thing that switches a capability on is composed on a class
players never are, the capability is unreachable and the gate looks
fine.**

Employment shipped a `Position.confers: string[]` — mixin names an
on-shift holder's seat activated through the augment substrate. The
vocabulary worked, the tests passed, and the whole mechanism was
**inert for players**: the only mixin any seat named was `MakerMixin`,
composed on exactly one class — `Crafter`, an NPC class. A player who
took the bartender's seat received nothing at all, which is why the
labor market had nothing to give anybody.

```ts
// WRONG — the grant is a mixin name, and the mixin is on an NPC class
positions: [{ key: 'bartender', confers: ['MakerMixin'] }]
class Crafter extends CastMixin(MakerMixin(NPC)) {}   // ← players are not this
```

```ts
// RIGHT — the grant is DATA on the seat, read off the shift
positions: [{ key: 'bartender', fulfills: ['bartending'] }]
// nothing composed on anybody; an Avatar and an NPC answer identically
employed.isFulfilling('bartending')
```

⭐ **The test:** name the classes that compose the gating mixin. If
`Avatar` is not among them, no player can ever receive the grant — and
runtime mixin composition is not a thing, so "we'll compose it later" is
not a plan. Data on the granting record has no such problem.

⚠ **The corollary about augment gating.** `_augmentGated` is for physical
implants and innate gifts. A JOB folded into the implant walk is a
category error on top of the reachability bug, and it was: an on-shift
Position's grants surfaced through `collectAugmentConferralNames`. See
[augmentation.md](./subsystems/augmentation.md) and
[employment.md](./subsystems/employment.md) § Capability grant.

## A line composed into a CARDED body — true on the wire, invisible in the client

⭐⭐ **`look`'s room body is handed to the card and then suppressed from
the transcript. The card re-derives its content from the subject's
FIELDS, so anything a controller *composed* into that body reaches the
wire and reaches no player.**

```ts
// WRONG — the line is real on the wire and gone in a browser
body = Mml.compose`${body}\n${derivedLine}`;
const opened = CardApi.open(context, 'subject', { prose: body, … });
if (opened) scene.meta({ carded: opened });   // ← client shows the card instead
scene.toSelf(body).send();
```

```ts
// RIGHT — a line that is not a FIELD of the subject rides its own scene
scene.toSelf(body).send();                    // the carded room body
MessageApi.scene(actor).topic('sense.survey')
  .toSelf(Mml.compose`A notice here: ${line}`).send();   // uncarded, kept
```

⚠⚠ **Neither test tier can see this.** A controller test captures the
`toSelf` body; a wire test asserts the envelope. Both read the wire. The
trades-and-labor build's help-wanted sign passed nine unit tests and a
14/14 wire drive and rendered nothing in a browser; a DOM search for
`HELP WANTED` came back empty while `job apply` in the same room refused with
both numbers, proving the read was fine and only the render was missing.

⭐ It also reads better split: a card on a wall is something you NOTICE,
not part of the room's own description.

⚠ **The floor-puddle summary has the same bug and still has it** —
`BulkableApi.floorPuddleSummary` is composed into the room body, so no
browser player has ever seen a puddle. The general answer (a card that
renders the prose it was handed) is
[carded-prose-slate](./slates/client/carded-prose-slate.md).

## A dynamic detail guarded on `senseOrParent !== undefined`

**Wrong** — the live line never renders, and the test that would have
caught it does not exist because the seam looks obvious:

```ts
override getDetail(id, senseOrParent?, parent?): string | null {
  const base = super.getDetail(id, senseOrParent as SenseChannel, parent);
  if (id !== 'tower' || senseOrParent !== undefined) return base;   // ⚠
  return `${base} ${this.liveReading()}`;
}
```

**Right** — treat the default sense as the visual read:

```ts
const visual = senseOrParent === undefined || senseOrParent === 'vision';
if (id !== 'tower' || !visual) return base;
```

⭐ **Why.** `look <detail>` does not call `getDetail(id)`. It calls
`host.getDetailFor(viewer, dotted)`, and `getDetailFor`'s signature is
`(viewer, id, sense: SenseChannel = 'vision', parent?)` — so by the time
the override sees it, `senseOrParent` is the string `'vision'`, never
`undefined`. The guard is always true, the early return always fires,
and the player reads the static text forever.

⚠⚠ **It shipped this way.** `Crossing.getDetail` is the codebase's one
dynamic-detail precedent — the University Avenue clock tower's live
reading — and it has carried this guard since it landed, so `look tower`
has never shown the time. It was found only because the envelope build
wrote a street-lamp detail *from that file* and a wire drive asserted
the prose; both were fixed together (2026-09-24).

The general lesson is the one `docs/testing.md` keeps making: **a seam
whose only consumer is prose needs a drive.** No unit test failed here
— the mixin's own suite calls `getDetail(id)` directly and passes — and
no type error was possible, because `undefined` is a legal value of the
parameter. Only somebody typing the verb could tell.

## A sync read of a LAZILY-WARMED singleton on a path nothing preloads

**Wrong** — works in every test, throws on a fresh world:

```ts
// in a room-level render
const band = this.perceivedBandAt(actor, location);   // ⚠ cold cache
```

**Right** — warm it on the path that reads it:

```ts
await PerceptionApi.preloadForSenseGate(actor);
const band = this.perceivedBandAt(actor, location);
```

⭐ **Why.** `PerceptionApi.modalityByName` reads a cache filled by a
path-glob over live modality singletons, and those singletons are cloned
**lazily**: the only thing that warms them is `preloadForSenseGate`. The
verbs that needed a modality called it; nothing else did, and nothing
else needed to — until a build made `look`'s room render ask the light
band. On a fresh world that threw *"no modality 'vision' loaded"*, the
defensive catch swallowed it, and **every room in the realm described
itself at midnight** (2026-09-24).

⚠⚠ **No unit test can catch this class.** A unit fixture calls
`buildAllModalities()` in `beforeEach`, so its cache is *always* warm —
the failure exists only where the cache is cold, which is a real boot.
It is the **boot** link of the five reachability links, and it is the
one this project has now paid for four times (the reference-Idea roster,
three separate builds, and this).

The general rule: **if you add a synchronous read of a lazily-warmed
singleton to a code path that did not previously touch it, you have
added a new consumer of the warm — and the warm is not yours to assume.**

## A reader that DRIVES the thing it is reading

**Wrong** — the read integrates, and the integration reaches back:

```ts
// on a body's own reconcile
const roomK = scope.envelopeTemperatureSync();   // ⚠ integrates the room
```

**Right** — the room integrates itself; readers inside it read:

```ts
const roomK = scope.envelopeTemperatureLast();   // the last integration
```

⭐ **Why.** `envelopeTemperatureSync()` runs the room's integration,
which walks the room's contents. One of those contents is a fire;
asking a fire anything can restamp every Thermal body standing in the
room; a body's restamp resolves the room's temperature. The ring is
four subsystems long and **every one of them is individually correct**.

⚠⚠ **A per-call reentry guard does not close it**, because the cycle
runs through an `await`: by the time the second entry arrives the first
has already released. Two guards were added before the shape of the
problem was clear, and both were right to add and neither was enough.

The rule that does close it is a **direction**: *the thing that owns the
state integrates it; everything inside it reads.* A reader loses nothing
— the room re-integrates whenever anything **resolves** its temperature,
which is every `feel`, every `measure`, and the restamp path one level
up — so the value is never more than one event stale.

⭐ The tell to look for: **a `reconcile`-shaped call inside another
subsystem's `reconcile`.** If A's reconcile can reach B's, and B's can
reach A's, no amount of guarding makes that safe; one of them has to
become a reader.

## A second object answering to a keyword something in the room already claims

**Wrong** — two things in one room answer to `hearth`:

```yaml
# the oven row, shipped
keywords: [clay, oven, hearth, furnace]
# …and a Hearth placed in the same room's props:
keywords: [hearth, fire, fireplace, grate, hob]
```

**Right** — put it in a room where the word is unclaimed, or give the
newcomer a name of its own.

⭐ **Why it matters more than it looks.** `light hearth` becomes
ambiguous, the binder raises a disambiguation prompt, and until somebody
answers it **the session answers nothing else**. Over a socket that is
indistinguishable from a deadlock, and it cost three drive runs and two
(correct, unnecessary) reentry guards before a ten-second unit test
said *the engine is fine, look at the content* (2026-09-24).

⚠ A player hits it identically. It is not a test artefact.

**The diagnostic lesson, which generalises past keywords:** a session
that stops answering is not evidence of a deadlock — it is evidence that
**something is waiting**, and a prompt is the cheapest thing that waits.
Check for an unanswered prompt before you go looking for a cycle, and
reproduce in a unit test early: a unit test that *passes* is the fastest
way to be told you are chasing the wrong subsystem.

## A holder's prose describing an occupant that can be REMOVED

**Wrong** — the well's authored prose describes the pump set in it:

```yaml
# village-well.yaml — and the pump is a thing in `props:`
longDescription: >-
  A ring of dressed slate … and a cast-iron pump bolted to a post over
  the hole. Its handle is worn bright where the hands go.
```

`get pump from well`, and the well still describes a pump with a bright
handle, over a contents list that is empty. The deep well did the mirror
image: *"the iron of it is gone"* printed directly above *"In it: a force
pump"* once a player set one there.

**Right** — the holder's prose says only what stays true whatever is in
it (*"a stout post over the hole, bolted for a pump"*), the occupant
describes itself, and `look` lists the contents. ⭐ The test: **if a
player can `get` it, the container's prose may not mention it.** A
fixture that cannot be removed (the intake pump: 1,200 kg, fixed in
place) may be described freely.

⚠ No suite can see it — every assertion passes, because each sentence is
individually true at boot. A browser walk found it (the pump build,
2026-10-10). The same build's rooms had it too: the pithead yard said *"a
pump stands over the village well."*

## Sampling an INSTANT of a field to answer a question about a PLACE

**Wrong** — a growth model asking how good a spot is, by reading what
the light is doing right now:

```ts
// GrowingMixin.luxAt — credited the whole window at this instant's lux
const light = vision.signalAt(loc) as Light | null;
```

**Right** — ask the question you mean:

```ts
const light = vision.peakSignalAt(loc) as Light | null;
```

⭐ **Why it matters.** A `luxHappyAt` is a claim about a **place** — *a
windowsill suits a peace lily, a corridor does not*. It reads the same
as "the lux here" for exactly as long as the lux here is a **constant**,
and the envelope build (2026-09-24) ended that: a sky-lit scope now
swings from `pitch-black` to `bright` and back every game day. The
growth window is sampled once, so `signalAt` credited it at *whatever
o'clock the window happened to close at* — and **a lily on a sunny
windowsill starved of light because its owner watered it in the
evening.** The dorm-houseplant suite caught it; nothing else could,
because every other reader of light is perception, which genuinely does
want the instant.

`Modality.peakSignalAt` is the seam: it defaults to `signalAt` (right
for every modality whose field has no day in it) and vision overrides
it, swapping `CelestialApi.skyFactorNow()` for `skyFactorDailyPeak()`.
⭐ Only the **sky leg** moves — a lamp reads the same either way,
because a lamp does not have a day.

⚠ **The generalisable shape, and it is not about light.** Whenever a
constant becomes a curve, every reader that was written against the
constant is now answering a *different question than it asks* — and it
does so silently, because the number is still a plausible number. When
you make something time-varying, the work is not finished at the
producer: go and look at who reads it, and make each one say whether it
wants **now** or **typically**.

⚠⚠ And when you add a "peak", make sure nothing can exceed it. The
first cut scanned the day on a fixed grid, straddled solar noon and
under-reported by 0.2% — so `signalAt` at midday came out *above*
`peakSignalAt`. A peak a reading can exceed is not a peak; the fix is a
refinement pass across the winning sample's neighbours, and the unit
test that compares the two is what has to exist.

## A required arg with no default — the refusal the controller already wrote, unreachable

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

## `your <thing>` when the rule is REACH, not carry

**The shape.** Prose says *"with your X"* about something the actor only
needs to have **in reach**. Two defects for the price of one:

1. **Grammar** — `getPresentation()` already carries an article, so
   `` `with your ${tool.getPresentation()}` `` renders *"with your a
   brass photometer"*. The reading ladder shipped eleven lines of this in
   a single `readings` listing.
2. ⭐ **Truth** — the possessive asserts ownership the mechanism never
   required. The Duncan Hall instrument case is the proof: the dials sit
   on a table, belong to nobody, and every rung they open said *your*.

**The fix.** `` `with ${tool.getPresentation()}` `` — the presentation
form is already a complete noun phrase. If you want to say the actor has
it, say something the mechanism actually checks.

⚠ Neither half is visible to a wire assertion, which matches a substring
and is blind to the rest of the sentence. **Read the words.**

## A consumer written when the input was SMALL

**The shape.** Code that reads a value and was correct for years, because
the value was always small, an authored constant, or a single source. Then
a build makes the value large, derived, or many — and the reader is now
wrong. It does not throw. It returns a plausible number.

⭐ **The envelope build hit this three times in one cycle**, which is why
it is a named pattern rather than three anecdotes:

| the reader | correct while… | broken when… |
|---|---|---|
| `trade-forestry`'s `hanging-wood.test.ts` required every room in a folder to author an `ambientIntensity` | every outdoor row authored a number | ambient became **derived**, and half those rooms turned out to be interiors the test had been asserting were daylit |
| `GrowingMixin.sampleLux` credited a growth window at one instantaneous reading | a room's lux was an authored **constant**, so instant == typical | a sky-lit room swung `pitch-black` → `bright` daily, and a lily starved because its owner watered it in the evening |
| the vision walk's cross-exit leg added each neighbour's **entire** flux (`EXIT_TAU = 1.0`) and divided by the receiver's area | no outdoor row carried more than a few hundred lumens | rows carried **24 000**, and a chain of bright rooms made each other `blinding` — a road authoring 1.5 lux read as glare |

**The tell, and it is the useful part:** the reader's *name* still sounds
right. `sampleLux` does sample lux. The forestry test does check
daylight. Nothing in either says *"…assuming this is a constant"*, because
when they were written there was nothing else it could be.

⭐ **So the discipline belongs to the producer, not the reader.** When you
make something time-varying, derived, or multi-source, the work is not
finished at the thing you changed:

1. **Find every reader** — `grep` the field, the getter, the dial.
2. **Ask each one which question it is asking.** *What is it doing now*
   and *what is it typically* were the same question a moment ago and are
   not any more. `Modality.signalAt` vs `peakSignalAt` exists because of
   exactly this.
3. **Ask whether summing still holds.** A leg that added one small
   contribution may not be allowed to add fifty large ones — an opening
   cannot make a room brighter than what is through it.

⚠ **And note where each of the three was caught**, because it says which
instrument finds this class: the full suite caught one (a pack test the
build never ran), the *drive* caught one, and the third needed a **browser
walk at a specific hour** — the wire harness boots at `t = 0`, so a build
about the sun had its entire daylight half untested until somebody looked
at noon. None of the three was caught by the code that changed.

## Breaking a tie between equally-able agents by sorting IDENTITY PATHS

**Don't.** When two or more people could answer a request, do not pick by
sorting their identity paths, template paths, or authored declaration order.

```ts
// WRONG — predictable, and predictably one person forever
const able = present.filter((c) => c.isFulfilling(discipline));
able.sort((a, b) => a.getIdentityPath().localeCompare(b.getIdentityPath()));
return able[0];

// RIGHT — the house's own authored rule decides
return house.callFor({ patron, candidates: able });
```

**Why it is not merely arbitrary: it is STABLE.** An arbitrary tie-break
that varied would look like a bug and get noticed. A sort on a path is
deterministic, so **the same person answers every request for the lifetime
of the world** — and every other seat is decorative while reading as
staffed. Dave's Bar shipped four barkeeps on one rail and one of them served
every drink the bar ever poured; a player who earned the seat got nothing,
which is the exact opposite of what the seat was for.

**The tell** is that the sort key has nothing to do with the question. *Who
comes over* is a fact about this house, this hour, and this patron's
history; a path is a fact about who authored the row first.

⚠ **It hides behind a correct-looking filter.** The capability leg —
*which of these people can actually do this* — is real work and is usually
right, so the function reads as considered. The defect is in the one line
after it, and it will pass every test that asserts *somebody* was served.

⭐ **The fix is to name the decider, not to randomize.** Randomizing swaps a
stable wrong answer for an unexplainable one, and *lens 4* says a choice with
no derivable right answer must still be **decided by somebody nameable** — so
it belongs to the house as authored data (`call: regulars | rota`), not to
the engine as a sort. The rotation leg is then a monotonic ticket, which is
*fair* rather than *random*, and an author can predict it.

See [employment.md § The call](./subsystems/employment.md) and
[crafting.md](./subsystems/crafting.md). The sibling case is a brain's
candidate list: `Behaved._deliberate` orders on urgency band → task kind →
hysteresis → declaration order, and **declaration order is the last resort
there on purpose** — it is the only leg that is a fact about the author
rather than about the world.


---

## ⛔⛔ `here:c` for a room's contents — a bareword in chain position is a KEYWORD FILTER

| Don't | Do |
|---|---|
| `query('here:c', { fields: ['displayName'] })` | `query('here:i', …)` |

**`:c` is not an operator.** MQL's descend is `:i` (one level) and `:I`
(the whole subtree) — see [mql-grammar.md § Chain operator](./mql-grammar.md).
A **bareword** in chain position *filters the current set by that
keyword*, so `here:c` asks the room for things whose keyword is `"c"`.

⚠⚠ **And it fails in the worst possible way: it returns the ROOM.** Not
an error, not an empty set — one row, whose `displayName` is the room's
own. So a checkpoint that reads contents and asserts a name against them
is really asserting against a single string, and **it can only ever pass
for words that happen to appear in the room's name.**

⭐ Three wire files carried it. The whiskey vertical's drive used it to
prove its floor was furnished — *"the floor holds the still, the book, the
maltings and the cask"* — and could not have. `avatar-family`'s own
comment even records the result as *"`here:c` is EMPTY"* without drawing
the conclusion. Found 2026-10-06 when the styles drive copied the idiom
and its first checkpoint failed; with `:i` the same checkpoint passed and
confirmed the rows had been right all along. **The query was blind, not
the content.**

⚠ The general shape is worth more than the fix: **a query DSL that
degrades to a plausible non-empty answer is one an assertion cannot
distinguish from a working one.** If a read is the premise of a test,
assert something only the real answer could satisfy — a count, or a name
that is not the container's.
## A `Map`/`Set` field declared bare-`persistent`

```ts
// WRONG — there is no BSON Map shape
static fieldMeta: FieldMeta = {
  details: { persistent: true, instruction: true },  // runtime: Map<K,V>
};
```

Capture stores it as a plain object and restore bracket-assigns that
object back, so the field's runtime type is a lie from the first
reload and the next method call on it throws. ⚠⚠ It cost `find` and
`teleport` in every world booted on an existing DB, because the
`Detailed` walk sits on MQL's `reachable` seed — 52 of 77 live
snapshots held the broken shape, and the suite could not see it
because tests build state rather than reloading it.

**Right, in order of preference:**

1. **Is it state at all?** If the field is authored content and the
   only writer is its own instruction applier, drop `persistent` and
   let the row supply it every boot. ⭐ This is also the only fix that
   repairs already-written rows **with no migration** — the restore
   drift guard admits only declared persistent fields, so a stored
   value is simply ignored.
2. **Decompose into named scalars** — the house default
   (`AmbientLitMixin` stores `ambientIntensity` + `ambientColor` and
   rebuilds a `Light` on read).
3. **Declare a `fieldMarshaller`** — the escape hatch, for a genuinely
   variable-key map that genuinely is state.

⭐ **And there is a gate now** (the fire build, 2026-10, after this bit
twice in one week): `check-field-meta --lint` rule 5 refuses a
`persistent` `Map`/`Set` with no `marshaller`, resolving one level of
type alias so it does not depend on a `new Map()` initializer being
present. Census at the time: **one** offender in 3,044 files, so it
landed as a ratchet at zero.

See [persistence.md](./subsystems/persistence.md),
[lint-family.md](./lint-family.md) and
`lib/persistence/Marshaller.ts`.

## A residency artifact used as part of an identity key

```ts
// WRONG — `to` is populated only if the far room was resident
const keyOf = (c: MapClaim) => [c.kind, c.place, c.dir, c.to, c.toLabel, c.channel].join('|');
```

A map claim's `to` is the far side's durable handle *if that room
happened to be in memory when the observation was taken*. That is a
fact about **residency**, not a claim about the world — so the same
edge observed twice produced two claims whenever residency flipped
between them, and the player's map rendered the same exit twice, both
"recorded just now". ⚠ Unbounded: the residency sweep evicts the cold
tail, so a corridor walked across a long session appended a claim per
flip.

**Right:** key on the durable, authored identifier — here `toLabel`,
the destination's template path, which is present whether or not
anything is loaded. ⭐ The test for any identity key: *would this
component still be the same if the process had just restarted?* If
not, it is not part of the identity.


## ⛔⛔ A duck-typed optional call on a method name NOBODY DEFINES

```ts
// WRONG — answers `undefined` forever, and reads as "the host declined"
const declared = (
  place as unknown as { getDeclaredAddress?(): string | null }
).getDeclaredAddress?.();

// RIGHT — the predicate cannot compile against a method that is absent
if (!MixinApi.isAddressable(place)) return undefined;
const declared = place.getAddress();
```

⭐ **Why `?.()` on a cast is different from any other duck-type.** The
codebase reaches across packs by shape on purpose — `refreshCrossing`,
`airAt`, the `TravelNode` idiom — and that is sound where the *protocol*
is the contract and a host that lacks it genuinely declines. The failure
is when the name is simply **wrong**: `?.()` makes "this host does not
implement it" and "this method does not exist anywhere" the same
expression, and TypeScript cannot object because the cast asked it not
to.

⚠⚠ **The live case, and how long it hid.**
`CartographerMixin.groupingAddressOf` read `getDeclaredAddress?.()`.
`AddressableMixin`'s reader is **`getAddress()`**; `getDeclaredAddress`
exists nowhere in the tree. So `MapClaim.group` was **never once
populated**, and `map`'s grouping-by-address had never grouped anything
— every place fell into the unnamed bucket, which renders identically to
having no groups at all. 53 of the realm's 128 places declare an
address.

⭐ **It was found by something finally needing it.** The routing build's
destination resolution narrows by that address, and its own tests passed
because the fixtures set `group` by hand — **working perfectly against
data the writer never writes.** A dead read stays dead until a consumer
depends on it, and a fixture that supplies the field is how the
dependency gets hidden a second time. The test that catches it composes
`AddressableMixin` and asserts through `recordSurroundings`.

**The rule:** a cross-shape read needs a narrowing predicate
(`MixinApi.isX`) or an interface import — something the compiler checks
the *name* against. Reserve a duck-typed `?.()` for a protocol whose
absence is a legitimate answer, and when you use one, grep the name
once to prove it exists.

⚠ Greppable, and worth a census if it recurs: an optional call on a
cast-literal type (`as unknown as { \w+\?\(`). Not gated today — one
occurrence is a finding, not a population.

## ⛔⛔ `JSON.stringify` over a value that may hold a LIVE Stuff

**Found 2026-10-09, by a drive, after it had been broken for years.**

```ts
// WRONG — `via` is an open interface and one augmentation holds an Exit
const key = c.stuff.stuffId + '|' + (c.via ? JSON.stringify(c.via) : '');
if (JSON.stringify(m.via) !== firstKey) return undefined;
```
```ts
// RIGHT — identity for anything Stuff-shaped, JSON only for plain data
const key = c.stuff.stuffId + '|' + viaKey(c.via);
if (!sameVia(m.via, first)) return undefined;
```

**What happens.** `MqlMatchVia` is an open interface every subsystem
augments, and `lib/boundary/Exit.ts` augments it with a **live `Exit`**.
An Exit reaches its `Boundary`, whose `sideA`/`sideB` point back at
it (`anchorA`/`anchorB` when this was found, before the boundary build), so the graph has a cycle and `JSON.stringify` throws
`Converting circular structure to JSON`. The caller catches it and
reports `mql-error`, so a **well-formed query answers "something went
wrong."**

⚠⚠ **The symptom was a verb working one way and not the other.**
`unlock gate` resolved and `unlock north` did not — same view, same
`requires:` — because only a DIRECTION candidate carries an exit.
`open north` and `close north` had been broken for as long as they had
existed, each promised in its own help text.

⭐ **Why no test caught it.** `OpenController`'s own test names the door
by **keyword** (`'oak'`), so the direction branch of
`MqlApi.effectiveTarget` had never executed in either controller. The
code was reachable only through a verb whose arg declares a `requires:`
mixin gate *and* a direction, and until `lock`/`unlock` were conferred
no such verb existed. **Being conferred did not cause the bug; it made
it reachable.**

**The rule.** A dedupe or equality key over a structure a subsystem may
augment must take **identity** from anything Stuff-shaped
(`stuffId`) and serialize only what is provably plain data. ⚠ And a
comment claiming the cheap version is fine is not evidence:
`consensusVia`'s said *"same exit reference … kept cheap by
JSON-stringifying"*, which is the contradiction stated out loud —
a reference compare was both what it meant and cheaper.

⭐ The general shape, worth keeping beyond this one: **an open interface
cannot be serialized by anybody who does not own every augmentation.**
`MqlMatchVia`, `CommandContributions` buckets and `BulkPayload` are all
declared-by-many; treat a value from one as opaque unless you narrowed
it yourself.

Pinned by `platform/idea/api/__tests__/MqlLogic.circularVia.test.ts`,
which asserts the **premise** too — that the exit graph really is
circular — so if that ever stops being true somebody learns the fixes
became unnecessary rather than wrong. See
[boundary.md § Locking](./subsystems/boundary.md).

## A mixin composed on a broad family, then guarded back down

**Don't.** Compose a capability mixin on a family because *some* of its
members have it, call it "vacuous for the rest", and then guard every
caller with a predicate that re-narrows the host set
(`MixinApi.isAssembled(x) && x.isAssembly()`).

**Do — one of two honest shapes.**

1. **Narrow:** give the family a subclass that IS the thing, point only
   the rows that have the capability at it, and let `MixinApi.isX` be the
   whole question; gate *declaration ⇔ composition* both ways.
2. ⭐ **Make the family TOTAL** — when the capability's absent case is
   itself a meaningful answer. Every method of the mixin answers the empty
   case on its own (`isOnePiece()`, `getParts() = []`, wear on the host's
   own fields), so no caller ever needs to ask. The repair build
   (2026-10-17) took this shape for `AssembledMixin`: *a monolith is a
   thing of ONE piece* (the owner's ruling), the nine narrow twins retired,
   and `lint:bills` arm 7 now checks what remains checkable (a bill on a
   class without the mixin; a two-part recipe output with no bill; a
   recipe output that wears without the mixin).

The test for which: is "it has none" something the WORLD says about the
thing (*it is one piece* — yes; *it has no parts surface* — no)? If the
empty case reads as a statement, make the family total; if it reads as
an absence, narrow.

**Why.** The guard is the tell that the host is wrong: the type says
every tool is made of parts, and every reader has to know it is lying.
The assembly build's first cut put `AssembledMixin` on `Tool`, `Vat`,
`Lamp`, `Chair`, `Receptacle`, `Weapon` and `Garment`: 62 of 69 tools and
all 19 receptacles had no parts, and nine call sites carried
`isAssembly()`. It is the same mistake the base-class narrowing refactor
removed. ⚠ A subclass restates its parent's `commandContributions` when
it adds a mixin above the parent (base statics shadow; mixin statics
union). ⭐ The guards went away the second time not by narrowing but
because the mixin's own methods had become total — so the family shape
(2) came back without them.

## ⛔ A controller's late continuation calling `this`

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

## ⛔⛔ A silent skip in front of a write, or a swallowed mint

**Don't:** `if (scope === null) return;` before a write, or
`.catch(() => {})` / `catch { return null; }` around a clone, so a thing
standing nowhere, or a row that will not mint, quietly loses what it was
about to make.

**Do:** sort the failure first. The world says no → a **refusal** the
object returns and the controller words. A read finds nothing → **skip**
(empty, false). Code or content asked the impossible (a write with no
place, a row that does not exist) → **throw** a typed error
(`DetachedError`, `TypeError`), CHECKED BEFORE ANY CHANGE, and let the
guarded roots report it. Never invent a fallback place. Where a write runs
inside a read and nothing can await it, catch and SAY it rather than leave
an unhandled rejection.

**Why.** A silent skip, once it is in the tree, becomes the pattern
everything copies. The ceramics review found ice in a pail or a sack that
VANISHED when it melted (the melt was destroyed first, then looked for a
floor), a cast whose failed mint was a console warning after its pool was
already emptied, and crystals that left their liquor for no place. The
policy is [spatial.md § Writes on a detached subject](./subsystems/spatial.md);
the remaining guards are counted by the
[silent-write-census slate](./slates/tech-debt/silent-write-census-slate.md).

## ⭐⭐ A Stuff whose only job is to hold a record — records are DOCUMENTS

**Don't:** compose `PersistableMixin` onto a Stuff — usually an `Idea`
singleton, or a keyed Idea minted per subject — whose whole surface is
add / remove / list / read over a list it keeps. A template row that
exists only so something can be keyed by a path, and a live object that
exists only so its fields reach `holder_snapshots`, is a record wearing
a body.

```ts
// WRONG — a live Idea per landing, so its list survives a restart.
export default class BerthRoll extends PersistableMixin(Idea) {
  static fieldMeta = { lying: { persistent: true, runtimeState: true } };
  public add(handle: string): void { … }
  public remove(handle: string): void { … }
  public lying(): string[] { … }
}

// RIGHT — a document kind; the subject writes its own line.
await DocumentApi.saveBerth(ship, landingPath);       // gated FromMixin(Voyaging), caller === ship
const roll = await DocumentApi.berthRollOf(landingPath);
```

**Do:** make it a **document kind** ([document-store.md](./subsystems/document-store.md)):

- a **system-written record** — written by the subject or the keeper,
  never by whoever holds the branch — rides a narrow named transport
  gated like the register (`saveToRegister` for a `Registrar`, `saveBerth`
  for a ship writing her own line), with the truth READ off the subject
  rather than passed in where it can be;
- **owner-scoped content** with a place to live goes on the owner's
  branch through the ordinary `DocumentApi.save` and its parcel-title gate.

**The test — make it a Stuff only if at least one holds:**

| | question | e.g. |
|---|---|---|
| 1 | **Is it targetable** — does a player or a verb name it? | a book on a desk you `buy` at |
| 2 | **Does it carry behavior or rules** beyond keeping the list? | posted criteria applied in order |
| 3 | **Does it take part in the world's runtime** — perception, containment, residency, a bill payee, a call-security principal? | a `Registrar` is the caller its transport checks |
| 4 | **Are there invariants that live ON the object** — a write it refuses by its own state? | a quay with no room by length |

None of the four → it is a document. ⭐ The `ref-shapes.md` doctrine
already said where a minted identity's backing goes —
*`holder_snapshots` / a purpose Document / nothing* — and
`holder_snapshots` is the spine for a **host's** runtime state. A record
that is not a host's state has no host to capture.

**The exception, and it is a real one: a fixture players use that keeps
its own book.** `HullBook` (`buy`), the `HarborBook` (`berth`, `pay`), a
shop `Stock`, a `CheckRack` — the record is held by the thing the verb acts on, it
refuses what its own state forbids, and you can `look` at it. Test 1
holds; it stays a persistable fixture. ⚠ The tell that the exception has
been stretched: a fixture *named* for the book exists, holds nothing, and
forwards to a placeless Idea that holds the record. (Harbors review 2 found
exactly that — `HarborBook` holding nothing, `Harbor` holding the berths
— and moved the record onto the book.) ⚠ And the exception never licenses
a COPY: `HireBook` kept a `hires` list beside each boat's own hire record
— *Two records of one fact* — and now keeps only its authored rates,
persists nothing, and reads its boats out off the boats.

**Why.** A Stuff costs a proxy, a residency entry, a lifecycle, a
template row and a snapshot slot — and buys methods, a shadow seam and a
place in the world. A record uses none of what it pays for, and the row
it needs exists only to be keyed, which is the per-instance `domain`
row ref-shapes calls the anti-pattern. A document is one row, path-
addressed, gated at write, kept or dropped by its kind's vanish policy —
and the write gate is where the honesty lives: *you file; you do not hold
the pen.*

**Worked example.** Harbors review 1: `platform/idea/BerthRoll` was
`PersistableMixin(Idea)`, one per landing, with no behavior beyond
add/remove/list and nothing targeting it. It became the `berth-roll`
document kind (MR !511): one per landing at `/platform/berths<landing
path>`, each ship writing her own line through `DocumentApi.saveBerth`,
the lying/gone fact read off her. The whole-repo scan this rule prompted:
[records-as-documents slate](./slates/tech-debt/records-as-documents-slate.md).

## ⛔⛔⛔ A wizard check that stands in for authority

```ts
// WRONG — the credential to hand, because no seat was modelled
if (!(await AccessApi.isWizard(giver))) return refuse('operators only');

// RIGHT — the seat the act belongs to, refused in its own words
if (!(await AccessApi.canAtPath(giver, 'reload', path))) return refuse(`${verb} needs title over ${path}`);
//   …or an office: `requiresPrimeMinister`, `requiresGovernor`, a position at an organization
```

**The wizard axis is AUTHORING TypeScript and nothing else** (owner,
2026-11-05): writing a code file (`AccessApi.sourceWriteRefusal`, the one
write predicate) and typing code into `eval`. Running code, reloading it,
reading it, naming it from a row, letting a room, setting a dial, seeing a
spoiler — none of those is the axis. Every leak the cleanup removed was
added by someone with a reason: the gate was in the way, no authority
existed for the act, and `isWizard` was the strongest thing to hand. ⭐
**The finding, every time, is that the SEAT is missing** — build the seat
(a committee, an office, a position) and gate on it. And nobody sits on
every committee, not the founder, not the PM: a hole in a seat is a
regulated, temporary warrant
([executive-warrant-slate](./slates/society/executive-warrant-slate.md)),
never a backstop. `lint:wizard-axis` fails on a new site; see access.md
§ The two account axes.

## Words on the object — an `ActPlan` that carries its own prose

```ts
// NOT ALLOWED — the object writes the sentence
return { ok: false, line: mml`The ${this} is too green to cut.` };
// …and the controller just prints whatever came back.

// CORRECT — the object answers a reason and the facts; the controller words it
return { ok: false, reason: 'too-green', facts: { moisture } };
// controller: switch (refusal.reason) { case 'too-green': …; default: never }
```

An object PLANS an act (`ActPlan` / `ActRefusal` / `ActOutcome` in
`lib/craft/ActPlan.ts`): a closed reason union and the facts per protocol,
no `Mml` anywhere. The words live on the controller, which is the I/O
layer — `CommandController.engagePlan(context, plan, words)` takes
`beginSelf`/`beginPeers`/`onRefused`/`onDone`, and the wording switch is
exhaustive (a `never` arm), so a new reason fails to compile until
somebody words it. The decision itself (durations, effort, grade, what
is minted) stays on the object; `lint:controller-decisions` and
`lint:controller-mutations` count what is left in controllers.
(controllers-are-io D4/D5.)

## Two words for one view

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

```yaml
# NOT ALLOWED — the book is implicit and the verb floats free
verbs: [appoint]   # whose roster?

# CORRECT — the transaction is a subcommand of the noun whose book it writes
verbs: [house]
subcommands:
  appoint: { controller: /platform/idea/cmd/banking/HouseAppointController, … }
```

An act that writes an institution's book (a roster, an operating account,
a shelf's consignment list, a parcel registry) is a subcommand of that
book's noun: `house appoint|dismiss|draw`, `job apply|quit|fulfill`,
`shelf consign|reclaim`, `rack check|reclaim`, `bank …`, `title
transfer|subdivide`. An act on a good or a person whose bookkeeping
merely follows stays bare (`buy`, `sell`, `pay`, `tip`). Enforced by
`lint:institution-verbs` (controllers-are-io D9).

## A bare interface for a verb's target

```ts
// NOT ALLOWED — a shape the view cannot require and the binder cannot narrow
export interface Pumpable { pumpBy(actor: Actor): PumpOutcome }
if (typeof (target as any).pumpBy === 'function') …

// CORRECT — a protocol mixin with a refusing default
export function PumpableMixin<T extends MixinConstructor<Stuff>>(Base: T) {
  class Pumpable extends Base {
    static _mixinName = 'PumpableMixin';
    static _mixinKind = 'protocol' as const;
    …
  }
}
```

When three or more hosts answer one verb each in their own way, the verb's
contract is a **protocol mixin** (`_mixinKind = 'protocol'`): the view's
`requires:` names it, `MixinApi.isX` narrows to it, Studio and `help <verb>`
list who answers it. Fewer than three implementers is a method on the one
host. See [mixins.md § protocol mixins](./subsystems/mixins.md) and
`lint:duck-typing` (controllers-are-io D8).

## A permission decided in a controller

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

## A hand-rolled reach walk

```ts
// NOT ALLOWED — a second definition of "what can I lay hands on"
const near = [...actor.getContents(), ...room.getContents(), ...exitDoors];
const ok = near.some((s) => s === target);

// CORRECT — ask the one walk, or membership in it
const ok = PerceptionApi.canReach(actor, target);
const reached = PerceptionApi.reach(actor);          // each tagged by its pool
const hits = PerceptionApi.reachableAmong(actor, candidates);
```

Reach was written twice (the MQL scope walk and a `reachIds` helper) and the
two disagreed — on the room itself and on doors of unseen ways. There is one
list now, `PerceptionApi.reach`, tagged with MQL's pools (`person` ·
`inventory` · `here` · `peers` · `reachable`; `around` is what holds you —
named, not touched), and MQL's seeds filter it. Reach is not perception: a
caller that needs both asks both. A thing behind a shut lid is NAMED by
MQL (`look me:I:apple`) and bound, but `canReach` refuses it in the
object's words (`Containable.reachRefusal` — `enclosed-shut`, `packed`):
a verb that puts a hand on what it names declares the `canReach`
validator. See [perception.md](./subsystems/perception.md)
(controller-liquidity W20; one rule since size-and-carrying D17).

## Hiding things inside MQL

```typescript
// WRONG — the resolver decides what a viewer may see
if (viewer && !PerceptionApi.perceives(viewer, candidate)) return; // in api/mql/**

// CORRECT — MQL names the same list for everyone; the SURFACE perceives
const named = MqlApi.resolveMany(text, { commandGiver: giver, scope });
const shown = PerceptionApi.perceived(giver, named.stuff, named.ordinal);
```

MQL names things the same for every viewer (size-and-carrying D23): the
only viewer-dependence in the resolver is the asker's own words (`me`,
`here`, the pronouns) and the object's own methods called with the asker
(`perceivedKeywordsFor`, `getDetailIds`). Anything that binds, prompts,
counts or shows a list runs it through `PerceptionApi.perceived` first —
and a head ordinal counts after it. `lint:perceived-surfaces` holds every
surface at zero exceptions. See [mql.md](./subsystems/mql.md).

## Moving a thing onto a body — `move` just works; a synonym for it does not exist

| Don't | Do |
|---|---|
| A synonym for `move` (`receive`, `deliver`, `routeMove`, a `receive*` family, a helper that "puts it on a body properly") | `ContainmentApi.move(x, dest)` — **`move` is the one call; a carrier routes what arrives** (owner, 2026-11-13): it reaches the body — a hand, a pocket, a hook — and, when nothing on it takes the thing, the body moves it on into a bag it carries, else sets it down at its feet with a line; every step a true move with its own witnesses, nothing retargeted. A non-carrier destination is exact. |
| Choosing a method by what the destination is (`isCarrying(dest) ? … : move(…)`), a pre-check (`canReceive`, deleted), or a `try/catch` around `move` to find out | just `move`. **Nothing goes around the routing** (owner, 2026-11-15: `directMove` retired; a refusing form and any new name for it rejected). A handed act (`buy`, `give`, a withdrawal, a reclaim) writes the money, then `move`s the goods; what the recipient cannot carry is set down at their feet with the routing's line — honest, nothing lost. To ASK, `carrier.wouldSetDown(x)` (`get`'s refusal of a pick-up that would only be set back down). `lint:carry-moves` holds the name and the `isCarrying(x) ? … : move(…, x)` branch at 0. |
| Hand-writing a made thing's fallback (`move to the maker, else move here` + a *you set it down* line) | plain `move(made, maker)` — the routing sets it down and says so; a path that wants somewhere else (the bench) moves it there explicitly |
| `move` then `occupyAll` to put a garment on | `body.seatInSlots(garment, claim)` — *wear it* is a seating, said exactly |

Owner (size and carrying W8): *"every time you invent a synonym for
`move()` you're making it harder for everyone else in the game"* — and
*"the one thing I don't want is for move to lie."* Nothing sits loose on a
body (`Creature.arrivalFor`, every body, fail closed); a body that does
not carry (a fish, a wolf) has no honest place, so `move` throws. See
[carrying.md](./subsystems/carrying.md).

## A nested subcommand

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
reversing W1's D2). See [command-spec.md § Depth](./subsystems/command-spec.md).

## `values:` on a slot that is not `type: enum`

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

## A controller that decides between acts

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
is left (controller-liquidity D13; [command-spec.md](./subsystems/command-spec.md)).

## A fact about one thing, stamped onto everything it touches

A value belongs on the host it **varies with**. Put it on a host it does
not vary with, and it is copied onto every instance of that host —
identical on all of them — while the thing it is really about holds
nothing.

**The test: hold everything else fixed and vary the host.** If the value
never changes, it is not the host's. Find what DOES change it; that is its
home.

The navigation-server build shipped one and the owner caught it in review.
Each way's verdict carried `flee: true` — *"leaving by this way is fleeing
a fight."* But a fight is a fact about the VIEWER: if you are fighting,
every way out of the room said `flee`, and if you are not, none did. The
marker never varied by way. *"Why is this a property of the exit? I just
don't understand what state is being modelled here."*

### BAD (a viewer fact copied onto every way)

```ts
// on each way's verdict
take: { ok: true, flee: true }   // the same on every exit of the room
```

### GOOD (the fact on its own host, said once)

```ts
// on the body — the `you` section
you.fighting = { foes: 2, breakaway: null };   // Combatant.leavingTheFight()
```

### ⭐ A computed verdict may repeat a truth; it may not BE the fact

A way's verdict is a relation, computed now — *what would happen if you
tried this way*. When something about you makes EVERY way refuse (a fight
you cannot break away from, a posture you cannot walk from, a load too
heavy to carry), each verdict honestly says so, in the words trying gives:
trying any way does fail. What must not happen is the CAUSE living only
there. It lives once on its own host — `you.fighting.breakaway`,
`you.posture`, `you.bars` (`LocomotionApi.bodyRefusals`) — and the
verdicts are computed from the same read, so they can never disagree.

The distinction to hold: a marker on an *ok* answer (`flee`) carries a
fact; a refusal on a *no* answer reports a consequence.

### Its relatives

- [review-questions P2](./review-questions.md) — an honest default that
  answers "no" on most hosts (every pool answering *no current*). The same
  root: a field on a host most of whose members do not mean it.
- [Object identity where you mean person identity](#object-identity-where-you-mean-person-identity)
  — keying on the body's row when the fact is the person's.

## A read the room makes for everyone that changes the world

| Don't | Do |
|---|---|
| A reconcile-on-read getter (`getTemperature`, a mould's `getContents`, a body's `getReserve`) that integrates state to now, reached by the light walk, the sound gather, the smell fold or a card's projection | The walk holds the world still (`ExecutionContextApi.holdWorldStill`) and the getter answers **as banked** inside it; a thing's state advances at **its own changes** and on **its own game-clock wake** (`MouldMixin.wakeAtS` is the shape) |
| A size read or a sight gate that integrates a BODY (a crossing's fit check reconciled every bystander's metabolism) | Read the stored stock (`reserves['flesh']`, `this.conditions`) — the `withBodyComposition` precedent; a body integrates at its own acts and deliberate reads |
| A vital-sign getter that integrates the body to now and stamps (the core temperature did, until organism-biology W6b) — so a body nobody looked at never cooled, and every `look` moved it | The getter **projects**: the reconcile's own slices run on a probe and the read returns what the reconcile WOULD store, writing nothing; the reconcile is the only writer, and a resident body arms a game-clock wake at its next threshold crossing (`ThermalRegulation.thermalWakeAtS`, capped at one game hour) — see [thermal.md § Reading a body never changes it](./subsystems/thermal.md) |

**Why.** Whatever the room reads for everyone runs as often as people
look, so the world comes to depend on WHO LOOKED: a mould watched every
minute set at a different moment from one left alone, and a cast member in
a busy square starved while one in a quiet shop did not (crowded-rooms,
2026-11). Inside a hold every write chokepoint throws `WalkWriteError` in a
test world, so a new walk-time write fails the first test that walks over
it. See [perception.md § The room's reading holds the world still](./subsystems/perception.md).

## A Protective Method That Believes Its `by`

**Don't:** `takeName(name, by)` / `lock(by)` / `let(by, …)` decide on `by`
and trust it — any code holding the object can name anybody.

**Do:** `AccessApi.requireActor(by)` as the method's first statement. It
compares `by` with who the engine says is acting
(`ExecutionContextApi.getActor()`, read from frames code cannot forge),
refuses a lie as *"You can't act for …"* and tells the lying code's keeper.
A yes/no read about a third party (a declared `boolean`, `can…`/`may…`) is
exempt. `lint:actor-claims` holds the count at 0. See call-security.md
§ *The actor check*.

## Driving Another Body Behind Its Back

**Don't:** `npc.forceCommand(...)` / `player.forceCommand(...)` from your
code and assume it runs, or build a `CommandContext` naming another body
and call its controller's `execute`.

**Do:** a body runs a command for somebody else's code only through the
compulsion gate: a player is asked (and only for a verb whose view says
`compellable: consent` AND whose controller class agrees); a body nobody
plays answers only to its keeper (title over its row). The side doors are
shut (`SelfOnly`, `CommandGiverOf`). For authors, the verb is
`force <who> <command>`. See call-security.md § *Compulsion*.

## A Round Trip Per Row

**Don't:** find a row only to save over it (`const r = (await X.find({k}))[0]
?? new X(); r.f = v; await r.save()`), or `save` row after row in a loop.
Every call is a round trip to a database ~100 ms away; the drain that saved
one frame at a time was 12.7 round trips per command in the thirty-player
drive, and the scoring passes found-and-saved every subject every minute.
Nor re-score or re-decay a figure on a timer so that it stays current.

**Do:** write the row by its key — `PersistApi.saveMany(collection,
[await row.toBatchWrite({ key: ['k'], fields?, insert? })])` is one atomic
round trip (an upsert, or a partial update with `insert: false`), and a
batch of rows is the same one call. Re-score only what changed and derive
decay when the figure is READ. ⚠ Not for a hooked collection (refused) or a
row whose `_id` you need back (`save`). See persistence.md § `saveMany` and
participation.md § The pass scores who changed.

## A string slot that names things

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

## A Number in Code That Says Who Someone Is

**Don't:** write characterization beside an act — `body.imprintDeed({
disposition: 'generosity', valence: 2 })`, `witness.adjustRegard(victor,
-20)`, `RenownApi.append({ … emote: 'applaud' })` in a controller, a mixin
or a pack. Each decides in the kernel what an act MEANS, and every one of
them is a moral opinion the platform cannot ship (the Nazi test).

**Do:** let the act's row describe what happened (it is a `BeatSource`),
and write the reading as a `trope` row in a roster pack. The trope matcher
is the only writer of trait, regard and renown (`lint:characterization`).
See [narrative.md](./subsystems/narrative.md).

## A Discipline Named Beside the Act

**Don't:** `actor.creditDeed({ discipline: 'ropework', difficulty: 'easy',
outcome: 'success' })` — the act's work named in code.

**Do:** name it on the act's definition row (a recipe's `discipline`, a
joint's or an operation's `competence` + `difficulty`, a host kind's
`exercises:`) and `actor.recordExercise(Exercise.from(path, row), {
outcome })`. A failure is credited too. `lint:discipline-by-name` holds the
legacy count falling. See [advancement.md](./subsystems/advancement.md).

## Copying a Neighbor Row's Lines

**Don't:** start a new NPC, animal or thing by pasting a neighbor's row and
editing the name. The copy carries every line the neighbor never needed —
its `register: indefinite` (the engine default), its `lifecycleState: alive`
(the kind's), a `class:` equal to its parent's — and teaches the next
author to copy them too. Before the agent-rows build, **1,196** rows stated
`register: indefinite` and **148** agent rows stated `lifecycleState:
alive`; ninety-six people were `homo sapiens` because test content stood up
one species everywhere, and that repetition read like a pattern.

**Do:** extend the kind (`/stuff/agent/person`, `/stuff/agent/animal`, or a
kind under them), state only what differs, and choose the per-individual
fields — name, species, words, the dossier — for this one. A value you are
about to write on a third row belongs on a parent. `lint:row-repeats`
refuses a dead line (arm D, at zero; `--fix` deletes it) and counts pasted
lines on the agent branch (arm P, a ratchet). See
[templates.md § A row states only what is its own](./subsystems/templates.md).
