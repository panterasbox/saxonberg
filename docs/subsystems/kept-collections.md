# Kept collections

⭐ **A narrow answer about the world is KEPT as the world changes, never rebuilt
by walking the world when somebody asks.** The owner, 2026-12-24: *"if there's
collections of stuff or data structures we iterate over … whenever they're
needed, we should just be tracking such collections as objects are created and
destroyed or mutated and everything needs to report to some caching layer that's
maintaining these collections."*

This is that layer: `KeptApi` (`packages/server/src/mud/api/kept.ts`). It was
built by sweep-2 (W1); the keepers that move the census's hot scans onto it land
in the waves after.

⚠ **Not `DocumentApi.fileKept` / `listKept` / `findKept`.** Those mean *a
document a kind's keeper files* (a hire, a bill). A **keeper** here is a
collection this layer maintains, declared by the class that answers the read.

## The rule a keeper tells

Every keeper is one story: **the object whose state changes holds the answer,
and the event that changes it keeps it current** (review questions P34–P36).
`lint:set-scans` refuses a new whole-set read; this layer is where the answer
goes instead.

## A declaration

A class that answers a narrow read declares it once, as a `static readonly`
`KeptDeclaration` on itself (the precedent: `static fieldMeta`,
`static subscribableFields` — a declared static the framework reads), and reads
it through `KeptApi`:

```ts
static readonly ONLINE: KeptDeclaration<Stuff> = {
  name: 'player.online',                // unique, dotted by owner
  storage: 'index',                     // 'index' | 'values'
  feed: {
    kind: 'derived',                    // 'derived' | 'written' | 'rows'
    from: Mixins.Player,                // every member composes it
    reads: ['HasInteractiveMixin.interactives', 'NamedMixin.name'],
    keysOf: (body) => …,                // sync, the member's own state only
  },
  lifetime: 'live',                     // 'live' | 'relation'
  rebuild: () => …,                     // the one sanctioned full walk
  readers: SecurityPolicies.…,          // who may read (a sync policy about who is calling)
  writers: SecurityPolicies.…,          // who may set/drop (written only)
};
```

### Whose a keeper is

⭐⭐ **A keeper belongs to the class that declares it** (sweep-2 D207). The first
version asked the declaration in the CALLER's hand who may read, and found the
keeper by its name: an object with the name `banking.accounts` and `readers` that
say yes opened every account, and its `writers` raised a balance.

- **Only the declaring class may present a declaration first.** The registry looks
  for the very object among the statics of the class the caller is an instance of
  (or one it extends), and files the keeper under **that class's module id** and the
  name. Module ids are the loader's stamp, what `FromModule` reads; nothing in the
  declaration says whose it is. So a name is nobody's to take first, and two modules
  with one name keep two collections. ⚠ Another class may read a keeper its owner's
  `readers` admit, but only once the owner has presented it: **the class that declares
  a keeper reads it**, and others ask that class (`SubjectCatalogue.listedAt`).
- **Every read and write is judged by the declaration as enrolled**: a frozen copy
  taken then. What the caller presents is only looked up.
- **Only the kernel's classes (`/platform`, `/lib`, `/api`) and a shipped pack's may
  keep anything.** A derived keeper hears of every member in the world, which is
  `RegistryWideReaders`' reach, not an author's to take.
- **A pack's `rebuild` and `keysOf` run as the pack's class**, so they reach what the
  pack reaches. A kernel declaration's run as the layer, which is what lets its rebuild
  walk the registry.
- **A hot reload of the owner** presents a fresh object from a fresh class with the same
  module id: the keeper is re-pointed at it, its storage kept. A call of the old class
  still running reads on. A reload that changes the storage, the feed's kind or the
  lifetime is refused until a reboot.
- **`eval` does not bind `KeptApi`.** The gates above would refuse it anyway.

### Storage — two shapes, value classes, no world knowledge

