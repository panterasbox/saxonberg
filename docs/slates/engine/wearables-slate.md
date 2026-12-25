# Wearables slate — sizes, footing, bare feet, the watch on your wrist

> **Maturity:** sketched · 2026-12-25 (design conversation in progress with the owner)

> **Status: UNBUILT** — opened 2026-12-25 as the companion build to food & drink (which goes to build-2 after the
> culture build merges).
> **Left:** the lens pass · the reuse ledger
> **Size:** a build

## The package (owner, 2026-12-25: *"all five"*)

1. **Clothing** — sizes, bespoke fit, shoe size, cultural garments (written after the culture build merges).
2. **Wristwatch** — the first worn timepiece; reuses the clothing work (wear, fit, a wrist slot).
3. **Smartwatch** — a worn tuner, the rung between the held phone and the implant
   ([aether-devices-slate](./aether-devices-slate.md)).
2. **The phone's clock tools** — stopwatch, timer, alarm, and the calendar's reminders and snooze
   ([personal-calendar-slate](./personal-calendar-slate.md)).
3. **The horology core** — the watch re-derived as [horology-slate](./horology-slate.md) asks (drift from the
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

### W6 — Born size is inherited; this build ships the lineage-shaped seam (owner, 2026-12-25)

> *"you won't actually select your size in chargen … you'll roll a father and a mother and they have a size and can be
> rerolled for a cost. then you get a character that's a synthesize of mom and dad and that's where your size will
> come from. your culture too actually it's all hopefully designed to work with this mom/dad system I have yet to
> build"*

- **No size choice at character creation.** Size is inherited, on the model
  [lineage-slate § *The demo*](../society/lineage-slate.md) already decided for traits: **quantitative, the blend** —
  your parents' midpoint, pulled toward the species mean by heritability, plus seeded variation (`R = h²S`, the
  breeder's equation sericulture ships). Two tall parents probably give a tall child; never certainly.
- **Stature and foot length are the first two body loci** — authored on the species row (mean, spread, heritability),
  the phenotype derived and never stored, as the slate says of every locus.
- ⭐ **Until lineage builds parents, the parents are implicit**: each body's two parents' values are drawn from the
  species from its identity, and the child derives from them through the same formula. When the lineage build
  lands, real parents (shown in the gallery, rerolled at a price) replace the implicit pair **and nothing in sizing
  changes** — the same seam the palate's `heritage()` already leaves for parents.
- **Foot length** is its own locus, correlated with stature, so two people the same height can take different shoes.
- **An author states it on a row** — a Cast row may say its person's height and foot (an authored person has no rolled
  parents); an Extra row leaves them, so each copy inherits its own.
- **Staged by a wizard tool** — set a body's measurements, read them back.
- **Culture comes from the parents too** (the owner, same message) — a note for the culture build and the lineage
  build, not this one: whatever the culture build ships as a person's culture should take its value through a seam
  parents can fill later.
- *Deciding limb:* the owner, for compatibility with lineage; lens 2's expression arrives through the parent reroll,
  not a slider.

### W7 — Sizes are an authored size chart, not a kernel constant (decided by the lenses, 2026-12-25)

- **A size chart is content**: a row per body plan (or per species where it differs) naming its bands and where each
  sits on the fit. A garment's stock instance carries its band (*canvas shoes (M)*); a shop's stock lines name the
  sizes it carries.
- **The shipped default** is the grain, not the law: **S · M · L for garments** (cloth forgives — stretch, layers, a
  belt — and fewer bands make the tailor's alteration worth paying for) and **five for shoes** (a foot does not
  forgive, and blisters and the trip are the content). An author changes it with a row; a bespoke cobbler ignores it
  and cuts to the foot.
- **Staged** by the same tool: give a body a size, mint a garment in a band, read the fit.
- *Deciding limb:* lens 2 — the number of sizes is a venue's and a culture's to choose, so it must be a row.

### W8 — Authorable and stageable, every piece (owner, 2026-12-25)

> *"we wanna make sure the stuff is authorable and stagable for content developers"*

Every mechanic this build adds is reachable from a row and from a wizard tool, or it is not done:

| mechanic | an author writes | a drive stages |
|---|---|---|
| body size | a Cast row's height and foot; a species row's mean and spread | set a body's measurements |
| sizes | a size chart row; a stock line's band | mint a garment in a band |
| footing hazards | a place's footing (a loose cobble, a root, a curb); a dropped thing that is a hazard | put a hazard at a spot; set the ground wet or frozen |
| the ground on the foot | the floor's material (already authored) | as above |
| calluses | — (earned) | set a body's calluses |
| natural soles | a species row's sole | — |
| shoes off, shoes required | a culture's practice row; a venue's house rule | — |
| cultural garments | rows citing the culture | — |

### W9 — The smartwatch is a mirror for the body (owner, 2026-12-25)

> *"we could use them as a way to introspect on some of the vitals we don't normally show to the player"*

