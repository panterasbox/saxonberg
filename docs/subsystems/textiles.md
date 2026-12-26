# Textiles

Clothing used to be prose. Nine shipped rows authored a description and
a slot claim and nothing else — so worn clothing contributed exactly
zero insulation, weighed nothing to encumbrance, could not get wet, wear
out, be graded, be repaired or be made, and the one soft-goods recipe in
the tree squatted in `trade-smithing` consuming a `hide-stock` nothing
produced. Meanwhile the substrate to fix all of it already shipped and
was starving: `WetMixin` soaks off `Material.waterAbsorptionCapacity`,
`ThermalRegulation` sums insulation over worn slots, and every body-plan
slot declares a `covers:` relation **thermal never read**.

This doc is the kernel half — the object, the covering stack, and the
seams. The three trades that feed it live in their own packs.

---

## ⭐⭐ The fleece — and `spin fleece` had FOUR gates (2026-10-01)

`wool.yaml` shipped in the commons with `biologicalSource: null` and
this trade's scutching controller was written so that *naming a flax row
in it would be the one line that stops wool.* The ranching build gave it
an animal. ⚠ And `spin fleece` **still could not run**, for a whole
cycle, behind four stacked gates — each failing closed and silent, with
34 green controller tests behind them:

1. the view's `stock` arg declares `requires: StackableMixin`, and
   `fleece.yaml` was a `/platform/thing/Provision`. ⚠ **Dead at the
   BINDER**, which no controller test can see.
2. the class the row named therefore had to change — it is
   `/trade/textiles/thing/TextileStock` now: ⭐ **ranching's ROW,
   textiles' CLASS.** The producer owns the yield row (the comb
   precedent) and the consumer owns the class a spinner can read.
3. `isSpinnable()` was a **template-path** test (`endsWith('/line') ||
   endsWith('/tow')`), so a stackable fleece still died in the
   controller. It reads the material's `fibre` tag now — the rule this
   doc already states: **the distinction is the material** — so a new
   fibre is a tag and not an edit.
4. ⚠⚠ and that alone would have let you **spin yarn into yarn**, because
   yarn's material is linen and carries `fibre` too (the old path test
   refused it by accident). The honest discriminant is `yarnCount > 0`:
   a **construction** fact, which is why no material tag could ever have
   carried it.

⭐ `TextileStock` also brings `CraftedMixin`, which is what lets the
shears stamp the year onto the fleece's grade band — `TapState.worst`
leaves with the take and nothing can read it afterwards, so the band is
set at the shearing or never. See [taps.md](./taps.md).


## ⭐⭐ The governing idea: a garment's purpose is which channel it intercepts

Nobody authors *"this is a lab coat."* You author white, cheap, woven
cloth, covering torso and arms, sitting outermost, with low insulation —
and lab-coat-ness **emerges**. The codebase already stated the rule in
`lib/vitals/Dressing.ts`: a dressing *"is not a **kind** — it's a role an
item plays."*

An apron is soiling and only soiling: outermost and cheap, it takes the
stain so your shirt does not. A lab coat is two channels at once —
sacrificial soiling **plus** station signal, which is why it is white.

⭐ **Applied to the one class that was already an exception, this
retires `Armor`.** Armor-ness is not a class; it is **material +
construction form**. A steel breastplate is a `Garment` whose material
is steel and whose form is `plate`; a linen shirt is a `Garment` whose
material is linen and whose form is `woven`. The covering walk asks the
material and the form and **never asks what class they are**, so both
already resolved through one path — the subclass was asserting something
the model does not believe. See
[materials-response.md](./materials-response.md).

---

## The object

`platform/thing/equipment/Garment` =
`Placing(Container(Tearable(Labelled(Soilable(Wearable(Slottable(Assembled(Crafted(Durable(Constructed(Dyed(Good))))))))))))`
— ⭐ a `Container` with no inside of its own (`hasInterior() === false`):
its insides are the pockets its row names, and what is in a pocket is the
garment's contents (size and carrying W9; see [carrying.md](./carrying.md)).

| composed | buys |
|---|---|
| `Tangible` (on `Thing`) | the material, and a real **mass** — a coat is felt by encumbrance |
| `Constructed` | the form word, and with it the resist profile, the layer band, and the fabric's loft and weave density |
| `Durable` | wear-on-use condition — clothes wear out and `repair` works on them. A durable good, **not** a crafting tool |
| `Crafted` (composes `Graded`) | the as-made grade and the maker's mark, so a garment can be a recipe output; a store-bought one simply has an empty mark |
| `Dyed` | the dye application stack and its fastness |
| `Detailed` | the parts a viewer can examine, and the surface a maker's authored prose rides on |

All fifteen shipped rows (nine `clothes/`, six `armor/`) carry
`_materialPath`, `constructionForm`, `gradeBand` and `mass`. ⚠ **None
authors `clo`, and a content test refuses one.**

---

## The covering vocabulary — two sources, one ladder

A padded gambeson *is* quilted cloth, so a shirt is not armor but it
**is** a covering — hence `armor` → `covering` throughout
`Construction`, and `quilted` as the fifth resist-bearing form.

| | where | may a pack add one? |
|---|---|---|
| **resist-bearing** — `plate` `mail` `padded` `quilted` `hide` | a closed kernel `as const` | **no** |
| **non-resisting textile** — `woven` `knit` `felted`, lace or netting later | `fabric` **documents**, cited by PATH — the kernel's three at `/platform/fabrics/{woven,knit,felted}`, `trade-textiles`' `/trade/textiles/fabrics/{sackcloth,fine-woven}` | **yes** — a pack ships `content/fabrics/<word>.yaml` |

