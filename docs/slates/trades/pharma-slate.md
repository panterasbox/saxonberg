# Pharma slate — the game's first credence good

> **Status: UNBUILT** — direction set 2026-08-02; nothing built.
> **Left:** the actives/pharmacopoeia content · `neutralizedBy` + `rinse
> [with <substance>]` (the first row of the pharmacopoeia) · extraction as
> a process · glass vessels · the assay instrument · the apothecary +
> assayer vocations · the wild→cultivated quota (the first commons) · the
> illicit branch · disposal · the batch/recall record · the manufactory
> variant · in-world statistics over the record (Q5)
> **Size:** a build

> ⭐ **Latitude (user, 2026-09-24): fictional remedies to nonfictional
> maladies are in bounds.** Real pharma is a weird, R&D-heavy industry with a
> strange R&D↔manufacturing split; do NOT import that complexity for
> authenticity. Invent Saxonberg-native species, actives and chains freely
> where it improves the player experience along the lenses — the credence-good
> *mechanism* (you can't tell if it works → assay/trust) is what must stay
> honest, not the chemistry. See the clinical-medicine build, which seeds a
> thin drug slice ahead of this one.

**Captured 2026-08-02**, out of the physiology slate's care economy. The
prompt was *"pharma is a whole new industry and whenever we mint an
industry it cross-cuts systems"* — and it turns out to cross-cut in an
unusual direction.

> ⭐⭐⭐⭐⭐ **Every industry so far sells something you can EVALUATE. This
> one doesn't.**

Related: [physiology-slate](../engine/physiology-slate.md) (**substances, the
therapeutic window, the care economy**),
[discovery-slate](../engine/discovery-slate.md) (**the wild input**),
[farming-slate](./farming-slate.md) (cultivation),
[mining-slate](./mining-slate.md) (mineral inputs),
[insurance-slate](../society/insurance-slate.md) (actuarial thinking, spoilage
risk), [freight-slate](./freight-slate.md) (perishable + valuable cargo),
[journalism-slate](../society/journalism-slate.md) (who investigates the claim),
[inquiry-slate](../society/inquiry-slate.md) (publishing the evidence),
[corpo.md](../../subsystems/corpo.md) (**brands — their best use case**),
[provenance.md](../../subsystems/provenance.md) (**batches**),
[retail.md](../../subsystems/retail.md), [zoning-slate](../society/zoning-slate.md)
(disposal as nuisance), [sanitation-slate](./sanitation-slate.md).

---

## The thesis

> ⭐⭐⭐⭐⭐ **You cannot tell whether the medicine worked. You only know you
> got better.**

**Credence goods** are the economics category where quality cannot be
assessed **before purchase or after use** — medicine, car repair, legal
advice. They are where markets fail hardest, and they are **the reason
licensure, regulation, brands and professional reputation exist at all.**

| Kind | Assessable |
|---|---|
| **search good** | before buying — *a sword's weight* |
| **experience good** | after using — *a meal* |
| ⭐ **credence good** | **never** — *did the medicine work, or did you get better anyway?* |

### ⭐⭐⭐⭐⭐ And in this sim it is STRUCTURAL, not authored

**Because time is the free heal, everyone recovers eventually** (see
[physiology-slate](../engine/physiology-slate.md) § Part 7). So **a worthless
remedy and a real one are both followed by recovery.**

> **Snake oil is not a content decision. It is a viable business the
> physics permits.**

That is the placebo problem, arriving out of a floor we adopted for
humane reasons. **Nothing has to be written to make quackery possible.**

### ⭐⭐⭐⭐ Which makes pharma where the game teaches STATISTICS

The only defence against a credence good is **evidence at scale.**

> **One patient tells you nothing. A hundred tells you everything.**

**How medicine actually developed** — you need numbers to beat anecdote —
and the append-only records make it **computable in-world** rather than
asserted. It joins the actuarial thread ([insurance](../society/insurance-slate.md)),
the publishing thread ([inquiry](../society/inquiry-slate.md)) and the
investigative thread ([press](../society/journalism-slate.md)), **all pointed at the
same problem from different sides.**

---

## ⭐⭐⭐ It does not merely cross-cut systems — it creates demand for INSTITUTIONS

The reason to build this industry rather than another craft:

| Institution | Why pharma needs it |
|---|---|
| **licensure** | you cannot judge the practitioner either |
| **the record** | the only thing that beats anecdote |
| **brands** | the mark is the only assessable property |
| **the press** | somebody has to investigate the claim |
| **assay / ratings** | a paid substitute for judgement |
| **the courts** | for when the substitute fails |

**Every institutional mechanism this project has designed has a natural
first customer here.**

### ⭐⭐ Brands get their best use case

`BrandedMixin` and corpo marks exist but are thin. Here they are
load-bearing:

> **You cannot judge the pill, so you judge the maker.**

Precisely why pharmaceutical brands matter more than rope brands — **the
mark is the product's only assessable property.** A brand that is cheap
elsewhere becomes genuinely valuable, and **genuinely fragile.**

### ⭐⭐ Batches make RECALLS possible

Provenance ships (`authoring_events`, context-derived author). Applied to
production runs it yields **batch identity**, and therefore:

> **A bad batch, traceable to its maker, and the question of whether they
> admit it.**

A complete story with a moral choice in it, **generated by a data
structure we already have** — and it gives the accountability ledger a
**corporate-scale** case rather than only interpersonal ones.

---

## The supply chain

| Category | Source |
|---|---|
| **botanical** | herbs, barks, roots, fungi — **foraged or farmed** |
| **mineral** | salts, sulfur, zinc — ⭐ **lithium** |
| **animal** | fats, oils, beeswax |
| ⭐ **solvent** | **water, and ALCOHOL** |
| ⭐ **vessel** | **glass** |

⭐⭐⭐ **The last two are the ones nobody thinks about.** A tincture is an
**alcohol extraction**, so **the distiller is a pharma supplier** —
quietly connecting the drinks economy to medicine exactly as it connects
in reality. Glass is sand plus heat, i.e. **the furnace family that
already ships.**

> **The bottleneck usually is not the herb. It is the solvent and the
> container.**

### ⭐⭐⭐⭐ The closed-Material problem, resolved by the shipped architecture

**Real tension**: the Material library is a **curated closed set** and
recipe packs add **zero material rows** — but a pharmacopoeia needs
distinct actives.

> **The closed set is MATERIALS. The open set is TAGS.**

`Material.toxicity: ToxinTag[]`, `nutrientAmounts` as tag→mg, and
`ToxinBehavior` (absorption / clearance / potency / bands) authored **on
the Condition seed, not in a code table.**

> **A new drug is a new Condition seed plus a tag on an existing plant.**

**Zero new material rows**, the doctrine holds unmodified, and the
extension point is exactly where content should live.

### ⭐⭐⭐⭐⭐ The central drama: WILD → CULTIVATED

**Wild collection is cheap and finite.** A rare herb harvested faster than
it regrows is a textbook commons — and the standing doctrine already says
**common-pool → QUOTA.**

> **The wild herb is the game's first genuine commons.**

And the pressure resolves the way it did in reality:

> ⭐ **When wild supply cannot meet demand, somebody has to FARM it.**

**The actual history of nearly every medicinal plant**, a real economic
transition **players drive rather than are told about** — and usefully,
**farming needs to know nothing about medicine.** You grow a plant that
carries a tag. *(User, correctly: farming gets built the same way whether
herbs exist or not.)*

### Spoilage caps scale, and moves the hard problem

> **You cannot build inventory, so you cannot scale ahead of the market.**

Shelf life keeps production tracking demand — which stops the industry
running away, and means **distribution is the hard problem, not
production.** Perishable + valuable + regulated is **the worst freight
case in the game.**

> ⭐⭐⭐ **Refrigeration relocates pharma**: without it you make near the
> **patient**; with it you make near the **herb**.

**Von Thünen again, unprompted, in a second industry** — a good sign the
geography model is real.

---

## ⭐⭐ The illicit branch degrades itself

Controlled substances (see [physiology-slate](../engine/physiology-slate.md) §
Part 7f) create smuggling, and the consequence is **structural rather
than authored**:

> **The black market cannot use the institutions that substitute for
> judgement.**

No brand, no assay, no recall, no traceable batch.

> ⛔ **Corrected 2026-11-28 (the owner, from the Walter White story — § P8):** the black market does
> NOT degrade itself by construction. What is structural is that it **lacks the institutions that let
> a buyer check** — so its quality depends on the **maker**. A skilled chemist outside the law can be
> better than the legal market, and buyers learn it only by reputation (*"the blue"* became a brand).
> *Prohibition degrades quality* is what usually happens, because most makers are not that chemist —
> a finding players discover, never a rule the engine imposes.

One more legislature object from the same source as the others.

## Disposal closes the loop

Expired stock is **toxic waste** — so it enters the sanitation pipeline
with a real cost, and dumping it is a **nuisance under the zoning emission
model.** Small, but it means the chain **has an end** rather than trailing
off.

---

## The vocations, and one that is new

grower · **forager** · apothecary · dispenser · inspector · smuggler —
plus:

> ⭐⭐⭐ **THE ASSAYER — the vocation that exists ONLY because you cannot
> judge the product.**

Someone who tests potency and **sells the verdict**. The credence-good
thesis producing a job directly, and the **fourth information vocation**
after the appraiser, the auditor and the physician.

⭐ The pattern this is one instance of — *information vocations exist
because the world has real hidden state; if one side knows more, build a
VOCATION* — is stated in [vocations.md](../../vocations.md) § *the
information-asymmetry family* (doctrine homed 2026-09-21).

### ⭐⭐ The assayer's instrument

The [instrumentation slate](../engine/instrumentation-slate.md)'s three gates are
**capability, competence, calibration** — and an assay device is exactly
that shape:

> **A miscalibrated assay is worse than none.**

It converts *"I do not know"* into *"I know, wrongly"* — and **for a
credence good, false confidence is the most expensive error available.**
The calibration gate's best justification anywhere in the game, and it
gives the assayer's own reputation something concrete to rest on.

## ⭐ The second variant: SCALE

Running the probe on the business — the second variant of an apothecary is
**a manufactory.**

Workshop makes **bespoke**; factory makes **commodity** — which is the
buff economy's own **commodity-floor / quality-market** split appearing as
two business sizes. And it hands the legislature another honest object:
**does a factory need different oversight than a herbalist?** *(It does,
in reality, for reasons a player could derive.)*

---

## What we would need that does not exist

| Piece | State |
|---|---|
| actives as tags + Condition seeds | ⭐ **mechanism ships, content does not** |
| solvents — water, alcohol | **exists** (the BAC exemplar) |
| extraction as a craft process | recipes exist, the process does not |
| **glass vessels** | furnace exists; a glassblowing recipe probably does not |
| ⭐ **foraging** | **the real gap** → [discovery-slate](../engine/discovery-slate.md) |
| cultivation | the live farming build |
| **the assay instrument** | instrumentation slate's shape, unbuilt |

## ⭐⭐ The right substance for the wound — `neutralizedBy`

*Handed over by the injury build (2026-09-17), which shipped the wound
and the wrong-shaped answer to it.*

The injury build shipped the **corrosion** channel: a `Material` says
what it eats (`corrosiveTo: [organic, tissue, leather, textile]` on
quicklime), the covering fold reads that list, and a caustic burn is the
one wound in the game that is *still happening* — the agent sits on the
skin and the severity grows until something removes it. The verb that
removes it is `rinse`, and **`rinse` knows exactly one substance: water.**
That is the wrong shape, and the reason it is wrong is the same reason
`corrosiveTo` was right.

**What removes a caustic is a fact about the AGENT.** The verb should
read it off the material, exactly as the fold reads `corrosiveTo`:

| agent | what stops it | what does nothing |
|---|---|---|
| quicklime (an alkali) | **copious** water; a mild acid (vinegar) | spirit / alcohol |
| an acid | copious water; a base (bicarbonate) | spirit / alcohol |
| an oil-borne irritant | soap | water alone — it spreads it |

An alcohol sanitizer is a *disinfectant*, not a neutralizer: it does
nothing to either an acid or an alkali, and a player who reaches for it
should be told so in words they can learn from — *"spirit does nothing to
lime."* That refusal is worth more than the rinse.

⚠⚠ **And quicklime is wrong in an interesting way today.** CaO + H₂O is
**exothermic** — it is slaking, it is how mortar is made — so a damp cloth
on dry lime cooks you. Real first aid is *brush it off first, then
flood*. "Copious" is doing real work in the table above, and `rinse` as
shipped has no way to say it. This is precisely the kind of thing the
project exists to teach, and the right home for it is the row.

**The shape.** One authored field, the `corrosiveTo` shape run the other
way:

```yaml
# quicklime.yaml
corrosiveTo:   [organic, tissue, leather, textile]   # what it eats
neutralizedBy: [water, acid]                          # what stops it
```

Then `rinse [with <substance>]` finds a reachable bulk substance (a
basin, a jug, a bottle of vinegar, a pot of soap), reads its tags against
the agent's `neutralizedBy`, and either stops the burn or refuses with the
reason. Water is one row among several rather than a constant in a
controller; a second caustic is a row, zero code; a bottle of vinegar
becomes first aid the day somebody authors it.

Three things this is **not**:

- **Not a per-agent verb.** `rinse`, `neutralize`, `wash off` are one act
  on one arg. The substance decides what happens.
- **Not a recipe.** No process, no craft, no time — an act with a
  substance in reach.
- **Not the `wash` verb.** `wash` takes a crafted thing (a glass, a
  garment); this takes a body. The arg-alternation rule keeps them apart
  (`docs/antipatterns.md`).

**Why it is pharma's and not a patch.** It is the first honest instance
of *the right substance for the condition*, which is the whole subject of
this build — every entry in the table is an active with a mechanism
(dilution, neutralization, saponification), and the wiki reveal question
(`spoiler: 1` on `corrosiveTo`, decided by the injury build's audit)
applies to `neutralizedBy` identically. Ship it as the first row of the
pharmacopoeia, not as a verb fix.

## ⭐ A modern substance the model can already say: GLP-1 (noted 2026-09-18, deliberately WAITING)

The nutrition & fitness planning asked whether the GLP-1 agonists — a
genuine game-changer in the real world, and very new — belong in the
world now. The answer is *the model can express them and should not
yet*, and both halves are worth recording.

**The mechanism maps onto hooks that exist.** One substance system, the
band decides help or harm: GLP-1's pharmacology is slowed gastric
emptying and raised satiety per intake — in metabolism's terms a
substance whose active band scales `absorbPerMin` **down** and
satiation's yield **up**, so you are full longer and eat less. No new
machinery; a `Condition` seed with a `toxinBehavior`, like every active.

**What emerges without a special case** — and this is the pedagogy
worth waiting for: the nutrition build's two body stocks make weight
loss *without exertion* draw down **both** fat and lean — which is the
lean-mass loss the real-world data shows — and stopping the drug
returns absorption to baseline while the appetite it never modelled
returns with it, so the **rebound** falls out of the months clock. The
model would say the true things unprompted.

**What it cannot say** is the thing the drug is most discussed for:
*appetite* — "food noise." The nutrition requirements deliberately
cannot express appetite, mood or the psychology of eating, and a GLP-1
whose headline effect is faked is worse than none.

**So: wait.** Three reasons, in order of weight — the real-world picture
(lean loss, rebound, the cardiovascular and long-term data) is still
moving and this world should not canonise a 2020s drug's outcomes before
they are known; the epoch lens (trades ship medieval and advance by
discipline — a peptide agonist arrives with the discipline that makes
it, not before); and the appetite gap. Author it into the pharmacopoeia
as a substance when it is wanted, with the hook mapping above so nobody
thinks it needs machinery.

## ⭐⭐⭐ The supply chain, step by step (2026-11-08) **[the owner: "this is all great"]**

⭐ **Sequencing:** *"there's a reason I've not built this stuff yet, and this only confirms my decision.
I probably wanna do this after foraging ships."*

⛔ **Potions are not drugs** (the owner): *"potions have no chemistry … that's a different thing than
microbiology and organic chemistry, which is what pharmaceuticals are based on, not magic."* A drug's
action is chemistry; a potion's is a working in a charged base
([spellbook-slate](../engine/spellbook-slate.md) § 7c). They share a vial and a market, nothing deeper, and are
assayed with different instruments.

| step | what happens | disciplines | what ships under it |
|---|---|---|---|
| 1 · source | plants (willow bark's salicin, foxglove's digitalis, poppy, ⭐ cinchona's quinine against malaria, belladonna, mint) · animals (castoreum, antivenom serum from horses, ⭐ insulin from pigs' pancreases historically) · minerals (sulfur, zinc oxide, Epsom salt, iodine from seaweed) · molds (penicillin) | herbalism and foraging, the physic garden, mining, mycology | farming, forestry, [organism-biology](../engine/organism-biology-slate.md)'s glands, mining, fermentation |
| 2 · extract | drying, grinding; infusion, tincture, decoction, distillation; ⭐ **isolation**, pulling one pure compound from a plant | pharmacy, chemistry, distilling | spoilage's drying, the mill, distilling, fractionation |
| 3 · assay and standardize | measure potency; adjust each batch to a standard dose | analytical chemistry | the instrumentation ladder, `Grade` |
| 4 · formulate | pills, capsules (⭐ gelatin from biology's cartilage), syrups (sugar), salves (lard from rendering, ⭐ beeswax), tinctures, inhalants, injections | compounding | sugar, rendering, apiculture, glass |
| 5 · package | the vial or box, a **label** (paper), the **lot**, the brand, ⭐ a **tamper seal** (paper's `seal`) | packaging | paper, glass, corpo marks |
| 6 · distribute | wholesale, the apothecary, the **prescription** (blood's `Prescription` slip ships), the quack's cart | retail, the law | retail, credit |
| 7 · administer | diagnose, prescribe, dose | medicine | the medic vertical, metabolism |
| 8 · dispose | expired and unused drugs; waste into water | sanitation | watershed's contamination by kind |

### The mechanics it reveals

1. ⭐ **Potency varies with the source, and standardizing it is what pharma sells.** Wild willow's salicin
   depends on the tree, soil and season: a grade from growing conditions farming and forestry already
   model. Raw herbs are unreliable doses; the assay plus standardization is the value added. **That is why
   it's a credence good**, and why trust, brands and the pharmacopoeia standard exist.
2. **The solvent decides what you extract.** Real partition chemistry: a tea and a tincture of the same
   herb are different drugs.
3. **The dose makes the poison** (Paracelsus): a therapeutic window with a toxic dose above it, riding
   the shipped toxin burden. Foxglove heals a heart at one dose and stops it at a few times that.
4. **Drugs degrade**: shelf life and expiry, so the lot and its date matter.
5. **The form sets the route, and the route sets the onset.**
6. **Lots make recalls possible; the seal makes tampering visible.**
7. ⭐ **Fermentation makes antibiotics, and overuse breeds resistance.** Pathogens are organisms, so drugs
   that kill them select for survivors. **A second commons**, after wild to cultivated: each prescriber
   is rational, and the town loses its medicine. Who regulates prescribing is governance.
8. **Outcomes are the only proof**: the record of who took what and recovered is how anyone learns what
   works, which is where the game teaches statistics.

**A drug's model** (for the plan): an active compound, a material with pharmacological properties (it fits
material decomposition's capability shape), with a target (an organ, a condition, a pathogen), a
dose-response window, a half-life (metabolism's clearance ships), a route, interactions (BAC ships) and
tolerance (exertion's alcohol-tolerance stock ships and generalizes). Efficacy is invisible except
through outcomes.

## ⭐⭐⭐ How medicine works — what we mirror (owner, 2026-11-28) **[DECIDED — P1–P8]**

The owner: *"if we're gonna talk pharma we should actually talk about how medicine works and if there's
any sort of classification system or taxonomy we want to mirror … pill vs injection vs inhaled … how
this will go into surgery with anesthesia or our mental health slate."* Held in the same sitting as the
biome, mana, bestiary, hunting and foraging designs, and taken on its own terms (operations and
surgery are the next conversation).

### P1 · Potions: any spell effect carried in a liquid, under the same route rules

A potion is not a drug's rival except where an effect happens to treat a condition. It enters a body
by the same routes (P3), so **a thrown potion works only as far as skin lets its effect through** — no
throwing rule; ranged effects are the wand's ([spellbook-slate](../engine/spellbook-slate.md) § 5c).

### P2 · Classification: the organ system first, mapped onto our anatomy

Medicine classifies at once **by the body system acted on** (the WHO's **ATC** — Anatomical
Therapeutic Chemical: digestive · blood · heart · skin · hormones · anti-infectives · muscle and bone ·
nervous system · lungs · sense organs; then therapeutic use, mechanism, compound), **by mechanism**
(triggering or blocking a receptor, inhibiting an enzyme, blocking an ion channel), **by legal
schedule** (abuse potential against medical use) and **by pharmacopoeia** (an official entry per
substance: identity, purity, strength).

- ⭐ **ATC's first level maps onto our anatomy** — [organism-biology](../engine/organism-biology-slate.md)
  builds bodies from organ systems, and the disease design lands routes on organs. A drug's first fact
  is **which organ system it acts on**; mechanism sits beneath.
- **Schedules are the polity's** (tier C).
- ⭐ **The pharmacopoeia is an institution** — whoever writes the standard turns a credence good into
  something checkable.

### P3 · Routes of administration are the spine

| route | form | onset · how much gets in · first organ |
|---|---|---|
| swallowed | pill, capsule, syrup, tea | slow; the liver breaks part down first (the **first-pass effect**) |
| under the tongue | lozenge, tablet | fast; skips the liver |
| inhaled | vapor, smoke, gas | very fast, by the lungs (ether anesthesia) |
| on the skin | salve, plaster, patch | slow; only some substances pass — where a thrown potion lands |
| rectal | suppository | historically common; partly skips the liver |
| injected | ampoule and syringe — vein, muscle, under the skin | a vein immediate and complete; muscle and skin slower |
| spinal | injection by the cord | regional anesthesia |

- **The form decides the route.** What ships: swallowing is metabolism's ingest; inhaling is
  respiration's; **into a vein already exists** as the blood build's transfusion; the skin is where
  contact toxins land.
- ⭐ **Routes arrive by epoch** (lens 5): the hypodermic syringe is the 1850s, inhaled anesthesia the
  1840s — before the syringe, injection exists only through an open cut.

### P4 · ⭐⭐⭐ Chemistry: a compound is a few properties, and everything derives from them

The owner: *"there's a whole chemistry to all this and manufacturing and the economics of it all like
where's any of that?"* Medicinal compounds fall into a handful of chemical families, and a family's
properties decide how it is got out, kept and ruined:

| family | examples | what decides its handling |
|---|---|---|
| alkaloids (nitrogen bases) | morphine, quinine, atropine, caffeine, nicotine | ⭐ **acid and base** — as a salt it dissolves in water, as a free base in oil, alcohol or ether; shuttled between them to purify |
| glycosides (sugar-bound) | salicin (willow), digitalis (foxglove) | water or alcohol; heat or acid splits the sugar off |
| essential oils, terpenes | menthol, camphor, thyme oil | **volatile** — steam-distilled |
| resins and gums | myrrh, benzoin | alcohol, not water |
| proteins | insulin, antitoxins, enzymes | **heat destroys them** — never boiled |
| ferment products | penicillin | grown by a mold in culture, then extracted |
| minerals and salts | Epsom salt, zinc oxide, iodine, mercury, arsenic | mined and refined; dissolve in water or not at all |

- **A compound needs only a few chemical properties** — what it dissolves in (water · alcohol · oil ·
  ether), acid or base, whether steam carries it, what heat, light and air do to it.
- ⭐ **Extraction and purification DERIVE from those, never from a recipe table.** A tea, a tincture
  and an oil infusion of one herb pull different compounds (mechanic 2 above, now with its reason).
  Getting an alkaloid out is an acid wash, a base, a solvent — every one a shipped trade's: alcohol
  (distilling), lye and potash (the ashery), vinegar (fermentation), sulfuric acid (the rubber pack's
  caprock sulfur), ether (alcohol and sulfuric acid).
- **Crystallization purifies by the partition rule** the mana pack gives crystals (§ 13d):
  recrystallizing again is purer; **purity is a grade**.
- **Degradation is a temperature-dependent rate**, the way spoilage models microbial growth — that is
  shelf life.
- ⭐ **Light ruins some compounds, so they want amber glass** — and glass color is already a grade set
  by the iron in the sand ([glass.md](../../subsystems/glass.md)): the brown bottle is a real product.

### P5 · Manufacturing: three scales, and sterility as hidden state

| scale | what it does | tools and trades |
|---|---|---|
| the apothecary's back room | compounds one prescription at a time | mortar and pestle, percolator, the still, scales, the `assay` reading |
| the manufactory | batches, a lot record, a quality check | evaporating pans, crystallizing vessels, pill rollers, the 1840s tablet press; sugar and gelatin coatings |
| the factory | continuous, standardized, at scale | presses, capsule fillers, sterilizers, the ampoule line |

- **Formulation draws on the whole economy** — starch and gum to bind; sugar and milk sugar (dairying)
  to fill; lard, beeswax and ⭐ lanolin from wool as salve bases; alcohol for tinctures; gelatin for
  capsules; shellac and sugar for coatings. Supply-chain depth is where personalization comes from.
- ⭐⭐ **An injection must be sterile, and sterility is real hidden state** — spoilage's silent second
  population (contamination no sense reports, killed by heat held long enough;
  [spoilage.md](../../subsystems/spoilage.md)). A contaminated vial cannot be told from a clean one
  until somebody is injected: a credence problem inside a credence good, and why injectables cost more
  and want more oversight.
- **The assay already has a verb** — instrumentation's `assay` is a reading any pack adds a channel to
  ([instrumentation.md](../../subsystems/instrumentation.md)); the assayer's instrument is a reading
  row, and calibration is its ceiling. (Answers open question 4's lean: an instrument.)
- **Waste** — spent solvents and effluent into the water (watershed's contamination by kind).

### P6 · The epoch ladder runs through other trades

Herbal (whole plants, teas, tinctures — any epoch) → **isolated compounds** (morphine from opium 1804,
quinine from cinchona 1820 — needs solvents and crystallization, so distilling and the ashery first) →
⭐ **synthetic** (coal-tar chemistry: **the dye industry became the drug industry** — the aniline-dye
firms found the sulfa drugs, and aspirin came from the same chemistry; ties pharma to
[dyeing](../../subsystems/textiles.md)) → **fermentation** (antibiotics) → vaccines at scale, biologics.
Trades ship medieval and advance by Discipline: a region's pharmacy reaches as far as its chemistry.

### P7 · Economics

- **Where the value is** — raw material is cheap; the value is **standardization** (a credence good)
  and **knowing what works**. The latitude above stands (no imported R&D apparatus): in-world,
  discovering what a plant does is information gathered from outcomes. Who owns it: **patents** (a
  right the polity grants — tier C) · **trade secrets** (a private formula — the recipes design) · the
  **pharmacopoeia** (public domain) · **generics** once a patent lapses or a secret gets out.
- **Its market failures are its stories** — adulteration (chalk in pills, diluted quinine; the assay
  catches it) · price gouging in an epidemic (the polity's) · a monopoly on a cure · a counterfeit brand.
- **Demand, from the sitting's designs** — inelastic (the sick pay) · ⭐ **seasonal by biome** (fever in
  the wet season, colds in winter) · **spiking with an epidemic arc** · steady from chronic illness,
  whose repeat buyers carry a business through quiet months.
- **Supply** — the wild commons → the physic garden → the plantation; ⭐ a corpo moving a medicinal
  plant to plantations it owns (cinchona was smuggled out of the Andes); stockpiles capped by shelf
  life.
- **Who pays is a story** — patients · the town (quinine for the district, a vaccination campaign) ·
  friendly societies (members' dues for medicine — the mutual fund again) · charities and hospitals ·
  armies (bulk, in wartime) · a pharma corpo, one of the handful of megacorps, whose mark is the only
  thing a buyer can judge.
- **Labor** — the vocations above, plus the **chemist** and the **pill maker** once there is a
  manufactory.

### P8 · ⭐⭐ Lens 2 — the famous pharmacists, and whether we can tell them **[DECIDED — the owner, 2026-11-28]**

The owner: *"let's talk about actual lens 2 shit like let's talk some famous pharmacists … find us some
good stories and find out if we can tell them or not."*

| story | what it needs | verdict |
|---|---|---|
| **Mr. Gower** (*It's a Wonderful Life*) — grieving, drunk, fills a prescription from the poison bottle; the delivery boy notices | the prescription (ships — prescription-only remedies refuse without one), labeled bottles, blood alcohol, the boy as an employee, toxins | ⭐ tellable once the mind slate's grief exists (drink alone works today). **A dispensing error is CAUSED — impairment plus lookalike containers** — never rolled (the uncertainty rule), which is how the film plays it |
| **Walter White** (*Breaking Bad*) — the purest product on the market, purity as a brand, controlled precursors, a car wash for the money | synthesis (P4, P6), schedules (the polity), the illicit branch; ⭐ **laundering** — the ledger hides nothing, so money must be made to *look* earned through a real business's books (banking and employment's P&L ship); an investigator reads them | tellable with designed pieces — and **it corrected the illicit rule above** |
| **Snake oil and the patent-medicine era** — Clark Stanley's oil tested in 1917 (mineral oil, beef fat, red pepper, turpentine); *The Great American Fraud* (1905); the 1906 Act | the assay exposes, the press publishes, the polity legislates | tellable — the credence-good thesis exactly |
| **Elixir Sulfanilamide** (1937) — a real drug dissolved in diethylene glycol; over a hundred dead; safety testing becomes law | P4 (the solvent decides), batches, recalls, statistics | tellable. ⭐ **Regulation is born from disaster** — a pattern of arcs for the polity |
| **Dr. Jekyll** — the draught worked until new batches failed; the original salt was impure, and the impurity was the effect | a potion (a transform effect in a liquid) meeting P4's purity grade | tellable. ⭐ **Standardization's dark twin**: the effect lived in an impurity nobody measured, so a purer batch fails — generated by the purity model, written by nobody |
| **Romeo and Juliet's apothecary** — sells poison out of poverty (*"my poverty, but not my will, consents"*); the Friar's draught makes Juliet appear dead | the economy and the schedule; a body that *reads* dead while alive | partly — the sale is tellable; ⚠ **gap: apparent death** (mortality makes death an honest state, so vital signs must be *perceived*, and mistakable) |
| **Coca-Cola** — Pemberton's coca wine becomes a syrup when Atlanta goes dry, then a soft drink; the formula sold, a secret recipe, an empire | bottling (ships), a brand as a corpo mark, a local prohibition | tellable — **a trade secret worth an empire** (P7) |
| **Banting and Best** — insulin's patent sold for a dollar each (*"it belongs to the world"*), against its price today | P7's patents and the polity | partly — ⚠ **gap: a chronic illness a drug holds off** (a body that fails slowly without it; disease slate and metabolism) |
| **Penicillin's scale-up** — Fleming's mold, Florey and Chain, wartime mass production from a moldy Peoria cantaloupe | fermentation (P6), war demand (P7), finding a strain as foraging's knowledge | tellable with designed pieces |
| **Thalidomide** — a sedative for morning sickness causes birth defects; Frances Kelsey refuses it | pregnancy and development in a person | ⛔ **cannot be told** — characters arrive grown, and pregnancy is designed for animals only (organism biology). The biggest gap medicine has |
| **Mad as a hatter** — felt-makers poisoned by mercury | a toxin by skin and lungs, building up from work (P3's routes) | tellable — occupational disease generated by the route model |
| **Snape's annotated textbook** (*Half-Blood Prince*) — improved recipes in an old book's margins | knowledge on paper as a trade secret to lose, find or steal (paper and recipes ship) | tellable |

**What the stories found:** the illicit rule corrected (above) · ⭐ **errors have causes** (impairment
plus lookalike containers) · **laundering** is a natural story because the ledger hides nothing ·
**regulation is born from disaster** · **standardization's dark twin** (an effect living in an
impurity). **Gaps, recorded with the stories that need them:** apparent death (Juliet) · a chronic
illness a drug holds off (insulin) · ⭐ pregnancy and development for persons (thalidomide).

### Threads raised, for the next sittings (not ruled)

- **Inside the body** — absorbed, distributed, broken down (mostly the liver), excreted (mostly the
  kidneys) → the half-life (metabolism's clearance ships); the therapeutic window; **tolerance**
  (exertion's alcohol-tolerance stock generalizes); **dependence and withdrawal** as conditions;
  **interactions** (alcohol with a sedative; blood alcohol ships).
- **Anesthesia → surgery** — general (inhaled ether, chloroform; later into a vein), local (cocaine,
  then safer successors), pain relief (opium, morphine), muscle relaxants (⭐ **curare**, a hunting arrow
  poison before it was medicine); the anesthetist's danger is depth, breathing and dose against mass.
- **The mind** — psychoactives act on [mind-slate](../engine/mind-slate.md)'s equilibrium (unbuilt):
  sedatives, stimulants, antidepressants (weeks to act), hallucinogens; therapeutic and recreational are
  often one compound at another dose and setting (a values call; the schedule is the polity's).
- **Prevention** — vaccination (begun with milkmaids immune from cowpox — dairying is in the story),
  antiseptics (carbolic acid) as distinct from antibiotics, nutrition (limes and scurvy; exertion's
  vitamin C ships).
- **From earlier in the sitting, raised and not ruled:** disease and cure geographies both come from
  biomes, anthromes and drainage basins (malaria in the wetland, cinchona on far slopes) so pharma is a
  trade between biomes · potency derives from where and how a plant grew, which is what
  standardization fights · epidemics as arcs on the same causal channel, with the outbreak map as the
  statistics lesson · invented-biology beasts as drug sources (venom → antivenom) and bound beasts as
  potion sources · ⭐ one compound, two lives: the hunter's arrow poison, the forager's deadly plant and
  the apothecary's medicine (curare, foxglove, belladonna).

## Open questions (for requirements)

1. **How many actives, and how distinct?** *Leans: few, strongly
   characterised* — the recognizability gate. A pharmacopoeia nobody can
   hold in their head is a spreadsheet.
2. **Is potency a Grade, a blend ratio, or both?** Physiology § Part 7b
   leans **Grade becomes potency**; the ratio question is separate and
   probably the apothecary's actual craft.
3. **Does a batch persist as an identity**, or is it a stamp on each unit?
   Decides how a recall works mechanically.
4. **Who can assay?** If anyone competent can, the assayer is a
   convenience; if it needs a calibrated instrument, it is a vocation.
   *Leans instrument.*
5. **Does the record actually support in-world statistics?** The claim
   that a hundred patients settle it needs the query surface to exist —
   probably MQL over the accountability / chronicle ledgers, and worth
   verifying before the pedagogy is promised.
