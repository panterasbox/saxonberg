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