⭐ **Content never authors a resist profile.** One kernel constant —
`TEXTILE_RESIST_PROFILE`, `poor` on all three mechanical channels —
answers for every textile form at once. Content chooses drape, loft and
weave; **the kernel decides that cloth resists poorly.** A pack adding
`lace` changes nothing whatever about combat.

⭐ **A garment cites its fabric by path** (load-on-use round two):
`constructionForm` holds either a kernel word (`plate`, `bladed`, …) or a
fabric document path (`constructionForm: /platform/fabrics/woven`).
`Constructed.setConstructionForm` returns `MaterialApi.fabrics().ensure(path)`
for a path the process has not read (the applier awaits it), so the
covering walk's sync `Construction.isForm`/`of` always find the spec; a
value that is neither a kernel word nor a shipped path throws at hydration,
and `lint:census` (g) checks every path-shaped `constructionForm` before
merge. Prose prints the leaf (`woven`). Suites use
`lib/material/__tests__/fabrics.ts` (`fabricPath`, `rememberFabric`).

Full rationale and the four simultaneous constraints:
[materials-response.md](./materials-response.md) § *The covering domain
has TWO sources*.

---

## The covering stack — one walk, on the wearer

`AttiredMixin` (the covering half split off `Slotted` —
[slot.md](./slot.md)) answers about its own slots. ⚠ **There is no
covering-stack Api and there must not be**: a covering read is one host
answering about its own slots, which is none of the four mandates
`check-object-verbs` allows.

| method | answers |
|---|---|
| `wornStack()` | everything worn, outermost-first |
| `coveringAt(part, {includeHeld})` | the covering over one body part, outermost-first |
| `outermostAt(part)` | which layer takes a deposit |
| `insulationAt(part)` · `bodyInsulation()` | clo over a part · surface-weighted over the body |
| `windproofing()` | how well the outermost layer breaks a wind |
| `concealmentOffset()` · `attentionFactor()` | the two derived social/arcane reads |
| `wouldLayerViolate(candidate)` | the ladder refusal |

⭐⭐ **Three logic singletons hand-rolled the same outside-in walk** —
the trauma covering walk, the struck-site armor stack, and the
conduction walk — and all three now call `coveringAt`. Each already
holds the host, so the call **drops** a parameter rather than adding an
Api hop.

⚠ The shared method returns the **occupants** and leaves the narrowing
to each caller, because they want different things: the conduction walk
cares about a rubber sole's conductivity and not whether it declares a
form. Requiring `Constructed` in the shared walk would have silently
changed it.

