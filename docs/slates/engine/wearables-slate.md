# Wearables slate — sizes, footing, bare feet, the watch on your wrist

> **Maturity:** sketched · 2026-12-25 (design conversation in progress with the owner)

> **Status: UNBUILT** — opened 2026-12-25 as the companion build to food & drink (which goes to build-2 after the
> culture build merges).
> **Left:** born size (derived or chosen) · how many sizes · the watch, the smartwatch, the phone's clock tools,
> the horology core (not yet discussed) · the lens pass · the reuse ledger
> **Size:** a build

## The package (owner, 2026-12-25: *"all five"*)

1. **Clothing** — sizes, bespoke fit, shoe size, cultural garments (written after the culture build merges).
2. **Wristwatch** — the first worn timepiece; reuses the clothing work (wear, fit, a wrist slot).
3. **Smartwatch** — a worn tuner, the rung between the held phone and the implant
   ([aether-devices-slate](./aether-devices-slate.md)).
4. **The phone's clock tools** — stopwatch, timer, alarm, and the calendar's reminders and snooze
   ([personal-calendar-slate](./personal-calendar-slate.md)).
5. **The horology core** — the watch re-derived as [horology-slate](./horology-slate.md) asks (drift from the
   mechanism; the clock/timer split). The rest of horology (the reference chain, longitude, sundials, the trade and
   its Discipline) stays on that slate.

Joined because they share one verification: put something on, look at it, let time pass, be told.

## Found in the survey

- ⚠ **Every body of a species is one size today.** Stature is the species row's (`getStature()`); only girth varies,
  through mass. Sizes mean nothing until bodies differ — this build pulls in the first slice of *individual body
  variance* that [textiles-slate](../trades/textiles-slate.md) leaves to lineage phase 2.
- Fit already exists and is derived (textiles.md, embodiment.md § *Fit*): the stamp (`cutTo…`), stock = the plan's
  average body, and the costs (warmth lost loose, burden and seam wear tight, refusal past a distance).
- The biped body plan has **one `feet` covering slot** (layered, capacity 4) and **no wrist slot**.
- The phone already tells the time (bare `calendar`, in real minutes). No stopwatch, timer or alarm exists anywhere.

## Rulings so far

### W1 — Sizes are bands on the fit we already model

Stock goods come in labeled sizes (*canvas shoes (M)*), each a band on the derived fit; a shop stocks a run of them;
a cobbler or tailor cuts to your exact body, which is the bespoke trade's reason to exist. Per species — a halfling's
M is not a human's. *(Open: how many bands; see below.)*

### W2 — Footing is its own mechanic; shoes are one input (owner, 2026-12-25)

> *"tripping over shoes that are too big is good content … we have different types of locomotion modelled and things
> like velocity. there's a lot there to work with."*

A trip is **not a roll on the step** (uncertainty.md, A6: *roll to decide what the world IS, never what your action
DID*). It is the deal and the play:

- **The deal — the ground carries the hazard.** A place's footing has hazards (a loose cobble, a root, a curb, wet
  stone, a puddle after rain, frost, a peel someone dropped), placed as a seeded, forecastable fact of the world like
  the weather — readable by `look` at the ground or by walking carefully.
- **The play — the step decides, deterministically,** from: the footwear's looseness (after socks), speed and gait
  (walk · run · sneak, velocity), light, blood alcohol, load, a careful pace — and grip (below).
- **A trip:** you go prone, what you hold can fly, a bruise or a turned ankle, the room sees it, equanimity takes a
  hit sized by surprise; a loose shoe can come off.

Footing reaches past shoes: ice, mud, stairs in the dark, the drunk, a run through a crowd.

### W3 — The ground acts on the foot; footwear gets in between (owner, 2026-12-25: *"agree with the model"*)

The ground kinds already derive from the floor's material (`rock · set-paving · slab · earth · mire · beaten-floor ·
loose · boards · plate · ice · contrived`, plus wet, puddles, snow, frost). A sole is a covering layer that
intercepts what the ground does, as textiles says a garment's purpose is the channel it intercepts:

| the ground does | bare | shod |
|---|---|---|
| abrasion (gravel, rough rock, paving) | wears the sole raw over distance | wears the shoe's sole |
| piercing (broken glass, a nail, splinters) | a cut — a dropped bottle is a hazard on the floor | stopped by the sole's material (the resist grids) |
| cold and heat (ice, snow, sun-baked plate or sand) | conducted; frostbite on ice | insulated by sole and socks |
| wet and filth (mire, puddles, the midden) | soils the feet; contamination where it is waste | soils the shoe |
| grip (sole against ground) | bare skin grips dry rock and boards better, wet slab and ice worse | by the sole: leather slips on wet stone, rubber holds |
| noise | quietest — sneaking is better | by the sole: hobnails ring on paving |

Going barefoot is a trade, not a penalty. Footing (W2) reads the same grip and hazard terms, shod or not.
⭐ **Socks take up looseness**: thick wool makes a loose shoe fit and a tight one worse.

### W4 — Feet adapt (owner, 2026-12-25: in this build)

- **Calluses** — a slow stock on the body (exertion's pattern): built by distance walked barefoot, fading while shod.
- **Natural soles per species** — hooves, pads, claws, scales, as a physical capability on the species row; some
  peoples and animals never need shoes. Horseshoes plug in here later.

### W5 — The cultural side (owner, 2026-12-25: in this build)

- A culture may go barefoot, or take shoes off at the door — a practice row.
- A venue may require shoes or forbid them (*no shoes, no service*; a temple's bare floor) — a house rule, on the
  mechanism the sanitation build shipped.
- Cultural garments: rows citing the culture and the condition that explains them (the hold's wool and ochre), after
  the culture build merges.

## Open, in order

1. **Born size** — derived from identity (like the palate's born offsets), chosen at character creation, or chosen
   within the species' range with a derived default. NPCs must vary too.
2. **How many sizes** — four garment bands and five for shoes, or S/M/L throughout.
3. **The watch and the wrist** — wrist slots (left and right), the wristwatch, the smartwatch's place on the device
   ladder.
4. **The phone's clock tools** — what a stopwatch, timer and alarm do, and who is told when they go off.
5. **The horology core** — how much of the slate's re-derivation lands here.
