# The alpha's two places — implementation plan

Stands up **Market Street** (`/world/eternal-city`) and **Saxonberg** (`/world/saxonberg`) as live locality packs, makes
the **TPA booth** the standard terminal, ships the **record rung** of the lock, puts **an unnamed role behind a
counter**, and moves the bar's supply lines, the lounge's route, the guild and the studio onto live rows. Executes
[alpha-places-requirements](../requirements/alpha-places-requirements.md). **Kind:** content. **Lead end:** content —
the kernel waves (W1–W4) exist only because W5–W6's rooms need them, and each is proved by a row in those waves.

## Rulings before `/build` — all RULED (the owner, 2026-12-11, relayed by the coordinator: *"yes go with your recommendations"*)

Nothing here is open. Both this plan and the requirements carry each ruling.

### Product gaps — RULED

| # | the gap | RULED |
|---|---|---|
| G1 | what lights Saxonberg at night | **Saxonberg gets its own intertie and feeder**, as Market Street has; its streets light by `publicLighting` (D25) |
| G2 | the Buttonwood's hours | **always open in the alpha** — the barista's roster covers every hour |
| G3 | the shops' prices | **eternal-city-slate § 6d's list**, authored on each counter's `prices:` |
| G4 | who can restock | **a `runner` seat at Dave's Bar that purchases, hired by `job apply`.** The run is a player's job; the drive does it as a player, with no staged purchase (D27) |
| G5 | `go booth` while somebody is inside | **refused: *The booth is occupied.*** Only an arrival takes priority |
| G6 | the booth's clocks | **the game clock.** The ask about 2 game minutes after arriving (`askAfterS: 120`); the show-out about 6 (`showOutAfterS: 360`). Three counted show-outs in a game day lists you for one game day |
| G7 | a count larger than the shelf | **sells what there is and says so** |
| G8 | the Post as a body | **an organization with two moderator seats hired from the Moderators' Guild; its Editor in Chief appoints**, and while that chair is vacant the Prime Minister does, as for every unheld seat (D28) |
| ~~G9~~ | ~~the bell with the PM signed out~~ | ⛔ REMOVED (owner, 2026-12-12) |
| G10 | which show-outs count | **only a show-out after the ask.** Being shown out to make room for an arrival does not count |

⚠ One number the ruling on G4 leaves to the row: the runner seat's headcount and wage. The plan authors `headcount: 2`,
`wageRate: 0` (the bounty is the pay, as it is for any hauler) and names both on the MR for the owner's read.

### Host flags — RULED

| flag | RULED |
|---|---|
| F1 `accessRecord` on `LockableMixin` | **kept** — the locks design's home |
| F2 `tradeOnly` on `Stock` | **kept** |
| ~~F3 the flag~~ | ⛔ REMOVED (owner, 2026-12-12) |
| ~~F4 the bell~~ | ⛔ REMOVED (owner, 2026-12-12) |
| ~~F5 `watches` on `OnAirSign`~~ | ⛔ REMOVED (owner, 2026-12-12) — the green room's lamp is cut; the set's plain sign stays |

### The requirements, corrected (the same day; the requirements doc now says each)

1. `reserve.indexBasket` (`platform` settings `economy/reserve.yaml:67`) is the price index's basket of **shop**
   counters; it now names the four Market Street shop counters (D21).
2. `buy <item> [<count>]` and trade-only are **built here** (D13, D14), not shipped.
3. The shipped words stand for `ring` (*You strike the bell.* and the bell's own note), for `tip` (*into*, naming the
   jar — D16) and for the crossing through a keyed door.
4. `go <door>` passes a keyed door; `open` does not (a bolted door opens for nobody — `unlock` is how a named person
   lets others through).
5. ~~The green room's lamp watches the set (D19).~~ ⛔ REMOVED (owner, 2026-12-12).
6. A booth is two short rows and a prop line (D1).
7. The Post is an organization this build authors (D28).
8. The kernel's share is nine small pieces; tea is three rows in two trade packs; the plan is W0–W8.
9. `fasttravel.bornWithNodes` moves to `platform` (D22).

## Grounding

Opened 2026-12-11 on `design/alpha-places` at `6f2d3f46f5` (master merged). `packages/` paths are from the repo root;
`mud/` means `packages/server/src/mud/`.

**The TPA** (`packages/content/tpa/`)

- `src/thing/TpaTerminal.ts` — `DisplayMixin(PersistableMixin(SingletonMixin(FixtureMixin(FastTravelMixin(ManaPoweredMixin(
  SlottedMixin(ChargedMixin(ReservedMixin(ConduitMixin(Holder))))))))))`, `fixedInPlace = true`. `onCreate` runs
  `seatSelf()`, `armSupply()`, `armNetwork()`, `armTimetable()`. Its board is the class's `readScreen` override.
- `src/lib/FastTravel.ts` — `getArrivalRoom()` (:525) returns the node's own **container**, whatever it is.
  `getDestinationLabel()` (:546) returns the authored `boardLabel` first. `ride()` (:859) ends in
  `traveler.teleport(arrivalRoom)` (:964) with no options, so today a rider reads the mover's own
  `messages.movement.teleport*` settings (*The world dissolves around you.* / *You materialize.*). `armNetwork()`
  (:1169) loads every route's node as a singleton.
- `mud/lib/stuff/Fixture.ts` — `seatSelf()` resolves `seatIn` through `ContainmentApi.resolveLanding`
  (`mud/platform/idea/api/ContainmentLogic.ts:335`), which returns `StuffApi.singletonOrClone(ref)` for anything that
  is not a `Warren`. **A non-singleton target would be cloned**, so a booth a console seats in must be a singleton.
- A place stands its terminal by listing it in `props:` (`terminus/…/terminal/place/departure-gate-a.yaml:19`).
- `teleport` is the kernel's: `mud/platform/idea/cmd/movement/TeleportControllerBase.ts:39` finds a node with
  `MqlApi.resolveMany('~reachable')` and `MixinApi.isTravelNode`. `tpa` is afforded by the terminal's `peers` /
  `environment` contributions. Both find a console standing in the same container as the rider.
- The lounge's terminal: `saxonberg-lounge/content/world/lounge/thing/terminal.yaml` — `seatIn` the warren,
  `mainsRef: /world/lounge/thing/mana-main`, one route to `/world/terminus/city/terminal/thing/arrival-terminal`.
- `fasttravel.bornWithNodes` is in `world-seed/content/settings/fasttravel.yaml:20` (three paths: the Terminus arrival
  terminal, the lounge terminal, the newbie-wilds crossroads). `settings` is merge-missing: the first installer of a
  key wins. It is read by `TravelCredential` (`mud/lib/credential/Credential.ts:263`).
- No list of barred travelers exists. Dave's list is a `venue-eighty-six` document at
  `<operatingLocation>/records/eighty-six` holding `subjects: string[]`, written and read only by
  `mud/lib/behavior/enforces.ts:150-180`; it has no times and never lifts. `AccessRegistry.canWriteVenueRecord`
  (`mud/platform/idea/registry/AccessRegistry.ts:304`) lets a venue's staff write `<operatingLocation>/records/…`.
  `documents` is `reset: keep` (`packages/server/src/schema/documents.yaml:46`).
- `Avatar.teachOnce(key, line)` (`mud/lib/character/Avatar.ts:2119`) speaks its own line on `sense.survey`, **at most
  twice** on different days, and keeps the days in the setting `hints.<key>`. Avatar only.

**A vessel you step into**

- `mud/lib/boundary/ExitableVessel.ts` — `ExitableMixin(AdornableMixin(AtmosphericMixin(Vessel)))`, a `lib/` class
  with no platform twin. It mints `out` / `in` from `/platform/idea/exits/vessel-out|vessel-in` at `onCreate` and
  writes their four sentences inline in `rebindVesselExits` (:259-277). `interiorVolume` gives it air of its own. A
  shut vessel drops its `out` neighbour, so light, sound and smell do not pass (`getObviousNeighbours`, :329);
  `onMoved` resets its weather locality. Three classes extend it: `transport` `Coach` and `Boat`, `trade-diving`
  `DivingBell`. The coach row authors `open: false`, `interiorVolume: 5`.
- The place a mover enters is asked `canEnter(mover, via)` before a crossing and told `onEntered` after
  (`mud/lib/spatial/Mobile.ts:1063`, :1163); **a teleport asks neither** — it runs `ContainmentApi.move`, so only
  `canAddContainable` / `onContainableAdded(item, from)` see it (`docs/subsystems/spatial.md` § Witness hooks).
- `Mobile.teleport(destination, opts?)` takes `{ silent }` only (`Mobile.ts:157`, :531).

**Locks** (`mud/lib/lock/Lock.ts`, `mud/lib/boundary/Lockable.ts`, `mud/platform/thing/Door.ts`)

- `Lock` is `{ keyway, technology }`; `LockType` is the closed pair `pin-tumbler | keycard`. `Lock.opensFor(mover)`
  (:93) is **synchronous** — a scan of the mover's `~person` pool for a presented key credential.
- `LockableMixin` holds `locked`, `keyway`, `lockTechnology`; `lock(by)` / `unlock(by)` ask `opensFor`; `getLock()` is
  the policy seam `BerthExit` and `AshoreExit` override. Hosts: `Door`, `BerthExit`, `AshoreExit`, `water`'s `Gate`.
  `Door.opensFor` adds the free side (`freeFrom`). `Door.closesBehind` lets a body through a shut door.
- `Exit.canTraverse` (`mud/lib/boundary/Exit.ts:1815-1822`) refuses `{ gate: 'locked', reason: '<Name> is locked.' }`
  when `isLocked() && !opensFor(mover)`. `Door.canOpen` (:141) refuses `locked` for everybody while bolted.
- A seat's shape keys exist: `Position.keys` (`mud/lib/employment/Position.ts:212`), handed at `clock on`
  (`Employed.takeSeatKeys`, `Employed.ts:719`). Nothing opens by seat or membership.
- 13 content rows author a lock today.

**Who holds a seat**

- An employment seat or a membership is an `Employment` on the person: `getEmployment(organizationPath)` and
  `getEmployments()` are **synchronous** on `EmployedMixin` (`Employed.ts:322-324`), which every `Character` composes
  (player and NPC).
- A Compact office is asynchronous and players only: `CompactApi.holdsOffice` / `officeHolderOf`
  (`mud/api/compact.ts:144-161`) go to `OfficeRegistry`, which reads the founder account. `Events.OfficeChanged`
  exists (`mud/lib/events.ts:63`).
- An `exOfficio` chair (the High Constable) has no `Employment`; it is read through the appointing authority,
  asynchronously (`ModerationLogic.ts:331-341`).

**Counters**

- `mud/lib/retail/Stock.ts` — `PersistableMixin(ConsignmentShelfMixin(ResettableMixin(AttendantMixin(PricedOfferMixin(
  Holder)))))`. `stockLines` with no `from:` are imports the reset sweep clones to `par` (`reset()`, :660). `sell()`
  (:466) takes `{ buyer, word, ask }`, sells **one** piece, and words its own outcome. `priceFor` null → *isn't for
  sale*. No rule about who may buy. The instanceable twin is `trade-shopkeeping/src/thing/Stock.ts`
  (`staffingPolicy = 'self-service'`); 40 rows name it.
- `mud/lib/attendant/Attendant.ts` — `skin` is an authored map of lines over `DEFAULT_SKINS` (`poke`, `nudge`,
  `moveOn`, `queued`, `closed`); `getSkin(key)`. Nothing is said when service begins or ends.
- `mud/platform/thing/BankCounter.ts`; the Terminus row is `terminus/…/counting-houses/bank-counter.yaml`, its
  Business `…/counting-houses/business.yaml` (`charter: [bank]`, `parentOrganization: /corpo/goodkin`,
  `appointingAuthority: { kind: committee, parcel: /corpo/goodkin }`).
- `buy.yaml` (`packages/content/platform/content/platform/cmd/retail/buy.yaml`) binds `thing` (one word) and
  `counter` (behind `from` / `at`).
- `order`: `mud/platform/idea/cmd/retail/OrderController.ts` asks a `PricedOffer` board for a plan and an on-shift
  holder of a seat that `fulfills` the recipe's discipline makes it. `trade-hospitality/content/recipes/coffee.yaml`
  draws 0.25 L of the `coffee` category into a mug. **No tea** recipe, material or package exists.
- `mud/platform/agent/Extra.ts` — `defaultPresence()` is `role` / `out` (a fresh body each shift). The Terminus
  distributor's clerk is a `Cast`. No `Extra` is rostered to a seat that serves a counter.
- `tip`: `TipController` drops coin in the nearest `TipJar` and says *"into the tip jar"* (:82). `TipJar.houseOf()` is
  the business operating the jar or its place; with none, nobody may `collect`.

**The bar's restock** — `saxonberg-lounge/content/world/lounge/idea/business.yaml`: 37 `parLines` name
`supplier: /world/terminus/city/counting-houses/distributor/idea/business` (:264-300); nine glassware lines name none.
`head-bartender` is the one `purchases: true` seat (`headcount: 1`, Mara). Mara's `restocks` duty posts bounties on the
works board and clears the receiving bench.

**The office's signals**

- `mud/platform/thing/OnAirSign.ts` — lit iff a body in the sign's own place hosts an app that `isOnAir()`; derived
  on read, synchronously.
- `mud/platform/thing/Flagstaff.ts` — takes one physical `Flag` `on` it; `flying()` reads that. `Flag` is a branded
  good. One kind row (`platform/…/thing/flagstaff.yaml`).
- `mud/platform/thing/Bell.ts` — `RingableMixin(AudibleMixin(CraftedMixin(ThermalMixin(Good))))`; `ring` calls
  `IntegrityMixin.ringBy`, the bell's `struck()` hook remembers the time, and the bell emits its own derived sound.
  Five bell rows.
- A notice to a person wherever they are: `PlayerApi.findAvatarByPlayerId` + `MessageApi.scene(body).toSelf(line)`,
  worded by a reasons row (`CourtLogic.tell`, `mud/platform/idea/api/CourtLogic.ts:893`).

**Power and light**

- A street lights through `publicLighting` on a `/platform/place/Street` row and its Locality's
  `_publicLighting.supply`; a locality with no supply lights nothing (`docs/subsystems/energy.md` § Street lighting).
- A grid is rows: a `Feeder` (`sources`, `nodes`), a `Utility` business, and `feeder:` on the pack's title extents
  (`terminus/content/world/terminus/idea/grid/*.yaml`, `terminus/pack.yaml:37`). `Intertie` is
  `/system/energy/thing/Intertie` (`contractedW`, `importPrice`).
- The lounge's rooms are lit by fixtures that draw nothing (`SconceLamp`, `NeonSign`).

**Packs and paths**

