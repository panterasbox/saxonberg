# Persistence

Saxonberg persistence runs on **two tracks**, split by *what the thing
is*:

1. **`Document`** — plain MongoDB-backed records: auth/meta data
   (`User`, `AccountLink`) and CMS assets (`Template`). A standalone
   base (**NOT** in the Stuff hierarchy) that adds an explicit
   `save`/`delete`/`findById`/`find` CRUD surface over MongoDB.
   Construction is a plain `new T()` — no proxy wrap, no `StuffApi`
   registry membership, no security gate, no create/destroy lifecycle.
   A loaded `Document` is a plain object you read and drop. Documents
   are **value-like**: two `findById` calls for the same id return two
   distinct instances.
2. **Templates → Stuff** — every game-world object (rooms, doors, props,
   avatars, NPCs). Stored as `Template` records (themselves `Document`s)
   in the `domain` collection, **cloned** into runtime `Stuff` instances
   by the clone/hydrate/save-template pipeline. Documented in
   [templates.md](./templates.md); not repeated here. Stuff is
   **identity-like**: the registry guarantees one canonical live
   instance.

The split is the `Document`-vs-`Stuff` distinction: a `Document` *is*
persisted state (the row is the thing), while a `Stuff` is a live
world entity *hydrated from* a Document (data in, entity out) — a Stuff
is never itself a row. (This supersedes the former `Persistable extends
Idea` design, where every persisted record was a full Stuff; see the
[persistence-architecture slate](../slates/tech-debt/persistence-architecture-slate.md)
for the rationale. The deferred tail — un-Stuffing marshallers/hooks —
is *not* part of that change; they remain Idea-rooted Stuff for HMR.)

This doc covers the `Document` track and the cross-cutting machinery
(`PersistenceManager`, around-hooks, `Collections` enum) used by both.

## ⚠ A declared field with no slot of its own

`captureFields` reads a declared field by name, and skipped one the host has
no property for. `Switchable`'s `on` lives in the bistate core, so **every
switch in the world came back in its row's state after a restore** — found by
the aether-devices drive (2026-11-18), a phone switched off that woke up on.
A slotless field is now read by its boolean-noun predicate, `is<Field>()`,
and captured only when that answers a boolean. ⛔ Not `get<Field>()`: a
Location's slotless `coords` read null through it, restored as
`setCoords(null)`, and killed the restart. A slotless non-boolean is still
not captured — give it a slot, or a slice of its own.

## ⛔⛔ A `Map` field must never be bare-`persistent`

⚠⚠ **Found live, 2026-10-06.** `DetailedMixin.details` is a runtime
`Map<DetailId, Detail>` and was declared `persistent: true` with no
`fieldMarshaller`. There is no BSON Map shape, so `captureFields`'
`detachValue` stored a plain object, and `restoreState`'s Phase-1
bracket-assign put that object straight back on the field. The next
`getDetailIds` threw *details.keys is not a function* — and because the
detail walk sits on MQL's `reachable` seed, **`find` and `teleport`
both died at the resolver in any world booted on an existing DB**. 52
of 77 live snapshots were carrying the broken shape.

**The rule, two parts:**

1. A field whose runtime type is a `Map`, a `Set`, or any class
   instance **either declares a `fieldMarshaller` or is not
   persistent.** `lib/persistence/Marshaller.ts` already names
   variable-key maps as its case.
2. ⭐ But ask the prior question first: **is it state at all?**
   `details` is authored content — nothing outside `Detailed.ts` has
   ever called `setDetail`; the only caller is `applyDetails`, the
   instruction-field applier. So the fix was to **drop the flag**, not
   to add a marshaller.

⭐⭐ And dropping it is what repaired the existing rows **with no
migration**: `restoreState`'s drift guard admits only *declared*
persistent fields, so a stored `details` is now ignored and the row
supplies the Map on every clone and every boot. A field that should
never have traveled through persistence self-heals the moment it
stops.

⚠ The second cost was quieter and is the one to remember: while the
field was persistent, an **edited `details:` block could not reach a
restored host** — the *"a `props:` edit never reaches a booted world"*
trap, in a field nobody suspected was in it.


## `Document`

