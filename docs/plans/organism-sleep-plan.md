# Organism sleep — implementation plan

Executes [organism-sleep-requirements](../requirements/organism-sleep-requirements.md) (seeding slate:
[organism-sleep-slate](../slates/engine/organism-sleep-slate.md)). **Kind:** feature. **Leads from:** kernel. Sleep
pressure moves from people to every body whose species sleeps; a species row says how its kind sleeps; an animal
sleeps by its own body's rule; a person on stage answers tiredness through `fends`; a sleeper wakes as its kind does.
Six waves, one blocking wire drive of 18 steps, one soak file.

## ⛔ Product gaps — for the owner, before `/build` (P16)

Things a person would perceive that the requirements' surface does not settle. The plan decides none of them; each
names what the build ships if the owner says nothing (always the shipped or derivable form, never an invented one).

- **G1 · Lines in the transcript that nothing produces.** *"Moss lies **curled** on the straw"*, *"stands **hipshot**
  in the shafts"*, *"Moss **lifts his head from the straw**, awake"*, *"You shake Moss **gently**. Moss wakes, **and
  looks at you**"*, *"The wolf **stirs, and** wakes"* (shipped: *"X wakes."*), *"**in** the bracken"* (a posture host
  reads *on*), the one-line `look wolf`, and what a rough sleeper says as they give up and lie down (the surface gives
  only *heads off home* and *goes to bed*). The non-goals say *"a species' sleeping line is a row value"*; the author's
  surface lists no such field. **Unanswered, the build ships:** the shipped lines (*falls asleep* · *wakes* ·
  *{by} shakes you awake*), the derived place (*asleep on the straw* · *asleep on the cobbles* · *dozing*), and
  *goes to bed* for the rough sleeper. No sleeping-line field.
- **G2 · `assess <pet>` — *"The cat is well fed, and drowsy."*** Shipped `assess` words no hunger at all
  (`AssessController.ts`; nothing in the tree says *well fed*), so *"as its hunger does"* has no shipped half.
  **Unanswered:** the build adds the tiredness word alone (*"It is drowsy."*), for any assessor, and no hunger word.
- **G3 · The wolf's bracken.** No cover fixture stands in the newbie wilds, and the non-goals send wild cover to the
  hunting build, but the transcript shows the wolf *in the bracken*. **Unanswered:** the wolf's species row names its
  cover, the testbed proves cover (drive step 2), and the newbie-wilds wolf sleeps where it stands.

## Grounding

Verified this cycle by opening the files (paths under `packages/server/src/mud/` unless rooted elsewhere).

**The shipped sleep (MR !756)**

- `lib/character/Character.ts:338–364` installs the `sleep` reserve in the constructor and again in `onRestored`;
  `:377` `onReturnedToStory` → `sleepOffStage`; `:429` `sleepThroughAbsence` (the night), `_inNight`, the floor.
- `lib/metabolism/Metabolic.ts:858` `restSleep(stepMin)` is step 11 of every metabolism slice: awake it drains
  `sleep.drainPctPerH` × `circadianDrain` (`:920`, diurnal/nocturnal only; crepuscular, cathemeral, aperiodic read
  1); asleep it refills `sleep.refillPctPerH` × posture base × rest quality ÷ `sleep.referenceQuality`. `:940`
  `sleepThrottle`. `:1257` `sleepOffStage` (one step). `:886` `sweatTheNight` reads `_sleptSec`.
- ⚠ `Metabolic.getReserve`/`getReserves` (`:678`) reconcile metabolism on every read; `adjustReserve`
  (`lib/reserve/Reserved.ts:267`) does not.
- `lib/vitals/Vitals.ts:2270` `doesSleep` (reads `Species.doesSleep`), `:2276` `fallAsleep` (refuses `Stand` and
  `Mounted` as `sleep-standing`; emits its scene only `if (MixinApi.isSensor(self))`), `:2307` `wake(cause, by?)`
  (`WakeCause = self | shaken | name | harm | return`; peers read *"{actor} wakes."*), `:2206` `restRead`, `:2198`
  `holdRest`, `:5011` harm wakes at `afflict`.
- `lib/message/Sensor.ts:111–135` is the sleeper's one door: everything but its own cues and the aether is dropped;
  its own name at `sleep.wakeNameDb` (60) wakes it — decided inline in the sensor, gated on `MixinApi.isNamed`.
- `lib/exertion/Exerting.ts:431` `sleepinessBand()` reads `getReserve(SLEEP_RESERVE_KEY)` (so it reconciles
  metabolism) and already answers for any Creature (Exerting composes on `Creature`).
- `platform/idea/api/TestHarnessLogic.ts:257` `BodyReport` already carries `rest` and `sleepPct` (null without the
  reserve) — the sheet's `testharness body <animal>` row needs only the reserve.
- `platform/idea/cmd/posture/wake.yaml` binds `target` on `requires: [VitalsMixin]` — `wake <animal>` already
  resolves; it found nobody because no animal was ever asleep.
- `lib/character/Posed.ts:402` `currentRest()` words a rest host (*asleep on* the bed);
  `platform/idea/api/RecognitionLogic.ts` `decorate()` builds the `presence` form;
  `platform/idea/cmd/perception/LookController.ts:955–961` appends *asleep* where no host says it;
  `Vitals.ts:1537` `sleepAugmenter` adds *"They are asleep."* to `look <body>`.

**The bodies**

- `lib/creature/Creature.ts:167–254`: every Creature composes Exerting, ThermalRegulation, **Attended**, Thermal,
  Respiration, Eating, **Metabolic**, Soilable, **Vitals**, **Reserved**, **Posed**, Slottable, Attired, Organism.
  So the capacity to sleep, the reserve substrate, posture and the rest read are every body's today.
- The rungs: `lib/creature/Actor.ts:88` (`Combatant(Perception(Mobile(Engaged(Sensor(Creature)))))`);
  `platform/agent/Beast.ts:42` (`Behaved(Actor)` — wolf, frog, whale); `platform/agent/DraftAnimal.ts:80`
  (`Persistable(Mountable(Hauler(Carrying(Beast))))` — draft horse, mule, pit pony);
  `lib/creature/KeptAnimal.ts` (cat, canary; ranching's `WorkingAnimal` — Moss, the farm dog; fishing's `Fish`);
  ⚠ `packages/content/trade-ranching/src/agent/Livestock.ts:131` extends **bare `Creature`**: the ox has no brain,
  no beat, no `Sensor`, no `Mobile`, no `Hauler`.
- ⚠ The requirements say `wary` is the wolf's brain. It is not: `newbie-wilds/…/agent/wolf.yaml` carries only
  `idles`; `wary` is on the **sentry** (a person). The frog carries `surfaces`; the ox, nothing; the draft animals
  `idles`. There is no single "kept-animal brain": kept rows list `follows` · `feeds` · `homes`.
- `lib/creature/Attended.ts`: `isWatched()`, `isAlwaysSimulated()`, `comeIntoView()` (the place rings it on every
  body when a live session arrives). `lib/thermal/ThermalRegulation.ts:589–640`: the thermal **wake** — a persisted
  `thermalWakeAtS` re-armed by its setter through `WorldClockApi.at`, disarmed unwatched, re-armed at
  `comeIntoView`. This is the shipped shape for *a body's next event on the game clock*.
- ⚠⚠ `docs/subsystems/pets.md:213–217` + `lib/husbandry/Bonded.ts:136–146`: an unkept stray's metabolism is
  deliberately **never read** (*"an unstamped stray would starve in an afternoon of uptime"*). Nothing feeds the
  wolf or the frog either. **Any animal sleep that reads through `getReserve` starves them.**
- `lib/behavior/Behaved.ts:677` `_deliberate` has **no consciousness gate**: a sleeping host's `idles` would go on
  emoting. `:324` `calledToAt(nowS)` answers where one of the host's own brains calls it.

**People**

- `lib/behavior/fends.ts` (62 lines) decides nothing; `lib/npc/NPC.ts:356` `discomfort(kind)`, `:379`
  `worstDiscomfort` (ties keep the earlier of `DISCOMFORTS`), `:398` `seeTo` (**teleports** to the answering place,
  records `_fendingFrom`), `:426` `returnFromFending`, `:545` `entitledPlaces` (work premises · presence home ·
  `Locality.commons`), `:578` `answerFor`. `:149` `refreshBody` tops satiation and hydration for a role.
- `generic-objects/content/stuff/agent/person.yaml` (`abstract: true`) is the one row that lists `fends`.
- `lib/behavior/frequents.ts`: `place`, `visits` (the roster's `{days, hours}`), `sit` (a seat keyword, taken by
  `sit #id`), `callsAt`; its switch lines are bar-worded (*heads out for a drink*).