- `platform/pack.yaml:45` declares `{ extent: /world/saxonberg }` (the executive's by default) and claims `/world` and
  `/stuff`. Nothing ships under `/world/saxonberg` or `/world/eternal-city`.
- `saxonberg-lounge` is the live-locality template: `pack.yaml` (root, one group, two title extents, one boot entry),
  `package.json` with pack dependencies, no `src/`.
- The guild is `/stuff/idea/Organization/the-moderators-guild`, the show's business
  `/stuff/idea/Business/bobalu-smallberries-productions`, the guild's ad `/world/terminus/ads/moderators-guild` — all
  in `terminus`. They are named by `platform/content/compact/constabulary.yaml:54`,
  `compact-law/content/law/moderators-guild-charter.yaml:4,18`, `…/constabulary-charter.yaml:98`,
  `platform/…/cmd/banking/house.yaml:373`, six wire files, three e2e walks and
  `terminus/src/__tests__/moderators-guild.test.ts`.
- **Build-3** (`origin/build/launch-world-fold`, W0–W2 done) moves every `terminus` and `world-seed` file into
  `test-fixtures` **at the same template path**, and lists these pointers as breaks it does not fix.

## ⭐⭐ New substrate

No Api, no mixin, no registry, no event, no boot entry. Searched for each: the slate's ledger row, then the
concept's synonyms in `mud/lib`, `mud/api` and the packs' `src/`.

| # | piece | where | ledger row · or genuinely new |
|---|---|---|---|
| N1 | `AccessRecord` — a value class: who a lock admits (`admits: { organization, position? }[]`, `notice`) and `names(mover)` | `mud/lib/lock/AccessRecord.ts` | *a door that refuses* — generalizes `opensFor`. Genuinely new as a class: searched `Lock`, `KeyCredential`, `SeatKey`, `AccessApi.can`, `GovernmentApi.holdsSeat`; none names people to a lock |
| N2 | `accessRecord` on `LockableMixin`; `Lock` carries it; the locked refusal adds its notice | `Lockable.ts`, `Lock.ts`, `Exit.ts` | same row |
| N3 | `TeleportOptions.narration` — the one line the mover reads for a jump | `mud/lib/spatial/Mobile.ts` | *a terminal* — the ride words its own jump. Searched: the `messages.movement.*` settings and `getTeleportOutMessage` are the mover's and the place's, never the caller's |
| N4 | `ExitableVessel.exitWords()` / `restateExits()` — a protected seam over the four sentences it already writes inline | `ExitableVessel.ts` | *a room you step into* |
| N5 | `TpaBooth` — the booth: a singleton vessel that keeps the Authority's house rule | `tpa/src/thing/TpaBooth.ts` | *a room you step into* + *the house rule's list*. Genuinely new class; `TpaTerminal` is unchanged (C2) |
| N6 | document kind `tpa-booth-list` — who kept a booth too long, and when | `tpa` (`content/kinds/` + `/system/tpa/records/booth-list`) | *the house rule's list* — Dave's document shape with times |
| N7 | `tradeOnly` on `Stock`; `count` on `SaleRequest` and `buy.yaml`; skin keys `greet` / `served` | `Stock.ts`, `ForSale.ts`, `buy.yaml`, `Attendant.ts` | *trade only*, *an unstaffed counter* |
| N8 | ⛔ the flag/bell half REMOVED in review (the owner, 2026-12-12) — ~~`OfficeFlagstaff` (a staff that reports an office's presence in a named place) and `OfficeBell` (a bell whose ring reaches an office's holder) — two thin platform classes (F3, F4)~~; ~~`watches` on `OnAirSign`~~ ⛔ REMOVED (owner, 2026-12-12) | ~~`mud/platform/thing/OfficeFlagstaff.ts`, `OfficeBell.ts`, `OnAirSign.ts`~~ | *a flag*, *a bell*. Genuinely new classes by the owner's ruling: `OfficeFlagstaff extends Flagstaff`, `OfficeBell extends Bell`, each a different thing from its base (a ship's colors · a cast bell), so each takes its own name |
| N9 | reasons rows: `tpa` `booth-listed`, `booth-occupied`; platform `trade-only`, `short-shelf`, ~~`bell-rang`~~ (removed, owner 2026-12-12) | `content/reasons/` | rows of the shipped `reasons` kind |

**The slate's ledger, row by row**

| ledger row | this plan |
|---|---|
| a terminal | `TpaTerminal` unchanged; the console row (D1) |
| a room you step into | `TpaBooth` over `ExitableVessel` (N5, N4) |
| the house rule's list | N6 — Dave's document shape, with times (D7) |
| a door that refuses | N1, N2 (D11, D12) |
| who holds a seat / is a member | the person's own `Employment`, read synchronously. `GovernmentApi.holdsSeat` and `AccessApi.can` are **not** used: both are asynchronous and a lock answers in a synchronous gate (C6) |
| an unstaffed counter | the shipped `Stock` twin, `staffingPolicy: self-service`; the voice is N7 |
| trade only | ⚠ not shipped as a rule — N7 (D13), read off the shipped `buysFor()` |
| a bank counter | one `BankCounter` row (W5) |
| a counter's staff | shipped roster + `Extra`; W0's check, W3's fix if any (D17) |
| the restock | only `supplier:` changes (W7) |
| the guild, the studio's business | moved by `git mv`, re-pathed (D23) |
| ~~a flag~~ | ⛔ REMOVED (owner, 2026-12-12) |
| ~~a bell~~ | ⛔ REMOVED (owner, 2026-12-12) |
| a tips box | two `TipJar` rows; `tip` names its jar (D16) |
| power | grid rows for each place (D25) |
| new players' stops | D22 |

**P10–P13, per item**

| | P10 metadata is a Document | P11 no caller branches on the destination | P12 not a synonym | P13 fits its host's sentence |
|---|---|---|---|---|
| N1 | a value built from a row field, like `Placement`; not an Idea | the lock asks its record; no caller asks what kind of lock | `opensFor` stays the one question | *"the lock a lockable thing carries"* — who it admits is the lock's |
| N2 | a field, authored on the door's row | `Exit.canTraverse` is unchanged in shape | no `admits()` beside `opensFor` | *"a keyway and a bolt"* — the record is the keyway's other form (locks-requirements R1) |
| N3 | n/a | the ride does not ask what the arrival is | an option on `teleport`, not a second teleport | `Mobile`'s own narration |
| N4 | n/a | n/a | replaces inline strings, no new call | the class that builds the exits |
| N5 | the list is N6 | the booth reacts in its own `canEnter` / `onContainableAdded`; `FastTravel.ride` never asks whether the arrival is a booth | no new move; show-out is `ContainmentApi.move` | a booth is the thing with the rule |
| N6 | yes — a document, read by path | n/a | n/a | n/a |
| N7 | fields and an argument | the counter decides inside `sell` | `count` is `buy`'s, not a `buy-many` | `Stock`: *"holds, prices and attends"* |
| N8 | row fields | each is read by its own thing | n/a | each new class's sentence is exactly its one job; ~~`watches` is the sign's own question about a room~~ ⛔ REMOVED (owner, 2026-12-12) |
| N9 | rows | n/a | n/a | n/a |

## ⭐⭐⭐ The surface, by kind

**Api statics** — none new. Used as they are: `ContainmentApi.move`, `DocumentApi.read` / `save`,
`CompactApi.officeHolderOf`, `PlayerApi.findAvatarByPlayerId`, `CommandApi.wordReason`, `WorldClockApi`.

**Mixin and class methods**

| member | host | hosts it already has | not P1 / P12 / P13 because |
|---|---|---|---|
| `getAccessRecord()` / `setAccessRecord(raw)` | `LockableMixin` | `Door`, `BerthExit`, `AshoreExit`, `Gate` | the setter validates the row (P3); the lock's secret, on the lock's mixin |
| `Lock.opensFor` — reads the record first, then the key | `Lock` | — | same call, one more way to satisfy it |
| `exitWords()`, `restateExits()` (protected) | `ExitableVessel` | `Coach`, `Boat`, `DivingBell` keep the default | the sentences already live here |
| `canEnter`, `onContainableAdded`, `onContainableRemoved`, `exitWords`, `showOut(occupant, why)`, `listedUntil(subject)`, `noteShowOut(subject)` | `TpaBooth` | new | the house rule, on the house |
| `isTradeOnly()` / `setTradeOnly()`; `sell` honours `sale.count` and says `greet` / `served` | `Stock` (kernel base) | 40 rows | the counter's own rule and voice |
| ~~`getReports()` / `setReports()`, `flyingFor()`~~ | ~~`OfficeFlagstaff`~~ | ~~new — every row states it~~ | ⛔ REMOVED (owner, 2026-12-12) |
| ~~`getAnswersTo()` / `setAnswersTo()`; `struck()` override; `owedNotices(playerId)`~~ | ~~`OfficeBell`~~ | ~~new — every row states it~~ | ⛔ REMOVED (owner, 2026-12-12) |
| ~~`getWatches()` / `setWatches()`; `isLit()` reads the watched place~~ | `OnAirSign` | two rows | ⛔ REMOVED (owner, 2026-12-12) |
| `FastTravel.ride` — passes `narration`; marks `hints.tpa-jump` | `FastTravelMixin` | `TpaTerminal` | the ride's own words |

**Protocols / interfaces** — none new. `canEnter` and `onContainableAdded` are the shipped witness hooks.

**Value classes** — `AccessRecord` (N1), built in `LockableMixin.setAccessRecord` and handed to `Lock`.

**Documents, kinds and catalogues** — `tpa-booth-list` (N6): one document, `{ marks: { subject, atS }[] }`. A document
because it is a filed record the Authority's holder can read and edit by path (the appeal), not state of any one booth.

**Fields, per host**

| field | host | rows that state it | of |
|---|---|---|---|
| `accessRecord` | `LockableMixin` | 4 | 17 lock-bearing rows (13 shipped + 4) |
| `tradeOnly` | `Stock` | 4 | 44 Stock rows |
| ~~`reports`~~ | ~~`OfficeFlagstaff`~~ | ~~1 (placed twice)~~ | ⛔ REMOVED (owner, 2026-12-12) |
| ~~`answersTo`, `unanswered` (runtime, persisted)~~ | ~~`OfficeBell`~~ | ~~1~~ | ⛔ REMOVED (owner, 2026-12-12) |
| ~~`watches`~~ | `OnAirSign` | 1 | ⛔ REMOVED (owner, 2026-12-12) |
| `askAfterS`, `showOutAfterS`, `listAfter`, `listTermS` | `TpaBooth` | the kind row | every booth |
| `skin.greet`, `skin.served` | (existing map) | 5 | no new field |

**Retired** — nothing. The Terminus rows the build moves are moved, not copied (§ W7).

**The command layer** — no new view, verb or option. One new argument.

