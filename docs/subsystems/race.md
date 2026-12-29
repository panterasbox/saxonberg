# Race subsystem (v1)

The race subsystem describes who/what an in-world entity *is*,
biologically. It splits cleanly into:

- **Material** — what the bulk of an entity is *made of* (iron, oak,
  flesh).
- **Clade** — the taxonomic scope an organism *belongs to*
  (Animalia, Plantae, Fungi, Constructa).
- **BodyPlan** — the *anatomical layout* (unified `slots: SlotSpec[]`, locomotion modes,
  sensory ports) shared across many species.
- **Species** — a kind of body: a base every species has (binomial,
  lifespan, body plan, sex-determination system, reproductive mode) plus
  the **capabilities** its **class** composes (personhood, a mind, the
  senses, sleep, …) — the material pattern, § *The species
  decomposition*.
- **OrganismMixin** — runtime composition that says "this Stuff is a
  member of a Species."
- **SexedMixin** — biological sex (orthogonal to `GenderedMixin`).
- **SpeciesApi** — kingdom resolution and the `isAnimate` predicate that
  gates command dispatch (plain lifecycle-state reads live on
  `OrganismMixin`).

Three things are *deferred* — the design context lives here for the
follow-on builds:

- Death/resurrection flow — **shipped 2026-07-31**, see
  [mortality.md](./mortality.md). Race still owns the state machine +
  `isAnimate` gating; the transition is now a single call
  (`ConditionApi.die`) reached from every lethal driver, and crossing a
  fatal floor opens a rescuable **dying window** rather than killing
  outright.

  ⭐⭐ **The `death ≠ destruction` rule, as of the carcass-chain build —
  ONE BODY, two choreographies.** The rule means what it always promised:
  a death leaves a persistent, examinable, Creature-tier body in the
  world. It never meant that the *object that died* is the body. What
  varies between the two paths is only whether an **identity has to
  leave**:

  - **NPCs, creatures, beasts** — the body is **replaced by its corpse**:
    `ConditionApi.die` mints a `Corpse` from the dead thing and then
    destructs the dead thing. Nothing is waiting to re-enter it.
  - **PCs** — the body *divides*, over the same mint. A corpse takes the
    material half (the wound map, the cause stamp, the loadout) and
    persists on its own decay clock; the identity walks away as a shade,
    and the drained shell is destructed so the shade can hold the
    identity path.

  ⚠ **It used to be two mechanisms, and the cheap one was wrong.** A
  beast or an NPC was flipped to `dead` *in place* and kept every mixin
  it had — so a dead ewe was a ewe that could no longer be milked,
  sheared, handled, herded or driven, and a dead clerk was a clerk with a
  job. The realm shows a thing's capabilities, so the two deaths read as
  two kinds of object with nothing to explain the asymmetry, and the
  asymmetry was not a design: it was what fell out of the branch that
  needed no new machinery. A corpse's lifecycle is genuinely a different
  lifecycle — it cools, it decays, it is evidence, it is taken apart, and
  it is **never alive again** — so it is a different object, not a living
  body minus some verbs.

  ⭐ **The mint is lossy on purpose.** A herd place, a tap's standing, a
  bond, a job, a brain: none of it survives, because none of it is true
  of a body. What the corpse carries is the species, the cause, the time,
  the mass the body actually had, its birthday (so its age is the age it
  died at), the condition it died in, its own keywords, the material
  slices and any silent contamination load. See
  [mortality.md](./mortality.md) § One body, two choreographies.

  Both paths end with a persistent Creature-tier body in the world,
  which is the invariant that actually mattered.

  `undead` also becomes load-bearing for the first time: it is the
  shade's lifecycle state — animate without being alive. Anything
  branching on lifecycle should read `isLivingBody()`, which is
  deliberately neither `!isDead()` nor `isAlive()` (see
  [mortality.md](./mortality.md) § *Reading lifecycle state*).
- Diet — `Material`'s edibility data now has a consumer:
  [metabolism](./metabolism.md). `edibility`/`nutrients` drive intake
  routing; `nutrients` gained a parallel `nutrientAmounts`
  (tag → mg/serving) for the inspectable profile, and `toxicity` was
  reshaped from `string[]` to **`ToxinTag[]`** (`{type, amount}` — the
  per-consumable dose; a toxin's rate params live on its `Condition` seed,
  not the food). The label render is `NutritionLabelMixin`, not a
  `DietApi`.
- Tissue authoring (named Details with their own descriptions and
  materials) — **partly earned by Vitals**: `BodyPlan.bodyParts`
  carries typed `BodyPart` descriptors with per-part tissue
  composition (muscle / bone / flesh masses), the model layer for
  anatomy and the deferred strength substrate. See
  [vitals.md § Anatomy](./vitals.md). Genetics, per-individual feature
  mixins, polymorph, aging, character-creation UI remain deferred
  (sleep and the circadian rhythm shipped — § the species fields below,
  [sleep.md](./sleep.md)).

`OrganismMixin` (and Vitals / Reserved / anatomy) now compose at the
**`Creature`** layer — the body class between `Agent` and `Character`
(see [docs/architecture.md](../architecture.md)).

---

## Material substrate

> ⭐⭐ **Decomposed 2026-11 (the material decomposition build).** A material has exactly the
> properties it has. The base class carries only what every material has; everything else is a
> **capability** a **kind** composes. History and the census: § History below;
> [material-decomposition-slate](../slates/tech-debt/material-decomposition-slate.md) §§ 7¾–7⅞.

`Material` (`lib/material/Material.ts`) is a singleton-by-templatePath `Idea` holding only what
EVERY material has: `name`, `appearance`, `tags`, `density` (`kg/m³`), `thermalConductivity`
(`W/(m·K)`), `specificHeat` (`J/(kg·K)`), `electricalConductivity` (`S/m`), the derived
`getEffusivity()`, and `cleanser` (what it washes as — a role soap, lye, sand, spirit and vinegar
all play, so not a capability). Nothing instances it directly: **no row names the base class.**

### Capabilities — named for the physics

Each group of fields a material may or may not have is a mixin in `lib/material/`, named for the
property as a **noun**, with a `MixinApi.has<X>` predicate:

| capability | fields |
|---|---|
| `Combustion` | heatOfCombustion · autoignitionTemperature · flammableLimit · combustionImparts · combustionProducts · ashFraction · alkaliShare · smokePoint · burning |
| `Fusion` | meltingPoint (= the freezing point, read both ways) · latentHeatOfFusion · castTemplate · chillsTo · ruinedByFreezing (+ castShrinkage) |
| `Volatility` | boilingPoint · latentHeatOfVaporization · vapourLPerLPerHour · vapourMaterial · vaporizesAboveK |
| `Solidity` | hardness · toughness · elasticity · cleavability · thermalExpansion · brokenTemplate · grip (dry and wet: how its surface holds a foot, [footing.md](./footing.md)) |
| `Porosity` | waterAbsorptionCapacity · wetStrength · soddenTemplate (+ the wet law) |
| `Edibility` | tastes · nutrients · nutrientAmounts · servingKg — composing it IS "edible" |
| `Toxicity` | toxicity |
| `Extraction` | leaches · imparts — what a wall of it gives what it holds (a toxin by the contents' acid; aromas, mg/L at full give). Composed by the wall classes: `Wood`, every metal (`Metal`), `Finish` (matter-model-overlaps D11; whether a metal leaches is its figure since idea-rows W3) |
| `Perishability` | spoilActivationEnergy · waterActivity |
| `Acidity` | ph · corrosiveTo (+ acidAttack, corrodeOnContact) |
| `Solution` | solubility · crystallizesTo · filteredTo · solidsKgPerL · boilingPointElevation · concentratesTo · purifiedByBoiling |
| `Kinetic` | kinetics · formTemplates · drainSetting |
| `Shrinkage` | seasoningDays · greenShrinkage |
| `Coating` | laysCoat · coatWord · weatheringMPerGameYear · pigment · adhesive |
| `Optics` | lightAbsorption |
| `Tissue` | biologicalSource |
| `Odor` | smells |
| `Radioactivity` · `Muscle` | halfLife · decayMode · decay product · work |

**Chemical identity** is three exclusive capabilities — `Element` (symbol · atomicNumber ·
molarMass), `Compound` (formula · molarMass), `Mixture` (composition, and the recursive elemental
composition `MaterialApi` derives) — and no material class composes two. Iron is an element and bronze a
mixture; both are metals.

⛔ **Consumers depend on capabilities, never on material classes.** Ask `MixinApi.hasFusion(m)` before reading
a melting point; never whether the material is an `ElementalMetal`, and never sort materials by folder.
`lint:material-classes` arm (a) holds the count at zero; the wiki's `<materials>` listing is the one
reader of material classes, by class name.

### Material classes — what the substance is

A material's **class** is what the substance is (`platform/idea/material/<Class>.ts`, over the abstract
`Mineral` / `Organic` / `Plant` / `Animal` / `Metal` in `lib/material/`; *kind* means an abstract row). Organic or mineral is the first
split; `Finish` and `Glue` sit outside it (ochre and lead white are mineral). Each class
composes what its members **physically share or most use**; an exception is a one-step child
(`EdibleSalt`, `FuelGas`, `Spirit`); a capability most members turn out to need moves up a level.
Every material class file's header names what it composes — that is the table. The rules the tree keeps
(owner, 2026-11-07): capabilities describe the substance, not the game · the tree is chemistry, not
culture (uses and lore live in rows) · the leaves are the fragile, cheap part.

**Absent is absent.** A material without a capability has no such field: there is no
`edibility: false`, no `meltingPoint: 0` meaning "does not melt". `lint:material-classes` refuses an
authored "not applicable" (arm c) and a key the class does not declare (arm b — the applier drops
undeclared keys silently, which is how `chemistry:` sat dead on 43 rows). A capability a class
composes but a row has not authored yet is a **data gap**, counted per pack by arm (d) and
ratcheted down by the trades that own the rows. ⭐ What a mouth feels (`sensations`) and what a hand seasons with
(`pinch`) are two a food may state and whose blank is a true answer, as is `Fusion`'s `ruinedByFreezing` (blood alone) and `chillsTo`
(cast iron alone), so the gate passes them over.

**The test for an author** — does a new material need code? No, if an existing material class fits (one
row); one class in the author's own pack if it needs a capability its class lacks (arcana's
`PotionMaterial extends …(LiquidFood)` is the precedent); a kernel change only for a capability that
does not exist yet.

**Substance identity (Bulk build).** `Material` also composes `PerceptibleMixin` (a keyword pool)
and carries an `appearance` prose phrase. The keywords let a bulk holder be addressed by what it
holds (`drink coffee`), and `appearance` is the rendered phrase a holder speaks / shows. `Material`
deliberately does **not** compose `Visible` / `Named` — substance identity stays out of the
perception-target machinery. See [bulk.md](./bulk.md).

