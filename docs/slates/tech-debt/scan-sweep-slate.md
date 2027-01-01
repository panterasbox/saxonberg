# Scan sweep — load on use, ask the scope that holds the answer, never the world

> **Status: PARTIAL** — built as MR !362 (2026-10-15; the plan and
> requirements retired at merge, their history in git). Shipped: the
> identity axis (`identity:constituent | relation | kind | provenance`,
> constituents loading with their holder); `lint:boot-entries` (128 → 83)
> and `lint:template-scans` (43 → 39, every one reasoned); employment,
> structures, institutions and fixtures reached through the location
> graph's derived ATTACHMENTS (`stands:` was built and retired in review —
> a hand-authored reverse copy); organizations resolved at the act;
> water, species and the typed-word dictionaries loaded on use;
> `container:` made runtime-only and producers' stocks naming their lines
> (review round 2); `lint:get-or-create` widened to every pre-check form.
> **Left:** ~~the fourteen sync-read catalogues still booted~~ (done —
> !560 and load-on-use round two, MR !575) · where
> singleton-ness lives · AC 7 (log back in to a keyed room after a
> restart) merged unverified · unstaged content · vessel lines count by
> template · six drives red on master too — see § What remains.
> **Size:** the first two are each a build; the rest are tails.

*Opened from the maritime review, on the user's ask: "we should do a
survey of anything else that's doing registries or full scans of things
for stupid reasons."*


## What remains (after MR !362)

- ~~⚠ **Fourteen catalogues still booted under the READER RULE**~~ —
  ✅ **done.** Documents path identity (!560) took Topic, Recipe,
  Archetype, Spell, Discipline, Placement, Corpo and Government off the
  boot; load-on-use round two (MR !575, 2026-11-11) took the other six —
  Material, Biome (deleted), Condition, AddressRegistry,
  MaturationProfile, FractionSchedule. The sync readers were not made
  async; each row is made resident before its reader runs (holder,
  relation, act, restore door — [race.md](../../subsystems/race.md),
  [document-store.md](../../subsystems/document-store.md) § Resident by
  construction). ⚠ Still on `peek`: fields that mix material and thing
  rows (`Species.production[].yieldRow`, `Comminuting.products`,
  `Deposit.stratigraphy`) — their material halves want a split field.
- ⚠⚠ **Where singleton-ness lives** — competing authorities:
  `SingletonMixin` on the class, `StuffApi.singleton()` chosen by the
  caller, `singletonOrClone`; and one class backs both unique rows (the
  general store's counter) and kinds (the receiving bench in every
  venue). `singleton(counter)` on a cold world mints a counter its shop
  then clones again; the price-index basket is safe only because both
  basket shops are booted. `EmploymentLogic.startWorkForHiredNpc`'s
  `singletonOrClone(operatingLocations[0])` clones a counter every call
  (dormant: no business that sets `startsShiftOnHire` names a counter
  first); `ContractLogic.resolveDestination` clones a stray shared
  fixture when none is live. A `NavigationApi.loadPlaced` was rejected
  as a second minting path — the answer belongs to StuffApi and the
  mixins.
- ⚠ **AC 7 never run** — logging back in to a keyed dorm room after a
  restart (the warren's admit now goes through the graph's institution
  attachments; `restorePlacement` now calls `singleton()`). Needs a
  Katie-provisioned unit and a manual restart; the wire harness cannot
  restart. Merged UNVERIFIED by the user's decision.
- **Unstaged content** — the census spawn sweep places nothing (a mint
  stays in null) and nothing logs orphaned content; deferred to the
  foraging / hunting design.
- **A vessel line counts by template, not state** — `Stock.onHand`
  counts by template path where the sweep counted census keys, so a
  keg filled ON the brewing stock holds its line's par until the hand
  consigns it.
- **Drives red on master as well** (baselined during the build):
  economic-bootstrap, apiculture (lantern / `put super` / `rob`),
  injury (`rinse`, the dark meadow), fishing (`reserve issue`),
  reachability (`lock north`), instrumentation (the bench). Each wants
  its owning trade.

---

## The rule, and the precedent