| storage | class | answers |
|---|---|---|
| `index` | `lib/collections/KeptIndex` | members under keys, with the reverse map (a set is one key, `''`; a count is a bucket's size) |
| `values` | `lib/persistence/WarmedIndex` (reused) | one value per key, replaced atomically |

⭐ **Names are not a keeper either.** What a player names a thing out of is a
`NameIndex` (`lib/collections/NameIndex`) its catalogue holds: members by the
letters their words begin with, handed to `GrammarApi.nameAmong`
([mql.md](./mql.md)).

⭐ **A schedule is not a keeper** (sweep-2 K12, K13). What is due next is a
heap — `lib/collections/KeptDeadlines`: `earliest`, `due(now)`, which walks
only what is due — and the registry that owns the entries holds it itself:
`WorldClockRegistry` its schedules, `CardRegistry` when each feed next needs
the sweep, `ReactionRegistry` when each act is forgotten. The entries are that
registry's own (a callback, a socket's cards), nobody else asks, and one
method writes each deadline. Through this layer's three gated tiers every arm
and every fire would cost more than the walk it replaced, and the world's
clock would stand on a second singleton. The heap keeps no order among equal
deadlines: an owner whose order matters sorts by its own (the clock's is the
order of registration).

### Feed — how a keeper hears a change

- **`derived`** — members are live `Stuff` composing `from`. The layer asks
  `keysOf(member)` again whenever it is told the member changed (an empty list:
  not a member). `keysOf` is synchronous, reads only the member's own state (or
  another keeper), and runs across the circle boundary
  (`SecurityApi.projectAcross`, D7), so a wire body in a circle still counts.
  Only an `index` can be derived.
