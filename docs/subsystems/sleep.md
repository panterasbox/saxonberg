# Sleep

> **Status:** shipped by the sleep build (`build/sleep`, people) and the
> organism-sleep build (`build/organism-sleep`, every body whose species sleeps).

Sleep is four things: a **state of consciousness** (the body is taken,
the mind is not), a **pressure** every sleeping body carries and a played
body feels in words, a **rule** — the body's clock and its pressure agree
— by which an animal sleeps of itself and a person on stage chooses to,
and **logout as a night**. A dropped connection is held for a window, then
becomes a sign-out.

## Asleep — a state of consciousness

`Consciousness` is `conscious · asleep · unconscious · dead`. Asleep is
**stored as an affliction**: the platform row
`/platform/idea/Condition/dormancy/asleep` declares the effect kind
`sleep` (the `sedation` precedent: a state of consciousness authored as a
condition), so it persists with `conditions`, books the alarm, shows to
`assess`, and a sleeping draught is one day a row. `consciousnessRead()`
returns `asleep` **last before `conscious`**, so the answer is always the
deepest true one: a sleeper who bleeds out, or is sedated, reads
unconscious.

`Vitals.isSleeping()` is the raw record (no reconcile), read by the
night's slices; `getConsciousness()` is the answer.

The audit of every reader (D2). Four sites changed from *not conscious* to
*unconscious or dead*, and the rest already gave the honest answer:

| site | asleep |
|---|---|
| `Vitals.painNow` | **feels pain** (the row still speaks) |
| `Vitals.operable`, `OperateController` | **counts as awake**: the knife wakes, anesthesia is still needed |
| `Vitals.noticeGripLost` | **keeps its grip** |
| `requiresConscious` | refused, worded *"You are asleep."* |
| locomotion landing, blood draw, `searchRefusal`, ears clearing, `isManned`, `HaulOut.isHelpless`, the phone's `canReadAScreen` | not conscious, as shipped |
| `CombatLogic` downed (`=== 'unconscious'`) | not downed |

Whether a kind of body sleeps is whether its species composes the `Sleep`
capability (species build, 2026-12 — it was the `sleeps` flag, default
true): every `Fauna` class does; a plant, a fungus, the constructed people
(`ConstructedPerson`) and the shade (`Spirit`) do not — absent is absent, and
`sleeps: false` is a `lint:species-classes` sentinel. Without it: no pressure,
`sleep` answers *"You do not sleep."*, and its time away is out of time.
⭐ **Only a living body sleeps**: `Vitals.doesSleep()` answers false for a
body that is not living before it reads the species (a shade's row may not
be warm when its body is read, and the unread default gave the undead a
night).

## The verbs, and the body taken

`sleep` and `wake [target]` (category `posture`) are afforded by
`VitalsMixin` and run through IO-only controllers over
`Vitals.fallAsleep()` / `Vitals.wake(cause, by?)`. `sleep` is refused
standing or mounted (*"Lie down first."*; sitting is allowed and rests at
the posture base 0.6) — unless the body's kind sleeps standing
(`Vitals.sleepsStanding()`: a horse dozes on its feet, D11) — already
asleep, or by a body that does not sleep.
`wake` relieves every affliction declaring `sleep` and narrates its cause:
`self` (*You wake.*), `shaken` (*{by} shakes you awake.*), `name`
(*Someone says your name, and you wake.*), `harm` (*You wake, hurt.*),
`return` (silent; the night's line speaks), `nap` (the room only; the
`nap-ends` row tells the sleeper — see *Naps*). A sleeper cannot shake anyone.

**The body is taken by validators the view shows.** `requiresAwake`
refuses a sleeper and nobody else, so the perception and posture verbs that
carry it keep working for a dying player. `lint:command-views`' fourth half
requires every view to list `requiresConscious` or `requiresAwake` unless
its category (`shell`, `author`, `system`, `stream`, `charactergen`) or its
verb (`SLEEP_MIND_VERBS`, each with its reason) exempts it. A verb added
later cannot silently work asleep.

**The room unseen.** In `SensorMixin.filterMessage`, a sleeper receives its
own cues and its commands' answers (`audience:actor`) and the aether's
messages (`AETHER_MODALITIES` on `AETHER_MESSAGE_TOPICS`, both from
`lib/message/Aether.ts`). Everything else is dropped unqueued: the room's
talk and emotes, and any world notice over the aether. **Its own name**,
said at speaking volume (`sleep.wakeNameDb`, 60 dB: *say*, not *whisper*)
as a whole word, wakes it, and that line passes. **Harm** wakes at
`afflict()`'s one door (a trauma or a shock; a poison does not).

