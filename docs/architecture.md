# Architecture

This doc covers the cross-cutting architectural conventions that apply to
every subsystem in Saxonberg 2.0: how layers separate, how `Manager` vs
`Api` classes differ, how mixins are organized, and how the codebase is
laid out.

For specific subsystems, see [subsystems/](./subsystems/).
For coding antipatterns to avoid, see [antipatterns.md](./antipatterns.md).

## Three-Layer Architecture

```
┌─────────────────────────────────────────────────┐
│ Mudlib Objects (Avatars, Locations, NPCs, …)   │  ← packages/server/src/mud/{lib,obj,cmd}
│  ↓ (always go through)                          │
│ Api Layer (public, static utilities)            │  ← packages/server/src/mud/api/
│  ↓ (may delegate to)                            │
│ Managers (privileged singletons with state)     │  ← packages/server/src/backend/, services/
└─────────────────────────────────────────────────┘
```

The split is enforced at the call-security layer: Api classes are
decorated with `SecurityApi.decorateApiClass(XApi)` and all entry points
pass through that gate. Mudlib code MUST go through the Api layer to
reach managers; direct calls to managers from mudlib are blocked.

The server itself is structured as:

```
packages/server/src/
├── services/        Auth, WebSocket, module loader (services/loader)
├── backend/         Backend (I/O bridge), Application (game logic),
│                    PersistenceManager (singleton)
└── mud/             Mudlib
    ├── api/         ~22 static Api classes (the public surface)
    ├── config/      constants
    ├── lib/         Substrate ONLY — abstract roots, mixins, value
    │                objects, framework attachments. Never instanced.
    ├── platform/    Everything instanceable — anything a template's
    │   │            `class:` names — keyed by its Stuff BRANCH:
    │   ├── thing/     Prop, Coin, Forge, … (+ clusters: material/…)
    │   ├── idea/      registries, catalogues, Conditions, Topics, …
    │   │   ├── api/     the *Logic singletons
    │   │   ├── cmd/     CommandController implementations, by category
    │   │   └── hooks/   persistence around-hooks
    │   ├── agent/     Avatar, NPC, Extra, Cast, …
    │   └── location/  Room, Void, …
    └── world/       a locality's own classes (mirrors its content)
                     (the YAML command VIEWS are content —
                     packages/content/platform/content/platform/cmd/)
```

## api/ vs lib/ — which layer owns this code?

When you're adding a method and trying to decide whether it goes on a
`lib/` class or in an `api/` static, the deciding question is **who has
authority over the answer**.

- **`lib/`** is for behavior whose answer is the host's to choose.
  Subclasses can override it; mixins compose into it; instance state
  changes it. The class or mixin is the authority over what the method
  means for that host.
- **`api/`** is for behavior with a single guaranteed answer. Same
  inputs, same outcome, same caller-visible semantics — every time,
  for every caller. The method body may branch on mixin presence or
  read instance state, but the *contract* doesn't vary by host
  identity.

The diagnostic: **"Could a subclass legitimately want to change what
this method does?"** If yes, it belongs in `lib/`. If no, it belongs
in `api/`. "Has to work the same way every time, with no override
seam" is what an Api guarantees; "has an override seam" is what a
`lib/` class offers.

### Orchestration lives one layer up from raw steps

The corollary that prevents `lib/` from drifting into Api territory:
when a method needs to *walk*, *compose*, or *retry* polymorphic
steps, the orchestration belongs in `api/` even though each
individual step belongs on a `lib/` class.

- **Raw step** = the polymorphic answer. Stays on the class or mixin
  that owns the contract (`Mobile.traverse`, `Zone.lookupField`,
  `Visible.getLongDescription`).
- **Orchestration** = code that calls raw steps, walks results, threads
  state across calls (`LocomotionApi.engageAround`,
  `ZoneApi.getEnclosingZone`, `ContainmentApi.move`).

The smell that flags an inverted layering: **a `lib/` method
`await import(...)`-ing into `api/` to take its next step.** The fix
is to pull the orchestration up into `api/` and have the `lib/` method
call the Api by static import (the Api can statically import the class
as a type-only reference).

Worked example — Zone field inheritance:
- Polymorphic step: `Zone.lookupField` reads own value, defers to
  `Zone.lookupAncestorField`. Subclasses (`RootedZone`) override the
  ancestor step to root the walk. **Lives in `lib/zone/Zone.ts`.**
- Orchestration: "find the nearest enclosing-zone template by walking
  `Template.ancestorPaths`, skip non-folders, singleton-resolve the
  hit." **Lives in `ZoneApi.getEnclosingZone(zone)`** — no
  polymorphism, pure plumbing through `Template` + `StuffApi`.

Before the split, `Zone.getEnclosingZone()` was on the class and had
to `await import(...)` `Template`, `StuffApi`, and `ZoneApi` from
inside the method body to break the load-time cycle. Pulling the
orchestration up to `ZoneApi` removed the dynamic imports from the
`lib/` side; the only remaining cycle-break (a `SpatialZone` lazy
lookup) lives in `api/zone.ts`, where it belongs.

### Three flavors of each layer

`lib/` and `api/` each cover three distinct shapes; the polymorphism
question above resolves cleanly only when you know which kind you're
adding.

> **The placement invariant: nothing instances `/lib/`.** A class that
> a template's `class:` resolves to lives in `platform/<branch>/`, on
> both axes — the `.ts` file and the template path — where `<branch>` is
> the Stuff branch it descends from (`thing` · `idea` · `agent` ·
> `location`). Template rows follow the same shape under the root their
> PACK decides (`/platform`, `/stuff`, `/trade/<industry>`). `lib/`
> holds only what is inherited. Enforced by `pnpm lint:instanceable`;
> the full rule and the eight split classes are in
> [CLAUDE.md § Instanceable Lives in `platform/<branch>/`](../CLAUDE.md).

`lib/` holds:
- **Mixins** — capability shapes (`Containable`, `Sensor`, `Posed`).
  Polymorphic by design.
- **Abstract Stuff roots** — role identity that subclasses inherit and
  nothing clones (`Stuff`, `Thing`, `Location`, `Zone`, `Character`,
  `Creature`, `Modality`). Overridable. When one of these is *also*
  being cloned generically, it splits: the base stays here and a thin
  concrete subclass in `platform/<branch>/` takes the clones
  (`lib/stuff/Thing` → `platform/thing/Thing`,
  `lib/place/Location` →
  `platform/place/Location`).
- **Framework attachments** — objects that ride a Stuff, model nothing
  on their own, and are never template-backed. `lib/stuff/Shadow` is
  the exemplar and a **permanent** exception to "platform/ holds Stuff
  classes": it has its own identity but is never cloned from a
  template, so the placement rule genuinely does not reach it.
  ⭐⭐ **The *instanced but never stamped* carve-out is GONE**
  (template inheritance, 2026-09-25). All three residents were stamped
  then, because all three were clones of rows: `BoundaryAnchor` →
  `/platform/thing/BoundaryAnchor` (a boundary minted its pair at
  `onCreate` — the anchors retired outright with the boundary build,
  2026-11, when each exit became a side of the one boundary),
  `SandboxCrossingExit` →
  `/platform/idea/exits/sandbox-crossing` (a twin over the `lib/`
  base), and `LightningStrike`, which **moved wholesale to
  `platform/thing/`** — its source used to say *"a transient
  single-use vessel … never authored, never persisted"*, which was a
  claim about its LIFETIME and not about whether an author could write
  its prose down. (⚠ A twin does not work for it: `EnergizedMixin.
  conduct` is `@Final`, and an empty subclass of a final-bearing mixin
  is refused at import. Instanceable lives in `platform/<branch>/`, and
  this is now an ordinary case of that rule.) `ExitableVessel` sits here too, deferred: it has no
  `fieldMeta` and no documented authoring path, so it moves to `platform/`
  when a consumer demands a concrete class, not before.
- **Value objects** — pure data + small per-instance math (`Light`,
  `Quantity`, `GeoPosition`, the geography build's `Vantage` — an eye on
  the chart — and `HorizonOverride`). Not Stuff. Lives in `lib/` because it's a domain
  primitive the Api layer consumes.
  ⭐⭐ **A parameterized ALGORITHM is one of these**, and the routing
  build added the first: `lib/place/Traversal` is a walk —
  a frontier, a visited set, three orders and three bounds — with its
  policy supplied by the caller's `neighbours` / `descend` / `fold`.
  It owns no world knowledge and makes no decisions, which is what
  keeps it a value class rather than a logic singleton: there is no
  state to hot-reload and nothing to gate. Its three siblings
  (`KnowledgeGraph` · `TravelProfile` · `RoutePlan`) are ordinary
  value objects over plain data.
  ⚠ Their import list is **gated** (`lint:graph-walks`' second check,
  no ceiling): none of the four may import the world index, which is
  how the evidence firewall became structural rather than a
  convention. A value class with no reach cannot consult anything by
  accident — and that property is also what would let the set move to
  a client unchanged.
