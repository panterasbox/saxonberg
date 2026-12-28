# Wearables — implementation plan

Executes [wearables-requirements](../requirements/wearables-requirements.md) (agreed 2026-12-25). **Kind:** feature.
**Leads from:** kernel — first consumers are the testbed's cobbler and farrier, the shipped canvas shoes, leather boots
and wool socks, the culture build's hold boots, and the launch world's two authored floors. Bodies gain an inherited
height and foot length; stock goods gain sizes and a shoe can be made to one foot; a step can trip over a readable
hazard, decided by the step; the ground acts on a bare foot; hooves wear and are shod; a wrist takes a watch whose drift
is its mechanism's; every line gains a Clock app; a smartwatch reads its wearer's body. Seeding slate and reuse ledger:
[wearables-slate](../slates/engine/wearables-slate.md).

Abbreviations: `S/` = `packages/server/src/mud/`, `C/` = `packages/content/`, `PC/` =
`packages/content/platform/content/platform/`, `TF/` = `packages/content/test-fixtures/`.

## Product gaps — all ruled (owner, 2026-12-25: *"this is all fine"*)

The rulings are in the requirements' surface; every ⚑G below reads as ruled here. The words for ⚑G7 are the
requirements' table *The remaining lines*, shipped as written.

| # | ruling |
|---|---|
| G1 | `buy <thing> [<count>] [--size <size>]`. The count is untouched. Bare picks the in-stock size nearest the buyer's own foot or body, and the line names it. |
| G2 | A setting, `phone.alerts`: `aloud` (default) · `vibrate` · `silent`. It chooses how the phone's `alerts` manifests (D31). Earbuds stay deferred. |
| G3 | Bare picks the most exact timekeeper in reach; `with <timekeeper>` picks another, on `timer`, `stopwatch` and `alarm`. |
| G4 | An alarm is on the game clock; `--every day` is every game day. |
| G5 | Socks go on first; the snug line is said by `wear boots` (*"They sit snug over the socks."*). The ladder is unchanged. |
| G6 | Anyone on shift at the shop hands a finished order over; it is kept with no expiry. |
| G7 | Approved lines in the requirements. A line in neither the transcript nor that table is still a product gap. |
| G8 | `wind`/`adjust` are the timepiece's, not innate (D26). |
| G9 | ✅ Unblocked: culture-language !923 merged (6d5a61d88e) and is merged in here. Tolla wears `hold-boots` (`C/panterasbox-lounge/content/world/lounge/{agent/tolla,thing/garment/hold-boots}.yaml`); W2 cuts them to her. |

**After the culture merge (2026-12-25):** `lint:no-degree` refuses code that shows, ranks or gates by a person's
culture; content cites a culture's claims with `expresses:` (`lint:cultures`). It changed `Character.ts`, `Cast.ts`
and `CalendarController.ts` (holidays) — re-read them, the line numbers in Grounding predate it. Run `reset:db`
before the first world: `/address/terminus` moved from test-fixtures to the `cultures` pack. The farrier is
**Garrick** (placeholder): Jory is now on the bar's staff.

**The four P2 host flags are accepted** (owner, same message): born size on `OrganismMixin`; `FootingMixin` on
`Creature`; the distance walked on `FootingMixin`; `cutToFoot` and `tread` on `WearableMixin`. The conditional one
(hoof slots on the biped plan) was not put to the owner: if module slots cannot be built, stop and ask.

## Grounding

Verified 2026-12-25 on `build/wearables` at `e30ff84cc4`. `origin/master` is **2 commits ahead, docs only**
(`runtime-slate.md`); nothing to rebase for.

### Bodies and fit

- Stature is the species': `Species.getStature()` (`S/lib/species/Species.ts:683`, own `stature` else the plan's
  `baseStature`); `Creature.getStature()` (`S/lib/creature/Creature.ts:785`) forwards it. Readers of the **body's**
  stature: `Creature.poseRefusal` :799, the rider read :937/:971, `LocomotionLogic.ts:419`, `WaterSurface.ts:187`,
  `Carrying.ts:381`, `Perceiver.ts:540`, `LoadBearing.ts:297`, `WaterPlace.ts:510`. Readers that go to the
  **species** past the body: `Wearable.fitOn` (`S/lib/slot/Wearable.ts:403`), `Creature.bodyMassIndex` :732,
  `C/trade-tailoring/src/thing/CuttingTool.ts:121`, `C/transport/src/idea/FordExit.ts:178`,
  `C/trade-fishing/src/agent/Fish.ts:84`.
- Fit: `Wearable.fitOn(wearer): FitReading` (:396–455) — two numbers (stature, girth index `√(mass/stature)`), the
  `cutTo…` stamp, absent stamp = the plan's average body, `refused` past `textiles.fitRefuseAbove` or on a wrong plan.
  The fit **words** are in a controller: `EquipControllerBase.fitWords`
  (`S/platform/idea/cmd/inventory/wearing/EquipControllerBase.ts:233`).
- The mirror: `Creature.bodyBuildPhrase()` (:722) and `Character`'s class-static `bodyAugmenter`
  (`S/lib/character/Character.ts:164`) append one sentence to `look <person>`; it reaches every person and no animal.
- Seeded birth facts: blood type (`Vitals.resolvedBloodGenotype`, `S/lib/vitals/Vitals.ts:2127`) and the palate
  (`Palate.bornDraw`, `S/lib/metabolism/Palate.ts:381`) both seed on `getIdentityPath()`. `Palate.heritage()` (:141)
  returns `null` — the parents seam.
- ⚠ `getIdentityPath()` falls back to the template path (`S/lib/stuff/Stuff.ts:638`), so **every copy of one `Extra`
  row shares one seed** today. `Template._stageEntries` (`S/lib/stuff/Template.ts:830`) computes a per-line
  `castLine` (`<host handle>/<part name>`) and stamps it only on `Persistable` cast.
- Species physiology: `PhysiologyMixin` (`S/lib/species/Physiology.ts`) carries `bloodGroups`; composed by `Fauna`
  only (so a construct has none).
- Anatomy: the biped plan (`C/species-and-names/content/stuff/idea/species/BodyPlan/biped.yaml`) has one `feet`
  covering slot (capacity 4, covers both foot parts) and no wrist slot; slots are plan-level
  (`Body.getSlotsAt` filters the plan's list by `bodyPart`; a body module declares none —
  `S/lib/species/BodyModule.ts`). The foot's integument is the leg module's `skin`
  (`C/species-and-names/content/body-modules/leg/leg-biped.yaml`); an integument layer carries `material` and
  `form` (`BodyModule.ts:212`). The hoof is a module (`body-modules/hoof.yaml`, keratin) added by the centaur
  (`…/equidae/hippanthropus.yaml`) and the satyr (`…/homo/satyrus.yaml`) at `body.leg.<side>.foot.hoof`. Horses
  (`C/transport/…/equus/caballus-major.yaml`, the mule, `C/trade-mining/…/caballus-pumilus.yaml`) are on the quadruped
  plan, whose legs are one part each with **no hoof**. `Attired.footSites()` (`S/lib/slot/Attired.ts:879`) answers a
  body's standing parts.

### Ground, crossings, hazards

- The floor is a fixture minted at `Place.onCreate` → `ensureFloor()`; `Adornable.getFloor()` is the one read.
  `FloorMixin` (`S/lib/ground/Floor.ts`): `getGroundKind()`, `getMaterial()`, `hasStandingWater()`, `isFrozenOver()`,
  `getSnowBand()`; `Thing`'s `WetMixin` gives `getWetness()`. A place authors `floor: { material, worked }`. No
  launch-world place or testbed place authors one (indoor default oak, outdoor loam — `S/lib/stuff/Place.ts:849`).
- The bare crossing already asks the floor directly: `crossExit` (`S/lib/spatial/Mobile.ts:652`) calls
  `fromFloor.soilFeetOf(mover)` and `toFloor.receiveTraffic(mover)` (:821–823) — **mud on feet from mire and wet
  earth already ships** — then walks `destination.getContents()` for `HazardMixin` hosts and calls
  `resolveTraversal(mover, mode)` (:850–864).
- The act: `LocomotionLogic.go` (`S/platform/idea/api/LocomotionLogic.ts:751`) → `engageAround` (:628), which after a
  successful crossing calls `actor.exertTraverse(mode)` and `actor.drainForLimp()` (:648–658). A rider goes through its
  mount's act; a led animal through its own `go`. `exertTraverse` takes a mode and a nominal 60 s, **no distance**. A
  place has `getLinearExtent()` (`S/lib/place/Location.ts:267`).
- `HazardMixin` (`S/lib/hazard/Hazard.ts`): `armed → sprung` one-shot (`spring()` :299); avoidance is deterministic —
  discovered, or `PerceptionApi.perceives(mover, self, modeAttention(mode))`, or cleared by the medium (:433);
  `traverseConsequence: trip` exists and only sets `Postures.Lie` (:552); `placedBy` set → an `accountability_events`
  `harm` row, unconsented (:487). Delivery is `HazardDelivery` → `ConditionApi.inflict`, which resolves the covering
  stack at the site. One composer: `platform/thing/Hazard` (`HazardMixin(Good)`, `fixedInPlace`), plus the water
  pack's `RiverHazard`.
- Breaking: `IntegrityMixin.sufferImpact` (`S/lib/material/Integrity.ts:382`) clones the material's
  `brokenTemplate` (fired clay → `/stuff/thing/sherds`, a `Scrap`) where the thing stood. `ImpactSpec` (:70) carries
  `cause` and no actor. `drop` is a cause.