⭐ **A row several hands change at once is changed with `row.amend((fresh) => …)`** (sweep-2 W11): in the row's own turn it
is read fresh, changed and saved, so two changes at once both land; a refusal thrown inside writes nothing. `row.inTurn(work)`
is the turn alone. The turn belongs to the record, never to the logic singleton that changes it, because a logic is
rebuilt on a reload and a second line would start beside the first (`lint:logic-state`). A forum entry's reactions, counts,
edits and locks go this way. ⚠ `amend` on a row that is gone is refused and writes
nothing (`goneRefusal`, a hook: a forum entry answers *no such entry*); on one that stands it always saves, so a change that
may decide to write nothing takes `inTurn` and reads for itself (`ContractLogic`'s `flipRecord` is the shape). ⚠ A row never saved has no id, so every one of a collection would share one turn. A saved
document's lines are [document-store.md § Two lines](./document-store.md); `lint:turns` refuses a private one for either.

`Document` lives at `lib/persistence/Document.ts` and is a **plain
class** — it does not extend `Idea`/`Stuff`. There is no proxy, no
registry membership, no security gate, and no lifecycle. It carries
only the CRUD + serialization surface (`save` / `delete` / `findById` /
`find` / `toDocument` / `fromDocument`), the `createdAt` / `updatedAt`
timestamps, and the static `collectionName` / `fieldMeta`'s persistent entries
contract.

```typescript
class User extends Document {
  static collectionName = 'users';
  static fieldMeta: FieldMeta = {
    compactPlayerId: { persistent: true },
    playerIds: { persistent: true },
  };

  compactPlayerId = '';
  playerIds: string[] = [];
}

const user = new User();
user.compactPlayerId = '...';
await user.save();

const found = await User.findById(id);
const matches = await User.find({ compactPlayerId: 'xyz' });
await user.delete(); // deletes the row — no registry/destruct cascade
```

Subclass contract:

- **`static collectionName: string`** — required. Throws if missing.
- **`static fieldMeta`'s `{ persistent: true }` entries** — fields to copy
  to/from the document. Mixin-contributed fields are picked up
  automatically (see "Field aggregation" below).

Provided by the base class:

- `save()` — sets `updatedAt`, builds the doc via `toDocument()`,
  delegates to `PersistenceManager.save(collection, doc)`, sets `_id`
  on first save.
- `delete()` — throws if `_id` is missing; deletes via
  `PersistenceManager`. **No `StuffApi.destruct` cascade** — a Document
  is not registered, so there is no runtime instance to unregister.
- `findById(id)` / `find(query)` — static. Construct fresh instances
  via a plain `new this()` (loaded instances are plain objects, **not**
  registered or proxy-wrapped), populate via `fromDocument`. Return
  `null` / `[]` when nothing matches.
- `toDocument()` / `fromDocument()` — copy persistent fields plus
  `createdAt` / `updatedAt`. `_id` is included on `toDocument` only
  when present. For the rare marshalled field, resolution goes through
  an **injected resolver seam** (`setDocumentMarshallerResolver`, wired
  once in `AppBootstrap.run`) so the persistence core never imports
  `StuffApi`; marshallers themselves remain Idea-rooted Stuff.
- `createdAt` / `updatedAt` — auto-managed. Set in constructor;
  `updatedAt` refreshed on every `save()`.

Current inhabitants of `Document` include `User`, `AccountLink`, and
`Template`. The first two are auth/meta records; `Template` is a CMS
asset (the doc you clone game-world objects from — see
[templates.md](./templates.md)).

## Field Aggregation

`Document.getAllFields()` returns the union of:

1. The class's own a `persistent` entry in `fieldMeta`.
2. Every a `persistent` entry in `fieldMeta` declared by mixins in the prototype
   chain.

The walk is centralized in `MixinApi.getAllPersistentFields(constructor)`
— `Document` calls it automatically. It is constructor-static (no
instance/Stuff coupling), so the same walk serves the `Document` CRUD
path **and** the Stuff `TemplateApplier` used by templates. A
subclass MAY override `static getAllPersistentFields()` for an escape
hatch, but this is rare.

This also means: a mixin author who adds a new persistent field declares
it once on the mixin, and every consumer (a `Document` record, a Stuff
template) gets it for free. No subclass changes required.

## `PersistenceManager`

`PersistenceManager.get()` returns the singleton. It owns:

- The MongoDB connection (`MongoClient`, `Db`).
- The `Collections` vocabulary — re-exported, not defined here (below).
- `save` / `findById` / `find` / `delete` operations.
- A hook registry (around-save / around-delete chains).

The save and delete entry points dispatch through registered hooks for
that collection before the terminal MongoDB write. Hooks may transform
the doc, short-circuit, or wrap the operation. The terminal `next`
performs the upsert / delete.

```typescript
// Direct call (works regardless of hooks):
const id = await PersistenceManager.get().save(Collections.Users, doc);
await PersistenceManager.get().delete(Collections.Domain, id);
```

The dispatch keeps a `Set<string>` of currently-active
`(collection, operation)` slots. Re-entry into the same slot from inside
its own dispatch throws `HookReentryError`. Loud failure beats a silent
loop.

### The resident `content` cache

`PersistenceManager` holds the whole `content` collection in memory —
path → row — and answers a bare `find(content, { path })` from it.

**Why it is allowed to hold the whole thing.** `content` is the authored
world: on the shipped packs, 991 rows totaling under 600 KB. It is
read-mostly and read *by path*, thousands of times a boot — the clone
pipeline's template load, and the zone walk's one read per ancestor path
— and each of those was a serialized ~30 ms round trip.

**The MISS is the point.** Because the map holds the entire collection,
an absent path is an *answer*, not a reason to ask. `resolveZoneForPath`
walks every ancestor of a template path, and most of those rows do not
exist; each was a round trip to learn nothing.

**Invalidation is by construction, not by enumeration.** Every write to
every collection lands in `persistSave` / `persistDelete` / `deleteMany`
on this same object, so the cache is updated at the chokepoint that
writes. There is no list of CMS-save / pack-install / go-live /
`restoreFromTemplate` / hot-reload callers to keep in sync, and a new
writer cannot forget to invalidate. A save that re-paths a row (the `mv`
shape: same `_id`, new `path`) evicts the path that id used to hold; a
bulk `deleteMany` drops the cache whole.

**Two conditions gate it, and both are load-bearing.**

- **A live connection.** The cache is a property of one process owning
  one database. A `PersistenceManager` with a stubbed collection and no
  `db` — every unit test — reads through, so no test inherits another
  test's cached rows. It follows that a *second* process writing
  `content` against the same database would not be seen; one process
  per database is the deployment ([deployment.md](../deployment.md)) and
  the four-database rule keeps the dev worktrees apart.
- **`content` is still a sandbox `pass` collection.** A cached row is
  one row for every reader, which is only true while
  `composeScopeReadFilter` leaves its queries untouched. Should the
  policy ever become `stamp` or `shadow`, the cache disengages itself
  rather than serving one circle's row to another.

⚠ **A write that lands while the preload query is in flight** is not in
the snapshot that query returns, and has no map to fold itself into —
so it is buffered and replayed the moment the map exists. Without that,
a row written in the window between issuing the read and assigning the
map would be invisible for the life of the cache.

Rows are handed out as `structuredClone` copies, so a caller mutating
what it got cannot corrupt the cache. A row that will not clone is left
out of the map and read through — a slower right answer rather than a
fast wrong one.

⚠ **A cache is not a substitute for a query.** Only a bare `{ path }`
read is served; anything with more terms, or with sort/limit/skip, goes
to Mongo unchanged.

### The query trace

`SAXONBERG_QUERY_TRACE=1` counts every op at the chokepoint, attributes
it to a chain of caller frames outside the persistence and
call-security plumbing, and dumps a table ranked by time-in-Mongo every
30 s and on `SIGUSR2`.

It exists because **a CPU profile is the wrong instrument for a process
that is waiting.** A boot that is 96% blocked on round trips profiles as
76% idle, and the profile names no query. This prints the count, the
collection and who asked. Off by default: one boolean test per op.

## `PersistApi` — the gated chokepoint + `lint:pm` lockdown

`PersistenceManager` is an **ungated process singleton** — reaching it via
`PersistenceManager.get()` from domain / logic code bypasses the security
layer entirely. `PersistApi` (`api/persist.ts`) is the sanctioned,
call-security-decorated facade over it (`isConnected` + the document
data-ops `find` / `findById` / `save` / `delete`); non-framework code
flows through here and picks up the Api security treatment.

The lockdown is enforced by **`lint:pm`** (`scripts/check-pm-access.ts`,
CI-gating, mirrors `check-gate-strings`): `PersistenceManager.get()` is
forbidden everywhere except the persistence framework itself
(`lib/persistence/**` = `Document`, `lib/stuff/Template.ts`), the backend
(`backend/**` — it owns PM's lifecycle: connect / seed / hooks),
`api/hot-reload.ts` (the HMR hook-manifest reload — PM lifecycle, not
data), the facade, and tests. The logic-layer callers
(`Renown` / `Group` / `Chronicle` / `Belief` `active()` guards) migrated to
`PersistApi.isConnected()`. Caller policy starts permissive — the value is
the single decorated chokepoint plus the lint, both tightenable later;
`Document` / `Template` stay the sanctioned low-level boundary
(allowlisted), so the facade's data-ops have no callers yet in v1.

## Around-Save / Around-Delete Hooks

Hooks are middleware. Two mixins compose the capability onto an `Idea`
subclass:

```typescript
// AroundSaveHookMixin
async aroundSave(
  collection: string,
  doc: Record<string, unknown>,
  next: (doc: Record<string, unknown>) => Promise<string>
): Promise<string>;

// AroundDeleteHookMixin
async aroundDelete(
  collection: string,
  id: string,
  next: (id: string) => Promise<void>
): Promise<void>;
```

Default implementations are pass-through (`return next(doc)`). Subclasses
override.

A hook is a regular `Idea`-rooted Stuff. It's instantiated via the CMS
template pattern (`StuffApi.clone()`) at boot, and registered against PM
slots via a YAML manifest:

```yaml
# platform/idea/hooks/hooks.yaml
hooks:
  - collection: domain
    operation: save
    template: /platform/idea/hooks/DomainHook
  - collection: domain
    operation: delete
    template: /platform/idea/hooks/DomainHook
```

`PersistenceManager.loadHooks(yamlPath?)` reads the manifest, clones
each named template, narrows with `MixinApi.isAroundSaveHook` /
`isAroundDeleteHook`, and registers a forwarding closure with
`PM.registerHook(collection, operation, fn)`.

Multiple hooks may register against the same slot — they execute in
registration order, each receiving `next` to invoke the rest of the
chain (terminating in the actual MongoDB write).

The canonical hook today is `DomainHook` (`platform/idea/hooks/DomainHook.ts`),
which composes both around-save and around-delete and enforces the
folder/leaf invariant on the `domain` collection. See
[templates.md § TemplateApi & the Folder/Leaf Invariant](./templates.md#templateapi--the-folderleaf-invariant)
for the rule it enforces. `DomainHook.aroundSave` also calls
`TemplateApi.validateNoAuthoredContainer`, which refuses a row that
authors `data.container` (runtime-only since 2026-10-15 —
[spatial.md](./spatial.md)).

The second is `UpdateEventsHook`, the box's ledger's writer gate: only the
boot, the stop and the follower write `update_events` (see
[live-ops.md § The ledger](./live-ops.md)).

⚠ **A consequence for the pack installer: its content writes cannot
simply be parallelized.** The around-save hook validates the folder/leaf
invariant by walking the row's ancestors, which reads rows an earlier
save in the same install wrote. The installer's writes are order-dependent
*through the hook chain*, not by accident. Batching them would mean
validating serially (cheap — those walks are the resident cache's best
customer) and bulk-writing after, which is a change to the hook contract
rather than a loop rewrite.

### Avatar persist-back rides the self-persistence spine

`Avatar.save()` → `PersistableApi.capture(this)`, a sign-out →
`PersistableApi.retire`, and a login materializes a FRESH body
(`Avatar.restore()` is deleted, money-sweep D8 — an instance is restored at
most once) — Avatar persists through the universal spine (below), NOT the
retired `snapshotToTemplate`. Its record (`holder_snapshots`, not the avatar
template) carries fields + carried inventory + worn gear + spawn location.
See [The self-persistence spine](#the-self-persistence-spine-persistable) §
Avatar on the spine.

## Setter-Based Field Invariants

For both tracks, **per-field shape invariants belong on setters, not in
post-hydrate `normalize()` hooks**. `TemplateApplier`'s two-phase
dispatch — Phase 1 prefers `set<Field>` methods (or bracket-assigns
through an accessor pair when no setter exists); Phase 2 calls
`apply<Field>` for instruction fields — fires the rule for free
during template hydration. Cross-field invariants — "if `isLocked`
is true, `lockKey` must reference a real key" — go in a custom
`Hydrator` subclass.

Full rule: [antipatterns.md § Per-Field Invariants](../antipatterns.md#per-field-invariants-belong-on-setters-not-in-normalize-hooks).

## Scalar-Default Rule

**Persistent fields default to scalars and arrays of scalars.** That
covers nearly everything Saxonberg persists: booleans, numbers,
strings, primitive tuples like `[x, y, z]`, keyword lists,
templatePath strings for Stuff cross-references. Mixins that carry
richer runtime types (value objects, structured composites)
**decompose** them into named scalar fields and reconstruct on
read; the runtime API stays strict on the value-object type.

Why: the hydrator's bracket-assign is dumb — it copies whatever
shape comes out of MongoDB straight into the field via a setter.
For a Light value object that means the setter would have to accept
both a runtime `Light` AND the raw `{intensity, color}` plain
object, smushing two jobs (validation + coercion) into one
signature with a union type. Splitting storage into scalar fields
keeps each setter validating one primitive shape independently
(intensity is a number ≥ 0, color is a string-or-null), and the
runtime API stays strict on the value class.

Canonical example — `AmbientLitMixin`:

```ts
class AmbientLitMixin {
  static fieldMeta: FieldMeta = {
    ambientIntensity: { persistent: true },
    ambientColorTemperature: { persistent: true },
  };

  // Stored scalars — accessor pairs validate primitive shape:
  protected set ambientIntensity(v: number) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
      throw new TypeError(/* … */);
    }
    this._ambientIntensity = v;
  }
  // ambientColorTemperature accepts numeric Kelvin or a tag string
  // (resolved through KELVIN_TAGS via Quantity.parse(s, 'K')).
  protected set ambientColorTemperature(v: number | string | null) {
    /* normalize to numeric Kelvin or null; throw on bad shape */
  }

  // Runtime API — strict on Quantity value objects, reconstructed
  // from the stored scalars on read:
  getAmbientFlux(): Quantity<'lumen'> {
    return Quantity.of(this._ambientIntensity, 'lumen');
  }
  setAmbientFlux(value: Quantity<'lumen'> | number | string): void { ... }

  getAmbientColorTemperature(): Quantity<'K'> | null { ... }
  setAmbientColorTemperature(value: Quantity<'K'> | string | null): void { ... }
}
```

Same shape for `LightSourceMixin` (`emittedIntensity`,
`emittedColorTemperature`) and for `Window`'s directional override
pair (`aToBOverride`, `bToAOverride` — the structured
`{aToB?, bToA?}` shape lives only at the runtime API layer).

For value-class fields like `Quantity<U>`, the typed setter shape
is achievable two ways: setter coercion (the AmbientLit pattern
above) OR a per-field Marshaller. The marshaller route keeps the
runtime setter strict on `Quantity<U>` and pushes shape coercion
to the persistence boundary — see § Marshaller Framework below
and [quantities.md § Persistence](./quantities.md#persistence).

When NOT to flatten: a small number of fields genuinely don't
decompose into named scalars — variable-key maps
(`Record<currency, amount>`), structured composites whose internal
structure IS the data, future composite types we can't anticipate.
That's what the Marshaller framework below is for.

Full rule + counter-examples:
[antipatterns.md § "Persistent Fields Default to Scalars; Marshallers Are the Escape Hatch"](../antipatterns.md#persistent-fields-default-to-scalars-marshallers-are-the-escape-hatch).

## Marshaller Framework

For the rare field whose storage shape genuinely doesn't decompose
into scalars, authors write a `Marshaller` (`lib/persistence/Marshaller.ts`):

```ts
abstract class Marshaller<TRuntime, TStored> extends Idea {
  abstract fromStored(stored: TStored): TRuntime;
  abstract toStored(runtime: TRuntime): TStored;
}
```

A Marshaller is an Idea-shaped Stuff (singleton-resolved by
templatePath, mirroring `TemplateApplier`'s shape) so
content-author marshallers participate in `HotReloadApi` and can
hot-swap without restarting the server. Stateless by contract;
`fromStored` and `toStored` are pure functions of their input.

### Wire-up

The mixin declares a `marshaller` entry in `fieldMeta` mapping the persistent
field name to the marshaller's templatePath:

```ts
class WalletMixin {
  static fieldMeta: FieldMeta = {
    wallet: {
      persistent: true,
      marshaller: '/lib/persistence/MoneyBagMarshaller',
    },
  };

  // Setter is STRICT on the runtime type — by the time the
  // hydrator's bracket-assign fires, the marshaller's
  // `fromStored` has already produced a runtime MoneyBag.
  setWallet(value: MoneyBag): void {
    if (!(value instanceof MoneyBag)) throw new TypeError(/* … */);
    this._wallet = value;
  }
}
```

`MixinApi.getAllFieldMarshallers(constructor)` walks the prototype
chain (same shape as `getAllPersistentFields`) collecting the maps,
with subclass declarations winning over base for the same field
key.

### Resolution

`TemplateApplier.apply` resolves marshallers via
`StuffApi.singleton(path)` — lazy. The async path mirrors how
`StuffApi.clone` resolves the applier: returns the cached
instance if registered, or clones from the seeded template on first
need. No bootstrap manifest entry is required for marshallers; they
self-organize when first used.

`Document.save` / `findById` / `find` pre-resolve any registered
field marshallers (`preloadFieldMarshallers` instance method /
exported `preloadFieldMarshallersFor` static counterpart used by
`findById`/`find` and by `Template._materialize`) before the sync
`toDocument` / `fromDocument` walk. Pre-warming the singleton
cache lets the sync `findByTemplatePath` lookup inside those
methods always hit a populated cache. The async barrier sits in
the already-async `save`/`findById`/`find` boundary; `toDocument`
/ `fromDocument` keep their sync contract.

The self-persistence spine's `PersistableLogic.capture` uses the same
lazy-create pattern: it pre-warms every marshaller referenced by the host
and its deep contents (`Document.preloadFieldMarshallersFor`) BEFORE the
synchronous capture snapshot, so the sync `findByTemplatePath` lookup during
marshalling always hits a populated cache. This avoids requiring a bootstrap
manifest entry per marshaller while keeping `toStored` calls themselves sync.

In production, the marshaller's template row is installed into the
`content` collection from the platform pack at boot; the first save /
hydrate that needs it triggers `singleton(path)` to clone the
template. In tests there's no Mongo to clone from, so tests
register marshallers in-memory before use — see
`lib/persistence/__tests__/quantity-marshaller-test-helpers.ts`
for the v1 quantity-marshaller install helper, or
`registerMarshallerForTest` in
`lib/security/__tests__/test-setup.ts` for the lower-level
primitive.

### `QuantityMarshaller` — the production user

The first real production marshaller, shipping alongside the
[Quantity substrate](./quantities.md). Round-trips
`Quantity<U>` value objects through the storage shape
`{ value, unit }`, with `fromStored` liberally accepting numeric
/ string / JSON shapes for authoring ergonomics.

One class, parameterized by target unit at the instance level
(`unit` is a persistent field on the marshaller itself). Each unit
gets its own templatePath — call
`QuantityMarshaller.pathFor(unit)` rather than hardcoding the
encoded form (composite units encode `'/'` → `'-per-'`).

```ts
class Material extends ... {
  static fieldMeta: FieldMeta = {
    density:   { persistent: true, marshaller: QuantityMarshaller.pathFor('kg/m³') },
    molarMass: { persistent: true, marshaller: QuantityMarshaller.pathFor('g/mol') },
  };
  // Strict accessor pair on Quantity<U>; the marshaller
  // absorbed coercion at the persistence boundary.
}
```

Today's adopters: `Material.density` (kg/m³),
`Material.molarMass` (g/mol), and `TangibleMixin.mass` (kg).

### Marshalled props — `PropertiedMixin`

PropertiedMixin's `savedProps` is a heterogeneous record with
runtime-only keys, so the per-field-marshaller pattern doesn't fit
directly. Instead, PropertiedMixin grows a sibling persistent
field, `savedPropMarshallers: Record<string, string>`, that maps
prop name → marshaller templatePath. The binding lands via
`initProp`:

```ts
const mass = Property.of<Quantity<'kg'>>('mass');
avatar.initProp(mass, {
  transient: false,
  marshaller: QuantityMarshaller.pathFor('kg'),
});
avatar.setProp(mass, Quantity.of(5, 'kg'));
avatar.getProp(mass);  // → Quantity.of(5, 'kg')
```

`setProp` applies `marshaller.toStored` before writing to
`savedProps`; `getProp` applies `marshaller.fromStored` on read.
Storage carries the canonical `{value, unit}` shape; runtime callers
see the strict `Quantity<U>` instance. The binding persists alongside
the value, so reload-after-restart re-applies it without
redeclaration.

`removeProp` clears both the value and the marshaller binding.
`configureProp`'s transient↔persistent flip routes through
`fromStored` / `toStored` as appropriate so values move across the
boundary correctly.

### Don't reach for it as a first move

For fields whose runtime shape is a primitive or a primitive tuple,
flatten — the scalar-default rule above. The marshaller framework
is for the rare field whose storage shape genuinely doesn't
decompose: variable-key maps (`Record<currency, amount>`) or
specialized value objects with a canonical wire shape
(`Quantity<U>`'s `{value, unit}`). Most fields decompose; flatten
them.

## The self-persistence spine (`Persistable`)

The **persistence spine** is the universal substrate by which a `Stuff`
serializes **its own** runtime state — its declared fields, its held
contents, its worn gear — so that property, inventory, and room contents
survive residency eviction, logout, and reload, and reassemble faithfully on
materialize. It generalizes the Avatar-only `snapshotToTemplate` mechanism
(above) into one per-mixin-composed capture/restore model shared by any
persistence *host*.

The governing constraint is **security**: hydration bypasses the `setFoo()`
call-security gates, so the spine routes capture/restore **through** the
gated setter surface and reconstitutes items **through** the gated
`StuffApi.clone` path — never raw field injection — executed **as the owning
principal**. Persistence adds no new attack surface: it is exactly as safe as
the setter gates it routes through. See
[call-security.md](./call-security.md) and [access.md](./access.md).

### Hosts, content, and the record

Persistence is a property of **hosts** — singletons keyed by `templatePath`
(an avatar, an authored home/room, a unique container). A host composes
`PersistableMixin` (`lib/persistence/Persistable.ts`, `_mixinName =
'PersistableMixin'`) — composed **outside every mixin it shares a member
with** (`Container`, `Slotted`, `Staged`, `HasInteractive`, `Singleton`, …:
declared pairs on its factory, held by `lint:mixin-order`; not
"outermost" — where it shares nothing the canonical tiebreak places it,
[mixins.md](./mixins.md)) — and carries three behaviors: a
`onCreate` **materialize driver** (with a record → restore; without →
capture the first record, the seed-then-persist gate), an `applyProps`
override that skips the seed once a record exists (no duplication), and a
`cleanupOnDestruct` that **writes nothing** (money-sweep D8). The
capture-on-destruct backstop it replaced could never write: `capture` awaits
(the owner key, the marshaller warm) before its synchronous snapshot, so by
then the host was destroyed and the capture returned empty-handed.
⭐⭐ **A kept host leaves through `PersistableApi.retire(host, {key?,
unless?})`**: warm the marshallers of the host and every record it owns (the
only await), then in ONE synchronous block snapshot each, mark the host for
revert (its record now stands for it) and destruct it, then await the
writes — nothing moves between the record and the destruct. Sign-out, the
residency sweep and the warrens that put a kept member to sleep (a band, a
stop, a held working) go through it. A host that still persists and has a
key, destructed any other way, writes an `error` diagnostic on the
`persistence` channel naming its caller.

⭐ **The restore latch** (D8): `restoreRecord` and `restoreOrSeed`'s seed
branch call `latchRestore()`; a second restore onto one instance throws (as
`assertUniqueKey` throws), because it clones the record's contents on top of
what the instance holds. Nothing clears it — a host that sleeps is a new
instance when it wakes.

⭐ **Value leaving a kept host** (D8): `ContainmentLogic.move`, moving coin
(or a thing holding coin) whose keeping host changes, calls
`PersistableApi.captureValueMove(from, to)` — the GIVING host's record is
written first and the RECEIVING host's after it, queued and coalesced per
host (a receiver waiting ahead of its giver gets a second entry behind it);
any capture of a host waits for its queued value capture. Only an
established host (one with a key) is captured. A crash between the two loses
the coin (a shortfall the boot audit writes off) and never doubles it; a
failed capture drops what is queued behind it.

⭐ **A reverting host is dormant too** (D11): `ContainerMixin.cleanupOnDestruct`
destroys the contents of a host whose record stands — it persists, or it is
reverting and has a key — and marks its coin `keepValueThroughDestruct`; a
person it holds still steps out. A guest has no record, and its belongings go
out of the world with it (`PlayerMixin.onLinkdead`, #48) — what it borrowed or
picked up goes back first.

⭐ **A restore reads behind the record's own writes** (#158): a retire
destructs, then writes, so somebody back at once waits for that write and
comes back as they left. And a body's record is replayed AS that body
(`admitReplayed`), whoever the record's owning principal is.

⭐ **A place that will not stand never keeps a player out** (#373). When the
row of the place they left stands and the place does not (a content fault), the
body lands at the default start, the fault is a `content-error` diagnostic at
the row, and the player reads that reason's line after the look
(`PlayerMixin.noteArrivalFault`). A place no row holds is the older backstop,
said to nobody.
`Warren.teardown` (HMR, a test's reboot) retires its kept members with
`retire(m, { now: true })` — snapshot and destruct before it returns, the
marshallers taken as warm.

⭐ **The boot audit's read** (money-sweep D9): `PersistableApi.snapshotCensus()`
hands the boot audit every `holder_snapshots` record, the collection's own
count (so the scan can prove it saw all of them), and a residency answer by
**`(scope, owner)`** asked in the reader's own tick — so live coin and
residency describe one instant. It also reports whether any restore was in
flight or began, or any record was written or deleted, since the scan; the
audit posts nothing when one was ([banking.md § The boot
audit](./banking.md)). Record writes are ordered by a `SerialQueue` per
record (`lib/SerialQueue.ts`, the class every ordered chain in the kernel
now uses).

> ⭐⭐⭐ **The three tiers, and what *"transient space"* means**
> (recorded 2026-10-09 →
> [assembly-slate § 11](../slates/trades/assembly-slate.md)). `scope` being
> a **singleton** `templatePath` is why `captureHostOf` captures **the
> nearest persistable ancestor** rather than the thing: five hundred casks
> sharing one row were never going to have records here.
>
> | | persists | |
> |---|---|---|
> | **floor stock / props** | **nothing** — *"lives in transient space"* | the author **staged** the scene; `restoreOrSeed`'s seed branch re-lays it, and ⭐ **a prop a player breaks comes back** |
> | **ordinary player property** | its **host's** record, via `captureHostOf` | the author made the place **player-supplied** |
> | ~~a promoted object — named, masterwork~~ | ⛔ **retired 2026-11-24** (persistence-model D8): naming confers no record. A *body* keeps itself (an Avatar, a kept animal, a draft animal, a ship); everything else is kept by its container | — |
>
> ⚠ **And `captureHostOf`'s "clean no-op when no host is found" is benign
> for an UNOWNED thing and lossy for an owned one — which is correct.**
> Ownership of a destroyed thing is **moot, not false**: your ID in the
> gutter is still your ID, and if it is swept up you simply do not have
> one. **Loss is a legitimate outcome of where you chose to put
> something**, and a chain of title to a lost object is a **closed chain**
> rather than a dangling pointer. ⛔ An earlier draft proposed that an
> owned thing must always have a persistable host, and that staged rooms
> must therefore refuse player property — **refused**, because a room that
> refuses property cannot let you put a cup down in a tavern.
>
> ~~⭐⭐ **Why a UNIQUE object earns its own tier:** a fungible thing can be
> replaced and a unique one cannot — *"you could replace it with a new one
> but it wouldn't be the same item."* That is why naming promotes.~~
> Retired with the tier (2026-11-24): a unique thing is kept the way every
> thing is — by the kept container it is left in.
>
> ⚠ **And capture is EXPLICIT** — *"after a mutating act"* — so every act
> that changes `runtimeState` must call it. A **census-then-ratchet**
> candidate; the failure is silent until a reboot.

The engine-of-record is `PersistedRecord`
(`lib/persistence/PersistedRecord.ts`) over the **`holder_snapshots`**
collection — a `{ scope, owner, state }` envelope:

- `scope` — the host's singleton `templatePath` (identity + re-clone base;
  materialize loads every record scoped to it).
- `owner` — ⚠ the column is named for its first use but holds **the
  record's KEY**: the host's per-instance key when it has one (an explicit
  key, else the key it stashed at its first capture — a dorm unit's parcel,
  a kept prop's part name `<host>/<part>`, a kept animal's uuid); only a
  host with no key falls back to whose content it is (a principal's durable
  `templatePath`, a `group:<name>` / `organization:<path>` sentinel, or —
  for untitled ground — the scope itself, from `ParcelApi.ownerOf(scope)`).
  `PersistableLogic`: `owner = key ?? stashedKey(host) ?? ownerOfScope(…)`.
  It is still the **account-deletion cascade key** for a body, which owns
  its own record (`owner = scope`).
- `pinned` — `true` on the record of a host whose class pins residency
  (`pinsResidency()` — a kept animal) and that has an explicit key; a
  partial index, read by the boot pin roll through
  `PersistableApi.pinned()` ([residency.md](./residency.md)).
- `state` — the **per-mixin-composed** capture: a map keyed by mixin/layer
  name to that layer's `MixinSlice` (`lib/persistence/PersistenceSlice.ts`).
  Stored as opaque JSON (no marshaller — `Document.toDocument` copies it
  as-is, the `StoredDocument.data` precedent); only `PersistableLogic` builds
  or interprets it.

There is **no player-facing write path**: `holder_snapshots` is written only
by the gated `PersistableLogic`, reachable only through `PersistableApi`'s
gated methods (`capture` / `materialize` / `restoreOrSeed` / `hasRecord` /
`deleteAllFor`).

### ⭐⭐ Who keeps what — containers, ledgers, bodies (persistence-model, 2026-11-24)

**Things are kept by their container; history by a ledger; bodies keep
themselves; the derived is never kept.** That is the whole model, and the
class list says it: only a container or a body composes
`PersistableMixin` (`lint:instanceable` invariant 15 — a row's class that
keeps a record must compose `ContainerMixin` or be a body on the gate's
roster, today `Ship`; a person, a kept animal and a draft animal are
containers already).

- **Kept is a read, not a field.** `Container.isKept()`: a host that is
  record-capable, `shouldPersist()` and established (`capturesAtShutdown()`)
  keeps; anything else asks its own container, up the chain; a place with
  neither does not. `Creature.isKept` overrides it — a body keeps itself or
  nothing, never by standing in a kept room. `look`, `look in` and the
  Explore card show the answer ([furnishing.md](./furnishing.md)).
- **A kept container staged as a prop is keyed by its PART NAME** (D2).
  `Template._stageEntries` establishes a non-singleton prop whose class
  composes `PersistableMixin` + `ContainerMixin` with
  `restoreOrSeed(inst, "<host handle>/<part>")`: the host's durable handle
  (else its template path), and the entry's `as`, else its path (a repeat
  takes `~2`, `~3`; `count: N` appends `#1…#N`). Both halves are authored,
  so the key survives a restart, and two shelves of one row in two shops
  are two records. A plain room can restage while the `Locker` or
  consignment shelf in it keeps.
- **A thing that is not contained RIDES a kept host** — `PersistableApi.
  adoptRider(host, name, rider)`. The rider's state goes under `@riders`
  in the host's record; a rider adopted after the restore takes its state
  then; `captureHostOf` hops through a rider to its host; `capture()`
  refuses a non-host. A `HoldingBuilding` rides its holding; the kernel
  `Building` rides its entrance when that room keeps (a staged building
  comes back as authored). `Adornable.adoptRestoredState(f)` gives a
  fixture minted after its host restored its slot's state (a tract's
  marked field, a pool's ice sheet).
- **History is a ledger, filed as a document** — the water pack's
  `WaterLedger` ([watershed.md](./watershed.md)), a company's `cap-table`
  paper ([employment.md](./employment.md)), the hull book's `hull-sale`
  paper ([ship.md](./ship.md)). A ledger is a declared document kind
  (`documents/kinds/<name>.kind.yaml`), so it survives the nightly reset like
  every declared document — the plan's per-kind `onReset: 'wipe'` was
  dropped when kinds became rows.
- **The residency pin rides the record**: capture writes `pinned: true`
  for a host that `pinsResidency()` and has an explicit key, and the boot
  roll reads `PersistableApi.pinned()` ([residency.md](./residency.md)).
- **A refused save is told, isolated, and never keeps a body** (D10). The
  shutdown sweep and the harness batch write through one batch writer: on
  a throw it re-writes that chunk one record at a time, so only the refused
  record fails. Each failure is a diagnostic on channel `persistence` (the
  `errors` verb); the first of a streak is also one `shell.error` line to
  the body concerned (the host when it is a connected body, else each
  connected body standing in the kept place), and nothing more until a
  save lands. A sign-out whose save was refused destructs the body anyway
  (`PlayerMixin.retireSignedOutBody`) — the last good record stands.
- **`records:sizes`** (`packages/server/scripts/record-sizes.ts`) reads
  `holder_snapshots` with `$bsonSize`: scope, key, bytes, direct content
  count (`--entries` names each; `--scopes` lists the distinct scopes).

### Per-mixin composition

Capture is **composed per-mixin**, mirroring `getAllPersistentFields`:
`MixinApi.getPersistenceContributors(ctor)` walks the prototype chain (own
`_mixinName` only — so a concrete subclass doesn't borrow its base mixin's
slice key) and yields one descriptor per contributing layer. Each layer
either runs its `captureSlice` hook or contributes the **default slice** (its
own declared `fieldMeta`'s persistent entries, marshalled to stored form). Three slice
shapes:

- **default** (`{ fields }`) — every ordinary mixin (`Graded`, `Propertied`,
  `Named`, …).
- **container** (`{ contents }`, `ContainerMixin.captureSlice`) — one
  `ContentEntry` per Containable, in `getContents()` order. A **non-host
  item** nests `{ templatePath, state, placement }` (recursing through
  sub-containers); a **nested host** is a reference
  `{ ref, key?, placement }` — not absorbed, because it persists itself
  (see *Keyed nested hosts* below). Surface-resting items record the index
  of the `Placing` sibling they are placed on, plus the member's name
  (`ContentPlacement`). ⭐ A thing in a named region of the container
  ITSELF (a coat's pocketed key — size and carrying W9) records the
  region's name with no host field (`{ placement: 'left pocket' }`), and
  `restoreItem` moves it straight into that region; a stale record (the
  row lost the pocket) is logged and the host's arrival decides. Two
  occupants are **skipped** (one filter, one ordering shared with the
  Slotted slice): a live avatar (`HasInteractive` — persists itself) and a
  `Behaved` NPC (**cast, never content**). ⭐ A good stamped to a player is
  NOT skipped (since persistence-model D9): it is content like any other,
  kept by whatever container it is in.
- **slotted** (`{ worn }`, `SlottedMixin.captureSlice`) —
  worn/equipped occupancy by **position** (indices into the container
  slice) + the slot names each item claims; non-content occupants (a
  rider, a sitter) resolve to −1 and are skipped. An owned garment is in
  the contents order like anything else, so it has an index (the
  `wornOwned` side-channel the estate needed retired with it, 2026-11-24).

⭐ **Owned children that are not hosts nest their fields in their owner's
slice** — two layers do it, both reading a child's persistent fields through
the capture seam's `CaptureContext.runtimeFields(item)` (implemented in
`PersistableLogic`; it was `Adornable`'s module-private helper until
broadcast W7b, D54):

- **fixtures** (`FixturesSlice`, `AdornableMixin.captureSlice`) — a place's
  fixtures' runtime fields by slot, plus the `hung` goods.
- **apps** (`AppsSlice`, `AetherHostMixin.captureSlice`, broadcast W7, D46) —
  `{ fields: { installedApps }, apps: { <app row path>: fields } }`: each
  hosted app's persistent fields beside the installed list, an app with no
  persistent field omitted and the map absent when none has any. Owning a
  `captureSlice` means owning the layer's own `fields`, so the mixin writes
  `installedApps` itself; the field pass applies it (re-hosting the apps
  through the awaited `setInstalledApps`) BEFORE `hydrateSlice` hands each
  app its fields back — the order the spine already runs. An entry for an app
  no longer installed is skipped with a warning. The first stateful app is
  Rodney, which keeps the whole stream ([livestream.md](./livestream.md),
  [exchange.md](./exchange.md) § Persistence).

The recursion seam (`CaptureContext`) lets a mixin's `captureSlice` descend
into item state without importing `PersistableLogic` (breaking the lib →
obj/api cycle). Container/Slotted **restore** is centralized in
`PersistableLogic` (it cross-references the two slices by index).

### The security path

`PersistableApi` → `PersistableLogic` (`/platform/idea/api/persistable`, gated
`FromModule('/api/persistable#PersistableApi')`) owns the walk. Restore
composes three defenses:

1. **Principal frame** — the whole restore runs inside a pushed frame whose
   acting author is the record's owner (a live player when online, else the
   host itself — resolved decision #3), so `getActingAuthor` and any
   principal-based gate resolve to it, and restore is isolated from the
   ambient frame. This is the spine's single reviewed **frame-mutator
   allowlist** entry in `execution-context.ts` (the
   `SchedulerRegistry`/`EventSubscriptions` precedent).
2. **Drift guard** — a default slice's fields are filtered to the cloned
   class's declared `fieldMeta`'s persistent entries before hydration, so a forged record
   cannot inject `class`/`brain` (Template-level, never
   persistent fields) nor any undeclared key. Fields hydrate through the
   standard two-phase `TemplateApplier` (prefers the invariant-enforcing
   `set<Field>` setter, un-marshals rich values, bracket-assigns only
   setterless pure-storage fields).
3. **Gated reconstitution** — each `ContentEntry` is re-created via
   `StuffApi.clone(templatePath)` (the record names only a path + declared
   slices, never a class), then has its own `state` applied recursively;
   `{ref}` entries follow the reference — cloning the nested host, which
   self-materializes its own records via `onCreate`, reconstructing the
   tree by walking references.

Capture snapshots synchronously (after a marshaller pre-warm) so concurrent
triggers each write a valid full snapshot (last-write-wins). **The snapshot
is a copy, not a view:** an object-valued persistent field (a `reserves`
record, a `details` map, a `keywords` array) is detached with a JSON
round-trip on the way out, because storing it by reference would let a
mutation between the capture and the save silently rewrite the snapshot that
the sync-block invariant promises is frozen. A persistent field is about to
be BSON-serialized, so it holds plain data by construction.

### Keyed nested hosts

A nested host is captured as a `{ ref }` and restored by following the
reference. Originally that walk assumed **the nested host is a singleton** —
it resolved the ref through `findByTemplatePath`, returning the single live
instance if one existed — and `PersistableLogic` said so in its own comment.
That held while the only nested hosts were singleton fixtures.

It stops holding the moment a host is **multi-instance**: two peace lilies
cloned from one plant template, nested in one room, would collapse into one
on restore. So a ref entry now carries the nested host's per-instance key
when it has one:

| entry | restore |
|---|---|
| `{ ref }` | the singleton walk, unchanged — live instance at the path, else clone once and materialize keylessly |
| `{ ref, key }` | clone a **fresh** shell, stamp the key, materialize its `(scope, key)` record |

**Keys carry provenance, and that is what picks the branch.**
`Persistable.setPersistenceKey(key, explicit = true)` records whether an
*establishing context* supplied a real per-instance key (a leased dorm
room's unit parcel, a cultivated plant's uuid) or whether
`PersistableLogic` merely stashed the **scope-derived owner** it resolves on
a keyless capture. Only an explicitly-keyed host emits `{ ref, key }` —
otherwise a singleton's derived owner would send its own restore down the
keyed branch and clone a duplicate of a host that is already live.
`isPersistenceKeyExplicit()` is sticky once true.

**Backward compatibility is a hard requirement** and the shape delivers it:
`key` is optional and simply **absent** (not null) on an unkeyed ref, so
every record written before the change is byte-identical and restores
unchanged, and keyless nested hosts (`DormRoom`, `ConsignmentShelf`) show no
behavior change.

Two related rules fall out:

- **A nested host captures `place: null`.** It is placed by its *referrer* —
  the ancestor whose container slice holds its ref — so its own `place`
  would fight that, and could phantom-clone a stale container template on
  restore. A `HasInteractive` host (an avatar) is exempt, because the
  container slice filters it out, so nothing refs it and its own `place`
  stays load-bearing.
- **The record is authoritative over born-with content.** A non-host content
  item is restored by re-cloning its template, and a clone re-runs the
  template's `props:` — so a container declaring born-with contents (a
  stocked chest, a pre-planted pot) arrived holding a *fresh* set that then
  collided with the recorded set: doubled contents, and a `Slotted`
  re-occupy that threw because the born-with occupant had already claimed
  the slot. `restoreItem` now clears what the clone seeded before applying
  what the record says, scoped by the record (contents only when the state
  carries a container slice, slots only when it carries a slotted one). A
  *host* never had this problem —
  `PersistableMixin.applyProps` only retains the specs and
  `seedBornWith` runs on the no-record branch alone — so this is the same
  rule for the non-host case.

The first consumer was the houseplant; since persistence-model (D3) a plant
rides its bed's or its place's record and keeps none of its own. The keyed
nested hosts today are kept containers and bodies — a kept animal, a keyed
room, a kept prop keyed by its part name (below) — see
[husbandry.md](./husbandry.md).

### Dependent records — `dependentPersistables`

A host may OWN keyed records that live and die with it — a warren's rooms
that keep a record (`FloorplanWarren`, `MineWarren`), a ship's warren
(harbors review). ⚠ A tract's marked fields, a holding's buildings and a
ship's company were dependents until persistence-model: a field rides its
tract's `Adornable` slice, a building RIDES its holding's record (§ *Riders*
below), and a company files its cap table as a paper. `Persistable.dependentPersistables()`
(`@hook`, default `[]`) names them, so a capture of the host captures each
after its own record write (each through its own record's queue — the
list is read before the write awaits, so a dependent destroyed meanwhile
is skipped), `markForRevert` marks each, and an end-of-tenure revert
deletes each by its own key. Nothing that walks holdings needs to know
what they are. ⭐ So `PersistableApi.capture(warren)` writes the holding
or the ship whole (`FloorplanWarren` lists only the rooms it stood up
that keep a record, and only after their `restoreOrSeed`); the
`captureAll` the harbors build first shipped was retired for it
(`e3141e2d3`). ⚠ A ship's plain rooms keep nothing: only her `Hold`
(`Persistable(Compartment)`) is a dependent of her warren
([holding.md](./holding.md) § The plan is the INITIAL mint).

### ⭐ A stale reference never bricks a restore

A record can cite a row that has since moved or been deleted (a content
rename between two deploys — there are no migrations). The restore sets
that ONE thing aside, says so in one log line naming it and the missing
path, and the rest of the record restores
([stale-reference-boot-slate](../slates/tech-debt/stale-reference-boot-slate.md)):

- **a field** — a constituent (`identity:constituent`) field whose cited
  row is gone (`StuffApi.ensureConstituent` answers `false` only for a
  missing row) is skipped in `restore` mode by the `TemplateApplier`; its
  class default stands. Set, its setter's synchronous read would meet the
  missing row and throw — the lye move (!644) died at boot that way. Mint
  and go-live keep the degraded holder (`lint:census` refuses the row).
- **an item, or a nested host** — `restoreItem` / `cloneHost` mint through
  `setAsideIfStale`: when the mint throws and no row holds the path, the
  thing (and what it held) is skipped. Any other failure throws as before;
  the row is read only on a failure.

⚠ **A pack left out of the world is not a stale reference.** Before
either skip, the restore asks `PackApi.uninstalledPackOf(path)` — the
shipped pack whose root holds the path (longest prefix), when this
world's `SAXONBERG_PACKS` did not install it. If there is one, the
restore THROWS naming the pack: a deploy that left a pack out fails
loudly, rather than setting aside — and so purging at the next save —
every player's goods from that pack. A path under an installed root, or
under no pack's root (`/stuff`), is skipped as above. (A commons row a
left-out pack ships outside its own root is not covered: the root is
what is asked.)

The set-aside thing is **dropped**: the host's next capture writes the
record without it. Still open on the slate: author diagnostics for the
skip, the rest of the census (marshalled runtime fields, class paths,
`extends:`), and the pre-deploy check.

### `captureHostOf` — the mutating-act capture

Capture is **event-driven, not periodic**: autosave is Avatar-only.
Shutdown is the one exception and the backstop — a stop between two
residency sweeps would lose everything consigned or placed since (the
libations live drive watched a dev restart empty the cash-and-carry
counter), so `AppBootstrap.shutdown()` captures each persistable host
best-effort, alongside the world clock.

⭐ **It ASKS rather than remembering.** The hosts come from
`world:[mixin.PersistableMixin]` in system mode — the sanctioned world
search ([mql.md](./mql.md); it is what `lint:world-scan` points a
bespoke `getAllObjects()` loop at) — and each answers
`capturesAtShutdown()` for itself. That predicate holds the exclusions,
because who wants a shutdown capture is this mixin's knowledge, not the
bootstrapper's: a host with no persistence key never established one, so
it says no; **every other host says yes, a connected body included**.

⚠⚠ Until db-performance W4 (2026-11) an Avatar said no — "it captures at
logout on its own seam, and the sweep would only race it". But at
shutdown nothing awaits a logout: the sockets close and the process
exits, so a connected player came back from their last periodic save.
The drive stopped a world with thirty players connected and all thirty
came back **elsewhere, without what they had been handed since**. A logout
capture beside the sweep's is ordered by the per-record write queue; each
writes a whole snapshot.

⭐ **A capture is ONE keyed write, and the sweep is bounded** (W4). A
capture prepares its record (key, synchronous snapshot) and writes it as one `saveMany` upsert on
`{scope, owner}` — where it was a find then a save, two round trips and
not atomic (the per-record queue exists because two first captures both
inserted and died on the unique index; the upsert cannot). The shutdown
sweep waits for queued writes, prepares hosts six at a time (dependents
join the queue) and writes twenty-five records to a batch as they are
ready — so a process killed at its grace has kept every batch already
written — and returns `ShutdownCaptureReport { captured, failed, ms }`,
logged as `shutdown captured <n> persistable host(s) in <ms> ms (<f>
failed)`, the line an operator (and the db-performance drive) reads.

⭐ **Each host once, the players first** (#197, sweep-1). A warren's rooms
are its dependents AND hosts in the population, so the sweep wrote each
room once for itself and again for every host above it; a taken-set
writes each host once. Connected bodies are queued ahead of the places, so
a stop killed at its grace has kept the players. `AppBootstrap.shutdown`
logs each phase (`shutdown took <ms> — clock · record layer · play
buckets · capture · stop row`) and `Server.stop` times the socket and
HTTP close apart: a wire world's stop measured 40–70 s while its capture
took 1–5 s, so the line names where the rest went. ⚠ The play-bucket
flush (`StandingApi.flushPlay`, gated `SystemRootOf('shutdown')`) was
refused at every stop until then — `runAsSystem` pushed a frame above the
stop's own root; it runs under a `shutdown` root of its own.

⚠ A `PersistableRegistry` briefly sat here, with hosts enrolling on
`setPersistenceKey` and withdrawing on destruct. It was deleted: a third
index of Stuff beside `byId` and `byTemplatePath`, caching a fact every
member already held — and its one consumer re-derived all of it on read
(`isPersistable`, a null key, `isDestroyed`). *A cache whose reader
revalidates everything it caches is buying nothing*, and this one was
maintained on every key-set and every destruct, forever, to save a single
sweep at process exit.

Reconcile-on-read state survives a rolled-back checkpoint by
re-deriving elapsed time from its clock stamp — but it cannot re-derive an
**intervention**, so an act that changes a host's state has to capture it.

`PersistableApi.captureHostOf(stuff)` is that call: capture `stuff` itself
when it is a host (a watered plant), else walk outward to the nearest
persistable containment ancestor (the dorm room a chest sits in) and capture
that under its own stashed key. A clean no-op when no host is found — the
thing lives in transient space and owns no record — and hop-capped against a
containment cycle.

### The keyed-holder ground pattern — `restoreOrSeed`

`PersistableApi.restoreOrSeed(host, key)` is the decision every
**multi-instance holder** makes when it stands one of its instances up:

⛔ **Whoever keys a host places it**, so `restoreOrSeed` never asks the place its record remembers (`materialize` does: somebody
coming back by themselves is landed by it). A kept prop is laid down inside the room being stood up, and going to look for that
room waits on itself: the lounge's bookshelf hung every landing after a restart until 2026-12-29.

```ts
host.setPersistenceKey(key);
return (await hasRecord(scope, key))
  ? (await materialize(host, key), true)   // re-entry
  : (await host.seedBornWith(), await capture(host, key), false); // first time
```

The scope is the host's own `templatePath`, derived exactly as `capture`
and `materialize` derive it, so a caller supplies only the key. It returns
`true` on a restore and `false` on a fresh seed, which lets a holder tell a
first provisioning from a re-entry and wire exits, announce or bill
accordingly.

Two consumers: **`DormWarren.admit`** (per leased unit) and
**`PlatWarren`** (per titled lot — see
[smallholding.md](./smallholding.md)). It lives here rather than in either
because hand-rolled, the same six lines invite three specific mistakes:
capturing on the restore path, re-seeding a room that already has
contents, and skipping the key stash so the next *keyless* re-capture
writes a second record. A non-persistable host throws — a call-site
programming error, not a user path.

### The eviction seam

A plain `ContainerMixin` vetoes eviction while it holds contents; a
**persistable host does not** — `ContainerMixin.canEvict` falls through for a
persistable host so its *other* vetoes still apply (a live Avatar's
`HasInteractive`, a `WarrenMember`) but the contents-count veto is dropped.
Durability is guaranteed at the sweep: `ResidencyLogic.runEvictionSweep`
(now async) culls a persistable host through **`PersistableApi.retire`** —
snapshot and destruct in one tick — since rooms/chests have no autosave, so a
dropped eviction write would be silent data loss. There is no destruct-time
backstop. Only a hard crash mid-session (before any capture) loses
since-last-capture changes.

### Avatar on the spine + host self-placement

Avatar persists through the universal spine — the per-player-template
`snapshotToTemplate` path is **retired**. Avatar composes `PersistableMixin`
(outside the `Container` and `Slotted` it captures); its record carries its declared fields, its carried inventory
(`Container` slice), its worn gear (`Slotted` slice — new; gear was lost on
logout before), and its **own spawn/recall location** (`place`). `Avatar.save`
→ `PersistableApi.capture`; a body is restored by `materialize` once, at
its birth (`Avatar.restore()` is deleted — the restore latch). `onCreate`
orders the two paths differently: a **fresh signup** runs the born-with
loadout first, then `capture`; a **returning login** runs `materialize`
first, then re-runs the loadout **on top** — the snapshot carries the worn
cranial implant (Container + Slotted slices), so loadout-first would
double-occupy the slot. The person's apps and aether credentials ARE in the
snapshot — since the Exchange build (W9) they are the character's line,
`installedApps` and `credentials` as persistent fields on the body
(`HasLineMixin`; see [exchange.md](./exchange.md)), re-hosted from the list
on materialize and forked to a shade or wire body by the `Line` slice; the
loadout's `openLine` then finds the Exchange's works and runs any renewal due
(the loadout's own occupancy + hosted-app guards make the re-run idempotent; ⚠ an implant
the record left CARRIED is re-occupied, never re-cloned — that guard
missing cloned a second implant every boot until 2026-10-18). Two restore
subtleties the ordering implies: `materialize` preloads the organism's
anatomy between field hydrate and Slotted occupancy (the slots are defined
by the just-restored species' body plan, and no loadout has run yet), and
`restorePlacement` materializes (`singletonOrClone`) a captured container
that isn't live yet — rooms are lazy after a restart.

Three generic substrate capabilities support it:

- **`PersistedRecord.place`** — a Containable *top-level* host's own durable
  location (`{startLocation}` or `{container}`), captured with the
  `WarrenMember` reconciliation the retired `snapshotToTemplate` once did
  (the Warren, not the transient room clone), and restored via
  `ContainmentApi.resolveLanding` / `move`, overriding the clone-time template
  spawn. Null for a room (not Containable) or a host placed by its referrer.
  ⭐ **Anchored, with the way down** (pets build, 2026-09-17): `container`
  names the nearest ancestor with an ADDRESS — a keyed host (`containerKey`
  → `admitFor`, the exact unit), a `Location` (read as `Addressable`), or a
  singleton — never an intermediate container, because a chest's template
  path is every chest in the world; the intermediate containers' template
  paths are `via`, matched hop by hop **within** the anchor at restore and
  stopping at the deepest hop that resolves (a missing cage leaves the bird
  in the room, never in the first cage anywhere). A plain non-singleton
  room clone has no address to name — a good left in one comes back in *a*
  room of that kind, the honest limit of a transient place.
  ⚠ **Who holds a placement is decided by the container slice's skip
  list**: the slice skips avatars and `Behaved` cast, and exactly those
  keep their own placement — a kept animal (`Behaved`) in a bedroom is not
  referred to by the room, so its own `place` is the only record. A good **carried** by somebody records no
  placement at all (a `via` hop naming an avatar could land it in a
  stranger's pockets — every avatar shares one template path); it is in
  its carrier's own record.
- **Resolve-or-mint is every route's first question.** `cloneHost(scope,
  key)` resolves a live keyed instance before minting: two records can
  both refer to one keyed host (a chest carried between two persistable
  rooms, one record stale), and minting unconditionally made the second
  `assertUniqueKey` throw and abort that room's whole restore mid-tree.
  The later record moves the standing instance — last-to-materialize
  wins, never fatal, and the stale record heals on its next capture.
  `PersistableApi.standUpKeyed` and `HydrateContext.standUpKeyed` are the
  same question from the Api and from a slice.
  ⭐ **The question is a lookup, never a scan** (harbors review 2): a
  keyed host is filed under `(row, key)` the moment it is given its key
  (`KeyedHosts`, written by `setPersistenceKey`), and `liveKeyed` /
  `assertUniqueKey` read that index — neither walks the row's instances.
  ⭐ **And a warren's room is never minted alone**: a host that answers
  `standsUpAlone() === false` (`Hold`, a keyed `PersistentLocation`, a
  keyed `Tract`) is routed through `CirculationWarren.admitFor` and
  accepted only when that is the very pair, else refused — minted on its
  own it stood outside its warren, whose next wake minted a second copy.
  ⭐ It is asked of the CLASS, before anything is cloned
  (`standsUpAloneByClass`, zone-instancing): a shell cloned only to be asked
  now lands on a copied zone's row, which refuses a room. And
  `standUpKeyed(scope, key, { zoneFrom })` mints a host that stands alone
  INTO a zone its row's path does not name — a water stop into its own copy
  zone ([zone.md § Copies](./zone.md)).
- **Self-owner** — a `HasInteractive` host owns its own record
  (`owner = scope`), so the account-deletion cascade `deleteAllFor(<avatar
  path>)` is a keyed match; and `ContainerMixin.captureSlice` **skips**
  `HasInteractive` occupants (a live avatar is never a room's content).
- **`shouldPersist()`** — a per-instance opt-out (an Avatar returns
  `!isGuest`), consulted by capture / materialize / `onCreate` /
  `cleanupOnDestruct`, so a guest writes and restores nothing.

Only `snapshotToTemplate` (the Avatar-only snapshot direction) was retired;
**`restoreFromTemplate` stays** — `CmsLogic` and `PackLogic` use it to
re-hydrate live clones from an edited template (content go-live, a distinct
concern).

### Deferred

Possession (per-owner *loose* items in a shared room) and the
compute-allowance persistence cap — property Phase 0b/1.

⛔ **A LAZY hydration source — cut 2026-10-02, and not on economics.**
The hydration build shipped `hydrationSource { name, required, eager }`
and a `StuffApi.ensureHydrated` seam, then deleted the `eager` flag and
the seam in review. The argument that settled it is a category one:
⭐⭐ **hydration is an initialization step with a terminus; fetching data
at runtime is a CACHE, and a cache has a lifecycle** — invalidation,
refresh, eviction, write authority — each shaped differently per
property. One boolean on a source declaration cannot carry both
mandates, and declaring the lazy half with no consumer is how a dead
capability ships. `#hydrateFromSources` is unconditional now. When
something does want runtime fetching, it designs its own state machine
on the property that wants it; that is not a hydration feature and must
not re-enter as one.

**Multi-instance persistable hosts** (many live instances of one template,
each keyed by an explicit per-instance key) — **shipped (D1)**: the
`capture/materialize/hasRecord` `key` param and the host key stash, with the
**uniform `(scope, key)` identity** — a host is `(scope = templatePath, key)`,
the key resolved explicit → stashed → scope-derived, so a singleton is the
degenerate case (key from scope) and a keyed room is the general one, with
**no `multiInstance` marker/mode**. The single invariant `assertUniqueKey`
(no two live instances share a `(scope, key)`) replaced the eager
singleton-scope guard; `applyProps` is a uniform no-op (holders seed
imperatively via their context); `onCreate` no longer auto-drives. First
consumer: the leased dorm room (keyed on its unit parcel). See
[residence.md](./residence.md).

### ⚠⚠ The uniqueness scan's needle is the ROW, not the record's scope

`assertUniqueKey(scope, key, host)` scans **`host.getTemplatePath()`**,
and the reason is a defect it carried for its whole life.

A record's `scope` field is `host.getIdentityPath()` — that is what
`capture`, `materialize` and `restoreOrSeed` all write, and it does not
change. But the scan was *also* using that string as its needle, and the
registry files an identity-stamped object **under its identity**. So for
a stamped keyed host the bucket held exactly one object — the host —
which the loop then skips. The assertion was **vacuous for every stamped
keyed host**: the market stall counter was never once covered by it, and
a second instance standing up on an occupied key wrote into the first
one's record with no error anywhere.

⭐ The population that can collide is *the row's instances*, so the row
is what is checked — since harbors review 2 through the `(row, key)`
index, not a scan. `liveKeyed(scope, key)` needed no change — every
one of its callers already passes a stored `templatePath` — but it now
carries a comment saying so, because the two functions look
interchangeable and are not.

### The three registry reads, and which question each answers

`byTemplatePath` is keyed on `identity ?? templatePath`, so the index
holds two different kinds of key and one read cannot serve both honestly.

| read | question |
|---|---|
| `findByTemplatePath(p)` | *the one instance filed at `p`, or throw* |
| `findByIdentityPath(p)` | *everything filed at exactly `p`* |
| `findAllByTemplatePath(row)` | *every instance cloned from `row`*, minted identities included |

The row read is `exact(row)` ∪ `glob(row + '/**')` narrowed to objects
whose `getTemplatePath()` is `row`. ⚠ **The filter is scoped to the glob
half only.** An identity passed to the row read must still return its
exact hit, because a minted instance's `getTemplatePath()` is its ROW and
never the identity it is filed under — *the row filter is correct for a
row and wrong for an identity*, which is the whole reason these are two
names rather than one tolerant function.

⭐⭐ **A continuity family is out of the row read's reach, both ways, and
deliberately.** Individuation nests identities under the row
(`/platform/thing/issued/Corpse/<...>`), so a prefix read finds them. Continuity
goes the other way: several lineages (`PrimaryAvatar`, `ShadeAvatar`, the
sandbox wire body) wear ONE identity under a family namespace
(`/platform/agent/Avatar/<playerId>`) that is not any of their rows.
Neither string prefixes the other, so asking the index for the family
returns nothing and asking it for `PrimaryAvatar` returns no avatar
either. `PlayerApi`'s roster is what answers *every avatar*, and always
has. Do not widen the read to chase them.

⚠ **The go-live rehydration sites read by identity ON PURPOSE.**
`PackLogic`'s `rehydrate` and `CmsLogic`'s save both call
`findByIdentityPath` by name, with the reason at the site: widening them
to the row would re-hydrate every instance *minted* from a row out of
that row's seed `data` on a CMS save — the hazard class that reset live
coin stacks. A stamped clone's state belongs to its own record.

## Design Decisions

### Why static `collectionName`?

Each class declares its own collection name to:

- Avoid passing collection names to methods (error-prone).
- Make collection names discoverable from the class definition.
- Enable type-safe CRUD without per-call configuration.

### Why explicit `fieldMeta`'s persistent entries?

While we could scan all properties, explicit declaration:

- Excludes computed/runtime properties from persistence.
- Documents the persistence contract at the class boundary.
- Prevents accidental data leaks (a field added later isn't silently
  persisted).
- Is the lookup mechanism the standard `TemplateApplier` uses to
  decide which keys to copy from `data`.

### Why not decorators?

A decorator-based approach was considered. The base-class approach was
chosen for:

- No build configuration overhead.
- Simpler debugging (standard inheritance chain).
- Works cleanly under TypeScript strict mode without
  `experimentalDecorators` quirks for this surface.

(The codebase DOES use decorators elsewhere — `@Final`, `@CallSecurity`,
etc. for the security framework. Persistence didn't need that machinery.)

### Why is `Document` NOT a Stuff?

An earlier design (`Persistable extends Idea`) folded every persisted
record into the Stuff hierarchy, to avoid "two parallel hierarchies."
But that made the *rare* case (a live world entity) the default and
forced the *common* case (plain document data — auth records, and soon
dialogue trees, loot tables, lesson content) to pay proxy + registry +
security-gate + lifecycle overhead it never uses. Most of what a
platform persists is plain data with no game-entity behavior.

The fix isn't to make everything Stuff, nor to duplicate the
persistence machinery — it's to **extract** the shared field-mapping
machinery (`MixinApi.getAllPersistentFields` and friends are already
constructor-static and neutral) and let *both* a plain `Document` base
and the Stuff `Hydrator` consume it. One persistence story, two object
models. A `Document` is value-like persisted state; a `Stuff` is an
identity-like live entity hydrated from a Document. `Document` losing
the per-object security gate is correct — document access control binds
at the Api/collection/lease layer, not per-object. (An audit confirmed
nothing relied on `User`/`GoogleProfile`/`Template` being Stuff; the
profile records became `AccountLink` in the standing build.)

The one Stuff-coupling that remains is marshallers + hooks +
`TemplateApplier`, which stay Idea-rooted *for HMR only* (they're
stateless strategy objects hot-swapped via the clone pipeline).
Un-Stuffing them — re-homing them as path-resolved code modules — is a
deferred, separate change; `Document` reaches them through the injected
resolver seam in the meantime.

## `PersistApi` — the mudlib's only route

Every mudlib read and write goes through `PersistApi` (`mud/api/persist.ts`).
`lib/persistence/Document` and `lib/stuff/Template` used to hold the last
framework carve-out — sanctioned on the grounds that they *are* the data
layer — and now route through the facade like everything else. The
[import boundary](../architecture.md) is what closed it: a mudlib module
may not import `backend/` under any justification, and PersistApi's
surface already covered every call the two made. `check-pm-access.ts`
dropped both allowlist entries; only the facade itself and
`api/hot-reload` (PM *lifecycle*, not data) may still reach
`PersistenceManager.get()`.

The same face owns **encrypt-at-rest**: `PersistApi.sealString` /
`unsealString` (AES-256-GCM under `TOKEN_ENC_KEY`, fresh IV per value,
`EncryptedEnvelope` stored shape). `crypto` is outside `src/mud/`, so the
cipher lives in the Api tier and `EncryptedStringMarshaller` is the
field-level adapter over it — it keeps the envelope validation and the
`Marshaller` shape, and holds no key. The key is memoized process-wide
and lazily loaded; `_resetEncryptionKeyForTest` invalidates it.

## Collections, and the schema docs that describe them

**Every collection has exactly one authored YAML doc** at
`packages/server/src/schema/<collection>.yaml`. That doc is where the
collection is described — what it is for, what is true of every row, why
each index exists — and it is the source the three machine-readable
tables are generated from.

Before this existed the four facts about a collection lived in four
TypeScript files (the name, the sandbox policy, the reset disposition,
the indexes), what the collection was *for* lived almost nowhere (4 of 48
had any prose), and 11 record classes named their collection with a bare
string literal so the vocabulary could not see them.

⭐ **The motivation is pedagogy, not tidiness.** Moving four tables into
YAML is the means; `help bank_ledger` is the end.

### The shape

```yaml
collection: bank_ledger
owner: LedgerEntry                    # the Document class, or `none`
ownerModule: /lib/banking/LedgerEntry # where that class lives
subsystem: banking.md                 # the doc that owns the concept
summary: >-
  The money system of record. Every movement of money, append-only.
purpose: |
  Double-entry, append-only, and the only thing in the system that is
  allowed to say how much money exists. …
invariants:
  - >-
    Only `BankingApi.postTransaction` writes here — the sealed
    chokepoint, and the reason conservation holds.
sandbox: stamp                        # or a mapping: {verb: pass, mark: true}
reset: wipe                           # or {verb: keep, because: …}
indexes:
  - keys: { fromAccount: 1 }
    why: |
      The per-account replay and every outbound read — one side of the
      double entry.
```

⭐ **`reset:` has three verbs** — `wipe`, `keep` (with its `because`), and
**`wipe-except`**, which deletes every row but those a `keep:` filter
matches (the job deletes `{ $nor: [keep] }`; the dry run counts the same
predicate). Its **first use is the floor build** (D32, D42): `votes` and
`ballots` are `wipe-except` with `keep: { wipedWithAccounts: null }`, and
`documents` with `keep: { data.wipedWithAccounts: null }` — an equality on
a missing field, so every row **without** the marker is kept (exactly
yesterday's kept set: every poll, jury, law, release, command view and
player subject) and the legislature's papers and votes, which carry
`wipedWithAccounts: true`, go with the accounts whose standing weighed
them. A `keep` may be one of the named derivations or **an equality filter
written out** — fields to scalars or `null`, no operator — which
`SchemaDoc` parses and `gen:schema` emits as it stands. No code was added
to the reset job ([record-layer.md § The nightly reset](./record-layer.md),
[floor.md](./floor.md) § Persistence).

`mud/lib/persistence/SchemaDoc.ts` is the parser, and **all three readers
go through it**, so a malformed doc fails the same way everywhere. It is
a pure value object — no `fs`, no YAML parser; the caller hands it an
already-parsed object, which is what keeps it import-clean under
[the import boundary](../architecture.md).

⚠ It deliberately does **not** check that `collection` is a member of
`Collections`: the enum is generated from these docs, so a membership
check there would be the tail wagging the dog. Set equivalence is
asserted by the loader (at boot) and by `pnpm lint:schema` (at build).

### The three readers

| reader | what it does with them |
|---|---|
| `backend/PersistenceManager` | `loadSchemaDocs()` at `connect()`, then builds every index from them |
| `scripts/gen-schema.ts` | emits `Collections.ts`, `CollectionPolicy.ts`, `ResetPolicy.ts` |
| `platform/idea/catalogue/HelpCatalogue` | `projectCollections()` — one help topic per doc |

### ⚠ The generated files are never hand-edited

`Collections.ts`, `CollectionPolicy.ts` and `ResetPolicy.ts` each open
with a do-not-edit banner. Edit the YAML doc for the collection you mean
and re-run `pnpm gen:schema`; `pnpm lint:schema` fails if the emitted
files and the docs disagree.

The module-level TSDoc of each emitted file is a template constant in
`scripts/gen-schema.ts` — **that** is its editable copy. Everything below
the module comment (every enum member, every table row, every `because`)
comes from the docs.

**Why generate rather than parse at runtime.** `Collections` is used in
TYPE position — `Record<Collections, …>`, `PersistApi.find(Collections.X,
…)` across ~50 files. Parsing the vocabulary at boot would trade a whole
class of compile-time error for a boot-time one. Generating keeps both:
one authored source, and a typo is still a build failure. It is the
lint-family pattern applied to data.

### Indexes are data; one loop stays derived

`createIndexes()` was 570 lines of hand-written `createIndex` calls. It
is now a driver over three sources:

| kind | count | where it comes from |
|---|---|---|
| **Authored** | 84 | the `indexes[]` of each schema doc |
| **Text** | 3 of those | the same, with `text: true` — its drop-and-recreate-on-conflict recovery is BEHAVIOR and stays in PM (`ensureIndex`, which since privacy-holes every planned index goes through: it also replaces a same-key index whose options conflict, codes 85/86) |
| **Derived** | one loop | the `circleScope` partial on every STAMP collection (5 today) |

The derived loop is a **consequence of another declaration**, not an
authored fact, and writing it out per collection would be the
duplication the docs refuse. Its COUNT moves on its own when the
vocabulary it walks changes, which is exactly why it is not a list.
(A second loop — a `{ kind, data.<naturalKey> }` partial-unique per
flat-key document kind — was deleted by the documents path identity
build, 2026-11: the `documents` collection's indexes are authored now,
`{path: 1}` unique plus one `{kind: 1, 'keys.$**': 1}` wildcard over the
catalogue card. See [document-store.md](./document-store.md).)

⭐ Declaring `sandbox: stamp` in a doc is now what gives a collection its
`circleScope` index: `STAMP_COLLECTIONS` derives from
`COLLECTION_POLICIES`, which is generated from the docs. There is no list.

⭐⭐ **Every index is attempted independently.** The predecessor wrapped
the whole list in one `try`, so the first failure skipped every index
below it — found by driving, when a stale text index on `player_frames`
silently took the wiki index, the forum index and every sandbox partial
with it. Per-index isolation was called "a large mechanical rewrite"
while the calls were written by hand; over a loop it is free.

`plannedIndexes()` is the pure half — what this deployment declares,
computable without a connection, and what a test asserts against.

⭐ **What the schema no longer declares does not survive a boot (#281).**
After `createIndexes()`, `dropUndeclared()` lists every declared
collection's indexes and drops each one neither the plan nor `_id_` names
(a text index counts as declared when the plan has a text index there).
Each drop is logged (`console.warn`), each failure too, and one failure
never stops the rest. A collection the schema no longer declares is left
alone: nothing reads it, and pre-alpha a deploy resets the data (the owner,
2026-12-18: no legacy cleanup in an unreleased app).

### ⚠⚠ A missing doc is an error, not a default

`loadSchemaDocs()` throws at boot, naming every undescribed collection
(not just the first). A doc naming an unknown collection throws too. A
collection nobody described is precisely the state these docs exist to
end, so the runtime refuses to paper over it — `lint:schema` catches it
long before a boot does, and the runtime check is what makes the gate
load-bearing rather than advisory.

### `pnpm lint:schema` — the six assertions

CI-gating (wired in `.gitlab-ci.yml`'s lint job), **no exemption list**:

1. Every doc names a collection; every collection has exactly one doc;
   neither set has an extra.
2. Regenerating produces byte-identical generated files.
3. Every `static collectionName` outside `__tests__` is `Collections.X`,
   never a string literal.
4. Every `owner` names a real `Document` subclass whose `collectionName`
   is that collection, and `ownerModule` names exactly the file that
   class is declared in. `owner: none` is legal and means *nothing but
   `PersistApi` writes here*, which must then be true.
5. Every `subsystem` resolves to a real file under `docs/subsystems/`.
6. Every doc has a non-empty, non-placeholder `summary` and `purpose`.

Test-fixture classes (`boxes`, `widgets`, `test_wallets`) are exempt from
(3) by living under `__tests__`; they name collections that are not in
the vocabulary and must not be. That is the only carve-out.

⚠ Resolution for (3) and (4) is AST-based and **file-scoped** — the
`lint:topics` lesson: a tree-wide name table silently resolves a name
against an unrelated file, and the gate then passes while the thing it
watches is broken.

### `ownerModule` is not a second copy of `owner`

The field list in a collection's help topic is **harvested** from
`Owner.fieldMeta`, never restated in the YAML — a doc carrying a field
list would be two copies of one sentence, and the copy that drifts is the
one nobody executes. Harvesting needs the class OBJECT rather than its
name, and `StuffApi.resolveClassFile` is the one place a class path
becomes a file. So the doc names the path, the projector resolves it, and
assertion 4 proves the path names exactly the file the class is declared
in — a class that moves fails the build.

### What a schema doc does NOT carry

- **A field list** — harvested from `fieldMeta`, above.
- **Per-field prose** — it has no home until `fieldMeta` grows a
  `description`. That is the obvious next move and is explicitly not
  attempted here; the projector's field harvest would render it with no
  schema-doc change.
- **A history block** — git is the record.
- **Schema *validation*** — these docs describe; they do not enforce
  document shape at write time. Mongo-side JSON Schema validators are a
  separate build with a real migration question attached.

They are also **not a content pack** (a pack cannot create a collection,
and the set is closed and repo-owned) and **not seed files** (they seed
no data). They are repo files loaded at boot, exactly as `hooks.yaml` is.

### Proving a change is safe

`scripts/dump-indexes.ts --reindex --out <file>` drops every non-`_id`
index, reconnects so the driver rebuilds from scratch, and dumps
`listIndexes()` for all 48 collections. Run it before and after any
change to index declaration and diff. When indexes moved into the docs
the diff was empty: **139 `listIndexes()` rows across 48 collections** (45
of them the automatic `_id_`), byte-identical before and after.

⚠ Point it at this worktree's own `saxonberg_buildN`. Rebuilding every
index on a live database is not free.

## Cross-References

- [templates.md](./templates.md) — the other persistence track:
  clone/hydrate/save-template pipeline for game-world objects, including
  `TemplateApi.saveTemplate` and the folder/leaf-invariant `DomainHook`
  that rides on the around-hook mechanism above.
- [lifecycle.md](./lifecycle.md) — Stuff create/destroy lifecycle
  (applies to the cloned Stuff a Template produces, not to the
  `Document` itself).
- [antipatterns.md § Per-Field Invariants](../antipatterns.md#per-field-invariants-belong-on-setters-not-in-normalize-hooks)
  — setter contract that hydration rides on.
- [antipatterns.md § Persistent Fields Default to Scalars](../antipatterns.md#persistent-fields-default-to-scalars-marshallers-are-the-escape-hatch)
  — full statement of the scalar-default rule and the marshaller
  escape hatch, with BAD/GOOD examples.
- [state-model.md](./state-model.md) — the `Document` track, Avatar
  self-contained model, why Player class is gone.
- [light.md](./light.md) — first major user of the scalar-default
  rule; `AmbientLitMixin` / `LightSourceMixin` / `Window`
  decompose Light value objects into scalar fields.
- [quantities.md](./quantities.md) — first production user of the
  Marshaller framework. `QuantityMarshaller` round-trips
  `Quantity<U>` through `{value, unit}` JSON; PropertiedMixin's
  per-prop marshaller binding (`savedPropMarshallers`) lets host
  Stuff store rich Quantity props without a per-class declaration.

## History

- **The self-persistence spine + Avatar migration** (persistence-spine
  build). The universal `PersistableMixin`/`PersistableApi`/`PersistableLogic`
  substrate landed, and Avatar migrated off the per-player-template
  `snapshotToTemplate` persist-back onto it — so carried inventory and worn
  gear now survive logout (they were lost before; only `fieldMeta`'s persistent entries
  persisted). The load-bearing shifts: the durable-location capture (the
  `WarrenMember` recall reconciliation) moved from `TemplateLogic.snapshotToTemplate`
  onto `PersistableLogic.capturePlacement` (`PersistedRecord.place`);
  `snapshotToTemplate` was retired while **`restoreFromTemplate` stayed**
  (`CmsLogic`/`PackLogic` content go-live depend on it — the plan's original
  "retire the pair" was corrected). A late review pass typed the
  `shouldPersist` hook (off duck-typing) and added the singleton-host
  runtime guard.

- **Keyed nested hosts + three snapshot-fidelity fixes** (houseplant build,
  living-world phase 1 — `1dfbe2df..0936da6e`). The spine's stated invariant
  was that *"a nested host reached by the `{ref}` walk is a singleton (unique
  templatePath)"*; the first multi-instance nested host (a cultivated plant,
  one of many from one template) broke it, so ref entries gained an optional
  per-instance `key` and keys gained **provenance** (`setPersistenceKey(key,
  explicit)` / `isPersistenceKeyExplicit()`) so a singleton's scope-derived
  owner cannot send its own restore down the keyed branch. Keyless records are
  byte-identical to the pre-key shape — backward compatibility was a hard
  requirement, and there is live data.

  Building the durability proofs surfaced **three pre-existing bugs**, each
  fixed here rather than worked around: `captureFields` stored object-valued
  fields **by reference** (so a mutation between capture and save rewrote the
  snapshot the sync-block invariant promises is frozen — now detached, and
  promoted to an [antipatterns.md](../antipatterns.md) entry because the trap
  generalizes past persistence); a restore-cloned **non-host container
  re-ran its `props:`**, doubling contents and throwing on the `Slotted`
  re-occupy (the record is authoritative — `restoreItem` now clears what the
  clone seeded, the same rule `seedBornWith` already gives hosts); and a
  nested host captured its own `place`, fighting the referrer that actually
  positions it. `PersistableApi.captureHostOf` landed as the mutating-act
  capture the whole husbandry family reuses. See
  [husbandry.md](./husbandry.md).


## History — the furnishing build (2026-07-31)

The **second persistence scope** landed: owned chattel persists with its
*owner*, not with the room it stands in. See
[furnishing.md](./furnishing.md) for the whole model; what changed here:

- **A fourth slice type.** `EstateSlice` joins `FieldsSlice` /
  `ContainerSlice` / `SlottedSlice` in the `MixinSlice` union.
- **`hydrateSlice` is now invoked.** It was declared on
  `PersistenceContributor` and collected by `getPersistenceContributors`
  but never called — `Container` and `Slotted` have explicit passes. It is
  now dispatched as step (4) of `restoreState`, after the slotted pass, so
  any layer can carry an async restore hook as originally intended.
- **`ContainerMixin.captureSlice` skips a second kind of content** — a good
  stamped to a *player*, whose own estate record carries it
  (`ChattelApi.isOwnerPersisted`). A good stamped to an *organization* has
  no estate to ride and stays in its host's record (the libations build:
  a business's consigned counter, its bought rail). Both skips share ONE
  filter, because the Container and Slotted slices read one content
  ordering.
- **Capture reports what it skipped.** `CaptureContext.noteOwnedGood`, and
  `captureImpl` flushes each skipped good into its owner's estate after the
  synchronous state build. Without it, a good in a room going dormant while
  its owner is offline would be captured by nobody and destroyed with the
  room.
- **New Api surface:** `captureDetached` / `restoreDetached` (one non-host
  good's composed state) and `placeIdOf` (a host's room identity — scope
  plus its per-instance key **only when explicit**).

⭐ `placeIdOf` is the spine's name for **`Stuff.getDurableHandle()`** —
the durable per-instance handle was invented here, unnamed, and the
rungs on `Stuff` / `PersistableMixin` / `SingletonMixin` are this
function's formula given a home every object can be asked for. The `#`
joiner and the `isPersistenceKeyExplicit()` provenance test are both
this function's, kept verbatim; `placeIdOf` now forwards to the handle.
It is byte-identical for every host in the world except one that is both
identity-stamped AND explicitly keyed, which reads `<row>#<key>` where it
used to read `<identity>#<key>` — the market stall counter, whose records
this build re-keys anyway. See [location.md](./location.md) for the
handle's own contract.

## History — the residences build (2026-08-31)

The spine's keyed-host model was already here (the dorm's D1
multi-instance change); the residential ladder made two things follow
from it, and added one marker.

### A placement can name a KEYED container

`HostPlacement` gained `containerKey?`. A holding's rooms all share one
template row and are separated only by their persistence key, so
`{ container }` alone would collapse every tenant's yard into one; and
the room is not standing when the placement restores, because the whole
holding is dormant. So `capturePlacement` records the pair, and
`restorePlacement` re-enters through `CirculationWarren.admitFor(key)` —
which finds the institution whose parent extent prefixes the key, stands
the holding back up, and returns the exact room. ⚠ `admitFor` now finds the holding by the
parcel that COVERS the key (it took the first path segment under the parent
— `…/hinkley-hills/lots` — and a character parked in their Hinkley yard
could not be re-entered; zone-instancing drive). ⭐ And a ship's room
records **`structure?`** — the ship's handle — in its placement: restore
stands HER up (`ExpanseApi.standUpCraft`) and takes the room her warren
minted under the key. No institution's `admitFor` matches a ship's serial,
so before this every passenger of a slept smack came back nowhere.

That is the **"log out in your own yard, log back into the same yard"**
acceptance, and it is the general form of the dorm's Warren
reconciliation rather than a second mechanism beside it.

### An owned good can be MOUNTED

`EstateEntry` gained `mounted?: { slot }`. A good hung on a wall lives in
its room's `Adornable` fixture map rather than its contents; the marker
is **derived** from the good's own live attachment (`getMountSlot()`) at
capture time rather than passed in, so it can never disagree with the
map, and the room overlay re-attaches instead of floor-placing.

⚠ **`AdornableMixin` needed a capture pass of its own.** The container
slice never sees a fixture, so a stamped good on a wall was reported by
nobody: a room going dormant while its owner was offline took the lamp
with it. The mixin now walks `getFixtures()` and reports stamped ones to
`noteOwnedGood`, exactly as the container slice reports stamped contents.
Its slice is deliberately empty — fixtures are runtime-only and an
authored one is rebuilt from the row on every hydrate; the pass exists
for the REPORT.

### `_identityStampOf` peels, it does not unwrap once

The D17 identity split reads a hard-private slot to key the registry
index. One `ProxyApi.unwrap` of a proxy-of-a-proxy yields the inner
PROXY, which carries no private slot and throws — which turned a
deliberate `onCreate` failure into the wrong error on the unregister
path. It now peels until the slot is present, which is correct at any
wrapping depth.

## Props and cast — the two born-with designations (2026-09-01)

**Cast is CAST, never a room's content.** A `Behaved` NPC commutes between
persistable rooms — a hand's floor and the counter it consigns at — so each
room's capture caught it wherever it happened to stand, BOTH records could
carry it, and the next boot restored it twice: `expected singleton, found
2`, boot dead. Verified live in the farming build (2026-08-31); the
designation became **declared** the day after. A template authors its
born-with content in the theater vocabulary:

- **`props:`** — the set dressing (fixtures, stock, furniture). Ordinary
  content: captured into the host's record and written back; the record is
  authoritative after the first seed.
- **`cast:`** — the troupe (`Behaved` NPCs). Never captured, conserved
  live, re-seeded on restore.
- ⭐ **`costume:`** — what a cast member is **wearing** (`Wearable`
  garments), on the person rather than on the place. `CostumedMixin`, the
  same file and the same rail.

### ⭐ The entry shape (template inheritance, 2026-09-25)

Every entry in all four designation lists (`props`, `cast`, `costume`,
`adornments`) may carry **`as`** — its identity — and a `props:` entry
may carry **`count: N`**, which mints N clones from one line.

⭐⭐ **`as` is not a convenience; it is what makes these lists
inheritable at all.** They merge `by-entry` when a row `extends`
another, and without an entry identity the merge must choose between
appending the child's entries and replacing the parent's — each right
about half the time, and the wrong one silently doubles a jacket or
takes away a pair of shoes. See
[templates.md § Inheritance](./templates.md).

`count` is props-only: twelve limes are twelve limes, but twelve of a
person are twelve people, each of whom needs a name. It throws on
`cast:`/`costume:`, on a `Singleton` class, and on anything that is not
a whole number ≥ 1. Two entries sharing one `as` throw too.

The class is the check, not the designation: each applier resolves an
entry's template class and gates on `Mixins.Behaved` (or, for a costume,
`Mixins.Wearable`) **before** minting — a Behaved entry under `props:`, a
non-Behaved one under `cast:`, or a thing you can only carry under
`costume:` is an authoring error at hydrate, not a latent lifecycle bug.

> ⚠⚠ **`costume:` shipped outside this rail and it cost all three
> guarantees.** The envelope build added it as `wears: string[]` on `NPC`
> with a `onCreate` dressing step, which is `applyProps` with the
> check missing plus one slot occupation. So: a `wears:` entry that was
> not wearable **cloned, went into the person's hands, claimed no slot
> and said nothing** — the row promised a garment and the world got a
> carried rock; a mistyped path vanished into the per-garment `catch`,
> which matters now that the cold branch cares whether a person is
> dressed; and with no once-flag, a non-wearable entry was re-cloned on
> **every** go-live re-hydrate, because the idempotence it leaned on was
> slot-occupancy and that entry occupied none. Moved beside its siblings
> at review (2026-09-25).
>
> ⭐ **Why `costume` and not `wardrobe`:** `lib/slot/Wardrobe.ts` already
> means a *player's saved named outfits* (`wear formal` in one command).
> The theater distinction settles it — **wardrobe is the department and
> its rail of sets; a costume is what a given character wears in the
> show** — so the two words are doing different jobs, correctly.
Two touches carry the lifecycle:

- **Capture skips `Behaved` occupants** — the third skip in
  `ContainerMixin.captureSlice`'s single filter (beside `HasInteractive`
  and owner-persisted goods; the three must share one filter because the
  Container and Slotted slices read one content ordering). This keys on the
  MIXIN, not the authored list — a wandering NPC standing here at capture
  time is some other room's cast, and equally not our content. Capture is
  the only record writer, so no record can carry a cast entry (the old
  restore-side sniff was migration compat and is deleted).
- **`Persistable.reseedCast()`** — the establishing half: after a
  successful restore, `materializeImpl` walks the host's retained
  `_bornWithCast` (the `cast:` data the hydration hook keeps) and re-mints
  any entry with **zero live instances**, moving it in. Live cast is
  conserved — an instance standing anywhere (mid-commute at the counter)
  suppresses the re-mint. No class resolution: the declaration already
  said what is cast.

⭐ **A cast line that became a kept body is that body** (organism-sleep
finalize). The staging walk (`Template`'s props/cast applier) stamps each
persistable `cast:` clone with the line it was minted for
(`Persistable.setCastLine`, `<host handle>/<part>` — the keyed prop's own
key shape; transient, since an unkept body is re-minted by its line every
boot). A body that comes to keep itself (a stray that becomes a kept
animal, `Bonded.keepSelf`) mints its key under that line
(`cast:<line>#<uuid>`), so its pinned record says which line it stands in
for. At staging, a line skips only when a pinned record of the same scope
carries a key under it — a duplicate line, or the same row cast in another
place, still mints its own; the pinned set (`PersistableApi.pinned()`) is
read once per staging pass. *Why:* after a restart the pin roll stood the
named cat back up and the plaza's `cast:` cloned a fresh stray beside it.

The troupe's durable home is the authored `cast:` data, exactly like the
born-with seed; only its *liveness* is transient. Proven in
`lib/persistence/__tests__/CastReseed.test.ts` and the designation gate in
`lib/stuff/__tests__/Staged.test.ts`.

## Kept places (2026-10-17)

`PersistentLocale` keeps a place's floor, fire and fixtures
across a restart through `AdornableMixin`'s fixture slice;
`captureHostOf` walks fixture → host. See [cleanliness.md](./cleanliness.md).

## `saveMany` — many rows in one round trip (db-performance, 2026-11)

`PersistApi.saveMany(collection, writes)` writes a batch of rows of one
collection as ONE unordered `bulkWrite`. Each `BatchWrite` picks its form
by its own fields: **keyed** (`key: ['subject', 'scope']` — update the row
whose key fields match, inserting when none does; `insert: false` makes it
a partial update that writes nothing on a miss; `createdAt` only on
insert), **by `_id`**, or an **insert**. A `Document` makes its write with
`toBatchWrite({ key?, fields?, insert? })` — what `save()` prepares,
returned instead of sent (`fields` keeps only those and the key).

It obeys `save`'s rules and refuses where it cannot:

- ⚠ a collection with an around-save hook is **refused** with
  `BatchOnHookedCollectionError` before anything is sent — a hook may
  rewrite or veto a document, and a batch that skipped it silently would be
  the defect (`content` is the one hooked collection);
- the sandbox policy is one sentence for both (`writePolicy`): a `stamp`
  collection also confines a keyed filter to the circle, `shadow`/`skip`
  writes nothing;
- it runs inside the `(collection, save)` slot, so re-entry throws.

**The wrong tool** for a row whose `_id` the caller needs back (it returns
a count) and for a hooked collection. Its consumers: the frame drain
(record-layer.md), the three scoring passes (consumer.md,
renown.md), and the capture write (below).

## `storeReserveLevel` — a write with nothing loaded (mind build, 2026-12)

`PersistableApi.storeReserveLevel(scope, key, current)` is the one write to a record whose host is not loaded: it sets
the current level of one reserve entry, read-modify-write **inside** that record's write queue, so a capture landing
at the same moment keeps every other reserve. It throws when no record carries reserves and leaves a record that never
had the entry alone. Gated `FromMixin(Mixins.Equanimity)` with a `where`: the caller is a bodiless (`Incorporeal`)
citizen, the scope is its own person's identity path and the key is `equanimity` — a shade handing its meter back to
its stored body ([mind.md](./mind.md)), because a shade persists nothing and the body is not loaded. ⚠ A first
draft (`storeField`) took any mixin and field and replaced the whole map; the finalize audit narrowed it.

## Pitfalls

### An index the schema stopped declaring stays on a long-lived database
> **ap** · reach `local:persistence` · guard `judgment` · caught `after-merge` · live
> **Rule:** When a build removes an index from a schema doc (or from a derived loop), say so in its MR's deploy note; boot never drops an index it does not declare.

**Don't** assume deleting an index's declaration deletes the index: `createIndexes()` only creates and replaces
what is declared, and every worktree's database is dropped before its drives, so no test can see a stale one. Only
the live database keeps it — and a stale **unique** index fails inserts the current code expects to succeed.
**Do** name the removed index in the MR's deploy note (or reset the live database at deploy, pre-alpha). *Evidence:*
2026-12-11, the data-capacity deploy: the `{ kind, data.recipeId }` partial-unique from the derived loop the
documents path identity build deleted (2026-11) was still on `saxonberg_demo`; every recipe-shipping pack failed to
install (`E11000 … recipeId: null`) and the world never came up. A boot step that drops undeclared indexes is
#281.

### Read, modify and save one row from concurrent player acts with no lock
> **ap** · reach `local:persistence` · guard `judgment` · caught `review` · live
> **Rule:** When two player acts can read and rewrite the same Document row, change it in the row's own turn (`row.amend` / `inTurn`), never a bare read → await → save and never a queue of your own.

**Don't** load a row, await other work (another Api, another row's write), then `save()` the whole row: the last
save wins and the other act's change is silently lost, or two acts both see the old state and both write a
consequence. **Do** change it in the row's own turn, `row.amend((fresh) => …)` or `row.inTurn(…)`, and a saved
document in its keeper's (`DocumentApi.keptTurns(kind).run(path, …)`); or use an atomic keyed write (`saveMany` with
a key) for append-shaped rows. ⛔ Never a queue of your own on a logic singleton: a reload starts a second one beside
the first, and a writer who does not know it writes round it (`lint:turns`). Closing something twice must be a no-op that returns what the first close recorded.

*Evidence:* court !774's finalize audit: a plea racing a verdict wrote two court rows on one act; a contest racing
a verdict left the jury's vote open forever; two closes of a vote overwrote its totals with zeros, and a ballot
cast as the vote closed was counted while the voter was told it was not. Fixed with a court-wide lock and a
per-vote lock (`9ec680cd1a`), which are the kept documents' own turns since sweep-2. Seven writes to a contract's
row were lost the same way, and two of them paid twice (sweep-2 D198).

## A record has a size

A retirement (`PersistableApi.retire`) measures the records it took and refuses,
**before** the destruct, one past 4 MB: the host still stands, and the refusal is
told once. What a person grows on their own body is bounded where it is written —
client state (64 K characters a value), aliases, settings and variables (4,000
characters; 500 aliases), contacts (2,000), notify rules (200), a calendar (500) —
so a full record is a fault, never a tool.

## History — the persistence model (2026-11-24)

`origin/master..HEAD` on `build/persistence-model` (MR !654). The spine
stopped keeping things anywhere but in their container. Retired: the
estate's goods half (`EstateSlice`, `EstateEntry`, the owner-persisted
skip in the container, slotted and adornable slices, `noteOwnedGood` and
its flush, the room overlay, `captureDetached`/`restoreDetached`,
`wornOwned`); the promoted tier (naming captures nothing); the own records
of `Plant`, `Field`, `StorageNode`, `IceSheet`, `HoldingBuilding`, the
kernel `Building`, `HullBook` and the business (`PersistentBusiness` →
`Company`); and the `PersistentWell`, `PersistentWaterStore`,
`PersistentAquifer`, `PersistentConduit` and `PersistentGate` twins. Added:
`Container.isKept`, the part-name key, riders, `PersistedRecord.pinned`,
the batch writer and the refused-save report, `records:sizes`, and
invariant 15. See § *Who keeps what* above and
[furnishing.md](./furnishing.md) § History.
