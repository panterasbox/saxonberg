# The one clock — requirements

**Kind:** refactor/sweep, with player-facing changes (first aid, naps, the clock app).
**Leads from:** kernel. The first consumers are the bodies already in the world: every player, Cast and Extra eating,
sleeping and bleeding; and the lounge's plants and Dave's Bar's hours, which the clock app reads.
**Scope estimate:** about 6 waves, a 13-step blocking drive, the platform pack plus trade-medicine, trade-ranching,
husbandry content and the Compact law pack. One shared mechanism changes (the clock's rate), so the plan censuses
every timed constant and every test that converts real time to game time.

The world clock drops from 12× to **4.25×**, and it becomes the one clock for the world and for bodies
([pace-slate](../slates/engine/pace-slate.md) §§ 5a–5b, decided by the owner 2026-12-12). At 4.25× a game day is about
5 h 39 m real and a game year about a real quarter once downtime is counted (the clock stands still while the server is
down). An honest body fits a session: about one meal and a couple of bathroom trips in two hours. Three things follow.
A crisis gets honest, longer windows and one quick act that stops it. The phone's clock answers in real minutes, since
nobody converts 4.25× in their head. And what you own (plants, animals) runs honestly on the same clock, so the
real-day calibrations hidden in their numbers go. Seeded by pace-slate §§ 5a–5b and
[organism-sleep-slate](../slates/engine/organism-sleep-slate.md) § *A player's sleep at 4.25×*; the reuse ledger is
pace-slate § *Reuse ledger for the plan*.

## What already exists

- **The clock:** one world clock, runtime scale with no jump at a change, stopped while the server is down, every
  stored time in game seconds ([time.md](../subsystems/time.md)). `analyze time` prints the date and the scale.
  `analyze sky` reads the sun and moon.
- **The law:** the Compact's *The World Clock* (law pack, natural law, draft) states the rate in provision 1.2 —
  *"twelve times faster … a day is two real hours"*.
- **Crises:** the dying clock ([mortality.md](../subsystems/mortality.md)). Windows today, in game seconds: vital organ
  30, cardiac arrest (electrocution only) 90, bleed-out 120, thermal 300, starvation and dehydration 600; drowning 90
  real seconds. `treat` stabilizes any dying body; reaching air stabilizes a drowning one. `warm`/`cool` fix a body's
  core but do not stop the clock. `assess` reads *"about N minutes left"* in game minutes.
- **Sleep:** `sleep`, `wake`, `lie`; sleep pressure on its own rates; a logout is a night with a floor
  ([sleep.md](../subsystems/sleep.md)). A player never wakes on their own; there is no timed sleep.
- **The phone:** the Calendar app (`calendar`, `calendar add/delete`) — a diary of game-clock and real-world entries
  ([calendar.md](../subsystems/calendar.md)). No clock app. `journey` alone answers in real minutes.
- **What you own:** plants and kept animals integrate the full absence; husbandry's dials are calibrated in real days
  (a peace lily stressed after ~2 real days, dead after ~7) ([husbandry.md](../subsystems/husbandry.md)).
- **Player-facing text that states 12×:** law 1.2; `milk`'s help and the husbandry-clock concept (*"a game day is two
  real hours"*).
- **Builds in flight:** none touches the scale, the dying windows, first aid, sleep or the calendar. build-4's
  alpha-places requirements say a booth waits *"near 30 real seconds"* (12× arithmetic; ~85 at 4.25×) — a collision
  note, below.

**Therefore what is genuinely new here is:** the scale itself and every number that assumed 12×; one quick stabilizing
act per crisis, inside `treat`, with honest windows; the clock app's real-minute answers in `calendar`; naps as
`sleep --for`; dependents re-derived to honest per-game-day rates; and the law and help text reworded.

## Goals

- **One clock at 4.25×** for the world and every body, and nothing anywhere that assumes 12×.
- **A crisis is fair at 4.25×:** an honest window and one quick act that stops it, which a person can type in time,
  on someone else or on themselves while conscious.
- **The phone answers in real minutes:** sunrise or sunset, your own entries, and when the place you stand in opens or
  closes.
- **A tired marathoner can nap:** sleep for a set time and wake on their own.
- **What you own runs honestly** on the one clock: no hidden real-day calibration.
- **The rule is written where people read it:** the law, `help`, and every player-facing sentence about the clock.

## Non-goals

- **Caffeine** → [pharma-slate](../slates/trades/pharma-slate.md) (alkaloids; metabolism models the effect).
- **A tourniquet** (a good made and sold by somebody) → field-medicine-slate. Pressure by hand is the bleed's act here.
- **"The bowl lasts until about Tuesday"** — a dependent predicting its own future for the clock app →
  [pets-slate](../slates/engine/pets-slate.md) and husbandry (each kept thing needs a forecast of its own).
- **Living through a real weekend away** (a dependent dying over 8½ game days) as a blocking step → the soak drive.
- **The sky per world, MTC as a named reader, the locality hierarchy above the realm** →
  [worlds-slate](../slates/world/worlds-slate.md) and the api-normalization slate's handle audit (a design conversation
  with the owner, then its own build). The scale does not move the sky: a game day stays 24 game hours.