- **`written`** — the act that changes the relation writes the entry
  (`KeptApi.set` / `drop`). For relations between identities, and registries
  that own non-`Stuff` entries: it holds paths, ids and numbers, and refuses a live
  object, which nothing would take out when it unloads (a `derived` keeper's). ⚠ **The act changes its source of truth
  first**: a keeper that has not been built yet ignores the write, because its
  first read rebuilds from that source.
- **`rows`** — derived from content: `under` names path prefixes, and a **template
  row** written or deleted under one marks the keeper cold; its next read rebuilds. `within` names a **branch under any root**
  (`'/idea/grid'`): a write whose path holds that run of segments anywhere
  stales it — a roster found by path infix is kept without a list of roots
  (each run of a written path's segments is one keyed read; a path is a
  handful). `under: ['/']` hears every row (the identifiable kinds, which may
  sit under any root). `kinds` names document KINDS (`['subject']`): a stored
  document of one written, deleted, installed or wiped stales it wherever it
  lies. ⭐ That is the only way a DOCUMENT is heard (sweep-2 D215): an install knows
  the kind it changed and not always a path, and a keeper under `/` that heard
  documents went cold at every step of every player's map.

### Lifetime — eviction is not death (D6)

- **`live`** — members are loaded objects; a member that unregisters leaves.
  That is what such a keeper means: *loaded* things.
- **`relation`** — members are identity paths (`getIdentityPath()`), and an
  unregister of a **dormant** member is not a change. Dormant is
  `PersistableMixin.hasStandingRecord()`: persistable, and its record stands (it
  persists, or it has been keyed to a record — an evicted body reverting to its
  record still has one). A container's teardown asks the same predicate to
  decide whether its contents go with it (`Container.ts`). A guest — never keyed,
  not persisting — is not dormant: its unload is its end.

## Reads, writes and reports

| `KeptApi` | gate | what |
|---|---|---|
| `members(decl, key = '')`, `countOf`, `has` | `decl.readers` | an index's bucket — a live, read-only view |
| `value(decl, key)` | `decl.readers` | a values keeper |
| `ready(decl)` | `decl.readers` | settle an asynchronous rebuild |
| `settled(decl, key)` | `decl.readers` | a values keeper's value once it stands: `ready` and `value` as one read, for an answer that may never be stale (who holds a seat) |
| `set(decl, member, keys \| value)`, `drop(decl, member)` | `decl.writers` (absent → nobody) | a written keeper |
| `touch(member)` | the member itself, `StuffApi`, `TemplateLogic` | ⭐ re-evaluate this member |
| `forget(member, dormant)` | `StuffApi` | this member unregistered |
| `rowWritten(path)` | `DomainHook` | a template row at `path` changed |
| `kindWritten(kind)` | `DocumentLogic`, `RecordLogic` (the nightly wipe, which takes documents past their store), `PackLogic` (an install) | a document of `kind` changed, wherever it lies |
| `recordsTaken()` | `RecordLogic` (the wipe) | nobody unloaded has a standing record: the derived relations are worked out from the world again |
| `auditNamed(name)` | `TestHarnessLogic` | recount one keeper against a fresh rebuild (the soak's route); two of one name is an error |

The readers and writers are the ENROLLED declaration's own policies, asked by the
layer of the caller the Api's gate saw (§ Whose a keeper is). They are policies about
who is calling (`FromModule`, `FromClass`); one that reads the call stack
(`FromTemplateMethod`) answers no.

⭐ **A cold read rebuilds; it never answers empty** (P3). A keeper whose
`rebuild` is asynchronous cannot stand for a synchronous read: that read throws
until `await KeptApi.ready(decl)` has settled it. Writes and reports heard while
an asynchronous rebuild runs are held and replayed once it lands. ⭐ A **row**
written while a `rows` keeper's rebuild reads makes what it brings back stale at
once (sweep-2 W10): `ready` and `settled` go round again. Before that, a seating
filed in the middle of a rebuild was lost until the next election. ⚠ Six rounds at
most (D215): under rows that land faster than they are read, `settled` hands over the
last read, which began after it was asked, and the keeper stays cold for the next.
⭐ An asynchronous keeper's value is read with `settled`, never `ready` then `value`: a
row written between the two makes `value` throw.

⭐ **What the nightly wipe tells.** The accounts are read again (`BankingApi.rewarm`),
the titles and leases (`ParcelApi.rebuildCoverageIndex`, before the packs' titles are
granted again), the roll (`StandingApi.refoldLedger`), the seats and the subjects (their
kinds), the rosters (`recordsTaken`). The moderation record is not wiped; every other
keeper is of the loaded world or of content.

### The funnels — the closed list of callers

| change | funnel | call |
|---|---|---|
| created | the tail of every create path in `api/stuff.ts` (`#registerAndInit` for `clone`/`create`/`singleton`, `createSync`, `singletonSync` once its path is stamped) — after `onCreate`, never at `register` (fields are still defaults there) | `touch` |
| restored | `PersistableLogic.restoreRecordOnce` after `onRestored` (the host reports as itself — a nested restore runs under its enclosing record's principal); `TemplateLogic.restoreFromTemplate` (go-live) — the applier bypasses setters | `touch` |
| unregistered | `StuffApi.unregister` (destroy, and a failed create's rollback) | `forget(obj, dormant)` |
| moved | `ContainableMixin.setContainer` — `move` and `placeDirect` both end in it | `touch(this)` |
| a declared field changed | **every method that writes a field some `derived` declaration `reads`** | `touch(this)` — **enforced by `lint:set-scans`' D5 half** |
| a relation changed | the act | `set` / `drop` |
| content changed | `DomainHook` (every template row save and delete — the real chokepoint, including the pack installer); `DocumentLogic`'s one save and its four deletes | `rowWritten(path)`; `kindWritten(kind)` |

⚠ **Called directly, never through `EventApi`** (D4): an event lands on a
microtask, and a read later in the same turn would be stale.

⚠ `KeptLogic`'s method is `report`, not `touch`: `Stuff.touch()` is residency's
recency mark, which every proxied dispatch calls on its target — a logic method
named `touch` overrode it and was called with no member on every call into the
logic (found at W1).

## The tiers (the `AccessApi` shape, P19)

`KeptApi` (non-HMR) → `KeptLogic` at `/platform/idea/api/kept`
(stateless: decides which keepers a change reaches, a member's keys, when a cold
keeper rebuilds, and whether a caller may) → `KeptRegistry` at `/platform/idea/registry/KeptRegistry` (every
keeper's storage and state, whose it is, and two lookups, each read by its key and never
enumerated: mixin name → the derived keepers drawing from it, cached per class; a
path prefix → the rows keepers under it).

- **A new registry retires the old one's marks**, destructed or not: a
  registry dropped without its teardown (a test world's `StuffApi.clearAll`)
  left a class marked quiet by epochs nobody would flip, and every later
  registry's keepers went unfed by that class (found by sweep-2 W3). The
  registry's constructor stales the epochs of the one standing before it.
- **Hot reload (D3).** `dest` on the logic keeps every keeper (the state is on
  the registry); the owner of a declaration presents a fresh declaration object
  after its own reload and the registry re-points the keeper at it, storage
  kept. A reload of the registry starts empty; each keeper rebuilds on its next
  read, and the funnels feed the new registry from then on.
  ⭐ **Refused once any keeper has been read from the records** (D107): a
  synchronous read of one throws until its rows come back, and the balance a
  purchase is checked against is such a read. A change to the registry itself
  waits for a reboot. A cold synchronous read that starts a rebuild and cannot
  wait for it logs that rebuild's failure; the next read starts another.
- **Lazy enrollment (P7).** A keeper enrolls on its first presentation (a read
  or a write) — no boot entry. A derived keeper is not fed until it is enrolled;
  its first read rebuilds anyway.
- **The rebuild runs as `KeptLogic.rebuild`** (which works the entries into fresh
  storage), so a rebuild that walks the registry can be admitted by name — the
  `RegistryWideReaders` pair `('/platform/idea/api/kept', 'rebuild')` lands with
  the first shipped declaration that needs it — and `lint:set-scans` passes a
  walk that sits inside a declaration's `rebuild`.
- **`StuffApi` reaches the layer through a wiring seam.** `api/stuff` loads
  inside `lib/stuff/Stuff`'s own definition, so it cannot import `KeptApi`
  (which reaches `Idea`); `BootstrapManager.installFrameworkWiring()` hands it
  over (`StuffApi._registerKeptFunnel`, first wins), as it hands `Stuff` its
  recognition face.

## Audit

`KeptApi.auditNamed(name)` (a test world's harness only) rebuilds one keeper fresh
and compares: `{ kept, recounted, missing (≤ 20, named), extra (a count), reads }`.
Per keeper, not "every keeper": a list of every keeper would be the registry
enumerating itself. `packages/wire/tests/sweep-2.soak.dirty.wire.test.ts` lives a week
and then names every shipped keeper (`POST /auth/test-recount { keepers }` →
`auditNamed`), so ⚠ **a new keeper is a line in that file's `KEEPERS`**. The route
also counts what a leak would show in: schedules, feeds of cards, event subscriptions.

## The cost — and the mark that keeps it to one lookup

The funnel is on every create, every restore, every unregister and every move,
and for nearly every object the answer is "nothing to do". Asked through the
tiers, that answer cost a gated static and two proxied dispatches — measured at
W1, interleaved in one process: **+10.7 µs per `ContainmentApi.move` (+12 %),
+30.7 µs per sync create-and-destroy (+37 %)**, with nothing declared at all.

So whether a class's members feed anything is memoized **on the class**
(`lib/collections/KeptMark`): `KeptRegistry` writes a `KeptMark` under the
`KEPT_MARK` symbol when it works a class out (`drawsOn`, and nowhere else), and the hot call sites read it **before any gate**:

```ts
const ctor = obj.constructor;
if (!(ctor as KeptMarked)[KEPT_MARK]?.quietFor(ctor)) KeptApi.touch(obj);
```

- **Own property only.** Statics inherit through the class chain; `quietFor(ctor)`
  answers only for the class the mark was written on.
- **Valid by epoch, never by search.** The registry's epoch flips when a `derived`
  declaration enrolls or is replaced (a class may now feed it) and when the registry
  is destructed. A stale or absent mark is never a "no": the report goes the full way
  and a fresh mark is written.
- `KeptApi.touch` / `forget` ask the same mark themselves, for the rarer funnels
  that call them directly (the restore, the go-live, a member reporting itself).

With the mark, the same bench reads within the box's noise floor (±6 %; nothing
under 10 % is real): move +3.4 % / +4.1 %, create −4.2 % / +6.1 %, sync create
−2.1 % / +7.1 % over two runs. The numbers and method are in the sweep-2 plan's
*Drive record § W1 cost*.

## Guards

- `lint:set-scans` — a whole-set read passes only inside a declaration's
  `rebuild` or with an allowlist line, and `KeptApi.members(X)` with no key is
  one: the whole of a keeper costs what the scan it replaced cost. And (D5)
  every writer of a field a derived declaration reads calls
  `KeptApi.touch(this)` AFTER the write and on every road the write is on, in
  the class or in one that stands on it. No allowlist for the D5 half.
- `lint:logic-state` (G8) — no state on a logic singleton or an Api: the
  storage is on `KeptRegistry` because of it.

## The keepers that ship

Each tells the layer's one story; copy the one nearest your read.

| keeper | declared on | storage · feed | kept by |
|---|---|---|---|
| `parcel.extents`, `parcel.institutions` | `ParcelRegistry` | index · written | the title acts, after each row's save (W2) |
| `attendant.leased` | `AttendantLogic` | index · derived from `AttendantMixin` · live | the point's own queue and lease writes (`touch`) — the sweep reads `''`, a disconnect `cust:<identity>` (W3) |
| `player.body` | `PlayerLogic` | index · derived from `PlayerMixin` · live | the slot: `registerAvatar` / `unregisterAvatar` (create, death, return, destruct) set it on the body — keys `''`, `p:<player>`, `u:<account>` (W7) |
| ⭐ `player.online` | `PlayerLogic` | index · derived from `PlayerMixin` · live | a connection taken or dropped, the slot swapped, parked or unparked, a circle body's line (`noticePlayerElsewhere`), a rename, the session's first save — keys `''`, `name:<lower>`, `unrecorded` (W7, W10) |
| `place.occupied` | `ConnectionLogic` | index · derived from `PlayerMixin` · live | the body's move and its connections — `here`, `away`, each also with `:<place id>` (W7) |
| `stream.hosts` | `StreamLogic` | index · derived from `BroadcastMixin` · live | the stream's own phase and program changes, and its restore — `''`, `up`, `air`, `program` (W7) |
| `banking.accounts`, `banking.accountsByOwner` | `BankingLogic` | values + index · written | every account row's save, and an escrow's close; the nightly wipe reads the rows again (W9) |
| `banking.branches` | `BankingLogic` | index · derived from `BankMixin` · live | a counter standing up, going, or changing whose it is (W9) |
| `employment.businesses` | `EmploymentLogic` | index · derived from `BusinessMixin` · live | a house standing up, going or re-pointed — `''`, `loc:`, `prop:`, `headed` (W9) |
| ⭐ `employment.roster` | `EmploymentLogic` | index · derived from `EmployedMixin` · **relation** | every write of a worker's records — `<org>`, `<org>#<position>` (W9) |
| `employment.organizations` | `EmploymentLogic` | index · derived from `OrganizationMixin` · live | a name, a roster, an arrival, a going — `w:<first letters>`, `p:<last segment>`, `hand:<person its roster names>` (W9, W10) |
| ⭐ `floor.seatHolder` | `FloorLogic` | values · rows `kinds: ['election']` | any election filed, filed again, struck or wiped — a house's elections folder → its holder, its latest election, its latest decided one (W10) |
| `standing.roll` | `StandingLogic` | index · written · **relation** | every line written, an account's holders re-answered, a refold, a stage — a ledger holder under `<stock>` and `<stock>\|<who it answers to>`; it says who to weigh, never what they weigh (W10) |
| ⭐ `subject.byHome` | `SubjectCatalogue` (`listedAt`) | values · rows `kinds: ['subject']` | any subject filed, struck, installed or wiped — the subjects under each home, on nobody's ground, and all; it says where to look, and the read rule is asked of each one (W10) |
| `moderation.open` | `ModerationLogic` | index · written · **relation** | the record's one writer: a report or a flag opens an entry under every node that covers it, the act or the resolution that refers to it closes it (W10) |
| `recipes.byCapability`, `recipes.byInput` | `RecipeCatalogue` | index · written | the catalogue's load, which every recipe written, installed or struck runs again (W9) |
| `magic.decoyKinds` | `MagicLogic` | values · rows `under: ['/']` | any row write; the cursed identify picks by the item's seed (W3) |
| `energy.gridRows` | `GridCatalogue` (energy pack) | values · rows `within: ['/idea/grid']` | a feeder or utility row written; the catalogue recompiles when the kept rows are a new value, serving the old grid until it lands (W3) |
| `water.drainageRows` | `WatercourseCatalogue` (water pack) | values · rows under the watercourse and locality prefixes | the same, for the drainage (W3) |

⭐ **When an answer rests on another object** (a parked body is online while the
body its player wears elsewhere is connected), the rule reads across, and
whoever changes the other object tells this one, which reports itself. The act
that knows both does the telling; the layer has no "also re-ask" of its own.

⚠ A thing still being made (a constructor, a factory setting its fields) may
report itself: `touch` answers nothing for what is not registered, and the
create funnel reports it once it is.

⭐ **A `relation` member is an IDENTITY, and sits where its live bodies say,
together** (W9): the unstamped clones of one row share its path, and one of them
quitting or unloading is not the other's. It goes with the last body that
answers to it — unless that body's record stands, when it stays. ⚠ So an audit
of a `relation` keeper may count `extra`: somebody unloaded whose record stands
is held and cannot be recounted from the loaded world.

⚠ **A fixture reports itself too**: `makeStuff` / `makeStuffAtPath` end in the
create funnel's report, as every `StuffApi` create does. A field set on it
afterwards is heard only through its setter.

⚠ In a keeper's test compare **ids, never the live objects**: a failing
assertion over a connected body prints the world around it.

⭐ A `rows` keeper whose value is the rows themselves (the grid, the
drainage) lets the catalogue keep its own compiled form — which also holds
live runtime state (a source's readings) that is no keeper's business — and
know it is stale by **identity**: a rebuild is a fresh value.

