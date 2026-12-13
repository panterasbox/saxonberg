# The one clock — implementation plan

Executes [one-clock-requirements](../requirements/one-clock-requirements.md): the world clock drops from 12× to
**4.25×** and becomes the one clock for the world and for bodies. **Kind:** refactor/sweep with player-facing changes
(first aid inside `treat`, naps as `sleep --for`, the clock app in bare `calendar`). **Lead end:** kernel. Seeded by
[pace-slate](../slates/engine/pace-slate.md) §§ 5a, 5b, 6, 7 and its § *Reuse ledger for the plan*, and
[organism-sleep-slate](../slates/engine/organism-sleep-slate.md) § *A player's sleep at 4.25×*.

Paths below are relative to the repo root; `mud/` means `packages/server/src/mud/`, `platform-content/` means
`packages/content/platform/content/`.

## ⛔ Product gaps (for the owner) — read first

> **✅ RULED (owner, 2026-12-12): G1 (a), G2 (b); "Dave's is 24/7".** G1: pressure by hand works on your own bleed
> *before* it becomes a dying clock; once dying you are unconscious and only someone else can save you; a thirsty body
> drinks for itself until it is dying. G2: a business carries authored opening hours; **Dave's Bar is open around the
> clock**, so its clock-app line reads *"Dave's Bar is open around the clock."* (never a closing time); the testbed's
> `VENUE` row gets real hours so drive step 11 checks *"closes in about …"* there. G3–G6 stand as the plan settled
> them (the owner accepted the recommendations). Items below marked ⛔ blocked are unblocked by this ruling; the
> waves read them as decided. W6 gains the hours field (+~3 h, the plan's own risk line).

The requirements' surface is closed, and the plan does not decide anything a person perceives. The code survey found
six places where the surface rests on a fact that is not true of the shipped game, or is silent. **G1 and G2 block
the parts of W4 and W6 that are marked; everything else builds without them.**

| # | gap | what the survey found | what is blocked until a ruling |
|---|---|---|---|
| **G1** | **Self-aid while dying cannot happen.** The sheet says `treat` *"works on yourself while conscious"*; drive step 6 has a conscious bleeding player stop *their own dying clock*. | A dying body is **always unconscious**: `consciousnessRead()` returns `unconscious` whenever a dying record exists (`mud/lib/vitals/Vitals.ts` ~2824, mortality.md § *Dying is incapacitation*), and `treat`'s view carries `requiresConscious`. Bare-handed `treat` on a wound that is bleeding but not yet killing is refused today (`wrong-treatment`, *wanted: dressing*). The transcript's own self-aid case is labeled *(bleeding, conscious)* and has no *"no longer dying"* line. | W4 item 6 and drive step 6. The two readings: **(a)** pressure by hand also works on a bleed that is not yet a dying clock (self-aid happens before you pass out); **(b)** some dying bodies stay conscious (which causes, and for how much of the window). The same ruling decides whether a body dying of thirst can drink for itself (drive step 9 is driven with a second person pouring until then). |
| **G2** | **A business has no opening hours.** The requirements say they are *"already its data"* and the transcript reads *"Dave's Bar closes in about 40 minutes."* | No hours field exists on `mud/platform/idea/Business.ts` or anywhere else. The only time-of-day data is the roster (`rosterSlots`, `ShiftEntry { days, hours }`), and Dave's Bar's roster staffs it around the clock (`packages/content/saxonberg-lounge/content/world/lounge/idea/business.yaml`, comment: *"A bar that never closes"*). `Business.isClosed()` means *nobody is minding it*, not a time of day. | W6 item 4 (the place line) and that part of drive step 11. The readings: **(a)** derive open hours from the roster's coverage (Dave's Bar then never prints a closing line); **(b)** a new authored hours field on the business row (new author surface; Dave's Bar gets hours and stops being always open); **(c)** drop the place line from this build. |
| **G3** | **`sleep --for` standing up.** The transcript opens *"You lie down and close your eyes…"*. | Bare `sleep` is refused standing (*"Lie down first."*, row `reasons/sleep/sleep-standing`). The sheet does not say `--for` lies you down. | Nothing: W5 ships `--for` with the shipped posture rule (refused standing) and the transcript's line. A ruling that it lies you down is a small follow-on change in the same wave. |
| **G4** | **`treat wren` when nothing is killing Wren.** The transcript: *"Wren isn't in any danger you can stop right now."* | Two shipped refusals could be the one this replaces: `no-wound` (*"Wren has nothing to treat."*) and `wrong-treatment` (bare hands on a wound that wants a dressing). | Nothing: W4 words `no-wound` with the transcript's line and leaves `wrong-treatment` alone. |
| **G5** | **The breath stays on real seconds.** The goal says *"one clock … for every body"*. | Respiration runs every interval on **real** seconds by dividing the clock by the scale (the held breath, the urge, the tread, the anoxia dwell; `mud/lib/respiration/Respiration.ts` ~1562), and so do a rope's signal window, a charged thing's standby draw and a crossing's seconds. The surface names only the asphyxiation dying window. | Nothing: the plan changes the window (300 game seconds) and leaves the rest on real seconds; the census in time.md names each one. |
| **G6** | **The nap's wake line for a long nap.** *"You wake after twenty minutes, a little less tired."* | The surface gives the words for one length. | Nothing: W5 ships the line as written for every length, with the duration filled in. |

Three consequences of decided things that the owner should see before the build (not gaps; listed again in *Risks*):
the graded outcome no longer gates the three hand acts (R1); a body bled to its floor whose bleeding has stopped no
longer dies of it (R2); and the stored copy of the scale is retired (D5).

## Grounding

Verified this cycle by opening the files. Counts marked *census* came from a grep pass and are re-run in W0.

**The clock**
- `mud/api/worldclock.ts:126` `static readonly DEFAULT_SCALE = 12`. `getScale()`/`setScale()` forward to
  `mud/platform/idea/api/WorldClockLogic.ts`, which forwards to `mud/platform/idea/registry/WorldClockRegistry.ts`
  (`private scale = WorldClockApi.DEFAULT_SCALE`, l.168; `_resetForTesting` resets it to the constant, l.465).
- **The stored scale wins over the constant.** `WorldClockRegistry.boot()` (l.256) reads `WorldClockState.loadOrSeed()`
  and `restore`s `scale: state.scale`; `persist()` (l.643) writes `state.scale`. `mud/lib/time/WorldClockState.ts:39`
  has a second literal `scale = 12`. The collection is `world_state`, `reset: keep`
  (`packages/server/src/schema/world_state.yaml`). So a live world that stored 12 boots at 12 whatever the constant says.
- **Nothing in production calls `setScale`.** The only call sites outside tests are the Api, the logic and the registry
  themselves. `WorldClockApi` is off the eval sandbox (time.md). The stored scale has only ever held the default.
- `Document` loads and saves the `fieldMeta` persistent fields only (`mud/lib/persistence/Document.ts` l.23–39, l.94).
- `analyze time` is `mud/platform/idea/reading/TimeReading.ts`; it prints `scale: ${String(scale)}x`.
- **Seventeen production sites read the scale** to convert between game and real seconds, thirteen of them with the
  same inline guard `Number.isFinite(scale) && scale > 0 ? scale : 1`: `SchedulerRegistry.ts:598`,
  `cmd/inventory/cordage/PullController.ts:83`, `cmd/movement/LocomotionControllerBase.ts:182`,
  `lib/vitals/Vitals.ts:4926` and `:5557`, `lib/respiration/RespirationDrain.ts:42`, `lib/respiration/Respiration.ts:1529`
  and `:1570`, `lib/magic/Charged.ts:334`, `lib/spatial/Line.ts:481`, and in packs `transport/src/idea/FerryExit.ts:265`,
  `transport/src/idea/cmd/movement/JourneyStatusController.ts:44`, `arcana/src/lib/ManaPowered.ts:276`,
  `water/src/idea/ReachWarren.ts:511`, `trade-diving/src/behavior/tends.ts:44`; plus `TimeReading.ts:35` (prints it).
  `journey` computes `minutes / scale` inline and prints *"about N by the clock on the wall"*.
- Combat's beat is **real** time: `mud/platform/idea/api/CombatLogic.ts:1157` turns `combat.tickSeconds` (3) into ms
  and `mud/lib/combat/CombatSession.ts:308` runs it on `ScheduleApi.recurring`. `docs/subsystems/combat.md:45` says
  *"fixed game-time cadence"* — stale.

**The law and the text**
- `packages/content/compact-law/content/law/rules/world-clock.yaml`: provision 1.2 (l.31–34) states twelve times; its
  `state:` (l.35) says *"a code constant (WorldClockApi.DEFAULT_SCALE) and clock state, not a setting"*; l.5, l.16 and
  l.37 cite *Why 12×*.
- Player-facing text stating the rate: `packages/content/trade-ranching/content/trade/ranching/cmd/ranching/milk.yaml`
  help (l.8–10); `packages/content/trade-ranching/content/concepts/husbandry-clock.yaml` (summary and l.15); and three
  code strings saying *"per cent a game-year (a real month)"*: `mud/lib/banking/Terms.ts:128`,
  `mud/platform/idea/api/ContractLogic.ts:1149`, `mud/platform/idea/cmd/banking/reserve/ReserveDashboardController.ts:57`.
  The client has none (*census*).

**The dying clock**
- Windows (game seconds): `mud/platform/idea/Condition.ts` l.636–649 — default 180, exsanguination 120, electrocution
  90, vital organ 30; `mud/lib/thermal/Thermal.ts:318` 300; `mud/lib/metabolism/Metabolic.ts:327` 600;
  `mud/lib/respiration/Respiration.ts:177` 90 **real** seconds, multiplied by the scale and `coldWindowFactor()` at
  l.1529–1533.
- `Vitals.beginDying(cause, windowSec?, blame?)` (l.1862) keeps the first cause; `stabilize()` (l.1915) only drops the
  record. **Every driver re-opens the window on the next reconcile while its own threshold still holds**: the bleed
  floor checks `bloodVolume <= floor` alone (l.4757–4768); electrocution checks `heartRate <= floor` while any shock
  record was present at the top of the pass (l.4775–4788), and **nothing ever raises `heartRate` again**; thermal and
  metabolic re-open once their affliction's dwell is past lethal (`ThermalRegulation.ts` l.1445–1493, `Metabolic.ts`
  l.1443–1465); respiration once the anoxia dwell is past `ANOXIA_LETHAL_SEC` (l.1513–1535). So today `treat` on a
  body bled to its floor reports *stabilized* and the next read opens a fresh window (mortality.md § *Stabilization*:
  *"buys them time, not a life"*).
- `stabilize()` has two callers: `Vitals.remedyPlanFor` (l.5259, `treat`) and respiration's recovery when breathing
  again lifts `spo2` over the floor (l.1066–1068).
- **`treat` is graded and can fail.** `treatmentOutcome(band, quality)` (l.693) scores an untrained treater with bare
  hands (quality 0.5) at 1 → `failure` → `{ kind: 'lost' }`: no rescue.