**The ordering rule, one comparator, one place:** *form sets the band;
wear-order breaks ties inside a band.* Bands come from
`Construction.getLayerDepth()` (padded 0 · quilted 1 · hide 2 · mail 3 ·
plate 4, and a fabric's `layerBand` on the same ladder); anything with
no covering form sorts innermost. Wear order is slot insertion order,
and the persistence spine re-wears through `occupyAll` in the captured
order — **durable with no new field**.

⚠ `WearController` refuses only the **inversion** (a shirt over plate,
`layer-order` note). Shirt-vs-coat is the player's call and its
consequence is being cold.

⚠⚠ **Covering slots need `capacity` > 1 and did not have it.** Every
wear slot took the default 1, so a body held exactly one torso garment —
the shipped gambeson and hauberk could never be worn together, and the
entire outside-in model had nothing to walk. The biped's and quadruped's
covering slots carry `capacity: 4`. A cap rather than unbounded, because
"wear forty shirts" would otherwise be free insulation: **the ladder
decides the order, the capacity decides the depth.**

---

## Insulation — derived, per part, and wet

`clo` **derives and is never authored**; the thermal sum is
**surface-weighted per body part**, not body-wide. Both were the same
defect: a number that should have come from physics was a flat sum over
an authored field, and a body-wide sum *cannot* teach that bare
extremities cost you.

The arithmetic, the wet model, the organism carve-out on wet mass, and
the windproofing term: [thermal.md](./thermal.md) § *Worn insulation*.

---

### ⭐ Sleeves cover the arms (cast-in-winter W3)

The arms are about 15 % of the skin, and until 2026-11-29 the biped plan
had no slot covering them: every sleeve was decoration. The plan has an
`arms` slot now (`covers: [body.arm.left, body.arm.right]`), and a sleeved
garment claims `[torso, arms]` in one atomic multi-slot claim. The shirt,
jumper, jackets, blazer, hoodie, white coat, greatcoat, tailored shirt and
coat, hauberk, gambeson and diving dress were re-claimed. Since a
garment's clo is its mass spread over the skin it covers, the sleeve
does not add wool; it adds coverage, and the still air a covering traps
(`textiles.clo.enclosedAir`) over the arms' share.

The winter pieces a 1900 town had and the catalogue did not: a **wool
cap**, a **scarf** (it claims `head`: the plan has no neck part), **wool
socks**, **mittens**, an **oilskin** (`[torso, arms, legs]`, the shipped
oilskin material — a shell, not warmth), a **work shirt** and a **work
jacket** (woven wool, sleeved). Each is a material and a form; nothing
authors a clo.

### ⭐ The garment kinds — a row extends what it covers (thing-rows)

What a garment covers is its family's, not its own: the commons
(`generic-objects`, `/stuff/thing/<kind>`) holds abstract `Garment` kinds
that state only the biped `slotClaims`, and a garment row `extends:` the
one that is true of it — `top` `[torso, arms]` · `vest` `[torso]` ·
`long-coat` `[torso, arms, legs]` · `legwear` `[legs]` · `footwear`
`[feet]` · `handwear` `[hands]` · `headwear` `[head]` · `apron`
`[torso, legs]` · `belt` `[waist]` (the waist only: the diving weight belt
extends it and is ballast, not a strap you hang things from). The `Pack`
kind `pack` states `[back]` and `placements: [from]`. A row restating its
kind's claim fails `lint:row-repeats` naming the kind. Rows a kind names
but that do not extend it, because extending would change them: the scarf
(it claims `head`), the diving dress (not a coat), breastplates and the
nightshirt, the lanyard. The fabric (`constructionForm: woven`, `knit`,
`hide`) still repeats across kinds: single inheritance chose the slot.

## Fit — two numbers and one stamp, and the lineage seam

```
statureM   = species.getStature()
girthIndex = √(massKg / statureM)
```

⭐ `massKg` is `Creature.getMass()`, which already reflects composition —
**that is the lineage seam and it is one line.** The stamp is three
scalars (`cutToBodyPlan` / `cutToStature` / `cutToGirth`), and an absent
stamp means **stock**, resolving to the plan's average body, so all
fifteen shipped rows read as ill-fitting hand-me-downs with no content
edit. Consequences, the wrong-body refusal, the distance refusal,
sizes, shoes and socks: [embodiment.md](./embodiment.md) § *Fit*.

⭐ **Stretch** (rubber build). A garment gives round the body by
`stretchAllowance() = elasticity × textiles.fit.stretchWornFraction (0.04)
× the fabric row's stretch` — the `waist` detail's material when one is
set, else the garment's. The allowance takes up the **girth** term of the
misfit both ways (tight or loose), so it lowers the refusal distance too;
stature is untouched, so a tall body is still short in the leg. A fabric
row's `stretch` is absent = 1, felted 0 (matted solid), knit 1.45. Rubber
gives 0.2 of girth, knitted wool 0.017, linen nothing to notice: the
elastic-waisted stock trousers (`trade-rubber`) serve a band of bodies a
plain stock pair is tight on. ⭐ `wear` says *"It is tight on you."* /
*"It hangs loose on you."* past 0.05 — the misfit already cost burden,
seam wear and warmth, and nothing said so.

⚠⚠ **`seamAllowance` is the stamp's twin and lives beside it on
`WearableMixin`** — both are *what the cutting did to this cloth*, and
both must survive `cut` → `sew` → `alter`. It briefly lived on the
tailoring pack's `CutPieces` alone, which meant `sew` wrote it through
an optional call onto a kernel `Garment` that had no such method: the
cloth folded in at `cut` vanished silently, and `alter` refused to let
out **every garment in the game** with *"was cut close. There is nothing
folded in the seams"* — a sentence that was never true of any of them.

⭐ **The unit test passed throughout**, because it exercised `CutPieces`
in isolation and the break was in the chain. The assertion that catches
it is that *both ends carry the field*, which is only true while it
lives on the shared mixin.

---

## Dye, wash and fade

⭐ **The sun law lives on `DyedMixin`** (decomposition, 2026-11-28):
`sunDose(dayHours)` is one airing's dose and `sunBleachDose(dayHours)` the
dye's over any span — `Garment.reconcileAiring` and a row's decay
`history:` both read it, so a dyed thing fades by ONE law. A fiber has no
fade rate of its own; an authored `fade` band is a bleach dose
([decay.md](./decay.md)).

`DyedMixin` (`lib/material/Dyed.ts`) stores the **application stack** —
`[{dyestuff, mordant, strength, transmitR/G/B}]` — and a `fastness`,
never a colour word. Overdyeing is arithmetic, fading is desaturation,
and authors author dyes rather than colours. ⭐ A **dyestuff** is a
`dyestuff` document of `trade-dyeing`'s (`content/dyestuffs/<word>.yaml`,
at `/trade/dyeing/dyestuffs/<word>` — woad, weld, madder, kermes): its
`material`, its `chemistry` and a shade per mordant. It is found by its
material — the kind's derived card key `material`, read by the dye act
through the pack's own `DyestuffCatalogue.forMaterial` (async;
`DyeBath.dyestuff()` likewise) — never by a field on the kernel's
`Material` (load-on-use round two). It rides `ColorTag`, the
seam `lib/perception/Light.ts` already reserved.

### ⭐⭐ The colour is SUBTRACTIVE, and that is why it is not RGB

`lib/perception/Colour.ts` is the arithmetic. A colour is stored as
**transmittance** per channel — a yellow dye is a thing that absorbs
blue — and a stack **multiplies**, which is what layered filters do.

⚠⚠ **RGB gets the one case wrong that the model exists for.** RGB is
additive: blue over yellow added is white, multiplied as bytes is
black, and neither is green. Transmittance gives green, which is how
green was actually made. RGB appears only at the edge, as `toHex()`.

| | transmits | |
|---|---|---|
| weld + alum | `0.88, 0.78, 0.14` | passes red+green, eats blue |
| woad (vat) | `0.12, 0.40, 0.75` | passes blue, eats red |
| **product** | `0.42, 0.52, 0.26` | **a green no row contains** |

⭐ **`strength` is the lerp toward undyed**, so fading is desaturation
for free and cloth walks continuously back toward the fibre instead of
falling off the `legibleAt` cliff. Strength 0 is the identity — which
is exactly why the mordant's zero-strength marker can sit on the stack
without colouring anything, and why the triple is **optional**: a
mordant is genuinely colourless, and an entry without one contributes
nothing rather than multiplying toward black.

