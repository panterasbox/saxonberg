# Pace slate — whose attention a duration must fit

> **Status: UNBUILT** — designed at high level 2026-10-28/29 with the owner. What ships: the world
> clock at 12×, runtime scale with re-anchoring and no discontinuity, every stored timestamp in game
> seconds ([time.md](../../subsystems/time.md)); metabolism per game-minute and frozen offline
> ([metabolism.md](../../subsystems/metabolism.md)); the dying record ticking on the world clock
> ([mortality.md](../../subsystems/mortality.md)); combat's beat and the killing stroke in game time
> ([combat.md](../../subsystems/combat.md)); brain cadences, standing decay and dormancy in real time;
> husbandry's neglect thresholds stated in real days.
> **Left:** the pace ruling (encounter · session · absence · calendar) · the coupling rule
> (timescale separation) · the player-facing sentence and `help time` · durations told as states ·
> *day* means the world's day · the census of timed constants and a gate that makes each declare its
> pace · the dying windows, the killing stroke and the combat beat moved to encounter pace ·
> metabolism to played real time · pets to absence pace · aging · attended work
> **Size:** a build
> **Maturity:** designed (§§ 5a–5b decided, the rest superseded or LEAN) · 2026-12-12
> ⭐ **2026-12-12: § 5a supersedes the two-clocks answer** — one clock for world and body, at **4.25×**, crises
> on it too (honest windows; stabilize fast, treat slow), a clock app that answers in real minutes.
> ✅ **§§ 5a–5b BUILT by the one-clock build (2026-12)** — 4.25× as a code constant, honest rates and windows, first
> aid (W4), `sleep --for`, the clock app, `lint:clock-scale` ([time.md § Why 4.25×](../../subsystems/time.md)).

## 0. The ask **[DECIDED — the owner]**

*"I wanna explore the idea of slowing the clock down. Right now it runs at 12×, which is fast, but
also standard for a lot of games. I worry about some of the biological processes, though, how they
feel running at this rate. There's also the possibility of just fudging individual processes where
we need to for game design's sake, even if the math isn't completely honest. When we start
introducing things like eating and brushing teeth or feeding/walking pets, I dunno, it's a lot. …
If we go with 6× or 12× or whatever at launch, how big of a deal would it be for the Compact to
rethink it later?"*

And: *"I would kind of want to try to come up with a broader rule we could apply. This game is all
about rules, because if we don't do this, then the legislature will, and it has to hand down rulings
in text as product requirements that can be implemented."*

## 1. ⚠⚠ The finding — the dying windows are game seconds

The dying record ticks on the world clock. mortality.md's *"90 s · 120 s · 300 s · 600 s"* are
**game** seconds, so at 12× the real windows are:

| cause | stated | real at 12× |
|---|---|---|
| vital organ lost | 30 s | 2.5 s |
| asphyxiation, electrocution | 90 s | 7.5 s |
| exsanguination | 120 s | 10 s |
| hypo/hyperthermia | 300 s | 25 s |
| starvation, dehydration, toxin | 600 s | 50 s |

A bleed-out leaves time for about one typed command. The 2026-10-28 emergency designs
([emergency-services](../society/emergency-services-slate.md), [field-medicine](../trades/field-medicine-slate.md))
assumed the stated figures as real time; both now point here.

## 2. How locked in the scale is **[LEAN]**

**The dial is not locked** — scale is runtime state and `setScale` re-anchors. **What locks it is
what was authored against it:**

| what | runs on | a later scale change |
|---|---|---|
| the world's calendar — day, seasons, crops, ripening, aging | game time | ✅ what the scale is for |
| bodies in the moment — bleeding, dying, combat, exertion, recovery | game time | ⚠ feel changes by accident (metabolism.md already warns) |
| real-time rules — cadences, standing decay, dormancy, sentences | real time | unaffected; the relationship shifts |
| ⭐ the economy — wages per shift, rent per game day | game time | ⚠⚠ a monetary shock — income per real hour moves with the scale |
| content written against the scale | mixed | each one rescales or reads wrong |

## 3. Why not "two clocks" **[DECIDED — the owner's skepticism, upheld]**

A clean world/body split fails five ways: a rate that depends on *being watched* makes the world
underivable; attended work (boiling, smelting, the sugar pan) is playable *because* it is compressed;
coupled physics needs one time variable; a body's meals and sleep would drift from the world's
mealtimes and shifts; and there are already three clocks (world, real, played) whose seams are where
the bugs live.

## 4. ⭐⭐⭐ The pace ruling **[DECIDED — the owner: "this sounds alright", legibility required]**

Every duration declares **whose attention it must fit**:

| pace | fits | measured in | examples |
|---|---|---|---|
| **encounter** | a person present, reading and typing | real seconds, **counted in actions** | combat's beat, the killing stroke, the dying window, drowning, rescue |
| **session** | the player, while playing | **played** time (stops offline) | hunger, thirst, fatigue, recovery, personal chores |
| **absence** | the player, between sessions | real days | pets, plants, a shop's stock |
| **calendar** | the world | game time at the scale | day and night, seasons, crops, ripening, aging |

- **Encounter pace is the medium test.** In a text game the irreducible unit is reading a line and
  typing a command — a few seconds — so a window is *"time for about four acts"*. That is why combat
  already has its own rhythm, and what is wrong with a ten-second bleed-out.
- **Session against absence is the split the body already makes** — your body stops when you log
  off; your dependents do not. Personal needs recur at most about once a session; dependents survive
  an ordinary absence with ordinary provision and lapse only after real neglect.

### The coupling rule — timescale separation **[LEAN]**

> **A faster process reads slower ones as fixed while it runs; a slower process sees only a faster
> one's results.**

The standard physical approximation, so it stays derivable: a bleeding body in a snowstorm bleeds
out in encounter time reading the night's cold as a fixed input, and the calendar sees only *died* or
*stabilized*.

### The ruling, as a legislature would write it **[LEAN — the wording]**

> **On the pace of things.** Every process that takes time declares whose attention it must fit, and
> is timed accordingly. (1) *Encounter* — what a person present must answer is measured in real
> seconds and sized to the acts they can take; no window shall be shorter than the act that answers
> it. (2) *Session* — what a body asks of the one playing it is measured in played time and recurs no
> more often than about once a session. (3) *Absence* — what lives on while its keeper is away is
> measured in real days; it survives an ordinary absence with ordinary provision and fails only after
> real neglect. (4) *Calendar* — the world's days, seasons and growth run on the world clock; **the
> scale is the polity's to set, for daylight and seasons, and changing it changes the calendar pace
> alone.** A faster process reads slower ones as fixed while it runs; a slower process sees only a
> faster one's results.

## 5. ⭐⭐⭐ Legibility — what a player sees **[DECIDED — the owner: legible to players; the rules LEAN]**

The owner: *"I would want this to be all very legible to the players. A constant 12× clock is very
easy to understand. This four-row matrix is not bad, it's just more to process."*

**Players see two clocks, not four** — encounter, session and absence are all *your* time:

> **The world turns twelve times faster than you do. The sun, the seasons and the crops run fast;
> you, your fights and the creatures who depend on you keep your time.**

The 12× clock stays the one constant players know. The rest is experienced, not explained:

1. **Durations are told as states, not numbers** — *going fast*, *hungry*, *pining*, *nearly ripe*;
   bands, never gauges, as the game already does.