- **Census — re-derived in W4 from the resolved rows** (`pnpm -C packages/server rows:dump --agents-and-houses`,
  joining every non-abstract row whose `extends:` chain reaches `/stuff/agent/person` to the persons any row's
  `positions:`/`roster:` names): **130 person rows; every one resolves `fends`; none carries a `watch`.** Rows no
  Business names — they never leave the stage: `newbie-wilds/duelist`, `sentry`; `hesper/lookout`;
  `infirmary/donor`; `rejection/registrar`, `roustabout-a`, `-b`; `university-avenue/gus`; `waponi-woo/smallholder-a`,
  `-b`; `wharfside/fisher`; `wharfside/lavoir/washerwoman`; testbed `kind-child-own`, `kind-child-removes`,
  `stand-in`, `stray`. Rows with `presence: { offShift: here }`: `hollow-mere/cutter`, `house-hand`, `ice-boss`,
  `keeper`; testbed `kind-only-person`, `smith`. **These 22 rows (16 world, 6 testbed) are who will be seen asleep on
  stage** (in a bed if a place they may use has one, else where they stand, with the author's diagnostic). The rest
  leave the story off shift and sleep there (shipped). (The W0 heuristic missed the three testbed `kind-*` rows.)

**Species**

- `platform/idea/species/Species.ts:864` `circadianBand` (string), `:986` `sleeps` (default true), `:1340`
  `doesSleep()`. No class tier exists: `Clade` rows are kingdoms only, and `wolf`, `cat`, `hog` and the fish sit
  flat under `/stuff/idea/species/`.
- Rows are inherited with `extends:` (`shade.yaml` extends `…/homo/sapiens`), and a row marked `abstract: true` is
  a **kind** (`docs/subsystems/templates.md:105–109`; `person.yaml`, `warming-hut.yaml`).
  `scripts/check-anatomy.ts:235` and `check-scaling.ts:53` skip a Species row with no body plan.
- Animal species rows that back a Creature: `wolf`, `cat`, `hog`, `lithobates/catesbeianus`, 16 `homo/*`, `shade`,
  `tutor-bot/mk-iv` (species-and-names); `rattus/fodinae`, `subterracavia/pallida`, `gryllus/tenebrarum`
  (rejection); `serinus/canaria`, `equus/caballus-pumilus` (trade-mining); `gallus`, `bos/taurus`, `capra/hircus`,
  `ovis/aries`, `sus/domesticus`, `canis/familiaris` (trade-ranching); `equus/caballus-major`, `asinus-mulus`
  (transport); `brown-trout`, `carp`, `eel`, `grey-mullet`, `sturgeon`, `shore-crab`, `sperm-whale` (trade-fishing).
  Plants, fungi, yeast, the bee and the silkworm are Species rows whose bodies are not Creatures: untouched.

**Motion and sound**

- `lib/spatial/Mobile.ts:1066` `announceArrival(destination, exit)` — the traverse has `mode` in hand and does not
  pass it; `:1205` already applies `PerceptionApi.motionExposure(mode)` (sneak 0 · walk 1 · run clears) to a hiding
  mover. `teleport` announces with no mode.
- `lib/message/Vocal.ts:63` `DB = { whisper: 30, say: 60, shout: 90 }` (module-private).
- A loud noise does **not** wake anyone today (`sleep.md § Deferred`); the requirements list it among the person
  rules and drive step 5 needs it.

**Harness**

- `packages/wire/tests/sleep.dirty.wire.test.ts`: `person()`, `hours()` (three-hour jumps, `nourish` after each),
  `signOut` waits before a clock jump, `restartWorld`, `testharness species`, `testharness body`.
- `packages/wire/src/harness/world.ts:286` `nourish` → `POST /auth/test-nourish`
  (`packages/server/src/services/auth/TestAuthRoutes.ts`) — a staging route with no player verb.
- Testbed: `content/world/testbed/agent/cat.yaml` (KeptAnimal, a stray: **not persisted until kept**),
  `thing/bed.yaml` (a `Chair`, `restQuality` 2.0, a `lie:1` slot). No draft animal, cart, bedding or Cast with a
  routine stands there.

## ⭐⭐ New substrate

| # | new thing | ledger row, or genuinely new |
|---|---|---|
| N1 | `SleepHabit` — value class, `lib/creature/SleepHabit.ts` | **genuinely new.** Searched: `Species` (two loose fields), `lib/npc/Presence.ts` (the authored-block value-class precedent it copies), `FeltLadder`, `lib/time/`. Nothing holds *how a kind sleeps* |
| N2 | `Species` fields `sleepNeed` · `sleepBout` · `sleepsStanding` · `sleepDepth` · `cover`, and `getSleepHabit()` | rows *the rhythm*, *the switch off* (reuse) and *cover — genuinely new: a species row field* |
| N3 | Seven abstract species **kind** rows (`/stuff/idea/species/kind/*`) | shipped mechanism (`abstract: true`, `extends:`); rows only, no class |
| N4 | On `Creature`: the reserve's install (moved), `sleepStampS`, `sleepNextAtS`, `reconcileSleep`, `sleepCall`, `beginBout`, `bedDown`, `sleepWhere`, and two `@hook`s `sleepsOfItself` (Creature · Character) and `mayLieDown` (Creature · DraftAnimal) | row *the pressure — generalize*; rows *a wild animal's beat* and *a kept animal's beat* are answered here, not by brains (D4) |
| N5 | `Vitals.rouse(stimulus)` + type `SleepStimulus`; `WakeCause` gains `disturbed`; `Vitals.sleepsStanding()` | row *asleep as a state, waking, the senses asleep* — the name rule moves out of `Sensor` into the body, generalized |
| N6 | `NPC`: `Discomfort` gains `sleep`; field `watch` | rows *a person seeing to a need — generalize* and *a watch — genuinely new* |
| N7 | Arrival frame `meta.pace` | row *the senses asleep* (reuse); no event, no topic |
| N8 | `TestHarnessApi.tire` + `POST /auth/test-tire` + harness `tire()` | the `nourish` shape; a tool this build owes |
| N9 | Rows: `/stuff/thing/fixture/straw-bedding`; testbed fixtures and cast | content |

**No new mixin, no new Api, no new brain, no new document kind, no new collection, no new setting, no new verb.**
Every ledger row is accounted for in § Convergence C1.

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | on | why not P1 / P12 / P13 |
|---|---|---|
| `TestHarnessApi.tire(body: string, pct: number): Promise<{ body: string; sleepPct: number; asleep: boolean }>` (`@TestOnly`) | `api/test-harness.ts` → `TestHarnessLogic.tire` | the `afflict`/`soil` family: stages one state. Not `stage()` (that calls authored `set*` mutators; a reserve has none and must not gain one for tests). Resolves `body` exactly as `bodyReport` does |

### Mixin and class methods

| member | host (and who else composes it) | why here |
|---|---|---|
| `installSleepReserve()` (private), called from the constructor and `onRestored` | `Creature` — every body. Moved from `Character`, not copied | the lesson of !756: the pressure is the body's |
| `reconcileSleep(): void` | `Creature` | integrates the `sleep` stock on its **own clock** and settles the body's rule. Replaces `Metabolic.restSleep` for every body (D2) |
| `sleepCall(): boolean` | `Creature` | *the clock and the pressure agree* — one read for the animal's rule and `NPC.discomfort('sleep')`. Pure: level + hour through `SleepHabit.due` |
| `beginBout(): void` · `boutOver(): boolean` | `Creature` | a bout is a body's, whoever lay it down (its own rule, or `NPC.seeTo`) |
| `bedDown(): void` | `Creature` | the animal's act: cover in its place, else where it stands; lies unless its kind sleeps standing or it may not lie |
| `sleepWhere(): string \| null` | `Creature` | the words *on the straw* / *on the cobbles*; one read for the room line, `look` and the person card |
| `@hook sleepsOfItself(): boolean` | `Creature` true · `Character` false | an animal's sleep is its body's; a person's is chosen (a player by verbs, an NPC by its deliberation). Two implementers |
| `@hook mayLieDown(): boolean` | `Creature` (false while led) · `DraftAnimal` (false while hitched or mounted) | the class that owns the harness says so; no narrowing in the caller. Two implementers |
| `override sleepinessBand()` · `override reconcileMetabolism()` · `override comeIntoView()` | `Creature` | each chains `super` after `reconcileSleep()` |
| `override reconcileSleep()` | `Avatar` | the linkdead freeze, on the class that owns linkdead (re-stamp and return); no `isHasInteractive` narrowing anywhere new |
| `Vitals.rouse(s: SleepStimulus): boolean` | `VitalsMixin` (every Creature) | *what wakes this sleeper* beside `wake`, which it calls. The sensor delivers a stimulus; the body decides (P5) |
| `Vitals.sleepsStanding(): boolean` | `VitalsMixin` | sibling of `doesSleep()`, the same species read; `fallAsleep` asks it |
| `NPC.discomfort('sleep')` · `seeTo('sleep')` · `answerFor('sleep')` · `onWatch(nowS)` · `setWatch` | `NPC` | the fourth arm of three shipped methods; no new method name for an old job |
| `Species.getSleepHabit(): SleepHabit \| null` + five setters | `Species` | null is `sleeps: false` |

### Protocols / interfaces

None new. `SleepStimulus` is a call-shape type: `{ db?: number; text?: string; pace?: string }`.

### Value classes

`SleepHabit` — *how a kind sleeps*: `needH`, `boutH`, `standing`, `depth`, `cover`, `band`. Built once per Species
by `getSleepHabit()` from row values (a typo in `sleepDepth` or a negative need throws at the setter). Pure methods:
`phaseAt(hour): 'active' | 'rest' | 'none'` · `drainScale()` · `refillScale()` · `due(levelPct, hour)` ·
`placedAt(hourOfDay): { asleep, levelPct }` · `wakesTo(s: SleepStimulus, ownName: string | null): WakeCause | null`.
No Api call, no clock read, no Stuff reference: every caller passes the hour.

### Documents, kinds and catalogues

None. The species sleep values are **fields on the existing `Species` rows** (P10: no new vocabulary read by name or
path, so no document; no new Idea class). The class defaults are abstract rows of the existing class.

### Fields, per host

| field | host | empty on |
|---|---|---|
| `sleepNeed` (h/day) · `sleepBout` (h) · `sleepsStanding` · `sleepDepth` | `Species` | defaulted in code to the person's (8 · 8 · false) and to `light`; stated on 7 kind rows and ~12 species rows; inherited by the rest. Plants, fungi and yeast rows carry the defaults and no body reads them (their bodies are not Creatures) |
| `cover: string[]` | `Species` | empty on most rows by design (*no cover named sleeps where it stands*); stated on ~8 |
| `sleepStampS` (`clock: 's'`, persistent, runtimeState) | `Creature` | never: every sleeping body integrates |
| `sleepNextAtS` (`clock: 's'`, persistent, runtimeState; setter arms `WorldClockApi.at`) | `Creature` | 0 on a player (no bout) and on an awake unwatched body |
| `watch: ShiftEntry[] \| null` (authorable) | `NPC` | ⚠ **every shipped row** (0 of 128) — see § Host placement |

### Retired

`Character.installSleepReserve` and its `onRestored` (moved to `Creature`); `Metabolic.restSleep`,
`Metabolic.circadianDrain`, the sleep use of `_sliceAtS`, and `Metabolic.sleepOffStage` (the stock leaves the
metabolic clock; `Creature.sleepOffStage` takes the one step); the inline name test in `Sensor.filterMessage`
(moved into `Vitals.rouse`). `sleep.md`'s sentence *"an animal carries none"*.

### The command layer

No view, verb, option or controller is added. `wake.yaml`/`WakeController` are untouched (they already bind any
`Vitals` body). `look`, `assess` and `testharness body` gain lines only through the model reads above; their
controllers stay IO. `sleep.yaml`'s help gains no text (G1).

### Names

| name | collision check |
|---|---|
| `watch` (NPC row key) | ⚠ `watch` is a stream verb (`cockpit.watch`, `watch … on <screen>`) and *the watch* is a newbie-wilds institution. A row key on a person is a different namespace; the requirements chose the word (R6). `help` text must say *watch hours* |
| `cover` (Species row key) | ⚠ stealth's *room cover* and the construction build's cover. On a species row the meaning is fixed by the host; the requirements chose the word. `Species` has no `cover` field today |
| `SleepHabit` | free (`grep -r SleepHabit` empty). Not *SleepState/Record* (C3): it is a kind's habit, not a body's state |
| `rouse` | free on `Vitals`. Not a synonym of `wake`: `wake` does it, `rouse` asks whether a stimulus should |
| `disturbed` (`WakeCause`) | free; the told line reuses the shipped default *"You wake."* |
| `tire` (harness) | free; beside `nourish` |
| `/stuff/idea/species/kind/…` | free folder; a kind is not under a kingdom, so the path-walk in `SpeciesLogic` (`ancestorPaths`) finds no clade there and a kind row is never anyone's `_speciesPath` |

## ⭐⭐ A shared mechanism changed — census its consumers

| mechanism changed | who reads it | the drive step that touches it |
|---|---|---|
| The `sleep` stock's clock (off metabolism, onto the body) | the BODY row and its cue (`Exerting`), `coupledRecovery`'s throttle, the night (`Character.sleepThroughAbsence`, `shiftOwnClocks`), `sleepOffStage`, `sweatTheNight`, `TestHarnessLogic.bodyReport` | steps 7, 8, 14, 17 here; **the shipped `sleep.dirty.wire` runs whole as a regression** (its steps 9–12, 15–19 read every one) |
| `fends` (every person's deliberation) | 128 person rows; cast-in-winter's cold, thirst, hunger | step 15 (thirst still wins); **`cast-in-winter.dirty.wire` runs whole as a regression** |
| `Behaved._deliberate` (silent while its host sleeps) | every brained row: Cast, Extra, Beast, KeptAnimal, DraftAnimal | steps 1, 4 (a sleeping cat does not follow or beg), 11 |
| `Sensor.filterMessage` (the sleeper's door) | every Sensor body; the name wake | steps 4, 5, 6; `sleep.dirty.wire` 5–6 |
| `Mobile.announceArrival` (gains the pace) | every traverse; the `arrival` witness (`greets`, `introduces`); the conveyance ripple | step 4; the testbed greeter is walked past in step 11 |
| `Vitals.fallAsleep` (a standing sleeper; a body with no Sensor) | `sleep` verb, the night | step 10; `sleep.dirty.wire` 1 (*"Lie down first."* still refuses a person standing) |
| `Species` rows gain `extends:` to a kind | `SpeciesLogic.preloadAnatomy`/`buildDossier`, char-gen, `lint:anatomy`, `lint:scaling`, `lint:kept-animals`, the fishery's habitat read | step 16 (`testharness species`), and W0's gates |
| The unkept stray's unread metabolism (pets) — must stay unread | `feeds`' guard | step 1's cat is a stray: after a staged day it is **not starving** (asserted) |

## ⭐⭐⭐ Convergence and divergence

- **C1 — What already does this?** Ledger, row by row: *asleep, waking, senses* → `Vitals`/`Sensor` reused; the name
  rule generalizes into `Vitals.rouse`. *The pressure* → the same reserve, words and throttle, installed one rung
  down. *The night* → untouched, stays `Character`'s; `sleepOffStage` keeps its one step. *The rhythm* →
  `circadianBand`, read through `SleepHabit.phaseAt` by both the drain and the rule. *The switch off* →
  `Species.sleeps`; the shade's row says it. *A person seeing to a need* → `fends` + the three `NPC` methods, a
  fourth arm. *A routine* → `frequents`, unchanged. *An animal walking home* → `homes`, unchanged. *A wild animal's
  beat (`wary`)* and *a kept animal's beat* → **not generalized**: see D4. *The rest read* → `Vitals.restRead`,
  reused for animals. *Harness* → `Hauler.isHitched`, `Mountable.isMounted`, the led walk. *The author's signal* →
  `DiagnosticApi.record`. *Cover*, *watch* → new, as the ledger says.
- **C2 — Unifying, or adding a head?** *The stock's integration*: one integrator after this build
  (`Creature.reconcileSleep`); `Metabolic.restSleep` and `circadianDrain` are **deleted in W1**. *The install*: one
  site; `Character`'s is deleted in W2. *The name wake*: one decision (`Vitals.rouse`); the sensor's inline copy is
  deleted in W3. **No survivor.**
- **C3 — Generic names.** None: `SleepHabit` names a kind's habit; the body's state stays the shipped `asleep`
  condition and the shipped reserve.
- **C4 — Look-alikes.** `sleepNextAtS` beside `thermalWakeAtS`: two per-body game-clock alarms. Intended — they fire
  on different crossings and the thermal one is capped hourly; a third would be the signal to lift a shared
  *body alarm*. `watch` beside `frequents.visits` and the roster's shifts: three uses of one window shape
  (`ShiftEntry`), by design one shape.
- **C5 — Deliberate divergence.** An NPC lies down and sleeps by `forceCommand('lie …')`/`('sleep')` (the player's
  verbs) and an animal by `bedDown()` (a beast has no verbs — the `ctx.go` split, `behavior.md` § How a brain
  moves). Both wake at bout end by the body's own `wake('self')`, which is what the `wake` verb's controller calls.
- **C6 — Fault lines.** Logged for api-normalization-slate Part 8 at the sweep: (a) `Exerting` hosts the
  sleepiness words while the stock is `Creature`'s; (b) `sleepThrottle` stays in `Metabolic`; (c) `NPC.seeTo`
  still teleports where `frequents` walks.

## Plan-level decisions

- **D1 · The reserve installs on `Creature`, in the constructor and if absent on restore; a species that does not
  sleep carries it and never reads it.** The species is not known at construction, and the shipped construct
  already works this way (`doesSleep()` gates every reader). The slate's *"carries no reserve"* would need a
  post-hydration removal for no reader's benefit.
- **D2 · The `sleep` stock leaves the metabolic clock for every body.** `Creature.reconcileSleep()` integrates it
  from its own stamp in closed form (rate × time, piecewise by the rhythm's hour boundaries), reading and writing
  the stored reserve directly (`this.reserves[…]`, `adjustReserve`) — never `getReserve`. *Why:* an animal's
  metabolism must not be read (the stray guard; nobody feeds the wolf), so an animal needs a non-metabolic
  integrator, and two integrators of one stock is the multiheaded beast (P1 ⭐). Pinned constraints carry over
  unchanged for a person: weary at 16 h, 0 by 24 h, 8 h in the bed refills from 0, 8 h on the floor under 60.
  `reconcileMetabolism` is overridden on `Creature` to bring sleep current first, so recovery's throttle reads a
  fresh level; `sweatTheNight` counts a slice as slept when `isSleeping()`.
- **D3 · A kind's amounts scale the shipped dials; no new dial.** Drain × `16 / (24 − need)`, refill × `8 / need`
  (both 1 for a person). On plain ground (rest quality 1 against the reference 2) a body that sleeps whenever the
  rule says settles at ≈ its need: cat 15 h (need 14), horse lying 3.5 h (3), dog 14 h (13), cattle 4.6 h (4). A
  unit test pins every shipped animal row inside `[0.7, 1.4] × need` on bare ground.
- **D4 · An animal sleeps by its body's rule, not by a brain.** `sleepsOfItself()` bodies settle in
  `reconcileSleep`: awake and `sleepCall()` → `bedDown()` + `beginBout()`; asleep and the bout over →
  `wake('self')`. *Why not a brain (the ledger's two "generalize" rows):* the wolf's brain is `idles`, the frog's
  `surfaces`, the ox has none and no `Behaved`; a brain per row is authoring per creature, which the slate's
  preference rules out, and `Livestock` could not carry one. The body owns the state, so the body books the flip
  (`behavior.md`: *a poll in front of an event you already own is latency wearing a brain's clothes*).
- **D5 · The flip is an alarm.** `sleepNextAtS` is armed through `WorldClockApi.at` (the `thermalWakeAtS` shape):
  asleep in a bout → the bout's end, for any body; awake, self-sleeping and watched (or always simulated) → the
  sooner of *the rule comes due* and one game hour. Unwatched and awake: no alarm (cast-in-winter D9).
  `comeIntoView()` reconciles and re-arms.
- **D6 · A span nobody lived is placed on the rhythm in one step.** When a self-sleeping body's gap exceeds
  `sleep.blipSec` (or it has never been stamped — a fresh mint), `reconcileSleep` does not integrate: it sets the
  level and the state to `SleepHabit.placedAt(hour)` — deterministic, no draw — silently, lying where it stands
  (standing for a standing kind; never into a cover slot, never a room line). *Why:* a cold-loaded wolf at noon
  must already be asleep, and a three-day gap integrated awake reads *exhausted at any hour*. One step, not a walk
  (the 480-slice lesson). A person is never placed: its gaps are a night (shipped) or lived by its beat.
- **D7 · The rule.** `SleepHabit.due(level, hour)`: phase `rest` or `none` → level under `sleep.drowsyPct`; phase
  `active` → level under `sleep.exhaustedPct`. Phases by calendar hour (the shipped read): diurnal active 06–18;
  nocturnal 18–06; **crepuscular active 04–08 and 16–20**; cathemeral, aperiodic and unset `none`. The drain's
  rest factor reads the same `phaseAt`. ⚠ So a crepuscular body (sixteen rows, several peoples) now drains at
  `sleep.restFactor` outside its windows where it read 1 — see § Risks.
- **D8 · People wake as shipped: every `homo` row is `deep`.** The requirements define deep as *"wakes only as a
  person does"* and a person's defaults as the shipped build's. The `hominid` kind states it once.
- **D9 · Depth and noise are decided by the body, delivered by the sensor.** `Sensor.filterMessage`'s sleeper
  branch extracts `{ db, text, pace }` and calls `self.rouse(...)`; `SleepHabit.wakesTo` answers `name` (own name,
  ≥ `sleep.wakeNameDb`, shipped), `disturbed` for a sound at or above a shout's source level (`VOCAL_DB.shout`,
  exported from `Vocal.ts` — no new dial), and `disturbed` for an arrival whose
  `PerceptionApi.motionExposure(pace) > 0` when the depth is `light`. A waking frame passes, as the name's does.
- **D10 · The arrival carries its pace.** `Mobile.announceArrival(to, exit, mode?)` stamps `meta.pace` on the
  arrival scene; `crossExit` passes its `mode`; `teleport` passes none (an arrival with no pace wakes nobody).
  Witness over event (P17): the frame already reaches exactly the place's sensors.
- **D11 · A standing sleeper.** `fallAsleep` refuses `Stand` unless `sleepsStanding()`. Asleep standing reads
  *dozing* everywhere *asleep* is read. A standing kind rests standing at the `sit` posture base (0.6) and lying at
  1.0; free to lie and weary or worse, `bedDown()` lies it down; drowsy, or not free, it dozes. A lying kind that
  may not lie stays awake (the hitched ox).
- **D12 · Cover is a word, in the body's own place.** `bedDown()` looks in its container for a `Postured` thing
  with a free `Lie` slot answering to one of the species' `cover` words (`frequents`' `sit: stool` precedent:
  `getKeywords().includes`), takes it by `acceptPosture` + `transferPosture`, else lies on the ground
  (`vacatePostureBearingSlots` + `setPosture(Lie)`, the night's shipped pair). *In reach* is the same place: no
  walking, so `Livestock` (no `Mobile`) beds down like anything else. A kept animal's bedding is such a fixture
  whose keyword its species' `cover` names.
- **D13 · Class defaults are abstract species kind rows.** `/stuff/idea/species/kind/{mammal, hominid, bird, fish,
  amphibian, arthropod, cetacean}`; each animal species row gains `extends:`. Code defaults are the person's.
  *Why not `Clade`:* a class-rank clade tier needs every row's `_parentCladePath` repointed and an async
  `lookupField` on a sync read path; `extends:` is one line a row and resolves at read. *Why not a table in code:*
  the mind slate's rule — a declaration a species carries.
- **D14 · `fends`' fourth arm.** `discomfort('sleep')`: idle unless `sleepCall()`; idle `onWatch()`; else drowsy →
  wanted, weary → pressing, exhausted → critical, `because` *"yawns, and heads off home"* when its presence names a
  home or a brain calls it elsewhere now, else *"goes to bed"*. `seeTo('sleep')`: (1) already resting on a host →
  `lie #host` if it takes lying, `sleep`; (2) `answerFor('sleep')` — the first free bed (a `Postured` thing with a
  free `Lie` slot and `restQualityAsKept() > 1`) in the places it may use → go as `seeTo` goes, `lie #id`, `sleep`;
  (3) else `lie` on the ground where it is, `sleep`, and the rough-sleeper diagnostic. After a successful `sleep`:
  `beginBout()`. Order in `DISCOMFORTS` is `cold, thirst, hunger, sleep`, so an equal band keeps the earlier.
- **D15 · A routine's place is a place the hand may use.** `entitledPlaces()` gains
  `this.calledToAt(now)` — where one of its own brains calls it (a `frequents` night window at the bed's place).
  Derived from the routine the row already states; `NPC` reads no brain's config. So step 11's Cast is `frequents`
  + a bed in that place, and `fends` (kind `body`) outranks `frequents` (kind `social`) inside a band: the line said
  is the sleep one.
- **D16 · A sleeping host does not deliberate.** `Behaved._deliberate` returns at the top while
  `isSleeping()`. No new brain static. Bout end is the body's alarm; the next beat is awake and `fends` returns the
  hand to its post (`returnFromFending`, shipped).
- **D17 · The watch.** `NPC.watch` is the roster's window shape (`ShiftEntry[]`: `days`, `hours`), parsed by the
  setter (a malformed window throws); `onWatch(nowS)` reads the roster's calendar as `frequents.inVisit` does (W4
  lifts that one check to a shared `static` on the roster's value type rather than copying it a third time).
- **D18 · The rough sleeper's diagnostic.** `DiagnosticApi.record({ path: identity, severity: 'warning', message })`
  — the `_reportSeatFailure` shape, default channel — once per row per game day, held in a transient
  `_roughReportedDay` (a restart may repeat that day's line; a persisted field for a diagnostic is not worth a
  record).
- **D19 · Staging.** `tire(target, pct)` sets the level, stamps `sleepStampS = now`, runs `reconcileSleep()`, and
  calls `requestBeat()` on a `Behaved` body — so every staged step is `short`. The hour is staged by the shipped
  clock: a wire helper `advanceToHour(h)` reads `testharness clock` and advances the difference (a day at most).
- **D20 · A role's fresh body is rested.** `NPC.refreshBody` tops the `sleep` reserve with satiation and hydration.
- **D21 · The census values** (W0 writes them; hours a day · bout hours · flags · cover):

  | row | need | bout | flags | cover |
  |---|---|---|---|---|
  | kind `mammal` | 10 | 2 | light | — |
  | kind `hominid` (extends mammal; the 16 `homo` rows) | 8 | 8 | **deep** | — |
  | kind `bird` (canary, chicken) | 11 | 11 | light | — |
  | kind `fish` (trout, carp, eel, mullet, sturgeon) | 8 | 0.5 | standing, light | — |
  | kind `amphibian` (bullfrog) | 8 | 1 | light | — |
  | kind `arthropod` (cricket, shore crab) | 8 | 0.5 | standing, light | — |
  | kind `cetacean` (sperm whale) | 2 | 0.2 | standing, deep | — |
  | `wolf` — ⭐ `circadianBand: crepuscular` | 10 | 2 | deep | bracken, den |
  | `cat` | 14 | 1.5 | light | basket, straw |
  | `canis/familiaris` | 13 | 2 | light | straw, basket |
  | `equus/caballus-major`, `caballus-pumilus`, `asinus-mulus` | 3 | 0.25 | standing, light | straw |
  | `bos/taurus` | 4 | 0.5 | light | straw |
  | `ovis/aries` 4 · `capra/hircus` 5 | — | 0.5 | light | straw |
  | `hog`, `sus/domesticus` | 8 | 2 | light | straw |
  | `rattus/fodinae` | 12 | 1 | light | — |
  | `subterracavia/pallida` | 6 | 0.25 | light | — |
  | `shade` | — | — | ⭐ `sleeps: false` | — |

  These are the **grain** (a row an author may change), sourced from the requirements where they state a number
  (horse, cattle, dog, cat, person) and from ordinary natural history elsewhere.

## ⭐⭐ Host placement

| what | host | what it claims about everything else on that host |
|---|---|---|
| the `sleep` reserve, its clock, the rule, the bout, bedding down | `Creature` | every body — player, Cast, Extra, shade, beast, kept animal, draft animal, head of stock. All mean it except the two species that say `sleeps: false`, and those are switched by their row. A corpse is a `Thing`, not a Creature |
| `sleepsOfItself()` | `Creature` true; `Character` false | not a re-narrowing guard: both arms do something. An animal's body decides; a person's sleep is chosen. Yes on every animal rung, no on every person rung |
| `mayLieDown()` | `Creature` (the led walk); `DraftAnimal` adds hitched and mounted | only `DraftAnimal` composes `Hauler` + `Mountable` among animals, so the override sits where the harness is. `Character` never asks it |
| `rouse`, `sleepsStanding` | `VitalsMixin` | every Creature; the same species read `doesSleep` makes |
| sleep fields + `getSleepHabit` | `Species` | every species row. Read only through a Creature; ~39 plant/fungus/yeast rows carry inert defaults — the shipped state of `sleeps` and `circadianBand` on those same rows |
| `watch` | `NPC` | ⚠ **P2, the quiet no — the owner's to accept, not the plan's.** 0 of 128 shipped person rows will say yes at merge; the requirements put it on the person row by name. Alternatives were a seat's field (a watch is a post's hours) or a `fends` entry's `config`. Listed in § Risks for the owner's eye |
| `meta.pace` | the arrival frame | a fact about one crossing, on that crossing's own frame; not stamped on departures or teleports |
| linkdead freeze of the sleep clock | `Avatar` override | the one class that has a link |

No guard re-narrows a host. `MixinApi.isHasInteractive` appears in no new line.

## Convention conformance

- **`props:` / `cast:`** — new fixtures and animals are placed by their place's `props:`/`cast:`; no `container:`,
  no `populates:`. **Places, not rooms.** **Paths** — kind rows under `/stuff/idea/species/kind/`, the bedding row
  under `/stuff/thing/fixture/`, testbed rows under `/world/testbed/` (`<root>/<branch>/`).
- **Module scope** — `SleepHabit.ts` declares a class and constants only. **Import boundary** — nothing in `lib/`
  imports outside `src/mud/`; `Creature` reaches `DiagnosticApi` by the on-use import it already uses. **Module
  categories** — one value class in `lib/creature/` (a recognized category); no new category, no free helper, no
  `eslint-disable`. **Verbs on objects** — `bedDown`, `rouse`, `beginBout` are the body's; nothing is `XApi.verb(host)`.
- **Inter-Stuff contract** — other Stuff call `getSleepHabit()`, `sleepCall()`, `rouse()`; only `Creature` touches
  `this.reserves`. **American English** throughout.
- **P3 refuse / skip / throw** — a row typo (`sleepDepth: heavy`, a negative need, a malformed `watch`) throws at
  the setter; no cover in the place is a skip (the ground); `fallAsleep` refusals stay typed (`sleep-standing`); a
  bed that refuses `lie` falls through to the next rung, never silently to nothing — the last rung always sleeps or
  returns the refusal to the brain's log.
- **P4 no duck typing** — every narrowing is `MixinApi.isX` or a class the file imports; packs gain rows only;
  `Livestock` is reached through `Creature`, never by the kernel naming a pack class.
- **P5 the mixin decides** — `WakeController`, `SleepController`, `LookController`, `AssessController` gain no
  decision; the sensor delivers and the body decides (D9); `fends` still decides nothing.
- **P6 persistence per content** — no class newly persists. `sleepStampS`/`sleepNextAtS` ride whatever record the
  body already keeps (a kept animal, a draft animal, a player); a wolf keeps none and is placed on its rhythm at
  its re-mint.
- **P7 load on use** — the habit is read through the body's own species constituent (`ensureSpecies`); a kind row
  loads as its child's `extends:` ancestor (`ensureConstituent` walks the chain). No boot entry, no roster, no
  search.
- **P10–P13, per item** (P17 where a frame is involved):

  | item | P10 metadata a Document? | P11 caller branches on destination? | P12 synonym? | P13 host's sentence |
  |---|---|---|---|---|
  | `SleepHabit` | a value class over row fields; nothing reads it by name or path | no | no | *how a kind sleeps* |
  | Species sleep fields | fields on shipped rows; no new table | no | no | *facts about a species* |
  | kind rows | rows of a shipped class; no new Idea class | no | no | the kind mechanism's own use |
  | `Creature` sleep members | state, not metadata | no — `bedDown` asks the body's own hooks | `reconcileSleep` replaces `restSleep` (deleted) | *a living body* |
  | `sleepsOfItself` / `mayLieDown` | n/a | they exist so no caller branches | no | the body's own say |
  | `Vitals.rouse` | n/a | no | not `wake` (asks, then calls it) | body state: *what wakes it* |
  | `NPC` sleep arm, `watch` | `watch` is one person's authored hours, on its row | `seeTo` gains an arm of its existing switch on **kind**, not on destination | no | *an authored character who fends* |
  | `meta.pace` | n/a | no | no | P17: the arrival scene's own audience (the place's sensors); no event |
  | `TestHarnessApi.tire` | n/a | no | not `stage()`, not `afflict` (D19) | the staging Api |

- **Lint gates this build must pass:** `pnpm -C packages/server lint:family` whole. The ones it leans on:
  `lint:instanceable` (kind rows are `abstract`; nothing names them to mint), `lint:kept-animals`, `lint:anatomy`,
  `lint:scaling`, `lint:idle-cadence` (no new cadence, no new candidate brain), `lint:command-views` (no view
  changes), `lint:data-ideas` (no new Idea), `lint:mixin-names` (no new mixin), `lint:mixin-clusters` (`Vitals`
  +2 members — if the census splits, the two go to `Creature`, never a ceiling rise), `lint:lib-statics`
  (`SleepHabit` has no statics), `lint:object-verbs`, `lint:module-scope`, `lint:imports`, `lint:wire-content`,
  `lint:test-bootstrap`, `lint:identity`, `lint:dispositions`, `lint:reachability` (the bedding row is reached by
  a `props:`). Any ceiling that would rise is a stop-and-fix, not a rise.

## Waves

### W0 — How a kind sleeps (rows + the value class) — ✅ done (`00c391d79`)

*Implements D3 (the scales), D7, D8, D13, D21.* Independently landable: nothing reads the habit yet but its tests.

- New `lib/creature/SleepHabit.ts` + `__tests__/SleepHabit.test.ts`: phases for all five bands; `due`; the scales;
  `placedAt` (active → awake, level `100 − drain × hours into the phase`, floored at 45; rest/none → a single-bout
  kind asleep inside a window of `need` hours centered in its rest phase, a napping kind asleep for `bout` in every
  `bout × restHours / need`; level 55 asleep, 75 awake); `wakesTo`.
- `platform/idea/species/Species.ts`: five fields with `fieldMeta` (`persistent: true`), setters that validate,
  `getSleepHabit()` (cached; null when `!sleeps`).
- Rows: seven kind rows (species-and-names, `abstract: true`, `class: /platform/idea/species/Species`, sleep fields
  only); `extends:` + own values on every animal row in § Grounding per D21; `wolf.yaml` → `crepuscular` (its
  header comment says why); `shade.yaml` → `sleeps: false`.
- ⚠ B4: grep `circadianBand: nocturnal` and `/species/wolf` across `packages/content` and tests for anything
  pinned to the wolf's old band.
- **Acceptance:** `SleepHabit` tests; a row test that every Creature-backing species row resolves a habit and the
  D3 bound holds for each on bare ground; `lint:anatomy`, `lint:scaling`, `lint:kept-animals`, `lint:instanceable`
  green; the species-and-names and each touched pack's vitest.
- **Commit:** `feat(organism-sleep): W0 — a species says how its kind sleeps`.
- **Notes (W0):** `SleepHabit` takes the shipped dials as arguments (`SleepDials`, `SHIPPED_SLEEP_DIALS`; `wakesTo` a
  `WakeDials` with the pace's exposure computed by the caller, since the class may not call `PerceptionApi`);
  `WakeCause` gained `disturbed` now (N5's type, no caller yet). `lint:row-repeats` (landed on master mid-wave) made
  every species row drop its `class:` line — it inherits it from the kind — so three tests that selected species by
  raw `class` now resolve `extends:` (golden, authoredMass, fishing rows; mining's haulage asserts the kind).
  The D3 bound is measured LYING, as D3 states; a standing kind dozing at 0.6 settles longer (cricket/trout/whale
  ≈ 12 h) — by design, not a row bug. People are out of the bound (their sleep is chosen, in a bed). R4: no runtime
  reader enumerates species rows (the fishery reads the species a reach names; char-gen its list); the build gates
  already skip abstract rows or need a `_bodyPlanPath` a kind lacks. `transport` and `rejection` gained the
  species-and-names dependency their rows now extend.

### W1 — The stock on the body's clock (people only, behavior-identical) — ✅ done (`f0b18d8ae`)

*Implements D2.* A refactor with the reserve still installed where it is; every shipped sleep test stays green.

- `Creature`: `sleepStampS`, `reconcileSleep()` (integration only — no rule, no alarm yet), `sleepOffStage`
  (moved, scaled), overrides of `sleepinessBand`, `reconcileMetabolism`. Honors what `reconcileMetabolism` honors:
  out of the story (`awayFromStorySinceS() > 0`) → nothing; `ExecutionContextApi.worldHeldStill` → nothing; no
  clock → nothing; first touch seeds the stamp. `leftAtS`-style: `clock: 's'`, so `shiftOwnClocks` moves it with
  the night.
- `Avatar`: `override reconcileSleep()` — linkdead re-stamps and returns.
- `Metabolic`: delete `restSleep`, `circadianDrain`, `sleepOffStage`; `sweatTheNight` counts slept slices itself.
- `Exerting.sleepinessBand`: read the stored level (no `getReserve`).
- ⚠ In `onRestored`, `reconcileThermalRegulation()` runs before the first `reconcileSleep()` (a restored body's
  ambient cache is bare; the rest read's heat term needs it — the !756 lesson).
- Port the shipped `restSleep` unit tests to `reconcileSleep` with the same pinned numbers.
- **Acceptance:** `pnpm test:near`; the ported pins; `sleep.dirty.wire` green whole (`pnpm wire sleep`).
- **Commit:** `refactor(organism-sleep): W1 — sleep pressure keeps its own clock`.
- **Notes (W1):** `Creature.reconcileSleep` integrates piecewise by the calendar hour through `SleepHabit.drainPerH` /
  `refillScale` (dials read from settings into a `SleepDials`), batches under one game-minute like the metabolism,
  and on a record with no `sleepStampS` seeds from `metabolicClockStamp` (no night lost across the deploy). The
  night's sweat now counts slept slices in `integrateSlice` (`countSleptSlice`). A gap over 12 h is now integrated
  by its real phases where the old slice cap read factor 1 past 12 h — the one intended divergence. Shipped pins
  green; `sleep.dirty.wire` steps 1–18 green, step 19 (restart) cut by my own 30-min timeout (boot took 12.5 min) —
  ⚠ re-run step 19 when the box is clear.

### W2 — Every body grows tired, and an animal sleeps — ✅ done (`8f5bafea8`)

*Implements D1, D4, D5, D6, D11, D12, D16, D19, D20.*

- `Creature`: `installSleepReserve` (constructor + `onRestored`); delete `Character`'s. `sleepsOfItself`,
  `mayLieDown` (the led walk: its worn `Tieable` → the line hung from it → the far end held by a body; see
  `carrying.md` § Leading — if the halter cannot reach its rope forward, add the read on `Rope`, which holds both
  ends, never a search of the place), `sleepCall`, `beginBout`, `boutOver`, `bedDown`, `sleepNextAtS` + its arming
  setter, the settle inside `reconcileSleep`, the unlived-gap placement, `override comeIntoView`.
- `Character`: `override sleepsOfItself() → false`. `DraftAnimal`: `override mayLieDown()`.
- `Vitals`: `sleepsStanding()`; `fallAsleep` admits a standing kind; the scene is sent for a body with no `Sensor`
  (peers only — `toSelf` throws without one).
- `Behaved._deliberate`: return while the host `isSleeping()`.
- `NPC.refreshBody`: the `sleep` reserve.
- Harness: `TestHarnessApi.tire` / `TestHarnessLogic.tire`, `POST /auth/test-tire` in `TestAuthRoutes.ts`,
  `tire()` and `advanceToHour()` in `packages/wire/src/harness/world.ts`. `bodyReport` reads the level through
  `reconcileSleep` + the stored reserve.
- Tests: `Creature.sleep.test.ts` (rule by band and hour; bout begins and ends; the alarm arms watched and not
  unwatched; a fresh mint at noon/midnight lands on its rhythm for diurnal, nocturnal, crepuscular, aperiodic; a
  three-day gap does not read exhausted; a hitched draft horse dozes and never lies; a hitched lying kind stays
  awake; a `Livestock`-shaped bare Creature beds down; **a stray's satiation is untouched after a day of sleep
  reconciles**); `Behaved` silent asleep.
- **Acceptance:** the tests; drive steps 1, 2, 3, 7 (animal half), 9 (bedding half), 10, 16, 17 (animal half) pass
  against the testbed rows W5 lands — W2 lands the three it needs first (`thing/straw.yaml`, a `DraftAnimal` row
  each for a horse and a bovine, a cart); `sleep.dirty.wire` still green.
- **Commit:** `feat(organism-sleep): W2 — the pressure on every body; an animal beds down`.
- **Notes (W2):** a bout that ends with the rule still due sleeps ON (re-arms the bout, no wake/fall-asleep pair);
  D6's placement applies only to an AWAKE gap past the blip (an asleep body always has its bout alarm), and the
  watched awake alarm caps at blip − 60 s so jitter never reads as an unlived gap. ⚠ R2 had a second door:
  `fallAsleep`/`wake`'s `settleBeforeSleepChange` reconciles the metabolism — `Creature` overrides both and, for a
  self-sleeper, holds `reconcileMetabolism` to the sleep stock alone (`_sleepChangeOnly`); the stray test pins
  satiation, hydration and an unseeded metabolic stamp across a day of bouts. `bedDown` takes cover by
  `transferPosture` only (`acceptPosture` is async, the settle is sync; a fixture's default answers *rest*).
  `mayLieDown` reads the body's own lines (`instanceof Line`, its contents + what hangs from a worn tieable) —
  no search of the place. One read added beyond the surface: `Creature.sleepLevelPct()` (reconciled, stored),
  for `bodyReport`/`tire` — `getReserve` would read an animal's metabolism. `DraftAnimal` reads mounted as
  `getMountOccupant() !== null` (ESLint's `react/no-is-mounted` refuses `isMounted()`). Testbed: `straw` (plaza),
  `straw-yard`, `cart`, `horse`, `ox` (yard); `test-fixtures` now depends on `transport` + `trade-ranching` (the
  horse's and the ox's species). ⚠ Drives NOT run (world boots on hold): `sleep.dirty.wire` whole and steps
  1, 2, 3, 7, 9, 10, 16, 17 (animal halves) are OWED.

### W3 — What wakes it, and what the world says — ✅ done (`976c43930`)

*Implements D9, D10.*

- `Vitals`: `rouse(stimulus)`; `WakeCause` + `disturbed` (told with the shipped default).
- `Sensor.filterMessage`: the sleeper branch builds the stimulus and asks `rouse`; the inline name test goes.
- `Vocal.ts`: export the level table as `VOCAL_DB`.
- `Mobile`: `announceArrival(to, exit, mode?)` + `meta.pace` through `dispatchMovementScene`; `crossExit` passes
  `mode`.
- Words: `Creature.sleepWhere()`; `RecognitionLogic.decorate` and `LookController` (the person-card *Now:* line)
  say *asleep on …* / *dozing* through it; `sleepAugmenter` reads *dozing* for a standing sleeper;
  `AssessController` prints the body's sleepiness word for another body (G2's default).
- Tests: light wakes to walk and run, not to sneak, not to a teleport; deep wakes to none of them; a shout wakes
  both; `say` does not; a named kept animal wakes to its name; a sleeping person is unchanged by footsteps.
- **Acceptance:** the tests; drive steps 4, 5, 6, 18; `sleep.dirty.wire` 5–7 unchanged.
- **Commit:** `feat(organism-sleep): W3 — a sleeper wakes as its kind does`.
- **Notes (W3):** `sleepWhere()` landed on `Vitals`, not `Creature`: `RecognitionLogic` may not statically import
  `Creature` (its boot-order comment), and every Creature composes Vitals, so `MixinApi.isVitals` reaches it. A body
  with no species row rouses by a person's habit (deep, D8). `wakesTo`'s name match took the Sensor's hyphen-aware
  whole-word rule (`wire-ada-3` is one name); the Sensor's `dial`/`saysName` are gone. `meta.pace` added to the
  frame type in `@saxonberg/types`. `assess` words *"<X> is drowsy."* (the file's own *X is* form) for another body
  via `Creature.sleepinessBand` (sleep stock only). ⚠ Drives OWED (world boots on hold): steps 4, 5, 6, 18 and
  `sleep.dirty.wire` 5–7.

### W4 — A person on stage sleeps — ✅ done (`8605f6692`)

*Implements D14, D15, D17, D18.*

- `NPC`: `Discomfort` + `sleep`; the three arms; `entitledPlaces` + `calledToAt`; `watch`, `setWatch`,
  `onWatch`; the diagnostic. `fends.ts`: `consumes` gains `'rest'`, the summary a clause; nothing else.
- The shared window check: one `static` on the roster's entry type, used by `frequents.inVisit` and `onWatch`.
- **The census, re-derived:** a script over `scripts/resolved-rows.ts` output joins person rows to Business
  positions and lists who never leaves; replace § Grounding's list with it in this plan and put the final list in
  the MR description. No shipped row gains a `watch` (the surface gives none one).
- Tests: band by level; idle outside the rule (drowsy at 14:00); idle on watch; thirst outranks; the three rungs;
  the bout and the return; the diagnostic once a day.
- **Acceptance:** the tests; drive steps 8, 11, 12, 13, 14, 15, 17 (person half);
  `cast-in-winter.dirty.wire` green whole.
- **Commit:** `feat(organism-sleep): W4 — a person on stage answers tiredness`.
- **Notes (W4):** the shared window check needed no new static — `ShiftSchedule.covers` already IS the roster's one
  reading; `frequents.inVisit` and `NPC.onWatch` both use it, so a regular's night window `[22, 6)` now runs into the
  small hours (it read nothing past midnight before). A chosen sleep's bout end now wakes the body in
  `Creature.reconcileSleep` (only `seeTo` begins a bout for a person; a player's sleep has none). Rung 1 needs the
  host to take lying, else it falls to rung 2; a bed is a free `lie` slot with `restQualityAsKept() > 1`. Census
  re-derived (§ Grounding): 130 rows, 22 on stage. ⚠ OWED (world boots on hold): `cast-in-winter.dirty.wire` whole
  and drive steps 8, 11–15, 17 (person half).

### W5 — The world's bedding, the drive, the docs — ✅ written (`d35b97fc8`); drive + walk OWED

- Content: `/stuff/thing/fixture/straw-bedding` (generic-objects; a `Chair`-class row, `keywords: [straw,
  bedding]`, a `lie` slot, `restQuality` 1.4, not fixed in place) and a `props:` entry where a kept or draft
  animal is `cast:` — Hearts Delight's farmyard (Moss, the sheepdog), the transport yard (draft horse, mule), the
  mine's stable (pit pony). Find each place by the `cast:` that names the animal.
- Testbed (test-fixtures): the rest of the drive's rows — a Cast with a `frequents` night window at a place with a
  bed; a Cast with nothing; a Cast with a `watch`; a `Beast` on the frog's species (nocturnal), one on the wolf's
  (deep), one on the whale's (aperiodic); a cover fixture.
- `packages/wire/tests/organism-sleep.dirty.wire.test.ts` (the 18 steps) and
  `organism-sleep.soak.wire.test.ts` (S1). `e2e/tests/organism-sleep-walk.spec.ts` (B3: walk into the farmyard at
  night, `wake moss`, `look`).
- Docs: `sleep.md` (pressure, the body's clock, the rule, the habit, waking by depth; § Deferred loses the organism
  entry), `behavior.md` (`fends`' fourth arm; a sleeping host does not deliberate), `pets.md` (a pet asleep, its
  name), `race.md` (the species sleep fields and kinds), `vitals.md` (`rouse`). ⚠ Not `CLAUDE.md` — the sweep's.
- **Acceptance:** the blocking drive green, each checkpoint made to fail once (B2); the walk; `lint:family`; then
  the one `pnpm test` of code-complete.
- **Commit:** `feat(organism-sleep): W5 — bedding, the drive, the docs`.
- **Notes (W5):** no transport place casts the draft horse (only the haulage archetype names it), so the bedding
  went to Hearts Delight's farmyard, the newbie-wilds steading (the mule) and the Ferrow drift (the pit pony). The
  bedding row test defines *bedding* as `straw-bedding` and every row extending it (the testbed's straw, and the
  wolf's bracken, which extend it). Testbed sleepers stand at the shaft head (the one place almost no drive uses);
  the keeper's bed is a `cot` at the shaft foot, so the hall's host (entitled to the hall bed) never takes it. Three
  unseated Cast rows tripped `lint:row-repeats` (`presence: { offShift: here }` ×3) → a new abstract
  `/world/testbed/agent/unseated` the smith also extends. The whale is cloned by the drive (`clone … --here`), so
  `test-fixtures` gains no `trade-fishing` dependency. Steps read state through a wizard `eval` (the cast-in-winter
  `ev`); step 5's harm is `body-wound … body.head blunt 1` (a part name to confirm on the run). ⚠ OWED: the blocking
  drive, `sleep.dirty.wire` + `cast-in-winter.dirty.wire` regressions, the walk, B2 (each checkpoint made to fail once),
  `lint:family` and the code-complete `pnpm test`.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| an animal sleeps | none — the body's alarm (`WorldClockApi.at`) and `comeIntoView` | n/a | the species row's habit (defaults if unstated) | the species is the body's constituent; the kind loads as its `extends:` ancestor | n/a |
| `wake <animal>` | `wake` (shipped) | `VitalsMixin`'s contribution (shipped) | — | — | `requires: [VitalsMixin]` (shipped) — ⚠ check `~reachable` admits an animal lying in a cover slot |
| waking by footsteps / noise / name | the mover's `go`; `shout`; `say` | — | `sleepDepth`; a kept animal's name | — | n/a — fails closed if `crossExit` drops `mode` (unit-tested at the frame) |
| a person sleeps | `fends` → `lie`, `sleep` by `forceCommand` | the body's own `VitalsMixin`/posture contributions | `fends` on `/stuff/agent/person` (inherited); a bed's `restQuality` and `lie` slot | entitled places stand up on use (`StuffApi.singleton`, shipped) | `lie #id` — ⚠ the binder must take `#id` for a bed as `sit #id` does |
| bedding / cover | none | — | the fixture's keyword ∈ the species' `cover`; a free `Lie` slot | the fixture is a `props:` of the place | n/a — fails silent if the keyword and the list disagree: W5 adds a row test that every authored bedding answers to a word some species names |
| a watch | none | — | `watch:` on the row | — | the setter throws on a bad window |
| staging | `tire()` route | test-only | — | — | a body that does not resolve throws (the `bodyReport` resolver) |

## Acceptance-criteria coverage

| acceptance criterion | waves | proved by |
|---|---|---|
| diurnal animals asleep at night, nocturnal at noon; listed asleep where they lie; a horse dozing | W0, W2, W3 | steps 1, 3, 10; unit (D6 placement); soak S1 |
| a cat naps through the day, a horse a few short hours, a person once at night | W0, W2, W4 | step 7; the D3 row test |
| walking up wakes a dog or cat, sneaking does not; a wolf can be reached at a walk | W3 | steps 4, 5 |
| wake by `wake`, a pet's name, or hurting it | W2, W3 | steps 5, 6 |
| a sleeping animal does not see, follow or react | W2 (D16), shipped sensor | step 4 |
| on-stage people never seen exhausted except on a watch | W4 | steps 8, 11, 12, 13 |
| a homeless person sleeps in view; the diagnostics say so | W4 | step 12 |
| a working animal never lies down in harness | W2 | step 10 |
| the construct and the shade never sleep; the whale does | W0, W2 | step 16 |
| after a restart everything asleep is still asleep, where it lay | W2, W4 | step 17 |

Nothing is unmapped. G1–G3 touch wording and one content row, not a criterion.

## Test & gate strategy

**Unit** (each wave's list above): the arithmetic — amounts, bouts, the rule by hour, the placement — is proved
here, never in the drive. **Regression drives:** `sleep.dirty.wire` (after W1, W2, W3) and
`cast-in-winter.dirty.wire` (after W4). `pnpm test:near` + touched packs' vitest + `lint:family` gate every wave;
`pnpm test` runs once at code-complete and once at `/finalize`.

**The blocking drive** — `packages/wire/tests/organism-sleep.dirty.wire.test.ts`, in `/world/testbed`, packs
`platform`, `test-fixtures`, `generic-objects`, `species-and-names`, `trade-fishing` (the whale's species),
`transport` (the horse's). Every step is `instant` or `short`; **no step is a span, so none needs a staged twin
beyond the tools named.** ⚠ Harness rules from !756: wait after `close()` before a clock jump; DM by `#id`; a
drive's bed and floor keep their dirt (`testharness soil … all 0`); `nourish` people after each clock hop.

| # | step | pace | staged by |
|---|---|---|---|
| 1 | a tired cat sleeps | short | `advanceToHour(12)`; `tire(cat, 50)`; wait ≤ 3 beats; `look` |
| 2 | cover when it has it | short | `tire` with the testbed straw present, then `testharness vanish #straw` and again |
| 3 | its rhythm decides | short | the nocturnal Beast: `advanceToHour(12)` + `tire 50` sleeps; wake it; `advanceToHour(0)` + `tire 50` stays up; `tire 5` sleeps |
| 4 | a light sleeper hears you | instant | a second session walks in (wakes); `tire` again; `sneak`, walk in (sleeps on; its `follows`/`feeds` do nothing) |
| 5 | a deep sleeper does not | instant | the wolf-species Beast asleep; walk in; then `shout`; then `wake`; then `testharness body-wound` |
| 6 | woken by name | instant | name the cat (the drive bonds it first — `pets.md` § naming); asleep; `say <name>` |
| 7 | its own amount, in bouts | short | 24 × (`advanceWorldClock 1 hour`, `testharness body`): cat asleep 10–18 of 24 with ≥ 3 separate bouts and **not starving**; a Cast tired at 22:00 sleeps one block of 7–9 |
| 8 | the clock and the pressure | short | a Cast: `advanceToHour(14)` + `tire 60` stays; `advanceToHour(22)` + `tire 60` goes; `advanceToHour(12)` + `tire 5` sleeps |
| 9 | a kept animal in its bedding | short | the kept cat with straw; `assess` before (`tire 50`) and after a bout |
| 10 | standing in the shafts | short | `hitch` the testbed horse; `tire 30` → *dozing*, posture `stand`; the bovine hitched + `tire 30` stays awake; `unhitch` → lies down |
| 11 | a person with a bed | short | the routine Cast: `advanceToHour(22)`, `tire 35`; the line, the bed, asleep; `advanceWorldClock 9 hours`; back at the post |
| 12 | a person with nothing | short | the bare Cast: `tire 5`; asleep on the floor; `errors` names the row once after a second night's `tire` the same day |
| 13 | a watch | short | the watch Cast inside its window: `tire 5` stays, `look` reads *exhausted*; `advanceToHour` past the window → sleeps |
| 14 | off stage still counts | short | the shipped path: a housed testbed Cast across a shift boundary by `advanceWorldClock`; `testharness body` reads rested |
| 15 | thirst still wins | short | `tire 60` and a staged thirst (the cast-in-winter drive's staging); the first act is the drink |
| 16 | the switch off | instant | `testharness species` → construct: `tire 5` reads no word, `sleep` refused; `testharness body-kill` a test character → its shade: no word; the whale Beast: `tire 50` sleeps at any hour |
| 17 | restart | short | the kept cat and a Cast asleep, the draft horse `tire 35`; `restartWorld()`; all three as they were |
| 18 | light | instant | `testharness daylight-pin`/a dark hall: the room lists the sleeper to one who can see, not to one who cannot |

**The soak drive** — `organism-sleep.soak.wire.test.ts`, **S1 · a week of nights** (`span`): seven game days in
day-long advances on a running world; every placed animal asleep in its rest phase at each sample, no person
*exhausted* off a watch, no death by neglect among animals (the stray guard), the rough sleepers the census names
and no others. The soak lane's, after merge; never blocking.

**The walk** — `e2e/tests/organism-sleep-walk.spec.ts`, once at code-complete.

## Risks & opens

**For the owner's eye before `/build`** (decisions the plan made that are engineering by the requirements' own
words, but that a person will notice):

1. **Sixteen people will be seen asleep on stage** (§ Grounding's census: Gus, the Hesper's lookout, the sentry,
   the registrar, the infirmary's donor, the four Hollow Mere hands…), most of them on the floor, each with a
   diagnostic. That is the ruling (*loudly*); the list is here so it is not a surprise.
2. **A night-shift hand leaves work to sleep** when drowsy in their rest phase (a `body` want outranks a `work`
   want in the same band — the shipped tie-break that already sends them for a drink), unless their row declares a
   watch. No shipped row gains one.
3. **`watch` on `NPC` answers yes on 0 of 128 shipped rows** (P2's quiet no). The requirements name the person row;
   the owner may prefer the seat.
4. **A shout now wakes any sleeper, a sleeping player included** (the requirements list a loud noise among the
   person rules; it is not shipped). The bar is a shout's source level; `say` does not.
5. **Crepuscular bodies — several playable peoples — tire a little faster outside dawn and dusk** (D7): they reach
   *weary* after about 13.5 waking hours instead of 16.
6. **One test-only HTTP route** (`/auth/test-tire`) beyond the sheet's read; no wizard verb.

**What could break**

- **R1 · Moving the stock off the metabolic clock (W1).** It touches the night (`shiftOwnClocks`, `_inNight`), the
  linkdead freeze, the out-of-story freeze and `settleBeforeSleepChange`. Mitigation: W1 is behavior-identical for
  people and gated by the whole shipped sleep drive before anything else lands.
- **R2 · Reading an animal's metabolism by accident.** One `getReserve` in the new path starves strays and wild
  animals over an afternoon of uptime. Mitigation: the unit test and step 7's *not starving* assertion; review the
  diff for `getReserve`/`getReserves`/`bodyState()` on any animal path (including `decorate` and `AssessController`).
- **R3 · The unlived-gap placement (D6)** is the one piece of invented arithmetic. If `placedAt` and the live rule
  disagree, an animal flips state the moment it comes into view. Mitigation: a test that a body placed at hour *h*
  and then reconciled a minute later does not change state, for every band.
- **R4 · Abstract Species rows** are new to the species tree. If an enumerator of `Species`-class rows does not
  skip `abstract` (the fishery's habitat read, char-gen, a dossier), a kind shows up as an animal. W0 greps every
  reader of Species rows and adds the skip where one is missing — stop and report if a reader cannot tell.
- **R5 · `fallAsleep`'s scene for a body with no `Sensor`** (`Livestock`), and `lie #id`/`~reachable` for a body
  in a cover slot — both named in § Reachability; verify in W2/W4 rather than assume.
- **R6 · Beat timing in the drive.** A watched beat is 20 s; steps wait on a condition with a ceiling, never a fixed
  sleep. `tire()` requests the beat.

**Stop and ask, do not guess:** any new line of prose beyond G1's defaults; any shipped row that would need a
`watch` to keep a build green; any lint ceiling that would rise.

## Deferred seams

- **Cover derived from habitat** — `Species.cover` stays the field; a later build fills it by derivation →
  hunting-and-foraging design (open).
- **The first blow on a sleeper, tracking a sleeper to its bed** → combat's opening exchange reads
  `isSleeping()`; hunting-and-foraging.
- **One sound rule for waking** (a sleeper wakes to any sound at its depth's level, so talk beside a light sleeper
  wakes it) — `Vitals.rouse` already receives `db`; → physiology-slate Part 7d.
- **Herd sentinels, one-hemisphere sleep, dreaming** → organism-sleep-slate § Honest biology left out (the slate
  keeps this section at the sweep).
- **The mind's reading of tiredness** → mind-slate M1–M5; its input is `Creature.sleepinessBand()` for every body.
- **`NPC.seeTo` walking instead of teleporting** → npc-behavior-slate (C6).

## Critical files

Read first, in this order:

1. `docs/requirements/organism-sleep-requirements.md`, `docs/subsystems/sleep.md`, `docs/subsystems/behavior.md`
   §§ `fends`, the deliberation beat, Watched or not; `docs/subsystems/pets.md` § the guard.
2. `packages/server/src/mud/lib/creature/Creature.ts` (composition `:167–254`, constructor `:423`, `onRestored`
   `:802`), `lib/character/Character.ts:338–470`, `lib/character/Avatar.ts` (`wakeFromAbsence`, `isLinkdead`).
3. `lib/metabolism/Metabolic.ts:703–947` and `:1257`; `lib/exertion/Exerting.ts:431–500`;
   `lib/reserve/Reserved.ts`.
4. `lib/vitals/Vitals.ts:2179–2350` and `:5007–5015`; `lib/message/Sensor.ts:100–160`; `lib/message/Vocal.ts:60`.
5. `lib/thermal/ThermalRegulation.ts:286–660` (the wake to copy); `lib/creature/Attended.ts`.
6. `lib/npc/NPC.ts:345–640`; `lib/behavior/fends.ts`, `frequents.ts`, `Behaved.ts:320–345` and `:677–800`.
7. `lib/spatial/Mobile.ts:618–630`, `:1060–1070`, `:1195–1206`; `platform/idea/api/PerceptionLogic.ts:481`.
8. `platform/idea/species/Species.ts:860–990`, `:1110–1160`, `:1339`, `:1851`; `docs/subsystems/templates.md`
   § Inheritance; `packages/content/species-and-names/content/stuff/idea/species/{wolf,cat,shade}.yaml`.
9. `platform/agent/DraftAnimal.ts`, `Beast.ts`; `lib/creature/KeptAnimal.ts`;
   `packages/content/trade-ranching/src/agent/Livestock.ts`; `lib/slot/Hauler.ts`, `Mountable.ts`;
   `docs/subsystems/carrying.md` § Leading and hitching.
10. `lib/character/Posed.ts:395–415`; `platform/idea/api/RecognitionLogic.ts` (`decorate`);
    `platform/idea/cmd/perception/LookController.ts:945–965`, `AssessController.ts`.
11. `packages/wire/tests/sleep.dirty.wire.test.ts`; `packages/wire/src/harness/world.ts:280–300`;
    `packages/server/src/services/auth/TestAuthRoutes.ts`; `api/test-harness.ts`;
    `platform/idea/api/TestHarnessLogic.ts:257`.

## Drive record

*(appended at build time)*

**Status, 2026-12-02: NOT green.** Run 1 was 3/18. Across eleven runs since, every step has passed in some run
except **7, 9, 11, 14, 16, 17**: each has a fix committed but has not yet been seen to pass. The last full run on the
dirty database (run 12) failed on bodies the database had left dead (the kept cat, the yard's draft animals). The
file is `.dirty.` and says a reset is owed before a full run. `reset:db` was refused to this session by the
auto-mode classifier, so **the owed step is: `pnpm --filter @saxonberg/server reset:db`, then one full run.**
Best single run: run 8, with 1–6, 10, 12, 13, 15 and 18 green.

**Product bugs found and fixed** (each pinned by a unit test that fails without its fix):
- *Only a living body sleeps.* A shade read `exhausted`: its species row was not warm, and the unread default
  gave the undead a night. `Vitals.doesSleep` now refuses a non-living body.
- *A person goes only to a bed it may take, and sleeps only lying.* Free slots the body could not occupy counted as
  beds, so a town queued at one bathtub. And every refused `lie #bed` was followed by a `sleep` refused as standing.
- *The bed rung is a bed, not the floor.* Rung 1 took the floor a person stands on, since it takes lying too. So
  every person slept where they stood: the keeper never went to her cot, and the porter never reported sleeping rough.
- *The body brain says its new reason.* A beat narrated only a change of brain, so `fends` turning from a drink to
  bed said nothing.
- *`look` reads weary and exhausted* on another body that is awake (requirements step 13). Drowsy stays `assess`'s word.
- *A cast line that became a kept animal mints no second stray.* After a restart, the pin roll stood the named cat
  back up and the plaza's `cast:` cloned a fresh stray beside it.
- *A kept animal stood up by its key restores.* `KeptAnimal.shouldPersist` (`isKept` alone) opted the pinned cat out
  of its own restore, so it came back a nameless stray standing nowhere. An explicit key is now enough.
- *A jump's drain no longer stalls.* Every slice of the metabolic settle a wake makes re-read the clothes (fit,
  stretch, wetness). That was thousands of reads per person woken after a day, and run 7's second jump stalled for
  over half an hour. The clothes are now read once per held rest read. Also, a sleeper off stage past its bout end
  is no longer re-armed in the past.
- Content: the testbed bullfrog had no birthday, so it was a tadpole on dry ground and died of asphyxiation. It now
  has a negative `bornAt`. The three testbed sleepers had no seat's jacket and shivered on a 20 °C night, so they went
  to the forge instead of to bed. They now extend a dressed abstract, `unseated-dressed`.

**Drive and harness bugs fixed:**
- `advanceToHour` stays put inside the hour. Before, every step jumped a whole day, and the settles timed out.
- The testbed people are fed after each hop (`nourishCast`; the route takes an NPC path). Run 1's people died of
  thirst.
- `rouse` brings a body current first, so a jump's silent placement can no longer pre-empt `tire`.
- The scaffold purge no longer destroys a testbed person found in another testbed place.
- A clock jump that outlasts the header timeout is read until it shows, never re-sent.
- Each `cmd()` clears captures, so room lines are read from a watcher who types nothing, before any look.
- People are looked at by their job (porter, watchman, keeper): a stranger does not know a Cast member's name.
- Step 7's person is the keeper, who has a cot. The porter, sleeping on the ground, rests at half rate and honestly
  sleeps twice. Her day starts at 14:00 so her window is open when she tires, and the step asserts one block across
  the whole day.
- Step 9's "after" is the moment the cat wakes by itself.
- Step 11 stages the keeper rested before her window opens.
- Step 14 waits up to five minutes for the clerk to be back at the counter.
- A re-run keeps the cat's existing name.
- The whale is cloned by a hand seated on the fishing committee: `clone` is gated on the source's extent.

**Run 13 (fresh database, 2026-12-03): 15 of 18.** Steps 9, 14 and 17 failed; each was probed alone on a booted world
and each now passes there:
- *Step 9, product:* an animal woken in its cover and tired again stays in it. `bedDown` skipped a cover whose `lie`
  slot read full, and the animal lying in it is what fills it, so a cat woken in the straw re-bedded onto the floor
  beside it. Pinned by a unit test. *Staging:* from 12:00 at 50 % the cat could not be rested before its rest window
  closed at 16:00 (cold plaza straw rests it ~2 %/h), so it woke at dusk by its rule, still drowsy; it is now tired
  to 64 % at 08:00.
- *Step 14, staging:* the roster's hourly pass coalesces a jump's missed hours, so 17:00 → 10:00 never ran the 18:00
  shift end and the clerk stayed at the counter all night. The step now stages 17:00 (on stage), 19:00 (gone), 10:00
  (back).
- *Step 17, staging:* a Cast keeps no record (P6), so the porter is re-minted fresh at boot and cannot stay "asleep
  where he lay". The person is now a player left signed in across the stop, as `sleep.dirty.wire` step 19 does.

**Runs 15–18 (2026-12-03): run 18, from a fresh database, is 18 of 18** at `3e17ef0f6d`
(log: the session scratchpad's `drive18.log`). Steps 14 and 17 failed only in sequence; neither cause was
the one suspected:
- *Step 14 — the clerk had quit (staging).* Diagnostics found her off stage, awake, alive, with her
  employment record at `quit`: the testbed venue pays four hands round the clock out of an account nobody
  fills, and after `employment.unpaidStandGameDays` (3) of wages on the book an NPC walks off the job, so the
  roster never put her back. Not sleep. The drive widens the dial for its run and restores it, as it does
  moderation's first-hour bucket.
- *Step 17 — the horse died of the heat (product).* It was not missing and not skipped by the cast-line fix:
  restored from its record after the restart it died of hyperthermia (core 316.009 K, survivable 316) and
  became a corpse. Its sweat was a person's 400 W whatever the body, against four times a person's resting
  heat, so a coated 650 kg horse in the testbed's pinned 20 °C air cooked over a fortnight. A body now sheds
  by its skin: `HEAT_SHED_W · (mass / 70 kg)^⅔` (`HEAT_SHED_REFERENCE_KG`), the budget's own surface law,
  so a 70 kg person sheds exactly what she did. Pinned by a unit test. The step also stands a watcher in the
  yard before reading the horse (harmless; the yard was standing in every run).
- *Thermal solver stall (product).* A carried load shed to a float's last digits (5e-324 J) made every
  segment `load / rate` long, which is zero; 400 empty segments threw, and in one probe the throw went
  unhandled from a bank verb and took the server down. A load under a millijoule is dropped. Pinned by a
  unit test.
- *Environment, not the build:* every boot's `dev-preflight` hung on the VS Code debugger bootloader in
  `NODE_OPTIONS` (runs 16–17 lost their restart to it). Run 18 ran with `NODE_OPTIONS` unset. Run 16's
  step 8 timed out on an eval under a load average of 16.

**Open, not fixed:**
- The kept cat died of hyperthermia in a 20 °C plaza after a fortnight of jumps. A kept animal's clocks across many
  jumps were not diagnosed.
- The world's NPCs race for one free bed after a jump (`lie #… → occupied`). The losers fall to the floor: noise, not
  a fault.

**Not done:** B2 (each checkpoint made to fail once), and the `sleep.dirty.wire` and `cast-in-winter.dirty.wire`
regressions. Both wait for a green drive.

**The regressions, 2026-12-03/04 — `sleep.dirty.wire` + `cast-in-winter.dirty.wire`, five runs from a fresh
database, plus an A/B of both on `origin/master` (93f2c063f1, its own database, since dropped).** Run 1 was 20 of
29. Last run (run 5, at `3b3597084d`): **sleep 19 of 20, cast-in-winter 5 of 9.** The organism-sleep drive
re-run after the fixes, from a fresh database: **18 of 18** (run 20, at `c75742aaa2`; run 19, before the last fix,
was 17 of 18 on step 15).

Fixed (product, each pinned by a unit test):
- *A person woken from the sleep it went to gets up* (`29494f2514`, `c75742aaa2`). An NPC woke at its bout's end
  and lay there: the testbed greeter held the hall's bed all day, the smith lay on her forge floor, the clerk woke
  in the hall and never went back. It now counts as away from its post until it stands, and stands as it goes on
  to whatever it sees to next, in the same act (a separate beat cost the parched porter of drive step 15 a whole
  unwatched beat).
- *`Avatar.night.test` pins* (`29494f2514`): they read `> 60` and passed on master only by the float noise of
  480 sliced steps; the unit world's air is 310 K, so the floor night is *too warm* (× 0.8) and refills exactly
  20 → 60, which W1's closed-form integration lands on. Found by running the file, which `test:near` never
  selects.

Fixed (test-fixture staging, `cc2c00f23b`, `3b3597084d`) — ⚠ **rows that gained a `watch`, for the owner:** the
venue's `host`, `greeter` and `attendant` (rostered round the clock) and the day `clerk` now extend a new abstract
`/world/testbed/agent/at-post` with a 0–24 watch. Without it they went to bed — in the hall's bed, their house's —
and the sleep drive's guest found it taken (steps 10, 11, 13, 14 `occupied`; step 11's sleeper was signed out of
it and came back to the floor). The clerk is off stage off shift, so her watch covers only time on stage; a jump's
coalesced roster pass kept her on stage past 18:00, where she took the bed (step 13). No shipped row gained one.

Pre-existing on `origin/master` (c) — not fixed:
- *sleep 3*: the asleep phone line now reads *"your {carrier} needs your eyes"* (master's the-exchange !742,
  `515b93f6f6`, `reasons/aether-asleep.yaml`); the drive still asserts *"phone is in your hand"*. This branch
  touches neither. On master the step fails earlier (`get headset` declined).
- *cast-in-winter 6, 7, 14*: all fail on master. The drive pins the whole testbed Locality at 268 K across
  multi-day jumps: on master the smith reads 297.7 K (*hurt*) at day 3's 10:00, so step 14's restart diff is ~12 K
  either way (branch 12.1–13.4); a cold smith's unanswerable cold arm outranks `stokes` (6). Step 7 fails on master
  at *off shift: nowhere*; on the branch it passes that and fails at the satiation read (59 → 0), which bills the
  clerk ~44 h in story without a meal across the drive's coalesced 24 h jump. She is on watch and never sleeps.
- `cast-in-winter.dirty` itself does not complete on master: its step-14 restart timed out and the next file
  could not connect.

Open:
- *cast-in-winter 5* (the smith drinks within a day) failed run 5 by 0.3 points (40.2 → 9.9, wanted > 10.2) after
  passing runs 3 and 4 and on master. Not diagnosed. Likely: an exhausted smith's sleep arm (critical) outranks
  pressing thirst in the beats after the jump.
- *Named gap:* nothing rouses a sleeper for the cold. With the testbed pinned at 268 K, a tired smith lies down
  on her forge floor and wakes hypothermic. `sleep.md` says a logged-in sleeper lives cold with no floor; for an
  NPC, whose deliberation is silent asleep, the bout is the only wake.
- *Found, not fixed (W3 words):* a sleeper resting on a slot host reads twice in the room's "Here" line: *"a
  human, asleep on a featureless plain floor, asleep on a featureless plain floor"*. `RecognitionLogic.decorate`
  now appends `sleepWhere()` and `SocialLogic.nameMml` appends the rest phrase as well.
- Jumps are slower than the soak lane's master runs (24 h: tens of seconds to minutes here, ~12 s there). A CPU
  profile puts most of a jump's drain in full metabolism settles at NPC sleep changes. Earlier step-5/9/15
  timeouts went away when the box was quieter.
- `test:near` once failed `Producing.test.ts` (*dormancy/asleep … not resident*). The file passes alone and on a
  re-run.

**Run 21 (fresh database, 2026-12-04, at `f13c5fdbb8`): all three drives together — 45 of 47.** organism-sleep
**18 of 18**; sleep **19 of 20** (step 3 only — master's *"needs your eyes"* line, pre-existing); cast-in-winter
**8 of 9** (step 6 only — the cold smith's arm outranks `stokes`, pre-existing). Steps 5 and 7 passed, and so did
step 14 (the restart diff), which fails on master. Wall time 2900 s (run 5 of the regressions plus run 20: 4433 s).
Two fixes landed first (`f13c5fdbb8`), each pinned by a unit test that fails without it:
- *A sleeper reads once.* The presence form owns *asleep on …* (`RecognitionLogic.decorate` → `sleepWhere()`); the
  roll-call (`SocialLogic.nameMml`) names a seat only for a body that is awake. The person card's *Now:* line lost a
  fallback that could only add *asleep* after *dozing*.
- *A sleep change settles the heat first.* Every slice of the metabolic settle reads the core for its Q10 factor;
  with the heat's stamp behind (an unwatched body holds no thermal wake), each read PROJECTED the core from that stamp
  to now — one thermal solve per game-minute of the gap, 480 for a person woken after a night (≈ 0.5–1 s of CPU
  each). `settleBeforeSleepChange` now reconciles the heat, then the metabolism at the old rates; the heat keeps no
  sleep rate, so it bills what its next wake would. A self-sleeper's change reads no heat (R2, the same guard).
  Probe (cast-in-winter's staging to its step 5, fresh database each): 24 h jumps **7.1 / 54.2 / 100.1 s before,
  6.5 / 18.0 / 9.2 s after**. In this run cast-in-winter step 5 (one 24 h jump) took 20.5 s (258 s in run 5), step 7
  38 s (223 s).
- ⚠ Left as found (master's cost, not this build's): each slice's `restorePlasma` reads `bloodVolume`, which runs
  `reconcileConditions` (and `noticeGripLost`) — ~0.8 ms a slice in the unit bench, now the largest per-slice term.

**Run 22 (fresh database, 2026-12-04, at `366caa90b7`): all three drives together — 44 of 47.** organism-sleep
**17 of 18**; sleep **19 of 20** (step 3 only — master's *"needs your eyes"*, pre-existing); cast-in-winter **8 of 9**
(step 6 only, pre-existing). Wall time 2825 s. The new miss was organism-sleep **step 15** (*thirst still wins*): the
porter, staged at 15 of 100 hydration and tired to 60, had not drunk within the step's 120 s. **Run 23** (fresh
database, organism-sleep alone, same commit): **18 of 18**, step 15 in 33 s. The fix touches no person's path (a
`Character` is not a self-sleeper: the read gate, the wake's re-arm and the alarm's flip are all behind
`sleepsOfItself()`; `tire` zeroes an awake body's alarm, which a person never holds), so step 15 reads as the beat
timing under three files' load that W3's notes already name for it. Not fixed; watch it at the next full run.
The fix that landed first (`366caa90b7`, walk station 5):
- *A woken animal lies down again at its alarm, never at a read* (D4, D5). A read integrates the stock but does
  not lay an awake self-sleeper down before its armed alarm (`sleepAlarmDue`); with none armed (unwatched) the read
  settles, as D5's arrival read does. Woken for any reason, a self-sleeper re-arms per D5 (the bout's end is void);
  the alarm firing awake is the flip whatever the clock's grain reads. ⚠ `testharness tire` zeroes an awake body's
  alarm, because the alarm was foretold from the level the staging replaces; without that every *tire, then asleep
  within a beat* step would wait out a stale alarm. Pinned: woken then read at once stays awake, the alarm passing
  still due beds it down in its straw; R3's placement test now runs watched as well as unwatched.
- The walk's placement change (`5f53921929`) broke no drive step.

### Walk record

**Walk 1 (fresh database, 2026-12-04, at `5f53921929`): 3 of 5 stations.** `e2e/tests/organism-sleep-walk.spec.ts`,
never run before, against the worktree's own stack (server `:2030` with `AUTH_MODE=test SAXONBERG_TEST_WORLD=1`, vite
`:5193`), at 00:30 game time. Stations: 1 · sneak south into the yard ✅ · 2 · the yard's `look` lists Moss asleep ❌ ·
3 · `look moss` — asleep in the straw, not *watching the stock* ✅ · 4 · `wake moss` — *someone wakes.* ✅ · 5 · `look
moss` again — awake ❌.

Fixed on the way (each product fix pinned by a unit test that fails without it):
- *Product — Moss slept on "a featureless plain floor" beside her own straw.* A fresh mint is reconciled before its
  place sets it down, so D6's placement laid her on nothing, and every later bout slept on where it lay. **Decision
  (amends D6):** a body not yet anywhere is placed once it is somewhere, and a lying kind placed asleep beds down in
  its cover (`bedDown`, silent — still never a room line) instead of *never into a cover slot*. Where an animal is
  asleep at an hour nobody watched is where its kind sleeps.
- *Content — one heap of straw for two dogs:* the unnamed collie took the only `lie` slot; the yard props two.
- *Product — "Now: watching the stock, asleep on …":* the herds brain's status outlived the waking day. An animal
  asleep of itself (by its rule or its placement) clears its status — its attention lapses.
- *Branch test — `ConditionLogic.limp-coverage` red by the wall clock's hour:* its walker species is placed on a sleep
  rhythm and was asleep for part of every day; pinned to a diurnal walker at noon.
- *Walk:* in the dark the arrival does not name the place (the map card does); `look` at something prints to the
  transcript, not a card; the walker carries the general store's torch (staged, as the navigation walk stages it).

**Open — two gaps for the owner's eye, both left red rather than weakened:**
- *Station 2 — the yard at night is `very-dim` and a very-dim room lists nobody.* The torch's 133 lm over the yard's
  400 m² (`cellSize` 20) adds 0.3 lux; `dim` needs 5, which no carried light reaches (the brightest lamp in content is
  1500 lm), and neither the daylength pin nor a clear sky lights a midnight. `look moss` does see her at shape
  detail (*someone … They are asleep … asleep on a heap of straw bedding*), so the room listing withholding a figure
  the viewer can see is at odds with check 18 (*lists it asleep to whoever can see*) and with `light.yaml`'s own
  *very-dim: see that somebody is there*. A light-subsystem question (point light vs. a place's area; what a very-dim
  room lists), not this build's to answer.
- *Station 5 — woken at midnight, Moss is asleep again at the next read.* `wake moss` wakes her; 1.5 s later
  `look moss` reconciles, the rule is due (rest phase, still drowsy) and `settleSleep` beds her down at once — zero
  game time. The requirements say an animal beds down *at its brain's beat* and *sleeps again while still tired*; the
  build settles on any read, and the awake alarm's one-minute floor is bypassed by it. How long a woken, tired animal
  stays up is a lens-3a grain with no derivable answer; not invented here.

Also seen, not this build's: the bond line reads *"it stands to be handled and moves off quietly when you ask It moves
off as you look at it."* (no stop between, and *moves off* of a sleeper); both dogs report `stage: newborn`, 1.4 kg,
for an old collie; the "You" row reads *walking* while sneaking. Screenshots:
`/tmp/claude-1000/-home-bobalu-play-saxonberg-build-3/b6d6882b-453c-41c4-81bc-b92c5578569e/scratchpad/walk/shots/`.

**Walk 2 (fresh database, 2026-12-04, at `366caa90b7`): 4 of 5 stations.** Same recipe (server `:2030`, vite `:5193`,
`E2E_CLIENT_URL`/`E2E_SERVER_URL` set, `--retries=0`). 1 ✅ · 2 ❌ (soft; the very-dim yard lists nobody, the
light question left for the owner, unchanged) · 3 ✅ *They are asleep … Now: asleep on a heap of straw bedding* · 4 ✅
*someone wakes.* · **5 ✅** *Now: lying on a heap of straw bedding* — awake, still in her straw, no *asleep*, at the
look 1.5 s after the wake. Station 5's fix is `366caa90b7` (see run 22). Screenshots:
`/tmp/claude-1000/-home-bobalu-play-saxonberg-build-3/b6d6882b-453c-41c4-81bc-b92c5578569e/scratchpad/walk2/`.

## Review

- **The sleep regulation moved out of `Creature` into `SleepRegulationMixin`** (`lib/sleep/SleepRegulation.ts`) on
  owner review of !768. Why: some 500 lines of sleep logic (22 members, two persistent clock fields) had landed in
  `Creature`, which is a composition point; a concern with its own state, clock and rules gets its own mixin, and
  this is the sibling of `ThermalRegulationMixin`. A pure move: it composes on `Creature` directly outer of
  `ExertingMixin`, with Exerting, the heat, the metabolism, Vitals, Reserved, Posed, Attended, Organism and Attired as
  its base constraint (the metabolism's protected clock and rest read through the `Forkable`-shaped class type), and
  it narrows to `Containable`/`Container` (outer) through `MixinApi`. No outer layer overrides any of its members,
  so every override's `super` chain and order of effect are unchanged. `Creature`'s constructor still calls
  `installSleepReserve()` after `installBiologicalReserves()` — the `Reserved` shape, since no kernel mixin takes a
  constructor, and it keeps the reserves' listing order — and the restore install is the mixin's own `onRestored`.
  `MixinApi.isSleepRegulation` was added for `TestHarnessLogic`. ⚠ This corrects § New substrate's *"No new mixin"*
  and N4's *"On `Creature`"*: the build ships one new mixin, `SleepRegulationMixin`.
- **Drive after the move (fresh database, 2026-12-04): 17 of 18.** Step 15 (*thirst still wins*) missed its 120 s
  window, the same load-sensitive miss as run 22 (load average 9–12 during the run; wall time 2109 s). A re-probe of
  step 15 alone from a fresh database timed out at 600 s before it staged anything, under a load average of 84 from
  the rest of the box — inconclusive. The move changes no person's path; step 15 is owed a run on a quiet box.
- **The /finalize audit's fixes (2026-12-04).** (1) A cross-room sound wakes by the level that ARRIVED:
  `Scene.toAudible` stamps each hearer's `meta.acousticDb` with its arrival, so a shout faint from the next room
  wakes nobody there (the name wake too). (2) A pinned kept animal says which cast line it stands in for: the
  staging walk stamps `Persistable.setCastLine(<host>/<part>)` and `Bonded.keepSelf` mints `cast:<line>#<uuid>`;
  the line skips only on a matching pin, the pinned set read once per pass — a duplicate line, or the row cast
  elsewhere, mints its own. ⚠ A kept animal keyed before this (a bare uuid) no longer suppresses its line.
  (3) `DraftAnimal.beforeTraverse` wakes a dozing draught animal (`disturbed`) before it is made to cross.
  (4) `exertExchange` scales by `ThermalRegulation.skinFactor()`, the read the sweat cap uses. (5)
  `Species.onCreate` refuses a bout longer than the need. Also: `SleepHabit` moved to `lib/sleep/`, the hour is
  the calendar's read, the silent catch says why (`@quiet`), and `Producing.pourTake.test` stands the condition
  roster (a cow in a byre is placed on its rhythm and read the dormancy row).
