# Idea rows — implementation plan

The idea pass of the template taxonomy: rename, merge, move or retire 17 idea classes and converge 7 fields;
put every idea row on the class that is true of it (the **B** changes); give placeholder physics its honest
figures; read a species' kingdom from what it inherits; add family kinds; teach arm D that an empty list or map
is a default; make every raw-row reader safe when a row states less; and arm the `idea` branch of
`lint:row-repeats`. It executes [idea-rows-requirements](../requirements/idea-rows-requirements.md).
**Kind:** refactor/sweep. **Leads from:** content, with kernel class changes.

Method is the thing pass's (`git show 7128bbe750:docs/plans/thing-rows-plan.md`): `rows:dump --fold-defaults`
before and after every wave; a pure rename wave proves itself with `rows:diff --class-map` and **zero**
differences; a behavior wave proves itself with a script-generated allow file whose every `(class)` entry
carries a checked `change:`; renames follow D3 and end at the old-name gate; the branch is armed last.

## ⛔ Where the code contradicts the requirements — read first

Found by opening the files (2026-12-04, `reqs/idea-rows` merged with `origin/master` `bc9deff307`).
✅ **All ruled or written into the requirements, 2026-12-05**: X1–X4, X6, X7, X11–X13 and X15 are corrected there;
X8–X10 are gaps G1 and G2, closed below; X5 and X14 are the plan's own (D13, D12). The table is kept as the record
of why the plan reads as it does.

