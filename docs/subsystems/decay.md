# Decay — what the damp, the air and the years did to a thing

> Shipped by the decomposition build (MR !690, 2026-11-28). Open design —
> the live exposure clock, sealants, organisms, abrasion, frost derived —
> stays in [decomposition-slate](../slates/engine/decomposition-slate.md).

A part of a thing can carry a **decay state**: rust, rot, mold, frost or
fade, each to a degree. Decay is not wear. Work wears a tool down
(`Durable.wear`, Law 2: *you dull the knife by cutting, never by time on
the wall*); decay is what its surroundings did to it before it reached
you. ⛔ **There is no live decay clock.** A state is AUTHORED on a row, or
DERIVED ONCE, at mint, from an authored history. Nothing advances a mark,
nothing reads the world clock for decay, and no method here is named
`reconcile*` (`lint:reconcile-chains`). The two Law 2 tests
(`Structure.condition.test.ts` "a durable good out in the rain does not
wear"; `HoldingWarren.test.ts`) and the no-clock pin
(`Assembled.history.test.ts`: a game year on the clock changes no mark)
hold it.

## The vocabulary — `lib/material/DecayMark.ts`

Five **mechanisms**, each an ordered ladder of **bands** (a closed kernel
vocabulary, declared in `lint:closed-vocabularies`' `CLOSED_BY_DESIGN`:
every member has arithmetic behind it):

| mechanism | bands (mildest first) | fails the part? | cured by |
|---|---|---|---|
| corrosion | bloom · flaking · pitted · eaten through | eaten through | a wire brush clears bloom and flaking; pitting is *scoured* (the scale out, the pits stay) |
| rot | soft · punky · rotted through | rotted through | nothing brushes it — `fit` a new part |
| mold | spotted · furred | never | any brush |
| frost | crazed · spalled · crumbled | crumbled | — (authored only this build) |
| fade | faded · bleached | never | `dye` |

A band carries a condition **ceiling**, a **lost-metal share** (corrosion
only), whether it IS failure, what clears it, and `look`'s words. ⭐ Mold
and fade are surface mechanisms and never fail a part (lens 1: a furred
haft does not break). The table is grain; the unit tests pin the outcomes.

- `DecayMarkRecord = { mechanism, band, scoured? }` is what is STORED;
  `DecayMark` is the read over one; `DecayLadder` is one mechanism's
  ladder (`bandAt(progress)`, the membership test).
- ⭐ **Fade is never stored.** It is the DYE's record and rate (`Dyed`): an
  authored fade bleaches the host's dye stack by the band's dose (0.5 /
  0.9) and keeps no mark; `MarkMechanism` excludes it from the record type
  and `DecayMark.record()` throws on it. One model per question.
- `ScourTally` is one brushing's tally over every mark list a thing has
  and the ONE rule for what it answers.

## What a material suffers — `DegradationMixin` (`lib/material/Degradation.ts`)

A material **capability** (material-decomposition D1), composed on the
material classes whose members break down in their surroundings: `ElementalMetal`, `Alloy`, `Wood`,
`Fiber`, `StructuralTissue`, `Ceramic`. ⚠ Not `Stone` (glass, sand, clay and ore
descend from it), not `Material` (gases, water and foods would answer
"inert" on hundreds of rows). One authored field, `inherit: by-key`:

```yaml
degradation:
  corrosion: { perYear: 0.04, product: rust }   # product required on corrosion
  rot: { perYear: 0.06 }
  mold: { perYear: 0.05 }
  frost: {}                                     # suffers it; authored only
```

A key PRESENT means the material suffers the mechanism — the legality an
authored state is checked against (*iron does not rot*: `marksFrom`
throws). `perYear` is progress per game year at a driver of 1. `product`
is the material's own word on `look` (rust · verdigris · tarnish). Every
row of the five kinds authors the field (`lint:material-classes` arm (d));
`fade` is refused here (it is the dye's).

⚠ **`degradation:` sits beside `kinetics:`** on the wood rows — two
material-declared rate laws, kinetics' set by temperature and run live on
`ThermalMixin`, decay's set by surroundings and folded once. Kept apart
because a decay entry in `kinetics:` would be integrated by the live
thermal clock; the live exposure clock must decide whether surroundings
become kinetics' third rate law (decomposition-slate).

## Where it happened — `decay-environment` documents

`lib/material/DecayEnvironment.ts` (value class) +
`platform/idea/catalogue/DecayEnvironmentCatalogue.ts`, reached as
`MaterialApi.decayEnvironments()`; kind row `kinds/craft/decay-environment.yaml`;
rows at `<root>/decay-environments/<key>` (platform ships six: peat bog,
salt water, fresh-water silt, damp ground, open air, dry shelter). An
AUTHORED SUMMARY of a place nobody can visit — fifty years ago, in a bog —
stated in the terms the world already uses: `wetness` (the `Wet` gauge's
0..1), `oxygen`, `sky` (`Exposure`'s), `pH` and `salinityPpt`
(`WaterChemistry`'s), `temperatureC`. ⚠ Not a `Medium` (a hot-path tag
that says nothing of wetness, oxygen or salt).

`driverFor(mechanism)` is the multiplier a `perYear` is folded against:

- corrosion = wetness × oxygen × (1 + 3·salt)
- rot = oxygen × damp × (1 − acid) × (1 − 0.7·salt), damp from wetness 0.2
- mold = oxygen × wetness, in damp air only (0.2 ≤ wetness < 0.9)
- × a **warmth** term: Q10 = 2 about 10 °C; rot and mold stop at ≤ 0 °C,
  corrosion only slows (a glacier, a cold deep lake and the Baltic
  preserve what a warm swamp eats).

## Authoring — `decay:` and `history:` (mint-only seeds on `DurableMixin`)

```yaml
data:
  history:                                     # ordered stays
    - { in: /platform/decay-environments/peat-bog, years: 50 }
  decay:                                       # explicit state, by part name
    haft: { rot: punky }
    whole: { corrosion: bloom }                # the thing itself; the ONLY key on one piece
```

- Both are `{ authorable, seed }` — applied in the `TemplateApplier`'s
  phase 3, **at mint only** (a go-live and a restore skip them). A restored
  good is cloned (seeded) and its captured record overlays the seed, so a
  repaired thing never comes back decayed. ⚠ `Durable.fieldMeta` declares
  `decayMarks`/`lostKg` BEFORE `condition`: a restore applies fields in
  order through the clamping `setCondition` (a restore test goes red when
  the order is swapped).
- `history:` folds ONCE (`Degradation.decayOver`: progress = Σ perYear ×
  driver × years, the band the last one reached) into each part by its own
  material; explicit `decay:` wins for the parts it names, in either seed
  order. A dyed host fades by the sun law over the stays' daylight
  (`sky × years × 360 × 12` hours → `Dyed.sunBleachDose`); the last stay at
  wetness ≥ 0.2 leaves the thing wet (it dries by the shipped physics).
- Typed throws name the row, the part and the reason (a key that is no
  part, a band of the wrong mechanism, a mechanism the material does not
  suffer, a missing environment, `years` ≤ 0); they fail the clone.
- `lint:bills` arm 9: `decay:`/`history:` only on a row whose class is
  Durable, and **never on a recipe's output row** (the seed runs at every
  mint — a decayed kind would deliver every new plough rusty; a locality
  row that `extends:` it carries the state). `lint:census` clause (g)
  reads each stay's `in` as a decay-environment document.

## What it does

- **Condition.** A mark is a **ceiling** while it stands: seeding caps the
  part (a failing band fails it, `failed = count`), and every writer of a
  line's condition — `mendLine`, `setCondition`, `restoreAll`, and
  Durable's `setCondition` — clamps through ONE read (`lineCeiling` /
  `decayCeiling`). A punky haft sits at 0.15, so three `hew` blows (0.02
  each on `shock`, routed to the haft) fail it through the shipped failure
  path.
- **Mass.** A corroded part records `lostKg` (its unit mass × the band's
  share, the part masses read by `CraftingApi.unitMassOf` and scaled to the
  whole); `Tangible.getMass`/`getDryMass` subtract `Durable.getLostMass()` —
  where the wet law lives. Stored, not derived and not written into `mass`:
  scouring removes a band but not the metal, and a go-live would put an
  authored `mass` back. Only new metal lowers it: a fully replaced line
  (`fit`) or a reforge.
- **Repair** (`CraftingLogic` rung 4, `mendOnePiece`) mends only to the
  ceiling, then reports `decayed` with the cure: `brush` (scale or mold
  comes off), `fit` (a part's — new metal), `none` (a one-piece thing's
  pitting).
- **`look`.** A decayed part that holds gets one sentence in its material's
  word (*The stock is pitted with rust.* — two marks join); a line failed by
  its decay is worded by the mark (*The haft is rotted through.*); the
  whole's marks are the condition word's cause (*It is badly worn: pitted
  with rust.*), or their own sentence while it reads sound (*It has a bloom
  of rust.*). The eye cannot tell punky from soft.
- **`analyze condition`** says the cause; at proficient, part by part with
  the mechanism (*badly worn with rot*).
- **`analyze soundness`** (`SoundnessReading`, `reading/soundness.yaml`:
  appraisal, `handTool: cutting`, `eyeCeiling: proficient`) presses a blade
  into every part whose material rots: no blade bound names the route;
  below competent *sound* / *soft*; from competent *soft at the surface* /
  *punky: sound outside, rotten within* / *rotted through*. ⚠ A Weapon
  knife offers no tool capability and does not bind; the rigging knife,
  the stock knife and the billhook do.

## `brush` — the protocol (`lib/cleanliness/Brushable.ts`)

`brush` reaches two records on two host sets: loose DIRT (`Soilable`) and
DECAY (`Durable` — a tool or a weapon is not Soilable). One act, so one
protocol, `BrushableMixin` (`_mixinKind: 'protocol'`), whose default
answers *nothing to brush*; ⭐ **each host overrides both methods and adds
its own part to `super`'s answer** — `Soilable` the loose dirt (never
refused ahead of the work, except a floor: *swept, not brushed*),
`Durable` the rust and mold (`scourDecay`; refused ahead when scale stands
and nothing scours, or nothing would come off). The most telling refusal
of a thing's hosts wins (`strongerRefusal`). A thing that is both (a
chair, a lamp) composes the protocol twice, so its default hands on to the
layer beneath when the base already composes Brushable — read once from
the mixin registry, never by probing a method — and every override is
reached in either composition order (`Brushable.test.ts`).

