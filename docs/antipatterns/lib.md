# Antipatterns — Layer: the object model

Read when writing a mixin, a Stuff class or a value class under `lib/` or `platform/`. Highest priority first. Each entry's fields and the organizing principle: [antipatterns.md](../antipatterns.md).

## Keywords Where You Mean *Identity* — Match Materials, Never Words
> **ap** · reach `layer:lib` · guard `judgment` · caught `drive` · live
> **Rule:** Don't match keywords or names to decide what a thing is — match the material's tags or composition; keywords are for typed input.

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

## An optional witness implemented by more than one composed layer
> **ap** · reach `layer:lib` · guard `judgment` · caught `drive` · live
> **Rule:** Don't implement an optional witness as if you own it — call the inner layer's version first; mixin methods do not merge.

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
subclass `onDestruct` calls `super.onDestruct()`. ⭐ For a witness DECLARED
as a `@hook` with a default, `lint:hook-chains` counts every override that never, or not
always, chains (sweep-2): `onDestruct` stands at zero, the rest at their census. A probed
one like `onSlotReleased` is on no list, so nothing watches it. **Declare the default**, and
an override is a plain `super.<hook>(…)` that a gate can see.

The general rule: **an optional witness is a shared channel, not a slot you
own.** Write to it as though somebody else already has.

## Deriving a CLASS path by concatenating a TEMPLATE prefix
> **ap** · reach `layer:lib` · guard `judgment` · caught `drive` · live
> **Rule:** Don't build a class path from a template prefix or filter rows by a class directory — name the class path outright.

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

## A room fixture contributing in the `environment` bucket
> **ap** · reach `layer:lib` · guard `judgment` · caught `drive` · live
> **Rule:** Don't put a fixture's verb in `environment` (outward, for carried things) — use `peers` so people in the room get it.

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

## A capability gated on a mixin only NPCs compose — a grant no player can hold
> **ap** · reach `layer:lib` · guard `judgment` · caught `drive` · live
> **Rule:** Don't gate a capability on a mixin only NPC classes compose — put the grant as data on the granting record so players can hold it.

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
[augmentation.md](../subsystems/augmentation.md) and
[employment.md](../subsystems/employment.md) § Capability grant.

## A sync read of a LAZILY-WARMED singleton on a path nothing preloads
> **ap** · reach `layer:lib` · guard `judgment` · caught `drive` · live
> **Rule:** Don't add a sync read of a lazily-warmed singleton to a path nothing preloads — warm it on that path (e.g. preloadForSenseGate).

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
> **ap** · reach `layer:lib` · guard `judgment` · caught `drive` · live
> **Rule:** Don't have a reader integrate the state it reads (reconcile inside reconcile) — the owner integrates; readers read the last value.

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

## Breaking a tie between equally-able agents by sorting IDENTITY PATHS
> **ap** · reach `layer:lib` · guard `judgment` · caught `drive` · live
> **Rule:** Don't break ties between equally-able agents by sorting identity paths — let the house's authored call rule (regulars/rota) decide.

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

See [employment.md § The call](../subsystems/employment.md) and
[crafting.md](../subsystems/crafting.md). The sibling case is a brain's
candidate list: `Behaved._deliberate` orders on urgency band → task kind →
hysteresis → declaration order, and **declaration order is the last resort
there on purpose** — it is the only leg that is a fact about the author
rather than about the world.


---

## `ApiOnly` as a Substitute for a Real Security Contract
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't gate a privileged mutator ApiOnly — write a participant contract (FromClass/FromMixin + where) naming the real caller.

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
See [subsystems/call-security.md § Participant contracts](../subsystems/call-security.md).

## Movement Hierarchy
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't skip movement levels — LocomotionApi.go for a body's own crossing, traverse(exit) for a thing moved through a way, ContainmentApi.move for objects, never setContainer by hand.

Four levels of movement abstraction, listed from highest to lowest.
NEVER skip levels.

### Level 0: `LocomotionApi.go(body, exit, mode?)` — ⭐ the act