⭐⭐ **Measured, and better than the claim.** Weld over a *shallow* vat
is olive; green needs a vat built up over many dips. That is how
Lincoln green was actually made, and no lookup table could have
produced it — a table would have had to author "olive" and "green" as
two outcomes and pick one at authoring time. `Colour.test.ts` pins it.

⚠ **Four independent entries per dye, not one hue under a per-mordant
filter.** The metal ion is part of the chromophore, so alum-madder (a
clear red lake) and iron-madder (a purple-brown one) are different
pigments. "Iron saddens everything" would be tidier and false.

⭐⭐ **Dyeing is TWO chemistries, and the fibre is the third axis.**
Madder and weld are *mordant* dyes — the metal decides the colour family
and the bath **exhausts** dip by dip; woad is a *vat* dye — no mordant
(alum offered to it is wasted), and the bath **builds**. What ships is
two mordant dyes × four mordants (alum · iron · tannin · none) plus woad
as the deliberate exception — eight outcomes plus one, not the false
twelve a uniform grid would teach, and `two-chemistries.test.ts` pins
it. The fibre participates through a load-bearing `cellulose` tag:
cellulose will not hold a metal ion on its own, so linen wants a tannin
bath first and a metal mordant laid straight on it comes up thin — which
is why linen was worn undyed and wool was the coloured cloth. Wool
(protein) takes alum directly and arrives with ranching. The full
account is `packages/content/trade-dyeing/README.md`.

⭐ **The mordant is the bath's MATERIAL, and a dose is spent** (controller-
liquidity W11, C9). `mordant <cloth> [in <bath>]` reads the mordant off the
bulk vessel it names (or the first one in reach holding a mordant) and
draws one dose from it; there is no `with alum` word any more — it bound
nothing and cost nothing. The bath is a value object (`DyeBath`), not a
host class: any bulk vessel can hold one. Scutch, spin and weave each answer
one plan on `TextileWork(actor, instrument)` — the good is minted before
its inputs are consumed (C29), and yarn is whatever has a count (C23, so
hemp yarn weaves).

**`jute`** is in the fibre vocabulary (`base-library/…/material/textile/jute.yaml`)
— hessian is jute, and the sack rows in `trade-cooking` and `trade-bottling`
name it (graduated from the bulkable slate, 2026-09).

⚠ **The base is neutral white today.** The honest base is the fibre's
own colour — unbleached linen is fawn, wool cream to brown — which is
what makes *"linen was worn undyed and wool was the coloured cloth"*
true rather than asserted. That needs a colour on `Material` rows and
is the obvious next step, deliberately not stapled to this build.

### The word, the tint, and the dark

The palette in `Colour.ts` is **nearest-neighbour naming only** — the
arithmetic already happened. It is deliberately muted *and* carries a
**pale band** (`pale blue`, `sage`, `straw`, `oatmeal`), which is
load-bearing: a bath tops out around strength 0.8 and a vat builds from
0.35, so most real cloth lands light, and a palette of saturated words
only would answer "grey" for a perfectly good pale blue.

⭐ On the wire it is `<color value="…">` — the seam that already
existed, whose grammar says *"a thing's color is a real property of
what's perceived"* and **never a raw hex**. The client collapses the
words onto the theme's eight tints. That is not a loss: the sentence
already said the colour, so the tint is emphasis and never the channel.

⚠⚠ **`DYE_COLOR_TAGS` lives in `@saxonberg/types` because the two ends
must not drift.** An unlisted token falls through to `neutral`
*silently* in `MmlRenderer`, so a word added server-side and forgotten
client-side would render a whole textile economy grey with nothing
raised. Both ends assert against that array.

⚠ **The colour line is gated on light**, reusing
`PerceptionApi.canMakeOutMarks` rather than inventing a lux cutoff —
*"knowing that a scroll is there and being able to read it are
different questions"*, and colour is the same question. In the dark it
says **"too dim to tell"** rather than nothing, because an absent line
reads as *undyed*, which is a different fact and the wrong one.

`wash <garment>` takes the launder branch (`wash`'s target already
required `CraftedMixin` and a `Garment` composes it — no arg change, no
new verb). Each wash strips colour in proportion to `1 − fastness`, so
an **un-mordanted piece washes straight out on the first launder** and a
well-mordanted one survives many. ⭐ Hue comes from the dyestuff;
**durability comes from the craft** — which is why competence in dyeing
buys fastness and repeatability and never a brighter colour.

⚠⚠ `CraftVessel.soiled` is a **different concept sharing a word** — *is
this vessel claimable for a fill*, binary by necessity, owned by
crafting. The two are not folded together and a test says so.

---

## ⭐ The soiling seam — a METHOD, not a signal

Textiles owns the **layering model**, so it answers *which layer takes
the stain*: `wearer.outermostAt(partKey)`. That is the whole seam, and
the covering stack needed the method anyway.

⭐ **Lit by the cleanliness build (2026-10-17).** The gauge, its bands and
the deposits are `SoilableMixin`'s now — see
[cleanliness.md](./cleanliness.md). Textiles still answers *which layer
takes the stain* (`outermostAt`); the act names the dirt and the wearer
lands it there. What WASHING does to cloth is the garment's override of
the wash: boiling felts wool (and shrinks the cut), hot water shrinks a
fibre, a corrosive cleanser eats the fibre its material names, an unfast
dye bleeds onto everything in the same water, the sun fades and yellows,
and a washed garment comes out wet.

⚠⚠ **And no `soil.*` event either.** The plan proposed one; it was wrong
three times over. Room-condition's *"attributed events"* are **ledger
records** while `EventApi` is a **broadcast bus**, so an emit would not
feed the log it was meant to. Nothing in this build soils anything, so
it would have **zero emitters**. And zero listeners, by design. A
soiling deposit has an actor, a target garment and a body part — **a
local interaction is a call, not a broadcast.**