- **No friction anywhere**: no material field, no surface term (`BelayEngagement`'s rope constant is the only μ).
  Mechanical response is `SolidityMixin` (`S/lib/material/Solidity.ts:32` — hardness, toughness, elasticity).
- The trip's parts: `Posed.setPosture`; `Carrying.releaseHeld()` (`S/lib/slot/Carrying.ts:1153`, says *"Your grip
  fails, and X falls from your hands."*); `ConditionApi.inflict(target, spec)`; `Equanimity.jolt(size, cause)` with
  cause `'trap'`. Trauma types are a closed code union (`S/platform/idea/Condition.ts:116`) with no sprain or
  blister; lameness is the locomotion capacity (`Vitals.drainForLimp`, :3571).
- Reads the step needs: `PerceptionApi.lightBandFor`, `Metabolic.getBAC()`, `LoadBearing.burdenBand()`, the mode
  string and `LocomotionMode.getSpeed()`.
- House rules: `NORM_KEYS = ['upkeep','staffWash','at']` (`S/platform/idea/catalogue/LawCatalogue.ts:72`),
  `NormClause` (`S/lib/governance/Law.ts:369`), read through `Commons` (`S/lib/cleanliness/Commons.ts`); a norm
  decides whether a beat is raised (`Soilable.noteFoundBy` :554 → `raiseCommonsBeat` → `NarrativeApi.occurred`).
  Beats: `S/lib/narrative/Beat.ts` (`BEAT_VOCABULARY_VERSION = 3`); tropes are rows in `C/morality-commons`.

### Retail, tailoring, smithing

- `Stock` (`S/lib/retail/Stock.ts`): `StockLine { itemTemplatePath, par, … }` (:80), a `prices:` map; the shelf line
  is `Stock.getLong()` (:958); `sellUnvoiced` words the refusals (:496–561). `buy.yaml` args: `thing`, `count`,
  `counter`.
- `order` / `menu`: a `Tariff` (`S/platform/thing/Tariff.ts`) or a `Menu` in the room, never the NPC.
  `SERVICE_KINDS` (:111) is a closed code list (`repair · treatment · burial · transfusion · wash · bath`), one plan
  method each; every plan completes on the spot. **Nothing holds an order for later.** Custody without a sale is
  `HeldGoodsMixin` (`S/lib/retail/HeldGoods.ts`; `Locker`, the consignment shelf).
- Tailoring (`C/trade-tailoring/src/`): `PATTERNS` is a code map of four words (`thing/CutPieces.ts:43`) mirrored by
  the view's enum; `measurementsOf` (`thing/CuttingTool.ts:115`) reads the live subject, not the book;
  `MeasureBook.BookEntry` holds stature and girth; `FigureReading` writes it. A boots recipe exists
  (`content/recipes/leather-boots.yaml`) and the boots row's `bill` names `upper` and `sole` parts.
- Smithing: `forge <item>` resolves a recipe row by name (`ForgeController.ts:64`); recipes are rows
  (`C/trade-smithing/content/recipes/…`).

### Time, apps, devices, readings

- `MechanicalMovementMixin` (`S/lib/time/MechanicalMovement.ts`): `rate` is a flat field (`DEFAULT_RATE 0.995`, :64);
  `currentReading()` = `setTo + runSeconds × rate`; `wind()`, `setTime()`, a `mainspring` reserve. It confers no
  verbs. One composer: `platform/thing/Watch` (lidded). `wind`/`adjust` are views, controllers and a conferring
  subclass in `TF/src/city/university-avenue/` and `TF/content/world/terminus/city/university-avenue/`.
- `CalendarMixin` (`S/lib/calendar/Calendar.ts`, on `Avatar`): only game entries ping (:139); the ping is a plain
  `session.notice`; re-armed in `Avatar.onCreate`. Bare `calendar` is `CalendarController.dayAhead()`.
- Apps: an installed app is a per-person instance that may keep persistent state on the person's snapshot
  (aether-devices.md § Apps); hooks `onRestored`, `onPersonActed`. Calendar is "free on every line" by being in
  `PC/agent/PrimaryAvatar.yaml`'s `installedApps`, having a listing at `PC/apps/calendar.yaml`, and not being a
  floor app.
- Nothing scheduled survives a restart (`WorldClockRegistry.ts:254`); `ScheduleApi.schedule` is real milliseconds in
  memory. There is no generic offline notice queue. This branch has no wall-clock read on `WorldClockApi`;
  `origin/build/front-page` adds `wallNowMs()` and a test-world `advanceWall`.
- Sleep: `SleepStimulus` is `{ db?, text?, pace? }` (`S/lib/sleep/SleepHabit.ts:27`); `wakesTo` (:175);
  `Vitals.rouse(stimulus)`; the only caller is `Sensor.filterMessage` on an acoustic frame.
- Readings: `Reading` rows (`S/lib/instrument/Reading.ts`) with `scope`, `instrument` (a Tool capability),
  `instrumentNoun`; a pack subclasses `Reading` to override `measure()` / `analyze()` (`FigureReading`,
  `TimeReading`). `noInstrumentLine()` already says *"…It wants <instrumentNoun>."*
- Body reads that exist: `getVitalSign('heartRate' | 'coreTemperature')`, `getBAC()`, `sleepLevelPct()`,
  `equanimityLevelPct()`. **No distance walked and no hours slept exist anywhere.**
- Batteries: `BatteryMixin` (`S/lib/supply/Battery.ts`), the charger `C/energy/src/thing/Charger.ts`. (`ChargedMixin`
  is the magic store, not this.)

### Siblings in flight

- `origin/build/front-page` changes `Calendar.ts` (+79), `CalendarControllerBase.ts`, `CalendarController.ts`,
  `calendar.yaml` (+47), `calendar-entry-in.yaml`, and adds `WorldClockApi.wallNowMs` / `advanceWall`. **W9 is written
  after it merges** (D32).
- `origin/build/culture-language` adds `C/cultures`, `lounge/thing/garment/hold-boots.yaml` (extends
  `leather-boots`), Tolla's row, edits `Cast.ts` and `Personhood.ts`, and sets the no-degree gate (no kernel code
  reads a person's culture). W1 touches `Organism`/`Creature`, not `Cast`; W2's hold-boots step waits on it (G9).

## ⭐⭐ New substrate

| new | kind | ledger row | P1 |
|---|---|---|---|
| `Inheritance` (`S/lib/species/Inheritance.ts`) | value class | *inherited body loci* — generalize | The lineage slate's blend for one quantitative locus. Searched: `Seeded`, `BloodType`, `Palate.bornDraw` — each is a single draw with no parents. |
| `FootingMixin` (`S/lib/ground/Footing.ts`) on `Creature` | mixin | *the trip's outcome*, *calluses*, *piercing/abrasion*, *cold* — reuse, gathered | P21: the step, the fall, what the ground does to a foot, and two persisted fields are one concern; on `Creature` they would be a hidden subsystem. |
| `Shards` (`S/platform/thing/Shards.ts`) = `HazardMixin(Scrap)` | class | *footing hazards*, *negligence* — reuse | A composition of two shipped things; no new behavior. |
| `SizeChart` (`S/lib/slot/SizeChart.ts`) + document kind `size-chart` | value class + kind | *size chart* — genuinely new | Searched `DocumentKinds`, `BodyPlan` rows, textiles.md: nothing names a band. A vocabulary nothing writes, read by path → a document (P10). |
| `TimerMixin`, `StopwatchMixin`, `AlarmMixin` (`S/lib/time/`) | 3 mixins | *stopwatch, timer*, *alarm* — genuinely new state over reused scheduling | Three, not one, because a single mixin would need a guard saying which of the three its host offers (D28). ⭐ Superseded in review: the first and the last are one, `RemindingMixin` (§ Review rework, R2). |
| `CountingActivity` (`S/lib/time/CountingActivity.ts`) | activity | *stopwatch, timer* — reuse (`SchedulerApi`, `Engaged`) | Counting in your head is something a person is doing. |
| `ClockApp` (`S/platform/idea/ClockApp.ts`) + row + listing | class | *the phone's apps* — reuse | One more app. |
| `Wristwatch`, `Stopwatch`, `Hourglass`, `AlarmClock`, `Smartwatch` (`S/platform/thing/`) | 5 classes | *timepieces*, *smartwatch* — reuse | Each is a stack of shipped mixins plus one of the three above. |
| `Horseshoe` (`C/trade-smithing/src/thing/Horseshoe.ts`) | class | *natural soles* ("horseshoes plug in here") | A worn iron sole with a seat that loosens. |
| `BodyReading` (`S/platform/idea/reading/BodyReading.ts`) | class | *body readings* — reuse | The `TimeReading` shape: a `Reading` subclass for the three rows. |
| Service kinds `commission`, `shoeing` on `Tariff` | 2 entries | *shoemaking*, R12 | See P25 below — the list is the engine's fulfilment vocabulary. |
| Trauma types `sprain`, `blister` | 2 entries | *the trip's outcome* (a turned ankle), blisters | The union's own rule: *grow additively*. |
| Reserves `callus`, `horn` | 2 reserves | *calluses* — reuse (exertion's stocks) | Two more stocks on the shipped installer. |
| Detected beats `hazard-left`, `tripped`, `entered-shod`, `entered-unshod` | 4 beats | — | New, versioned (vocabulary → 4). |
| Norm key `footwear` | 1 key | *shoes off, shoes required* — reuse | One clause key on the shipped norm. |
| Body-module `slots:` | generalization | *wrist slots* — generalize | A module brings its own slot, so only a hooved body has a hoof slot (D22). |

**No new Api, no logic singleton, no new hook, no registry, no catalogue, no new event.** Not built, though the
ledger offered them: a friction *Api* (grip is two fields and one method on `SolidityMixin`); a size-chart
*catalogue* (a body plan cites its chart; load on use); a natural-sole field on `Physiology` (the sole is the
integument the body module already declares — D19); a `Timer` protocol (three mixins the controller narrows on).

**Retired:** `MechanicalMovementMixin.rate` and `MOVEMENT.DEFAULT_RATE`; `TF/src/city/university-avenue/thing/Watch.ts`,
its two controllers, their two views and two controller rows; `PATTERNS` in `CutPieces.ts` and the view's enum;
`EquipControllerBase.fitWords` and `FIT_WORDS_ABOVE` (moved onto `Wearable`); `Hazard.applyTrip`'s bare
`setPosture` (replaced by the body's fall).

### Per-item check — P10, P11, P12, P13 (and P17)

| item | P10 metadata is a document | P11 no caller branches on the destination | P12 not a synonym | P13 fits its host's sentence |
|---|---|---|---|---|
| `Inheritance` | n/a — computed, not a vocabulary | n/a | not `Seeded.unit`: it composes several | a value class of its own |
| loci fields on `PhysiologyMixin` | authored on the species row beside `bloodGroups` | n/a | — | *"a living body that runs … its blood"* — the kind's inherited measures |
| `bornMeasure` / `bornKey` / `bodyHeritage` on `OrganismMixin` | n/a | n/a | `bornKey` is not `getIdentityPath` — it differs exactly for un-minted copies | *a living body of a species* |
| `FootingMixin` | n/a | the hazard asks the mover (`stepClears`); no caller picks a path by floor type | `takeFall` is not `setPosture` (it releases, wounds, frightens, says) | *a body that stands on the ground* |
| `HazardMixin` additions | authored fields on the hazard row | resolved inside `resolveTraversal` | — | *a hazard and its own resolution* |
| `Shards` | n/a | n/a | — | named for what it is |
| grip on `SolidityMixin` | on the material row | `gripAgainst(other, wet)` — one call for any pair | — | *how a solid answers a mechanical insult*; friction is the surface half |
| `size-chart` + `SizeChart` | ✔ a document with a value class over it | n/a | — | — |
| size/foot on `WearableMixin` | stamp fields | `cutToBand` and `setCutTo` are both stamps; `fitOn` decides which measure applies | `fitPhrase` replaces the controller's words, adds none | *worn, and fitted to a body* |
| `StockLine.sizes` | authored on the line | n/a | — | the stock line is the shopkeeper's choice |
| `commission`, `shoeing` | P25 below | `orderPlanFor` switches inside the tariff | — | *a priced service a seat fulfils* |
| three timing mixins | n/a | the controller asks one interface per verb | — | each is its one noun |
| `CountingActivity` | n/a | n/a | — | an engagement |
| `ClockApp` | row + listing | n/a | — | an app |
| five timepiece classes | rows | n/a | — | nouns |
| drift terms on `MechanicalMovementMixin` | authored on the movement kind rows by `extends:` (no escapement table) | n/a | replaces `rate` | *a movement that runs down and drifts* |
| `Horseshoe` | row | `fit` asks the whole for its plan (D23) | — | a noun |
| `BodyReading` + 3 rows | rows | n/a | — | a reading |
| `felt` on `SleepStimulus` | n/a | `wakesTo` decides | not a new wake cause (`shaken`) | *what reaches a sleeper* |
| `remind` on calendar entries | entry fields | n/a | — | the calendar's own |
| `footwear` norm | a law provision (P37) | n/a | — | a house rule |
| body-module `slots:` | in the module document | n/a | — | a module is a subtree and what hangs on it |

**P17:** no `EventApi.emit`, no send to every connection. An alarm's ring is an acoustic scene from the carrier to its
room; a tap is one `rouse` on one wearer; a timer's chime goes to the person; beats go through `NarrativeApi.occurred`.

**P25:** `SERVICE_KINDS` gains two entries. A service *kind* is the engine's fulfilment path (each is one plan
method); the thing an author creates is the tariff **row**. The second-instance test: a second cobbler, a saddler
taking commissions and a second farrier are rows only (`services: { boots: commission }` with a `makes:` recipe;
`services: { shoeing: shoeing }`). `PATTERNS` fails the same test today (a sandal pattern would need code) and is
retired to recipe rows in W3.

## ⭐⭐⭐ The surface, by kind

### Api statics

**None new.** Staging goes through `testharness` controllers calling object methods; reads live on the objects below.

### Mixin methods — new reads carry P34 · P35 · P36

| method | on | host set | P34 whose state | P35 kept current by | P36 cost | not P1 / P12 / P13 |
|---|---|---|---|---|---|---|
| `bornKey(): string` | `OrganismMixin` | every organism | the body's own identity | minted once; the cast line stamped at staging | O(1) | the one seed for every born fact; blood and palate move onto it |
| `bodyHeritage(): Heritage \| null` | `OrganismMixin` | — | the body's parents (none yet) | lineage will write it | O(1) | the same seam as `Palate.heritage()`, for measures |
| `bornMeasure(locus): number \| null` | `OrganismMixin` | — | the body (authored value, else derived) | derived on read, never stored | O(1) — four seeded draws | not `species.getStature()`: that is the kind's mean |
| `getFootLength(): number \| null` | `Creature` | every creature | as above | as above | O(1) | sits beside `getStature()` |
| `fitPhrase(wearer, when): string` | `WearableMixin` | every garment | the garment's stamp and the wearer's body | derived on read | O(layers at the slot) | moves the words off the controller (P5) |
| `sizeLabel(): string \| null` | `WearableMixin` | — | the garment's stamp | the stamp | O(bands) | derived from the stamp; no label field |
| `gripAgainst(other, wet): number` | `SolidityMixin` | every solid material | the two material rows | authored | O(1) | one pair rule |
| `stepClears(hazard, mode): boolean` | `FootingMixin` | every creature | the mover's body at this step | derived at the crossing | O(layers at the feet) | folds the shipped perception read; replaces nothing |
| `soleAt(foot): Sole` | `FootingMixin` | — | the outermost foot layer, else the integument | worn state | O(layers at the feet) | reads `Attired.outermostAt` and `Body.integumentAt` |
| `walkedTodayM(): number` | `FootingMixin` | — | the body | every own-power crossing | O(1) | no distance existed |
| `presentAt(nowS): boolean` | `HazardMixin` | every hazard | the hazard's authored schedule, the floor it lies on | seeded from address and period; weather read through the floor | O(1) | — |
| `timers()` / `laps()` / `alarms()` | the three timing mixins | their hosts | the host's own list | the set/cancel writes | O(own entries) | — |
| `rateNow(): number` | `MechanicalMovementMixin` | every movement | the movement's own row and state | reconcile-on-read | O(1) | replaces the constant |
| `sleptLastDayS()` | `SleepRegulationMixin` | every sleeping body | the body's sleep | the shipped wake/sleep transitions | O(bouts in a day) | no such read existed |

Non-read methods: `Organism.setBornLine(line)`; `Wearable.cutToBand(chart, label)`; `Footing.tread(floor, distanceM,
mode)`, `Footing.takeFall(over, by)`; `Hazard.setStanding`, `setPresence`, `setDifficulty`; `Timer.startTimer` /
`cancelTimer`; `Stopwatch.startStopwatch` / `lapStopwatch` / `stopStopwatch`; `Alarm.setAlarm` / `cancelAlarm`;
`Character.countOff(span, label)`; `Horseshoe.loosen(distanceM, floor)`; `Tariff.commissionPlan` / `shoeingPlan`
(private, the two new switch arms).

### Protocols

None new. `fit` asks its whole for a plan; `Creature` joins the wholes that answer it (D23).

### Value classes

- `Inheritance` — one locus for one body: built from `(locus spec, born key, heritage | null)`, answers `value()`.
- `SizeChart` — a chart document's bands: `bandFor(measure)`, `centreOf(label)`, `labels()`, `stockLabel()`. Built by
  `BodyPlan.sizeChart()` from the cited document.

### Documents and kinds

- `size-chart` — `<root>/size-charts/<plan>.yaml`: `garments: [{ label, statureM, girthIndex }]`,
  `shoes: [{ label, footM }]`, `stock: { garments: M, shoes: '3' }`. A document because nothing writes it and it is
  read by a path a body plan row cites. Shipped: `C/species-and-names/content/size-charts/biped.yaml`.
- No `escapement` kind: a movement's numbers are on abstract kind rows a timepiece `extends:` (D25).

### Fields, per host

| field | host | empty on |
|---|---|---|
| `bodyLoci: { stature: { spread, heritability }, foot: { mean?, spread, heritability, withStature } }` | `PhysiologyMixin` (species) | no row needs it — class defaults serve; the hominid kind row states it once |
| `bornStature`, `bornFoot` (authored; also what staging writes) | `OrganismMixin` | every row but the Cast an author measures; never written for an unstaged player |
| `bornLine` (stamped as it is minted; kept with a kept body) | `OrganismMixin` | every minted identity (players, Cast) |
| `sizeChart` (a path) | `BodyPlan` | every plan but the biped |
| `cutToFoot` | `WearableMixin` | every garment that is not footwear and every stock shoe (stock = the chart's stock band) |
| `tread` (a grip multiplier) | `WearableMixin` | all but hobnailed and studded rows |
| `sizes: string[]` | `StockLine` | every unsized line |
| `grip: { dry, wet }` | `SolidityMixin` | none — a class default; the rows that differ state it |
| `standing`, `presence: { every, share } \| { when: wet \| frozen }`, `difficulty`, `underfoot` | `HazardMixin` | every one-shot trap |
| `walkedM`, `walkedDay`, `rub: Record<site, number>` | `FootingMixin` | bodies with no standing parts never write them |
| reserves `callus`, `horn` | `Creature`'s installer | `callus` only where the standing integument's form is `skin`; `horn` only where it is `hoof` |
| `seat` | `Horseshoe` | — |
| `beatError`, `tempCoeff`, `motionError` (replacing `rate`) | `MechanicalMovementMixin` | — (kind rows) |
| `timers`, `stopwatch`, `alarms` | the three timing mixins | — |
| `interval` | `Hourglass`; `loudnessDb` on `AlarmClock` | — |
| `alerts: sound \| felt \| known` | `LineCarrierMixin` | — (three carrier rows state it) |
| `remindS`, `remindedAtMs`, `snoozedUntilMs` | `CalendarEntryStored` | entries with no reminder (omitted, not `''`) |
| `felt?: true` | `SleepStimulus` | — |
| `slots:` | body-module documents | every module but `hoof` |
| `footwear: off \| required` | `NormClause` | every norm but the testbed's |
| `by?: Stuff \| null` | `ImpactSpec` | a blow with no dropper |

### The command layer

| sheet command | view | controller | notes |
|---|---|---|---|
| `wear <thing> [--left\|--right]` | `PC/cmd/inventory/wearing/wear.yaml` + option | `WearController` (unchanged class) | passes the side to `Wearable.claimsFor(plan, side)`; words from `fitPhrase` |
| `look <garment>` | — | — | a `markupAugmenter` on `WearableMixin` (viewer-aware), the `Floor` augmenter's shape |
| `measure figure` | — | `FigureReading.measure` | book entry gains `footM`; names sizes through `SizeChart` |
| `cut … --for` | unchanged | unchanged | `measurementsOf` reads the body's stature and foot |
| `sew … --pattern` | `C/trade-tailoring/…/sew.yaml` (enum removed) | `SewController` | the word resolves a recipe row the kit offers (D12) |
| `buy <thing> [<count>] [--size <size>]` | `PC/cmd/retail/buy.yaml` | `BuyController` | a new `size` option beside the shipped `count` (G1) |
| `measure` / `analyze` | unchanged | unchanged | three `Reading` rows |
| `wind`, `adjust` | `PC/cmd/device/wind.yaml`, `adjust.yaml` | `S/platform/idea/cmd/device/{Wind,Adjust}Controller.ts` | moved, not rewritten; afforded by `MechanicalMovementMixin` |
| `timer` | `PC/cmd/device/timer.yaml` (bare, `<span> [<label>]`, sub `cancel`) | `S/platform/idea/cmd/device/timer/{Timer,TimerCancel}Controller.ts` | controller asks the person for a `Timer`; none → `countOff` |
| `stopwatch` | `PC/cmd/device/stopwatch.yaml` (subs `start`, `stop`, `lap`) | `…/device/stopwatch/*` (4 controllers → a verb folder) | none → reason `no-timekeeper` |
| `alarm` | `PC/cmd/device/alarm.yaml` (bare, `<HH:MM> [<label>] [--every day]`, sub `cancel`) | `…/device/alarm/*` | as above |
| `calendar add … --remind` | `calendar.yaml` + option | `CalendarAddController` | after front-page |
| `calendar snooze [<span>]` | `calendar.yaml` + subcommand | `CalendarSnoozeController` | after front-page |
| `order boots` / `order resole for boots` / `order shoeing for <x>` | unchanged | unchanged | new tariff rows; two service kinds |
| `forge horseshoe` | unchanged | unchanged | a recipe row |
| `fit horseshoe to <x>` | `PC/cmd/crafting/fit.yaml` (`whole` also admits `FootingMixin`) | `FitController` | D23 |

Every controller stays IO: each picks the object, calls one method, and renders the answer or `refuse`s with the
object's reason row. Category `device` for the three new verbs (*operating a built object or mechanism*).

### Names — collisions checked

- `Footing` vs combat's "footing" in poise prose (`S/lib/combat/Poise.ts`): no class, field or reading is named
  that; the requirements keep *footing* docs-only. No collision.
- `Stopwatch` the class vs `stopwatch` the verb: the `Watch` / `watch` precedent (`watch` is the stream verb; the
  class is the pocket watch). `look watch` resolves a thing; the verb is unaffected. ⚠ A wristwatch's keyword `watch`
  shares the stream verb's word only as an object keyword.
- `Timer` vs `HazardMixin`'s reserved `timer` trigger and `ScheduleApi`: different namespaces; the mixin is
  `TimerMixin`.
- `calm` vs equanimity's felt word list (mind.md): `calm` is the reading channel's name; check the felt ladder does
  not already print *calm* as a band word and, if it does, record it (the channel still reads the number).
- `Shards` vs the `sherds` row: the row keeps its name and keyword `shards`; the class is new.
- `Alarm` vs sleep's internal bout alarm (`sleepNextAtS`): no shared symbol.
- `clock`: aether-devices.md already says two packs may each ship a `clock` listing; ours is `PC/apps/clock.yaml`.

## ⭐⭐ A shared mechanism changed — census its consumers

**Headline: five shared mechanisms change — a body's stature, the own-power crossing, `HazardMixin`, the sleeper's
wake, and the calendar — and the consumers below read them (17 rows, by grep). Each gets a drive step or a named unit test below.**

| mechanism | consumers (found by grep, 2026-12-25) | touched by |
|---|---|---|
| `getStature()` now per body | `poseRefusal` (low ceilings), rider clearance (:937/:971), `LocomotionLogic:419`, `WaterSurface:187`, `WaterPlace:510` (wading depth), `Carrying:381`, `LoadBearing:297`, `Perceiver:540`, `FordExit:178`, tailoring's `measurementsOf`, `FigureReading`, `bodyMassIndex` → `assess` | unit tests per reader with a short and a tall body; drive 1, 9; the existing `species.dirty.wire` |
| mass follows stature (D4) | everything reading `getMass()` on a body: encumbrance capacity, density/float, fit girth, the largeBody line, door clearance | `Exerting.felt-cost.test.ts` must hold on an average body; `species.dirty.wire`; a new unit test that an average body's mass is unchanged |
| `bornKey` replaces `getIdentityPath` as the birth seed | blood type, palate, `Olfactory` | a unit test that a player's and a Cast's blood type and palate are byte-identical before and after; only un-minted copies change |
| the own-power crossing gains `tread` + the step | every `LocomotionApi.go` caller: the movement controllers, led animals (`Mobile.ts:797`), NPC `roams`/routines, the mount's act, hauling, climbing, the river and water packs | drive 10, 11, 17, 17a; `test:near` over `lib/spatial`, `lib/behavior`; the wire files that walk far: `geography`, `ground`, `location-graph-content` |
| `HazardMixin` avoidance and `trip` | the five trap rows in `C/generic-objects/…/traps/`, the testbed `trap.yaml`, `TrapKit`, `RiverHazard` (`resolveProximity`, untouched), `injury.wire.test.ts`, `stealth` | the trap wire drive must pass unchanged for a one-shot trap; a unit test that a non-standing hazard's avoidance is the old three-way read exactly |
| `Hazard.trip` now a fall (releases the hands) | `pressure-blade`, the testbed trap | unit test; `injury.wire` |
| `sufferImpact` gains `by` | `drop`, `ThrownLanding.ts:78`, `Bulkable.sufferImpact` :1395 | drive 13; ceramics' drop tests |
| `sherds` row re-classed to `Shards` | the potter's grog mill (reads `Scrap`), `CraftingLogic:4698`, `check-template-census.ts:251`, salvage | `Shards extends Scrap`, so every `Scrap` reader holds; ceramics unit tests; ⭐ **a class gaining `HazardMixin` changes a walk**: `crossExit`'s contents loop now resolves sherds — census the places sherds lie (the pottery, the clamp) and confirm a potter walking her own floor in boots is not cut (the sole stops it) |
| `feet` covering reads | `Floor.receiveTraffic`, `Hygiene:301`, `Creature:555`, thermal's per-part insulation | drive 14; cleanliness unit tests |
| body-module `slots:` | every plan expansion (`BodyPlanSlots`), `lint:anatomy`, the species goldens | `lint:anatomy`; the goldens regenerate with no diff for a hoofless body |
| quadruped horses gain hoof modules | butchery yields (`Body.yieldLines`, tissue shares), `lint:anatomy`, `lint:mass` | the hoof module's weight is 0.002; butchery tests for the horse rows; ranching's stockman read |
| `SleepStimulus.felt` | `Sensor.filterMessage`, `SleepHabit.wakesTo`, every species' habit | drive 21; `SleepHabit` unit tests |
| `MechanicalMovement.rate` retired | the two pocket-watch rows, `law/nature/time/mechanical-drift.yaml`, `crossing.integration.test.ts`, the Wind/Adjust controller tests, `controllers-are-io.dirty.wire:328–381`, `e2e/controllers-are-io-walk.spec.ts` | P20: grep `rate:` under `timepiece`/`pocket-watch` rows and any row query of it (`Template.findWhereDataHas('rate')` — expected none); drive 23 |
| calendar entries gain reminders; wall entries now ping | `CalendarController.dayAhead`, `Avatar.onCreate` re-arm, `PrimaryAvatar.onCreate`, medicine's `addCalendarEntry`, front-page's follows and public calendars | drive 22; `calendar.test.ts`; `public-calendar.dirty.wire` (front-page's) |
| `Stock` lines keyed by size | `shelf consign`, `house par` / `house stock`, restock and import (`distribution`), `lint:counters`, `lint:shopfronts`, ~60 wire files that buy at the general store | an unsized line's key is unchanged; `reachability.dirty.wire`; drive 3, 4 |
| `Tariff` gains two kinds | `lint:menu-staff`, `OrderController`, `repair.dirty.wire` | drive 8, 17a, 17c |
| `fitWords` moves to `Wearable` | `wear`, `equip`, `outfit wear` | drive 5; the equip controller tests |

**Row queries of moved values (P20):** `rate` (above); `stature` stays on species rows (nothing moves); `PATTERNS`
is code, not a row field.

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Born facts: blood type and palate (joined on `bornKey`). Hazards: `HazardMixin`,
  kept whole. Soiled feet: `Floor.soilFeetOf` (shipped; extended to filth). Stocks: `Reserved` + `Metabolic`'s
  sinks. A sole: a covering layer through `ConditionApi.inflict`. The natural sole: the integument. Negligence:
  `Hazard.placedBy` → `AccountabilityApi.record`. Custody of a finished order: `HeldGoodsMixin`. A timepiece's read:
  `Timekeeping.currentReading`. Apps with state: `RodneyApp`. The reading ladder: `Reading`.
- **C2 — unifying or adding a head.** `wind`/`adjust`: the locality copies are **deleted** in W0. `rate`: deleted in
  W8. `PATTERNS`: deleted in W3. Fit words: the controller's copy deleted in W2. The trip: one fall
  (`Footing.takeFall`) for traps and cobbles; `applyTrip`'s body deleted in W4. **Survivors:** none. **The family
  question:** the three timing mixins join `Timekeeping`/`MechanicalMovement` in `lib/time` — reading the hour and
  measuring a span are two jobs (horology § 2, the clock/timer split), so they are not folded into `Timekeeping`. The
  five timepiece classes are a family of nouns over shared mixins, not five mechanisms.
- **C3 — generic names.** None: no `State`, `Record`, `Manager`. `Inheritance` is the one abstract word; it is the
  lineage slate's own.
- **C4 — look-alikes after this build.** (a) `Palate.heritage()` and `Organism.bodyHeritage()` — two parent seams.
  Intended for now; lineage fills both from one parent record and should fold them (C6). (b) `BatteryMixin` on
  `Phone` and `Smartwatch` — the same mixin, intended. (c) `CalendarMixin`'s game-clock ping and the timing mixins'
  real-time arming — two re-arm-on-restore paths; intended (C5). (d) `Hazard` props a place authors and `Shards` a
  person leaves — one mixin, two origins; intended.
- **C5 — deliberate divergence.** Footing is **not** on the floor: every floor would answer "no hazard" (P2), so a
  place's footing is hazard props it lists and the floor only answers what it is made of and whether it is wet. The
  Clock's entries are **not** calendar entries: a timer is not a date, and the calendar is the person's while the
  Clock's state is the app's (P2: an app's state lives on the app). Sizes are relative to a people (D6): one ratio
  chart serves every species of a plan, where absolute charts would need one per people.
- **C6 — fault lines for the Api pass** (api-normalization-slate Part 8): the two parent seams; `SERVICE_KINDS` as a
  code switch (a service a pack could bring needs a protocol); `LineCarrier.manifestsAs` vs the new `alerts` (two
  manifestation axes until phone modes are designed — G2); `Stock`'s line key now a pair.

## Plan-level decisions

**Bodies (W1)**

- **D1 — Where the loci live.** The mean stays where it is (`Species.stature`; foot mean defaults to
  `0.152 × stature`). Spread, heritability and the foot's correlation with stature are `bodyLoci` on
  `PhysiologyMixin`, beside `bloodGroups`. Class defaults: spread 0.04 (a coefficient of variation), heritability
  0.8, `withStature` 0.7. A species without `Physiology` (a construct) has no spread, so it is its plan's size — the
  requirements' *made to its plan* with no guard.
- **D2 — The derivation** (`Inheritance.value()`): each parent's standard score is a seeded draw from the born key
  (`Seeded.unit` pairs through an inverse-normal, clamped at ±3); `z = h² · (z₁ + z₂)/2 + √(1 − h⁴/2) · zₑ` (unit
  variance kept); value = `mean × (1 + spread × z)`. The foot's score is `r · z_stature + √(1 − r²) · z_foot`. With
  `bodyHeritage()` non-null the parents' real values replace the two draws and nothing else changes. ⚠ Instance
  methods only — `lint:lib-statics` has no headroom.
- **D3 — The born key.** `Organism.bornKey()`: the identity path when it is minted (differs from the row) or the
  class is a singleton; else `<row>|<bornLine>`, where `Template._stageEntries` stamps `bornLine` on **every**
  non-singleton cast clone that is an organism (today it stamps `castLine` only on `Persistable`). An animal minted
  some other way (a spawn sweep, a herd) keeps the row as its key until its minter stamps a line — recorded as a
  deferred seam, and it reads as today (one size). Blood type, palate and olfactory move to `bornKey()`.
- **D4 — Mass follows height.** The body's seed mass is the species' adult mass × `(stature / mean)²`, at the one
  site that adopts it (`Creature.ts:~1051`), so an average body is unchanged and a short one is not read as obese.
- **D5 — Authored and staged.** `bornStature` / `bornFoot` on `OrganismMixin` (authorable; `persistent` and
  `runtimeState` so a staged value survives the drive's restart; omitted when unset). `bornMeasure` returns the
  field when set. `Creature.getStature()` becomes `bornMeasure('stature') ?? species`. The species-direct readers
  in the census move to the body. The mirror: `bodyAugmenter` composes the stature word with the build phrase
  (⚑G7 for the words).

**Sizes and fit (W2)**

- **D6 — The chart is relative to a people** (re-ruled 2026-12-25; the absolute chart broke slate W1, *a halfling's M is
  not a human's*). A `size-chart` document holds bands as **ratios** of a species' mean (stature and girth for
  garments, foot for shoes); the plan row cites it (`sizeChart:`, loads with the plan; ratios serve every people
  of a plan, so no species row cites its own until one wants to). A band's centre is ratio × the species' mean. The middle band's ratio is 1, so unsized stock — the plan's
  reference body — reads as a human's M / 3; a unit test holds that.
- **D6a — Issued clothes are cut to the wearer's band.** `Character.wearGarments` (the one door for `startingOutfit`,
  `costume:` and seat kits) stamps an **unstamped** garment with the wearer's nearest band **before** seating it; a
  garment whose row states its cut keeps it. ⚠ `wearGarments` seats by claim and never asks `fitOn`, so nothing
  refuses today: a halfling (1.05 m) and a gnome (1.0 m) stand in shoes some 40 % long and a troll (2.2 m) in shoes
  far too short — harmless until W4/W5 make fit act. **W2 must land this before W4 and W5.** Census its callers for
  any dressing path that does not come through it.
- **D6b — A stock line's peoples.** `StockLine.cutFor` (species paths; default human) beside `sizes`; the key is
  `(path, people, size)`. `buy` picks within the buyer's species; none → a reason row, *Nothing here is cut for a
  troll.* The testbed counter carries human and halfling runs.
- **D7 — A size is a stamp.** `Wearable.cutToBand(chart, species, label)` stamps the band's centre through the shipped
  `cutTo…` fields; `sizeLabel()` reads the stamp back to the nearest band within half a band, else `null` (bespoke).
  No band label is stored; the **people** it was cut for is (`cutForSpecies`, a path, beside the `cutTo…` fields, unset =
  human), because a band cannot be read back without it. `look` names the people only when it is not the viewer's.
- **D8 — Shoes fit by the foot.** A garment whose every claimed slot covers only standing parts is measured by foot
  length against `cutToFoot`; girth is dropped; everything else in `fitOn` (stretch, refusal, the reading's shape) is
  unchanged. Derived from the claims — no "is footwear" flag.
- **D9 — Socks.** Inner layers at the feet take up looseness and add tightness: each contributes its mass ×
  `textiles.sockTakeUpPerKg` to the foot the shoe is measured against.
- **D10 — The words.** `Wearable.fitPhrase(wearer, 'worn' | 'would')` owns them; `wear`, `equip` and the `look`
  augmenter all call it.
- **D11 — Stock.** `StockLine.sizes` names a run; a sized line mints its instances with `cutToBand`; the line's key
  is `(path, people, size)` (D6b); the shelf line prints the run. The `buy` grammar is `--size` (G1); the object side
  (`Stock.resolveBuy(word, size?)`, reasons `no-such-size`, `sold-out-in-size`) is built regardless.

**Shoemaking and the cobbler (W3)**

- **D12 — Patterns are recipes the kit offers.** `SewingTool` and `MendingTool` rows gain `patterns:` (recipe
  paths); a kit that authors none offers the four cloth recipes (today's behavior, as a class default). `sew
  --pattern <word>` resolves among the kit's. Two new recipe rows (`shoes`, `boots`) in `C/trade-tailoring`; the
  cobbler's last and awl offers them. `PATTERNS` and the view's enum go.
- **D13 — Cut to a foot.** `measurementsOf` returns the body's stature, girth and foot; `CutPieces` carries the foot
  to the sewn garment's `cutToFoot`. `MeasureBook.BookEntry` gains `footM`.
- **D14 — A commission** is a tariff service kind: the seat's hand crafts the recipe the row names (`makes:`) to the
  customer's measure at order time, the customer is charged and stamped as owner, and the piece goes into the shop's
  custody (`HeldGoodsMixin`) with a ready time one game day on. P19: custody is `HeldGoods`' own reason — *held here
  for Y, owned by Y* — and holds. Hand-over is the maker's act when the owner is next in the shop and it is ready
  (a witness-triggered brain, `S/lib/behavior/handsover.ts`). Anyone on shift hands it over; it is kept with no expiry (G6).
- **D15 — Resoling** is the shipped `repair` kind under a new word (`services: { resole: repair }`); the sole is
  already the boots' wear part.

**Footing (W4)**

- **D16 — A place's footing is hazards it lists.** A loose cobble, a root, a curb, wet stone and a spill are
  `Hazard` rows (`C/generic-objects/content/stuff/thing/footing/`) a place puts in `props:`. `HazardMixin` gains
  `standing` (springing does not spend it), `presence` (a seeded schedule by address and period, or `when: wet |
  frozen` read off the floor it lies on) and `difficulty`. Absent, a hazard is neither armed nor perceptible. **The
  ledger's "generalize HazardMixin" is done on the mixin itself; no sibling.** The default is none because a place
  that lists none has none.
- **D17 — The step.** For a `trip` hazard, `moverAvoids` asks the mover: `Footing.stepClears(hazard, mode)`. Care
  starts at 1 and loses, by dials under `footing.*`: looseness of the outermost foot layer after socks; pace
  (`LocomotionMode.speed` above 1); darkness; blood alcohol; the burden band. It gains for `sneak` and `crawl`, and
  a fixed bonus when the hazard is discovered or perceived (the shipped read). The step clears iff `care ≥
  difficulty`. For a slick hazard, `difficulty = 1 − gripAgainst(sole, floor, wet)`. No draw anywhere. A mover with
  no `Footing` reads as before. Cost: the hazards in the place (the loop `crossExit` already runs).
- **D18 — Grip.** `SolidityMixin.grip: { dry, wet }` with a class default; `gripAgainst` is the geometric mean of
  the two materials' values for the state, times the sole's `tread`. Rows state leather, rubber, iron, skin,
  keratin, the paving stones, oak, ice.
- **D19 — The sole.** `Footing.soleAt(foot)`: the outermost layer at the feet slot (its material, its `tread`), else
  the integument at the standing part (its material and `form`). The requirements' five sole words are the
  integument's `form` on the species' body rows — the dragonborn's and the cat's rows state theirs. No new species
  field.
- **D20 — The fall.** `Footing.takeFall(over, by)`: `releaseHeld()`, `setPosture(Lie)`, a blunt `inflict` at a
  standing part that resolves to `sprain` or `contusion` by energy, a jolt sized by whether the hazard was known,
  the lines, and — when `by` is set — the shipped accountability row and the two beats. A loose outer shoe is
  released to the floor past a looseness dial. `Hazard`'s `trip` consequence calls it.
- **D21 — Who left it.** `ImpactSpec.by`; `sufferImpact` sets `placedBy` on pieces that are a hazard. Glass's broken
  row and `sherds` are `Shards`, `standing`, with an edge delivery at the standing parts — so a sole stops it by the
  shipped resist fold and a bare foot is cut.

**The ground on the foot, hooves (W5, W6)**

- **D22 — `Footing.tread(floor, distanceM, mode)`**, called beside `exertTraverse` in `engageAround`; distance is the
  place's linear extent, else pace × the nominal traverse time. Per standing part: abrasion by ground kind wears the
  sole part of a shoe (`Durable`, the bill's wear role) or, bare, accrues `rub` → a `blister` wound, slowed by the
  `callus` reserve and by a hard integument; tightness × distance accrues `rub` in a shoe; snow or ice under a part
  with too little insulation is a cold `inflict` (frostbite is shipped); the floor's waste and filth soil the feet
  through the shipped `soilFrom`. `callus` rises with bare distance on abrasive ground and decays by half-life in
  `Metabolic.integrateSlice`. A footfall term joins `gearNoise` where it is read.
- **D23 — Hooves.** The hoof module declares its own slot (`slots: [{ name: hoof, accepts: WearableMixin }]`,
  expanded per instance as `hoof:<instance>`), so a body has hoof slots iff it has hooves. A `hoof-cloven` module
  for the satyr (and the ox). Horse rows gain hoof modules at each leg. `horn` is the hoof's stock: worn by unshod
  distance on hard ground, regrown by half-life; low horn bruises the hoof, which lowers locomotion capacity — that
  is *lame*. A `Horseshoe` is a `Wearable` on one hoof slot with a `seat` that loosens by distance on hard ground
  and is thrown at zero (it falls to the floor; the hoof is bruised). `fit horseshoe to <x>`: `Creature` answers the
  plan `fit` asks its whole for; ⚠ if `FitController` branches by mixin today, that branch moves onto the wholes
  (P11) rather than gaining a third arm. `shoeing` is the tariff kind that trims (restores `horn`) and fits four.
  A two-piece row claims a cloven hoof only.

**Launch world and the door (W7)**

- **D24 — Authored floors.** Market Street's kind row gets a sett floor and two footing props; Dave's Bar gets a
  spill and a broken-glass prop on seeded presence. The lounge and Saxonberg get nothing. The `footwear` norm joins
  `NORM_KEYS`; `Commons` reads it at arrival and raises `entered-shod` / `entered-unshod`. Beats are raised through
  `Commons` so the producer census (`lint:characterization`) does not rise; if it must, that is a ceiling question
  for the owner, not the build.

**Timepieces (W8)**

- **D25 — Drift.** `rateNow() = 1 + (beatError × gradeFactor × sign + tempCoeff × (T − 293 K) + wearError × (1 −
  condition) + motionError × worn) / 86 400`, the sign seeded on the instance; reconcile-on-read integrates each
  elapsed span at the rate then (the watch's own temperature — the body's when worn). Numbers per escapement live on
  abstract kind rows (`C/generic-objects/content/stuff/thing/timepiece/kind/{verge,lever}.yaml`) a timepiece
  `extends:`. The law row's prose is rewritten to match.
- **D26 — The verbs.** `wind` and `adjust` move to `PC/cmd/device/` and `S/platform/idea/cmd/device/`;
  `MechanicalMovementMixin` contributes them (`inventory`, `environment`) — the mixin's header (*the conferrer is
  the concrete class*) is rewritten.
- **D27 — The wrist.** `wrist:left` / `wrist:right` on the biped plan (carry slots: no `covers`, capacity 3).
  `Wearable.claimsFor(plan, side?)` mirrors a `:left` claim. A worn timepiece is read with no hand.

**The Clock, the calendar, the smartwatch (W9, W10)**

- **D28 — Three mixins.** `ClockApp` composes all three; `Stopwatch` one; `Hourglass` `Timer` (one fixed
  `interval`); `AlarmClock` `Alarm`. The controllers ask the person for the one that answers the verb.
- **D29 — Persistence and offline.** Each entry stores an absolute deadline (wall milliseconds for a timer, a
  stopwatch and a reminder; a game time for an alarm). Arming is `ScheduleApi.schedule` / `WorldClockApi.at`,
  redone in the app's `onRestored` and a thing's `onCreate`; a deadline already past fires at that moment — which
  for an offline player is their next login. Nothing new is queued anywhere.
- **D30 — The alarm's clock.** An alarm fires when its host's own `currentReading()` reaches the time: exact on the
  Clock app, as good as its drift on an alarm clock (re-armed on `wind`/`adjust`). ⚑G4.
- **D31 — Manifestation.** `LineCarrier.alerts`: `sound` (an acoustic scene at the carrier's loudness — the shipped
  hearing then wakes sleepers), `felt` (`wearer.rouse({ felt: true })`, cause `shaken`, nobody else), `known`.
  The phone's is chosen by the `phone.alerts` setting: `aloud` → `sound`, `vibrate` → `felt`, `silent` →
  the screen only (G2).
- **D32 — Sequencing with front-page.** W9 starts only after `origin/build/front-page` is on master and merged in:
  it edits the same calendar files, and the drive's staged timer needs its `advanceWall`. If front-page has not
  merged when W8 lands, W10's reading rows go first and W9 waits; nothing is stubbed.
- **D33 — Counting.** `Character.countOff` starts a `CountingActivity`; it reports at the true span × (1 + e), `e`
  seeded from the born key and the start, bounded by the awareness band.
- **D34 — The smartwatch.** `Wearable(Battery(Reserved(LineCarrier(Augment(Tool-capable Good)))))`, `manifestsAs:
  read`, `alerts: felt`, capability `vitals`. `BodyReading.measure` requires the instrument **worn by the subject**
  and the subject to be the actor; `analyze pulse <someone>` is the eye rung, banded by competence.
- **D35 — New body reads.** `Footing.walkedTodayM()`; `SleepRegulation.sleptLastDayS()` (from the bouts the mixin
  already integrates — if it keeps no bout record, a day-ring of bouts is added there and listed in P6); the
  shortfall derives from the sleep reserve.

**Moves and staging (W0, throughout)**

- **D36 — Terminus → testbed.** `TF/content/world/terminus/city/mayfield-row/cobbler/**` moves to
  `TF/content/world/testbed/cobbler/**` (paths `/world/testbed/cobbler/…`); Mayfield Row's `cobbler` exit goes; the
  general store's pocket-watch row and its leather-boots and rubber-boots stock lines and prices move to the
  testbed shop's counter; Gus's watch row moves to `/world/testbed/thing/pocket-watch` and Gus stops equipping one.
- **D37 — Citers** (P26). Literal: `repair.dirty.wire.test.ts:68` (+ drives 7–8), `controllers-are-io.dirty.wire
  .test.ts:173, :328–381, :860`, `reachability.dirty.wire.test.ts:452`, `e2e/tests/controllers-are-io-walk.spec.ts:32`,
  `TF/src/__tests__/{repair-venues,crossing.integration,general-store-content,general-store-standup.integration}
  .test.ts`, `TF/src/city/university-avenue/agent/Gus.ts:69`, `editions/terminus-directory.yaml`,
  `docs/subsystems/time.md`, `docs/plans/repair-*.md`. Composed paths: grep the **segments** `mayfield-row`,
  `cobbler`, `pocket-watch`, `university-avenue/cmd`, `university-avenue/idea/cmd` under `packages/wire`, `e2e`,
  `TF/src` — each hit is rewritten in W0. `lint:wire-content` and `lint:content-refs` are the gates.
- **D38 — The testbed's new content.** Marrow's (a place off the testbed street), Garrick at the works with a tariff,
  the yard's horse made the shod mare, the yard floored in setts with a loose cobble and wet stone, a glass-strewn
  floor in the hall, the shop's size run, the five timepieces, a centaur and a satyr Extra.
- **D39 — Staging tools** (`testharness`, test world only): `body measure <who> [<stature> <foot>]` (set / read);
  `body callus` rides the shipped `testharness reserve`; `hazard <row> here [by <who>]`; wet, frost and dark ride
  the shipped weather and light pins; `garment <row> <size>`; timers ride front-page's `wall-advance`.

## ⭐⭐ Host placement

| item | host | what composing it claims of the rest | share that answers yes |
|---|---|---|---|
| `bodyLoci` | `PhysiologyMixin` (species) | every animal and person kind has heritable size | all — a default serves |
| `bornMeasure`, `bornKey`, `bornLine`, `bornStature`/`bornFoot` | `OrganismMixin` | every living body has a born size | all organisms; plants read a mean with no spread authored — ⚑ **P2 flag 1** |
| **`FootingMixin`** | `Creature` | every creature steps, falls and wears its soles | every body with a locomotion limb (all persons, all land animals). No: fish, a shade, anything sessile — ⚑ **P2 flag 2** |
| `callus` reserve | `Creature`'s installer, gated on the integument's form | — | skin-soled bodies only (the ten peoples less the dragonborn, satyr, centaur); **installed only there**, so nobody answers "no" |
| `horn` reserve | same | — | hooved bodies only; installed only there |
| `walkedM` / `walkedDay` | `FootingMixin` | every creature counts its distance | written by all; **read** only by blister/horn accrual and a smartwatch — ⚑ **P2 flag 3** |
| `cutToFoot`, `tread` | `WearableMixin` | every garment could be cut to a foot | footwear only (3 shipped rows + hold boots + horseshoes); a stamp, empty elsewhere — ⚑ **P2 flag 4** (authored/stamped data, not a capability) |
| `standing`, `presence`, `difficulty`, `underfoot` | `HazardMixin` | every hazard could stand | authored data; the five traps leave them unset |
| `grip` | `SolidityMixin` | every solid has friction | all |
| hoof slots | the hoof module | — | exactly the hooved; the fallback (slots on the plans) would be 2 of ~12 biped species and is **not** taken without the owner |
| wrist slots | biped plan | every biped has wrists | all bipeds |
| `sizeChart` | `BodyPlan` | every plan could have sizes | 1 of 11 plans — authored data |
| `cutForSpecies` | `WearableMixin` | every garment was cut for some people | all — unset means human; `cutFor` on `StockLine` likewise |
| timing state | `ClockApp` and the three things | — | each host means it. ⭐ The broadcast rule holds: a person who uninstalls Clock holds no field of it |
| `countOff` | `Character` | every person can count | persons, PC and NPC (an NPC never calls it); not `Avatar` (P13) |
| `alerts` | `LineCarrierMixin` | every carrier manifests an alert somehow | all three carriers |
| reminders | `CalendarEntryStored` | — | entries that ask |
| `sleptLastDayS` | `SleepRegulationMixin` | every sleeping body | all |
| `commission` custody | the shop's `HeldGoods` fixture | — | the cobbler's shop only (a row) |

**No guard re-narrows a host.** The two places a narrowing was tempting and is refused: footing on `Floor` (D16) and
the Clock's state on the person (D28). **P13:** nothing lands on `Avatar`.

## Convention conformance

- `props:` / `cast:` — the footing hazards, the cobbler's shop and the farrier are `props:`/`cast:`; no `container:`.
- Locations, not rooms — new places are `Hall` / `Locale` rows extending shipped kinds.
- Paths — kernel classes at `S/platform/<branch>/`, mixins and value classes in `S/lib/<subsystem>/`; generic rows
  under `/stuff/…` in `generic-objects`; the app at `/platform/idea/app/clock`; test content under `/world/testbed`.
- Module scope declares — the dials are `AppSettings` keys read at use.
- Import boundary — `C/trade-smithing` and `C/trade-tailoring` import the kernel by package specifier only.
- Verbs on objects — every act is a method on the garment, the body, the hazard, the timepiece or the tariff.
- **P3** — every refusal is an `ActRefusal` with a reason row under `PC/reasons/` (`no-such-size`,
  `sold-out-in-size`, `no-timekeeper`, `no-such-timer`, `no-such-alarm`, `readings-are-the-wearers`, `not-sided`,
  `commission-not-ready`); a chart a plan cites that does not load **throws**; a body with no standing parts skips
  `tread`.
- **P4** — no `?.()` on an undeclared name; smithing's `Horseshoe` is reached through `Wearable` and the kernel
  `fit` plan.
- **P5** — fit words leave the controller; the three timing controllers decide nothing.
- **P6** — below.
- **P7** — the chart by the plan's cited path; the Clock app by `installedApps`; reading rows by the catalogue's
  shipped self-warm; no boot entry.
- **P22** — `rate` and the moved rows keep no alias; `holder_snapshots` wipes nightly; ⚠ `content` is `keep`, so the
  MR notes **a content reset at deploy** (moved test rows are test-only, but `rate:` leaves two rows and footwear
  and species rows change).
- **P23** — nothing exempts a subtree.
- **P24** — the new writes are each one entry on the writer's own host (`setAlarm` on the app the person hosts;
  `bornStature` only through the test-gated staging controller); no general door.
- **P27** — no outside input.
- **P28** — *lame* narrows nothing: the limp already reads the locomotion capacity, and the new wounds are two more
  producers of a shortfall, alongside fracture, loss and paralysis (listed in vitals.md by the build).
- **P29** — nothing becomes authorable that reaches the Compact's: a `footwear` norm is a norm (never refuses), and
  a hazard row's `placedBy` is set only by `sufferImpact` and the trap kit, never authored (⚠ the applier must
  refuse an authored `placedBy` on a row a player can write — check `fieldMeta` marks it non-authorable outside the
  kit).
- **P30** — a timer's chime and a reading go to the person; neither is a secret, so the body is right.
- **P31** — `placedBy` is attribution and is an identity path, the shipped rule.
- **P32** — a restart loses every armed handle; D29 re-arms from stored deadlines. The counting activity is lost on
  restart, as any engagement is.
- **P33** — no private record is created (a book entry is the shop's asset, as shipped).
- **P37** — the footwear expectation is a house rule; nothing is added to `Location`, `SpatialZone` or `Exit`
  (footing is `props:`, the floor's material is the shipped `floor:`).

**P6 — every persisted field**

| field | collection | reset | depends on another rule? | empty on |
|---|---|---|---|---|
| `bornStature`, `bornFoot` | `holder_snapshots` | wiped nightly | no | all but staged bodies (omitted) |
| `bornLine` | `holder_snapshots` | wiped nightly | no | everyone but a kept animal that was staged by a line |
| `walkedM`, `walkedDay`, `rub` | `holder_snapshots` | wiped | no | — |
| reserves `callus`, `horn` | `holder_snapshots` (with `reserves`) | wiped | no | per D-gate |
| `cutToFoot`, sizes (the stamp) | wherever the garment persists (worn: the wearer's snapshot) | wiped | no | non-footwear |
| `Horseshoe.seat` | the wearer's snapshot | wiped | no | — |
| `placedBy`, `hazardState` on `Shards` | the place's record where the place keeps its inside | per place | no | — |
| `timers`, `stopwatch`, `alarms` | `holder_snapshots` under `apps` | wiped | no — deadlines are absolute | — |
| reminder fields | `holder_snapshots` (calendar entries) | wiped | no | entries without one |
| movement state (`shown`, stamps) | with the watch | wiped | no | — |
| held commissions | the shop fixture's kept record | per the row's keeping | owner's chattel title (`chattel` — check its `reset:` at build; if it differs, the holding is dropped with the title) | — |

Lint gates this build must pass: `lint:family` whole; the ones it is most likely to trip — `anatomy`, `mass`,
`species-classes`, `material-classes`, `mixin-names`, `mixin-order`, `mixin-clusters`, `field-meta`, `clock-fields`,
`clock-scale`, `document-kinds`, `closed-vocabularies`, `conditions`, `condition-arms`, `tropes`,
`characterization`, `command-views`, `view-keys`, `one-word`, `subcommand-words`, `verb-collisions`,
`controller-decisions`, `controller-rows`, `reason-rows`, `row-repeats`, `folders`, `instanceable`,
`reachability`, `wire-content`, `content-refs`, `counters`, `shopfronts`, `menu-staff`, `lib-statics`,
`world-scan`, `whole-table`, `identity`, `test-content`, `ground`, `capabilities`, `drive-scripts`, `soak-drives`.
No ceiling rises; a gate that asks for one stops the wave for a caller audit.

## Waves

Each ends at a commit and is landable alone. `pnpm test:near`, the touched packs' vitest and the lint gates the wave
touches, **each run by name**, gate every wave; `lint:family` runs once, at code-complete (the phase hook refuses it
before then).

**W0 — Moves, no behavior change.** D26 (the move half), D36, D37. Move `wind`/`adjust` to the platform (views,
controllers, controller rows; `MechanicalMovementMixin` confers); delete the locality subclass; move the cobbler,
the watch rows and the stock lines to the testbed; rewrite every citer. *Acceptance:* `repair.dirty.wire`,
`controllers-are-io.dirty.wire`, `reachability.dirty.wire` green fresh-to-fresh; `lint:wire-content`,
`lint:content-refs`, `lint:reachability`. *Commit:* `refactor(wearables): wind and adjust to the platform; the
cobbler and the watches to the testbed`.
✅ **Done 2026-12-25.** `MechanicalMovementMixin` confers both views; a composer's own static adds to them (a unit
test holds it). Decided on the way:
- **One pocket watch, not two.** Both rows were bound for the testbed; the plain one the store sold is
  `/world/testbed/thing/pocket-watch`, on the shop's counter. Gus's engraved twin went with his watch — an AUGUSTUS
  engraving means nothing away from him — and his prose no longer names a watch; his crossing ticks are untimed.
- **The cobbler is a named way off the testbed's market** (`cobbler` / `market` back), lit by a lamp at night, a
  zone of its own under the testbed's address. Its house extends the platform's `office-appointed` kind (what
  Terminus's crown outfit is), so nothing in the testbed leans on Terminus.
- `/world/testbed/thing` holds 25 rows now, the folder ceiling: the next timepiece opens a `timepiece/` folder.
- The repair plan documents already named older paths; they are a finished build's record and were left alone.
- `rubber.dirty` and the walk spec bought or named the moved goods too; both follow them.

**W1 — A body of its own size.** D1–D5, D39 (`body measure`). `Inheritance`; `bodyLoci`; `bornKey`/`bornLine`
(staging stamp); `bornMeasure`; `getStature` per body; `getFootLength`; mass scale; the species-direct readers
moved; the mirror ⚑G7; the hominid kind row's loci. *Files:* `S/lib/species/{Inheritance,Physiology,Organism}.ts`,
`S/lib/creature/Creature.ts`, `S/lib/character/Character.ts`, `S/lib/stuff/Template.ts`, `S/lib/vitals/Vitals.ts`,
`S/lib/metabolism/Palate.ts`, `S/lib/perception/Olfactory.ts`, `S/lib/slot/Wearable.ts` (the stature read only),
`C/trade-tailoring/src/thing/CuttingTool.ts`, `C/transport/src/idea/FordExit.ts`, the testharness controller and
view. *Acceptance:* two fresh players differ; two copies of one Extra differ; a Cast's stated height reads as
stated; a player's blood type is unchanged; restart keeps all four. *Commit:* `feat(wearables): bodies inherit a
height and a foot`.
✅ **Done 2026-12-25.** Decided on the way:
- **A body nothing tells apart is its kind's mean.** An organism with no minted identity, no singleton row and no
  born line keeps its row as its `bornKey` (blood and palate as before) and draws nothing for its size: D3's *reads as
  today*, literally. Fixtures and spawned animals therefore did not change.
- **The born line rides the clone** as a `dataOverlay`, not a stamp after it: `onCreate` dresses an NPC and reads its
  mass, which would have been seeded from the row. It is **persisted** (runtime state), not transient: a stray that
  followed somebody home would otherwise change size and blood type at the restart.
- **`Organism.bornScore(locus)`** and **`Creature.statureWord()`** joined the reads: the height word is a standard
  score in the kind's own spread (under 1 nothing, 1 tall or short, 2 very). For a human: tall from 1.82 m, short
  below 1.68 m.
- **The mirror names a kind only to a viewer who can tell it** (`rungFor`: this body's own species, not a rung above
  it, not a mistake); otherwise the height is not said at all (B9). An average body's line is the shipped one.
- **`testharness body-measure <body> [<stature> <foot>]`**, one word, as its `body-*` siblings are; it goes through
  `TestHarnessApi` like every staging act (`lint:controller-mutations` keeps the write out of the controller).
- **The animal kinds state their spread** (mammal, bird, fish, amphibian, arthropod, insect): a composed capability
  field no row authors is a gap `lint:species-classes` counts.
- **Fourteen placeholder people whose prose says tall, short or small state a height** (`bornStature`); the draw had
  made several the opposite. `bornStature`/`bornFoot` are individual fields to `lint:row-repeats`.
- **The testbed's cobbler** has a stated height and foot, and two customers wait in her shop: one Extra row, two people.
- A shade has no physiology, so it is its plan's size, as before.
- Drive steps 1 (the look half), 2 and the sizes of 25 pass on a fresh world. Drives that pin a number following from a
  size state one (`measure(s, 'me', 1.75, 0.266)`, the wire harness): `nutrition-fitness`, `rubber` step 23.

**W2 — Sizes.** D6–D11 with D6a, D6b. `size-chart` kind and `SizeChart`; the biped chart (ratios); issued clothes cut to
the wearer; stock runs per people; `cutToBand`, `sizeLabel`, `cutToFoot`,
foot fit, sock take-up, `fitPhrase`, the `look` augmenter; `StockLine.sizes` and the shelf line; `Stock`'s size
resolution and reasons; `measure figure` names sizes; the testbed shop's run; `garment` staging; hold boots and
Tolla (G9). `buy --size` (G1); *snug* is `wear boots` over socks (G5). *Acceptance:* drive 3–6, 4a, 4b's take-off-and-put-on half (its walk re-runs in W5). *Commit:*
`feat(wearables): sizes on stock, shoes fitted by the foot`.
✅ **Done 2026-12-25.** Decided on the way:
- **The bands.** S/M/L are 0.90/1/1.10 of a people's height (girth its square root); 1 to 5 are 0.86/0.93/1/1.07/1.14 of
  its foot. A misfit under 5 % says nothing, so neighbors overlap and every body between S and L is fitted by one of
  them. Over 400 000 draws 10 bodies fell outside (5 by height, 6 by foot): **about 1 in 40 000**; three standard
  deviations out still finds its size. A unit test holds both for all eight playable peoples.
- **Nobody takes a size = every size would be said to pinch or hang.** `SizeChart.takes` and `Wearable.fitPhrase` share
  the one threshold, and a test walks a body from 0.8 to 1.2 of the mean to hold them together.
- **A size is read back only off its own cut** (within half a percent), not "within half a band": *bespoke has no size*
  (requirements, Surface decision 2) needs a shoe cut to a foot to answer `null`.
- **The chart says whose size unsized stock is** (`stock.people`), so no kernel code names the human species; an
  unsized line's look reads *They are a size 3* to a human and *a human's size 3* to a halfling.
- **Socks take up a SHARE of the foot** (`textiles.fit.sockTakeUpPerKg`, 0.35 per kilogram), not metres: in metres a
  halfling's own size pinched over socks. Under a shoe already on, every inner layer counts; for a pair not on yet, only
  the knits: the shoes you stand in are not socks to the pair you look at.
- **A ring or a belt has no size**: a piece that covers no body part says nothing of its size on `look`.
- **D6a holds as written.** Every path that dresses a body: `Character.wearGarments` (a newcomer's and a guest's outfit,
  `costume:`, a seat's kit, the test character's mint) and Gus's own loadout, the one other (he now asks the same).
  Restores put back what was cut; `wear`/`equip`/`outfit` put on what a person owns.
- **`Stock` lines:** `sizes:` with an optional `cutFor:`; `par` is of each size of each people; a sized line is an
  import (a supplier's or a store's goods come as they were made). Unstated peoples are read off the shelf, whose pieces
  carry them. `ForSale.countRefusal` became `singleRefusal`: the one-of-a-kind sellers refuse a size as they do a count.
- **The size run is on the cobbler's own counter** (new, `cobbler/thing/counter`), where the transcript's `look` stands;
  the testbed shop's boots stay unsized, so `rubber` and `repair` buy what they bought.
- **A chart nobody can read costs a shape its sizes, never its body**: `setSizeChart` says so on the log and goes on
  (`lint:census` refuses the row); a plan that failed to load left everybody of it with no torso.
- **Sweeps running at once fill one gap once** for a sized line (a clock jump starts many). ⚠ Found and not fixed: every
  counter staged as a prop comes back from a restart holding DOUBLE its par, sized or not. `Stock.onCreate` fills the
  shelf before the record's goods are restored onto it (8 pairs of socks at par 4).
- **A counted sale of "pair of …"** read *2 pair of canvas shoess*; it takes the shipped partitive plural now.
- ⚠ **Open: `repair.dirty` drive 1 is red** on a fresh world, twice: a pick bought in the provisioning shed is not found
  by name once its buyer stands in the general store. Not explained, and not compared with master. Buying one and holding
  it is right in a probe, for bodies of 1.50, 1.75 and 1.95 m. Drive 7 is green again (it names its own boots now).
- **Shipped forms kept over the transcript's:** things say their own names (*a pair of canvas shoes*), the slate prints
  a bare price (`canvas-shoes (1–5) (3)`), a sale renders its money (*3 zorkmids*).
- **Tolla** states 1.36 m and a 0.20 m foot (what her seed drew); her boots are cut to it and are no size. **Dave** states
  1.75 m. The launch cast's heights are in the wave's report.
- `testharness garment <row> <size>` (your own people's sizes). The drive: steps 1 (tape), 3, 4, 4a, 4b (off and on), 5, 6
  and the sizes of 25 in `wearables.dirty.wire`; **step 2's Tolla half is in `agent-rows-content.dirty.wire`**, which
  already stands in the bar (`lint:wire-content` counts the files that name a real place, and holds no room for one more).

**W3 — A shoe made to a foot.** D12–D15. Patterns to recipes on the kit; two footwear recipes; the foot through
`cut` → `sew`; `commission` kind, custody and the hand-over brain; Marrow's menu and resoling. *Acceptance:* drive
8, 9. *Commit:* `feat(wearables): shoemaking to a foot; the cobbler takes commissions`.
✅ **Built 2026-12-25; drives 8 and 9 still to be seen green.** Decided on the way:
- **The two footwear patterns are the welted pairs.** `boots` is the shipped `leather-boots` recipe (upper × 2, sole × 2),
  `shoes` a new `leather-shoes` beside it: a bill's every structural part must be a slot of each recipe that makes it
  (`lint:bills`), and a second `boots` recipe would have taken the word `fit boots` answers to. So an ordered or sewn pair
  has a wear sole and is resoled. Their trade is **leatherwork** (was tailoring): the slate offers *standard* work, and
  Ottilie is proficient at it now (competent licenses only *easy*).
- **`patterns` is on `SewingTool` alone**, not on the kernel's `MendingTool` too: any other mending kit has the cloth four.
  The last and awl became a `SewingTool` row, and so affords `sew`. The cloth recipes name no discipline, so sewn garments
  are mended by any hand, as before.
- **Nothing in the world could be cut into leather pieces** (a hide is no bolt). The shears plan a tanned `Hide` by weight;
  a `tanned-hide` row stands in the shop. `trade-tailoring` depends on `trade-tanning` for the class.
- **D14's `makes:` is a `commissions:` map** (`makes`, and `taken`: what the hand does and says), beside `serviceWords` (the
  slate's own lines) and `ordersKeptOn` (the rack). `HeldGood.readyAtS` is the ready time; `lint:menu-staff` reads
  commissions.
- **The hand-over is a seat's duty**, on arrival and as a candidate: it follows the shift, not the maker.
- **"Not yet. Tomorrow."** is said to the same order asked again, to a reach for the rack, and to an owner who walks in early.
- **The cobbler's piece wage is 2, not 4**: a resoling is 3 on the slate, and the house could not pay 4 out of it (the
  drive: *the employer holds less than 4 zorkmids*).
- ⚠ **Drives 8 and 9 are written and not yet green**: two boots, the wave's budget. Seen on the wire: drive 7 of
  `repair.dirty` under `resole` (twice); the slate, the refusal of who cannot pay, the order and its lines; the cut to a
  foot, both `sew` refusals and *You finish a pair of leather shoes.* Not seen: the rack read back, the early refusals, the
  restart, the hand-over and the fit. Unit tests hold those (`handsover`, `OrderCommission`, `HeldGoods.restart`,
  `patterns`). Both stops were read as the drive's own (a query for the rack, a pair set down with both hands full), and
  the steps are rewritten; ⚠ one is unexplained: `drop offcuts` in the shop got no answer in 30 s, raising no prompt.
- **P6 (risk 10):** `chattel`, `chattel_events` and `holder_snapshots` are all `reset: wipe`: title and holding go together.

**W4 — Footing.** D16–D21, D39 (`hazard`). Grip on `SolidityMixin` and the material rows; `HazardMixin`'s three
fields and presence; `FootingMixin` (`stepClears`, `soleAt`, `takeFall`) on `Creature`; `sprain`; `Shards` and the
two broken rows; `ImpactSpec.by`; the footing hazard rows; the testbed yard and glass floor; beats `hazard-left`,
`tripped` and the careless-host trope row. *Acceptance:* drive 10–13; the trap wire unchanged. *Commit:*
`feat(wearables): the step, the fall and who left it`.
✅ **Built 2026-12-26.** Decided on the way:
- **`underfoot` is how a hazard takes a foot**: `catch` · `slick` · none (its delivery: glass). What it is called is
  its own noun phrase, so a row states no second name.
- **A slick hazard's `difficulty` scales what the sole fails to hold** (`difficulty × (1 − grip)`), so a place says how
  slippery it runs (the author's surface); 1.1 is the commons' figure. What a foot meets is the hazard's own stuff when
  it has any (ice, a spill), else the floor. Ice and water have no solid surface, so nothing holds them.
- **Care:** 1 for a sober walk by day; a loose shoe × 4, a run −0.25, pitch black −0.4, 0.1 g/dL −0.3, the worst load
  −0.3, a sneak +0.15, seen coming +0.15. The load is weighed last and only when it could decide: it was 5 of a step's
  7 ms. A walk by day in shoes that fit clears everything the commons ships but broken glass.
- **A sole turns glass by its hardness × how whole it is** (3.5 MPa: leather 20, canvas 5, a wool sock 3, skin 2), not by
  the covering fold (D21): the fold knows an upper, not a sole, and canvas and leather sat either side of the wound floor
  by a thousandth. A worn-through canvas shoe lets it in.
- **Only a body in its own gait steps**: a rider, a thrown body and a swimmer meet no standing hazard; one step, one fall.
- **The sprain passes the coverings** (`'wrenching'`, beside `'tearing'`): a boot does not stop an ankle turning.
- **`fieldMeta.neverAuthored`** is P29's rule: the applier refuses the field at mint and go-live and tells the row's
  author; a record restores it. `leftBy` names nobody or whoever is acting; `setPlacedBy` is the kit's.
- **The beats come off the harm row** (`leftOn: kept | unkept`), so no beat seat is added and both are durable. A floor is
  kept where a house rule expects anything of the place, its staff wash, or a seat keeps it (`Commons.keepsFloor`).
- **A melting vessel slumps into its cast form**, not its broken one, now that glass has a broken one.
- **The testbed's cobbled yard is a new place** (`place/setts`, south of the market), not the old yard: a dozen drives
  sleep, strew and graze on the yard's earth. Off it, a footpath (curb, root, step, spill) and a bottle store that keeps
  what is left in it. W6's mare walks there.
- `drop` of somebody's shards makes them the dropper's; broken glass is anybody's to pick up; `disarm` and a following
  pet's balk are for traps only.
- **A pair made to one foot has no size and still says its fit** on `look` (W2's line hid it with the size): found by drive
  9.
- **Seen on the wire** (one world): drive 8 whole; 9 but its last look (the fit line, fixed since); 10; 11; 12's reading
  half; 13's lines, the look and the cut, to both. ⚠ **Not yet seen there:** 9's last look, 13's record and the glass after
  a restart, and the trap wires. The second world did not answer inside its 900 s on a loaded box and a wave has two, so
  unit tests hold those meanwhile (`Footing`, `Shards.restart`, `SizeChart`, `Hazard.resolve`). Run
  `-t 'step 9|steps 10|step 13'` with `injury` and `clinical-medicine` on the next wave's first boot.
- ⚠ **`lint:material-classes` is red** (7244 against 6987): `grip` is a new figure on every solid, stated by the twelve
  rows whose surface matters and a class default for the rest. The ceiling is the owner's.
- **`drop offcuts` does not hang.** After an hour's jump the world is behind, and the first command waits for it (7 s in
  this run); the next took 0.1 s. It did find *You drop something.*: a dropped heap that joins one on the floor is gone
  before its name is read. Older than this branch.
- ⚠ Nothing says a **slip** to the room (no approved line; only what was let go of), nor that a **loose shoe comes off** (D20;
  not built).

**W5 — The ground on the foot.** D22. `tread`; `blister`; `callus`; filth onto feet; cold underfoot; footfall; the
dragonborn's and the cat's sole forms; the barefoot Cast derivation. *Acceptance:* drive 7, 14–16. *Commit:*
`feat(wearables): bare feet, blisters and calluses`.
✅ **Built 2026-12-26.** Decided on the way:
- **The floor trodden is the one come into**, over that place's linear extent (4 m in most of the world), so an ice
  floor aches as you walk onto it. A place with no size of its own counts 3 m.
- **The dials, in metres of 4 m crossings** (`footing.*`): a blister at 200 m of a tenth too tight, so a size too small is
  some 270 m (68 crossings); a soft sole raw after 150 m of gravel, 375 of setts, never of boards or earth; a foot frozen
  after 120 m of ice; a callus hard as leather after 7.2 km of the roughest ground or 29 of the softest, half gone in 20
  game days shod; a sole lasts 3 km of gravel per MPa: canvas 15 km (37 of setts), leather 60 (150).
- **A shoe that says nothing of its fit rubs nothing**: the blister's threshold is the fit words' own (5 %), so D6a holds
  by construction. A test walks all eight peoples, feet from three deviations short to three long, ten kilometres each.
- **NPCs, by arithmetic:** nobody shipped patrols or wanders; at 500 crossings a day, all of it setts, a canvas pair
  loses 37 % in a week and no heel rubs. A barefoot person starts at 100 and goes nowhere below while barefoot.
- **No sole field on a species, and no `form`**: a foot's outside is a sole when it is as hard as one (4 MPa: skin 2, hide
  5, scale 20, keratin 55). `form` is the covering form a blow meets, so stating `scale` there would have been armor.
  An animal's foot is its own sole; nothing rubs it and it grows no callus.
- **The callus is installed at the first bare step**, not at birth, so a body that never goes barefoot carries none.
- **`rub` is three numbers** (heel, sole, chill), not a site map: a pair of shoes and a pair of feet go together.
- **Two new passthrough insults** (`chafing`, `scraping`) raise the blister; which one it was is what `look` words.
- **A row says barefoot by taking its shoes off** (`costume: { remove: shoes }`); the hard soles follow from it.
- `walkedM` / `walkedDay` are not built: nothing in this wave reads them (W10's smartwatch does).
- **Gravel is a new commons material** and two testbed places are floored in it.
- *Your feet is filthy* said a footless grammar before this wave; it is *are* now. The dirt's own word follows it
  (*filthy, muddy*), as the shipped line does.
- ⚠ **A bare foot lowers `emissionAt` a band, and nothing in the game reads that level** (nor the clanking gear beside it):
  `sneak`'s own edge is `modeAttention`, a sleeper's is `motionExposure`.
- **A crossing out of the world treads on nothing**: the wardrobe's door leaves its body in no place (`test:near` found it).
- **For the drives:** a `weather-pin` is what the sky has been doing all along, so `rain` in early spring is deep snow and
  `clear` is bare ground, from the next turn of the weather (`groundAfter`); and `look` alone looks again at your focus.
- **Seen on the wire:** W4's open steps (9, 13 with its record and its restart, 10–12, the traps in `injury` and
  `clinical-medicine`); 4b's walk by a halfling, a gnome and a troll; 7 (a blister after 68 crossings); 14; 15 (raw after
  38 crossings) and 16. ⚠ **Not yet:** 25's callus over a restart, the last line of `15, 16`; a unit test holds it. Run
  `-t 'steps 14'` on the next first boot.
- ⚠ `injury-content` fails two steps on a fresh world (the crossroads and the meadow, read at midnight in the dark).
  Not compared with master.
- `lint:material-classes`: gravel adds 14 (granite's own gaps), 7258.

**W6 — Hooves and horseshoes.** D23. Module `slots:`; `hoof-cloven`; hoof modules on the horse rows; `horn`;
`Horseshoe`, its recipe and rows (plain, studded, two-piece); `fit` on a body; `shoeing`; Garrick and his tariff; the
shod mare; the centaur and satyr Extras. *Acceptance:* drive 17a–17c. *Commit:* `feat(wearables): hooves wear;
the farrier shoes horses and hooved people`.
✅ **Built 2026-12-26.** Decided on the way:
- **A module's `slots:` are the BODY's, not the plan's**: `Body.getSlots()` is the plan's plus its modules', named for which
  one it is (`hoof:left`, `hoof:front-left`), and every reader of a body's slots asks it. A plan slot whose every part has a
  dressed module hung below it is no slot of that body: a satyr has no `feet`, so a shoe made to a foot refuses by the
  shipped line. The fallback (slots on the plans) was not needed; `lint:anatomy` is untouched.
- **A cloven hoof's slot has a name of its own** (`cloven-hoof`), and a shoe says which it goes on (`goesOn`). A horseshoe
  claims no slot, so nobody `wear`s one and `put` does not seat one: it is nailed.
- **What a body stands on is the last part below a leg** (`standingParts`): a hoof where there is one. `bornMeasure('foot')`
  is `null` for a body on hooves, so the tape, the cut and the sizes say nothing of shoes.
- **The hoof `serves: locomotion`** (module data), so its bruise reaches the shipped capacity and costs every crossing.
  ⚠ Nothing else at a foot does: a turned ankle or a frozen foot sits below the leg, and the leg's own function never reads
  it, so W4's sprain does not limp. Not changed: a body that limped of it could not run step 10's second run.
- **The kernel never names a horseshoe.** `Wearable.treadOn` is what the ground does to a piece walked on (the sole's wear
  moved there from `Footing`); `Horseshoe` overrides it to work loose, and says how loose through `fitOn`, which `look` and
  the step's care already read. `Footing.castShoe` / `fitShoe` / `shoeAll` are the body's three answers.
- **No two hooves hold their nails alike** (± a quarter, seeded on the body and the hoof), or four shoes go in one step.
- **`fit`** asks a living whole for its own words; the controller prints them (`FitReplaced.words`). It wants something that
  strikes in reach. **`shoeing`** trims, sets fast what is loose and makes a shoe only for a bare hoof (`Tariff.shoeings`, by
  kind of hoof).
- **The figures, in metres of bare rock** (setts four tenths): a shoe is loose after some 20 km and thrown at 30 to 50; a
  hoof is gone in 40 and grows half of what it lacks in 10 game days. At 500 crossings a day for a game year the least hoof
  an unshod horse has is 70 % on setts and 25 % on bare rock; it is short at 20, which takes some 540 a day of rock, for good.
- **The working horses stay unshod** (lenses 6 and 3a): ordinary work never lames them, no farrier stands in the shipped
  world to reshoe one, and flat iron is worse on wet stone. `DraftAnimal.shod:` is there for a row that wants it.
- **An `equine` species kind** holds what the horse, the mule and the pit pony pasted; the row-repeats idea ceiling came down 17.
  Carcasses of the four hoofed rows lose the hooves' 0.8 % and nothing else moves.
- **Nobody could ride through an exit**, for two reasons, both fixed: the `ride` view bound a mount and never a way, and the
  act asked the way whether it takes a mode called `ride`, which none does. It asks for the beast now, in the beast's mode.
  ⚠ A third is left for the shipped rows: `Mountable` seats a rider in `mount:1`, and a four-legged body's slot is `back:1`,
  so the draft horse, the mule and the pit pony refuse *You can't fit on it*. The testbed's mare says `mountSlot: back:1`.
- **A beast is shod by its hydration source, after its record**: shod before it, its hooves were full and the whole record was refused
  (the drive's restart found it: she came back sound, with no halter).
- **The farrier's shed is a new place** east of the cobbled yard: the works' door is 1.4 m high and a horse is 1.75. The yard's
  wet stone is a row of its own (`difficulty: 1.5`, setts polished by carts): iron slips there at a walk by day, studs and
  boots hold. The commons' stays 1.1, so a street does not throw everybody at night.
- **An animal is *she* or *he* by its sex in these lines only**; elsewhere it is *it* as shipped.
- **Seen on the wire** (one world, kept): 17b; 17c, with a satyr and a centaur of each kind, player and Extra; shoes, seat and
  horn over a restart, the mare's and two people's; 17a led, thrown, lame, reshod and sound, and the wet and dry setts in
  plain and studded iron; 15's callus over its restart; `repair` 7, 8 and off shift; `controllers-are-io` 12e. ⚠ **Not yet:**
  17a's ridden half. Its last cause was found after the wave's two boots, and unit tests hold it (`horseshoe.test`, *the paths
  a horse goes by*). Run `-t 'the yard is bare|17a: a loose'` on the next first boot.

**W7 — The launch world and the door.** D24. Market Street's and Dave's floors and props; `footwear` norm; the two
arrival beats; the honored-custom trope; a testbed house rule. *Acceptance:* drive 12, 17, 18. *Commit:*
`feat(wearables): footing on Market Street and at Dave's; the footwear house rule`.
✅ **Built 2026-12-26.** Decided on the way:
- **Market Street's figures: a loose cobble at 0.44, wet stone at 0.65** (the commons' are 0.7 and 1.1), so a sober walk
  in issued shoes clears both in any light. The worst such step there is (a foot between two sizes, every lamp out) has
  0.449 of care. **No ice is listed**, so snow and frost add nothing. The tests walk eight peoples × feet from 0.83 to
  1.175 of the mean over a year of the realm's weather, in the content's own test (`test-fixtures/src/launch`).
- **Dave's: a broken bottle a quarter of the six-hour watches, a spill a third** (0.96: a laden hand in canvas, in Tolla's
  boots or on Stew's steel feet keeps theirs). Pieces with a `presence` are fixed in place (`Shards.isFixedInPlace`).
- **The street's words changed a little**: the slate's great slabs are the footways, and the roadway between them is
  granite setts. `/stuff/place/granite-setts` is the kind Market Street, Saxonberg and the testbed's yard now extend.
- **The seat is `HygieneMixin.noteEntered`**, beside `noteLeftUnwashed`: `Commons` answers (`rule(FOOTWEAR)`, `holder()`) and
  the body raises, so the producer census stays at 7. Raised from `Commons` itself it would have been an eighth.
- **The holder is whoever holds the place's title**, an organization's proprietor for it, else the institution. The trope
  wants a person who saw (`seen`): nobody thinks better of a guest they never saw.
- **A sock is no shoe** (`Footing.isShod`), by the rule that already tells a sock from a boot: a knit that gives.
- **The reference rule is the towpath cottage's** (`/world/terminus/law/`), not the testbed's: a pack ships a `law` only at
  its own root, and ⚠ **nobody in the game can write a NEW law document** (the CMS makes scripts only).
- **A made body stands on what it is made of** (`soleAt`): Stew read human skin off the biped plan, and the drive's staff
  check found the bottle would have cut him on his round.
- `NormClause` and `normAt` held their dimensions as a list; R7 took the list out of the law (§ Review rework).
- **`look floor` at Dave's reads** *Old boards, sticky by the bar. It is oak, laid as boards. A broken bottle lies in
  pieces by the stools.*: every floor says what it is made of between its own words and what lies on it. In another watch
  the last sentence is gone.
- **Seen on the wire** (two worlds, both kept): 12, whole; 17 on Market Street (dry, wet, walked with every lamp out, and
  a run in the dark that falls) and in the lounge (0.26 g/dL, at a run, at 23:00, boots a size too big); 18, both ways;
  and W6's ridden mare. ⚠ **Not yet:** Stew on the glass with the steel fix in, which a unit test holds. Seen at
  the consolidation (W11).
- ⚠ **A kept animal keeps the fields of its row as they were when it was last saved**: the mare's record said `mount:1` from
  before her row said `back:1`, and nobody could ride her until the drive's world was told. A fresh world has no such record.
- ⚠ **Snow knee-deep covers the ground and not what is on it**: *whatever is under it is under it. One cobble sits loose…*
- The testbed's people starve through a few days' jumps in one world: the ridden step feeds the mare and Garrick first.

**W8 — The wrist and the mechanism.** D25, D27, the rest of D26. Wrist slots and `wear --left|--right`; drift and
the kind rows; `rate` retired; `Wristwatch`, `Stopwatch`, `Hourglass`, `AlarmClock` classes and testbed rows; the
`StopwatchMixin`/`TimerMixin`/`AlarmMixin` state on the three things (their verbs arrive in W9). *Acceptance:* drive
23 (wear, look, wind, adjust, drift, stopped). *Commit:* `feat(wearables): the wristwatch; drift from the
mechanism`.
✅ **Built 2026-12-26.** Decided on the way:
- **The figures** (seconds a day, at a fair grade): verge — beat 300, −11 a kelvin over 293, worn out −1800, worn on a
  body −120; lever — 20, −11, −600, −5. `wearError` is a field with the other three. Each grade above fair halves the beat
  error. A month of each is the table in `time.md`, held by `MechanicalMovement.drift.test.ts` off the shipped rows.
- **A worn watch is halfway between the air and the skin**, not at the body's temperature (D25): at the body's it could
  only ever lose, and the requirements' watch gains, worn in the cold. The movement's own warmth is integrated over the
  gap (`temperatureTrajectory`), so the mechanical classes compose `Thermal` (and `Durable`, `Crafted` for wear and grade).
- **The sign of the beat is settled once, off the piece, and kept** (`beatSign`): a piece's runtime id does not survive a
  restart, so it cannot be re-derived.
- **`wrist:*` attach at the arm**, capacity 3. `Wearable.claimsFor(plan, side)` mirrors a one-side claim, `fitsSlot` takes
  either side, and `sideWorn()` words the line — so a ring on a finger says its finger too.
- **The glance is `Timekeeping.glancedAt`**, called by `look`.
- **The rows are the `timepiece` family** (`/stuff/thing/kind/timepiece`; `lint:folders` wants a folder to be a kind's), so
  the pocket watch moved in beside them; all six are sold at the testbed shop's counter (`lint:reachability`).
- **Seen on the wire** (drive 23, 25): after 23 game hours a worn lever was 75 s fast and a carried verge 6 minutes 41,
  each dial out by what its movement had gained; over a restart the figure and the right wrist stood; run down, the dial
  held for an hour and went on when wound. Every step was shown to fail with its cause taken away.
- ⚠ **Nobody stands in the testbed's market through a winter day in a student shirt**: the first run's players died of it and
  answered as shades (*I don't understand 'measure'*). The wrist's steps are in the cobbler's shop, in coats.
- The three timing mixins keep their entries and arm nothing: arming, chimes and an alarm clock's `loudnessDb` are W9's.

**W9 — The Clock and the calendar.** D28–D33. *Precondition: front-page merged (D32).* `ClockApp`, row, listing,
default install; the three verbs; `countOff`; `alerts` and `felt`; `--remind` and `snooze`; wall entries ping.
⚑G2, G3, G4. *Acceptance:* drive 19–22. *Commit:* `feat(wearables): timer, stopwatch, alarm; reminders and
snooze`.
✅ **Built 2026-12-26.** Decided on the way:
- **One hook more than the table, `AetherHosted.onReached`.** D29's premise was wrong: a restore comes before anybody is
  connected (the character screen stands up every character), so a past deadline fired *at restore* tells nobody and is
  spent. An app owes what it could not tell and tries again when the person may be reachable: they came in, woke, acted, or
  readied a phone. The alternative was asking every few seconds. The shipped calendar ping had the same fault, and is told
  at the next login now too.
- **The app owes, the line tells**: `HasLine.alert(notice)` picks one carrier, felt before heard, so a watch on the wrist
  answers for the phone in the pocket. `LineCarrier.alertsFor(bearer)` is the class's answer and not a row's field (D31): no
  row had a different one, and a list the content must match is a fifth closed vocabulary.
- **The three verbs are on `Avatar`** (one class's own list hides its base's, so on `Character` no player had them), so a person
  with no clock can still ask; `countOff` is `Character`'s; and the controllers sit in a sub-area
  (`device/clock/`), `device/` being full.
- **An alarm keeps the moment it is due on its host's own clock** (`alarmClockS`), which for an alarm clock is what its dial
  has counted. A clock that will run down first arms nothing.
- **An hourglass answers bare only for its own ten minutes**; named, it runs what it has and says so. It makes no sound.
- **A count in the head** is out by up to a fifth either way, 3 % at the best `awareness`, by who counts and the second they began.
- **`stopwatch start` while it runs changes nothing**; stopped, it starts from zero. Bare `stopwatch` is about the running one.
- **A reminder is kept as `remindS`, told off `remindedAtMs`**, so a weekly entry reminds weekly and five missed weeks remind
  once. `calendar snooze` puts off whatever reminded you last, a clinician's date too.
- **Seen on the wire** (drive 19 to 22, and 25's half; the world kept between runs): a timer told by itself and to nobody else, the
  glass, *About ten minutes have gone by, you reckon.*; laps; *Your phone rings: 00:49. You wake.* and the sleeper beside with
  it, set to vibrate and tapped by a watch that sleeper sleeping on, the bell for both; the reminder and its snooze, a
  clinician's date and its snooze; over a restart the timers and the alarm still set and the one that ran out told once. Each
  step was shown to fail with its cause taken away. `public-calendar.dirty` whole, `the-exchange` 1 to 9.
- ⚠ **A kept world whose real clock was moved** fails `one-clock.dirty` 11: it adds an entry by this machine's clock.
- ⚠ **A dropped hourglass may break**: it is glass.
- `GrammarApi.exactSpan` is a new static, the third of the span family (about · in words · to the second).

**W10 — The smartwatch.** D34, D35. `Smartwatch` and its testbed row; `BodyReading` and three rows; the two new
body reads. *Acceptance:* drive 24. *Commit:* `feat(wearables): the smartwatch reads its wearer`.
✅ **Built 2026-12-26.** Decided on the way:
- **The heart rate did not move with work** (the stored sign is the resting one), so `Exerting.pulse()` is a third new
  read: rest, plus the power put out now as a share of the most this body can. Nothing decides by it.
- **`Reading.readsFor(instrument, actor)`** is a hook on the shipped reading: a dial reads for whoever reaches it, a watch
  only for whoever wears it. Dead, the watch declares no capability (as a broken tool does), so both get the shipped refusal.
- **The rows' scope is `[subject]`**, and sit at `/platform/idea/reading/` (no `self/` folder: `lint:folders`): `self`
  would read you when you mistyped somebody else.
- **The last day's sleep is kept as lengths** (`sleepRuns`), asleep and awake by turns, ending at the stamp, so it needs
  no clock of its own. The shortfall is against one of the kind that keeps its hours (`SleepHabit.restedAt`), not against a full
  reserve, so an ordinary evening is short of nothing.
- **It tunes its wearer as a phone does** (D34's `LineCarrier(Augment(…))`), on the wrist only.
- **Seen on the wire** (drive 24): *Pulse 70. Temperature 36.9°. Blood alcohol 0.00%. Calm 100. Asleep 3 h of the last day;
  you are short …*, 183 after a run, the other's *racing — somewhere over a hundred and fifty*; nothing of a body in any
  frame or card of a look at their watch; dead, a bare wrist. Each step shown to fail with its cause taken away.
- ⚠ **`look iffy's watch` is not said that way**: a possessive is one word to the query grammar. `look iffy:i:watch`
  (or a click) is, and is what the drive says.
- Stew on the glass and the watch steps of `controllers-are-io.dirty` were seen at the consolidation (W11).

**W11 — Drive, walk, docs.** The blocking drive end to end with step 25's restart; `e2e/tests/wearables-walk.spec.ts`
once; subsystem docs (new `docs/subsystems/footing.md` and `timepieces.md`; updates to textiles, embodiment, hazard,
ground, exertion, sleep, time, calendar, retail, instrumentation, aether-devices, race, slot); the soak drive file.
*Commit:* `docs(wearables): the drive record; footing and timepieces`.
🔶 **Consolidated 2026-12-26** (the docs, the soak drive, the fit's cost, the hoof's mixin; the whole blocking drive and
the walk are still to come). Decided on the way:
- **The fit was 2 to 8 times master's cost**, called for every layer of every part of every body on every heat reckoning. Now
  (median CPU µs of two runs each, a shipped biped in six pieces, after and master by turns on a shared box at load 4 to 11;
  the first three rows and the last two are two sittings, so read across and not down):

  | | before | after | master |
  |---|---|---|---|
  | `fitOn`, a shirt | 195 | 109 · 122 | 110 · 111 |
  | a coat | 346 | 116 · 103 | 109 · 104 |
  | a hat | 329 | 111 · 105 | 119 · 116 |
  | shoes over socks, asked alone | 652 | 205 · 210 | 84 · 102 |
  | shoes over socks, as the heat asks (the stack in hand) | 652 | 152 · 146 | 144 · 176 |
  | the warmth of the whole body (`bodyInsulation`) | 9 375 | 6 876 · 6 560 | 8 410 · 8 808 |

  A shoe asked about alone still costs twice master's, for a thing master did not read: what is inside it. No step asks that
  (`Footing` asks when what is on the foot changes, or a hazard lies there).
- **A born size is kept on the body with the `KindMeasures` it was drawn by**, which its species retires when it is told
  otherwise or goes; the body's own line, species and stated height are compared on the read. A species that leaves its
  height to its plan is drawn each time: nothing tells it when the plan's changes.
- **What a claim goes over is `Body.coverOf`**, kept per body and claim, neither of which changes; whether a body lacks a slot
  is `Body.closes`, asked only of a kind that `shapesBodies()` and only for what a body stands on.
- **`insulationAt` is as shipped**; `bodyInsulation` holds each piece against the body once a call and not once a part.
- **A person's body is had without asking their sex and age** (`Organism.getBody`), in every reader of it.
- **The pinch was stale after the foot changed** (`body-measure`, another species): it is keyed on the foot too now.
- **P21: the hoof is `HoovedMixin`** (`lib/ground/Hooved.ts`), on `Creature` outside `FootingMixin`, whose `tread`, `restFeet` and
  `isShod` it extends. P2 was weighed: nearly every creature answers `null` to `hoofKind()`, but which bodies are hooved is the
  species', and a person becomes a centaur, so no class is the hooved one. On `Horseshoe` or `Tariff` the horn of a bare hoof
  would have no owner, and a `Body` keeps no state. New substrate, one mixin: a move out of `Footing`, no new concern.
- **The soak drive** is `wearables.soak.dirty.wire.test.ts`: S2 first, then one month walked by three people at once (S1, S4, S5)
  with the watches wound beside them (S3), then S1's month in shoes. S4's boots start at a tenth of a sole, or it is 15 000 crossings.

- **Checked, on the code merged with front-page:** the server's typecheck and those of the six packs and `wire`; every unit test
  of the areas touched (1 411 files) and the six packs' own (96); 33 gates by name, green. Three test files were wrong and are
  fixed: a mocked species with half a surface, a snapshot of the fields a panel shows, and a fake `Date` the world's clock never
  reads. `isTimer`, `isStopwatch` and `isAlarm` had stated no gate (`lint:api-gates`).
- **Seen on the wire** (one world, kept, restarted once by the drive): the bar's staff on the glass, Stew with them; `wind` in
  `controllers-are-io` 1 to 4 (5 is red on master too); 2, 12, 17 and 18 in the launch world; 23 and 24 whole, with nothing of
  a body in any frame or card of a look at somebody else's smartwatch; and Dave's floor after a restart, each piece on it once.
- **`fitOn` is in 1.5 % of a 30 s profile** of a world catching up a day (it was 46 %), `bodyInsulation` in 11 to 18 %, and nothing
  else of ours in as much as 0.3 %; with the clock running as it does, neither reaches half of one per cent.

**Merge of master, 2026-12-26 (front-page, 82e7247ee0).** It brought the real clock (`WorldClockApi.wallNowMs`,
`testharness wall-advance`), the kept bar with a staged rail, five seats at the bar and none a player can take, accounts
that close, and the age question at sign-in. What it touches here: **steps 19, 20 and 22** (W9's: its precondition is met and
its twins can jump the wall clock; the three timing mixins read `wallNowMs` now); **step 12 and the bar half of 2** (Dave's
floor is in a room that keeps its things, so the bottle and the spill must come back from a restart once each, not twice);
**18** (the harness's sign-in). `lint:mass` is 182: 185 less our one and master's two, measured.

## Review rework — fewer mixins (owner, 2026-12-27: *"I think you're right about your recommendations"*)

Five new mixins become three. No player-visible change; every approved line stays word for word.

- **R1 — `HoovedMixin` goes.** Nearly every creature answered `null` (P2). Horn and callus are one idea, a natural sole
  that walking changes (skin grows, horn wears), so `FootingMixin` holds one natural-sole rule; nailing on, loosening
  and throwing a shoe belong to the shoe; what kind of hoof a body has is its `Body`'s read.
- **R2 — `TimerMixin` and `AlarmMixin` become one mixin for something that goes off.** It stores what is due, waits,
  tells, keeps what nobody was there to hear, and catches up after a restart. Its host answers two questions: what can
  you keep, and how do you tell. The calendar's pings and reminders use the same waiting code. `StopwatchMixin` stays.
- **R3 — It knows nothing of apps** (owner: a mixin built for an App should give an NPC the same capability with no
  phone). A unit test composes it onto a bare agent. No NPC gets it in play: that is the owner's to design.
- **R4 — Small folds:** "The dial reads …" is said once, by the movement; the smartwatch and the phone share their
  battery and signal handling.

- **R5 — The calendar lives in the app** (owner, 2026-12-27: *"yeah the calendar should live in the app"*).
  `CalendarMixin` leaves `Avatar` for `CalendarApp`; its entries, follows and snoozes are kept with the app, and
  uninstalling forgets them.

- **R6 — A verb comes from what does it** (owner, 2026-12-27: *"unless you're saying they're using their own internal
  sense of time … it feels wrong to me"*): `stopwatch` and `alarm` leave `Avatar` for the Clock app and the things that
  keep time; `timer` stays the person's as well, for the count in their head.

- **R7 — The law does not know what a shoe is** (owner, 2026-12-27: *"definitely do the house rules part"*). A house
  rule's subject (`footwear`, `upkeep`, `staffWash`) is declared by the mixin that can judge it, as settings and
  commands are; law code keeps only what is the law's: who made the rule, where it reaches, which one stands. A pack
  adds a subject with no kernel change. The same defect in the Compact's other clauses is scoped separately.

- **R8 — Keeping your own time and being wound are two things** (owner, 2026-12-27: *"yeah do the split in this MR"*).
  `MechanicalMovementMixin` splits in two: one mixin keeps its own time and so goes wrong (`adjust`, the drift), one runs
  down until it is wound (`wind`, the spring or the weight, how long it runs authored on the row). A battery watch is the
  first with a battery; a tower clock is both; the smartwatch is neither, because it copies the true time. The movement
  kind rows stop naming a case. Tests build a battery watch and a tower clock; no row ships either.

- **R9 — Nothing spawns a hazard** (owner, 2026-12-27: *"we don't have any way to say spawn traps in some extent of the
  game according to some protocol and you shouldn't be trying to invent one in this MR"*). D16's seeded schedule
  (`presence: { every, share }`) is deleted, with Dave's bottle and spill and the commons' spill. What stays is read off
  the floor: `whenGround: wet | frozen`. Dave's floor starts clean. This overrides D16, D24 and W7 where they differ.

- **R10 — A build proves its system in the testbed** (owner, 2026-12-27: *"we gave you a whole testharness … I'd rather keep
  content for the alpha to builds that are about alpha content"*). No document asked for hazards in the launch world; the
  requirements invented it, and called Market Street cobbled without reading it. `eternal-city`, `saxonberg` and the bar
  room are as on master. No launch place lists a hazard; the testbed's yard does. Launch content changes only where a
  content document already says so. Market Street probably needs a stone floor: a content decision, not made here.
  Overrides D24 and W7.

Counting in your head stays its own activity (it takes your attention). `/finalize`'s drive re-runs the hoof, watch,
clock and calendar steps (13–15, 19–22, and `public-calendar.dirty`'s 4 and 5).

**Built, 2026-12-27.** What it came to, and what was decided on the way:

- **R1.** `NaturalSole` in `Footing.ts`: skin rests at 0 and grows, horn rests at 100 and wears, one `restFeet` line
  brings either back; the two reserve keys stay. `hoofKind` and `whichFoot` are `Body`'s; which foot wants a piece and
  putting it there are `Attired`'s (`bareFootSites`, `footSlotFor`, `reseat`), said of any body's feet; coming off is
  the horseshoe's (`Horseshoe.throwFrom`); `Footing` gains `goLame` and `tendFeet`. `Wearable` was weighed for the
  seam and got nothing: for every wearable but one the answer would have been *no* (P2).
- **R2.** `RemindingMixin` (`lib/time/Reminding.ts`) and the value `Waits` it shares with the calendar. ⭐ The three
  refusals keep their words: `MixinRefusals` takes a sentence per verb, and a slot validator says the same one of a
  clock of the other kind. Two alarms owed to somebody away are told in the order they came due, not the order they were
  set. `StopwatchMixin` stays: it goes off for nothing.
- **R3.** `lib/time/__tests__/Reminding.test.ts`, a porter; `lib/calendar/__tests__/Calendar.test.ts`, a diary.
- **R4.** The dial's line is the movement's. `Battery.drawnBy` / `settleNow`, `Augment`'s `grants`, and a carrier that
  is what tunes its bearer. Left apart: how each decides whether it works (hand or wrist, on or off, packed, whose), and
  the once-a-second memo, which on a phone is keyed by where it is carried.
- **R5.** A person's calendar is found by `getHostedApp`, never by name. The line's fork slice carries an app's own
  (`ForkableMixin` on the app), so a shade still follows what its body did. `suture`'s line already claimed a date only
  when one was written, and `operate`'s claims none, so no words were wanted.
- **R7.** `NormSubject<T>` (`lib/governance/NormSubject.ts`): a word, what may be written under it, what silence means.
  P1: genuinely new; settings and commands are collected off a live host's class, and a law has no host to walk. So a
  subject is an exported constant beside its judge (`UPKEEP` in `Soilable`, `FOOTWEAR` and `STAFF_WASH` in `Hygiene`)
  and `SourceTreeApi.declared(kind)` finds it in the source, as a pack's mixin names are found, then loads it. It knows
  nothing of law or norms, so the Compact's clauses may use it. `Commons` keeps `upkeep()` (the restroom's default) and
  one `rule(subject)`; `footwear()` and `staffWash()` are gone. ⭐ Changed: a bad value or an unknown subject used to
  drop the whole house-rules document; now it is said once and only that subject is lost. A value may be looked up
  (`read` may be async), for a subject whose value names a row (food and drink's `setting`).

- **R8.** `ClockDriftingMixin` and `WindableMixin` (`lib/time/`); `MechanicalMovementMixin` is gone. "Drifting" alone was
  the river's and the mine's word. The seam is one method both declare, `secondsRun()`: a running total, not *how much of
  this stretch*, so whoever is read first changes nothing and winding need not tell the clock. `Windable` is composed
  outside; `lint:mixin-order` holds it. ⭐ One edge differs: setting the hands of a watch that ran down unseen used to
  start it again on the spring it had when last read; now it stays stopped until it is wound, as the law says. `setAt`,
  which nothing read, went. Reserve key `mainspring` is `winding`.

- **R11 — The owner's lines, and `remove`** (approved 2026-12-27; requirements § The remaining lines). A thrown shoe is a
  fact the body keeps (`thrownFrom`), told by the shoe as it comes off; a bare hoof beside shod ones proves nothing. The
  numb feet are told on the change, since the ice wounds them again every so many metres. The worn-through sole is said
  of the pair, or of one of its soles: a pair has no left. `remove`'s second word was a free string, so `remove canvas shoes` took the canvas off in the
  manner of `shoes`; `carefully` is now a view of its own (the `draught` precedent), and the binder is untouched. ⛔ Not
  done: binding a two-word name unquoted. The rule is every verb's (`lint:greedy-object`, 353 views).

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| sizes | `buy`, `wear`, `look` | shipped | chart document; `sizes:` on the testbed counter | the plan row's `sizeChart` path, on first fit read | `buy`'s size arg ⚑G1 |
| foot measure | `measure figure` | the measure book (shipped) | `footM` in the book | shipped | shipped |
| shoemaking | `cut`, `sew` | cutting tool; the last and awl's `patterns:` | two recipe rows | recipes by the kit's cited paths | `--pattern` is a string resolved by the kit — an unknown word is `unknown-pattern` (shipped reason) |
| commission | `order`, `menu` | Marrow's tariff in her room | `services: { boots: commission, shoes: commission }`, `makes:` | the tariff row; recipe by cited path | `order`'s shipped args |
| footing | — (on its own) | — | hazard rows in a place's `props:` | staged with the place | — |
| glass | `drop` | shipped | glass's and terracotta's `brokenTemplate` → `Shards` rows | at the break | — |
| shoeing | `order`, `forge`, `fit` | Garrick's tariff; forge and anvil; the horseshoe in hand | tariff row, recipe row, horseshoe rows | cited paths | `fit`'s `whole` must admit `FootingMixin` — ⚠ the fail-closed link |
| `wind`, `adjust` | the two views | `WindableMixin` / `ClockDriftingMixin` `.commandContributions` — ⚠ a subclass with its own static shadows a base class's (the `SewingTool` note); mixins union, so the contribution must stay on the **mixin** | timepiece rows | shipped | `requires: [affords]` (shipped) |
| wrist | `wear --left` | shipped | slots on the plan; `slotClaims` on watch rows | plan | `wear`'s `requires: WearableMixin` — a watch class must compose it |
| Clock | `timer`, `stopwatch`, `alarm` | ⚠ the three views must reach a person with **no** Clock (to count, and to be told they have nothing) — contributed `self` by `Character`; the app adds nothing but its state | app row, listing, `installedApps` in `PrimaryAvatar.yaml` | restore re-hosts | `<span>` parsed by `WorldClockApi.durationSeconds`' grammar; a required arg with no default fails closed and silent — bare forms are separate rules |
| things that time | same verbs | found by the controller among what the person holds, wears or reaches | testbed rows | staged | — |
| reminders | `calendar add --remind`, `calendar snooze` | Calendar app (shipped) | entry fields | `Avatar.onCreate` re-arm | option value is a span |
| body readings | `measure pulse|calm|body`, `analyze pulse` | innate verbs; the instrument is the worn smartwatch (capability `vitals`) | three rows under `PC/idea/reading/self/` | the catalogue's self-warm | `scope: [self]` for `calm`/`body`; `[subject, self]` for `pulse` |
| footwear norm | — | — | a provision in a `law` document | `LawCatalogue.normAt` | — |
| staging | `testharness …` | test world only | — | — | each new subcommand's args have defaults or are required with a reason |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| two players, different heights, different shoe sizes | W1, W2 |
| every people starts in clothes that fit; the bar's staff too | W2 (D6a), proved again in W5 |
| a shop lists sizes; buy your own; a wrong size said in words | W2 (⚑G1) |
| a shoe made to a foot, by the cobbler or by hand | W3 |
| a horse throws a shoe, goes lame, is shod; iron slips on wet stone | W4 (grip), W6 |
| a centaur or satyr shod by the farrier | W6 |
| tight shoes blister; socks take up a loose shoe | W2, W5 |
| running in loose boots over a wet cobble at night can trip; careful by day does not | W4 |
| glass left by one cuts another; the record names the leaver | W4 |
| bare feet feel ice, collect filth, grip boards; calluses and scales take gravel | W4, W5 |
| the lounge never trips anyone | W4 (default none), W7 |
| timer, stopwatch, alarm, reminders; speaker wakes the room, the tap its wearer | W9 (⚑G2) |
| a wristwatch worn, read, wound, set, drifting; a smartwatch shows its wearer only | W8, W10 |
| all of it survives a restart | every wave's persisted fields; W11 step 25 |

Nothing is unmapped. G1 and G2 are ruled.

## Test & gate strategy

**Unit tests** (colocated; anything touching the wired runtime imports `test-bootstrap`): `Inheritance` (mean,
variance, heritability by arithmetic over 10 000 seeded keys; determinism); the chart-equals-plan invariant; `fitOn`
by foot with and without socks; `gripAgainst` pairs; `stepClears` across each input, holding the others fixed — the
proof that no draw exists is that the same inputs give the same answer 1 000 times; `presentAt` over a season;
`tread` accrual and the callus half-life by arithmetic; `Horseshoe.loosen` to the throw; `rateNow` per term and a
month's drift by arithmetic; timer/alarm re-arm from stored deadlines with a past deadline; `wakesTo` with `felt`;
reminder arming; the one-shot trap's avoidance unchanged.

**Blocking drive** (`packages/wire/tests/wearables.dirty.wire.test.ts`) — the exit criterion:

| step | pace | staged twin / tool |
|---|---|---|
| 1, 3, 4, 4a, 5, 6, 9, 12, 13 | instant | — (players; step 3 uses the shipped light pin for night) |
| 2 | instant | `testharness body measure` reads; two Extra copies in the testbed |
| 4b | short | fresh enrolments, a halfling and a troll; a walked loop |
| 7 | short | twin: `testharness body measure` small foot + a walked loop; the blister by distance, not time |
| 8 | short | twin: `testharness clock advance 1d` between order and return |
| 10, 11 | instant | weather pin (wet), light pin (dark), `testharness garment … <size>` |
| 14 | instant | weather pin (frost), the testbed's mire and boards |
| 15 | instant | `testharness reserve callus` |
| 16 | instant | `testharness species` (shipped) to a dragonborn |
| 17 | short | `testharness afflict`/BAC staging (shipped), light pin; the lounge and Market Street |
| 17a | short | `testharness` sets the mare's shoe seat low (via `eval` on the testbed, the wire harness's shipped seam); weather pin |
| 17b, 17c | instant | staged stock at the forge; `testharness species` for the hooved bodies |
| 18 | instant | the testbed house rule |
| 19, 20, 22 | short | twin: front-page's `testharness wall-advance` instead of four real minutes |
| 21 | short | `testharness clock advance` to the alarm; a second sleeper |
| 23 | short | `testharness clock advance 1d`; the air pin for warmth |
| 24 | instant | a run on the testbed lane |
| 25 | short | the harness restart |

Every checkpoint is made to fail once on purpose before it is trusted (B2). **A state nothing could stage, and the
tool this build owes for it:** a body's measurements (`body measure`), a hazard at a spot (`hazard`), a garment in
a band (`garment`). Everything else rides shipped pins.

**Soak drive** (`packages/wire/tests/wearables.soak.wire.test.ts`, the soak lane, after merge): S1 calluses over a
month, S2 a season of hazards on the yard, S5 hoof and shoe wear over a month, S3 a watch's month of drift, S4 a
sole walked through. Each outcome is also proved by arithmetic in a unit test above; none is in the blocking drive.

**Walk:** `e2e/tests/wearables-walk.spec.ts`, once, at code-complete.

The full suite runs once, at `/finalize` (`tools/suite`), never at code-complete.

## Risks & opens

1. **The gaps are ruled** (above). A new one found mid-build is returned to the owner, not picked.
2. **Every crossing now does more.** `tread` and the step run on every own-power crossing of every body, NPCs
   included. Bound: O(layers at the feet + hazards in the place). Measure a crowded-room crossing before and after
   in W4 (the crowded-rooms bench); a regression over the noise floor is a stop.
3. **Mass follows stature (D4)** touches every mass reader. If the felt-cost pins or `species.dirty.wire` move for
   an average body, the scale is wrong and is cut back to the fit read alone, recorded.
4. **`sherds` becoming a hazard** changes potteries: a barefoot potter is cut on her own floor. Intended; the
   census step confirms shod NPCs are untouched.
5. **Module slots (D23)** is a change to the body-plan expander. If it cannot be done without a `lint:anatomy`
   rise, the fallback (hoof slots on the plans) is a P2 question for the owner — stop and ask.
6. **`fit` on a body** depends on how `FitController` dispatches today (not read in full at plan time).
7. **`lint:characterization`'s producer ceiling** (D24). Routing through `Commons` is the plan; a rise is the
   owner's.
8. **Front-page.** W9 is sequenced behind it; a long delay leaves the build at W8 + W10 with W9 open. Not stubbed.
9. **Culture-language** edits `Cast.ts`; W1 stays out of it. Its no-degree gate holds: nothing here reads a
   person's culture.
10. **`chattel`'s reset rule vs the shop's kept commissions** (P6) — checked at W3.
11. **Extras spawned outside a place's `cast:`** share one size until their minter stamps a line (D3).
12. **The `content` reset at deploy** must be on the MR.

## Deferred seams

- Real parents → [lineage-slate](../slates/society/lineage-slate.md): `Organism.bodyHeritage()` and
  `Palate.heritage()`, to be filled from one parent record.
- Earbuds as an alert mode, and modes for messages → [aether-devices-slate](../slates/engine/aether-devices-slate.md):
  `LineCarrier.alerts` is the attach point.
- The reference chain, local time, the clockmaker's trade and its Discipline → [horology-slate](../slates/engine/horology-slate.md):
  the movement kind rows and `rateNow`'s terms are what a regulator corrects.
- Hoof trimming as its own act, tack, the horse trade → horsemanship-slate: `horn` and the hoof slot.
- A culture's barefoot practice read from the person → culture-slate: the `footwear` norm is the place's half.
- Sock and foot washing → laundry-slate.
- A born line for spawned animals (D3) → the spawn sweep's owner; one stamp.
- A service a pack brings without a kernel switch arm → api-normalization-slate Part 8.

## Critical files

Read first, in this order:

1. `docs/requirements/wearables-requirements.md`, `docs/slates/engine/wearables-slate.md`
2. `S/lib/slot/Wearable.ts` (fit), `S/platform/idea/cmd/inventory/wearing/EquipControllerBase.ts`
3. `S/lib/species/{Organism,Physiology,Species,BodyModule,Body}.ts`, `S/lib/creature/Creature.ts`,
   `S/lib/stuff/Template.ts` (`_stageEntries`)
4. `S/lib/hazard/{Hazard,HazardDelivery}.ts`, `S/lib/spatial/Mobile.ts` (`crossExit`),
   `S/platform/idea/api/LocomotionLogic.ts` (`go`, `engageAround`), `S/lib/ground/Floor.ts`
5. `S/lib/material/{Solidity,Integrity}.ts`, `S/lib/exertion/Exerting.ts`, `S/lib/metabolism/Metabolic.ts`
6. `S/lib/retail/{Stock,HeldGoods}.ts`, `S/platform/thing/Tariff.ts`, `C/trade-tailoring/src/thing/*.ts`,
   `C/trade-smithing/src/idea/cmd/crafting/ForgeController.ts`
7. `S/lib/time/{Timekeeping,MechanicalMovement}.ts`, `S/platform/thing/Watch.ts`,
   `TF/src/city/university-avenue/`
8. `S/lib/calendar/*.ts`, `S/lib/augmentation/{AetherHost,AetherHosted,HasLine,LineCarrier}.ts`,
   `S/platform/idea/{App,CalendarApp}.ts`, `S/platform/thing/Phone.ts`, `S/lib/supply/Battery.ts`
9. `S/lib/sleep/SleepHabit.ts`, `S/lib/message/Sensor.ts`, `S/lib/instrument/Reading.ts`,
   `S/platform/idea/reading/TimeReading.ts`
10. `S/platform/idea/catalogue/LawCatalogue.ts`, `S/lib/cleanliness/Commons.ts`, `S/lib/narrative/Beat.ts`
11. `TF/content/world/testbed/` and `TF/content/world/terminus/city/{mayfield-row/cobbler,general-store,university-avenue}/`
12. The subsystem docs named in the requirements' cross-references, and `docs/review-questions.md`

## Drive record

**First run, 2026-12-26 22:33 to 01:22** (fresh database, one world): `the-exchange` 9 of 9, step 15 with it; `one-clock` 11;
then both drive files, 44 of 52 tests, **24 of 30 requirement steps** (2 h 26 for the two files). Red: 2, 9, 17c, 23, 24, and 25 for sizes, hooves and watches.
In 2, 9 the drive was wrong (a waiting customer off eating; somebody else's shoes on the shop floor); 17c, 23 and 24 met a
world that did not answer.

**Second run, 01:32 to 03:00** (the same world, its eighth and ninth boot; the drive reshaped to one restart): every step but 13, 17c, 23
and 25. In 13, 17c, 23 the drive was wrong; 25's restart outran its limit. Not a record.

What it cost, and what was done about it:
- **Seven restarts were most of the drive** (10 to 22 minutes each); there is one now, at the end, and each step leaves its own check
  for it. Two waits of a game day are one, and night falls inside it.
- **A restart puts another par on every counter in the world** (#405, `Stock.onCreate`, as on master): eight boots took the
  greengrocer from 144 cranberries to 1 152 and a boot from 5 minutes to over 30, since a good put on a counter is told of every other
  there. Nothing of this build's grows but by that rule: 402 and 160 pieces on the two testbed counters, of 22 926.
- **A jump of the clock drains its schedule in one go**, nothing else answered meanwhile: the fire tick, each 30 game seconds, in every
  place somebody is in, reads the heat of everything lying there. The drive sends its people home when they are done.

### The record: 30 of 30 steps, on two runs of one world

**The record run, 2026-12-27 03:18 to 04:05** (a database reset for it; 47 minutes with the boot and one restart): `-t 'wearables
(2|12|17|18)'` of `agent-rows-content.dirty` (that file's own restart is another build's), 9 of 9, then the whole of `wearables.dirty`,
42 of 46 tests. **The re-run, 04:06 to 04:30**, of what was red, on the same world with a second restart. Every red was the drive's
own: a `wear` typed before the hands were free of a `remove`; Ottilie looked for by a word when she was off shift.

| step | record run | re-run |
|---|---|---|
| 1 · 2 · 3 · 4 · 4a · 4b · 5 · 6 · 7 · 8 · 9 | green | 1, 2, 3 (at night) again; 8, but for its rack (below) |
| 10 · 11 · 12 · 13 · 14 · 15 · 16 | green | |
| 17 · 17a · 17b · 17c · 18 | green | |
| 19 · 20 · 21 · 22 | green | |
| 23 | worn, read, wound, set; the rest **red** | green: the drift in warm air, run down and wound |
| 24 | green | green |
| 25 | green for the pair on the rack, the glass and whose it is, calluses, hooves and shoes, timers and alarms; **red** for sizes and watches | green for sizes and the worn shoes, and for the watch |

**Green in the record run: 28 of 30. Green after the re-run: 30 of 30.** 14's quieter `sneak` is a unit test: nothing in the game reads
how loud a step is. 18's two beats are read through the holder's regard, which is all that keeps them.

**The two pairs on the rack in the re-run** were two orders: two holdings, two owners, a day and three quarters apart, the first left
there by the record run for its restart. Nothing is handed over twice: the holding goes before the piece moves, in one unbroken act,
and unit tests hold two hands on one customer and an owner in and out of the door (`handsover.test`). The drive follows its own pair by id.

**Found after the re-run, and fixed:** *You put on a wristwatch, on your left wrist. It is tight on you.*, to a wearer of 1.95 m: `look`
asked whether a piece covers any part of a body before it spoke of its fit, and `wear` did not. `Wearable.fitPhrase` asks it now, for
both; step 23's wearer is somebody big. Seen on the wire on the fixed code, with the two rates of the watch in cool air and in warm.
Step 8 is green in the record run, and unit tests pin one
hand-over an order. Three later tries of it, with the drive following its pair by id, were on a worn world and a box at load 16:
timeouts, leftovers and a cobbler gone hungry, and nothing new.

### The walk

`e2e/tests/wearables-walk.spec.ts` against the production client on the record's world, 23 stations, green; `the-exchange-walk` green.
Its first two tries were the walk's own to fix (a sign-in asked twice while the world caught up made two people of one name; hands
still busy). What a newcomer meets, all of it shipped before this build:

- *You take off a pair of canvas shoes.* and then, for some seconds, *Your hands are busy with something else.*; `look me` calls it
  *Now: dressing step.*
- `remove canvas shoes` answers *You aren't wearing shoes.* to somebody who is: the second word is read as the manner. `drop canvas
  shoes` says to quote it.
- `look floor` on setts is headed *A featureless plain floor.*, the default floor's words.
- The Clock's lines stand under a blank one, as the calendar's do.

### The final record: 30 of 30, after the review (2026-12-27, 20:45 to 23:50)

The code as it will merge: `55febac1ac` and the commit this section came with. A database reset for it, one kept world, port 2031.
**Record run** (`-t 'wearables (2|12|17|18)'` of `agent-rows-content.dirty`, 8 of 8, 25 minutes with the boot, then the whole of
`wearables.dirty`, 36 of 47, 54 minutes with its restart). **Re-runs** of what was red, on the same world, restarted onto the fixed code.

| step | record run | re-run |
|---|---|---|
| 1 · 2 · 3 · 4 · 4a · 4b · 5 · 6 | green | 3 (at night) again |
| 7 | **red** (the drive: half a name still names a thing) | green |
| 8 | green | green |
| 9 · 10 · 11 · 12 · 13 · 14 · 15 · 16 · 17 · 18 | green | |
| 17a · 17b · 17c | **red** (nobody at the forge) | green |
| 19 · 20 · 21 | green; that nobody works another's Clock **red** (the drive had no watch to wind) | green |
| 22 | the reminder and the snooze green; the clinician's date **red** (the drive's `eval` may not call the app) | green, by a real `suture` |
| 23 | green | green |
| 24 | **red** (the drive: 1.1 minutes for 1) | green |
| 25 | green for sizes, the pair on the rack, the glass, calluses, the watch, timers and alarms; **red** for the hooves (17c had not got there) | green, the hooves with it |

**Green in the record run: 22 of 30 (19, 22 and 25 red in part). After the re-runs: 30 of 30.** As before, 14's quieter `sneak` is a unit test, and 18's beats
are read through the holder's regard.

**The game's own, found and fixed:** a horseshoe let go of by a *hand* told the feet a shoe had come off, and the feet's gate threw:
`drop horseshoe` and `fit` of one held in the hand answered *Something went wrong there.* `Horseshoe.onSlotReleased` speaks of a hoof
only (`horseshoe.test`, red without it). **Added** (owner, 2026-12-27): *They'd have to order it themselves.*, for another person's
hooves; `Attired.mayBeFittedBy` answers which reason.

**The drive's own:** a farrier who has lived through a night's jump in a testbed with no restroom and no food sees to himself all day,
so he is `cared` for (fed, rested, relieved) before his work is asked of him. Awake, fed and relieved, he lights his fire and works.

**The other files**, on the same world: `the-exchange` 9 of 9 · `public-calendar.dirty` 5 of 5 (5 in a re-run: the shade's lists read
off the app) · `injury` 12 of 12 · `clinical-medicine.dirty` 11 of 11 (it left a question open and named a verb that is gone) ·
`repair.dirty` 7, 8 and off shift · `controllers-are-io.dirty` 1 to 4 and 12e, with 5 red as on master.

**Seen, and not this build's** (for issues): `drop "canvas hats"` drops the canvas shoes, since a name half of which matches is a
fallback for every verb (`GrammarApi.TIER_PARTIAL`, as on master); a draft animal that dies of thirst is saved dying and dies again
each time it is made; somebody whose place has no restroom in reach stops working once they need one.

**The walk**, on the production client against the same world: `wearables-walk` 24 of 24 stations, every screenshot looked at, one more
than before (the Calendar uninstalled takes what was written in it: *The show* is gone when it is installed again); then
`the-exchange-walk`, green. One try between was red by its own fault: it looked at a friend who had not yet said their name. What reads
oddly is shipped: *It is soaked through.* of yourself in the mirror, a blank line above the Clock's and the Calendar's words, and
*A featureless plain floor.* over granite setts. A wristwatch nobody has set reads 00:00.

**Not in the run:** the mare had died of thirst by its fourth restart and was saved dying, so her one saved row was deleted from this
worktree's test database before the hoof steps' last re-run; a fresh database cannot meet it.