**What wakes a sleeper is the body's decision** (organism-sleep D9). The
sensor's sleeper branch only delivers: it builds a `SleepStimulus`
(`{ db, text, pace, felt }`) from the frame and asks `Vitals.rouse(stimulus)`,
which reads the kind's habit (`SleepHabit.wakesTo`) and calls `wake` with
the cause:

| stimulus | light sleeper (the default: most prey, a dog, a cat) | deep sleeper (every person, the wolf, the whale) |
|---|---|---|
| its own name, whole-word, at ≥ `sleep.wakeNameDb` (a named pet, a person) | `name` | `name` |
| a sound at or above a shout's source level (`VOCAL_DB.shout`) | `disturbed` | `disturbed` |
| someone ARRIVING at a walk or a run (`meta.pace`, exposure > 0) | `disturbed` | sleeps on |
| an arrival at a sneak, a teleport, a login (no pace) | sleeps on | sleeps on |
| something felt on the body itself (`felt`: a watch tapping at the wrist it is on, a phone set to vibrate) | `shaken` | `shaken` |
| `wake <body>`, harm | `shaken`, `harm` | `shaken`, `harm` |

`disturbed` is told with the shipped default (*You wake.*). The arrival
carries its pace on its own frame (`LocomotionApi.announceArrival(move)`
→ `meta.pace`; D10), so the place's sensors are exactly who hear
it. ⚠ A shout now wakes any sleeper, a player included; `say` does not.
A body with no species row rouses by a person's habit (deep). ⭐ A touch is no
frame: whatever touches calls `rouse({ felt: true })` on that one body, so
nobody beside it can wake to it. An alarm that rings is a sound like any other.

⭐ **The level is what reached the sleeper, not the source's** (finalize
audit): the cross-room walk (`Scene.toAudible`) stamps each hearer's
frame `meta.acousticDb` with the level that ARRIVED, so a shout heard
faint from the next room (−20 dB a hop) wakes nobody there, and a name
said at speaking volume wakes only in its own room. A same-room `say`
or `shout` (`toPeers`) arrives at its source level.

⭐ **Made to go, a draft animal wakes first.** A standing kind dozes in
the shafts or under a rider (D11), but nothing pulls or carries asleep:
`DraftAnimal.beforeTraverse` — the class that owns the harness — wakes it
(`disturbed`) before a ridden, driven or led crossing, then its balk has
its say.

Others see it: *"They are asleep."* on `look` (*"They are dozing."* for a
standing sleeper), the person card's *Now: asleep on the bed*, and the
room's presence line — all through one read, `Vitals.sleepWhere()`
(*asleep on the straw* · *asleep on the cobbles* · *dozing*). The
presence form owns the phrase (`RecognitionLogic.decorate`); the
roll-call (`SocialLogic.nameMml`) names a seat only for a body that is
awake, so a sleeper reads once. Awake, `look` reads *"They are weary."* /
*"They are exhausted."* on another body (a watchman kept up past it);
*drowsy* is `assess`'s word, not the eye's — `assess` gives another body's
tiredness as *"<X> is drowsy."* and nothing when rested. In no light a
sleeper is unseen like anything else.

## The aether asleep

Receiving was already right: a phone (`manifestsAs: read`) holds what comes
in while `canReadAScreen()` is false, and an implant, a worn headset or a
shade's attunement (`known`) delivers. Sending gains the half: asleep
through a `read` host, `sendRefusal()` answers `asleep` and the line is held
(*"… your phone needs your eyes, and you are asleep."*, the `aether-asleep`
reason row). Waking re-checks the
hold (`noticeTuning()` from `wake`), so held lines flush when the eyes come
back. ⚠ Only asleep: an unconscious body can still `dm` from a phone, a
shipped hole this build recorded and left alone.

## Sleep pressure

The `sleep` reserve (`SLEEP_RESERVE_KEY`), 100 = fully slept, theme
`biological`, no floor effect, is carried by **every body** — owned by
**`SleepRegulationMixin`** (`lib/sleep/SleepRegulation.ts`, the sibling of
`ThermalRegulationMixin`, composed on `Creature` outer of Exerting, the
heat, the metabolism, Vitals, Reserved, Posed and Attended), installed by
`Creature`'s constructor through its `installSleepReserve()` and, if
absent, on restore by the mixin's own `onRestored` (organism-sleep D1): a player, a Cast member, an Extra, a beast, a kept animal, a draft
animal, a head of stock. A species without `Sleep` (the
construct, the shade) carries it and never reads it.