**A question has a scope that holds the answer. Ask it.** *Which craft
am I aboard* is the structure catalogue's keyed walk up the room's path;
*what can I see at sea* is that sea's own list; *which business operates
here* is the business index. Reading every object of a kind and
filtering is the shape to remove — not because it is always slow (a
mixin bucket read is cheap while the bucket is small) but because the
cost then grows with the WORLD rather than with the question, and
because a slice of the world is a thing somebody has to be allowed to be
handed (`lint:world-scan`'s header says it plainly).

⭐ The maritime build is the worked precedent (MR !358, B-89/B-90): the
horizon and the weather lean stopped reading every resident `Voyaging`
object; the expanse answers what is on it (`sightables()`); the
boarding exit walks berth → ship → sea → that sea's nodes, once; and
two `RegistryWideReaders` entries were deleted. ⚠ Its first fix — a
`StructureCatalogue` with a keyed index — was itself a content index,
and the 2026-10-14 review removed it: a zone NAMES its structures and
loads them with itself, and what a place can see loads with the place.
⭐ The stronger rule this sweep should hold every fix to: **content
loads when a player's act forces it, by following authored references
— never by search, and never at boot unless the reason is written
down.**

## Build order — the ten defects

Ordered by how often each runs; the first three are per command.

1. ✅ **Fixed (sweep-2 W9)** — `employment.businesses`, kept by the houses themselves. *Was:* **The help-wanted sign re-enumerates every business on every
   `look`.** `EmploymentLogic.businessByKey`
   (`platform/idea/api/EmploymentLogic.ts:1484`) treats a MISS as a stale
   memo: it drops the cache and re-reads every business
   (`allBusinesses`). Most rooms have no business, so a miss is the
   ordinary answer, and `LookController.ts:315` (`noticesAt`) asks it
   for the room and each fixture on every look. The same path serves
   `apply`, `wallet` (`WalletController.ts:154`), `order`
   (`OrderController.ts:452`), the access check
   (`AccessRegistry.ts:198`) and `donate` (trade-medicine). ⭐ Fix: the
   location index is maintained on write (a business standing up or
   going away updates it), so *no business here* is an answer, never a
   reason to rescan.
2. ✅ **Fixed on `fix/maritime-lazy` (2026-10-14)** — it now asks the
   seas the traveler's place can see (its `horizon`), each by its own
   nodes. *Was:* **`journey` reads every expanse node in the world** to recognize a
   sea name: `JourneyController.seaNodeNamed`
   (`transport/source/idea/cmd/movement/JourneyController.ts:360`) calls
   `Template.findByClass('/platform/idea/ExpanseNode')` — every node row,
   plus every `extends` row (item 10) — per unrecognized destination.
   The sea already answers by name (`Expanse.nodeByKeyword`); the
   traveler's place says which sea (`ExpanseApi`).
3. *(Open; sweep-5 on `set-scans-allowlist.txt`.)* **A mind-driven screen tries every display in the world.**
   `CommandController.resolveScreen` (`lib/command/CommandController.ts:90`),
   for an actor with an implant, takes `findByMixin('DisplayMixin')` and
   awaits `mayDrive` on each (the house-shop verbs). The displays a mind
   can drive are the ones PAIRED to the actor — the actor's own records
   should answer, and `mayDrive` should run over that handful.
4. ✅ **Fixed (sweep-2 W9)** — `banking.branches`. *Was:* **`branchOf` rescans on a miss.** `BankingLogic.findBranchOf`
   (`BankingLogic.ts:315`) memoizes a hit but not a miss, so validating a
   custodian that has no live branch rereads the `BankMixin` bucket every
   time, on a money path. A negative entry, dropped when a branch stands
   up, closes it.
5. ✅ **Fixed (sweep-2 W10)** — asked of the person's own records and rosters. *Was:* **`requiresPublisher` reads every publisher.**
   `PressLogic.holdsAnyPublishingPositionImpl` (`PressLogic.ts:171`) walks
   the `PublisherMixin` bucket per validation. Whether the principal holds
   a publishing position is a question about THEIR employments.
6. ✅ **Fixed (sweep-2 W3)** — `attendant.leased`, by customer. *Was:* **A disconnect walks every attendant point.**
   `AttendantLogic.onPlayerDisconnected` (`AttendantLogic.ts:97`) calls
   `allPoints()` to drop one customer. The points that hold a lease or a
   queue place for that player are few; a customer → points index
   (maintained by lease and queue writes) answers directly. (The idle
   sweep's walk of every point is legitimate — it IS a sweep.)
7. **Residency's spawn sweep walks the whole registry** for
   `Circulating` objects (`ResidencyLogic.ts:458`, `getAllObjects()`)
   where the mixin bucket already holds exactly those.
8. **An MQL path atom with no live clone walks every object.**
   `StuffApi.findTemplatesByPath` (`api/stuff.ts:1637`, reached from
   `api/mql/resolver.ts:388`) is an O(N) walk of `byId` matching `path`,
   ungated. The registry's template-path index, or `Template.findByPath`,
   answers a non-glob path directly.
9. **The wiki's composition page reads the whole template table.**
   `lib/wiki/components/composition.ts:403` —
   `Template.findDescendants('/')` per render. It wants the class →
   rows index the composition question is actually about.
10. ⚠ **The hidden cost under the template finders.**
    `Template.findByClass` and `findWhereDataHas`
    (`lib/stuff/Template.ts:492,561`) union every row carrying `extends`,
    materialized, on EVERY call (`#inheritedMatches`). Its docstring says
    *"one extra query, at boot-warm time"* — true of the catalogues, not
    of the ~18 callers, some of which run at runtime (item 2). Either the
    `extends` set is memoized per process and dropped on a template write,
    or runtime callers are moved to an index.

## Legitimately global — NOT defects

Recorded so the sweep does not chase them: the shutdown capture
(`captureAtShutdown`), the census and the eviction / reset sweeps
(engine self-maintenance over raw targets, deliberately not MQL),
street lighting once a night (`settleStreetLighting`), the presence
fan-outs over ONLINE players, boot warms, and the wizard tools.

## The gate

`lint:world-scan` already refuses bespoke `getAllObjects()` loops and
stray `world:` queries; the sanctioned registry-wide read is
`StuffApi.findByMixin` from a `(template, method)` pair named in
`RegistryWideReaders` (`api/stuff.ts:88`). ⭐ **Done (sweep-2):**
`lint:world-scan` holds the pair count (`REGISTRY_WIDE_READERS_CEILING`, 8), so
it may fall and never rise; item 3 removes one more. `lint:set-scans` reads
every other whole-set walk ([lint-family.md](../../lint-family.md) § The sweep-2 gates). ⚠ The Template finders (item 10) and
`findTemplatesByPath` (item 8) sit outside that list entirely; whether
they want a census of their own runtime callers is the plan's question.

## ⭐⭐⭐ Part 2 — load on use: the catalogue and boot audit (2026-10-14)

### The doctrine, in the user's words

> *"if a Location isn't loaded into memory, it simply doesn't exist to the
> player until something the player does forces it to load. and the set
> of 'something the player does' should be known and visible to the
> player, e.g. 'looking/moving through an exit loads the next room'. … the
> room doesn't load until the point at which the game would have to
> reject the command entirely … if you wanted say, a zone, to eagerly
> load some or all of its internal structures that could make sense …
> I'm inclined to reject anything eager on principle."*

So: **content loads when a player's act forces it, by following AUTHORED
REFERENCES from what is already loaded — never by searching the template
table, and never at boot unless the reason is written down and holds.**
The location graph (`LocationGraphRegistry`) is the one sanctioned index.
A zone loading its own insides is allowed; that is what `structures:` and
a sea compiling its nodes now are.

**Two rulings (user, 2026-10-14):**
1. ✅ **A dictionary looked up by a word the player TYPES** (`cast
   firebolt`, `measure depth`, `help <concept>`) is an acceptable index —
   the command table's shape — **provided it is built lazily** on first
   use, never booted.
2. ✅ **Unobserved simulation reconciles when the place next loads**
   (stock refilling, wages, roster ticks, a voyage) — the house
   reconcile-on-read pattern. Only the engine's own wardens (machinery
   that arms timers, not content) stay booted.

### ⭐⭐ The finding: references point the WRONG WAY

Nearly every catalogue and nearly every eager boot exists because a
question is asked in the direction OPPOSITE to the reference the content
authors. With the reference pointing away from the asker there are only
two answers — scan for it, or keep everything resident so a synchronous
read finds it — and the catalogues are the first and the boot entries the
second.

| question the code asks | reference the content authors |
|---|---|
| which business operates this room? | business → rooms (`operatingLocations`, 61 rows) |
| which products belong at this counter / region? | product → container (`container:`); zone `stocks:` names KEYS |
| what discharges upstream of this reach? | work → reach (`reachRef:`) |
| what species can this water hold? | sea band → species (`stock:`), otherwise derived by habitat over every species |
| which institution owns this keyed room? | institution → extent (`parentExtent`) |
| ~~which structure is this room in?~~ | ✅ flipped: the zone names its structures (`structures:`, 2026-10-14) |

⭐ **Flip the reference so the PLACE names what is in it** — as a room's
`props:` already do and a zone's `structures:` now do — and loading the
place loads its contents: the scan and the boot go together.

### The inventory

**Template-table scans (~25).**
- **World content found by search** — the real violations:
  - `EmploymentLogic.buildOperatorIndex` reads the **whole table**
    (`findDescendants('/')`, `EmploymentLogic.ts:2008`) on a miss, then
    stands the business up (`singletonOrClone`) and runs the roster tick.
    Called per `buy` / `order` / `bank` / settle sale.
  - The live-business memo (`findByMixin('BusinessMixin')`) re-enumerates
    on every miss — every `look` (help-wanted, `noticesAt`) — and is
    *live only*, so **`lint:openings` requires every advertising house to
    be booted** (`check-openings.ts:296-318`).
  - `ResidencyLogic.collectSpawnCandidates`: `findWhereDataHas('censusKey')`
    at boot (`AppBootstrap.ts:221`) and every game day, cloning products
    into regions eagerly (the "sanctioned faucet") — which is why the
    counters are booted.
  - `ResidenceCatalogue`: `findWhereDataHas('parentExtent')` — 4 rows, all
    four booted anyway.
  - `WatercourseCatalogue.loadWorks`: `findByClass` of conduits and control
    structures, to answer upstream outfalls.
  - `FisheryRegistry.readSpecies`: `findByClass(Species)` and **loads every
    habitat species**, re-run every six game hours.
- **Reference vocabularies (12, all booted).**
  - *Warm-only* — Material, Biome, Fabric, FractionSchedule,
    MaturationProfile, Dyestuff: *"rows cannot stand themselves up, and a
    synchronous reader sees only live ones."* Material and biome reads are
    already BY PATH, so a holder loading what it cites is the whole fix;
    `MaterialApi.findByTag`/`findByElement` have no production callers.
  - *Typed-word dictionaries* — Reading (by channel), Spell (by name),
    Help concepts, Placement, Operation, Discipline (by key): ruling 1
    keeps them as lazy indexes.
  - *Attribute matches with no reference at all* — a schedule or profile
    for a material's tag (`forMaterial`), a culture for a strain, a
    dyestuff for a material path: the material should name what it
    feeds, or the match stays a lazy index.
- **Tooling:** the wiki composition page and `ls` scan whole trees; author
  tools, where a scan is arguably the point. `BlueprintCatalogue` reads
  distinct classes (code, not content).

**Boot entries (128 across 16 packs: 42 `sync-read`, 86 `producer`).**

| category | count | why eager | verdict |
|---|---|---|---|
| catalogues read synchronously | 37 | "the Api reads it synchronously" | lazy (ruling 1) or replaced by references |
| species rows read synchronously | 5 | `isSentient` fails OPEN on a cold species | a carcass / animal loads its species with itself |
| engine wardens arming timers | 11 | sweeps, ticks, presence relay | ✅ keep, with reasons |
| cache-warmers and fallbacks | 5 | warm at postRegister | lazy on first use |
| organizations looked up by path | 11 | resolved by templatePath / label | loaded by the reference that names them |
| houses that advertise (`lint:openings`) | 6 | help-wanted reads LIVE houses | flip: the room names its business |
| houses whose hand runs a beat | 21 | a seat resolves over a live house | reconcile on load (ruling 2) |
| premises rooms (stock / cast / opening) | 23 | spawn into the floor's Stock | refill on load (ruling 2) |
| buildings / warrens at postRegister | 4 | install state at postRegister | loaded with their zone |
| props / books that provide a verb | 5 | *"props: never reach a booted world"* | the reader follows a reference |

⚠ Three catalogues already load lazily and are booted anyway (Topic,
Reading, Placement), and `LocationGraphRegistry`'s own boot reason says
*"nothing reads the graph at boot."*

### Build order — Part 2

1. ⭐⭐ **Employment: the room names its operator** (it runs on every
   `look`). The business loads with the room; the help-wanted sign reads
   the business of the room you are in; `ensureOperatorAt`'s whole-table
   scan and the miss-rescan memo go; `lint:openings`' boot rule goes with
   ~50 house and premises boots. Fixtures that already author
   `businessPath` keep following it forward (`Attendant.ts:205`).
   Rosters, wages and shifts reconcile when the house loads (ruling 2).
2. ✂ **Cut to [unobserved-economy-slate](../society/unobserved-economy-slate.md)** (2026-10-14 review): refilling and inter-place supply are an economy design, not a loading fix. *Was:* **Stock refills on load.** The counter names its lines (`stockLines`
   exists; 6 rows author it) and tops itself up by elapsed time when it
   loads. The boot spawn sweep and the `censusKey` scan go.
3. **Water and fishing: the reach names its works and its species.**
   Contamination is computed from the works' ROWS (exact-path reads), so
   an unloaded outfall still fouls the river; the species class scan goes.
4. **Residence:** the extent's zone names its institution.
5. **Vocabularies:** warm-only catalogues are replaced by holders loading
   what they cite; typed-word dictionaries become lazy indexes
   (ruling 1); attribute matches either gain the reference on the
   material or stay lazy indexes, decided per match in the plan.
6. **Species:** a creature or carcass loads its species with itself, so
   `isSentient` cannot fail open.
7. **Part 1's remaining nine** registry scans (the screen, `branchOf`,
   press, attendant, residency's `Circulating` walk, path atoms, the wiki
   page, the `extends` cost under the template finders).

