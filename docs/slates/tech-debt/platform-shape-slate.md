# The platform's shape — tracked collections, homes for misplaced logic, and guards (slate)

> **Status: PARTIAL** — sweep-2, the foundation, is built (MR !937): the tracked-collection layer and every hot scan,
> who is online, `HasInteractive` / `PlayerMixin`, the teardown chain, the ten guards → [tracked-collections.md](../../subsystems/tracked-collections.md), [connection.md](../../subsystems/connection.md), [lint-family.md](../../lint-family.md) § The sweep-2 gates
> **Left:** sweep-3, the subsystems with no home of their own · sweep-4, physics back where it belongs · sweep-5, the ratchets to zero and what sweep-2 left it
> **Maturity:** designed · 2026-12-24 (four full surveys, owner rulings below)
> **Size:** a build each, three to go. The owner: *"write it up however you want but I'm gonna wanna do all of this."*

The owner, 2026-12-24, opening the session: *"this is about elegance and performance"* — answers built by scanning when
they could be tracked, classes doing too much (Avatar, Bulkable, *"other mixins that are also doing too much"*), and
*"agents being dumb about antipatterns and other rules and using @internal everywhere."* And the test he reads a class
by: *"when I see an interface … has 11 methods that go together and 1 that obviously does not, it makes me wonder
whats going on. or 6 methods for one thing and 6 for another … the weird decisions agents have made inventing
requirements or workarounds just to get the job done and leaving us to clean up the slop."*

**The rule for scans** (owner): *"if there's collections of stuff or data structures we iterate over a bunch of stuff
whenever they're needed … we should just be tracking such collections as objects are created and destroyed or mutated
and everything needs to report to some caching layer that's maintaining these collections."*

## 1. The four patterns (what sticks out)

1. **Code goes where the clock is, not where it belongs.** An agent adds behavior to whichever mixin owns the
   reconcile loop it needs — even when the home already exists next door: sleep on Vitals and Metabolic beside
   `SleepRegulation`; blood and surgery on Vitals beside `Blood`/`Operation`; dosing on Metabolic beside
   `Prescription`; swimming on Respiration beside `Swimmable`; melt and firing on Thermal beside
   `Meltable`/`Kinetics`; the room envelope on Atmospheric beside `RoomHeatExchange`/`Building`.
2. **Trade physics on kernel mixins.** Sugar/salt crystallization and ceramics firing on Thermal; potash ash and salt
   glaze on Burner; irrigation and sowing on Soil; dive decompression on Respiration; glass and ice, doneness and
   seasoning in CraftingLogic; and ~15 more (header-test audit). Trade packs have a `src/lib/` for this and none of it
   uses it.
3. **Asking what a host is instead of letting it answer.** `isMould`/`isGreenware`/`isMaturing` inside Thermal;
   `fuelSource().kind === 'worked'` ×7 in Burner; `isGrowing && isAreaCrop` in Container; a run of receiver checks in
   the pour. Four mixins have exactly one host, so "what every host has" quietly became "what Creature/Plant has".
4. **A subsystem with a doc but no Logic lands in its neighbour** (~7,000 lines): credit in ContractLogic, the
   broadcast half in StreamLogic, mortality in ConditionLogic, assembly in CraftingLogic, routing and the map in
   NavigationLogic, spawning in ResidencyLogic.

**Templates that already do it right:** Colony and Faced (host differences through hooks Hive, Building, Ship
override), Elimination's `@hook holdsIt()`, Voyaging's berth hooks, Equanimity gating on species data.

## 2. What the surveys found

*As it stood on 2026-12-24, before sweep-2. The scans marked HOT, the index gaps, the five caches, `Avatar`'s session and the
seven `@internal` classes are done; the other rows of the table stand.*

The full tables are in `docs/audits/` (2026-12-24): `scan-census.md` (607 hits, every row judged), `header-test.md`
(133 files), `cohesion-census.md` (98 classes), `bug-triage.md` (116 issues).

### Scans