The stock keeps **its own clock**, off the metabolism, `SleepRegulation.reconcileSleep`
(organism-sleep D2; integrated in closed form from `sleepStampS`, piecewise
by the hour, reading and writing the STORED reserve). ⚠⚠ Never through
`getReserve`/`getReserves`/`bodyState()` on an animal path: those reconcile
the metabolism, and an unkept stray's metabolism is deliberately never
read (pets.md § the guard) — one stray read starves it in an afternoon.
`SleepRegulation.sleepLevelPct()` is the reconciled stored read for the harness.
`sleptLastDayS()` is what the body slept in the last day and `sleepShortS()`
what it is short of, in hours of a good bed against one of its kind that keeps its hours
(`SleepHabit.restedAt`); a smartwatch says both. The day is kept as lengths, asleep and awake by turns,
ending at the stamp (`sleepRuns`), so nothing in it moves when the clocks do.

- **awake** it drains `sleep.drainPctPerH` (3.704) × the kind's
  `drainScale` (`16 / (24 − need)`) × the circadian factor:
  `sleep.activeFactor` (1) in the species' active phase,
  `sleep.restFactor` (1.25) in its rest phase (`SleepHabit.phaseAt`, by
  the calendar hour; cathemeral, aperiodic, unset: 1);
- **asleep** it refills `sleep.refillPctPerH` (12.5) × the kind's
  `refillScale` (`8 / need`) × posture base × `restRead().quality` /
  `sleep.referenceQuality` (2, the shipped bed lying).

Both scales are 1 for a person, so a person's numbers are the sleep
build's; a kind's amount comes from its own row (D3), and a body that
sleeps whenever the rule says settles at about its need on bare ground (a
row test pins every shipped animal inside `[0.7, 1.4] × need`).

Pinned constraints: a diurnal body up from dawn is weary at 16 h and at 0
by 24 h; 8 h in the bed refills it from 0; 8 h on the floor less than 60.

The words are `drowsy` (< 70) · `weary` (< 40) · `exhausted` (< 10), the
BODY row's fifth word (`BodyState.sleepiness`, absent when it says
nothing), with `asleep` shown first. The cue says each worsening once and
*"You feel rested."* once, by `FeltLadder`, the one speak-once rule
(breath uses it too; pain keeps its own notice because its recovery runs on
a second axis, relief).

**Exhaustion slows recovery and nothing else (S7).** `coupledRecovery`'s
gain is multiplied by `sleepThrottle()`: 1, `sleep.wearyRecovery` 0.75,
`sleep.exhaustedRecovery` 0.5. No verb refuses and nothing harms.

## Why implicit, with a switch off

**Every body whose species sleeps carries the pressure and sleeps on its
kind's rhythm, with nothing authored per creature; a species class that
does not compose `Sleep` has none** (decided at review of !756 as a
`sleeps: false` switch; the species build made it a capability). Lens 2: the
ordinary case needs no authoring — a new animal is a species row, and it
sleeps when its kind sleeps — and the bespoke case (an animal that never
sleeps, a guard who stays up) is a row value, not code. Lens 1: when an
animal sleeps is derivable natural history, so a hunter who learns the
rhythm is rewarded for knowing the world and the world never contradicts
the field guide. Lens 3a: a world where only people sleep betrays itself
the first time someone watches a meadow at night. So **the hunter waiting
for his prey to sleep is emergent**, not a scripted scene: the deer is
asleep because it is a deer at night, and asleep it does not see him
coming. What the hunt itself adds is open
([organism-sleep-slate](../slates/engine/organism-sleep-slate.md)).

## How a kind sleeps — the habit

`SleepHabit` (`lib/sleep/SleepHabit.ts`, a value class) is read off the
species by `SleepMixin.getSleepHabit()` (ask `MixinApi.hasSleep(species)`
first; a species without `Sleep` has no habit). Its
fields are the species' own row values, every one optional, defaulted by
an abstract **kind** row the species `extends:` (organism-sleep D13, D21):