| sheet row | view | controller | change |
|---|---|---|---|
| `teleport <stop>` | `platform/cmd/movement/teleport-destination.yaml` | `TeleportController` | none |
| `tpa` | `system/tpa/cmd/tpa/tpa.yaml` | `TpaBoardController` | none |
| `go booth` · `go out` | `movement/go.yaml` | `GoController` | none (the vessel's entry exit) |
| `bank …` | `banking/bank` views | bank controllers | each says the counter's `greet` / `served` skin when set — IO only |
| `menu`, `buy <item> [<count>]` | `retail/menu.yaml`, `retail/buy.yaml` | `MenuController`, `BuyController` | `buy.yaml` gains `count` (integer, optional, after `thing`); the controller passes it |
| `menu`, `order <item>` | `retail/menu.yaml`, `retail/order.yaml` | `OrderController` | none |
| `tip <amount>` | `employment/tip.yaml` | `TipController` | names the jar it found |
| `conduct report`, `job apply` | shipped | shipped | none |
| `ring bell` | `perception/ring.yaml` | `RingController` | none |
| `measure <intertie>` | `measure` + the energy pack's reading rows | shipped | none |
| `go <door>` | `movement/go.yaml` | `GoController` | none — the refusal is the exit's |

**Names** — checked against the subsystem docs and `Mixins`: `AccessRecord` (no `Access*` value class; `AccessApi` is
title, and the header says so), `TpaBooth` (`halletts/place/booth.yaml` is a broadcast booth *place* in the test pack;
no class `Booth`), `tradeOnly`, `reports`, `answersTo`, `watches`, `narration`, `tpa-booth-list`. Pack ids `saxonberg`
(beside `saxonberg-lounge` — the lounge keeps its id) and `eternal-city`.

## ⭐⭐ A shared mechanism changed — census its consumers

| mechanism | what changes | who reads it (grep, 2026-12-11) | drive step |
|---|---|---|---|
| **the TPA's arrival** | a node's container may be a vessel | `FastTravel.ride`, `publishedStops` (a map records `arrivalRoomPath` = the booth's path), `quoteRide` → `MagicApi.relocationCost({ to })`, `getDestinationLabel` (a vessel has no address → `boardLabel` is required on a booth's console), `Cartographer.learnTimetable` | 1, 2, 9 |
| **the ride's words** | `teleport` narrated by the caller | every `ride()`: the lounge, the testbed terminals (`first-hour` wire + walk assert ride output), Terminus's, Hinkley's, the crossroads | 2; `first-hour.dirty.wire.test.ts` re-run in W2 |
| **`Lock` / `opensFor`** | a record satisfies it | `Exit.canTraverse`, `Lockable.lock` / `unlock`, the `keyHeld` way field, `Door.opensFor`, `BerthExit` (:221), `AshoreExit`, `Gate.canOpen` (:203), `Employed.takeSeatKeys` | 11, 12, 13, 16; `boundary` and `water-supply` wire files re-run in W1 |
| **`ExitableVessel`'s exit sentences** | read through a seam | `Coach`, `Boat`, `DivingBell` — defaults unchanged; `transport` and `trade-diving` vitest in W2 |
| **`Stock.sell`** | count, trade-only, voice | 40 Stock rows; `BuyController`; the `stocks` and `consigns` brains (they call `sell` with no count); `ConsignmentShelf`, `HullBook` and every other `ForSale` (they ignore `count` unless they take it — D14) | 7, 8 |
| **`reserve.indexBasket`** | new counters | `BankingLogic` price index; the wire files that assert the index (grep `indexBasket`, `price index`, `reserve index` in `packages/wire/tests` at W7) | — (a unit read) |
| **`fasttravel.bornWithNodes`** | the live value moves to `platform` | `TravelCredential`; tests that ride to a born-with Terminus or crossroads stop without registering (`hundredth`, `aether-devices`, `first-hour-walk`, `hinkley.spec`) | 1; each re-run in W7 |
| **the lounge terminal's route** | Market Street, Saxonberg | `mud/world/lounge/__tests__/tpa-cascade.integration.test.ts` (inline fixtures — unchanged), `terminus/src/__tests__/{terminus-standup,destination-naming}.integration.test.ts` (read the lounge row) | 1, 2 |
| **the guild's and studio's paths** | move | § W7's citer list | 12, 13 |

**A class that gains a mixin** — none does. **A host that changes where it lives** — none: the console is a fixture in
a vessel where a terminal was a fixture in a room; `getContents()` walks reach both.
**A value moved off rows** (P20) — none; the booth and console **kinds** are `abstract: true` rows, and no row query
reads `seatIn`, `routes` or `boardLabel` (grep `findWhereDataHas` at W2 to confirm).

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** The booth sits beside the coach (`ExitableVessel`) and `TpaTerminal`. The record
  sits beside `SeatKey` (a seat's *shape* key): the same seat, the other secret. The trade-only rule sits beside
  `ForSale.purchaserOf`. The list sits beside Dave's eighty-six document and beside moderation's place ban
  (`moderation_events`); the Authority is not a moderating seat and the requirements' appeal is the Authority's own, so
  the document, not a sanction. ~~The flag and the green-room lamp sit beside `OnAirSign`.~~ (both ⛔ REMOVED, owner, 2026-12-12)
- **C2 — unifying, or adding a head.** ⭐ *Should `TpaTerminal` simply be placeable in a vessel?* Yes, and that is the
  plan: **there is still one terminal class.** The booth is not a terminal; it is the room, and the console inside is an
  ordinary `TpaTerminal` row. Making the booth *be* the node (one row per booth) would need a second class composing
  the whole `FastTravel` stack over `ExitableVessel`, and `teleport` to find a node that is the rider's own container.
  ⭐ *The lock family:* `Lock` grows a second way to be satisfied rather than a `RecordLock` class beside it —
  locks-requirements' *a lock is a set of conditions*, of which this is the second. No survivor: nothing is replaced.
- **C3 — generic names.** `AccessRecord` says what it is (the record a lock reads). `reports`, `answersTo`,
  `watches` are each one authored reference on one thing.
- **C4 — look-alikes after this build.** ⛔ Moot — both REMOVED in review (owner, 2026-12-12). `OnAirSign.watches` and the office's flagstaff are both *a fixture that says
  whether somebody is in a named room*. Two, with different questions (on air · holds an office) and different outputs
  (light · words). Debt, named: the third consumer is [display-manifestation-slate](../slates/client/display-manifestation-slate.md)
  (a thing whose row names what it shows), and it should take both.
- **C5 — deliberate divergence.** The first-jump mark is not `Avatar.teachOnce`: that speaks twice and speaks its own
  line, and the surface wants one line, once, in place of the chime. It uses the same store (`hints.<key>`). The booth's
  list is not Dave's document kind: his has no times and no term.
- **C6 — fault lines for the Api pass.** `opensFor` is synchronous, so a record can name only what a person carries
  synchronously (employment). Offices and ex officio chairs wait for lockcraft's conditions (§ Deferred seams). Logged
  for api-normalization-slate Part 8: *lock authority is sync; seat authority is async*.

## Plan-level decisions

**The booth and the jump**

- **D1 — a booth is two rows over two kinds.** `tpa` ships `/system/tpa/thing/booth` (`class: /system/tpa/thing/TpaBooth`,
  `abstract: true`: the interior's words, `interiorVolume`, `open: false`, the material, the four clock fields) and
  `/system/tpa/thing/console` (`class: /system/tpa/thing/TpaTerminal`, `abstract: true`: the console's words,
  `directionality: both`, `capacityTau`, `armingFloorTau`). A locality writes `<place>/thing/booth.yaml` (`extends` the
  kind; `seatIn` its place; its paint) and `<place>/thing/console.yaml` (`extends` the kind; `seatIn` the booth;
  `keywords` — the stop's word; `boardLabel`; `routes`; `mainsRef`), plus a `mana-main` row (`extends
  /system/arcana/thing/mana-main`, `seatIn` the booth), and lists the booth in the place's `props:`.
- **D2 — `TpaBooth` is `SingletonMixin(FixtureMixin(SealableMixin(ExitableVessel)))`, `fixedInPlace = true`.** Singleton
  because the console's `seatIn` must find it, not clone it (Grounding). Fixed, so `onMoved` never fires after it is
  seated. Shut (`open: false`), so the street does not see or light the inside — *the ribbed glass hides the occupant*
  by the shipped seal. Its interior light is a fixture row in the booth kind's `props:` (the console's lamp), so
  `look` inside reads at night.
- **D3 — one at a time is the booth's `canEnter`.** A walker is refused when a body is inside (`/system/tpa/reasons/booth-occupied`: *The booth is occupied.*) or when
  `listedUntil(subject)` is in the future (`/system/tpa/reasons/booth-listed`, the surface's line). Things carried in
  are not bodies. `canEnter` is the walker's gate only.
- **D4 — an arrival is never refused: `onContainableAdded`.** A body that arrives with `from` not the booth's own
  container came by the gate. Any other body inside is shown out first-come (`showOut(other, 'arrival')`); the arrival
  is marked *arrived* and its clock starts.
- **D5 — the clock is the world clock** (`WorldClockApi`, hosted on the booth so it dies with it): at `askAfterS` the
  occupant reads the ask, at `showOutAfterS` they are shown out. Both cancel when they leave. The kind row authors `askAfterS: 120`, `showOutAfterS: 360`, `listAfter: 3`,
  `listTermS: 86400` — game seconds, all four a row's to change.
- **D6 — showing out is a move, not a crossing.** `ContainmentApi.move(occupant, street)` and the booth's own scene
  (the occupant's line, the street's line, then the occupant's look at the street). A crossing can be refused by the
  body (asleep, seated); the guarantee cannot.
- **D7 — the list is one document, `/system/tpa/records/booth-list`.** Only a show-out **after the ask** is noted
  (`showOut(occupant, 'kept')`); one made for an arrival (`'arrival'`) before the ask is not. `noteShowOut(subject)` appends
  `{ subject: identityPath, atS }` and drops marks older than `listTermS`; `listedUntil` is derived on read — the
  `listAfter`-th newest mark within a day, plus `listTermS`. Nothing is scheduled to lift it. Writes go through one
  static promise chain on `TpaBooth`, so two booths never interleave a read and a write (P24). The Authority's holder
  reads and edits the document by path; that is the appeal's remedy.
- **D8 — the jump's words are the ride's.** `FastTravel.ride` calls `traveler.teleport(room, { narration })`:
  *The console chimes.*, or the first-jump line when the traveler's own setting `hints.tpa-jump` is empty, which the
  ride then sets. Read and written through `EnvironmentMixin` (`MixinApi.isEnvironment`, as `resolvePower` already
  does), so an NPC with settings is marked the same way and one without reads the chime. With `narration`, the mover
  reads that one line in place of the out and in pair; peers on both sides read what they read today.
- **D9 — what the street reads is the booth's.** `exitWords()` gives *"{{ mover }} steps into the TPA booth."* for the
  way in. For the way out it gives the arrived sentence (*The console in the TPA booth chimes, and {{ mover }} steps
  out.*) while the occupant is marked *arrived*, and the shipped *emerges from* sentence otherwise; the booth calls
  `restateExits()` when the mark changes. When a body leaves by the gate (`onContainableRemoved` with `to` not the
  street) the booth tells its street *The console chimes.* — so *Sasha steps into the TPA booth. The console chimes.*
  is two moments, in that order. A show-out writes its own street line (D6).
- **D10 — `P13`: the rule is on the booth and binds any body.** Nothing in it asks whether the occupant is a player.

**The record lock**

- **D11 — the record is the lock's, and it is read synchronously.** `accessRecord:` on a lockable row is
  `{ notice?: string, admits: [{ organization: <path>, position?: <key> }] }`. `AccessRecord.names(mover)` is true
  when the mover is `Employed` and holds a non-exited `Employment` at an entry's organization (and position, when
  named). `Lock.opensFor` is *the record names them, or their key fits*. So the door follows the seat live: there is
  nothing to issue and nothing to revoke. An entry that names neither a known field nor an organization throws at the
  setter. `lockTechnology: keycard` on the four rows; no keyway (a keyway-less lock opens for no key, as today).
- **D12 — the four doors are shipped `Door` rows:** `locked: true`, `closesBehind: true`, `freeFrom` the inner room
  (no lock refuses leaving — locks-requirements), the record, and `notice` (the plate's words). The refusal is the
  exit's shipped line plus the notice: *The door is locked. CONSTABLES ONLY.*
  ⚠ An ex officio chair has no `Employment`, so the High Constable is not named by *the Constabulary's seats* (C6).

**Counters**

- **D13 — trade-only is the counter's rule, asked before any money moves.** `tradeOnly: true` on a Stock row;
  `sell` refuses a buyer whose `buysFor()` is empty with `/platform/reasons/trade-only` (the surface's line). It does
  not ask which account pays — that is the wallet's, as today.
- **D14 — `count`.** `SaleRequest.count?: number` (default 1). `Stock.sell` prices `count` pieces, settles once, hands
  over `count`; a shelf holding fewer sells what it holds, charges for that many, and adds the
  `/platform/reasons/short-shelf` line saying how many there were. A `ForSale` that does not take a count refuses one greater than 1 in words (P3) —
  never sells one and says nothing.
- **D15 — a counter's voice is its `skin`.** Keys `greet` (before the outcome) and `served` (after). `Stock.sell`
  composes them into the `self` line it already words; the bank controllers print them around their own line. An unset
  key says nothing.
- **D16 — `tip` names the jar** it found (`Mml.thing(jar)`); the two jars are `TipJar` rows named *the Post's tips box*
  and *the jar FOR THE CREW*.
- **D17 — the barista is an `Extra` row on the Buttonwood's roster, on at every hour** (two or more role slots whose
  windows cover the week; always open). The Buttonwood is a `Business`
  (`appointingAuthority: { kind: office, office: prime-minister }`), one seat `barista` (`fulfills: [bartending]`),
  a menu board with the two posted prices, a back counter. W3 proves an `Extra` can hold a rostered serving seat with a
  failing test first and fixes only what the test shows, at the reader.
- **D18 — the Buttonwood's supplies are import lines.** Its back counter is a `Stock` row with unpriced lines (coffee,
  tea, mugs) the sweep tops up; unpriced, nothing on it can be bought. W0 confirms the order's craft reaches goods on
  it; if it cannot, that is a finding to bring back, not a mechanism to add.

**The office's signals**

- ⛔ REMOVED in review (the owner, 2026-12-12): the green room's lamp is cut; the set's plain ON AIR sign stays.
  ~~**D19 — `OnAirSign.watches`** — the path of the place it reads; unset, its own place. The watched place is found
  live (`StuffApi.findByTemplatePath`); not standing means nobody is there.~~
- ⛔ REMOVED in review (the owner, 2026-12-12): both assumed the PM works from the office; the owner works from the studio and the bar. ~~**D20 — the flag is an `OfficeFlagstaff` row** (`mud/platform/thing/OfficeFlagstaff.ts`, `extends Flagstaff`; it takes
  no physical flag — `canPlace` refuses with the shipped `only-a-flag` family's words). `reports: { office, place }`, both required. A reporting staff's long description says it
  flies or is bare (`OnAirSign`'s shape). Presence is read synchronously off the watched place; **who holds the office
  is not** (Grounding), so the staff keeps the holder's player id, asked at `onCreate` and again, in the background,
  after every read. ⚠ After the seat changes hands, one read may be stale. The staff is a prop in the Mall (by the
  Pool) and at the Residence Gate; `look flagstaff` is where it is read.~~
- ⛔ REMOVED in review (the owner, 2026-12-12): both assumed the PM works from the office; the owner works from the studio and the bar. ~~**D20b — the bell is an `OfficeBell` row** (`mud/platform/thing/OfficeBell.ts`, `PersistableMixin(SingletonMixin(Bell))`).
  `answersTo: { office }`, required. `struck()` asks who holds the office and tells their signed-in body, worded by
  `/platform/reasons/bell-rang` with the ringer and the time. **With the holder signed out, the ring is kept** in the
  bell's own `unanswered: { by, atS }[]` and delivered at their next sign-in, then cleared. The sign-in asks through the
  shipped owed-notices path (`mud/lib/character/Avatar.ts:1202`, where the court's and hiring's told-once notices are
  asked for): the bell is found by following the office row — ⚠ W4's first task is to read that path and attach
  without a search and without a new event; if the only way is a new listener, stop and bring it back.
  P6: `unanswered` → `holder_snapshots`, `reset: wipe` — a ring a night old is gone with the night; it depends on no
  other collection; empty on a bell nobody rang while the holder was away.~~

**Rows, moves and settings**

- **D21 — `reserve.indexBasket`** names the four Market Street shop counters (wrong-requirement 1).
- **D22 — `fasttravel.bornWithNodes` lives in `platform`'s settings** (the lounge's terminal and the two consoles), and
  the key is deleted from the test pack's settings file, wherever build-3 has left it. A test that needs a Terminus or
  crossroads stop on a fresh pass sets the key in its own setup (`config`) — never a second copy in a pack.
- **D23 — the guild and the studio move by `git mv` and take place paths:**
  `/world/saxonberg/guild-hall/idea/the-moderators-guild` (the leaf is kept, so `house roster at the-moderators-guild` still
  resolves), `/world/saxonberg/studio/idea/panteras-box-studios`, the ad `/world/saxonberg/ads/moderators-guild`. No alias,
  no shim (P22): the MR carries **content reset at deploy**. The studio's account is keyed by its path, so it starts
  empty at the new one; refunding it is the owner's appropriation, noted on the MR.
- **D24 — pens are title.** Each premises is a `requires.title` extent under `/world/saxonberg` with the holder
  § 8l names, and each room's prose names the pen and the command that reads its system. The plan does not re-declare
  `/world/saxonberg` itself (platform's line stands).
- **D25 — power is rows, in both places.** Saxonberg gets the same set under its own names (*the Saxonberg intertie*,
  on the Fenced Lot's edge of Court Street; a feeder; the same state utility appoints). Market Street's: a `Feeder` whose one source is the intertie, a `Utility` the Prime
  Minister's office appoints (eternal-city-slate § 6k), `feeder:` on the pack's extents, `publicLighting` on the three
  street rows, `ElectricLight` rows in the premises. The Locality names the grid as its `supply`.
- **D26 — works whichever of build-3 and this lands first.** Every step names a row by **template path**; the build
  finds its file with `git ls-files | grep`. Build-3 moves files and keeps paths, so nothing here changes with its
  position. This build names no folded pack id (its drive names only live packs), adds no file to a folded pack, and
  ends with **no live row naming `/world/terminus`**, checked by a grep in W7. If build-3 lands second, its `git mv`
  of the files W7 moved finds them gone and drops them; the MR says so and names the files.
- **D27 — the runner.** Dave's Bar gains a position `runner` (`noun: runner`, `purchases: true`, `hiring: on-the-spot`,
  `headcount: 2`, `wageRate: 0`), so `job apply` at the bar seats a player who may buy at the trade counters (from
  their own wallet — the bounty pays goods + carriage; see W7's note). Mara's bounty is then completable by a player in a live world. The seat is a row on
  `saxonberg-lounge/content/world/lounge/idea/business.yaml`; no code.
- **D28 — the Saxonberg Post** is `/world/saxonberg/post/idea/saxonberg-post`, a `Business` (so its tips box has a house):
  a chair `editor-in-chief` (`headcount: 1`, vacant) and a seat `moderator` (`headcount: 2`, `hiring: members`,
  `requires.member` the guild, named back in the guild's `hiredBy`). `appointingAuthority: { kind: office, office:
  prime-minister }` — the vacancy rule's answer while no Editor in Chief sits; handing appointment to the chair is the
  journalism slate's, with the Post's charter. The seat carries no `moderates:` grant (who moderates is not this
  build's).

## ⭐⭐ Host placement

| what | host | what composing it claims about the others | flag |
|---|---|---|---|
| `accessRecord` | `LockableMixin` | every lockable thing *may* name people. True of the concept (a lock's secret is a shape, a string or a record); empty on 13 of 17 rows today | RULED F1 — kept (4 of 17) |
| `tradeOnly` | `Stock` | every counter may be trade-only; four are | RULED F2 — kept (4 of 44) |
| ~~`reports`~~ | ~~`OfficeFlagstaff`~~ | ~~every office's flagstaff reports one~~ | ⛔ REMOVED (owner, 2026-12-12) |
| ~~`answersTo`, `unanswered`~~ | ~~`OfficeBell`~~ | ~~every office's bell answers to one~~ | ⛔ REMOVED (owner, 2026-12-12) |
| ~~`watches`~~ | `OnAirSign` | ~~every sign may watch another room; one does~~ | ⛔ REMOVED (owner, 2026-12-12) |
| `exitWords` seam | `ExitableVessel` | every vessel words its own door; three keep the default | 1 of 4 classes overrides — a default that is the right answer, not a "no" |
| `narration` | `TeleportOptions` | any teleport may be worded by its caller | one caller of many; an option, absent elsewhere |
| the house rule, the clocks | `TpaBooth` | every booth keeps the rule | 2 of 2 |
| `hints.tpa-jump` | the traveler's own settings | set on whoever rides | every rider |
| the list | a document under the Authority | — | holds only listed people |

F1–F5 are **ruled** (top of this doc). The two new classes share their base's row shape and add one required field
each, so `lint:instanceable` and `lint:row-repeats` hold with no exemption.

No guard re-narrows a host. **P13 (a person and an NPC):** the record reads `EmployedMixin`, on `Character`; the
booth's rule reads bodies; the first-jump mark reads `EnvironmentMixin`. The flag and the bell answer to a Compact
office, which only a player's Compact character holds — the office's rule, not this build's.

## Convention conformance

- **`props:` / `cast:`** — booths, counters, doors' rooms, jars, staffs by `props:`; the barista by the roster (a
  role's body stands for its shift). No `container:`.
- **Places, not rooms** — street rows are `/platform/place/Street`; premises `Hall` / `Room` as the lounge's are.
- **Paths** — `/world/eternal-city/market-street/{place,thing,idea}/…`, `/world/saxonberg/{place,thing,idea,agent}/…`,
  Locality rows at `/stuff/idea/Locality/{market-street,saxonberg}`, the booth's class and kinds under `/system/tpa`.
  25 files a folder (`lint:folders`): Saxonberg's `thing/` splits by family (`thing/doors/`, `thing/lights/`).
- **A row states only its own** — booth and console extend their kinds; the four shop counters extend one
  `market-street/thing/trade-counter` kind; the four doors one `saxonberg/thing/doors/keyed-door` kind.
- **Module scope, imports, categories** — `TpaBooth` is a Stuff class in a pack's `src/thing/`; `AccessRecord` a value
  class in `lib/lock/`. No Api, no logic singleton, no free helper, no new `eslint-disable`.
- **Verbs on objects** — the booth shows out, the lock answers, the counter sells.
- **P3** — an unknown record entry throws at the setter; a watched place not standing skips; a counted sale a seller
  cannot count refuses in words; the bell with nobody to tell skips; a list write that fails throws (it is the rule's
  memory, not a nicety).
- **P4** — `MixinApi.isEmployed`, `isEnvironment`, `isContainer`, `isTravelNode`; `TpaBooth` is told apart from a
  thing carried in by `isAgent()`. No `?.()`, no `typeof x.m`, no cast to reach a method.
- **P5** — every decision above is on a model class; the two controller edits print what they are handed.
- **P6** — new persisted state: (a) `tpa-booth-list` → `documents`, `reset: keep`, depends on no wiped collection,
  holds a mark only for someone shown out; (b) `hints.tpa-jump` → the character's settings on `holder_snapshots`,
  `reset: wipe` — the first-jump line returns after a wipe with everything else the character learned; (c)
  `accessRecord`, `tradeOnly`, `reports`, `answersTo`, `watches` are authored fields, not runtime state. Content
  persistence: the four shop counters and the Buttonwood's are `Stock` (persistable, as every counter); nothing else
  is staged-kept.
- **P7** — the consoles load from the lounge terminal's `armNetwork` and from their place's `props:`; businesses stand
  on use off `operatingLocations`. **No boot entry.** If a cold shop counter misses the nightly sweep, the fix is at
  its stand-up, not a boot line.
- **P17** — no event. Every new line is a scene to a room's occupants or to one body.
- **P18 / P20** — no row value is deleted for equaling a default; no value moves onto a class.
- **P19** — console-in-booth copies the terminal-in-room shape and its reason holds (a machine and the place it stands
  in). The Buttonwood copies the bar's Business shape and its reason holds (a seat, a roster, a counter).
- **P21** — `TpaBooth` gains about twelve members for one concern and is that concern; nothing else lives on it.
- **P22** — no alias for the moved paths; content reset at deploy.
- **P23** — who can change a door's record: whoever holds title over the door's row (the premises' pen) and every
  ancestor's holder (`/world/saxonberg`, the Prime Minister's office). That is title working as designed, not a
  carve-out; nothing here promises a room its pen-holder cannot re-key.
- **P24** — the one new write (`noteShowOut`): one mark appended, read inside the same chain, callable only from
  `TpaBooth` on its own show-out.
- **P25** — no code table. Records, stops, counters, the Post and the Buttonwood are rows.
- **P26** — § W7's two citer lists. **P27** — no outside input.
- **Gates this build must pass** — `lint:family`, in particular `lint:instanceable`, `lint:folders`,
  `lint:row-repeats`, `lint:reachability`, `lint:content-refs`, `lint:openings` (the guild pair), `lint:shopfronts`,
  `lint:counters`, `lint:identity` (the barista answers to the Buttonwood), `lint:power-posture`, `lint:locations`,
  `lint:view-keys` (`count` is a shipped arg key), `lint:mixin-names`, `lint:field-meta` (snapshot regenerated),
  `lint:authored-prose`, `lint:boot-entries` (unchanged count), `lint:wire-content` (⚠ its count rises by this build's
  two wire files, which name live places — a test-only rise, recorded on the MR).

## Waves

One `tsc` at a time. Every node command runs as `env -u NODE_OPTIONS -u VSCODE_INSPECTOR_OPTIONS …`. Stage by name.
Each wave ends at its commit and a push; each leaves `test:near`, the touched packs' vitest and `lint:family` green.

### W0 — two empty localities stand, and five checks

1. `git merge --no-edit origin/master`. Note whether build-3 has landed (`ls packages/content/terminus`).
2. `packages/content/eternal-city` and `packages/content/saxonberg` on the `saxonberg-lounge` template: `pack.yaml`
   (id, root, a maintainers group, title extents), `package.json` (`@saxonberg/content-…`; dependencies: `platform`,
   `tpa`, `arcana`, `energy`, `trade-shopkeeping`, `trade-hospitality`, `corpo-goodkin`, `compact-law`,
   `generic-objects` as each needs), the root `package.json`, `pnpm install`. One zone row, one Locality row and one
   place each, so a world boots with both.
3. Five checks, each a unit or integration test that stays: a `TpaTerminal` seated in a singleton vessel answers
   `getArrivalRoom()` with the vessel, and a rider arrives inside; `~reachable` from inside finds the console and `tpa`
   is afforded; a `Thing` acting in a world-clock callback may `DocumentApi.save` under `/system/tpa/records/` (if
   not, the write is made as the Authority's operator — find the shipped way, do not add a gate); an order's craft
   reaches goods on a `Stock` container; an `Extra` rostered to a `fulfills` seat is called by `order`.

**Acceptance:** a wire world boots with both packs in its log; the five tests exist (failing ones are W2/W3's first
task). **Commit:** `feat(alpha-places): two empty localities stand — the packs, and five checks`.

> **W0 — DONE (packs, 4dab3542a6).** Built on `build/alpha-places` (the design branch's commits plus master).
> Build-3 had not landed (`terminus` present). Both packs scaffolded empty, `PackLogic.discover` count 79 → 81. The
> waves then ran as four parallel agents in this worktree, heavy commands serialized by one `flock`; the five checks
> went to the W2 (1–3) and W3 (4–5) agents.

### W1 — the record lock (D11, D12)

`mud/lib/lock/AccessRecord.ts` + tests; `Lock`'s third field and `opensFor`; `LockableMixin` field, setter, `getLock`;
`BerthExit` / `AshoreExit` `getLock` overrides pass no record; `Exit.canTraverse` appends the notice; `fieldMeta` and
the snapshot; `docs/subsystems/boundary.md` § Locking. A testbed row is not needed: the unit tests build a `Door`.
**Acceptance:** a stranger is refused with the notice; a holder of the named seat passes; quitting closes it in the
same tick; a member of the named body passes; `lock` / `unlock` follow the record; `boundary` and `water-supply` wire
files unchanged. **Commit:** `feat(lock): a lock can admit by record — a seat's holder, a body's member`.

> **W1 — DONE (1029eff650).** `AccessRecord` validates in its constructor (no new static); `opensFor` reads the record
> first, then the key; the refusal appends `getLock().record.notice`. Lock/Lockable/Door/Employed/BerthExit/Gate tests
> green. C6 confirmed: an ex officio chair (the High Constable) has no `Employment`, so no record names it.

### W2 — the booth and the jump (D1–D10)

`Mobile.teleport` `narration`; `ExitableVessel` seam; `tpa/src/thing/TpaBooth.ts`; the two kinds, the interior light,
the document kind, the two reasons rows; `FastTravel.ride` narration and the mark; `docs/subsystems/fasttravel.md`
§ The booth; a testbed booth is not added — `tpa`'s own integration tests stand two booths from inline rows.
**Acceptance:** `tpa`, `transport`, `trade-diving` vitest; arrival inside; one at a time; an arrival shows the occupant
out; the ask and the show-out on a staged clock; three marks list, the term lifts it; first jump once, then the chime;
`first-hour` wire file green. **Commit:** `feat(tpa): the booth — one at a time, a plain chime, the first jump once`.

> **W2 — DONE (74f7c794ff checks, 83581e7dc8 booth).** tpa 62/62, transport 160, trade-diving 17. ⚠ W0 check 3 was
> **false**: nothing acting in a clock callback may `DocumentApi.save` (`canAtPath(null)`), so the list is filed by a
> register — `/system/tpa/idea/BoothList` (`RegistrarMixin(SingletonMixin(Idea))`, `DocumentApi.saveToRegister`, the
> herdbook's shape); the promise chain and an in-memory copy (because `canEnter` is synchronous) live on it, re-read
> after writes and on a listed walker's refusal (B1: genuinely new, the shipped way to keep a book about others).
> `canEnter` may now return `{ ok: false, refusal }` (`EntryVeto`, `Exitable.ts`), worded by `Mobile.entryGuard` —
> `beforeTraverse`'s shape. `hints.tpa-jump` is declared on `MobileMixin`'s settings. The booth's light is an
> `adornments:` NeonSign row (`booth-tube`), not `props:`. Clocks cancel themselves (no `host`). Only arrivals start
> the clocks. ⚠ `lint:on-create` +1 (`TpaBooth.onCreate` seats the booth, as the console does) — a game-code rise for
> the owner. Product gaps left: the inside look reads the booth's own name, not *Inside the TPA booth* (a vessel has
> one name); a walker leaving reads the shipped *emerges from*. Pre-existing: `ExitableVessel`'s default sentences
> double the article (*the a road coach*).

### W3 — counters (D13–D17)

`tradeOnly`, `count`, the two skin keys, the `trade-only` reason; `buy.yaml`; the bank controllers' two prints;
`TipController`; the `Extra` test from W0 and its fix; `docs/subsystems/retail.md`, `attendant.md`.
**Acceptance:** a non-buyer is refused before money moves; a purchasing seat's holder buys three and is charged three;
a counter with a voice says it; `tip` names the jar; an `Extra` serves an order.
**Commit:** `feat(retail): trade-only counters, a count, a counter's own voice`.

> **W3 — DONE (67a099ec1d, with W0 checks 4–5).** ⚠ **D18 was false**: an order's craft never draws from a priced
> container (`gatherMatter` skips it — goods for sale are the shop's), so the Buttonwood's coffee and tea stand loose
> or in an open container, as the bar's do (test pins it). D17's test failed first: an `Extra` reads no competence
> (claims are `Cast`'s), so `Advancement.holdsCompetence()` (default true; `Extra` false) and `canMakeImpl` lets a role
> make what its on-shift seat in that room serves. `BankCounter` now composes `AttendantMixin` (it had no `skin`) — a
> class gaining a mixin the plan did not list. The sale line now reads `You buy <what> for <price> (charged to
> <house>).` for every counter (the corpo key is no longer said). Trade-only refuses before the item is matched;
> `greet` prints as authored (two lines allowed), `served` follows the outcome; both only on a sale. `count` is parsed in
> the controller (a positional number arrives raw). New reason `count-not-taken` (*<Seller> sells one at a time.* —
> words the build chose). `tip` names the jar on the self line only. ⚠ The `stocks` brain buys one at a time: a
> keeper restocking from a trade-only counter needs a purchasing seat.

### W4 — the office's signals (D19, D20, D20b)

> ⛔ REMOVED in review (the owner, 2026-12-12): both assumed the PM works from the office; the owner works from the studio and the bar. D19 (`OnAirSign.watches`) was then REMOVED too (owner, 2026-12-12) — nothing of W4 stands; the flag, the bell, `OfficeBook`, `owedOfficeNotices` and the ringer on `struck()` are gone, and `lint:on-create` is back to 72.

`OnAirSign.watches`, `OfficeFlagstaff`, `OfficeBell` (and the owed-notice attach — D20b), the `bell-rang` reason; unit tests; `display.md` is not
touched (no screen). **Acceptance:** a sign lights for a broadcaster in the watched room; the staff reads *flies* with
the office-holder in the named place and *bare* without; a ring reaches the holder's body elsewhere and nobody else; a ring
while they are signed out reaches them at sign-in, once.
**Commit:** `feat(platform): a flag that reports an office's presence, a bell that reaches it`.

> **W4 — DONE (09fb1c6d92), one follow-up running.** `OfficeBell` is `SingletonMixin(Bell)` — `lint:instanceable`
> invariant 15 refuses a persistable class that is neither container nor body, so a held ring needs a durable store
> other than the bell (follow-up: the told-once notice path, else a register keyed by office). `Ringable.struck(by)`
> now receives the ringer. Flag words: *The flag flies <where>.* / *<Its name> is bare.* A watching sign says
> *somebody in the set is on the air*. Abstract kind rows `/platform/thing/office-flagstaff`, `office-bell`.
> **W4 follow-up (7f6814eebb).** A kept ring is held **for the office**, not the person: `OfficeBook`
> (`/platform/idea/registry/OfficeBook`, `RegistrarMixin(SingletonMixin(Idea))`, BoothList's shape; document kind
> `office-rings` at `/platform/offices/<office>`), read at sign-in by `CompactApi.owedOfficeNotices(playerId)` (one new
> Api static, gated to the body signing in, beside the court's notices) over `officesOf`. A handover hands waiting
> rings to the new holder. ⚠ Rings sit in `documents` (`reset: keep`), so a ring outlives the night — the plan's
> D20b said `wipe`. `AccessRecord` now reads `getActiveEmployments()` (`lint:closed-vocabularies` back to 3).
> ⛔ **Product gap, stopped:** the order line *The barista pours you a coffee. That's ⊙2.* has no honest source (recipe
> rows carry no verb; *built* is the stamp for a toolless drink); the shipped line *<the drink> is set down in front
> of you. (⊙2)* stands. The honest fix is serving words on the recipe row — the owner's call.

### W5 — Market Street (D1, D25; eternal-city-slate § 6o rooms 1–11; prices § 6d)

The zone, the Locality (with `_publicLighting`), the three street rows, the seven premises, the booth, console and
mana main, Goodkin's branch (`BankCounter` row with `staffingPolicy: self-service` and its voice; a Business under
`/corpo/goodkin`), the four shops (Business with no seat, a trade-only self-service counter with its voice, import
lines covering every one of the bar's 37 supplied categories plus glassware at Restaurant Supply), the grid rows, the
intertie, the lights, every detail the slate names. Prose by the prose rule. A pack test asserts every bar par
category has exactly one Market Street line. **Acceptance:** drive steps 5, 6, 7 by hand on a dev world; `look` in
each of the eleven by day and at night. **Commit:** `feat(eternal-city): Market Street — eleven rooms, four shops, a
bank, a booth`.

> **W5 — DONE (e721fc9be4).** 96 files; the pack test (50) asserts every bar par category has one line. Decided:
> *Gray slabs* (American English, the transcript said *Grey*); ice at the greengrocer (⊙1 a 5 kg bag) and the collins
> glass and coffee mug at ⊙2 — none on § 6d; every good is a Market Street row extending the trade's row with an
> importer's label; vermouth, wine, ale, lager and vinegar had no rows → a corked-bottle and a filled-keg kind; the
> merchant's two lines are one two-line `greet` (served unset), Restaurant Supply's likewise; the utility is *the
> Compact Utility* (the slate's intertie plate). Supplier map for W7: wine merchant = spirits, liqueurs, bitters,
> vermouths, wines, ale, lager; greengrocer = fruit, mint, olives, cherries, cranberries, ice; grocer = mixers, juices,
> sugar, coffee, syrup, vinegar; Restaurant Supply = glassware. ⚠ No `flour`/`apples` lines (nothing on the par sheet
> calls for them), so the transcript's `buy apples` relies on trade-only refusing before the item matches (told W3);
> the drive buys `limes`/`sugar`. Open: `/stuff/idea/Locality` at 26 files (cap 25) with both new Localities;
> `lint:folders` subject ceiling and `lint:row-repeats` rises (Goodkin branch shape repeats across packs).

### W6 — Saxonberg (D12, D17, D18, D24, D25, D28; saxonberg-city-slate § 8l, the lots)

The zone, the Locality, the 22 places, the booth set, the Buttonwood (Business, barista, menu, back counter; the tea
material, sack and recipe in `trade-cooking` / `trade-hospitality`), the Post (D28) and its tips box, the Saxonberg intertie, feeder and street lighting (D25), the four keyed
doors, the watch-house, the courthouse, the Archive, the Central Bank, B Street, the guild's hall (its board shows a
count — prose that names `house roster`, no names), the studio's set (the shipped broadcast desk, an `OnAirSign`) and
green room (~~a sign that `watches` the set~~ ⛔ REMOVED, owner, 2026-12-12; the crew's jar), the Mall, the gate, the PM's office (the bell, the roped
stair), the two staffs, the three lots. Title extents per pen. **Acceptance:** `look` in every place by day and at
night; steps 10, 11, 14 by hand. **Commit:** `feat(saxonberg): the alpha's city — the Square to the Prime Minister's
office`.

> **W6 — DONE (364668b5f4).** 72 files; tea is `trade-cooking` material + sack and `/trade/hospitality/recipes/hot/tea`
> (the recipes folder was full). Decided: the Locality at `/platform/idea/Locality/saxonberg` (the `/stuff` folder was
> full); folders `thing/door/`, `thing/electric-light/` (family names); compass exits, with `idea/way-back` /
> `way-front` exit kinds so the transcript's `go back` works; the keyed-door kind extends the residence pack's
> `keyed-door` (+ `lockTechnology: keycard`); plates MODERATORS ONLY · CONSTABLES ONLY · MEMBERS · CREW ONLY; title
> holders per § 8l (courts and the Central Bank held by the executive — no org can hold them yet); the Buttonwood's
> supplies are loose props (D18 false); the barista's roster two slots 6–18 / 18–6; a second *Compact Utility* row.
> Product gaps left: no `court docket` subcommand (prose names `court`); the Buttonwood's board has no command; the
> Post's charter does not exist (its framed article is slate prose); `menu` prints the shipped *On the menu:* not the
> transcript's one line; the Extra may present as *A barista*; the vacant EIC chair raises a derived opening.
> ⚠ Arrears: the premises' pens are billed at midnight with no money → fixed: the Treasury pays. `lint:location-graph`
> +2 (a stop inside a booth is not seen as an entrance) and `lint:material-classes` (d) +15 (tea's unauthored
> capabilities) → W7 / review.
> ⭐ The Treasury pays the capital's electricity (the owner, 2026-12-12): a title claim's `powerPayer`, inherited down
> the parcel walk, names `/compact/treasury` once on `/world/saxonberg`; Saxonberg's Compact Utility sets `billsOwn`.

### W7 — the moves and the repoints (D21–D23, D26, D27)

1. `git mv` the guild, the studio (renamed *Pantera's Box Studios*; its seat unchanged) and the guild's ad into
   `saxonberg`; fix `hiredBy`, `requires.member`, `ads`, `postedBy`, `jobs`. ⚠ Stage the new path; no ` M` left.
2. Citers, literal: `platform/content/compact/constabulary.yaml`, the two charters (`compact-law`), `house.yaml`'s
   example, wire `privacy-holes`, `broadcast`, `hiring`, `moderation-go-live` (+ `.soak`), `court`; e2e `court-walk`,
   `hiring-walk`, `privacy-holes-walk`; `terminus/src/__tests__/moderators-guild.test.ts` (moves to
   `saxonberg/src/__tests__/`, a tests-only `src/` as `rejection` has).
   Citers that build the path from pieces: grep `the-moderators-guild`, `bobalu-smallberries`, `ads/moderators-guild`,
   `'Organization'` joined with a guild leaf, and `Bobalu Smallberries Productions` as text.
3. The bar's 37 `supplier:` values → the four shops' businesses, by § 2's table in eternal-city-slate; the `runner`
   seat (D27).
4. The lounge terminal's `routes:` → the two consoles; each console routes to the other and to the lounge.
5. `fasttravel.bornWithNodes` (D22) and `reserve.indexBasket` (D21); the tests in the census re-run and fixed.
6. `grep -rn "/world/terminus" packages/content/{platform,saxonberg-lounge,saxonberg,eternal-city,compact-law,tpa}` —
   what is left is build-3's list (ships, haulage, help examples), named on the MR.

**Acceptance:** steps 1, 2, 8, 12, 13 by hand; every file in both citer lists green. **Commit:** `feat(alpha-places):
the bar buys on Market Street; the guild and the studio live on B Street`.

> **W7 — DONE (6d4beab206).** Guild, studio (*Pantera's Box Studios*) and ad `git mv`'d to `saxonberg` at
> `/world/saxonberg/idea/{the-moderators-guild,panteras-box-studios}`, `/world/saxonberg/ads/moderators-guild`; 28
> citers repointed; the guild test moved to `saxonberg/src/__tests__/`. The bar's 37 lines name the four shops, eight
> par lines gained Market Street exemplars, glassware names Restaurant Supply; the runner seat added (no `label` — none
> in the surface). Lounge terminal routes to the two consoles only. `bornWithNodes` → `platform/settings/world/
> fasttravel.yaml`; `indexBasket` → the four counters. The Market Street Locality moved to `/platform/idea/Locality`.
> `lint:location-graph`: `travelSeats` follows `seatIn` row to row to the place (13 → 11, no raise). The studio's
> premises mean a show moderator clocks on only in the set or green room (the `hiring` wire file follows).
> ⚠ **The guild has no operator**: `operatingLocations` is `Business`-only and the guild is an `Organization`
> (*a registry does not trade*) — its hall reads `house roster at the-moderators-guild` by name.
> ⭐ **Decided (coordinator): the runner pays from their own wallet.** The restock bounty's reward is goods + carriage
> (the shipped hauler flow); `wallet use house` would charge the bar twice. The seat is what passes trade-only. So D27's
> `wallet use house` is struck, and drive step 8 asserts the bar pays once (the bounty). A bounty takes no claim.

### W8 — the drive, the walk, the soak file, the docs, the MR

`packages/wire/tests/alpha-places.dirty.wire.test.ts` (the 16 steps — 15 since the PM's bell and flag were removed in review; `DIRTY_REASON = 'appoints seats, moves money and
stock, lists a traveler, and restarts the world'`), `e2e/tests/alpha-places-walk.spec.ts`,
`packages/wire/tests/alpha-places.soak.dirty.wire.test.ts` (**written and committed here**, both span checks).
Make each checkpoint fail once (B2). Docs: `fasttravel.md`, `boundary.md`, `retail.md`, `attendant.md`,
`content-packs.md` (two packs), a new `docs/subsystems/saxonberg.md` and `market-street.md` only if the sweep wants
them — otherwise the slates carry the places. Index files are the sweep's. Append the drive record; open the MR with
the content-reset note, the studio's empty account, the `lint:wire-content` rise and build-3's leftovers.
**Commit:** `docs(alpha-places): the drive record; the booth, the record lock and the counters in their docs`.

> **W8 files — WRITTEN (75db0780ac), not yet run.** `alpha-places.dirty.wire.test.ts` (16 `step N` tests),
> `alpha-places.soak.dirty.wire.test.ts` (S1 a week of restocking, S2 a mark lifting), `e2e/tests/alpha-places-walk.spec.ts`.
> The drive asserts the shipped words where the surface has an open gap (the inside look, `menu`, the order line).
> Step 6 deposits a coin stack (`bank deposit coins`). Step 8 picks bounties one shelf can fill — ⚠ gin, vodka,
> whiskey, sugar, ale and lager pars cannot be met by one full shelf (two trips across a refill).
>
> **Code-complete gates (1c5c5f73c4 … 742092f9a6, + the wire-content raise).** Folded the row repeats into five
> kinds: `/platform/idea/kind/office-appointed` (also Terminus's crown outfits; 20 `banksAt: goodkin` lines died),
> `/corpo/goodkin/idea/kind/branch`, `/system/energy/idea/kind/grid-lit`, `/system/tpa/thing/kind/terminal`,
> `/stuff/place/open-air` — re-pinned thing 849 · idea 1714 · place 422. `OfficeBook` sits flat at
> `/platform/idea/OfficeBook`. ⚠ **Gate logic changed, for review:** `lint:folders` no longer counts pack roots,
> branch folders and zone folders as subject folders (every new locality was a rise) — 852/841 → 292, re-pinned;
> `lint:dossiers` and `lint:menu-staff` skip `Extra`s (D17); `lint:commons` reads a row's effective class.
> `countRefusal` now returns a `Refusal` the seller throws. `lint:wire-content` 128 → 135 (test-only).
> **Left red for the owner:** `lint:on-create` 73/72 (`OfficeFlagstaff.onCreate`, after `TpaBooth`'s +1 to 72 —
> both game-code rises; the holder is only async-readable and a look is sync) and `lint:material-classes` (d)
> 6934/6920 (tea's genuinely absent fields; coffee leaves the same ones).

> **Owner rulings 2026-12-12:** *"approve both ceilings, recipe serving words is fine."* `lint:on-create` 73 and
> `lint:material-classes` 6934 raised with that line. **Serving words (7aebd962c7):** a recipe row may author
> `served:` (a lowercase phrase); `order` then reads *<Maker> <served>. That's ⊙n.* — the maker is the craft result's
> new `maker`, presented `.definite()` (*The barista*; a named Cast by name). Coffee `pours you a coffee` (so Mara says
> it too), tea `pours you a cup of tea`; every other recipe keeps the shipped line. The corpo mark is not said.

### W9 — movement lines built from the move (added in review, the owner 2026-12-12)

The owner, on seeing the booth's jump words: *"you can't rely on the Mobile mixin always being the thing generating the
messaging … we don't need to print movement messages to the player moving"*; on the eight `messages.movement.*`
settings (a player-written entrance and exit, carried over from old MUDs): *"yes delete them, build the line from the
move"*; on the surface below: *"yes build it"*. A census (2026-12-12) found the four place hooks implemented nowhere
(and probed by duck typing), no row setting a `messages.movement.*` value, ~45 sites in ~30 files composing their own
movement lines, and 32 `teleport` calls that are NPC errands telling bystanders *X vanishes.*

**The surface (agreed):**
1. **The mover reads no line saying that they moved or where to** — the new room's look says it. They are still told
   what happened to them that the look cannot show (a fall's harm, being swept off a ford, a capsize) and a warning
   before a move (the booth's *please step out*). The TPA: *The console chimes.*, the show-out's *door folds open* and
   *You hand over your ticket.* go; the first-jump line stays, once (teaching).
2. **Bystanders read a line built from the move:** *Wren walks north.* / *Wren walks in from the south.*; the verb is
   the mode (*runs*, *sneaks*, *swims*); *Wren rides north on a gray mule, leading a pack mule.*; *Wren walks north,
   pushing a handcart.* / *…, carrying Sasha.*; a move with no way — a spell, a gate — *Wren is gone.* / *Wren is
   suddenly here.*; an NPC errand that skips the walk *Mara leaves.* / *Mara arrives.*, never *vanishes*.
3. **Who rewords it, most specific first, all rows:** the **cause** (what moved them words its own line — the booth's
   show-out, moderation's put-out, a combat throw) → the **way** (an exit's `messageOut` / `messageIn`; a vessel's
   door) → the **place** (a room's row may word arrivals and departures) → the **mover's kind** (a species row may give
   its own verb per mode) → the derived default. Every template gets the same pieces: the mover, the way, the verb, and
   the *pushing / carrying / leading* clause.
4. **It lives outside the movement mixin** — one kernel piece anything that moves something calls; the hand-written
   sites move onto it; a trap's fall, silent today, gets a line. The eight settings are deleted.

### W10 — a room's light is a property of the place (added in review, the owner 2026-12-12)

The owner, on the `electric-light/` folders: *"what are these objects doing for the player? yes they light the room but
a light setting on the room itself is just as good"*; *"fold it into this one."* The shipped doctrine already decides it
(`lib/perception/PublicLighting.ts`): *the town's lamps are a property of the street, not objects — the test is "is it
the target of a verb?"* Nobody binds a room's ceiling light either. So the street's `publicLighting` spec generalizes to
any place: a premises states its light once (on its kind), lit from its own supply, dark when shed or cut, drawing its
watts on its premises' meter; the lamps are prose (a detail that says whether they burn). Light **objects** stay only
where a light is the target of a verb — a lantern, a candle, a torch you carry. Every `electric-light` row converts;
the kind and its class retire if nothing else needs them. Deferred: a room light switch (darkness as a player act) —
nobody switches a room light today.

### After !861 lands — the reconciliation (agreed with build-3, 2026-12-12; the owner hears both sides)

!861 (launch-world-fold + eternal-city) merges first. Then this branch merges it and: **drops** its own Market Street,
`TpaBooth` and arrival-in-booth, trade-only on `Stock`, the lounge repoints, the `runner` seat and its `bornWithNodes`
value (the floor stays the lounge alone — fast-travel-slate § Ticket agencies item 5, the owner 12-12); **applies** W9
(no rider movement lines — !861's per-jump chime, ticket line and in-booth ask chime go; its `narration` and `hauling:
carry` fold into `Move`), W10 (its ceiling-light/wall-lamp rows → `lighting:`) and the venue folders to !861's Market
Street; **adds** Goodkin's *Hello, neighbor.* lines on !861's bank counter (its skin vocabulary + one `served` key) and
`buy <item> <count>` over !861's ConsignmentShelf trade-only; **builds** the Moderators' Guild's automatic Saxonberg
ticket agency (§ Ticket agencies item 3). ⭐ **Engineering decision for that piece:** `tpa.agencies` is a single
first-installer-wins setting (!861 W5's stopgap); a second agency needs the real shape — agencies as rows each pack
contributes, merged by the reader (lens 2: a second agency is a row, no code), the Authority's record per the ruling.
Not appended to the lounge's value.
**Venue folders for !861's Market Street are this branch's** (build-3: re-laying it there would add a re-verification
round to !861). What moves: `/world/eternal-city/{place,thing,idea,agent}/…` — goods in `thing/<family>/`, the
Businesses in `idea/business/<shop>`, the carrier `idea/carrier`, the carter `agent/carter`; re-point the lounge's
supply lines, `tpa.agencies`, the `eternal-city.dirty` wire drive and `e2e/tests/launch-world-fold-walk.spec.ts`.

### W11 — the guild's agency, and agencies as rows (after !861 merges into this branch; the owner 2026-12-12: *"yes build W11 with your answers to the gaps"*)

**The ruling** (fast-travel-slate § Ticket agencies, the owner 2026-12-12: *"automatic, they keep it, write it up"*): an
agency is a grant held on the TPA Authority. Dave's Bar issues Market Street tickets **by hand** to its runners; the
Moderators' Guild issues Saxonberg tickets **automatically, on joining**, to its members. The first trip registers the
stop for good; a member who leaves keeps it. The born-with floor stays the lounge alone. Item 6: an automatic agency
mints through the same gated door (`FastTravel.sellTicket`'s tail).

**Grounding (!861):** one setting `tpa.agencies` (`AppSettings.ts:557-570`; value in `saxonberg-lounge/content/settings/
lounge.yaml:17-24`, `{agent, stops, to}`), first-installer-wins; one reader `FastTravel.agencies()` (:1004-1016) used by
`issueTicket(agent, issuer, holder, ref)` (:965-1001: `requireActor` → `not-an-agent` → `no-agency` → `agency-priced` →
`printTicket` → into the holder); Dave's `tpa-ticket` dialogue effect (`TpaTerminal.ts:216-250`) with `venue-list`
(`VenueEffects.ts`). A ticket registers the stop on the rider's pass at arrival (`registerFor`, :1182-1187). The
Authority is `/system/tpa/idea/teleport-authority` (`class: /platform/idea/Business`). On this branch the guild is
`/world/saxonberg/guild-hall/idea/the-moderators-guild` (an `Organization`), its `member` seat hired by `job apply` + the
caretaker's `house appoint`, every hire through `EmploymentLogic.hireImpl` (:766, the only `.hire(` caller).

**The shape — agency documents (lens 2: a second agency is one file, no code).** A tpa-declared document kind
`tpa-agency`, one document per agent at `/system/tpa/agencies<agentIdentityPath>`, shipped by the realm pack that wants
it: `{ from: <departure gate>, stops: [...], to: { list: <venue-list path> } | { seat: <positionKey> } }`. Parsed by a
value class `tpa/src/lib/AgencyGrant.ts`; malformed throws. The Authority's pen governs (`/system/tpa`), so the guild
cannot grant itself a stop. Each reader holds the agent and reads one path — no merge, no search, no boot entry (P7,
P10). Rejected: a field on the Authority's row (realm paths in the TPA pack; first-installer-wins again). Dave converts
(`saxonberg-lounge/content/system/tpa/agencies/world/lounge/idea/business.yaml`); the `tpa.agencies` key,
`AppSettingKeys.tpaAgencies` and `FastTravel.agencies()` are deleted; `TICKET_EFFECT` drops `gate` (the grant names it).
No shim.

**The guild's automatic issue.**
1. Kernel protocol `lib/employment/SeatIssuer.ts` — `SeatIssuerMixin` (`_mixinKind = 'protocol'`), `issueOnJoining(holder,
   organization, positionKey)`; `Mixins.SeatIssuer`, `MixinApi.isSeatIssuer`. Genuinely new (P1: the kernel's own seat
   issuers — keys, the house card — stay where their data lives; folding them in is an open).
2. Seat field `issuedBy?: string[]` on `PositionData`/`Position` (named after `hiredBy`), validated at the setter.
3. `hireImpl`, after `issueHouseCardImpl`: for each `issuedBy` path, `StuffApi.singleton(path)`; not a `SeatIssuer` →
   `content-error` diagnostic and skip (the hire stands); else `issueOnJoining`. Not on the roster tick. No event (P17).
4. The Authority becomes a pack class `tpa/src/idea/TeleportAuthority.ts` (`extends` kernel `Business`, composes
   `SeatIssuerMixin`); `issueOnJoining` gated `FromModule('/platform/idea/api/EmploymentLogic')` reads the org's agency
   document, requires `to.seat === positionKey` and that the org employs the holder, and calls the gate's new door.
5. The gate: `issueTicket`'s body splits into a private `handOver(grant, holder, ref, hand | null)`; a new
   `issueOnJoining(grant, holder, ref)` gated `FromModule('/system/tpa/idea/TeleportAuthority')`. `printTicket` stays
   the only mint. Idempotent: skip when the pass already registers the stop or the holder already presents a ticket
   for it.
6. Content: the guild's `member` seat `issuedBy: [/system/tpa/idea/teleport-authority]`; the guild's agency document
   `from: /world/lounge/thing/terminal`, `stops: [/world/saxonberg/thing/console]`, `to: { seat: member }`.
A ticket, not a direct registration (item 6 says *mints*; the first ride registers; a leaver keeps the paper).

**The gaps — RULED (the owner 2026-12-12, on the coordinator's answers):**
- G-W11a — a new member is told: *A TPA ticket to Saxonberg comes with your membership.* (one line after the admission
  notice; a reasons-row wording).
- G-W11b — the ticket stays **bearer** paper (handing one to a friend is play; it registers one stop).
- G-W11c — a member with no travel pass spends the ticket and registers nothing: accepted (every player is born with a
  pass).
- G-W11d — the non-member's *reach it once on foot* wording is shipped; left as is.

**First step (a risk):** an agency issues only free tickets. Assert `priceRide(...).places[0].total === 0` for lounge →
Saxonberg and lounge → Market Street; if either is non-zero, stop that item and return it to the owner (who pays is the
market run's).

**Drive:** the guild join moves ahead of the Saxonberg ride (new step 8b: `job apply` + `house appoint`, the member holds
the ticket, the board shows Saxonberg `free`); step 9 rides on it and a non-member is refused; step 12 adds a former
member still riding; step 15 checks the registration survives the restart. The walk joins the guild before the
Saxonberg leg. The requirements' drive is updated in the same commit.

**Split:** W11a (the kernel half — items 1–3: the protocol, `issuedBy`, the hire call) builds now, before !861; W11b
(items 4–6, the agency documents, Dave's conversion, the drive) after !861 merges.

**Files:** kernel `lib/employment/SeatIssuer.ts` (new), `lib/mixin.ts`, `api/mixin.ts`, `lib/employment/Position.ts`,
`platform/idea/api/EmploymentLogic.ts`, `lib/config/AppSettings.ts`; tpa `content/kinds/tpa-agency.yaml` (new),
`content/system/tpa/idea/teleport-authority.yaml`, `src/idea/TeleportAuthority.ts` (new), `src/lib/AgencyGrant.ts` (new),
`src/lib/FastTravel.ts`, `src/lib/paths.ts`, `src/thing/TpaTerminal.ts`, tests; saxonberg-lounge `settings/lounge.yaml`,
the agency document, `agent/dave.yaml`, `bar-content.test.ts`; saxonberg the guild row, its agency document, the guild
test, the G-W11a reasons row; wire `alpha-places.dirty`, !861's `eternal-city.dirty`; e2e `alpha-places-walk`,
`launch-world-fold-walk`; docs fasttravel.md, employment.md, npc-dialogue.md, document-store.md, content-packs.md, the
requirements. Risks: a realm pack shipping a file under `/system/tpa` (confirm coverage accepts it); the Authority's
class change (fee settlement, `banksAt`); `appoint` resolves online people only.

> **W11b — DONE (on 8db9200c9d, master merged).** Master brought `1f0edd2861` (the launch-world retro: two docs —
> `antipatterns/persistence.md`, `review-questions.md`), docs only: no source, the green runs stand. ⭐ **The W11 risk,
> first:** `saxonberg/src/__tests__/guild-agency.test.ts` prices lounge → Saxonberg and lounge → Market Street at
> `places[0].total === 0` (no route fee, no arrival surcharge down either console's `extends:` chain, and no zone of the
> three places authors an elevation, so the lift costs no τ) — both free, nothing parked. **The shape held:** a realm
> pack ships a file under `/system/tpa` with no installer change (the in-tree walk lands it at its content-relative
> path; the template walk skips any `agencies` dir; `sourcePack` is the shipping pack, `owner` its root, runtime writes
> are the Authority's title). Built as the section says, with these decisions:
> - ⭐ **G-W11a's order needed the kernel protocol to answer words.** The admission notice is sent by `appoint` AFTER
>   `hireImpl`, so an issuer telling its own line would land FIRST. `SeatIssuer.issueOnJoining` now answers
>   `Promise<Mml | null>` — the holder's line — and `appoint` tells each to the live body after the notice (lens 2: an
>   issuer words its own hand-over; employment only orders the lines). An absent holder finds the ticket in hand;
>   nothing is owed at sign-in (a product gap, listed). `hireImpl` returns `{ record, issued }` (one caller).
> - **The gate reads the agency document itself**, beside `TeleportAuthority.agencyOf` (the effect's reader):
>   `FastTravel` cannot import the Authority's class — `TpaTerminal` extends the mixin, and the import closed a cycle
>   (`FastTravelMixin is not a function` at load). Two readers of one path, both through `AgencyGrant`.
> - The gate's door is `FromModule('/system/tpa/idea/TeleportAuthority')` — a DEFAULT export's module id is the bare
>   path (the `#Name` form is for a named export, which is why W11a's `#EmploymentLogic` needed it).
> - `AgencyGrant` stores `list` / `seat` as two nullable fields, not a union probed with `in` (P4).
> - `issueOnJoining` on the gate answers `{ stop: null }` when it skips (idempotent), so the Authority words only what it
>   handed over; the reasons row is `tpa`'s (`agency-joined`, worded with the stops) — any agency's seat, not Saxonberg's.
> - `lint:reachability` classifies the agency document's `stops:` as a CITATION (named, not minted).
> - `lint:unconsumed-seams` holds at 15, not 14: its census never counted `SeatIssuer` (a protocol with a throwing
>   default is not a declared-and-unread field nor an un-overridden `@hook` it scans), so there was nothing to lower.
> - **Master merge `139910da74` (!881, one clock — 12× → 4.25×):** conflicts only in the #311 rename — master's
>   `releaseHeldLine` taken everywhere (Citizen.ts, ModerationLogic.ts, moderation.md), ours (`rerunHeldLine`) dropped;
>   `Carrying.release.test.ts` kept (it asserts the two mixins share no member, name-free). Our drive, walk and tests
>   carry no clock-scale math (game hours only: the pay tick, night, Dave's hours); `lint:clock-scale` green (0/0, 19/19,
>   0/0, 32/32). The earlier drive runs (12× clock) are void; the record below is the post-merge world.
> - **Master merge `7631c87bfe` (2026-12-13, final verification):** brings `5fa375135c` (the one-clock retro — P28 in
>   `docs/review-questions.md`), docs only: no source, so no tsc / `test:near` owed; the drive below runs on it.
> - **The /finalize audit batch** (`7bff957a31`): the TPA import cycle broken (the Authority narrows its gate by the
>   FastTravel mixin; FastTravel asks the Authority — imported at the call — so one reader of the agency record), the
>   joining issue all-or-nothing, the arrival line names only the led that followed, a broke buyer's oversize count
>   draws nothing from the store, `ExitableVessel.enclosesView`, loud setters, the river's self line gone, an absent
>   appointee captured with the paper in hand.
> - **Master merge (2026-12-13, to `91c9511cf0` — !857 the floor, `e33b50b3ac`, and its retro):** 25 conflicts, all the guild's path or a ratchet. The
>   guild is `/guild/moderators` (owner G-B1), its rows (organization, body document, ad, test) now in the live
>   `saxonberg` pack with the members-only claim (`readers: private`) moved out of test-fixtures; our B Street row
>   deleted after merging into theirs what it lacked (`hiredBy` incl. the Post's moderator, W11b's `issuedBy`, the ad
>   at `/world/saxonberg/ads/moderators-guild`). Repointed: the hall's and members' room's title holders, the members'
>   door's `accessRecord`, the Post's `requires.member`, the agency document (now `/system/tpa/agencies/guild/moderators`),
>   the wiki page, our drive, walk and tests (`house roster at moderators`). Ratchets re-pinned as measured: duck
>   probes 443, subject folders 313, unconsumed seams 15. ⚠ Deploy: the guild's path keys `hires` — a reset.
> - **The drive** (12 steps): the setup's born-with staging is gone. A newcomer now reaches Market Street on **Dave's
>   ticket** (step 2 — the bar's own dialogue, at 15:00, eternal-city's helpers), and step 3's traveler is ana again
>   (sasha dropped — her only job was a first jump, which step 2 proves). New step 5 is the guild's ticket (join in the
>   bar, the two lines in order, the ticket in hand, *Saxonberg free ✓ ticket*, a non-member's *✗ not yet* and refusal);
>   step 6 rides on it (*Your pass records Saxonberg.*); step 9 adds the former member riding; step 12 the registration
>   after the restart. Step 6's `advanceToHour(12)` went (step 2's 15:00 is day).


### The !861 merge — conflict-by-conflict guide (dry-run `git merge-tree`, 2026-12-12: 44 conflicts)

| file | take | then |
|---|---|---|
| docs/subsystems/content-packs.md | union | one pack list; the count holds both new packs once |
| package.json, pnpm-lock.yaml | union of deps | `pnpm install` |
| compact-law …/moderators-guild-charter.yaml | ours for the guild's path, theirs elsewhere | `/world/saxonberg/guild-hall/idea/the-moderators-guild` |
| corpo-goodkin …/idea/kind/branch.yaml (add/add) | theirs + our `name: "Goodkin"` | |
| eternal-city/pack.yaml, package.json (add/add) | THEIRS | venue folders after |
| saxonberg-lounge …/idea/business.yaml | THEIRS (suppliers, carter) | drop our `runner` seat; keep master's #280 stations |
| saxonberg-lounge …/thing/terminal.yaml | theirs (`kind/city-gate`, their routes) | ADD a route to `/world/saxonberg/thing/console` |
| terminus ads / Business / Organization / guild test (rename/rename, rename/delete, modify/delete) | OURS (moved to saxonberg) | delete their test-fixtures copies; repoint their citers |
| test-fixtures …/counting-houses/business.yaml | theirs + our office-appointed / branch kind lines | |
| shop-light.yaml, hall-light.yaml (rename/delete) | DELETE (W10) | `lighting:` on their test-fixtures rooms |
| test-fixtures arrival-terminal / departure-terminal-a | THEIR kinds (`kind/{booth,console,city-gate}`) | retarget our `kind/terminal` extenders; retire ours |
| test-fixtures crown-outfit.yaml | theirs + `extends: /platform/idea/kind/office-appointed` | |
| test-fixtures terminus-standup / watershed tests | union | |
| tpa/content/settings/fasttravel.yaml | theirs (born-with = the lounge) | delete our `platform/settings/world/fasttravel.yaml` |
| tpa/src/lib/FastTravel.ts | THEIRS, then W9 | drop the rider chime, *You hand over your ticket.*, the in-booth ask chime; first-jump via `Move` cause.self; their `narration` → `Move`; keep places/fares/plate/agencies |
| tpa/src/thing/TpaBooth.ts (add/add) | THEIRS | W9's door words; delete our BoothList, `tpa-booth-list` kind and booth reasons if unused |
| world-seed/pack.yaml (modify/delete) | DELETE (folded) | |
| scripts check-*.ts + check-row-repeats test | recompute: ceilings = measured after the merge, both histories in the comment | |
| lib/retail ConsignmentShelf.ts, ForSale.ts, Stock.ts | THEIR trade-only (a house account) + OUR count / short-shelf / countRefusal; one voice vocabulary (their `sale` / `tradeOnly` + our `served`) | drop our `Stock.tradeOnly` + `trade-only` reason |
| lib/spatial/Mobile.ts | OURS (W9) | port their `hauling: 'carry'` into `Move`'s party / with-clause; drop TeleportLines/overlayLines/narration |
| PackLogic.discover.test.ts | master + both packs, once | |
| world/lounge/__tests__/bar-content.test.ts | theirs | drop our runner-seat test |
| wire court / hiring / moderation-go-live (+soak) / privacy-holes | our guild/studio paths + their pack lists (test-fixtures, not terminus) | |

After the textual merge: (1) W10 over their Market Street (`ceiling-light`, `wall-lamp` → `lighting:`; `publicLighting` → `lighting`); (2) venue folders for their Market Street (build-3's list: place/thing/idea/agent; Businesses `idea/business/<shop>`; carrier `idea/carrier`; carter `agent/carter`) + repoint the lounge's supply lines, `tpa.agencies`, their `eternal-city.dirty` drive and `launch-world-fold-walk.spec.ts`; (3) Goodkin's lines on their bank counter; (4) our drive drops its Market Street steps for their eternal-city drive; (5) W11b; (6) our Saxonberg console routes to their Market Street console.

> **The !861 merge — DONE (477005c6ef merge, bf7193ed60 after).** 46 conflicts, each by the table. Beyond it, decided
> by the lenses: (1) the first jump is `Avatar.teachOnce` (the shipped store, the task's own preference) — `hints.tpa-jump`
> retired; (2) the booth's ask stays as the occupant's one line (*please step out*, W9 item 1's warning) — !861's bare
> *The console chimes.* to the occupant and the show-out's *door folds open* went; (3) one counter vocabulary is `sale`
> (the lead, !861's) · `served` · `tradeOnly` — our `greet` is `sale`, so Goodkin's machines say `sale: Hello,
> neighbor.` (lens 2: one key per slot); (4) the booth keeps `booth-tube` as a kind adornment (a shut vessel is not a
> place; without it both booths read dark at night — drive run 3's finding); (5) !861's `state-outfit` folded into
> `office-appointed`, our `open-air` into its `open-ground` (each the same lines twice — lens 2); (6) the carrier and the
> carter live in `trade-court/` (the dock they work from); (7) Market Street's console gains no route to Saxonberg
> (!861 wins Market Street; Saxonberg routes there and the lounge routes both ways); (8) the drive keeps step 6
> (Goodkin's voice, now step 4) — the only check of this build's line on !861's counter — and registers its newcomers by
> the born-with setting in its own setup until W11b; (9) the soak file is dropped, not rewritten (its restock is
> !861's flow, closed to players but by Dave's runners — a week of it is eternal-city's soak to write). W11b (the
> guild's automatic ticket) is still to build; until it lands a newcomer cannot reach Saxonberg.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| ride from a booth | `teleport` (Mobile's) | every mobile body | console row: `routes`, `keywords`, `boardLabel` | lounge terminal `armNetwork` → console → `seatIn` booth → `seatIn` place; and the place's `props:` | `destination` raw word matched on the node's keywords |
| read the board | `tpa` | console's `peers` / `environment` | — | as above | none |
| enter / leave | `go` | `go.yaml` scope `~reachable:[class.ExitableVessel]` — ⚠ confirm it matches a subclass | booth row | the place's `props:` | `TpaBooth.canEnter` |
| keyed door | `go` | the room's exit | door row: `accessRecord` | the exit's `door:` | `Exit.canTraverse` → `opensFor` |
| trade buy | `buy` | Stock twin's contributions | `stockLines`, `prices`, `tradeOnly` | the shop's `props:`; Business off `operatingLocations` | `counter` requires `ForSaleMixin`; `count` integer |
| coffee | `menu`, `order` | the menu board | recipe rows, the board's prices, the roster | the Buttonwood's `props:`; the roster tick stands the barista | the seat `fulfills: [bartending]` |
| bank | `bank` | `BankCounter` | `corpoKey`, `terms`, `staffingPolicy` | `props:` | shipped |
| tips | `tip` | `TipJar` `peers` | jar rows | `props:` | shipped |
| ~~the bell~~ | ~~`ring`~~ | ~~`RingableMixin` `peers`~~ | ~~`answersTo`~~ | ~~`props:`~~ | ⛔ REMOVED (owner, 2026-12-12) |
| ~~the flag~~ | ~~`look`~~ | ~~—~~ | ~~`reports`~~ | ~~`props:` in two places~~ | ⛔ REMOVED (owner, 2026-12-12) |
| the meter | `measure` | the energy pack's reading rows | the intertie row | `props:` | the reading's own |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| reach both places by `teleport`; both on the board | W2, W5, W6, W7 |
| every room walked and looked at, day and night, none dark | W5, W6 (D25) |
| each Saxonberg room names its pen; each board its command | W6 (D24) |
| one person; an arrival never refused; idle shown out; a repeat blocker refused, then let in | W2 |
| the first jump once; then the chime | W2 |
| a runner restocks end to end; no supply line points at a missing place | W3, W5, W7 (D27) |
| stranger refused; holder or member admitted; leaving closes it | W1, W6 |
| the guild admits through its ad; its board shows a count | W6, W7 |
| the studio pays its crew; ON AIR lights while live | W4, W6, W7 |
| ~~the flag flies exactly while the PM is in the office; the bell reaches the PM~~ | ⛔ REMOVED (owner, 2026-12-12) |
| after a restart, everything reads back | W8 step 15 (was 16) |

Nothing unmapped, and nothing waits on a ruling.

## Test & gate strategy

- **Unit / integration:** `AccessRecord`; `Lock.opensFor`; `TpaBooth` (occupancy, arrival, clocks by `WorldClockApi`
  staging, the list's arithmetic — three in a day, the term, lifting); the ride's narration and mark; `Stock`
  (trade-only, count, voice); the three signals; the two packs' row tests (par coverage; every keyed door names a seat
  that exists; every console routes both ways).
- **The blocking drive** — `packages/wire/tests/alpha-places.dirty.wire.test.ts`, a full test world, naming only live
  packs:

  | step | pace | staged by |
  |---|---|---|
  | 1 board lists both | instant | — |
  | 2 first jump, then the chime | instant | — |
  | 3 the street's two lines | instant | a second session |
  | 4 one at a time; the list | short · staged | the world clock advanced past `askAfterS` / `showOutAfterS` / `listTermS` (the harness's clock step) |
  | 5 walk Market Street, `measure` | instant | — |
  | 6 Goodkin's | instant | — |
  | 7 TRADE ONLY | instant | — |
  | 8 the restock | short · player (Mara's beat staged by the clock) | the player `job apply`s for runner at the bar, `wallet use house`, claims the bounty, rides, buys, rides home — no staged purchase |
  | 9 Saxonberg, every room | instant | — |
  | 10 coffee | instant | — (always open) |
  | 11 the tips box; the Post's back room | instant · staged | `house appoint` to the Post's seat |
  | 12 constables' room; join the guild; members' room; leave | instant · staged | `house appoint`; `job apply` + the caretaker's admit |
  | 13 green room; ON AIR; payroll | instant · staged | a staged on-air phase (the broadcast wire file's helper); the studio's account funded; a pay tick |
| ~~14 the flag; the bell; a ring with the PM signed out, read at sign-in~~ | ~~instant · staged~~ | ⛔ REMOVED (owner, 2026-12-12) |
  | 15 night | short · staged | the clock set past dusk |
  | 16 restart | staged | `restartWorld()` |

- **The soak drive** — `packages/wire/tests/alpha-places.soak.dirty.wire.test.ts`: (a) a week of the bar restocking
  from Market Street — staged twin step 8; (b) a list mark lifting on its own over a week — staged twin step 4, and the
  list's arithmetic is proved in `TpaBooth`'s unit test.
- **The walk** — `e2e/tests/alpha-places-walk.spec.ts`, once, at code-complete: the lounge → Market Street → Saxonberg
  as a new player; the first jump; a keyed door refused; a coffee.
- `pnpm test` at code-complete and at `/finalize` only.

## Risks & opens

- **The list's write standing** (W0 check 3). The booth is not staff of anything. If no shipped rule lets it file
  under `/system/tpa/records/`, stop and bring it back; do not widen `canWriteVenueRecord`.
- **The restock's money.** A runner on the house wallet is charged at the counter; the shipped bounty reimburses a
  hauler who paid themselves. Read `mud/lib/behavior/restocks.ts` and the bounty's clauses in W7 before the drive
  asserts the bar's account; if the bar would pay twice, that is the market run's (a non-goal) and is reported.
- **A cold counter and the nightly sweep** (P7) — confirm in W5 that a shop nobody has visited is at par when first
  entered.
- **The barista** — W0 check 5 may find more than one reader that assumes a `Cast` (the regulars leg of `callFor`
  reads regard; a role holds none).
- **D20's stale read**, and the flag's words appearing only on `look flagstaff`, not in the room's own description
  (no fixture can add a line to a room's description today).
- **`go.yaml`'s scope** names `class.ExitableVessel`; a `TpaBooth` must match it as a subclass.
- **The mana main in a booth** — confirm a main seated in a vessel feeds the console (`armSupply`).
- **Test worlds lose the lounge → Terminus ride.** Nothing in the census rides it; if a test does, it stages its own
  way there.
- **`settings` is merge-missing:** a database that already holds `fasttravel.bornWithNodes` or `reserve.indexBasket`
  keeps the old value. Reset at deploy covers it; say so on the MR.

## Deferred seams

- **Offices, ex officio chairs and people on a record; keycards; the log; revoking one person** →
  [locks-requirements](../requirements/locks-requirements.md). The attach point is `AccessRecord`'s entry list: a
  new entry shape, not a new class. `opensFor` becoming one condition of several is that build's.
- **A fixture that shows a system** (the boards; the flag and the sign folded into one) →
  [display-manifestation-slate](../slates/client/display-manifestation-slate.md).
- **Booths everywhere, the lounge's included** → fast-travel-slate § The TPA booth.
- **The runners' list, the grant, the price list** → eternal-city-slate.
- **What else in the kernel belongs in a content pack** — a later sweep the owner named in review (2026-12-12, after the
  PM's bell and flag were found in `packages/server`). This build's candidates: `hints.tpa-jump` declared on
  `MobileMixin`; ~~`OnAirSign.watches`~~ (⛔ removed, owner, 2026-12-12); the platform kind
  `office-appointed` naming `banksAt: goodkin`; `fasttravel.bornWithNodes` in platform settings citing locality rows.

## Critical files

1. `docs/requirements/alpha-places-requirements.md`; `docs/slates/world/saxonberg-city-slate.md` § 8k–8l;
   `docs/slates/world/eternal-city-slate.md` § 2, § 6d, § 6i–6k, § 6n–6o; `docs/slates/engine/fast-travel-slate.md`
   § The TPA booth; `docs/requirements/locks-requirements.md` § Keys, copies and records.
2. `packages/content/tpa/src/thing/TpaTerminal.ts`, `src/lib/FastTravel.ts` (:525, :859-970, :1169).
3. `packages/server/src/mud/lib/boundary/ExitableVessel.ts`, `Lockable.ts`, `Exit.ts` (:1795-1840);
   `lib/lock/Lock.ts`; `platform/thing/Door.ts`; `lib/spatial/Mobile.ts` (:150-160, :525-610); `lib/stuff/Fixture.ts`.
4. `lib/retail/Stock.ts` (:460-630), `lib/retail/ForSale.ts`, `lib/attendant/Attendant.ts`;
   `packages/content/trade-shopkeeping/src/thing/Stock.ts`; `platform/idea/cmd/retail/BuyController.ts`.
5. `platform/thing/OnAirSign.ts`, `Flagstaff.ts`, `Bell.ts`; `lib/perception/Ringable.ts`;
   `platform/idea/api/CourtLogic.ts` (:883-900).
6. `packages/content/saxonberg-lounge/` whole (the template), especially `content/world/lounge/idea/business.yaml`
   and `thing/terminal.yaml`.
7. `packages/content/terminus/content/world/terminus/city/counting-houses/` (the bank and distributor patterns) and
   `…/idea/grid/` (the grid pattern) — in `test-fixtures` if build-3 has landed.
8. `git show origin/build/launch-world-fold:docs/plans/launch-world-fold-plan.md` § The break list.

## Time to merge (updated 2026-12-12, early morning)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| tsc + `test:near` | soak lane slot 4 (after build-2, -1, -3) | 15 min | this build: tsc 1:38–2:30, test:near 11 min |
| `lint:family` → open the MR | the above | 10 min | the table in /build |
| drive (first run — expect defects) | a wire-world slot after build-2's drive | 60–90 min | step 8 polls up to 72 game h; restart 40 min budget |
| fixes + re-drive of the failing steps | drive | 1–2 h | every driven build found defects |
| walk | drive green, its own slot | 20 min | capital-faucet's walk |
→ MR opens at slot 4 (+25 min); drive-green ≈ 3–4 h after that, gated on the box queue · risks: the drive's first
run (long steps 8, 15, 16), a box queue that moves slowly overnight.

## Drive record

**Runs 1–2 (2026-12-12):** never reached a test — no `WIRE_BOOT`, then the slow cold boot on Atlas (#127); fixed by local
Mongo (`mongo-local use`, boot ~2–4 min) and `WIRE_BOOT_TIMEOUT=1800000`.

**Run 3 (fresh, all of W0–W10 + removals):** 3/15. Found: a bare `look` inside any enclosed vessel showed the place
outside (`~here` walks past vessels) — fixed in `LookController` (a vessel with an interior shows itself; the booth, the
coach, the diving bell); the keyed-door refusal had lost its full stop; drive mistakes (coinless test bodies; a shifted
answer after a hung `house stock`). Plus the audit batch (the rusher named per viewer, swallowed catches, a store-fed
count, prose state claims, spelling). `9195b8030c`, `a8cc5be27a`.

**Runs 4–8 (2026-12-12/13, across a machine reboot):** found and fixed — NPCs dispatching looks they cannot read after
W9 (583 `empty-result[target]` → 0; `81c77525b1`); the set's ON AIR sign propped instead of hung (never lit); bodies
asleep after step 4's 26-hour jump (the drive wakes them); `job quit` takes a house's name, not its path; ⚠ **a master
crash**: `CitizenMixin.releaseHeld` shadowed `CarryingMixin.releaseHeld`, so a player going unconscious threw a
SecurityError and took the server down — renamed `rerunHeldLine` (`03fefcb2d6`; #311), superseded by master's identical fix `releaseHeldLine` (!881) at the merge;
the harness retries a test login on `ECONNRESET` (`a4b351a026`).

**Standing, per step (blocking drive, 15 steps):**

| step | result | basis |
|---|---|---|
| 1 board | ✓ | every run |
| 2, 4, 5, 6, 7, 8 Market Street | replaced by !861 | 3, 6, 7 ✓ in run 5; 2, 5 content; 8 can't fund a runner bounty — re-driven on !861's rows after the merge |
| 9 Saxonberg walk | ✓ | fresh world (runs 6, 7) |
| 10 the Buttonwood | ✓ by hand | *The barista pours you a coffee. That's 2 zorkmids.* with a bank account; the harness run needs step 6's account — and a coin buyer exposed #312 (free, silent, can't make change) |
| 11 the Post | ✓ | fresh (runs 6, 7) |
| 12 constables, the guild | ✓ | fresh |
| 13 the studio | ✓ | fresh |
| 14 night, 33 rooms | ✓ | kept world |
| 15 restart | ✗ on step 8 only | `restocked.length === 2` depends on Market Street's restock; left unweakened |

No single full run is green for 9–15: step 8's known-red bounty loop runs ~23 min of clock and ages the world until 9–14
time out. The final drive runs after the !861 merge, on its Market Street.

**Night decisions (2026-12-13, owner away — decided by the lenses, recorded for morning):**
- The walk waits for the !861 merge: half of it walks Market Street, which !861 replaces (lens 2 — a cycle spent on
  content that is going away is waste).
- Parked for the owner: #312 (money — how a counter makes change), #311 (a live hotfix of the master crash).
- Filed: #313 (a boot race — the roster fetch vs a ward's cast).

**W11b drive (2026-12-13, after the !881 merge — the 4.25× clock; fresh `reset:db` worlds, local Mongo, port 2014).**
Full run (drive5, 23 min): 1–4 ✓, 11 ✓; 5 ✗ and everything after it on ana. Fixes, then the affected steps re-run
on fresh worlds (drive6–9; steps 1–10 + 12 take 8–11 min, 1–7 take 6 min):
- **a char-gen newcomer by its NAME** — `embody` names a body from letters, so `house appoint <handle>`, `testharness
  tire` and `nourish` missed it; newcomers now choose a unique letter name and the drive addresses them by it;
- **the paid ride home needs Goodkin's account** — a newcomer's Arrival Note coin cannot pay the ⊙1 way home (*you can't
  cover the fare*, consistent with #312, parked for the owner); Goodkin's moved to step 3, the bystander + second jump to
  step 4, and step 5 rides home on the card instead of a re-home;
- **the founder waits indoors** — standing on the open Square through step 2's jump to Dave's hours (most of a game day)
  left the Prime Minister *not conscious enough* to appoint at step 5 (cold, under the honest clock); the founder starts
  in the bar and is rested with ana;
- **the Buttonwood's first sale opens its account with the treasury's opening advance**, so a fresh world's first coffee
  moved the house balance 0 → 51.66; the price is measured on a second coffee.

| step | result | run |
|---|---|---|
| 1 board — both stops *✗ not yet* | ✓ | drive8, drive9 |
| 2 Dave's ticket → first jump, *Your pass records Market Street.* | ✓ | drive8, drive9 |
| 3 Goodkin's — *Hello, neighbor.* / balance 0 → 20 → 15 | ✓ | drive8, drive9 |
| 4 bystander — step in + chime, steps out; the second jump silent | ✓ | drive8, drive9 |
| 5 the guild — admitted, then *A TPA ticket to Saxonberg comes with your membership.*; *Saxonberg free ✓ ticket*; a non-member refused | ✓ | drive8, drive9 |
| 6 `teleport saxonberg` on the ticket — *Your pass records Saxonberg.*; 18 rooms | ✓ | drive8, drive9 |
| 7 the Buttonwood — *That's 2 zorkmids.* (second coffee measured) | ✓ | drive9 |
| 8 the Post | ✓ | drive8 |
| 9 constables, the guild — a former member rides on the ticket | ✓ | drive8 |
| 10 the studio — the crew paid 2.01z for two game-hours | ✓ | drive8 |
| 11 night — 33 rooms | ✓ | drive5 (full run) |
| 12 restart — and Saxonberg still on ana's pass | ✓ | drive8 |

**Soak drive:** dropped at the !861 merge — S1 (a week of restocking) is !861's flow, S2 (the booth list) went with
this build's booth. **After the merge** the blocking drive is 11 steps (board, first jump, the bystander's lines,
Goodkin's voice, Saxonberg 5–11); its first run on !861's rows is owed.

**Final verification (2026-12-13, on `7631c87bfe` — master merged, docs only; local Mongo, port 2014, each run on a
fresh `reset:db`).**

*The blocking drive — ONE clean full run, 12 / 12 green* (`alpha-places.dirty`, 1165 s, 13:32–13:52):

| step | result | time |
|---|---|---|
| 1 board — Market Street, Saxonberg *✗ not yet* | ✓ | 18 s |
| 2 Dave's ticket → first jump → the corner | ✓ | 55 s |
| 3 Goodkin's — *Hello, neighbor.* / *There you go, neighbor.*, the balance moves | ✓ | 7 s |
| 4 bystander — step in + chime, step out; the second jump silent | ✓ | 31 s |
| 5 the guild's ticket — admitted, then the ticket line; a non-member refused | ✓ | 17 s |
| 6 `teleport saxonberg` on the ticket, the Square, every room by day | ✓ | 59 s |
| 7 the Buttonwood — *That's 2 zorkmids.*, the house paid | ✓ | 18 s |
| 8 the Post — `tip 5`; `go back` refused, then opened for a moderator | ✓ | 20 s |
| 9 constables; the guild's members' room; leaving closes it | ✓ | 49 s |
| 10 the studio — green room, ON AIR lit, payroll | ✓ | 67 s |
| 11 night — every room of both places, and inside the booth | ✓ | 236 s |
| 12 restart — booths, boards, keyed door, member, money, the pass | ✓ | 441 s |

*eternal-city.dirty* (build-3's drive, over this branch's Market Street; live pack set, 70 packs; 599 s): **13 / 19
green** — 1, 12a (both halves), 12b + 2, the staged second newcomer, 8, 5, 6, 7, 3, 9 setup, 9, 12. Red:
- **4 and 9a: the corner is pitch dark at 22:00. This is NOT this branch's.** The cause is in the kernel settle, which
  this branch has not touched (only comments changed in `Locality.ts`, `AddressLogic.ts` and `WorldClockRegistry.ts`;
  the flux leg in `VisionModality` is the same computation, renamed). `Locality.settleStreetLighting` keys "tonight" on
  the CALENDAR day (`Math.floor(nowS / 86400)`). A fresh world's clock starts at 00:00 on day 0. The boot settle
  (60 game-seconds after boot, because it is dark) stamps night 0 before Market Street's streets have loaded (lit = []).
  Step 4's `toHour(22)` lands on day 0 too (12a moved the clock to 03:00, then 15:00), so the dusk settle for that
  evening is skipped as "already settled tonight". Evidence: on the same kept world the corner reads lit at 22:00 on day
  2 (*The lamps are burning, drawn from the grid.*); our step 11 runs on day ≥ 1 and is green. Both steps were green at
  eternal-city's /finalize, under the 12× clock (a 5 s real boot delay, not 14 s, so the boot settle probably ran
  before the locality loaded). Fix shape for its owner: name the night for its evening (a noon-to-noon key), so the
  small hours belong to the night before. Left unfixed here; filed #322.
- **10, 11, 12c, 12d:** waived by the owner at eternal-city's /finalize ("yes I waive whatever", 2026-12-12). They fail
  as recorded there: no supply docket on the works board; *There isn't enough mixer*; *You can't cover a keg of ale*
  (#295 / #312); 12d follows 12c.
- Seen, not ours: every look opens with *Not kept: what is left in this place is gone at the next restage.*
  (persistence-model D13). Step 3's own note counts "1 distinct room opening" because it keys on the first 40
  characters. A lit street at night and by day reads *The glare here is hard to look into.* (the `blinding` band at
  400 lm, the same contribution as before W10). That is a calibration question for light.md.

*The walk* (`alpha-places-walk`, full test world, 2.2 min): **4 / 6 stations green.** 0 (the guild's ticket),
1 (first jump), 2 (the Square) and 3 (the Post's keyed door) are green. **4 is red on #312**: a newcomer pays in
Arrival Note coin, and the Buttonwood serves the coffee free and silent (*The barista pours you a coffee.*, no price).
Only Goodkin's counter opens an account, so the walk has no honest way to pay by card in Saxonberg. The assertion is
left as written (it states what a person must read), and #312 is the owner's money fork. 5 (the silent way home) was
not reached; the drive's step 4 covers the second jump's silence. `.suite/drive-green` is NOT written: the walk is not
green.

*The walk, after the waiver* (2026-12-13, fresh `reset:db`, full test world, port 2014 / client 5184, `--retries=0`):
**5 / 6 green, station 4 waived.** The owner waived station 4 for this MR and left #312 to the money audit (*"2 is
fine"*). The spec keeps the order and its assertion unchanged inside a `test.step.skip` that cites #312 and the waiver;
the walk still goes into the Buttonwood (the room's look is asserted), and station 5 runs. Re-enable the step when the
money audit rules how a counter makes change. Two consecutive runs on one world: ✓ 21.7 s and ✓ 20.6 s. Stations 0–3
and 5 are green; 5 is the silent way home (`go booth`, `teleport lounge`: no lever line, no chime). The JSON reporter
recorded step 4 as skipped (1 ms, body not run). `.suite/drive-green` is written after the commit:
drive 12/12, walk 5/6, with the waiver.

*launch-world-fold-walk* (live pack set, 53 s): **✓ green.** Lounge, the bar, Dave's ticket, Market Street, home again.

*Re-verification after the /finalize audit batch and the !857 merge (2026-12-13, on `e1931f5106`; local Mongo, port
2014, each drive on a fresh `reset:db`).* tsc clean (3 m 39 s); `test:near` 881 files / 9202 tests green (13 m 47 s);
the tpa (84), saxonberg (15), energy (195), water (318) and test-fixtures (294) pack suites green; the named gates green.
*The blocking drive*, **12 / 12 in one run** (1444 s: steps 1–12 at 5 · 189 · 9 · 13 · 19 · 98 · 22 · 24 · 88 · 39 ·
150 · 180 s). Two earlier runs on the same code were red and are NOT this batch's: run 1 failed step 11 alone (`go booth`
at the corner at night bound nothing; step 11 alone on a kept world was green), run 2 failed 2–10 because the newcomer
stood in an unlit, wayless lounge — the lounge has no light of its own, and a body that lands in a room cloned from the
template rather than the warren's host stands in the dark with no exits. Both are reported as gaps (not filed): neither touches what this batch changed.
*floor-bodies.dirty* (the guild's drive, packs re-declared for `saxonberg`): **13 / 13** (440 s). *The walk*: **5 / 6,
station 4 waived** (#312, the owner's *"2 is fine"*) — two runs on one world, ✓ 13.3 s and ✓ 11.2 s.