⚠ Dirt is **act-deposited and freezes in absence**: a coat in a wardrobe
does not get dirty. Soiling is not time-integrated, and there is no
clock stamp anywhere in this build.

⭐ **The apron is lit:** butchery bloodies and greases the apron, not the
shirt under it (cleanliness D6).

---

## The presentation — the card enumerates, the prose summarizes

Two resolutions of one subject, not two subjects. Prose that enumerates
is just a worse card.

- **`worn`** is a distinct `DETAIL_FIELDS` projection and a **partition**
  of `contents` — the body half against the pack half. See
  [card-surface.md](./card-surface.md).
- ⭐ **Conspicuity reads SATURATION, not strength.** The comment always
  claimed *"a bright saturated one is loud"*, and reading strength could
  not tell a pale blue from a deep red at the same dip. The folded mix
  can, so a shallow vat is quiet and a madder red is not — the third
  claim the colour model turned from prose into behaviour.
- **The impression line** is a `markupAugmenter` on `AttiredMixin`: a
  one-sentence gestalt that **names no individual garment**, folded over
  whatever facts resolve, with phrasing **seeded rather than drawn**.
- **The authored half stays authored** — bearing, manner, the scar live
  on `PersonaMixin`'s claimed layer, untouched.
- **Getting dressed is one command**: `outfit wear <name>` — the
  `outfit` verb (save · wear · list). It shipped as `wear set`, moved
  under `equip` when that landed, and became its own verb in
  controller-liquidity W16 (a command is never deeper than `verb
  subcommand target`) — see
  equip-slate.md *(slate retired 2026-09-06 — fully absorbed)* and
  [slot.md](./slot.md).

---

## The social and arcane seams

- **Concealment**: `getConcealment()` derives from the authored base plus
  the worn covering, and the scale gains `conspicuous` below `obvious`.
  ⚠ `perceives` saturates below `obvious`; the band earns its keep in
  `hideLevelFor`'s floor. See [concealment.md](./concealment.md).
- **The hood/veil interlock**: `attentionFactor()` multiplies a held
  binding's standby draw, so a **mundane** hood makes an **arcane** veil
  cheaper to hold. ⚠⚠ Faculty is capacity, never access. See
  [magic-items.md](./magic-items.md).
- ⚠ **No engine gauge from dress to regard.** *Engine measures; subject
  values.* NPC reaction to dress lives in a **brain**, in a pack.

---

## What this build deliberately does not ship

- ~~**`SoilableMixin`, its bands and its event**~~ — ✅ shipped by the
  cleanliness build ([cleanliness.md](./cleanliness.md)).
- **Leatherwork and tanning** — nothing produces hide, so a tannery now
  would tan imports. Waits on ranching or a butchery faucet.
- **Wool and everything on its left edge** (`shear`, scouring) — waits on
  ranching. ⭐ The launch story is *flax gives you woven cloth; wool
  gives you everything else* — felt, fulling, knitting, saturated
  colour — which makes wool's arrival a real event rather than a second
  row.
- **`full`** — fulling works because wool scales interlock; **linen
  cannot be fulled**, and the same scales are why plant fibres do not
  felt at all. The `felted` fabric row ships **unreachable** (the
  `chalcopyrite` precedent) so the vocabulary is honest rather than a
  promise in prose.
- **Cotton and silk** — ⚠ this line used to call them *"a second
  cellulose fibre … no new lesson"*, which was wrong for silk: silk is a
  **protein** fibre (it takes alum directly, as `trade-dyeing` already
  reads) and the richest lesson in the vertical. Silk →
  [silk-slate](../slates/trades/silk-slate.md); cotton is its own slate,
  later.
- **Synthetics, mills, mass production** — trades ship medieval and
  advance by exercised disciplines. ⚠⚠ **Do not add a `kevlar`
  construction form**: material scales the resist magnitude, so a
  high-performance textile is a `woven` fabric of a tough material.
- **Terrain-matched camouflage** and the viewer-side detection equipment
  term — the search slate's.
- **Hair dye** — lineage must ship appearance substrate first.
- **Individual body variance within a species** — lineage phase 2, and
  it feeds an existing seam.
- ~~**A laundry vocation.**~~ ✅ Shipped by the cleanliness build: the
  laundress at the lavoir (`order wash`, washing at HER band —
  `Garment.launderBy` / `WashPolicy`), the house's cover when she ruins it.
  See [cleanliness.md](./cleanliness.md).
- **An adults-only seam.** Signal-only garments — lingerie: next to the
  skin, ~zero on every protective channel — are a real point in the
  purpose space, and the model needs them to be complete: not everything
  you wear is *for* something physical. What would be adults-only is
  **depiction**, not the point's existence. A pack is already a unit of
  review, opt-in via `SAXONBERG_PACKS`, so the base chain authors the
  full spectrum of purpose, authors nothing that needs gating, and adds
  no seam that already exists.

---

## The chain, as it ships

```
        ┌─ trade-farming ─┐   ┌──── trade-textiles ────┐   ┌ trade-tailoring ┐
seed ─▶ plant ─▶ SHEAF ─▶ pit ─▶ line ─▶ yarn ─▶ BOLT ─▶ pieces ─▶ GARMENT
        (flax)          (ret)  scutch   spin   weave     cut       sew
                          │                      │                  ▲
                          └─ over-ret ▶ ruined    └── green ▶ bleached│
                                                                     │
        ┌──── trade-dyeing ────┐                                     │
        madder · weld · woad ─▶ mordant ─▶ dye ──────────────────────┘
```

