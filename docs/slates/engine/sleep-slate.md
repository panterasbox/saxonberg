# Sleep — logging out is going to bed

> **Status: UNBUILT · opened 2026-10-18 (user, during the cleanliness MR review !380).**
> **Left:** the wake reconcile (state at logout + time away) across every
> body clock · rest quality from bed, how kept, what you wore, the room's
> heat · what a night soils · pyjamas as a consequence, never a chore ·
> asleep-while-logged-in (physiology slate Part 7d).
> **Size:** a build.

## ⭐⭐⭐ The design (user, 2026-10-18 — the entire design)

> **Logout is sleep. When you log back on, your state is a function of
> your state when you logged out + the time you were logged out — so you
> can have a restful sleep or not.**

The shipped freeze is **not** a design and never was: every inhabited-body
clock drops a long gap (`MAX_REASONABLE_GAP_SEC`, 4 game-hours) as
"absence", so logging out heals nothing, rests nothing and costs nothing.
The sleep build replaces that with ONE wake reconcile: the away time is
integrated as a night spent where and how you lay down.

- ⭐ **No logout tax** (lens 4, and physiology Part 7d's *no penalty for
  leaving*): nothing must be done before logging out. What you get is a
  consequence of how you went to sleep — a good bed in loose dry clothes
  is a restful night; the doorway in a hauberk is not.
- **The body does not know whether anyone is watching** (Part 7d: *the bed
  heals you, the client does not — same rate logged in or out*). Asleep
  logged in and logged out integrate the SAME night.
- ⚠ **Real-life absence must still never starve you** — the reason the
  guard exists. A night is bounded: past a full sleep the body's needs
  plateau rather than run on (the number is the build's to choose and
  state); you wake hungry, not dead.

## Rest quality — what makes a night restful

`restQuality` today is posture × the surface's `restQuality` × how kept it
is (`Postured.restQualityAsKept`: a filthy bed in a filthy room rests worse,
cleanliness) × throttles, and **nothing you wear enters it**. The night
should read:

- **the surface** — a bed, a cot, the floor (`lie` where you are);
- **how kept** — shipped;
- **what you wore** — a worn-comfort factor DERIVED from the covering stack:
  rigid forms (plate), heavy ones (mail) and wet clothes lower it; loose dry
  clothes cost nothing. Derivable from what constructions already know —
  no per-garment "sleepwear" flag;
- **the room's heat** — shipped thermal comfort already reads worn `clo` +
  the bed's `warmth`; a cold room in a nightshirt is a bad night, a
  nightcap and a quilt a good one.

## ⭐ Why pyjamas — consequences, not rules

Nothing rewards pyjamas as such; they matter because of what else is true:

1. **The night's sweat** — sweat lands on the INNERMOST layer (cleanliness,
   exertion's `soilBodyPart(…, 'inner')`). A night in your shirt is a
   sweated shirt tomorrow; a nightshirt takes it and goes to the wash.
2. **The bed's linen** — an unwashed, sweating sleeper soils the bed, and a
   filthy bed rests worse. A bath and nightclothes keep the bed, and so the
   next night, good. (The bed-soiling is this build's to add; the reading is
   shipped.)
3. **Warmth** — nightgown, nightcap: insulation in an unheated bedroom.
4. **Being seen** — the dressed impression already reads what you have on;
   the hall in a nightshirt reads so, and a doorman judges it.
5. **Wear** — clothes slept in crease and wear; only if garment durability
   wants it.

## Grounding for the build — the clocks that drop a long gap

Each carries its own `MAX_REASONABLE_GAP_SEC` guard on the inhabited body
(owned animals already integrate the full gap — `integratesLongAbsence`):
`Metabolic` (basal drain, digestion, coupled recovery), `Vitals` (wounds,
bleeding), `Thermal`, `ThermalRegulation`, `Respiration`, `Caster` (mana),
`Wet`, `Condition`, plus `Burner`/`Combustible` (things, not bodies). The
build should route the inhabited body's wake through ONE reconcile rather
than teaching ten guards about sleep separately — a lifecycle seam, not ten
flags.

## ⚠ The first exception — Steward 6 (2026-11-29)

