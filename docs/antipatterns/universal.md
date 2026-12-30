# Antipatterns — Universal

Rules true of any engine change, whatever the layer. Their one-line rules in the index are read in full; open an entry here when one applies. Highest priority first. Each entry's fields and the organizing principle: [antipatterns.md](../antipatterns.md).

## A snapshot that aliases live state
> **ap** · reach `universal` · guard `judgment` · caught `after-merge` · live
> **Rule:** Don't snapshot an object-valued field by reference — detach (deep-copy) anything object-shaped; if you call it a snapshot, copy it.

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

## An optional call through a structural cast
> **ap** · reach `universal` · guard `judgment` · caught `drive` · live
> **Rule:** Don't call `(x as unknown as { f?() }).f?.()` — narrow with MixinApi.isX or instanceof so a missing method is not silent.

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

## A consumer written when the input was SMALL
> **ap** · reach `universal` · guard `judgment` · caught `drive` · live
> **Rule:** Don't make a value large, derived or time-varying without auditing its readers — ask each whether it wants now/typical and if sums hold.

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

## ⛔⛔ A duck-typed optional call on a method name NOBODY DEFINES
> **ap** · reach `universal` · guard `judgment` · caught `drive` · live
> **Rule:** Don't duck-type an optional call on a cast to a method name — narrow with MixinApi.isX or an interface so the compiler checks the name.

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
> **ap** · reach `universal` · guard `judgment` · caught `drive` · live
> **Rule:** Don't JSON.stringify a value that may hold a live Stuff (open augmented interfaces) — key Stuff by stuffId, serialize only plain data.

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
[boundary.md § Locking](../subsystems/boundary.md).

## Duck Typing with Mixins
> **ap** · reach `universal` · guard `judgment` · caught `review` · live
> **Rule:** Don't duck-type with typeof obj.method — narrow with MixinApi.isX (or hasMixin for introspection) and go through the Api.

**ANTIPATTERN**: Checking for method existence using `typeof` instead of
using proper API layers.

For the full mixin framework — authoring conventions, the `Mixins`
registry, `MixinApi` predicates, composition order, and how mixins
integrate with persistence/commands/security — see
[subsystems/mixins.md](../subsystems/mixins.md).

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

## Reaching Into Another Stuff's Fields or Accessors
> **ap** · reach `universal` · guard `judgment` · caught `review` · live
> **Rule:** Don't read or write another Stuff's fields or accessors — call its getFoo()/setFoo() methods so shadows and gates see it.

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