Phase-of-matter (`solid/liquid/gas`) is not a capability — it is state, not identity.

### The fixed-vocabulary rule

The material library is a **curated, closed vocabulary an author selects from** — never an open
content catalog. Two rows exist only when they differ in what the machinery reads (macros, density,
hardness, spoilage) — eggs and steak are different rows; ribeye and sirloin are one `meat`. Growing
the library is a **vocabulary decision, not a content decision**.

**Per-dish / per-drink substances are never material rows.** A mixture
(a plated stew, a mixed cocktail) is a *derived blend*: its bulk slot
points at ONE generic `Food` row (`/platform/idea/material/cooked`,
`cocktail/mixed` — physics + routing homes) and the blend's identity +
macros ride the holder's per-instance **`BulkPayload`** (see
[bulk.md](./bulk.md)), computed from the consumed inputs — macros in =
macros out ([crafting.md](./crafting.md) § the mixture strategies).
The early per-cocktail / per-dish rows (`cocktail/martini`,
`food/hearty-stew`, …) were retired for exactly this drift.

### `TangibleMixin` and per-Detail materials

`TangibleMixin` is composed onto every physical Stuff base —
`Thing`, `Location`, `Vessel`, `Agent`. State:

- `_materialPath: string | null` — bulk default Material's
  templatePath.
- `_detailMaterialPaths: Record<string, string>` — per-Detail
  Material overrides.
- `mass: Quantity<'kg'>` — the Stuff's mass. Round-trips through
  `QuantityMarshaller.pathFor('kg')`; setter is strict on
  `Quantity<'kg'>`. The kg marshaller absorbs YAML authoring shapes
  (numeric, tag string, alt-unit literal, JSON `{value,unit}`) at
  the persistence boundary.

`getMaterial()` resolves on each call against live Stuff — HMR-safe —
and is **loud when cold**: a non-empty path whose row nothing loaded throws
`DocumentNotResidentError('material', path)`; `null` means only an empty
path (load-on-use round two).

### ⭐⭐ A material loads when something reaches it, never at boot

`MaterialCatalogue` (`platform/idea/`, reached as `MaterialApi.materials()`
by `singletonSync` — no `onCreate`, no row, no boot line) is the one door
every material read goes through: `need(path)` (sync, throws cold),
`peek(path)` (a read that may honestly miss), `ensure(path)` (async). A
material becomes resident by one of four doors:

1. **its holder** — a thing's own material (`Tangible._materialPath`,
   `_detailMaterialPaths`, a bulk slot's) is `identity:constituent`, so the
   template applier loads it before the setter runs, on mint, go-live and
   restore;
2. **a relation on a row** — a melt product (`Kinetic.kinetics`,
   `drainSetting`, `Fusion.chillsTo`), a mixture's parts
   (`Mixture.composition`), `Solution`'s products, `Steepable.steepsInto`,
   `Composition.makeup`, `Compounding.productMaterial`,
   `Comminuting.productMaterial/residueMaterial`, a body plan's tissues,
   a deposit's lode/zones/gas/fluids, a place's `enclosure`/`roof` — is
   declared `identity:constituent`, and the applier's path walk reads
   nested values, so a list of records loads too. A maturation profile's
   or fraction schedule's materials load in its catalogue's `afterRead`.
   A material-to-material cycle (water ↔ ice) is safe: an in-flight load
   is returned, not awaited;