### The gates

- ⭐ **A ratchet on boot entries** — census-then-ratchet
  ([lint-family.md](../../lint-family.md)): today's 128 is the ceiling,
  it may fall and never rise, and every entry's `reason:` must name why
  the thing cannot load on use. (128 is the count after the maritime fix
  removed four: three structures and the sea.)
- **The `RegistryWideReaders` ratchet** (Part 1, § *The gate*).
- **Fix the docs that claim enforcement no gate performs:**
  `terminus/pack.yaml:131-136` and `eternal-university/pack.yaml:53` say
  `lint:openings` holds entries it never checks (the knackers', tannery's
  and chandlery's six; premises rooms); `content-packs.md:1149-1150` says
  `lint:instanceable` checks boot entries (it reads no `boot:`), and
  `:1145-1148` puts three entries in `world-seed` that live in
  eternal-university and hinkley-hills.

## Reuse ledger for the plan — load on use, round two (2026-11-11)

For the load-on-use round-two build (MR !575; its requirements and plan are retired — the decisions live in document-store.md § History).
Every row is one the plan must account for.

| concept | already does it | reuse / generalize |
|---|---|---|
| a family's documents served by one singleton | `lib/document/DocumentCatalogue<T>` + the nine per-family catalogues (!560) | reuse — one subclass per new family (Cleanser, MaturationProfile, FractionSchedule, Fabric, Dyestuff) |
| a document kind and its catalogue | `DocumentKinds` entry with `catalogue:`; `DocumentApi.catalogueFor(kind)` for the go-live | reuse — one entry each; Dyestuff's kind declared by the platform (trade-dyeing's rows) |
| the value a document parses into | `lib/` value classes (`Joint`, `Aroma`, `DirtKind` …) | reuse the pattern — `MaturationProfile`'s `rateAt`/`transformFor` and the schedule's spans move onto values |
| a cited thing resident by construction | D7: a setter returns its load, the applier awaits it; acts await theirs; `DocumentNotResidentError` on a cold sync read | reuse — `_materialPath`, `_biomePath`, the cleanser/fabric/dyestuff/profile citations |
| an Idea family that loads when reached | spells/corpo/government/discipline (!560 W5a/b): lazy dictionary + `StuffApi.ready` | reuse for Material, Biome, Condition |
| an Api's reads declared | `static readonly needs` + the security wrapper; `StuffApi.ready(Api)` for sync reach (W5c) | reuse — `MaterialApi`, `BiomeApi`, `ConditionApi`, `AddressApi` declare needs |
| a citation check | `lint:census` clause (g) `DOCUMENT_PATH_FIELDS`, `lint:aromas`, `lint:typed-words` | extend with each new path-cited field |
| the boot ratchet | `lint:boot-entries` | ratchet down by the entries removed |
| the material roster's own warm | `MaterialCatalogue.warm()` (template-path infix, class extends `Material`) | generalize to warm-on-reach; the infix rule stays the membership test |
| the address index | `AddressRegistry` + `PathTrie.longestPrefix` | reuse — built on first use instead of at `postRegister` |