- **The combat beat** → nowhere, deliberately: it is already 3 real seconds and stays.
- **Re-deriving 12× figures in unbuilt slates** (horology, cold-chain, physiology, blood, dairy …) → each slate's own
  build; this build fixes what ships.
- **Consumer standing per character vs per account** (raised by the sleep fallout) → standing-ledger.

## Placement

Kernel: the clock, the dying clock, sleep and the phone's calendar are platform subsystems every copy of the game runs,
and a private copy wants an honest clock too. Content: the platform pack's settings and help, trade-medicine's first-aid
words, trade-ranching's help and husbandry's dials, and the law pack's provision 1.2. A second venue needs no code: a
business's hours are already its own data, which the clock app reads.

## Collisions

- **Everyone, everywhere:** every body's hunger, thirst, sleep and waste; every plant and kept animal; every timed act
  (boiling, smelting, the sugar pan, travel). The census re-reads each against 4.25×.
- **Dave's Bar:** its hours become the clock app's first *"closes in about N minutes"*; its staff's shifts run on the
  one clock.
- **The lounge's houseplants** and any kept animal: honest rates.
- **The live world:** its stored clock state carries the old scale; the change must reach it at deploy.
- **build-4 (alpha-places):** its *"near 30 real seconds"* booth wait reads ~85 real seconds at 4.25×; told, not
  fixed here.
- **The Compact:** law provision 1.2 changes text.

## The surface

**The command sheet**

| command | change |
|---|---|
| `sleep [--for <duration>]` | new option: sleep for a game duration (`20m`, `1h30m`) and wake on your own when it ends. Bare `sleep` is unchanged (until woken). |
| `treat <someone>` | unchanged syntax. Pointed at a dying body it does the quick act the crisis needs (below), with your hands. `treat me` on your own bleed works **before** it becomes a dying clock (a dying body is unconscious — owner, 2026-12-12). |
| `warm <someone>` / `cool <someone>` | unchanged syntax; now also stop a thermal dying clock. |
| `calendar` | unchanged syntax; bare `calendar` now leads with the day ahead in real minutes. |
| `analyze time` | unchanged; prints `scale: 4.25x`. |

No new verbs. Every new behavior hangs on a verb a person already knows (R7, *one view, one word*).

**How a person gets it:** `treat`, `sleep`, `warm`, `cool` are innate (every person). `calendar` is the phone's
Calendar app, as today.

**The transcript**

```
> treat wren                      (Wren is bleeding out)
You press both hands hard over Wren's wound. The bleeding slows to a seep.
Wren is no longer dying. The wound still needs stitching.

> treat me                        (bleeding, conscious, not yet dying)
You clamp a hand over your own wound and hold it. The bleeding slows.

> treat remy                      (Remy was pulled from the water, not breathing)
You tilt Remy's head back and breathe into him. He coughs, and breathes.

> treat sloane                    (cardiac arrest after a shock)
You press hard and fast on Sloane's chest. Her heart catches.

> warm augie                      (Augie is dying of cold)
You wrap Augie close by the fire. He stops shivering toward the end.

> treat wren                      (nothing is killing Wren)
Wren isn't in any danger you can stop right now.

> assess wren
Wren is dying. About 4 minutes left.          (game minutes, as today)

> sleep --for 20m
You lie down and close your eyes for twenty minutes.
...
You wake after twenty minutes, a little less tired.

> calendar
Now: 14:20, Thursday the 3rd of Harvest.
  Sunset in about 1 hour 25 minutes.
  Dave's Bar is open around the clock.
  Your entries:
    Saturday 09:00 · stitches out  (in about 9 hours)
```

