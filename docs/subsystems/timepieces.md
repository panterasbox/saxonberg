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

## Keeping its own time — what makes a watch wrong

Two things, and so two mixins in `lib/time/`, neither knowing the other:

| | keeps its own time, and so goes wrong | runs down until it is wound |
|---|---|---|
| mixin | **`ClockDriftingMixin`** | **`WindableMixin`** |
| verb it offers | `adjust` | `wind` |
| the row says | the four figures of its escapement | how long a full winding runs (`windingRunsS`, two days if it says nothing) |
| a pocket watch, a wristwatch, an alarm clock | ✓ | ✓ |
| a watch on a battery | ✓ | — |
| a clock in a tower | ✓ | ✓, eight days |
| a music box | — | ✓ |
| the smartwatch | — (it copies the true hour) | — |

`lib/time/__tests__/what-drives-it.test.ts` builds the battery watch, the tower clock and the music box; no row ships
one.

### The drift

`ClockDriftingMixin` folds in `TimekeepingMixin` and answers its read:

```
displayed = setTo + runSeconds + gainedSeconds
gained per day = beatError × beatSign × 2^(1 − grade)
               + tempCoeff × (T − 293 K)
               − wearError × (1 − condition)
               + motionError (while worn)
```

⭐ **The drift is the mechanism's.** A row states no rate. It extends an
escapement's kind row (`/platform/thing/timepiece/kind/verge`, `…/lever`),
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

(`ClockDrifting.test.ts` reads the shipped rows and holds this table.)

### What drives it

⭐⭐ **The clock asks one question: `secondsRun()`, how long has it run in all?** The answer is a count that only grows
and stands still while the thing is stopped. The clock keeps the count it last saw and moves its hands by what it has
grown. By default the count is the world's clock, so a timepiece never stops. Whatever can stop it answers instead:

- **a winding** — `WindableMixin` keeps the count, and answers because it is composed outside the clock
  (`lint:mixin-order` holds that order);
- **a battery** — the class answers off `BatteryMixin`: it is its own drawer (`drawnBy`), and adds to the count what
  each settle of the battery could drive.

⭐ It is a running total, and not *how much of the last hour did you run?*, so it does not matter who reads which first,
or how often. A watch that stopped, was wound, and is looked at only a day later has gone for what it went and no more.
For the same reason nothing has to tell the clock that it is being wound, and setting the hands of one that has run down
does not start it.

What is left of a winding is a `Reserve` (`winding`, in seconds) spent against game-time when it is read, full the
first time the thing goes.

### The two verbs

The platform's: the views at `platform/cmd/device/{wind,adjust}` and the controllers at `platform/idea/cmd/device/`.

- **`wind <thing>`** (`WindController`) — full again, and it goes on.
- **`adjust <timepiece> <HH:MM>`** (`AdjustController`) — sets the hands to an explicit time; the drift starts again
  from there. There is no clock to sync to: the player reads the tower and
  dials it in by hand, which is exactly why it re-drifts.

⭐⭐ **Each mixin is both the GATE and the CONFERRER of its verb.** It contributes the view on `inventory` and
`environment`, so one in the hand and one that stands in the room both answer, and a composer has nothing more to say.
A composing class's own `commandContributions` adds to the mixins' and never replaces them (class-chain statics union
across mixins). The controllers narrow on the same mixin, so an accurate timepiece is offered neither verb and a battery
watch only `adjust`.

`Watch` (`platform/thing/Watch.ts`) is a brass hunter-cased pocket watch: both mixins and a lid (`Sealable`; shut, the
dial is hidden and `currentReading()` is null). ⭐ *The dial reads 14:07.* is `ClockDriftingMixin`'s own line on `look`,
wherever `currentReading()` answers. The testbed shop sells
one (`/world/testbed/thing/timepiece/pocket-watch`). `Wristwatch` is both on a wrist (`wrist:left`, or
`wear … --right`) with its dial open; `AlarmClock` is both with a bell.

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
it, then the things in reach, the truest first. `with <timekeeper>` names one, and a phone or a watch that
shows your line *is* your Clock. ⭐⭐ **Nobody else's Clock answers you**, whichever way `with` names it, and no
clock you could not lay a hand on: the slot asks `canReach`, the finder passes over an app that is not on your own
line, and the thing itself says who may set it (`Reminding.mayBeSetBy`: whoever has it to hand; the Clock app, its
person alone). Only an app on a person's line speaks to them through it (`HasLine.alert`).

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
one that is felt before one the room hears, and `LineCarrier.alert` does the telling: on `vibrate`, *Your phone buzzes
against you: 07:00.* (or *tea*); on a wrist, *Your watch taps at your wrist: 07:00.*
([aether-devices.md](./aether-devices.md) § *How a carrier tells you*). Its answer is whether that reached anybody. While
it did not (nobody connected, no carrier working, a silent screen and a sleeper), the app goes on owing it and tries
again at `onReached`: the person came in, woke, acted, or readied a phone. That is also how one that came due while
they were away arrives at their next login.

## The smartwatch

`Smartwatch` is an accurate `Timekeeping`: it reads the world's clock while its battery lasts and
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

- **A mechanical piece** extends an escapement's kind row, which is a movement and names no case, and states what it is
  on top: its class, a name, a material, a mass, `slotClaims` for a wrist, and `windingRunsS` when it is not a watch's
  two days. A better one is a better grade, never a smaller figure. A new escapement is a kind row
  with the four figures.
- The six reference pieces are the testbed's (`/world/testbed/thing/timepiece/`), sold at its shop's counter. The
  launch world has none.
- **To see one drift** in a drive, set it (`adjust`), jump less than a day at a time, and read `gainedSeconds`
  through an `eval` on the testbed; the dial shows minutes.

## Module placement

| Artifact | Path |
|---|---|
| `TimekeepingMixin` · `ClockDriftingMixin` · `WindableMixin` · `RemindingMixin` · `StopwatchMixin` · `Waits` · `CountingActivity` | `lib/time/` |
| `ClockApp` | `platform/idea/`; its row `/platform/idea/app/clock`, its listing `apps/clock.yaml` |
| `Time` (the value a dial reads) | `lib/time/Time.ts` |
| `Watch` · `Wristwatch` · `AlarmClock` · `Hourglass` · `Stopwatch` · `Smartwatch` | `platform/thing/` |
| `WindController` · `AdjustController` | `platform/idea/cmd/device/` |
| the timer, stopwatch and alarm controllers | `platform/idea/cmd/device/clock/` |
| `BodyReading` | `platform/idea/reading/` |