## ⭐⭐ Content projections — one model, for performance **[2026-11-24]**

> The owner: *"for me the projections are mostly a performance thing. like any question can and
> should be answerable by loading its content into memory and inspecting its state. but at scale for
> certain game elements that's expensive … mapping is the obvious case … what I dont want is a
> million different indexes on the content collection, it should stay uniform and content agnostic.
> in a some sense, they're all maps of a type just not neceessraily all equally concerned with
> organizing by place."*

- **A projection is a cache, never the source of truth.** Its answer must equal loading the content
  and inspecting it — which makes correctness testable: on a fixture world, every projection query
  matches the load-and-inspect answer.
- **The bar:** a question that must look across ALL the content of a type, at a size where loading it
  all is too costly. A small fixed set never clears it — *"for something like species that actually
  feels like that yaml file should just be a simple list of species records that we load and keep in
  mem for char gen to query because its such a small set."*
- **The content collection stays uniform and content-agnostic** — no projection adds an index to it.
  **[LEAN]** All projections share one collection and one record shape (which projection · the row it
  came from · generation · the record · a list of generic string keys), with one multikey index on
  the keys — so a new projection costs no new index, and under the no-new-collections rule
  `location_graph` becomes that collection.
- **They are all maps of a type** — one record per row, kept fresh at the one write chokepoint
  (`DomainHook`), rebuilt by the generation sweep, warmed lazily, and a failed projection never fails
  an author's save: the location graph's machinery, lifted.