See [subsystems/call-security.md § Authoring shape](../subsystems/call-security.md#authoring-shape--explicit-declaration-declares-the-surface)
for why shadows only see methods.

## Pre-Asserted Casts Around Type Predicates
> **ap** · reach `universal` · guard `judgment` · caught `review` · live
> **Rule:** Don't pre-cast to Stuff & X before MixinApi.isX — cast to plain Stuff once and let the predicate narrow.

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
> **ap** · reach `universal` · guard `judgment` · caught `review` · live
> **Rule:** Don't re-cast after a predicate has narrowed — use the narrowed type; prefer isX over hasMixin when you need the surface.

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

## Node Timers — Go Through `ScheduleApi`
> **ap** · reach `universal` · guard `judgment` · caught `review` · live
> **Rule:** Don't call setTimeout/setInterval in mudlib code — use ScheduleApi.schedule/recurring/cancel so callbacks get a Root frame.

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
class PrimaryAvatar extends Avatar {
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

class PrimaryAvatar extends Avatar {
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
[subsystems/activity.md](../subsystems/activity.md)). It's not a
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

## No `types.ts` / `constants.ts` / barrels on the consumed surface
> **ap** · reach `universal` · guard `judgment` · caught `review` · live
> **Rule:** Don't park types or constants in types.ts/constants.ts/barrels — they ride the module of the concept that speaks them.

**ANTIPATTERN**: parking an orphan type or constant in a neutral
`types.ts`, `constants.ts`, or barrel `index.ts` because "no module
fits." A module exists to define exactly one **named concept**; the
filename is that concept's name; every other export is a supporting
member of that concept. A type/constant is never itself the reason a
module exists — unless the concept genuinely *is* a value object /
vocabulary / registry, in which case the module is named for it
(`Light.ts`, `quantity.ts`, `reserve/Reserved.ts`, `paths.ts`,
`lib/mixin.ts`'s `Mixins`), the fourth `lib/` category in
[architecture.md](../architecture.md).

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

## A bare COUNT as a permanent gate — a refusal nothing can lift
> **ap** · reach `universal` · guard `judgment` · caught `review` · live
> **Rule:** Don't gate on a count of append-only events — derive the exclusion from live state so something (a reachable cure) lifts it.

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
  const rows = await ContractRecord.find({ kind: "loan", state: "breached" });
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
[credit.md § The record is permanent; the exclusion is not](../subsystems/credit.md).

**Related:** *a refusal is only honest if something lifts it* (pets
build); [chronicle.md](../subsystems/chronicle.md) — the deed is
append-only, which is exactly why the gate must not be.

## ⛔⛔ A silent skip in front of a write, or a swallowed mint
> **ap** · reach `universal` · guard `judgment` · caught `review` · live
> **Rule:** Don't silently skip a write or swallow a failed mint — refuse (world says no), skip (read finds nothing), or throw before any change.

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
policy is [spatial.md § Writes on a detached subject](../subsystems/spatial.md);
the remaining guards are counted by the
[silent-write-census slate](../slates/tech-debt/silent-write-census-slate.md).

## Driving Another Body Behind Its Back
> **ap** · reach `universal` · guard `judgment` · caught `review` · live
> **Rule:** Don't forceCommand another body or call its controller directly — go through the compulsion gate (force, consent, keeper).

**Don't:** `npc.forceCommand(...)` / `player.forceCommand(...)` from your
code and assume it runs, or build a `CommandContext` naming another body
and call its controller's `execute`.

**Do:** a body runs a command for somebody else's code only through the
compulsion gate: a player is asked (and only for a verb whose view says
`compellable: consent` AND whose controller class agrees); a body nobody
plays answers only to its keeper (title over its row). The side doors are
shut (`SelfOnly`, `CommandGiverOf`). For authors, the verb is
`force <who> <command>`. See call-security.md § *Compulsion*.

## Free-Standing Module-Scope Statements
> **ap** · reach `universal` · guard `lint:module-scope` · caught `commit` · live
> **Rule:** Don't run executable statements at module scope — declare there; initialize via a lifecycle (postRegister, boot wiring, lazy use).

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
[architecture.md § Module scope declares; lifecycles initialize](../architecture.md).
Enforced by `pnpm lint:module-scope` (CI-gating).

## Bespoke Object-Search Algorithms
> **ap** · reach `universal` · guard `lint:world-scan` · caught `commit` · live
> **Rule:** Don't scan the registry or query world: — ask the owner a keyed question, anchor the search, or findByMixin from a listed pair.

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
> **ap** · reach `universal` · guard `lint:template-scans` · caught `commit` · live
> **Rule:** Don't search the template table or add a boot entry to find content — follow authored references and load on use.

⭐⭐ The house rule (the scan sweep, 2026-10-14): **content loads when a
player's act forces it, by following AUTHORED references from what is
already loaded — never by searching the template table, and never at boot
unless the reason is written down.** A search or a boot entry is what a
reference pointing the WRONG WAY forces.

| Don't | Do |
|---|---|
| `Template.findDescendants('/')` → "which business operates this room?" | the house's own `operatingLocations`, read REVERSED by the location graph: `NavigationApi.attachedTo(room, 'house')`; `ensureOperatorAt` follows the place |
| a `boot:` entry so a sync read can find a house, an org, a book | let the place load it — the location graph attaches it from the reference the house/book already authors ([location-graph.md § Attachments](../subsystems/location-graph.md)); an organization is a **relation** — `await StuffApi.singleton(path)` at the act |
| a hand-authored reverse list on the place (`stands:`, `structures:`) so loading it loads its dependents | nothing — the forward reference already exists; derive the reverse in the location graph's record (retired in review, 2026-10-14: a second copy of one fact, on every location, for a handful of rows) |
| a `boot:` entry so a species / material / biome is resident | declare the citing field `ref: 'identity:constituent'` — the applier loads it with its holder |
| `Template.findByClass(Species)` to find "what lives in this reach" | the reach names its species (`stocks:`), each loaded at the read |
| a pack catalogue that scans `findWhereDataHas('parentExtent')` | `NavigationApi.attachedTo(key, 'institution')` — the graph's record anchors each `parentExtent` at its extent and reads the key's ancestry |
| a pack `boot:` entry for a dictionary read by a typed word | `await StuffApi.singleton(CATALOGUE_PATH)` at the verb; its creation warms it — or, when an Api's reads stand on it, the Api's `static needs` (next row) |
| a class readying its Api's data (`StuffApi.ready(FooApi)`, a setter returning a dictionary load, an `onCreate` that warms a catalogue) | declare it in the Api's `static needs`; the boot stands it (`AppBootstrap`, load-on-use W10 — [call-security.md](../subsystems/call-security.md)) |

⚠ **What legitimately stays booted:** the engine's wardens and
registries; every Api's declared `needs`; a catalogue read SYNCHRONOUSLY with no act-shaped async seam
before the read (the *reader rule* — say so in the entry's reason); and
the houses whose NPCs act while nobody is present
(→ `unobserved-economy-slate`). `lint:boot-entries` and
`lint:template-scans` hold the rest at zero growth.

## Free-Floating Exported Helper Functions — Fold Into a Class/Api
> **ap** · reach `universal` · guard `lint:eslint` · caught `commit` · live
> **Rule:** Don't export a free-floating helper function — fold it into the owning Api, class or value object.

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
registry](../architecture.md) for the rule, the live catalog, and the
ask-first protocol.

## Importing Outside `src/mud/` From the Mudlib
> **ap** · reach `universal` · guard `lint:imports` · caught `commit` · live
> **Rule:** Don't import fs, npm or backend from the mudlib — only the Api tier imports outward; read files via SourceTreeApi.

Mudlib code — `lib/`, `obj/` outside `platform/idea/api/`, `cmd/`, `domain/` —
must NOT import anything from outside `src/mud/`. That includes Node
built-ins (`fs`, `path`, `url`, `crypto`, `vm`, `child_process`), npm
packages, and `../backend/`. Only the Api tier (`mud/api/**` and
`mud/platform/idea/api/**`) may import outward, and its job is to wrap what it
imports.

The point is capability, not tidiness: mudlib code that cannot import
`fs` cannot read a file the Apis didn't agree to read. See
[architecture.md § The import boundary](../architecture.md). Enforced by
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

## A resident pre-check in front of `StuffApi.singleton()`
> **ap** · reach `universal` · guard `lint:get-or-create` · caught `commit` · live
> **Rule:** Don't pre-check findByTemplatePath before StuffApi.singleton or swallow its throw silently — singleton IS the get-or-create.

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

## ⛔⛔⛔ A wizard check that stands in for authority
> **ap** · reach `universal` · guard `lint:wizard-axis` · caught `commit` · live
> **Rule:** Don't use isWizard as authority for an act — model and gate on the seat (title, office, position); wizard is authoring TS only.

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
([executive-warrant-slate](../slates/society/executive-warrant-slate.md)),
never a backstop. `lint:wizard-axis` fails on a new site; see access.md
§ The two account axes.

## A Number in Code That Says Who Someone Is
> **ap** · reach `universal` · guard `lint:characterization` · caught `commit` · live
> **Rule:** Don't write trait, regard or renown numbers beside an act in code — the act's row is a BeatSource; tropes in roster packs read it.

**Don't:** write characterization beside an act — `body.imprintDeed({
disposition: 'generosity', valence: 2 })`, `witness.adjustRegard(victor,
-20)`, `RenownApi.append({ … emote: 'applaud' })` in a controller, a mixin
or a pack. Each decides in the kernel what an act MEANS, and every one of
them is a moral opinion the platform cannot ship (the Nazi test).

**Do:** let the act's row describe what happened (it is a `BeatSource`),
and write the reading as a `trope` row in a roster pack. The trope matcher
is the only writer of trait, regard and renown (`lint:characterization`).
See [narrative.md](../subsystems/narrative.md).

## A Discipline Named Beside the Act
> **ap** · reach `universal` · guard `lint:discipline-by-name` · caught `commit` · live
> **Rule:** Don't name an act's discipline in code (creditDeed) — declare it on the act's row and recordExercise(Exercise.from(path,row)).

**Don't:** `actor.creditDeed({ discipline: 'ropework', difficulty: 'easy',
outcome: 'success' })` — the act's work named in code.

**Do:** name it on the act's definition row (a recipe's `discipline`, a
joint's or an operation's `competence` + `difficulty`, a host kind's
`exercises:`) and `actor.recordExercise(Exercise.from(path, row), {
outcome })`. A failure is credited too. `lint:discipline-by-name` holds the
legacy count falling. See [advancement.md](../subsystems/advancement.md).

## An error from after a side effect reworded as "nothing happened"
> **ap** · reach `universal` · guard `judgment` · caught `review` · live
> **Rule:** Don't catch everything around an act that moves money (or any irreversible side effect) and report "nothing was charged". Catch only the refusals raised before it posts; let anything after propagate. A charge made on X's behalf asserts the actor is X.

A settlement posts all its legs or none, so a refusal raised *before* posting means nothing moved, and saying so is
honest. But the same `try` often also wraps what follows: the license granted, the app installed, a creditor's
repayment recorded. A failure there happens *after* the money moved, and a catch-all turns it into a false "nothing
was charged". The player retries and pays twice. Separately, a settlement charges the **acting** body, so code that
buys *for* a person must check that the actor is that person. Otherwise whoever is acting pays, or the charge fails
at login when nobody is acting and is reported as a lapse.

### BAD

```ts
try {
  await works.sell(sale);      // posts the ledger…
  licenses.grant(listing);     // …then this throws
} catch {
  return refused('app-unaffordable');   // "Nothing was charged" — false
}
```

### GOOD

```ts
if (!this.canBeCharged()) return refusal;          // the actor is this person, with a carrier
try { await works.sell(sale); }
catch (err) { if (err instanceof Refusal) return err; throw err; }   // only pre-posting refusals
licenses.grant(listing);                            // after posting: never re-worded
```

*Evidence:* the Exchange build !742's independent `/finalize` audit, after review and a green drive. It found the
catch-all in `HasLine.install` and `renewDue`, a renewal charged to whoever was acting (or failing at login as a false
"lapsed"), and an overlapping-renewal double charge. All were fixed, with a test that goes red without the fix.