3. **an act** — a runtime-chosen path (a smelt's product, a draw of
   water, a conjured matter) is `ensure`d by the act that names it; a
   runtime FIELD that carries material paths (a bulk payload's makeup and
   `madeFrom`, a face's coats, a joint's glue, a fuel bed, a strewn floor,
   a kinetic record's origin) is reloaded by its restoring setter, which
   returns `ensureCited(paths)` / `ensureCitedIn(value)` — `undefined`
   when nothing is cold, never a rejection;
4. **the roster** — the few reads that ask for every material (the wiki's
   `<materials>` listing, a pattern's metal match) call async
   `MaterialApi.all()` / `findByTag(tag)`, which load the roster
   themselves (`ensureRoster()` → `roster()` / `byTag`); no caller
   readies it, and it is NOT among `MaterialApi`'s boot `needs`. The roster is every
   root's `/idea/material/` subtree filtered to rows whose class extends
   `Material` — never an allowlist of roots;
5. **a word** — what somebody typed (*I don't eat olives*) finds the rows
   whose own name or keywords it is, one or several of it, by an indexed
   read of the store, and loads only those (`called(word)`).

⭐ **A material a class used to hard-code is content now** (owner,
2026-11-11): `PipeRun.carries`, the sugar copper's `boilsTo`/`skimsTo`,
`SugarLoaf.drainsTo`, `Churn.churnsTo`, `SoapKettle.slakesTo`, a cellar's
`wallMaterial`, a bottle's or potion's glass — each an authored row field
(each `identity:constituent`; the glass is the row's own `_materialPath`), so an author can make a copper
that boils something else. The universe's default wall is the root biome's
`_enclosureMaterial` ([biome.md](./biome.md)).

⚠ **Left on `peek`, deliberately:** fields that mix material and thing rows
— `Species.production[].yieldRow`, `Comminuting.products`,
`Deposit.stratigraphy`. Declaring them constituent would stand thing rows
up as singletons; their material halves want a split field (a follow-up).

`stuff.getMaterial(detailKey?)` is the direct read for "what is this
made of?" — callers narrow with `MixinApi.isTangible(stuff)` first
(a non-Tangible has no material).

`getMaterial(detailKey)` walks **longest dotted prefix first** down
to the bulk default — so a sub-detail without its own override
inherits whichever ancestor path most recently set one. Mirrors the
parent-then-child path convention `DetailedMixin` uses (`'blade.edge'`
is the edge of the blade).

```ts
axe.setMaterial(oak);              // bulk = oak
axe.setMaterial(iron, 'head');     // override on 'head'
axe.setMaterial(steel, 'head.edge'); // sub-override on the edge

axe.getMaterial();                 // → oak  (bulk)
axe.getMaterial('haft');           // → oak  (no override → bulk)
axe.getMaterial('head');           // → iron (exact)
axe.getMaterial('head.spine');     // → iron (no exact, inherits 'head')
axe.getMaterial('head.edge');      // → steel (exact)
axe.getMaterial('head.edge.tip');  // → steel (no exact, inherits 'head.edge')
```

`getMass()` returns the typed `Quantity<'kg'>`. The `weigh <target>`
verb (Balance instrument) reads it directly.

### v1 roster

Materials are organized under `/stuff/idea/material/<category>/...`.
Categories track everyday "what kind of stuff is this" rather than
a single science's classification — chemistry, biology, geology
all overlay via tags. Path depth varies by branch: shallow where one
level reads naturally; deeper when content earns it.

- `/stuff/idea/material/element/iron, copper, carbon` — pure elements
- `/stuff/idea/material/element/uranium` — `RadioactiveMetal` (the
  capability-mixin demo)
- `/stuff/idea/material/alloy/steel` — Fe + C composition
- `/stuff/idea/material/rock/granite` — igneous; mineral composition unmodeled
  in v1
- `/stuff/idea/material/wood/oak` — once-living plant tissue
- `/stuff/idea/material/tissue/flesh, plant-tissue, fruit-flesh` — biological

These are leaf templates; Material isn't a folder class.

### `PropertiedMixin` and damage resistance

`Material`, `Species`, `BodyPlan`, and `Clade` all compose
`PropertiedMixin` (`SingletonMixin(PropertiedMixin(Idea))`); `Material`
additionally composes `PerceptibleMixin` (Bulk build — keyword pool +
`appearance`, see above), and `Species`
additionally composes `VisibleMixin`, so it speaks the standard
`shortDescription`/`longDescription` surface (the old
`defaultDescription` was subsumed into `longDescription`). Most
fields stay first-class — they're part of the engine's vocabulary,
all instances have them, the schema is stable. But where the keys
are *content-defined* and the engine just stores/queries by name,
the property bag is the right home. The deferred combat /
mechanism-of-injury system's per-material damage resistance is the
motivating example — keys like `resistance.slash` are content-defined
(the engine doesn't enumerate damage types), stored and queried by name:

```ts
// Illustrative — the convenience accessors were removed until combat
// lands; the PropertiedMixin pattern below is what's permanent.
material.setProp(Property.of<number>('resistance.slash'), 0.7);
material.getProp(Property.of<number>('resistance.slash'));

// Equipment / buff / curse can mask the effective value:
shield.maskProp(
  Property.of<number>('resistance.fire'),
  (_p, v) => v + 0.2,
);
```

Free as a side effect: `maskProp` lets equipment / buffs / curses
modify the effective value without touching the base, with
ownership-keyed unmask for clean removal.

The hydration story: PropertiedMixin reads `savedProps` from the
template's `data` block. `getProp` lazily auto-initializes prop
options on first read for hydrated entries, so seed YAML can
populate `savedProps: { "resistance.slash": 0.7 }` directly without
an explicit `initProp` call from the host.

### `MaterialApi` query surface

- `materialOf(stuff, detailKey?)` — the bulk + per-Detail lookup.
- `compositionOf(material)` — recursive weight-fraction expansion to
  leaf elements. A pure element returns `{ Fe: 1 }`; steel returns
  `{ Fe: 0.998, C: 0.002 }`; granite (no composition refs in v1)
  returns `{}`.
- `containsElement(material, symbol)` — "does this material's
  recursive composition contain element `symbol`?" Walks
  `compositionOf` and matches against leaf-element symbols.
- `all()` / `findByTag(tag)` — the roster reads, **async**: each awaits
  `MaterialApi.materials().ensureRoster()` itself, then reads `roster()` /
  `byTag(tag)` (load-on-use W10; `findByElement` had no caller and was
  retired in round two).

Future surfaces land as their consumers do. Thermal heat-flow reads
`thermalConductivity` when the Thermal capability arrives; per-material
**damage resistance** returns when combat lands (likely
`MaterialApi.damageResistance(stuff, type, detailKey?)` over the
`resistance.<type>` prop convention above). Fire/electricity surfaces
(`flammabilityOf`, `canConduct`) wait for those channels — and re-add
the underlying material properties as real Quantities at that point,
not as the fake 0–1 scalars that were removed.

---

## Clade — taxonomic scope

`Clade extends Zone` (the *bare* `Zone`, not `SpatialZone`).
`ZoneApi.isFolderClass(/platform/idea/species/Clade)` returns true (it extends
Zone), so taxonomic templates can hold descendants under the
folder/leaf invariant. `ZoneApi.isSpatialZoneClass` returns false
(Clade does NOT extend SpatialZone), so a species member's
`Stuff.zone` reads `null` rather than pointing at its kingdom —
kingdoms aren't spatial.

A Clade has a `name`, a `rank` (`'kingdom'` … `'species'`), a runtime-only
`Set<Species>` of members (populated as Species singletons load) and, since
the species build (2026-12, D11), a **`parent`** — the rung above it, by path,
a constituent (it loads with the Clade, so the chain up to the kingdom is
resident whenever a species is). The four kingdoms have no parent. A Clade
also composes `FieldMarkedMixin` (its **folk name** and **marks**, § *A
creature is named to the rung you can tell*) and `VisibleMixin` (a rung's
plate).

⭐ **The tree is the `parent` chain, never the folder.** A species names its
nearest rung in `clade:` — a kingdom by default, stated by the family kinds
(`kind/animate` · `kind/plant` · `kind/fungus`) and inherited; a family or
genus where a row names one (the cat under `felidae`, the lambret under
`procyonidae`). `Species.getKingdom()` walks `clade` → `parent` to the
`rank: kingdom` rung. The folders stay as the classification's names (the
dossier's Classification row reads them) and decide nothing, so a species
filed outside them (the shade, the cat, the seven fish) sits in the tree all
the same.

Rungs are authored only where something reads them (D16): the four
kingdoms, the hominid rung, and the rungs between a kingdom and the
everyday animals, the wolf, the lambret and the ringtail — ~20 rows in
`species-and-names` at their Linnaean paths. A trade's species cites them by
path.

The four kingdoms:

- `/stuff/idea/species/animalia` — Animalia (*an animal*)
- `/stuff/idea/species/plantae` — Plantae
- `/stuff/idea/species/fungi` — Fungi
- `/stuff/idea/species/constructa` — Constructa

⚠ A Clade is a **taxon**, never a bundle of defaults: a cat `extends:` the
mammal **kind** (sleep hours, the five senses) and sits under the felid
**rung**; neither tree stands in for the other (species plan C5).

---

## BodyPlan — anatomy

> ⭐⭐ **Superseded in shape by [body.md](./body.md)** (organism-biology,
> MR !652): a plan is a list of body-module DOCUMENTS expanded into a
> `Body`; `bodyParts`, `sensoryPorts`, `breathing`, `respires` and
> `lungVolumeL` are no longer authored on the plan — parts carry their
> tissues, senses and breathing. Read body.md first; what follows is the
> history of the authored-plan era and the parts of it still true
> (`slots`, `voice`, `defaultLocomotionMode`; `thermalStrategy` moved to
> the species in the idea-rows build).

`BodyPlan` is a singleton `Idea` declaring the physical anatomy:

- `bodyParts: BodyPart[]` — typed anatomical part descriptors (the
  model layer), declared once on the shared flyweight. Each part:
  `{ key, parent, tissues, governsVital?, severable?,
  innervatedBy?, suppliedBy? }`, with stable dotted `body.*` keys. The
  slot↔part relations live on the slot side (`SlotSpec.bodyPart` /
  `covers`), not on the part — see [vitals.md](./vitals.md).
  Added by the Vitals build — the anatomy *site* + tissue/strength
  substrate. Instances carry only deltas; the resolver lives on
  `VitalsMixin`. See [vitals.md § Anatomy](./vitals.md).
- `slots: SlotSpec[]` — the unified slot universe. Each spec carries
  the canonical slot name (`hand:left`, `back:1`), the mixin an
  occupant must compose (`'WearableMixin'`, `'WieldableMixin'`,
  `'SlottableMixin'`), optional capacity, optional posture
  decoration, and optional user-facing detail keyword. Replaces the
  older `wornSlots: string[]` + `heldSlots: string[]` split (deleted
  outright in the embodiment MR — no shims). See
  [slot.md](./slot.md) for the SlotSpec shape.
- `locomotionModes` — short names of `LocomotionMode` singletons this
  body plan supports: `walk`, `climb`, `swim`, `fly`, … Drives the
  body-plan gate in `LocomotionApi.canTraverseExit`. v1 ships biped
  = `[walk, climb, swim]`, quadruped = `[walk, swim]`, sessile = `[]`.
  See [locomotion.md](./locomotion.md).
- `defaultLocomotionMode` — short name of the mode an organism of
  this body plan defaults to when `movement.defaultMode` isn't set
  (NPCs without `EnvironmentMixin`, fresh avatars). Layer 2 of the
  three-tier chain `LocomotionApi.defaultModeFor(actor)` consults
  (layer 1 is the explicit setting, layer 3 is universe `'walk'`).
  `null` for sessile body plans.
- `sensoryPorts` — anatomy only: `{ modality, count, position }`.
  Indexed against the perception substrate's
  `PerceptionApi.modalityByOrganKey` — `sensoryPort.modality` is the
  organ key (`'vision'`, `'hearing'`, `'smell'`, `'touch'`,
  `'taste'`).

  ⚠⚠ **A port nobody declares is a verb nobody can use, and it fails
  SILENTLY.** `biped` and `quadruped` shipped with vision, hearing and
  smell only — no touch, no taste. The `feel` and `taste` verbs ship,
  their `requiresTouch` / `requiresTaste` validators ship, the modality
  singletons ship, and every character in the world got *"You can't feel
  anything."* forever, because the last link was a line in this list. It
  surfaced only when somebody typed the verb during a live drive. **A
  new modality is not live until some body plan grants it**; both plans
  now declare touch (`circumferential` — skin is all around) and taste
  (`forward`). ESP modalities (`'verbal-esp'`, `'emotive-esp'`) are
  reserved values the substrate accepts but no v1 species declares —
  ESP capability arrives via augment-conferral instead (see
  [augmentation.md](./augmentation.md)). A future telepath species
  (magical empath, alien biological aether receiver) MAY declare an
  ESP modality on its BodyPlan; the substrate handles it.
- ~~`thermalStrategy`~~ — **moved to `Species`** (idea-rows D10:
  physiology lives on the species, and a frog's tadpole and froglet plans
  must not each restate it). The fish, amphibian and arthropod kinds state
  `ectotherm`. It was added by the thermal build (default `'endotherm'`),
  read by `ThermalRegulationMixin` (an
  endotherm defends its setpoint; an ectotherm floats to ambient) and
  by metabolism's Q10 basal scaling. See [thermal.md](./thermal.md).
- `breathableMedia` — the atmosphere tags an organism of this body plan
  exchanges gas in (the [respiration](./respiration.md) medium
  determinant). Default `['air']`; a species **inverts** by authoring
  `['water']` (a fish drowns in air, breathes water). An empty array is
  the breathe-nothing trap, not an opt-out.
- `respires` — the respiration opt-out (boolean noun-form: `isRespiring()`
  / `setRespires()`). Default `true`; `false` (a construct, undead) makes
  the respiration engine never engage a drain — no medium threatens it.

The biped and quadruped body plans also declare a `cranial` slot
(`accepts: SlottableMixin`) — the v1 implant slot the baseline comm
implant occupies via `Avatar.enter`'s bootstrap. Sessile body plans
deliberately omit the cranial slot (plants don't get implants).
See [augmentation.md](./augmentation.md) for the full implant
substrate.

The unified slot universe lets all body-side affordances flow from
one declaration. A quadruped's `back:1` slot
(`accepts: 'SlottableMixin'`) is the slot a saddle's Wearable claim
targets and the slot a rider occupies bareback — same slot, two
consumers. `BodyPlanSlotsMixin` (Pattern B in slot.md) is the
sibling mixin Avatars / NPCs compose to expose the body-plan's
slots through their `Slotted` surface.

**Anatomy only.** Capability — vision range, hearing acuity, scent
acuity — does NOT live here. Humans, dwarves, elves, and orcs all
share the canonical `biped` body plan; their vision profiles differ
on the Species template.

v1 ships three body plans: `biped`, `quadruped`, `sessile`. The
sessile plan is the stand-in for organisms with no agency anatomy
(plants, corals) so `species.getBodyPlan()` never null-checks.

---

## Species — capability

> ⭐⭐ **Decomposed 2026-12 (the species build, MR !889).** A species has exactly the
> capabilities its kind of body has — the material decomposition's pattern (§ *Material
> substrate*), copied whole. The base carries only what a plant, a fungus, an animal and a
> construct can each state; everything else is a **capability** a **class** composes. History:
> § *History* below; the design: [species-slate](../slates/world/species-slate.md) § *The
> species decomposition*.

`Species` (`lib/species/Species.ts`) is a singleton `Idea`,
`SingletonMixin(FieldMarkedMixin(VisibleMixin(Idea)))`. **Nothing instances
the base** — no row names it (`lint:instanceable`); every species row's class
is one in `platform/idea/species/`. The base carries:

- `binomial`, `commonNames`, `variants`, `development`
- `shortDescription`, `longDescription` (from `VisibleMixin`) — the
  species' generic appearance, themed per species; subsumed the former
  `defaultDescription`
- `folkName`, `marks` (from `FieldMarkedMixin`) — what a sense can read
  of this node of the tree; § *A creature is named to the rung you can tell*
- `_bodyPlanPath`, `clade`, `_defaultMaterialPath` — cross-references to
  BodyPlan, the species' nearest rung (`Clade`), Material. ⭐ `clade` is a
  kingdom by default, stated by the family kinds (`kind/animate` ·
  `kind/plant` · `kind/fungus`); `getKingdom()` walks its parents and
  `isAnimate` reads that (it replaced `kingdom`, species D11)
- `body` — how this kind's body differs from its plan (`body:` deltas over
  the body-module catalogue: a tail, horns, hooves, scales)
- **`adultMass` (kg) + `stature` (m)** — the size pair, each `0` =
  *inherit the plan*. See § *Size* below. (`adultMass` absorbed the species'
  old `baseMass`, idea-rows D9; `baseMass` is the body plan's word.)
- `lifecycleStates` — the species' valid set
  (e.g. `['alive', 'dead', 'undead']`)
- `sexDeterminationSystem`, `reproductiveMode`
- `lifespanMin`, `lifespanMax`, `ageCurve`
- ⭐⭐ `adultMass` — **what a grown one weighs, in kg**, and the number
  the body plan cannot give. `BodyPlan.baseMass` is a body-SHAPE default:
  every quadruped shares it, so it cannot tell a cow from a collie.
  `Species.massAt(ageDays)` walks the adult mass back down the
  `ageCurve` — linear from 7 % of adult at birth to the whole of it at
  `matureAt`, flat after — and `Creature.getMass()` seeds from that,
  falling back to `baseMass`. `0` means *this species does not say*.

  ⚠⚠ **Until 2026-09-06 only `biped` authored a `baseMass`, so every
  quadruped and every bird in the realm massed ZERO** — and four
  subsystems read that number (encumbrance for carry capacity,
  metabolism for the Kleiber basal drain, thermal for thermal mass,
  ranching for what comes off a carcass). Nothing threw: `butcher` on a
  healthy cow answered *"there was less on it than you hoped"*, a true
  report about a body that weighed nothing. `Species.authoredMass.test.ts`
  now reads it from the reader's end — every shipped animal species must
  arrive at a real mass by some route.
- `circadianBand` — `diurnal · nocturnal · crepuscular · cathemeral ·
  aperiodic`: when the kind is active, read by the sleep pressure's drain
  and by the rule that puts a body to sleep (`SleepHabit.phaseAt`). On the
  base because plants state it.
- `pays`, `diet` (DietApi-deferred), `innateMixins` — the gated mixins a
  member is born with (read typed by `MixinApi`, no longer duck-typed)

### ⭐⭐ The species decomposition — capabilities and classes

**Capabilities** live in `lib/species/`, each a noun mixin with a `Mixins`
constant and a `MixinApi.has<X>(species)` predicate:

| capability | what composing it says | fields |
|---|---|---|
| `Personhood` | *one of these is a person* — the law's rules about persons apply (terms and consent, the crime rule, defeat not cull, never slaughtered or butchered, no death of old age). ⛔ Not a moral grade. | (name banks moved to culture — `lib/culture/NameBank.ts`), `facultyProfile` |
| `Sentience` | *one of these can suffer* — a **marker**, no field (`Edibility`'s precedent). Read by the species page. | — |
| `Mind` | *it has a mind* | `mind` (the body states that feed it — `[]` for a construct or a shade), `temperament` (§ *A species temperament*) |
| `Senses` | *what it perceives, channel by channel* | `senses` — a map `vision · hearing · smell · touch · taste` → profile; a channel is present by being a key, an empty profile is the human default, absent is absent per channel; the map inherits **by key** ([senses.md](./senses.md)) |
| `Sleep` | *it sleeps* | `sleepNeed`, `sleepBout`, `sleepsStanding`, `sleepDepth`, `cover` → `getSleepHabit()` ([sleep.md](./sleep.md)) |
| `Tractability` | *it can be handled, asked and fed* (the kind's dials; `lib/husbandry/Handling` is the body's state) | `handlingRange`, `biddability`, `feedingStyle` |
| `Habitat` | *it lives in a water* | `habitat`, `habitatByStage` (§ *Habitat*) |
| `Physiology` | *a living body that runs* | `vitalProfile`, blood (`bloodGroups`), `thermalStrategy`, `moultEveryDays`, `smells` (what a living body of it gives off) |
| `Phenology` | *a body on a schedule* | `breeding`, `phenology` |
| `NaturalWeapons` | *it fights with its body* | `naturalAttacks`, `affordedGambits` |
| `Gait` | *it moves in its own way* | `movementVerbs` (`{ walk: slithers }`) |
| `FieldMarked` (the twelfth; on the base and `Clade`) | *this node can be told by something* | `folkName`, `marks` |

**Classes** say what the creature is, each header naming what it composes:

| class | composes | rows |
|---|---|---|
| `Fauna` (abstract, `lib/species/`) | Senses, Sleep, Physiology, Phenology, NaturalWeapons, Gait | — |
| `Insect` | Fauna + Tractability | bee, silkworm (`kind/insect`) |
| `Animal` | Fauna + Mind, Sentience | the wolf, the cricket, every wild kind; the six mind feeds are its initializer |
| `Domesticate` | Animal + Tractability | cat, dog, horses, cattle, goat, sheep, hen, hog, canary, the lambret |
| `AquaticAnimal` | Animal + Habitat, Tractability | the fish, the shore crab, the whale, the bullfrog |
| `Person` | Animal + Personhood | the peoples (`kind/hominid`) |
| `ConstructedPerson` | base + Personhood, Sentience, Mind, Senses (vision, hearing, touch), Gait | the constructed people |
| `Spirit` | base + Personhood, Sentience, Mind, Senses (vision, hearing) | the shade (`kind/animate`, not sapiens) |
| `Plant`, `Fungus` | the base, no capability | every crop, tree, herb; the yeasts, the mushroom |

The kind rows name the class (`kind/animate` → `Animal` with the kingdom,
the lifecycle, flesh and XY; `kind/animal` extends it adding the five sense
channels; `kind/hominid` → `Person`; `kind/insect` → `Insect`); a row may
name a subclass of its kind's.

⛔ **Consumers ask capabilities, never classes**: `MixinApi.hasSleep(species)`
before reading a sleep habit, never whether it is an `Animal`, and never sort
species by folder. ⛔ **Absent is absent**: no row authors `sleeps: false`,
`mind: none`, `sentient: false` or a sense channel set to `none` — a kind
without the capability does not compose it. The retired flags: `sentient`
(→ `Personhood`; every reader meant personhood, none meant suffering),
`sleeps` (→ `Sleep`), `mind: none` (→ `Mind`), `kingdom` (→ `clade`),
`visionProfile` / `olfactoryProfile` / `palate` (→ the `senses` map).

⭐ **A body answers `isPerson()`** (`OrganismMixin`): `hasPersonhood` of its
species, and **true when the body cites a species that is not resident** (fail
closed — § *The species loads WITH the body*). A consumer holding a body asks
the body; one holding a species asks `MixinApi.hasPersonhood(species)`.
`SpeciesApi.isSentient` is deleted; `AccountabilityEvent.sentient` is
`person`.

**`lint:species-classes`** (the `lint:material-classes` shape, five arms):
(a) no production import of a species class except to extend it and no
`/idea/species/<folder>/` prefix sorting — 0; (b) no row key its class does not
declare — 0; (c) no authored not-applicable sentinel — 0 (an empty profile on a
present channel, `hearing: {}`, is not one); (d) composed-but-unauthored
capability fields — a ratchet (484 at merge; the base's own mixins are derived
out of the count); (e) non-person body rows whose `shortDescription` names their
species — a ratchet (25), falling only as rows are reworded.

### ⭐ A species temperament

`Mind.temperament` is the leanings a kind's members start or rest at, in the
shipped `ClaimSeed` shape (an axis and a signed valence). What it **means**
falls out of the other capability, never a flag: a kind **without**
`Personhood` *rests* there (each body's trait position decays back to it — every
minded animal row, ±30, a breed's leaning named at rest); a people's is a light
**seed** (±3) written once as `claim` rows into a new person's ledger, fading like
any evidence. See [trait.md](./trait.md) § *A kind's temperament*.

### ⭐⭐ A creature is named to the rung you can tell

What a viewer calls a creature is the **deepest rung of the tree they can tell
it to**, worked per viewer inside `describeFor` (the rung read,
`OrganismMixin.rungFor(viewer)` → `RecognitionLogic`; the naming ladder's
`kindPhrase` hook). In order:

1. the existing gates — no viewer; cannot perceive → its floor (*some small
   animal*, never *someone* for an animal); masked → baseline;
2. **told wins** — a recognition record whose `believedKind` names a kind
   (true or not);
3. walk species → clade → parent, **deepest first**, and stop at the first
   node the viewer perceives one of the node's **own** marks of now (its
   `sense`, for vision its `detail` against the light; a node with no marks is
   its look, vision at `detail`) **and** either knows (the realm's
   `known-by-sight` list, or three encounters on different game days —
   `identification.familiarAfter`) or has the natural-history band the mark
   asks (`FieldMark.skill`);
4. **mistaken**, derivably — stopped above the species at rung A, and the
   viewer knows exactly one species under A whose every checkable mark the
   target shows: it names that one;
5. the floor — the kingdom's folk name, with a size word by mass (**tiny** <
   1 kg · **small** < 20 kg · none to 200 kg · **large** to 1 t · **huge**
   beyond).

A rung with no folk name is passed over; a tree whose kingdom names no folk
name (plants, fungi, constructs) is not read (named as before). A named animal
reads `Name, <rung>` (*Pilot, something like a cat*) — names stay public
([pets.md](./pets.md)). A person's authored description still outranks the
species word, and an authored description on an animal shows as written (G1b;
`lint:species-classes` (e) counts the leaks). The read is memoized per **frame**
(one message rendered for one viewer).

`known-by-sight` is a document kind (`/stuff/kinds/known-by-sight`); the realm's
row (`/species-and-names/known-by-sight/realm`) lists every animal and crop with
a species row plus the eighteen peoples. A culture's own list is lineage's.
What `look` writes (`BeliefStoreMixin.noteSeen`, run in `PerceptionApi.observe`):
an encounter per kind seen at `detail`, and — for a kind the viewer does not
know by sight — one `natural-history` exercise (the mark's band when read by
skill, `trivial` otherwise), at most once a game day per kind
([advancement.md](./advancement.md)). Telling is `point <creature>` (a
`told` record with `believedKind`); see [belief.md](./belief.md). Marking
is `label`: `LabelledMixin` composes on every Thing (it was garments, plants
and five arcana classes), and **a label replaces the name** — a labelled
bush reads *rose* (G9).

The projection carries the read to the client: a body with no illustration of
its own projects a `rung` descriptor (`{ folkName, node, page? }`), and the card
shows a chip that opens the nearest wiki page at or above the rung
([media.md](./media.md), [wiki.md](./wiki.md)).

The roster (`/stuff/idea/species/...`), installed from the
`@saxonberg/content-species-and-names` content pack — see
[content-packs.md](./content-packs.md). ⭐ **Eighteen peoples, eight
playable** (species build, 2026-12): the playable list is
`config/char-gen.yaml`'s roster — human, elf, dwarf, halfling, gnome, orc,
tiefling, troll ([char-gen.md](./char-gen.md)). The half species are retired
(`semiorcus`, `semieldarinus` — no hybrids as species rows); the elf, dwarf and
halfling binomials were renamed off Tolkien's words (*longaevus*, *robustus*,
*parvus*); the tutor-bot folded into the constructed people. The other ten —
ghoul, ogre, kobold, satyr, sensitivus (the attuned-born), dragonborn,
lizardfolk, catfolk, centaur, the constructed people — have rows, sizes and
anatomy and **no mechanics of their own** until promoted
([species-slate](../slates/world/species-slate.md) § *Two pools and a
ratchet*).

The combat vocabulary (`naturalAttacks`, `affordedGambits`) is now
`NaturalWeapons`'; its meaning is unchanged —
[combat-hooks.md](./combat-hooks.md) § the species vocabulary.

| Path | Body plan | Kingdom | Notes |
|---|---|---|---|
| `animalia/.../homo/sapiens` | biped | Animalia | Human reference. |
| `animalia/.../homo/robustus` | biped | Animalia | Dwarf (char-gen) — scotopic-shifted vision, 400-yr lifespan. |
| `animalia/.../homo/draconicus` | biped | Animalia | Dragonborn (promoted later) — scales and a tail. |
| `animalia/.../homo/longaevus` | biped | Animalia | Elf (char-gen). |
| `animalia/.../homo/infernalis` | biped | Animalia | Tiefling (char-gen) — horns and a tail. |
| `animalia/.../homo/parvus` | biped | Animalia | Halfling (char-gen). |
| `animalia/.../homo/gnomus` | biped | Animalia | Gnome (char-gen) — small/wiry tinker-folk, low-light, ~350-yr; `gnomish` names. |
| `animalia/.../homo/orcus` | biped | Animalia | Orc (char-gen) — broad, keen-nosed, short-lived ~60-yr; `orcish` names. |
| `animalia/.../homo/trollius` | biped | Animalia | Troll (char-gen; 145 kg, 2.2 m) — big/rooted, sun-shy low-light, ~300-yr; the "brute" framing is slander, not biology. Katie's cast. |
| `animalia/.../homo/ghulius` | biped | Animalia | Ghoul (NPC-first) — living people, runs cool, keen nose, `lifecycleStates: alive/dead` (the undead framing is slander). Dr. Vance's cast. |
| `animalia/.../homo/ogrus` | biped | Animalia | Ogre (NPC-first) — enormous, slow, gentle heavy; the "dumb brute" framing is persona, not law. |
| `animalia/.../homo/koboldus` | biped | Animalia | Kobold (NPC-first) — small (18 kg, 0.9 m), scaled and tailed, draconic-kin, nocturnal, runs cool. |
| `animalia/.../homo/satyrus` | biped | Animalia | Satyr (NPC-first) — pastoral hedonist/reveler (bar texture), ~200-yr; horns, hooves and shaggy legs; `sylvan` names. |
| `animalia/.../sauridae/saurus/apricus` | biped | Animalia | Lizardfolk (promoted later) — scales and a heavy tail; the ectotherm arrives with the promotion. |
| `animalia/.../felidae/felis/nyctops` | biped | Animalia | Catfolk (promoted later) — fur and a tail; night vision and scent arrive with the promotion. |
| `animalia/.../equidae/hippanthropus` | biped (its own plan at promotion) | Animalia | Centaur (promoted later) — hooves and a tail, a horse's mass. |
| `animalia/.../lithobates/catesbeianus` | quadruped | Animalia | American bullfrog — non-mammal entry. |
| `ringtail` · `lambret` (species root, `clade:` procyonidae) | quadruped | Animalia | *Bassariscus* and its glowing domestic cousin — the pair the *mistaken* read is demonstrated on; both read *something like a cat* to a stranger. Pilot (the lounge's) is a lambret. |
| `plantae/.../spathiphyllum/wallisii` | sessile | Plantae | Peace lily; monoecious. |
| `constructa/constructa/sapiens` | biped | Constructa | The constructed people (the tutor-bot folded in) — `lifecycleStates: powered/unpowered/destroyed`, `sexDeterminationSystem: 'none'`; sees, hears, feels; no sleep. |

### Why the roster is cast by persona

A species is **casting, not biology.** Pick the species whose
pop-culture persona pre-loads the role the way a character actor
pre-loads a part — say *troll* and the gruff, immovable threshold-guardian
is felt before a line is written; the archetype does the negative-space
carving an NPC author would otherwise chisel by hand. The test for a
cast is that the persona rhymes with the role's *function* (Katie is a
troll because a troll IS a bridge-keeper who decides who crosses).
The gate is **recognizability, audience-relative**: a reference the
player does not hold loads nothing, so casts come from the library this
audience owns — the D&D / Tolkien / NetHack canon, plus the creatures
that crossed into it (naga, kitsune, oni, djinn, ghoul); obscure
folklore is spice, never load-bearing; personas from living traditions
are evoked, not caricatured. Beneath casting sits the *why*: species are
defamiliarized vehicles for group allegory, and the engine fits it
because **prejudice is the belief gap** (how a person is seen vs. who
they are) — a bias is modeled **viewer-side (regard), never as a species
stat**. The craft that keeps it commentary rather than reproduction: the
stereotype must be **false as a law** in the fiction (the essentialism
trap — *orcs really are evil* is a biological alibi); abstract the
dynamic, never reskin one real people 1:1; leave *is it true?*
underdetermined; and no *good one who escaped her kind*. That is why
every NPC-first row above says the "brute" framing is slander, not
biology (the ghoul is the exemplar: the stigmatized death-caste, the
contempt is the cover). The aesthetic that rides alongside: lean into
genre convention hard, up to but not including cliché — ride it, then
swerve before it goes predictable. Source: `species-expansion-slate`.

### What a kind of body smells of, and how it tastes

`Physiology.smells` is what a living body of this kind gives off ([senses.md](./senses.md#one-smell-source-air-nose)):
OU of one kilogram; a plant composes no `Physiology` and gives off none. The palate is the `taste`
channel's profile in the `senses` map (it was `Species.palate`): `spread` multiplies how far
apart its people are born, and `curves` gives any word its own hedonic curve, which is how a
realm authors a species with different tastes ([metabolism.md](./metabolism.md)).

### Why species differ — diversity, not fairness

⭐ **Rewritten 2026-12-13** (the owner: *"yeah rewrite it that way"*), reconciling the earlier *"without ranking"* rule with
the owner's 2026-11-17 direction: *"I'm okay with some asymmetry … I don't really care if some are 'worse' than others"*, and
*"a certain body mass will probably give some species a real advantage … for tasks that require strength or reach."*

**Difference comes from the physics, never from a modifier.** A species differs only by its body — mass, organs, senses,
metabolism, what it can breathe — and the world's physics turns that body into consequences. So **a species can be better at a
task** (a troll lifts more, a catfolk sees in the dark) because the body is better at it, **and pays for it elsewhere** (the troll
eats more, fits worse, pays a higher fare). Nobody balances them: **diversity, not fairness.**

The best differences still create interdependence — a reason to need someone not like you — and some make you need your own kind;
a world with both has real communities *and* real cosmopolitanism. Prejudice lives in the beholder: regard is per-viewer, so
bigotry is authored into specific NPCs and localities and is a fact about the bigot.

**Still refused:**
- **an authored bonus** — a stat modifier is one scale, therefore a ranking;
- **personality as biology** (*naturally greedy / warlike*) — temperament is a fading seed for persons, never a law
  ([species-slate](../slates/world/species-slate.md) § *Species temperament*);
- **a reputation stat** — it would be the game asserting the prejudice is warranted;
- ⭐ **a task closed to a species because of what it is**, unless the body truly cannot do it — a synergy is a tendency, never a
  prerequisite (water-breathers over-represented among divers is fine; a guild that admits only one people is the bigot's, not the
  world's);
- **long lifespans as a player mechanic** (§ *DECIDED — curves without lifespans*).

*Superseded:* *"never how hard you hit"* (mass already lands a harder fist) and the refusal of *a species being best at a job*.
Source: [species-slate](../slates/world/species-slate.md) § The governing rules · § The roster.

---

### ⭐⭐ Size — `adultMass` + `stature`, and why it is one accessor

`Species` carries **`adultMass` (kg)** and **`stature` (m)**, both
defaulting to `0` = *inherit the body plan*, and both read through
**`Species.getBaseMass()` / `getStature()`** which resolve *own → plan →
0*. `BodyPlan` carries the plan-level defaults (`baseMass`,
`baseStature`); `biped.yaml` authors 70 kg and 1.75 m.

⚠ **Before this, no species overrode the plan**, so every playable
species massed 70 kg — a halfling and a dragonborn carried the same
weight, punched with the same energy, ate the same and cooled at the
same rate. Fit cannot key on a constant, which is what forced the fix.

⭐⭐ **They are the KIND's; a body has its own.** `Organism.bornMeasure('stature' | 'foot')` is what one body
was born with: stated on its row (`bornStature`, `bornFoot`), else inherited (`lib/species/Inheritance.ts`: two
parents' scores and its own luck, by the kind's spread and heritability), seeded on `bornKey()` and never stored.
A minted identity and a row there is one of are somebody by their path; a copy staged by a place's `cast:` is told
from the next by its line (`bornLine`); a body nothing tells apart is its kind's mean. `bodyLoci` on the species
(`PhysiologyMixin`) says how members vary, and a row states only what differs. ⭐ So **ask the body**
(`Creature.getStature()`, `getFootLength()`) for how tall somebody is, and the species only for the kind's mean.
Mass is seeded by the square of the height against that mean, so a short person is not read as a fat one.

⭐ **A measure whose ordinary value is 0** (what a mouth makes of salt) is an `OffsetSpec`: it states its `deviation` in its own units,
because a spread is a share of the mean and a share of nothing is nothing. `value()` and `scoreOf()` both go by it, so parents known by
their values still count; were the score read against a mean of 0, both would be ordinary and a child would inherit nothing, without a word.

The draw is kept on the body, transient, with the `KindMeasures` it was drawn by. A species hands out one of those
and retires it whenever it is told otherwise (`setStature`, `setBodyLoci`, its own destruction), so a kept size is
never past a restated kind; a kind that leaves its height to its body plan goes by what the plan has said
(`BodyPlan.getHeightSaid`), and only while it stands. Another species, line or stated height on the body itself is seen on the next read.

⭐ **`stature` is deliberately a SCALAR**, not two axes. Lineage's body
budget already owns *build* via the fat/muscle/bone split at one mass, so
a second build axis here would duplicate it. What stature buys is the
linear half of a fit measurement: with mass it yields a ponderal index,
`girth = √(mass / stature)`, and those two numbers are what a garment is
cut to.

⚠⚠ **And it came back.** `Creature.seedMassFromBodyPlan` read
`species.getBodyPlan().getBaseMass()` — reaching *past* the species
accessor to the plan — so every playable species was 70 kg again, and
stayed that way through the whole textiles/combat/metallurgy run. It went
unseen because the husbandry build's `Species.massAt(ageDays)` answers
first and is correct for **animals** (every ranched species authors
`adultMass`) while no playable hominid does, so `massAt` returns `0` for
exactly the rows whose `baseMass` the next line then failed to read. The
only instrument that saw it is `test:gym`, which is outside `pnpm test`.
⭐ Since idea-rows (D9) a species has ONE mass field: `adultMass`
absorbed the species' old `baseMass` (10 peoples stated one, 24 animals
the other, never both), so `massAt` and `getBaseMass()` read the same
number and a people no longer depends on the fallback line.
⭐ **The rule the relapse teaches: read `Species.getBaseMass()`, never
`getBodyPlan().getBaseMass()`** — the species accessor IS the own→plan→0
resolution, and going around it is going around the species.

| species | fiction | stature (m) | adultMass (kg) | girth |
|---|---|---|---|---|
| gnome | *small, wiry* | 1.00 | 30 | **5.48** |
| halfling | *small… fond of a good meal* | 1.05 | 38 | 6.02 |
| dwarf | *stone-sturdy and stout* | 1.35 | 68 | **7.10** |
| elf | *measured, watchful grace* | 1.80 | 64 | 5.96 |
| half-elf | *elven poise and human drive* | 1.78 | 67 | 6.14 |
| human | *adaptable and ambitious* | 1.75 | 70 | 6.32 |
| tiefling | *horned and ember-eyed* | 1.78 | 73 | 6.40 |
| half-orc | *broad and powerful* | 1.88 | 92 | 6.99 |
| orc | *broad and fierce, short-lived* | 1.92 | 100 | 7.22 |
| dragonborn | *the bearing of an elder wyrm* | 2.00 | 125 | **7.91** |

⭐ **The fiction falls out of the arithmetic rather than being
asserted.** The gnome is *wiry* — the lowest girth of anyone. The
halfling eats well, so it carries near-human girth at 60% of the height,
which is exactly what separates it from the gnome. The dwarf is
third-shortest and fifth-heaviest, so *stone-sturdy and stout* is a
number rather than an adjective. The half-elf sits between elf and human
on both axes, at home in neither.

⚠ **And the size is PAID FOR.** A dragonborn carries and eats ~1.8× a
human and cools more slowly — a real cost for a real benefit, which is
the incomparability the lineage slate wants. **Do not "balance" it
away.**

⚠ Every playable species stays **under** `combat.natural.largeBodyMassKg`
(150), so none silently gains ogre reach; the dragonborn is closest at
125. `scripts/__tests__/species-mass.bench.test.ts` asserts that, prints
the whole derived table (mass · stature · girth · carry capacity · basal
factor · thermal τ · fist scale) and snapshots it — because the other
two gym benches drive **synthetic** body plans and are blind to a
shipped-row change by construction.

⭐ **The lineage seam is this one accessor.** Individual variance arrives
later through `Creature.getMass()` alone, so neither `Species` nor
`BodyPlan` re-opens when it lands — and neither does textiles: garment
fit reads `getMass()` for its girth index, so a lineage-varied body
starts fitting its clothes differently the moment lineage ships, with no
code in either subsystem touched. `Wearable.fit.test.ts` asserts it by
changing only `getMass()`.

### ⭐ Habitat — what a species needs of a water (fishing A2/B8, 2026-09)

`HabitatMixin.habitat` (`Habitat`; composed by `AquaticAnimal`): `tolerances` over the closed
`WATER_PARAMETERS` vocabulary (each a `Tolerance {min?, max?, margin?}`),
`seasons?`, `role` (`bait · forage · predator · apex`), `abundance`
(individuals per km of reach at a perfect fit), `fightRating`, and
`feedsAt?` (`surface · mid · bottom` — where a hook finds it; absent =
anywhere). `fitIn(state, season?) → {fit, limiting}` is **Liebig's
minimum**: each authored tolerance is a factor in `0..1`, the season `0/1`,
the fit their minimum, and the limiter is NAMED — which is the whole
pedagogy of the water read. Unauthored = factor 1 (soil's rule); a null
habitat = 0 (a species without `Habitat` lives in no water). ⚠ `feedsAt` is a habitat fact, deliberately not the pet
`feedingStyle` rung (how an animal takes food from a PERSON); the carp
authors both. `'surface'` was added to `FEEDING_STYLES` for the same carp.
The fishery record that derives a reach's population from this is the
water pack's ([fishing.md](./fishing.md)).

## OrganismMixin — runtime biology

Composing `OrganismMixin` declares: "this Stuff is a member of a
Species, with biological state." The mixin carries:

- `_speciesPath: string | null` — cross-reference to Species
- `bornAt: number` — the birthday, in game-seconds
- `diedAt: number` — `0` while it lives
- `lifecycleState: string` — initial value from the leaf template's
  `data`

### ⭐⭐ The species loads WITH the body (the scan sweep, 2026-10-14)

`_speciesPath` is declared `ref: 'identity:constituent'`, and so are a
species' own `_bodyPlanPath`, `clade` and `_defaultMaterialPath` (and a
Clade's `parent`):
the `TemplateApplier` loads each before the field is set — on mint,
go-live and restore — so `getSpecies()` (a synchronous registry read)
never meets a cold row and no species is booted. ⚠ The belt:
`OrganismMixin.isPerson()` **fails closed** — a body that cites a species
whose row is not resident answers PERSON (consent, blame, no cull). It
was `SpeciesApi.isSentient` until the species build (2026-12). It
answered false until the sweep, which let a collie be butchered on a cold
world. It reads the CITED path through `getSpeciesPath()` — the row the
body names whether or not it is resident — beside `getSpecies()`, which
answers only for a resident one.

### ⭐⭐ Age is a DATE, and what it confers is the whole design

`getAgeDays()` is `(diedAt ?? now) − bornAt`, derived on read and stored
nowhere. There is no counter and no reconcile, and that is not a
micro-optimisation:

**Why lifespan describes the world and never the player** (graduated
from the lineage slate, 2026-09): if aging were real *and* terminal,
lifespan would be the most rankable stat in the game — an elf gets 750
years of play, a human 120, single scale, strictly ordered, and no
countervailing cost can exist, because "more playtime" cannot be made
incomparable with "less." It would be the cleanest violation of the
species doctrine anywhere in the design. So lifespan is for NPC
generations, family trees, and *elves remember the founding*; never a
clock on a player character.

- ⚠ **There is nothing to farm.** An accumulating counter rewards leaving
  a character logged in, or logged out, or simply existing — which is why
  the first cut needed an absence guard and an argument about whose clock
  stops. Arithmetic on a fixed date has no such question.
- ⭐ **A long absence is a non-event.** Nothing to integrate, nothing to
  drop, no stepped walk to bound.
- ⭐ It is the same primitive the herdbook uses for a head born into the
  record (`HeadOverlay.bornAt`), so a lamb and a person are old in one
  way.
- ⚠ **The dead stop.** `setLifecycleState('dead')` stamps `diedAt`, so a
  corpse's age is the age it died at — which is what a forensic read of
  one is asking, and a fact the old counter got by skipping.

**What differs between a player and an NPC is not the clock. It is what
reads it.**

| | the fact | what reads it | what it confers |
|---|---|---|---|
| **player** | `bornAt` | the birthday, milestones, seniority | **nothing, ever** |
| **NPC** | `bornAt` + the species' `ageCurve` | life stage, and in time capability | ability — but ⚠ **never death**, see below |
| **livestock** | `bornAt` (or the herd's founding) + curve | maturity, breeding, cull, the generation interval | the management game |

⚠⚠ **A played human and an innkeeper are the same species row**, so the
authored curve cannot be what tells them apart. `getLifeStage()` returns
`null` for a body somebody plays — always — because **we do not model a
player character's biological arc**. Their age is seniority: a number to
say out loud, never an input to a capability. That is what makes parking
a character worth exactly nothing, and it is why the number can be honest
wall-clock time rather than something defended against being farmed.

⭐ The number stays readable for everybody. It is the *consequence* that
stops, never the telling — a birthday is worth having.

### ⚠⚠ What an NPC author has to know before writing a curve

Two facts, and the second is the one that bites.

**1. The world clock STOPS when the server does.** `WorldClockRegistry.
restore()` re-anchors to `now` and does not add the downtime —
`lastShutdownRealMs` is persisted and passed around but never read to
advance anything. So an outage costs zero game time, for age exactly as
for weather, seasons, soil reversion and herd metabolism. **Nobody ages
through a shutdown.** (This is worth stating because the opposite is the
natural assumption, and designing around a phantom is expensive.)

**2. ⭐⭐ The scale factor is the whole effect.** `DEFAULT_SCALE = 4.25`
(12 until the one-clock build, 2026-12), so:

> **one real year of uptime is about FOUR AND A QUARTER game years** — a
> game year is about a real quarter.

That is the arithmetic to design against, and it is unforgiving:

| species lifespan | visibly old after |
|---|---|
| 15 years (a dog) | ~3½ real years of operation |
| 40 years | ~9 real years |
| 120 years (a human) | ~28 real years |

So author a curve **only on a species whose ageing you actually want to
watch**. A long-lived, persistent, named NPC either wants no curve at all
or wants numbers chosen against that table — not against intuition about
how long a person lives.

⚠ **And age is the one clock-driven quantity with no recovery path.** A
field can be re-cleared, a herd re-fed, a crop replanted; every other
thing the clock drives can be restored by playing. **An NPC cannot be
un-aged.** That asymmetry, not the shutdown question, is what earns age
more caution than soil.

### ⭐ DECIDED — curves without lifespans, for PERSONS

`ageCurve` is live: it gives life stages, and a life stage may confer
ability. **`lifespanMin` / `lifespanMax` do not bite for a person**
(a species with `Personhood`). No person dies of old age.

That is a decision, not an omission, and it should not be quietly
"finished" by a later build wiring `lifespanMax` into mortality for
people. The reason is the table above (decided under 12×, when a human
lifespan was a real decade; at 4.25× the compression is gentler and the
reasoning holds): lifespans that bite mean a named NPC dies inside the
game's operational life, and *"does the innkeeper die, and who replaces her?"*
is a succession problem nobody has solved. **Ability from age, yes; death
from age, not for persons.**

⚠⚠ **Amended by the pets build (2026-09-16, MR !257): it bites for
animals that are not persons.** `OrganismMixin.reconcileSenescence()` calls
`ConditionApi.die(host, 'old age')` when three things hold — the body
reads the new `senescent` life stage, it is **not** a person
(`isPerson()`), and it is past `lifespanMax`.

⭐ The reservation above is untouched by that, and the personhood test is
exactly why. What this section reserved is the **succession problem**:
offices, titles, contracts, a chronicle, and who answers for them when
the holder dies. *None of that is a question about a cat.* So a companion
dying of old age is the requirement this section's caution was never
about, and the boundary is drawn by a structural fact rather than by
anyone remembering to check.

⚠ Two further guards, both asserted: a body with an `Interactive` reads
`getLifeStage() === null`, so a **played** body is excluded before the
personhood test is reached; and nothing drives the reconcile on a
schedule — it rides a beat the host already runs (the `feeds` brain), so
an animal nothing is paying attention to does not age out.

⭐ `senescent` also closes a loop this file left open: `AgeCurveSpec.
senescentAt` shipped with the curve, five species rows author it, and
**nothing read it** until now. An old animal reads old — *grey about the
muzzle and slow to rise* — well before the span ends, so the warning
arrives long before the consequence.

⭐ The lifespan numbers are not inert, though — they are *informational*.
`SpeciesLogic` prints `~120 years` on the char-gen species dossier: a
fact the world knows about a kind of creature, told to a player choosing
one. The world knows how long its people live; it just does not kill them
with it.

⚠ When it is time, it belongs with [mortality.md](./mortality.md) and
needs the succession answer first. The mechanism is ready — `ageCurve` +
`lifeStageAt` is general and extending it is authoring, not engineering.

### ⚠ Two more authored-but-unconsumed `Species` fields

Found by the consequence build's `lint:unconsumed-seams` census (MR!254,
2026-09-10): `lifecycleStates` (plural) is authored on every species (now
through the kinds) and has a live getter, but nothing validates
`OrganismMixin.setLifecycleState()` against it. ✅ The other one,
`_parentCladePath`, is resolved: idea-rows (2026-12) retired it for
`kingdom`, stated on the family kinds and READ — `getKingdom` used to walk
the template path, which left eleven species filed outside the taxonomy
folders (the shade, the cat, the fish) with no kingdom and not animate. The
species build then replaced `kingdom` with `clade` (a species' nearest rung;
`getKingdom` walks its parents).

`OrganismMixin` is composed:

- Via `Creature` — every Avatar is an Organism. ⚠ It used to sit between
  `NamedMixin` and `GenderedMixin`; `NamedMixin` left the creature base
  on 2026-09-10 (a body is not a somebody — it composes on `CastMixin`
  and on `Avatar` now), and `PerceptibleMixin` joined it. See
  [presentation.md](./presentation.md).
- Via concrete plant/NPC subclasses — a houseplant Thing composes
  Organism on its own class.

Detached tissue is **NOT** an Organism. The apple-on-the-ground case
is `Tangible` (made of fruit-flesh) but not Organism — its parent
tree is the organism, the apple is bulk material.

`getSex()` returns `null` by default; when the host also composes
`SexedMixin`, that mixin's override shadows the default through the
standard mixin chain.

---

## SexedMixin — biological sex

`SexedMixin` is biology, not gender. The two compose orthogonally:

- A frog NPC composes `OrganismMixin + SexedMixin` (no gender
  surface — frogs have no pronouns).
- A human Avatar composes `OrganismMixin + SexedMixin +
  GenderedMixin` (sex from biology, pronouns from social
  presentation).

The valid sex set is read from the host organism's species'
`sexDeterminationSystem`. The lookup table:

| System | Valid set |
|---|---|
| `xy`, `zw` | `male`, `female`, `intersex` |
| `environmental`, `haplodiploid`, `dioecious` | `male`, `female` |
| `hermaphroditic-simultaneous` | `hermaphrodite` |
| `hermaphroditic-sequential` | `male`, `female`, `hermaphrodite` |
| `monoecious` | `male-and-female` |
| `none` | (empty — every set call rejects) |

`setSex(value)` rejects values outside the set. `setSex(null)` always
clears the value.

---

## SpeciesApi — dispatch surface

The single entry point for "what is this Organism, biologically?":

- `getKingdom(o)` — the kingdom Clade at the root of the species' `clade`
  chain (stated on its family kind, inherited), or `null`.
- `isAnimate(o)` — the load-bearing predicate. Composes kingdom +
  lifecycle state per the slate's table:

(The plain lifecycle-state reads — `isAlive()` / `isDead()` /
`isUndead()` / `isPowered()` / `isLivingBody()` — are the Organism's own answer and live on
`OrganismMixin` as no-arg instance methods; callers narrow with
`MixinApi.isOrganism` and call `organism.isAlive()` directly. The
2026-07 antipattern sweep removed the thin `SpeciesApi.isAlive(o)`-style
forwarders — a lifecycle-state read belongs to the one object, not an Api
hop. `isInKingdom` went the same way; use `getKingdom(o)` and compare.)

| Kingdom | Actor when |
|---|---|
| Animalia | `lifecycleState ∈ {alive, undead}` |
| Constructa | `lifecycleState === 'powered'` |
| Plantae / Fungi | never (no Agent surface in v1) |

Non-Organism Stuff is never animate. `isAnimate` is what the
verb-level `requires-animate` validator reads.

---

## Animacy gating at the command layer

YAML commands carry an optional top-level `validators: []` array.
Verb-level validators fire **before** field validators with
`context.commandGiver` populated, and short-circuit on the first
failure. The shape:

```yaml
verbs: [say, "'"]
controller: SayController
description: "Say something to everyone in your location"
validators:
  - /lib/command/validators/requiresAnimate
args:
  - name: message
    type: string
    required: true
    greedy: true
```

A `CommandValidator` is a sync `(context: CommandContext) => string |
undefined` — distinct from the field-level
`(value, field, context) => …`.

`requiresAnimate` also declares an async `preload` hook that runs
before the sync validator phase. The preload reads the giver's
cited path (`getSpeciesPath()`, not `getSpecies()`, since that uses
`findByTemplatePath` which would return null for the very
singleton we're about to ensure) and calls `StuffApi.singleton(...)`
for the species template, then for the kingdom and body plan it names.
A cited row that is not there is tolerated — the singleton-not-found error
is swallowed, and `SpeciesApi.getKingdom`'s null answer makes the body not
animate.

This is what lets Clade singletons NOT be bootstrapped: the verb
dispatch that actually needs them ensures them on-demand, and
subsequent dispatches reuse the cached clones. See
[command-routing.md § Validator preload phase](./command-routing.md#validator-preload-phase).

v1 tags `requiresAnimate` on self-action verbs:

- `say`, `dm`, `go`, `get`, `drop`, `open`, `close`, `query`

It does **not** tag passive/meta verbs:

- `look`, `help`, `ping`, `alias`, `var`, `settings`, `player`,
  `focus`

Future verb-level validators (`requires-mobile`, `requires-vocal`,
`requires-hands`) plug into the same machinery.

---


> ⭐ **`Material`'s measured properties and `Species`' combat profile carry a reveal level.** Density, hardness, the conductivities, autoignition and the heats; a species' `vitalProfile`, `facultyProfile`, `innateMixins`, `naturalAttacks` and `affordedGambits`. Identity and natural history stay open — name, tags, the chemistry anyone could look up, diet, lifespan, vision, reproduction. `spoiler: 1` with
> `spoilerName: 0`, so a reader sees which properties exist with the
> values collapsed — **one click, not a lock**, and a reader who set
> `spoiler.appetite` higher never sees a collapse at all. The rule
> the sweep settled on: *collapse what the WORLD measures, never what
> the PLAYER operates.* Levels are declared on the field and therefore
> apply wherever the value surfaces. See
> [wiki.md](./wiki.md) § the reveal model.

---

## Cross-references

Race-build cross-references (`OrganismMixin._speciesPath`,
`Species._bodyPlanPath`, `Species.clade`, `Clade.parent`,
`Species._defaultMaterialPath`, `TangibleMixin._materialPath`) all
follow the same locked shape:

- The persistent field is the **path string**, not a serialized
  instance.
- The getter resolves on each call against live Stuff — sync,
  HMR-safe, no instance cache (a material through
  `MaterialApi.materials().need`, loud when cold).
- The setter accepts the resolved Stuff (or `null`) and stores
  `value?.getTemplatePath() ?? null`.
- No marshaller required — the persistent value IS a string.

This rules out the older marshaller-with-cached-instance pattern
(e.g. `Containable.environment`) — that pattern would break HMR
replacement of singletons.

---

## Future seams

- **Per-species breathing.** A future build will gate movement /
  damage-over-time on a species' compatibility with the surrounding
  atmosphere medium. The biome substrate already resolves the
  current atmosphere via `BiomeApi.resolveAtmosphereFor(scope)`
  ([biome.md](./biome.md)); the species side will add either a
  per-Species `breathableAtmospheres: Set<string>` field or a
  per-atmosphere `breathers` map, alongside the consumer that
  enforces it. Out of scope for v1 — the seam is documented here
  so authoring decisions about atmosphere tags can already account
  for it.

### Deferred by the species build (2026-12)

Each attaches to a capability or a row that now exists:

- **`Binding`** (what pays for a creature's magic) →
  [bestiary-slate](../slates/world/bestiary-slate.md) § 18a; `pays` sits on the
  base, ready to move.
- **What a constructed person suffers** →
  [species-slate](../slates/world/species-slate.md) § *A constructed person
  suffers*; attaches as fields on `Sentience` (today a marker).
- **The promoted eight's mechanics** (dragonborn, lizardfolk, catfolk,
  centaur, …) → species-slate § *Two pools and a ratchet*; each is a capability
  value or a new capability on a row that already exists.
- **Familiarity by culture** → [lineage-slate](../slates/society/lineage-slate.md):
  more `known-by-sight` rows, chosen by the knower's culture.
- **Trades reading their own kinds** (stockmanship for breeds, fishing for
  fish; G10) → a `discipline` on a `FieldMark` (species-slate § *Identifying a
  creature*).
- **Marks for the trade packs' species** → each trade, as its rows are next
  touched; `lint:species-classes` (d) counts the gap.
- **Splitting natural history** → three Discipline rows that `specialize` it.
- **Image prompt composition, pens, commissioning** → go-live #5 over
  `ImageRecipe` ([media.md](./media.md)).
- **Fault lines** (for api-normalization-slate Part 8): `SpeciesApi` keeps
  `preloadAnatomy` (18 callers) though a species is a constituent that loads
  with its body; `IdentifiableMixin` (an item's hidden type) stands beside the
  creature rung read — both write the `IDENTIFICATION` realm and render through
  `recognitionOf`; `RecognitionLogic` now holds two concerns (who, and what
  kind) in one ungated singleton.
- ⚠ **Findings left open:** outside a render frame (chips, keyword matching
  call `describeFor` one at a time) the rung read costs ≈ +40–65 % for animals
  and ≈ 6× for unfamiliar creatures — the look-alike scan resolves the realm's
  list per read. A wolf downed by its wounds (not a poise-contest down) ends at
  incapacitation, not the cull — `handleDown` is the only cull path, as on
  master ([combat.md](./combat.md)).

## See also

- [templates.md](./templates.md) — folder/leaf invariant, the
  `ZoneTemplate` / `LeafTemplate` split, `ZoneApi.isFolderClass`.
- [spatial.md](./spatial.md) — `Zone` / `SpatialZone` layering;
  `ZoneApi.resolveZoneForPath`; null-environment behavior matrix.
- [biome.md](./biome.md) — atmospheric substrate + outward-walking
  chain resolver. Material's prefix-walk shape is the direct prior
  art that `AtmosphericMixin`'s detail walk mirrors.
- [perception.md](./perception.md) — viewer-aware queries; the species'
  `vision` profile (the `senses` map) feeds `VisionModality`.
- [mixins.md](./mixins.md) — composition mechanics for the new
  mixins.
- [quantities.md](./quantities.md) — `Quantity<U>` substrate;
  `Material.density` (`Quantity<'kg/m³'>`), `Material.molarMass`
  (`Quantity<'g/mol'>`), `TangibleMixin.mass` (`Quantity<'kg'>`).
- [roadmap.md](../roadmap.md) — v1-deferred work (death/resurrection
  flow, DietApi, tissue authoring at the Detail level,
  polymorph, genetics, character-creation UI). Each will land with
  its own fresh slate when the build starts.

## ⭐ `Muscle` — the Material subclass that is meat

`MuscleMixin` + `platform/idea/material/Muscle` (the capability-kind
pattern) carry one field, `work` — *how hard this muscle worked in life*,
`0..1` — from which a cut's texture derives, and which nothing authors on
the cut. Rows live at `/stuff/idea/material/tissue/muscles/<name>`, a
sibling folder because `tissue/muscle` is an existing leaf.

⚠ Not a field on `Material`: granite did not work, and every reader would
have had to guard on a tag. ⚠ Not a reuse of `toughness`, which is the
blunt channel's MJ·m⁻³ — reusing it would make a shank harder to *bruise*
than a loin in a fight. See [butchery.md](./butchery.md).

## ⭐ The body's own tissues (organism-biology D4)

The integument, the teeth and the named organs needed real materials, and
they are **rows under existing kinds — no new kind class**. In
`base-library`'s `/stuff/idea/material/tissue/`: `keratin` (`Horn` — hoof,
claw, beak); `chitin`, `cartilage`, `dentine`, `enamel`, `ivory`, `fur`,
`feather`, `scale` (`StructuralTissue`); `skin` (`Hide`); `shell` (`Stone`,
eggshell's kind); and `kidney`, `eye`, `udder`, `gonad`, `swim-bladder`
(each `extends:` the `organ` row) — named organ tissues, so each can name what it comes off as
([butchery.md](./butchery.md)). Pack rows: `blubber`, `spermaceti`,
`whale-oil` (`trade-fishing`; whale oil carries lamp oil's kind and tags,
so a lamp burns it with no code) and `silk-gland` (`trade-sericulture`).
Each authors every field its kind's capabilities expect. ⚠ The shore crab's
carapace, once authored as `bone`, is `chitin` with a `plate` integument.
No tissue row carries a dielectric yet — that is the mana economy's seam.


## History

- **2026-11 — the material decomposition.** `Material` had grown to ~80 fields over every build that
  needed a property (a granite row carried heat of combustion, edibility and seasoning days, set to
  "not applicable"), and each capability pulled out before (`Radioactive`, `Odorous`, `Muscle`)
  needed a combination class the moment a second met it (`OdorousConsumableMaterial`). The build
  split the class into the capabilities and the kinds above, re-homed all 389 rows, retired the
  `edibility` flag (composing `Edibility` is the fact), the platform `Material` twin and the four
  combination classes, and fixed the defects the census found (lye and saltpeter "edible", two
  `iron`s, metals holding water, `chemistry:` never applied). MR !555; the census and the tree's
  first draft are [material-decomposition-slate](../slates/tech-debt/material-decomposition-slate.md)
  §§ 7¾–7⅞, and where the build departed from that draft is below.

### The decisions the build made (!555)

- **D12 (W0) `cleanser` stays on the BASE; no Detergency.** The census found sand, chalk,
  vitriol, neutral spirit, naphtha, buttermilk and vinegar all naming a cleanser — cleaning is a
  role many substances play, not one physics. Lens 1: a capability is a property a student can look
  up; "is a cleanser" is not one.
- **D13 (W0) `leaches` → Toxicity** (a toxin release through a face), **`drainSetting` → Kinetic**
  (a timed set). ⚠ Superseded for `leaches` by matter-model-overlaps D11: it moved to
  `Extraction` beside `imparts` — a wall's give is not a poison's claim. Neither is Acidity's / Fusion's physics.
- **D14 (W1 folded into W2b)** No separate narrowing wave: while the base composed everything, a
  predicate was always true, so W1 would have been the same edit twice. The cut's compile errors
  were the census (286 production sites in 83 files), each narrowed behavior-identically — the
  branch the absent field's old default took.
- **D15 (W2a/W2b one commit)** The deleted platform `Material` twin had ~60 test users that
  needed the FINAL compositions to pick their kind, so the placeholder state was never landable.
- **D16 the tree, re-measured.** The planned tree left ~100 (kind, capability) gaps on the
  current 389 rows. Resolved by rule 4 — a capability most members use, or every member physically
  has, moves up; a real minority is a named child: Stone gains Fusion + Kinetic (every mineral melts
  and changes in a fire — so Ceramic carries Kinetic too, contrary to "kinetics on the clay, not the
  brick"); Food gains Perishability, Toxicity, Acidity, Tissue (Toxicity on Food replaces a
  per-drink Brew kind: metabolism reads a toxin list on whatever is eaten); Drink gains Solution +
  Volatility (D11's recorded move-up); Lye, Gas, Water, Salt, Soap, Lipid, Polymer, SolidFuel,
  Finish gain what most members author. New children: `NonMetal` (carbon, sulfur), `Crystal`
  (quartz), `Soil`, `Plaster`, `Acid` (vitriol), `FuelGas`, `ToxicAlloy` (pewter), `Pulp`,
  `EdibleHerb`, `Hide`, `Horn`, `Blood`, `SolidFood`, `Syrup`, `Fat`, `CoatingOil`, `Resin`.
  `RadioactiveMetal` extends `ToxicMetal`. (⚠ idea-rows W3 retired `ToxicMetal`, `ToxicAlloy` and `CoatingOil`: whether a metal poisons or a finish burns is its figure, so `Metal` composes Toxicity + Extraction, `Finish` composes Combustion + Volatility, and `RadioactiveMetal` extends `ElementalMetal`.) `Ore` is Stone + Mixture (its composition is what a smelt
  reads; the mineral formula was dropped — exclusive identity). `Soap` is Organic (a salt of a fat)
  and keeps `Shrinkage`: **the "soap borrows wood's seasoning" defect was not one** — `SoapBar`
  cures by drying over the water model, which is what seasoning is. `Finish`/`Glue` sit
  outside the organic/mineral split (ochre and lead white are mineral). The final table is
  `platform/idea/material/*.ts`, each class's header naming what it composes.
- **D17 minority values stripped (recorded):** metals' `waterAbsorptionCapacity` (the planned
  defect); `nutrients` on non-foods (wood "cellulose", ores "copper", potash "potassium" — no reader
  but metabolism); `tastes` on lye, glycerin, saltpeter, skimmings→(moved to Syrup); blood
  hardness; slip's boiling point; leaf-fat and chalk water absorption; plaster-slurry's smell; the
  ores' formulas. Latex's water share moved from `nutrientAmounts` to `composition` (the mould
  drain reads either) and Polymer composes Mixture. Zero-amount toxin entries are sentinels (every
  reader skips them).
- **D18 `chemistry:` was dead on every row** — not a persistent field, so the applier dropped it;
  the 4 rows with real values were flattened to `formula`/`molarMass`. A defect fixed in passing:
  linen, alum, copperas now report their chemistry.
- **D19 one iron:** the dyeing pack's `iron` is copperas (FeSO₄) — renamed `copperas`, kind
  `Salt`; the dyer's word stays "iron" and `MordantController` maps it.
- **D20 identity** — Element and Compound each carry their own `molarMass` + `getChemistry()`
  (no shared helper; exclusive by construction). Readers ask `hasElement || hasCompound`.
- **D21 sentinel refusal in setters is NOT built.** Gate arm (c) refuses an authored sentinel at
  lint time; a runtime throw would also refuse a test or a child override clearing a parent's
  value. One place, the gate.
- **D22** `description:` on vitriol and quicklime was an orphan key (materials read by
  `appearance`) — kept as a YAML comment.
- **D23 gate (d)** measured 6,057 composed-but-unauthored fields at the cut; ceiling pinned there.

- **2026-11-11 — load-on-use round two (MR !575).** The material roster
  left the boot: `MaterialCatalogue` lost its `onCreate`, its row and its
  boot line and became the `singletonSync` door `MaterialApi.materials()`
  (`ensure`/`need`/`peek`/`ensureCited`/`ensureRoster`). Every material
  loads by its holder, a constituent relation, the act that names it, or
  the roster (§ A material loads when something reaches it); class
  constants became authored row fields; `findByElement` was retired. In
  its review (W10) `all()` / `findByTag()` became async and load the
  roster themselves; the roster is deliberately not a boot `needs`.

- **2026-12 — the species decomposition (MR !889, `a8316850e0..afe4615ce5`).** `Species` had grown
  to ~45 fields in one class (`platform/idea/species/Species.ts`, 2,195 lines), with `sentient`,
  `sleeps: false` and `mind: none` as "not applicable" sentinels. The build copied the material
  pattern whole: the base to `lib/species/Species`, eleven capability mixins + `FieldMarked`, nine
  classes (§ *The species decomposition*), all 97 rows in 14 packs re-classed in one commit (W1,
  proved by a 47-key golden over every concrete row), and `lint:species-classes`. On that footing:
  the launch roster (eight playable, the half species retired, three binomials renamed, four new
  peoples, sizes and anatomy for six), hearing and touch as a kind's profiles, a species
  temperament, the rung read and the living tree (`Clade.parent`, folk names, marks,
  `known-by-sight`), telling (`point`) and introductions (`AcquaintanceMixin`, the channel
  introduction), and the image genealogy's data half (now the `illustration` document's `depicts` / `recipe` — media.md).

### The decisions the build made (!889)

- **`sentient` meant personhood everywhere.** Seventeen readers (terms, consent, the crime row,
  cull vs defeat, slaughter, butchery, senescence, the felt word) — none meant suffering. So
  `Personhood` replaces it and `Sentience` ships as a marker with one reader (the species page).
- **One `Senses`, not five mixins** (owner, *"12 is fine"*): a map keyed by channel, inherited by
  key; `kind/animate` (the kingdom, lifecycle, flesh, XY) was split out of `kind/animal` so the
  shade could have vision and hearing without inheriting five channels it cannot drop.
- **Temperament lives in `Mind`, not its own capability**, and one trait mixin
  (`DispositionedMixin`) moved from `Character` to `Actor` — an animal has a trait position.
- **No capability moved a level** when W1 re-measured the real rows; the animal's six mind feeds
  became the `Animal` class's initializer (the `Mind` default is `[]`), `breeding` went to
  `Phenology`, `circadianBand` stayed on the base (plants state it).
- **Plants used to answer `sleeps: true`** with a sleep habit (85 of 87 rows); `Plant` composes no
  `Sleep` — a listed retirement, not a reproduction.
- **The rung read lives on the organism** (owner review): `rungFor` is `OrganismMixin`'s; `Stuff`'s
  naming ladder has two `@hook`s (`kindPhrase`, `unnamedPhrase`) and no species word
  ([presentation.md](./presentation.md)).
- **Natural history counts the attempt** (owner, 2026-12-16): a look at an unfamiliar kind
  exercises it at `trivial` when no mark was read by skill — otherwise an untrained viewer could
  never start the Discipline.
- **Gate (d) at 484, not lower**: the lambret's and ringtail's honest values ARE the engine
  defaults, and stating them is a `lint:row-repeats` dead line — the two gates contradict there
  (owner ruling).

## One sex table (row-folders, 2026-12)

`lib/species/SexDetermination.ts` holds the sex-determination systems and `SexDetermination.sexesOf(system)`.
`Organism.getValidSexSet`, enrollment (`EmbodyController`'s options and its validate) and `Login` all read it, so
a people's sexes are the same at enrollment and in the body. The two former tables (`validSexSet`,
`VALID_SEX_BY_SYSTEM`) are deleted. A new test holds every shipped species' system to the table (it found two
medicine plants naming an unknown `hermaphroditic`).