- `treat`'s view: `platform-content/platform/cmd/medical/treat.yaml` (validators `requiresAnimate`,
  `requiresConscious`, `requiresEmbodied`; arg `target`; options `with`, `for`). Controller
  `mud/platform/idea/cmd/medical/TreatController.ts` words everything with **literals** (`stabilized`: *"You drag X
  back from the edge."*; `lost`: *"You can't hold X."*, no room line; `no-wound`: *"X has nothing to treat."*).
- `warm`/`cool`: views beside `treat.yaml`; `ElementTreatmentControllerBase` → `Vitals.elementPlanFor(by, element)`
  (l.5121), which relieves the matching wounds and afflictions and never calls `stabilize()`.
- `dose` → `Metabolic.dosePlanFor`. **No toxin path calls `beginDying`** (callers: decerebration, exsanguination,
  electrocution, hypo/hyperthermia, respiration, hunger/thirst, combat's blame stamp).
- `assess` (`mud/platform/idea/cmd/perception/AssessController.ts` l.137–152) prints game minutes from
  `getDyingRemainingSec()`. It reads `getCauseOfDeath()` (set only at death), so the cause never prints while dying.
  Unchanged by the requirements; noted in *Risks*.

**The body's rates**
- `METABOLIC_DEFAULTS` (`Metabolic.ts` l.205–330): `BASAL_SATIATION_PER_MIN 0.02`, `BASAL_HYDRATION_PER_MIN 0.03`
  (percent per game minute), `STARVATION_LETHAL_SEC 24 h`, `DEHYDRATION_LETHAL_SEC 8 h`. A liter of water yields 120
  hydration points and a liter of carbohydrate 60 satiation points (l.367–368); a portion is 0.4 L, so a plain meal is
  about 25 points. The felt bands are `mud/lib/exertion/Exerting.ts:462–465`: *hungry* under 25, *thirsty* under 30.
- At the shipped numbers eight game hours cost 9.6 satiation and 14.4 hydration: no band moves. metabolism.md § *Rates*
  records them as tuned so a player at 12× *"drinks about once every two sessions"*.
- `mud/lib/metabolism/__tests__/basal-pin.test.ts` pins the basal rates, the portion and both lethal dwells.
- Sleep pressure is already in honest game hours (sleep.md § *Sleep pressure*; the slate's table) and is not retuned.

**Sleep**
- View `platform-content/platform/cmd/posture/sleep.yaml`: no args, no options, validator `requiresConscious`.
  Controller `mud/platform/idea/cmd/posture/SleepController.ts` → `Vitals.fallAsleep()`; refusals through rows in
  `platform-content/reasons/sleep/`.
- **A timed sleep already exists for a body that did not choose it by rule.** `SleepRegulationMixin`
  (`mud/lib/sleep/SleepRegulation.ts`, composed on `Creature`): `sleepNextAtS` is persisted (`clock: 's'`),
  `setSleepNextAtS` arms `WorldClockApi.at`, `onRestored` re-arms, and `reconcileSleep` l.236–242 wakes a sleeper that
  does not sleep of itself once `boutOver()` (*"A chosen sleep with a bout — an NPC gone to bed — ends at the bout's
  end; a player's sleep has none"*). `beginBout()` (l.411) sets the end from the species' bout length.
  `Character.sleepsOfItself()` is false. A bout end already past is never re-armed; it waits for the body's next read
  (l.549–554).
- `wake()` clears the bout only for a self-sleeper (l.505–510), so a `Character` woken early keeps a stale
  `sleepNextAtS`.
- Duration options exist: `type: duration` parses through `GrammarApi.parseDuration` to **game seconds** and accepts
  `20m` and `1h30m` (`platform-content/platform/cmd/system/press.yaml` l.94–97 is the option precedent; `fire.yaml`
  l.56–62 the `min:` precedent; failure is the `bad-duration` row).

**The calendar**
- View `platform-content/platform/cmd/social/gathering/calendar.yaml`; controllers in
  `mud/platform/idea/cmd/social/gathering/calendar/` (`CalendarController` prints `'Your calendar:'` and one
  `entryLine` per entry, all literals; refusals already go through rows in `platform-content/reasons/calendar/`).
- `CalendarMixin` (`mud/lib/calendar/Calendar.ts`) is composed on `Avatar` only; the verb is afforded by
  `CalendarAppMixin.commandContributions` (`mud/lib/calendar/CalendarApp.ts`). Game entries hold `whenGameS`; wall
  entries hold real dates.
- `CelestialApi.nextSunrise(location, time?)`, `nextSunset(location, time?)` and `isDayAt(location, time?)` exist
  (`mud/api/celestial.ts` l.121, l.128); on a polar day or night the first two fall back to *now*.
- `EmploymentApi.businessAt(locationPath)` (`mud/api/employment.ts:236`) finds a place's business; the reference
  points from the business to its places (`operatingLocations`). No hours (G2).
- Success words by row have a shipped mechanism: `CommandController.sayRows(context, lines, lead?)`
  (`mud/lib/command/CommandController.ts:478`), used by the poll and court controllers.

**What you own**
- `platform-content/settings/economy/husbandry.yaml`: `husbandry.vigorTauSec 3801600` (44 game days), with the
  comment *"Calibrated against the 12x clock: stressed ~1 real day … dead ~1 real week"*; read in
  `mud/lib/husbandry/Growing.ts` l.2410–2421 (`vigor += (limiting − vigor) · min(dt/tau, 1)`, dead under
  `deathAt 0.12`). `packages/content/trade-farming/content/trade/farming/thing/plant/peace-lily.yaml` draws
  `0.08 L` a game day and its comment assumes a 1 L root zone; the pot it ships in
  (`.../thing/pot/starter.yaml`) holds `0.35 L`.
- Ranching's milking window is `windowDays: 0.6` on the udder rows (already per game day). No herdbook far-past
  guard remains (*census*).

**Tests** (*census*, re-run in W0)
- 48 unit test files call `_advanceForTesting(`; 42 of them pin `setScale(1)` (28) or `setScale(1000)` (14).
- **About 78 unit test files assume the default is 12**: 74 drive `_setNowProviderForTesting` with a local
  `SCALE = 12` or a literal `/ 12`; three `_advanceForTesting` files do the same (`Thermal.heatwork`,
  `Thermal.weather-coupling`, `ThermalRegulation.wake`); `Vitals.phenology` hard-codes a 12× real span; `WaterPlace`
  and trade-fishing `verbs` lean on the default implicitly.
- Two files assert the value: `mud/lib/time/__tests__/WorldClockApi.test.ts` and
  `WorldClockState.persistence.test.ts`.
- Wire: `advanceWorldClock(duration)` (`packages/wire/src/harness/world.ts:195`) takes game durations and is
  scale-free; 104 files call it. Twelve wire files do 12-based real waits (`nutrition-fitness`,
  `base-class-narrowing.dirty`, `controller-liquidity.dirty`, `fishing.dirty`, `maritime-space.dirty`,
  `hundredth.dirty`, `archive.dirty`, `trades-and-labor`, and the soak files `size-and-carrying`, `sugar`,
  `matter-model-overlaps`); 29 state 12× in comments. `POST /auth/test-clock` answers the clock and does not report
  the scale. `restartWorld()` exists (`world.ts:844`).
- Staging: `testharness pool` sets a reserve, `afflict` a condition, `body-wound` a wound; **nothing stages a dying
  body through its driver, a core temperature or a pot's moisture** (`/auth/test-stage` calls `set*`/`add*` on a
  thing).
- Testbed (`packages/wire/src/harness/scaffold.ts`): `HALL`, `SHOP`, `VENUE` (`/world/testbed/idea/venue`, staffed
  around the clock, a clerk on 08–18), `HEARTH`, `BASIN`, `CISTERN`, `BED`, `SLEEP.cot`. `lint:wire-content`
  (`packages/server/scripts/check-wire-content.ts`) counts wire files naming a real `/world/` or `/corpo/` path
  against a ceiling of 128.

## ⭐⭐ New substrate

| # | thing | kind | ledger row |
|---|---|---|---|
| N1 | `WorldClockApi.toRealSeconds(gameS)` and `toGameSeconds(realS)` | two statics on a shipped Api (and its logic) | *the scale* — **generalize**: the one conversion thirteen inline copies and `journey` already do |
| N2 | `Vitals.firstAidFor(cause)` and `Vitals.giveFirstAid(act, by)` | one `@hook` pair, four implementers (harm, respiration, thermal, metabolism) | *choosing the act for a crisis* — **generalize** `treat`'s diagnosis |
| N3 | `StabilizingAct` | a closed vocabulary type in `mud/platform/idea/Condition.ts` (`pressure · rescue-breathing · chest-compressions · warmth · cooling · water · food`) | *genuinely new* — searched `resolution`, `ElementTreatment`, `TRAUMA_BEHAVIOR`: a condition's `resolution` names what **heals** it; nothing names what **stops it getting worse** |
| N4 | `SleepRegulation.beginBout(lengthS?)` | one optional parameter on a shipped method | *timed sleep* — **generalize** the bout |
| N5 | reason rows: first aid (7), the nap (2), the day ahead (5) | content rows in `platform-content/reasons/` | reuse `sayRows` and the reason catalogue |
| N6 | `testharness body-dying <body> <cause>`, `testharness soil-moisture <pot> <fraction>` | two test-world subcommands | *genuinely new tooling* — no tool stages either state |
| N7 | `lint:clock-scale` | one gate (census, then ratchet) | pace-slate § 6 item 1, narrowed (D6) |

No new mixin, Api, class, registry, document kind, event or collection.

**P10–P13 per item.** N1: P10 n/a (no metadata); P11 no caller branches; P12 it **replaces** the inline arithmetic
at every site in W0, so it is the one call, not a synonym; P13 the clock's Api owns the clock's rate. N2: P10 n/a;
P11 the caller never asks which driver owns a cause — the hook chain answers; P12 `stabilize()` stays the one way a
dying record is dropped and `giveFirstAid` calls it; P13 Vitals' sentence is the body's state and its death seams.
N3: P10 an engine vocabulary each driver's code implements, so a type, not a document (P25: a body's crisis is not a
thing a person founds). N4: P12 the same method. N5: rows are documents already. N6, N7: tooling.

## ⭐⭐⭐ The surface, by kind

**Api statics**

| static | on | reason it is not P1/P12/P13 |
|---|---|---|
| `toRealSeconds(gameS: number): number` | `WorldClockApi` → `WorldClockLogic` | the rate is the clock's; replaces 13 inline copies |
| `toGameSeconds(realS: number): number` | same | the inverse, used by the three sites that scale real seconds up |

Both are pure reads of the scale (no guard: `setScale` already throws on a bad scale). ⚠ If `lint:lib-statics` or
`lint:thin-forwarder` counts them, do the caller audit the gate asks for — thirteen callers, each a real-time
conversion — never an `@internal` tag.

**Mixin methods**

| method | on | hosts | reason |
|---|---|---|---|
| `firstAidFor(cause: string): StabilizingAct \| null` `@hook` | `VitalsMixin`, overridden by `RespirationMixin`, `ThermalRegulationMixin`, `MetabolicMixin` | every body with vitals; every one of them can die of every cause its drivers own | each driver names the act for **its own** causes and chains `super` |
| `giveFirstAid(act: StabilizingAct, by: Stuff): boolean` `@hook` | same four | same | each driver changes **its own** state, then the base drops the record through `stabilize()`; returns whether the body is out of the window |
| `beginBout(lengthS?: number)` | `SleepRegulationMixin` | every `Creature` | a nap is a bout of a chosen length |

**Protocols:** none. **Value classes:** none. **Documents and catalogues:** reason rows only.

**Fields, per host**

| field | host | share that is empty |
|---|---|---|
| *(none added)* — the nap's length is read from the asleep condition's own `elapsed`, see D3 | | |
| **retired:** `WorldClockState.scale` | the clock's one row | — |

**Retired**
- `WorldClockState.scale` and its `fieldMeta` entry; the registry's `restore`/`persist` of it (D5).
- The thirteen inline `Number.isFinite(scale) && scale > 0 ? scale : 1` conversions.
- `RESPIRATION_DEFAULTS.DYING_WINDOW_SEC` as real seconds (it becomes game seconds; the `toGame` multiply goes).
- The graded gate on the three hand acts (R1).
- Every `SCALE = 12` and `/ 12` in tests; `setScale(1000)` in tests.

**The command layer** (the sheet decides which commands; this maps them)

| command | view | controller | change |
|---|---|---|---|
| `sleep [--for <duration>]` | `platform-content/platform/cmd/posture/sleep.yaml` | `SleepController` | option `for` (`type: duration`, `field: for`, `min: "1 minute"`); help gains the option. The controller passes the seconds to the body and says the row. |
| `treat <someone>` | `.../cmd/medical/treat.yaml` | `TreatController` | view unchanged. A new `TreatmentDone` kind `{ kind: 'first-aid', act }` is worded by row. |
| `warm` / `cool` | `.../cmd/medical/warm.yaml`, `cool.yaml` | `ElementTreatmentControllerBase` | views unchanged; the answer's facts say whether a dying clock stopped, and the dying case is worded by row. |
| `calendar` | `.../cmd/social/gathering/calendar.yaml` | `CalendarController` | view's help gains a sentence on the day ahead; the controller composes three reads and says rows. |
| `analyze time` | — | `TimeReading` | none (prints the live scale). |

Controllers stay IO: which act a crisis needs, whether it held, and when a nap ends are all decided on the body.

**Names checked:** `first-aid` (no verb, reason or mixin by that name); `nap-*` rows (none); `calendar-now`,
`calendar-sun`, `calendar-entries`, `calendar-entry-in`, `calendar-place` (none); `toRealSeconds` (no static by that
name on any Api); `lint:clock-scale` (`lint:clock-fields` exists and is about `fieldMeta.clock` — different gate,
adjacent name, kept distinct on purpose).

## ⭐⭐ A shared mechanism changed — its consumers

The mechanism is the **rate of the clock**. Everything that takes time reads it, so the census is by class, and the
drive touches each class at least once.

| class of consumer | count (*census*) | verdict at 4.25× | drive step |
|---|---|---|---|
| reconcile-on-read stocks in game time (metabolism, sleep, thermal, soil, growth, spoilage, maturation) | all | unchanged in game time; rates re-derived only where a comment or doc ties them to real time (W3) | 3, 12 |
| the dying windows | 5 drivers | new numbers (W3) | 4, 5, 7, 8, 9 |
| engaged acts with game-ms durations (`*_MS`, about 107: `FELL_MS`, `SMELT_MS`, `HEW_MS`, `KNEAD_MS`, …) through `SchedulerRegistry.elapsedFraction` | ~107 | **unchanged**; each takes 2.8× longer in real time, which is the one clock (R3). The four whose comments state a real-time intent are reworded: `Fellable.ts:46`, `SmeltingFurnace.ts:101`, `CharcoalPit.ts:48`, `glass.yaml:32` | 10 (a durative wait), and the existing trade drives |
| real-time readers of the scale (the breath, the line's signal, standby draw, crossings, the alarm, `journey`) | 17 sites | unchanged; all move to N1 (W0) | 7 (the breath), 2 |
| `WorldClockApi.at/after/every` schedules (the calendar ping, the sleep alarm, street lighting, the nightly sweeps) | all | unchanged (game deadlines) | 10, 13 |
| real-time systems (combat's beat, brain cadences, standing decay, drop grace, the archive) | — | unaffected | — |
| settings whose comment cites 12× (`expanse.watchGameHours`, `transport.defaultEdgeMinutes`, `ship.leak.*`, `renown.receptionWindowS`, `reserve` rates) | 5 files | values unchanged, comments reworded in game terms; `ship.leak.*` noted for playtest (a weekend is 10.6 game days now, not 24) | — |
| content comments citing real time (peace lily, forestry standards, hazel stool, fuel yard, whiskey aging, hollis-pal, bank counter) | ~17 | reworded in game days | — |
| tests | ~78 unit, 12 wire | made scale-free (W1) | the suite |

W0 writes this census, file by file, into time.md § *What runs on real seconds, and what was tuned at 12×*.

**Walks and row queries:** no class gains a mixin and no value moves off a row, so there is no walk or row-query
census (P20 n/a).

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** The quick act sits beside `treat`'s remedy plan and `elementPlanFor`; the nap
  beside the NPC's chosen bout (`NPC.seeToSleep` → `beginBout`); the day ahead beside `journey`'s wall-clock answer
  and the calendar ping; the conversion beside thirteen copies of itself.
- **C2 — unifying or adding a head.** N1 **replaces** every inline conversion in W0, and `lint:clock-scale` pins the
  readers of `getScale()` to the Api's own files plus `TimeReading`. The stored scale is deleted, not kept beside the
  constant. Survivors: `setScale(1)` in 28 test files (D1) — held by the gate's ceiling, falling. The reason-row
  family is one family (`ReasonCatalogue`); nothing joins a one-per-X family.
- **C3 — generic names.** `giveFirstAid` and `firstAidFor` say what they are. Nothing is named *state*, *record* or
  *activity*.
- **C4 — look-alikes.** A condition's `resolution` (what heals it) and a cause's `StabilizingAct` (what stops it
  getting worse) will look like siblings. Intended: they are the two halves of *stabilize fast, treat slow*, and
  mortality.md says so. `treat`'s generic *stabilized* path (graded, for a cause with no hand act) stays beside the
  first-aid path — see C5.
- **C5 — deliberate divergence.** (1) `treat` on a body dying of something hands cannot stop (cold, thirst) keeps
  its shipped graded path and words: the surface is silent there, and where it is silent the shipped behavior
  stands. (2) The breath stays on real seconds (G5). (3) `TreatController`'s other literals are not moved to rows:
  this build words only the lines it adds or changes.
- **C6 — fault lines** for api-normalization-slate Part 8: `Vitals.ts` is 5,600 lines and gains six members;
  `CombatLogic.beatsForSeconds` documents game seconds and divides by a real tick; `AssessController` reads the wrong
  cause accessor; `CelestialApi.nextSunrise` answers *now* on a polar day rather than nothing.

## Plan-level decisions

**D1 — Tests become scale-free before the scale moves; there is no new test seam.** The conversion statics (N1) are
the seam: `_advanceForTesting(WorldClockApi.toRealSeconds(gameS) * 1000)`, and a provider test's
`real += WorldClockApi.toRealSeconds(gameS) * 1000`. A dedicated game-time advance would be a second name for
`_advanceForTesting` (P12). Order: W1 converts every test **while the constant is still 12** (the suite stays green
by construction), W2 flips the constant in a commit that touches no test but the two that assert the value, which
change to read `WorldClockApi.DEFAULT_SCALE`. The owner's ruling binds the **default**: `_resetForTesting` keeps
resetting to the real scale and nothing sets a suite-wide test scale. `setScale(1000)` (14 files) is a separate fast
clock and is converted in W1; `setScale(1)` (28 files) makes real milliseconds equal game milliseconds for
engaged-act arithmetic through `SchedulerRegistry.elapsedFraction`, and stays under the gate's falling ceiling (D6).

**D2 — The body picks the act; each driver owns its causes.** `remedyPlanFor`, on a dying body with nothing offered
`--with` and nothing named `--for`, asks `firstAidFor(getDyingCause())`. A hand act (`pressure`,
`rescue-breathing`, `chest-compressions`) is given at once through `giveFirstAid`, ungraded (R1), and answers
`{ kind: 'first-aid', act }` when the body is out of the window afterward and the shipped `{ kind: 'lost' }` when it
is not. Any other answer (`warmth`, `cooling`, `water`, `food`, or `null`) falls through to the shipped path
unchanged. What each driver's `giveFirstAid` does, and what keeps its window from re-opening:

| cause | owner | act | the state change | the driver's re-entry rule after this build |
|---|---|---|---|---|
| `exsanguination` | Vitals | `pressure` | every bleeding wound that is not interior stops bleeding (`bleeding = false`, **not** dressed — it still wants a dressing or stitches) | the bleed floor opens the window only while **some wound is still bleeding** (R2). An interior bleed keeps draining, so the body is still dying and the answer is `lost`. |
| `electrocution` | Vitals | `chest-compressions` | `heartRate` back to its band's baseline; shock records whose circuit is no longer live are relieved | the floor check reads the shocks still present **after** the per-shock pass, so a relieved shock cannot re-open it; a live circuit drives the heart down again |
| `asphyxiation`, `strangulation` | Respiration | `rescue-breathing` | the anoxia affliction is relieved (its dwell starts over) and `spo2` is set just above its survivable floor | unchanged: a body still not exchanging air accrues the dwell again |
| `hypothermia` / `hyperthermia` | ThermalRegulation | `warmth` / `cooling` | none of its own — `elementPlanFor` already relieves the affliction, which restarts its three-hour dwell | unchanged |
| hunger, thirst (the effect names the cascade passes to `beginDying`) | Metabolic | `food` / `water` | none — intake already raised the reserve | unchanged; **and the cascade's own `current > 0` branch calls `stabilize()` when the dying cause is its effect**, so drinking stops the clock with no verb involved |
| `decerebration`, anything else | — | `null` | — | unchanged |

`elementPlanFor` calls `giveFirstAid('warmth' | 'cooling', by)` after its relief when `firstAidFor` names that
element. `dose`: no toxin opens a window, so there is nothing to wire; the hook is where a toxin driver would answer
(*Deferred seams*). **Words are rows** in `platform-content/reasons/medicine/`, keyed by act, each with a doer's row
and a room's row (below, W4). They live in the platform pack, not trade-medicine: `treat` is the kernel's innate
verb, a kernel class cannot cite a pack's row, and a copy of the game without trade-medicine must still word a
rescue. (The requirements' *Placement* names trade-medicine; this is the engineering correction, flagged in the
handoff.)

**D3 — A nap is a bout.** `SleepController` calls `fallAsleep()`, then `beginBout(forS)`. The shipped machinery does
the rest: `sleepNextAtS` is the persisted deadline, `WorldClockApi.at` the alarm, `reconcileSleep` the wake. Across a
**restart** the deadline is restored and re-armed (`onRestored`); one already past wakes the sleeper at the body's
first read. Across a **dropped connection** the alarm fires into a held body and the wake lands at the first read
after return. Across a **logout** the night takes over as shipped (`Character.sleepThroughAbsence` ends in
`wake('return')`), and the nap's line is not said. Two fixes ride along: `wake()` clears the bout for **every** body
(today a `Character` woken early keeps a stale deadline, and a later bare `sleep` would end at once), and the wake at
a bout's end says the nap row when the sleeper is a person whose bout was chosen with a length. The length in the
line is the asleep condition's accrued `elapsed` if the reconcile accrues it; if it does not, add one persisted field
`sleepBoutS` on `SleepRegulationMixin` (set by every `beginBout`, read only by this line) and record the P2 note:
every creature that sleeps in bouts sets it, one reader.

**D4 — One conversion, and the clock app composes reads.** N1 is the conversion for `journey`, the calendar and
every other site. `CalendarController` (bare, with no `--as`) reads: the date (`DefaultCalendar`), the next sun
change at the keeper's place (`CelestialApi.isDayAt` picks `nextSunset` or `nextSunrise`; a time not after now is a
polar day or night and the line is skipped), the keeper's upcoming entries (`getCalendar().upcoming`), and — once G2
is ruled — the place's hours. Each span is `toRealSeconds`, worded by one new `GrammarApi` static
`aboutSpan(realSeconds): string` (*"about 40 minutes"*, *"about 1 hour 25 minutes"*, *"about 9 hours"*: nearest five
minutes under three hours, nearest hour above, days past two) unless W6 finds a shipped formatter that already says
it. A wall entry's span is real already. The entry line keeps its `[id]`, which `calendar delete` needs.

**D5 — The scale is a constant, not stored state; the deploy does nothing.** `WorldClockState.scale` is deleted and
`boot()` restores the elapsed time at `WorldClockApi.DEFAULT_SCALE`. Reasons: nothing in production can change the
scale, so the stored copy mirrors a constant (P6); with it gone, a later change by the Compact is *a constant and a
law, nothing else* (lens 5, the requirements' words); and the alternative is a hand-run database edit at deploy that
fails silently if forgotten — the world would run at 12× under a law that says 4.25×. No migration code (P22): the
stale `scale` key in the live row is never read (`Document` loads `fieldMeta` fields only) and W2 verifies that a
save leaves the row loadable. `setScale` stays, for tests. The MR notes: *no deploy step; the live world's date is
kept and its rate changes at the restart.* If the owner prefers the stored scale, the fallback is one
`world_state` update run with the server stopped, written on the MR.

**D6 — The pace gate ships narrowed, as `lint:clock-scale`.** pace-slate § 6 item 1 wanted every duration to
declare one of four paces; § 5a retired two of them, so only one question is left: *is this on the world clock, or
on real seconds?* Everything is on the world clock unless it reads the scale to get off it, so the readers of the
scale **are** the census. The gate: (1) non-test `getScale()` appears only in the clock's own three files and
`TimeReading`; (2) the callers of `toRealSeconds`/`toGameSeconds` are a list in the gate with a ceiling (today's
count; a new real-time duration is a reviewed rise); (3) in tests, no `SCALE = 12`-shaped literal, and `setScale(`
outside the clock's own tests at a ceiling that may fall. The full file-by-file census of what was tuned at 12× ships
as prose in time.md, not as a gate.

**D7 — Honest rates.** Derived from physiology in game time, pinned by test, retuned by playtest.

| constant | was | is | derivation |
|---|---|---|---|
| `BASAL_SATIATION_PER_MIN` | 0.02 | **0.055** | three plain meals a game day (a 0.4 L portion ≈ 25 points) ≈ 79 points a day; eight hours cost 26, one meal |
| `BASAL_HYDRATION_PER_MIN` | 0.03 | **0.15** | about 1.8 L drunk a game day at 120 points a liter; eight hours cost 72 — from full, *thirsty* |
| `DEHYDRATION_LETHAL_SEC` | 8 h | **61 h** | a full bar empties in 11 h; death about three game days after the last drink |
| `STARVATION_LETHAL_SEC` | 24 h | **21 game days** | a full bar empties in 30 h; death by hunger takes weeks |
| `EXSANGUINATION_`, `ELECTROCUTION_DYING_WINDOW_SEC`, respiration's | 120, 90, 90 real | **300** game seconds | the requirements |
| `THERMAL_DEFAULTS.DYING_WINDOW_SEC` | 300 | **1800** | the requirements |
| `METABOLIC_DEFAULTS.DYING_WINDOW_SEC` | 600 | **3600** | the requirements |
| default (180), vital organ (30) | | unchanged | the surface is silent |
| `husbandry.vigorTauSec` | 3801600 | **172800** (two game days) | a peace lily in its 0.35 L pot is dry in about four game days and dead about three and a half later: it does not last a weekend away (§ 5b) |

`FLESH_*`, `MAX_RECOVERY_PER_MIN`, the sleep dials, `Handling.DECAY_PER_GAME_DAY`, `Improvable.REVERT_PER_GAME_DAY`,
`Turbary.SUBSIDE_M_PER_GAME_DAY`, the udder windows and every `daysToStage` are already per game day: values
unchanged, comments reworded. `basal-pin.test.ts` is updated to the new numbers and keeps its purpose (it now says
these were set by the one-clock build).

**D8 — Drive step 3 stands in neutral air (W7c; lens 1: the step tests the body's RATE, so it stands where nothing
else moves the rate).** The testbed's air is ~269–282 K; a wire body there spends its eight hours shivering, and its
core falls (dressed, ~306 K by hour 8) and the Q10 on the core slows the basal drain. A lit hearth is not the answer:
the W7c probe read **269.5 K by the shop's lit fire, the same as the unheated hall** — a hearth does not warm the air
a body reads (thermal.md: *indoors, trapped convection would warm the room's ambient — still a follow-on*). So the step
holds the testbed's air at 293 K (`testharness air-pin`, the shipped staging verb), lets the hall follow for two game
hours, stages the body, and releases the pin after. Rates and bands are unchanged; the check is unchanged (hungry AND
thirsty). Probed: at 293 K core 310 throughout, hungry and thirsty; at 280.5 K dressed, core 310, satiation 50 → 23.4
(1.6 under the band) and hydration 100 → 27.5 — the warm margin is thin but honest. The cold-body coupling (a
shivering body burns LESS: Q10 on an endotherm's core, and the shiver spend not visibly reaching satiation) is #317,
not fixed here.

**D9 — Water into a body dying of thirst is the rescue whoever pours it (W7c; lens 3a: the fiction cannot betray
itself — "You can't hold X." is a lie when the water saves X minutes later).** When `treat <b> --with <water>` pours
into a dying body whose driver's `firstAidFor` names `water`, and water went in, the answer is the fluid path's own
words for that body — `stabilized`, *"You drag X back from the edge."*, which a skilled pour already says — whatever
the grade. Never `lost`. The window itself still ends through the cascade as the water is absorbed (an immediate
`stabilize()` would re-open a fresh window on the next tick, the reserve still at zero), so `assess` may read *dying*
for a few game minutes after the line. No new words. `food` has no `treat --with` path (it is eaten), so only water
is wired.

**D10 — `| cap` on a presentation (W7c; lens 3a — a sentence starts with a capital; #307).** The filter capitalized
`String(v)`: a Stuff printed `[Stuff id]`, an `Mml` printed its markup escaped. Now an `Mml` fragment answers
`Mml.capitalized()` (the first letter of rendered TEXT, past any tags, taken at render beside the viewer so each
reader's name is capitalized) and a Stuff reads as `| item | cap`; a string is unchanged. W4's rows that open with a
person (`first-aid-saved-pressure`, the three `-seen` rows, `no-wound`) use `| item | cap`; the shipped `not-lying`,
`no-such-part`, `bound` print names now (pinned in `TreatController.test.ts`).

**D11 — One nursing credit (W7c; `lint:discipline-by-name` at 92 > 91).** W4's `creditFirstAid` was a second
`creditDeed` beside `treat`'s graded one. Both now reach one `creditNursing(by, difficulty, outcome?)` — an outcome
passed for a graded treatment, computed and floored at `partial` for first aid. Back to 91; the ceiling is unchanged.

**The /finalize audit (2026-12-13) — eight decisions, one batch.** An independent audit of the branch found the items
below; the lead decided each, and the limb that decided it is named.

**D12 — Pressure holds a bleed only while it is held (lens 1: the transcript says the bleeding "slows" and "the wound
still needs stitching").** `pressure` stamps each wound it stops with `Trauma.pressedUntil` (game seconds, persisted with
the record like `tetanyUntil`): now + `HARM_DEFAULTS.PRESSURE_HOLD_SEC`, **30 game minutes** (a playtest default — long
enough to fetch a dressing). The trauma arm ticks the held part of a gap shut, then — past the stamp, the wound still
undressed — re-opens it through the wound's own `reopen` (which re-arms the bleed only above the clot line) and ticks
the rest as it now is. A dressing clears the stamp. A body at its floor whose wound opens again is losing blood and
re-enters the window (honest). Before, bare hands were a permanent free bandage.

**D13 — The bleed floor keys on an ongoing loss, not on one flag (lens 1: a weeping burn drains the same blood).** R2
read only `bleeding`, so a body weeping plasma from a burn to 0 L never died. The floor now asks `isLosingBlood()`: an
undressed bleeding wound, or any condition whose signature drains `bloodVolume` while it is present (a burn's weep, a
caustic's, an authored row's). A loss that has stopped (pressed, dressed, clotted, a one-time over-draw) stays R2:
unconscious, `critical`, not dying.

**D14 — Only a rescue earns the first-aid deed (lens 6: who pays — a `lost` press cost nothing and paid a
`formidable` nursing deed, a farm).** The dying path credits `creditNursing` only when `giveFirstAid` answered true.
The G1 (a) press on a bleed that is not killing yet is a real stop and keeps its credit.

**D15 — Rescue breathing needs a breathable medium (lens 3a: the fiction cannot betray itself).** Under a liquid the
patient does not breathe, or in air with no breathable share left, `Respiration.giveFirstAid('rescue-breathing')`
changes nothing and answers false — the shipped `lost`. The read is the sync face of the exchange check: the one
medium read (`BiomeApi.mediumFor`) against the body's breathable set, then the air's breathable share.

**D16 — Only the viewer's own body is read un-held (lens 3a: the world cannot depend on who looked).** W7d dropped the
projection's hold for a self card, so every nested Stuff inside it (contents, worn things, a carried animal) was read
un-held too. Now the self projection first brings the viewer's own body current, un-held (`getConditions` +
`bodyState` — the read `score` makes), then projects inside the hold like every other card. Unit test: a body read
inside your own card stays banked.

**D17 — An opening window that covers nothing is refused (lens 2: an author's mistake is loud, not silent).**
`hours: [h, h]` and a start at or past the day's end throw, as `setCharter` does. The season-across-the-horizon limit
is a one-line comment; no behavior change.

**D18 — `WorldClockApi.setScale` is test code only (lens 5: the scale is a constant and a law, nothing else).** It
calls `SecurityApi.assertTestOnly('setScale')` like the clock's other test seams; every caller is a test or a
`__tests__` fixture (`lint:clock-scale` and a grep agree).

**D19 — The sky decides which sun change is next, and each has its own row (P5/P4).** `CelestialApi.nextSunChange
(location, time?)` → `{ which, atS, inS } | null` (null on a polar day or night; `inS` added so the span is the sky's, not controller arithmetic — `lint:controller-decisions`) forwards to its logic like its neighbors;
`CalendarController` only words it, through `calendar-sunset` / `calendar-sunrise` (replacing `calendar-sun`). And
`Metabolic.giveFirstAid` narrows its reserves with `MixinApi.isReserved`, not a structural cast.

## ⭐⭐ Host placement

| new thing | host | what composing it claims | P2 |
|---|---|---|---|
| `firstAidFor` / `giveFirstAid` | `VitalsMixin` (+ three driver mixins layered on it) | every body with vitals has a crisis somebody's hands might stop | every host can die of exsanguination and asphyxiation; all answer for at least one cause. No guard narrows it: a body with no blood never has the cause. |
| `beginBout(lengthS?)` | `SleepRegulationMixin` on `Creature` | any sleeper can sleep a bout of a given length | animals and NPCs already do; a person is the third caller |
| the `--for` option | the `sleep` view | a person's option | P13: an NPC that sleeps by a brain reaches the same `beginBout` |
| the day ahead | `CalendarController`, afforded by the Calendar **app** | nothing on the body: a person without the app holds none of it | the opt-in rule (P2, broadcast): no new member on `Avatar` or `CalendarMixin` |
| `toRealSeconds` | `WorldClockApi` | — | — |

**P2 flags for the owner:** none require a ruling. The one conditional is D3's fallback field `sleepBoutS` (every
bout-sleeper sets it, one reader); it is added only if the asleep condition's `elapsed` cannot supply the length,
and the build records which.

**P21:** Vitals gains two hook methods and two rule changes for first aid — under the dozen-member line; no mixin.

## Convention conformance

- **Module categories:** no new category, no free helper. New files are rows, one lint script, two test-harness
  controllers, tests and the drive.
- **Api ↔ logic:** N1 is a static on `WorldClockApi` forwarding to `WorldClockLogic`.
- **Inter-Stuff methods only:** controllers call `fallAsleep()`, `beginBout()`, `treatmentPlanFor()`; no field reads.
- **`ScheduleApi`, not bare timers:** the nap rides `WorldClockApi.at` through `setSleepNextAtS`.
- **P3 refuse/skip/throw:** a body that cannot be held → the shipped `lost` answer; no sun change today → the line
  is skipped; a bad duration → the `bad-duration` row; `firstAidFor` on an unknown cause → `null` (a read that finds
  nothing), never a default act.
- **P4 no duck typing:** the hook is declared on `Vitals`' interface; packs touched (transport, arcana, water,
  trade-diving) import `WorldClockApi` by package specifier as they do today.
- **P5 controllers are IO:** D2, D3, D4.
- **P6 persistence:** no new persisted field (D3's fallback would land in `holder_snapshots`, wiped nightly, empty on
  every body not in a bout). `world_state` loses one field.
- **P7 load on use:** reason rows resolve by code on use; no boot entry.
- **P17:** no new event or broadcast. **P22:** no shim (D5). **P24:** no new write path to stored state.
  **P25:** no table of world things. **P26:** no file moves. **P18, P19, P20, P23, P27:** not applicable — nothing
  is deleted for equaling a default, the nap copies the bout for the bout's own reason, no value leaves a row, no
  subtree is exempted, nothing comes from outside.
- **Gates this build must pass:** `lint:reason-rows`, `lint:controller-rows`, `lint:controller-decisions`,
  `lint:controller-mutations`, `lint:view-keys` (the `for` option uses shipped keys), `lint:command-views`,
  `lint:authored-prose`, `lint:clock-fields`, `lint:field-meta`, `lint:schema` (after `pnpm gen:schema` for
  `world_state.yaml`), `lint:lib-statics`, `lint:thin-forwarder`, `lint:reconcile-chains`, `lint:silent-catch`,
  `lint:test-seams`, `lint:test-bootstrap`, `lint:drive-scripts`, `lint:wire-content`, `lint:conditions`,
  `lint:mixin-clusters`, `lint:unconsumed-seams`, and the new `lint:clock-scale`. `lint:family` runs once at
  code-complete.

## Waves

Each wave ends at a commit, staged by name, pushed. Between waves: `pnpm test:near`, the touched directories'
own vitest, the touched packs' vitest, and the gates named. One `tsc` at a time on the box.

### W0 — the conversion, the census, the note (est. 3 h)

1. Add `toRealSeconds`/`toGameSeconds` (Api + logic); unit tests in `mud/lib/time/__tests__/`.
2. Replace the inline conversion at all seventeen sites in *Grounding* (packs included). `journey` keeps its words.
3. Re-run the census (the greps in *Grounding*) and write time.md § *What runs on real seconds, and what was tuned
   at 12×*: every real-time reader with its reason, every `*_MS` act duration by file, every setting and content
   comment that cited real time, each with its verdict from the consumer table.
4. Write `docs/plans/one-clock-note-to-alpha-places.md`: build-4's *"near 30 real seconds"* booth wait is about 85
   at 4.25×.

Acceptance: no behavior change; `test:near` green. Commit `refactor(clock): one conversion between game and real seconds (one-clock W0)`.

> ✅ **W0 done** (`e4387cec24`). 15 conversion sites now call N1; the only non-test `getScale()` readers are the
> clock's three files and `TimeReading`. Decided in the wave: `Charge.standbyDraw(watts, elapsedGameSec, scale)`
> became `standbyDraw(watts, elapsedRealSec)` (three callers passed the scale in; keeping it would leave three
> `getScale()` readers outside the gate's rule); `RespirationDrain`'s `scale > 1` guard kept as
> `Math.max(realMs, toGameSeconds(…))`. Census found what the plan missed: the Terminus banking hall's rate board says
> *"(A REAL MONTH)"* (→ W2 item 3), a sixth 12× settings file (`husbandry.yaml`, already W3), ~12 more 12× code
> comments (→ W3 item 3), 131 `_MS` declarations of which ~60 are act durations (not ~107), and 22 roster rows whose
> comments say *"Real hours (envelope S8)"* (shift hours are calendar hours; read again in W6). build-4 already
> dropped its *"near 30 real seconds"*; the note gives `showOutAfterS: 360` ≈ 85 real seconds. Checks: tsc 6 min,
> `test:near` 10.5 min (5584 pass), four packs, five gates.

### W1 — tests stop depending on the scale (est. 5 h)

1. Convert the ~78 unit files: `SCALE = 12` and `/ 12` become `WorldClockApi.toRealSeconds(...)` at the point of
   use (the scale is read when the test runs, never captured at module load). Convert the 14 `setScale(1000)` files
   to game-time advances. Fix the three implicit files (`WaterPlace`, trade-fishing `verbs`, `Vitals.phenology`).
2. `WorldClockApi.test.ts` and `WorldClockState.persistence.test.ts` read `DEFAULT_SCALE`.
3. Wire: `POST /auth/test-clock` also answers `scale` (`TestHooks.clockNow`); `packages/wire/src/harness/world.ts`
   gains `realMsFor(gameSeconds)`; the twelve files with 12-based waits use it or `advanceWorldClock`. Comments
   stating 12× are reworded in the files touched; the rest are comments and are left to the gate's literal check
   only where they are code.
4. Add `packages/server/scripts/check-clock-scale.ts` and the `lint:clock-scale` script (D6), with its ceilings set
   to the counts after this wave.
5. **Prove it:** set `DEFAULT_SCALE` to 4.25 locally, run the converted directories' vitest one directory at a time
   (`pnpm -C packages/server test src/mud/lib/thermal`, `…/metabolism`, `…/vitals`, `…/magic`, `…/time`, and the
   touched packs), fix what still moves, set it back to 12, commit. Tests that fail at 4.25 because a **rate** is
   about to change (W3) are listed in the plan, not bent.

Acceptance: green at 12; the listed directories green at 4.25 apart from the W3 list. Commit `test(clock): no test depends on the scale (one-clock W1)`.

> ✅ **W1 done** (`8e1c34f31b`, `84c62e2c72`, `838cf46352`; 202 files). The census was wider than planned: 69 local
> `SCALE = 12`, 8 literal `/ 12`, **75** `setScale(1000)` (60 drove a now-provider, not `_advanceForTesting`), 32
> `setScale(1)` left under the gate's falling ceiling. Decided in the wave: provider tests keep a **game-second**
> counter and the provider converts once (`() => toRealSeconds(clockS) * 1000`) — summing converted real-ms steps
> rounded under metabolism's 60 s step at 4.25 and silently skipped reconciles; raw real-ms bases became the game second
> they meant at 12×, so at 12 every test sees its old timeline. Wire: `/auth/test-clock` answers `{ now, scale }`
> (`TestHooks.clockScale()`), harness `realMsFor(gameSeconds)`, 10 drives use it; two soak timeouts raised for the
> slower clock. `lint:clock-scale` shipped (getScale readers 0 outside the clock; 16 conversion sites in 14 files listed
> with reasons; no 12-literals in tests; `setScale(` ceiling 32). **4.25 proof:** thermal, vitals, magic, respiration,
> metabolism, time, 257 other clock-touching server files and 20 packs green at 4.25; **no test failed on a body rate or
> window**; the one failure was `WorldClockState.ts:39`'s own `scale = 12`, which W2 deletes. Found: `Thermal.cold.gym`
> fails before and after W1 alike (scale-independent; a gym bench); `HARM_DEFAULTS.TICK_INTERVAL_MS` lost its last
> reader (→ W3 deletes it). `test:near` took 58 min under load 25–30 (5 timeouts, all green alone).

### W2 — 4.25× (est. 2 h)

1. `DEFAULT_SCALE = 4.25`; delete `WorldClockState.scale`, its `fieldMeta` entry, and the registry's store/restore
   of it (D5); `world_state.yaml` purpose text; `pnpm gen:schema`. Unit test: a stored row carrying a stale `scale`
   loads, boots at the constant, and saves.
2. Law: `world-clock.yaml` provision 1.2 replaced with the requirements' text **verbatim**; `state:` becomes
   *"a code constant (WorldClockApi.DEFAULT_SCALE), not a setting"*; l.5, l.16, l.37 point at time.md § *Why 4.25×*.
3. Text: `milk.yaml` help and `husbandry-clock.yaml` say *a game day is about five hours and forty minutes* (the
   law's words). The three *"(a real month)"* strings compute a game year's real span from `toRealSeconds` and word
   it through `GrammarApi.aboutSpan` (*"about 85 days"*) — a written-out figure would be wrong the day the scale
   moves. So this item lands the `aboutSpan` static (D4), and W6 reuses it.
4. Code comments that state 12× in the files this wave touches (`worldclock.ts`, `WorldClockRegistry.ts`,
   `TestHooks.ts`, `TestAuthRoutes.ts`).

Acceptance: `analyze time` prints `scale: 4.25x`; the W1 directories green. Commit `feat(clock): the world runs at 4.25× (one-clock W2)`.

> ✅ **W2 done** (`853567009a`). `DEFAULT_SCALE = 4.25`; `WorldClockState.scale` deleted, and (decided in the wave)
> `WorldClockSnapshot.scale` too — `restore()` always sets `DEFAULT_SCALE`, so no stored-scale path is left. R6 proved:
> a stored row with `scale: 12` loads, boots at 4.25 and saves (`$set` leaves the stale key, never read) — **D5 stands,
> no deploy step**. Law 1.2 verbatim; ranching help + husbandry-clock concept reworded; the banking hall's board drops
> *"(A REAL MONTH)"*. Left for W3: the three *"(a real month)"* code strings and `bank-counter.yaml:42`'s comment. 
> `test:near` 36 min (5 load flakes, green alone).

### W3 — an honest body, honest windows, honest dependents (est. 4 h)

1. D7's table, constant by constant, with each comment rewritten in game time. Respiration: `DYING_WINDOW_SEC: 300`
   game seconds, the `toGame` multiply removed, `coldWindowFactor()` kept.
2. `husbandry.vigorTauSec` in `husbandry.yaml` and the seeded fallback in `Growing.ts`; the settings comment and the
   peace lily's comment rewritten per game day (and corrected to its 0.35 L pot).
3. The reworded comments from the consumer table (settings, content rows, the four act durations).
4. Tests: `basal-pin`, `dying-per-driver`, `Metabolic.cascade`, `Metabolic.clock`, the husbandry neglect tests and
   whatever W1 listed. A new arithmetic test per claim: eight game hours from a staged 50/100 reads *hungry* and
   *thirsty*; a lily in a full starter pot is *stressed* within a game day of going dry and dead inside 8½; each
   window's length.

Acceptance: those tests; `test:near`; trade-farming and trade-ranching vitest. Commit `feat(body): honest rates and windows on the one clock (one-clock W3)`.

> ✅ **W3 done** (`502dd88d41`). D7's table landed as written; `HARM_DEFAULTS.TICK_INTERVAL_MS` deleted. The three
> rate strings read *"… per cent a game-year (about 85 days in real time)"* through one new instance method
> `Terms.describeRatePerGameYear` (keeps the controller IO; `ContractLogic.GAME_YEAR_S` now derived from `EARTH_LIKE`).
> Measured: a lily in its full 0.35 L pot is dry at 105 game h, *stressed* at 111, dead at 184 (~7.7 game days). R4 in
> the tests: a body that cannot drink now dies of **dehydration** (~3 game days), not starvation; plant tests with 40–60
> game days of drought/dark shortened (they now die, as honest); the dorm lily dies in ~4 days in an unlit corridor —
> playtest. Also updated mortality.md's window table and respiration.md (stale).

### W4 — first aid (est. 5 h)

1. `StabilizingAct` in `Condition.ts`; `firstAidFor`/`giveFirstAid` on `Vitals` with the three overrides (D2's
   table). The two re-entry rule changes in `reconcileConditions` (the bleed floor needs a bleeding wound; the
   electrocution floor reads the shocks left after the pass).
2. `remedyPlanFor`: the first-aid branch (D2), ungraded; the deed is still credited to `nursing` at the shipped
   difficulty with the computed outcome floored at `partial`.
3. `elementPlanFor`: stabilize through the hook; its answer's facts carry `stoppedDying`.
4. `Metabolic`'s cascade: `stabilize()` in the `current > 0` branch when the dying cause is its effect.
5. Rows in `platform-content/reasons/medicine/` (facts `self: text?`, `patient: thing`, `by: thing`), the words
   **exactly** the transcript's: `first-aid-pressure` (*"You press both hands hard over {patient}'s wound. The
   bleeding slows to a seep. / {patient} is no longer dying. The wound still needs stitching."*, self: *"You clamp a
   hand over your own wound and hold it. The bleeding slows."*), `first-aid-pressure-seen` (*"{by} presses both
   hands over {patient}'s wound."*), `first-aid-rescue-breathing` (+`-seen`: *"{by} breathes into {patient}'s
   mouth."*), `first-aid-chest-compressions` (+`-seen`: *"{by} presses hard on {patient}'s chest, again and
   again."*), `warm-dying` (*"You wrap {patient} close by the fire. He stops shivering toward the end."*, pronoun by
   the presentation filter). `no-wound` becomes a row worded *"{patient} isn't in any danger you can stop right
   now."* (G4). `TreatController` and `ElementTreatmentControllerBase` say these through `sayRows` /
   `CommandApi.wordReason` for the room line; their other literals are untouched.
6. ⛔ **Blocked on G1:** self-aid. Until the ruling, `treat me` behaves as shipped, the self row is authored but
   unreachable while dying, and drive step 6 is recorded as *blocked on G1*.
7. Tests: per cause — the act holds and the next reconcile does not re-open the window; an interior bleed answers
   `lost`; a live circuit re-opens; an untrained treater's bare hands save; `warm` on a body dying of cold stops the
   clock; drinking stops a thirst clock. Update mortality's and harm's stabilization tests.

Acceptance: those tests; `lint:reason-rows`, `lint:controller-rows`, `lint:controller-decisions`. Commit `feat(medical): one quick act stops a crisis (one-clock W4)`.

> ✅ **W4 done** (`2242a18706`). D2 landed as written, plus G1 (a): bare hands on a not-yet-killing outside bleed give
> pressure (bleeding stops, not dressed), replacing only `wrong-treatment` (a bandage in a shut pouch still says *open
> pouch*). Decided in the wave: `ActWords.onDone` may return a Promise (rows load async; `DoneWords`); pressure skips
> interior wounds, ruptures and embedded objects (an embedded object keeps draining — pressing it would be a false
> rescue → `lost`); `treat --with <water>` on a body dying of thirst now pours (it poured only onto a wound before);
> rows take pronouns via `| pronoun` with a *they* fact for plural verbs; a self form of `no-wound` (*"You aren't in any
> danger you can stop right now."*). `Respiration.stageAnoxia(dwellS)`, test-harness-gated, lets `body-dying
> asphyxiation` open the window through the driver. Silent where the surface is silent: no room line for self-pressure;
> `cool` on a heat death uses the shipped cooling line; an interior bleed's `lost` keeps *"You can't hold X."*. Found,
> not fixed: shipped rows `not-lying`, `no-such-part`, `bound` print `[Stuff id]` through `| cap` (→ issue).
> Left for W7b: W7a's two testharness controllers have no template rows (and the folder is at the 25 cap);
> `WaterVerb` ×2 plant-health expectations moved with W3's vigor tau.

### W5 — naps (est. 2 h)

1. `sleep.yaml`: option `for`; help.
2. `beginBout(lengthS?)`; `wake()` clears the bout on every body; the bout-end wake says the nap row for a person's
   chosen length (D3).
3. Rows in `platform-content/reasons/sleep/`: `nap-begins` (*"You lie down and close your eyes for {span}."*) and
   `nap-ends` (*"You wake after {span}, a little less tired."*), `span` in words (*twenty minutes*) through a
   shipped number-to-words formatter in `GrammarApi` if one exists, else a static beside `aboutSpan`.
4. Tests: wakes at the end; shaken awake early, a later bare `sleep` does not end at once; the deadline survives
   capture and materialize and re-arms; a past deadline wakes at the first read; sleep pressure is higher after.

Acceptance: those tests; the sleep directory's vitest. Commit `feat(sleep): sleep --for, a nap that ends itself (one-clock W5)`.

> ✅ **W5 done** (`a161dd0022`). Decided in the wave: the controller passes the length to `fallAsleep(forS)` and the
> body begins its own bout (so it can tell only the room and the sleeper reads one line); a nap's rows **replace** the
> bare *"You fall asleep."* / *"You wake."* for the sleeper (new `WakeCause` value `'nap'`); `nap-ends` lands a tick after
> the room's line (row load is async; failures to `DiagnosticApi` channel `sleep`). **D3's fallback was used**: the
> asleep condition accrues no `elapsed`, so one persisted span field `sleepBoutS` (set by every `beginBout`, cleared by
> every wake, one reader). The span in words via a new `GrammarApi.spanInWords` (*twenty minutes*, *an hour and a
> half*), composed from `inWords`. `wake()` clears the bout on every body. Found, not fixed: `--for=30s` (equals form)
> loses the `bad-duration` row — `CommandLogic`'s equals path drops `refusal` (pre-existing, → issue).

### W6 — the clock app (est. 3 h; one item blocked)

1. `CalendarController`, bare and with no `--as`: the lead (D4) through `sayRows` with rows in
   `platform-content/reasons/calendar/`: `calendar-now` (*"Now: {time}, {date}."*, the date as *Thursday the 3rd of
   Harvest* from `DefaultCalendar.decompose` — an ordinal day wants a format token or a `GrammarApi` ordinal; use the
   shipped one), `calendar-sun` (*"  {which} in about {span}."*), `calendar-entries` (*"  Your entries:"*),
   `calendar-entry-in` (the shipped entry line, its `[id]` kept, plus *"(in {span})"*). With `--as`, as shipped.
2. `journey` words its real minutes through the same conversion (already N1 since W0).
3. `calendar.yaml` help: one sentence on the day ahead and that its times are real time.
4. ⛔ **Blocked on G2:** `calendar-place` (*"  {place} closes in about {span}."*).
5. Tests: the controller's lines at a pinned clock for day, night and a polar day (no sun line); a game entry's and
   a wall entry's span; the arithmetic follows the scale (run at two scales with `setScale` inside the clock's own
   test file, which the gate exempts).

Acceptance: those tests; `lint:controller-rows`. Commit `feat(calendar): the day ahead, in real minutes (one-clock W6)`.

> ✅ **W6 done** (`11ee56f47b`, `d724ad170c`; built in parallel with W2). G2 (b): `openingHours: ShiftEntry[]` on
> `BusinessMixin`, read by the roster's own `ShiftSchedule.windowsBetween` (no second matcher; overnight and seasonal
> windows behave as on the roster); `openingChangeAfter(nowS, season?)` → `always | closes | opens | null`; *around
> the clock* is derived (unbroken past a week), not a value. Dave's Bar `[0, 24]` every day; testbed `VENUE` `[8, 22]`.
> `GrammarApi.aboutSpan` is new (no shipped formatter; on the Api like `inWords`). Decided in the wave: *"about"* lives
> in the span, so rows read `{which} in {span}.` (and *"Sunset in under a minute."* works); a `{dayOrdinal}` token on
> `DefaultCalendar.formatDate`; the entry line keeps the **shipped** form `<date>: <label> [id]` plus `(in {span})`
> (the transcript's *"Saturday 09:00 · stitches out"* drops the `[id]` `calendar delete` needs — flagged for review);
> the entry's span is decided on `CalendarEntry.realSecondsUntil`; eight rows (the shipped empty line moved into
> `calendar-empty`; the place line is three rows). A business closed with no opening in the coming week prints nothing
> (no surface line for it). Bare `calendar`'s topic is now `shell.result` (`sayRows`), was `act.deed`. Found: the
> roster's *"Real hours (envelope S8)"* means realistic hours of the game day — both are calendar hours.

### W7 — staging, the drive, the walk, the docs (est. 5 h)

1. `testharness body-dying <body> <cause>` (`TestHarnessLogic`): puts the body at its driver's own lethal threshold
   through public setters — a bleeding wound and blood at the floor; `spo2` at the floor with the anoxia dwell
   spent; a shock with the heart at its floor; core below its floor with the dwell spent; hydration at zero with the
   dwell spent — so the window opens **through the driver**, never a bare `beginDying`. `testharness soil-moisture
   <pot> <fraction>`. Both in `testharness.yaml`, test worlds only.
2. `packages/wire/tests/one-clock.dirty.wire.test.ts` (below). Make each checkpoint fail once on purpose (B2).
3. `e2e/tests/one-clock-walk.spec.ts`: `analyze time`, a `treat` rescue, `sleep --for`, `calendar`.
4. Docs: time.md (*Why 4.25×*, the stored scale gone, the census), mortality.md and harm.md § *Stabilization*
   (stabilize fast, treat slow; the two re-entry rules; ungraded hand acts), respiration.md, thermal.md,
   metabolism.md § *Rates*, sleep.md (naps), calendar.md (the day ahead), husbandry.md § *Calibration*,
   combat.md:45 (the beat is real time), testing.md:1317, lint-family.md (`lint:clock-scale`), and the one-line 12×
   mentions the census listed (race, soil, credit, forestry, taps, river, glass, ranching, underwater). `CLAUDE.md`
   is left to the sweep.
5. `lint:family`; the blocking drive; the MR names the soak drive.

Commit `test(one-clock): the drive, the staging tools, the docs (one-clock W7)`.

> ✅ **W7a done** (`4fb5e07b41`, written, not run): `testharness body-dying` (each cause staged through its own
> driver's public surface — no bare `beginDying`) and `soil-moisture`; the blocking drive, the soak drive, the walk.
> Open for W4: **asphyxiation cannot be staged** — the breath's window opens only inside `respirationDrainTick` via the
> protected `reconcileAnoxiaCascade`, and in air any reassess recovers instead; W4 adds one narrow public member on
> `RespirationMixin` to run the cascade, and the tool then stages it. Found: **no player verb reads the law** (the
> requirements' step 1 says *"`law` shows 1.2"*; there is no `law` verb), so step 1 reads the installed law document
> (staged) — flagged for the owner, not invented. `assess` prints minutes only for a proficient medic, so step 4 reads
> the window from the staging tool. Step 11's tolerance is 5 % plus half the clock app's rounding step.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| first aid | `treat` (shipped) | innate, as shipped | reason rows `first-aid-*` | by code on use (`ReasonCatalogue`) | the shipped `target` arg; ⚠ `requiresConscious` on the giver (G1) |
| thermal rescue | `warm`, `cool` (shipped) | as shipped | `warm-dying` row | on use | the shipped `source`/`water` defaults — a fire or water in reach, else the shipped refusal |
| a nap | `sleep --for` | innate, as shipped | `nap-*` rows | on use | `type: duration`, `min`; ⚠ a duration option with a bad value fails through `bad-duration`, never silently |
| the day ahead | bare `calendar` | the Calendar app's `commandContributions` (shipped) | `calendar-*` rows | on use | none |
| the scale | `analyze time` | shipped | the constant | — | — |
| staging | `testharness body-dying`, `soil-moisture` | test worlds only | — | — | the body arg falls back to a typed handle, as the other body subcommands do |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| 4.25× everywhere, before and after a restart; every sentence about the rate says so | W2 (D5), W0 census, drive 1, 2, 13 |
| each crisis stopped by one command from someone nearby inside the honest window; untreated, death at the honest window | W3, W4; drive 4, 5, 7, 8, 9 |
| … *or by themselves while conscious* | ⛔ **G1** |
| `sleep --for` wakes the sleeper | W5; drive 10 |
| bare `calendar` answers sun and entries in real minutes | W6; drive 11 |
| … *and the hours of where you stand* | ⛔ **G2** |
| a plant's or kept animal's needs run per game day at honest rates | W3; drive 12; soak 1, 2 |
| nothing a player reads depends on 12× | W0 census, W2, W7 docs |

## Test & gate strategy

Unit tests carry the arithmetic (every rate, every window, each act's re-entry rule, the nap's deadline, the
calendar's spans). The drive proves the verbs over the socket. The suite runs once, at `/finalize`.

**Blocking drive** — `packages/wire/tests/one-clock.dirty.wire.test.ts`, in the testbed only (no real place is
named, so `lint:wire-content` does not move).

| # | step | pace | assertion | staging |
|---|---|---|---|---|
| 1 | the rate | instant | player | `analyze time` reads `scale: 4.25x`; `law` shows 1.2's text |
| 2 | one clock, measured | short | staged | read `/auth/test-clock`, wait 60 real seconds, read again: 255 ± 5 % game seconds |
| 3 | an honest body | short | staged | `testharness pool` satiation 50, hydration 100; `advanceWorldClock('8h')` with the player present; the body line reads *hungry* and *thirsty*; one portion and a drink clear both |
| 4 | a bleed, saved | short | staged | `body-dying b exsanguination`; `assess b` reads minutes; A: `treat b`; B not dying after a further `advanceWorldClock('10m')`; the wound still reads |
| 5 | a bleed, alone | short | staged | `body-dying`; `advanceWorldClock('4m')` → still dying; `'2m'` more → dead |
| 6 | self-aid | instant | player | ⛔ blocked on G1 — recorded, not run |
| 7 | breath and heart | short | staged | `body-dying b asphyxiation` in the `HALL`, `treat b`; `body-dying b electrocution`, `treat b`; each holds across `'10m'` |
| 8 | cold | short | staged | `body-dying b hypothermia` by the `HEARTH`; `warm b`; holds across `'30m'` |
| 9 | thirst | short | staged | `body-dying b thirst`; A pours water into B with the shipped `treat b --with <vessel>`; B is not dying; B's hydration is above zero. (B drinking for itself waits on G1.) |
| 10 | a nap | short | staged | on `SLEEP.cot`: `testharness pool` sleep 40; `sleep --for 20m`; `advanceWorldClock('21m')`; the wake line; sleep level above 40 |
| 11 | the clock app | instant | player | in the `HALL`: `calendar add` an entry, bare `calendar` reads the sun line and the entry, each span within 5 % of game seconds ÷ 4.25. The place line is ⛔ blocked on G2; under ruling (b) the testbed `VENUE` row gets hours and the step reads them there. |
| 12 | what you own | staged | staged | clone a starter pot with a peace lily in the `HALL`; `soil-moisture` 0; `advanceWorldClock('1d')`; `look` reads *stressed* |
| 13 | restart | instant | staged | `restartWorld()`; `analyze time` reads 4.25× and the date did not jump; `calendar` answers as before |

The file is `.dirty.` (it kills a body and clones a pot); run `pnpm --filter @saxonberg/server reset:db` between
runs. Expected wall time: under ten minutes (one 60-second wait, a dozen short jumps, one restart).

**Soak drive** — `packages/wire/tests/one-clock.soak.dirty.wire.test.ts`, named on the MR for the lane:
1. *A weekend away* (span, 8½ game days): a kept animal and a potted plant with no care; staged twins are steps 9
   and 12.
2. *A season* (span): a crop's season lands on the same yield in game days as on master; its arithmetic twin is the
   existing growth tests, which W1 made scale-free.

**Gates:** as listed in *Convention conformance*.

## Risks & opens

- **R1 — the hand acts are ungraded.** Today an untrained treater with bare hands fails. The requirements say
  anyone may, in one command; competence still earns the deed. A change to shipped doctrine (mortality.md: *"the
  graded outcome gates the rescue"*) — for the owner's eye.
- **R2 — bled to the floor, bleeding stopped, is no longer dying.** It is what makes *"no longer dying; the wound
  still needs stitching"* true. The body stays unconscious on low blood until fluids or a transfusion. A wound that
  clots on its own now also spares its body. For the owner's eye.
- **R3 — every engaged act takes 2.8× longer in real time** (a felling 2.5 → 7 s, a smelt 10 → 28 s, a charcoal
  burn 6 → 17 h; whiskey ages 10.6 real days, not *"inside a week"*). That is the decided scale; the census lists
  each for playtest and this build retunes none.
- **R4 — hunger runs 2.75× and thirst 5× faster in game time.** NPCs eat and drink that much more; bakeries and
  wells see it. The cast-in-winter and nutrition drives may move; fix the drive's numbers, not the rates.
- **R5 — `vigorTauSec` is one dial for every plant**, crops included: a crop tracks a drought in days, not weeks.
  Soak 2 is the check; if yields move, the honest fix is a per-profile tau, which is a row field and its own change.
- **R6 — the stale `scale` key** in the live row: W2's test must show a save does not choke on it. If it does, the
  MR carries a one-line `$unset` for the deploy and D5 otherwise stands.
- **R7 — W1 is wide** (about 90 files). Convert by directory, run that directory, commit; do not batch the whole
  wave behind one run.
- **R8 — a statics ceiling** may trip on N1 or `aboutSpan`: caller audit, never `@internal`.
- **Found, not fixed:** `assess` never prints the cause while dying (it reads `getCauseOfDeath()`); the requirements
  leave `assess` unchanged, so file an issue. `CombatLogic.beatsForSeconds` documents the wrong clock; issue.
- **Stop and ask** if: a first-aid act needs a line the transcript does not have; a ruling on G1 or G2 arrives
  mid-build (re-plan W4 item 6 or W6 item 4 in place); the 4.25 proof in W1 shows a production rate, not a test,
  depending on 12.

## Deferred seams

- **A toxin's dying window and `dose`** — `firstAidFor` is where a toxin driver names its antidote →
  [pharma-slate](../slates/trades/pharma-slate.md).
- **A tourniquet and carried kit choosing the act** — `giveFirstAid(act, by)` takes the helper, so a carried good
  can answer → field-medicine-slate.
- **Dependents' forecasts in the clock app** — the lead is a list of row lines; a kept thing's line joins it →
  [pets-slate](../slates/engine/pets-slate.md).
- **A per-plant drought response** (R5) → husbandry, with soak 2's result.
- **`setScale(1)` in 28 test files** — held by `lint:clock-scale`'s falling ceiling.
- **The remaining pace design** (attended work, travel, the economy per real hour) stays in pace-slate § 7.

## Critical files

- `docs/requirements/one-clock-requirements.md`; `docs/slates/engine/pace-slate.md` §§ 5a, 5b and the reuse ledger
- `packages/server/src/mud/api/worldclock.ts`, `mud/platform/idea/registry/WorldClockRegistry.ts`,
  `mud/platform/idea/api/WorldClockLogic.ts`, `mud/lib/time/WorldClockState.ts`
- `mud/lib/vitals/Vitals.ts` (l.1845–1940 the dying record; l.4600–4790 `reconcileConditions`; l.5100–5270 the
  treatment plans), `mud/platform/idea/Condition.ts` (l.625–800)
- `mud/lib/respiration/Respiration.ts` (l.1040–1070, l.1505–1540), `mud/lib/thermal/ThermalRegulation.ts`
  (l.1425–1500), `mud/lib/metabolism/Metabolic.ts` (l.205–330, l.1440–1470)
- `mud/lib/sleep/SleepRegulation.ts`; `mud/platform/idea/cmd/posture/SleepController.ts`
- `mud/platform/idea/cmd/medical/TreatController.ts`, `ElementTreatmentControllerBase.ts`
- `mud/platform/idea/cmd/social/gathering/calendar/`; `mud/api/celestial.ts`; `mud/lib/command/CommandController.ts`
  (`sayRows`)
- `packages/content/platform/content/reasons/` (`medicine/`, `sleep/`, `calendar/`);
  `packages/content/compact-law/content/law/rules/world-clock.yaml`
- `packages/wire/src/harness/world.ts`, `scaffold.ts`; `mud/platform/idea/api/TestHarnessLogic.ts`
- `docs/subsystems/time.md`, `mortality.md`, `sleep.md`, `calendar.md`, `metabolism.md`, `husbandry.md`

## Time to merge (updated at plan time, 2026-12-12)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| owner rulings G1, G2 | — | — | block W4 item 6, W6 item 4 only |
| W0 conversion + census | — | 3 h | 17 sites; no basis yet |
| W1 tests scale-free | W0 | 5 h | ~90 files; no basis yet |
| W2 4.25× | W1 | 2 h | — |
| W3 rates, windows, dials | W2 | 4 h | — |
| W4 first aid | W3 | 5 h | — |
| W5 naps | W2 | 2 h | — |
| W6 clock app | W2 | 3 h | — |
| W7 staging, drive, walk, docs | W3–W6 | 5 h | drive under 10 min by its step list |
| `lint:family` · review · suite at `/finalize` | W7 | 10 min · — · 45 min | other builds' last runs |

→ ≈ 29 h of build to the MR. Risks: W1 at 4.25 surfacing production code that assumed 12 (+2–4 h); a ruling on G1
that makes some dying bodies conscious (+3 h in W4); a ruling on G2 for an authored hours field (+3 h in W6).

## Drive record

*(appended at build time)*

**W7b, 2026-12-13 — the blocking drive, `packages/wire/tests/one-clock.dirty.wire.test.ts`, on `saxonberg_build2`,
`WIRE_PORT=2013`, `reset:db` before every full run.** Seven full runs and one B2 run on a kept world. Final run (7):
**12 of 13 steps green** (14 tests: 7a and 7b are one step); step 3 red on a product finding (below). Step 6 ran (G1 (a)
ruled) and is green.

| run | wall | boot | green (of 14 tests) | what it found |
|---|---|---|---|---|
| 1 | 17 min 23 s | 209 s | 3 | the wizard could not `clone` (no committee seat); step 6's `edge 4` made an avulsion, not a laceration; a game day's jump did not settle inside step 12's 300 s, and step 13 met the still-draining world |
| 2 | 6 min 44 s | 106 s | 8 | **the world crashed** in step 11 (unhandled rejection — `releaseHeld`, below); the drive's name regex kept the harness's tag-space; water into a thirsty body answers *"You can't hold …"* and is not yet absorbed |
| 3 | 13 min 24 s | 112 s | 8 | `assess` read *"is dying"* right after *"no longer dying"* (the band, below); a game day's jump settled in 252 s, *"NOT quiet"* |
| 4 | 19 min 27 s | 191 s | 10 | thirst still dying after 10 game min (the reconcile order, below); a death reconciled inside the wizard's sandboxed `eval` cannot make its corpse; one login ECONNRESET (step 6, not seen again) |
| 5 | 16 min 17 s | 157 s | 12 | the thirst lag confirmed through `assess` |
| 6 | 11 min 43 s | 100 s | 12 | step 5's four-minute read had one game minute (14 real s) of slack: the body was already dead |
| B2 | 5 min 17 s | kept | 0 of 14, each at its planted checkpoint | — |
| 7 | 11 min 12 s | 86 s | **13** (12 of 13 steps) | step 3 only |

**Defects found and fixed in the product** (each a small commit, `fix(one-clock): … (drive)`):
- `581e26cc60` — **a body that passes out crashed the server.** `CitizenMixin.releaseHeld(commandText)` (automod's
  held line, gated to `ModerationLogic`) shadowed `CarryingMixin.releaseHeld(slots?)` on every Avatar; when a player's
  consciousness dropped, `Vitals` asked the hands to let go, met the moderation gate, and the async `SecurityError`
  took the world down. Pre-existing on master (any player who passes out); the moderation method is
  `releaseHeldLine` now.
- `be40a517b1` — **blood at the floor read `dying` with no dying record**, so `assess` contradicted the rescue line
  the moment after pressure (R2 made such a body *not* dying). The floor alone reads `critical`; the record decides
  dying. Two shipped tests that pinned `dying` for a bare floored vital now pin `critical`.
- `b3a100cebd` — **a read of the conditions did not bring the metabolism current**, so a thirst (or hunger) window
  ticked on past a rescue the reserve had already paid for until something read a reserve; with nothing reading one, it
  could kill a body that had drunk. While dying, `reconcileConditions` reconciles the metabolism first. The per-driver
  window test now stages starvation on an empty stomach.

**Drive defects fixed** (in `test(one-clock): the drive record`): the wizard opens with `committees: [TESTBED]`
(both opens); step 6 wounds `edge 1` (a laceration); step 4 trims the harness's tag-space from the name and accepts
the staged avulsion; step 5 reads at three game minutes (two of slack) and has the medic `assess` first; step 9 waits
ten game minutes for the drink to absorb and checks the medic's `assess`; step 12's `look` and step 13's
`analyze time` wait up to five minutes after a game day's jump; step 3 dresses its body (`dress`, the winter coat)
and logs the core.

**Found, not fixed — for the owner:**
- ⛔ **Step 3 — eight game hours leave the body `fed` and `fine`** (satiation ~26–31, hydration ~35–50 from 50/100)
  in every run, dressed or not. Two causes: (1) the testbed's air (~276–282 K) chills a wire character to a core of
  ~303–306 K in eight game hours, and `Metabolic.thermalMultiplier` (Q10 on the core) slows the basal drain ~30 % — a
  cold, shivering body burning *less* food is the thermal model's, not this build's; (2) the W3 rates put the 8-hour
  figure 1.4 points under the *hungry* line (50 − 26.4 = 23.6 vs the band at 25), so any slowdown flips it. Measured
  in 2-hour chunks in the cold hall: 25.1 at 8 h. The requirements' line (*"hungry and thirsty"*) stands; whether the
  fix is the band, the rate's margin or the thermal coupling is the owner's call. The check is unchanged.
- **`treat <body> --with <water>` on a body dying of thirst prints *"You can't hold <body>."*** (the shipped graded
  path: an untrained treater's fluid outcome fails, so `lost`), though the water saves the body minutes later. The
  surface has no line for this rescue; not invented.
- **A sentence that opens with an unnamed patient is lower-case** (*"a stand-in is no longer dying."*) — W4 avoided
  `| cap` because of the shipped `[Stuff id]` defect.
- **A death reconciled inside a wizard's `eval --parcel` cannot mint its corpse** (`SandboxBoundary` on
  `setConditionAtDeath`); the body reads dead, the corpse is not made. Real play never reads through `eval`.
- **One unread window of a plant integrates the window's MEAN soil moisture**, so at the honest two-day vigor tau a
  pot nobody looks at fails at ~45 game days, one looked at twice a day at ~12½ (WaterVerb, W7b).
- **A game day's jump** takes 20 s–4 min to settle on this box under sibling load (Shore readings of 70 s each); the
  drive's wall time is 11–19 min, not the planned ten.

**B2 — each checkpoint made to fail once** (one run on a kept world with every planted change at once; each step went
red *at the planted assertion*, read from its message; restored from a saved copy, `B2` count 0 after):

| step | planted | red with |
|---|---|---|
| 1 | scale expected `12` | `expected '4.25' to be '12'` |
| 2 | rate measured against 12 | `0.646 … ≤ 0.05` |
| 3 | hunger expected `starving` | `expected 'fed' to be 'starving'` (and red in every real run) |
| 4 | line expected *"is still dying"* | the treat line did not contain it |
| 5 | at three minutes expected not dying | `{ dying: true … }` |
| 6 | the wound expected still bleeding after `treat me` | `… to match /bleeding laceration/` |
| 7a · 7b · 8 | each line's regex prefixed `B2` | each act's line did not match |
| 9 | the medic's read expected *"is dying"* | *"looks unhurt"* |
| 10 | sleep level expected under 40 | `43.1 < 40` |
| 11 | the place's span computed at 12× | `closes: read 6900s, expected 2399s` |
| 12 | the lily expected *thriving* after a dry day | the look did not match |
| 13 | scale after restart expected `12` | **by reasoning**: the kept world's founder no longer answered `analyze` (*"I don't understand 'analyze'"*, a dirty-world body), so the run went red before the planted line; the planted assertion is step 1's, which went red on the same read |

**W7c, 2026-12-13 — the findings fixed, then the full drive re-run** (same file, world and invocation; `reset:db`
before every run; logs `drive-8.log`…`drive-10.log` in the build's scratchpad). Decisions D8–D11 above.

| run | wall | boot | green (of 14 tests) | what it found |
|---|---|---|---|---|
| 8 | 10 min 4 s | 82 s | 13 | step 3 in neutral air: reserves honest (satiation 50 → 23.6, hydration 100 → 28.0) but the BODY row still read `fed`/`fine` — the row's field read is stale after an unread gap (below) |
| 9 | 9 min 59 s | — | 13 | the player's `score` glance before the read: `hungry`/`thirsty` ✓; the after-meal read was stale the same way |
| 10 | 9 min 49 s | 81 s | **14 — 13 of 13 steps** | — |

Run 10's lines: step 3 — core 310 K, air 292.1 K, satiation 23.6 (1.4 under the `hungry` line at 25), hydration 28.0
(2.0 under `thirsty` at 30): the margin at the W3 rates is thin but honest in the warm. Step 4 — *"A stand-in is no
longer dying."* (D10). Step 9 — *"You drag a stand-in back from the edge."* (D9; it was *"You can't hold …"*).

**Found, not fixed — for the owner:**
- ⛔ **The BODY row (`bodyState`, the shelf and `query me`) does not bring the metabolism current on its own.** After
  eight game hours with nothing reading the body, the row read `fed`/`fine` over reserves at 23.6/28.0; after the
  player's own `score` it read `hungry`/`thirsty`. A player watching the shelf through a long idle stretch sees the
  last reconcile's bands. The drive now glances (`score`) before each row read; the row's read path is the fix.
- **A cold, shivering body burns less food than a warm one** — #317 (D8).
- The lit hearth does not warm the air a body reads (269.5 K in the shop by the fire) — thermal.md already lists the
  indoor convection as a follow-on; the drive no longer relies on it.

**W7d, 2026-12-13 — the body row fixed, step 3 re-driven, the walk walked.**
- **The BODY row reads a current body.** A card's projection holds the world still (crowded-rooms D9), so every
  reconcile-on-read getter the row reaches (metabolism, sleep, conditions, the mind) answered as banked. A body's
  projection to ITSELF no longer holds (`projectStuffInto`): one reader, so the world cannot depend on who looked —
  it is the read `score` makes. Anyone else's projection still reads as banked (unit test pins both;
  perception.md updated). The drive's `score` glances are gone.
- **Step 3 re-run** (`-t "3 ·"`, `reset:db`, `WIRE_BOOT=1 WIRE_PORT=2013`, `drive-11.log`): green, 4 min 56 s
  (boot 186 s). The row alone read `hungry`/`thirsty`/`drowsy` at satiation 23.6, hydration 27.9; after the meal
  `fed`/`fine`.
- ⚠ The live shelf still re-projects only when something pokes it: a body nobody acts on has no wake for its
  metabolism (thermal and sleep have one), so a fully idle shelf can still lag until the next act or read.

**Walk record** (`e2e/tests/one-clock-walk.spec.ts`, server 2012 + vite 5173, test world): run 1 on a fresh world
**4 of 4 stations green** (15 s). Spec fixes: the screenshot scrolls the transcript first; step 4's awaited reply
no longer matches its own echoed `body-dying` (a flake in run 3). Run 2 on a kept world failed step 10 only because
run 1's sleeper still lay on the bed (*"a bed is occupied"*). Found: `lie bed` then `sleep --for` reads *"You lie
down."* twice over; the refusal *"a bed is occupied"* is lower-case with no period; `assess` prints *"a stand-in is
dying."* twice, lower-case. Screenshots: the build's scratchpad `walk-shots/`.

**Walk run 4** (fresh world, after the step-4 pattern fix, 2026-12-13): **4/4 stations green** in 25.9 s
(`analyze time` 4.25× · a bystander's `treat` stops a bleed-out · `sleep --for 20m` wakes on its own · bare `calendar`
leads with the day ahead). Server and vite torn down by PID.

## Resume note (2026-12-13, paused for the token budget)

/finalize is mid-sweep. Done: master merged (`731d2feda3`, the launch-world fold; clock gate green), the sleep wiki
names the nap, the independent audit and its fixes (D12–D19, `5869aefaf8`), and the **final drive 13/13 + walk 4/4**
on a fresh world, recorded in `.suite/drive-green` at `5869aefaf8`. Running at pause: `lint:family` then `tools/suite`
(logs `final-lint.log`, `final-suite.log` in the session scratchpad). Next: read those; if green write `.suite/green`
(else fix, re-run what it staled); retire `docs/requirements/one-clock-requirements.md` and this plan (deferred seams
point at slates; pace-slate and organism-sleep-slate stay); update the MR description with D8–D19; fetch master again;
run `/merge`'s nine checks and report the table. No step of the drive is waived.