**Three packs, four stages, eight verbs** — `scutch` `spin` `weave` ·
`mordant` `dye` · `cut` `sew` `alter` — plus `measure figure` and the
saved-set stanza, both **stanzas on shipped views**, so the chain itself
adds those eight and no more. (`equip` / `unequip` shipped on the same
branch and are not the chain's: they are the dressing surface, and the
slate for them is equip-slate.md *(slate retired 2026-09-06 — fully absorbed)*.)

⭐ **A verb exists where a decision exists.** The real process has
eleven-ish steps and eleven verbs would be a mill simulator. Break,
scutch and hackle are three motions with one decision between them —
*remove more woody matter, lose some staple length* — so they fold into
`scutch`; retting and bleaching each have a decision (when to pull it)
that a clock already carries, so they spend no verb at all. The test
for a new verb in this chain is a new decision, never a new motion.

⭐ **Grade is staple length, and there is no staple field.** The band
the harvest stamped off the plant's worst stretch rides `Crafted`
through line → yarn → bolt by the shipped weakest-link rule, and that
band *is* the staple length — a second number saying the same thing
would drift from the first (`trade-textiles/src/thing/TextileStock.ts`).
`scutch` trades purity against it, and no amount of skill lengthens a
staple. `yarnCount` is the one number only yarn carries, because the
count is `spin`'s whole decision.

⭐ **Dyeing is a textiles trade with a second customer waiting**
(graduated from the cosmetics slate, 2026-09). Dye is not a cosmetics
input — it is a *textiles* input, and cosmetics is a second customer of
the same chain: cloth is dyed, hair is dyed, leather is dyed. So there is
no cosmetics industry and there will not be one; hair dye is the dye
chain's next customer once lineage ships an appearance substrate, and
leather's once something produces hide. *A trade pack is complete when
its output has a consumer* — `trade-dyeing` had cloth on the day it
shipped and two more demands queued behind it, which is the strongest
form of that test.

⚠ The fitting stanza is `measure figure`, and it shipped for a day as
`measure customer`. Every other stanza on that view names the CHANNEL
being read (`light`, `density`, `strike`, `dip`); `customer` named the
subject's SOCIAL ROLE, which is the wrong axis — and a role that is not
even true off the shop floor, since a quartermaster measuring recruits
or a parent measuring a child is the same act with no customer in it.
⭐ The subject now **defaults to yourself**, which makes the un-shopped
case the default one. ⚠⚠ And the header's claim that *"the attendant
lease IS the consent"* was **prose over an empty check** — nothing ever
read a lease. The real gates are an organism and a `MeasureBook` in
reach, and the doc now says so. The honest consent model, when somebody
builds it, is that **the tape is the instrument and the instrument is
what needs the permission** — `measure strike` already needs a
surveyor's compass, and by eye you would get a rough figure at worse
resolution. That is a slate, not a rename.

### ⭐⭐ The tooling: every verb has two rungs, and the instrument affords it

| verb | rung 0 — portable, bad | rung 1 — fixed, good |
|---|---|---|
| `scutch` | scutching board | — |
| `spin` | drop-spindle | spinning-wheel (rate 3, fine) |
| `weave` | hand-loom | broad-loom |
| `dye` | household-vat | dye-vat · woad-vat |
| `cut` | **shears** (rate 1, coarse) | cutting-table (rate 2, fine) |
| `sew` · `alter` | **needle-case** (rate 1, coarse) | the store's sewing-machine (rate 3, fine) |

⚠⚠ **Tailoring shipped without any of this and had to be corrected.**
All three of its verbs were declared on `CuttingTable` — a room fixture
— against `crafting.md`'s own rule that *"the working verbs are
instrument-conferred… on the class of the thing that performs the act"*.
So `cut` was impossible outside a shop, there was no rung zero at all,
and `sew` was afforded by furniture while its capability lived in a kit
the affordance never mentioned. See
[crafting.md](./crafting.md) § *Split by what performs the act*.

⭐ **The pattern is in the kit, and a pattern is a recipe.** A `SewingTool`
row lists `patterns:` (recipe paths); one that lists none, and any other kit
that mends, has the cloth four (`shirt` · `trousers` · `coat` · `apron`). `sew
--pattern <word>` names one by its recipe's first keyword among the kits to
hand, the best kit that holds it paces the work, and the recipe's slot says
what stuff it is cut from. A cobbler's last holds `shoes` and `boots`, cut from
leather; a glover's kit would be rows. The cloth recipes name no discipline,
so a sewn garment is mended by any hand.

⭐ **A hide is cut as cloth is.** The shears plan a tanned `Hide` too, by
weight (half a kilogram a unit); what is left of it is still a hide, and a
green one is not cut. So the hide chain reaches a shoe: skin, pit, `cut hide
--for <someone>`, `sew --pattern shoes`. The pieces carry the foot as they
carry the figure, and a pair sewn from them is that person's and no size.

⭐ **What the bench sells is cloth, not permission.** Shears cut the
same shirt anywhere; `cut` charges **one extra unit of cloth** for a
`coarse` instrument, and the table's `control: fine` buys it back. A
cloth cost rather than a time cost on purpose — a bolt is capital
(~20 unskilled days), `cut`'s whole tight/generous axis is already
denominated in cloth, and charging minutes would have made the bench a
convenience instead of an investment.

---

⭐ **Preparation and finishing ship with ZERO verbs.**
`MaturingMixin` runs the retting pit's clock and the bleaching green
is the same shape applied to weather. What you do is judge the moment.

### ⚠ The two stage names that are not stage names