- The view's target `requires: BrushableMixin`. ⚠ The `tool` default is the
  SOFT brushes only: a wire brush (`capabilities: [scouring]`,
  `generic-objects/.../gear/wire-brush.yaml`) scours for good and is used
  only when the player names it (`brush bar with wire brush`).
- Reasons: `needs-wire-brush`, `nothing-to-brush`, `sweep-it`; the result
  says *it wants a wire brush* even when dust came off.

## In the world

The lost anchor (one piece, pitted), the mooring ring (`Bollard` is
Durable), Hearts Delight's `old-plough` (the trade's plough stays new), the
Rejection claims rack's hire pick (a punky haft) and hire pinch bar
(pitted) beside the wire brush, the ring of veil (arcana `Ring` is Durable;
silver), and the bog sword in the Weeping Moor turf bank (fifty years of
peat: whole and soaked). ⭐ The turf bank KEEPS, so the sword is found once
per world. Testbed twins under `test-fixtures/.../testbed/thing/decay/`
(`unreachable: exemplar`, scaffold `DECAY`). Player page:
base-library `wiki/guide/decay.md`.

## Drives

`packages/wire/tests/decomposition.wire.test.ts` (clean, the twins) and
`decomposition-content.dirty.wire.test.ts` (the world's rows, a restart);
the walk `e2e/tests/decomposition-walk.spec.ts`. No soak drive.

## Findings recorded at the build (not this subsystem's)

- ⚠ The lost anchor duplicates across every restart (1 → 2 → 3), on
  master's own row too — the bed keeps it while the basin lays its prop
  again. → underwater / persistence.
- No carried light in the shipped kit lights a place at night well enough
  to read a thing by (the gauze safety lamp by design, a dry lantern, an
  unlit torch, a dim glowcap). → light / the general store.
- The platform pack cannot ship a wiki page: its page reconciles before
  its own `WikiRegistry` row and the pack install cascades. → content
  packs.
- The vitrified bodies (porcelain, stoneware, clinker) author `frost: {}`
  — false — because `lint:material-classes` arm (c) refuses an empty
  `degradation` and arm (d) counts its absence. → that gate's owner.

## History

- 2026-11-28, decomposition (MR !690). The plan's per-fiber fade rate (W0)
  was a second answer to the garment's airing law and was removed (W0b);
  the sun law moved from `Garment` into `Dyed` (`sunDose`, `sunBleachDose`).
  The plan's `MaturationClock` reuse was declined (temperature only); with
  rows stating `temperatureC` the warmth term became a closed form on the
  environment instead. `brush` shipped first as a one-default protocol
  that branched on the target's kind; in review it became a real protocol
  each host answers (owner, 2026-11-29).