- **145 narrow answers built by scanning: 34 HOT, 63 WARM, 48 FINE** (303 false positives, 159 legitimate whole-set
  operations). #383's 19 are inside.
- The shapes: walking everyone online to find one (≈15 sites on an online list rebuilt per ask); "rooms someone is in"
  rebuilt three times per tick (residency, fire, weather); deadline sweeps that scan everything (the world clock,
  eviction, cards, reactions, attendant leases); a cache that walks to check itself (the business lookup); recipe
  matching over every recipe; a linear walk of a map keyed by the wanted id (accounts); quadratic composition (`who` ×
  `originOf`).
- Database: fields queried with no index (users by character, chattel, ballots by voter, contracts' owed notices,
  chronicles by place, accountability by party); "current X" read by replaying every X ever filed (the seat holder in
  every authority check, bills, cases, hires, store receipts, rate cards, herds); ledgers replayed in full at boot; a
  whole-table read every 30 s (watch gigs); public routes behind a short memo or none.
- **Caches never refreshed:** perception's modality caches; `ShadowChanged` never fired (a disguise never wakes a
  subscribed description); the grid and drainage caches (no production caller); the online-player maps on a logic
  singleton (a hot reload empties them); nothing listens for `StuffCreated`.

### The tracked-collection layer — what exists to build it on

- **Only the registry's own indexes are kept by construction** (by id, by path, by composed mixin; `StuffApi`'s
  `#updateIndexes`, seen at every register/unregister) — and they are closed to extension.
- About ten trackers wire their own hooks (`employeesOf`/`noteEmployments`, `AddressRegistry`, `ChattelRegistry`,
  `ParcelRegistry`, `LocationGraphRegistry`, the MQL subscription index, Scheduler/WorldClock per-entry listeners,
  Warren members); `WarmedIndex` separates storage from the warm; `DocumentCatalogue.forget` is the document side.