| stage | flax's instance | wool's instance |
|---|---|---|
| `prepare` | **retting** | scouring |
| `finish` | **bleaching** | fulling |

Nothing in `trade-textiles` treats "retting" or "fulling" as the name of
a stage. Wool scours, cotton gins, silk reels, a synthetic extrudes —
each arrives later as its own `MaturationProfile` over its own material,
and the pack does not change.

### ⭐ Three seams cut so the ladder stays open

1. **The stage is `prepare`, not `ret`** (above).
2. **The chain begins at *fibre-exists-as-a-material***. `scutch` and
   `spin` gate on a MATERIAL tag, never on the flax row; `dye` takes a
   dyestuff material, never a crop. ⭐ That second one is the seam
   **Perkin walks through** — mauveine (1856) destroyed madder and
   indigo agriculture in a generation, and for a synthetic ever to plug
   in, the entry point has to be the material.
3. **The bottleneck assertion is scoped to the shipped tech level**, in
   the bench's own name.

⚠⚠ **Do not add a `kevlar` construction form.** `MaterialLogic` scales
the resist *magnitude* by the material while `responseFor()` supplies
only the *shape*, so a high-performance textile is a `woven` fabric of a
tough material. That is `response = f(mechanism, material,
construction)` doing its job.

## ⭐⭐ Throughput at bed scale — the measured finding

`mill-throughput.bench.test.ts` reads the shipped dials and measures one
bolt:

| | by hand | with the wheel |
|---|---|---|
| scutch | 0.33 h | 0.33 h |
| **spin** | **3 h** | **1 h** |
| weave | 0.5 h | 0.5 h |
| spin : weave | **6×** | **2×** |

Six is dead centre of the historical band — five to ten spinners kept
one hand-loom weaver supplied.

⚠⚠ **The wheel closes the gap threefold and does NOT flip it**, and the
plan expected otherwise. At any honest ratio it cannot: three does not
clear six. ⭐ **That is the history.** The wheel did not solve the
spinning shortage; the machine that did was the **jenny**, at eight
spindles — and eight is the first thing that clears a gap of six.
Fitting the durations until a wheel flipped it would have deleted the
most famous fact about this trade to satisfy a sentence. The bench
asserts what is measurable, pins the ratio inside the historical band,
and prints the rate that would flip it.

⭐ **And the bed-scale worry did not fire.** One Hinkley bed yields
~12 bolts per game-year (a stock shirt is ~1 bolt-unit), so the ratio is
feelable at smallholder throughput. The anticipated "document the
shortfall instead" outcome was not needed — the number is printed either
way, which is what made it answerable rather than arguable.

⚠ Retting is reported separately: ~14 game-days **elapsed**, zero
attended. **A wait is not labour**, and folding it in would make
preparation look like the bottleneck when it is the one step you can
walk away from.

## The three businesses

| | shape | wage |
|---|---|---|
| the Wharfside **mill** | produces + **consigns** — no counter | spinner **3** · weaver **5** |
| the Wharfside **dyehouse** | walk-in service, `discipline: line` | dyer **5** |
| the **tailor's shop** | by appointment, `discipline: appointment` | tailor **6** |

⭐ The mill does not retail. It consigns through the shipped `consigns`
brain, so cloth reaches players in the Terminus general store where they
already shop — less new content, and the good is where the buyer is.

⚠⚠ **Read the wage column: the bottleneck job is the worst-paid one.**
That is the uncomfortable historical fact, and precisely *why*
mechanising spinning was both so profitable and so socially disruptive.
**Do not "fix" it upward for fairness** — the wage table teaches the
same lesson as the bench and the price ladder, from a third independent
direction, and flattening it deletes the lesson rather than the
injustice.

### Prices, derived from wages rather than picked

`wageRate` is minor units per game-hour; an 8-hour unskilled day is 24.

| | minor |
|---|---|
| `measure` | **free** — the loss-leader that fills the book |
| alteration | 20 |
| stock shirt / trousers | 50 / 60 |
| stock coat | 200 |
| bespoke shirt / coat | 120 / 500 |
| plain linen, per unit | 40 |

A spinner on 3/hr earns 24 a day, so a stock coat is **~8 days of her
own labour** and a bespoke one is a month. ⭐ **A bolt is capital**
(~480 minor ≈ 20 unskilled days ≈ 4 coats), which is what makes `cut`'s
waste decision bite. ⚠⚠ **The numbers move together or not at all.**

### ⭐ Why the shape is buyer-side