The platform's commitment (measurement.md, Aletheia): **any measurement the platform makes of you is one you can
read.** The body keeps numbers no player sees today; the smartwatch is the instrument that shows them, on the
instrumentation ladder (*competence resolves DETAIL and never ACCESS*; the instrument has a ceiling):

- **Readings** — pulse, body temperature, blood alcohol, sleep and sleep debt, distance walked and the day's
  exertion, the exertion stocks (wind, lean), calluses — each a reading row any pack can add to.
- ⭐ **Lens 5, continuity: the same command in every epoch.** Two fingers on the wrist read a pulse in a band, a
  nurse's watch reads it closer, the smartwatch reads it exactly. One verb, each epoch's instrument answering it.
- ⚠ **Not dispositions.** Measurement.md's third rule — *a declared standard is never a gauge* — keeps traits, virtue
  and standing off it.
- ⭐ **Equanimity shows as a number on the watch** (owner, 2026-12-25: *"show the number on the watch, it's their own
  body"*). Equanimity is a state of the body, not a declared standard, so the mirror shows it. This narrows mind.md's
  *nothing shows a number*: the felt word stays everywhere else, and the number is the watch's reading, read by its
  wearer only.

### W10 — The wrist, and the two watches (decided by the lenses and the device doctrine, 2026-12-25)

- **Wrist slots** — `wrist:left` and `wrist:right` on the biped plan: carry slots, not coverings, each holding a watch
  and a bracelet or two. A long sleeve hides what is on the wrist; it does not stop it being worn.
- **The wristwatch is a mechanical timepiece you wear** — the pocket watch's read seam, on the wrist. You read it with
  a glance (no hand), wind it, set it; it drifts as its mechanism decides (W12). Epoch: the Engine rung onward; the
  pocket watch stays the earlier rung.
- **The smartwatch is a device kind on the aether-devices table** (*the mold decides how a message manifests; the
  aether never cares what device you use*):

  | device | shows | takes in |
  |---|---|---|
  | smartwatch | a small screen read at a glance; a tap on the wrist (felt, not heard); a chime | touch, voice |

  - **Same commands as a phone** — no verb takes a device option. What differs is manifestation: a glance needs no
    hand; a tap on the wrist is private and wakes only its wearer; the small screen **degrades honestly** (a picture
    or a wide card says it cannot show it, never disappears).
  - **Writing:** touch with the other hand, or voice — dictation the room hears, as with a phone.
  - **Power:** a battery and the shipped charger; a dead watch is a bare wrist.
  - **The body's mirror** (W9) is its own: the smartwatch is the instrument that reads the wearer's body.
  - *Deciding limb:* the device doctrine already decided it (aether-devices-slate § *A phone does everything*); lens 3a
    for the glance and the tap.

### W11 — The clock tools: stopwatch, timer, alarm, reminders (decided by the lenses, 2026-12-25)

- **Every timepiece answers the same commands at its own ceiling** (lens 5; horology-slate § 2, *elapsed time is a
  reading*): counting in your head is a bracketed estimate that narrows with competence; an hourglass is exact for its
  one interval; a watch is as good as its drift; a phone or smartwatch is exact.
- **Stopwatch and timer** — the phone's and the smartwatch's tools, and a mechanical stopwatch as a thing. The cook's
  hold, the forge's heat, the steep, a race.
- **Alarm** — what wakes a sleeper is already the body's decision (sleep.md): **an alarm is a stimulus, and how it
  manifests decides who wakes.** A bell alarm clock is a sound at a shout's level and wakes the room; a phone on speaker
  likewise; a smartwatch's tap is felt and wakes only its wearer; the implant's is known. New: a *felt* stimulus row on
  the sleeper's table.
- **Reminders and snooze** — the personal calendar's open work: an entry can remind you before it, and a reminder can
  be snoozed. Delivered by the attention rules like any notice.
- All of it authorable (an hourglass's interval, an alarm clock's loudness are rows) and stageable (set a timer to
  run out now; stand a sleeper beside a ringing clock).

### W12 — The horology core, in this build (decided by the lenses, 2026-12-25)

From [horology-slate](./horology-slate.md), what the watches need:

- **The clock/timer split and elapsed time as a reading** (its § 2) — W11.
- **Drift derived from the mechanism** (its § 3): the escapement's epoch rung, the maker's grade, temperature, wear and
  oil, motion — each a term on the timepiece's row or state, re-derived at 4.25×. The shipped constant `rate` goes.
- **`wind` and `adjust` become the platform's** — today they are University Avenue's locality verbs on one watch; every
  mechanical timepiece answers them.
- **Stays on the horology slate:** the reference chain (observatory, regulator, time ball, noon gun, bells), longitude
  by chronometer, ship's time, the sundial and the equation of time, local and standard time, the clockmaker's trade
  and its Discipline.
- *Deciding limb:* lens 5 — a wristwatch built on the prototype the owner told us not to trust would be rebuilt the
  moment the trade lands; the mechanism is the part the watches need, the chain is the trade's.

## Open, in order

1. **The lens pass** over the whole package (the lens-pass skill), then the reuse ledger for the plan.
2. Anything the owner changes in W6–W12.