| row key | meaning | default (code / a person's) |
|---|---|---|
| `sleepNeed` | hours of sleep a day | 8 |
| `sleepBout` | how long one sleep lasts | 8 |
| `sleepsStanding` | dozes on its feet (horse, mule, fish, the whale) | false |
| `sleepDepth` | `light` · `deep` — what wakes it | light (every `homo` row: deep, D8) |
| `cover` | the words of what it beds down in (`[bracken, den]`) | none — sleeps where it stands |
| `circadianBand` | diurnal · nocturnal · crepuscular · cathemeral · aperiodic (shipped) | — |

The kinds are `/nature/idea/species/kind/{mammal, hominid, bird, fish,
amphibian, arthropod, cetacean, insect}` (species; rows only).
⚠ Plants used to answer `sleeps: true` with a habit; `Plant` composes no
`Sleep` (species W0's census). A typo
(`sleepDepth: heavy`, a negative need) throws at the setter. A bout longer
than the need (a cross-field rule no setter can see, since `extends:` may
hand a row one half) is refused at the read: `getSleepHabit()`
answers null — the kind reads as not sleeping — and records one author
diagnostic (`error`) per cache build, never a throw on every read of every
body of that kind. Phases (D7): diurnal active 06–18; nocturnal 18–06;
crepuscular active 04–08 and 16–20; the rest `none`.

## The rule — the clock and the pressure agree

`SleepHabit.due(level, hour)`: in the rest phase (or with none) a body is
due under *drowsy*; in its active phase only under *exhausted*. One rule,
read through `SleepRegulation.sleepCall()`, for an animal and a person alike: a
drowsy person at two in the afternoon does not go to bed; exhausted at
noon, they do.

**An animal sleeps by its body, not a brain** (D4). `sleepsOfItself()` is
`true` on `SleepRegulationMixin` and `false` on `Character`. A self-sleeping body
settles inside `reconcileSleep`: awake and due → `bedDown()` +
`beginBout()`; asleep and the bout over → `wake('self')`, or, still due,
sleeps on (a new bout, no wake/fall-asleep pair).

- **`bedDown()`** (D12) looks in its own place for a `Postured` thing with
  a free `lie` slot whose keyword is one of the species' `cover` words and
  takes it (`transferPosture`); else lies on the ground. A kind that sleeps
  standing dozes standing when only drowsy or not free, and lies down when
  weary and free. **`mayLieDown()`** says whether it is free: `false` on
  `SleepRegulationMixin` while it is led, and on `DraftAnimal` while hitched or
  mounted. A lying kind that may not lie stays awake (the hitched ox).
- **The flip is an alarm** (D5): `sleepNextAtS`, armed through
  `WorldClockApi.at` (the `thermalWakeAtS` shape) — asleep, the bout's end;
  awake, self-sleeping and watched, the sooner of *the rule comes due* and
  an hour. Unwatched and awake: none. `comeIntoView()` reconciles.
- **A span nobody lived is placed on the rhythm** (D6): a self-sleeping
  body's awake gap past `sleep.blipSec` (or a fresh mint) is set in one
  step to `SleepHabit.placedAt(hour)`, silently — a cold-loaded wolf at
  noon is already asleep. A person is never placed. ⭐ A body not yet
  anywhere is placed once it is somewhere, and a lying kind placed asleep
  **beds down in its cover** (silent, never a room line): where an animal
  is asleep at an hour nobody watched is where its kind sleeps (the walk
  found Moss placed on the bare yard beside her own straw).
- **Awake, the flip is the alarm's**: a read integrates the stock but
  never lays an awake self-sleeper down before its armed alarm; with none
  armed (unwatched) the read settles, as the arrival's does. Woken for any
  reason, it re-arms per D5 (the bout's end is void) — so `wake moss` and
  a `look` a moment later find her awake, still in her straw.
- **Asleep of itself, its attention lapses**: the status its work set
  (*watching the stock*) clears.
- **A sleeping host does not deliberate** (D16): `Behaved._deliberate`
  returns while `isSleeping()`.

A kept animal's **bedding** is a fixture in its home answering to a cover
word: `/goods/furniture/thing/fixture/furniture/straw-bedding` (a `lie` slot at rest 1.4) is
propped beside Moss and the sheepdog at Hearts Delight, the mule at the
newbie-wilds steading and the pit pony in the Ferrow drift. A row test
pins that every bedding row answers to a word some species names.

**A person on stage chooses** through `fends`' fourth discomfort (D14;
[behavior.md § fends](behavior.md)): off stage if their shift ends; else
to a bed in a place they may use (their premises, their home, the town's
commons, or where one of their own routines calls them now — a `frequents`
night window, D15); else down where they stand, with one author-visible
diagnostic per row per game day (D18: *"napping everywhere loudly"*). A
person whose row declares a **watch** (`watch:` — the roster's `{ days,
hours }` windows, read by `ShiftSchedule.covers`) stays up through it.
A bed is a free `lie` slot this body may occupy with
`restQualityAsKept() > 1` — never the floor it stands on. A bout begun by
`seeTo` ends by the body's own `wake('self')`, and a person woken from the
sleep it went to gets up and goes back to its post
([behavior.md § fends](behavior.md)).

## How well you rest — one read

`Vitals.restRead(): { quality, reasons, host }`, `quality = surface × worn
× heat`:

- **surface**: the occupied host's `restQualityAsKept()` (soiling already
  priced), else 1.0 with reason `ground` when not standing; `soiled` when the
  host or its floor reads soiled or worse;
- **worn** (derived, never a flag): a `plate` layer → `sleep.rigidComfort`
  0.5; else worn mass over `sleep.heavyWornKg` 8 → `sleep.heavyComfort`
  0.7 (the mail hauberk's 10 kg does, a greatcoat's 3.5 does not), reason
  `armor`; a wet or soaked layer → `sleep.wetComfort` 0.6, reason `wet`;
- **heat** (a sleeper only): the heat budget's regime where it lies (a
  bed's `warmth` is already in its air): `shiver` → `sleep.shiverRest` 0.7,
  `losing` → 0.4, reason `cold`; `sweat` → 0.8, `overheating` → 0.6, reason
  `hot`. Awake, recovery and convalescence read surface × worn as they
  always did. The read is cached once per metabolism reconcile.

Metabolism's `currentRestQuality()` and `convalescenceFactor()` both read
it, so a patient in plate convalesces worse too. A posture host on a body (a
carried bedroll) refuses its posture slot, through the same gate a folded
chair uses (`Slotted.canOccupy`).

## The night's sweat

The game-seconds slept across a reconcile sweat the innermost layer at the
trunk (`soilBodyPart(trunk, SWEAT, …, 'inner')`, the producer `exert` uses)
at `sleep.sweatLoadPerH` 0.02 (doubled in a sweating regime), and `sleep.bedShare` 0.7 of it onto a bed
that keeps dirt. One night marks a clean shirt and about four unwashed
nights soil a bed (pinned against `SOIL_DEFAULTS`). The dorm bed (a `Furniture` row since thing-rows W7) composes
`SoilableMixin` for it. A nightshirt worn to bed takes it, and the packed
shirt stays clean.

## Naps — `sleep --for`

`sleep --for <duration>` (one-clock, 2026-12) is a person's sleep of a
chosen length (`20m`, `1h30m`, `2 hours`; at least a minute, a bad length is
the `bad-duration` row). **A nap is a bout**: `Vitals.fallAsleep(lengthS)`
asleep, the sleep layer's override calls
`SleepRegulationMixin.beginBout(lengthS)`, which sets the shipped deadline
(`sleepNextAtS`, armed on `WorldClockApi.at`) and records the chosen length
(`sleepBoutS`, persisted; `0` for a kind's bout — every `beginBout` sets
it, the nap's waking line is its one reader, because the asleep record
accrues no `elapsed`). `reconcileSleep` ends any non-self-sleeper's bout
whose end has come — an NPC gone to bed (`wake('self')`) or a nap
(`wake('nap')`); a bare `sleep` has no bout and lasts until woken.

- **The words.** `nap-begins` (*"You lie down and close your eyes for
  twenty minutes."*) replaces *"You fall asleep."* — the room still sees
  *"X falls asleep."* — and `nap-ends` (*"You wake after twenty minutes, a
  little less tired."*) replaces *"You wake."*, the same line for every
  length. The span is the CHOSEN length in words
  (`GrammarApi.spanInWords`, to the nearest minute). `nap-ends` is fired
  and caught after the synchronous wake (the row loads on use), so it lands
  a tick after the room's *"X wakes."*. `--for` is refused standing as bare
  `sleep` is, so *"lie down"* is said lying or sitting alike.
- **Rest** is the shipped refill rate — no nap physiology: ninety minutes
  asleep restores what ninety minutes restores.
- **Woken early** (a shake, a name, harm), `wake()` clears the bout on
  **every** body (before, a person kept a stale deadline and a later bare
  `sleep` ended at once); the nap line is not said.
- **A restart** restores `sleepNextAtS` and `sleepBoutS` and `onRestored`
  re-arms; a deadline already past wakes the sleeper, with the nap line, at
  the body's first read. **A dropped connection**: the alarm's reconcile
  is a no-op off stage, so the wake lands at the first read after return.
  **A logout**: the night takes over (`sleepThroughAbsence` ends in
  `wake('return')`), and the nap line is not said.

An animal keeps its species' sleep (`settleSleep`); `--for` is a person's
option.

## A dropped connection

A drop is held for `connection.dropGraceMs` (seeded in
`settings/platform/connection.yaml`; two real hours, the length of a livestream; a
missing seed is the default, never 0). Through the window the body stands
**held, exactly as linkdead bodies always have** (the freeze is bounded,
not retired). A return finds the same body (`markSessionStarted` and
`claimForLogin` cancel the window). When the window ends with the body still
linkdead, the drop becomes a sign-out: `PlayerLoggedOut`, then the sign-out
path whole, its holds rechecked (fighting, dying, in water, carried,
parked: the body stays).

`PlayerMixin.leftAtS` is the game second a live session last had the body. It
is an **accessor**: *now* while connected, so every capture path records it
(the shutdown sweep does not go through `save()`); the drop's moment after
`onLinkdead` stamps it.

## The night

**A person away is a person asleep**, by one of two paths:

- **a player's return** (`PlayerMixin.wakeFromAbsence`, in `onRestored`) calls
  the night, `Character.sleepThroughAbsence(gapS)`: `G` is the game time
  since `leftAtS` (a record older than this build falls back to its own
  last metabolism stamp); the clocks stand at the leaving; the body sleeps
  where it lay; inside the night harm does not wake it, and the return
  does;
- **an NPC back from off stage** (`onReturnedToStory`, the hook
  cast-in-winter's walk calls after moving its clocks) does not run the
  night: the time out of the story is its night. Its clocks are already out of time (no hunger, no
  clock), so the night adds only the sleep: one step of a full night's
  refill in a bed of its own (`SleepRegulation.sleepOffStage`, at its kind's refill scale), and it stands
  where it came back. ⚠ One step, not a night of slices: every NPC back on
  shift in a clock jump pays it (the finalize drive wedged a world on 480
  slices each).

The rest read is **held** for a span (`Vitals.holdRest`): a metabolism
reconcile reads it once for all its slices, never once a minute.

The player's night, for a gap `G`:

1. `G` under `sleep.blipSec` (1 game hour; a restart, since the clock
   stands still while the server is down, or a quick relog): the body
   resumes exactly as saved. A logged-in sleeper is still asleep after a
   restart.
2. A body that does not sleep: every clock it holds shifts by `G` (out of
   time), and nothing is billed.
3. Otherwise it turns in where it was: a standing or mounted body lies down,
   and an asleep record is put on silently. Its clocks are shifted by `G −
   N`, `N = min(G, sleep.nightSec)` (8 game hours), so each clock integrates
   at most one night, asleep, where it lies (`mendedAt` is not shifted, so a
   wound mends across the whole gap). Inside the night `isLinkdead()`
   answers false (a just-materialized body has no socket yet), and
   `beginDying` records the cause rather than opening the arc.
   - The time past the night costs basal food and water down to
     `sleep.nightFloorPct` 15 (`Metabolic.drainFallow`).
   - Then the floor is settled: satiation and hydration at least 15
     (hungry and thirsty, never starving or parched), blood volume at
     least `sleep.nightBloodFrac` 0.75 of baseline (weak, not going under),
     a survivable core, and the starvation and dehydration dwell cleared.
     A held death the floor cannot settle is reported through
     `DiagnosticApi` (`content-error`), and the body lives.
   - The body wakes, and how the night went (`restRead()`, at or above
     `sleep.goodNight` 1.5: *"You slept well."*; `sleep.fairNight` 1.3 and up:
     *"You slept all right."* (cushions, a bedroll, straw: 1.4); else *"You slept badly —
     on the ground, in your armor, cold…"*) is told when the session starts
     (fresh login), after the arrival.

The character-select screen materializes every character, so the clocks
are billed at the restore and `leftAtS` moves to that moment; a character
only shown there hears nothing.

**At the leaving** (`retireSignedOutBody`, after its holds), the record is
settled to the moment the session left: one reconcile (the body is
linkdead, so the freeze restamps every cursor to now), then a drop's held
window is wound back out of its clocks (`leftAtS − now`). The night
therefore counts from the drop, and the window is never billed.

Clock shifts go through `Stuff.shiftOwnClocks(deltaS)`, the one per-node
primitive (declared `clock: 's'` fields, then `rebaseClocks`), which
cast-in-winter's *out of the story* walk also uses. `leftAtS` declares
`clock: false`: it is the anchor the night is billed from.

**The floor is absence's, not sleep's.** A logged-in sleeper lives in real
time with no floor: hunger, cold and an open wound run as they do awake.
Present, the player can `wake` and act.

**The far-past guard is retired, for every body.** No clock drops a long
gap any more: a player's absence is bounded by the night its return bills,
an NPC off stage is out of time (cast-in-winter), and a body in the story
lived its gap. The linkdead freeze stays, bounded by the drop window.

## Goods

The **bedroll** (`/goods/tools/thing/gear/bedroll`): a `FoldingFurniture` row, sold
rolled, not fixed in place, restQuality 1.4, warmth 7. The **nightshirt**
(`/goods/clothing/thing/nightshirt`): loose linen, an inner layer. Both are
sold at the general store beside the bed (12 and 6). The shipped bed, the
dorm bed and the infirmary cot gain `warmth: 12` (a sleeper at 0.5 clo shivers below ~300 K of air, so a quilt must carry a ~15 °C room; 5 left a 21 °C room a cold night, found by the finalize drive). The testbed hall has a bed
(`/world/testbed/thing/furniture/bed`), and `testharness soil <thing> <kind>
<amount>` stages a soiled one.

## The mind's night (mind build, 2026-12)

Sleep restores equanimity ([mind.md](./mind.md)) through the same chain and the same rest read: the mind's meter is a
coupled consumer, so a bed beats rough ground for it as for breath, asleep it recovers at twice the waking rate
(`mind.sleepFactor`), and an absence is a night for it too
(`equanimityStampS` is a `clock: 's'` field). A night slept with blood alcohol at or over `mind.drunkBac` restores the
mind at half rate and wakes with *You wake, but the sleep did you less good than it should have.*; the `sleep` stock
itself is untouched.

## A need wakes you (sanitation, 2026-12)

`WakeCause` gains `'need'`: a bladder or bowel that reaches *now* wakes a sleeper — *You wake. You need to go now.*
The fill halves asleep, and the limit's dwell holds still inside a night, so a logout is never an accident; the first
beat after a night's logout retells the urge, at no more than *could*. See [sanitation.md](./sanitation.md).

## Deferred and open

**Deferred — each with its destination:**

- **Cover derived from habitat** — `Species.cover` stays the field; a
  later build fills it by derivation → hunting-and-foraging design (open).
- **The first blow on a sleeper; tracking a sleeper to its bed** —
  combat's opening exchange should read `isSleeping()` as unready →
  combat, hunting-and-foraging.
- **One sound rule for waking** (a sleeper wakes to any sound at its
  depth's level, so talk beside a light sleeper wakes it; `rouse` already
  receives `db`) → physiology-slate Part 7d.
- **Herd sentinels, one-hemisphere sleep, dreaming** →
  [organism-sleep-slate § Honest biology left out](../slates/engine/organism-sleep-slate.md).
- **The mind's reading of tiredness** → mind-slate M1–M5; its input is
  `sleepinessBand()` for every body.
- **`NPC.seeTo` walking instead of teleporting** → npc-behavior-slate.
- **Fault lines** (api-normalization-slate Part 8): `Exerting` hosts the
  sleepiness words while the stock is `SleepRegulationMixin`'s;
  `sleepThrottle` stays in `Metabolic`; `seeTo` teleports where
  `frequents` walks.
- A body that stays when its player drops (absent-body-slate); a sleeping
  draft, sleep that consolidates learning (pharma-slate,
  wellbeing-slate).

**Open — found by the organism-sleep drive and walk, not fixed:**

- **A very-dim place lists nobody**, so a yard at midnight does not list a
  sleeping dog that `look <dog>` sees at shape detail (*"someone … asleep
  on a heap of straw"*): a light-subsystem question (a point light against
  a place's area; what a very-dim room lists — `light.yaml` says *see that
  somebody is there*).
- **Nothing rouses a sleeper for the cold.** An NPC's deliberation is
  silent asleep, so the bout is its only wake: a tired smith lies down on a
  freezing forge floor and wakes hypothermic.
- **How long a woken, tired animal stays up** is a lens-3a grain with no
  derivable answer; today it is the awake alarm (D5: the sooner of *due*
  and an hour, while watched).
- The kept cat died of hyperthermia in a 20 °C plaza after a fortnight of
  clock jumps (before the skin-scaled sweat cap); a kept animal's clocks
  across many jumps were not diagnosed.
- The world's NPCs race for one free bed after a jump (`lie #… →
  occupied`); the losers sleep on the floor. Noise, not a fault.
- `watch:` is on the person row, and no shipped row declares one (the
  testbed's round-the-clock hands do, `/world/testbed/agent/at-post`). The
  alternative was a seat's field — a watch is a post's hours.
- Cost: each metabolic slice's `restorePlasma` reads `bloodVolume`, which
  runs `reconcileConditions` (~0.8 ms a slice), now the largest per-slice
  term of a clock jump's drain.
- **Per-species sleeping lines** (*curled on the straw*, *hipshot in the
  shafts*, *lifts his head, awake*, a rough sleeper's own line as they lie
  down) shipped as the defaults — *falls asleep* · *wakes* · the derived
  *asleep on …* / *dozing* · *goes to bed*; no sleeping-line row field
  exists → [organism-sleep-slate](../slates/engine/organism-sleep-slate.md).
- **A night-shift hand leaves work to sleep** when drowsy in its rest
  phase (a `body` want outranks a `work` want in one band) unless its row
  declares a `watch:`; no shipped row declares one.
- **Crepuscular peoples tire faster** outside dawn and dusk (the rest
  factor applies outside both windows): weary after about 13.5 waking
  hours instead of 16.
- **Two per-body game-clock alarms** — `sleepNextAtS` beside
  `thermalWakeAtS`, by design (different crossings; the thermal one is
  capped hourly). A third is the signal to lift a shared *body alarm*.
- **cast-in-winter step 5** (the smith drinks within a day) missed once by
  0.3 points after passing other runs and on master; undiagnosed — likely
  an exhausted smith's sleep arm (critical) outranking pressing thirst in
  the beats after a jump.
- Seen on the walk, not sleep's: the bond line runs two sentences with no
  full stop between (*"…when you ask It moves off…"*), an old collie
  reports `stage: newborn` at 1.4 kg, and the "You" row reads *walking*
  while sneaking.

## History

**The sleep build (MR !756, 2026-11-29 – 30).** Executed sleep-requirements
through sleep-plan (both retired at the sweep, with sleep-slate). What the
build decided that the plan didn't, kept here because review starts from it:

- `leftAtS` is an accessor (now while connected), because the shutdown
  capture never goes through `save()`; it declares `clock: false` (the
  anchor the night bills from).
- Pressure reads the calendar hour (there is no synchronous *is the sun up
  here* read); each metabolism slice reads its own hour.
- The list of mind verbs is longer than first planned (`charactergen` is
  exempt, plus records, lists and institutions run through an app); each
  entry's reason is in `check-command-views.ts`.
- Pain keeps its own cue logic (its recovery runs on a second axis,
  relief); `FeltLadder` carries breath and sleepiness.
- A carried bedroll refuses through the folded-chair gate.
- Asleep, `~here` names nobody, so a sleeper answers by `reply` or reaches
  its contacts.
- The heat term applies only to a sleeper; awake recovery and convalescence
  read surface × worn.
- The night is billed at restore (the character-select screen materializes
  every character) and told at session start.
- **The drive found:** a sleeper's metabolism was never brought current
  (every body verb refuses before reading the body), so a night was billed
  awake after a `wake`; fixed by reconciling at falling asleep and at
  waking. Also: `sleep` refused a construct as inanimate (the view drops
  `requiresAnimate`); the harness counted a body returning asleep as never
  arrived; a drive's bed and floor keep their dirt between runs
  (`testharness soil … all 0`).
- **Review (owner):** the night moved from `Avatar` to `Character` (every
  person), with NPC pressure and an off-stage night
  (`Stuff.onReturnedToStory`); every far-past guard was deleted for every
  body, with the dead gap constants; the preference that every organism
  sleeps by its species is [organism-sleep-slate](../slates/engine/organism-sleep-slate.md).

**The organism-sleep build (MR !768, 2026-12-01 – 04;
`ec280855c4..build/organism-sleep`, from `5efbcc0de5`, the requirements,
to the sweep).** Executed organism-sleep-requirements through
organism-sleep-plan. Three shifts a reader starts from:

- **It covers every body.** The pressure installs on `Creature`, so a
  beast, a kept animal, a draft animal and a head of stock carry it; an
  animal sleeps by its body's rule (never a brain — the wolf's brain is
  `idles`, the ox has none), a person on stage by `fends`' fourth arm, and
  a species row (inheriting a kind row) says how its kind sleeps.
- **The stock moved off the metabolic clock.** `Metabolic.restSleep` and
  `circadianDrain` are deleted; the stock integrates in closed form from
  its own stamp, reading the stored reserve. *Why:* an animal's metabolism
  must not be read (the stray guard), and two integrators of one stock is
  two heads. A gap over 12 h now integrates by its real phases where the
  old slice cap read factor 1.
- **It became its own mixin on review.** The plan put the regulation on
  `Creature`; some 500 lines of it (22 members, two persistent clocks)
  moved to `SleepRegulationMixin` (`lib/sleep/`, with `SleepHabit`), the
  sibling of `ThermalRegulationMixin` — a concern with its own state,
  clock and rules is a mixin, and a composition point holds none.
- The drive also found, and the build fixed: a bed is a slot the body may
  take; a woken person gets up; a pinned kept animal says which cast line
  it stands in for; a draft animal wakes before it is made to go; the
  heat's sweat cap and a fight's work scale by the body's skin; a sleep
  change settles the heat first (a 24 h jump's drain fell from up to
  100 s to under 20 s).

