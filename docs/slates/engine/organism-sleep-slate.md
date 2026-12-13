# Organism sleep — every body that sleeps, by its species

> **Maturity:** designed · 2026-12-01

> **Status:** PARTIAL · 2026-12-04 — the organism-sleep build (MR !768)
> shipped every body's sleep by its species ([sleep.md](../../subsystems/sleep.md)).
> **Left:** the sleeper as prey — combat's opening exchange against a
> sleeper · cover derived from habitat · per-species sleeping lines ·
> honest biology left out (herd
> sentinels · one-hemisphere sleep · dreaming as its own stage).
> **Size:** a tail.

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

## The design

> D1–D4 and D5's stealth half shipped (some in a different shape: the
> night stayed `Character`'s; an animal sleeps by its body's rule, not a
> brain; `bedsIn` shipped as the species field `cover`) — see
> [sleep.md](../../subsystems/sleep.md) § Sleep pressure, § How a kind
> sleeps, § The rule, and § Why implicit, with a switch off.

**D5 · The sleeper as prey.** Nothing new in the senses: asleep, the room is
dropped (shipped). What the hunt needs:
- **combat against a sleeper**: the first blow lands on a body that cannot
  defend, then harm wakes it (shipped). Combat's opening-exchange rule
  should read the sleeper as unready. A finding for combat, not a new
  mechanic here.

**D6 · Fit with the stock and the hunt.** Hunting and foraging are still
open designs (memory: *hunting/foraging left open*; ⛔ never use the
fishery as precedent). This slate gives the hunt one honest fact, that a
prey animal sleeps by its kind, and decides nothing else about hunting.

## Per-species sleeping lines (open, from the build's product gap G1)

The requirements' transcript showed lines nothing produces: *"Moss lies
**curled** on the straw"*, *"stands **hipshot** in the shafts"*, *"Moss
**lifts his head from the straw**, awake"*, *"You shake Moss **gently**.
Moss wakes, **and looks at you**"*, *"The wolf **stirs, and** wakes"*,
*"**in** the bracken"* (a posture host reads *on*), and a rough sleeper's
own line as they give up and lie down. The build shipped the defaults
(*falls asleep* · *wakes* · *{by} shakes you awake* · the derived *asleep
on …* / *dozing* · *goes to bed*) and no sleeping-line field. Open: whether
a species' sleeping line is a row value (the requirements' non-goals said
so; the author's surface listed no such field), and its shape.

## Open questions (for requirements)

> Fit with the mind slate: resolved — sleep shipped as a follow-on; the
> mind's input is `sleepinessBand()` for every body (sleep.md § Deferred
> and open). Q1 resolved: one model, the same reserve and throttle
> (sleep.md § Sleep pressure). Q3 resolved: a declared `watch:` (sleep.md
> § The rule; employment.md § the on-test).

2. Is `bedsIn` a row value, or derived from the species' habitat?
   (Lean: derived where the habitat says it, authored otherwise.)
   *Half resolved: it shipped as the authored species field `cover`
   (sleep.md § How a kind sleeps); the derivation is open →
   hunting-and-foraging.*

## Honest biology left out (requirements, 2026-12-01)

Checked against real animal sleep at requirements; these are true and not modeled yet:
- **Herd sentinels** — some herds sleep while one or two watch.
- **One-hemisphere sleep** — dolphins and some birds sleep half a brain at a time, staying partly alert.
- **Dreaming / REM as its own stage** — a horse lies down only for it; modeled only as "lies down briefly".

## See also

[sleep.md](../../subsystems/sleep.md) · `docs/subsystems/sleep.md` ·
[mind-slate](./mind-slate.md) (the census, rows 4, 6, 7, 8, 11) ·
[npc-behavior-slate](./npc-behavior-slate.md) (brains, the `fends`
candidate) · `docs/subsystems/behavior.md` · physiology-slate Part 7d (loud
noise wakes; a stealth contest against a sleeper) ·
`docs/subsystems/sleep.md` § History.

## ⭐⭐ A player's sleep at 4.25× — the fallout of one clock (2026-12-12) **[DECIDED in shape — the owner]**

The owner, on the clock change ([pace-slate](./pace-slate.md) § 5a): *"The only problem with all this is sleep now. How much
real time do you need to sleep and how often, because people will multiplay if they have to sleep their chars while they
want to be playing."*

| | game time | real time at 4.25× |
|---|---|---|
| awake before tiredness is felt | ~16 h | ~3¾ h |
| awake until exhausted | ~24 h | ~5½ h |
| a full night (8 h refills the pressure) | 8 h | ~1 h 53 m |
| a logout that is a full night | ≥ 8 h | ≥ ~2 h |

1. **Most players never sleep in session** — a logout is the night ([sleep.md](../../subsystems/sleep.md) § The night), so a
   daily player wakes rested every time; a 2–3 hour session never nears tired.
2. **Marathon players** (past ~4 real hours) tire: sleep in game (~2 real hours), log out, or **switch characters**.
3. ⭐ **Multiplay is fine — healthy, even** (the owner: *"I'm actually not bothered by multiplay … I actually think playing two
   characters is kind of healthy. It allows you to experiment with your alt and makes you care more about your main"*). One
   **Compact character** per account carries the vote and the labor and capital standing, so an alt buys no political
   weight. ⚠ *Open (the owner: "we might want to revisit this!")*: **every character accrues its own consumer standing**
   today ([participation.md](../../subsystems/participation.md)) — whether that should stay per character is a question for
   the standing design ([standing-ledger.md](../../subsystems/standing-ledger.md)).
4. **Naps** — real naps restore part of the pressure (20 minutes noticeably; 90 minutes a full cycle). At 4.25× a 90-minute
   game nap is ~21 real minutes: a marathoner's short break instead of a two-hour one.
5. ⭐ **Caffeine** (the owner: *"we definitely want caffeine in the game"*) — it blocks the chemistry of sleepiness, so it
   **pushes tiredness back**, and the crash comes harder when it wears off. Dave's Bar sells coffee at 1z. A real choice: stay
   up on coffee, pay for it later. (Caffeine is in [pharma-slate](../trades/pharma-slate.md)'s alkaloids; the effect is
   metabolism's to model.)
6. **Soft caps, not walls** (the owner: *"the equanimity slate we just shipped now lets us have some real soft caps on this
   sort of stuff, with conditions that just kick in automatically as your equanimity drops"*) — tiredness already feeds
   equanimity ([mind.md](../../subsystems/mind.md) — `MIND_FEEDS`), so a body kept up too long degrades by the shipped
   meter's own conditions, never by a refusal.