*(Graduated from the textiles slate's Decision 12, 2026-09.)* The
closest real analogue is FFXIV's glamour market, where a minority of
crafters supplies nearly everyone — expect **overwhelmingly buy, not
make**, and that is good: if everyone made their own clothes there would
be no tailor and no livelihood. The businesses above are sized for that
majority (the mill consigns to where the buyer already shops; `measure`
is free), and a buyer's real want is to **change their look without
re-buying** — which is why **dyeing, not tailoring, is the customization
market's core loop**. You buy a garment rarely and recolour it often, so
`dye` is the highest-frequency player-facing verb in the chain and the
wash/fade loop is a retention mechanic rather than an attrition one.
Hence the household pot as rung zero (`DyeVat.ts`): **evenness is what
the dyehouse sells**; you go to a tailor to be measured but recolour
your own coat at home, and that asymmetry — dyeing the domestic trade,
tailoring the professional one — is what makes "recolour often" often.

⚠ What the market may NOT be is a mint. A Fortnite skin is created from
nothing and sold; this economy is conserved, and importing that model
would punch a faucet through the middle of the chain. The appeal
transfers anyway, and improves — a skin is desirable for scarcity plus
provenance, and here both are real (the chain; the maker's mark on
`CraftedMixin` and `authoring_events`). *A garment here can mean more
than a skin, because somebody actually made it.*

## ⭐ Siting — the textile chain IS the nuisance-trade chain

Retting ponds stank badly enough to be banned upstream of towns;
dyehouses stank (urine was the classic woad vat); the tannery is Stage
C's and stank worst. That is a coherent industrial identity rather than
three coincidences, and it is what makes these read as **industry**
rather than as crafting stations.

So the mill and the dyehouse sit at Wharfside by the water, and the
tailor's shop sits off Mayfield Row where there are customers and good
light. **The answer differs at each end of the same chain**, which is
what a siting decision is.

## Magic — the craft wins on permanence

All three trades land on one shape, which is the sign the doctrine is
doing work rather than being recited.

⭐⭐ **Textiles is the trade where magic is LEAST useful, and that is
the lesson.** The bottleneck is spinning (the bench above), and spinning
is neither an energy problem nor a chemistry problem — it is fine
repetitive motor work over hours, and there is no grid cell for *twist
fibre consistently all afternoon*. So the one step where a mage would be
worth most is the one step magic cannot touch: **magic does not
shortcut the bottleneck; capital does** — the wheel, then the jenny.
Kell's Partition puts a mage in a mill in the same category as the
spinning wheel — a labour-saving device with a running bill, used on the
*once* steps (bring the vat up) and never the *held* ones (a furnace
wins). A design that let a mage spin would delete the
industrial-revolution lesson the ratio teaches.

- **Textiles**: `create·light` over a bleaching green is the obvious
  shortcut, and the refusal is physical rather than fiat — *bleaching is
  photochemistry; a glowlight is illumination*. It teaches
  light-as-energy vs light-as-seeing.
- **Dyeing** is where magic genuinely endangers a trade, and Kell's
  answer beats a refusal: **a magically-fixed colour is a binding**, so
  it fades when the charge runs out. ⭐⭐ *Magic gives you a brilliant
  colour that does not last; the craft gives you a modest one that
  does.* A player should take that bargain once and regret it — and it
  lands exactly on the muted palette.
- **Tailoring**: `alter`'s ceiling is the seam allowance **because
  matter is conserved**. A spell cannot conjure cloth, so magic might
  alter faster and never further. It needed no code.

⚠ Any later proposal that lets a working beat a craft *durably* is
contradicting Kell, not extending it.

---

## Cross-references

[materials-response.md](./materials-response.md) ·
[thermal.md](./thermal.md) · [embodiment.md](./embodiment.md) ·
[slot.md](./slot.md) · [card-surface.md](./card-surface.md) ·
[mql-subscription.md](./mql-subscription.md) ·
[concealment.md](./concealment.md) · [stealth.md](./stealth.md) ·
[magic-items.md](./magic-items.md) · [crafting.md](./crafting.md) ·
[race.md](./race.md) · [encumbrance.md](./encumbrance.md) ·
[maturation.md](./maturation.md) ·
[content-packs.md](./content-packs.md)

## The fibre carries through, and cloth is finished in the piece (silk build, 2026-10-18)

- ⭐ **`spin` and `weave` keep the input's MATERIAL and stamp the maker.**
  Until the silk build they cloned their fixed rows (linen) and set only a
  count and a band, so spun wool was *a skein of linen yarn*. Now the yarn
  and the bolt take the fibre, answer to its name, and derive their short
  description from it (*skein of wool yarn*, *bolt of raw silk*); line,
  tow and a reeled skein (`yarnCount` 0) keep their authored words.
- ⭐ **`FinishingMixin`** (`trade-textiles/src/lib/Finishing.ts`) on
  `ClothBolt` (which is now `Thermal` too): a bolt is finished by a
  `MaturationProfile` matched on its material tag, integrated over its own
  temperature — raw silk degums in a **copper** (`thing/ScouringCopper.ts`, 12 L,
  its contents read capped at the boil) through the kernel's immersion
  rung ([thermal.md](./thermal.md)), and comes out silk, ×0.75. The
  recorded next consumers: a garment, wool scouring, piece-bleaching.
- Dyeing pays the bond penalty in **depth** as well as fastness, and gum
  is a penalty for both chemistries ([sericulture.md](./sericulture.md)).
- Silk is no longer a non-goal here: it is its own trade
  ([sericulture.md](./sericulture.md)); cotton remains one.

## Hemp (cordage, 2026-10-30)

Hemp rides the chain as flax does: a hemp sheaf (`trade-farming`) rets on
its own profile (`retting-hemp`, product hemp, turned rotted hemp — its
own input category so the flax profile never also matches), scutches into
**hemp line** and tow, and spins. ⭐ `TextileStock.adoptFibre(material)`
(spin's `carryFibre`, folded into the class) carries the retted fiber onto
what scutch and spin mint: its material, its name among the keywords, and
— when it is not the row's own fiber — its name in the words (*hank of hemp
line*, `fibreWord`). The straw refusal reads `fibre-stock`, so either straw
is told to go to the pit. Rope yarn is the cordage pack's.

## History

- **2026-11-11 — load-on-use round two (MR !575).** Fabrics and dyestuffs
  became documents: the five fabric rows moved to `content/fabrics/` (the
  kernel's three into the platform pack) and the 20 garment rows that
  named a fabric word now cite its path; `Construction`'s fabric registry
  (`registerFabric`, the `FABRICS` map) and the `Fabric` Idea went; the
  four dyestuffs moved to `trade-dyeing`'s `content/dyestuffs/`, found by
  their material card (§ The covering vocabulary, § Dye, wash and fade).