**What others see:** the room sees the act — *"Remy presses both hands over Wren's wound."*, *"Remy breathes into
Sloane's mouth."*, *"Remy presses hard on Sloane's chest, again and again."* A napping player reads as asleep, as today.

**Names:** *pressure*, *rescue breathing*, *chest compressions* in prose; *a nap* is just sleep. No new nouns.

**Defaults and settings:** the scale is 4.25× (a code constant and the clock's state, as 12× was). Honest starting
windows for playtest: bleed-out, asphyxiation and cardiac arrest **~300 game seconds** (~70 real); hypo- and
hyperthermia **~30 game minutes** (~7 real); starvation, dehydration and poison **~60 game minutes** (~14 real).
Sleep without `--for` is unchanged.

**Costs and who may:** none. Anyone may treat anyone. A dying body is unconscious, so a person treats their own bleed
before it becomes a dying clock, and drinks for themselves until they are dying (owner, 2026-12-12).

**What happens on its own:** a nap ends on its own at `--for`. Everything else is as today, on the slower clock: bodies
tire, hunger and thirst at honest per-game-hour rates; plants dry and animals hunger at honest per-game-day rates.

**The law's notes:** the Compact's *The World Clock*, provision 1.2 (owner, 2026-12-12):

> World time runs four and a quarter times faster than real time while the server is up: a day is about five hours and
> forty minutes, a season of 90 days about 21 real days, a year of 360 days about 85 real days. A body's needs, and
> everything a person keeps, run on world time.

**The author's surface:** a business's **opening hours**, a new authored field on its row (owner, 2026-12-12: nothing
held them; the roster is staffing, not hours). Dave's Bar is open around the clock. The clock app reads them. Husbandry's and
ranching's dials keep their names and change their numbers to honest per-game-day rates.

**Who carries it:** every body — player, Cast, Extra, animal — runs on the one clock. The stabilizing acts work on any
dying body; an animal can be treated by a person. Naps: any sleeper (`--for` is a person's option; animals keep their
species' sleep).

**The examples it ships:** the four stabilizing acts are the precedent every later condition copies (lens 1: the act is
the real-world one for that crisis — a bleed is pressed, a stopped breath is breathed into, a stopped heart is pumped,
a cold body is warmed). The clock app's lines for Dave's Bar are the precedent for any business's hours.

**The screen:** none new; `calendar`'s output is text.

## Surface decisions

- ⚖ **The scale is 4.25×** (owner, 2026-12-12): a year about a real quarter with downtime; the hour drifts a quarter
  day per real day.
- ⚖ **The law text** above (owner, 2026-12-12).
- ⚖ **The clock app is bare `calendar`**, leading with sun, your entries and the hours of where you stand, in real
  minutes (owner, 2026-12-12). Dependents' forecasts are a non-goal.
- ⚖ **Self-aid comes before dying** (owner, 2026-12-12): a dying body is unconscious; `treat me` stops your own bleed
  while it is still a wound, and someone else must save you once you are dying.
- ⚖ **Opening hours are authored on the business** (owner, 2026-12-12); **Dave's Bar is open 24/7**.
- **First aid is `treat`, no new verbs** (lens 1 — the act is derivable from the crisis; R7). Pressure by hand stops a
  bleed; a tourniquet waits for its maker.
- **`warm`/`cool` stop a thermal dying clock** (lens 1 — getting someone out of the cold is the act).
- **Starvation and dehydration stop when food or water goes in; poison with `dose`** (lens 1).
- **`assess` keeps game minutes** (lens 3a — a medic reads a body in the fiction; only the phone speaks real time).
- **Naps are `sleep --for`, at the shipped refill rate** (lens 1 — no special nap physiology; a 90-minute nap restores
  what 90 minutes restores).
- **Tests run the real scale**, never a separate fast clock (a test of 12× tests a world nobody plays).

## Lens pass

- **1 Pedagogy.** One honest clock keeps the body derivable: drink more, go more. Each stabilizing act is the
  real-world one, so first aid taught here is first aid.
- **2 Creative expression.** An author writes hours and honest rates; no second clock to reason about.
- **3a Immersion.** In-fiction readings stay in game time; only the phone, a device, speaks real minutes.
  **3b Participation:** a crisis becomes something a bystander can answer in time; going away means arranging care,
  which makes room for sitters and farm hands.
- **4 Values.** The scale, the windows (for playtest) and the law text are decided values (owner).
- **5 Continuity.** One clock across every epoch; a later scale change by the Compact is a constant and a law, nothing
  else, because the tests stop depending on the scale.
- **6 Economy.** Dependents create demand for care; no money moves in this build.
- **7 Governance.** The rate is law (provision 1.2); changing it is the polity's later, and this build makes that cheap.

## The drive

### Blocking drive

On this worktree's own world. `player` = player verbs only; `staged` = wizard setup allowed.

1. **The rate** (`instant`, player): `analyze time` reads `scale: 4.25x`; `law` shows provision 1.2's new text.
2. **One clock, measured** (`short`, staged): the game clock advances ~255 game seconds per real minute (±5 %).
3. **An honest body** (`short`, staged): a fed, watered player left for 8 game hours is hungry and thirsty about as a
   person is after 8 hours — one meal's worth, not three.
4. **A bleed, saved** (`short`, staged): B is bleeding out; `assess b` reads game minutes; A types `treat b`; B is no
   longer dying, and the wound remains.
5. **A bleed, alone** (`short`, staged): B bleeds and nobody helps; B dies after about 300 game seconds, not 120.
6. **Self-aid** (`instant`, player): a conscious player bleeding (not yet dying) types `treat me`; the bleeding slows
   and they never reach a dying clock.
7. **Breath and heart** (`short`, staged): a drowned body pulled out not breathing is saved by `treat`; a body in
   cardiac arrest after a shock is saved by `treat`.
8. **Cold** (`short`, staged): a body dying of cold is saved by `warm`; nothing else needed for the clock to stop.
9. **Starvation** (`short`, staged): a body dying of thirst stops dying when it drinks.
10. **A nap** (`short`, staged): `sleep --for 20m`; after 20 game minutes the player wakes on their own, sleep pressure
    higher than before.
11. **The clock app** (`instant`, player): at a testbed business during its hours, bare `calendar` reads *Sunset in
    about …*, *<the business> closes in about … minutes*, and an entry the player added, each in real minutes matching
    4.25×. (Dave's Bar, open around the clock, reads *"open around the clock"*.)
12. **What you own** (`staged`): a potted plant left with dry soil for the staged equivalent of a few game days reads
    stressed; its rate is per game day, not per real day (staged twin of soak 1).
13. **Restart** (`instant`, staged): restart the world; `analyze time` still reads 4.25× and the clock resumed where it
    stopped; `calendar` answers the same.

Light: no new place.

### Soak drive

1. **A weekend away** (`span`): a kept animal and a plant left 8½ game days with no care; the animal is in trouble and
   the plant dead, as § 5b says.
2. **A season** (`span`): a crop's season at 4.25× lands on the same yield as before in game days.

## Acceptance criteria

- The world clock runs 4.25× everywhere, before and after a restart, and every player-facing sentence about the rate
  says so (the law, `help`, the ranching texts).
- A person bleeding out, drowned, in cardiac arrest, freezing or dying of thirst can be stopped from dying by one
  command typed by someone nearby inside the honest window, and a conscious person can stop their own bleed before it
  becomes one; untreated, they die at
  the honest window, not the old one.
- `sleep --for <duration>` wakes the sleeper on their own at the end.
- Bare `calendar` answers sunrise or sunset, the hours of where you stand and your own entries in real minutes.
- A plant or kept animal's needs run per game day at honest rates.
- Nothing a player reads depends on 12×.

## Cross-references

- [pace-slate](../slates/engine/pace-slate.md) §§ 5a–5b, 6, 7; [organism-sleep-slate](../slates/engine/organism-sleep-slate.md)
- [time.md](../subsystems/time.md), [mortality.md](../subsystems/mortality.md), [harm.md](../subsystems/harm.md),
  [respiration.md](../subsystems/respiration.md), [thermal.md](../subsystems/thermal.md),
  [metabolism.md](../subsystems/metabolism.md), [sleep.md](../subsystems/sleep.md),
  [calendar.md](../subsystems/calendar.md), [husbandry.md](../subsystems/husbandry.md),
  [ranching.md](../subsystems/ranching.md)
- [worlds-slate](../slates/world/worlds-slate.md) (MTC, the sky per world — not this build)
