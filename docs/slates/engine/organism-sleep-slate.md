# Organism sleep — every body that sleeps, by its species

> **Maturity:** designed · 2026-12-01

> **Status: UNBUILT · opened 2026-11-30 (owner, review of the sleep MR !756).**
> **Left:** sleep pressure and the night move from `Character` to the body
> (`Creature`) · a body sleeps by its species' `circadianBand`, implicitly ·
> `Species.sleeps: false` is the switch off · an on-stage NPC answers
> tiredness the way it answers cold, thirst and hunger (`fends`) · an
> animal's brain lies down and sleeps (wild and kept) · the sleeper as
> prey: a hunter waits for the deer to bed down.
> **Size:** a build: a short follow-on to sleep, or the first wave of the
> mind build (see § Fit with the mind slate).

## The owner's words

> *"Should any organism need sleep depending on their species? … I like the
> idea of a hunter waiting for his prey to sleep. I dunno if we want that
> kind of content explicitly authored that way with a switch or if
> everything should just work that way implicitly with a switch to turn it
> off if you want."*
>
> *"We'll figure out the NPC solution later."* Then: *"let's slate this, we
> might even do it as an immediate follow on depending on how it fits with
> the mind slate."*

## ⭐ The preference (decided at review): implicit, with a switch off

**Every organism whose species sleeps carries sleep pressure and sleeps on
its species' rhythm, with nothing authored per creature.** A species row
that says `sleeps: false` turns it off. How the lenses decide it:

- **Lens 2 (creative expression).** The ordinary case needs no authoring:
  a new animal is a species row, and it sleeps when its kind sleeps. The
  bespoke case (an animal that never sleeps, a guard dog that dozes on
  duty) is a row value, not code.
- **Lens 1 (pedagogy).** When an animal sleeps is derivable natural
  history: a diurnal deer beds down at night, an owl at dawn, a
  crepuscular rabbit is up at the edges of the day. A hunter who learns the
  rhythm is rewarded for knowing the world, and the world doesn't
  contradict the field guide.
- **Lens 3a (immersion).** A world where only people sleep, and every animal
  is awake at every hour, betrays itself the first time someone watches a
  meadow at night.

So **the hunter waiting for his prey to sleep is emergent content**, not a
scripted scene: the deer is asleep because it is a deer at night, and
asleep it doesn't see the hunter coming (D5 below).

## What already ships (the sleep build, !756)

| piece | where | for whom today |
|---|---|---|
| the capacity: `fallAsleep` · `wake` · `isSleeping` · the asleep record | `VitalsMixin` | **every body** (any `Creature`) |
| the declaration: `Species.sleeps` (default true) | `Species` | every species; `false` on the construct |
| the rhythm: `circadianBand` | species rows | authored on 80 rows (diurnal · nocturnal · crepuscular · cathemeral · aperiodic) |
| the senses asleep: the room is dropped, harm wakes, a name said aloud wakes | `SensorMixin`, `Vitals.afflict` | every sensor body, so a sleeping animal already doesn't see you |
| **the pressure** (the `sleep` reserve, the words, the recovery throttle) | `Character` | **people only** |
| **the night** (`sleepThroughAbsence`: a gap slept as one night, with a floor) | `Character` | **people only**: a player's return, and an NPC back from off stage |

What's missing is the pressure and the night below `Character`, plus
**something that makes a body lie down and sleep when its rhythm says so**.
Nothing in this build does that for an animal, or for an NPC who never
leaves the story.

## The design

**D1 · The pressure and the night move to the body.** The `sleep` reserve
installs on `Creature` (every body), and `sleepThroughAbsence` moves from
`Character` to `Creature`. A body whose species says `sleeps: false` carries
no reserve and has no word, so the switch is the row. ⚠ The reserve's
install moves with the brain in D3 and D4, never ahead of it. A need
nothing lets a body meet is the failure (review question P2) that kept
pressure off NPCs and animals in the first place.

**D2 · The rhythm is the species'.** Pressure drains faster in the
species' rest phase (shipped: `sleep.activeFactor` / `restFactor` off
`circadianBand`). Sleep is *chosen* in the rest phase: a body's own decision
to sleep reads its band and its pressure, so a diurnal body sleeps at night
when it is tired, and a tired one naps by day.
- **Aperiodic is not sleepless** (mind-slate census row 11): a whale has no
  daily rhythm and still sleeps, when its pressure says so.
- **Cathemeral** sleeps in bouts.
- **`sleeps: false`** never does.

**D3 · An on-stage NPC answers tiredness the way it answers cold, thirst
and hunger.** Tiredness becomes a fourth discomfort in `fends`, the person
kind's one deliberation (`NPC.discomfort('sleep')`: drowsy → wanted, weary
→ pressing, exhausted → critical). `NPC.seeTo('sleep')` goes where a rest
is answered (a bed the hand may use, by the same derived `answerFor`; else
the floor of somewhere it may be) and uses it by the player's verbs: `lie`,
`sleep`. A Cast member off stage already sleeps through cast-in-winter's
return (!756); this covers the one who never leaves. A person who must not
sleep on duty says `{ remove: /lib/behavior/fends … }`, or declares its
watch: the exception is declared, never coded.