| # | the requirements say | the code says |
|---|---|---|
| X1 | whale oil comes off the petroleum class and *stops being toxic* (B; drive 10) | `trade-fishing/…/material/whale-oil.yaml` authors no `toxicity:`; every reader iterates the row's list (`amount > 0`). **It is not toxic today.** The move is still right (it is a lipid); drive 10 passes on master, so it is a regression step, not a B |
| X2 | varnish, oil paint and printing ink *burn* once `Finish` absorbs `CoatingOil` | no `PigmentPaint` row authors `heatOfCombustion`; only pitch, wood tar and linseed oil (the three `CoatingOil` rows) do. Burning is by figure (`FireLogic.ts` ~696, `Burner.ts` ~788: `!(HoC > 0)` → not fuel), so the merge alone changes nothing. The B needs the figures in *Honest figures* (F7) |
| X3 | concrete moves `Ceramic` → `Plaster` and *keeps its frost damage* | `Plaster` = `MixtureMixin(Stone)` has no `DegradationMixin`; `degradation: { frost: {} }` would be an orphan key (material gate arm b) and an authored frost `decay:` would throw (`Durable.ts` ~376). → D7: `Plaster` composes `DegradationMixin` |
| X4 | a ford, ferry, snowbound or ice crossing is conditional **and wheel-impassable** because of what it is | Ford, ferry and both ice-crossing rows state `wheelPassable: true`, and the lane spine depends on the ford. Only `SnowboundExit`'s two rows are `false`. → D13: conditionality is the class's; `wheelPassable` stays the row's |
| X5 | conditionality becomes a class default | `Exit.bind` (`lib/boundary/Exit.ts` ~1423) writes `this._conditional = opts.conditional ?? false`, so an initializer is overwritten; and the `location_graph` projection reads the exit-kind **row** raw and by its standing rule never an instance (`LocationGraphRegistry.edgesOf` ~1188). → D13: a class static, read in three places |
| X6 | trade disciplines (cooking, butchery, smithing, diving, medicine, mixology, bartending, ropework, retail sales) move to their packs *except any the platform's own verbs or rows exercise* | The platform exercises **seven**: cooking (`DryController` ~173), butchery (`lib/craft/Butcherable.ts`), smithing (three platform joint rows), diving (`Respiration.ts` ~1486), medicine (`Vitals.ts`, `AssessController`, three Condition rows), mixology (`FlourishController` ~57), ropework (five platform joint rows, `Rope.ts`). Bartending and retail-sales have no exerciser, but a platform row names each as an edge (`mixology specializes bartending`, `appraisal specializes retail-sales`), and `lib/advancement/__tests__/seeds.test.ts` fails a dangling edge. **By the requirements' own rule none of the nine moves.** → D15; |
| X7 | an organization's saved `label` must read back under `name` | No organization class composes `PersistableMixin`; nothing saves a `label`. The restart step still reads the name (drive 17) |
| X8 | a counter *serves a scrum as before* / *a line* | `AttendantMixin.discipline` (`lib/attendant/Attendant.ts` ~134) has **no production reader** and no setter; only tests assign it. No row states `line`: the plumbing counter states nothing and takes the initializer. → G1 |
| X9 | `queue` is the counter's word | `AttendantMixin` already has `getQueue()` returning the runtime `_queue` (the people waiting). A persistent field `queue` beside `_queue` is one name for two things. → **G1** |
| X10 | the realm names the bank its houses use | No realm object has a bank field (`Locality`, `Government`); organizations have no address or realm link (`operatingLocations` is the only place link, empty on 19 rows); the only default is the global AppSetting `banking.defaultCustodianBank` (`goodkin`), read by `BankingLogic` alone. The minted stall and the drilling outfit already take the renter's or siter's custodian at mint (`MarketStalls.ts` ~221, `Bailer.ts` ~158). → **G2** |
| X11 | the platform stops shipping Terminus: two localities and two governments move | The platform also ships `ShipRegister/terminus-city`, four `ships/terminus-city/*` rows (`flag: terminus-city`), `settings/reserve.yaml` counters under `/world/terminus/…`, and `compact/constabulary.yaml` lines; the kernel has `DEFAULT_STAGE_FLAG = 'terminus-city'` (`TestHarnessLogic.ts` ~199) and `Gus.ts` ~59. → D16 moves the register and the four ship rows with the governments; the rest is recorded |
| X12 | three species kinds: `animal`, `plant`, `fungus` | The 88th species is Constructa (`constructa/metallica/tutor-bot/mk-iv`). No kind fits it; one row is no family. Its row states `kingdom` itself |
| X13 | 11 hominid rows state `baseMass` | 10 do (the shade inherits the human's) |
| X14 | a zone's saved class must read back | Only `FolderZone`'s path is ever written at runtime (`mkdir` → `TemplateLogic` ~96; `title subdivide` → `TitleSubdivideController` ~85), into `content`. `MintedZone` persists nothing (`ZoneMinting.ts` ~22). `loadClassByPath` has no alias table. → D12 |
| X15 | alcohol dose: whisky 40, gin 19 | True, and wider: the amount is **grams of ethanol per serving** (`Metabolic.ts` ~1739; `getBAC` is Widmark on grams). Whisky, brandy, grappa and the new-makes carry their ABV *percent* as grams; bitters carries 22 g in a 2 ml dash. → F1 |

## ✅ Product gaps (P16) — RESOLVED 2026-12-05

The four gaps this plan returned are ruled by the owner; the requirements carry each. **Nothing is open. A
build agent treats this section as settled.**

| # | the gap | the ruling | where the plan applies it |
|---|---|---|---|
| G1 | the counter's field name collides with the waiting line, and nothing reads the field | **Delete it.** `AttendantMixin.discipline` and its 41 row lines go until something reads it. No `counter` kind, no `queue` field, no drive step | D14; W7 step 5 |
| G2 | nothing in a realm can name its houses' bank | **The bank lines stay as found.** Each house names its bank; the 87 lines stay counted. A realm-level house bank is a non-goal → banking.md | D14; W8's estimate; *Deferred seams* |
| G3 | by the stated rule no trade discipline can move | **None of the nine moves** | D15 |
| G4 | neutral spirit's dose on a 120 ml serving | **A dram-sized serving, 30 ml: 22 g of ethanol at 95%.** Recipes measure by volume and are unaffected | F1 |

## Time to merge (updated 2026-12-05, /finalize)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| drive run 5 (steps 7, 9, 11 + B2 checks 1, 4 re-fixed) | the drive agent's fixes | 35–45 min | run 4's wall time |
| walk | drive green | 15–20 min | no prior run — guess |
| `lint:family` | — | 10 min | code-complete run |
| full suite | — | 40–55 min | this build's run: 36 min to its failures; thing-rows 55 |
| retire requirements + plan, nine-check table | all green | 10 min | — |

→ **≈ 1h50–2h20 to /merge-ready.** Risks: a defect in run 5 (+30 min: fix + one re-run); steps 1 and 14
need the owner's ruling (no time cost).

**Master merges, judged (impact lines):**
- `a0c5749658` (master → !786 soak fixes): brings `lib/slot/Carrying.ts` (full-handed `get` falls through to
  pockets), `lib/social/Contacts.ts` (listener leak), four soak drives, `tools/soak`. · drive/walk: **untouched** —
  no step fills both hands or reads contacts. · suite: re-runs at the next suite moment.
- `ae4eba76bb` (master → !788 one database per worktree): brings `packages/wire/src/runner/boot.ts`,
  `harness/world.ts`, `tools/db-orphans`. · drive/walk: **untouched** — harness boot only (re-boot, don't re-drive).
  · suite: as above.
- ⚠ Both were first treated as "re-drive after the merge" without this look; the owner caught it (2026-12-05).

## The build-3 dependency — a real stop

Organism-sleep (**MR !768**, `origin/build/organism-sleep`, `258fd30215`, not merged at plan time) adds
`/stuff/idea/species/kind/{mammal, hominid, cetacean, bird, fish, amphibian, arthropod}` (abstract, sleep
fields only; `hominid extends mammal`), re-parents about 45 species onto them, adds the species-and-names
dependency to `rejection`, `transport` and `test-fixtures`, and adds five sleep fields to `Species.ts`. This plan
is written against that branch. **W0 merges `origin/master` and checks that `kind/mammal.yaml` exists. If !768
has not merged, the build stops and asks the owner. It does not merge the sibling branch, cherry-pick the
kinds or mint parallel ones.**

## Grounding

Verified by opening each file. Run scripts from `packages/server` with `NODE_OPTIONS= VSCODE_INSPECTOR_OPTIONS=`.
The shell is zsh: wrap multi-word greps in `bash -c '…'`.

**The gate** (`scripts/check-row-repeats.ts`, `scripts/pack-roots.ts`).

- `PASTED_CEILINGS`: `agent: 68`, `thing: 993`, `place: 432`, `idea: null`. Idea measures **4,249 lines in 524
  clusters** (survey census, `idea-clusters.json`).
- `INDIVIDUAL_FIELDS` is one set for every branch; it already holds `name`, `keywords`, `shape`, `profile`,
  `_address`, `mass`, `prices`.
- Arm D's default (`fileInitializers` ~1215, `fieldRulesWithDefaults` ~1368): the nearest class's literal
  **string, number, boolean or `null`** initializer. A non-zero number and a string starting `/` are never
  defaults. An array or object is never one. A field assigned in a constructor, `onCreate` or `postRegister`
  is unknown. An underscore-backed field (`_wheelPassable`, `_conditional`) is invisible under its row key.
- `branchOf` takes the first of `agent|thing|idea|place|location` in the class path, so
  `/platform/idea/place/CartesianZone`, `Locality`, `Building`, `Ship` and every exit count as **idea**, before
  and after the zone move.
- `rows:diff --class-map` and the checked `change:` exist (thing-rows W0).

**A materialized `Template` is already `extends:`-resolved.** `Template._materialize`
(`lib/stuff/Template.ts` ~562) merges the chain, so `tpl.data` and `tpl.class` are effective, and
`findByClass` / `findWhereDataHas` union in rows that inherit (`#inheritedMatches` ~965). So *a kind's line is
never unseen by a raw reader*. What a raw reader cannot see is a **class initializer**, and what it wrongly
sees is an **abstract kind** (no bulk query filters `abstract`).

**Kingdom and animacy.** `SpeciesLogic.resolveKingdom` (`platform/idea/api/SpeciesLogic.ts` ~270) walks
`Template.ancestorPaths(speciesPath)` for a live singleton with `getRank() === 'kingdom'` (a duck test).
`isAnimate` (~76): Animalia and `alive|undead`, or Constructa and `powered`. `Species._parentCladePath`
(`platform/idea/species/Species.ts` ~762, `ref: 'identity:constituent'`) is read only by `getParentClade()`,
whose one caller is `onDestruct`. `buildClassificationRows` (~290) is path-derived and stays so.
`preloadAnatomy` (~107) ensures the ancestor paths, tolerantly.

**Mass.** `Species.baseMass` (~1089; `getBaseMass()` = own, else the plan's) and `Species.adultMass` (~821;
`massAt`). `Creature.seedMassFromBodyPlan` (`lib/creature/Creature.ts` ~977) reads `massAt` first, then
`getBaseMass()`. No hominid row has an `ageCurve`, `development` or `massFactor`, so `massAt` returns the adult
figure unchanged. Other readers: `CombatLogic` ~2364 (`getBaseMass()`), trade-ranching `Herdbook` ~162
(`getAdultMass()`), `HerdRegistry` ~758 (`dryMatterIntakeKgPerDay`, herds only).

**Materials.** 49 kernel classes in `platform/idea/material/`, arcana's `PotionMaterial extends Spirit`.
Compositions that matter here:

| class | composition today |
|---|---|
| `HideHorn` | `Degradation(Solidity(Porosity(Animal)))`; `Hide` = `Perishability(HideHorn)`, `Horn` = `Optics(HideHorn)` |
| `FatOilWax` | `Combustion(Fusion(Volatility(Solidity(Organic))))`; `Fat` = `Edibility(Perishability(FatOilWax))` |
| `Oil` | `Combustion(Fusion(Volatility(Toxicity(Organic))))` |
| `PigmentPaint` | `Extraction(Coating(Odor(Kinetic(Fusion(Solution(Solidity(Toxicity(Acidity(Material)))))))))`; `CoatingOil` = `Combustion(Volatility(PigmentPaint))` |
| `Glue` / `Resin` | `Coating(Odor(Fusion(Kinetic(Material))))` / `Combustion(Volatility(Glue))` |
| `Lye` | `Acidity(Solution(Toxicity(Odor(Fusion(Volatility(Porosity(Kinetic(Mineral))))))))` |
| `Metal` | `Degradation(Solidity(Fusion(Volatility(Mineral))))`; `Alloy` = `Mixture(Metal)`; `ElementalMetal` = `Element(Metal)`; `ToxicMetal` / `ToxicAlloy` = `Extraction(Toxicity(…))`; `RadioactiveMetal` = `Radioactivity(ToxicMetal)` |
| `Food` | `Edibility(Perishability(Toxicity(Acidity(Tissue(Organic)))))`; `Drink` = `Solution(Volatility(Food))`; `Spirit` = `Combustion(Drink)`; `SolidFood` = `Solidity(Porosity(Kinetic(Food)))`; `Syrup` = `Solution(Volatility(Fusion(Kinetic(Food))))` |
| `EdibleSalt` | `Edibility(Perishability(Salt))` |
| `SolidFuel` | `Combustion(Porosity(Solidity(Mixture(Kinetic(Organic)))))` |
| `Plaster` / `Ceramic` | `Mixture(Stone)` / `Degradation(Stone)` |

`lint:material-kinds` (`scripts/check-material-kinds.ts`): (a) nothing outside the tree names a class, so a
merge changes behavior only through which capability a row composes; (b) orphan key = 0; (c) sentinel = 0;
(d) **data gaps 6,170, exactly at its ceiling**. Fields per capability (each a new gap per row that gains it):
Combustion 9, Solution 7, Solidity 6, Volatility 5, Fusion 5, Porosity 3, Kinetic 3, Extraction 2,
Perishability 2, Acidity 2, Toxicity 1, Degradation 1, Mixture 1, Odor 1.

**Organizations.** `OrganizationMixin.name` (`lib/employment/Organization.ts` ~396), `PublisherMixin.label`
(`lib/press/Publisher.ts` ~140; `getLabel()` falls back to the path). Both compose on `OrganizationEntity` and
`BusinessEntity` and nowhere else that was found (W0 confirms). `EmploymentLogic.organizationLabelImpl` (~654)
takes the name, else the label; `PressLogic` ~462 takes the label alone. Rows: `name` 71, `label` 17 (one
both), neither 19. `appointingAuthority` (`Authority.fromData`, `lib/employment/Authority.ts` ~135): a missing
kind or empty path is `null`, which means nobody holds authority. `{ kind: office, office: prime-minister }` is
on 20 `Business` rows and `/compact/executive`. `startsShiftOnHire` (`Organization.ts` ~512, default `false`)
is `true` on 7 rows: all 5 `Company`, the `DrillingOutfit`, the testbed works. `Company` =
`CapTableMixin(BusinessEntity)` (`platform/idea/Company.ts`), no subclass. `call` (`lib/employment/OnCall.ts`):
rota 37, regulars 1, none 68; `lint:menu-staff` forces it where a seat `fulfills`.

**Zones.** `platform/idea/place/{CartesianZone, MintedZone, SphericalZone}.ts`,
`platform/idea/{FolderZone, WireZone, HomeZone, WikiNamespaceZone}.ts`. Rows: 99 · 9 · 1 · 9 · 1 · 1 · 5.
The server's `exports` wildcard `./mud/platform/idea/*` already covers a new `zone/` folder. Path strings in
production code: `scripts/check-location-classes.ts` ~57, ~544; `scripts/check-location-graph.ts` ~95;
`api/ZoneLogic.ts` ~63; `lib/place/ZoneMinting.ts` ~47; `lib/paths.ts` ~105; `api/TemplateLogic.ts` ~33;
`TitleSubdivideController.ts` ~85. Pack importers: trade-mining, ground, trade-quarrying (`CartesianZone`);
water (`MintedZone`). Zones state `address` (`lib/zone/SpatialZone.ts` ~72; 41 rows), localities and places
`_address`.

**Exits.** `_conditional` is the field (`Exit.ts` ~1269), `setConditional` the setter; six rows spell the key
`_conditional`, the ford and the place-embedded exits `conditional`. `lint:location-graph`
(`conditionalKindFindings` ~406) demands `conditional: true` on the row of any class that defines
`refreshCrossing` (only `SnowboundExit` and `IceCrossingExit` do; `FordExit` and `FerryExit` do not).

**Drive ground:** the creamery `hearts-delight/creamery/place/floor`; the hanging carcass
`/trade/cooking/thing/hanging-carcass` (`_speciesPath: /stuff/idea/species/hog`); the general store and
plumbing counters under `terminus/goods-yards`; the stall seed `trade-shopkeeping/…/idea/business/stall.yaml`;
a Duncan Hall dorm room (`eternal/duncan-hall/unit/room`); the shade row
`species-and-names/…/species/shade.yaml` (`extends:` Homo sapiens).

## ⭐⭐ New substrate

| item | ledger row | verdict |
|---|---|---|
| `Species.kingdom` (field, `ref: 'identity:constituent'`) | *a species' kingdom* — generalize | **the old `_parentCladePath` renamed and read**: same shape, same constituent load; stated on kinds |
| `Species.thermalStrategy` | — (requirements: *moves to the species*) | the `BodyPlan` field moved, not added |
| 17 class renames, merges, moves | *a renamed class is a pure rename* | reuse D3 |
| family kinds (about 35 abstract rows) | *a family states its lines once* | reuse; rows, no class |
| arm D reads `[]` and `{}` initializers | *an empty list or map is a default* | generalize `fileInitializers` |
| arm D's raw-reader rule + the raw-reader census (`RAW_READERS` in `check-row-repeats.ts`) | *a catalogue reading raw rows* | generalize; **the table is the gate's own** (a linter carries its own knowledge); no kernel declaration |
| every bulk reader skips `abstract` rows | P20; `ResidencyLogic` ~448 and `LocationGraphRegistry` ~924 already do | reuse the idiom at each site |
| `static conditional` on `Exit` | none | **genuinely new**, one static with three readers (D13). Searched: `Exit.ts`, `Exitable.ts`, `LocationGraphRegistry`, `LaneCatalogue`, `check-location-graph.ts`; `static defaultShape` on the retired `Sack` is the precedent for a class fact as a static |
| ~~retired class paths resolved at load~~ | — | **deleted at review (owner, 2026-12-05): pre-alpha, the world is wiped nightly — no legacy shims** |

No new mixin, Api, logic singleton, hook, document kind, verb, view, reason row or event. P10 (metadata is a
document): no vocabulary is added; kinds are rows of classes that already have rows. P11: no caller branches
on a destination. P12: `kingdom` replaces `_parentCladePath` (deleted, not kept beside it); `adultMass`
absorbs `baseMass` (deleted); `Finish` absorbs `CoatingOil` (deleted). P13: `kingdom` and `thermalStrategy`
are physiology and classification, which `Species`' header names; `static conditional` is *the kind of way
that sometimes is not there*, which `Exit`'s own docblock already claims for the base. P17: no event.

## ⭐⭐⭐ The surface, by kind

- **Api statics:** none added. `SpeciesApi.getKingdom` keeps its signature (no production caller).
- **Mixin methods:** `PublisherMixin.getLabel()` answers its host's `getName()` (both hosts are organizations);
  its `label` field and fallback go. `AttendantMixin.discipline` and `getDiscipline()` are deleted (G1).
- **Class methods:** `Species.getKingdom(): string | null` / `setKingdom`; `Species.getThermalStrategy` /
  `setThermalStrategy` (validated `endotherm|ectotherm`); `Company.getAppointingAuthority()` overrides to
  `{ kind: owners }` when the row states none; `Exit.isConditional()` returns
  `this._conditional || (this.constructor as typeof Exit).conditional`.
- **Protocols, value classes, documents:** none.
- **Fields, per host:** `kingdom` — stated by 3 kinds and the tutor-bot, empty on no species after W5.
  `thermalStrategy` — `ectotherm` on the fish, amphibian and arthropod kinds; default `endotherm` (the
  class's enum initializer). `static conditional` — true on 4 of 17 exit classes; the same honest *no* the
  instance field already gives the rest.
- **Retired:** classes `CoatingOil`, `ToxicMetal`, `ToxicAlloy`; `platform/idea/material/Metal` (moves to
  `lib/material/Metal`); fields `Species._parentCladePath`, `Species.baseMass` + `setBaseMass`,
  `BodyPlan.thermalStrategy`, `PublisherMixin.label`, `AttendantMixin.discipline` + `getDiscipline` (and
  `SERVICE_DISCIPLINES` if nothing else names it), the `_conditional` and zone `address` row spellings;
  methods `Species.getParentClade` / `setParentClade` and its `onDestruct` override, `Clade.addSpecies` /
  `removeSpecies` / `species` (filled only by tests); the row `/stuff/idea/species/hog`; the
  `refreshCrossing`-shape rule in `lint:location-graph` (replaced, D13); `resolveKingdom`'s duck test.
- **The command layer:** the sheet is empty. No view, controller, option or output line changes.
- **Names** checked against the vocabulary: `Finish` (no class or mixin; `Faced` speaks of *coats*, not
  finishes); `Lipid`, `Hydrocarbon`, `Alkali`, `StructuralTissue`, `LiquidFood`, `HearingModality` — free.
  `caterpillar`, `pupa` — free under `BodyPlan/`. `kingdom` — `Clade.rank`'s value `'kingdom'` is the same
  idea, not a collision. `lint:material-classes` replaces `lint:material-kinds`.

## ⭐⭐ A shared mechanism changed — census its consumers

### Census 1 — how a species' kingdom is found

**Readers of the kingdom:** `SpeciesLogic.resolveKingdom` → `getKingdom` (no production caller) and
`isAnimate`. **Readers of animacy:** `lib/command/validators/requiresAnimate.ts` alone, cited by **299 command
views**. `ShadeAvatar.ts` only documents it. `scripts/check-template-census.ts` ~140 lists
`_parentCladePath` as a reference field (rename the entry). Tests: `api/__tests__/species.test.ts`,
`command-animacy.test.ts`, `command-affordances.test.ts`, `Species.test.ts`, `Clade.test.ts`,
`Shade.composition.test.ts` (stamps its shade under `animalia/`, which hid the defect), trade-cooking
`butchery.test.ts`, trade-fishing `rows.test.ts`.

**The proof that no animate species stops being so (W0 writes it, W5 runs it).** A scratchpad script computes,
for all 88 species rows on merged master, `before` = the kingdom Clade found by folder, and after W5 `after` =
the effective `kingdom`. It must hold that `before ≠ null ⇒ after = before` for every row, and that the eleven
rows with `before = null` (shade, cat, wolf, hog, brown-trout, carp, eel, grey-mullet, shore-crab,
sperm-whale, sturgeon) have `after = animalia` (the hog row is gone by then: ten). The same table is pinned
as a kernel test over the shipped rows (`Species.kingdom.rows.test.ts`, by file path like
`SleepHabit.rows.test`). Expected `before` today: animalia 31 by folder, plantae 41, fungi 3 or 4,
constructa 1.

**The drive touches it:** steps 0–3.

### Census 2 — what an empty list or map means to the gate

Arm D gains: an initializer that is an **empty array or object literal** is the default `[]` / `{}`; a row
stating exactly that is dead. Non-empty stays never-derivable. Lines it makes dead (survey): `requires: []`
22, `rosterSlots: []` 21, `specializes: []` 15, `conferrals: []` 12, `nameBanks: []` 24, LocomotionMode
`requiresPosture: []` 13 and `requiresBodyPlanMode: []` 5, BodyPlan `slots: []` 10, Condition `signature: []`
10, `operatingLocations: []` 4, `stops: []` 4, `positions: []` 3, `edges: []` 3, `pins: {}` 3, thing-branch
`serverPositionKeys: []` 21+ — about 175 across branches. **It reaches every branch**, so W1 re-measures
`agent`, `place` and `thing` and lowers each ceiling to its new count in the same commit.

**Who reads those fields raw** (so the cut is safe only where the reader also answers empty): Discipline
`requires` / `specializes` / `synergizes` / `conferrals` → `DisciplineCatalogue.stringArray` gives `[]` ✓;
Spell lists → `SpellCatalogue.buildDescriptor` (`d.keywords ?? []`) ✓; `check-material-kinds` arm (c) already
bans an empty list on a capability field. Everything else is hydrated. `rows:dump --fold-defaults` must fold
the same empties (it uses the same derivation), so the `--fix` commit's diff is empty.

⚠ P18: an empty list is neutral, like `0` and `''`; no calibration is lost. The one exception class is a
field whose **`[]` means "none, on purpose" while absent means "inherit"**: a child row clearing a parent's
list. Arm D's reason 2 already keeps it (removing it changes the effective row).

### Census 3 — what a catalogue reads when a row states less (D2)

Every bulk reader of `Template` rows, by grep of `Template.find*` over `server/src/mud` and every pack `src/`:

| reader | query | reads | abstract rows today | class defaults |
|---|---|---|---|---|
| `DisciplineCatalogue` ~171 | `findByClass` | **raw** `key channel label description iscedf requires specializes synergizes conferrals stock` | skipped only because a kind has no `key` | `channel` applied (!782); lists ✓ |
| `SpellCatalogue` ~162 | `findByClass` | **raw** `spellId name keywords targeting description …` | skipped only by a missing `spellId` | `targeting → 'none'` matches the initializer (W0 pins it) |
| `CorpoCatalogue` ~162, ~171 | `findDescendants` | **raw** corpo `key label …`, brand `key name owner category` | not skipped | fallbacks are the key itself; W0 lists `Corpo` / `Brand` initializers against them |
| `GovernmentCatalogue` ~124 | `findDescendants` over `TemplatePathRosters.government` | **raw** `key name …` | not skipped | as above |
| `LocationGraphRegistry.edgesOf` ~1163, `kindDataOf` ~1217 | `findByPath` per exit kind | **raw** `media wheelPassable conditional _conditional` | n/a (by path) | **none applied** — X5 |
| energy `GridCatalogue` ~1078, ~1177, ~1204 | `findByPathInfix` | **raw** `feeders` + descriptor | not skipped | W0 census |
| transport `LaneCatalogue` ~560, ~573 | `findDescendants` | **raw** lane and route descriptors | not skipped | W0 census |
| water `WatercourseCatalogue` ~2015, ~2191, ~2655 | `findDescendants`, `findByPaths` | **raw** watercourse and locality data | not skipped | W0 census |
| `lib/expanse/Expanse.ts` ~864 | `findDescendants` | raw node rows | not skipped | W0 census |
| `MaterialCatalogue.warm` ~190, `ConditionCatalogue.warm` ~133, `ReadingCatalogue.warm` ~151, `AddressRegistry` ~201 | infix / descendants | **hydrated** (`StuffApi.singleton`) | **stood up and refused** — a `console.warn` per kind (material, condition) or a throw (`AddressRegistry` has no catch) | n/a |
| `ResidencyLogic` ~442 | `findWhereDataHas('censusKey')` | hydrated | skipped ✓ | n/a |
| `LocationGraphRegistry.locationRows` ~917 | `findByPathInfix('/')` | class only | skipped ✓ | n/a |
| single-row raw reads this build's fields touch | `Ship.ts` ~1446 (`capTable` of the ship-company seed), `GovernmentLogic` ~155, `ZoneLogic` ~161–267 (zone field inheritance), `CraftingLogic` ~567 (product `register`), `HoldingWarren` ~152 | raw | n/a | none of this build's moved values is among their fields (W0 re-checks `ZoneLogic` against `address` → `_address`) |
| scripts that read rows | `check-openings.ts` ~175, ~549 (`appointingAuthority`, `banksAt`), `check-scaling.ts` ~65 (`thermalStrategy` off the plan row), `check-location-graph.ts` ~436, `check-menu-staff.ts`, `check-template-census.ts` | effective rows (`effectiveRow`) | per script | W5–W7 fix each as its field moves |
| tests that read rows raw | `compact-organizations.test.ts` ~68, `moderators-guild.test.ts` ~52 (`label`), `business-authority.test.ts` ~117 (`banksAt`, `appointingAuthority`), `roster-coverage.test.ts` ~114 (`call`) | raw YAML | — | rewritten with their field |

**The drive touches it:** steps 15 (disciplines, before and after `--fix`), 16 (institutions), 9 and the
restart (materials and conditions warm with kinds present).

### Census 4 — the material merges

A class that gains a capability changes behavior only if some consumer acts on the **composition alone**. All
226 `MixinApi.has<Capability>(` sites were read. **Inert when unauthored** (the figure is `0`, empty or null and
the site guards on it): Combustion 18, Toxicity 8, Extraction 3, Perishability 4, Fusion 34 (nothing melts at
a melting point of 0), Solidity 28 (no division by hardness), Volatility 15, Kinetic 15, Acidity 10,
Solution 34, Tissue 2. **Composition alone decides** in three places, none of which a merge crosses wrongly:

- **Edibility** (`Tangible.ts` ~359, `Eating.ts` ~163, `CraftingLogic` ~688, ~2140, `Bonded.ts` ~799, labels):
  no move adds or removes it (butter → `Fat`, salt, cheese → `SolidFood`, liqueurs → `Spirit` all keep it;
  wine vinegar → `LiquidFood` keeps it).
- **Degradation** as a legality gate (`Durable.ts` ~376, `Assembled.ts` ~1466, `Degradation.ts` ~185): bites
  when a class **loses** it. Concrete (D7). Kermes leaves `Herb` (no Degradation) for `StructuralTissue`
  (has it): a gain, inert.
- **Mixture**: `waterShare()` is 1 for a `water`-tagged row with no composition (`Mixture.ts` ~59). Concrete
  is not tagged water.

What each merge does and does not do:

| move | gains (inert unless authored) | loses → lines that become orphans |
|---|---|---|
| `Finish` = `PigmentPaint` + Combustion + Volatility | nothing burns until F7 authors a figure | — |
| metals gain Toxicity + Extraction | lead and pewter keep `leaches`; no metal row authors `toxicity` | — |
| `Hydrocarbon` gains Solidity | asphalt, paraffin author hardness (F6) | — |
| whale oil → `Lipid` | Solidity | Toxicity: nothing authored (X1) |
| butter → `Fat` | Combustion, Fusion, Volatility, Solidity | Toxicity, Acidity, Tissue: W0 lists butter's authored keys under each |
| ash, spent ash → `Alkali` | the alkali capabilities | Combustion, Solidity, Mixture: **zero** authored keys (the hopper reads the `potash` tag and the heap's makeup, `trade-chandlery/src/thing/Hopper.ts` ~49, `trade-fuel/src/thing/Ash.ts` ~113) |
| salt loses Perishability | — | `spoilActivationEnergy: 60000`, `waterActivity: 0.15` on `food/salt` (deleted). Three behaviors switch off: the freshness clock and payload (`Freshness.ts` ~708), a hand's inoculum (`CraftingLogic` ~1158), *this build is perishable* (~2948). It never grew (0.15 is under the 0.60 floor) |
| liqueurs → `Spirit` | Combustion; they author the figures (F1) | — |
| cheese, sugar, fruit → `SolidFood` | Solidity, Porosity, Kinetic; real hardness (F6) | — |
| concrete → `Plaster` | Mixture | Degradation — restored by D7 |
| fish skin, hide scraps → `Hide` | Perishability; they author the hide's spoil figures (F8) | — |

**The data-gap ceiling rises.** Arm (d) counts every composed-but-unauthored field. Estimated: `Finish`
+14 × 21 rows ≈ +290; metals +3 × (rows on `ElementalMetal` and `Alloy`, about 25) ≈ +75; `Hydrocarbon`
+6 × 9 ≈ +55; the re-homed rows about +80; kinds lower it wherever a kind authors a field for its family.
W3 and W4 measure it. **The caller audit is this census**: no consumer acts on a gap. A rise in a
game-code ratchet is the owner's to accept (R2).

**The drive touches it:** steps 6–12.

### Census 5 — row queries of every value that moves off rows (P20)

| value | moves to | row queries of the field | action |
|---|---|---|---|
| `reproductiveMode: sexual` | `Species` initializer | none (`SpeciesLogic.buildDossier` reads the live species) | none |
| `startsShiftOnHire: true` | `Company` initializer | none (`EmploymentLogic` ~799 reads the live house) | none |
| `appointingAuthority` owners | `Company` method | `check-openings.ts` ~175; `business-authority.test.ts` | both learn the class answer for a `Company` row |
| `appointingAuthority` prime minister | `crown-outfit` kind | the same two (effective row ✓) | the test reads effective rows |
| `conditional` | `static` on four exit classes | `LocationGraphRegistry.kindDataOf`; `check-location-graph.ts`; transport `LaneCatalogue` ~660 (reads the stored edge) | D13 |
| `kingdom` | species kinds | none by data field | — |
| species family facts | species kinds | `check-scaling.ts` (plan rows) | reads the species' effective `thermalStrategy` |
| `progression` | `toxin`, `infection` kinds | `ConditionCatalogue.warm` stands every row up | skips abstract |
| material family figures | material kinds | `MaterialCatalogue.warm` | skips abstract |
| `iscedf`, `synergizes` | arcana `magic` kind | `DisciplineCatalogue` | skips abstract explicitly |

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Species kinds: build-3's seven (extended, never paralleled). Kingdom: the
  field that was already there, unread. A class fact visible without an instance: none existed for exits
  (D13). A class default a raw reader applies: !782's `DEFAULT_CHANNEL`.
- **C2 — unifying, or a second head.** Deleted in this build: `_parentCladePath`, `Species.baseMass`,
  `CoatingOil`, `ToxicMetal`, `ToxicAlloy`, `PublisherMixin.label`, `BodyPlan.thermalStrategy`, the hog row,
  the folder walk in `resolveKingdom`, the `_conditional` and `address` spellings. **Survivors:**
  `RETIRED_CLASS_PATHS` (seven zone entries) stands until a content reset rewrites runtime-authored
  `FolderZone` rows — retirement is the content-reset plan's; `Corpo.label` stays (the mark's own field, a
  different class, corpo.md).
- **C3 — generic names.** `Finish`: the requirements' own; it holds what `Coating` lays. None other.
- **C4 — look-alikes after the build.** `Glue` / `Resin` / `Finish` all compose `Coating` (ruled apart).
  `Lipid` and `Hydrocarbon` both burn and melt (ruled: different chemistry). `kind/animal` and the `animalia`
  Clade both say *animal*: the Clade is the classification's folder and name; the kind is what a species
  inherits. Intended; race.md says which is which.
- **C5 — deliberate divergence.** `wheelPassable` stays a row fact while `conditional` becomes the class's
  (X4). `Plaster` gains Degradation rather than concrete staying a `Ceramic`. The modality's lookup name stays
  `sound` and its row path `…/modalities/sound` (a path is an identity; the class alone is renamed, D10).
  Raw readers keep reading raw (the catalogues exist to skip the Stuff layer); they are made safe, not
  converted.
- **C6 — fault lines for the Api pass** (api-normalization-slate Part 8): raw catalogues restate class
  defaults by hand (a derived defaults table would retire `RAW_READERS`); `SpeciesApi.getKingdom` has no
  caller; `Clade` is a `Zone` that holds nothing; the counter's queue order was deleted unread; its return wants a reader first.

## Plan-level decisions

**D1 — Wave order.** W0 tools, census, baselines, drive step 0 → W1 the gate learns (empty literals, raw
readers, abstract skips) → W2 pure renames → W3 material merges and re-homed rows (B) → W4 honest figures and
material kinds (B) → W5 living things (B) → W6 zones, exits, addresses → W7 institutions (B) → W8 arm `idea` →
W9 docs, drive, walk, suite. Fixed orderings: the gate's raw-reader rule (W1) precedes every `--fix`; renames
(W2) precede the behavior waves, which are written in the new names; kinds (W4, W5, W7) precede arming.
Merge `origin/master` before W0 and before W5 (species-and-names) and W7.

**D2 — Raw readers: three rules, one in each place the defect can enter.**

1. **A bulk reader never sees a kind.** Every reader in census 3 skips `tpl.isAbstract()` at its loop, the
   idiom `ResidencyLogic` and `LocationGraphRegistry` already use. Not a filter inside `Template.find*`: the
   author tools (`ls`, `grep`, the CMS) share `findDescendants` and must list kinds.
2. **A raw reader applies its class's defaults itself, pinned by a test** (!782's shape): a local constant
   beside the descriptor builder, and a test that builds the descriptor from a row stating only its identity
   and compares each defaulted field with a hydrated instance's getter.
3. **The gate cannot cut what a raw reader needs.** `check-row-repeats.ts` gains `RAW_READERS`: for each
   raw-read class path, the reader's file and the fields whose default that reader is pinned to apply. On a
   row whose effective class is (or extends) a raw-read class, arm D reports reason `default` **only** for a
   listed field; any other default-equal line is *not dead* and `--fix` leaves it. And a census arm: every
   `Template.findByClass|findByPathInfix|findDescendants|findWhereDataHas|findByPaths` call site in
   `src/mud/**` and pack `src/**` (tests excluded) must be in the gate's site list with its verdict
   (`raw` + class, `hydrated`, or `tooling`); a new site fails with *say whose rows this reads and which
   defaults it applies*. Seeded from census 3.

   Why not a derived defaults table the runtime reads (the general answer): it is a generated artifact and a
   new Api for four catalogues; the ledger chose *the catalogue applies defaults itself*. Logged as C6.

**D2 as built (W1, 2026-12-05).**
- **D2.3's census arm is a verdict column on `lint:template-scans`**, not a second census in row-repeats
  (W0 found that gate already lists every scan site): each `ALLOWLIST` entry says `reads: raw | hydrated |
  tooling`, and a `raw` entry `RAW_READERS` does not name fails. One source of truth: `check-template-scans`
  imports `RAW_READERS` from `check-row-repeats`.
- **`RAW_READERS` is per reader, not per class**: `{ reader, classes, reads: "all" | fields, applies }`. A
  catalogue reads its class's data wholesale (`"all"`); the location graph and the watercourse catalogue read
  a named handful of fields off **any** row (`classes: ["*"]`). Arm D reports `default` on a row only for a
  field every one of its readers either does not read or applies. Kept out on purpose: a lane's and a
  feeder's `name` (an empty name stays `''`, an absent one is the key) and a feeder's `nodes` (absent = not a
  feeder).
- **Pin tests: Spell only** (`targeting`), as W0 found; Discipline's !782 pin exists, and a whole-roster test
  now warms all 99 shipped disciplines from every pack.
- **The abstract skip is `tpl.abstract === true`, not `tpl.isAbstract()`**: about forty tests stub
  `Template.find*` with plain `{ path, data }` objects, and the field reads `undefined` → not a kind on every
  one of them, where the method would throw. `Template.abstract` is a public field on a `Document`, not a
  Stuff, so the inter-Stuff methods rule does not reach it.
- **An empty literal cast to its element type (`[] as Foo[]`) is still the empty default**; a cast keeps
  every other literal a typed placeholder, as before.

**D3 — Rename mechanics** are thing-rows D3, unchanged: `git mv` file and test; rename class and `Base`
alias; rewrite imports (kernel relative, pack by `@saxonberg/server/mud/…` specifier; no `exports` edit —
the wildcard covers `platform/idea/**`); `sed` every row's `class:` anchored `^class: <old>$`; grep
`FromModule(`, `FromTemplate(`, `FromClass(` for the old path; subsystem docs in the same commit, never
`CLAUDE.md` (list its lines in the MR for the sweep); then the old-name gate over
`packages/ e2e/ docs/subsystems/ tools/` for each old **class path, import specifier and `.ts` file path**
(never the bare word: `Oil`, `Drink`, `Lye`, `Metal` are ordinary words). Regenerate
`scripts/__fixtures__/field-meta-golden.json` and the species goldens by their own commands.

Reference census at plan time (W0 regenerates it against merged master and pastes exact counts here):

| old | new | rows | importers (prod · test) |
|---|---|---|---|
| `material/HideHorn` | `StructuralTissue` | 19 | 2 (`Hide`, `Horn`) · 6 |
| `material/FatOilWax` | `Lipid` | 4 | 1 (`Fat`) · 2 |
| `material/Oil` | `Hydrocarbon` | 11 | 0 · 6 |
| `material/PigmentPaint` | `Finish` | 21 | 1 (`CoatingOil`) · 9 |
| `material/CoatingOil` | (→ `Finish`, W3) | 3 | 0 · 3 |
| `material/Lye` | `Alkali` | 7 | 0 · 5 |
| `material/Drink` | `LiquidFood` | 56 | 2 (`Spirit`, arcana) · 9 |
| `material/ToxicMetal`, `ToxicAlloy` | (→ `ElementalMetal`, `Alloy`, W3) | 1 · 1 | 1 (`RadioactiveMetal`) · 2 |
| `platform/idea/material/Metal` | `lib/material/Metal` | 0 | 2 (`Alloy`, `ElementalMetal`) · **56 tests** |
| `modalities/SoundModality` | `HearingModality` | 1 | 1 (`ListenController`) · 3 (+ a gym test) |
| `idea/place/CartesianZone` | `idea/zone/CartesianZone` | 99 | 7 (5 in packs) · 127 |
| `idea/place/MintedZone` | `idea/zone/MintedZone` | 9 | 5 (4 in water) · 13 path strings |
| `idea/place/SphericalZone` | `idea/zone/SphericalZone` | 1 | 1 · 8 |
| `idea/FolderZone` | `idea/zone/FolderZone` | 9 | 3 path strings · 14 |
| `idea/WireZone`, `HomeZone`, `WikiNamespaceZone` | `idea/zone/…` | 1 · 1 · 5 | 0 · 2 |

**D4 — Class renames are pure in W2; merges are W3.** `PigmentPaint` → `Finish` in W2 keeps `CoatingOil`
extending it; W3 folds Combustion and Volatility into `Finish` and deletes `CoatingOil`. `Oil` → `Hydrocarbon`
in W2 keeps its rows; W3 moves whale oil, pine gum and the vapor out and adds Solidity.

**D5 — The material moves (W3), each a `(class)` allowance with a checked `change:`.** The move table is the
requirements' taxonomy plus what W0's key census adds; the script that writes the allow file is its record.

| rows | from → to |
|---|---|
| kermes | `Herb` → `StructuralTissue` |
| fish skin, hide scraps | `StructuralTissue` → `Hide` |
| whale oil | `Hydrocarbon` → `Lipid` |
| butter | `Food` → `Fat` |
| paraffin wax | `Lipid` → `Hydrocarbon` |
| linseed oil, pitch, wood tar | `CoatingOil` → `Finish` |
| papermaking size | `Finish` → `Glue` |
| pine gum | `Hydrocarbon` → `Resin` |
| wood ash, spent ash | `SolidFuel` → `Alkali` |
| the `ToxicMetal` row · the `ToxicAlloy` row | → `ElementalMetal` · `Alloy` |
| cheese ×2, cooking sugar, the fruits, the other solid `Food` rows | `Food` → `SolidFood` |
| wine vinegar | `Food` → `LiquidFood` |
| simple syrup, honey | → `Syrup`; cane juice ↔ raw liquor swap `extends:` (the boiled-down row extends the juice) |
| aperitivo, bitters, bitter liqueur, orange liqueur | `LiquidFood` → `Spirit` |
| turpentine vapor | `Hydrocarbon` → `FuelGas` |
| concrete | `Ceramic` → `Plaster` |
| chalk | `Finish` → `Stone` |

`RadioactiveMetal` = `RadioactivityMixin(ElementalMetal)`. `Metal` composes
`ExtractionMixin(ToxicityMixin(…))` and moves to `lib/material/` (add it to the material gate's
`ABSTRACT_NODES`). **Status-quo checks before each move (the requirements name three):** bone meal stays
`Soil` if any fertilizing code or row reads its capabilities as a soil (W0 greps `bone-meal` and the feed
path); chalk stays a `Finish` if any recipe or `laysCoat` line lays raw chalk; the silkworm egg stays. `Food`
after W3 names only the rows W0's census finds are neither solid, poured nor boiled down (candidates:
cooking's `cooked` and `blend`); each is listed in the slate.

**D6 — `Finish` burns by its figure.** `Finish` = `CombustionMixin(VolatilityMixin(` today's
`PigmentPaint` chain `))`. No guard, no `burns` flag: a finish with no `heatOfCombustion` is not fuel at every
fire site (census 4).

**D7 — `Plaster` composes `DegradationMixin`.** Set plaster and concrete both spall in frost; it is one field
(`degradation`), a gap of one per Plaster row, and it keeps concrete's `frost` line legal. The alternative
(concrete stays a fired `Ceramic`) keeps a row on a class that is false of it.

**D8 — Kingdom.** `Species.kingdom: string | null = null`, `ref: 'identity:constituent'`, the path of the
kingdom's `Clade` row (`/stuff/idea/species/animalia`). A path, not a word: the content graph and the
reference gates see the edge (P18), and the Clade loads as the species' constituent, loud when cold.
`resolveKingdom` becomes `StuffApi.findByTemplatePath<Clade>(species.getKingdom())` with a typed check
(`instanceof Clade` by a type-only import cycle break already used for `BodyPlan`; if the cycle is real, the
Clade's `getRank()` through its declared interface, never `typeof … === 'function'`). `preloadAnatomy`
ensures `species.getKingdom()` instead of every ancestor path. A species with **no** kingdom is a throw at
the gate, not a quiet *not animate*: `lint:instanceable` gains nothing; instead `Species.kingdom.rows.test`
fails any shipped species whose effective `kingdom` is empty, and `isAnimate` keeps its `false` for a body
with no species (unchanged).

Kinds: `kind/animal` (new; `kingdom: …/animalia`, `lifecycleStates: [alive, dead]`,
`_defaultMaterialPath: …/flesh`) becomes the parent of `mammal`, `bird`, `fish`, `amphibian`, `arthropod`
(`cetacean` and `hominid` already extend `mammal`); `kind/plant` (`…/plantae`, sessile plan, plant tissue,
photosynthesis, aperiodic, `[alive, dead]`, monoecious); `kind/fungus` (`…/fungi`, sessile, `asexual`,
`[alive, dead]`). The tutor-bot states `kingdom: …/constructa` (X12). Each kind gains its family facts only
where **every** extending row agrees or the requirements rule it (the peoples' `xy`): the script that writes
the kind lines also writes the allow file, so a row whose effective value would change is either in the
requirements' list (the six `diet: none` crops, the ten `dioecious` peoples, the fungi spellings) or keeps its
own line.

**D9 — `adultMass` absorbs `baseMass`.** Delete `Species.baseMass` and `setBaseMass`; `getBaseMass()` stays
as the one accessor (`adultMass > 0 ? adultMass : plan`), so `CombatLogic` and `seedMassFromBodyPlan` do not
change. The ten rows' key is renamed. Proven neutral: no hominid has a curve, stage or form factor, so
`massAt` returns the same number `getBaseMass()` returned; `Creature.mass.rows.test` asserts each people's
seeded mass equals its W0 value. The only new answer is `dryMatterIntakeKgPerDay` for a hominid, which only
`HerdRegistry` asks, of herds.

**D10 — Living-things renames.** `SoundModality` → `HearingModality` (class and file; the row path and the
lookup name `sound` stay, C5). Body-plan rows `silkworm-larva` → `caterpillar`, `silkworm-pupa` → `pupa`
(trade-sericulture; cited only by `bombyx/mori.yaml`'s `development`, `silk-gland.test.ts` and
sericulture.md; no body stores a stage plan's path — W0 confirms by grep of `getBodyPlanPath` writers).
`fowl` extends `avian` only if `rows:diff` shows `fowl`'s effective data unchanged (else it stays and is
recorded). `thermalStrategy` moves to `Species`, stated `ectotherm` on the fish, amphibian and arthropod
kinds; proof: for every species, `plan.thermalStrategy` before equals `species.thermalStrategy` after (the
W0 table), with `ThermalRegulation.ts` ~1507 and `check-scaling.ts` ~65 re-pointed. Stage plans (tadpole,
froglet, caterpillar, pupa) lose the line: nothing reads a stage plan's strategy (the read goes through the
species).

**D11 — The hog.** The one *Sus domesticus* is trade-ranching's row at
`/stuff/idea/species/animalia/…/suidae/sus/domesticus`. It and its `swine` body plan **move pack**, to
species-and-names, at the same paths (ranched pigs keep their species; the commons owns it; trade-cooking
already depends on the commons — W0 checks `package.json`). `/stuff/idea/species/hog` is deleted; the
hanging carcass and the testbed's `kind-only-animal` cite the commons row. ⚠ A hanging carcass saved before
the build cites a row that no longer exists: `holder_snapshots` is `reset: wipe`, and the restart step runs
on the build's own fresh world; an older database is wiped by the nightly reset. Recorded as R6.

**D12 — Zones move to `platform/idea/zone/`; a saved `FolderZone` still loads.** Pure rename (W6).
`RETIRED_CLASS_PATHS` (old → new, the seven zone paths) is consulted once in the class resolver behind
`StuffApi.loadClassByPath`, so a `content` row written by `mkdir` or `title subdivide` before the build
loads its class. `TemplateLogic`'s `FOLDER_CLASS`, `TitleSubdivideController` and `lib/paths.ts` write the
new path. Zones' `address` key becomes `_address` (`SpatialZone` field renamed; `AddressLogic` ~91
`lookupField('_address')`; `MovingZone`, `Expanse.ts` ~159); no zone is persisted, so nothing reads back.

**D13 — A crossing's conditionality is its class's.** `lib/boundary/Exit`: `static readonly conditional:
boolean = false`; `FordExit`, `FerryExit`, `IceCrossingExit`, `SnowboundExit` state `true`. Read in three
places: `Exit.isConditional()` (instance or class — so `bind`'s overwrite no longer matters);
`LocationGraphRegistry` (a `conditionalClass(row.class)` beside its existing `kindOf`, which already loads
classes: `cls.prototype instanceof Exit && cls.conditional`); `lint:location-graph` (reads the static up the
class chain from source, and its by-shape rule flips: a class defining `refreshCrossing` **must declare the
static**, so the forget-proofing survives and a tidal causeway still needs no kernel edit). The six
`_conditional: true` lines and the ford's `conditional: true` are deleted; a place-embedded edge may still
state `conditional: true` on its spec. `wheelPassable` is untouched (X4). Proof: the `location_graph`
projection's stored edges for the six kinds, dumped before and after (`lint:location-graph` runs the
projection), are identical; `LaneCatalogue`'s compiled lanes likewise.

**D14 — Institutions.** `name` absorbs `label` (17 rows re-keyed; the infirmary window drops its `label`;
`Publisher.getLabel()` → the host's name; `PressLogic` ~462 unchanged in call). `Company`:
`startsShiftOnHire = true` (an initializer, so arm D reads it; the testbed works and the outfit keep their
lines — they are not companies) and the owners authority (a method, D-surface; the five rows' lines deleted
by hand, an allowance each). `crown-outfit` kind at `/world/terminus/idea/crown-outfit` (terminus pack; its
20 businesses are all Terminus') states the prime-minister authority; `/compact/executive` keeps its own line
(another pack, another class). The drilling outfit's seed takes the stall seed's shape
(`{ kind: entity, path: "" }`, filled at mint by `Bailer.ts` ~217); W7 confirms `Bailer` writes it, else the
row stays malformed and is reported. `call` is added to `INDIVIDUAL_FIELDS` (a house's own). `specializes:
""` → `[]` on three rows (then dead under census 2, and cut). **The bank lines are untouched (G2).** **The counter (G1):** delete `AttendantMixin.discipline`, its
`fieldMeta` entry and `getDiscipline()` (`lib/attendant/Attendant.ts` ~126–151); delete the `discipline:` line
on every row whose class composes the mixin — `Stock` 39, `MarketStalls` 1, `AttendancePoint` 2 (scrum,
appointment), `DepotCounter` 1 (`fifo`): W7 re-counts, and the commit message carries the count; rewrite
the eight test files that assign it. ⚠ Only those classes' rows: `discipline` on a `Tool`, `Reading`,
`Mould`, `Recipe`, plant or fraction schedule is the skill and is not touched (the delete script selects by
effective class, never by key). A saved `Stock`'s `discipline` key is dropped at restore (`PersistableLogic`
~848), which is what is wanted. The thing-branch pasted count falls by the cluster (41 of `discipline`'s 68);
re-pin `PASTED_CEILINGS.thing` in the same commit.

**D15 — Disciplines.** The arcana `magic` kind (`/system/arcana/idea/Discipline/kind/magic`, abstract,
`iscedf: "0288"`, no `key`); the 18 rows extend it; the five verb rows keep `synergizes` (5 of 18 is not the
family). `DisciplineCatalogue` skips abstract rows explicitly. **No discipline changes pack** (G3, ruled).

**D16 — Terminus leaves the platform pack.** The two Locality rows, the two Government rows,
`ShipRegister/terminus-city` and the four `ships/terminus-city/*` rows move to the `terminus` pack. Whether
their **paths** change is decided by one census in W7: every citer of `/platform/idea/{Locality,Government,
ShipRegister}/terminus*` and of the keys. If anything keys durable state on those paths (a treasury account,
a register book), the rows keep their paths and only change pack (a pack may ship a row at any path;
`sourcePack` stamps it); else they take `/stuff/idea/…`, which `ADDRESS_ROSTER` and
`TemplatePathRosters.government` must already include (the testbed's rows are there). `rejection` and
`world-seed` state `_address: terminus/…` without depending on `terminus`: an address is a string, not a
row reference, and resolves to no locality without the pack, as today. Left in the platform and recorded:
`settings/reserve.yaml`'s Terminus counters, `compact/constabulary.yaml`, `DEFAULT_STAGE_FLAG`, `Gus.ts`.

**D17 — Kinds, by the thing pass's rule:** three or more rows, in two or more directories or one directory
that is the family's own home, sharing an own line that is a family fact, with a name that is what they are.
A kind in the commons when two packs' rows extend it, in the trade's root when one does. A pack whose rows
extend a commons kind declares the dependency (`package.json` + `pack.yaml`; `lint:pack-extends`): the seven
plant-bearing packs, apiculture, sericulture → species-and-names. The candidate list is the requirements'
surface names; W4 writes the final table here.

✅ **D17 as built (W4) — 19 material kinds, 553 member lines cut.** ⚠ The path is `<root>/idea/material/kind/<family>`,
not `<root>/idea/material/<family>`: `/stuff/idea/material/wood` is already the FOLDER of the woods, and a row there
would break the folder/leaf invariant (a leaf may have no descendants) — the species kinds' `…/species/kind/` is the
precedent. A kind carries a line only where at least three members, and at least 60% of them, state the same value
and every member states the field (so no member gains a line it did not have); a member that differs keeps its own.
Each carried line is copied verbatim from a member, and the kind's class is its members' (one class per kind). Commons
kinds ship in base-library (every member pack already depends on it — `lint:pack-extends` green, no dependency added);
a family one trade owns ships in its root. Generated by `w4/kinds.py` + `w4/mkkinds.py` (scratchpad);
`rows:diff` shows the 19 `(row)` additions and nothing else. Not made: `citrus-juice`, `animal-glue`, `petroleum`,
`soap`, `remedy`, `crystal-sugar`, `sap`, `flesh`, `lees`, `spent-grain`, `dye-plant`, `hard-tissue` (not in the
requirements' name list, so not a surface the owner saw; W8 itemizes what they leave).

| kind | path | ships in | members | lines it carries | lines cut |
|---|---|---|---|---|---|
| `muscle-cut` | `/stuff/idea/material/kind/muscle-cut` | base-library | 11 | `density`, `electricalConductivity`, `hardness`, `nutrients`, `smells`, `specificHeat`, `spoilActivationEnergy`, `tags`, `tastes`, `thermalConductivity`, `toughness`, `waterAbsorptionCapacity` | 129 |
| `wood` | `/stuff/idea/material/kind/wood` | base-library | 12 | `burning`, `electricalConductivity`, `smells`, `specificHeat`, `tags` | 52 |
| `bast-fiber` | `/stuff/idea/material/kind/bast-fiber` | base-library | 9 | `electricalConductivity`, `specificHeat` | 17 |
| `fired-ceramic` | `/stuff/idea/material/kind/fired-ceramic` | base-library | 13 | `degradation` | 13 |
| `glaze` | `/stuff/idea/material/kind/glaze` | base-library | 4 | `coatWord`, `density`, `electricalConductivity`, `hardness`, `specificHeat`, `tags`, `thermalConductivity`, `toughness` | 30 |
| `dairy` | `/stuff/idea/material/kind/dairy` | base-library | 12 | `electricalConductivity`, `nutrients`, `specificHeat`, `thermalConductivity` | 39 |
| `fruit` | `/trade/farming/idea/material/kind/fruit` | trade-farming | 8 | `nutrients`, `specificHeat`, `spoilActivationEnergy`, `thermalConductivity` | 29 |
| `spirit` | `/trade/distilling/idea/material/kind/spirit` | trade-distilling | 13 | `burning`, `density`, `heatOfCombustion`, `servingKg`, `specificHeat`, `tastes`, `thermalConductivity`, `toxicity` | 76 |
| `liqueur` | `/trade/distilling/idea/material/kind/liqueur` | trade-distilling | 4 | `autoignitionTemperature`, `smells`, `tastes` | 10 |
| `wort` | `/stuff/idea/material/kind/wort` | base-library | 6 | `nutrients`, `smells`, `specificHeat`, `tastes`, `thermalConductivity` | 26 |
| `wash` | `/trade/distilling/idea/material/kind/wash` | trade-distilling | 4 | `density`, `nutrients`, `servingKg`, `specificHeat`, `thermalConductivity` | 18 |
| `wine` | `/trade/winemaking/idea/material/kind/wine` | trade-winemaking | 5 | `smells`, `specificHeat`, `tastes`, `thermalConductivity` | 16 |
| `cereal` | `/stuff/idea/material/kind/cereal` | base-library | 6 | `electricalConductivity`, `nutrients`, `smells`, `tastes`, `toughness` | 22 |
| `dough` | `/stuff/idea/material/kind/dough` | trade-baking | 4 | `electricalConductivity`, `nutrients`, `smells`, `specificHeat`, `spoilActivationEnergy`, `waterAbsorptionCapacity` | 21 |
| `cast-iron` | `/stuff/idea/material/kind/cast-iron` | base-library | 3 | `degradation`, `electricalConductivity`, `specificHeat`, `tags` | 12 |
| `water` | `/stuff/idea/material/kind/water` | base-library | 3 | `density`, `nutrients`, `specificHeat`, `thermalConductivity` | 12 |
| `pigment` | `/trade/painting/idea/material/kind/pigment` | trade-painting | 7 | `specificHeat`, `thermalConductivity` | 13 |
| `animal-fat` | `/stuff/idea/material/kind/animal-fat` | base-library | 4 | `nutrients`, `specificHeat`, `tastes` | 9 |
| `potash` | `/stuff/idea/material/kind/potash` | base-library | 3 | `cleanser`, `electricalConductivity`, `thermalConductivity` | 9 |

**D18 — Idea's per-individual fields** (added to `INDIVIDUAL_FIELDS`):
materials — `appearance`, `formula`, `molarMass`, `composition`, `biologicalSource`, `density`,
`meltingPoint`, `boilingPoint`, the latent heats, `nutrientAmounts`, `toxicity`, `ph`, `waterActivity`,
`servingKg`, `work`, `chillsTo`, `castTemplate`, `vapourMaterial`;
species — `binomial`, `commonNames`, `lifespanMin`, `lifespanMax`, `adultMass`, `stature`, `ageCurve`,
`vitalProfile`, `habitat`, `habitatByStage`, `facultyProfile`, `handlingRange`, `biddability`, `smells`,
`variants`, `development`, `body`, `phenology`, `breeding`;
conditions — `observableSigns`, `toxinBehavior`, `pathogenBehavior`; body plans — `modules`, `slots`,
`baseMass`, `baseStature`;
the row-is-the-definition classes (requirements: readings, spells, locomotion modes, modalities) — `speed`,
`costMultiplier`, `noiseLevel`, `medium`, `bodyProfile`, `groundContact`, `refusals`, `modality`, `verb`,
`noun`, `cost`, `castingProfile`, `targeting`, `durationSeconds`, `scope`, `eyeCeiling`, `instrument`,
`instrumentNoun`, `subjectRequires`;
disciplines — `iscedf`, `specializes`, `requires`, `synergizes`, `conferrals`;
zones and localities — `cellSize`, `elevation`, `latitude`, `continentality`, `climateOffsetK`, `_reach`,
`_catchmentKm2`, `_position`, `_radiusM`, `_governmentKey`;
institutions — `call`, `capTable`, `positions`, `rosterSlots`, `owner`, `category`; waters — `site`, `water`,
`bed`, `basin`; `speedKn`; `messageIn`, `messageOut`.
⚠ `smells`, `category`, `scope`, `medium`, `kind` and `discipline` also name thing-branch fields: adding a
name here stops counting it **in every branch**. W8 measures `thing`, `agent` and `place` before and after;
a name that would lower another branch's count by hiding a real family there is left out (`discipline`,
`kind`, `channel`, `label`, `key`, `description` are left out for that reason) and its idea lines are
itemized instead. **Counted on purpose** (the requirements' ruling): `specificHeat`, `thermalConductivity`,
`electricalConductivity`, `hardness`, `toughness`, `waterAbsorptionCapacity`, `spoilActivationEnergy`.

### Honest figures (the drive asserts this table)

Every figure is the cited source's; W4 re-reads each source when it writes the row, and a figure that differs
is corrected **here first**. Mixture rules are stated so a new strength is derivable.

**F1 — spirits.** Strength is not a field; the row states the derived figures. For ABV `a` (volume fraction),
mass fraction `w = 0.789a / ρ_mix`; density from the ethanol–water tables (OIML R 22 / CRC Handbook,
20 °C); specific heat by mass-weighted mixing of ethanol 2,440 and water 4,186 J/kg·K (a stated ideal
approximation — the measured mixture runs higher; Perry's *Chemical Engineers' Handbook*, aqueous ethyl
alcohol, is the check); conductivity by Filippov's rule `k = w₁k₁ + w₂k₂ − 0.72·w₁w₂·|k₂ − k₁|` with ethanol
0.167 and water 0.598 W/m·K (Poling, Prausnitz & O'Connell, *The Properties of Gases and Liquids*, 5th ed.,
§10-12); **dose = serving volume × a × 789 g/L**, serving volume = `servingKg / ρ`.

| strength | rows | ρ kg/m³ | Cp J/kg·K | k W/m·K | dose, 60 ml serving |
|---|---|---|---|---|---|
| 40% | gin, vodka, light and dark rum, tequila, whiskey, blended whisky, grain whisky, brandy | 948 | 3,605 | 0.386 | **19 g** (whisky 40 → 19, brandy 38 → 19) |
| 42% | grappa | 945 | 3,575 | 0.377 | 20 g (was 42) |
| 63.5% (filling strength, Scotch Whisky Regulations practice) | new-make, grain new-make | **903** (W4: 895 corrected — OIML R 22 interpolates 910.9 at 60% and 889.9 at 70%) | 3,215 | 0.282 | 30 g (was 45) |
| 95% | neutral spirit | 811 | 2,570 | 0.178 | **22 g on a 30 ml serving** (`servingKg: 0.0243`; was 45 on 120 ml), G4. W4 greps every reader of its `servingKg` (`MaterialApi.servingKgOf`, `ManualBuild` ~317, the vermouth and compound-gin recipes) and shows each recipe states its own charge; a recipe that takes *one serving* is a stop |
| 44% · 25% · 11% · 40% | bitters (2 ml dash) · bitter liqueur (30 ml) · aperitivo (30 ml) · orange liqueur (20 ml) | 941 · 1,060 · 1,040 · 1,040 (sugared) | 3,540 · **3,300** · 3,700 · **2,950** | 0.367 · 0.40 · 0.48 · **0.34** | 0.7 g · 5.9 g · 2.6 g · 6.3 g (were 22 · 12 · 6 · 14) |

Each `servingKg` is restated at the new density so the serving stays its authored volume. The `spirit` kind
(trade-distilling) carries the 40% row; the `liqueur` kind carries what the four share (the burn, the tags).
Liqueurs gain `autoignitionTemperature` and `heatOfCombustion` on the shipped spirits' own convention
(gin 22 MJ/kg at 40%): pro rata to strength, so orange liqueur takes 22, **bitters 24** (44%; W4 corrected the
22), bitter liqueur 14, aperitivo 6; autoignition is gin's 638 K. ⚠ W4: the liqueurs' heat capacity is by
mass-weighted mixing of ethanol 2,440, sucrose 1,250 and water 4,186 J/kg·K at their sugar (orange liqueur
≈ 24% sucrose by mass → 2,950, not 3,300; bitter liqueur ≈ 20% → 3,300); sugar lowers conductivity (orange
liqueur 0.34). ⚠ The shipped spirits' heats are **not** restated: they decide whether a dram lights, and
changing them is a B nobody listed. If the aperitivo at 6 does not catch at the hearth's temperature, that
is honest (an 11% drink does not flame) and drive 6 uses the orange liqueur, as the requirements do.

**Drive 5's number.** W4 computes it by the game's own Newton cooling (`lib/thermal/Thermal.ts`) for the
staged dram (mass, vessel, ice mass, room 293 K) under Cp 3,605 and k 0.386, in a unit test
(`Thermal.spirit.test.ts`), and writes the temperature here; the drive asserts that number ± the test's
tolerance, and the test also asserts it differs from the Cp 2,400 answer by more than the tolerance (B2).
✅ **W4: 280.4 K, one minute in** (`Thermal.spirit.test.ts`, ±0.3 K). Model: the dram alone, 60 ml at
948 kg/m³ = 0.05688 kg, walled by glass (k 1.0, the same in both runs, so heat capacity is the only
difference), from 293 K into a 273 K ambient — a glass standing in ice. Its τ is about 61 s (Cp 2,400 gives
40 s), so the read is taken at one minute: **280.4 K** honest against 277.5 K on the placeholder. ⚠ Not an
hour: at a dram's τ both read 273 K by then, and a glass that **holds ice** (`CraftVessel.iceKg`) sits at the
ice's melting point while any is left whatever the spirit's Cp — so the drive stages this model (a dram whose
ambient is 273 K) and reads at one minute; a real tumbler's body adds its own capacity and its own number.

**F2 — dairy** (Choi & Okos 1986 composition model, as ASHRAE *Handbook—Refrigeration*, "Thermal Properties
of Foods", uses; composition from USDA FoodData Central): butter (16% water, 81% fat) Cp 2,340, k 0.20,
ρ 911, melting point **305 K** (milk fat's final melt, 32–35 °C), and it extends the `animal-fat` kind for
its electrical figure; hard cheese (37% water, 25% protein, 33% fat) Cp 2,780, k 0.31, ρ 1,090; soft cheese
(52% water) Cp 3,110, k 0.38, ρ 1,050; firm curd (58% water) Cp 3,250, k 0.42. The `dairy` kind carries only
what the dairy **liquids** share.
✅ **W4, butter and the crock.** Butter takes 305 K and a latent heat of fusion of 53 kJ/kg (ASHRAE's butter
figure). So below 32 °C it is a SOLID: in the cool creamery a pat holds its shape (drive 7), and butter left
standing in its crock sets **in** it — the crock is a `CraftVessel`, a container, and the freeze keeps the lump
in a vessel that holds things — as tallow (320 K) already does. A cook melts it in the pan, where every
`category: fat` recipe takes it as a pool; by a hot hearth it runs. W0's warning (*"a melting point would have
it set out of the crock as a lump"*) was a lump IN the crock, not out of it; the one cost is that a bulk
recipe cannot ladle set butter cold — honest (nobody ladles cold butter), and recorded for the drive: step 7
and the dairy drive's `pour churn into butter-crock` run while the fresh butter is still on its freezing
plateau (it banks 53 kJ/kg before it sets, about an hour and a half for the churn's charge in the creamery).
The dairy harness (`trade-dairying/src/__tests__/rows.ts`) strips `latentHeatOfFusion` (its `J/kg` marshaller
is not a v1 test unit; no dairy test melts butter).

**F3 — salts and extracts:** alum, copperas — electrical conductivity of a dry ionic crystal, 1e-10 S/m; Cp
from the CRC molar heat capacities (alum 693 J/mol·K ÷ 474 g/mol = **1,460**; copperas 394 ÷ 278 = **1,420**);
densities their own (alum 1,725, copperas 1,895 — copperas carried alum's 1,750). Tannin — its own row: Cp 1,500, k 0.2, 1e-10 S/m (a dry organic powder).

**F4 — rock:** gypsum k 1.3 W/m·K (dense gypsum rock; CRC / Clauser & Huenges 1995); shell (calcite) k 2.2
(aragonite–calcite range 2–3, the low end for a layered shell).

**F5 — lead finishes:** lead white (basic lead carbonate, 2PbCO₃·Pb(OH)₂) ρ **6,140** (CRC; W4 corrected the
6,700, which is nearer cerussite), Cp 320 — on both `lead-white` and `lead-white-flake`; lead glaze (a lead silicate glass)
ρ 4,500, Cp 500 (CRC; Scholze, *Glass*).

**F6 — the hardness and toughness floor of 1** (58 rows). Mohs for minerals, a Mohs-equivalent for soft
matter by the gate's existing scale (W0 reads `Solidity.ts` for the unit and the two anchors already shipped:
`tissue/muscle` 2 / 3, oak): the eleven muscle cuts take `tissue/muscle`'s 2 / 3 from the `muscle-cut` kind;
beeswax 1 → 0.5 hardness; enamel 5; sand 7 (quartz) with toughness 1 as loose grain; peat, loam, tidal mud,
dough, flour < 1. ⚠ If `Solidity`'s scale has no value below 1 or `isSentinel` bans a fraction, the soft rows
keep 1 and are listed in the slate as *soft matter the scale cannot say* — a recorded limit, not a silent
stand-in.
✅ **W4 — the premise was wrong, re-planned in place.** `Solidity.hardness` is indentation hardness in **MPa**
and toughness **MJ/m³** (shipped anchors: muscle 2 / 3, oak 40 / 60, bone 100 / 6, enamel 300, granite 200,
glass 550, iron 350), not Mohs, and `isSentinel` bans only 0 — fractions are legal. So: beeswax (3) and
enamel (300) were never on the floor; and **sand stays 1 / 1** — the readers (`Deposit.hardnessOf` prices a
heading's carve cost, `OpenWorking`, the weapon response) read the **bulk** aggregate, which a spade meets as
loose grain, and quartz's grain hardness would price sand above granite. Written: the eleven muscle cuts and
`tissue/flesh` take the muscle anchor, 2 / 3 (flesh is the same tissue). **Kept at 1, for the slate** (no
sourced figure on the game's MPa scale; each wants a measured indentation value): peat, loam, tidal mud, the
flours, the doughs, saffron, woad, paper, sawdust, the retted fibers, black pudding, sausage, cane stalk, the
kok-saghyz root, animal fat, leaf fat, organ, raw sugar.

**F7 — finishes that burn** (X2): varnish (a drying oil and resin in turpentine), oil paint and printing ink
(linseed vehicles) take linseed oil's shipped `heatOfCombustion` and `autoignitionTemperature` scaled by
their oil share (varnish 0.9, oil paint 0.4, ink 0.6; linseed 39 MJ/kg, autoignition 616 K — NFPA 325).
Glaze slip, whitewash, gesso and the pigments author none.

**F8 — re-homed rows:** fish skin and hide scraps take rawhide's shipped `spoilActivationEnergy` and
`waterActivity`; syrups' electrical conductivity 0.01 S/m (a concentrated sugar solution conducts two orders
below a salt one; ICUMSA conductivity ash method); asphalt hardness 1, paraffin wax 1 with melting points
their rows already state.

**F9 — lifespans in years:** the bee `lifespanMin` / `Max` 720–1,800 **days** → queen 2–5 years
(`lifespanMin: 2`, `lifespanMax: 5`; a worker's season is its variant's — W5 reads how `variants` carries a
worker's span, and if nothing does, the worker's six weeks is stated where `reconcileSenescence` reads it, or
the step's worker half is recorded as not drivable); the silkworm 40–60 days → 0.11–0.16 years.

## ⭐⭐ Host placement

| item | host | what composing it claims of the other hosts |
|---|---|---|
| `kingdom` | `Species` | every species has a kingdom: 88 of 88 answer |
| `thermalStrategy` | `Species` | every species is one or the other; plants answer the default `endotherm` and nothing asks them (`ThermalRegulation` is the body's) — the same quiet *no* the plan row gave; **for the owner's eye** only as a note, share that answers `ectotherm`: about 20 of 88 |
| Toxicity + Extraction | `Metal` (substrate) | *any metal may leach or poison*: true of copper, lead, zinc; 2 of about 25 rows author it. ⚠ P2's quiet no, **ruled by the requirements** (*toxic metals are a figure*) |
| Combustion + Volatility | `Finish` | *any finish may burn or evaporate*: 6 of 24 author a heat; ruled (*one `Finish`, burning by its figure*) |
| Solidity | `Hydrocarbon` | asphalt, paraffin, coal tar pitch are solid; the liquids author nothing (2–3 of about 9) — ruled |
| Degradation | `Plaster` | plaster and concrete both suffer damp and frost (D7); every Plaster row may answer |
| `static conditional` | `Exit` and four subclasses | 4 of 17 classes true; the base already owned the question |
| owners authority | `Company` | every company is owned through its cap table: 5 of 5 |
| `startsShiftOnHire = true` | `Company` | 5 of 5; reaches no subclass (there is none) |
| species kinds | commons | each kind's lines are true of every extender or the row overrides |

No guard re-narrows a host anywhere in the plan.

## Convention conformance

- **Path pattern and axes:** kinds at `/stuff/idea/material/kind/<family>` (W4: the family folders are taken), `/stuff/idea/species/kind/<family>`,
  `/platform/idea/Condition/kind/{toxin,infection}` (all 50 conditions are the platform's),
  `/system/arcana/idea/Discipline/kind/magic`, `/world/terminus/idea/crown-outfit`. Zone classes at `platform/idea/zone/` (a cluster of seven).
- **Module scope, imports, categories:** no new module category, Api, logic singleton or free helper.
  `Metal` in `lib/material/` is substrate that is only inherited (invariant: nothing instances `/lib/`).
- **American English** in every new name and line (`fiber`, `vapor` in prose; shipped identifiers
  `vapourMaterial`, `turpentine-vapour` are not renamed).
- **P3** refuse/skip/throw: a species with no kingdom fails a rows test, not a silent *inanimate*; an unknown
  `thermalStrategy` throws in its setter; a kind met by a bulk reader is a skip. **P4**: `resolveKingdom`'s
  duck test goes. **P5**: no controller changes. **P6**: no new persisted field in any collection —
  `kingdom`, `thermalStrategy` are template data on singletons (`content`, kept; not in `holder_snapshots`).
  **P7**: the kingdom Clade loads as the species' constituent; no boot entry. **P18**: no non-zero number or
  path is deleted as a default; `reproductiveMode` and `startsShiftOnHire` are an enum string and a boolean
  whose every row of the class agrees or keeps its own line. **P19**: `static conditional` copies
  `Sack.defaultShape`'s shape for its reason — a fact needed without an instance — which holds (the
  projection has no instance). **P20**: census 5.
- **Gates this build must pass:** `lint:family` whole; named per wave — `lint:row-repeats`,
  `lint:material-classes` (renamed), `lint:instanceable` (12, 13), `lint:pack-extends`, `lint:imports`,
  `lint:module-scope`, `lint:mixin-names`, `lint:location-graph`, `lint:location-classes`, `lint:schema`,
  `lint:openings`, `lint:menu-staff`, `lint:template-census`, `lint:scaling`, `lint:test-content`,
  `lint:reachability`, `lint:data-ideas`.

## Waves

Every wave: merge master if D1 says so → baseline dump → the work → `rows:dump --fold-defaults` →
`rows:diff` as the wave states → named gates → `pnpm test:near` → each touched pack's vitest → commit (stage
by name) → push. A `rows:diff` line the wave's generated file does not predict is a stop, not an allowance
to add.

### W0 — the stop, census, baselines, the defect on master

1. Merge `origin/master`. **If `packages/content/species-and-names/content/stuff/idea/species/kind/mammal.yaml`
   is absent, stop and ask.** `pnpm -C packages/types build`.
2. Regenerate D3's table, the 88-row kingdom/thermal/mass table (census 1, D9, D10), butter's and each
   re-homed row's key-by-capability list (census 4), the raw-reader site list (census 3, with each
   catalogue's initializer-versus-fallback table), `PublisherMixin`'s hosts, the body-plan path writers, the
   Terminus citers (D16), and the bone-meal / chalk status-quo greps (D5). Paste the results into this plan.
3. `rows:dump --fold-defaults > $SCRATCH/w0.json`; save `lint:row-repeats`, `lint:material-kinds` and the
   `location_graph` edge dump for the six conditional kinds.
4. **Drive step 0** on master's code (this commit, before any change): a staged shade tries `open door`; the
   cat's and a trout's `isAnimate`. Record the refusals here. If the shade is **not** refused, the kingdom
   work is still done (the cat and fish are), and the finding is written at the top of this plan.

**Commit:** `chore(rows): idea-rows census and baselines`.

✅ **W0 done (2026-12-05).** Census, baselines and drive step 0 on merged master `431ff14abe`; the
defect is confirmed (the shade is refused `open door`). Baselines live in the scratchpad (`w0.json`,
`w0-row-repeats.txt`, `w0-material-kinds.txt`, `species-table-w0.txt`, `w0-raw-inits.txt`,
`w0-template-scans.txt`).

#### W0 results

- **Stop check:** `kind/mammal.yaml` present (!768 merged as `66533173f6`). Seven kinds: mammal, hominid,
  cetacean, bird, fish, amphibian, arthropod.
- **Gate baselines:** arm D 0/0; arm P agent 68 · thing 993 · place 432; **idea 4,283 lines in 532 clusters**
  (not 4,249/524: organism-sleep's rows). Material gate: orphans 0, sentinels 0, data gaps 6,170/6,170.
- **D3 census, exact** (rows · production files naming the path · test files): HideHorn 19·0·6 ·
  FatOilWax 4·0·2 · Oil 11·0·5 · PigmentPaint 21·0·8 · CoatingOil 3·0·3 · Lye 7·0·5 · Drink 56·1·8 ·
  ToxicMetal 1·0·2 · ToxicAlloy 1·0·0 · `platform/idea/material/Metal` 0·0·**41** · SoundModality 1·0·3 ·
  CartesianZone 99·9·128 · MintedZone 9·7·13 · SphericalZone 1·3·8 · FolderZone 9·4·16 · WireZone 1·0·0 ·
  HomeZone 1·0·0 · WikiNamespaceZone 5·0·2. (Kernel material importers are relative `./X`, not counted.)
- **Species (88 concrete):** kingdom by folder — animalia **32**, plantae 41, fungi 3, constructa 1,
  **none 11** (shade, cat, wolf, hog, brown-trout, carp, eel, grey-mullet, shore-crab, sperm-whale,
  sturgeon). `_parentCladePath` stated (effective) on all 88. Plan `thermalStrategy`: endotherm 72,
  ectotherm 10, **no plan/none 6** (the six crops with no `_bodyPlanPath` plan figures). Mass:
  `adultMass` 24, `baseMass` **11 effective** (10 stated + the shade inheriting sapiens' 70), neither 53;
  ghulius, koboldus, ogrus, satyrus, sensitivus, trollius take the plan's 70. Table:
  `species-table-w0.txt`.
- **Census 4 keys lost by a move:** butter authors nothing under Toxicity, Acidity or Tissue (0 orphans).
  ⚠ **butter's row comment says it deliberately authors no melting point — *"a melting point would have it
  set out of the crock as a lump"*.** W3/W4 must check the crock (a solid with `meltingPoint` 305 K kept
  below it reads as set) before giving it F2's figure; the requirements' B (melts above its point) stands,
  but the crock's behavior is a drive-7 check. Whale oil: no `toxicity` (X1 confirmed). Wood ash
  (`organic/ash`) and spent ash author no Combustion/Solidity/Mixture key. Salt (`food/salt`) loses
  `spoilActivationEnergy` + `waterActivity`; **halite** is also `EdibleSalt` and authors neither. Concrete
  authors `degradation` (D7 needed). Fish skin, hide scraps author `degradation`, no spoil figures.
- **Status-quo verdicts (D5):** **chalk stays a `Finish`** — it authors `pigment` (paint D19's white;
  `Paint.pigmentOf` requires `Coating`) and `cleanser`; on `Stone` its pigment would orphan and stop
  painting. **Bone meal stays `Soil`** — `trade-milling/src/__tests__/grind.test.ts:159` pins its class and
  the feed path reads it. Both recorded in the slate at W9.
- **Raw readers (census 3):** `lint:template-scans` **already enumerates every scan site with an allowlist**
  (25 sites incl. `BootstrapManager`). ⇒ D2.3's census arm should be a verdict column on that gate's
  `ALLOWLIST`, not a second census in `check-row-repeats` (P12). Non-neutral class initializers a raw
  catalogue could read: Discipline `channel` (applied, !782); Spell `targeting = 'none'` = its fallback ✓;
  energy `Utility` `pricing`/`realm`/`visibility` — **not read** by `GridCatalogue`; Corpo, Brand,
  Government, Feeder, Lane, ServiceRoute, Watercourse — none. So W1 step 3's pin tests: Spell only; the
  pack catalogues need none.
- **PublisherMixin hosts:** `platform/idea/Organization`, `platform/idea/Business` only.
- **Body-plan paths:** no body stores a stage plan's path (only `Species._bodyPlanPath` is written). The two
  stage rows also state `name: silkworm-larva|pupa` — renamed with the path in W2.
- **Terminus (D16) → keep paths, change pack.** The register's book is durable stored documents under
  `registerPrefix: /platform/ships/terminus-city` with `registerOwner: /platform`, and a register's owner
  must prefix its own path — moving the row to `/stuff/…` moves the filed book. Governments key nothing
  durable on their path (treasury is a Business path). The four ship entries ship as documents at
  `/platform/ships/terminus-city/*` (`content/ships/`). R11 applies: the terminus pack would ship
  `/platform/…`-rooted rows; W7 checks the gates.
- **D11:** trade-cooking does **not** depend on species-and-names — W5 adds it.
- **Zone `address` in the dump:** the dump keys by field name and folds the `''` default, so the W6 rename
  shows on **115 rows** (99 Cartesian, 9 Minted, 1 Spherical, and 6 water zones: 3 ReachZone, 2 SeaZone,
  1 WaterExpanse — pack classes that also carry `address`); 39 state a non-empty value.
- **Drive step 0** (requiresAnimate over the shipped paths, staged Clade): shade (`undead`) **refused** —
  *"not currently animate"*; cat refused; brown trout refused; Homo sapiens animate. `open`, `say`,
  `drink` all cite `requiresAnimate` (190 platform views).

### W1 — the gate learns: empty literals, raw readers, kinds unseen

✅ **Done** (`fab06837c9`, and the content commit after it). `--fix` cut **203 lines in 154 files**: `nameBanks`
24, `requires` 22, `serverPositionKeys` 21, `rosterSlots` 21, `prices` 17, `specializes` 15,
`requiresPosture` 13, `conferrals` 12, `slots` 10, `signature` 10, `stockLines` 7, `requiresBodyPlanMode` 5,
and a tail of 1–4 (`stops`, `operatingLocations`, `positions`, `pins`, `edges`, `rivals`, `seeds`, `seats`,
`departments`, `bands`, `takesRoles`, `products`, `entries`). Every cut field is one its raw reader applies,
so `RAW_READERS` held none back. Arm P: agent 68 and place 432 unchanged; **thing 993 → 965** (re-pinned);
idea 4,283 → **4,134 in 518 clusters**. `rows:diff` of the tree before and after `--fix`, both dumped with the
new fold: **zero differences over 3,282 rows** (the W0 dump folds no empties, so the before was re-dumped).
Eleven tests read a raw row's empty list (`toEqual([])`) and now read `?? []`. ⚠ Surprise: the location graph
reads about thirty fields off every row raw, so it is a `raw` reader over `"*"`.

1. `pack-roots.ts`: `Initial` gains the empty array and empty object; `FieldRule.default` and
   `rows:dump --fold-defaults` carry them. Tests: an `= []` initializer makes a row's `[]` dead; `[x]` never;
   a child clearing a parent's list is kept.
2. `check-row-repeats.ts`: `RAW_READERS` and the census arm (D2.3). Tests: a planted default-equal line on a
   `Discipline` row for an unlisted field is **not** dead; `channel` is; a planted `Template.findByClass`
   call in a fixture source fails the census arm.
3. Every bulk reader in census 3 skips `isAbstract()`; each raw catalogue gets its pin test (D2.2) —
   `SpellCatalogue`, `CorpoCatalogue`, `GovernmentCatalogue`, and the three pack catalogues where W0 found a
   non-neutral initializer.
4. `lint:row-repeats --fix`; re-measure all four branches; lower `agent`, `place`, `thing` to their counts.

**Proof:** `rows:diff` W0 → after is **empty** (fold-defaults folds the same empties). `competence` unit:
the catalogue over the real rows lists every discipline before and after the fix (count pinned).
**Commits:** `feat(lint): an empty list is a default; the gate knows who reads rows raw` ·
`refactor(content): empty lists the class already gives`.

### W2 — renames (pure)

✅ **Done** (2026-12-05). `rows:diff --class-map` (7 entries) over 3,282 rows: **no difference beyond the 5
predicted allowances** (two `(row)` pairs for the body plans, `mori`'s `development`); the two stage plans
are byte-identical bar `name`/path. Old-name gate over `packages/ e2e/ tools/ docs/subsystems/` clean. Also
renamed, because they are per-class pages: the six `material-kind-<class>.md` wiki pages (base-library) and
their `[[links]]`. `Metal` stays concrete in `lib/material/` (41 tests `new Metal()` it; no row names it,
so `lint:instanceable` holds) and joins the gate's `ABSTRACT_NODES`. Two script-test fixtures that named
`/platform/idea/material/Metal` as a row class now name `ElementalMetal`. Data gaps unchanged (6,170).
Left as found: the wiki component's `kind="…"` attribute (an author-facing attribute name; renaming it is
not a class rename). ⚠ **`CLAUDE.md` lines the sweep owes:** the race.md map blurb (*"a tree of kinds,
`lint:material-kinds`"* → material classes, `lint:material-classes`). No field-meta or species golden
names a renamed class (both checked; nothing to regenerate).

*D3, D4.* `HideHorn`→`StructuralTissue` · `FatOilWax`→`Lipid` · `Oil`→`Hydrocarbon` · `PigmentPaint`→`Finish`
· `Lye`→`Alkali` · `Drink`→`LiquidFood` · `SoundModality`→`HearingModality` · `platform/idea/material/Metal`
→ `lib/material/Metal`. `lint:material-kinds` → `lint:material-classes` (script file, `package.json`,
lint-family.md, every docstring that calls a material class a *kind*). Body-plan rows `caterpillar`, `pupa`
(a **row path** rename: `rows:diff` shows two `(row)` pairs — allow file of four generated lines, plus
`mori.yaml`'s `development`).

**Proof:** `rows:diff --class-map w2.yaml`, zero differences beyond the four body-plan lines; the old-name
gate. **Commit:** `refactor(idea): material classes named for their chemistry; HearingModality`.

### W3 — material merges and re-homed rows (B)

*D5, D6, D7, census 4.* The class edits (`Finish`, `Metal`, `Hydrocarbon`, `Plaster`, `EdibleSalt`,
`RadioactiveMetal`; delete `CoatingOil`, `ToxicMetal`, `ToxicAlloy`), then the move table. Salt's two
perishability lines deleted. `DATA_GAP_CEILING` re-pinned with the audit sentence (R2).

**Named tests** (`platform/idea/material/__tests__/`): *a finish with no heat is not fuel; linseed oil still
is* · *lead leaches into acid and copper authors none* · *butter on `Fat` melts above its point and not
below* (figure from F2 lands in W4; here with a test figure) · *ash is not fuel; the hopper still leaches it*
(trade-chandlery) · *salt is not perishable* · *concrete suffers frost* · *a liqueur is fuel* · *raw skin is
perishable, leather is not*.
**Proof:** generated allow file: one `(class)` per moved row with `change:`, plus the listed lost keys.
**Commit:** `feat(material): one Finish, metals poison by their figure, rows on the class that is true`.

✅ **Done** (2026-12-05). Classes: `Finish` composes Combustion + Volatility (CoatingOil deleted); `lib/material/Metal`
composes Toxicity + Extraction (`ToxicMetal`, `ToxicAlloy` deleted; `RadioactiveMetal extends ElementalMetal`);
`Hydrocarbon` + Solidity; `Plaster` + Degradation; `EdibleSalt` drops Perishability. **49 rows moved** (allow file
`w3-allow.yaml`, generated by `w3-allow.py` from the move table and the old/new class compositions — never the diff):
`rows:diff` over 3,282 rows — **no difference beyond 588 allowances** (49 `(class)` with `change:`, folded defaults the
gained capabilities show, salt's two lost keys). Orphan keys 0. **Decided in the wave:** chalk stays `Finish`, bone
meal stays `Soil` (W0's verdicts; status-quo rows for the slate). Food → `SolidFood` (21: malt, root vegetable, both
rations, fruit flesh, plant tissue, sugar, hard/soft cheese, ricotta, the eight fruits, green malt, steeped barley,
silkworm pupa); Food → `LiquidFood` (5: wine vinegar, plus rennet, yoghurt, clover nectar and the generic `blend` —
each poured, so the texture rule puts them there; lens 2). **Left on `Food`: `cooked` alone** (cooked fare is a
portion of any texture). The cane-juice ↔ raw-liquor swap moved the boil's lines (curve, arrows, solubility, crop)
onto cane juice; raw liquor `extends:` it and states its seven own lines — effective rows unchanged.
Butter is a `Fat` with **no melting point yet** (W0's crock warning: W4 decides F2's figure and checks the crock).
Liqueurs and raw skin compose Combustion / Perishability but author no figure yet, so they neither burn nor spoil
until W4 (F1, F8) — the named tests assert the capability and say so. Turpentine vapor → `FuelGas` keeps its
`toxicity` (`Gas` composes Toxicity). trade-sugar's rows test now reads the liquor's effective (juice + own) data.
⚠⚠ **For the owner at MR — a game-code ratchet RISE:** `DATA_GAP_CEILING` 6,170 → **6,940 (+770)**, above the
plan's +400–500 estimate: Finish +280, the moved rows +399 (solid foods gaining Solidity/Porosity/Kinetic is most of
it), Hydrocarbon +48, metals +42, Plaster +3, salt −4. Caller audit = census 4 (no consumer acts on a gap); W4's
figures author part back. Wiki: the three retired class pages deleted, the tree and capability lists updated. **W4: −20 → 6,920 net** (the rise the owner is asked to accept is **+750** over master's 6,170).

### W4 — honest figures and material kinds (B)

*F1–F8, D17.* Write the figures; create the material kinds and re-parent (`extends:` + `--fix` per pack,
`lint:pack-extends` after each); write D17's final table and drive 5's number here.

**Named tests:** `Thermal.spirit.test.ts` (F1); `Metabolic.dose.rows.test.ts` — *a serving of whiskey and of
gin leave the same grams*; `Freshness`/butter and cheese rows read their F2 figures.
**Proof:** allow file generated from the figure table (every changed field of every listed row, old → new);
kinds as `(row)`; nothing else. **Commits:** `fix(material): honest figures — a dram at its strength, butter a
fat, a dry salt` · `refactor(content): material families — a wood, a spirit, a cut extends its kind`.

✅ **Done** (2026-12-05; `650fa008c2` figures, then the kinds commit). **Figures:** F1–F8 written (`w4/setfig.py`, the
table above corrected first where it was wrong: new-make ρ 903, bitters' heat 24, the liqueurs' heat capacity by
sugar, alum/copperas Cp by molar heat capacity and copperas its own density, lead white 6,140). `rows:diff`: no
difference beyond **172 generated allowances** (`w4/allow-fig.py` from the figure table and the baseline's old value;
inheritors found from the rows' own `extends:` — maple strike takes maple syrup's conductivity). No recipe takes one
serving of neutral spirit (vermouth and compound gin state `measureL`), so G4's stop did not fire. **Decided in the
wave:** (1) butter sets below 305 K and stays IN its crock (above, F2); (2) F6's premise was wrong — MPa, not Mohs;
sand keeps its aggregate figure and nineteen soft rows stay at 1, listed above for the slate; (3) **the two raw-skin
goods** (`fish-skins`, `hide-scraps`) were `Good`s made of a material that now rots, which `lint:perishable` refuses —
they are tanning `Hide`s now (the class that is *raw skin that spoils until tanned*), and `trade-fishing` depends on
`trade-tanning` (lens 1: the requirements' B is "they rot until tanned"); (4) the drive-5 model and number (above).
⚠ Found and left: the four **washes** carry their strength's percent as grams too (`wash` doses 8 for a litre at
about 8%, so ~63 g honest) — the same defect X15 names, but on `LiquidFood` rows the requirements did not list;
recorded for row-composition-slate. **Kinds:** 19 (D17 as built, above), 553 member lines cut, `rows:diff` 19 `(row)`
and nothing else; arm D found nothing more to cut (`--fix` had no work). The material gate no longer counts a kind's
own unauthored fields as gaps (a kind is not a material; its members' gaps are counted on them). Arm P idea:
**4,110 → 3,614 in 490 clusters**. Data gaps **6,940 → 6,920** (re-pinned; the figures authored 20 back; the kinds
change no effective row). Tests that read a row's YAML raw learned to read through `extends:` (dairy, baking, farming,
forestry, water, cooking's and hospitality's seeded stores, Degradation, farming-families, fermentation-distilling,
whiskey-vertical, Fuel.rows, hearthworks, material-merges, Metabolic.dose) — the P20 lesson again, on tests.

### W5 — living things (B)

*D8–D11, F9.* Merge master first. Order: `kingdom` field + resolver + kinds (`animal`, `plant`, `fungus`) →
family facts onto kinds → `reproductiveMode = 'sexual'` initializer → `adultMass` → `thermalStrategy` → the
hog → Condition kinds (`toxin`, `infection`) and the header → dead vision / olfactory lines (the 13 + 7 rows
restating `VisionModality.DEFAULT_VISION_PROFILE` and `Olfactory`'s `normal`: deleted by hand — another
class's default, which arm D cannot see; each an allowance `value → absent` and a test that the absent row
perceives as before) → lifespans. Pack dependencies (D17).

**Named tests:** `Species.kingdom.rows.test.ts` (census 1's table); `command-animacy.test.ts` gains *a shade
at its shipped path opens a door* (and `Shade.composition.test.ts` stops stamping under `animalia/`);
`Creature.mass.rows.test.ts`; `ThermalRegulation` *a trout is an ectotherm by its species*; trade-cooking
`butchery.test.ts` *the hanging carcass yields the swine plan's cuts*; char-gen *every people offers male,
female, intersex*.
**Proof:** generated allow file — `kingdom` gained on every species; the requirements' listed changes (six
crops, ten peoples' sex system, fungi spellings, lifespans, the carcass's species); `_parentCladePath` lost
on 86; nothing else. **Commits:** `feat(species): the kingdom is inherited — every animal is animate` ·
`refactor(species): family facts on the kinds; one mass, one hog` · `refactor(condition): toxin and infection
kinds`.

✅ **Done** (2026-12-05; three commits). Master had not moved since W4, so nothing merged. **Code:** `Species.kingdom`
(`ref: identity:constituent`) with `getKingdomPath()` / `getKingdom()` (a typed `instanceof Clade`; `Species` value-imports
`Clade`, no cycle) / `setKingdom`; `resolveKingdom` is `species.getKingdom()`; `preloadAnatomy` ensures the kingdom and
plan paths, not every ancestor. Retired: `_parentCladePath`, `get/setParentClade`, the `onDestruct` override,
`Clade.addSpecies/removeSpecies/getSpecies/species`, `Species.baseMass` + `setBaseMass` (`getBaseMass()` = `adultMass`
else the plan's), `BodyPlan.thermalStrategy` (now `Species.thermalStrategy`, validated; `ThermalRegulation` and
`check-scaling` read the species). `reproductiveMode` defaults to `sexual`. `lint:duck-typing` 450 → **449** (the
`typeof getRank` probe). **Kinds:** `kind/animal` (kingdom, `[alive, dead]`, flesh, `xy`) parents build-3's mammal, bird
(`zw`), fish (fish plan, fish flesh, ectotherm), amphibian and arthropod (ectotherm); hominid states the biped plan,
`sentient`, the fist, `CasterMixin`, `[alive, dead, undead]`, omnivore; `kind/plant` (plantae, sessile, plant tissue,
photosynthesis, aperiodic, monoecious); `kind/fungus` (fungi, sessile, asexual, sex system `none`, saprotrophy,
aperiodic) — ⚠ **shipped from base-library**, not species-and-names, because the two yeasts are base-library's and
species-and-names already depends on base-library (a cycle otherwise). The bee and the silkworm extend `kind/animal`, not
`kind/arthropod` (they do not rest standing in half-hour torpors), and state `ectotherm` themselves. Condition kinds
`toxin` (`{law: burden}`, 16 rows) and `infection` (`{law: logistic, intervalMs: 1800000}`, 4 of 6 — botulinum and staph
keep their own progression); the `Condition` header names a condition *a state a body is in* and stops calling pregnancy
and sleep afflictions. `fowl` extends `avian` (unchanged effective row, R9 resolved). **The hog (D11):** trade-ranching's
Sus domesticus moved to species-and-names at the same path (the swine plan was already there); `/stuff/idea/species/hog`
deleted; the hanging carcass and the testbed's `kind-only-animal` cite the commons pig; trade-cooking depends on
species-and-names. **Dependencies** added: trade-farming, -forestry, -medicine, -rubber, -sericulture, -sugar,
-apiculture, -cooking, waponi-woo → species-and-names. **Proof:** `rows:diff` over 3,305 rows — **no difference beyond
502 allowances** (`w5-allow.py`, generated from the W5-start dump and the listed changes: kingdom = the old clade path on
all 87, baseMass → adultMass on 10, thermalStrategy = the old plan's, the ten peoples' `dioecious` → `xy`, the six crops'
diet/plan/rhythm/sex, mahogany's rhythm/sex, the fungi's diet and sex system, the 20 vision/olfactory lines, the
lifespans, the hog, the two carcass citers, the five new kinds and the seven kinds' new facts). `--fix` cut **525** member
lines. Arm P idea: **3,614 → 2,973 in 472 clusters**. **Decided in the wave:** (1) the six crops and the mahogany inherit the plant kind's `monoecious` (they said
nothing; lens 1, a crop is the plant kind's — a species whose flowers differ states its own); (2) deleting the 13 + 7
default vision/olfactory lines also drops the dossier's *Vision* / *Smell* row for those species, as for every species
that states none — perception is unchanged (the defaults are what an absent row reads); (3) **F9's worker half is not
drivable**: no bee is a body (the colony is the organism, `ColonyMixin`) and no variant carries a worker's span, so drive
14 asserts the queen (`~5 years` on the dossier) and the silkworm, and records the worker as a non-body. **Tests:**
`Species.kingdom.rows.test` (census 1 + D10's ectotherms), `command-animacy` (the shipped shade is animate; B2 with its
kingdom cleared), `Creature.mass.rows.test` (17 peoples at their W0 mass), `EmbodyController.peoples.rows.test` (every
people `xy` → male, female, intersex), trade-cooking *the hanging carcass is a pig on the swine plan*; the
organism-biology golden retires the hog's W0 dress-out deliberately and skips kinds; trade-fishing's rows test folds
`extends:`. ⚠ Found and left: `EmbodyController.validSexSet` and `Organism`'s `VALID_SEX_BY_SYSTEM` are two tables for
one vocabulary (pre-existing; for the slate).

**W5 follow-up (W6's first commit).** W5's deleted vision (13) and smell (7) lines were not dead: the species
dossier read them, so ten peoples, the cat, the wolf and the fish lost their *Vision* / *Smell* rows. The dossier now
shows the **effective** sense — the row's, else for an animal (kingdom `Animalia`) the modality's default
(`VisionModality.DEFAULT_PROFILE`, now a class static; Olfactory's `normal`). Those 20 rows read exactly as before;
the ~50 animal rows that never stated a sense now also show *Vision: baseline* / *Smell: normal acuity* — true
(perception already gave them that eye) and more consistent, a small perceivable addition recorded for the MR.
Plants, fungi and the tutor-bot show neither. Test: `api/__tests__/species.test.ts` § *the dossier shows the
effective sense*.

### W6 — zones, exits, addresses

*D12, D13.* Zone classes move (pure: `rows:diff --class-map`, zero; old-name gate including `.ts` paths) with
`RETIRED_CLASS_PATHS`; `address` → `_address` (allow file: the key rename on 41 rows — or zero if the dump
keys by field name after the applier, W0 says); `conditional` (D13).

**Named tests:** *a content row with the old `FolderZone` class path loads*; `Exit` *a ferry bound with no
`conditional` option is conditional*; `LocationGraphRegistry` *a ford kind row that states nothing projects a
conditional edge*; `check-location-graph` *a class with `refreshCrossing` and no static fails*.
**Proof:** the projection's edge dump for the six kinds equals W0's. **Commits:** `refactor(zone): the seven
zone classes in one cluster` · `feat(boundary): a crossing is conditional because of what it is`.

⛔ **Review, 2026-12-05:** `RETIRED_CLASS_PATHS` and its test are deleted — the owner: *"it's a pre-alpha app … why do we have any legacy code"*. ⚠ Correction (the /finalize audit): `content` is `reset: keep`, not wiped nightly — so a runtime-made folder zone or a CMS-edited row naming an old class would not load. **Owner, 2026-12-05: reset `content` at deploy** (drop and re-seed; no code).

✅ **W6 done.** Zone move pure (`rows:diff --class-map`, 0 over 3,305 rows); `#RETIRED_CLASS_PATHS` is a private
static on `StuffApi`, consulted at the top of `resolveClassFile` (the one place a class path becomes a file, so clone
and `loadClassByPath` both see it). `_address`: 40 zone rows re-keyed (80 generated allowances; W0's "115" was
folded empties, which diff to nothing), and the location graph's `address` fallback is gone. D13 as planned, plus:
`FerryExit`'s own `isConditional() { return true }` override is deleted (the static replaces it — one door, not
two), and the nesbit crossing (extends the ferry kind) lost its inherited line with it (7 allowances, generated from
the before dump and the four classes). **Edge proof:** W0 saved no edge dump, so it was made at W6 before D13 by a
scratch script applying the projection's rule over effective rows (577 edges, 18 conditional), re-run after with the
class static read from source: identical. The gate's rule is per class now (`conditionalClassFinding`, exported for
its test) and was shown to fail with `SnowboundExit`'s static removed; the registry test fails with the fixture
ford's static false (B2). `RAW_READERS`' location-graph entry dropped `address` and `_conditional`. A pure-text
substring in trade-mining's exemplar test (`'/place/CartesianZone'`) needed the new path — the old-name gate's
string form misses a substring without its root. Idea pasted lines 2,973 → 2,965.

### W7 — institutions (B)

*D14–D16.* Merge master first. Steps: (1) `name` absorbs `label`; (2) `Company` defaults, `crown-outfit`,
the outfit's authority; (3) the bank: nothing (G2); (4) `specializes`; (5) the counter's field deleted (G1, D14); (6) the `magic`
kind; (7) no discipline moves (G3); (8) Terminus (D16).

**Named tests:** *a help-wanted line and a press byline read a house's `name` for a house that said `label`*;
*a company with no authority line is appointed by its owners*; *a crown house extending the kind is the
prime minister's*; `compact-organizations.test`, `moderators-guild.test`, `business-authority.test`
rewritten to effective rows; *a world without the terminus pack has no Terminus locality or government*.
**Proof:** generated allow file (17 `label → name`, the counters' `discipline` *value → absent*, the deleted authority and shift lines as
*value → absent* with the fold showing the same effective value where a class supplies it, the Terminus
rows' `(row)` moves if their paths change). **Commits:** `refactor(org): one name; companies and crown houses
state less` · `refactor(retail): the counter's unread queue order is deleted` · `refactor(pack): Terminus ships with the terminus pack`.

✅ **W7 done** (`200be3f739`, `de4e65cdd0`, the Terminus commit after them). Master had not moved (0 ahead), so
no merge. **(1)** 16 organization rows re-key `label:` → `name:` (the five corpo mark-holders among them; `Corpo.label`
on the six corpo *mark* rows is a different class and stays); the infirmary window drops its label; `PublisherMixin`
loses the field and `getLabel()` reads the host's name through the base constraint's `Organization` type (TS loses
the instance type through `MixinConstructor`'s union, so it is restated, not probed — `MixinApi.isOrganization(this)`
does not typecheck on a mixin's `this`). `organizationLabelImpl` needed no change. **(2)** `Company` declares
`startsShiftOnHire = true` and overrides `getAppointingAuthority()` to its owners when the row states none; the five
rows lose both lines. `check-openings` learns the class answer by composition (`CapTableMixin`, which only `Company`
composes). `crown-outfit` at `/world/terminus/idea/crown-outfit`; **20** crown houses extend it (18 terminus, the
campus farm in eternal-university, the Hearts Delight ditch company — both already depend on terminus). The drilling
seed now reads `{ kind: entity, path: "" }`; `Bailer` overlays `{ kind: 'entity', path: owner }` at mint (confirmed).
**(4)** `specializes: ""` → `[]` → cut as dead. **(5)** G1: **43** counter lines deleted (41 `scrum`, `fifo`,
`appointment`; selected by effective class), field, `getDiscipline`, `ServiceDiscipline`, `SERVICE_DISCIPLINES`
gone; twelve test files; `PASTED_CEILINGS.thing` 965 → **924**. **(6)** arcana `magic` kind; 18 rows extend it.
`--fix` then cut 41 dead lines (each re-parented row's restated `class:`, the three empty lists). **(8)** D16 →
**partly**: the two Localities and two Governments moved to the terminus pack at their `/platform` paths (the
install's coverage check admits a row under a host's claim; every named gate green). ⚠ **The ship register and its
four filed entries stay in the platform** — R11's structural case: a pack's documents land at `root + key`, so the
terminus pack (root `/world/terminus`) cannot ship entries at `/platform/ships/terminus-city`, and the register's
owner must prefix its book; register and book stay together. No account re-keyed, no exemption added. **Proof:**
`rows:diff` nothing beyond 133 + 45 generated allowances (`w7-allow1.py`, `w7-allow2.py`), zero for the move. Idea
pasted lines 2,965 → **2,868**. Tests that read rows raw now merge `extends:` (business-authority,
harbor-content, noxious-trades).

### W8 — arm `idea`

*D18.* Add the individual fields; measure all four branches before and after (D18's warning); set
`PASTED_CEILINGS.idea` with its itemized comment; the header's branch list. Tests in
`scripts/__tests__/check-row-repeats.test.ts`: a planted material row pasting the `wood` kind's figures fails
and the line names `/stuff/idea/material/kind/wood`; a planted `requires: []` is dead; a row extending the kind
does not count; the other three ceilings asserted.

**The estimate.** 4,249 today. Simulated on the census: individual fields and empty literals leave **2,811**
(materials 1,789, the rest 1,022). Material kinds take about 620 → **≈1,170** material lines, almost all of
them the seven counted constants agreeing by measurement across families (the requirements keep them
visible). Species kinds and the `reproductiveMode` default take about 570; conditions 26; `call` 37
(individual); companies and crown houses about 50; `banksAt` 87 stays counted (G2) → **≈335** non-material.
**Estimate: 1,505. Stop line: 1,750.** Over it: first
make any further kind that passes D17's rule; still over it, do **not** arm — stop and report the measured
table. What will remain, itemized in the ceiling's comment and the slate:
`thermalConductivity` / `specificHeat` / `electricalConductivity` / `hardness` / `toughness` /
`waterAbsorptionCapacity` coincidences outside any kind (≈900); `banksAt` (87; a realm-level bank is
banking.md's); `nutrients`, `tastes`, `tags` (≈120);
animals' `diet` and `circadianBand` (≈100); `spoilActivationEnergy` bands (≈50); exits' `wheelPassable` and
`media` (≈27); `resolution` on conditions (≈30); `zoneNaming`, `joins`, `horizon`, `visibility`, register
and warren lines (≈40); the `discipline`/`kind` idea lines D18 could not make individual.

**Commit:** `feat(lint): arm idea rows`.

✅ **W8 done** — armed at **1,735**. D18's fields (all but `category`, whose thing-branch `mixer-bottle` cluster is a
real family; `cellSize` taken — a grid scale is a measurement, and the three water patch places it hides on the
place branch are coincidence, so `place` 432 → **429**) took idea from 2,868 to **1,844**, over the 1,750 stop line.
Two more steps, each `rows:diff`-zero on every member: (1) **`DEFINITION_CLASSES`** — the requirements rule that
readings, spells, locomotion modes and modalities are each their own definition, so arm P skips those rows whole
(−44); a class list rather than fields, because their `discipline`, `scope` and `medium` are real families on the
thing branch; (2) **kinds that passed D17**, by `--fix` after each kind gained a line every direct child already
states (the members that differ keep theirs): fish `olfactoryProfile: dull` + `circadianBand: crepuscular`;
infection `resolution: rest`, toxin `resolution: time`; spirit `autoignitionTemperature: 640`; wood
`heatOfCombustion: 16` + `autoignitionTemperature: 570`; bast-fiber `degradation` + `thermalConductivity: 0.05`;
fired-ceramic `specificHeat: 880`, `toughness: 6`, `thermalConductivity: 1.5`; and a new
**`/platform/idea/Discipline/kind/knowledge`** (`channel: knowledge`, the 11 ISCED-F field rows). `--fix` cut 82
lines; `rows:diff` shows only the 13 kind lines and the new kind. Not taken: `crown-outfit`'s `banksAt: goodkin`
(20/20 — G2 keeps the bank lines), and majority values that are not family facts (the peoples' rhythm, 9 of 16).
`agent` 68 and `thing` 924 did not move. What is left is itemized in the constant's comment and
row-composition-slate § *What the idea-rows build left*. Tests: five new in `check-row-repeats.test.ts` (the
planted larch names `kind/wood`; extending it counts nothing; a planted `requires: []` is dead; three planted
readings sharing `discipline` are not pasted; the four ceilings), and the ratchet asserts `idea > 0`.
**W9 step 1 (docs)** done in the same pass — templates.md rules 10–12, lint-family.md, race, mortality, char-gen,
metabolism, fire, painting, potash, spoilage, thermal, butchery, dairying, employment, civics, banking, location-graph,
advancement, retail, content-packs, the slate's *left* section, api-normalization Part 8.10 (zone, boundary,
attendant and press were already current from W6/W7).
⚠ **`CLAUDE.md` lines the sweep owes:** the race.md map blurb (*"a tree of kinds, `lint:material-kinds`"* →
material classes, `lint:material-classes`, the kingdom inherited from a kind); the cluster list under *Placement
within `platform/<branch>/`* gains `zone/`; the templates.md map blurb could name idea's rule (kinds in `kind/`,
raw readers apply their defaults).

### W9 — docs, the drive, the walk, the suite

1. Docs (index files are the sweep's): templates.md § *A row states only what is its own* (idea's fields,
   kinds, the raw-reader rule, the empty literal); lint-family.md (`lint:material-classes`, the census arm);
   race.md (kingdom, kinds, one mass, `thermalStrategy`); mortality.md (the shade is animate by
   inheritance); char-gen.md; metabolism.md (the dose is grams by strength); fire.md, painting.md (`Finish`),
   potash.md (`Alkali`, ash), spoilage.md (salt, raw skin), thermal.md, butchery.md (the one hog);
   employment.md, civics.md, banking.md (the realm-level house bank as a deferred mechanism), zone.md, boundary.md and location-graph.md (the static),
   advancement.md (the `magic` kind; why no discipline moved), retail.md and attendant.md (the queue order is gone), content-packs.md (Terminus);
   row-composition-slate § *What the idea-rows build left* (the ceiling itemized; the realm-level house bank; X1–X15's survivors; the
   non-goals; `RETIRED_CLASS_PATHS`; status-quo rows); api-normalization-slate Part 8 (C6).
2. The blocking drive and the walk; append the drive record here.
3. `echo suite > .build-phase`; `lint:family`; the one full `pnpm test`; open the MR. Its description lists
   the `CLAUDE.md` lines the sweep owes (the material class names in the `material/` paragraph, the
   `idea/place` twins `CartesianZone`-era paths, `lint:material-kinds`, the modality list).

## Reachability wiring

No new capability has a verb. The links that can fail closed and silent here:

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| a shade, cat or fish acts | unchanged | unchanged | `kingdom` on the kind chain | the Clade as the species' constituent (`ref: 'identity:constituent'`), ensured by `preloadAnatomy` | `requiresAnimate` |
| a kind's lines reach a catalogue | — | — | `extends:` | `Template._materialize` resolves the chain | — |
| a liqueur or varnish burns | `light` (shipped) | the hearth's | the authored heat (F1, F7) | materials load by their doors | — |
| a moved Terminus government | `government` | unchanged | the row in the terminus pack | `GovernmentCatalogue` roster includes the row's root (D16) | — |

## Acceptance-criteria coverage

| criterion | waves | proof |
|---|---|---|
| every idea reads and behaves as before, except the B changes and honest figures | all | `rows:diff` per wave; W2 and W6 zero |
| shade, cat, wolf, hog, fish animate; none stops | W5 | census 1's table as a rows test; drive 0–2 |
| every people's classification; male, female, intersex | W5 | char-gen test; drive 3 |
| whisky = gin; butter melts; a liqueur catches; whale oil not toxic; raw skin rots; ash does not burn | W3, W4 | named tests; drive 4–12 (whale oil: X1) |
| a hog carcass yields a pig's cuts | W5 | cooking test; drive 13 |
| `competence` lists every discipline before and after `--fix` | W1 | pinned count; drive 15, 18 |
| a business's name reads from one field | W7 | named test; drive 16 |
| an author writes `extends:` and what is its own; a paste is named its kind | W4, W5, W7, W8 | gate tests; drive 18 |
| no row, code or doc names a retired class or field | W2–W7 | the old-name gate per wave; `lint:family` |
| nothing changes after a restart | W9 | drive 17 |

Unmapped: none.

## Test & gate strategy

**Unit and rows tests** are named in each wave. **Only the drive proves:** the shade through a real
dispatch, the dram's strength on two bodies, a flame on a liqueur, butter by a hearth and in the creamery,
the restart.

**The blocking drive** — `packages/wire/tests/idea-rows.dirty.wire.test.ts`, an owned world on a fresh
database, its own port. Every step is the requirements'; pace and staging:

| step | pace | staged by |
|---|---|---|
| 0 defect on master | instant | W0, on the pre-build commit; `testharness` stages a shade (die) |
| 1 shade | instant | `testharness` death; asserts `say`, `open`, walk; `get cup` refused |
| 2 cat | short | a cat and a filled bowl placed; advance one hour |
| 3 enroll | instant | player verbs; every people in `char-gen.yaml` |
| 4 dram | short | two same-sex, same-mass bodies; a dram each; advance 15 min; `look` — the same band |
| 5 spirit's heat | short | dram over ice, advance an hour; `measure` = W4's number |
| 6 liqueur | instant | a pan of orange liqueur on a lit hearth, a flame put to it |
| 7 butter | short | a pat by a hot hearth, a pat and a cheese in the creamery; advance an hour |
| 8 finish | instant | varnish and glaze slip on a lit hearth |
| 9 turpentine | instant | spill in the shut workshop; `analyze air` |
| 10 whale oil | instant | `assay`; a lamp burns it (regression, X1) |
| 11 raw skin | short | fish skin, hide scraps, leather; advance a day |
| 12 ash | instant | ash on a lit hearth; the ashery hopper runs lye |
| 13 hog | instant | `butcher` the hanging carcass; compare with a ranching pig's cuts |
| 14 lifespans | instant | staged ages (`testharness` age) — a silkworm at nine weeks, a worker bee, a young queen; ⚠ F9: if no tool stages a colony member's age, the bee half is asserted on the species' dossier (`~5 years`) and recorded |
| 15 disciplines | instant | `competence`; exercise carpentry and mixology |
| 16 name | instant | a help-wanted line and a hiring line of a house that said `label` (the infirmary window; the Gazette) |
| 17 restart | instant | stop and start; steps 2 and 16; a Duncan Hall dorm room; a `mkdir`-made folder zone written under the old class path by a staged raw `content` insert |
| 18 gate | instant | `--also` planted rows; `--fix` over a copy of the tree; step 15 again |

**B2 — each checkpoint fails once on purpose** (`IDEA_ROWS_B2=1`): a shade staged with its species' kingdom
cleared is refused; whiskey staged at the old 40 g leaves a different band; a liqueur row without its heat
does not catch; butter staged on `Food` does not melt; a planted row extending the kind passes the gate.

**The walk** — `e2e/tests/idea-rows-walk.spec.ts`, once at code-complete: enroll's species pages show a
classification and three sexes; a shade walks through a door in the client; a lit liqueur's flame is seen by
a second character; the bar's whiskey and gin cards.

**Soak drive:** none. `pnpm test` runs once before the MR and once at `/finalize`; between, `test:near`, the
touched packs' vitest and the lint family.

## Risks & opens

- **R1 — !768 not merged at build start.** A real stop (above).
- **R2 — two ratchets move.** `DATA_GAP_CEILING` rises (estimated +400 to +500) because merged classes
  compose capabilities most rows leave unauthored; census 4 is the caller audit (no consumer acts on a gap).
  The `agent`, `place` and `thing` pasted ceilings **fall** in W1. A game-code ratchet rise is the owner's to
  accept; if refused, the alternative is arm (d) not counting a field no row of the class's family authors,
  which is a gate change this plan does not make.
- **R3 — the dose changes more than whisky.** New-make 45 → 30, grappa 42 → 20, bitters 22 → 0.7, the
  liqueurs fall by half or more, neutral spirit 45 → 22 on a quarter of the serving. Every cocktail's blended dose falls with its
  liqueur. Dave's Bar's balance was tuned on the old numbers.
- **R4 — honest spirit heat changes the still.** A wash and a spirit that hold 50% more heat take longer to
  bring to temperature; distilling's unit tests and the fractionation drives may need their times
  re-derived (they assert physics, so they are corrected, not loosened).
- **R5 — Cp by ideal mixing is a stated approximation** (F1). The measured figure is higher; W4 checks
  Perry's and, if it differs by more than 5%, takes the measured figure and says so here.
- **R6 — saved bodies citing the hog row** (D11) fail to find their species on a database older than the
  build until the nightly wipe.
- **R7 — `INDIVIDUAL_FIELDS` is global.** Idea's additions can lower another branch's count by hiding a real
  family there (D18's warning). W8 measures; a hidden family is a stop.
- **R8 — the modality's name stays `sound`.** The class is `HearingModality`; the row path and
  `modalityByName('sound')` (three sites) are unchanged. If the owner wants the name aligned, it is a second
  rename with content reach.
- **R9 — `fowl` extends `avian`** only if it changes nothing; else recorded and left.
- **R10 — F6's soft matter** may be unsayable on the hardness scale; then the floor of 1 survives on those
  rows, recorded.
- **R11 — Terminus rows keyed by path** (D16): if a durable record keys on the platform path, the rows keep
  their `/platform/…` paths while shipping from the terminus pack — a platform-rooted path owned by another
  pack, which `lint:pack-roots`-style gates may refuse; then stop and report rather than re-key an account.
- **Stops:** the !768 check; a `rows:diff` line no generated file predicts; the stop line in W8; R7; R11;
  a recipe that takes one serving of neutral spirit (F1).

## Deferred seams

- **A derived class-defaults table for raw readers** (C6) → api-normalization-slate Part 8.
- **Airborne matter, the living egg, locality inheritance, a river's latitude, a counter's business from its
  room, undead on the ghoul, Ship as an idea, the composition primitive** — the requirements' non-goals, each
  to its named doc via row-composition-slate § *What the idea-rows build left*.
- **`wheelPassable` as a class fact, water exits' shared lines, `zoneNaming` on the warren classes,
  `HoldingWarren`'s unanimous values** — not in the requirements' defaults; itemized in the ceiling.
- **A realm-level house bank** (G2) → banking.md, and a line in row-composition-slate's *left* list.
- **A counter's queue order** (G1): deleted unread; it returns with its reader → retail.md.

## Critical files

- `docs/requirements/idea-rows-requirements.md`; `docs/slates/tech-debt/row-composition-slate.md` (ledger);
  `git show 7128bbe750:docs/plans/thing-rows-plan.md` (method, D3, done-notes).
- `packages/server/scripts/check-row-repeats.ts`, `pack-roots.ts` (~1215, ~1368), `resolved-rows.ts`,
  `check-material-kinds.ts`, `check-location-graph.ts` (~406), `check-openings.ts`, `check-scaling.ts`.
- `packages/server/src/mud/lib/stuff/Template.ts` (~562, ~939–1035).
- `packages/server/src/mud/platform/idea/species/Species.ts`, `BodyPlan.ts`, `Clade.ts`;
  `platform/idea/api/SpeciesLogic.ts`; `lib/command/validators/requiresAnimate.ts`;
  `lib/creature/Creature.ts` (~977).
- `platform/idea/material/*.ts`; `lib/material/{Combustion,Toxicity,Extraction,Perishability,Degradation,
  Solidity}.ts`; `lib/metabolism/Metabolic.ts` (~1722–1770).
- `platform/idea/{Discipline,Spell,Corpo,Government,Material,Condition,Reading}Catalogue.ts`,
  `AddressRegistry.ts`, `LocationGraphRegistry.ts` (~917, ~1163–1228); energy `GridCatalogue.ts`, transport
  `LaneCatalogue.ts`, water `WatercourseCatalogue.ts`.
- `lib/boundary/Exit.ts` (~1236–1280, ~1423); transport `FordExit`, `FerryExit`, `IceCrossingExit`,
  `SnowboundExit`.
- `lib/employment/Organization.ts`, `Authority.ts`, `OnCall.ts`; `lib/press/Publisher.ts`;
  `platform/idea/Company.ts`, `Business.ts`; `lib/attendant/Attendant.ts`;
  `platform/idea/api/EmploymentLogic.ts` (~654, ~1660).
- `platform/idea/place/*Zone.ts`, `platform/idea/{Folder,Wire,Home,WikiNamespace}Zone.ts`;
  `api/stuff.ts` (`loadClassByPath`); `platform/idea/api/TemplateLogic.ts`.
- Content: `species-and-names/content/stuff/idea/species/**`; `trade-distilling/…/idea/material/*.yaml`;
  `base-library/content/stuff/idea/material/**`; `platform/content/platform/idea/{Discipline,Locality,
  Government,ShipRegister,Condition,modalities}/`; `arcana/…/idea/Discipline/`.
- Scratchpad surveys (not tracked): `idea-survey-{materials,living,institutions}.md`, `idea-clusters.json`,
  `kinds-sim.json`, `species-table.txt`.

## Drive record

*(2026-12-05/06 — `packages/wire/tests/idea-rows.dirty.wire.test.ts`, an owned world on a fresh `saxonberg_build2`,
port 2013; eight full runs and one focused run. The last full run, run 7, is the record below. Run 8 was stopped
partway, and its steps 1–10 match run 7.)*

**Final run (run 13, after both master merges `a0c5749658` and `ae4eba76bb`): 31.6 min wall (1,898 s).** Same as run 7 except
step 17 failed once. The dorm corridor printed no unit numbers this time; it passed in run 7, so it is recorded as flaky.
B2 is 5/5 red, as it must be. Earlier full runs took 32–37 min (run 7: 2,244 s), plus about 10 min of world boot each.
**The walk** (`e2e/tests/idea-rows-walk.spec.ts`, run once against server :2013 and vite :5183): **0 of 4 stations; 38 min wall
(2,273 s).** Char-gen's `chargen-stage` never appeared, and stations 2 and 3 timed out at 15 min each. The client never reached
the world, which points at a walk setup fault rather than a product one; it is still open.

**Steps driven green: 15 of 19** (0 at W0; run 7 passed 1–6, 8–10, 12a and 13–18). **Not green: 7 (its warm half), 11, 12b.**
`.suite/drive-green` is **not** written.

| step | result | how |
|---|---|---|
| 0 | refused on master (W0) | staged |
| 1 | ✔ **for the owner to rule** | the shade speaks and walks through the hall doors. `open` and `get` are refused for having **no body** (`requiresEmbodied`, mortality.md), never as inanimate. The requirements' "open a door" conflicts with the embodiment design |
| 2 | ✔ | the testbed cat eats from a saucer in the plaza by itself (the feeds beat) |
| 3 | ✔ | `embody species` for all ten peoples: each card shows Animalia and offers male · female · intersex |
| 4 | ✔ | whisky and gin give BAC 0.0193 each at **90 min**. At 15 min absorption is zero-order, so every spirit reads the same; B2 found new-make equal to gin there |
| 5 | ✔ | the dram reads the game's own Newton figure for **its glass**, using the glass's τ and clock stamps, and is warmer than neutral spirit (τ 61 s vs 37 s) |
| 6, 8 | ✔ | the game has no flambé, so each liquid is lit in a lantern's tank. Orange liqueur, brandy and varnish light; glaze slip is refused **after the fix below** |
| 7 | ✖ warm half | the creamery half ✔ (butter sets to a lump at about 302 K). The melt half is not green. ⚠ **Found:** a crock on a lit hearth reaches 700 K while the lump inside stays at room temperature (a vessel does not warm a solid it holds). A lump dropped in 330 K pinned air still reads its old 295 K stamp after 1.5τ. Pre-existing thermal coupling, recorded |
| 9 | ✔ staged | pouring into an open trough vents nothing: an open vessel does not hold the liquid, so `applied` is 0 at the vent. The vapor is staged (0.5 % of the cellar's 27 m³), and the gas analyzer at a trained band reads "a trace of turpentine vapor"; the vapor row is a FuelGas that burns. ⚠ The pour leg is recorded as not reproducible |
| 10 | ✔ | `analyze chemistry` reads no toxin in whale oil; a lamp burns it |
| 11 | ✖ | honest, not paused: the skins carry Thermal and the testbed hall is about 278 K. At μ ≈ 0.027/h the tainted line (0.25) is about 190 h away, which is a span (42 h read load 0.002 → 0.005). The staged twin (warm air, a body present) did not hold the skins warm. See step 7 |
| 12 | ✔ ash · ✖ hopper | ash on a lit hearth stays a heap and never goes onto the bed. The hopper made lye in run 4 but not in runs 5–7, which used eval reads (the eval sandbox refuses a read's write). The player's draw-off is in the file and was not reached in a complete run |
| 13 | ✔ | the cookhouse carcass (90 kg, **after the fix below**) and a pig of the testbed break into the same cuts |
| 14 | ✔ **for the owner to rule** | figures only: silkworm 0.16 y, queen 5 y. Neither species authors an age curve, so a staged body never reads a life stage and old age never bites |
| 15 | ✔ staged | `practice carpentry`, `practice mixology` → `competence` lists both. Real acts need a trade's whole kit |
| 16 | ✔ | the job board names "the Moderators' Guild" and "the Constabulary", two houses that said `label` |
| 17 | ✔ | restart: the cat is alive, its kingdom is animalia, step 16 holds, and the Duncan Hall dorm room reads back as the same MintedZone. The retired-class-path insert was dropped with the shim |
| 18 | ✔ | planted woods fail, naming `/stuff/idea/material/kind/wood`; a planted `requires: []` is dead; `--fix` changes nothing and step 15 holds |

**B2 (`IDEA_ROWS_B2=1`, run 7): 5 of 5 red as they must be.**
- 1: a body of the cat's species with the kingdom staged away is refused as inanimate.
- 4: new-make 0.0454 against gin 0.0193.
- 5: the placeholder figure.
- 6/8: a lamp of water.
- 18: the woods extending the kind pass.

**Defects the drive found and fixed:**
- `d14f46dcf0`: a lamp's tank now burns by its liquid's figure.
- `d14f46dcf0`: the cookhouse carcass weighed 0 kg and now states 90 kg.
- `lint:idle-cadence`: reads discipline rows effective.

**Found and not fixed** (pre-existing, for the owner):
- a vessel does not warm a solid it holds;
- a pour into the open vents nothing;
- the drives' reads through `eval` cannot write a clock stamp.