**A body goes through a way under its own power.** Every self-powered
crossing goes through it — a player's `go`, an NPC brain, a `Journey`
leg, a led animal — and it owns the whole act: the gate cascade
(`LocomotionApi.canTraverseExit`, whose exit step — the async
`Exit.canTraverse` — reads whatever moves) → the mover's `beforeTraverse`
(combat's flee) → passthrough (a rider's crossing is its MOUNT's act) →
engagement + exertion (`engageAround`, called from inside) → the place
left's `canExit` → the bare crossing (Level 1). `mode` defaults to the
body's own (explicit `movement.defaultMode` setting → bodyplan
`defaultLocomotionMode` → `'walk'`). It **returns** a `TraversalGuard`;
a refusal is an answer, never a throw.

```typescript
const guard = await LocomotionApi.go(actor, exit, mode.getName());
if (!guard.ok) { /* render guard.reason, or hold position */ }
```

⛔ **Don't** gate before it (`canTraverseExit` then `go` is the
double-gate this hierarchy removed), **don't** wrap it in `engageAround`
(it engages itself; wrapping would make a rider exert), and **don't**
resolve the conveyance host yourself. A controller picks the exit and
the mode and renders the guard — nothing else.

### Level 1: `Mobile.traverse(exit, mode?, opts?)` — the bare crossing