- **Named value-object / vocabulary / registry modules** — the
  sanctioned home for a substrate primitive that isn't an instanceable
  `Stuff` but is still *the concept the module exists for*: a value
  class (`Light`, `Quantity`, `Reserve`, and the three the 2026-09
  statics sweep added — `lib/Seeded.ts`'s `Seeded` (the mixer and the
  0..1 draw the whole procedural world is seeded from, which had been
  written out **four times**, kernel plus three packs, so a drift in one
  would have made two subsystems disagree about the same address);
  `lib/Decay.ts`'s `Decay` (exponential relaxation — half-life decay and
  Newton relaxation, **six copies across three tiers**, two of them
  anonymous expressions inside a method that no index could ever have
  found); `lib/collections/`'s four (sweep-2) — `TrackedIndex` (members
  under keys, with the reverse map), `DeadlineQueue` (what is due next, a
  heap), `NameIndex` (what a player's words name, by their letters) and
  `TrackedMark`; see
  [tracked-collections.md](./subsystems/tracked-collections.md);
  `lib/events/EventAudience.ts`'s `EventAudiences` (which listener asked
  about which object); `lib/persistence/WarmedIndex.ts`'s `WarmedIndex` (the
  boot-warmed, synchronously-read index seven record classes had grown
  by hand — ⚠ it owns the STORAGE and deliberately not the WARM, because
  each warm carries the invariant that is the point of its subsystem);
  `lib/spatial/Dimensions.ts`'s `Dimensions` — a thing's size as a box
  (`width · depth · height` m) with the tape-measure reads on it
  (`crossSection`, `fitsThrough`, `orientationWithin`, `hangingWidthM`)
  and the `SIZE_DEFAULTS` dials beside it; its proportions come from the
  `shape` documents (`lib/spatial/Shape.ts`'s `Shape` value class over
  `/platform/shapes/<name>` — `rod` · `sheet` · `block` · `round` ·
  `flexible`; a sixth shape is a file, no code; no longer an instanceable
  Idea since W10j) — see
  [size.md](./subsystems/size.md);
  `lib/description/NounPhrase.ts`'s
  `NounPhrase` — a stem, a register and a count, from which the article,
  the definite form, the possessive and the plural all derive;
  `lib/persistence/SchemaDoc.ts`'s
  `SchemaDoc` — the parsed, validated form of one authored collection
  description, no `fs` and no YAML parser, so the three readers hand it
  an already-parsed object; and the rubber build's two —
  `lib/spatial/Exposure.ts`'s `Exposure` (the one face rule over a
  place's construction: top, faces, `holdsAir`, `rainReaches`, sky light)
  and `lib/material/Crosslinking.ts`'s `Crosslinking` (the cure curve as
  data on a feedstock material), see
  [construction.md](./subsystems/construction.md) and
  [rubber.md](./subsystems/rubber.md)), an enum-like vocabulary plus
  its validation array (`lib/persistence/Collections.ts`'s
  `Collections` — collection *names*, no driver and no I/O, which is
  why it lives here and `backend/PersistenceManager` re-exports it
  rather than owning it; **generated** from the schema docs, along with
  `CollectionPolicy.ts` and `ResetPolicy.ts`), or a platform-wide
  registry (`lib/mixin.ts`'s
  `Mixins`, `lib/paths.ts`'s `TemplatePaths`). ⭐ `lib/supply/SupplyState.ts`
  (the water build) is the clearest case for why the *kernel* is the home:
  six words (`dry` · `cut` · `frozen` · `fouled` · `off` · `overdrawn`), a
  precedence order and a reporting interface, with **no logic at all** —
  it lives here because two different packs have to fail in the same
  words, and a vocabulary each pack declares for itself is two
  vocabularies. Success is deliberately *not* in the list: a working
  supply reports `null`, so "fine" can never be mistaken for a named
  state. ⭐ `lib/creature/FeltLadder.ts` (the sleep build) is a value class
  over an ordered band list: *speak once per worsening, once on recovery*,
  the cue rule breath and sleepiness share (runtime state, never
  persisted). ⭐ `lib/sleep/SleepHabit.ts` (organism-sleep) is a value
  class over a species row's fields — *how a kind sleeps*: need, bout,
  standing, depth, cover, band — with pure reads (`phaseAt`, `due`,
  `placedAt`, `wakesTo`) that take the hour and the dials as arguments, so
  it consults no Api and no clock ([sleep.md](./subsystems/sleep.md)). ⭐⭐ `lib/behavior/Urgency.ts` and
  `lib/employment/CallPolicy.ts` (the agent-coordination build) are the pair
  that shows why both halves of this category are one category. `Urgency` is a
  **value class over a vocabulary**: four bands (`idle` · `wanted` ·
  `pressing` · `critical`) with `rank()`, `isCandidate()` and
  `outranks(other, kind, otherKind)`, plus the five `TASK_KINDS` and their
  order — the arbiter's whole comparison, so the rule that decides which
  brain acts is one readable object rather than a sort predicate buried in
  `Behaved`. ⚠ It ships **no `static idle()`**: `lint:lib-statics` is a
  ratchet and refused the 338th static, so call sites write
  `new Urgency('idle')`, which is the gate doing its job rather than an
  omission. `CallPolicy` is the vocabulary half — two words
  (`regulars` · `rota`) with the `CallRequest`/`CallVerdict` shapes the
  house answers over, living in the kernel for exactly `SupplyState`'s
  reason: a venue pack must not invent its own word for *who comes over*.
  ⭐ `lib/travel/TravelNode.ts` (the TPA reform) is the same
  argument one step further: an `interface` naming the two methods a
  travel network answers (`ride` · `renderDepartures`), probed
  structurally at the one place that asks — so the kernel's `teleport`
  verb can hand a ride to the `tpa` pack's terminal **without either
  side importing the other**. (The probe was `TravelNodes.of` until the
  2026-09 statics sweep found it had exactly one caller and inlined it
  there; the SHAPE is the contract, not the helper.) A kernel verb may not import a pack; it may declare the shape
  it will talk to. See [content-packs.md](./subsystems/content-packs.md)
  § How a kernel VERB reaches pack behaviour. This is the fourth
  category named so that an orphan type/constant has a home other than
  the forbidden `types.ts` / `constants.ts` reflex — see
  "One concept per module" below.

⚠⚠ **The index cannot live on the `XLogic` singleton** — the obvious-looking
home. A logic singleton is *stateless by construction* so a hot reload can
replace it and the next `singletonSync` builds a fresh one; a warmed index
there would be **silently dropped on every hot reload**. That is why
`WarmedIndex` exists (graduated from the value-object-statics slate, 2026-09),
and why the storage of every tracked collection is on `TrackedRegistry`, an
Idea, and never on the logic that declares it
([tracked-collections.md](./subsystems/tracked-collections.md)). An order of
writes is the same: it stands on the record (`Document.inTurn`) or on
`StoredDocument`, never on a logic (`lint:logic-state`, `lint:turns`).

`api/` holds:
- **Pure utilities** — no Manager, just functions
  (`NavigationApi.parseDirection`, `MmlApi.escape`,
  `PathPatternApi.match`).
- **Manager wrappers** — gates to a privileged singleton
  (`PersistApi`, the call-security chokepoint over `PersistenceManager`).
- **Stuff orchestration** — operates on Stuff, threads polymorphic
  steps (`StuffApi`, `ContainmentApi`, `LocomotionApi`, `ZoneApi`).
  This is where the orchestration-vs-step decision bites.

> **`api/` is functions + the types they speak — nothing instanceable.**
> An `api/` file exports its static `FooApi` class and the call-shape
> types its signatures use, and nothing else. Value/builder classes,
> collections, and error classes that once lived in `api/` are `lib/`'s
> domain, concept-colocated, re-exported (value re-export) from the
> face so callers still reach them through the Api: `Scene` →
> `lib/message/Scene.ts`, `Mml` → `lib/message/Mml.ts`, `Prose` →
> `lib/prose/Prose.ts`, `PathTrie` → `lib/collections/PathTrie.ts`, and
> the error classes (`ContainmentError`, `PromptCancelledError`,
> `SourceTreeSandboxError`, `TemplateError`) to their concept's `lib/`
> module. Domain-concept *types* are likewise *defined* in `lib/` with
> their concept and re-exported type-only from the face; only pure
> call-shapes with no domain home (the `ScheduleHandle` precedent) are
> defined in the api file.

### The Api ↔ logic-singleton split

> **The post-sweep Api-tier mandate (the Api OO sweep, 2026-09).** An
> Api's public statics are limited to the four mandates: key/string
> resolvers, lifecycle (create/destroy/mint), wire/boundary plumbing,
> and cross-object orchestration. **A verb whose first parameter is the
> one Stuff it acts on lives ON that Stuff** — the owner mixin (or
> class) carries the method and forwards into the same logic singleton
> the facade reaches (the host object is a face, resolved via
> `StuffApi.singletonSync` — the `Energized`/`Combustible` pattern),
> with the logic's per-method gate widened
> `AnyOf(<api>, FromMixin(<host>, { where: caller === args[subject] }))`.
> Enforced by `pnpm lint:object-verbs` (CI-gating, zero census); each
> static a mandate keeps has a line of its own, with its reason, in
> `scripts/object-verbs-allowlist.txt`. See
> [antipatterns.md § A subject-first Api static](./antipatterns.md).

An `Api` carries identity three ways an unsettled organizational layer
shouldn't — it holds the logic, it anchors the generated docs, and it's
where types live. The surface-architecture refactor relocates all three
so the `Api` becomes what it actually is: a **thin, typed, secured
forwarding shell**. Each convertible Api's public statics forward to a
stateless `Stuff` **logic singleton** that holds the implementation:

```
FooApi (api/foo.ts)              static forwarders + decorateApiClass + types
   ↓  StuffApi.singletonSync('/platform/idea/api/foo', factory)
FooLogic (platform/idea/api/FooLogic.ts)   the logic — a stateless Stuff, @internal,
                                 instance methods gated to FooApi, HMR-able
```

The logic singleton is a `Stuff` (a runtime class, so `platform/idea/api/`),
extends **`ApiLogic`** (a thin `Idea` subclass shared by every logic
singleton; its job is to make them residency-exempt — see
[residency.md](./subsystems/residency.md)), composes **no**
`onCreate` (statelessness is load-bearing — `dest` is the
reload invalidator), is marked
`@internal` *on the class declaration*, and gates each public method
`@CallSecurity(FromModule('/api/<feature>#<Feature>Api'))`. Protected
internal logic that used to crowd the Api's TypeDoc surface now lives
here, off the documented surface. See
[hot-reload.md § Api logic singletons](./subsystems/hot-reload.md#api-logic-singletons-objapifeature)
for the HMR mechanics and
[call-security.md § The api↔logic-singleton recipe](./subsystems/call-security.md#the-apilogic-singleton-recipe)
for the gating recipe (per-method gate, self-call gotcha, the `ApiOnly`
widening). A handful of bootstrap-cycle and bootstrap-special Apis stay
static classes (documented in call-security.md).

### One concept per module — definition site vs import site

A module exists to define exactly one **named concept**; the filename is
that concept's name; the concept is the primary export. Every other
export is a supporting member of that one concept — the types its surface
speaks, the constants it's parameterized by. A type or constant is never
itself the reason a module exists (unless the concept *is* a value object
/ registry — then the module is named for it). `types.ts`,
`constants.ts`, and barrel `index.ts` are forbidden by construction on
the consumed surface.

This separates two questions that the old "where does this type live?"
debate conflated:

- **Definition site** is dependency-driven — a type may be *defined* on a
  cycle-breaking dependency leaf, wherever the runtime graph forces it.
- **Import site** is the *face*: any author-facing type is re-exported
  (type-only — erased, no runtime edge, can't cycle) from *every* Api or
  mixin whose signature speaks it. "Look where you'd use it" always
  finds it; you never have to out-guess a canonical home.

Constants are the asymmetry: a re-exported constant is a runtime value
(a real `api → definition` edge that *can* cycle), so **constants are
placed, not re-exported**. See [antipatterns.md](./antipatterns.md) for
the `<Concept><Role>` naming rule that lets you guess a type's face from
a bare name.

### Path-resolved modules — brains, and now wiki components

Two module families are **not imported by anything**. They are resolved
by path, per invocation, through `StuffApi.resolveExport(path, name)`,
so adding one is dropping in a file and there is no registry to edit —
and so hot-reload propagates without a restart.

| family | home | sole export | resolved by |
|---|---|---|---|
| **brains** | `lib/behavior/<verb>.ts` | `export const brain = class {…}` | `BehavedMixin`, per fire |
| **wiki components** | `lib/wiki/components/<name>.ts` | `export const component = class {…}` | the wiki render pipeline, per occurrence |

Both are **named class-expressions**, and that is load-bearing rather
than stylistic: the hot-reload registry retains only class-like exports,
so a plain object or an arrow function would silently fail to
re-resolve after a reload. Both are duck-typed at the call site rather
than `instanceof`-checked, for the same reason — after a reload the
constructor identity differs from any reference held elsewhere.

⚠ A component's tag name becomes its **module basename**, so the
`[a-z][a-z0-9-]*` charset rule in `api/mml/tags.ts` is a security
boundary, not tidiness: `../`, slashes and dots must be unrepresentable
*before* any resolver sees the string, not sanitised after.

⚠ A component receives **no reader identity** — see
[wiki.md](./subsystems/wiki.md) § the reveal model. That absence is what
keeps the reveal model to one gate instead of N.

### Export discipline & the sanctioned-exception registry

The surface is now normalized: **every module exports classes and types
only** — the one concept it defines (a class) plus the types and
constants its surface speaks. **There are no free-floating exported
helper functions.** A would-be helper folds into the owning `Api` (as a
static method), the owning class, or a value-object — never a loose
`export function`. This is what makes the whole surface discoverable and
what feeds the `help`/doc system: *callable == visible == cared-about*.

Three kinds of exported function are **recognized categories**, not
exceptions — they're how those categories are spelled:

1. **Mixin factories** — `export function FooMixin(Base)` in
   `lib/<subsystem>/`. The mixin module category (the `Mixin` name suffix
   is the marker the lint keys on).
2. **Decorators** — the factories in `lib/security/decorators.ts`
   (`CallSecurity`, `Unshadowable`, `Final`, `Shadowing`,
   `ShadowSecurity`) and `lib/security/RequiresActive.ts`, plus `law` in
   `lib/governance/LawBinding.ts` (the owner-signed-off governance
   decorator: code bound to the clause of law it enforces — inert, not a
   security concern). A decorator is a function by nature; these three
   files are the decorator homes.
3. **Sealed-subdir pipeline internals** — `api/mql/**` and `api/mml/**`
   are an Api's private impl package: only the parent face (`api/mql.ts`
   / `api/mml.ts`) may import them (a separate `no-restricted-imports`
   rule enforces the seal), so inside the seal they're ordinary modules
   that export functions freely.

Beyond those, a genuine **ad-hoc exception** must be marked **at its
site** with `eslint-disable-next-line no-restricted-syntax -- <reason>`.
The disable comments *are* the registry — grep
`no-restricted-syntax` under `src/mud/{api,lib}` to enumerate the live
set. Two kinds are recognized:

- **Test-only white-box exports** — a function exported solely so a
  white-box unit test can exercise an internal stage. Today:
  `api/prompt.ts#buildPromptContext`,
  `api/command.ts#validatePhaseEffect`/`collectPhaseEffects`,
  `api/subscription.ts#resolveFieldSet`/`collectSubscribableFields`/`projectFocus`,
  `lib/command/parsers/msh.ts#detectEmotePrefix`/`stripEmotePrefix`,
  `lib/description/Visible.ts#senseStripAugmenter`.
- **DI injection seams** — a backend→mudlib wiring slot a free function
  fills at boot. Today: none (`setClientStateUpdatePush` retired with the
  one subscription protocol, navigation-server W1 — the push is a poke on
  the client-state source).
- **Logic-singleton sibling cross-imports** (`no-restricted-imports`) — two
  logic singletons in one subsystem that must reference each other's class
  *identity* for a framework allowlist, which the facade can't broker.
  Today: none — the one pair (`ConsumerLogic` ↔ `ProducerLogic`, the
  shared `CommandDispatchedEvent` tap's subscriber allowlist) retired with
  the taps; the dispatch lock is `LaborLogic`'s alone (Standing — Make and
  Play). A new one opts out with
  `eslint-disable-next-line no-restricted-imports -- <reason>`.

**Enforcement.** ESLint rules (`.eslintrc.js`): `api/*.ts` bans exported
functions / function-consts; `lib/**/*.ts` bans the same, exempting
`*Mixin` factories by name and the three decorator files by path; a
`no-restricted-imports` rule forbids importing `platform/idea/api/*Logic`
singletons anywhere except each logic's own `api/*.ts` facade (and
`__tests__`, which white-box logic internals). All opt out only via an
`eslint-disable` + justification. (The gate-string resolver and the
sealed-subdir rule round out the [lint family](#cross-references).)

**The ask-first rule.** Introducing a *new* exception — anything that
needs a fresh `eslint-disable no-restricted-syntax`, or a file that
doesn't fit the [module taxonomy](#) — is a drift risk by definition.
**Do not add one autonomously: surface it to the user and get explicit
sign-off first**, then record it here with its reason. The lint failing
on a new exported helper is the tripwire that forces this conversation.

### Where types live — colocate with the author

A type's "author" is whoever defines what fields, methods, or
variants it has. Types live with their author, never in a separate
shared barrel.

| Type describes... | Lives in |
|---|---|
| A mixin's public shape (`Containable`, `Sensor`, `Vocal`) | The mixin file in `lib/<subsystem>/` |
| A `lib/` class's surface or its value-object form (`LightBand`, `VisibilityDetail`, `VisionProfile`, `Unit`, `TagTableEntry`, `RecencyBucket`) | The class file in `lib/` |
| An Api's contract — inputs, outputs, options, accumulators (`CommandContext`, `StartResult`, `EmissionData`, `ShadowQuality`) | The Api file in `api/` |
| Cross-process wire format | `@saxonberg/types` |

No `types/` folder under `mud/`. The colocation rule keeps the contract
next to whoever can evolve it; a barrel would let any file scatter
new types anywhere and rot the authorship signal.

> **Definition vs import, restated for types.** The table above is the
> *definition* site (the author's module). The *import* site for any
> author-facing type is the **face** — re-exported type-only from every
> Api/mixin that speaks it (see "One concept per module" above). Where a
> dependency cycle forces a type's definition off its conceptual home,
> it still re-exports from the face, so consumers never chase it.

The recurring mistake to avoid: a type drifts to `api/` because
"the Api uses it first" — but the type describes a `lib/` concept
the Api just *consumes*. Move it back to where the concept is
authored, and `import type` it from the Api file.

### Dynamic imports as a cycle smell

`await import(...)` has two legitimate uses and one antipattern.

Legitimate:
1. **Loading authored content** — controller URLs, HMR module reloads,
   `StuffApi.loadClassByPath` resolving a template's `class:` field at
   runtime. These paths aren't in the static graph by design; the code
   they reach is content, not framework.
2. **Cycle-breaking at the `api/` layer** — when an Api orchestrator
   uses `instanceof X` against a `lib/` class that itself extends a
   class the Api references (`api/zone.ts` instanceof-checking
   `SpatialZone`, where `SpatialZone extends Zone` and `ZoneApi` is
   reachable from `Zone.lookupAncestorField`). Lazy-loading the
   subclass inside the method body is the correct fix; document the
   cycle with a comment so it isn't deleted later.

Antipattern:
3. **`lib/` dynamic-importing `api/` to take its next step.** This is
   inverted layering; the orchestration belongs above the polymorphic
   step. Fix by moving the orchestration up into the Api and calling
   the Api by static import from `lib/`.

When you find a `lib/` file with `await import('../../api/...')` inside
a method body, treat it as a refactor target, not an established
pattern.

### ⭐⭐ MQL is a VIEW over the model, never a home for behaviour

> **Anything expressible in MQL must also be expressible by function
> call.** A predicate, a filter atom or a chain operator *delegates*
> to `lib/` or `api/`; it never owns an algorithm, and nothing may be
> reachable only by writing a query.

Three layers, three jobs, and the query language is the thin one:

| layer | owns |
|---|---|
| `lib/` | the **interfaces** — what an object is and what it can answer about itself |
| `api/` | the **statics** — orchestration across objects, the gated door |
| MQL | a **query language on top of both**, and nothing else |

The shipped predicates are the standard, and every one of them is a
one-liner over something a caller could have invoked directly:

```ts
isLiving  → MixinApi.isMobile(target)
isVisible → isHere(target, giver) && PerceptionApi.perceives(giver, target)
isMine    → the Chattel stamp, else ParcelApi.coveringParcelOfSync(path).owner
```

⚠ **Why this needs saying.** The pull is real and it is seductive: a
listing filter, a targeting rule, a reachability walk — each feels
like "a query", and MQL is where queries live. But a rule that only
MQL can express is a rule **no controller can call, no test can
assert against directly, and no author can reach from code** — and it
is invisible to the player twice over, because they can neither see
the algorithm nor invoke it another way.

The placement build nearly did exactly this. `Container.getLooseContents()`
— the presentation filter that keeps a bottle on the back-bar out of
the room listing — was briefly proposed for deletion in favour of an
MQL `:loose` predicate. That would have been the first case of MQL
owning behaviour nothing else could reach. The correct shape is both:
the method lives on `Container` (it reads one container's own list, so
it is a method by the test above), and a `:loose` predicate, when it
lands, is one line that calls it.

⭐ **The corollary, which is the useful half:** when a rule is NOT
expressible in MQL, that is worth interrogating rather than routing
around. A hand-rolled loop in a controller usually means either a
missing predicate (add it, delegating to the method) or a rule the
player cannot see and would not predict. The second is the more
common finding.

## Manager vs Api

The codebase uses two distinct class shapes for non-domain behavior. The
distinction is **how privileged the class is**, not how stateful.

### Manager — Privileged Singleton

A `Manager` owns state, performs business logic, and is reachable only
from privileged code (other managers, `Backend`, `Application`, the Api
layer). Typical shape:

```typescript
export class XyzManager {
  private static instance: XyzManager;
  private someState: Map<string, SomeType>;

  private constructor() {}

  static get(): XyzManager {
    if (!this.instance) this.instance = new XyzManager();
    return this.instance;
  }

  // business logic methods
}
```

Examples: `PersistenceManager`, `ConnectionManager`, `Backend`.

### Api — Public Static Utility

An `Api` class is the public-facing entry point that mudlib code uses.
It's a class of static methods, decorated by
`SecurityApi.decorateApiClass(XApi)`. Some Apis are pure delegators
(thin wrappers over a Manager); others own significant logic
(`StuffApi`, `MixinApi`, `MessageApi`).

```typescript
export class XyzApi {
  static getSomething(id: string): SomeType | undefined {
    return XyzManager.get().getSomething(id);
  }
}

SecurityApi.decorateApiClass(XyzApi);
```

⭐ **Readiness is declared** (documents path-identity, 2026-11): an Api
whose reads stand on a dictionary says so — `static readonly needs:
readonly ApiNeed[]` (a catalogue path or a loader) — and `AppBootstrap`
readies every Api's needs once at boot (load-on-use W10); `decorateApiClass`
still makes every async static await them. No Api hand-rolls its own
warm-up, and no class ever readies its Api's data. See
[call-security.md](./subsystems/call-security.md).

Examples: `StuffApi`, `ConnectionApi`, `MixinApi`, `MessageApi`,
`ContainmentApi`, `MqlApi`, `SubscriptionApi`, `PromptApi`,
`MudlogApi`, `CommandApi`, `CommandLineApi`, `ProxyApi`,
`SecurityApi`, `ShadowApi`, `ExecutionContextApi`, `ModuleApi`,
`NavigationApi`, `PathPatternApi`, `ScheduleApi`, `SchedulerApi`,
`TemplateApi`, `ZoneApi`, `MmlApi`, `PlayerApi`,
`PersistApi` (the gated chokepoint over `PersistenceManager`,
`lint:pm`-locked — see [persistence.md](./subsystems/persistence.md)),
`RenownApi`, `ForumsApi`, `SubjectApi` (the latter two each forwarding
to a `ForumsLogic` / `SubjectLogic` logic singleton; see
[forums.md](./subsystems/forums.md)), `StandingApi` (standing for every
chamber — the reads, the play log's `LaborLogic` (Make's raw input),
and the standing ledger's `StandingLogic`, which every chamber's lines
are written by since Standing — Make and Play retired `ConsumerLogic` — see
[standing-ledger.md](./subsystems/standing-ledger.md)), `ProvenanceApi` (→
`ProvenanceLogic`; the authorship ledger) — see
[influence.md](./subsystems/influence.md) and
[provenance.md](./subsystems/provenance.md). (`InfluenceApi`,
`ConsumerApi`, `ProducerApi` and `CapitalApi` were folded into `StandingApi`
by the capital faucet, 2026-12.) `SocialApi` (→ `SocialLogic`; the attention-management
layer — the shared `ruleFor` resolution, the display-lensing occupant
formatter, the login presence relay — see
[social-graph.md](./subsystems/social-graph.md)). `StudioApi` (→
`StudioLogic`; the CMS **composition** surface — effective-mixin-set + authorable-field
description, the blueprint catalogue, and the class scaffold/commit path — the
`CmsApi`/`CmsLogic` twin; see [studio.md](./subsystems/studio.md)).
`CardApi` (→ `CardLogic` → the `CardRegistry` state singleton; the right
column's card feed — one birth path gated on a command view's
`opens_card:`, one relevance-window sweep, and the subscription handle a
live card owns; see [card-surface.md](./subsystems/card-surface.md)).

**The subscription protocol** is the second wire channel alongside prose /
dispatch-response, and the ONE wire for every state push (navigation-server,
2026-11). Inbound `subscribe` / `unsubscribe` name a SOURCE by template path;
`SubscriptionRegistry` (the session verbs on `Interactive`, `SubscriptionApi.poke`)
holds the per-session table, `rev` and the three emits; a source is a
singleton composing `SubscriptionSourceMixin` (`lib/subscription/`) — the MQL
and forum registries, `ClientStateSource`, `PressFeedSource`, `MapCopySource`,
`WhereaboutsSource`. ⭐ **One Api for all of it, `SubscriptionApi`** (over
`SubscriptionLogic`): every producer pokes through it, and it carries the
subscribable-field projection and the MQL source's one-shot query — a
source never gets a facade of its own. See `docs/subsystems/subscription.md`.

`PromptApi` is the third wire-side substrate. Server callers
`await` an interactive prompt (`choice` / `confirm` / `text` /
`mqlObject` / `mqlMany`); inbound `prompt-response` /
`prompt-cancel` messages route directly to the substrate (bypassing
the command bus); outbound envelopes ride the same
`MessageApi.sendEnvelope` channel as dispatch-response and
subscription deltas. Disconnect cleanup cancels MQL subscriptions
THEN prompts THEN removes the Interactive (so envelopes can
address the Interactive throughout the cancellation). See
`docs/subsystems/prompt.md`.

### When to Create a New One

- **Manager** when you need a singleton with privileged state and
  business logic; access restricted to core infrastructure.
- **Api** when you need a public interface; stateless or
  safely-cacheable; mudlib should be able to call it.
- **Both** when you have privileged state/operations *and* need safe
  mudlib access — the Api wraps the Manager.

### Notes on the Pattern

- **Backend is I/O only**, not a database passthrough. `Backend.send`,
  `Backend.broadcast`, and `Backend.handle*` are the surface.
  Persistence calls go through `PersistenceManager.get()` directly from
  privileged code.
- **`StuffApi` does own state** (the `objectsById` registry). That's
  the documented exception — registry membership is a public concern.

## Backend → mudlib import discipline

Backend is the privileged layer; mudlib is the upper layer. Imports
flow upward (mudlib → Api → Manager). Backend code that reaches
into `mud/` for shape or data inverts the layering and should be
held to a tiered standard:

1. **`mud/api/*` — always free game.** Apis are the engineered
   handshake; backend Managers naturally call into them. Importing
   `StuffApi`, `EventApi`, `ExecutionContextApi`, etc. is the
   intended pattern.

2. **`mud/lib/*` types via `import type` — fine.** Shape information
   only; no runtime dependency. `import type { Stuff, User,
   Interactive, CommandContext }` from backend is normal — these
   are framework primitives, not gameplay. Runtime `import { ... }`
   of a `mud/lib/` value is a smell unless it's a cross-cutting
   framework primitive (`CallSecurity`, `SecurityPolicies`).

3. **`mud/lib/*` runtime values that are mudlib data or
   configuration — invert it.** When a manager needs a list, table,
   or manifest authored in mudlib (so lower-level developers can
   edit it), the *type* belongs to the manager (the consumer); the
   *data* belongs in mudlib and imports the type back. Mudlib →
   backend for the type, never backend → mudlib for the type.

   `BootstrapManager` + `PackApi.bootManifest()` is the worked example:
   `BootstrapEntry` is exported from `BootstrapManager`; the pack tier
   imports it and derives the manifest from each installed pack's
   `boot:` list (`mud/bootstrap.ts`, the former hand-written array,
   retired in content-packs wave 3). Backend doesn't reach into mudlib
   for the shape; mudlib doesn't have a competing definition.

4. **`mud/platform/*` classes — tech debt.** `instanceof Avatar`,
   `Avatar.getTemplatePath()` from `Application` couples backend to
   gameplay. Pragmatic for now (the network → gameplay bridge has
   to land somewhere) but flag and migrate to mixin predicates
   (`MixinApi.isHasInteractive`) and Api lookups when the surface
   stabilises.

For load-time cycle breakage, `await import(...)` inside a method
body (see `PersistenceManager.dispatchSave` and friends) is the
established escape hatch — keeps the static graph clean while the
runtime call still resolves.

## The import boundary

The rule in one line: **nothing under `src/mud/` imports anything from
outside `src/mud/` — Node built-ins included — except the Api layer,
which imports and wraps.**

This is the classic driver/mudlib split stated for our tree. Mudlib code
**cannot import a capability**: no filesystem, no network, no child
process, no code-eval. It asks the gated Api surface, or it does without.
(The rule checks imports; see *What this rule does not cover* below for
what that leaves open.) The
rule is the import-graph twin of call-security — call-security governs
*who may call what at runtime*, this governs *what a module can reach at
all* — and together they are what makes the sandbox and wizard
code-trust story checkable rather than aspirational. Authored code that
can only import mud modules can only do what the Apis gate.

Enforced by `pnpm lint:imports` (`scripts/check-mud-imports.ts`),
CI-gating. A script rather than an ESLint rule for the same ESLint-8
reason as `check-gate-strings`, and because `no-restricted-imports`
cannot express "a relative import that escapes this subtree" without a
resolver plugin. `--report` prints crossings grouped by module and file.

⭐ **And at runtime** (cms D24): the rule itself — tiers, allowlists, the
built-in / package classification — lives in
`src/services/loader/import-rule.js`, and the loader hook's `resolve`
reads it for every import a `mudlib` or `pack` file makes, judged by what
the import resolves to. A refused import fails the importing module's
load (a boot, a reload, a clone's class) with *"<file> may not import
<specifier>: the game's own code reads the database, and reading around
it breaks Access Act 6.1."*; `eval`'s code says the same with `eval` in
the file's place. The lint and the guard share one table test. The three
host reaches that are not imports — `process`, `globalThis`,
`.constructor.constructor` — are `lint:host-escapes`.

### The tiers

| Tier | Files | May import |
|---|---|---|
| **mudlib** (the default) | `lib/`, `platform/` outside `platform/idea/api/`, `world/`, … | relative imports resolving inside `src/mud/`, `@saxonberg/types`, and any `import type` |
| **Api** | `mud/api/**` **and** `mud/platform/idea/api/**` | the above, plus an enumerated set of Node built-ins and npm packages, plus `backend/` |
| **test** | `**/__tests__/**` | unrestricted |
| **pack** | `packages/content/<pkg>/src/**` (tests unrestricted) | `@saxonberg/server/<subpath>` only where the server's `exports` map serves it (the pack import profile: `mud/lib/*`, `mud/api/*`, `mud/platform/{thing,idea,agent,location}/*` minus `platform/idea/api/**` + `hooks/**`), `@saxonberg/types`, a pack it depends on; relative imports inside its own `src/`; no Node built-ins — see content-packs.md § The capability rung |

The Api tier is **both halves of the `XApi` ↔ `XLogic` split**, not just
`api/`. `api/` is the thin non-HMR forwarding shell; the logic singleton
is where a capability actually gets used (`CommandLogic` enumerating YAML
views, `PackLogic` reading pack files, `GitLogic` driving `simple-git`).
Exempting only `api/` would force the wrap to forward *backwards* into
logic that could not do the work. This tier is already the `@internal`,
gated one — the boundary and the doc-visibility boundary coincide, which
is the `callable == visible == cared-about` invariant again.

Two deliberate softenings:

- **`import type` is exempt everywhere.** It is erased at compile time
  and confers no runtime capability. The rule is about capability, not
  vocabulary — `import type { BootstrapEntry }` from backend is fine.
- **Both allowlists are enumerated, not open.** A new built-in or npm
  dependency in the Api tier is a deliberate edit to `import-rule.js`. That is
  the tripwire that forces the conversation, the same discipline as the
  export-discipline registry. Driver-level packages (mongodb, express,
  ws, passport) are on no tier's list: they belong to `backend/`.

Dynamic `import()`, `require()` and `createRequire` ride the same matrix
— a soundness hole there would make the whole rule decorative.

### Naming a file without reaching for one

The recurring mudlib need is "load the authored data file that ships next
to me" — a char-gen roster, a theme catalogue, a command schema. The
answer is the synchronous shipped-resource face on `SourceTreeApi`:

```typescript
SourceTreeApi.readYamlResource<CharGenConfig>(
  import.meta.url,
  '../../../config/char-gen.yaml'
);
```

`import.meta.url` is a **language construct, not an import**, so a mudlib
module can name its own location without leaving the tree; the read
happens in the Api tier, sandbox-checked. Siblings: `readResource`,
`readJsonResource`, `parseYaml` (for text already in hand — a command
argument, a CMS field), and the pure path arithmetic `toMudPath` /
`resolveFrom`.

### No exceptions

There is no exception registry (the last, empty one went with the
runtime guard, which has no switch), and the rule is enforced with no
carve-outs at all. Getting there took one more pass than
expected, and the pattern that dissolved every hard case is the same one:

> When a mudlib module holds a capability, the part that *needs* the
> capability is almost always smaller than it looks — and the part that
> doesn't is the part worth keeping in the mudlib.

Four modules looked like irreducible exceptions because their whole
purpose was the library they imported. Each split cleanly anyway:

| Module | Held | Now |
|---|---|---|
| `lib/script/EvalScript` | `node:vm` | `ScriptApi.compileSandboxed` / `runSandboxed` over an opaque handle. The **sandbox allowlist and the receiver bindings stay in the mudlib** — deciding what the sandbox contains is policy, and assembling it is plain object work. Only `createContext` / `new Script` / `runInContext` moved. |
| `lib/prose/Prose` | `liquidjs` | The Liquid engine and its filter set moved to `ProseLogic`; `Prose` kept the value-object half (source string, opaque compiled handle, Mml-typed render). |
| `lib/persistence/EncryptedStringMarshaller` | `crypto` | `PersistApi.sealString` / `unsealString` — encrypt-at-rest is a persistence concern. The marshaller kept the envelope validation and the `Marshaller` shape. (A standalone `CryptoApi` was considered and rejected long before this; folding into the owning subsystem's face is what that decision implies.) |
| `lib/command/CommandDefinition` | `ajv` | `CommandApi.validateCommandView` — the command subsystem validating its own spec format. The value object kept every structural invariant it checks *after* the schema. |

The two persistence-framework files (`lib/persistence/Document`,
`lib/stuff/Template`) that imported `PersistenceManager` on the grounds
that they *are* the data layer now route through `PersistApi`, whose
surface already covered every call they made — a migration its own
docstring had anticipated. That also let `check-pm-access.ts` drop two
allowlist entries: **the mudlib now has no path to persistence except
the facade.**

The recurring shape of the fold is an **opaque handle**: the Api compiles
or seals, hands back a branded type with no structure
(`CompiledSandbox`, `CompiledProse`), and the mudlib holds it only to
hand it back. The mudlib keeps the policy and the vocabulary; the Api
keeps the capability.

**Ask before adding the first exception.** The mechanism is still there,
and a genuine one is a one-entry edit with its reason recorded — but the
answer has so far always been "fold it into an Api," and the lint failing
is the tripwire that forces that conversation.

### What this rule does not cover

It governs **imports**, so ambient globals stay reachable from the
mudlib: `process` (and `process.env`), `Buffer`, `console`, `globalThis`,
and timers. Some of those are load-bearing and fine (`Buffer` is inert
data handling; `ScheduleApi` already owns timers by a separate rule).

`process.env` is the one worth naming, because mudlib code reads it
today: `platform/idea/registry/AccessRegistry.ts` (the wizard / archwizard / streamer
allowlists), `platform/idea/registry/OfficeRegistry.ts` (the founder identity), and
`platform/idea/registry/ReactionRegistry.ts` (`NODE_ENV` / `VITEST`). Those are deliberate
and unaffected by this rule — but note the shape: a module that can read
`process.env` can also write it, and `globalThis` reaches further still.
Closing that needs a different mechanism (a lint on identifiers, or a
real module sandbox), not this one.

So: a strong **architectural** boundary — it makes the capability
surface finite, reviewable, and gated — but not a security perimeter.
Read the two claims separately.

**Tests are blanket-exempt** (`**/__tests__/**`), deliberately: they are
not shipped mudlib and already reach for white-box seams by design. If
that wants tightening later, the target is banning `../backend/` *value*
imports from test files (~10 at the time the rule landed) while leaving
`import type` and the test-only deps alone.

## Class Hierarchy

### Top-level branches

Every concrete `Stuff` subclass MUST extend through exactly one of
five top-level branches, each capturing a distinct role:

```
Stuff (base — runtime ID, FINAL destroy, construction sentinel)
  ├── Idea          incorporeal identity (Exit, Login, Zone, …)
  ├── Thing         physical MATTER in a place (describable, addressable,
  │     │           Detailed, Tangible, Wet, Shaped, Containable) — a floor,
  │     │           a hearth, a yard wall, a shop counter
  │     └── Good a GOOD: matter you can carry off, and therefore own
  │           │     and hide (Chattel + Concealable)
  │           └── Vessel  a Good that also holds things (Container) —
  │                       matter outside, a place inside
  ├── Location      stationary place — pure space, NOT matter (not Tangible)
  ├── Agent         runtime active object — ⭐ can act ON ITS OWN BEHALF
  │     └── Creature        a LIVING body (Livestock, Beast, Character)
  │           └── Actor   a body that ACTS — moves, perceives, fights
  │                 ├── Beast      an animal: it has a brain, it is nobody
  │                 ├── KeptAnimal an animal somebody keeps
  │                 └── Character  a body that is SOMEBODY
  │                       └── ShelledCharacter  + a command line
  │                             └── Avatar   (abstract) a human drives it
  │                                   ├── PrimaryAvatar  the one you play
  │                                   ├── ShadeAvatar    the dead one
  │                                   └── SandboxAvatar  the rehearsal one
  └── Shadow        function-shadowing host — see call-security.md
```

The space/matter axis is load-bearing: `Thing` (and everything under it)
and `Agent` are **matter** — they compose `TangibleMixin` (material +
mass) and therefore `WetMixin` (can get wet). `Location` is **space** — a
room has no material or mass, so it is deliberately not `Tangible`.
`Vessel` is the one dual citizen: matter you can also be *inside*. (A
`Vessel` is not its own branch — it traces through `Thing`; "you can't
pocket a ship" is a mass gate, not a type gate.)

⭐⭐ **The second axis, added by the base-class narrowing (2026-09-29):
matter at the root, GOODS one rung out.** `Thing` composed `ChattelMixin`
and `ConcealableMixin` until then, so every floor, hearth, forge, counter
and yard wall in the game carried author surface claiming it could be
*owned* and *hidden*. Nothing ever stamped one — the defect was entirely
in what the classes CLAIMED, which is the documented author surface and
therefore exactly what `callable == visible == cared-about` is about.
Those two mixins are the consequences of **portability**, so they moved
to `lib/stuff/Good`.

- **Immovable** iff all of: it is never taken, sold, consigned, lent,
  stolen or stamped as an instance; its ownership, when it has one, is
  the **parcel's** (`parcel.md`), not a chattel stamp; and it is part of
  the place rather than something in it.
- ⚠ **A self-set `fixedInPlace` is not the test.** `Fitting` sets it and
  is still a good — the general store sells tables. A thing can be both
  bought and bolted down; `fixedInPlace` says only *no agent pockets it*.
- ⚠ **An immovable CONTAINER does not extend `Vessel`** — it extends
  **`Holder`**, which is `Vessel`'s own parent (D14, and see the
  container chain below). `Stock`, `BankCounter`, `Warehouse`,
  `DepotCounter`, `Locker` (and `CheckRack`, which extends it), `Bookshelf`,
  `ConsignmentShelf`, `TpaTerminal`.
- Two concrete twins, one rung apart: `platform/thing/Thing` (bare
  immovable matter — a toilet, a yard wall, a midden) and
  `platform/thing/Good` (bare goods — an anvil, a folded hide, a
  handcart). Which one a row names IS the claim *can this be carried off*.

⭐⭐ **Four predicates on `Stuff` answer which branch** — `isAgent()` ·
`isThing()` · `isIdea()` · `isPlace()`, each `false` on the root and
overridden exactly once in its own branch file. So nothing anywhere has
to import a branch class to ask the question, which matters because
`api/**` and `lib/mixin.ts` sit *below* the branch classes: an
`instanceof Agent` in `api/mixin.ts` closes the cycle
`mixin → Agent → Stuff → … → mixin`, leaves `Stuff` undefined at
class-evaluation time, and takes 176 test files down with
`Class extends value undefined`. Measured, not theorized.

`Shadow` deliberately has none — a framework attachment riding another
Stuff is not a world object anything asks about — and **no lower rung
gets one**: four is the whole set, because the branches are the one
classification that is total, closed and never changes. Asking *is this
a `Creature`* is a mixin question (`MixinApi.isVitals`), not a branch
one.

⭐ Today's three callers all ask the same thing — *am I an active
presence, or am I matter* — and all three used to ask `isOrganism`, or a
proxy for it, and were wrong: `RecognitionLogic.obscured` (so every
PLANT read as *"someone"* in the dark), `MixinApi.isOpenContainer` (so a
beehive, whose colony IS the organism, was excluded from its own
contents) and `PutController`, which kept a drifted private copy of the
second. "someone" vs "something" IS the `Agent`/`Thing` split.

⭐ `DetailedMixin` sits on the root beside `Perceptible`, since the same
build: a thing addressable by keyword has PARTS addressable the same way,
and `Detailed` is the access path to their metadata. 78 classes used to
wrap it themselves and no longer do — a composition written
`SomeMixin(DetailedMixin(Thing))` in an older doc is now just
`SomeMixin(Thing)`.

Under `Agent` the hierarchy splits **body** from **agent** — and since
the base-class narrowing (2026-09-30) there are **three** tiers, not two:
`Agent → Creature → Actor → Character → Avatar`. `Creature` (`lib/creature/`)
is the body layer — a living physical thing that can break, with or
without agency: it carries `PropertiedMixin` (innermost, just outer of
`Agent` — the general dynamic per-instance property store, so every body
/ Character / Avatar can hold state other objects park on it; e.g. the
banking Circle-membership flag rides a `<corpoKey>.circle` prop here) +
`OrganismMixin` + `VitalsMixin` +
`ReservedMixin` + `MetabolicMixin` (intake/chemistry driver, outer of
vitals/reserve) + `RespirationMixin` (the air-exchange / `spo2` death
driver, outer of metabolism) + `ThermalMixin` + `ThermalRegulationMixin`
(the heat-exchange substrate + Option-C body driver, outer of
respiration/metabolism; drives `coreTemperature`) + `SleepRegulationMixin`
(the `sleep` stock on its own clock, the sibling of the heat, outer of
exertion — see [sleep.md](./subsystems/sleep.md)) + `LoadBearingMixin`
(the encumbrance gauge) + `ConcealableMixin` (presence-
concealment, so a lurking creature can be hidden — see
[concealment.md](./subsystems/concealment.md)) + `PostmortemMixin`
(outermost — the clock a body runs on AFTER it stops: decay stages,
forensic readability, and the `canEvict` veto that keeps a corpse in the
world long enough to be examined; inert on the living — see
[mortality.md](./subsystems/mortality.md)) + `DisguisableMixin`
(creature masking, outer of `Visible`) + the anatomy-slot / posture /
description / containment mixins. 

⭐⭐ **`Actor` (`lib/creature/Actor.ts`) is the middle tier — *a body
that acts*:** `Combatant(Perception(Mobile(Engaged(Sensor(Creature)))))`.
Substrate, no twin. It exists because the readers were already asking a
narrower question than *is this a person*:
`AttackController` refuses a target that is not `Vitals && Engaged`
(**not** `Combatant`), `Combatant` returns silently for a non-combatant
host, and `PerceptionLogic` requires a VIEWER to be
`Sensor && Perception`.

⚠⚠ **`Corpse` used to be cited here as the proof of the line, and it is
not on this spine at all any more.** It composed the whole of `Creature`
and none of `Actor`'s five, which read as a neat demonstration — but the
five being false of a corpse is not the reason a corpse is not an
`Actor`. **`Agent` vs non-Agent is the first question the taxonomy
asks** — can it act on its own behalf — and a corpse never can again, so
it is Matter: `platform/thing/Corpse` since 2026-10-05. Being on the
Agent branch had made three shipped behaviours wrong for it, every one a
consumer of `isAgent()` (its loadout unreachable, *"someone"* in the
dark, no `in` region). ⭐ The lesson for this section: a sub-rung's mixin
set is evidence about COMPOSITION and never about BRANCH, and reading it
as branch evidence is what let the misfiling look principled for a
build. See [mortality.md](./subsystems/mortality.md) § The corpse.

⚠ `HaulerMixin` sits on `Character` and on `DraftAnimal` and on NEITHER
rung between: `hitch.yaml` gates its target on it and is its only
reader, so on `Actor` the binder would accept `hitch cart to canary`.
Three answers (every person, a draft animal, not a wolf) means it cannot
live on one shared rung.

`Character`
extends `Actor` with the **person** mixins (commands, speech, souls,
hauling, a magical faculty, advancement) + the social-identity mixins
(`PersonaMixin`, `GenderedMixin`) + the per-viewer concerns
(`BeliefStoreMixin`, `StatusMixin`). The split exists because **vitals are
body-state, not agent-state** (a corpse / sessile animal is a body with
reduced agency) — see [vitals.md](./subsystems/vitals.md). The identity
line is sex (body, `SexedMixin` on Creature) vs. gender/persona (social,
on Character). `Creature` is concrete, so a bare non-agent body (a frog,
a corpse) is valid. ⭐ **`KeptAnimal`** (`lib/creature/`, twin
`platform/agent/KeptAnimal`) is the other rung off `Creature` — *an
animal kept for itself*: `Persistable(Behaved(Bonded(Status(
Handling(BeliefStore(Named(Actor)))))))` — the cat,
the collie (`WorkingAnimal = HandledMixin(KeptAnimal)` in
trade-ranching) and the canary all clone
from it, and it deliberately composes no `Vocal` / `Soul` / `Persona` /
`Advancement`: an animal does not speak, hold a job or carry a
transcript, which is the whole objection to building it on `Character`.

⚠⚠ **That objection was written here, and three animals were built on
`Character` anyway.** The newbie-wilds wolf was an `Extra` (*"a
character who is a role, not a person"*), and the draft horse and the
pit pony were `HaulingCreature = Mountable(Character)`
— so all three carried `Caster`, `Memorized`, `Employed`, `Persona`,
`CommandGiver`, `Soul` and `Vocal`. ⭐ Each class had written the reason
in its own docstring: `HaulingCreature`'s said *"the cart-pulling
capability itself comes from `Character`"*, which is a class reaching
for a rung to get one mixin. They are `platform/agent/Beast`
(`Behaved(Actor)`) and `platform/agent/DraftAnimal`
(`Mountable(Hauler(Beast))`) now, and `KeptAnimal` composed three of
`Actor`'s five by hand until it became the rung's third consumer.
See [pets.md](./subsystems/pets.md). `Character` has two branches: the
**Avatar family** (player-driven) and the thin `NPC` (`lib/npc/NPC.ts` =
`Character` + `BehavedMixin`) for authored, automation-driven characters —
which keeps `Behaved` off players.

⭐⭐ **The Avatar family** is `Character → ShelledCharacter → Avatar`,
with three concrete bodies. `ShelledCharacter`
(`lib/shell/ShelledCharacter.ts`) is the command-line rung — *aliases,
settings, focus, a workspace, authoring*: things an NPC has no use for.

⚠ **It keeps its name, and the near-miss is worth recording.** The
avatar-family build renamed it `Shell` for one wave and reverted:
*shell* is a capability bundle, not a kind of body, so a bare `Shell`
reads as a mixin — and the class composes **five**. It also collided
three ways: with `lib/shell/`, the directory of mixins it lives in;
with `ShellApi`, which is the settings facade and NOT this class's Api
despite the mirror convention; and with
[holding.md](./subsystems/holding.md)'s **closed** vocabulary, where a
*shell* is a dwelling's structure (`shellCondition`, `shellStamp`,
`landlord-shell`). ⭐ Exactly the three-meanings problem that got
`WireBody` renamed, one rung up. `ShelledCharacter` was already
conformant — an adjectival modifier on a noun, like
`Locale` — and it says what an instance IS. `Avatar`
(`lib/character/Avatar.ts`) is **abstract** and adds *a human is on the
other side*; nothing instances it.

| class | what it is | registers? | persists? |
|---|---|---|---|
| `platform/agent/PrimaryAvatar` | the body of record — **the one you play** | yes, claims the slot | yes, drives the spine |
| `platform/agent/ShadeAvatar` | the body you wear while **dead** | later, by the death choreography | no — the arc is on the identity |
| `platform/agent/sandbox/SandboxAvatar` | the body you wear **inside a circle** | never — the parked body keeps the slot | no — rolled back at the door |

⭐ **Composition does not differ** across the three; only
*activation* does. A verb that exists for one exists for all three, so
a refusal can be read instead of a capability silently missing. The
two axes they vary on are *are your acts canon* and *can you fully
act*, and each non-primary body gives up exactly one — a different one
(see [connection.md](./subsystems/connection.md) and
[mortality.md](./subsystems/mortality.md)).

⚠⚠ **`instanceof Avatar` always means the ABSTRACT.** A site left on
`PrimaryAvatar` silently excludes shades and circle bodies, and those
are the same person — an identity-keyed read that misses them is wrong
rather than merely narrow.

`NPC` is **substrate**: a row names one
of its two identity rungs, `platform/agent/Cast` (somebody) or
`platform/agent/Extra` (a role), or a capability combination over them
(`Mercenary = PartyMemberMixin(NPC)`; ⚠ `Crafter = CastMixin(MakerMixin(NPC))` was the other example until trades-and-labor retired the marker). See
[behavior.md](./subsystems/behavior.md) and
[identity.md](./subsystems/identity.md).

The five branch constructors are registered with `Stuff` **by class
identity** through `Stuff.registerTopLevelBranches([...])`, called once
from `BootstrapManager.installFrameworkWiring` (production boot's
first step, and the vitest setup file) — a lifecycle call, not a
module-scope statement (the no-module-scope-statements rule). Identity,
not module id: the vite-plugin, tsx, and the production node-hook stamp
default exports differently, so a module-id check that passes under one
loader silently fails under another — an identity comparison is loader-
agnostic and a foreign same-named class (a different constructor
object) never matches. The call is caller-gated to the framework wiring
layer, so the branch set can't be silently extended from content.

`Stuff`'s constructor walks the prototype chain at instance-creation
time and throws if no registered branch is found. Class-time work is
done once per class (cached); the per-instance cost is a single
WeakSet lookup. The error message lists the five branches and
points readers here.

> **Not a branch: `Document`.** Plain MongoDB-backed records (`User`,
> `AccountLink`, `Template`) extend `Document` (`lib/persistence/`),
> which is **not** in the Stuff hierarchy at all — no proxy, no
> registry, no lifecycle. A `Document` is value-like persisted state; a
> `Stuff` is an identity-like live entity *hydrated from* a Document.
> See [persistence.md](./subsystems/persistence.md).

### Why the invariant

- **Roles, not capabilities.** Class identity (`instanceof`) is for
  role checks (`instanceof Avatar`, `instanceof Vessel`); capability
  checks (`is this place-like / item-like / navigable?`) go through
  `MixinApi.isContainer` / `isContainable` / `isExitable`. The branches
  give every role a clean `instanceof` that doesn't lie.
- **Vessel is a `Thing`, not its own branch.** A container-object (bag →
  cart → ship) *is* physical matter — describable, `Tangible`, `Wet`,
  carryable, `Containable` — that additionally holds an interior
  (`Container` + `Atmospheric`). So it extends `Thing` and adds those two
  mixins: matter from the outside, a place from the inside. "You can't
  pocket a ship" is a **mass** gate (encumbrance), not a type gate —
  nothing consumes `instanceof Thing` — so the earlier "mobile place,
  sibling of `Location`" framing bought nothing and was dropped in review.
  `instanceof Vessel` still identifies the vessel role (it is still a
  distinct class).
- **Persisted records are NOT a branch.** Auth/CMS records (`User`,
  `AccountLink`, `Template`) are plain `Document`s, outside the Stuff
  hierarchy entirely — they only need to persist, not to participate in
  the world's method/event/shadow/perception machinery, so they don't
  pay the proxy/registry/lifecycle cost. (An earlier design made them a
  `Persistable extends Idea` branch; that's been retired — see
  [persistence.md](./subsystems/persistence.md).)

### What each branch composes

⛔ **`PostRegistrationMixin` is RETIRED (2026-10-01)** and the
compositions below no longer name it: `onCreate` is a **terminal on
`Stuff`** and the dispatch is unconditional, so every class has the hook
and nothing has to compose for it. ⚠⚠ Why it had to go rather than stay
as a convenience: the mixin's default was a **non-chaining no-op**, so
composing it anywhere but innermost **swallowed every layer inside it** —
`KeptAnimal` shipped that way and `Bonded.postRegister` never ran on a
live animal. 96 composition sites were stripped. See
[lifecycle.md](./subsystems/lifecycle.md).

| Branch | Composition | Notes |
|---|---|---|
| `Idea` | `Stuff` | No spatial mixin. Default for incorporeal entities. |
| `Thing` | `Wet(Visible(Detailed(Perceptible(Tangible(Shaped(Containable(Stuff)))))))` | Physical MATTER: describable, addressable by keyword and therefore `Detailed`, `Tangible` (material + mass, and the matter's own volume), `Wet` (can get wet), `Shaped` (its SIZE — the shape, the box, the bulk and the fit; beside Containable because size exists so a thing can be fitted into, through or onto something, and its own mixin because it is its own concept; size and carrying W10g), `Containable` ("I live somewhere"). ⚠ **Not `Concealable`, not `Chattel`, and not `Integrity`** — those are what it means to be an article you can carry off (and crack), and they are `Good`'s and `Vessel`'s (the base-class narrowing; this row said otherwise until 2026-09-30, which is one line W4 of that build missed). |
| `Location` | `Addressable(AmbientLit(Atmospheric(Adornable(Container(Visible(Detailed(Perceptible(Stuff)))))))` | A PLACE: contained-in-able, adornable, with air, light and an address — and since the narrowing describable, addressable by keyword and detailed, which every room class used to have to remember for itself. ⚠ Not `Exitable`: being a place you can walk BETWEEN is the next rung, and `Offstage` is the class that proves it. |
| `Location` | `Addressable(Atmospheric(Adornable(Container(Stuff))))` | "I'm a place." Pure *space* — NOT `Tangible` (a room has no material/mass). Subclasses (`Location`, …) layer on coordinate / Visible / Exitable mixins. |
| `Holder` | `ContainerMixin(Thing)` | **Matter that holds other matter** — a shop counter, a teller's counter, a warehouse, a shelf, a rack. Part of the premises: its ownership, if any, is the PARCEL's. |
| `Vessel` | `IntegrityMixin(ChattelMixin(ConcealableMixin(Holder)))` | **A `Holder` that is also a `Good`** — an article of property with a chattel identity, so it can change hands and be put out of sight: a chest, a pack, a crate. A describable container is a plain `Vessel` (the root carries `Detailed`). ⚠ It composed `Atmospheric` too until the base-class narrowing — *a bag is not a place*; see `ExitableVessel`. |

⭐⭐ **The container taxonomy is a CHAIN, and it is meant to stay short.**

```
Container (the mixin)
 ├── Location        holds, is not held        a place you stand in
 └── Holder          holds, is held            a counter, a shelf, a warehouse
       └── Vessel      …and can be OWNED        a chest, a pack, a crate
             └── ExitableVessel  …and has air and a door   a coach, a barge
```

⚠ `Holder` exists because `Vessel` moved onto `Good` and so began claiming
`Chattel` + `Concealable`, which a warehouse cannot. Seven fixtures fell
out of the bottom and each wrote `ContainerMixin(Thing)` by hand; seven
copies of one composition with nothing to stop an eighth is what naming
it closes. **The next immovable container extends `Holder`** rather than
minting a branch.

⚠ `platform/thing/Receptacle` is NOT on this chain: it holds **bulk**,
not discrete contents (`Thermal(Bulkable(Good))`) — what it holds is
poured, not put. ⭐ Its own docstring records that it was *"named
`Receptacle`, not `Vessel`, to stay clear of the existing
`lib/stuff/Vessel`"* — defensively rather than deliberately. Classically
a *vessel* is the liquid container and a *receptacle* the general one, so
those two are arguably swapped; re-seating them is a three-way rename
across the bulk subsystem and is filed, not done.
| `Agent` | `Stuff` | Subclasses (Character → Avatar) layer on Mobile / Container / Containable / Sensor / Vocal / etc. |
| `Shadow` | `Stuff` (abstract) | Framework-internal — not in-world Stuff. See [call-security.md](./subsystems/call-security.md). |

Persisted records (`User`, `AccountLink`, `Template`,
and the forums-build records `Subject` / `Board` / `Entry` / `Vote` /
`ForumEvent`) are **not** Stuff — they extend the standalone `Document`
base (`lib/persistence/`), loaded via `findById` / `find` rather than the
template/clone/hydrate pipeline, with none of the proxy/registry/
lifecycle machinery. See
[subsystems/persistence.md](./subsystems/persistence.md). The forums
build also adds two singleton registries — `SubjectCatalogue` (the
Subject-layer index) and `ForumSubscriptionRegistry` (the `forum_events`
document-change observer) — and the `ForumsUpdate` `AetherHosted`
implant carrying `ForumsMixin`; see [forums.md](./subsystems/forums.md).

The CMS-composition (**Studio**) build adds `Blueprint` (`lib/studio/`) — a
reference-data value (never cloned, and since paths W1 never stored: a named
structural composition `<baseClass>|<sorted mixins>`) — plus the
`BlueprintCatalogue` singleton (`platform/idea/`, the `RecipeCatalogue`
shape: id + signature indices) that derives the skeleton in memory at its
first use and overlays the curated `documents {kind: blueprint}` the
platform pack ships. See [studio.md](./subsystems/studio.md).

The **concealment / traps** build adds two capability mixins and one class,
both deliberately **without a new Api**: `ConcealableMixin`
(`lib/concealment/`, the presence-concealment carrier, baseline on
`Thing`/`Creature`/`Exit`) — its detection *surface* is folded onto the
existing `PerceptionApi`/`PerceptionLogic` (no `DetectionApi`, since
detection *is* concealment-gated perception); and `HazardMixin`
(`lib/hazard/`, a **self-resolving** trap capability) plus the concrete
`Trap = HazardMixin(Good)` — with **no `HazardApi`/
`HazardLogic`**, because a hazard owns its own state + resolution and the
powerful steps it orchestrates (`ConditionApi.inflict`,
`PerceptionApi.perceives`) are each already gated, so an orchestrator gate
buys nothing. Both are the "an Api is earned by a *powerful primitive*, not
by every feature" rule read the other way — a capability with nothing new to
protect stays a mixin. See [concealment.md](./subsystems/concealment.md) /
[hazard.md](./subsystems/hazard.md).

The **stealth & deployables** build (the actor-face of concealment) adds
`HidingMixin` (`lib/concealment/`, a `Character`'s dynamic `hide` state,
composed *outside* `Creature`'s `ConcealableMixin` so it overrides
`getConcealment()`) and the `TrapKit` class (`lib/hazard/`, the carried
deployable), and — earning an Api by the *powerful-primitive* rule — the
gated `AccountabilityApi`/`AccountabilityLogic` pair (`lib/accountability/`,
the unified harm-consent ledger combat migrated onto and the trap feeds).
The hide-*level* rule and the observer-side `motionExposure` fold onto the
existing `PerceptionApi` (no `StealthApi` — mirroring "no `DetectionApi`"),
and MQL's scope-walk gained a code-only `MqlContext.attention` term so a
detection consumer resolves `peers` at an active attention. See
[stealth.md](./subsystems/stealth.md) /
[accountability.md](./subsystems/accountability.md).

The **harbors** build adds a kernel `FloorplanWarren` (`lib/place/`,
abstract — the keyed copy of a plan a holding and a ship share; its
plan reader is the `lib/place/Floorplan` value object) with two
concrete warrens on it: `platform/idea/ShipWarren` and (in the
residence pack) `HoldingWarren`; `MineWarren` extends it too. A ship's
rooms are `platform/place/Compartment` (a room that can flood) and
`Hold` (`Persistable(Compartment)`, the only one that keeps a record).
New instanceables: `platform/idea/Ship`'s companions `ShipRegister` (a
`Registrar` Idea per polity), `BerthExit`/`AshoreExit` (the ways aboard
and ashore), `PersistentBusiness` (a business with a cap table — renamed
`Company` by persistence-model, 2026-11-24: it keeps no record, its table
is a filed `cap-table` paper),
`platform/place/PersistentShore` (a kept shore), and the fixtures
`platform/thing/Bollard`, `BilgeWell`, `CharterBook`, `HireBook`,
`Flag` and `Flagstaff`; the transport pack adds `HullBook` and
`HarborBook`. `lib/persistence/KeyedHosts` (`@internal`) is the live
`(row, key)` index `standUpKeyed` reads. No new Api. See
[ship.md](./subsystems/ship.md), [harbor.md](./subsystems/harbor.md),
[holding.md](./subsystems/holding.md).

The **wearables** build adds six instanceables under `platform/thing/`: the
timepieces `Wristwatch`, `AlarmClock`, `Hourglass`, `Stopwatch` and
`Smartwatch` (beside `Watch`), and `Shards` (`HazardMixin(Scrap)`, what a
brittle thing breaks into); `platform/idea/ClockApp`; and the smithing pack's
`Horseshoe`. Its value classes: `lib/slot/SizeChart` (a `size-chart`
document's bands), `lib/species/Inheritance` (one inherited measure of one
body), `lib/time/Waits` (one wait on each clock, for whatever keeps things
that come due) and `lib/governance/NormSubject` (what a house rule may speak
of, declared beside the mixin that judges it). No new Api. See
[footing.md](./subsystems/footing.md),
[timepieces.md](./subsystems/timepieces.md) and
[embodiment.md](./subsystems/embodiment.md).

## Mixin Organization

Mixins are higher-order functions that extend a base class with new
fields and methods. The Saxonberg convention is strict about where
they live and how they're declared.

The full subsystem doc is [subsystems/mixins.md](./subsystems/mixins.md)
— infrastructure (`MixinConstructor`, `Mixins` registry, `MixinApi`),
authoring conventions, composition rules, and cross-cutting
integration. The summary below covers the layout rules every
contributor needs to know.

### Subsystem-Folder Layout

Mixins live in the `lib/<subsystem>/` folder that owns the concern they
model, alongside any related classes. **There is NO `lib/mixins/`
folder** — that grouping is explicitly prohibited. "Mixin" is an
implementation technique, not a subsystem. If a new mixin doesn't fit
an existing subsystem folder, propose a new subsystem folder for it
rather than grouping by mixin-ness.

Shared mixin infrastructure (`MixinConstructor` type, `Mixins` name
registry) lives in `lib/mixin.ts`.

### Available Mixins

| Folder | Mixin | Purpose |
|---|---|---|
| `lib/bulk/` | `VesselKindMixin` | the vessel KIND (`coupe`, `keg`, `vat`, `sack`) — the par key that ties an empty vessel to the product that is that vessel filled. ⚠ NOT on `BulkableMixin`: a floor puddle has volume and no par key |
| `lib/bulk/` | `CutleryMixin` | `utensilKind` (`spoon`/`fork`/`table-knife`) — what you eat WITH, on a host that is not a vessel |
| `lib/craft/` | `ServiceableMixin` | the venue's washable kit: soiled · technique · wash · claimable. Shared by `CraftVessel` (which overrides `wash`/`isClaimable` to add the dregs and the ice) and `Cutlery` (which holds nothing) |
| `lib/instrument/` | `SampledMixin` | ⭐ three inert fields — `sampledAt` · `sampledBy` · `sampledOn` — saying WHERE a piece was taken from, so it can be carried to a bench and read. On `Ore` and `Provision`; provenance is a historical CLAIM, a path string never resolved back (instrumentation.md) |
| `lib/material/` | `FreshnessMixin` | the spoilage gauge — a microbial LOAD reconciled on read. On `Provision` only; `pnpm lint:perishable` is what makes the narrowing safe (spoilage.md) |
| `lib/material/` | `MoistureMixin` | the per-instance WATER STATE (`moisture` · `solute`) that drying and curing change, multiplying the Material's tabulated `a_w` into the effective one the growth law reads. On `Provision`. ⚠ Beside `FreshnessMixin`, never folded into it: that is a population living in the matter, this is the matter (spoilage.md) |
| `lib/material/` | `ContaminableMixin` | the SECOND population — event-seeded, silent (no augmenter, `channels: []`), its own per-organism kill curve and spore floor. ⚠ On **food equipment only**: `Provision` · `CraftVessel` and the cooking trade's `ButcherBlock` · `BoningKnife` · `KitchenTool` — deliberately NOT `Weapon` or `Tool`, whose host sets are maces and pickaxes. `pnpm lint:pathogens` gates the roster (spoilage.md) |
| `lib/pump/` | `PumpingMixin` | ⭐⭐ *a displacement machine that moves a fluid* — five facts, and the one that carries a law is a ROW: `mechanism` names a `PumpMechanism` (`pulls: true` meets the suction ceiling, `BiomeApi.suctionHeadFor`), plus `liftM` · `throughputLps` · `strokeS`; power is the MOVER (a host that also composes a `Powered` supply runs off it, read structurally). Holds one packing (a `Durable` tool offering `packing`) and vetoes everything else; wear per spell and per running hour INTEGRATED over `poweredTrajectory`. On `platform/thing/Pump` (and the energy pack's `ElectricPump`). ⛔ Not on `BurnerMixin` — a furnace speaks the protocol, it is not a pump. See [pump.md](./subsystems/pump.md). |
| `lib/pump/` | `Pumpable` / `LiftSource` / `PumpSource` | ⚠ **shapes, not mixins** — `Pumpable` is the hand-worked protocol `pump` speaks (`planPump` → plan \| refusal, `completePump`; the `Workable` shape, prose as `Mml`), answered by `PumpingMixin` AND `BurnerMixin` (the bellows, an instant act). `LiftSource` is *a fluid stands this far below my draw point* (`Well`, drilling's `Wellhead`) and adds no field anywhere; `PumpSource` (`pumpFitted`) is how a pump tells SET from CARRIED (`Well` · `Wellhead` · water's `Conduit`). See [pump.md](./subsystems/pump.md). |
| `lib/thermal/` | `ThermalDoseMixin` | the twelfth integrator — DONENESS as a thermal-death-time integral (`doseS` at a reference K, Simpson along `Decay.toward`), on `Provision`; its `donenessOf(recipe)` is a RATIO against what the recipe asked, banded raw → underdone → done → overdone → burnt. ⚠ Deliberately not one integrator with the kill: browning's z is 33 K, the kill's ≈ 7 K (thermal.md, spoilage.md § doneness) |
| `lib/craft/` | `SteepableMixin` | a solute that gives up an extract when steeped in a solvent — the general **infusion** substrate, carrying `steepsInto` + the `steep` affordance outward (composed by `trade-medicine`'s `Simple`). v1 = water solvent only; the solvent-dependent output is deferred. `MixinApi.isSteepable` ([crafting.md](./subsystems/crafting.md)) |
| `lib/vitals/` | `PrescriptionMixin` | the physical prescription slip — patient-bound (`isFor`), dose-counted (`spendDose`/`getDosesLeft`), for a controlled active; re-prescribe clones a fresh one (the lost-scrip replacement flow). On `Prescription` ([blood.md](./subsystems/blood.md)) |
| `lib/calendar/` | `CalendarMixin` | a calendar somebody keeps — dated entries, the public calendars followed on it, and what it says when something comes; its host says who it tells. Composed on the Calendar app of a person's line, where medicine writes the follow-up date and `calendar` reads it; ⚠ `assess` never shows one ([calendar.md](./subsystems/calendar.md)) |
| `lib/livestream/` | `BroadcastMixin` (+ `BroadcastRecordMixin`, the log) | the stream a person runs, kept by their installed Rodney app — five phases (`offline · starting · live · standby · ending`), the standby reason (a `standby-reason` document row), agenda, topic, the program it runs (`streamProgram`) and the two wall-clock deadlines that re-arm when the body restores (`rearmRodney`); rides the host's apps slice (`AetherHostMixin.captureSlice`); `show()` is the allowlisted snapshot the per-streamer broadcast feed sends. Affords nothing itself: `rodney` + `program` come from the Rodney app (a broadcast desk only reaches an installed one — `requiresRodney`); `rodney` is gated by `requiresProgram`. Replaced the server-wide `StreamState` singleton. On `RodneyApp` only, never on `Avatar` (broadcast W7) ([livestream.md](./subsystems/livestream.md)) |
| `lib/craft/` | `ComminutingMixin` | grinding as CONTINUOUS extraction: `planComminution` splits a charge into product and residue by an extraction fraction against the material's own residue share, stamps grade and mark, and reads its power through `availablePowerW()` — 0 on the kernel, the pack's river on a water mill (`settlePower()` first). The stamp mill is its second consumer, which is why it is kernel (bulk.md) |
| `lib/material/` | `AlloyedMixin` | the per-instance MINOR CONSTITUENTS of a piece of metal — `CompositionMixin`'s `makeup: CompositionEntry[]` + `TemperedMixin`'s `temper` word, in the same `{materialPath, fraction}` vocabulary `Material.composition` speaks, with `effectiveMakeup()` folding them over the row's and `setFractionOf()` (zero REMOVES). ⭐ `CompositionMixin` alone is also what a discrete FOOD is made of (on `Provision` — a loaf's flour and bran, by mass fraction; it absorbed `ComposedMixin` in ceramics re-plan R1). ⭐ Carbon is `fractionOf(carbon)`, and the whole ferrous ladder is that one scalar against two thresholds. ⚠ On metal STOCK only — `Ingot` · `Casting` · `Bloom`: a Material is a singleton so it can say what steel IS and not how yours came out, and carbon on a BLADE would make every mint guard for it (the blade's metal is its Material row). `MixinApi.isAlloyed`. See [crafting.md](./subsystems/crafting.md) |
| `lib/metabolism/` | `PalateMixin` | the mouth of a person: the tongue, tasting, what it likes, exposure and aversion. On `Creature` |
| `lib/chattel/` | `EstateMixin` | the two succession facts on a played person's record — `escheatedAt` (when their estate escheated) and `beneficiary` (who inherits); read by `PlayerLogic` and `wallet beneficiary` ([credit.md](./subsystems/credit.md)). ⚠ Its goods half (every good its host held title to, wherever it sat, restored on `place`) retired 2026-11-24 — a good is kept by its container ([furnishing.md](./subsystems/furnishing.md)) |
| `lib/character/` | `GenderedMixin` | pronouns (he/she/they/etc.), persistent |
| `lib/culture/` | `LinguistMixin` | **the languages a person knows** (culture-language, 2026-12): one persisted list, empty for nearly everyone (every person knows the common languages by construction); `knowsLanguage` is the shadowable point speech asks per listener, `readsScript` the point a mark asks its reader. Composed by `Character`, so an NPC has what a player has. No Api of its own (`CultureApi` holds the catalogue doors). See [language.md](./subsystems/language.md) |
| `lib/description/` | `NamedMixin` | proper names — `name`, `surname`, `nameSuffix`, `honorific`, `alternateNames`, `fullName`, persistent. ⚠ **Composed explicitly, never inherited**: `CastMixin`, `Avatar`, and any class minting a name of its own. It sat on the creature base until 2026-09-10, so a wolf and a corpse carried `setSurname` |
| `lib/description/` | `VisibleMixin` | `shortDescription` (⚠ a **stem**, no article), `register` (`proper`/`definite`/`indefinite`), `longDescription`; provides `look` |
| `lib/description/` | `MarkedMixin` | writing on a surface — `markText` (stack identity; burnt reads as ash, soaked ink has run), the maker's device, writing room, paint lettering. ⭐ Three hooks (paper build): `refreshMarks(viewer)` (derived marks — an edition, a register's page — read before a read), `teach(reader)` (what reading writes into the reader — a chart's places, a printed recipe's known-of), and `readFor(viewer)` (the marks as THIS reader reads them; the script decode is `scriptRefusalFor(reader)`, a mark citing a `script` row by path — handwriting's `Passage`s with each hand named as the reader knows its writer, the device mark's twin). Affords `read`/`write` itself. See [paper.md](./subsystems/paper.md) |
| `lib/description/` | `PerceptibleMixin` | MQL keyword management, persistent. Composed by `Thing`, `Location`, `Material` **and `Creature`** (every body is addressable — 48 agent rows authored a `primaryKeyword` into a void before 2026-09-10) |
| `lib/description/` | `DetailedMixin` | hierarchical detail management, persistent |
| `lib/spatial/` | `ContainerMixin` | contents; `arrivalFor(item, how?)` — where an arrival goes IN this container (`contents` · `seat` · `pair` · `refuse`; the destination decides and `ContainmentApi.move` performs it), the tape measure `fitRefusal(item)` (mouth, closed sides, capacity) under `canAddContainable`, `hasInterior()` (derived: ONE unnamed inside, or a set of named **chambers** — never both), `bounds()`, `getReachableContents()` (one rule, no rungs). See [spatial.md](./subsystems/spatial.md) + [size.md](./subsystems/size.md) |
| `lib/spatial/` | `ShapedMixin` | ⭐ **a thing has a size** (size and carrying W10g): its `shape` (a `shape` document — `rod` · `sheet` · `block` · `round` · `flexible`), its box (`getDimensions`/`setDimensions`), `getVolumeM3` (from the matter's own volume, `Tangible.getMatterVolumeM3`), `getPackedVolumeM3`, `getFitBox`, and the folding seam `foldPackingFactor` (`@hook`). Composed beside `Containable` on `Thing` and `Creature`. See [size.md](./subsystems/size.md) |
| `lib/spatial/` | `ContainableMixin` | environment reference, plus the auxiliary **placement pair** (`_placementHost` + `_placementName`) and `getEnclosingScope()` |
| `lib/spatial/` | `PlacingMixin` | **placement** host-side: the members it offers (`placements` — bare paths or NAMED regions `{member, name?, mouth?, volumeM3?, covered?, closes?}`, a coat's pockets; class default `static defaultPlacements` `[on]`, `[]` on `Garment`/`Pack`), the member fit in `canPlace` and the hanging length (`hangingLengthM`/`bearsKg`/`roomFor` — the belt, [size.md](./subsystems/size.md)), the lazy `getPlaced(name?)` walk, `resolvePlacement(word?)`, the `userFacingDetail` MQL bridge, and the `canPlace(item, name): VetoResult` per-host gate. ⚠ Two composition refusals, both at registration: requires `Containable`, refuses `Exitable`. Was `SurfacedMixin`. |
| `lib/thermal/` | `CoolboxMixin` | a holder whose **contents temperature is the coldest thing in it** while shut — the passive cold rung (an icebox). One authored field, `insulationR`, which the coldest mass borrows through two seams in `ThermalMixin`. |
| `lib/spatial/` | `MobileMixin` | `travel()` between locations (requires Containable) |
| `lib/spatial/` | `ExitableMixin` | exit map host; `addExit`, `getObviousExits`, etc.; the entry protocol `canEnter` / `canExit` / `onEntered` / `onExited` with honest defaults, which every crossing's far side speaks |
| `lib/place/` | `CartesianCoordinatesMixin` | `[x,y,z]` position carrier |
| `lib/place/` | `SphericalCoordinatesMixin` | `{rho,theta,phi,radius}` position carrier |
| `lib/place/` | `ShoreMixin` | ⭐ **this place has a named water at hand** — `waters: { <feature>: <citation> }` says which of the room's own features is which water; `look <feature>` appends the water's derived read (never the room's prose), `waterFor`/`waterRefFor` pick it and RETURN refusals, `waterSlot(via)` is the endless `SourceSlot` that `fill`/`drink`/`wash` draw from, and it affords those verbs plus `swim`. Composed ONLY by `platform/place/Shore`, `Quay` and `Pool` — never on `Location`. See [location.md](./subsystems/location.md), [fishing.md](./subsystems/fishing.md). |
| `lib/place/` | `WaterPlaceMixin` | ⭐ **water as a place you are IN** (underwater build): the cited water and the floor's depth in it, `stateNow()` (swimming · wading · frozen · …), who the floor holds up and what sinks, `mediumFor(occupant)`, the way down/up the column (`wayDown`/`wayUp`), `canRise` (weight is the only refusal), `holdAtSurface` (a disconnected body). Composed by `platform/place/Pool` and the water pack's `Band`. See [underwater.md](./subsystems/underwater.md). |
| `lib/place/` | `WaterColumnMixin` | the column a deep water has under it — buds a water's bands on first traversal (the water pack's `ColumnWarren`). A protocol mixin. See [underwater.md](./subsystems/underwater.md). |
| `lib/place/` | `BuoyMixin` | something that floats what it is fastened to — `buoys(thing)` (the diving pack's air bag lashed to a load). A protocol mixin; a place's `sinks()` asks it. |
| `lib/spatial/` | `PullableMixin` | ⭐ the `pull` verb's target — a protocol mixin with a refusing default; a pot, a lifeline and a bell's hoist each answer `pullBy` in their own way (a timed pull returns `takes { realS, finish }`). See [mixins.md § protocol mixins](./subsystems/mixins.md). |
| `lib/spatial/` | `TossableMixin` | `throw <thing> to <someone>` — `tossTo(thrower, word)`, refusing by default; a `Line` heaves its end to a person here or one obvious way off (the water below the quay); an uncoiled rope will not go far. |
| `lib/spatial/` | `TieableMixin` | ⭐ `tie`/`untie` — `tieTo(by, load, knot)` / `untieBy(by)`, refusing by default; a rope (to a person, round a fixture, hung at a drop), a line's end, an air bag. See [cordage.md](./subsystems/cordage.md). |
| `lib/spatial/` | `SpliceableMixin` | ⭐ one `splice` — `spliceBy(by, other \| null)`; two ropes into one, a cut feeder line made whole at its pole. |
| `lib/place/` | `WaterSourceMixin` | the water seam: an Idea that reads a cited water — `currentWaterRef`, `readWater` → `WaterRead` (name, frozen, the draw), `waterLinesFor`. The water pack's `WatercourseCatalogue` (reaches) and `WaterExpanse` (seas) implement it; the kernel never parses a citation. |
| `lib/zone/` | `LocationZoneMixin` | the half of a spatial zone that HOLDS ROOMS (`addLocation`/`removeLocation`/`getLocations`) — split out of `SpatialZone` so a frame that holds none (`Expanse`) inherits nothing to guard. On `CartesianZone` and `SphericalZone`. See [zone.md](./subsystems/zone.md). |
| `lib/expanse/` | `PositionedMixin` | where a moving PLACE or craft is, in whichever frame — a chart position (lat/lon) + its expanse, or a river line's (km from the mouth, m from river left); one at a time, the later write winning. `framePos()`/`liveFrame()` and the two height hooks the horizon reads. On `Ship`, the reach and sea patches, the timetabled ferry; ⛔ never on a small boat (a THING in a water place) and ⛔ not on `ExpanseNode` (a point of the spherical graph). See [expanse.md](./subsystems/expanse.md), [river.md](./subsystems/river.md). |
| `lib/expanse/` | `VoyagingMixin` | a craft that holds a course in either frame: `steer(req)` asks the frame to plan it, the position is read off the trajectory, and the sustained `Voyage` engagement beats once a watch (the frame says how long one is). Requires `Moving` + `Positioned`. `Ship` composes it; `Steamer extends Ship` adds the firebox. |
| `lib/expanse/` | `MovingMixin` | ⭐ how a thing moves, separate from what it is (river W9): a **trajectory** of legs (glide · hold · jump, any of which may change frame) and marks (a phase is a mark), built with `TrajectoryBuilder`; the position is DERIVED from it; `tellAboard` chunks what its occupants are told. Persisted iff touched. |
| `lib/expanse/` | `LineFrameMixin` | a river as a FRAME (river W7): the same `Frame` protocol as an `Expanse` (`planCourse` → course + trajectory, `watchCraft`, `siteAt`/`siteOf`) plus what crossings and boats ask of a river (`locate`, `waterAt`, `handIn`, `shallowsAt`). The water pack's `Watercourse` composes it. |
| `lib/expanse/` | `FrameSitedMixin` | a fixed place sited ON a frame — `frameSite: { frame, cite }`, the citation in that frame's own grammar (a river bank at `confluence+0.4,left`); what a moving place passing within hail meets. On `Shore` and `Quay`. |
| `lib/place/` | `MovingPlaceMixin` | a place that is carried (river D5): hail range, `isUnderWay`, `onFrameMoved` (tell the occupants), `alongsideCraft` (a ship lying beside it). Requires `Moving` beneath. The reach patch, the stop, the bank patch, the sea patch. |
| `lib/zone/` | `MovingZoneMixin` | the zone of a moving place: fixed identity, state read from where its place is (`Frame.siteAt`). Zones never change at runtime. |
| `lib/place/` | `ZoneMintingMixin` | ⭐ a warren that makes COPIES of a zone (zone-instancing): `zoneNaming` (`key` · `under-row`) and `joins` (`parcel` · `berth` · `frame`) on its row, the one checked mint (`wakeCopyZone`), `sleepCopyZone`, `checkCopyRooms`, `recordCopy`/`destroyCopy`. On `HoldingWarren`, `ShipWarren`, `ReachWarren`, `SeaWarren` only. Its zone rows are `platform/idea/zone/MintedZone` (`mintedBy`; the row's own instance refuses a room). See [zone.md § Copies](./subsystems/zone.md). |
| `lib/place/` | `MovingWaterMixin` | ⭐ water that MOVES (river W14) — `currentFor`, `roughnessFor`, `sweep`, `standsOnArrival`; still water composes none of it (an author chooses moving water in the class the row names). The river's three place classes, under the water pack's `RiverWaterMixin`. |
| `lib/expanse/` | `SmallCraftMixin` | a boat that floats in a place's water — freeboard, capsize, her kedge and anchor, her sail. A protocol: the water's wake and lining and the kernel's `course`/`anchor` talk to the transport pack's `Boat` through it (river W16). |
| `lib/spatial/` | `TetherEndMixin` | the end of a line in somebody's hand — `tetheredTo()` (what the far end is fast to). The diving pack's `LineEnd`; what lining a boat from the bank asks (river W16). |
| `lib/perception/` | `RingableMixin` | a bell or signal you strike — `getLastRungAtS()`. The diving pack's `SignalBell`; what the ferryman listens for (river W16). |
| `lib/expanse/` | `ChartedMixin` | a written thing whose `read` writes its entries into the reader's map as `charted` claims — authored as the chart states them, so a wrong chart stays wrong. On `platform/thing/Chart`. |
| `lib/expanse/` | `BerthingMixin` | a landing somebody keeps a BOOK for (harbors): the five questions a ship asks before she comes or goes (`admit`, `clearance`, `madeFast`, `release`, the berth's depth) — the kernel's half of a harbor; the transport pack's `HarborQuay` composes it. A public landing composes none and keeps first-come. See [expanse.md](./subsystems/expanse.md). |
| `lib/expanse/` | `HailableMixin` | a place that answers a hail on the signal channel (`hailName`/`answersTo`/the answer) — the transport pack's `HarborOffice`; a frame's `hailables` names what is in range. ⛔ Not on `Locale`. |
| `lib/expanse/` | `BilgeMixin` | the water in a hull (harbors review 1 — one substrate for `Ship` and transport's `Boat`): the litres, the stamp, the integrator, capacity, `takeBilge`/`resetBilge`; each host answers where it comes in (`leakedBetween`). See [ship.md](./subsystems/ship.md), [pump.md](./subsystems/pump.md). |
| `lib/place/` | `WarrenMemberMixin` | optional member-side back-ref to a `Warren` (the elastic-graph coordinator); Pattern-B live ref, Warren-owned. A warren is `RoomWarren` (members are rooms) or `CirculationWarren` (members are warrens) — `occupantsOf` is abstract, so the tier is chosen by which base you extend. See [holding.md](./subsystems/holding.md) for the tiers, [location.md](./subsystems/location.md) for the graph. |
| `domain/lounge/` | `LoungeMixin` | lounge-room behavior (self-register, population witnesses, over-capacity re-seat); requires `WarrenMemberMixin`. A content mixin under `/world/lounge/`, not the generic substrate. |
| `lib/spatial/` | `SealableMixin` | open/closed state (doors) |
| `lib/spatial/` | `ThrottleableMixin` | ⭐ a Sealable that opens BY AN AMOUNT (`opening` 0..1, an opening trajectory, a work log of who set it) — `open … to a quarter`; `settleOpening` / `passingCapM3S` @hooks. On the water pack's `Gate` and the kernel `Sprinkler`. See [water-supply.md](./subsystems/water-supply.md). |
| `lib/supply/` | `PlumbedMixin` | ⭐ whether a place has water piped into it: `plumbing: <word> \| none`, default `plumbing.defaultRun`. A tap implies its pipe — the room stands up `/stuff/thing/fixture/<word>-run` the first time a fixture needs it. On the room rung only (`Room`, `Hall`, `PersistentRoom`, `PersistentHall`) — `lint:water-plumbed` refuses the word on any other row. ⛔ Not `Enclosed` (a pipe bounds nothing), not `Structure`. See [water-supply.md](./subsystems/water-supply.md). |
| `lib/` | `BistateMixin` | shared guarded-boolean base (typeof-boolean guard, round-trip persistence) under `Sealable` / `Switchable` / `Foldable`. **Unregistered / unmarked** — an implementation base, not a registry mixin. See [boundary.md](./subsystems/boundary.md). |
| `lib/boundary/` | `SwitchableMixin` | generic two-state on/off toggle over `BistateMixin`; the `device`-category `switch` verb. Consumed by `Beacon` (walk/stop). See [boundary.md](./subsystems/boundary.md). |
| `lib/boundary/` | `LockableMixin` | ⭐ **a keyway AND a bolt** (`Lockable.ts`) — the `lib/lock/` `Lock` value-object composed with the boolean, on `Door` (and the gangway's `BerthExit` / `AshoreExit`, which delegate to `Ship.gangwayLocked`). `canPass = !isLocked() \|\| opensFor(mover)`, so a key-holder passes a locked door and `unlock` is how you let everyone else through; `Door.freeFrom` names the side that opens with no key. The starting bolt is the row's `locked:`. `Exit.canTraverse` vetoes with gate `'locked'` **before** destination resolution (reads off the way's boundary in hand, `getBoundary()`, so a locked gate can point at an unbuilt far side). `lock`/`unlock` afforded by `MobileMixin.self`. See [boundary.md](./subsystems/boundary.md). |
| `lib/slot/` | `AttiredMixin` | the **covering** half, split off `SlottedMixin` (2026-09-06) because a slot is not a garment: nine of ten `Slotted` composers are not bodies. Carries `wornStack` / `coveringAt` / `outermostAt` / `insulationAt` / `bodyInsulation` / `windproofing` / `concealmentOffset` / `attentionFactor` / `wouldLayerViolate`, the `worn` subscribable field and the dressed-impression line, and absorbs the old `BodyPlanSlotsMixin`. Composed on **`Creature`** and nowhere else (barding works; a corpse stays dressed). Requires `Slotted` beneath it, so `MixinApi.isAttired` narrows to `Stuff & Slotted & Attired` — **narrow on that, never `isSlotted`, before a covering read.** See [slot.md](./subsystems/slot.md). |
| `lib/slot/` | `FoldableMixin` | two-state fold/unfold over `BistateMixin`; a folded host refuses its sit slot (`canOccupy` gate). ⭐ **CONFERS** the `device`-category `fold`/`unfold` verbs (`environment`+`peers`+`inventory`, the Ladder shape) — ⚠ it conferred nothing until the reachability sweep, so both verbs were unknown to every player and the realm's one foldable chair was unfoldable its whole life. Reachable-scope, `MixinApi.isFoldable`-narrowed at the binder. `FoldingChair` first driver. See [slot.md](./subsystems/slot.md). |
| `lib/time/` | `TimekeepingMixin` | the display seam — an in-world object that reads/shows game-time via `WorldClockApi`. (Accurate by default; what keeps its own time is `ClockDriftingMixin`. The clock tower is prose, not a Timekeeping Stuff.) See [time.md](./subsystems/time.md). |
| `lib/time/` | `ClockDriftingMixin` | a timepiece that keeps its own time and so goes wrong (over `Timekeeping`): the set point, the run, the rate; ⭐ **CONFERS** `adjust`. It asks what drives it one question, `secondsRun()`. See [timepieces.md](./subsystems/timepieces.md). |
| `lib/time/` | `WindableMixin` | a thing that runs down until it is wound, for as long as its row says (`windingRunsS`), clock or not (over a `Reserved` host); ⭐ **CONFERS** `wind`. See [timepieces.md](./subsystems/timepieces.md). |
| `lib/time/` | `RemindingMixin` | goes off when what it was asked for comes due: a span run down, an hour come round. Its host says what it can keep, by which clock and how it goes off; composed on the Clock app, an hourglass and an alarm clock ([timepieces.md](./subsystems/timepieces.md)) |
| `lib/time/` | `StopwatchMixin` | one hand and its laps, in real seconds; it goes off for nothing. Composed on the Clock app and `platform/thing/Stopwatch` ([timepieces.md](./subsystems/timepieces.md)) |
| `lib/stuff/` | `SingletonMixin` | class-level uniqueness — refuses a second `clone()` for the same templatePath. Composed by `CartesianZone` / `SphericalZone`, and by `CastMixin`. |
| `lib/npc/` | `CastMixin` | the **identity rung**: `SingletonMixin` plus the authored dossier (`archetype` · `prologue` · `competence` · `renown`), seeded once at `onCreate` as `claim` evidence. ⭐ A mixin rather than a base class because identity and capability are two axes and TypeScript has single inheritance — Dave must be a `Crafter` *and* cast. Clone targets `platform/agent/Cast` / `platform/agent/Extra`. See [identity.md](./subsystems/identity.md). |
| `lib/stuff/` | `PropsMixin` | ⭐ the `props:` half alone — what a host is BORN HOLDING, with no troupe: a person's loadout. `NPC` composes it, so a plain `Cast`/`Extra` row's `props:` lands in its hands (split out of `StagedMixin` at the storage-and-ice sweep, 2026-10-18 — undeclared, the field was dropped in silence: the ice crew, the Rejection hewers and the wharfside fisher were born empty-handed). `StagedMixin` stays flat (props + cast) — one more level of nested mixin inference collapses the deep stacks to `never` — and shares the minting walk. |
| `lib/stuff/` | `StagedMixin` | declarative born-with content for Container hosts, in the theatre vocabulary — **`props:`** the set dressing and **`cast:`** the troupe, with `costume:` the third designation on {@link CostumedMixin} because its host is a body. ⭐ Was `PopulatesMixin`; renamed 2026-09-25 to pair with the `Offstage` room off-shift cast then waited in (retired 2026-11-24 — off shift is null). `props:` instruction field lists entries to clone (non-singletons) or singleton-resolve into self — each a bare templatePath (moved in) or a `{template, <member>: …}` object — ⭐ **the key IS the placement member's name** (`on`, `from`, and whatever a pack ships), placing it on an already-populated sibling via `ContainmentApi.place`. Phase 2 applier. |
| `lib/message/` | `SensorMixin` | `handleMessage(frame)` notification hook |
| `lib/message/` | `VocalMixin` | `say(text)` with scope inference |
| `lib/command/` | `CommandGiverMixin` | `executeCommand`, `getAvailableCommands`, `getAffordances` |
| `lib/command/` | `EngagedActController` *(an abstract CONTROLLER, not a mixin)* | ⭐⭐ **the shape of an act that occupies the body**: the endurance check, the `hands` engagement, the three start-failure reasons, `decline()` and — new with the taps build — `inform()`, *say something that is NOT a refusal and file no rejection*, which is what a closed season needs. Promoted out of `GroundWorkController` (which extends it now and lost 60 lines; `GroundStepOptions` is an alias, so none of ground's five controllers changed) when a second consumer appeared: `platform/idea/cmd/inventory/TapActController`, whose subclasses name ONE string each. ⚠ Subject to the **module-function completion** rule — the controller is destructed in a `finally` while the engagement is still pending, so a `this.<method>` call from the completion callback is a silent no-op. ⭐ A **fourth** copy of this shape is still open: `platform/idea/cmd/crafting/ManualBuildController.engageStep` builds the same start/engage/complete sequence by hand and should move onto this base — *promote at the third consumer*, and this is past it. See [taps.md](./subsystems/taps.md) + [ground.md](./subsystems/ground.md). |
| `lib/stuff/` | `PropertiedMixin` | controlled dynamic property bag, persistent |
| `lib/stuff/` | `onCreate` | opt-in `onCreate(context?)` lifecycle hook |
| `lib/persistence/` | `AroundSaveHookMixin` | middleware-style PM save hook |
| `lib/persistence/` | `AroundDeleteHookMixin` | middleware-style PM delete hook |
| `lib/connection/` | `HasInteractiveMixin` | ⭐ "a human may be on the other side of this" — `add`/`remove`/`getInteractives`/`isConnected`/`isLinkdead`, the witness hooks, the residency veto, delivery (`sendMessage`, `handleMessage`, `handleEnvelope`), `presenceStatus`, `getPortraitUrl`. **No UI vocabulary.** Composed by `Avatar` (multiplexing) and `Login` (singleton). |
| `lib/connection/` | `PlayerMixin` | ⭐ *a player's session on a played body* (sweep-2): `enter` and its steps, the presence announcements, the drop and its grace, the sign-out's holds and retirement, `lastSeen` / `leftAtS`. On the `Avatar` family, never on `Login`. See [connection.md](./subsystems/connection.md) § *The socket and the session are two mixins*. |
| `lib/connection/` | `ClientStateMixin` | The client-state MECHANISM and **zero keys**: the two stores, `get`/`set`/`snapshot`/`push`, the `clientStateSchema` chain walk, the `ClientState` fork slice, and the backend→mudlib push DI seam. Requires `HasInteractive`. |
| `lib/connection/` | `SaxonbergClientMixin` | ⭐⭐ **Our client's vocabulary, and nothing else** — the fifteen `console.*`/`cards.*`/`style.*`/`cockpit.*` schema entries, the nine cockpit methods, `refreshDisplays`, `openArrangement`, the `cockpit` verb tree. The line a second client is written against (see [connection.md](./subsystems/connection.md) § *What a second client implements*). Requires `ClientState`. |
| `lib/activity/` | `EngagedMixin` | actor-side engagement slot map (`body`/`hands`/`attention`/`voice`); runtime-only. `_setEngagement` / `_clearEngagement` are ApiOnly-gated; only `SchedulerApi` may mutate. Composed by `Character`. Provides the `cancel` verb and `stop` default alias. |
| `lib/biome/` | `AtmosphericMixin` | biome ref + atmospheric overrides (temperature/pressure/humidity/gravity/atmosphere) at room or per-Detail scope. Composed by `Location` and **`ExitableVessel`** (⚠ it was `Vessel` until the base-class narrowing build, which gave every bag and till its own weather; *a thing you can go inside is a place with air*). `ExitableVessel` also carries the authored `interiorVolume` the envelope runs on, and overrides `envelopeApplies` (a vessel's roof is its declaration, not the sky above it) and `openExteriorOpenings` (for a vessel the seal IS the door). See [biome.md](./subsystems/biome.md). |
| `lib/biome/` | `SkyExposedMixin` | trait stamp for biomes whose Locations look out on the open sky. Composed by `SkyExposedBiome`. ⚠ Reached through `BiomeApi.isSkyExposed`, which walks outward to the nearest Atmospheric ancestor **with a biome** and answers `false` when none resolves — and a biome is its place's constituent, loaded with the place (load-on-use round two; there is no biome roster). |
| `lib/ground/` | `FloorMixin` | ⭐⭐ *this Thing is the ground you stand on.* The `floor`/`ground` keyword union (the only pool the MQL scope walk reads), the canonical `ground:1` posture slot when a row authors none, the five-rung material ladder (`resolveUnderfoot`), the derived `getGroundKind()` over `GROUND_KIND_FOLD`, and the one sentence `look` appends. On `platform/thing/Floor` only; a vehicle deck would be the second composer, with `onGrade: false`. See [ground.md](./subsystems/ground.md). |
| `lib/ground/` | `FootingMixin` | *a body that stands on the ground*: the sole it puts down (`soleAt`), how carefully it steps (`stepClears`), the one fall (`takeFall`), what walking does to feet, hooves and what is on them (`tread`), and the body's own sole, a callus that grows or horn that wears. On `Creature`. See [footing.md](./subsystems/footing.md). |
| `lib/ground/` | `GroundSourceMixin` | *this Idea can say what the ground is made of at a spot and depth* — the capability the KERNEL declares and `/system/ground`'s `Deposit` + `GroundCharacter` implement, because the kernel cannot import a pack and a pack cannot add a field to a kernel class. The **address** crosses the seam, never a seed. See [ground.md](./subsystems/ground.md). |
| `lib/ground/` | `ImprovableMixin` | *this ground can be brought into heart* — the closed job vocabulary (`clearing` · `draining` · `liming`), the four percept bands (`rough` · `broken` · `worked` · `in-heart`, never a number), the reversion rates and `ImprovementCost`. ⭐ Promoted out of `trade-farming` by extraction W2 on the documented test — its composers (a field, a turbary) have **no common pack ancestor**. Three host hooks for what the kernel cannot know: `improvementBill()` (⚠ returns `null`, so a host that answers nothing is visibly broken rather than silently free) · `improvementPace(job)` · `improvementSpoils(job)`. See [ground.md](./subsystems/ground.md). |
| `lib/ground/` | `Workable` / `Diggable` / `Splittable` | ⚠ **shapes, not mixins** — the worked-act protocol `dig` and `split` speak: `planWork` (pure, answers a plan or a refusal discriminated on `kind`) then `completeWork` (once, at engagement completion, with the plan's own opaque token). Two phases because a swing is an engagement and a barge-in must leave the ground as it was. ⭐ The ground prices its own pace, refuses in its own words, mints its own product and names the Discipline to credit (`WorkResult.credit` — the one field that lets a platform verb earn a *trade's* competence), which is why `trade-quarrying` ships no verbs and no controllers. See [ground.md](./subsystems/ground.md) § The worked-act protocol. |
| `/system/ground` `lib/` | `StrataMixin` | the five position reads — `getCell` · `metresOf` · `getDeposit` · `getGroundSeed` · `sampleHere` — lifted out of `trade-mining`'s `WorkingMixin`, which now composes over it. Knowing where you are in the column is the ground's business; cutting it is the trade's. See [mining.md](./subsystems/mining.md). |
| `/system/ground` `lib/` | `GroundQueryMixin` | the **place-based position trio** — the deposit via zone citation, cell→metres via `cellSize`, and the seed from the covering Locality's address — promoted after three private copies of it existed (`StrataMixin`'s own, and two in trades). Asks about a PLACE rather than about `this`, which is what makes it composable by something that is not standing in the column itself. No Api. See [ground.md](./subsystems/ground.md). |
| `/system/ground` `lib/` | `GroundPointMixin` | ⭐⭐ **a POINT in the ground that is not a PLACE.** A borehole has no inside, mints no room and adds no node to the location graph; it is a fixture in an ordinary surface room and asks the column *through that room*. Composes `GroundQueryMixin` (with a typed `private get query()` accessor for the TS mixin hole). Host constraint `Stuff & Containable`. ⚠ The whole drilling build was first written against the alternative — a bore as a `Location` — and the arch-vs-slab re-plan is what killed it. Composed by `trade-drilling`'s `Wellhead`. See [drilling.md](./subsystems/drilling.md). |
| `lib/address/` | `AddressableMixin` | optional `_address` declaration (Pattern-A path string) placing a host in the addressing namespace; sparse, `null`-default. Read by the `AddressApi` resolve-walk; not a ref-resolver (resolution is the Api's job). Composed by `Location`. See [address.md](./subsystems/address.md). |
| `lib/perception/` | `OlfactoryMixin` | the nose of a body: the one read of every smell. On `Creature` |
| `lib/material/` | `OdorMixin` and the material capabilities (`CombustionMixin`, `FusionMixin`, `VolatilityMixin`, `SolidityMixin`, `PorosityMixin`, `EdibilityMixin`, `ToxicityMixin`, `ExtractionMixin`, `PerishabilityMixin`, `AcidityMixin`, `SolutionMixin`, `KineticMixin`, `ShrinkageMixin`, `CoatingMixin`, `OpticsMixin`, `TissueMixin`, `RadioactivityMixin`, `DegradationMixin` (what decays it — [decay.md](./subsystems/decay.md)); identity `ElementMixin` · `CompoundMixin` · `MixtureMixin`) | a property a substance has, named for its physics; composed by the KIND classes in `platform/idea/material/` — see [race.md § Material substrate](./subsystems/race.md) |
| `lib/species/` | the species capabilities (`PersonhoodMixin`, `SentienceMixin`, `MindMixin`, `SensesMixin`, `SleepMixin`, `TractabilityMixin`, `HabitatMixin`, `PhysiologyMixin`, `PhenologyMixin`, `NaturalWeaponsMixin`, `GaitMixin`) + `FieldMarkedMixin` (on the `Species` base and `Clade`) | a property a kind of body has — *is a person*, *can suffer*, *has a mind*, *perceives on these channels*, *sleeps*, … — composed by the species CLASSES in `platform/idea/species/` (`Animal`, `Insect`, `Domesticate`, `AquaticAnimal`, `Person`, `ConstructedPerson`, `Spirit`, `Plant`, `Fungus`; abstract `lib/species/Fauna`); consumers ask `MixinApi.has<X>(species)`, never a class (`lint:species-classes`). A body answers `OrganismMixin.isPerson()`. See [race.md § The species decomposition](./subsystems/race.md) |
| `lib/perception/` | `SoundSourceMixin` | "this Stuff emits sound"; `getEmittedAmplitude()` (dB `Quantity`) + `getSoundCharacter()` (string). Composed by noisy Thing templates and fixture-side Adornments. |
| `lib/perception/` | `AudibleMixin` | the **discrete-event cross-room sound push**: `emit()` runs the `AudienceGather` fork of `HearingModality.walkAt` (reuses the walk over the place's ways + each boundary's `transmissivityInto('sound', side)` + dB attenuation + `MAX_HOPS`) to collect `(sensor, attenuated-dB)` pairs, then `Scene.toAudible` pushes one directional frame per hearer (lights the previously-inert `meta.acousticDb` seam). Same-room = zero-hop case. Whistle first driver. No new Api. See [perception.md](./subsystems/perception.md). |
| `lib/augmentation/` | `AugmentMixin` | "this Stuff is an installable augment"; declares `confers(): readonly string[]` listing mixin names activated when installed. Wave 1 vocabulary surfaces `_augmentGated` / `_grantsModalities` on the mixins themselves. See [augmentation.md](./subsystems/augmentation.md). |
| `lib/augmentation/` | `AetherHostedMixin` | the *app* side of the aether hosting relation: `getHost`, one host for its whole life, the must-be-hosted invariant and `appName`, composed around an `Idea`. Composed by `App` (Messages is a row) and its kinds `ForumsApp`, `WalletApp`, `CalendarApp`, `ClockApp`, `BooksApp`. See [aether-devices.md](./subsystems/aether-devices.md). |
| `lib/augmentation/` | `AetherHostMixin` | *this thing hosts aether software*: the live apps (sealed `hostApp`/`unhostApp`) and the persisted `installedApps`; `installApp` is the one way software gets onto a host; what may be installed is the `app-listing` documents packs publish (`AppStore`). Composed by `Avatar` only — a person's apps are the character's (the Exchange build, W9). See [exchange.md](./subsystems/exchange.md). |
| `lib/augmentation/` | `HasLineMixin` | *the person IS the line*: on `Avatar` over `AetherHostMixin` + `CredentialWalletMixin` — reach (`lineReach`), the carrier check (`presentCredential`), `appRefusal`, the purchase and renewal, and the `Line` fork slice to a person's other bodies. See [exchange.md](./subsystems/exchange.md). |
| `lib/augmentation/` | `LineCarrierMixin` | *borne, this shows its bearer's line*: `manifestsAs` and `lineRefusalFor(bearer, reader)`; hosts nothing. It also tells its bearer what their line has for them (`alertsFor`: `sound` · `felt` · `known`). Composed by `Phone`, `Smartwatch`, `AetherImplant` (`Headset`), the TPA's `TravelCard`. See [exchange.md](./subsystems/exchange.md). |
| `lib/augmentation/` | `AppWorksMixin` | the kernel protocol the Exchange answers (`worksRefusal`, `sell`), found by `exchange.worksPath` — the `TravelNode` precedent; one implementer, the exchange pack's `Exchange` (a `Business`). See [exchange.md](./subsystems/exchange.md). |
| `lib/message/` | `AetherMixin` | **attunement**: perceive the Aether (contributes the `verbal-esp` / `emotive-esp` modalities to `PerceptionApi.sensorium`). Augment-gated (`_augmentGated = true`); conferred by an augment the body bears (a seated implant, a carried phone that answers no `conferralRefusal()`) **or** by `Species.innateMixins` (the shade species). Hosting moved to `AetherHostMixin`. See [aether-devices.md](./subsystems/aether-devices.md). |
| `lib/comms/` | `CommsMixin` | *this person talks at a distance, and things wait for them*: the `dm`/`reply`/`broadcast`/`chat` verb family, `sendOrHold` (a line that cannot go is held as typed, with a refusal that names the fix), who a message is for, in the world or signed out (`addressees`), the `aetherState` status word. Composed on `Avatar` only — never `Character`. See [aether-devices.md](./subsystems/aether-devices.md) + [comms.md](./subsystems/comms.md). |
| `lib/governance/` | `CitizenMixin` | *this played body is a citizen of the Compact*: it **answers for its account** under the realm's moderation (the one admission question every producer of shared text asks — `expressionRefusal`; the place ban at `beforeTraverse`/`onMoved`; the owed notices at the door) and it **has the realm's verbs** — `court`, `office`, `committee`, `mod`, `conduct`, `government` — wherever it stands (in a cell, at the sign-in screen, in any epoch: membership is the agent's, not the place's). Holds no state. Composed on `Avatar` only — an NPC has no account and never votes, sits or sues. Was `ModeratedMixin` until the court build merged the two (`isCitizen`). See [moderation.md](./subsystems/moderation.md) + [court.md](./subsystems/court.md). |
| `lib/supply/` | `BatteryMixin` | a battery in watt-hours on the shared `Reserve`: settles on acts, never on a timer — standby draw for a live bearer, charge from anything `Powered` it rests on (placement host, else container) read off the supply's trajectory, never from limbo. Composed by `Phone` and `Smartwatch`. See [aether-devices.md](./subsystems/aether-devices.md). |
| `lib/vitals/` | `VitalsMixin` (+ `DressingMixin`) | body-state: vital-sign `Quantity` fields, per-species survivable-band lookup, derived `getConditionBand` / `getConsciousness` (computed, never stored), the anatomy resolver, the active-condition collection, and the death/consciousness seams — now including the **dying clock** (`DyingRecord`, the `dying` band, `beginDying`/`stabilize`, and the reconcile arm that deliberately does NOT freeze on linkdead) and the fork-only **material slices** + gated `adoptMaterialState` that make a corpse un-reanimatable. Also hosts the **reconcile-on-read wound driver** (`reconcileConditions` on the read path, driving the harm subsystem's bleed/heal/`exsanguination` off a persisted per-trauma `tickedAt`) + `isSlotImpairedByTrauma` / `drainForLimp`. `DressingMixin` is the first-aid dressing capability (`Bandage`); the harm producer facade is `ConditionApi`/`ConditionLogic`. Requires `OrganismMixin`. Composed by `Creature`. See [vitals.md](./subsystems/vitals.md) / [harm.md](./subsystems/harm.md). |
| `lib/cleanliness/` | `HygieneMixin` | a BODY's cleanliness (cleanliness build): hand cleanliness read off the soil at the hand sites (no clock — `washedAt` retired), `washHands` / `bathe` / `soilFrom` / `soilBodyPart`, the doff transfer, and the `immerse` rinse override. Composed by `Creature` over `Attired`. See [cleanliness.md](./subsystems/cleanliness.md). |
| `lib/cleanliness/` | `SoilableMixin` | dirt as STATE on a thing: deposits by site × kind (each kind a `DirtKind` row loaded by path), set stains, the wash/heat process stamps the clean tiers read, `washSite` (water wets what it washes), `brushOff`, `holdAtHeat`, `liftedBy` (what lifts a dirt, off its row), `soilOdour` (dirt that smells). Composed by `Garment`, `Floor`, `Rug`, `Cloth`, `Bandage`, `CraftVessel`, `Chair`, `Lamp`, `Window` and the body. See [cleanliness.md](./subsystems/cleanliness.md). |
| `lib/mortality/` | `PostmortemMixin` | what a body does AFTER it stops: the decay clock (staged, degrading forensic readability while the cause stamp stays ground truth), and the `canEvict` veto that keeps a corpse in the world until it is spent. Runs unguarded — a corpse has no player to protect. Composed by `Creature` (inert on the living) and, explicitly, by
`platform/thing/Corpse`, which is a Thing rather than a Creature since
2026-10-05. See [mortality.md](./subsystems/mortality.md). |
| `lib/mortality/` | `IncorporealMixin` | present, but unable to touch anything — the capability half of function-over-form. Platform verbs ride the participant; embodied verbs are refused by the `requiresEmbodied` validator. Carries the refusal prose so the same lever re-skins (the deferred prison work). Composed by `ShadeAvatar`. See [mortality.md](./subsystems/mortality.md). |
| `lib/reserve/Reserved.ts` | `ReservedMixin` | a keyed collection of `Reserve` capacity axes (decomposed-scalar persistence). Biological reserves (endurance/satiation/hydration) + the authored-thematic seam (mana is content; a cultivated plant's root-zone `moisture` is another). **Neutral, not Creature-coupled** — composed by `Creature`, `Campfire` (fuel), a `Location` (air) and `Plant` (moisture). See [reserve.md](./subsystems/reserve.md). |
| `lib/encumbrance/` | `LoadBearingMixin` | the carry-weight gauge (first vitals driver): derived-on-read `getBorneBurden` (weighted walk over contents + slot occupants with `Vessel.transmissionFactor` + slot-derived placement coupling) / `getCarryCapacity` (body mass × physiology margins) / `getLoadRatio` / `wouldExceedCeiling` (× the lean margin). Requires `Container + Slotted + Tangible + Reserved + Vitals`. Composed outermost by `Creature`. See [encumbrance.md](./subsystems/encumbrance.md). |
| `lib/slot/` | `CarryingMixin` | ⭐ **where a thing goes on a body, and what the body knows of what it carries** (size and carrying, 2026-11): overrides `Container.arrivalFor` with the carrier's order (a hand, a pocket, a hook), and **12** interface members — `freeHands` · `tierOf` (hand · ready · packed · elsewhere) · `isHonest` · `ready` (into a FREE hand, or a refusal naming the fix) · `stow` · `bringToHand` · `releaseHeld` · `wieldPlanFor` · `gearNoise` · `routeArrival` (`@internal`, gated to `ContainmentLogic` — what nothing on the body takes goes into a carried bag, else is set down with the line) · `wouldSetDown` (that answer read dry; `get` and staged `props:`) · `returnBorrowed`. `ContainmentApi.move` is the one way onto a body — no synonym. The hands are `Attired`'s (`handSlots`), awkwardness the gauge's, the words the controller's. The `carry.order` setting; `CARRYING_DEFAULTS`. Composed on the four carrier classes — `Character`, `DraftAnimal`, `KeptAnimal`, ranching's `WorkingAnimal` — never on a bare `Creature`. See [carrying.md](./subsystems/carrying.md). |
| `lib/exertion/` | `ExertingMixin` | ⭐ what working does to a body — ONE event `exert({durationS, powerW})` emitted by the scheduler (`DurativeActivity.effortW`), the self-powered traverse and the combat exchange; read by endurance (excess over sustainable, clamped at the spent line), `wind`, `lean` (overload, spends `protein`) and the heat load. `canExert` / `canSustainPace` / `conditioningBand` / `bodyState` + the `self.body` cue. On `Creature`. See [exertion.md](./subsystems/exertion.md). |
| `lib/trait/` | `DispositionedMixin` | the personality owner face (the Api OO sweep's C3 mint): `imprintSignature`/`imprintDeed`/`seedTraitClaims` (SelfOnly + sealed writers over `disposition_events`) + the derive-on-read reads (`dispositionEntries`/`traitPositions`/`traitPosition`/`pronouncedTraits`/`compatibilityWith`/`regardBaselineToward`). `seedSpeciesTemperament` writes a people's seed; the estimator rests a non-person at its kind's temperament. Composed by `Actor` (every acting body, animals included — species build); narrow with `MixinApi.isDispositioned`. See [trait.md](./subsystems/trait.md). |
| `lib/belief/` | `BeliefStoreMixin` | per-viewer identity memory: a realm-namespaced (`recognition` / `identification` / `regard`) keyed bag of `BeliefRecord`s, dumb CRUD, keyed by referent `templatePath`. The in-memory working set behind `describeFor` (naming, the recognition face on the `Stuff` base) and the mixin's own regard surface (`regardFor`/`adjustRegard`, per-viewer attitude scalar); backed by `BeliefDocument` rows. ⭐ `learnIdentityOf(subject, name, opts)` records how a name was learned (`met` · `told` · `channel`); `metInPerson` is the *strangers* rule; `noteSeen` counts encounters and exercises natural history (species build). Composed by `Character`. See [belief.md](./subsystems/belief.md). |
| `lib/status/` | `StatusMixin` | settable activity-status line ("watching the empty road"); verb / runtime-setter / static-authored-default sources, only the default persists. A **presence affix, not identity**: it rides the `presence` FORM (`describeFor(viewer, 'presence')`, the roll-call) — **not** `getPresentation` / the `concise` form, which stay pure identity, so act-subject naming never drags the status along. Composed by `Character`. See [belief.md](./subsystems/belief.md). |
| `lib/disguise/` | `DisguisableMixin` / `DisguiseBearingMixin` | creature masking. `DisguisableMixin` (on `Creature`) resolves a viewer-blind `getDisguise()` over worn `DisguiseBearing` garments + a transient imposed slot; `Stuff.getPresentation()` defers to it. `DisguiseBearingMixin` (on a `Garment` → `DisguiseGarment`) carries the `{ appearsAs, covers, masksIdentity }` descriptor. See [belief.md](./subsystems/belief.md). |
| `lib/identification/` | `IdentifiableMixin` | the type axis: an item whose true type (`identifiedName`) is hidden behind its unidentified appearance until a viewer identifies it. Composed by `IdentifiableThing`; the `IdentifyScroll` carries the `identify` verb. See [belief.md](./subsystems/belief.md). |
| `lib/metabolism/` | `MetabolicMixin` | the intake-and-chemistry driver (first condition-driver): the digestion buffer + real `ingest`, the lazy reconcile-on-read over `WorldClock` game-time (absorption / mass-scaled basal drain / coupled recovery / toxin clearance), the cascade spawning `floorEffect` conditions + the death seam, the presence-freeze clock, and the toxin-burden + alcohol/BAC system. Drives `Vitals`/`Reserved`/`Posed`; composed inner of `LoadBearing`, outer of those three, by `Creature`. No Api. See [metabolism.md](./subsystems/metabolism.md). |
| `lib/metabolism/` | `NutritionLabelMixin` | opt-in consumable affordance: appends an edible `Material`'s inspectable nutrition profile to the host's long description via the `markupAugmenter` seam. Composed by content onto labelled consumables (not every Stuff). See [metabolism.md](./subsystems/metabolism.md). |
| `lib/respiration/` | `RespirationMixin` | the air-exchange driver and the first concrete engagement producer: an event-triggered bounded `RespirationDrain`/`RespirationRecovery` `SustainedEngagement` that drives `Vitals.spo2` past the consciousness floor to the anoxia death seam when the surrounding medium is unbreathable (drowning / vacuum), then recovers on return to air. Reads `BodyPlan.breathableMedia` (water-breather inversion) + the biome `breathable` column; W2 taps a worn `AirTank` `Bulkable`. Composed outer of `Metabolic` by `Creature`. No Api. See [respiration.md](./subsystems/respiration.md). |
| `lib/perception/` | `AmbientLitMixin` | **inherent ambient light a scope exposes**, and since the envelope build it is DERIVED: `AmbientSource = 'sky' \| 'glow' \| 'none'` with `null` meaning *derived* — a scope open to the sky follows the sun because its biome says so, and one that is not has no ambient at all. `ambientIntensity` survives only as a **noon calibration**, `ambientOpening` names the detail a `'sky'` interior gets its daylight through, and `skyNoonFlux()` × the sky factor × the weather dim is the walk's leg (a). Composed at the `Location` base. See [light.md](./subsystems/light.md). |
| `lib/perception/` | `LightingMixin` · `PublicLightingMixin` | **a place's fixed light is a property of the place** (alpha-places W10, 2026-12-12) — a row states `lighting:` (flux, colour temperature, a `detail` id, `drawW`; a street also `seniority`); whether it burns is derived (a room: its premises supplied by its feeder, dark when shed or cut; a street: the town's service, at dusk). **No lamp object for a fixed light** — `ElectricLight` retired; objects only for lights a verb binds (a lantern, a candle). `LightingMixin` is composed on `lib/place/Location`; `PublicLightingMixin` is the town's layer on `platform/place/Street`. ⚠ The Location host repeats the shape this row once warned against (a cellar or a mine heading answering for a lighting field) — kept as an owner question ([saxonberg-city-slate](./slates/world/saxonberg-city-slate.md) § Open after alpha-places). See [light.md](./subsystems/light.md), [energy.md](./subsystems/energy.md). |
| `lib/thermal/` | `SpaceHeatingMixin` | **a fire that warms the room it stands in**, `spaceHeatOutputW()` summed by the envelope's integration. Composed by `Hearth` and `Campfire` and NOT by `Forge` — *a lit forge must not warm the room it stands in* is kept by composition, so nothing anywhere asks "is this a forge". See [thermal.md](./subsystems/thermal.md). |
| `lib/stuff/` | `CostumedMixin` | ⭐ **the third designation beside `props:` and `cast:`** — `costume:`, what a cast member wears, on a body rather than a place. Same rail: an `instruction:` field, a Phase-2 applier, a once-flag, and the class gated on `Mixins.Wearable` **before** anything is cloned. Composed by `NPC`. ⚠ Not `wardrobe` — that is `lib/slot/Wardrobe.ts`, a player's saved named outfits. See [persistence.md](./subsystems/persistence.md) § Props and cast. |
| `lib/thermal/` | `ThermalMixin` | the generic heat-exchange capability: lazy Newton's-cooling-on-read (mirrors `Metabolic`) with a **sync** `getTemperature()` via a cached ambient refreshed at re-stamp events (`onMoved` / ambient-shift fan-out / seal toggle / bulk transfer); τ = R·C from `Tangible` mass × `Material` specific heat + the medium/wall conductivity series; a sealed `Sealable` host → vacuum barrier. Composed by any Tangible+Containable Stuff (`Receptacle`/`Flask`/`Campfire`) and by `Creature` (corpse algor mortis). No Api. See [thermal.md](./subsystems/thermal.md). |
| `lib/thermal/` | `ClimateControlMixin` | ⭐⭐ **active cooling/heating of an `Atmospheric` interior toward a `setpointK` while supplied** — the one mixin a fridge (Thing) and a walk-in (Location) both compose, the Thing≡Location proof. Composes over `Stuff & Container & Atmospheric & Powered`; folds a driven term into the envelope via `envelopeDriveW(T, powered)` (`−coolingCapacityW` while on the wrong side of the dial), segments the gap by the supply's `poweredTrajectory` so a cut reads right, clamps the steady state at the setpoint, and drives the phase of its `Bulkable` contents (the freezer's ice). `coolingCapacityW` positive cools / negative heats — no direction flag. `MixinApi.isClimateControl` for the `requires:` binder only. Composed by the energy pack's `ColdStore`/`ColdRoom`. See [thermal.md](./subsystems/thermal.md). |
| `lib/supply/` | `Powered` (interface, not a mixin) | the kernel-declared shape of *a thing that draws a supply which can be on or off, and can say when it was* — `isPowered()` · `availablePowerW()` · `poweredTrajectory(fromS, toS)`. Implemented **structurally** by the energy pack's `GridPoweredMixin` (the `TravelNode`↔`tpa` pattern); `ClimateControlMixin` is typed over it and reads it through a structural probe, never an import. |
| `lib/supply/` | `SupplyServing` (interface, not a mixin) | the SYNC subset of the six supply words — `supplyStateNow()` — beside the async `SupplyReporting`, for a hot path that cannot await (a tap's bulk policy seam, a markup augmenter). Answered by water's `Conduit`; read by the kernel's `WaterFixture` through `suppliedBy`, by shape. See [pump.md](./subsystems/pump.md). |
| `lib/thermal/` | `ThermalRegulationMixin` | the living body's **heat budget** (cast-in-winter W1): heat made by effort (`sustainedEffort` `@hook`), lost through clothes, the air film and wetness at ISO 11079's neutral skin, solved in closed-form segments (neutral · shiver · losing · sweat · overheating); answers the room-heat protocol with its conductance; endo/ecto split + Q10; the hypothermia/hyperthermia/torpor cascade → death seam. Composed over `AttendedMixin`/`ThermalMixin`/`Metabolic`, inner of `LoadBearing`, by `Creature`. No Api. See [thermal.md](./subsystems/thermal.md). |
| `lib/sleep/` | `SleepRegulationMixin` | ⭐ **sleep pressure on the body's own clock** (organism-sleep): the `sleep` reserve integrated in closed form from its stamp (drained awake by the hour's phase, refilled asleep by posture × the rest read), an animal's rule (bed down in its cover, a bout, sleep on or wake), the alarm on the game clock, a span nobody lived placed on the rhythm; `sleepsOfItself`/`mayLieDown` `@hook`s. Composed outer of `ExertingMixin` by `Creature` (carved out of `Creature` on review of !768). No Api. See [sleep.md](./subsystems/sleep.md). |
| `lib/mind/` | `EquanimityMixin` | ⭐ **how steady a mind is** (mind): the `equanimity` reserve read stored, the felt word, `jolt` (fear in three sizes, coalesced) and the break, recovery as a coupled consumer with its own throttle, company and afterglow and a drink's relief, the readers (`equanimityFactor`, `longActStretch`). Composed on `Avatar`, inside `CastMixin`, `Mercenary`, `Beast`, `KeptAnimal` — never `Creature` or `NPC`; whether a body has a mind is `Species.mind`. No Api (`PersistableApi.storeReserveLevel` carries the shade's handback). See [mind.md](./subsystems/mind.md). |
| `lib/creature/` | `AttendedMixin` | ⭐ is anybody watching this body (cast-in-winter D9): `isWatched`, the `isAlwaysSimulated` and `comeIntoView` `@hook`s — an unwatched body holds no wake and no beat, and is brought current when somebody arrives. On every `Creature`, inner of `ThermalRegulation` and `Behaved`. |
| `lib/wetness/` | `WetMixin` | the cross-cutting wetness gauge (weather Wave 2): a per-object stored, decaying `0..1` saturation (decomposed-scalar persistence, reconcile-on-read drainage presence-frozen, pushed accrual, banded `dry/damp/wet/soaked`). Drives electricity (wet skin) + thermal (wet heat-loss); the dry rate is ONE law with curing — the material's capacity × the air it is in (`Atmospheric.getAir()` as an `Evaporation`, the matter's own heat) × its support's air reach, with `dryingHours()` its closed form; `waterCapacityKg` / `soakUp` move water by mass (a towel, cleanliness B56). Rides the **matter seam** — composed on `Thing` + `Agent` (so all matter, incl. `Vessel` via `Thing`, is wettable; `Location` is space, not matter). No Api. See [weather.md](./subsystems/weather.md). |
| `lib/husbandry/` | `GrowingMixin` | the living-world growth model (husbandry phase 1): a cultivated thing's condition as a pure function of `(profile, clock stamp, water, light, root room, interventions)`, reconciled on read over game-time with **no far-past guard and no linkdead freeze** (an owned thing lives the full absence — bounded by a step cap, never a time cap). Three satisfactions combined by the **minimum** (Liebig); a floored root curve makes a pot-bound plant stall AND hold a band; banded `thriving/healthy/stressed/failing/dead` with a separate plain-language cause line. Since phase 2 water lives in the SOIL, so the mixin declares SEVEN host seams (`rootRoom` / `soilMoisture` / `meanSoilMoisture` / `nutrientLevel` / `waterTheSoil` / `onFloweringLatched` / `sampleLux`), takes a **fourth** min() argument (`satNutrient`, `null` → 1, so a pot is unaffected), and records `_worstLimiting` — a monotone minimum that harvest quality reads, which is what makes farming reward your worst moment. Also owns the **harvest + rooting surface** — `harvestTemplatePath`, `nutrientDraw`, `isHarvestable()`, `getBed()`, `transplantDifficulty()` — moved off the `Plant` class, because `harvest` and `repot` declared `requires: GrowingMixin` while their controllers refused `instanceof Plant`: two predicates for one gate. Every one of those is expressed purely in terms of what this mixin already owns, so the class was never the right home; `Plant` was simply the only composer. Composed by `Plant`. No Api. See [husbandry.md](./subsystems/husbandry.md) and [smallholding.md](./subsystems/smallholding.md). |
| `lib/husbandry/` | `SoilMixin` | **ground as a ledger** (farmstead W1): four reserves — `moisture`, `nitrogen`, `organicMatter`, `structure` — plus the reconcile window and the **sky edge** (rain, daylight, season), lifted out of `Cultivable` so a pot, a bed and a four-hundred-square-metre field are one substrate at three scales. Host constraint `Stuff & Reserved`; hooks `soilWaterDemandPerGameDay` / `soilCatchmentAreaM2` / `soilLeachRate`. ⚠ `static _mixinName: string` is annotated on purpose — `Mixins` is `as const`, so an inferred literal type intersects to `never` down a deep chain. Composed by `Cultivable` (kernel), by `trade-farming`'s `Tract` and `Field` (a tract and the fields marked on it — the parts protocol, with the tract's unmarked ground as one more part, `soilRemainderAreaM2`) and by `trade-forestry`'s `Wood` (a LOCATION that is ground, whose `StandMixin` — a pack mixin in the pack's own `lib/`, the sward's shape — is what drinks it). No Api. See [soil.md](./subsystems/soil.md) + [forestry.md](./subsystems/forestry.md). |
| `lib/husbandry/` | `IrrigatingMixin` | ⭐ the protocol a ground asks of what stands on it or beside it — *bring what you let fall on me up to now* (`settleIrrigation`); the irrigator integrates on its own clock, so two grounds asking count it once. A sprinkler is rain in a circle. On the kernel `Sprinkler`. See [water-supply.md](./subsystems/water-supply.md). |
| `lib/husbandry/` | `ProducingMixin` | ⭐⭐ **a living thing that yields on ITS schedule** (taps build): the `TapSpec[]` the host's species authors, reconciled on read over game-time — `standing` per tap, `fullSince` stamped at the moment it actually filled (inside the interval, not at its end, or a single long reconcile could never detect brooding), `tapWindow` answering `open`/`closed`/`brooding` off a `TapWindowSpec`, `productionRead()` for `look` in words with no digit in any of them, and `tapCredit` so a kernel verb earns a TRADE's competence without knowing the trade exists. ⭐ **Promoted to the kernel because its composers — a cow, a hive and a tree — have no common pack ancestor** (the `lib/`-vs-kernel-MR test). Implements both `Tappable` halves by default. Composed by `trade-ranching`'s `Livestock`, `trade-apiculture`'s `Hive` and `trade-forestry`'s `SapStandard`. No Api. See [taps.md](./subsystems/taps.md). |
| `lib/husbandry/` | `Tappable` | ⚠ **a shape, not a mixin** — the take protocol `milk`/`shear`/`gather`/`rob`/`tap` speak: `planTap` (pure, answers a plan or a refusal discriminated on `kind`) then `completeTap` (once, at engagement completion, which **RE-READS the tap** rather than trusting the plan, because the interval between planning and landing is real game time and a season can close inside it). ⭐⭐ A **SIBLING of `Workable`, never a subtype**, and the distinction is load-bearing: `planWork` has no vessel slot, and calling a lactating animal *worked ground* is the host-placement lie that made the promotion necessary rather than tidy. Reuses `Workable`'s result types unchanged. ⭐ `Producing extends Tappable`, so `MixinApi.isProducing()` narrows to both halves — before the pre-merge sweep each call site asserted the second with a cast, a cast standing in for a declaration. See [taps.md](./subsystems/taps.md). |
| `lib/husbandry/` | `HandlingMixin` | how easy an animal is to work with — bands wild→quiet, `handlingRisk()` = `(1−h)²`, decay toward a floor. The individual axis for an animal that must NOT have pet-love, and the answer to *what makes it dangerous*. ⚠ The **affordance** for `handle` is not here: the kernel cannot name a pack's command view, so `trade-ranching`'s `HandledMixin` carries it and the two compose side by side. See [ranching.md](./subsystems/ranching.md). |
| `/trade/apiculture` `lib/` | `ColonyMixin` | **a colony of bees as the animal, and the hive as its weather** (apiculture, 2026-09-30). The one RGO mixin whose reservoir is *not the host's own ground*: `forage` is a radius walk over real exits, so a colony eats a bloom it does not own and leaves a fruit set behind — two keepers on one valley find each other out with no ledger telling them. Wintering is the hive's envelope, not a dial — `U = A/(t/k + R_films)` off `AtmosphericMixin`, which the `Hive` composes **itself** because it is the honest counter-case (you cannot go inside one, and the interior climate IS the mechanism). State is `strength` · `pollenKg` · `hasQueen` · `queenlessSince`, reconciled on read; the three endings — swarm · abscond · starve — are all **derived from crowding and stores**, never drawn. ⭐ The base constraint is the composition requirement: `ColonyBase = Stuff & { getSpecies(): Species | null }`, so a colony that could not name its species would not compile. Host also composes `HandlingMixin` (the temper of the bees you installed) — narrowed with `MixinApi.isHandling`, never duck-typed. Exposes `Colonial`, whose `seedFromSplit` is **the one write another Stuff makes to a colony**, because the state fields are public only for the Hydrator. Composed by `Hive` and `Colony`. No Api. See [apiculture.md](./subsystems/apiculture.md). |
| `/trade/fuel` `lib/` | `VolatileReceiverMixin` | ⭐ *a receiver that takes what leaves a retort's charge* (matter-model-overlaps D16): a condenser on the retort's head, a gasometer on the condenser's outlet. Each link of *retort → condenser → gasometer* asks only whether the thing standing on it IS a receiver, by this name — it was a `typeof receiver.receive` probe. The pack's own exhaust walk, beside the kernel's one vent (`BiomeApi.vent`). See [biome.md](./subsystems/biome.md) § The one vapor route. |
| `lib/husbandry/` | `BondedMixin` | ⭐ **an animal somebody could come to care about** (pets build): the bond as `regard/100 × handling` (never a new number; regard never decays, handling does — *difficult, not feral*), `wouldComply` / `wouldEat` / `offerRung` / `feelsSafeToEatAmong` as deterministic thresholds over measured state with closed outcomes, home + the trail (memory, not navigation), the ask (`askingOf`), and **the five verbs' affordance** as a static (`commandContributions.peers`). Narrows to `BeliefStore` and `Handling` as siblings rather than demanding them. See [pets.md](./subsystems/pets.md). |
| `lib/husbandry/` | `FeederMixin` | a vessel an animal eats from — `feederKind` (`bowl` / `trough` / `hopper`), `offerings()`, `lastFilledBy`; the species' `feedingStyle` says which kinds it will use. Composed on `platform/thing/Feeder`. |
| `lib/husbandry/` | `OfferEngagement` *(a `DurativeActivity`, not a mixin)* | the `approach` rung of an offer: the offerer's `hands` for `APPROACH_MS`; at completion the animal decides on the world as it is then. The `SearchActivity` shape. |
| `lib/persistence/` | `ContentVersion` (value class) | ⭐ **the version of a stored thing** (cms W1): the first 12 hex of a sha256 over its sorted-key JSON preimage (a row's raw `class`/`extends`/`abstract`/`data`, a document's `{kind, data}`, a file's bytes) — `new ContentVersion({value}\|{bytes}\|null)`, `toString`, `staleFor`, `ABSENT` (`new`). Nothing stored; each store's write funnel compares it inside its per-path write section. Hashed through `PersistApi.fingerprint` (`lib/` imports no `crypto`). See [cms.md § Versions](./subsystems/cms.md). |
| `lib/errors.ts` | `Refusal` · `Unavailable` · `ContentError` (classes, not mixins) | ⭐⭐ **the one thrown failure family** (failure-model, 2026-11): a `Refusal` is *the act was refused* — a reason code (its row's address) and facts — and words, notes and handles exactly like a returned `{ ok: false, reason, facts }`; `Unavailable` is *try again* (a `Refusal`, also recorded); `ContentError` is *a content row is wrong* (never catchable; the row's title holder is told). Anything else thrown is a bug. Every guarded root hands what it caught to `CommandApi.reportFailure`. See [response-envelope.md](./subsystems/response-envelope.md). |
| `lib/command/` | `Reason` (value class) | **one reason an act can be refused** — a `reason` document (`<pack root>/reasons/<code>.yaml`: `facts` + a Liquid `says`) served by `ReasonCatalogue` (`/platform/idea/catalogue/ReasonCatalogue`, reached as `CommandApi.reasons()`); a bare code is the platform's, a path any pack's. Worded at emit; a script handles it by code (`try … on <reason>`). |
| `lib/governance/` | `Law` (value class, + `LawParameter` · `AwardClause` · `ScheduleEntry` · `CountingMethod`) | **a `law` document read as provisions** — the parameters a law sets, its award clauses, its schedule entries (a trope pinned by digest), its counting methods, clause weights. Built by `LawCatalogue.parse` (`platform/idea/catalogue/LawCatalogue`), which reads the Compact's `/compact/law` for parameters, awards and the schedule, and resolves a body's counting method in that body's own laws root first. See [app-settings.md](./subsystems/app-settings.md) + [standing-ledger.md](./subsystems/standing-ledger.md). |
| `lib/governance/` | `law` decorator + `LawClause` ids (`LawBinding.ts`) | ⭐ **code bound to law** — `@law(LawClause.X)` marks a method as a binding of a clause; inert (no outcome reads it); the call-security gate notes a marked method once per act for the code draw. Imports nothing but `SecurityApi` (`lint:laws`). See [influence.md § The probe](./subsystems/influence.md). |
| `lib/governance/` | `Delegations` (value class) | one body's delegation record read at one moment: who follows whom per house, and — given a house's positions, recusals and roll — the ballots that count, scaled evenly past the cap. Pure; built by `FloorLogic`. See [floor.md](./subsystems/floor.md). |
| `lib/standing/` | `StandingWeek` (value class) | a real-time week opening at a zoned weekday and hour (Standing Act A.1), named by its opening date — over `WallTime`. The week's close, Schedule C's caps and the award log read it. See [standing-ledger.md](./subsystems/standing-ledger.md). |
| `lib/identity/` | `AccountLink` (a `Document`, not Stuff) | **one outside account linked to a user** (`account_links`, replacing the three per-provider profile records and `User`'s three foreign keys): provider, external id, handle, purposes, one grant, verified emails. Its sites are `provider` documents served by `ProviderCatalogue` (`platform/idea/catalogue/`). See [connection.md](./subsystems/connection.md). |
| `platform/idea/catalogue/` | `AuthorshipProjection` (an Idea serving a generated file) | reads `packages/server/.generated/authorship.json` (`pnpm gen:authorship` — git blame of pack rows and law bindings) once, behind `ProvenanceApi.sharesOf` / `bindingsOf`. Replaced `CreditRouting`. See [provenance.md](./subsystems/provenance.md). |
| `lib/document/` | `DocumentCatalogue<T>` (base class, not a mixin) | ⭐ **the singleton that serves one document kind** — an `Idea` that `ensure`s / `need`s / `peek`s / `forget`s the value objects its kind's documents parse into, resident by construction (a per-path citing setter returns the load, or the Api's `static needs` stands the kind at boot; a cold sync read throws `DocumentNotResidentError`). One per family at `/platform/idea/<X>Catalogue`, reached through its domain Api (`CraftingApi.joints()`, `ContainmentApi.placements()`, `PerceptionApi.aromas()` …), never a lib static; `DocumentKinds` names each kind's `catalogue:` and `DocumentApi.catalogueFor(kind)` finds it for the go-live. See [document-store.md](./subsystems/document-store.md). |
| `lib/document/` | `RegistrarMixin` | **a body that keeps a book about somebody else** — declares `registerPrefix` / `registerOwner` / `registerKind`, and `DocumentApi.saveToRegister` derives all three. The generic shape behind *you file; you do not hold the pen*; replaced a pinned `saveHerd` that hardcoded a pack's namespace in the kernel. ⭐ Safe by an invariant rather than an allowlist: **the owner must be a prefix of the register's own template path**, so a register keeps its own book and nobody else's. See [document-store.md](./subsystems/document-store.md). |
| `lib/husbandry/` | `PlantableMixin` | **the capability `plant` needs** — `growsIntoPath`, the `/goods/cuisine/thing/plant/…` template this thing mints when put in the ground. Extracted from the `Seed` CLASS: `PlantController` refused with `seed instanceof Seed`, which pinned planting to one content class and read against the project's own grain (`instanceof` is for top-level types, not ordinary content). A cutting, a tuber, a bulb and a runner all have a thing-they-grow-into and none should inherit a class whose doc commits to "bought at a store, discrete, never a stack". Composed by `Seed`. No Api. See [husbandry.md](./subsystems/husbandry.md). |
| `lib/husbandry/` | `CultivableMixin` | **ground that holds plants** (living-world phase 2): a bulk interior of soil plus a plant slot whose authored `capacity` is N — *a pot is a bed with one slot*. Owns the shared-soil division (`rootRoomPerPlant` = soil ÷ occupied, prospective for `fitsSlot`), the soil's OWN checkpoint (`moisture` + `nitrogen` reserves, `soilClockStamp`, `reconcileSoil` behind its own reentry guard, draining by summed occupant demand), the populate-then-adopt applier, and `fixedGround` — the authored flag that decides whether land use applies (a bed is ground; a pot is furniture). Since the water build it also owns the **rain edge**: a second `rainClockStamp` beside the soil's, and `integrateRainfall()` crediting the moisture reserve with `precipitationBetween(…).liquid × getLandRequirementM2()` litres on read for a sky-exposed bed (liquid only — snow is the watershed's integral) — the resolve of locality + sky-exposure is promise-coalesced, because a boolean in-flight guard let a second caller return early from a walk that had not finished. **Drought became possible for the first time**: `satWater` was always a limiting factor and could never bind. Requires `Container` + `Bulkable` + `Slotted` + `Staged` + `Reserved` in its BASE, composed at the call site. Composed by `PlantPot` and `GardenBed` — and by `GardenBed`'s persistable kernel twin `PermanentBed` (`PersistableMixin(SingletonMixin(GardenBed))`, silk 2026-10-19: a bed that is a fixture of its place and remembers being cut; forestry's `Panel` extends it). No Api. See [smallholding.md](./subsystems/smallholding.md). |
| `lib/maturation/` | `MaturingMixin` | the durative transform (fermentation D1/D2): a VESSEL capability over `Bulkable` — reconcile-on-read over game-time (no far-past guard; windows segmented at seal/move events at the host's own `Thermal` read), profile-driven (`MaturationProfile` rows matched by the must's tags, roster self-warmed by `MaturationProfileCatalogue`), batch detected off the interior material path; strain/culture/lees (D14), the cellar CO₂ drain, the sensory augmenter. Grade rides the host's `Graded` face; the mark rides the W0 transfer seam. No Api (the queries are statics on `MaturationProfile`). See [maturation.md](./subsystems/maturation.md). |
| `lib/thermal/` | `MeltableMixin` | the phase-change capability (fire build): a solid + a latent-heat accumulator; `ThermalApi.reconcilePhase` holds a latent-heat plateau then melts it to a molten `Bulkable` pool in the scope `Floor` (the reverse boils / solidifies a liquid). Reads its material's `meltingPoint`/`latentHeatOfFusion`; gated `ThermalLogic` is the single writer. Composed by `Ingot`/`Casting`. (⚠ the table read `Ingot`/`Casting`/`Candle`; `Candle` never composed `Meltable` — its own docstring said the wholesale melt was unsuitable — and the class is now retired, unrowed.) See [fire.md](./subsystems/fire.md). |
| `lib/fire/` | `CombustibleMixin` | the combustion capability: a `'fuel'` `Reserve` + a `Burning` value-object active state; reads its material's `autoignitionTemperature`/`heatOfCombustion`, pins the flame temperature while aflame (generalized Campfire pin), reconcile-on-read fuel drain → char / structural burn-through. Gated `FireLogic` is the single Burning writer. Composed by `Firewood`. (`Candle` did, and is retired, unrowed — a candle is a `Lamp` row.) See [fire.md](./subsystems/fire.md). |
| `lib/fire/` | `BurnerMixin` | *(was `FurnaceMixin` until the base-class narrowing, 2026-09-29 — a lamp, a candle and a campfire all compose it and none of them is a furnace)* the sustained-heat-source capability. ⭐⭐ Since the fire build (2026-10) its fuel is a **BED** — `fuelBed` (kg by `Material` path) + `fuelCapacityKg` + `maxBurnPowerW` — and **`ReservedMixin` left the chain**: the old `'fuel'` `Reserve` was a percentage of nothing that could not say what the fire was burning and that nothing could refill, so no fire in the game could run twice. Heat, duration, light (soot) and exhaust all DERIVE from the bed, the vessel's ceiling and `draught`; the verbs are `stoke` / `draught` / `cover`, afforded by the burner itself. ⚠ A `Combustible` still keeps its `'fuel'` Reserve — *the object itself* is what burns there. Pinned hot (`burnTemperatureK × bellows`) while lit + fuelled, heating the Meltables in its scope (`heatContents`). Generalizes the Campfire pin (`Campfire` refactored onto it byte-identically); composed by `Forge`/`Oven`/`Hearth`/`Campfire` through `lib/fire/Firebox` (the four-mixin chain those six wrote out by hand), and by `Lamp`/`Still` over `Good` — ⭐ a shared capability chain is not a shared RUNG, so a carried lamp writes the chain rather than extending the immovable class. (⚠ the table read `Candle`, which composed `Combustible` and not `Furnace`, and is now retired.) See [fire.md](./subsystems/fire.md). |
| `lib/magic/` | `CasterMixin` | the anatomical casting faculty (the magic build): the mana pool (an absolute avail/max `pt` `Reserve`, capacity from the species `facultyProfile`'s depth band), serenity-rate reconcile-on-read recovery (metabolism stamp guards), overchannel strain + hysteresis clear, the LIVE composure read (mental-resist substrate), the numbers-free `getFacultyView`, and the `cast`/`spells` affordance via `refreshCastingAffordance()` — the dynamic self-push at `Avatar.enter` (the `refreshConferrals` mirror; the self bucket collects class statics only, so a gated mixin cannot afford selectively any other way). Composed on `Character`, **gated** — active only when `Species.innateMixins` (or an augment) confers it (the `isActive` shape). Read the pool via `getMana()`/`getManaFraction()` (the contract surface; raw keyed reads skip the reconcile). See [magic.md](./subsystems/magic.md). |
| `lib/magic/` | `ConduitMixin` | **the coupling an arcane reserve crosses to reach a shell** — the apparatus half of `recharge` (the magic-items build). Energy does not cross into a charged item by intent: it crosses through a coupling, and couplings have impedance, so a conduit's `couplingEfficiency` is one factor of `delivered = committed × coupling × competence`. ⚠ **Both factors are below 1 by construction** — the setter clamps and a nonsense value degrades to *crude*, because 1 τ ≡ 1 kJ against a conservation law and a lossless pump is a perpetual-motion machine. Deliberately NOT `potencyFactor`, whose competence term is a bonus `≥ 1`. A **tool**, not a magic item: it stores nothing, holds no working, has nothing to top up, and wears through the shipped `Durable.getCondition()`. Concrete class `/system/arcana/thing/Conduit` (the arcana pack). See [magic-items.md](./subsystems/magic-items.md). |
| `lib/forums/` | `ForumsMixin` | the forums transmission capability (post / reply / vote / subscribe verb family), composed on a hosted update (`ForumsUpdate`). Born-with: the `ForumsUpdate` is an `AetherHosted` implant conferring this mixin, granted at intake. Acts on behalf of its host via `getHost()`. See [forums.md](./subsystems/forums.md). |
| `lib/forums/` | `SubjectSubscriberMixin` | per-Avatar forum-subscription storage: the keyed set of subscribed `Subject`s feeding the `ForumSubscriptionRegistry` fan-out. Composed by `Avatar`. See [forums.md](./subsystems/forums.md). |
| `lib/behavior/` | `BehavedMixin` | the NPC automation layer (first behavior consumer of the activity substrate): runs a declarative `behaviors:` data-spec list, path-resolving + re-resolving "brain" code modules per fire (HMR), wiring cadence (jittered, presence-gated) + `handleMessage`-witness triggers, with slot contention over `EngagedMixin`. Branch-agnostic; composed by the thin `NPC` class. See [behavior.md](./subsystems/behavior.md). |
| `lib/corpo/` | `BrandedMixin` | the per-product corpo **mark**: a `_brandKey` durable join resolving on read (via `CorpoApi`) to a `Brand` and its owning `Corpo` (or a null corpo for an independent). MQL-visible via a `subscribableFields` `brand`/`corpo` projection; appends a derived "a product of <Corpo>" `markupAugmenter` line. Composed by content onto branded objects, and on the **animal rungs** — the kernel's `KeptAnimal` and ranching's `Livestock` — never on every Stuff and never on `Creature` (⚠ it was, from the ranching build until the base-class narrowing build, which marked every player, Cast member, Extra, ShadeAvatar and corpse; see [ranching.md](./subsystems/ranching.md)). See [corpo.md](./subsystems/corpo.md). |
| `lib/craft/` | `GradedMixin` | the ordinal-quality carrier: a persisted `gradeBand` word + the `Grade` value-object contract (`getGrade`/`setGrade`/`getGradeBand`/`setGradeBand`). Composed by input bottles (`GradedReceptacle`) and inherited by `CraftedMixin`. See [crafting.md](./subsystems/crafting.md). |
| `lib/craft/` | `ToolMixin` | the crafting-**capabilities** layer: `capabilities: string[]` (matched by recipe-required capability). Composed as `ToolMixin(DurableMixin(…))` by `Tool` — the wear/condition half lives on `DurableMixin` (below), NOT here. See [crafting.md](./subsystems/crafting.md). Since forestry also carries `epoch` — a CLOSED vocabulary (`lib/craft/Epoch.ts`, `EPOCHS`; the setter refuses a sixth word; `null` = unstated) that the land-use covenant's predicate will read. |
| `lib/material/` | `DurableMixin` | the **wear-state axis** of a physical object (sibling of `Tangible`/`Constructed`, NOT a crafting mixin): a `condition` (0..1) that `wear()`s on **use, not the clock** — ⭐ and, on a host that says so (`Faced.bareWearPerDay`: a BUILDING's fabric, the paint build), by the weather while its coat is gone; never on a good. Composed by tools, weapons, and armor alike (durability ≠ "tool"), and by `lib/structure/Building`; narrow via `MixinApi.isDurable`. Split out of `ToolMixin`. See [crafting.md](./subsystems/crafting.md) + [materials-response.md](./subsystems/materials-response.md). |
| `lib/material/` | `ConstructedMixin` | the **form axis** (sibling of `Tangible`'s material axis): a durable `constructionForm` word + a resolve-on-read `getConstruction()` `Construction` value-object, plus a `markupAugmenters` per-channel legibility-pips line. Composed by `Garment`/`Weapon`/`Shield` (armor is a `Garment` of the right material and form — there is no `Armor` class; a shield = a `Wieldable` covering-`Construction`); `MixinApi.isConstructed`. See [materials-response.md](./subsystems/materials-response.md). |
| `lib/craft/` | `CraftedMixin` | the per-instance maker's mark (composes `GradedMixin`): `{maker, recipe, craftedAt}` stamped once at craft-resolve + the DF-style `renderVerdict()` (band-word + prose + maker, never a number). Un-spoofable (maker derived from context). Composed by `CraftVessel`. See [crafting.md](./subsystems/crafting.md). |
| `lib/craft/` | `AssembledMixin` | ⭐ **a made thing of parts that keeps its parts** (the assembly build): a bill of `PartLine`s, each naming the member's own record and the `Joint` row it sits in (`/<root>/idea/Joint/<key>`, warmed lazily by `JointCatalogue`), with per-joint `slack` that wear loosens. Answers `fit` (raise, or replace one member), `repair` (tighten a joint) and `salvage` (a joint's reversibility decides the yield), afforded `environment` + `peers`. Requires `DurableMixin` beneath. ⚠ **Only on classes whose every row has a bill** — `lint:bills` holds both directions — so it is composed on the FAMILIES — `Tool`, `Weapon` (→ `Launcher`), `Garment`, `Vat`, `Lamp`, `Chair`, `Receptacle`, plus `Assembly` (a part that is itself made of parts), `Barrel`, `Shield` and cooking's `CookPot` — and a member with no bill is ONE PIECE (`isOnePiece()`, every method total), so nothing guards back down (the repair build folded the assembly build's nine narrow twins away, 2026-10-17). A part's own state (edge, name, mends, recipe) rides its line; a proper name is `NamedMixin`'s, read off the named part. See [assembly.md](./subsystems/assembly.md). |
| `lib/material/` | `SeasoningMixin` | converted wood (and soap) READ as it dries — green · drying · seasoned, a reading over the host's `MoistureMixin` moisture (no clock of its own since the ceramics review); it supplies the species' drying rate and crack risk to the water model. Plus the grain read: `wideFace` (authored on the board row) × sawn-not-quartered × seasoned = `isCupped()`, which a glued joint (`Joint.needsFlat`) refuses to seat. On `Timber` (the kernel's converted-stock rung, named by forestry's billet, carpentry's board, coopering's stave). See [assembly.md](./subsystems/assembly.md). |
| `lib/material/` | `FlawedMixin` | ⭐ the flaw RECORD (matter-model-overlaps D5): `flaws` (dunt · crack · check · misrun · shrinkage · blowhole · holed) with mends derived off the one mend record, `getIntegrity()`, `hasOpenFlaw(kinds?)`, `patchMaterial()` (hook), and the ONE hole rule `flawLeakLPerHour(headM, scaleM)` a vessel and a hull both sum. Split out of `IntegrityMixin` so a body can carry a hole without claiming it can be dropped, rung or broken: on `Good` and `Vessel` through `Integrity` (which composes it), and on `Ship` directly. See [materials-response.md](./subsystems/materials-response.md), [faces.md](./subsystems/faces.md). |
| `lib/material/` | `IntegrityMixin` | ⭐ how WHOLE a body is (ceramics B94): composes `FlawedMixin` (the record) and adds the article's half — the impact verdict and the thermal-shock judgment, `ringSound`, and `gradeAfterFaults` (a making fault is a grade CEILING). On `Good` and `Vessel`; a rivet is a mend record. ⭐ It also fails a body in WATER by its material (the paper build, 2026-11-04): `Material.wetStrength` (`null` = water does not break it) latches `sodden` past the soaked band via `Wet.afterWetted`, and the good goes to its `soddenTemplate` residue — paper and board to pulp, with no product-class latch. ([materials-response.md](./subsystems/materials-response.md), [paper.md](./subsystems/paper.md)) |
| `lib/material/` | `TearableMixin` | the **`tear` protocol** — one verb, each host deciding what tearing IS: a sheet into halves (the writing goes with them), a book gives up a page (the leaf whole), an envelope opens, a garment into rags, a packet spills. ⭐ A torn piece is made FROM what was torn (`madeFrom`), so it keeps that thing's owner. Not on `Good` (a hammer does not tear). See [paper.md](./subsystems/paper.md) |
| `lib/material/` | `FacedMixin` | a good's outside (and a vessel's inside) carries COATS — the glaze fired by heat-work, the lead leach by the contents' pH, the weeping jar; a coat that sets by the AIR (a limewash, an oil) sets over its air, and ⭐ the WEATHER works on every outside (`reconcileWeather`: coats thin at their material's rate where it reaches them, fade in the sun, nothing indoors — decomposition's exposure rule for a coat; the paint build). On `Good`, on `lib/structure/Building` and on a `Ship`'s hull ([faces.md](./subsystems/faces.md), [painting.md](./subsystems/painting.md)) |
| `lib/material/` | `GreenwareMixin` | unfired clay — plastic · leather-hard · bone-dry, which act each state allows, ruin by rain, frost or steam, ending at the first firing; a reading over `MoistureMixin` ([ceramics.md](./subsystems/ceramics.md)) |
| `lib/material/` | `CompoundingMixin` | a vessel where inputs fold into one product by mass (the one fold, review R1); its WORK is the matter's (a plastic charge kneaded, else stirred — the time, the words and the VERB: `knead` a stiff compound, `stir` a runny one, the wrong verb refused `wrong-work` (controller-liquidity W19) |
| `lib/thermal/` | `SelfHeatingMixin` | ⭐ *I make my own heat faster than I lose it, until I catch* — a heap's core temperature from its host's `heatingKPerDay` hook against its own cooling, and a combustible heap whose core passes its autoignition point catches. Promoted from `trade-farming` by the paint build (the oily rag and the hay rick have no common pack). On `HayBale`, `Rag` ([painting.md](./subsystems/painting.md), [fire.md](./subsystems/fire.md)) |
| `lib/craft/` | `FormingMixin` | an instrument that shapes a plastic mass into a named `Form` — the wheel, the brick table, the blowpipe; declares its own form classes and discipline (the kernel lends none, B102) |
| `lib/craft/` | `DipBathMixin` · `CarvableMixin` · `ImpressibleMixin` · `KneadVesselMixin` · `ShapeableMixin` · `HandWorkedMixin` · `TurnableMixin` · `StrikingDieMixin` | **protocol mixins** — a verb's contract with its target, on the model side, each the verb it serves (`dip`, `carve`, `impress`, `knead`, `shape`, `churn` — the dairying pack's, `turn`, `hammer … on`); the target PLANS (`*PlanFor` → an `ActPlan`), the controller is dumb. Which are earned and which are verb-checks is the verb-interfaces slate's ([verb-interfaces-slate](./slates/tech-debt/verb-interfaces-slate.md)) |
| `lib/spatial/` | `ChamberedMixin` | a thing with compartments of its own — chambers DECLARED as data (`chambers: [{key, template}]`) and minted by the mixin, never placed by hand; each a `Chamber` (`Atmospheric(Placing(Thing))`, one enclosing `in` placement) so whatever is put in it reads the chamber's own air. First consumer: carpentry's `LoftedSawmill` (the drying loft). See [spatial.md](./subsystems/spatial.md). |
| `lib/employment/` | `OrganizationMixin` | the **org chart**, lifted out of `BusinessMixin`: appointing authority (a `PrincipalRef` — `entity`/`office`/`seat`/`committee`) + positions + roster + `parentOrganization` nesting. Answers *who holds position P in organization O?* identically for a ministry, a shop and a press office — a thing that does not trade no longer has to pretend to. Composed by `OrganizationEntity` and (via the base constraint below) `BusinessEntity`. Also the LABOR MARKET reads: `openingsFor`/`openings` (derived, `headcount − holders` — nothing stores an opening, so a hire closes it and a `quit` reopens it by arithmetic) and `considerApplicant` → `ApplicationVerdict`, whose every refusal carries `wanted` AND `held`. `MixinApi.isOrganization`. See [employment.md](./subsystems/employment.md). |
| `lib/place/` | `CartographerMixin` | ⭐ **I keep a map of the places I perceive** — the policy (`keepsMaps()` / `mapOwnerKey()`, both overridable by the HOST), the conversion of live `Stuff` into plain claims (the durable handle, the locality address, the grouping address), and the routing into `NavigationApi.recordPlace`. ⚠ Extracted from `Avatar` in review: ~220 lines of it lived there behind a private predicate that re-narrowed the host set, and an NPC wanting a map would have had to reimplement the conversion. ⭐⭐ The perceiver **calls it directly** (`recordSurroundings` / `recordTimetableRead`, narrowed by `MixinApi.isCartographer`), which is the shape `BeliefStore.learnIdentityOf` already used. It was two optional `@hook`s on `Perceiver` for one review round; they had ONE implementer between them and an optional hook forces a structural cast at every call site — *a hook earns its keep by having more than one implementer*, which `Mobile.onTraversed` (still a hook here) does. The `map` VERB stays on `Avatar` — writing is a capability, reading is a person's. `MixinApi.hasMixin(x, Mixins.Cartographer)`. See [location-graph.md](./subsystems/location-graph.md). |
| `lib/employment/` | `BusinessMixin` | what's left once the chart moves out: the **trading** half only — operating locations + `banksAt` + account path. ⚠ Requires `OrganizationMixin` as a **base constraint** (`TBase extends MixinConstructor<Organization & OrganizationFields>`) rather than nesting it, because a nested generic mixin silently loses the inner mixin's whole surface at the type level; the constraint makes applying it to a non-organization base a compile error. Composed by `BusinessEntity`. `MixinApi.isBusiness`. See [employment.md](./subsystems/employment.md) + [mixins.md](./subsystems/mixins.md). |
| `lib/employment/` | `CapTableMixin` | a table of OWNERS and their units (harbors review 1, the institutions slate's first slice): authored `capTable: {units, transfer: free\|consent, rows}`, `majorityHolder()` (MORE than half, else nobody) — what the `{kind: owners}` appointing authority reads; `sellUnits`/`giveUnits` gated to `transfer`. On `platform/idea/Company` = `CapTable(Business)` (renamed from `PersistentBusiness`, 2026-11-24): a table that changes hands is history, filed as the business's `cap-table` paper after every move and read back as its hydration source. See [employment.md](./subsystems/employment.md). |
| `lib/retail/` | `ForSaleMixin` | ⭐ the ONE offer protocol `buy` speaks (harbors review 1): `offers(word)`, `sellerFor(word)`, `sell({buyer, word, ask})` → the outcome or a refusal returned before money moves, `purchaserOf`. `Stock` (via `ConsignmentShelfMixin`) and the transport pack's `HullBook` implement it. See [retail.md](./subsystems/retail.md). |
| `lib/retail/` | `HirableMixin` | a thing LET by the day (`rent`): `hireOut` (claimed before the money, D3) puts it in the hirer's custody (never title) and is the only record of the hire; `endHire` when it is put down where it was let from. ⛔ Not on `Good`. Transport's `Boat`. |
| `lib/press/` | `PublisherMixin` | an organization that **publishes** (same base constraint on `Organization`): `label`/`realm`/`visibility`/`feedPath`/`publishingPositions`. Releases are `StoredDocument`s under the publisher's own `feedPath` branch; `realm` and `visibility` **derive** from the publisher, so nobody claims a masthead by passing a flag. Composed by `OrganizationEntity`. `MixinApi.isPublisher`. See [press.md](./subsystems/press.md). |
| `lib/employment/` | `EmployedMixin` | an actor's employment relationships (sparse null-default `employments` store; `isFulfilling(discipline?)` = *am I the on-duty hand here* — on shift, in a seat whose house lists the discipline under `fulfills`, standing somewhere that house operates; `clockOn`/`clockOff` are the actor's own shift acts). ⭐ Nothing is composed to make somebody a maker — an Avatar and an NPC answer identically, which is what makes a PLAYER on shift the resolved maker. Mutators are gated by a **participant contract**, not `ApiOnly`: `FromMixin(Mixins.Organization, …)` — the employing organization is the legitimate caller, and the gate says *who*, not merely *not you*. Composed by `Character` (actor-agnostic; NPCs are the v1 consumer). See [employment.md](./subsystems/employment.md). |
| ~~`lib/employment/` · `OffstageMixin`~~ | — | ⛔ **retired 2026-11-24** (persistence-model D15) with `platform/place/Offstage` and every venue's offstage row: nowhere is null. A house says `offShift: out` and the roster tick takes an off-shift hand out of the narrative unless a brain's `callsAt` calls it somewhere. See [employment.md](./subsystems/employment.md). |
| `lib/attendant/` | `AttendantMixin` | the **storefront-attention** service-point capability (on a `Thing` fixture, the `BankMixin`-on-a-fixture precedent): owns the queue + leases **and the behavior over them** (`requestAttention`/`release`/`serveNext`/`evictIdleLeases`/`dropCustomer` are mixin methods called directly — no Api hop) + per-venue config (`discipline`/`serverPositionKeys`/`staffingPolicy`/`attendDurationMs`/`skin`). Being-attended = an `AttendanceEngagement` on the **server's** attention slot (one-at-a-time falls out of the slot; waiting is free). The lease's idle-eviction sweep is the one Api-shaped piece (`AttendantApi`/`AttendantLogic`, the `ResidencyLogic` "engine informs, object decides" shape). Composed by `AttendancePoint` (and `BankCounter`). `MixinApi.isAttendant`. See [attendant.md](./subsystems/attendant.md). |
| `lib/persistence/` | `PersistableMixin` | the self-persistence-spine **host** capability: marks a `Stuff` as a singleton persistence host (keyed by `templatePath`) whose runtime state captures into a `PersistedRecord` (`holder_snapshots`) and restores on materialize. Drives materialize-on-`onCreate` / seed-then-persist, the capture-on-`cleanupOnDestruct` backstop, the persistable `canEvict` fall-through, and the `shouldPersist()` opt-out hook (Avatar → `!isGuest`). Composed **outermost** by `Avatar` (and by authored persistable rooms / host chests). ⭐ Only a container or a body composes it (`lint:instanceable` invariant 15, persistence-model): a thing is kept by its container (`Container.isKept()`), a thing that is not contained RIDES a host (`PersistableApi.adoptRider`), history is a ledger document. Logic in `PersistableApi`/`PersistableLogic`. See [persistence.md](./subsystems/persistence.md). |
| `lib/combat/` | `CombatantMixin` | the "I can fight" capability: the `attack` + `fight` + `intervene` command affordances, the species-declared innate-attack hook (`naturalAttackChannel` → `getNaturalAttackChannel`), a banded `look` augmenter (the combat-state line while a fight is live), and (Build 2) the **standing combat posture** the consent handshake reads — the player-side `combat.lethality`/`combat.stopCondition` settings schema **plus** the authored `standingLethality`/`standingStopCondition` fields NPCs carry (NPCs aren't `Environment`s, so they can't hold settings). Carries **no** transient fight state — poise/tempo/flags all live on the `CombatSession`, never on the `Creature`. Composed by `Character`. Cycle 2 adds the canonical `defend` verb affordance. The combat-hooks build adds the seven **participant witness terminals** (`onSessionEntered`/`onExchangeResolved`/`onPoiseBandChanged`/`onDowned`/`onDefeated`/`onDefeatedFoe`/`onCoupBegun` — `@hook` no-op terminals, `super`-composed) and demotes `naturalAttackChannel` to the legacy single-attack fallback under `Species.naturalAttacks[]`. See [combat.md](./subsystems/combat.md) + [combat-hooks.md](./subsystems/combat-hooks.md). |
| `lib/combat/` | `CombatReactiveMixin` | the **instrument-dynamics marker** (the combat-hooks build; the `HazardMixin` scan precedent): the ONE mixin the combat engine scans for (`MixinApi.isCombatReactive`) at its declared seams — `onWielded`/`onUnwielded` (fired from the `Slotted` chokepoint), the `augmentInflict` compute hook (on the single augment carrier: wielded weapon, else the bare CombatReactive attacker), `onStrikeResolved`/`onStruck`/`onParry`/`onBypassed` witnesses. All hooks are `@hook` no-op terminals (override + `super`-compose), deliberately shadowable (never `@Final`/`@Unshadowable` — a shadow over a hook is the temporary-enchantment substrate), bound by the sync/deterministic/cheap contract, with consequences queued through the `CombatHookContext` (never executed in the hook frame). First consumer: `EnergizedMixin` composes it (the stun baton / electric eel shock delivery). See [combat-hooks.md](./subsystems/combat-hooks.md). |
| `lib/party/` | `PartyMemberMixin` | "I can belong to a party": a sparse `activePartyPath` pointer (+ transient `pendingInvitePartyPath`) with `ApiOnly`-gated setters (the `Employed` precedent), the `party` verb affordance, and the read surface combat's `PartyApi` seam consumes — `sideOf`/`areAllied` plus (combat-formations) the total `formationPathOf`/`roleOf`/`isCaptain` chain. Composed by **`Avatar`** and by the hireable **`Mercenary`** (`= PartyMemberMixin(NPC)`) — never the base `Character`, so a plain NPC/beast is `solo`. See [party.md](./subsystems/party.md) + [combat-formations.md](./subsystems/combat-formations.md). |
| `lib/relation/` | `RelatingMixin` | "I keep named sets you can ask me for" (naming overhaul B1): the one protocol MQL's `holder:~name` and `holder:~` call — `relationsFor` / `relatedBy` / `groupRefOf`, synchronous, resident only. Composed ONCE beneath its contributors (`ContactsMixin` — your lists and your managed groups; `PartyMemberMixin` — `~party`) and on the holders (`Warren` `~rooms`, `CharterBook` `~ships`, `AetherHost` apps, tpa's `TravelCard`); a second application returns the class unchanged, so one `super` chain runs through every contributor. Not on `Stuff`/`Thing`/`Idea`. See [mql.md](./subsystems/mql.md) § Relations. |
| `lib/social/` | `PrivacyMixin` | *what others may see about this person* (privacy-holes, 2026-12): the four `privacy.*` settings (`history` · `competence` · `standing` · `renown`, each `public`/`contacts`/`private`/`list:<name>`), `showsTo(kind)` — asked by each data read, never a command — and the innate `privacy` verb. On `Avatar`, beside `ContactsMixin`; narrow with `MixinApi.isPrivacy`. See [shell-environment.md](./subsystems/shell-environment.md) § `privacy.*`. |
| `lib/social/` | `AcquaintanceMixin` | *making yourself, others and what you know known to others* (species build, 2026-12; split out of `SoulMixin`, which is emotes only): `introduceSelf` · `introduceOther` (`introduce`, people only) · `pointOut` (`point <creature>` — what you believe a creature is, said aloud; only persons learn) · `introduceOnChannel`, and the `social.autoIntroduce` / `social.autoIntroduceChannels` settings. Composed by `Character`; `MixinApi.isAcquaintance`. See [belief.md](./subsystems/belief.md) · [emotes.md](./subsystems/emotes.md) |
| `lib/employment/` | `OnCallMixin` | the house's call rule (`call: regulars \| rota`, `callFor`) carved off `OrganizationMixin` (controllers-are-io D6): a business answers it, a government does not. On `BusinessMixin` only. See [employment.md](./subsystems/employment.md). |
| `lib/place/` | `HaulOutMixin` | pulling a helpless body out of a water (`pullOut`, `deliverOut`, `isHelpless`), carved off `WaterPlaceMixin` (D6); both on every water place. See [underwater.md](./subsystems/underwater.md). |
| `lib/metabolism/` | `EatingMixin` | the `eat` act (`eat`, `claimUtensil`, `leaveCrumbs`), carved off `MetabolicMixin` (D6), typed over it; on `Creature`. See [metabolism.md](./subsystems/metabolism.md). |
| `lib/metabolism/` | `DiningMixin` | the meal: sitting down to it (`MealEngagement`, a bite at a time), what is offered to a person and what they answer, the beats a meal tells. On `Character`. See [food.md](./subsystems/food.md) |
| `lib/npc/` | `PatronMixin` | somebody who buys their own supper and their own round: what the boards sell that they can afford and would like best; `lastResort` on the person's row says what is had only when there is nothing else. On `NPC`. See [food.md](./subsystems/food.md) |
| `lib/metabolism/` | `EliminationMixin` | the body's output (sanitation): bladder and bowel in physical units filled by the shipped slice, the urge bands and the body line, the hold limit, `relieve`'s one decision (`excretionPlanFor`) and the `excrete` act; outer of `MetabolicMixin` on `Creature`. See [sanitation.md](./subsystems/sanitation.md). |
| `lib/species/` | `WasteMixin` | marker on `Animal`: this body makes waste (`MixinApi.hasWaste`); a made body (a construct's lifecycle) does not. See [sanitation.md](./subsystems/sanitation.md). |
| `lib/supply/` | `SuppliedMixin` | ⭐ it gives what its SUPPLY gives: premises → `ParcelApi.waterOf` → the supply, its head and the room's pipe — moved out of `WaterFixture` so a toilet's cistern draws as a tap does; on `WaterFixture` and `Toilet`. See [water-supply.md](./subsystems/water-supply.md). |
| `lib/supply/` | `WasteSinkMixin` | ⭐ **protocol** — where a premises' waste goes (`takeWaste(load)`, gated to `Toilet`): the sewer `Conduit`, the arcana `Reclaimer`, the `Midden`; the default refuses. A premises cites its sink on its title claim (`ParcelApi.wasteOf`). See [sanitation.md](./subsystems/sanitation.md). |
| `lib/encumbrance/` | `BuoyantMixin` | displaced volume and net buoyancy, carved off `LoadBearingMixin` (D6); on `Creature`. See [encumbrance.md](./subsystems/encumbrance.md). |
| `lib/chattel/` | `MadeFromMixin` | what a made good was made from and by (`recordMadeFrom`, `getMadeFromOwner`, `recordMadeBy`), carved off `ChattelMixin` (D6); on `Good` and `Vessel` only, never an animal. See [chattel.md](./subsystems/chattel.md). |
| `lib/ground/` · `lib/pump/` · `lib/craft/` · `lib/travel/` · `lib/bulk/` | `SplittableMixin` · `PumpableMixin` · `PumpSourceMixin` · `LiftSourceMixin` · `CuttableMixin` · `CutPlannerMixin` · `TravelNodeMixin` · `SeatIssuerMixin` · `PourTargetMixin` · `StirTargetMixin` | **protocol mixins** (`_mixinKind = 'protocol'`, D8) converted from bare interfaces: `split`, `pump` (and its source), `bail`'s lift source, `cut` (the target plans `cutPlan`; the tool plans with `CutPlannerMixin`; `rive`/`butcher` are their own `RivableMixin`/`ButcherableMixin` — controller-liquidity D14; `saw` is `Bole.sawPlanFor` since W17), `teleport`'s node, `SeatIssuerMixin` (`lib/employment/` — what a seat's `issuedBy` asks to hand its holder on hiring; the TPA Authority issues the guild's ticket, alpha-places W11), `pour`'s target (`receivePour`), `stir`'s target (`stirPlanFor` — a compound, a knead vessel, a build, a liquid in a holder; matter-model-overlaps D15). See [mixins.md § protocol mixins](./subsystems/mixins.md). |
| `lib/structure/` | `MaintainableMixin` | ⭐ **protocol mixin** — *my fabric is kept by `maintain`* (controller-liquidity W13; a mixin since the matter-model-overlaps pre-merge audit): `fabricKind()` · `upkeepDiscipline()` · `maintainWith(kit)`, with defaults (a house's fabric, nobody's Discipline, made sound and the kit worn). Composed by `Ship` and `Building` (requires `Durable`). The residence pack's `maintain` narrows on `MixinApi.isMaintainable`, `repair`'s mend ladder skips its wear rung on it (D8), and `Faced.bareWearPerDay` wears it — or a `Bilge` hull — at the house's rate once its coat is gone. See [painting.md](./subsystems/painting.md), [ship.md](./subsystems/ship.md). |
| `lib/craft/` | `PortionedMixin` | ⭐ **a whole food made to be divided** (food-and-drink, 2026-12-26): a pizza, a loaf, a cheese. Portions counted in place as one number that bites and slices both move (`Tangible.lighten`); answers `Cuttable.cutPlan`; `takeAway(taker)` makes one a thing with the whole's record and the whole's title. On `PortionedFood`, `Loaf`, `Wheel` — never `Provision`. See [crafting.md](./subsystems/crafting.md) § A whole food in portions |
| `lib/craft/` | `RivableMixin` · `ButcherableMixin` | ⭐ **protocol mixins** (controller-liquidity D14): the cutting acts that are not `cut`. `rivePlanFor` — a bole gives billets, a billet what a recipe rives out of it (the wood's `cleavability` decides); `butcherPlanFor` — the body keeps a ledger of which lines are still on it (`Corpse` overrides with its tissue record; the default is a body with no ledger, broken down once, whole). Were two keys of `Cuttable`'s retired ten-verb answer map. See [crafting.md](./subsystems/crafting.md), [butchery.md](./subsystems/butchery.md). |
| `lib/fire/` | `HeatedMixin` | ⭐ **protocol** behind `heat` (W7c): `heatPlanFor` → the host's `takeHeat` hook — a build latches the hottest heat it reached (a tempered piece loses its temper), an instrument held in a dry flame is sterilized. Hosts `ManualBuildMixin` + the clean-kept tools. ⚠ NOT a vessel — a pot is `put … on` a hearth and the world heats it. See [fire.md](./subsystems/fire.md). |
| `lib/cleanliness/` | `BrushableMixin` | ⭐ **protocol** behind `brush` (decomposition D9): the default answers *nothing to brush*; `SoilableMixin` (the loose dirt) and `DurableMixin` (the rust and mold) each override and add their part to `super`'s; composed twice on a thing that is both, its default hands on to the layer beneath. See [decay.md](./subsystems/decay.md). |
| `lib/cleanliness/` | `WashableMixin` · `SweepableMixin` | ⭐ **protocols** behind `wash` and `sweep` (W7c; `Sweepable` slimmed W18). `Washable`: composed by `SoilableMixin`, `HygieneMixin` overrides for the hands; one `WashSpec` chemistry per wash. `Sweepable`: `FloorMixin` (into a heap) and `FluedMixin` (the chimney), one result shape. ⚠ A grate is `rake`d (`Burner.rakePlan`), never swept. See [cleanliness.md](./subsystems/cleanliness.md). |
| `lib/instrument/` | `SampleableMixin` | ⭐ **protocol** behind `sample` (W7c): which piece comes off is the thing's — `SampledMixin` (a split or the whole lump), `Plant` (one stem at the part named), the ground pack's `StrataMixin` / mining's `WorkingMixin` (the face). The STAMP stays the verb's. See [instrumentation.md](./subsystems/instrumentation.md). |
| `lib/description/` | `ReadableMixin` | ⭐ **protocol** behind `read` (W8): `DisplayMixin` (what the screen shows), `MarkedMixin` (perceive + decode), the paper leaves (`Book` opens at the page). Wordless answer; `read` never casts. See [paper.md](./subsystems/paper.md). |
| `lib/bulk/` | `WaterDrawableMixin` | ⭐ **protocol** (W8): *water can be drawn from it, here, now* — the one read `cool`/`rinse`/`wash`/`water` ask (it settles what a vessel holds first; draws nothing). Composed by the vessel classes that hold water, overridden by `ShoreMixin`; never by `BulkableMixin` at large (a wine cask is no source). See [bulk.md](./subsystems/bulk.md). |
| `lib/expanse/` · `lib/place/` | `AnchoringMixin` · `LaunchableMixin` | ⭐ **protocols** (W8): `anchor` over a small craft's killick and a ship's `anchorHere`; the water that says where a boat goes in and comes out (the river's and the sea's warrens), so the transport pack narrows on `MixinApi.isLaunchable` and never imports water. See [river.md](./subsystems/river.md), [expanse.md](./subsystems/expanse.md). |
| `lib/place/` | `WayIndexMixin` | *this Idea knows the realm's ways* (W21): the kernel declares the question, the transport pack's `LaneCatalogue` composes it and names it in `ways.indexPath`; the one consumer is `analyze rooms`' corridor scope. No pack → no ways, an absence. See [logistics.md](./subsystems/logistics.md). |
| `lib/structure/` | `Maintainable` | ⚠ **a shape, not a mixin** (W13): the fabric `maintain` keeps up, implemented by `Building` and `Ship` — each answers its words' facts, Discipline and whether a thin coat matters. It mends the `Durable` fabric only; a coat is `paint`'s. See [painting.md](./subsystems/painting.md), [ship.md](./subsystems/ship.md). |
| pack `src/lib/` | `FellableMixin` (trade-forestry) · `AssayingMixin` (trade-mining) · `HammerableMixin` · `QuenchableMixin` (trade-smithing) · `PrintingMixin` (trade-printing) | ⭐ **pack protocol mixins** (controller-liquidity W9–W13): `fell` on a stand or a planted tree; an assay kit and an assay bench (time, fee, ceiling — never access); what a blow does is the piece's; the tub answers what the piece is (a build finishes, hot steel hardens); a press and a printer. Value objects beside them, not mixins: `DyeBath` (trade-dyeing — the vessel's contents decide mordant vs dye), `TextileWork` (trade-textiles — `scutch`/`spin`/`weave` at a worker's hands), `IronCarbon` (trade-smithing — the one copy of the carbon facts), `Ascent` (residence — the ladder's condition gate); and `LettingWarren` (residence — a circulation warren whose units are let, the dorms' and the flats' one act). |
| `lib/supply/` · `lib/description/` | `PoweredMixin` · `WaterPoweredMixin` · `NameTakingMixin` | markers a pack's reader narrows on (D7a): the supply a thing draws, the generator that makes it, a thing that takes a name. |
| `lib/supply/` | `PowerSourceMixin` · `MeterKeeperMixin` | ⭐ **protocols** (power-utility, 2026-12): `PowerSource` is *a thing that makes watts for somebody else to draw, at a posted rate* — `outputW` · `capacityW` · `getRate` · `powerPayee` · `supplyReport`, composed by the water pack's `HydroStation`, energy's `Intertie` / `WindSource` / `SunSource` and arcana's `ManaConverter`, read by the grid's dispatch and `analyze power`. `MeterKeeper` is the `WayIndexMixin` shape — the kernel declares the question (*whose meter is this premises on, and what does it read*) so the platform `power` verb can ask a pack; energy's `PowerLedger` composes it, found by `ReadingCatalogue`'s `/idea/meter/` dictionary. Defaults refuse (`no-meter`). See [energy.md](./subsystems/energy.md). |

⭐ **A protocol with ONE host is a method on that host** (controller-liquidity
W17, owner): `SawableMixin` → `Bole.sawPlanFor` (the sawmill asks a `Bole`
by class), `WaterEntryMixin` → `Shore.wayIntoWater` (`WaterPlace`, which
composes a shore, overrides it), `SurveyedMixin` → `Structure.readOutside`
and the `rooms` reading (its verb retired with it; the place read sat on
`Place` until W21 moved it into `RoomsReading` — an interpretation over five
other objects is the reading's, not every location's). A protocol earns its
mixin by its hosts; with one, the mixin is ceremony and `MixinApi.isX`
narrows on what `instanceof` or the host's own predicate already says.

### Mixin Composition Constraints

Where a mixin only makes sense on top of another, encode it in the
generic bound rather than in a comment. Example:

```typescript
// MobileMixin requires a Containable base — compile error otherwise.
export function MobileMixin<TBase extends MixinConstructor<Stuff & Containable>>(
  Base: TBase
) { /* ... */ }
```

When a constraint is intentionally relaxed (e.g., `CommandGiverMixin`
isn't bound to Container/Containable so loose objects can still expose
commands), leave a comment explaining why.

⭐ **One canonical order** (cms W8): every stack composes its mixins in the
order `lint:mixin-order` derives from the bounds and the declared pairs
(`// mixin-order: outside <BMixin> -- <reason>` on the outer factory), a
stable tiebreak for the rest; a stack that needs another order says so
beside itself (`// mixin-order: diverges -- <reason>`). See
[mixins.md § One canonical order](./subsystems/mixins.md).

#### ⚠⚠ `MixinConstructor<Stuff>`, and the pack-boundary trap

**Always bind the base to `Stuff` (or narrower).** A bare
`<TBase extends MixinConstructor>` loses the `Stuff` surface, and the
failure does not show up where you are working — it shows up in the
**capability packs**, which import platform classes through the server's
`exports` map and then see a class that is no longer assignable to
`Stuff`.

⭐ The symptom, recorded because it cost a day: moving four members off
`CraftVessel` into a new mixin produced **222 type errors, every one
inside a pack and none in the server tree**. Isolated by reverting that
one class with the new mixin files still present: 1 error. Three fixes
were tried and rejected on the wrong theory (the inline `return class`
form, the `Provision.ts`-style declaration merge) before the same move
succeeded with `MixinConstructor<Stuff>` plus the class-DECLARATION form.

⚠ Stated as the likeliest cause, not a proven one — the constraint was
never tested in isolation. **If a member-move off a pack-imported class
produces pack-only assignability errors, check the generic bound first.**

⭐ And note the declaration form is not free choice: a decorator
(`@CallSecurity`) is **not valid on a class-expression member**, so any
mixin with a gated method must use `class X extends Base {…}` +
`return X` (the `ChattelMixin` shape), not `return class {…}`.

### Public-Shape Interfaces Colocated With Mixins

Every mixin file exports an interface with the same name as the mixin
(e.g., `Container`, `Containable`, `Sensor`, `Vocal`, `CommandGiver`)
describing the public surface the mixin adds. These interfaces are
what `MixinApi.isX()` narrows to — they MUST live next to the mixin
implementation, never in a central type barrel.

### `Mixins` Registry

`lib/mixin.ts` lists every registered mixin by name. Always use
`Mixins.X` constants instead of string literals when calling
`MixinApi.hasMixin()`:

```typescript
// CORRECT
if (MixinApi.hasMixin(ctor, Mixins.Container)) { /* ... */ }

// WRONG — string literal, breaks under refactor
if (MixinApi.hasMixin(ctor, 'ContainerMixin')) { /* ... */ }
```

For narrowing-and-calling, prefer the type predicate:

```typescript
if (MixinApi.isContainer(obj)) {
  obj.addContainable(item); // obj: Stuff & Container
}
```

See [antipatterns.md § Duck Typing with Mixins](./antipatterns.md#duck-typing-with-mixins)
for the full rule.

## File Naming Conventions

- **Mixin files**: `Propertied.ts`, `Detailed.ts`, `Visible.ts` (NO
  "Mixin" suffix in the filename). The exported function is still
  named `PropertiedMixin()`. The internal class-name marker is still
  `_mixinName = 'PropertiedMixin'`.
  Test files: `Propertied.test.ts`, `Detailed.test.ts`.

- **Class files**: match the class name. `Avatar.ts`, `Player.ts`,
  `Thing.ts`, `Location.ts`.

- **Api files**: lowercase with `.ts`. `stuff.ts`, `player.ts`,
  `mixin.ts`, `containment.ts`, `message.ts`, …

- **Command YAML views**: `perception/look.yaml`, `social/say.yaml`,
  in the platform content pack's `content/platform/cmd/<category>/` (grouped into
  category subdirs; the `command-view` document kind). Served store-first
  by `CommandApi`, disk as the counted fallback.

- **Command controllers**: in `mud/platform/idea/cmd/<category>/`, e.g.
  `perception/LookController.ts`, `movement/GoController.ts`.

## Member Privacy: `#` vs TypeScript Modifiers

Two privacy mechanisms with different threat-model semantics:

- **TypeScript modifiers** (`private`, `protected`, `public`) —
  compile-time only. Fields are public properties at runtime:
  reachable via bracket access, reflection, `JSON.stringify`, Proxy
  traps, subclasses that override-and-super.
- **ECMAScript hard-private** (`#name`) — runtime-enforced. Cannot be
  reached by bracket access, reflection, Proxy traps, subclasses, or
  replaced prototype methods. Lexically bound to the class body.

Convention is **layer-based**:

- **Mediator/trusted-surface code** —
  `packages/server/src/backend/` and `packages/server/src/mud/api/`
  — defaults to `#` for private members. These layers wrap and
  mediate access for everything else, and `#` ensures internal slots
  are invisible to the wrapping Proxy.
- **Domain code** — `packages/server/src/mud/lib/`,
  `packages/server/src/mud/platform/` —
  defaults to TypeScript modifiers. Domain code carries persistent
  fields that the `Hydrator` reflects into; those fields MUST be
  public. Use `protected` for subclass extension points (e.g.
  `prepareDestroy()`-style hooks), `private` for class-internal
  helpers and caches.

**Special cases** where `#` is appropriate inside `lib/` or `platform/`:

1. A reentry guard or invariant-critical flag where a malicious
   subclass overriding a method could corrupt state.
2. An internal slot that must be deliberately shielded from the
   call-security framework (the trusted method body bypasses
   mediation when touching its own state).
3. A field whose only legitimate access is the class itself, where
   forcing tests to use a deliberate observation seam is the desired
   outcome.

Caches, helpers, and ordinary internal state do NOT qualify. When
introducing `#` in domain code, leave a one-line comment explaining
which case applies.

**Hard constraint**: persistent fields (anything declared
`{ persistent: true }` in `fieldMeta`, at any layer of the chain)
cannot be `#` — the `Hydrator` reflects into them and `#` slots are
unreachable from outside the class body.

### Field metadata is ONE static

Everything a field declares about itself lives in `static fieldMeta`,
keyed by instance field name:

```ts
static fieldMeta: FieldMeta = {
  mass:         { persistent: true, marshaller: QuantityMarshaller.pathFor('kg') },
  container:    { instruction: true, authorable: true },
  _speciesPath: { ref: 'identity', persistent: true },
  exits:        { ref: 'instance', lifetime: 'owned' },
};
```

It replaced four parallel field-keyed statics (`fieldMeta`'s persistent entries,
`fieldMeta`'s marshaller entries, `fieldMeta`'s instruction entries, `fieldMeta`'s stackIdentity entries) and the
`@authorable` / `@runtimeState` TSDoc tags that a source scan used to
grep for. Collected by `MixinApi.getAllFieldMeta`, up the prototype
chain, own-property only, **merging PROPERTIES independently** —
first-declaration-wins per property, concrete class first — so a
subclass adding a `marshaller` to a field its base declared persistent
gets both.

The `ref` / `lifetime` axes are the reference model; see
[ref-shapes.md](./ref-shapes.md). Invalid combinations throw at class
registration, and `pnpm lint:field-meta` carries the whole-tree rules
registration cannot see.

**Class-level statics did NOT fold in.** `commandContributions`,
`settings`, `subscribableFields` and `markupAugmenters` are keyed by
audience / setting key / virtual projection / nothing — not by field —
so they are a different question and stay separate.

## Bands vs Numbers — presentation default, not security veil

Saxonberg surfaces many derived quantities (competence, traits, renown,
regard, standing) as **bands** rather than raw scalars — the "honesty
firewall" language in [advancement.md](./subsystems/advancement.md),
[trait.md](./subsystems/trait.md),
[crafting.md](./subsystems/crafting.md), and the bible. That pattern is
load-bearing in some places and merely cosmetic in others, and the two
have been conflated. This section draws the line so the reflex stops
getting over-applied.

**Banding does up to four distinct jobs**, with different criticality:

1. **Epistemic honesty** — a derived estimate (e.g. a BKT `theta`) does
   not actually carry the precision a float implies. The band is the
   *honest* readout; the scalar is noise. ("No quantity without a
   referent.")
2. **Diegetic realism** — a character experiences "Bob seems to like
   me," not "regard 47." Numbers are non-diegetic.
3. **Anti-legibility** — keep social standing *contestable* rather than
   a public credit score (the *Nosedive* failure). Protects the social
   fabric.
4. **Anti-gaming / Goodhart** — blur the gradient so players optimize
   play, not the metric. **The weakest job** — visible-number grinding
   is a survivable, often fun failure mode, and (see below) it never
   defended against the only actors who could truly exploit it.

**The governing question is not "band or number." It is "whose hidden
state is this?"**

- **A character's OWN derived state** (their competence, traits,
  standing, self-renown) → banding is **presentation**, not security.
  Honest and tidy, but **not critical**. There is no exploit in a player
  seeing their own competence as a number. An author who wants a
  numeric character sheet may build one; the band is just the friendly
  default, cheaply overridden, creating no caste.
- **ANOTHER agent's hidden state** (what Bob believes/feels about you,
  whether a disguise holds, how good a rival actually is) → the
  constraint is **genuinely critical**, and it is not really "banding"
  at all — it is *no mind-reading*. A player-authored "regard-o-meter"
  exposing others' exact feelings would collapse the bluffing /
  deception / mediated-belief game for the whole server. This is
  protecting *shared hidden information*, not veiling a dirty number.

So: **band-as-presentation** (own state, optional) vs
**opacity-as-mechanic** (others' hidden state, load-bearing). Use the
security justification only for the second.

**The wizard critique, conceded.** A band was never a defense against
wizards and cannot be — a wizard reads `RAW_TARGET`, evals, mints. That
is the code-trust boundary the whole call-security model already rests
on; banding neither creates nor strengthens it. Invoking "anti-gaming"
to hide a number *from wizards* is incoherent. What actually contains a
wizard-authored player-facing exploit is (a) a small vetted wizard
population, (b) the publish/review gate (law==code), and (c) norms +
**dogfooding**. The real two-tier risk is not that wizards *see*
numbers — it is wizards ceasing to *dogfood* and playing a different
game than the mortals they build for. That is cultural, not a
number-hiding problem, and no band fixes it. The tier stays healthy by
being **earnable** (the player→contributor on-ramp) and dogfooded.

**Architectural resolution — kill the "hidden truth" framing.** Wherever
possible, *do not store an authoritative scalar* — **derive the band on
read** (competence, renown, traits, standing already do). With no stored
float there is no secret being veiled: wizard and mortal run the *same*
computation and get the *same* band; the wizard sees arithmetic, not a
privileged number. A genuine store-and-hide is justified only where a
real scalar must persist **and** it is another agent's hidden state
(belief, regard, disguise). Everywhere else the bias is: **expose the
data to authors, trust the publish gate, let the band be a default, not
a wall.** When banding an *own-state* stat, do not cite anti-gaming or
security as the reason — cite honesty or diegesis, and know it is
overridable presentation.

## Code Style

From `.prettierrc.js`:

- 80 character line width
- 2 spaces for indentation
- Double quotes for strings
- Semicolons required
- Trailing commas (ES5 style)
- LF line endings

From `.eslintrc.js`:

- React import not required in JSX (React 17+)
- Unused variables warning (allow `_` prefix)
- TypeScript recommended rules

**Import style**: NEVER use `.js` extensions in import statements.
TypeScript's `NodeNext` module resolution handles extensions
automatically. Use extension-free imports for all `.ts`/`.tsx` files:

```typescript
// CORRECT
import { Stuff } from '../stuff/Stuff';
import { Location } from './Location';

// WRONG
import { Stuff } from '../stuff/Stuff.js';
import { Location } from './Location.js';
```

## "Go Through the API Layer"

Several recurring rules collapse into one principle: **never call into
internal mechanism directly when an Api method exists for the same
job**. The Api layer threads through the security gate; direct calls
bypass it.

| Don't | Do |
|---|---|
| `obj.destroy()` | `StuffApi.destruct(obj)` |
| `new SomeStuff()` | `await StuffApi.create(() => new SomeStuff())` or `await StuffApi.clone(path)` |
| `item.setContainer(c); c.addContainable(item)` | `ContainmentApi.move(item, c)` |
| `typeof obj.getContents === 'function'` | `MixinApi.isContainer(obj)` (narrow) or `MixinApi.hasMixin(ctor, Mixins.Container)` (introspect) |
| `obj.fullName ?? obj.name ?? 'something'` | `obj.getPresentation()` |
| `creature.move(loc)` (raw containment) | `creature.travel(loc, 'walk')` (locomotion) |

See [antipatterns.md](./antipatterns.md) for the full rule with examples.

## Module scope declares; lifecycles initialize

Module evaluation in `src/mud/**` may only **declare**: imports/exports,
classes, functions, interfaces/types/enums, `declare module`
augmentations, and `const`/`let` declarations (initializers included —
pure value construction is a declaration). It must not contain
**free-standing executable statements**: bare calls, registrations into
other modules' state, loops, conditionals, assignments. Enforced by
`pnpm lint:module-scope` (`scripts/check-module-scope.ts`, CI-gating —
a real TS-parser statement scan, not a regex).

Why: import-time side effects couple correctness to import order, make
HMR re-evaluation a semantic event ("what re-runs when this module
reloads?" had per-site answers), and hide initialization from every
lifecycle you can reason about. The 2026-07 antipattern sweep removed
the whole population (~130 statements) and replaced each family with a
runtime lifecycle:

| Was (module-scope statement) | Now (lifecycle) |
|---|---|
| `SchedulerApi.registerActivity(type, cls)` in every activity module | **Capture-at-start** — `SchedulerRegistry.start(engagement)` captures `engagement.constructor` into the type→class dispatch index; `reloadActivity` re-points it after a hot reload. Registration doesn't exist as a concept. |
| ~~`SecurityApi.decorateApiClass(XApi)` tail in every `api/*.ts`~~ | **Kept as a sanctioned module-scope exception.** An `*Api` class is a thin, non-HMR-able interface imported directly, so the module tail IS its registration — there is no lifecycle to route it through. The sweep briefly moved this to `ModuleApi.stamp`; it was reverted. The tail lives in `check-module-scope`'s allowlist (`EXEMPT_API_DECORATE` on `mud/api/*.ts`). The four bootstrap-special Apis (`security`/`module`/`proxy`/`execution-context`) still self-decorate not at all. |
| `DialogueEffectRegistry.register('bank-circle', …)` at module scope + a boot side-effect import | **Instance lifecycle** — `BankCounter.onCreate` registers it: a live bank fixture is exactly when the verb becomes real. |
| `Stuff._registerTopLevelBranch(Thing)` in each of the five branch files | **Identity registration via the boot lifecycle** — `Stuff.registerTopLevelBranches([...])` from `BootstrapManager.installFrameworkWiring` (boot + vitest setup), compared by class identity (loader-agnostic, unlike a module-id check). |
| Registry-class handoffs (`register<X>RegistryClass`), the security↔shadow slot, the shadow↔command bridge, the glob merge-on-arrival ripple | **`BootstrapManager.installFrameworkWiring()`** — one idempotent boot call, invoked by `BootstrapManager.run()` in production and, in tests, by an explicit `import "…/test-bootstrap"` in each file that needs a wired world (`src/test-bootstrap.ts`; it was a global vitest setup file until the setup tax made it a third of the suite wall-clock — see docs/testing.md). |
| `installOnlineHoldersProvider()` auto-install on import | Called explicitly from `AppBootstrap.run()`. |
| `engine.registerFilter(…)` ×14 (Prose), `registerConverter(…)` ×23 (Quantity), `validator.preload = …` (validators) | **Lazy first-use initializers** (memoized builder functions) / folded into the `const` initializer (`Object.assign`). |

Entry-point scripts are exempt by nature — `main()`, `AppBootstrap`,
seeders, and the vitest setup file are *where lifecycle calls live*,
not modules someone imports for their exports. The loader-injected
`ModuleApi.stamp` tail is machine-generated framework lifecycle, not
authored code. When new initialization is needed, pick the matching
lifecycle above; do not add a module-scope statement (the lint will
refuse it).

## Phase Numbering Note

If you're reading the older planning docs and wondering where Phases
5 and 6 went: they got **absorbed**, not skipped. Phase 5
(Communications) shipped as part of Phase 3 messaging plus the
say/tell controllers in `content/platform/cmd/` and `mud/platform/idea/cmd/`. Phase 6
(Extended Object Model) shipped as `Thing.ts`, `Detailed.ts`,
`Propertied.ts`, `Location.ts` in `lib/stuff/` and
`lib/spatial/`. Implementation status now lives in
[roadmap.md](./roadmap.md).

## Cross-References

- **Subsystem docs** (the load-bearing details):
  - [templates.md](./subsystems/templates.md) — clone pipeline,
    Hydrator, TemplateApi, folder/leaf invariant
  - [persistence.md](./subsystems/persistence.md) — the `Document` base
    (plain records, not Stuff) vs Templates→Stuff,
    PersistenceManager, around-hooks
  - [lifecycle.md](./subsystems/lifecycle.md) — create/destroy
    choreography, construction sentinel, prepareDestroy
  - [state-model.md](./subsystems/state-model.md) — what gets
    persisted, Avatar self-contained, the `Document` track for records
  - [messaging.md](./subsystems/messaging.md) — MML, Scene composer,
    sensor routing, movement-message defaults
  - [shell-environment.md](./subsystems/shell-environment.md) —
    `EnvironmentMixin` settings keyspace, schema-on-mixin, `settings`
    / `var` commands, `resolveSetting` cross-host helper
  - [call-security.md](./subsystems/call-security.md) — proxy
    interception, decorators, policies, shadows
  - [mixins.md](./subsystems/mixins.md) — class-factory mixins,
    infrastructure, authoring conventions, integration with
    persistence / commands / security
- [antipatterns.md](./antipatterns.md) — patterns to avoid with the
  correct alternative for each
- [roadmap.md](./roadmap.md) — what's left to build
- [vision.md](./vision.md) — product vision (less load-bearing
  technically)
