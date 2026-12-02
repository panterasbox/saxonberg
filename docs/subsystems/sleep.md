# Sleep

> **Status:** shipped by the sleep build (`build/sleep`).

Sleep is three things: a **state of consciousness** (the body is taken,
the mind is not), a **pressure** the played body feels in words, and
**logout as a night**. A dropped connection is held for a window, then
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
| `Vitals.operable`, `OperateController` | **counts as awake**: the knife wakes, anaesthesia is still needed |
| `Vitals.noticeGripLost` | **keeps its grip** |
| `requiresConscious` | refused, worded *"You are asleep."* |
| locomotion landing, blood draw, `searchRefusal`, ears clearing, `isManned`, `HaulOut.isHelpless`, the phone's `canReadAScreen` | not conscious, as shipped |
| `CombatLogic` downed (`=== 'unconscious'`) | not downed |

`Species.sleeps` (default true) says whether a kind of body sleeps; the
construct row (`tutor-bot/mk-iv`) says false: no pressure, `sleep` answers
*"You do not sleep."*, and its time away is out of time.

## The verbs, and the body taken

`sleep` and `wake [target]` (category `posture`) are afforded by
`VitalsMixin` and run through IO-only controllers over
`Vitals.fallAsleep()` / `Vitals.wake(cause, by?)`. `sleep` is refused
standing or mounted (*"Lie down first."*; sitting is allowed and rests at
the posture base 0.6), already asleep, or by a body that does not sleep.
`wake` relieves every affliction declaring `sleep` and narrates its cause:
`self` (*You wake.*), `shaken` (*{by} shakes you awake.*), `name`
(*Someone says your name, and you wake.*), `harm` (*You wake, hurt.*),
`return` (silent; the night's line speaks). A sleeper cannot shake anyone.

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
as a whole word, wakes it, and that line passes. A name is `NamedMixin`'s,
so a player and a Cast member can be called awake; an animal cannot.
**Harm** wakes at `afflict()`'s one door (a trauma or a shock; a poison
does not).

Others see it: *"They are asleep."* on `look`, and the person card's
*Now: asleep on the bed* (`Posed.currentRest`).

## The aether asleep

Receiving was already right: a phone (`manifestsAs: read`) holds what comes
in while `canReadAScreen()` is false, and an implant, a worn headset or a
shade's attunement (`known`) delivers. Sending gains the half: asleep
through a `read` host, `sendRefusal()` answers `asleep` and the line is held
(*"Your phone is in your hand, and you are asleep."*). Waking re-checks the
hold (`noticeTuning()` from `wake`), so held lines flush when the eyes come
back. ⚠ Only asleep: an unconscious body can still `dm` from a phone, a
shipped hole this build recorded and left alone.

## Sleep pressure

The `sleep` reserve (`SLEEP_RESERVE_KEY`), 100 = fully slept, theme
`biological`, no floor effect, is carried by **every person**, players and
the Cast alike (`Character`'s constructor, and if absent on restore; owner,
review of !756). An animal carries none, so it has no word and no throttle.
A person who does not sleep carries the reserve and never reads it.

⚠ An NPC that never leaves the story never sleeps yet (no brain chooses
to): it drains toward *exhausted*, which slows its recovery and nothing
else. A brain that lies down and sleeps is npc-behavior's next step.

The stock keeps its own clock, `Creature.reconcileSleep` (organism-sleep
D2; integrated in closed form, by the hour, reading the stored reserve):

- **awake** it drains `sleep.drainPctPerH` (3.704) × the circadian factor:
  `sleep.activeFactor` (1) in the species' active phase,
  `sleep.restFactor` (1.25) in its rest phase, by the calendar hour (day
  06–18; cathemeral, aperiodic, unset, or a slice over an hour: 1). Each
  slice reads its own hour;
- **asleep** it refills `sleep.refillPctPerH` (12.5) × posture base ×
  `restRead().quality` / `sleep.referenceQuality` (2, the shipped bed lying).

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
nights soil a bed (pinned against `SOIL_DEFAULTS`). The dorm `Bed` composes
`SoilableMixin` for it. A nightshirt worn to bed takes it, and the packed
shirt stays clean.

## A dropped connection

A drop is held for `connection.dropGraceMs` (seeded in
`settings/connection.yaml`; two real hours, the length of a livestream; a
missing seed is the default, never 0). Through the window the body stands
**held, exactly as linkdead bodies always have** (the freeze is bounded,
not retired). A return finds the same body (`markSessionStarted` and
`claimForLogin` cancel the window). When the window ends with the body still
linkdead, the drop becomes a sign-out: `PlayerLoggedOut`, then the sign-out
path whole, its holds rechecked (fighting, dying, in water, carried,
parked: the body stays).

`Avatar.leftAtS` is the game second a live session last had the body. It
is an **accessor**: *now* while connected, so every capture path records it
(the shutdown sweep does not go through `save()`); the drop's moment after
`onLinkdead` stamps it.

## The night

**A person away is a person asleep**, by one of two paths:

- **a player's return** (`Avatar.wakeFromAbsence`, in `onRestored`) calls
  the night, `Character.sleepThroughAbsence(gapS)`: `G` is the game time
  since `leftAtS` (a record older than this build falls back to its own
  last metabolism stamp); the clocks stand at the leaving; the body sleeps
  where it lay; inside the night harm does not wake it, and the return
  does;
- **an NPC back from off stage** (`onReturnedToStory`, the hook
  cast-in-winter's walk calls after moving its clocks) does not run the
  night: the time out of the story is its night. Its clocks are already out of time (no hunger, no
  clock), so the night adds only the sleep: one step of a full night's
  refill in a bed of its own (`Creature.sleepOffStage`, at its kind's refill scale), and it stands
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
     `sleep.goodNight` 1.5: *"You slept well."*; else *"You slept badly —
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

The **bedroll** (`/stuff/thing/gear/bedroll`): a `FoldingChair` row, sold
rolled, not fixed in place, restQuality 1.4, warmth 7. The **nightshirt**
(`/stuff/thing/clothes/nightshirt`): loose linen, an inner layer. Both are
sold at the general store beside the bed (12 and 6). The shipped bed, the
dorm bed and the infirmary cot gain `warmth: 12` (a sleeper at 0.5 clo shivers below ~300 K of air, so a quilt must carry a ~15 °C room; 5 left a 21 °C room a cold night, found by the finalize drive). The testbed hall has a bed
(`/world/testbed/thing/bed`), and `testharness soil <thing> <kind>
<amount>` stages a soiled one.

## Deferred

⭐ **Every organism sleeps by its species (the owner's preference, review of
!756).** The capacity (`fallAsleep`/`wake`) is already every body's, and the
switch (`Species.sleeps`, default true) and rhythm (`circadianBand`) are
every species'. The pressure and the night are still `Character`'s. Later,
both move down to `Creature`, so any organism that sleeps does so
implicitly, by its rows, with `sleeps: false` as the opt-out. A hunter
waiting for its prey to sleep then emerges without being authored. It lands
with the brain that makes an animal lie down, never before. See
[organism-sleep-slate](../slates/engine/organism-sleep-slate.md).


NPC sleep off stage (npc-behavior); the far-past guard on every body but a
player's (thermal-slate's one reconcile shape); a body that stays when its
player drops (absent-body-slate); a sleeping draught, sleep that
consolidates learning (pharma-slate, wellbeing-slate); loud noise that
wakes, stealth against a sleeper (physiology-slate 7d).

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