**A Mobile thing passes through a way** (#375) — and nothing says who is
acting: the way's `canTraverse` → `Exit.applyTraversal` → the far side's
`canEnter` → the move, the lines, the ripple, the witnesses. The act ends
here; call it yourself only for a body something ELSE moves through a way
— the bum-rush, the water taking a body under, a mount's rider — with the
caller's words (`opts.cause`/`by`) or `opts.silent` (named in somebody
else's line). There is no carrier option: a carried crossing is simply a
`traverse` that no act wrapped.

### Level 2: `LocomotionApi.engageAround(...)` — internal to Level 0

Sets `engagedMode`, runs the crossing, exerts the body only when the
guard is `ok`, and clears a transient mode. `LocomotionApi.go` calls it;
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

## Teleport Through an Exit — a Jump Is Not a Crossing
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** `teleport` is a jump to a place and never names a way; a body moved THROUGH a way crosses it (`traverse`); a silent teleport or a raw `move()` on a Mobile states its reason.

`MobileMixin` gives two different things: **passing through an exit**
(`traverse`, Level 1 above) and **jumping to a place** (`teleport`). A
teleport has nothing to do with exits or adjacency: you can teleport into
the next room, but not *through* its door. The owner, sweep-1 review
(!914): *"there's no such thing as 'teleporting through an exit'."*

Pick the call by what the act **is**, never by a ban on `move()`:

| the act | the call |
|---|---|
| a body goes through a way by its own power | `LocomotionApi.go` |
| a body something else carries through a way (a throw, the water, a rider) | `traverse(exit, mode, { cause, by })` |
| a body is put somewhere with no way between (spawn, a put-out, a spell) | `teleport(place, …)`, announced unless there is a reason |
| a relocation nobody should see (move someone and straight back) | `ContainmentApi.move`, with a comment saying why |

⛔ **Three tells**, all of which shipped in sweep-1's wave 7 and were reverted in review:
- **A teleport given the exit's words.** That was `TeleportOptions.way`/`by`, added so a bum-rush could "teleport through" the way it is thrown out of. A thrown body crosses the way.
- **`{ silent: true }` with no reason.** A body going under the water in front of other people is something the room sees. Entering the game is silent for a stated reason: a new body has just been made.
- **`if (MixinApi.isMobile(x)) x.teleport(…) else ContainmentApi.move(…)`.** The caller should know whether it is moving an agent or a thing. When only bodies can arrive, narrow the parameter and drop the branch.

## Available API Methods
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't call low-level containment or conflate getTemplatePath() with template.path — use the listed MixinApi/ContainmentApi surface.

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
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't keep typeof-guarded containment calls when migrating — replace them with ContainmentApi.move or an isX narrow.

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

## Per-Field Invariants Belong on Setters, Not in `normalize()` Hooks
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't fix shapes in a post-hydrate normalize() — enforce each field's invariant on its setter so every path runs it.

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
[templates.md § The Hydrator Contract](../subsystems/templates.md#the-hydrator-contract))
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
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't assign ad-hoc fields onto a Stuff (or keep money on it) — setProp for runtime-keyed slots, a mixin field for authored state.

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
conservation entirely. See [banking.md](../subsystems/banking.md).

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

Full subsystem doc: [subsystems/properties.md](../subsystems/properties.md).

## Hardcoded Platform Template Paths — Use the `TemplatePaths` Index
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't hardcode platform template paths in each file — import them from TemplatePaths / TemplatePathPrefixes in lib/paths.ts.

A platform template path (`/lib/…`, `/platform/… + /stuff/…`) is **data** — a string key
into the one shared `domain` collection. So the TypeScript-side index of
those keys lives in one place: `lib/paths.ts` (`TemplatePaths` for exact
paths, `TemplatePathPrefixes` for trailing-slash families), a sibling of
`events.ts` / `mixin.ts`.

### BAD

```typescript
const REGISTRY_PATH = '/platform/idea/registry/AccessRegistry';          // duplicated per file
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

## `instanceof`, virtual methods, and cast-by-invariant — pick the honest one
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't lift a subclass-only value onto the base to dodge instanceof — use isX, a meaningful virtual, or cast-by-invariant.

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
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't cast super.hook to an optional call — declare a no-op terminal on the root class so super.hook() type-checks.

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


- Use the correct abstraction level: `LocomotionApi.go` for locomotion
  (creatures, vehicles), `Mobile.traverse` for a thing moved through a way, `ContainmentApi.move()`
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

## Don't mint a parallel `isFooActive` predicate
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't add an isFooActive beside isFoo — MixinApi.isFoo already answers the active question uniformly.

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

## Working verbs conferred by a venue or commerce object
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't hang working verbs on a menu or venue — the instrument class that performs the act contributes them; commerce affords commerce.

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
[command-spec.md § who affords a verb](../subsystems/command-spec.md) and
[crafting.md § The offer](../subsystems/crafting.md).

## Two records of one fact — a second place to declare verb affordances
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't add a second mechanism to declare verb affordances (row verbs lists) — one record: the performing class's commandContributions.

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
[command-routing.md](../subsystems/command-routing.md) § *There is ONE
record of verb affordances*.

## A registry caching a fact its members already hold
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't stand up a registry for membership the members can answer — derive it by a predicate, or declare a tracker if it is asked often.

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

// RIGHT — a predicate on the thing, and the mixin's own bucket
// (from a caller `RegistryWideReaders` names: this is one sweep at exit).
const hosts = StuffApi.findByMixin('PersistableMixin');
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
derivable from an object by asking it. ⭐ So is a read asked often whose answer is a few
things out of many: that is a **tracker** on `TrackedApi`, and never a registry of your
own ([tracked-collections.md](../subsystems/tracked-collections.md)). The member says when
it changed, so nobody revalidates and nobody withdraws. **Membership that IS derivable
from the members should be derived.** Where the subscriber is not an
object at all — a subsystem contributing a closure — there is nobody to
ask and enrollment is the only shape; that is the distinction, not
convenience. See
[persistence.md](../subsystems/persistence.md) § *`captureHostOf`* and
the lifecycle-signals slate.

## A closure declared inside a function that runs millions of times
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't declare a closure inside a hot-path function — hoist it to a static method, and pass `next` instead of wrapping it.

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

## A mixin composed on a broad family, then guarded back down
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't compose a mixin on a broad family then guard callers back down — narrow to a subclass, or make every method total.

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

## Words on the object — an `ActPlan` that carries its own prose
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't have an ActPlan carry its own prose — the object returns a reason and facts; the controller words them exhaustively.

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

## A hand-rolled reach walk
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't hand-roll a reach walk from contents lists — ask PerceptionApi.reach / canReach / reachableAmong.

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
validator. See [perception.md](../subsystems/perception.md)
(controller-liquidity W20; one rule since size-and-carrying D17).

## A fact about one thing, stamped onto everything it touches
> **ap** · reach `layer:lib` · guard `judgment` · caught `review` · live
> **Rule:** Don't stamp a fact on a host it does not vary with (flee on every exit) — put it once on its own host; derive verdicts from it.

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

- [review-questions P2](../review-questions.md) — an honest default that
  answers "no" on most hosts (every pool answering *no current*). The same
  root: a field on a host most of whose members do not mean it.
- [Object identity where you mean person identity](../antipatterns.md#object-identity-where-you-mean-person-identity)
  — keying on the body's row when the fact is the person's.

## Cloning Singletons — use `StuffApi.singleton(path)`
> **ap** · reach `layer:lib` · guard `judgment` · caught `suite` · live
> **Rule:** Don't clone() or findByTemplatePath() a singleton-by-path — use StuffApi.singleton(path) (get-or-create).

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

## A read the room makes for everyone that changes the world
> **ap** · reach `layer:lib` · guard `judgment` · caught `suite` · live
> **Rule:** Don't let a reconcile-on-read getter reached by room walks write state — answer as banked under holdWorldStill; advance on own wake.

| Don't | Do |
|---|---|
| A reconcile-on-read getter (`getTemperature`, a mould's `getContents`, a body's `getReserve`) that integrates state to now, reached by the light walk, the sound gather, the smell fold or a card's projection | The walk holds the world still (`ExecutionContextApi.holdWorldStill`) and the getter answers **as banked** inside it; a thing's state advances at **its own changes** and on **its own game-clock wake** (`MouldMixin.wakeAtS` is the shape) |
| A size read or a sight gate that integrates a BODY (a crossing's fit check reconciled every bystander's metabolism) | Read the stored stock (`reserves['flesh']`, `this.conditions`) — the `withBodyComposition` precedent; a body integrates at its own acts and deliberate reads |
| A vital-sign getter that integrates the body to now and stamps (the core temperature did, until organism-biology W6b) — so a body nobody looked at never cooled, and every `look` moved it | The getter **projects**: the reconcile's own slices run on a probe and the read returns what the reconcile WOULD store, writing nothing; the reconcile is the only writer, and a resident body arms a game-clock wake at its next threshold crossing (`ThermalRegulation.thermalWakeAtS`, capped at one game hour) — see [thermal.md § Reading a body never changes it](../subsystems/thermal.md) |

**Why.** Whatever the room reads for everyone runs as often as people
look, so the world comes to depend on WHO LOOKED: a mould watched every
minute set at a different moment from one left alone, and a cast member in
a busy square starved while one in a quiet shop did not (crowded-rooms,
2026-11). Inside a hold every write chokepoint throws `WalkWriteError` in a
test world, so a new walk-time write fails the first test that walks over
it. See [perception.md § The room's reading holds the world still](../subsystems/perception.md).

## `StuffApi.create()` Instead of a Template
> **ap** · reach `layer:lib` · guard `lint:create-sites` · caught `commit` · live
> **Rule:** Don't StuffApi.create() an authorable object — clone a template row and patch only what the row cannot know.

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

## A public `static` on a `lib/` value class
> **ap** · reach `layer:lib` · guard `lint:lib-statics` · caught `commit` · live
> **Rule:** Don't put public statics on a lib/ value class — they are invisible to docs; construction and world logic belong on an Api.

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
[value-object-statics-slate.md](../slates/tech-debt/value-object-statics-slate.md);
worked example in [presentation.md](../subsystems/presentation.md).

## A bare interface for a verb's target
> **ap** · reach `layer:lib` · guard `lint:duck-typing` · caught `commit` · live
> **Rule:** Don't type a verb's target as a bare interface probed by typeof — use a protocol mixin with a refusing default (3+ hosts).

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
host. See [mixins.md § protocol mixins](../subsystems/mixins.md) and
`lint:duck-typing` (controllers-are-io D8).

## A Protective Method That Believes Its `by`
> **ap** · reach `layer:lib` · guard `lint:actor-claims` · caught `commit` · live
> **Rule:** Don't let a protective method trust its `by` argument — call AccessApi.requireActor(by) as its first statement.

**Don't:** `takeName(name, by)` / `lock(by)` / `let(by, …)` decide on `by`
and trust it — any code holding the object can name anybody.

**Do:** `AccessApi.requireActor(by)` as the method's first statement. It
compares `by` with who the engine says is acting
(`ExecutionContextApi.getActor()`, read from frames code cannot forge),
refuses a lie as *"You can't act for …"* and tells the lying code's keeper.
A yes/no read about a third party (a declared `boolean`, `can…`/`may…`) is
exempt. `lint:actor-claims` holds the count at 0. See call-security.md
§ *The actor check*.