**D4 · An animal sleeps where it stands, or beds down.** A wild animal's
brain (beside `wary`) and a kept animal's (`KeptAnimal`) choose sleep in
their rest phase when tired: a deer beds down in cover, a hen roosts, a cat
sleeps anywhere. Where a species beds down is a row value (its
`bedsIn`, a place kind or a fixture), so a new species is a row. A kept
animal in a stall with straw sleeps better than one on bare stone: the
shipped rest read, unchanged.

**D5 · The sleeper as prey.** Nothing new in the senses: asleep, the room is
dropped (shipped). What the hunt needs:
- **the stealth contest against a sleeper**: a sleeper does not perceive a
  sneaking hunter at all, and a loud one wakes it (physiology-slate 7d's
  *loud noise that wakes*, D5's threshold in the sleep build);
- **combat against a sleeper**: the first blow lands on a body that cannot
  defend, then harm wakes it (shipped). Combat's opening-exchange rule
  should read the sleeper as unready. A finding for combat, not a new
  mechanic here.

**D6 · Fit with the stock and the hunt.** Hunting and foraging are still
open designs (memory: *hunting/foraging left open*; ⛔ never use the
fishery as precedent). This slate gives the hunt one honest fact, that a
prey animal sleeps by its kind, and decides nothing else about hunting.

## ⭐ Fit with the mind slate

The mind build's equanimity meter ([mind-slate](./mind-slate.md)) reads
**tiredness** as one of the body states that throttle recovery, and
**sleep** as one of what restores it ("a good meal, a bath, company,
sleep"). Its census already gives pets, working animals and wild animals
(rows 7–8) **the body half of the meter**. So:

- **Without this slate, the mind build has no tiredness input for an
  animal,** and no sleep to restore it. The census row is a promise on
  nothing.
- **With it,** sleep is the mind build's first body-state input that exists
  for every body: the same declaration-on-the-row shape the mind build
  wants for all its inputs ("which body states throttle recovery is a
  declaration a species carries, never a list in code").

**Recommendation:** do this as an **immediate follow-on to sleep, or as
the first wave of the mind build**. Both readings work, because the census
work is shared: the mind build must census every body anyway (people,
constructs, the shade, Extras, pets, wild animals, the aperiodic). This
slate's D1 to D4 are that census applied to one input. Two findings carry
over:
- **The shade** (census row 4) inherits a human's day from sapiens and
  must declare `sleeps: false` (it doesn't sleep; the sleep build left it
  as R9).
- **An Extra** (row 6) is a role, not a person. Whether a role sleeps is
  the off-stage question cast-in-winter already answers (it is out of the
  story).

## Open questions (for requirements)

1. Does an animal's pressure reach *exhausted* and throttle its recovery,
   as a person's does, or does an animal simply sleep when its band says?
   (Lean: the same reserve and the same throttle: one model.)
2. Is `bedsIn` a row value, or derived from the species' habitat?
   (Lean: derived where the habitat says it, authored otherwise.)
3. Does a sleeping NPC on duty (a night porter) need a *watch* declaration,
   or is `remove: fends` enough? (Lean: a declared watch, since a porter
   who dozes is content.)

## Honest biology left out (requirements, 2026-12-01)

Checked against real animal sleep at requirements; these are true and not modeled yet:
- **Herd sentinels** — some herds sleep while one or two watch.
- **One-hemisphere sleep** — dolphins and some birds sleep half a brain at a time, staying partly alert.
- **Dreaming / REM as its own stage** — a horse lies down only for it; modeled only as "lies down briefly".

## Reuse ledger for the plan

| concept the build needs | what already does it | reuse or generalize |
|---|---|---|
| asleep as a state, waking, the senses asleep | `VitalsMixin` (`fallAsleep`, `wake`, `isSleeping`), `SensorMixin`'s sleeper filter | reuse, unchanged |
| the pressure (the `sleep` reserve, words, throttle) | installed on `Character` | **generalize** to every body whose species sleeps |
| the night (an absence slept as one) | `Character.sleepThroughAbsence`; `Metabolic.sleepOffStage` | reuse; player-only and off-stage paths stay where they are |
| the rhythm | `Species.circadianBand`, `sleep.activeFactor`/`restFactor` | reuse |
| the switch off | `Species.sleeps` | reuse; the shade's row declares it |
| a person seeing to a need | `fends` + `NPC.discomfort` / `seeTo` / `answerFor` / `returnFromFending` | **generalize**: a fourth discomfort, `sleep` |
| a routine to a place at hours | `frequents` (place, hours, a seat) | reuse; a bed is taken as a stool is |
| an animal walking home | `homes` (memory trail) | reuse |
| a wild animal's beat | `wary` | generalize: beds down in its rest phase |
| a kept animal's beat | the kept-animal brain | generalize: sleeps in its bedding |
| the rest read (surface × worn × heat) | `Vitals.restRead` | reuse for animals |
| a working animal in harness | haulage / mount state | reuse as the refusal to lie down |
| an author-visible signal | `DiagnosticApi.record` | reuse |
| cover a species beds down in | — | genuinely new: a species row field |
| a watch on a person | — | genuinely new: a person row declaration |

## See also

[sleep.md](../../subsystems/sleep.md) · `docs/subsystems/sleep.md` ·
[mind-slate](./mind-slate.md) (the census, rows 4, 6, 7, 8, 11) ·
[npc-behavior-slate](./npc-behavior-slate.md) (brains, the `fends`
candidate) · `docs/subsystems/behavior.md` · physiology-slate Part 7d (loud
noise wakes; a stealth contest against a sleeper) ·
`docs/subsystems/sleep.md` § History.