The lounge's kitchen robot ([daves-bar-slate](../world/daves-bar-slate.md) § *The kitchen and Steward 6*) is a sentient
construct whose species keeps no day and night (*circadian: aperiodic*), eats nothing, and is *powered* or *unpowered*. So
**sleep pressure must read the species**; his rest is recharging, set by his own charge. ⚠ **Aperiodic is not
sleepless** (the sperm whale is aperiodic and sleeps) — whether a body sleeps is its own declaration, apart from its
circadian band ([mind-slate](./mind-slate.md) § M6, the census row 11).
Hunger and exertion need the same exception (no diet; charge and wear in place of wind and lean). Design them in, rather
than discover them.

## Reuse ledger for the plan — sleep

For the sleep build ([sleep-requirements](../../requirements/sleep-requirements.md),
2026-11-29). Every row is one the plan must account for.

| concept | already doing it | reuse / generalize |
|---|---|---|
| in bed vs on the floor | `Postured` + `Posed`, `Postures.Lie`, the posture-bearing slot; `lie`/`stand` | **reuse** — lying is the posture sleep needs |
| how good a resting place is | `Postured.restQualityAsKept()` (surface × soil × floor soil); `Chair.getRestQuality` (the mattress wear part) | **extend** — worn comfort and the night's heat join it |
| a body's consciousness | `Vitals.consciousnessRead()` → `conscious · unconscious · dead`; `requiresConscious` | **generalize** — asleep is a state on the same axis, not a flag beside it |
| healing at rest | `convalescenceFactor()` (posture × rest × surface convalescence × carer); wound `mend` on `mendedAt` already integrates the whole away gap | **reuse** — the night's healing is this |
| recovery at rest | metabolism coupled recovery (endurance from satiation + hydration × posture × rest) | **reuse** |
| the away gap | `MAX_REASONABLE_GAP_SEC` guards in Metabolic, Vitals, Condition, Thermal, ThermalRegulation, Respiration, Caster, Wet; `integratesLongAbsence` / `billsTheGap` (narrowed by cast-in-winter to *every body but a player's*) | **replace** for the player's body — one wake reconcile, bounded; not ten guards taught about sleep |
| a dropped connection | `connection.md` — linkdead freezes, sign-out destructs and restores; `signOutHold`; bed re-occupied on restore (`restingOnPath`) | **extend** — a grace window, then the absent body turns in |
| a felt word + its cue | the BODY row (`bodyState`: breath · hunger · thirst · pain), Exerting's and Vitals' crossing cues | **extend** — the third ladder: promote the shared crossing rule (physiology Part 4 seam) |
| the night's heat | `ThermalRegulation` (cast-in-winter: ISO 11079 budget, clo per part, the 3× rest ceiling); `Postured.getWarmth` (only campfire and tub author it) | **read**; beds gain `warmth` |
| what you wore | the covering stack, `clo`, garment construction (textiles.md) | **derive** worn comfort — no sleepwear flag |
| the night's sweat | exertion's `soilBodyPart(…, 'inner')`; `SoilableMixin` on the bed's linen; soil-kept rest | **reuse** — a night is a producer |
| who sleeps, and when | `Species.circadianBand` (no consumer); `denning` / `torpor` conditions | **read** the band; a `sleeps` declaration is **new data** |
| the mind's channel asleep | aether tuners: phone (held), implant / headset (worn), by nature (shade) — `aether-devices.md` | **read** — a held tuner needs the body, the others the brain |
| what wakes a sleeper | perception's per-viewer gates; stealth contests; the `Audible` push | **reuse** as a threshold, not a new sense |
| others see a sleeper | presence forms; `markupAugmenters` (pain's sign is the precedent) | **extend** |
| an NPC deciding to sleep | the deliberation beat (`behavior.md`), rosters (`employment.md`) | **leave** — pressure is exposed, acting on it is npc-behavior's |

## Related

- [physiology-slate](./physiology-slate.md) Part 7d — in bed (posture) vs
  asleep (consciousness); sleep keeps aether comms; the three tiers.
- `docs/subsystems/metabolism.md` (coupled recovery), `thermal.md`,
  `cleanliness.md` (§ Places — rest; the sweat producer).