2. **"Day" means the world's day** — in-world prose says *day* only for the 12× day; anything on your
   time is told by state or by visits (*"a dog wants you most times you visit; leave a full bowl if
   you'll be away"*), never by a count of days.

The four-row matrix lives in the rulebook — the ruling, the authors' requirement, the gate — and in
`help time`, which opens with the one sentence.

## 5a. ⭐⭐⭐ One clock, at 4.25× — revising §§ 3–5 (2026-12-12) **[DECIDED — the owner]**

Reopened from the bathroom conversation (sanitation-and-pollution-slate § 1 — every body produces waste). The owner:
*"I've been having second thoughts about a 12x clock, and we still have some unresolved threads about having two
different clocks, one for your body and one for the rest of the game … I hate the idea of multiple clocks personally."*

1. **One clock for the world AND the body.** The **session** pace (§ 4 — metabolism in played time) is **dropped**: an
   honest body runs on the world clock like everything else, so *drink more, go more* stays derivable (lens 1) and
   players learn one clock, not two (§ 5's *"the world turns twelve times faster than you do"* retires).
2. **The scale is 4.25×** — a game day is **5 h 39 m** real. ⭐ *Corrected the same day from 3.75×* (the owner: *"we
   actually need to go the other direction, 4.25x, because I want the year and a quarter to be about the same, and we have
   to speed up to account for downtime, not slow down"*): **the world clock stands still while the server is down**
   ([time.md](../../subsystems/time.md)), so downtime lengthens every game year in real terms — the nominal year must run a
   little short to land on a quarter. Why this number:
   - **a game year is a real quarter** — 360 game days are about **85 real days** with no downtime, about **91** with a week
     of downtime a quarter (3.75× gave 96 before any downtime). The owner: *"I like that a year is a real life quarter …
     we can reason about game years by like 2027Q3"*;
   - an **honest body fits a session**: a 2-hour session is about 8½ game hours — about one meal and a couple of bathroom
     trips — with no second clock and no fudged physiology (at 12× it was three meals and six trips);
   - ⭐ **the hour drifts**: at exactly 4× a game day divides 24 evenly, so a player who always plays at the same real time
     would always see the **same time of day — forever**; at 4.25× a routine player is **a quarter-day later each real
     day**, and sees every time of day over four days.
3. **The clock app** (the owner: *"3.75x with the clock app"* — the app stands at 4.25×): nobody converts 4.25× in their head (4×'s one virtue —
   *"oh it's 4pm game time so I have to wait 20 minutes"*), so the phone's clock **answers in real minutes**: *"Sunrise
   in about 20 minutes. Market Street opens in 45."* The shipped calendar app on the phone is its home
   ([calendar.md](../../subsystems/calendar.md)).
4. ⭐ **Crises run on the one clock too — honest windows, and stabilize fast, treat slow** *(revised the same day; the
   owner: "you said it was turn based … after combat ends we're just on a realtime clock again, unless you're proposing
   some sort of minigame that has its own clock. This isn't just about bleeding out, it's about any vitals-related
   condition or treatment")*. Counting a crisis in turns would be a local clock — the thing this section retires. What
   ships: combat beats on a fixed **game-time** cadence (`combat.tickSeconds`), and the dying windows are game seconds
   ([mortality.md](../../subsystems/mortality.md) § The dying clock — bleed-out 120 s, ~28 real seconds at 4.25×). The
   real mismatch is that **reading and typing take real seconds while the world takes game seconds**; no scale removes it,
   so the design makes it fair:
   - **Honest windows** — today's are shorter than physiology. Starting values for playtest (the owner: *"we'll have to
     playtest all of this"*): **bleeding out, asphyxiation and cardiac arrest ~300 s** (a major arterial bleed kills in
     minutes; brain damage from no air begins around four to six minutes) — **~70 real seconds** at 4.25×; **hypo- and
     hyperthermia ~30 min** (~7 real minutes); **starvation, dehydration and poison ~60 min** (~14 real minutes).
   - **Stabilize fast, treat slow** — real emergency medicine: every acute condition has **one quick act that stops it
     getting worse** (pressure or a tourniquet stops a bleed; pulling someone from the water and rescue breathing stop
     drowning; getting them out of the cold stops hypothermia), and **that act stops the dying clock**. Everything after —
     stitching, setting a bone, a transfusion, an antidote — runs on the world clock at its own pace, minutes to hours of
     game time, unhurried. Only one command must fit the window; the lesson is *the first minutes are for stopping it, not
     fixing it*.
   - **One command does the right thing** — `treat` ([harm.md](../../subsystems/harm.md)), pointed at someone bleeding, uses
     what you carry (hands for pressure; a tourniquet if you have one): a rescue is one command, ~10 real seconds, inside a
     ~70-second window. **The victim can do it themselves** while conscious.
   - **Preparedness is the skill** — carrying a tourniquet, knowing the command, a `def` script: the prepared save lives.
   - **Slow conditions were never the problem** — an infection, a fracture, poison over hours run on the world clock at a
     pace anyone can answer. No minigame, no local clock.
5. **Night is not skipped.** One honest clock means waiting for morning is a real choice; the drift means night is
   never a routine player's permanent lot, and night is content (lamps, the grid, stealth, the bar at its busiest).
6. **The morning routine** already works (the owner wants it — *"it kinda gives you a morning routine … we're trying to
   mirror their real life choices"*): the shipped night ([sleep.md](../../subsystems/sleep.md) § The night) bills a
   night on return, so you wake hungry and thirsty even if you ate before bed — and, once waste lands, needing the
   bathroom.

**What the build owes** (supersedes § 6 items 3 and the 12× arithmetic elsewhere): the scale to 4.25× (`WorldClockApi.setScale`,
the `DEFAULT_SCALE` constant — [time.md](../../subsystems/time.md)); **re-deriving `METABOLIC_DEFAULTS`** in the same
change (time.md: *retuning the scale requires it*); the census of timed constants (§ 6 item 1) re-read against 4.25×
— attended work (§ 7 item 3), the dying windows and the stabilizing acts (item 4), travel (§ 7 item 5); the clock app's real-minute answers; the
12× figures in other slates (live-instance-testing, ranching, horology, …) re-derived where they matter.
⭐ **The absence pace folds in too** (2026-12-12, the owner: *"1, fold them into the one clock"*) — § 5b.

## 5b. ⭐⭐ Dependents on the one clock — the absence pace retired (2026-12-12) **[DECIDED — the owner]**

What shipped: your own body is protected offline (the night floor — never starve or die while away), but **what you own
is not** — plants and kept animals integrate the full absence ([husbandry.md](../../subsystems/husbandry.md): *"a plant
is not a body"*; [ranching.md](../../subsystems/ranching.md) narrows the far-past guard to *"bodies nobody owns"*). Their
dials, though, were **calibrated to real days** (a peace lily stressed after ~2 real days, dead after ~7), because at
12× an honest game week was 14 real hours — a second clock hidden inside the numbers.

1. **Dependents run honestly on the world clock** — plants dry and animals hunger and thirst at real rates, at 4.25×. A
   weekend away is about **8½ game days**: a dog with no water will not last it, nor a potted plant.
2. **The answer is the world, not a gentler rate — provision and people:** a bigger feeder, an automatic waterer, a
   self-watering pot; a **pet sitter**, a **kennel**, a **farm hand**. Real needs, real jobs — the demand-first economy
   ([vocations.md](../../vocations.md)). Going away means arranging care, as in life.
3. **Dependents are a choice**, and the game says what an absence needs — *"the bowl lasts until about Tuesday"* (the clock
   app, § 5a item 3; told as states and real times, never a gauge).
4. **The build re-derives the dials** — husbandry's and ranching's real-day calibrations to honest per-game-day rates at
   4.25×, so the hidden second clock goes. Your own body keeps its floor; only what you own lives through your absence.

## 6. What the build does **[LEAN]**

1. **A census of timed constants**, then a gate: every duration declares its pace, and an untagged
   one is refused — census, then ratchet.
2. **Encounter pace** — the dying windows, the killing stroke and combat's beat authored in real
   seconds and read through the scale.
3. **Session pace** — metabolism in played real time (it is effectively there).
4. **Absence pace** — pets' feeding ladder; husbandry's thresholds are already stated in real days.
5. **`help time`** and the prose audit for *day*.

## 7. Open

1. ✅ **What the dying windows should be** — answered 2026-12-12 (§ 5a item 4): honest game-time windows at 4.25×,
   with one stabilizing act that stops the clock; starting values for playtest.
2. ✅ **Aging — answered 2026-10-29**: players do not age (an adult age band, [lineage-slate](../society/lineage-slate.md));
   lifespans are paced to be witnessed, pets on the calendar
   ([stage-and-simulation-slate](../world/stage-and-simulation-slate.md) § 4).
3. ⚠ **Attended work** — boiling, smelting and the sugar pan are physics, so calendar pace; they fit a
   session only because of 12×, so a scale change makes authors recheck them. Accept the leak, or a
   pace of its own?
4. **The economy** — price wages and rent per real hour, so the money supply does not move with the
   calendar?
5. ⚠ **The pace of travel** — a voyage runs on the calendar while a bleed runs at encounter pace, so a
   medevac flight is twelve times faster relative to the bleeding than in reality. Declared as needing
   a decision 2026-10-29 ([flight-slate](./flight-slate.md) § 10a).

## Reuse ledger for the plan (the one clock, 2026-12-12)

From the one-clock requirements survey (built by MR !881; the requirements doc is retired — git history). Every row is one
the plan must account for.

| concept the build needs | what already does it | reuse or generalize |
|---|---|---|
| the scale | `WorldClockApi.setScale` + `DEFAULT_SCALE`, re-anchoring with no jump ([time.md](../../subsystems/time.md)) | **reuse**: change the constant; reach the live world's stored scale at deploy |
| stopping a dying clock | `stabilize()`, called by `treat` and by reaching air ([mortality.md](../../subsystems/mortality.md)) | **reuse**: each quick act calls the same stabilize; `warm`/`cool`, drinking/eating and `dose` gain the call |
| choosing the act for a crisis | `treat`'s diagnosis by what is wrong (`--for`) | **generalize**: the dying cause picks the quick act and its words |
| honest windows | the per-cause windows in the condition and vitals tables | **reuse**: new numbers |
| timed sleep | `sleep`/`wake`, sleep pressure, the wake triggers ([sleep.md](../../subsystems/sleep.md)) | **generalize**: a wake at a set game time, scheduled on the one clock |
| the clock app | the Calendar app and `calendar` ([calendar.md](../../subsystems/calendar.md)); `journey`'s real-minute answer; `CelestialApi`'s sunrise/sunset; a business's hours | **generalize** `calendar`'s bare read; reuse the rest |
| tests independent of the scale | `_advanceForTesting` (real ms), `advanceWorldClock` (game durations, already scale-free) | **generalize**: a game-time test advance; convert the tests that assume 12× |
| dependents' rates | husbandry's and ranching's real-day dials | **reuse**: new numbers per game day |
| the rate as law | law pack *The World Clock* § 1.2 | **reuse**: new text |

