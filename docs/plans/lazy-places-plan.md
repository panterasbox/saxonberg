# Lazy places — implementation plan

Executes `docs/requirements/lazy-places-requirements.md`. **Kind:** refactor whose first part is a defect. **Leads from:** the kernel.
Making a place stops making the places its ways lead to; a place stands with its zone chain; a zone is staged like anything else
(`props:`, `cast:`); a gate holds it. Four smaller start costs ride along.

**One branch, one MR.** Stage A (`packages/server`, `packages/client`, `packages/types`) is built and pushed first; Stage B
(everything under `packages/content`, `PackLogic`, the loader, `scripts/pack-roots.ts`, the pack-walking lints) starts after the
pack move (`content/` · `documents/` · `source/`) is on master and merged into the branch. Nothing merges to master until Stage B
is done. Between the stages the BRANCH is red in known places: § *Expected red on the branch*.

All code paths are under `packages/server/src/mud/` unless they start with `packages/`. Line numbers are at `3f52d2f000`.

**Owner rulings taken since the requirements (2026-12-31):** the authored `bidirectional:` key is retired (*"I like exits to be
explicit so when I read the mongo record I see what all it connects to just by reading the room"*); a zone has no new line — it is
staged through `StagedMixin` like anything else; a way you can see reads by what you see, and *"as far as you know"* is retired
(*"how would you not know if an exit is open if you're looking at it?"*).

⭐⭐⭐ **Nothing reads another place's row to learn about it (the owner, 2026-12-31, during W-A2):** *"you dont' need the location graph to
know what zone somethings in, the path tells you. why do you need to know the far rooms name? why would you know it without actaully
stepping through the exit. thats why these patterns are in place. but yes get rid of all the peeking. the one exception is when the
player actually looks into the next room with a command. that's not lazy loading anything that's executing the player's command and
loading the room as if they passed through the exit but enforced by whatever the commands semantics are (scry or whatever else)"*.
W-A1 had built a record of the far row (`FarSide`) and D3, D5, D13 and D14 leaned on it. It is gone; those decisions are rewritten below.
Installing a way asks only whether its destination EXISTS.

## Product gaps (P16): none open

- **The bar's first day: closed, as built (a).** On the first day it ever trades the bar posts its opening orders at the price its suppliers'
  counters ask, so the merchant's shop and the greengrocer's stand, once. Asking a price is an act like any other (the owner: *"wait until a player
  needs it like anything else"*, and staff follow the same rule). Every later start makes no other place. The gate has a case that says so.

W-B1's two are closed by the coordinator: what `reserve.indexBasket` names stays, and each counter is found in its shop; a room whose own light is
below `lit` fetches the rest (W-B2's notes).

The ones before them are closed:

W-A4 raised two. Both are answered by rulings the owner has given; W-B2 carries them out:
- **Where is a hand whose station nobody has stood (Dave, in the bar *in the office, going over the books*)?** The zone's row says what its
  story needs (*"if the content relies on a workplace … load it up … it depends on the story you're telling"*; *"there's not some universal
  rule"*). Dave's Bar needs its office and its kitchen, where its hands are stationed, so `/world/lounge` stages
  `props: [/world/lounge/place/bar, /world/lounge/place/office, /world/lounge/place/kitchen]`. The engine's fallback stays as shipped. ⚠ The
  requirements' *the start makes the lounge's bar … and no other place* becomes *what the lounge's row stages, and no other place*.
- **What a travel board calls a far stop.** A board is the network's public timetable, so the words are the network's to write on its own
  rows: a route states its stop's label beside its `ref`, and the map's `publishedStops` reads that. Nothing reads the far console or its
  row. A route with no label is an authoring error, told to its keeper.

The planner raised two. Both are closed by rulings already taken, and the plan below follows them:
- **A shore's depth line in `look`.** The water at your feet is part of what you are looking at (*"how would you not know … if you're
  looking at it?"*), so the look stands that one water place, as it does a light source (D10).
- **A row that cannot say whether it is enclosed** (no `enclosure:`, `roof:` or biome on it or its zones). W-A0 counts them; each one
  found gets its `enclosure:` written in W-B1. Nothing is decided in code for them.

## Grounding

| Fact | Where |
|---|---|
| The eager load: `_applyExitSpec` awaits `StuffApi.singleton(destination)`; a missing row is caught by message → `_installUnbuiltExit`; `spec.door` is a second `singleton` | `lib/boundary/Exitable.ts:812-966` |
| A plain `Exit` bound with `destinationPath` already waits: `getDestination()` throws, `peekDestination()` null, `resolveDestination()` loads | `lib/boundary/Exit.ts:686-723, 1584-1590, 1663-1672` |
| Authored exits default `oneWay: true`; the client does not show `oneWay` | `Exitable.ts:951`; `packages/client/src/components/doc/docs.ts:256` |
| `keepLiveDestination: true` holds the instance and never reads a path; every code-wired pair passes it (`Warren.ts:415`, `FloorplanWarren.ts:370`, `LoungeWarren.ts:323,357`, `MineWarren:453`, `PlatWarren:252`, `ColumnWarren:164`, `BuildingWarren:206`) | `Exit.ts:1494-1520` |
| Edge truth reads the live far side and answers *fine* without it: `Location.edgeRefusal` `lib/place/Location.ts:339-394`; `_reconcileBoundaryPair` `Exitable.ts:1068-1099`. `Location.addExit` falls back to the row's zone but **instances it** | `Location.ts:151-191` |
| `bidirectional: true`: 16 ways on 11 rows, all `test-fixtures`; 4 rows state `bidirectional: false`. A pair made this way carries **no `media`, `edgeMinutes` or `wheelPassable`** on either side, though two potter's-shop ways author them | `Exitable.ts:907-940`; rows in D4 |
| `GraphEdge.bidirectional` is read by three invariants, and ALSO set by code for a warren plan's circulation edges | `lib/place/GraphInvariants.ts:194-232, 296-298, 361-369`; `LocationGraphRegistry.ts:1147, 1227`; `packages/server/scripts/check-location-graph.ts:121, 157` |
| The way's verdict says `unseen` when the far side does not stand, or when a way says so itself on a probe (`BerthExit.ts:219`, pack `ReachExit.ts:111`, `SeaPatchExit.ts:75`) | `Exit.ts:169, 184, 512, 562-568`; `packages/types/src/index.ts:1949-1954` |
| `StagedMixin` is constrained to `Stuff & Container`. Its appliers run ONE walk, `Template._stageEntries`, which ends each entry by `ContainmentApi.move(inst, host)` after a fit check (`host.isPlace()`) and a carry check (`isCarrying(host)` / `host.isAgent()`). 21 classes compose it, 3 compose `PropsMixin` | `lib/stuff/Staged.ts:155-191`; `lib/stuff/Template.ts:713-951`; `lib/stuff/Props.ts:73-107` |
| ⭐ On a **persistable** host the appliers only RETAIN the specs; the establishing context (`StuffApi.singleton`'s tail) lays them down afterwards (`seedBornWith`), and cast is re-seeded on every restore (`reseedCast`) | `lib/persistence/Persistable.ts:30-37, 303-308, 453-507`; `api/stuff.ts:953-989` |
| The attachment derivation reads EVERY row's `props:`/`cast:` as *this thing is in that place* (`placedIn`) | `LocationGraphRegistry.ts:506-520` |
| `CartesianZone` and `SphericalZone` are `SingletonMixin(LocationZoneMixin(SpatialZone))` | `platform/idea/zone/CartesianZone.ts:30`, `SphericalZone.ts:26` |
| A row's class can be asked what it composes without an instance: `StuffApi.classForRef(path)` + `MixinApi.hasMixin(cls, Mixins.X)` | `lib/expanse/Expanse.ts:531-533` |
| `TemplateApi.presentationOf(path)` names a row without standing it | `api/template.ts:260` |
| The resident `content` cache answers `Template.findByPath`; a miss is an answer; a stubbed store reads through | `docs/subsystems/persistence.md:201` |
| `resolveZoneForPath` stands the nearest spatial zone only. No `Zone` class has an `onCreate` | `platform/idea/api/ZoneLogic.ts:151-272` |
| The graph projection stands **every zone of every place row** to learn a zone's path | `LocationGraphRegistry.ts:1043-1046, 1327` |
| `addLocation` kicks `singleton` of every kind attached at the room's path and ancestors; a house is attached at the place its `operatingLocations` name — the lounge Business at the bar | `lib/zone/LocationZone.ts:58-90`; `LocationGraphRegistry.ts:571-575`; `panterasbox-lounge/.../idea/business.yaml:409-413` |
| ⭐ **The ship-and-sea lock, found.** Commit `27c439468c` (2026-10-14) gave `SpatialZone` a `structures:` instruction: *"a ship standing up reaches back for the sea it sails on, and a sea that awaited its ships inside its own load would wait on itself."* The cycle is **a zone awaiting its own content inside its own load**. `15fbcc2b69` (10-15) replaced `structures:` with attachments and carried the comment to `addLocation`. The awaited line no longer exists | git log, `lib/zone/` |
| Establishment cycles: `#establishing` (AsyncLocalStorage) + `#establishmentWaits`; a wait that would close a cycle takes the instance as it stands, or THROWS when it is not registered yet | `api/stuff.ts:887-1084` |
| ⭐ **What stands the Post's and the studio's businesses before the boot entries, traced.** `PackLogic.ensureOrganizationsResident` singletons every organization a manifest names as a title or group holder; `saxonberg/pack.yaml:53-58, 94-95` names `…/post/idea/saxonberg-post` and `…/studio/idea/panteras-box-studios`. Then the roster tick's `resolveSky` stands each house's first operating location — the Post room, whose ways reach the square, its console, and the chain | `platform/idea/api/PackLogic.ts:3662-3674`; `EmploymentLogic.ts:5096-5110` |
| `EmploymentApi.ensureOperatorAt(path)` stands the houses attached at a path and runs the forced one-house pass; `moveForShift` finds a station by `findByTemplatePath` only | `EmploymentLogic.ts:5019-5070, 2102-2154` |
| The deliberate look already awaits a stand-up before its sync read | `platform/idea/api/PerceptionLogic.ts:545-556` |
| Command arguments are resolved in an async step that has the raw words | `platform/idea/api/CommandLogic.ts:2378-2392` |
| The go cascade reads the far side before anything resolves it | `LocomotionLogic.ts:458-472, 700-712`; `platform/agent/Beast.ts:55-62`; `platform/idea/KeptDoor.ts:63-70` |
| A room's envelope reads each standing neighbor for: its identity path, whether it is enclosed (`construction()`), whether it holds air (`isThreshold`), and — live — its last temperature | `lib/biome/Atmospheric.ts:1308, 1378, 1412-1418, 1554-1572, 1644-1710, 1919-1924` |
| `ExpanseNode.getDestination()` returns a PATH STRING. Opened, all seven sites (`Expanse.ts:521-536, 573, 835, 898`, `Ship.ts:1798, 2433`, `CourseController.ts:88`): none reads an exit's far side. `Expanse.ts:531-534` stands a landing only when its class is `Hailable` (a hail — an act) | those lines |
| A persistable place is let go when idle even with contents, and returns on the next reference | `lib/spatial/Container.ts:775-790` |
| `restoreItem` clones a plain item in `mint` mode, then `clearSeededContents` destroys what its `props:` laid down. `dataOverlay: { exits: {} }` is the shipped way to withhold an instruction at clone | `platform/idea/api/PersistableLogic.ts:1063-1158`; `lib/place/FloorplanWarren.ts:264-267` |
| A console's `onCreate` stands its place, its booth and every routed console; the board and keyword targeting do too | `packages/content/tpa/src/thing/TpaTerminal.ts:233-255`; `tpa/src/lib/FastTravel.ts:621, 688, 1504` |
| Boot lists: platform 29 (one place, `/platform/place/void`), base-library 1, panterasbox-lounge 1 (`/world/lounge/idea/business`), test-fixtures 37 (19 places + houses) | `packages/content/*/pack.yaml` |
| `pack_installs` survives the nightly reset; `lint:on-create` is a ceiling | `schema/pack_installs.yaml`; `scripts/check-on-create.ts` |

## ⭐⭐ New substrate

| New thing | Ledger row, or genuinely new |
|---|---|
| `ZoneApi.zonePathFor(path)` (+ `ZoneLogic`) | Ledger *who is around a zone*: generalizes the row walk in `resolveZoneForPath`; replaces the registry's private `zonePathOf` |
| `Zone.standChain()` + `Zone.getStoodMs()` | Ledger *who is around a zone*: *"the chain to the root stands with the place"* |
| `@hook stagedHome(entry)` on `Propped` — where this host puts what it stages (*here*, or *its own place*), or why it will not | Ledger *the zone speaking for a room*, by the owner's ruling: a zone uses `StagedMixin`. Two implementers: every container host (itself), a zone (nowhere: a place joins by `addLocation`) |
| `LocationZone.standSet()`, `stages(location)`, `attachedStood(location)` | Same row. `standSet` is `seedBornWith`'s shape on a zone; `attachedStood` is the promise of the kick `addLocation` already starts |
| `Exitable.judgeWay(exit)` | Genuinely new, from the ruling above: the pair truths of D3, asked once by the act that stood the far side. Searched `verifyOutboundExits` (the same idea for inverse pointers; authored ways are `oneWay`, which it skips) and `edgeRefusal`/`_reconcileBoundaryPair` (the checks it runs) |
| `Exitable.getUnstoodWays({ through })` | The complement of `getObviousNeighbors`, under its guards: the ways whose far place does not stand. Read by the look (D10) and the envelope (D13). Ways alone, never a fact about what is beyond |
| `ExitOptions.destinationZone` | The zone of a way's path, by `zonePathFor`, kept on the way so the sync `wayRecord` can say `crossesZone` |
| `VisionModality.hasOwnLight(loc)` | Ledger *which neighbors stand*: *"only a light read may fetch"* |
| `pack_installs.fingerprint` (Stage B) | Ledger *has a pack changed*: generalize |
| `lint:lazy-places` (`check-lazy-places.ts`, Stage B) + `lazy-places.gate.test.ts` | Goal 6. Genuinely new; `lint:boot-entries`, `lint:set-scans`, `lint:location-graph` see neither a way nor a side-effect load |
| Graph rule `bidirectional-authored` (replaces `bidirectional-both-sides`) | `GRAPH_RULES`, same value class |
| `goto <path>` stands the place it names (`GotoController.placeAt`) | No new word: the verb's own promise, by `ContainmentApi.resolveLanding`. Found by driving in W-A4 |
| The wire harness's `stage(path)` with no method | The shipped route with its method left out: stand it, and whoever is due there |
| The wire harness's `evict(path)` (`POST /auth/test-evict` → `TestHarnessApi.evict`; test world only) | Drive step 11 needs a place let go on demand. A route beside `stage()`, which has no command either; a command's view and row would be content |
| `ResidencyApi.evictNow(path?)` | The shipped sweep with an optional name: what stands there is let go, what is in it first, by the same vetoes; it answers what held it |
| `LocationGraphRegistry.writtenInto(path)` | The attachment pass already worked out which row writes a person or a thing in, and threw it away; kept now. Gated to `TestHarnessLogic` alone: nothing in play may ask where somebody is written (never peek) |

No new Api, mixin, event, document kind, instanceable class, attachment kind, row field or command.

## ⭐⭐⭐ The surface, by kind

**Api statics**

| Static | Gate | P34 · P35 · P36 | Not P1/P12/P13 because |
|---|---|---|---|
| `ZoneApi.zonePathFor(path: string): Promise<string \| null>` | `ZoneApiCallers` on the logic, as `resolveZoneForPath` | the path tree's own fact, on `ZoneLogic` · derived per call from resident rows and `liveCopyAt` · one row read per ancestor | `resolveZoneForPath` answers an INSTANCE and stands it; this answers a path |

**Methods**

| Method | Host | Reason |
|---|---|---|
| `Zone.standChain(): Promise<void>` (memoized), `getStoodMs` | `lib/zone/Zone.ts` (every zone class) | the ancestor walk is `lookupAncestorField`'s own step, run once |
| `stagedHome(entry: { path, cls, kind }): { where: 'here' \| 'its-own'; refused: string \| null }` — default: *here* | `PropsMixin`, `StagedMixin` (24 composers; all answer *myself*) | the walk asks the host where the thing goes instead of assuming a container |
| `applyProps`/`applyCast` overrides (retain), `standSet()`, `stages(location)`, `stagedHome` override, `attachedStood(location)` | `LocationZoneMixin`, which now composes `StagedMixin` | it is *the half of a zone that holds rooms*; its set is rooms of its own |
| `Exitable.judgeWay(exit): Promise<boolean>` | `ExitableMixin` | the place a way leaves judges its ways, as it does at install |
| `Place.canEvict` override: not while `getZone()?.stages(this)` | `lib/stuff/Place.ts` | a staged place is in memory whenever its zone is |
| `VisionModality.hasOwnLight(loc): boolean` | `platform/idea/modalities/VisionModality.ts` | owns `ownFlux` |

**Protocols, value classes, documents, catalogues:** none.

**Fields**

| Field | Host | Empty on | P38 / P6 |
|---|---|---|---|
| `props:` / `cast:` — existing instruction fields, newly read on a zone row | every row whose class composes `LocationZoneMixin` (`CartesianZone`, `SphericalZone`, and what extends them) | ≈133 of ≈134 zone rows on day one (`/world/lounge` states one line); about a dozen more after W-B1. Authored DATA (P2 ⚠). **Flag F1** | Written by whoever holds the zone's parcel. ⚠ **A zone stages only what lies under its own path**, and only the one of a thing (a singleton place, a person with a station or a home) — `stagedHome` refuses otherwise with a diagnostic. No other staged host has the rule, because every other host CLONES a copy of a kind into itself and takes nothing from the row's holder; a zone's line stands the one real place and holds it in memory. Not stored (a zone is not persistable) |
| `fingerprint: string` (Stage B) | `pack_installs` | none | survives the nightly reset; depends on no wiped collection; written in the install's own save |

**Retired**

| Gone | Where |
|---|---|
| The far-side `singleton` in `_applyExitSpec`; `isTemplateNotFound` | `Exitable.ts:87-91, 858-866` |
| The authored `bidirectional:` key: its branch in `_applyExitSpec`, `ExitInstruction.bidirectional`/`opposite`, 18 row lines + 4 `false` lines | `Exitable.ts:907-940`; rows (D4) |
| Graph rule `bidirectional-both-sides`; the reciprocal credit in `#crossZone` and the reachability walk for `origin: 'template'` edges | `GraphInvariants.ts:194-232, 296-298, 361-369` |
| `unseen` on a way's verdict: `WayTake`'s member, `takeFor`'s line, the probe returns; the client's `"unseen"` look, its dim color, *"open, as far as you know"*, the `way.unseen` icon | D5's table |
| `LocationGraphRegistry.zonePathOf` (private) | `:1043` |
| `EmploymentLogic.resolveSky`'s `singleton` of a room | `:5104` |
| `TpaTerminal.armNetwork` at `onCreate` (Stage B) | `tpa/src/thing/TpaTerminal.ts:240` |
| Boot entry `/world/lounge/idea/business` → `/world/lounge` (Stage B) | `panterasbox-lounge/pack.yaml` |
| Top-level `typescript` and `@aws-sdk/client-s3` imports | `services/loader/transform.js:36` (B); `backend/MediaStore.ts:22`, `ArchiveStore.ts:36` (A) |

**The command layer:** the sheet is empty. No view, controller, option or line changes.

**Names:** `zonePathFor`, `standChain`, `stagedHome`, `standSet`, `stages`, `attachedStood`, `hasOwnLight`,
`judgeWay`, `bidirectional-authored`. None collides in `lib/`, `api/` or the subsystem docs (`isStaged()` exists on
`Staged` and means *has laid its set down*; `stages(x)` asks a zone about one place).

## ⭐⭐ A shared mechanism changed — census its consumers

After D1 a way to a place nobody has stood answers: `getDestination()` **throws**, `peekDestination()` **null**,
`getObviousNeighbors()` **omits it**. Every reader, by kind.

### K1 — an act through a way that already stands the far side. No change.

`Mobile.crossExit` `lib/spatial/Mobile.ts:624` · `LocomotionLogic.farSideEnablement` (non-probe) `:493-500` · `Exit.floodedFor`
`Exit.ts:1637-1646` · `Rope.hangDown` `platform/thing/Rope.ts:847` · `Line` haul-up `lib/spatial/Line.ts:366` · `CombatLogic` throw
`:3824` · `ModerationLogic.wayOut` `:1282` · `Structure.standUpLandings` `lib/structure/Structure.ts:446` ·
`CirculationWarren.standBeyond` `:311` · `ContractLogic:407` · packs: `Hoist.ts:68`, `MoveController.ts:143`,
`LaneCatalogue.ts:444`, `GridCatalogue.ts:1548` (⚠ no: see W-A3, done), `tends.ts:106`, every `DeferredDestinationExit` subclass, `AshoreExit`, `BerthExit`.

### K2 — an act through a way that judges the far side BEFORE standing it. Mended in W-A2.

| Reader | Absent far side answers | Mend |
|---|---|---|
| `LocomotionLogic.overYourHead` `:458` | null → you walk into deep water | D9 |
| `LocomotionLogic.isTransientEngagement` `:704` | **uncaught throw** inside `go` | D9 |
| `Beast.beforeTraverse` `platform/agent/Beast.ts:58` | ok → a horse steps onto thin ice | D9 (the sync hook runs after the cascade) |
| `KeptDoor.keeper` `platform/idea/KeptDoor.ts:66` | the doorman inside does not judge | `canTraverse`: `opts?.probe ? try-get : await this.resolveDestination()` |
| `CallController.comeTo` `:167` | **uncaught throw** | `exit.peekDestination() !== here` |
| `follows.ts:58` | **uncaught throw** in a beat | `peekDestination()` |
| `homes.ts:120` | **uncaught throw** in a beat | `PersistableApi.placeIdOf(far)` when it stands, else `exit.getDestinationTemplatePath()`; `ctx.go` then stands home |
| pack `FerryExit.applyTraversal` `transport/.../FerryExit.ts:301,337` | would throw after the fare | D9 stands the landing before `applyTraversal` with the pack unchanged; W-B1 adds its own resolve before the fare |

### K3 — reach for a person or thing next door. Skip is RIGHT (*a place that is not loaded has nobody in it*). No change.

`Line.personWithinReach/withinReach` `:266,295` · `PullController.watersWithinReach` `:117` · `CommandLogic.peerScopesOf` `:5133` ·
`AudienceGather.ts:126` · `HearingModality.ts:120` · `SmellModality.ts:115` · `HaulOut.ts:177` · mql `to` step
`api/mql/resolver.ts:975` · the scope gather `PerceptionLogic:1900` for a `Compartment` (its `isSeenAcrossExit` reads her live
state through `BerthExit`; a sleeping ship is not stood to be looked at).

### K3′ — a far place NAMED from this side. Not fetched in the kernel (D14).

The scope gather `PerceptionLogic:1893-1906` offers a STANDING far place seen across a way (`look upper bench` from the farmyard). Absent →
the word is not found, and this side's row holds no word to match. Stage B: the zone stages its fields, or the yard's row says it.

### K4 — physics that spreads with nobody acting. Nothing is fetched and nothing is peeked at (D13).

| Reader | From this place's own STRUCTURE, by path | Needs the far side live — reads as nothing beyond |
|---|---|---|
| `Atmospheric.exposure()` / `buildExposure` `:1626-1750` | a way to a path the structure lists is a shared wall; a way to one it does not list is onto outside. In no structure: as before, a solid outside wall | heat through a shared wall (`face.neighbor`'s last temperature): a wall onto a place not in memory neither gains nor loses; the ceiling of an enclosed story above; `floorIsRoofOf` |
| openings counts `:1308, 1378` (`isThreshold`) | the same: a member is another room, anything else the outside | — |
| warmest enclosed neighbor `:437`, air mixing, draught strength, rain carried through | — | all of it |
| `FireLogic.openNeighborsOf` `:815`, `sootTheRoom` `:602` | — | fire does not spread into a place nobody has stood |
| `VisionModality.lightLegs` `:522`, `brightestFireNear` `:289` | — | light from a place not standing, outside a look (D10) |
| `ExitableVessel.getObviousNeighbors` `:434` | — | as its base |
| packs `Working.destinationsOf` (mine air), `Hive.forageCensus` | — | W-B1 |

### K5 — light on a look. Fetch one way out, before the sync walk. W-A2 (D10). `PerceptionLogic.observe` `:545`.

### K6 — what the screen is told about a way. Reads the near side and the way's own path. W-A1 (D5), as reworked.

| Reader | Absent far side today | After |
|---|---|---|
| `Exit.wayRecord().crossesZone` `Exit.ts:492` | false | the zone its path lies in (`destinationZone`) |
| `Exit.wayFor().destination` `:533` | dropped | gone from the wire: your own map says where a way leads (D5) |
| `Exit.takeFor` `:562-568` | `unseen: true` | never says it (D5) |
| `LocomotionLogic.farSideEnablement` on a probe `:487-491` | null → *you can't swim here* | a water mode on a way whose own `media:` takes a swimmer → one to try |
| `LocomotionLogic.overYourHead`, `Exit.floodedFor` on a probe | not asked | not asked: present state, found by trying |
| `Exit.leadsIntoWater` `:1651`; `Shore.exitIntoWater` `lib/place/Shore.ts:437` | false → *no water here* | this side's `media:`: water and no ground is the water. One that admits both (a wade, a towpath) does not say, and `Shore.wayIntoWater` — a bare `swim`, an act — stands each until one is water. `Shore.depthWords` `:486` is read after the look stands the water (D10) |
| `Cartographer` `lib/place/Cartographer.ts:261,369` | `to: null`, `toLabel: path` | on a walk the far side has just been stood: unchanged |
| `Citizen.farSideNode` `:412`, `Exit.farSideName` `:849`, unpublished gate `:1809`, `caters.ts:475` | path-based | cope |
| `Structure.landsBy` `:353`, `Place.landedStructuresNow` `lib/stuff/Place.ts:317` | entrance by path; `standUpLandings` is the async twin | cope, by design |
| `WhereaboutsSource:252`, mql `:695-705`, `SearchController:197`, `Adornable.waysOf:517`, `FrameSited:213`, `tidies:363`, `patrols`, `wanders`, `BrainMoves.go` | read the exit, never its far side | unaffected |
| `Expanse.ts:521-898`, `Ship.ts:1798,2433`, `CourseController:88` | `ExpanseNode.getDestination()` is a path string | unaffected |

### K7 — truths about a pair of rooms, judged at install. W-A1 (D3, D4).

`_refuseIfUntrue`/`Location.edgeRefusal` · `_reconcileBoundaryPair` · `Location.addExit` (cross-zone named way) ·
`verifyOutboundExits` (unchanged) · `Location.plotBesideNeighbor` `:292` (warren-minted, live neighbors) · the idempotency compare
`Exitable.ts:898-912` (by live reference → by path).

### K8 — places that stand as a side effect, besides ways

| Who | Stands what | Verdict |
|---|---|---|
| A zone's `props:` / `cast:` | places and people of its own | **the owner's mechanism** (D8) |
| `LocationZone.standUpAttached` | houses, the structure, institutions, stops, craft attached at the room's path or an ancestor's | **stays** (requirements). Houses go through `EmploymentApi.ensureOperatorAt(path)` so a live house is brought current for the room that just stood |
| `Place.standUpHorizon` | structure Ideas on the skyline; authored `reach` paths | stays. A `reach` naming a PLACE fails the gate (D12) |
| `Expanse` chart load `:896-899` | ships attached to the sea, structures at its landings (kicked) | stays: Ideas |
| `PackLogic.ensureOrganizationsResident` | the organizations that hold a manifest's titles (Ideas) | stays. ⚠ W-B4's unchanged-install skip must still run it |
| `EmploymentLogic.resolveSky` `:5104` | a house's first operating location on its first tick — **what stands the Post and the studio at boot** | **retired** (W-A3): latitude and sky come from the place's ZONE (`ZoneApi.resolveZoneForPath(where)` → `zone.climateSite()`, `lookupField('celestialProfile')`); a chain that states no latitude takes the locality's from the row's `_address` |
| `EmploymentLogic` fetch `:3163`, `placeOffShift` `:2175`, `Business.supplyCounter` | a due hand's station (only if standing), a called-to place, a counter | stays: an NPC's act |
| `Warren.getHost/spawnMember`, `FloorplanWarren.wake`, `MineWarren`, `PlatWarren`, `ColumnWarren:162` | their own member rooms | stays: a warren's members are one making |
| `LoungeWarren.wireHostFixtures` `world/lounge/idea/LoungeWarren.ts:322,356` | the bar (staged by the zone anyway) and the **restroom** | D11 |
| `ResidencyWarden` pin roll → `restorePlacement` `PersistableLogic.ts:427` | the place a pinned animal was left in | stays: a saved reference |
| `TestHarnessLogic.bodyByHandle` `:1582` | ⚠ `singleton(castPath)` minted a SECOND body in no room when the cast's room was not standing | **done** (W-A4): the room the row is written into stands first (`writtenInto`) |
| pack `TpaTerminal.onCreate`, `FastTravel.publishedStops/resolveRouteByKeyword` | place, booth, every routed console and their places | W-B2 |
| pack `Harbor:184,716,743`, `HarborQuay:37`, `HarborOffice:40`, `Propel:244`, `IceHand:52`, `LettingWarren:426`, `OpenWorking:690`, `ShipmentDesk:215`, `Reclaimer:192`, `delves:142`, `stocks:103` | a named place or fixture, at an act or beat | stays; `ferries.ts:87` → W-B1 |

### K9 — a zone becomes a staged host: what reads `props:`/`cast:` off rows, and what walks staged hosts

| Reader | With a zone row that states `props:` | Mend |
|---|---|---|
| `LocationGraphRegistry.deriveAttachments` `:506-520` (`placedIn`) | ⚠ records *the bar is IN `/world/lounge`*; `placeOf(bar)` then answers the zone, so the bar's house attaches to every room of the zone | W-A3: a zone row's lines are skipped when `placedIn` is built (`isFolderClass(row.class)`) |
| `Template._stageEntries` fit and carry checks `:893-941` | would call `host.isPlace()`, `host.fitRefusal` on a zone | run on `stagedHome`'s answer, and only when it is a container |
| `Persistable.applyProps/applyCast`, `seedBornWith`, `reseedCast` | a zone is not persistable: not reached | — |
| `TemplateApi.restoreFromTemplate` (CMS go-live re-hydrate) | re-dispatches `applyProps` on a live zone | the zone's applier replaces its retained list; the next `standSet` stands what was added; a removed place stops being held (D8) |
| pack lints that read `props:` (`check-template-census`, `check-reachability`, `check-mass`'s `reaches`) | a zone's line makes its places reachable roots | benign; W-B3 reads each once with a zone row in hand |
| `lint:mixin-order`, `lint:mixin-clusters`, `lint:field-meta`, `lint:hook-chains` | `LocationZoneMixin` gains a composition and members | W-A3 |

### Tests

| Set | Files | Wave |
|---|---|---|
| Rely on the cascade | `lib/spatial/__tests__/declarativeContent.integration.test.ts:135-185, 229-239` | W-A1 |
| The `bidirectional` key | `lib/boundary/__tests__/Exitable.applyExits.test.ts:95-138`, `ExitKind.test.ts:157-177`; `lib/place/__tests__/GraphInvariants.test.ts:47-82,128,207-210`, `LocationGraphRegistry.test.ts:260` | W-A1: the first two rewritten as both-sides rows sharing a door, plus *the key is refused*; the invariant tests in W-B1 |
| `unseen` | `lib/boundary/__tests__/Exit.wayFor.test.ts:7, 88-92`; `platform/idea/__tests__/BerthExit.probe.test.ts:3, 21-32`; `packages/client/src/components/nav/__tests__/Ways.test.tsx:26` | W-A1 |
| Door pair | `Exitable.applyExits.test.ts:140-177` | W-A1: holds |
| Unbuilt | `Exitable.unbuilt.test.ts` (six) | W-A1: hold; the store stub must answer `find` |
| Conflict compare, `stubDestination` | `Exitable.applyExits.test.ts:209-212`; `ExitKind.test.ts:30-39,104-194` | W-A1 |
| Seen across | `api/mql/__tests__/scope-walk.seen-across.test.ts`, `scope-walk.score.test.ts` | — unchanged |
| Exposure | `lib/spatial/__tests__/Exposure.test.ts`, `lib/biome/__tests__/Atmospheric.coupling.test.ts` (both stub `getObviousNeighbors`) | W-A2: hold unchanged |
| Staging | `lib/stuff/__tests__/Staged*.test.ts`, `Props*.test.ts`, `platform/idea/__tests__/TemplateApplier.test.ts` | W-A3: unchanged behavior for container hosts; new zone cases |
| Live-instance builders (382 files) | — | unaffected |

## Expected red on the branch between W-A4 and W-B1

⭐ **W-B1 is in.** The rows below that name it are mended; what has been RUN since, and what has not, is the table at the end of its notes.
⭐ **W-B2 is in too**, and with it the last of the rows that name it. Nothing on this list is still red by design but `lint:wire-content` (W-B3's notes).

A builder meeting one of these does NOT fix it in the kernel; a red that is not on this list is a new break.
The drives here were not run; each is listed by the reader it exercises. What WAS run is marked *ran*.

| Why | Pack tests / drives (`packages/wire/tests/`) | Goes green at |
|---|---|---|
| **A back exit is missing**: the 11 rows of D4 still state `bidirectional: true`, which Stage A installs one-sided and reports | `rubber.dirty` (rubber works, 6 ways) · `sugar.soak.dirty` (sugar house, Waponi boiling house) · `ceramics-a…d` (`.dirty`, `.soak`: potter's shop doors) · `maritime-space.dirty`, `harbors.dirty/.soak` (Gannet Rock ladder) · `zone-instancing.dirty`, `location-graph-content.dirty`, `boundary.wire` (Duncan Hall front doors) · any drive in the substation (catwalk ↔ flooded cell) · `lint:location-graph` | W-B1 (rows) |
| The water pack's probe returns still state `unseen: true` (`ReachExit.ts:111`, `SeaPatchExit.ts:75`) | nothing: the field stays on `TraversalGuard`, ignored, until W-B1 deletes it with the two lines | W-B1 |
| Mine air reads 0 without the pithead yard or an authored gallery | `metal-chain.dirty`, `extraction.dirty`, `metallurgy.dirty` | W-B1 (`Working`) |
| Forage counted over standing rooms only | `apiculture.dirty`; `trade-apiculture/src/__tests__/forage.test.ts` only if it hydrates rows | W-B1 (`Hive`) |
| *No bell on the hoist*; a second far bell | `underwater.dirty/.soak`; `river-a…e.soak.dirty` (the Nesbit ferry) | W-B1 |
| A field not found from its gate; a shore's depth line before anybody has looked around | `tracts.dirty/.soak`, `farming.dirty`, `farmstead.dirty` | W-B1 (D14: the zone stages its fields, or the yard's row says the words) |
| A machine's power source, a keeper's bank counter, a hand's second room in a room nobody stood | `economic-bootstrap.dirty`, and the drives of `trade-milling`, `-papermaking`, `-printing`, `-textiles`, `-sericulture`, `-ceramics`, `-sugar`, `-potash`, `-medicine` that read a fixture by path | W-B1 (a zone's `props:`, or the reader stands what it names) |
| ⭐ Found in W-A1: a pack's own unit test stands one room and reads the rest of the cascade | `test-fixtures/src/__tests__/terminus-standup.integration.test.ts` (three) and `crossing.integration.test.ts` (two) | W-B1: the test stands each room it reads |
| Found in W-A1: `check-soak-drives` counts this build's requirements (two span steps, no soak file yet) and two other docs' | `scripts/__tests__/check-soak-drives.test.ts`, `lint:soak-drives` — red before W-A1 | when this build's soak drive is written; the other two are their builds' |
| Found in W-A2: `archive.test.ts` *the log* hard-codes December 2026, and the log words a past year's date with its year | `src/mud/api/__tests__/archive.test.ts` — not this build's; red everywhere since 2027-01-01 | whoever mends that test |
| ⭐ *ran* — not this build's: `culture-language.dirty` steps 13 and 14 | red on master with the same two assertions (W-A4's notes) | whoever mends that drive |
| A drive reads a Terminus place, cast or fixture nobody walked to | `mind`, `eternal-city`, `repair`, `sanitation.soak`, `ceramics-d:459`, `decomposition-content`, `matter-model-overlaps:1514`, `images`, `wearables(.soak)`, `field-population`, `organism-sleep`, `standing-make-play`, `species.soak`, every file with a `byPath`/`at`/`placeAt` helper | W-B1, or the drive `stage()`s it |
| ⭐ *ran* — a console stands every console it routes to: `corner`, `trade-court` and `saxonberg/place/square` each bring the other two, the lounge, the bar and the restroom | nothing is red: `world/__tests__/lazy-places.gate.test.ts` EXPECTS these three to fail, and goes red when one stops (`CONSOLES`) | W-B2 empties the list |
| ⭐ *ran* — the lounge's first room brings the bar and the restroom | the same test, `LOUNGE` | W-B2 (the row's `props:`, D11) |
| ⚠⚠ *ran* — **on a live start NOTHING stands the bar.** The booted Business stands no room, and no console is made until a place with one is | front page with nobody in (no orders), *a week at Dave's Bar with nobody near*; `front-page.dirty` step A (`inside` 0, Play's three orders) | W-B2, first of all |
| The feeders' streets are stood the first time anything asks what power a place has (`GridCatalogue.exitsOf`) | no test; the gate does not see it, because an act sets it off and not a making | W-B1 |

**Green in Stage A, by W-A4:** the tests near every changed file, and the gates named in each wave's notes. ⚠ **The whole suite and
`lint:family` have not run on this branch**: they moved to W-B6 (the coordinator, 2027-01-01; another build needed the box). The launch-world
drives were mended by reading and are unrun but for one (the wave's notes).

## ⭐⭐⭐ Convergence and divergence

- **C1.** Ways that wait → the plain `Exit` bound by path. Rows without instances → `Template.findByPath`,
  `TemplateApi.presentationOf`, `StuffApi.classForRef`. What a zone holds → `StagedMixin`, and its lay-it-down-after-the-shell
  ordering → `Persistable.seedBornWith`. Stand-up before a sync read → `observe`'s horizon await. Withholding an instruction at
  clone → `dataOverlay`. Cycle safety → `#establishing`.
- **C2.** `resolveZoneForPath` (instance) and `zonePathFor` (path): two answers; the registry's third copy is deleted.
  `DeferredDestinationExit` survives for a far side that is **computed**. `addBidirectionalExit` survives for live pairs made in
  code; the authored key is gone. The walk's two host-kind checks (`isPlace`, `isCarrying`) stay; the assumption *the host is a
  container* is replaced by the host's answer.
- **C3.** None. **C4.** Three awaits in `observe` (horizon, attached, light): three owners, not folded onto `Place`. A zone's set
  and a persistable host's born-with are the same shape on two hosts; intended — `staging-slate` § 2 unifies them later.
- **C5.** Withdrawn with `FarSide`.
- **C6.** For api-normalization-slate Part 8: `EmploymentLogic` holds `skies`/`passedAt` maps; `LocationGraphRegistry` holds
  graph, attachments and skyline in one class.

## Plan-level decisions

**D1 — A row's way is bound by path.** `_applyExitSpec` asks whether anything is at `destination` and nothing more, and binds with
`destinationPath`. Row missing → `_installUnbuiltExit`, same words. A standing instance means the row exists; else
`Template.findByPath`; a store that throws propagates.

**D2 — The door does not wait (question g).** `spec.door` is `singleton`ed with whichever side installs first: `look` prints its
state and `canTraverse` reads its lock. A `Boundary` holds its sides as weak refs and loads no place (`Boundary.ts:19`).

**D3 — Pair truths are judged between two STANDING places (question a; reworked on the owner's ruling).** Their cells meet, their sides are
opposite, one door stands between. Three places ask:
1. each place, of each way, as it installs it: whichever installs second sees the first (`_refuseIfUntrue`, `_reconcileBoundaryPair`, as they
   were before this build, less the eager load). Early notice only.
2. ⭐ **the act**: D9 stands the far side, then `Exitable.judgeWay(exit)` asks again, once a way. Both places are finished by then, so two made
   together, each of which installed before the other had anything to see, cannot miss each other for long: no act passes an unjudged way.
   A mismatch turns the way unbuilt, or walls it, and the walker is refused in that way's own words.
3. the build: `lint:locations` checks adjacent cells, opposite sides and what a track crosses, from every shipped row. ⚠ **No lint checks
   that both sides name the same `door:`**, nor that an opening fits its face.
`Location.addExit` compares `zonePathFor` of both ends.

**D4 — The authored `bidirectional:` key is retired (the owner, 2026-12-31).** Every way is stated on both rows, sharing one
`door:` row where there is a door. `addBidirectionalExit` stays for live pairs made in code.

| Row (under `/world/terminus/` unless rooted) | Way | Far row that gains an exit | Back exit today: direction · kind · door |
|---|---|---|---|
| `city/goods-yards/sugar-house/place/ground/boiling-floor` | north | `…/ground/curing-house` | south · default · none |
| 〃 | south | `…/ground/store` | north · default · none |
| `city/goods-yards/rubber-works/place/loft/loft` | up | `…/terrace/terrace` | down · default · none |
| 〃 | west | `…/tower/tower` | east · default · none |
| `city/goods-yards/rubber-works/place/ground/wing/store` | up | `…/tower/tower` | down · default · none |
| `city/goods-yards/rubber-works/place/ground/works/floor` | north | `…/ground/stove-house` | south · default · `…/rubber-works/thing/glass-door` |
| 〃 | west | `…/ground/wing/store` | east · default · none |
| 〃 | up | `…/loft/loft` | down · default · none |
| `eternal/duncan-hall/place/lobby` | south | `…/duncan-hall/place/steps` | north · default · `…/duncan-hall/thing/front-doors` |
| `country/hearts-delight/brickfield/place/potters-shop` | west | `…/brickfield/place/molding-shed` | east · default · `…/brickfield/thing/shed-door` |
| 〃 | south | `…/brickfield/place/clamp-ground` | north · default · `…/brickfield/thing/shop-door` |
| `country/waponi-woo/boiling-house/place/train-floor` | east | `…/boiling-house/place/curing-house` | west · default · none |
| `coast/gannet-rock/landing` | up | `…/gannet-rock/ladder-low` | down · default · none |
| `coast/gannet-rock/ladder-low` | up | `…/gannet-rock/ladder-high` | down · default · none |
| `coast/gannet-rock/ladder-high` | up | `…/gannet-rock/gallery` | down · default · none |
| `/world/substation/catwalk` | down | `/world/substation/flooded-cell` | up · default · none |

16 ways, 11 rows; none states `kind:` or `opposite:`. Each far row gains the back exit above with the same `door:`; each naming
row loses the key. The four `bidirectional: false` lines go too (`panterasbox-lounge/.../bar.yaml:114` is one).
⚠ **Two ways change behavior, and should:** the potter's shop's `west` and `south` author `media: [ground]` and `edgeMinutes: 1`,
which the pair install has always dropped; as plain exits they take effect (a cart passes; a route costs a minute). Their back
exits state the same two lines. Everything else reads as before (the arrival line's way back falls to `invertDirection`, which
answers for all 16).

- **What reads `bidirectional`:** `GraphInvariants` — `bidirectional-both-sides` becomes **`bidirectional-authored`** (an error on
  a template-origin edge that states the key); `#crossZone` and the reachability walk keep their reciprocal credit only for
  `origin: 'plan'` edges, which code makes (`LocationGraphRegistry.ts:1147`). `edgesOf` `:1227` and
  `check-location-graph.ts:121,157` keep projecting the key so the rule can see it.
- **The door-pair message** (`Exitable.ts:1093-1097`) loses *"or `bidirectional: true` on one"*: *"author the same `door:` on both."*
- **What an author sees who still writes it** — refused, with the two-sided form named: *"exit `<dir>` on `<row>` states
  `bidirectional:`, which is retired. State the way on both rows: `<dir>` here and `<back>` on `<far row>`, with the same `door:`
  if there is one."* It reaches them three ways: `lint:location-graph` fails (`bidirectional-authored`); a CMS save answers the
  same finding in the same request (`NavigationLogic.checkGraph`); at install `_applyExitSpec` installs the one side the row
  states and records it through `DiagnosticApi` on channel `location-graph`. Never a silent one-way.
- **Docs:** `docs/subsystems/boundary.md:80, 264-265, 352-376, 488, 866, 1075`; `location-graph.md:110-120`;
  `docs/lint-family.md:2135, 2162-2163`.
- **Staging:** W-A1 stops installing the far side and starts the diagnostic; W-B1 changes the rows and the invariants together.

**D5 — A way you can see reads by what you see (question c; the owner, 2026-12-31).** A way to a row that exists is open, shut,
locked or a window by its near side, always. `unseen` is retired from the verdict:

| Reader of `unseen` | Change | Wave |
|---|---|---|
| `Exit.takeFor` `Exit.ts:562-568`; doc `:184, 512` | returns `{ ok: true }`; ignores `guard.unseen` | W-A1 |
| `WayTake` `packages/types/src/index.ts:1949-1954` | the member goes | W-A1 |
| `BerthExit.canTraverse` `platform/idea/BerthExit.ts:216-219` | a probe of a sleeping ship answers `{ ok: true }` (her way aboard reads `locked` from her own lock when she is shut up, `Exit.wayState`) | W-A1 |
| `packages/client/src/components/nav/Ways.tsx:28, 35, 51, 61, 233`; `components/doc/docs.ts:268`; `components/ui/icons/iconMap.ts:162` | the `"unseen"` look, its dim color, its words and its icon go | W-A1 |
| `TraversalGuard.unseen` `Exit.ts:169`; pack `ReachExit.ts:111`, `SeaPatchExit.ts:75` | the field and the two pack lines go together | W-B1 |
| Docs `navigation-card.md:112`, `boundary.md:1235` | — | W-B6 |

⭐ **You know where a way leads once you have been through it, and your own map is the record** (the owner, above). `destination` is gone from
`WayRecord`/`NavWay`. The client already names a way from the player's map (`wayLeadsTo` over the map copy it holds) and used the server's
word only where the map had none, so nothing is added and no read per look. `inferStanding` (guess your cell from a way's name) went with
it: the server sends the cell. The threshold comes from the path; *you would swim* from the way's own `media:`. What only the far side can
tell (a doorman, water over your head) is found by trying. Refusals that name the far place (`Exit.farSideName`: *not open*, a ban) are as they
were before this build.

**D6 — `ZoneApi.zonePathFor`.** Row walk, live copy first. Callers: `Location.addExit`, `Exitable._applyExitSpec`,
`LocationGraphRegistry.writeTemplateNode/crossesZone`. A graph rebuild no longer stands every zone in the world.

**D7 — The chain stands with the zone (question f; the awaits as built in W-A3).** `StuffApi.singleton`'s tail waits for the chain of any zone it
stands; `ZoneLogic.resolveZoneForPath` waits for it again as a place finds its zone, for a copy (cloned, so it has no tail) and for a zone whose
parent has been let go. The other two lookups need no wait: a field walk stands each parent as it reaches it.
No `onCreate`. The lock of `27c439468c` was a zone awaiting its own CONTENT inside its own load; here the chain awaits only `Zone`
singletons reached by path ancestry, and no zone's making awaits its set (D8), so every wait ends.

| Case | Chain | Why it cannot lock |
|---|---|---|
| A ship and her sea | deck room → her `MintedZone` (filed under her identity) → path ancestors | the sea is reached by her `expanse:` field, never by path ancestry; the chart's kick of its ships stays a kick |
| A minted copy (house, dorm unit) | copy → ancestors of where it is FILED (`getEnclosingZone` walks the identity path, `liveCopyAt` first) | a copy is cloned by its warren, not by `singleton`; nothing waits on it by path |
| A warren's rooms | each room → the venue's zone → ancestors | member clones are serialized per warren and await no zone content |
| A moving place | its own `MovingZone` → the kind row's chain | one place; state derived per read |
| A zone that stages a place of its own | — | the set is stood OUTSIDE the zone's making (D8) |

**D8 — A zone is staged like anything else (the owner, 2026-12-31).** The lounge's row says `props: [/world/lounge/place/bar]`;
nothing else — the bar's Business is attached at the bar (`operatingLocations`) and stands when the bar joins its zone.

- **The smallest change that lets a zone host.** `StagedMixin`'s base widens from `Stuff & Container` to `Stuff`, and the walk
  asks the host one thing per entry, before it mints: `host.stagedHome({ path, cls, kind })`. A container host answers *myself*
  (the default on `PropsMixin` and `StagedMixin`; on a host that is not a container the default throws — it must answer for
  itself). The walk's fit, carry and `move` steps then run on that answer. `LocationZoneMixin` composes `StagedMixin` and answers:
  **a place → `null`** (it joined this zone by `addLocation` in its own making; nothing is moved); **a person → `null`** (it goes
  to its own station or home by the roster's pass, never into a zone); **anything not under this zone's own path, a place KIND, or
  a person who is not the one of their row → `{ refuse }`**, recorded through `DiagnosticApi` at the zone's row, nothing minted.
  No second mixin; no host-kind guard added to the walk.
- **Which zones.** `CartesianZone`, `SphericalZone` and what extends them (`LocationZoneMixin`'s composers). A `FolderZone`, a home,
  a wiki namespace or a sea holds no rooms and is not a staged host. A minted copy composes the mixin and is never asked (below).
- **Ordering, and how it sits with awaited appliers.** The appliers ARE awaited, and on a zone they only RETAIN the lines —
  exactly what a persistable host's do. The laying-down belongs to the establishing context, `StuffApi.singleton`'s tail, as
  `seedBornWith` does; the one difference is that a zone's `standSet()` is **started apart and not awaited**
  (`#establishing.exit(() => void zone.standSet())`), because each place of the set awaits its zone. Apart, so a staged place
  that reaches for something still waiting on the zone waits properly instead of throwing *reached back for itself*.
  `StuffApi.settled` already waits for the set at boot. A minted copy is cloned, never `singleton`ed, so its tail never runs.
- **What each staging rule means on a zone.**

| Rule on every host | On a zone |
|---|---|
| Once at birth (`_propsStaged`/`_castStaged`, persistent) | Set after the first `standSet`, never what gates the next: a zone's set is *what stands whenever I do*, and every line is the one of its row, so standing it again is a lookup. A zone is not persistable, so the flag is stored nowhere and the next start begins clear |
| A `Behaved` class is cast, never a prop | Unchanged: a place is a prop; a person is cast |
| A singleton already placed elsewhere is left be | Every line is a singleton, and none is moved |
| `count:`, `on:` placements, keyed parts, `bornLine` | Refused (`count`, `on:`) or never reached (a zone's lines are not clones) |
| `inherit: 'by-entry'` | Unchanged: a zone row that `extends:` another merges lines by `as`/path; a parent's line outside the child's own path is refused like any other |
| A go-live re-hydrate does not re-stage | The applier replaces the retained list; the next `standSet` stands what was added |

- **A staged place let go while its zone stands.** It is not: `Place.canEvict` vetoes while `getZone()?.stages(this)`. A staged
  PERSON is conserved the way cast is on any host: `standSet()` is kicked again on each `addLocation` (a lookup when all stand),
  which is `reseedCast`'s rule. A line taken off the row lifts the veto; the place goes when it is next idle.

**D9 — The act stands the far side before it judges it.** In `LocomotionLogic.cascade`, after the way's own gate passes, when
`!opts?.probe` and `exit.hasSpatialDestination()`: `await exit.resolveDestination()`. A probe never does (shipped rule).

**D10 — What the look at a place waits for (question d).** `observe(place)`: the horizon (as now);
`await zone.attachedStood(place)` (staff due here are here); then, **only if** `!VisionModality.hasOwnLight(place)`,
`await exit.resolveDestination()` for each obvious way light can pass (`boundary?.transmissivityInto('light', exit) > 0`, not
unbuilt); and, at a shore, the far side of each way
whose own `media:` takes a swimmer, so `Shore.depthWords` reads the water as it is now.
One way out, never two: the fetched place fetches nothing. Failures warned as the horizon's are.

**D11 — The lounge's restroom.** The bar is staged by the zone, so `wireHostFixtures`' `singleton(bar)` finds it standing. The
restroom is still made by the first lounge room. *What it would take:* one `DeferredDestinationExit` subclass in
`world/lounge/idea/` whose far side is `warren.getHost()`, a kind row, `up:` on `restroom.yaml` naming that kind, and
`wireHostFixtures` installing the host's `down` by path. **Recommended: do it in W-B2** — about forty lines and two rows, and
without it the launch world has the one place the gate must excuse.

**D12 — The gate (question h).** (1) ✔ `world/__tests__/lazy-places.gate.test.ts` (beside the content it names, which `lint:test-content`
requires): every pack but the test pack is really installed into `pack-harness`'s store, and each authored place under `/world/` is stood in a
world with no other; what stands must be it and what a zone in its chain stages. Plus drive 1's cases. Scheduled beats are held still: what is
MADE is asked about, not where a cook walks next. (2) `lint:lazy-places` (Stage B),
census-then-ratchet over kernel and pack source: a `StuffApi.singleton`/`resolveLanding` inside an `onCreate`, an `apply<Field>`
or a setter of a class that is not a `Zone`, a warren or a logic. No runtime assertion: the establishing chain cannot tell a
neighbor from a staged place without the rows.

**D13 — A room's envelope reads its own structure, never the far place (reworked on the owner's ruling).** Per way whose far side does not
stand: its path is one of the structure's members → a shared wall with no neighbor to trade heat with, and an open doorway is onto another
room; the structure does not list it → it is not part of this building, so it is the outside. A place in no structure has nothing to say
so by, and reads as it always has with a neighbor let go: a solid outside wall, no opening. The cache key names each way not standing, so it
rebuilds when one stands. ⚠ What only the neighbor can tell differs until it stands: an open yard of the same building reads as a
room, and the ceiling of a story above reads as a roof.

**D14 — `look <a field>` from its gate is not built in the kernel (reworked on the owner's ruling).** The exception the owner names is a
command that looks INTO the next room. No command does that today: `look north` describes the way (`Exit.getLongFor`), and its comment says it
never names the far side. And `look upper bench` from the yard has nothing on this side to match: a word may match only what this side's way
says, and of the 22 ways onto a tract none states a `keywords:` or a description. Nothing is loaded on a word that matches nothing. The
standing field is still offered as before. Stage B fixes the content, by the zone staging its fields or the yard saying the words:
`campus-farm/place/yard` field · `campus-field` home-field east, back-paddock west · `rejection/kestrel-road/yard-gate` west ·
`hinkley-hills/house/yard` west · `hearts-delight/farmstead/place/yard` up, east, northeast · `hearts-delight/place/farmstead-yard` up, west,
northwest · `hearts-delight/dairy` pasture south, yard south, hay-meadow north · `bench-field` upper-bench southwest, orchard-close northeast ·
`waponi-woo/place` smallholding-a west, smallholding-b east, track east, southeast, southwest · `/world/testbed/place/yard` southeast.

**D15 — Stock is not made twice.** ✔ When the record carries a Container slice, `restoreItem` withholds `props:` and `cast:` from the clone,
whichever of them the ROW states (an overlay naming a key its class does not declare would be told to the author as a mistake).
`clearSeededContents` stays for what a class, a costume or a loadout lays down. It counts nothing: no reader wanted the number, and the unit
test counts what is made and destroyed.

**D16 — Unchanged install (Stage B).** `fingerprint` = hash of the manifest, every file of the pack's three folders and the server
build id. Equal → the pack's rows, class checks and grants are skipped; `ensureOrganizationsResident` still runs. Different →
today's path, class names checked in the same words.

**D17 — The prebuilt test pack is W-B5, droppable whole**, built only if the spike's step 4 has run and held.

## ⭐⭐ Host placement

| New | Host | Claims about every other composer | Share that says yes |
|---|---|---|---|
| `StagedMixin` | `LocationZoneMixin` → `CartesianZone`, `SphericalZone`, their subclasses | every zone that holds rooms MAY state a set; none must | ≈133 of ≈134 zone rows state no line on day one; about a dozen after W-B1. **P2 flag F1** — authored data on the host the owner named; nearest mixin is `StagedMixin` itself, reused |
| `stagedHome` | `PropsMixin`, `StagedMixin` | every staged host says where its set goes | 24 composers answer *myself*; the zone answers otherwise |
| `standChain`, `getStoodMs` | `Zone` | every zone stands with its ancestors | all |
| `judgeWay` | `ExitableMixin` | every place with ways judges the ones an author wrote | every authored way, once; a way made in code answers *fine* |
| `Place.canEvict` veto | `Place` | every place asks its zone | true only for a staged place |
| `hasOwnLight` | `VisionModality` | — | — |

No guard re-narrows a host. Nothing goes on `Avatar`, `Stuff` or a body.

## Convention conformance

`props:`/`cast:` are the designation, now on a zone too. Locations, not rooms. No new module category, no free exported helper. No
new pack import.
**P3** a way to no row → unbuilt + diagnostic; the retired key → refused, three ways; a zone line it may not stage → a diagnostic;
an absent far side to a sync walk → a skip; an act → a load. **P4** none added. **P5** no controller decides.
**P6** a zone's set is not stored; `fingerprint` above. **P7** this build is P7.
Gates: `lint:family`; notably `lint:imports`, `lint:module-scope`, `lint:on-create` (no rise), `lint:mixin-order` and
`lint:hook-chains` (`LocationZoneMixin` over `StagedMixin`; `Place.canEvict` chains), `lint:mixin-clusters`, `lint:field-meta`,
`lint:logic-state`, `lint:silent-catch`, `lint:floating-promises`, `lint:api-gates`, `lint:location-graph` (red W-A1 → W-B1),
`lint:boot-entries`, `lint:schema`, `lint:ceiling-rises`.

## The P questions

| P | Answer |
|---|---|
| P1 | *New substrate*. ⚠ *Reading the far place's row* was chosen here without being put to the owner, and should have been: he refused it (top of this plan). Turned down: `location_graph` nodes for edge truth at install (async Mongo); `DeferredDestinationExit` for ordinary ways (it is for a computed far side). Put to the owner in the hand-off. |
| P2 | *Host placement*: F1, F2. |
| P3–P7 | *Convention conformance*. |
| P10 | No new vocabulary nothing writes. |
| P11 | The walk no longer assumes its host is a container: the host answers (`stagedHome`), inside the primitive. `resolveDestination` is one call; `probe` is the shipped option. |
| P12 | `zonePathFor` answers a path where `resolveZoneForPath` answers an instance; `standSet` is `seedBornWith` on a host with no record; `attachedStood` is the existing kick's promise. |
| P13 | `Zone`: the chain. `LocationZoneMixin` (*the half of a zone that holds rooms*): its set of rooms. `Exitable`: judging its own ways. The envelope's rule stays in `Atmospheric`. Read each header at its wave and move a member that does not fit. |
| P16 | One open, found in W-A4 (top of this plan). Two potter's-shop ways start honoring their authored `media`/`edgeMinutes` (D4). The requirements' *one new line on a zone's row* and *exits are written as now* are superseded by the owner's rulings above; `/finalize` carries them into the subsystem docs. |
| P17 | No event, no broadcast. |
| P18, P20 | No value moves off a row. K9 lists what reads `props:`/`cast:` off rows. |
| P19 | A zone's retain-then-lay-down copies `Persistable`'s; its reason (the shell must exist before its set can be made) holds, more strongly. |
| P21 | `LocationZoneMixin` gains six members for one concern; it is the mixin for it. `Zone` two, `Exit` two. |
| P22 | No shim: the retired key is refused, not read back; `unseen` is deleted at both ends. Deploy: a content reset. |
| P23 | A zone stages only under its own path; a child zone's places lie under an ancestor's path, so an ancestor's holder can hold a child's place in memory. Memory only. |
| P24 | `fingerprint`: one field, in the install's own save; only `PackLogic` writes it. |
| P25 | No code table of content. Second-instance test: another venue's zone row states its own `props:`, no code. |
| P26 | Stage B follows a file move it does not make; its waves take each path from the move. |
| P27 | No outside input. |
| P28 | *A place standing* is produced by: an act through a way, a named far place (D14), a look's light (D10), a start location, a zone's set, an attachment kick, a warren, a restore's container, a boot entry, a harness `stage`. K8 gives each its verdict. |
| P29 | A zone's lines reach only its own path, and standing a thing grants nothing. |
| P30, P31, P33 | No line to a connection, no field naming a person, no private record. |
| P32 | `standChain`'s memo, a zone's retained lines and `getStoodMs` are rebuilt by the next making. `fingerprint` is stored; organization residency is not (D16). |
| P34–P36 | On the `zonePathFor` row. |
| P37 | Checked: what a zone holds in memory is not a fact a person asks of the premises. Whether a room is enclosed is already the PLACE row's (`enclosure:`/`roof:`), which the place itself reads. |
| P38 | On the Fields row. |
| P39 | Nothing is told to anybody. The first-arrival wait is the mover's own crossing. |
| P40 | D4: nothing merges (W-B1 checks each of the 16 far rows for an exit already in the back direction first). `unseen`: both ends of the wire (`packages/types`, server, client) change in W-A1; the pack's two lines with the field in W-B1. Tests about the old forms: in the census. |
| P41 | Nothing is taken up. D15 withholds a row's `props:` only on a clone a record is about to fill. |

## Waves

### Stage A — `packages/server`, `packages/client`, `packages/types` (pushed; not merged)

| Wave | Goal | Decisions | Files | Acceptance | Commit |
|---|---|---|---|---|---|
| **W-A0** ✔ | Freeze today's words; count rows that cannot say whether they are enclosed | D5, D13 | new `world/lounge/__tests__/ways.characterization.test.ts` (bar: `look`, `NavWay[]`, `WayRecord[]`, a locked door, an unbuilt way, a one-way way; a room's `exposure()` with both neighbors standing) + golden; a one-off census of place rows with no `enclosure:`/`roof:` and no biome on row or zone rows, into the Drive record | golden recorded on master's behavior | `test(lazy): the ways' words, frozen` |
| **W-A1** ✔ | Ways wait and read by what you see | D1–D6 | `lib/boundary/Exitable.ts`, `Exit.ts`, `lib/place/Location.ts`, `api/zone.ts`, `platform/idea/api/ZoneLogic.ts`, `platform/idea/registry/LocationGraphRegistry.ts`, `platform/idea/BerthExit.ts`, `packages/types/src/index.ts`, the three client files of D5; tests in the census | one place stands alone; golden byte-equal; no way says *as far as you know*; a row stating `bidirectional:` gets one side and the refusal | `fix(boundary): a way waits for its far side, and reads by its near one` |
| **W-A2** ✔ | Acts, looks and the envelope read what they need | D9, D10, D13, D14 | `platform/idea/api/LocomotionLogic.ts`, `platform/idea/KeptDoor.ts`, `platform/idea/cmd/social/speech/CallController.ts`, `lib/behavior/follows.ts`, `homes.ts`, `platform/idea/api/PerceptionLogic.ts`, `platform/idea/modalities/VisionModality.ts`, `lib/place/Shore.ts`, `lib/biome/Atmospheric.ts`, `lib/ground/Floor.ts` | unit: each K2 row with an absent far side; a lampless room lit from its street; `exposure()` the same with the hall's neighbors standing and not | `fix(boundary): nothing reads another place's row`, then `fix(locomotion,perception,biome): an act and a look stand what they need` |
| **W-A3** ✔ | Zones | D7, D8 | `lib/zone/Zone.ts`, `lib/zone/LocationZone.ts`, `ZoneLogic.ts`, `lib/stuff/Staged.ts`, `Props.ts`, `Template.ts` (`_stageEntries`), `lib/stuff/Place.ts` (`canEvict`), `api/stuff.ts` (singleton tail), `LocationGraphRegistry.ts:506-520`, `platform/idea/api/EmploymentLogic.ts` (`resolveSky`; houses brought current), `backend/AppBootstrap.ts` (log zones stood, slowest) | a place three zones deep stands all three; a zone row with `props:` stands its place from a boot entry and from a first arrival, and the place is not let go; every refusal of D8; the five D7 rows as unit tests; existing staging suites unchanged; with the launch packs, boot stands no Post room | `feat(zone): the chain stands with the place; a zone is staged like anything else` |
| **W-A4** ✔ | Gate (launch rows), restore, imports, harness, the light an occupied room keeps | D12(1), D15 | new gate test; `platform/idea/api/PersistableLogic.ts`; `backend/MediaStore.ts`, `ArchiveStore.ts`; `platform/idea/api/TestHarnessLogic.ts` (`bodyByHandle`; `evict`); wire drives `food-and-drink.dirty:425,1825`, `sanitation.dirty:418,1064-1077,1511`, `front-page.dirty:391-399`, `culture-language.dirty:572,608` | gate green on launch rows but the console case and the lounge's first room; `test:near`; the *Expected red* list brought up to date (the three package suites moved to W-B6) | `perf(persistence,storage): …`, `feat(residency,harness): …`, `test(lazy): one place makes one place` |

### The pack move is in (!961, master `8e3a8f2667`)

Packs are `content/` · `documents/` · `source/` now, and nature's rows are at `/nature`. File paths in this plan for anything under
`packages/content` are from before: find a row, document or class by its ADDRESS with `scripts/pack-roots.ts` (`packFiles`, `rowFile`,
`documentFile`, `sourceFile`). `lint:pack-layout` counts tests that spell a pack's folder, and its limit is at today's number.

### Stage B — after the pack move is merged into the branch (paths are today's; take each file's new home from the move)

| Wave | Goal | Files | Acceptance | Commit |
|---|---|---|---|---|
| **W-B1** ✔ | The rows and readers that assumed a neighbor | D4's 11 + 16 rows and the 4 `false` lines; `lib/place/GraphInvariants.ts`, `scripts/check-location-graph.ts`, their tests; `ExitInstruction` loses the key; `TraversalGuard.unseen` + `water/.../ReachExit.ts:111`, `SeaPatchExit.ts:75`; `transport/.../FerryExit.ts`; `trade-mining/src/lib/Working.ts` (`breathes` decides by the way's path; `airAt` stands authored galleries within the workings first); `trade-apiculture/.../Hive.ts` (an async caller stands rooms in range before the census); `trade-diving/.../Hoist.ts:38`; `trade-haulage/src/behavior/ferries.ts:87`; ⭐ `energy/src/idea/GridCatalogue.ts:1513-1560` (`joins`/`exitsOf` stand every street every feeder names, to check that an exit joins them: delete the check from the runtime, keep the edge as authored, and make it a finding of `lint:location-graph`, which holds both streets' rows); `trade-farming/src/place/Tract.ts`; `test-fixtures` zone rows' `props:` per boot entry (a place whose hands work unobserved → its zone stages it and the entry names the zone; else the entry goes) and for a shore's water | ⛔ never peek: a reader stands what its act needs or does without (below, *For whoever starts Stage B*) · every row of *Expected red* green but the console and the lounge; `lint:location-graph` green; `lint:boot-entries` ceiling falls | `fix(packs): both sides of a way; readers that assumed a neighbor` |
| **W-B2** ✔ | Consoles and the lounge | `tpa/src/thing/TpaTerminal.ts` (no `armNetwork` at birth; `takeItsPlace` only when nothing placed it), `tpa/src/lib/FastTravel.ts:621,688` (⛔ the board and the keyword may not read the routed console's row: *For whoever starts Stage B*, 1; `ride` stands the far console); `panterasbox-lounge/content/world/lounge.yaml` (`props: [/world/lounge/place/bar]`), `pack.yaml` boot entry → `/world/lounge` citing `unobserved-economy`; D11's way, kind row and `restroom.yaml` | ⭐ do the lounge's two lines FIRST: until then a live start stands no bar at all · drive 1 (console), 2, 8, 10; the board word for word; `CONSOLES` and `LOUNGE` empty in the gate | `fix(tpa,lounge): a console stands itself; the lounge stages its bar` |
| **W-B3** ✔ | `lint:lazy-places`; the gate over every pack | `packages/server/scripts/check-lazy-places.ts`, `package.json`, `docs/lint-family.md`; K9's three pack lints read once with a zone row in hand | ceiling = the count after W-B2 | `lint: a person or a thing does not load a place` |
| **W-B4** | Unchanged install; the compiler on use | `platform/idea/api/PackLogic.ts`, `api/pack.ts`, `schema/pack_installs.yaml` + `pnpm gen:schema`, `services/loader/transform.js` | drive 13, 14; restart timed both ways on one machine | `perf(packs): an unchanged pack is not installed again` |
| **W-B5** ⚠ droppable | The prebuilt test pack | from `origin/spike/test-load:packages/server/spike/test-load/`: content-hash rebuild per worktree, a runner hook that refuses a stale or bypassed pack, a line when compiled pieces were turned down, a switch to the ordinary way; `docs/testing.md` | ⛔ only if `step4.sh` ran and held; full suite both ways, same count and results | `test: the server tests load from one pre-built file` |
| **W-B6** | Docs; the one full `pnpm test`, and `lint:family` (neither has run on this branch) | `docs/subsystems/boundary.md`, `zone.md`, `templates.md` (staging on a zone), `residency.md`, `location-graph.md`, `navigation-card.md`, `construction.md`, `content-packs.md`, `live-ops.md`, `fasttravel.md`, `employment.md`, `docs/antipatterns/universal.md`; a line in `staging-slate` § 2 | suite green; MR opens | `docs(lazy): graduated` |

Rough sizes: A0 S · A1 **L** · A2 **L** · A3 **L** · A4 M · B1 **L** · B2 M · B3 S · B4 M · B5 M · B6 S.

## Reachability wiring

| Capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| A way that waits | `go`, every mode | unchanged | the row's `exits:` | `resolveDestination` at the cascade (D9) | — |
| A zone's set | — | — | the zone row's `props:`/`cast:`; `StagedMixin`'s `fieldMeta` on the zone class (without it the applier drops the lines silently: a unit test hydrates a zone row and reads `stages()` back) | `StuffApi.singleton` tail → `standSet` | `stagedHome` refuses what is not the zone's own |
| A field read from its gate | `look <name>` | the scope gather, unchanged | Stage B content (D14) | — | the word must be an object argument |
| Light from next door | `look` | — | the way's boundary | `observe` | — |

## Acceptance-criteria coverage

| Criterion | Wave |
|---|---|
| Launch start makes the bar and what is in it, no other place | W-A1 + W-A3 (no Post room); **met at W-B2** (consoles, the lounge row, the restroom) |
| Front page shows the bar's orders with nobody in | W-A3 mechanism, W-B2 row |
| Restart with nothing changed is faster, both ways measured | W-A4 (stock, imports; counted below) + W-B4 |
| No step waits more than one second after a restart | drive 15 at W-B2, recorded |
| Transcript list unchanged | W-A0 golden, W-A1, W-A2 |
| Full server tests both ways, same count and results | W-B5 (or reported as not run) |
| Zones counted and timed | W-A3 |
| One place that makes another fails the gate; so does a person or thing | W-A4 (places, and whoever is made with one), W-B3 (persons and things) |

## Test & gate strategy

Unit: every K2, K4 and K6 row with the far side standing and not; D3 from both sides; the five D7 cases; D8's table row by row;
`zonePathFor` against `resolveZoneForPath` over the launch rows; D15's count. `pnpm test` (the full run) once at W-B6 and
once at `/finalize`; before that `test:near` at the end of each wave + each touched pack's vitest. Four builds
share the box: one world at a time. The blocking drive runs after W-B2; Stage A runs steps 1, 3–7, 9–12 against the launch world.

| Drive step | Pace | Blocking | Staging |
|---|---|---|---|
| 1 one place, its zones, no other; a shared door; a console | instant · staged | ✔ | `testharness stage <path>`, then eval the standing places |
| 2 start with nobody in; walk into the Post | staged | ✔ | fresh boot; session starts in the lounge |
| 3–5 `look`; lit from the street by day and night | instant / short | ✔ | the harness's clock jump |
| 6–7 call two and three places apart; a smell | instant | ✔ | two sessions |
| 8–10 each kind of way; not built yet; map and route | instant | ✔ | after 10, eval: no place was made; no way reads *as far as you know* |
| 11 a neighbor let go | staged | ✔ | the harness's `evict(path)` (W-A4); and the bar refuses to be let go while the lounge stands |
| 12 weather, draught, fire across a way | short · staged | ✔ | both places stood; and the room's envelope read with the neighbor NOT stood |
| 13–14 restart unchanged; one row changed; a class misspelled | staged | ✔ | the wire harness's restart |
| 15 walk the launch world after a restart; slowest step | instant | ✔ | recorded |
| Soak 1 a week at Dave's Bar | span | soak lane | twin: step 2 + one shift |
| Soak 2 places let go and brought back over days | span | soak lane | twin: step 11 |

## Risks & opens

1. **Wire drives.** The test world loses its cascade in W-A1 and gets its zone lines only in W-B1. The *Expected red* list is built
   from readers, not from a run: expect it to be incomplete, and for a red outside the Stage A packages ask first whether the drive
   reads a place, cast or fixture nobody walked to.
2. **Widening `StagedMixin`'s base.** `Staged.ts:150-153` records that one more level of mixin inference collapses deep stacks
   (`GardenBed`, `PlantPot`) to `never`. If widening the constraint or adding `stagedHome` to `Propped` does that, compose
   `StagedMixin` directly on `CartesianZone` and `SphericalZone` and keep the container default untyped-narrow; the design does
   not change.
3. Withdrawn: D13 reads no far row.
4. **NPCs that wander stand places** (`wanders`, `patrols`, `homes`, `placeOffShift`), and each place stands its houses and staff.
   Not the old chain, but it can re-inflate a world over hours. Drive 15 and soak 2 watch the count of standing places.
5. **`TemplateApi.presentationOf` vs `getPresentation()`** for a place whose name is computed. The W-A0 golden is the check.
6. Stop and ask: any `lint` ceiling that would have to rise; any launch row the gate fails that is not a console or the restroom.

## Deferred seams

| Seam | Slate |
|---|---|
| Work catching up when a workplace loads | `unobserved-economy-slate` |
| A named Staging, restaging, a part's policies — a zone's inline set is its one-node form | `staging-slate` § 2–4 |
| Heat through a wall onto a room not in memory | `lazy-places-slate` (one line) |
| One object per olive; a copied world per drive | `test-time-slate` § 5, 5a |

## Critical files

`lib/boundary/Exitable.ts` · `lib/boundary/Exit.ts` · `lib/place/Location.ts` · `api/stuff.ts:887-1084` ·
`platform/idea/api/ZoneLogic.ts` · `lib/zone/Zone.ts` · `lib/zone/LocationZone.ts` · `lib/stuff/Staged.ts` · `lib/stuff/Props.ts` ·
`lib/stuff/Template.ts:713-951` · `lib/persistence/Persistable.ts:453-507` · `lib/biome/Atmospheric.ts:1300-1420, 1554-1750` ·
`platform/idea/registry/LocationGraphRegistry.ts:482-617, 1043-1066, 1140-1230` · `lib/place/GraphInvariants.ts` ·
`platform/idea/api/LocomotionLogic.ts:289-400, 782-850` · `platform/idea/api/PerceptionLogic.ts:545-556, 1878-1906` ·
`platform/idea/api/CommandLogic.ts:2378-2392` · `platform/idea/api/EmploymentLogic.ts:3155-3195, 5019-5110` ·
`platform/idea/api/PersistableLogic.ts:1063-1158` · `platform/idea/api/PackLogic.ts:3662-3674` ·
`world/lounge/idea/LoungeWarren.ts:313-383` · `packages/client/src/components/nav/Ways.tsx` ·
`packages/content/tpa/src/thing/TpaTerminal.ts:233-255` · `docs/subsystems/boundary.md`, `zone.md`, `templates.md`,
`construction.md`, `residency.md` · `docs/slates/*/staging-slate.md` § 2.

## Drive record

### W-A0 — done

The golden is `world/lounge/__tests__/__snapshots__/ways.characterization.test.ts.snap`, recorded before anything changed: Dave's Bar and
its two neighbors from the shipped rows (less what stands in them), and a fixture hall with a locked door, an unbuilt way, a one-way
way, a threshold into another zone and a plain way; a way whose far side was let go; a way into a place not open yet; and the hall's
`exposure()` with its neighbors standing. **One thing today's words already do:** when a neighbor has been let go, its way loses its name and
says `unseen`. That is the one golden entry W-A1 changes.

**The census.** 398 place rows that are not abstract (and not off-stage). 143 state an `enclosure:` or a `roof:`; 82 state neither and
have no `_biomePath` on the row or on any zone row above. Of the 82, 48 are answered by their CLASS (`Room`, `PersistentRoom`, `Hall`
and `SealedCellar` are roofed over their walls by `roofDefaults()`), so D13's *class default* rung covers them. The other 34 have no
answer, and read today as enclosed, by default:

| Where | Rows |
|---|---|
| kernel and platform | `/platform/place/void`, and the kinds `/platform/place/sandbox/CircleFloor`, `/platform/place/tombstone`, `/platform/place/venue` |
| a trade's kind | `/trade/farming/place/tract` |
| `/world/newbie-wilds/` | `crossroads/hollow`, `hub`, `longmeadow`, `treeline`, `watchpost`; `delve/corridor-1`, `corridor-2`, `corridor-3`, `pit-below`, `vault`, `vestibule` |
| `/world/practicum/` | `casting-yard` |
| `/world/terminus/city/` | `necropolis/ground`, `university-avenue/place/campus-gate`, `wharfside/knackers/place/yard`, `wharfside/tannery/place/yard` |
| `/world/terminus/eternal/` | `campus-farm/place/pit`, `duncan-hall/place/cistern` |
| `/world/terminus/hills/rejection/` | `hush/gallery`, `place/adit`; `ferrow/cage-bottom`, `hush-mouth`, `timbered-drift`, `winze-foot`, `winze-head`; the kinds `ferrow/face`, `fall`, `junction`, `stope` |

All are among the rows `lint:biome-sky` already lists. None is a launch place. W-B1 writes their `enclosure:` and `roof:` (both: that gate
counts a row until it states both); a yard, a meadow, a graveyard and a field are `none`, a working and a cistern their rock.

### W-A1 — done

A row's way is bound by path; making a room makes that room, its zone and the doors in its ways. **The golden:** every entry is byte-equal —
the bar and the hall with nothing standing beyond their ways — but *a way whose far side was let go*, which loses `"unseen": true` and
gains `"destination": "the store"` (its name, off the row).

Decided on meeting the code (what it decided about the far row is withdrawn; see *W-A1, reworked*):
- **Stating the retired key at all is reported**, `false` too (four rows). `opposite:` left `ExitInstruction` now; no row states it.
- **No K2 reader had to be pulled forward.** `isTransientEngagement` runs after the crossing, when the far side stands.

Surprises: light from TWO places away goes with the cascade. The lounge reads 65 lux until somebody has stood the kitchen beyond the bar, where
it read 75: the same band, a page still readable (D10: *one way out, never two*). `verifyOutboundExits` is idle for authored ways, as it was. `lint:location-graph` stays green through Stage A
(its own rule still credits the key); it goes red only when W-B1 changes the rule, in the commit that changes the rows.

### W-A1, reworked — done

The owner refused the record of the far row (top of this plan). `FarSide`, `getFar`, `bind`'s `far` and `farPresentation` are gone. The pair truths
are judged between two standing places (D3), which needed D9's *stand the far side first* in the same commit. What else had to be decided:
- **A way that admits both ground and water does not say it is the water.** Every shipped way into a water has water in its `media:`; so do a
  towpath's and a strand's ways on. Reading `media:` alone made a river bank that has only a towpath think it had a way in, and the water
  pack (`ReachWarren`) then never wired its `river`. So: water and no ground is the water; a bare `swim` tries the rest.
- **The golden, by line** (`destination` and nothing else, but the last):

| Entry | Before | After | Why |
|---|---|---|---|
| Dave's Bar, east | `"destination": "the kitchen"` | — | your map says, once you have been |
| Dave's Bar, south | `"destination": "The Lounge"` | — | 〃 |
| the hall, north | `"destination": "the vault"` | — | 〃 |
| the hall, south | `"destination": "the store"` | — | 〃 |
| the hall, west | `"destination": "the coal chute"` | — | 〃 |
| the hall, gate | `"destination": "the pavement"` | — | 〃 |
| a way whose far side was let go | `"destination": "the store"` | — | W-A1 had taken it from the row |
| a way into a place not open yet | `The coal chute is not open.` | `Chute is not open.` | `farSideName` as it was: the path's leaf when the place does not stand |

⚠ The last one shows whether a place is in memory: it reads *The coal chute* when the chute happens to stand. Left as ruled, and reported.

### W-A2 — done

An act stands the far side, judges the pair, then judges the crossing. A look waits for its horizon, for what is attached (`LocationZone.attachedStood`) and for
its light or a shore's water. `CallController`, `follows` and `homes` no longer throw at a way nobody has taken; a kept door stands the room
inside it and waits for the house that puts the man there. The hall's envelope reads the same with its neighbors standing and not.

Decided on meeting the code:
- **A building's word for a way out of it.** The ruling covers a member (a shared wall). For a path the building does not list, D13 takes the list as
  the whole answer, so it is the outside: without that a shop let go of its street loses the open side and the draught it had. A place in
  no building reads as before. **No launch hall has a structure row**, so none of them gains by this.
- **`Floor.isOnGrade` asks the level, not the place below**, which need not stand (a roof terrace read as ground).
- **A deferred way's `peekDestination` answers the room it faulted in first**, as its `getDestination` does; a pet following through a dorm door needs it.
- **Cost.** A look or a command in a room where nothing needs fetching: the look reads one index lookup a way and one map read on the zone, and asks
  for the room's own light only when a way is missing; a command (`resolveModel`) costs nothing, D14 not being built; a crossing costs one map
  read once its way has been judged.

⚠⚠ **Light: launch places do cross a band, and for the owner to settle.** Measured over the shipped rows, every place of the locality standing against
only the place itself and what its look fetches (lux, band; lamps and mains on, no props or people):

| Place | noon: all standing → alone | night: all standing → alone |
|---|---|---|
| the square | 480 blinding → 80 bright | 363 blinding → 31 lit |
| the other eight streets | 250–480 blinding → 80 bright | 181–363 bright or blinding → 31 lit |
| Buttonwood, the Central Bank, the Prime Minister's office | 330–420 blinding → 150 bright | 213–331 blinding → 150 bright |
| the guild hall | 551 blinding → 150 bright | 463 blinding → 150 bright |
| the Post | 370 blinding → 100 bright | 281 blinding → 100 bright |
| the watch house | 520 blinding → 100 bright | 431 blinding → 100 bright |
| Dave's Bar | 75 bright → 40 lit | the same |
| the lounge's kitchen, the restroom | 75 bright → 10 dim | the same |
| the lounge's office | 65 bright → 40 lit | the same |

- **Fine print wants `bright`**: it cannot be read in the bar, the kitchen, the office or the restroom alone. Walking in from the lounge, the bar and the
  lounge stand and it can. The zone staging the bar (W-B2) does not by itself bring the kitchen to 60.
- **One case goes too dark to describe**: a street at dusk before its lamps are lit, very dim alone at 2.4; 150 or
  more with its lit halls standing, and 7, dim, with them dark.
- The cause is the requirement's own line (*nothing more, if the place has light of its own*): a street has its sky and its lamps, so its look
  fetches none of the lit halls around it, and its light grows as they come to stand. The fetch is not widened.

### W-A3 — done

A place stands with its zones up to the root, a zone is staged by `props:` and `cast:`, and a house is brought current when a room of its stands.

Decided on meeting the code:
- **The composition is the fallback's** (risk 2): `LocationZoneMixin(StagedMixin(SingletonMixin(SpatialZone)))` on the two zone classes, in the
  order `lint:mixin-order` wants. `stagedHome` answers a word, not a container.
- **The chain is not kept as one promise.** A promise shared between chains cannot be seen by the establishment cycle check, and a row under a zone that
  its parent's making needs would wait for ever. Each step goes through `singleton`, which sees the cycle. What is kept is where the parent is filed;
  each field read from above renews it.
- **A place is not `Singleton` by class** (`Location.ts` says why), so *the one of its row* cannot be read off the class. What a host puts in *its own
  place* is stood through `singleton`; a zone refuses a person who is not `Singleton`, and a room its warren makes.
- **A zone with a set is not let go either**, and `Place.canEvict` asks every zone above the place: the one that stages it may not be its own.
- **Where a house is brought current.** Not in the kick `addLocation` starts: that runs inside the place's own making, so a hand fetched there would be made a
  second time beside the room's `cast:` line (#313). `StuffApi.singleton` asks `attachedStood` once the place stands, apart from its establishment, and
  `attachedStood` runs the pass (`EmploymentApi.bringCurrent`, which had no caller, now does the whole of what the hourly tick does for one house). A
  house stood this way also opens its account, so its opening orders do not wait for the hour.
- **`resolveSky` reads the zone's chain alone**, its `_address` for the locality's point; not the room's row (never peek).
- **People first, then places**, so the house that stands with a place finds its hands.

**Every way a person staged by a zone is nowhere**, and what happens: (1) no standing house has them on its roster, or their house or station does not stand
yet: they are in memory and in no place; the keeper is told once, and the house's own pass places them when it stands. (2) On a roster and off
shift, with `offShift: out`: out of the story, as for any hand; nothing is said. (3) Off shift with `offShift: here` and never placed: nowhere until the
first shift; nothing is said. (4) No job, and a home or a visit of their own (`frequents`): only a roster pass reads those, so case 1. (5) One of many
(an Extra, an animal): refused, nothing made. ⚠ A person of the set who dies is stood again by the next place to join the zone, as a fetch to a
shift already does.

**Loose ends of W-A2:** `farSideName` is always the last word of the way's path. What a player reads that changes, when the place happened to stand:
`The coal chute is not open.` → `Chute is not open.`; the ban notice at a door names the place the same way. **Light for acts: no single door,
so not built.** A look at a place stands its light in `observe`; a look at a thing, reading (`canMakeOutMarks`), recognition (`seesAt`), footing and
the live card all ask synchronously; the one async step several share, `preloadForSenseGate`, is also what a smell, a listen and an ambush run, and
those fetch nothing. Recommended instead: the residency sweep already keeps an occupied room warm; have it keep warm, too, the places an unlit
occupied room is lit from. One place (`ResidencyLogic.presenceWalkImpl`), and no act has to ask. **The kept door does not lock:** a walk is only ever
started by a command, a beat or a tick, never inside a making, and a house waits for nobody at its door; shown in `farSide.stands.test.ts`.

**What it costs.** With four zones above a room and all standing, the chain is 0.07 ms a making and a set of ten that all stand 0.03 ms a join (measured under
load). The server typecheck: no error, 225 to 415 s of CPU as the box allows, as before; it holds 5.6 GB, and the merge base 6.0 GB, so both need a bigger heap than Node's default 4.3. ⚠ Two ways of typing this doubled it and more (a hook that answers a
`Stuff & Container`; `StagedMixin` nested inside the zone mixin): over 1,000 s and 5.6 GB, stopped unfinished.

**The world** (every pack and `test-fixtures`, port 2033, a fresh database; the box loaded at 20 to 40): up in 845 s; restarted on the same database, 464 s
and 717 s. The waits for places: 0.5 to 0.7 s. 21 zones over what the boot list names, made in 202 to 270 ms, the slowest 126 ms. 49 of the 373
authored place rows stood minutes after a restart with nobody in the lounge: no Post, no studio, no Market Street hall. Sign in 1.3 to 4 s, the lounge, the
bar with its bartender on shift, and back: each step 0.5 to 2.1 s. No cycle, no late place, nothing of this wave's in the log.
What stood that the boot list does not name: the lounge, the bar, the kitchen, the restroom and the other consoles' places (*Expected red*: the console
chain, W-B2), and ⚠ **one more maker of places, which K1 had down as an act**: the energy pack's `GridCatalogue` stands every street its feeders name
(`exitsOf`, `GridCatalogue.ts:1544`) to see whether they join. It stood `court-street`, `mall-south`, `mall-pool`, `residence-gate` and `square`
of Saxonberg. A feeder's streets join or not by their rows, which is a question for the build (`lint:location-graph` has both). **W-B1.**
⚠ The launch world alone was not booted: with `resolveSky` gone, what stands the bar there before anybody comes is the console chain, by accident, until
W-B2's line on the lounge's row.

### W-A4 — done

The gate stands every authored place of the launch world alone (38 rows) and 35 make no other. Put back, the old eager load turns it red: the
hall with four ways makes its three neighbors, the corner nine places, the square of Saxonberg twenty-one. A thing restored from a record is made
once. The storage library is not loaded after everything the server's entry imports. The harness stands a person's room before it asks for him.

Decided on meeting the code:
- **The console case is three places, not one**, and it is written as what it is: they fail, they fail for their consoles (with the consoles routing
  nowhere they stand alone), and the test goes red when they stop. The lounge's first room is a case of its own, with the two places it brings.
- **`evict` is a route, not a command.** The harness's `stage()` is one too; a command would have needed a view and a row in the platform pack. A named
  place goes as successive sweeps would take it: what is in it first, each thing by its own veto. A place somebody is in is refused first.
- **Who a path belongs to** (`writtenInto`) is the attachment pass's own answer, kept, and only the harness may ask it. A search of the rows is refused
  by `lint:template-scans`, rightly.
- **A restore withholds only the lines the row states.** The cases that could lose something, each a test: emptied, it stays empty; no word about
  contents on the record, the row fills it; no record at all, born with its stock; the room's cast comes back once; a prop the row gained since is
  not in it, **as before** (it used to be made and destroyed). A costume is not touched: nobody who wears one is ever a plain entry of a record
  (cast is skipped, an animal that is kept has a record of its own), and no row outside a place states `cast:`.
- **Light.** The sweep keeps the places an unlit occupied room is lit from, and what is in them. ⚠ Asking whether a room has light of its own reads its
  walls, and they read each neighbor that stands, which counts as using it: so every standing neighbor of an occupied room stays, lit from or
  not, but only the lit-from keep their contents. Nothing is stood; the cost is one question an occupied room.
- ⭐ **`goto <path>` stands a place it names** (`GotoController.placeAt`). Found by driving: once a place waits, `goto /world/…/office` answered *no
  match for…*, which is *not loaded yet* as an answer to something you did, and its help promises *name a location and you land in it*. A place
  only (a person is made by his room), and only where the title at the path lets you go; a refusal reads the same whether it stands or not.
- ⭐ **`stage(path)` with no method only stands the place**, and waits for whoever is due there. An `eval` cannot stand one: the sandbox refuses it,
  quietly when the promise is not read.
- **The drives.** `front-page` and `sanitation` (Stew's round, Dave's office, the lost-and-found box after a restart), `food-and-drink` (the kitchen and
  the bar) and `culture-language` (Dave's office) stand the room first, by `stage(path)` or by somebody walking in. **Run:** `culture-language` alone, a
  whole world on 2033: 17 steps green. 13 and 14 are red, and red on master too, run in this worktree at `8c19116ec2` (13: a bartender asleep behind the
  bar has not been introduced; 14: Dave covers the bar, and is doing something other than the inventory). The week of step 13 took 145 s against
  536 s on master. **Unrun: `food-and-drink`, `sanitation`, `front-page`.** A probe in the same world: a place nobody had stood refused `goto` in the words of
  a standing one, the kitchen was let go by `evict`, the bar was not (*somebody is in it*), and walking east stood the kitchen again.

⚠ **Found, and left:**
- ⚠⚠ **PRODUCT GAP, put to the owner: a hand whose station does not stand goes to the house's room instead** (`moveForShift`, shipped on purpose, with
  a test that says so). It was rare while everything stood. Now, until somebody has opened the office door, a player in the bar reads
  `Here: … and Dave, in the office, going over the books.` (the `culture-language` drive), and because he is being watched there his body keeps time: over
  the drive's staged week he falls asleep on the bar floor, then dies of thirst. Two lines of the requirements pull apart: *staff at work follow the
  same rule as players* (his going to work stands the office) and *the start makes the bar and no other place* (he is on shift from ten). Three ways, none
  built: (a) he goes, and the office stands whenever he is on shift; (b) he is out of the story until his office stands, and there when you
  look in (the cover of an empty bar still brings him); (c) the lounge's row stages the office beside the bar. (b) keeps both lines and
  recommends itself; (c) is content and needs no code.
- **Restaurant Supply makes 2,400 rolls of toilet paper.** `Stock.reset` counts a line in pieces and makes that many stacks: par 2,400 sheets is
  twelve rolls, and it makes 2,400 rolls of 200. Half of what a fresh live world made before this build (2,407 of 4,819) was that. Not this build's;
  reported.

**The live game's start, counted** (launch packs, this worktree's database, clean; the box at 10 to 11):

| | objects made | of them produce | places | pack install | after the boot entries, to ready | ready |
|---|---|---|---|---|---|---|
| before this build, first start | 4,819 | 1,016 | 38 | 47 s | 63 s | 123 s |
| before this build, restart | 3,526 | 2,024 | 38 | 21 s | 33 s | 66 s |
| now, first start | 244 | 0 | `void` | 75 s | 4 s | 101 s |
| now, restart | 243 | 0 | `void` | 31 s | 3 s | 50 s |
| ⭐ tried and taken out: the lounge's row staging the bar, first start | 2,006 | 978 | 15 | 64 s | 26 s | 107 s |
| ⭐ the same, restart | 854 | 222 | `void` and the bar | 27 s | 13 s | 52 s |

The counts do not depend on the box's load; the seconds do (the pack install, which nothing here changed, took 21 s before and 31 s now).
**Nothing stands the bar today**, so the second pair of rows is not the finished figure: the third pair is what W-B2 will ship, and its restart is the
acceptance criterion met (the bar, its staff, what is in it, and no other place). What stood the other thirteen on that first start, all through the
house opening its account and sending its opening orders: the merchant and the greengrocer, whose counters the orders name; the merchant's shop
then asked what power it has, and the grid stood eight streets, five of them in Saxonberg (W-B1); two of them have a console, and the consoles stood the lounge, its restroom and the Trade Court (W-B2). With those two
mended a first start still stands those two shops, once: an order is *something that names a far place*.

**Time** (by the commits):

| Wave | Wall | Most of it |
|---|---|---|
| W-A0 to W-A1 reworked | about 3 h after the first commit (20:58 to 23:59) | the owner refused the record of the far row after it was built; it was built twice |
| W-A2 | about 1 h | `test:near` 27 min; every place of the locality measured for light |
| W-A3 | about 3 h | three worlds booted at 8 to 14 min each; two typings of `stagedHome` that doubled the typecheck, stopped unfinished |
| W-A4 | 2 h (04:23 to 06:25) | `test:near` 19 min, 847 files: 9,665 passed, three red (`check-soak-drives` and `archive.test`, both expected; the gate itself, which did not yet wait for what belongs with a place, mended and run again); the gate test 3 min a run, 2½ of it in the suite; the typecheck 3 to 4 min, five times; the live starts 1 to 2 min each; the drive's world about 3 min to start, then 12 |

### W-B1 — done

Every way is on both rows, the key and `unseen` are gone, and each pack reader stands what an act needs or does without. What each answers with
nothing standing next door:

| Reader | Before | After |
|---|---|---|
| The ferry, a landing nobody has stood | the fare was taken, then the far landing asked for | the landing stands first; one that cannot be made costs nothing |
| Mine air | 0 (blackdamp) three galleries in, and 0 at the adit with the yard not standing | the way out says it is one by its path; the galleries the answer lies through are stood, nearest first, no farther than the first that breathes |
| A face with a gallery beyond it | a face to cut, and one less open side to hold up | open, by the way this working has there |
| The bees' forage | only what stood: a colony starved beside a field in flower | an act at the hive stands the range (minutes and the cap as before); a plain read that finds it unknown reckons nothing and sets it standing |
| The hoist | *There is no bell on the hoist.* | working it stands the water off its edge, and the bell with it |
| The ferryman's bell | fetched, so a second bell hung in no place | found or not: a bell that does not stand was rung by nobody |
| The grid | stood every street every feeder names | stands no street; `lint:location-graph` holds *a line may not leave the road* (`feeder-leaves-the-road`) |

Decided on meeting the code:
- **Making a gallery makes no other**, so at its making a working settles its air only when what stands can answer. Otherwise a body coming in
  settles it, however it came, and so does a swing of the pick (a hand his own row put there never came in). ⚠ For the moment between, the
  air reads as it was left, or as the biome's: at most a second or two, against minutes of breath.
- ⚠ **The first `look` at a hive whose range nobody has stood describes it as it was last reckoned**; the next is current. A look at a thing waits
  for nothing, and that was not widened. `rob` and `split` wait.
- `Exit.crossesZone()` is public (it was private): a working asks its own way.
- **The key is refused however it is set**, `false` too, by the rule and at install. A plan's spine edge keeps it (`origin: 'plan'`), for code made both halves.
- **The houses' boot entries all went but one.** A house stands with the place it runs, so an entry for the place's zone brings both: 67 entries are 37.

**The test world's zones.** Booted, each staging what works with nobody there: `counting-houses` (the showroom, the bank's hall, the Gazette's block),
`goods-yards` (farm, pantry, bottling, brewing and its cold store), `general-store`, `infirmary` (ward, collection), `hearthworks` (cookhouse),
`hollow-mere` (the icehouse, its platform and the crew's shed); and `/world/terminus/city/gazette`, an organization with no premises. **Gone**, for nothing depends on them working unseen:
the mill, the tailor, Crowsfoot, Veshko, Hollis, the oil works, the vintner. Staged and not booted, because a hand there works across two rooms or a
machine draws on another: `brickfield` (temper pit, clamp ground), `sugar-house` (store), `wharfside` (the basin: the quay's water),
`rejection` (assay shed, store), `hearts-delight` (the millsite), `testbed` (its bank, and the lane and the market its power line's
sources stand on).

**Fields.** Staged, so read from the gate at once: the bench field's three from the farmstead yard and the pasture from the dairy yard
(`hearts-delight`), the goat pen from the yard gate (`kestrel-road`). A holding's own copy (the farmstead, the Hinkley house) is made whole by its
warren. **Read only once somebody has been:** the campus field from the campus farm (another zone's ground, which a zone may not stage), its
paddock, the dairy's hay meadow, the Waponi cane pieces and smallholdings, the testbed's pigpen.

**Enclosed or not.** All 34 say it. On the shipped kind `open-ground`: the crossroads' five (three through a
`pinewood` of their own), the casting yard, the knacker's and the tanner's yards, the tombstone, the tract. `none` both ways without its birdsong: the
void and the circle floor. In the rock, by a parent row: `rejection/place/in-the-slate`
(the adit, the Hush, and `ferrow/working`, which the nine workings extend) and `delve/premises` (six). The venue is
`brick-and-slate`, the gatehouse `granite-and-slate`. The necropolis, the slurry pit and the cistern say their own. `lint:biome-sky` falls 37 → 3. ⚠ A zone row's biome is not read by its rooms, though W-A0 and
D13 speak of one *on a zone row above*; no zone states one.

**A shore's water** needs no row: the look stands it (D10).

**Found by driving, and mended:**
- **A turbine house made twice.** The grid stands its sources before anybody has stood the quay, and the quay then laid a second: every read of the
  river threw. `HydroStation`, `WindSource`, `SunSource` and `ManaConverter` are one of their row now, as `Intertie` already was for this reason.
- **A look at a thing** now waits for what a look at its room waits for, its light among it (`observe`): it used to read by whatever stood.
- **The testbed's shop could take no payment**: its houses bank at `testbed-bank`, and a bank is one only while its branch stands. Its zone stages the
  branch. Every launch house banks at the default bank, which needs none. ⚠ A bank a player founds will meet this: a key names no place.

⚠⚠ **Light, again, and now with a case a player meets.** The claims office of Rejection has a jar of glowcap. So it has a light of its own, so a look
fetches nothing, so by broad day the pick on its rack cannot be read by somebody who wakes there: its daylight is the yard's and the
hillside's. Walked into from the yard, it can. This is W-A2's question to the owner (*nothing more, if the place has light of its own*), not
mended here; the drive stands the two places.

⚠⚠ **Found, and left (for W-B2, or the coordinator): the price index.** `reserve.indexBasket` names four Market Street counters, and `priceIndex()` stands
the COUNTERS. With everything standing they were there. Now `reserve`, and the Gazette's editor, make each in no place at all: the Governor's first
`reserve` of a start did not answer in 180 s, and the shop makes its counter again when it stands. Its own comment names the hazard. The likely
mend: the basket names the shops, and the index stands each and reads what it offers. That changes what a published setting says, so it was not done here.

**What was driven.** Each on a clean database. *Same on master* means run there, in this worktree, and red at the same steps.

| File | Run | Result | Red for what, and whose |
|---|---|---|---|
| `boundary` | ✔ | 5 of 5 | |
| `location-graph-content.dirty` | ✔ | 3 of 3 | |
| `metal-chain.dirty` | ✔ | 7 of 7 | and a probe woken in the winze foot: air 0.83, two galleries stood, neither the adit nor the Hush |
| `underwater.dirty` | ✔ | 4 of 4 | |
| `energy.dirty` | ✔ | 6 of 6 | |
| `farming.dirty` · `tracts.dirty` | ✔ | 3 · 11, all | *look* at a field from the yard, with nobody having been |
| `zone-instancing.dirty` | ✔ | 11 of 11 | |
| `apiculture.dirty` | ✔ | 17 of 21 | the torch left to light the close does not light it. Same on master, the same four |
| `farmstead.dirty` | ✔ | 10 of 12 | the scythe is not picked up with a spade and a kit already in hand. Same on master, the same two |
| `ceramics-a.dirty` | ✔ | 4 of 20 | the dug clay never comes to hand, and the rest follows. On master 3 of 20, from the same first step |
| `rubber.dirty` | ✔ | 13 of 21 | payment (mended, above); `mill dandelion` is no verb, the three cures and the latex: same on master; the dry terrace: rain is pinned on another Locality (master did not reach it) |
| `decomposition-content.dirty` | ✔ | 10 of 10 | four were the unlit office (above); the drive stands the two places it is lit from |
| `economic-bootstrap.dirty` | ✔ | 12 of 14 | `reserve` unanswered: the price index, above. The Gazette's second edition: the editor was off looking for somewhere warm; not judged on master |
| `harbors` · `maritime-space` · `metallurgy` · `extraction` · `mind` · `images` · `repair` · `eternal-city` · `ceramics-b…d` · `field-population` · `organism-sleep` · `species` · `idea-rows` · `matter-model-overlaps` · `standing-make-play` · `wearables` · `food-and-drink` · `sanitation` · `front-page` · the drives of `trade-milling`, `-papermaking`, `-printing`, `-textiles`, `-sericulture`, `-sugar`, `-potash`, `-medicine` | — | not run | `mind`, `images`, `species`, `organism-sleep`, `idea-rows`, `ceramics-d` and `matter-model-overlaps` now `stage()` the place they read |

**Soak files for the soak lane** (none was run or changed). They read a place, a person or a fixture by path that nothing may have stood:
`food-and-drink`, `organism-sleep`, `sanitation` (the bar, Stew, the restroom, the city's outfall; its two `!== null` checks pass on `undefined`),
`species` (the plaza and its cat), `wearables`. They start from a premises no longer booted, which a session opened there stands: `whiskey` and
`matter-model-overlaps` (Crowsfoot), `sugar` and `load-on-use` (Veshko).

**Left for others.** `lint:locations` used to skip every row that takes its class from its parent, so the delve, the diggings and the sugar house were
never checked. It judges their ways and cells now, and all are sound; its two rosters do not ask for them, because they would name five kinds nobody
has listed (`/world/lounge/place/side-room`, and four furnished rooms of Seznick House, the farmstead and Hinkley Hills). Adding those is an
exemption, so it is for the owner. The docs that still describe `bidirectional:` (D4's list) are W-B6's.

**Tests.** `test:near` once, 858 files and 42 minutes: 9,757 passed. Of its reds, three files were this wave's pinned counts and a row loader that
skipped `extends:` (mended, and run again). Two stay: `check-soak-drives` (expected), and ⚠ `check-controller-gates`, 11 against a ceiling of 10: the
eleventh is the title check W-A4 gave `goto <path>` (`GotoController`). It was not seen then, because the gate was not named in that wave.
Each pack's own suite, the types of every file changed, and eighteen gates are green. Before the box quieted, tests with a five-second limit failed
on time alone; those files pass with a longer one, but for two cases of `general-store-standup`, whose own limit is 30 s and which took 33 and 42.

**Time.** About 7½ hours, most of it the box: load 20 to 40 until two, one test run of 20 minutes, a typecheck waited for 28. Drives: boot 2½ to 9
minutes, three hours of driving, one of it on master.

### W-B2 — done

**What W-B1 handed on, first.**
- **A thing asked for by its path is found in its place.** `NavigationApi.standInPlace(path)`: what stands is answered as it stands; else the place its row
  is written into is stood, and the thing found there; `null` when its place stands and it has gone. Where that is never leaves the logic
  (`LocationGraphRegistry.writtenInto`, gated to `NavigationLogic`), and an `eval` may not ask. A row two places write in is a kind, and throws. Used by the price index, the harness
  (`bodyByHandle`), a harbor's book (which stood its office first by hand), a keeper's counter, a delver's shelf, the reclaimer's store, a premises'
  drain and a town's commons. `reserve.indexBasket` is unchanged.
- **Why `reserve` did not answer.** It was working all along: one of its four counters is Restaurant Supply's, which restocks toilet paper by the SHEET
  (par 2,400) and made one ROLL of 200 for each sheet short. So 2,400 rolls were made, each merged into the last, before the index could be read. Measured alone, in memory: the
  other three counters 2 to 11 s, that one 98 s. `Stock.reset` counts what is in a stack now, as `onHand` always has: twelve rolls. **Now:** the first
  `reserve` of a second start 39 s and the next 0.2 s, the box at 8; somebody looking about beside it waits 0.17 s (0.10 s quiet), 1.0 s at worst. On a first start, with
  two of the four shops standing and the box at 20, 106 s, then 1.0 s; the looks 0.67 s (0.33 s quiet), 4.9 s at worst. It stands four shops with all they stock.
- **Light.** A look fetches when the room's own light is below the band `lit` (`VisionModality.lightsItself`, in place of `hasOwnLight`), and the residency
  sweep asks the same. Launch readings below. The claims office, woken in by day, fetches its yard and hillside.
- **`goto <path>`**: `ContainmentApi.landingFor(path, by)` decides, and only `goto` may ask. The gate is back at 10.

Decided on meeting the code:
- ⚠ **A fare is on the route too.** A board prints the whole fare (*The Hall ⊙17*), and two parts of it were the far terminal's to say: its arrival surcharge, and the
  height to lift you to. Nothing may read a far terminal, and every line stays word for word. So the surcharge moved, by its own name, from the stop's row to the
  line that goes there (`surcharge:` beside `fee:`; it is still paid to whoever runs the stop): two rows, both test content. And the climb is priced to the GROUND the
  stop's path lies on, its zone's height, which the path tells (`MagicApi.relocationCost({ toGroundOf })`); the gate draws what it quoted. No launch place has either, and every board of
  the test world prints what it did. What that gives up: a stop's holder no longer sets the charge for arriving there, the line's holder does; and a stop on an upper floor is priced as the ground.
- **Whether a cart fits** where it is going is found by riding, in the words it has now. The board no longer withholds its mark for it.
- **A stop is named by the board's own words first** (`market`, `trade court`). A word no line uses (`teleport freight`) is an act that names a far place, so then the far terminals are
  stood and asked, and every word that worked works. ⚠ A caster at a terminal who names a place of his own stands its stops to hear no.
- **The map learns the stop, not the room behind it**: its name, in the town its path lies in, as the owner's ruling has it (*"why would you know it without actually stepping
  through"*). ⚠ A stop you have read of and then visited is two lines on a map, *Market Street (published)* and the corner you walked; they were one.
- **A ticket keeps its gate's name**, so *That ticket is for Gate A.* asks nobody.
- **The way up from the restroom** (D11) is a way by its kind: `MainRoomExit` asks the warren which room is the main one now. It is an ordinary `Exit`, not a
  deferred one, so a look in the dim restroom may stand the room upstairs for its light; `destinationRow` moved down to `Exit` for it.

**The labels written**, each what the board printed:

| Board of | says |
|---|---|
| the lounge | Market Street · The Trade Court · Saxonberg |
| Market Street · the Trade Court | The Lounge |
| the square of Saxonberg | The Lounge · Market Street |
| Gate A (Terminus) | The Lounge · The Last Counted Mile · Hinkley Hills |
| Hinkley Hills · the crossroads | Terminus City |
| the testbed's plaza · hall · yard | The Works, The Hall, The Yard · The Yard · Plaza Gate |

A line with none is told to its keeper (`errors`), and is on neither board nor map. `tpa/source/__tests__/route-labels.test.ts` reads every shipped line beside the name its stop gives itself.

**The live game's start, counted** at `0173ed8c` (launch packs, this worktree's database, clean; the box at 18 to 26, so the seconds are a busy box's).
Beside W-A4's table: objects do not depend on the load.

| | objects made | of them produce | places | pack install | after the boot entries, to ready | ready |
|---|---|---|---|---|---|---|
| first start | 1,960 | 1,016 | `void`, the bar, the office, the kitchen, and the merchant's and the greengrocer's (*Product gaps*) | 452 s (179 s of it work) | 155 s (117 s) | 784 s (370 s) |
| the same, started again | 879 | 222 | `void`, the bar, the office, the kitchen | 80 s (53 s) | 51 s (43 s) | 189 s (133 s) |

An earlier pair at 15, before the street lamps were mended: 1,960 and 873 objects, ready in 231 s and 179 s.

With nobody signed in, both times: `/api/front` has the bar's three orders and its courier run. Wren is behind the bar and Stew on his round (it is midnight on a new world's clock);
Dave is out of the story until ten, and at noon he is in his office (the drive, steps 2 and 15). On the second start nothing of Market Street stands, and of Saxonberg
only the two houses a manifest names.

**Launch readings under the new rule** (each place made alone from the shipped rows, its zone's set with it; lux and band; lamps and mains on; then the same after a look in it).
It takes the place of W-A2's table.

| Place | noon: its own → after a look | night: its own → after a look |
|---|---|---|
| the nine streets of Saxonberg | 39 lit → the same, nothing fetched | 31 lit → the same |
| Market Street: corner, middle, far end | 39 lit → the same | 25 lit → the same |
| the alley, the Trade Court | 89 bright → the same | 50 lit → the same |
| the halls of Saxonberg | 100 to 300, bright or blinding → the same | the same |
| the four back rooms (Post, constables, members, green room) | 50 lit → the same | the same |
| Market Street's five shops | 100 to 150 bright → the same | the same |
| Dave's Bar · the office | 40 lit → the same | the same |
| the kitchen (the bar always stands beside it now) | 50 lit → the same | the same |
| the lounge's restroom | 10 dim → **75 bright**: the room upstairs stands | the same |
| ⚠ a street at dusk, before its lamps are lit | 2 very dim → **153 bright** in the square, its seven halls stood by the one look; 103 on the corner; 5, very dim, in Chamber Row, whose one neighbor is as dark | |

⚠⚠ **The night column was read with the lamps lit, and on a real start they were not** (found by the drive's walk, mended). A town lights, once, at dusk,
the streets that stand. A street nobody had stood by then stayed dark till the next dusk, and the first look in it stood every shop on it for its light: 49 s
to walk onto the middle of Market Street. A street that stands after dusk is now asked for as it stands (`Locality.settleStreetLighting` asks for each
street once a night; `PublicLighting.resolveLightingSupply`). ⚠ In a town lit by oil, the streets already asked come first, whatever their seniority.

So at launch a look fetches for its light in two cases: the restroom, and a street in the minutes between the sun and the lamps (W-A2's *too dark to
describe*, closed). Print still cannot be read in the bar, the office or the kitchen with nobody in the lounge: that wants `bright`, and the rule asks for `lit`.

### ⭐⭐ The blocking drive — the record

`packages/wire/tests/lazy-places.dirty.wire.test.ts`, one whole run from a clean database at `@SHA@`, the box at about 10. Steps 13 and 14 wait for
W-B4 (written, and skipped by name). Numbers are the requirements'.

| Step | What it read | Result | Time |
|---|---|---|---|
| 1 | The rubber works' floor made alone: four ways out, its door stands, its three zones stand, none of its four neighbors. The capital's Square with its console: of the launch world, the Square and nothing else. The shop: the yard gate stands, and making the shop makes no yard | ✔ | 4 s |
| 2 | Before anybody signs in: *Ale, a keg* on the front page; the bar, kitchen, office, and the two shops the opening orders go to. By day, into the Post: it stands, its back room does not. Dave is in his office at noon. The Buttonwood, opened: *barista, behind the counter* | ✔ | 16 s |
| 3 | *southwest and east (the brass-plated door, locked)*; *west, south (the yard gate, locked), and down (the cellar door, locked)*; nothing *as far as you know* | ✔ | 5 s |
| 4 | The hut at noon, its lane let go: *good working light*, and the look stood the lane and nothing past it | ✔ | 3 s |
| 5 | B Street at ten at night, nobody there when the town lit its lamps: lit, and its look stands no hall. The hut woken in reads, word for word, as it did with the lane standing | ✔ after a mend | 21 s |
| 6 | The lot, the plaza, the lane: *From the southeast, a distant shout.* Three off: nothing. ⚠ The lot is NORTH of the lane | ✘ the direction; the rest ✔ | 40 s |
| 7 | The lane smells of nothing in the yard, and the sniff stands no yard; turpentine set down in the yard, and the lane smells it | ✔ | 16 s |
| 8 | Open way, hall doors, the glasshouse vent (out, and not back in), ticket and ride to the works, the ferry to Nesbit's landing. The Square's board names Market Street and does not stand it | ✔ | 69 s |
| 9 | *Nothing lies that way yet.*, and `errors` names the way and the row that is not there | ✔ | 10 s |
| 10 | `map testbed` and `route to the testbed bank` answer; not one place more stands | ✔ | 20 s |
| 11 | The lane let go: the hut's ways and light are as they were, and a shout from the lane is heard. `evict` of a lane the testbed's row stages: *its zone keeps it standing* | @R11@ | @T11@ |
| 12 | The bank has one open side with the plaza standing and without; a storm over the lane reads in the hut; a notebook alight in the works sets light to one in the lane, which is then put out | @R12@ | @T12@ |
| 15 | Second start: only the bar, kitchen and office stand. 58 steps, every one answered. @S15@ | @R15@ | @T15@ |

**Each step has been seen to fail.** In the runs before this one, for a fault of the drive's or the game's: 1, 2, 4, 7, 8, 11, 12, 15. By a change made to fail it, in a
copy since deleted: 3 (the cellar door left unlocked: the line of ways differs), 5 (noon where it was night: the look differs), 6 (the third
listener put one place off: he hears it), 10 (a passage stood between the two counts: one place more), 11 (said, not shouted: nothing heard), 12 (without step 1's reading it
refuses). ⚠ 9's did not take: a way east to the plaza is refused in the same words, because a way that meets nothing on the far side is a stub too; and its second try was stopped by a stray cat.

**What was the game's, and is mended:** a street that stands after dusk stayed dark all night (W-B2's readings, above). Found by step 15: walking onto Market Street at night took 49 s.

**What was the drive's:** it did not let go what earlier steps had stood (4, 7, on a used world) · it forgot that the bar's keeper sends to his suppliers (1) · it looked for
a shopkeeper at Goodkin's, which has machines; every seat on Market Street is for a player (2) · animals are too faint to smell next door (7) · the ticket window's seat is for a drive to fill (8) ·
it read the plaza's console, which the town's own people may have stood already (1, 8) · it expected the bank at a path that is not there (8) · it looked for fire in a look, which
never says a thing is alight (12) · it stopped waiting after 30 s (15) · it timed by a wall clock that steps backward on this box (15).

⚠⚠ **PRODUCT GAP, put to the owner: a shout names the way it LEFT by.** *From the southeast* is the lot's way out, heard by somebody who would have to walk
north. Master does the same: nothing here touched it, three test files say so in these words, `senses.md` keeps it on purpose, and the requirements have a call from next door
word for word as before; but they also want it *from the right direction*. Step 6 asks for the right direction and stays red until it is settled. The mend is small (`AudienceGather`:
carry the way back from the last hop in place of the first way out) and turns `AudienceGather.test`, `Vocal.language.test` and `Bell.test`.
⚠ **The same walk goes by the first way it meets, not the nearest.** From the lane, the hut next door hears *From the north, a distant shout* when the plaza stands (round by its
window) and the words themselves when it does not. So whether a place is in memory shows, in rooms that stand in a triangle. Kept on purpose too (`senses.md`, *order-dependence*). The
mend is `cheapest-first` in place of `depth-first`, which `Traversal` has.

⚠ **PRODUCT GAP: a room in NO building has one open side fewer until its neighbor stands.** The hut reads 1 alone and 2 with the lane standing: warmth and drafts. D13 takes a
building's list as the answer, and the hut has none; **nor does any launch hall** (W-A2). Step 12 reads a room that has one. The likely mend is content: a structure row for each hall.

⚠⚠ **NOT MET: *no step a player takes in the launch world waits more than one second after a restart.*** With the lamps mended and the box at 8 (step 15,
the whole test world), 58 steps: the middle one 0.2 s, and four over a second: into the greengrocer's 11 s, two more on Market Street 2.5 and 2.1 s, one in the lounge 1.2 s. On a
busy box (10 to 20) the same walk read 58 s, 3.5, 2.5, 1.9, 1.5 and 1.2, the middle one 0.4 s. What is left is a shop's own stock: the greengrocer's wall is 72 bags and jars, a
thousand pieces, each restored as an object of its own, and the first to open the door waits for all of them. Two things in a profile of it: about a seventh of the time is
`import()` of a class already loaded, asked again for each piece (`loadClassByPath`), and up to a tenth is the commands of whoever stands there worked out again for each
(`applyContainmentDelta`). Both are *making one object cheaper*, a non-goal here (`test-time-slate` § 5a).

**`lint:wire-content` is red on purpose, 149 against 147**, for the two files this build adds and nothing else: this drive and `lazy-places.soak.dirty`. Both name launch places. The testbed cannot
serve: steps 2, 5 and 15 are about the launch world's own start, its lamps and a walk from end to end, and the soak's S1 is a week at Dave's Bar. Steps 1 and 8 name the
reference world for a place with four ways under three zones, a one-way way and a ferry; testbed places could be written for those, and the count would not move while the others stand. A rise is the owner's.

### ⭐⭐⭐ For whoever starts Stage B

Read the top of this plan, then this. Everything in Stage A is on `build/lazy-places`, pushed and not merged; it waits for the pack move to be on master.

1. **Never peek.** No code reads another place's or thing's row, or asks the location graph, to learn about it. If an act needs to know, it loads the
   thing and asks it; if nothing needs it, it is done without. The zone of a path is the path's own fact (`ZoneApi.zonePathFor`). The one exception
   is a player's command that looks INTO the next place, and no command does that today. Every reader W-B1 lists is mended by one of: load what
   the act needs (the mine's authored galleries, the hoist's far bell, the bees' rooms in range, the ferry's landing before the fare), go by the way's own
   path (`breathes`), or drop the question (the grid's streets: a build check). ⛔ W-B2's line *board and keyword read the routed console's ROW* was
   written before the ruling and is a peek: **a board's stops are the console's own `routes:`**, but the name it shows for one is today the far console's (`boardLabel`). The requirements say a board
   reads word for word as before and that it *reads records*; the later ruling says nothing reads another place's record to learn about it. Put that to the
   owner before the code (the name on the route line of this console's own row is the nearest answer that satisfies both). Riding, and naming a stop
   to ride to, loads it.
2. **Where a way leads is named from the player's own map**, by the client. The server sends no far name; a refusal names the last word of the path.
3. **`look <field>` has no words on this side** (D14). Nothing matches, so nothing loads. It is content: the yard says the words, or the zone stages its fields.
4. **First in Stage B: the lounge's row stages the bar and the boot entry names `/world/lounge`.** It was tried here (above) and works. Until then a
   live start has no bar, no orders on the front page and nobody trading.
5. **Light is a question for the owner, not a wave.** The lounge's kitchen and restroom read *dim* on their own, and print cannot be read there. He has
   been told that a lamp of their own will be PROPOSED; nothing is decided, and nothing is to be written until he says.
6. **Dave's office**, above, is a product gap waiting for the owner; W-B2 carries out the answer. Any house with a seat whose `station:` is not its first
   room has the same question (the lounge's cook and kitchen; the rounds of the test city).
7. The gate (`world/__tests__/lazy-places.gate.test.ts`) holds any new launch place the day its row lands. When W-B2 mends the consoles it goes red
   until `CONSOLES` and `LOUNGE` are emptied; that is the sign it worked. It reads `packages/content/*/content` through `pack.yaml`: the pack move
   must leave it finding the packs (it fails on an empty install, it does not pass).
8. Drives: a drive that reads a person, a box or a room by path walks somebody there first, or loads the ROOM, never the person or the box
   (`testing.md`): `stage(path)`, `goto <path>`, a session opened there. `evict(path)` lets one go.
9. Of the author's other words that take a thing by its path, only `goto` was mended, because its help promises it; the rest (`clone --into`, `goto
   --subject`, `scry`) find what stands, as they always have.
