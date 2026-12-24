# The platform's shape — kept collections, homes for misplaced logic, and guards (slate)

> **Status: IN BUILD** — sweep-2 (build-4, `build/sweep-2`) is the foundation; sweeps 3–5 follow in order.
> **Maturity:** designed · 2026-12-24 (four full surveys, owner rulings below)
> **Size:** four builds. The owner: *"write it up however you want but I'm gonna wanna do all of this."*

The owner, 2026-12-24, opening the session: *"this is about elegance and performance"* — answers built by scanning when
they could be kept, classes doing too much (Avatar, Bulkable, *"other mixins that are also doing too much"*), and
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

### The kept-collection layer — what exists to build it on

- **Only the registry's own indexes are kept by construction** (by id, by path, by composed mixin; `StuffApi`'s
  `#updateIndexes`, seen at every register/unregister) — and they are closed to extension.
- About ten keepers wire their own hooks (`employeesOf`/`noteEmployments`, `AddressRegistry`, `ChattelRegistry`,
  `ParcelRegistry`, `LocationGraphRegistry`, the MQL subscription index, Scheduler/WorldClock per-entry listeners,
  Warren members); `WarmedIndex` separates storage from the warm; `DocumentCatalogue.forget` is the document side.
- **Constraints any layer meets:** call security (registry-wide reads are gated per reader and their cost
  attributed); hot reload (logic singletons hold no state); **eviction is destruct with no marker** (a keeper that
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
| **sweep-2: the foundation** (requirements: `docs/requirements/sweep-2-requirements.md`) | the kept-collection layer and **every HOT scan** onto it (#383 + the census's); the index gaps; the five never-refreshed caches; who-is-online; Avatar → `HasInteractive` / `PlayerMixin` / the person; the teardown chain and Mobile's hook probes + arrival presentation; the 7 `@internal` classes; **all ten guards at today's baselines** (G9 counts only until sweep-4); bugs #303 #265 #158 #131 #64 #48 #68 #392 #319 #191 #156 #190 #373 + #264's leftover; red drives #371 #379 #376 #161 | hiring, court, floor, paths, pets, field-population, sleep, organism-sleep, the restart |
| **sweep-3: subsystems that never got a home** | credit out of ContractLogic; the broadcast half out of StreamLogic; mortality out of ConditionLogic; assembly out of CraftingLogic; routing and the map out of NavigationLogic; spawning out of ResidencyLogic; DocumentLogic's privileged writers to their kinds; StandingLogic's wording to its controllers; estates out of PlayerLogic; street lighting off Locality | money, broadcast, death/reembody, crafting/repair, route, spawn |
| **sweep-4: physics back where it belongs** | Vitals, Thermal, Atmospheric, Bulkable (+ the per-field blend hook; **G9 switches on**), Burner, Respiration, Growing, Soil, Metabolic, Creature's fronted stocks; trade physics to the trade packs; host-kind branches in these to override hooks; bugs #314/#345/#363 (negative thermal clock), #217, #389, #305 | grain, sugar, ceramics, cooking, diving, farming, sleep, bulk |
| **sweep-5: the ratchets to zero** | the 63 WARM scans; the cohesion splits and host-kind branches the baselines froze; the rest of `@internal` (#286); the drifted headers; Mobile's engaged mode and verbs (class-cleanup-slate § 2) | whatever each touches |

## 4. The guards (owner: all ten; built in sweep-2)

Agents mostly met the old gates on paper and went around them, and ceilings rose with a paragraph of prose. So each
guard is shaped so that dodge cannot pass:

| # | guard | the rule |
|---|---|---|
| G1 | kept collections | a new walk over a whole source is refused unless inside a registered keeper or on a named broadcast list; a **per-site** allowlist with reasons. The census's draft rules: in-memory M1 world sweeps (57), M1b root path globs (6), M2 kept-map enumeration (71), M2c connections (8), M3 `all*`/`list*` on catalogues (31) |
| G2 | queries hit an index | D1 empty filter (~34), D2 unindexed filter (23), D3 dynamic filter (14), D4 document-tree reads (33), D5 index-defeating regex — parsed against `schema/*.yaml` |
| G3 | cohesion everywhere | `mixin-clusters` widened to every class; a baseline per class |
| G4 | no host-kind branches in general mixins | a baseline per file; the fix is an override hook |
| G5 | no content in the kernel | material tags and trade names as literals in kernel `lib/`, counted then ratcheted |
| G6 | `@internal` counted | in the ceiling; a new tag needs a reason the gate reads |
| G7 | teardown chains | every hook override calls `super`; the `typeof` hook caller replaced |
| G8 | no state on a logic singleton | keeper state lives in the layer |
| G9 | every payload field folds | counted in sweep-2; enforced from sweep-4 |
| G10 | a ceiling rise is its own commit | never inside a wave commit; lands alone quoting the owner; the hook refuses otherwise |

Shapes no rule can catch stay with review (P34–P36, P13): a wrapper that hides the hot caller, a whole set passed as
a parameter, an `await` per element in a loop, quadratic composition across two functions, a low-selectivity index.
