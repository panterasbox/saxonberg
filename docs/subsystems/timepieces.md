# Timepieces — clocks, watches and what they read

What tells a person the hour, what is wrong with it, and what else a thing on a wrist can say. The world's
own clock is [time.md](./time.md)'s; nothing here is an authority on the time.

## Reading the hour — `Timekeeping`

The world clock ([time.md](./time.md)) answers "what time is it"; **`Timekeeping`**
(`lib/time/Timekeeping.ts`) is the in-world capability of *displaying*
that time. Anything you can look at to read a clock face — a pocket
watch, a wristwatch, a sundial — composes `TimekeepingMixin`. Its whole
inter-Stuff contract is a single read method:

```ts
interface Timekeeping {
  currentReading(): Time | null; // null = no legible reading right now
}
```

`Time` (`lib/time/Time.ts`) is the return shape — a small named
value-object (peer of `Quantity`/`Reserve`) holding a wrapped
minute-of-day (`0..1439`) and formatting it `HH:MM`. It fills the one
gap `DefaultCalendar` leaves: the calendar decomposes the game-time axis
into a full `{year, month, day, …}` date, but a clock face shows only
the hour-and-minute, wrapping at midnight. Derived on read, never
persisted, immutable.

The base `currentReading()` returns null; every real timepiece overrides
it with its own read physics. `TimekeepingMixin` deliberately grants
**no verbs** — the capability marks "reads time", not "operates a
mechanism". An accurate timepiece is plain `Timekeeping` reading
`WorldClockApi` straight, so it affords nothing extra. The
smartwatch below is one.

## The clock tower is prose, not Stuff

The University Avenue crossing's tower is **not** a `Timekeeping` object
and there is no `ClockTower` class. It's a dynamic `tower` *detail* on
the room that reads `WorldClockApi` directly at look-time and renders the
civic time in prose. Fixed scenery whose only job is to show true time
needs no mechanism and no instanceable class — the detail seam is
enough. The tower is the honest reference: it always shows true civic
time.

## The movement — what makes a watch wrong

A *mechanical* timepiece drifts because nobody ever sets it right and its
mainspring runs down. That physics lives in
**`MechanicalMovementMixin`** in `lib/time/`, beside `Timekeeping`, and any
pack's clockwork may compose it. The concrete timepiece (`Watch`) is the kernel's
(`platform/thing/Watch`), and so are the two verbs, which the mixin offers.
The mixin folds
`TimekeepingMixin` over `ReservedMixin` (a composing class is
`isTimekeeping` and `isReserved` for free), re-defining the read with its
drift model:

```
displayed = setTo + runSeconds + gainedSeconds
gained per day = beatError × beatSign × 2^(1 − grade)
               + tempCoeff × (T − 293 K)
               − wearError × (1 − condition)
               + motionError (while worn)
```

⭐ **The drift is the mechanism's.** A row states no rate. It extends an
escapement's kind row (`/stuff/thing/timepiece/kind/verge`, `…/lever`),
which states the four figures in seconds a day; the piece supplies the rest:
its grade (each one above fair halves the beat error), how worn it is, its own
temperature, and whether somebody is wearing it. `beatSign` is settled off the
piece the first time it goes and kept with it: two watches of a make are out by
the same amount in different directions, for good. `rateNow()` is the read.

A gap is integrated when the watch is next read: its warmth over the gap's own
temperature trajectory (a warm afternoon counts though it is over), the other
terms as they stand. Worn, a watch is halfway between the air and its wearer's
skin, so one worn in the cold still gains. A month (30 days, wound daily, fair
grade), minutes gained by one that beats fast / slow:

| | 20° | 30° | 0° | 20°, half worn out |
|---|---|---|---|---|
| verge | +150 / −150 | +95 / −205 | +260 / −40 | −300 / −600 |
| lever | +10 / −10 | −45 / −65 | +120 / +100 | −140 / −160 |

(`MechanicalMovement.drift.test.ts` reads the shipped rows and holds this
table.) `runSeconds` is the game-time the mainspring has *permitted* the
movement to run since it was last set. The mainspring is a `Reserve` depleted
lazily against elapsed game-time; when it floors, both freeze and the movement
holds at its stop-time until wound. The full spring installs lazily on first
touch (a stored `reserves` record from hydrate is honoured wholesale), so no
mixin constructor is needed.

Two verbs, the platform's — the views at `platform/cmd/device/{wind,adjust}`
and the controllers at `platform/idea/cmd/device/`:

- **`wind <timepiece>`** (`WindController`) — refills the mainspring to
  full; the movement resumes ticking.
- **`adjust <timepiece> <HH:MM>`** (`AdjustController`) — sets the hands to an explicit time and re-anchors the
  drift. There is no clock to sync to: the player reads the tower and
  dials it in by hand, which is exactly why it re-drifts.

⭐⭐ **The mixin is both the GATE and the CONFERRER.** The views are the
platform's, so the kernel may name them: `MechanicalMovementMixin` contributes
both on `inventory` and `environment`, and every composer — a pocket watch, a
clock in any pack — is windable and settable with nothing more to say. A
composing class's own `commandContributions` adds to the mixin's and never
replaces it (class-chain statics union across mixins). The controllers narrow
on the same mixin, never on `instanceof Watch`, so an accurate/aether
timepiece composing plain `Timekeeping` offers neither verb — which is the
whole point.

`Watch` (`platform/thing/Watch.ts`) is the concrete demonstrator —
a brass hunter-cased pocket watch = `Sealable` (the lid; shut → dial
hidden → `currentReading()` null) + `MechanicalMovement` + `Detailed`
over `Good`. It adds only the lid. ⭐ *The dial reads 14:07.* is the
movement's own line on `look`, wherever `currentReading()` answers. The testbed shop sells
one (`/world/testbed/thing/timepiece/pocket-watch`). `Wristwatch` is the same clockwork
worn on a wrist (`wrist:left`, or `wear … --right`) with its dial open;
`AlarmClock` is it with a bell.

⭐ **Two clocks disagree, and nothing points it out.** The tower shows true civic time and the watch does not:
the world is legibly inconsistent because its objects have honest
physics.

## On the wrist

A body plan's `wrist:left` and `wrist:right` take a wearable each (three deep: a watch over a bangle). A watch
claims one side and goes on the other with `wear <watch> --right`; the side is the slot it is in, so it is kept
over a restart ([embodiment.md](./embodiment.md) § *One side of a pair*).

`Timekeeping.glancedAt(reader)` is called by `look`: a look at a timepiece on your own wrist is seen (*Iffy glances
at her wrist.*), and the time it showed is not told.

## What times: a span, a run, an hour

Reading the hour and measuring a span are two jobs, so two mixins sit beside `Timekeeping` and neither is one.

| Mixin | keeps | in |
|---|---|---|
| `RemindingMixin` | what it was asked to go off for: a **span** running down, by a label; an **hour** come round, once or daily | a span in real seconds (`WorldClockApi.wallNowMs`), so one falls due while nobody is here; an hour in the game day |
| `StopwatchMixin` | one hand and its laps | real seconds, by the same read |

⭐⭐ **`RemindingMixin` knows nothing of who is told, or by what.** It stores what is due, waits, goes off, goes on
owing what reached nobody, and catches up after a restart. Its host answers for the rest, each with a default:

| the host says | default | `ClockApp`, on a person's line | `Hourglass` | `AlarmClock` |
|---|---|---|---|---|
| what it can keep (`canKeep`) | either kind | either | its own `intervalS`, whatever it is asked for | an hour |
| whether it keeps only one (`keepsOnlyOne`) | no | no | yes | yes |
| by what clock (`reminderClockS`, `gameSecondsUntil`) | the world's | the world's | — | its own hands, at the pace they go; never, when the spring will run down first |
| how it goes off (`goOff`, which answers whether that reached anybody) | nothing hears it | by whatever they carry (below) | nothing: sand makes no sound, so look at it | a bell (`loudnessDb`, over a shout) to whoever is in earshot |

So anything with a voice could be asked to say when: `lib/time/__tests__/Reminding.test.ts` does it with a porter who
has no phone, no app and no line. Nobody in the game does yet.

⭐ **Every entry keeps its own moment**, because nothing scheduled outlives a restart. `settleReminders()` lets what
is due go off and waits for the next; the host calls it when it is back in the world, and when somebody may be there to
be told who was not. A moment that went by meanwhile is told then, once: an hour for every day skips every day it
missed. An alarm clock settles again when it is wound, set or moved. The waiting itself is `Waits`, one wait on each
clock, which the calendar uses too ([calendar.md](./calendar.md)).

## The three verbs

