# Antipatterns — Layer: persistence

Read when adding a persistent field, a snapshot slice, a collection or an identity key. Highest priority first. Each entry's fields and the organizing principle: [antipatterns.md](../antipatterns.md).

## Reading a template row from the database per clone
> **ap** · reach `layer:persistence` · guard `judgment` · caught `after-merge` · live
> **Rule:** Don't fetch rows from the DB per call on a hot path — cache at the write chokepoint; check whether a slow phase is busy or waiting.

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
[persistence.md § The resident `content` cache](../subsystems/persistence.md).

Warm boot 270 s → 35 s; fresh boot 5.7 min → 109 s.

**The general form:** before optimizing a slow phase, check whether it
is *busy* or *waiting*. An idle-dominated profile means round trips, and
no amount of per-call work removes a round trip.

**And a profiler is the wrong instrument for a waiting process** — it
reports where CPU went, and there is a query trace at the persistence
chokepoint (`SAXONBERG_QUERY_TRACE=1`) for where the wall clock went.

## A lookup that answers before the object has finished loading
> **ap** · reach `layer:persistence` · guard `judgment` · caught `drive` · live
> **Rule:** A get-or-load must not hand an instance to an outside caller while its own restore is still running.

`StuffApi.singleton` registered a clone and returned it at once, so while its `materialize` (or `seedBornWith`) was still
in flight, any other caller got a bare shell. After a restart the boot roster stood Dave's Bar up without waiting, and a
returning player's `restorePlacement` got the shell: the light walk read `lux=0 sources=[]` and the bar read pitch dark
(#305, MR !861). A slow login (#303, 30–57 s to the roster) had hidden the race for weeks; fixing the slow path exposed
it.

✅ **Fixed:** an outside caller awaits the in-flight establishment. A caller inside the restore, or one whose wait would
close a cycle between two restores, still gets the instance as it stands.
⭐ **When a fix removes a delay, ask what the delay was hiding.** A wait that made a flow slow also made it ordered.

## Declaring a `fieldMeta` field on a mixin that has a `captureSlice`
> **ap** · reach `layer:persistence` · guard `judgment` · caught `after-merge` · live
> **Rule:** Don't declare fieldMeta persistent fields on a mixin with a captureSlice — they never persist; put them in the slice.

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
[lint-family.md](../lint-family.md).

## A residency artifact used as part of an identity key
> **ap** · reach `layer:persistence` · guard `judgment` · caught `after-merge` · live
> **Rule:** Don't put a residency-dependent component in an identity key — key on durable authored identifiers that survive a restart.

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

## Object Identity Where You Mean *Person* Identity
> **ap** · reach `layer:persistence` · guard `judgment` · caught `drive` · live
> **Rule:** Don't use === or stuffId to ask 'same person?' — compare getIdentityPath(); a vessel and its field body are one person.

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
// (The body itself knows — `Avatar.holdsSlot()`; `PlayerLogic.BODIES` is
// kept from it, so a vessel giving up a slot it never held evicts nobody.)
avatar.setSlotHeld(false);
```

The rule: `===` answers "the same object". `getIdentityPath()` answers
"the same person". Reach for object identity only when you genuinely
mean this exact body — a registry slot release, a self-exclusion that
should NOT follow the person across a projection.

## Querying a row by `_id` through `find`
> **ap** · reach `layer:persistence` · guard `judgment` · caught `drive` · live
> **Rule:** Don't look up a row with find({ _id: ref }) — use PersistApi.findById, which converts the id; fake harnesses won't catch it.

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
exercise. See [content-packs.md](../subsystems/content-packs.md) (the
subject kind) and the memory note on the pack harness.

## A Round Trip Per Row
> **ap** · reach `layer:persistence` · guard `judgment` · caught `drive` · live
> **Rule:** Don't find-then-save rows or save in a loop — write by key with PersistApi.saveMany in one round trip; derive decay on read.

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
consumer.md § The pass scores who changed.

## `onRestored` reading a runtime cache before re-deriving it
> **ap** · reach `layer:persistence` · guard `judgment` · caught `drive` · live
> **Rule:** In `onRestored`, re-derive every runtime-only cache a computation reads before computing; a just-restored body's caches are empty.

**Don't** compute anything in `onRestored` that reads a runtime-only cache (a field with no `persistent` meta, derived
at a re-stamp or an event): `ThermalRegulation._ambientOffsetK`, the seat's warmth folded into the air, is `0` on a
just-restored body, so a computation there meets the room bare. **Do** re-derive the cache first, in the hook, then
compute — `if (MixinApi.isThermalRegulation(this)) await this.refreshAmbient();` before the night is billed. When a
cache's resolve is welded to a reconcile (`restamp` freezes the clock first), split the resolve out as its own method
rather than calling the reconcile from a restore. See [thermal.md](../subsystems/thermal.md) and
[sleep.md](../subsystems/sleep.md).

*Evidence:* sleep, MR !756: every logout night in a bed was slept without its quilt until the finalize drive found it.

## Persistent Fields Default to Scalars; Marshallers Are the Escape Hatch
> **ap** · reach `layer:persistence` · guard `judgment` · caught `review` · live
> **Rule:** Don't persist object-shaped fields with union setters — decompose to named scalars; a Marshaller only for real composites.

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

## A sentinel packed into an existing field
> **ap** · reach `layer:persistence` · guard `judgment` · caught `review` · live
> **Rule:** Don't encode a new kind as a prefix sentinel in an existing field — model a typed union and migrate the stored rows.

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
the rows. See [grouping.md § The owner](../subsystems/grouping.md#the-owner--a-typed-principal).

## Asking the registry for an IDENTITY when you mean every instance of a ROW
> **ap** · reach `layer:persistence` · guard `judgment` · caught `review` · live
> **Rule:** Don't read an identity's bucket to mean every instance of a row — use findAllByTemplatePath(row) vs findByIdentityPath(path).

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

## ⭐⭐ A Stuff whose only job is to hold a record — records are DOCUMENTS
> **ap** · reach `layer:persistence` · guard `judgment` · caught `review` · live
> **Rule:** Don't make a PersistableMixin Stuff whose only job is to hold a list — records are document kinds unless one of the four tests holds.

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

**Do:** make it a **document kind** ([document-store.md](../subsystems/document-store.md)):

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
[records-as-documents slate](../slates/tech-debt/records-as-documents-slate.md).

## A record in a collection of its own, numbered by a realm-wide counter, its owner a stored field
> **ap** · reach `layer:persistence` · guard `judgment` · caught `review` · live
> **Rule:** Don't give a record that has an owner its own collection, counter and owner field — file it as a kept document at its owner's path, numbered per folder, owned by the path's pen.

**Don't:** a `hires` / `court_cases` / `votes` / `groups` collection, each
with its own `Document` class, a `caseTop`-style counter shared by the whole
realm, an `owner` (or an `'owner'` role) stored on the row, and a bespoke
reader so a CMS or a `cat` can never see it. Every one of those was a
second store beside `documents`, and every owner field was a second answer
to *who holds this* beside the title over the path — which drifted
(a guild's roll held by a field nobody could transfer; two courts sharing
*case 1*'s counter).

**Do:** the paths build (2026-12, MR !905) moved all of them onto **the
kept transport** ([document-store.md § The kept transport](../subsystems/document-store.md)):
a kind declared `filed: kept`, written only by its keeper through
`DocumentApi.fileKept(kind, parentPath, data, { n: 'next' })`. The path is
derived under the owner's own (`<org>/hires/<n>`, `<court>/cases/<n>`,
`<subject>/polls/<n>`, `<board>/gigs/<n>`, `~/groups/<name>`); the number
comes from the one per-folder sequencer (so two courts each have a case 1,
and a restart re-seeds from the store); the owner is **the title holder of
the path** — the pen, asked at every act, never trusted from the document;
private readers go on the record's own path (`AccessApi.setReadersFor`).
The CMS, `ls`, `cat` and subscriptions then see it with no code of their
own. Keep a collection only where the rubric says so — a ballot is never a
document ([votes.md](../subsystems/votes.md)); escrow keys on its contract
row ([contract.md](../subsystems/contract.md)).

## A minted room that keeps a persistence record without a scope of its own
> **ap** · reach `layer:persistence` · guard `judgment` · caught `suite` · live
> **Rule:** Don't compose PersistableMixin on a room minted N times from one row — use a singleton Locale or a keyed PersistentLocation.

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
extending the class that owns the behavior produces something that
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

## Collection Names as String Literals — Use `Collections.X`
> **ap** · reach `layer:persistence` · guard `lint:schema` · caught `commit` · live
> **Rule:** Don't name a collection with a string literal or a constant — use Collections.X so it gets a schema doc, index and policy.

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

## Keying a PERSON on `getTemplatePath()`
> **ap** · reach `layer:persistence` · guard `lint:person-keys` · caught `commit` · live
> **Rule:** Don't key a person on getTemplatePath() or a lineage prefix — use getIdentityPath() for keys and instanceof for kind.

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
**behavior-preserving for everything that is not a player** — which is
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
shape at zero** across the kernel and every pack `source/`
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

## A `Map`/`Set` field declared bare-`persistent`
> **ap** · reach `layer:persistence` · guard `lint:field-meta` · caught `commit` · live
> **Rule:** Don't declare a Map/Set field bare-persistent — drop persistent if authored, decompose into scalars, or add a fieldMarshaller.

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

See [persistence.md](../subsystems/persistence.md),
[lint-family.md](../lint-family.md) and
`lib/persistence/Marshaller.ts`.

## A feature-specific persistence path for a character's state
> **ap** · reach `layer:persistence` · guard `judgment` · caught `review` · live
> **Rule:** Don't give one feature its own record, register or carrier object for state that belongs to the character. It rides the body's snapshot and crosses bodies by a fork slice. A game rule about who may use it is a check where it is presented, not an object layout.

Some state belongs to the *character*: what they know, whom they keep, what they own on the aether. The
persistence spine already carries that across a restart (the body's snapshot in `holder_snapshots`) and across
bodies (a `forkSlice_<Name>` / `mergeSlice_<Name>` pair: the shade, a circle's wire body). A feature that needs
"this state survives the body changing" has a general problem that is already solved. A record of its own, filed
under the feature, is a second persistence path to keep in step with the first, and it usually arrives with a
second mistake: enforcing a rule (*only through a carrier*) by where objects sit rather than by asking at the moment
of use.

### BAD (the Exchange build's W1–W7)

```ts
// A separate line object, filed as the Exchange's `line` document under a register,
// reached only while a carrier sits in the person's reach pool.
class AetherLine extends CredentialWalletMixin(AetherHostMixin(Idea)) { /* … */ }
```

### GOOD (W9)

```ts
// The character holds it; the snapshot keeps it; the fork slice carries it.
class Avatar extends HasLineMixin(/* … */ AetherHostMixin(CredentialWalletMixin(ShelledCharacter))) {}
// The rule is a check where a credential is presented:
presentCredential(kind, reader) { return this.lineReach(reader).ok() ? this.getCredential(kind) : undefined; }
```

*Evidence:* the Exchange build !742. Review retired the separate object (W9). The owner: *"the account means the
character"*, and gating by object layout is *"working around UX issues with architectural solutions."* See
[exchange.md § History](../subsystems/exchange.md).

