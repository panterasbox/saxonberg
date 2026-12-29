# Antipatterns — Layer: Api

Read when writing or changing an `*Api` facade or a `*Logic` singleton. Highest priority first. Each entry's fields and the organizing principle: [antipatterns.md](../antipatterns.md).

## Collapsing the Api ↔ Logic Split
> **ap** · reach `layer:api` · guard `judgment` · caught `review` · live
> **Rule:** Don't collapse an XApi/XLogic pair — the logic singleton is the hot-reload boundary; the facade only forwards.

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
mandatory.) See [subsystems/call-security.md § The Api ↔ logic-singleton split is the hot-reload boundary](../subsystems/call-security.md).

The genuinely-empty thing worth deleting is a *public method on the Api
surface* that only relays a Stuff parameter's own answer — see
[§ Thin Api Wrappers over Object Methods](../antipatterns.md#thin-api-wrappers-over-object-methods)
above. That is a method-level cut (→ a Stuff-to-Stuff contract), never a
tier-level one.

## An Api per implementer of a protocol
> **ap** · reach `layer:api` · guard `judgment` · caught `review` · live
> **Rule:** Don't add an Api per implementer of a protocol — one protocol Api, implementers as singletons, differences in the hint.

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

## Generic exported type names — use `<Concept><Role>`
> **ap** · reach `layer:api` · guard `judgment` · caught `review` · live
> **Rule:** Don't export generic type names like Options or Result — name them <Concept><Role> (TeleportOptions).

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
> **ap** · reach `layer:api` · guard `judgment` · caught `review` · live
> **Rule:** Don't hide logic by preventing imports — make it Stuff-shaped (a logic singleton) and gate the call with CallSecurity.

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
[call-security.md § The api↔logic-singleton recipe](../subsystems/call-security.md#the-apilogic-singleton-recipe).

Where a plain function genuinely must be shared between `lib` modules
(undefendable at runtime), complement with the sealed-subdir import lint
— compile-time, not runtime, but it stops the leak at review.

## Types ride their face; constants are placed
> **ap** · reach `layer:api` · guard `judgment` · caught `review` · live
> **Rule:** Don't re-export constants or hunt one home for a type — re-export types from every face; define a Logic call-shape type on its facade.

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
[architecture.md](../architecture.md#export-discipline--the-sanctioned-exception-registry)),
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

## `Api.boot()` — an Operator Act on the Consumer Surface
> **ap** · reach `layer:api` · guard `judgment` · caught `review` · live
> **Rule:** Don't add an Api.boot() or boot one row of a roster — warm in a self-warming template-backed catalogue; derive rosters by class.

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
// platform/idea/catalogue/MaturationProfileCatalogue.ts
public override async onCreate(): Promise<void> { await this.warm(); }
```

```yaml
# packages/content/platform/pack.yaml
- { template: /platform/idea/catalogue/MaturationProfileCatalogue, role: sync-read, reason: "…" }
```

Decided 2026-09-01 (the fermentation MR review). The surviving
`Api.boot()` family (Material, Condition, WorldClock, Renown, Record)
is slated for the same conversion:
[api-boot-retirement-slate](../slates/builds/api-boot-retirement-slate.md).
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

## Thin Api Wrappers over Object Methods
> **ap** · reach `layer:api` · guard `lint:thin-forwarder` · caught `commit` · live
> **Rule:** Don't add an Api method that relays one object's answer or takes the host first — put the method on the object and narrow locally.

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

## An Api May Not Hand Back Its Table
> **ap** · reach `layer:api` · guard `lint:whole-table` · caught `commit` · live
> **Rule:** Don't return a whole table for the caller to narrow — ask the object whose state changes when the answer does, and name the event that keeps its read current.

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
`PlayerApi.findAvatarByUserId(id)`.

⭐⭐ **The owner is the object whose state changes when the answer
changes** — not whoever happens to hold the table. And a narrow read must
cost in proportion to the ANSWER: **name the event that keeps it
current** (a connection or presence event, a subscribe/unsubscribe, the
write that changes the relation), or it is still a scan behind a new
name. ⭐ The layer that keeps such an answer is `TrackedApi`
([tracked-collections.md](../subsystems/tracked-collections.md)); do not build another.

Worked example — a forum's followers. The wrong fix added
`PlayerApi.followersOf(subject)`, which met the gate's letter and walked
every live avatar to answer it: the scan moved, it did not go. The
followers change when somebody follows or unfollows, so the right fix is
a follower record written at `follow` and removed at `unfollow`, and the
read is a keyed lookup on that record.

⭐ **Three tests decide whether a whole-table read is a defect:**

1. **Does it grow with the world, or with something bounded?** The
   avatar roster grows with *concurrency* and a channel broadcast
   genuinely wants all of it, so `PlayerApi.connectedAvatars()` stays. The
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

## A subject-first Api static for a verb the object could carry
> **ap** · reach `layer:api` · guard `lint:object-verbs` · caught `commit` · live
> **Rule:** Don't add an Api static whose first param is the object it acts on — put the method on the object, forwarding into the Logic.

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
subject-first static fails the build on any Api but `MixinApi`; each method a
mandate keeps has its own line and reason in `object-verbs-allowlist.txt`, and a new
line is a ceiling rise that quotes the owner.