- **[LEAN]** A record is a function of one row plus its `extends` chain, never a join of two rows
  (store the path; read the other row when it is needed).
- **[LEAN]** A projection declares who may read it — the location graph stays engine-only (its
  evidence firewall); a business projection for char-gen is player-visible.
- **Members:** the location graph (by place); **business positions** for the lineage demo (by
  Business — drawing a random position is a query over all the content); later the app store's
  published apps, and whichever `*Catalogue` warms by scanning — judged one by one, since some should
  flip their reference instead (§ *The finding*).
- **Open:** migrate the location graph into the shared collection now, or later with businesses as
  the first new member.

## Open questions

- **Could a place's locality be DERIVED from its address with no index?**
  (load-on-use round two, 2026-11-11) The address index is an index over
  every locality, so it can only be built on first use, never per-holder.
  If an address named its locality by convention (the longest claimed
  prefix IS a locality row's path), the index would go. Not decided; that
  build only moves the index's build from boot to first use.

1. ~~Negative caching vs maintained indexes~~ — **answered by Part 2:**
   neither; flip the reference so the place names what is in it.
2. ~~Is the help-wanted sign the right consumer?~~ — **answered:** with
   the room naming its operator, the sign reads one business.
3. **Where stock refill time is kept.** Reconcile-on-load needs a
   "last stocked" stamp on the counter (persisted with the room); the
   plan decides whether it rides the existing snapshot or is derived
   from the clock and the counter's par.
4. **A typed-word index that misses.** Lazy means the first `measure
   <channel>` after boot pays the build; the plan says whether a miss
   rebuilds (a pack installed live) or is final.

## Cross-references

- [employment.md](../../subsystems/employment.md) · [banking.md](../../subsystems/banking.md) · [press.md](../../subsystems/press.md) · [attendant.md](../../subsystems/attendant.md) · [residency.md](../../subsystems/residency.md) · [mql.md](../../subsystems/mql.md) · [wiki.md](../../subsystems/wiki.md) · [templates.md](../../subsystems/templates.md) · [display.md](../../subsystems/display.md)
- [expanse.md](../../subsystems/expanse.md) — the maritime precedent
- [lint-family.md](../../lint-family.md) — census, then ratchet