- **Constraints any layer meets:** call security (registry-wide reads are gated per reader and their cost
  attributed); hot reload (logic singletons hold no state); **eviction is destruct with no marker** (a tracker that
  drops on destruct loses dormant members — Chattel's `keepTitleThroughDestruct`); `createSync`/`singletonSync` emit
  no `StuffCreated`; `placeDirect` skips containment witnesses; field changes are opt-in per setter (~36 setters);
  the event bus delivers on a microtask.

### Classes doing too much

| class | verdict | ≈ lines misplaced | what |
|---|---|---|---|
| Avatar | — | 1,500 | session life (→ `HasInteractive` socket + **`PlayerMixin`**, owner's name), body state (→ person), shell (→ shell mixins); `onDestruct` never chains `super` (#265) |
| Vitals | kitchen sink | 1,980 | treatment, blood bank, sleep, surgery, magic/shock, moult/form |
| Thermal | kitchen sink | 1,830 | sugar/salt phase engine, firing kinetics, heat-source lookup |
| Atmospheric | split | 1,230 | building envelope, weather locality |
| Growing | split | 900 | field harvest/swath, specimen reads |
| Soil | split | 760 | irrigation, sowing, field partition, poaching |
| Bulkable | split | 640 + ~300 in the pour | leak/faces/seepers (~420), pour credits, vessel limits; the pour hand-lists ~43 field blends (salinity and pH never blend) |
| Respiration | split | 480 | swimming/buoyancy, dive decompression |
| Burner | split | 460 | ash/potash, salt glaze, lining wear, worked-flame ×7 |
| Metabolic | minor | 350 | sleep accounting, dosing, intake accountability |
| CraftingLogic | kitchen sink | 2,370 | assembly, glass and ice, microbiology, doneness |
| ContractLogic | split | 1,370 | the credit face |
| StreamLogic | split | 1,300 | the broadcast half |
| ConditionLogic | split | 1,120 | the mortality arc |
| NavigationLogic | kitchen sink | 840 | routing, the per-player map |
| DocumentLogic | kitchen sink | 830 | nine privileged writers in a store that "never inspects data" |
| StandingLogic | split | 820 | ~700 lines of receipt and ledger wording |
| Store, PerceptionLogic, Perceiver, ResidencyLogic, MaterialLogic, Floor, WeatherLogic, ScriptLogic | split | 200–500 each | header-test audit |
| Locality, PlayerLogic, Creature, Place, Hygiene, Bonded, CommandController | cohesion | — | street lighting on Locality; estates on the player register; other mixins' stocks fronted by Creature (cohesion audit) |

Cohesive (keep): CommandGiver, ThermalRegulation, Assembled, Container, Exitable, and 48 of the header test's files.
Eleven file headers have drifted from their file (header-test audit).

### `@internal`

185 statics carry the tag and `lint:lib-statics` does not count them (it prints the tally). The seven largest classes
are ThermalDose, CombatNarration, ContractRecord, AccountBalance, Freshness, ArchiveEvent, and HeadSeed
(trade-ranching). Two tags in Freshness are false.

## 3. The sequence

| build | scope | drives it re-runs |
|---|---|---|
| ✅ **sweep-2: the foundation** (built, MR !937) | the tracked-collection layer and **every HOT scan** onto it (#383 + the census's); the index gaps; the five never-refreshed caches; who-is-online; Avatar → `HasInteractive` / `PlayerMixin` / the person; the teardown chain and Mobile's hook probes + arrival presentation; the 7 `@internal` classes; **all ten guards at today's baselines** (G9 counts only until sweep-4); bugs #303 #265 #158 #131 #64 #48 #68 #392 #319 #191 #156 #190 #373 + #264's leftover; red drives #371 #379 #376 #161 | hiring, court, floor, paths, pets, field-population, sleep, organism-sleep, the restart |
| **sweep-3: subsystems that never got a home** | credit out of ContractLogic; the broadcast half out of StreamLogic; mortality out of ConditionLogic; assembly out of CraftingLogic; routing and the map out of NavigationLogic; spawning out of ResidencyLogic; DocumentLogic's privileged writers to their kinds; StandingLogic's wording to its controllers; estates out of PlayerLogic; street lighting off Locality | money, broadcast, death/reembody, crafting/repair, route, spawn |
| **sweep-4: physics back where it belongs** | Vitals, Thermal, Atmospheric, Bulkable (+ the per-field blend hook; **G9 switches on**), Burner, Respiration, Growing, Soil, Metabolic, Creature's fronted stocks; trade physics to the trade packs; host-kind branches in these to override hooks; bugs #217 (its warm-air half only), #389, #305. (#314, #345 and #363 were one cause, a thermal clock run backwards, fixed on master in f46e340db5) | grain, sugar, ceramics, cooking, diving, farming, sleep, bulk |
| **sweep-5: the ratchets to zero** | the scans left standing and the `TrackedApi` retrofits (below); the cohesion splits and host-kind branches the baselines froze; the rest of `@internal` (#286); the drifted headers; Mobile's engaged mode and verbs (class-cleanup-slate § 2) | whatever each touches |

### Sweep-5: what sweep-2 left it (2026-12-27)

The owner, 2026-12-27, on the retrofits below: *"just make sure it's documented but I'm fine with doing this as a follow
on item."* The layer they use is [tracked-collections](../../subsystems/tracked-collections.md). Every scan still standing has a
line and a reason in `packages/server/scripts/set-scans-allowlist.txt` (verdict `sweep-5`, 76 of them): most are bounded
and may simply become `LEGIT`; about twenty are worth work, and several of those want a database index or a reverse map in
their own registry, not a tracker.

**Retrofits onto `TrackedApi`, best first:**

1. **Land held by institutions.** `ParcelApi.institutionExtentsHeldBy` asks every title-holding group, office and
   organization in turn whether the person belongs, and access checks reach it through `AccessApi.heldExtents`. A keyed
   answer needs an index from authority to institution that also covers organizations not loaded. The same index answers
   *which houses may this person buy for*: those headed by an office, a seat or a committee are still asked one by one
   (`employment.businesses`, key `headed`).
2. **Which bodies a person belongs to** (`FloorLogic.myBodies`) and **which private channels they can see**
   (`ChannelCatalogue.visibleChannels`): tracked by member.
3. **Herds** (`HerdRegistry.all`, `reapStrays`): by name, and live animals by herd.
4. **Finding a person by part of a name** (`findAvatarByName`) still ranks everybody loaded. `NameIndex`
   (`lib/collections/`, a name read by its letters: localities, spells, recipes and readings use it) is the pattern, and
   `EmploymentApi.organizations` and `LaneCatalogue.laneLabelFor` could stand on it too.

**Survey the catalogues first, then decide.** The kernel has 46 (`platform/idea/catalogue/`, beside two generated projections), and sweep-2 found five
caches elsewhere that filled once and never refreshed. Nobody has checked how each catalogue loads and what makes it load
again. The questions: does an installed, edited or struck row reach it; does a hot reload; and would a `rows` feed replace
its hand-written warm-up? No claim is made here that any of them is stale.

**One write, two go-live channels.** A document written, removed or installed is told twice at the same lines: to its kind's
catalogue (`DocumentCatalogue.forget(paths)`, by `catalogued.by`) and to the tracked layer (`TrackedApi.kindWritten`). They are not
yet one, because they promise different things. `forget` is AWAITED and names the paths, so a catalogue whose reads cannot wait
(recipes, emotes, topics) has read the row again before the save returns; `kindWritten` only marks a tracker stale, to be built
at the next read that can wait. One can go when the catalogues are trackers of the `rows` feed, which is the survey above; then
the funnel is one call, made inside `StoredDocument`'s own write and delete.

**Not for `TrackedApi`:** a schedule (`DeadlineQueue` in the registry that owns it), and a short list that is cheap to read.

**Two things a player would notice, left here by the owner (2026-12-27: *"sure your reocmmen ndations are fine"*, to leaving both for later):**

- **The shell's verbs and settings.** The reference verbs and the four reader settings belong on the shell mixins, and stand on
  `Avatar` and `Mobile`. Moving them changes two orders and some headings a player reads (`affordances`, `which me`,
  `settings list`). The choice: accept the changed listings, or first give the listings an order that does not depend on the
  declaring class, then move them.
- **Signed out in a corridor.** Somebody who signs out in a dorm corridor, or on a minted stretch of a lane, wakes in the lounge
  after a restart: the place is stood up by its institution and not by its own row, and the restore only knows rows. Only
  the reference world has such places today.

**A card hears of a shadow only on the thing it is open on** (the owner, 2026-12-27: *"write the room card shadow fix down for
later"*). A shadow put on a cup wakes the cup's own card and not the room's card that lists the cup, so a shadow that changes
a name or a look (a disguise, a buff's glow) can leave the room card showing the old one until something else refreshes it. It
was so before sweep-2 (D156; [mql-subscription](../../subsystems/mql-subscription.md) § A shadow changes what a thing
presents). The fix is that a card watches the rows it lists for shadow changes, as it already does for the fields it read:
`MqlSubscriptionRegistry.deriveAndInstallDependencies` installs the fields of every row, and a descriptor's `changes` only for
the rows the query itself returned, never for those nested in them. **Measure first**: watches per card in a crowded room, and
one re-resolve before and after, because the owner's concern is that shadows may become the most common event in the game.

**Owed besides the scans:**

- `lint:host-branches` and `lint:kernel-content` count 395 and 84 (2026-12-29). They began to see the branch methods, the
  helpers beside a mixin and a tag held in a const on 2026-12-27 (61 and 4 of them, none new).
- **`Footing` (5) and `Attired` (2)**, from wearables: a fall asks whether the body holds things, senses, and is *he* or *she*;
  a garment asks whose body it is. Livestock stand on feet and do none of the first three. The honest move is four hooks on
  `Creature`, answered by `Actor` and `Carrying`.
- **`SizeChart`, `BodyPlan` and `AlarmClock`** stand over one group in `cohesion-baseline.txt` because each is a row of
  independent facts. Joining them would be for the gate; leave them.
- The baselines sweep-2 froze: `cohesion-baseline.txt` (G3), `host-branches-baseline.txt` (G4), `hook-chains-baseline.txt`
  (G7, `containment.ts`'s own hook probe among them), `logic-state-baseline.txt` (G8: `SupplyAggregate`, the standings,
  `AppSettings`, `WorldClockState` and the rest).
- `@internal` (#286): 144 statics count now. Four say plainly that they have no honest reason: `EmbodyController.loadConfig`,
  `QueryController.ledger`, `LaneCatalogue.exitBetween`, and the fixture `Realtor.offers`.
- `object-verbs-allowlist.txt`: 316 methods, each with its own reason since 2026-12-29. Those that say *an index*, *arithmetic* or
  *its first parameter is …* never were verbs on an object, and a gate that read the parameter better would need no line for them.
- `Freshness.nowSeconds` belongs on `WorldClockApi`, but any new import in `Contaminable.ts` breaks module load. Untangle that
  cycle first.
- `ConditionLogic.playerBodyOf` is a structural probe (P4).
- **Two that look like work and are not:** the goods of a place are laid down one at a time as it wakes (the record's order is
  how a set-down thing finds what it was on), and a ship's hold stands with her deck (her ways down lead to live rooms).
- `Avatar`'s undecided members: `setClientState`, `installDefaultLoadout`, `subscribableFields`.
- `Events.StuffCreated` is emitted and nobody listens: delete it if that is still so.
- `Freshness`, `CombatNarration`, `ThermalDose`, `ContractRecord`, `AccountBalance`, `ArchiveEvent` and `HeadSeed` are done
  (sweep-2): their computations are on `MaterialLogic`, `CombatLogic`, `CraftingLogic`, `ContractLogic`, `BankingLogic`,
  `ArchiveLogic` and `HerdRegistry`.
- **A little out of place** (2026-12-28): `takeAlong` in `Player.ts` (who comes along when a person is moved is not about their
  session) and `getPortraitUrl` in `HasInteractive.ts` (a face is not a socket's). And **food sits on the base `Material`**:
  servings and water activity are asked of iron and glass too, where an edible material's own class would carry them.

## 4. The guards (owner: all ten; built in sweep-2)

Agents mostly met the old gates on paper and went around them, and ceilings rose with a paragraph of prose. So each
guard is shaped so that dodge cannot pass:

| # | guard | the rule |
|---|---|---|
| G1 | tracked collections | a new walk over a whole source is refused unless inside a registered tracker or on a named broadcast list; a **per-site** allowlist with reasons. The census's draft rules: in-memory M1 world sweeps (57), M1b root path globs (6), M2 kept-map enumeration (71), M2c connections (8), M3 `all*`/`list*` on catalogues (31) |
| G2 | queries hit an index | D1 empty filter (~34), D2 unindexed filter (23), D3 dynamic filter (14), D4 document-tree reads (33), D5 index-defeating regex — parsed against `schema/*.yaml` |
| G3 | cohesion everywhere | `mixin-clusters` widened to every class; a baseline per class |
| G4 | no host-kind branches in general mixins | a baseline per file; the fix is an override hook |
| G5 | no content in the kernel | material tags and trade names as literals in kernel `lib/`, counted then ratcheted |
| G6 | `@internal` counted | in the ceiling; a new tag needs a reason the gate reads |
| G7 | teardown chains | every hook override calls `super`; the `typeof` hook caller replaced |
| G8 | no state on a logic singleton | tracker state lives in the layer |
| G9 | every payload field folds | counted in sweep-2; enforced from sweep-4 |
| G10 | a ceiling rise is its own commit | never inside a wave commit; lands alone quoting the owner; the hook refuses otherwise |

Shapes no rule can catch stay with review (P34–P36, P13): a wrapper that hides the hot caller, a whole set passed as
a parameter, an `await` per element in a loop, quadratic composition across two functions, a low-selectivity index.