`timer`, `stopwatch` and `alarm` (`platform/cmd/device/clock/`) come from what does them: the Clock app gives all three,
an hourglass `timer`, a stopwatch `stopwatch` and an alarm clock `alarm`, held or standing by. `timer` is the person's
too (`Avatar`), because a person can count in their head; nobody has a stopwatch or an alarm in them. So an NPC, or a
player with no phone, is given the verb by being given the thing. When no carrier shows your line, the dispatcher
passes the Clock over for the verb's next offer, and with none it refuses as for any app, naming what is wrong or how
to install it. `TimekeeperControllerBase` finds what answers: the Clock on your line, when something you carry shows
it, then the things in reach, the truest movement first. `with <timekeeper>` names one, and a phone or a watch that
shows your line *is* your Clock.

- A timer's span and a stopwatch's are **real** time. An alarm is an hour of the **game** day, by the clock it is
  set on.
- What `with` names must keep the kind that is asked of it: an hourglass *has no alarm to set*, an alarm clock *doesn't
  count down* (`MixinRefusals`, by the verb).
- **With nothing to time it by you count in your head** (`Character.countOff`, a `CountingActivity` on the
  attention). It is out by up to a fifth either way at no `awareness`, 3 % at the best, settled by who is counting and
  the second they began: never drawn, so asking again does not improve it. Interrupted, it is lost.
- An hourglass answers bare only for the span that is in it. Named, it runs what it has and says so.

## Being told

⭐ **The app owes it; the person's line tells it.** `HasLine.alert(notice)` picks one carrier that shows the line,
one that is felt before one the room hears, and `LineCarrier.alert` does the telling
([aether-devices.md](./aether-devices.md) § *How a carrier tells you*). Its answer is whether that reached anybody. While
it did not (nobody connected, no carrier working, a silent screen and a sleeper), the app goes on owing it and tries
again at `onReached`: the person came in, woke, acted, or readied a phone. That is also how one that came due while
they were away arrives at their next login.

## The smartwatch

`Smartwatch` is an accurate `Timekeeping` with no movement: it reads the world's clock while its battery lasts and
is a dark screen after. It is a **line carrier** on the phone's terms ([aether-devices.md](./aether-devices.md)) and a
`Tool` of capability `vitals`, both only while it is worn and charged: in a hand it is neither.

⭐ **It reads the wrist it is on and tells nobody else.** `BodyReading` ([instrumentation.md](./instrumentation.md)) is
three `Reading` rows, `/platform/idea/reading/{pulse,calm,body}`:

| said | reads |
|---|---|
| `measure pulse` | the heart now: rest, plus the share of the way to its most that the power being put out asks (`Exerting.pulse`) |
| `measure calm` | the equanimity number |
| `measure body` | both, with temperature, blood alcohol, the last day's sleep and what it is short of, and how far the feet went today (`Footing.walkedTodayM`) |
| `analyze pulse <someone>` | no watch: two fingers on a wrist in reach. A word and a round number it is over, closer with the medicine Discipline. The one touched is told |

`Reading.readsFor(instrument, actor)` is the hook that asks whether the watch is on the asker. Asking a watch about
anybody else is refused (`readings-are-the-wearers`), and a look at one, your own or another's, says the hour: no
figure of a body is in the line, the card or the frame. Nothing in the game is decided by these figures.

## Authoring one

- **A mechanical piece** extends an escapement's kind row and states what it is on top: a name, a material, a mass, and
  `slotClaims` for a wrist. A better one is a better grade, never a smaller figure. A new escapement is a kind row
  with the four figures.
- The six reference pieces are the testbed's (`/world/testbed/thing/timepiece/`), sold at its shop's counter. The
  launch world has none.
- **To see one drift** in a drive, set it (`adjust`), jump less than a day at a time, and read `gainedSeconds`
  through an `eval` on the testbed; the dial shows minutes.

## Module placement

| Artifact | Path |
|---|---|
| `TimekeepingMixin` · `MechanicalMovementMixin` · `RemindingMixin` · `StopwatchMixin` · `Waits` · `CountingActivity` | `lib/time/` |
| `ClockApp` | `platform/idea/`; its row `/platform/idea/app/clock`, its listing `apps/clock.yaml` |
| `Time` (the value a dial reads) | `lib/time/Time.ts` |
| `Watch` · `Wristwatch` · `AlarmClock` · `Hourglass` · `Stopwatch` · `Smartwatch` | `platform/thing/` |
| `WindController` · `AdjustController` | `platform/idea/cmd/device/` |
| the timer, stopwatch and alarm controllers | `platform/idea/cmd/device/clock/` |
| `BodyReading` | `platform/idea/reading/` |
